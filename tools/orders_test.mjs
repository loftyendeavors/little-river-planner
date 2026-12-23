// Run with node --test tools/orders_test.mjs. No requests leave the process.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fakeBucket } from './fake_r2.mjs';
import worker from '../worker/lrf-plan-sync.js';
import { handle, drain } from '../worker/orders/service.mjs';
import { target } from '../worker/orders/quickbooks.mjs';
import { callback } from '../worker/orders/connection.mjs';
import { monday, offers } from '../worker/orders/book.mjs';
import ui from '../js/orders.js';
import Sales from '../js/sales.js';
const require = createRequire(import.meta.url);
const now = Date.parse('2027-08-11T01:00:00Z');
const day = '2027-08-10';
const week = '2027-08-09';
const sheet = id => ({
  v:1,restaurant:{ id,name:'Kitchen '+id },updated:day,farm:{name:'Farm'},mondays:[week],
  crops:[{id:'tom',kind:'veg',name:'Tomato',unit:'lb',min:1,price:2,weekly:[18],photo:'',
    varieties:[{id:'red',name:'Red',weeks:[0]}]}],
  trays:{mixes:[{id:'micro_pea',name:'Pea',weekly:[4],price:8}]}
});
const harvest = [{row:'tom',sku:'tom|lb',unit:'lb',week,picked:24000},
  {row:'micro_pea',sku:'micro|tray|pea',unit:'tray',week,picked:4000}];
const item = (amount=12000) => ({row:'tom',variant:'',unit:'lb',amount,cents:200});
const cart = (...items) => ({action:'submit',id:crypto.randomUUID(),day,items:items.length?items:[item()]});
function setup() {
  const env = {BOOK:fakeBucket().bucket,QBO_MAP:{realm:'100',mode:'sandbox',customers:{a:'10',b:'11'},items:{'tom|lb':'22','micro|tray|pea':'23'}},
    QBO_CLIENT_ID:'test',QBO_CLIENT_SECRET:'test',QBO_REFRESH_TOKEN:'test'};
  const chef = (input={action:'menu'},id='a') => handle(env,'/kitchen',{input,sheet:sheet(id)},now);
  const farm = (input={action:'list'},h=harvest,s=sheet('a')) => handle(env,'/farm',{input,harvest:h,sheet:s},now);
  const act = (view,action,more={}) => ({action,key:view.orders[0].key,revision:view.revision,...more});
  const saved = async () => (await env.BOOK.get('orders/v1')).json();
  const posts = [];
  const send = async (url,options) => {
    if (url.includes('/tokens/')) return Response.json({access_token:'valid',refresh_token:'rotated',expires_in:3600});
    posts.push({url,body:JSON.parse(options.body)});
    const b = posts.at(-1).body;
    return Response.json({Invoice:{Id:'5',DocNumber:'202',CustomerRef:b.CustomerRef,TotalAmt:b.Line.reduce((n,l)=>n+l.Amount,0)}});
  };
  return {env,chef,farm,act,saved,posts,send,run:(fn=send,at=now) => drain(env,fn,at)};
}

test('seasonal interest cannot order, fresh orders are separate by restaurant and retry once',async () => {
  const {chef,farm} = setup();
  await assert.rejects(chef({action:'amount',amount:12}));
  const input = cart();
  await chef(input);
  const mine = await chef(input);
  assert.equal(mine.orders.length,1);
  assert.equal(mine.weeks[0].items[0].remaining,6000);
  assert.equal((await chef(undefined,'b')).orders.length,0);
  assert.equal((await farm()).orders[0].state,'pending');
  await assert.rejects(chef({...input,note:'Changed'}));
  assert.equal((await farm()).stock[0].free,24000);
  assert.equal(mine.dates[0],day);
  assert.equal(monday('2027-01-01'),'2026-12-28');
});
test('one weekly limit across varieties, dates and orders, a whole tray and exact account price',async () => {
  const {chef} = setup();
  const red = {...item(8000),variant:'red'};
  await assert.rejects(chef(cart(item(),red)));
  await chef(cart(item(9000),red));
  await assert.rejects(chef({...cart(item(2000)),day:'2027-08-11'}));
  for (const line of [{...item(),unit:'each'},{...item(),cents:1},{...item(),variant:'unknown'},item(-1),
    {row:'micro_pea',unit:'tray',amount:1500,variant:'',cents:800}]) await assert.rejects(chef(cart(line)));
  await assert.rejects(chef({...cart(),day:'2027-02-30'}));
  await assert.rejects(chef({...cart(),day:'2027-08-09'}));
});
test('approval of a final 12 lb makes one $24 invoice for the mapped restaurant and crop',async () => {
  const {chef,farm,act,posts,run,saved} = setup();
  await chef(cart());
  const input = act(await farm(),'approve');
  const approved = await farm(input);
  assert.equal(approved.stock[0].free,12000);
  assert.equal((await saved()).orders[0].invoice.state,'queued');
  await assert.rejects(farm(input));
  await run();
  await run();
  assert.equal(posts.length,1);
  const {body,url} = posts[0];
  assert.match(url,/^https:\/\/sandbox-quickbooks.api.intuit.com\/v3\/company\/100\/invoice\?requestid=[a-f0-9-]{36}$/);
  assert.equal(body.TxnDate,day);
  assert.equal(body.CustomerRef.value,'10');
  assert.equal(body.Line[0].Amount,24);
  assert.deepEqual(body.Line[0].SalesItemLineDetail,{ItemRef:{value:'22'},Qty:12,UnitPrice:2});
  assert.equal((await farm()).orders[0].invoice.number,'202');
  assert.equal((await chef()).orders[0].invoice,undefined);
  assert.equal((await chef()).orders[0].lines[0].sku,undefined);
  const invoice = {...body,Id:'5',Line:[{...body.Line[0],Id:'1'}]};
  const records = Sales.read([], [invoice], []).records;
  assert.equal(Sales.read(records,[invoice],[]).records.length,1);
  assert.equal((await farm()).stock[0].free,12000);
});
for (const loss of [false,true]) {
  test('reserve 12 lb, pack 10 lb, charge $20 and '+(loss?'lose':'release')+' 2 lb',async () => {
    const {chef,farm,act,run,posts} = setup();
    await chef(cart());
    const v = await farm(act(await farm(),'reserve'));
    await run();
    assert.equal(posts.length,0);
    assert.equal(v.stock[0].held,12000);
    for (const amount of [0,13000,-1,NaN]) await assert.rejects(farm(act(v,'pack',{packed:[{amount}]})));
    const end = await farm(act(v,'pack',{packed:[{amount:10000,loss}]}));
    assert.equal(end.stock[0].free,loss?12000:14000);
    assert.equal(end.stock[0].held,0);
    await run();
    assert.equal(posts[0].body.Line[0].Amount,20);
    assert.equal(posts[0].body.Line[0].SalesItemLineDetail.Qty,10);
    assert.equal((await chef()).orders[0].lines[0].final,10000);
    await assert.rejects(farm(act(await farm(),'pack',{packed:[{amount:10000}]})));
  });
}
test('one invoice for a mixed basket, zero packed lines omitted, fractional pounds rounded to cents', async () => {
  const {chef,farm,act,run,posts} = setup();
  await chef(cart(item(),{...item(2000),variant:'red'},{row:'micro_pea',unit:'tray',variant:'',cents:800,amount:2000}));
  const v = await farm(act(await farm(),'reserve'));
  await farm(act(v,'pack',{packed:[{amount:9999},{amount:0},{amount:2000}]}));
  await run();
  assert.deepEqual(posts[0].body.Line.map(l=>l.Amount),[20,16]);
  assert.equal(posts[0].body.Line[1].SalesItemLineDetail.ItemRef.value,'23');
});
test('no silent approval on a changed price, ambiguous unit, unpicked or insufficient harvest',async () => {
  const {chef,farm,act} = setup();
  await chef(cart());
  const input = act(await farm(),'approve');
  const other = sheet('a');
  other.crops[0].price=3;
  await assert.rejects(farm(input,harvest,other));
  await assert.rejects(farm(input,[]));
  await assert.rejects(farm(input,[{...harvest[0],sku:'tom|each'}]));
  await assert.rejects(farm(input,[{...harvest[0],picked:11999}]));
  assert.equal((await farm()).orders[0].state,'pending');
});
test('competing decisions and simultaneous submissions have one winner',async () => {
  const {chef,farm,act} = setup();
  const accepted = async jobs => (await Promise.allSettled(jobs)).filter(r=>r.status==='fulfilled').length;
  assert.equal(await accepted([chef(cart()),chef(cart())]),1);
  const v = await farm();
  assert.equal(await accepted([farm(act(v,'reserve')),farm(act(v,'approve'))]),1);
  assert.equal((await farm()).stock[0].free,12000);
});
test('other use respects holds, declining releases produce and never bills',async () => {
  const {chef,farm,act,run,posts} = setup();
  await chef(cart());
  const v = await farm(act(await farm(),'reserve'));
  const used = {...harvest[0],action:'other',reason:'Donation',revision:v.revision};
  await assert.rejects(farm({...used,amount:12500}));
  const after = await farm({...used,amount:2500});
  const end = await farm(act(after,'decline'));
  await run();
  assert.equal(end.stock[0].free,21500);
  assert.equal(posts.length,0);
  assert.equal((await chef()).weeks[0].items[0].remaining,18000);
});
test('lost QuickBooks reply retries the same persisted request without remapping or double billing',async () => {
  const {chef,farm,act,run,send,posts,env} = setup();
  await chef(cart());
  await farm(act(await farm(),'approve'));
  await run(async (...args) => {
    const res = await send(...args);
    if (posts.length) throw Error('Connection lost after receipt');
    return res;
  });
  assert.equal((await farm()).orders[0].invoice.state,'queued');
  env.QBO_MAP.items['tom|lb']='99';
  await run(send,now+150000);
  assert.equal(posts.length,2);
  assert.deepEqual(posts[0],posts[1]);
  assert.equal((await farm()).orders[0].invoice.state,'created');
});
test('unmapped items hold the invoice, production requires the exact company and cannot take sandbox jobs',async () => {
  const {env,chef,farm,act,run,posts} = setup();
  await chef(cart());
  env.QBO_MAP.items={};
  let v = await farm(act(await farm(),'approve'));
  assert.equal(v.orders[0].invoice.state,'check');
  env.QBO_MAP.items={'tom|lb':'22'};
  v = await farm(act(v,'retry'));
  env.QBO_MAP.mode='production';
  assert.equal(target(env),'');
  env.LIVE_COMPANY='100';
  await run();
  assert.equal(posts.length,0);
  assert.equal((await farm()).orders[0].invoice.state,'check');
});
test('a confirmed invoice with a different total is flagged and never posted again',async () => {
  const {chef,farm,act,run,send,posts} = setup();
  await chef(cart());
  await farm(act(await farm(),'approve'));
  await run(async (...args) => {
    const r = await send(...args);
    return posts.length ? Response.json({Invoice:{Id:'9',TotalAmt:29,CustomerRef:{value:'10'}}}) : r;
  });
  const v = await farm();
  assert.equal(v.orders[0].invoice.state,'check');
  await assert.rejects(farm(act(v,'retry')));
  assert.equal(posts.length,1);
});
test('saved commercial marketable harvest alone feeds order availability',() => {
  const entry = {date:day,plantingId:'1',cropId:'tom',marketable:7.25,culls:6,unit:'lb'};
  const rows = [{cropId:'tom',unit:'lb'}];
  const app = {state:{engine:{planting:id=>id==='3'?null:{id}}},
    harvestEntries:()=>[entry,{...entry,plantingId:'2'},{...entry,plantingId:'3'}]};
  const source = {kept:()=>({rows}),useOf:(_,p)=>({personal:p.id==='2'})};
  assert.deepEqual(ui.harvestOf(app,source),[{...harvest[0],picked:7250}]);
});
test('planner session and restaurant link reach different actions, paused or withdrawn links stop',async () => {
  const {env:privateEnv} = setup();
  const {bucket} = fakeBucket();
  const service = (await import('../worker/orders/service.mjs')).default;
  const env = {PLAN:bucket,SYNC_KEY:crypto.randomUUID(),SYNC_FARMS:JSON.stringify({test:crypto.randomUUID()}),
    ORDERS:{fetch:(url,options)=>service.fetch(new Request(url,options),privateEnv,{waitUntil:()=>{}})}};
  const stamp = (await bucket.put('plan','no order writes here')).etag;
  const site = 'https://loftyendeavors.github.io';
  const link = 'a'.repeat(43);
  const path = 'chef/links/'+link+'.json';
  const headers = {origin:site,'content-type':'application/json','x-lrf-base':stamp};
  const post = (path,body,headers={})=>worker.fetch(new Request('https://sync/'+path,{method:'POST',headers,body:JSON.stringify(body)}),env);
  const login = async (prefix,key) => (await (await post(prefix+'login',{key},headers)).json()).token;
  const token = await login('',env.SYNC_KEY);
  const owner = {...headers,authorization:'Bearer '+token};
  const fake = await login('f/test/',JSON.parse(env.SYNC_FARMS).test);
  assert.ok(fake);
  const today = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'}).format(new Date());
  const current = {...sheet('a'),mondays:[monday(today)]};
  const stock = harvest.map(s=>({...s,week:monday(today)}));
  const put = (extra={})=>bucket.put(path,JSON.stringify(current),{customMetadata:{account:'a',year:today.slice(0,4),base:stamp,...extra}});
  await put();
  const readSheet = async e => (await worker.fetch(new Request("https://sync/chef/s/"+link),e)).json();
  assert.equal((await readSheet(env)).ordersEnabled,true);
  assert.equal((await readSheet({...env,ORDERS:null})).ordersEnabled,undefined);
  const chef = input=>post('chef/s/'+link+'/orders',{input,harvest:stock});
  const list = {input:{action:'list'},harvest:stock};
  assert.equal((await post('orders',list,headers)).status,401);
  assert.equal((await post('f/test/orders',list,{...headers,authorization:'Bearer '+fake})).status,404);
  assert.equal((await post('orders',list,{...owner,'x-lrf-base':'old'})).status,412);
  assert.equal((await chef({action:'approve'})).status,400);
  const response = await chef({...cart(),day:today,buyer:'b'});
  assert.equal(response.status,200);
  const out = await response.json();
  assert.equal(out.orders.length,1);
  assert.equal(out.stock,undefined);
  const view = await (await post('orders',list,owner)).json();
  assert.equal(view.orders[0].buyer,'a');
  assert.deepEqual(await (await bucket.get(path)).json(),current);
  const decision = {input:{action:'reserve',buyer:'a',year:today.slice(0,4),revision:view.revision,key:view.orders[0].key},harvest:stock};
  const reserve = await post('orders',decision,owner);
  assert.equal(reserve.status,200);
  assert.equal((await reserve.json()).stock[0].held,12000);
  assert.equal((await (await chef({action:'menu'})).json()).orders[0].state,'reserved');
  // Taking a decision back is checked against the live link, as an approval is.
  const taken = await (await post('orders',list,owner)).json();
  const back = {input:{...decision.input,action:'reopen',revision:taken.revision},harvest:stock};
  await put({paused:'1'});
  assert.equal((await post('orders',back,owner)).status,412);
  await put();
  const reopened = await post('orders',back,owner);
  assert.equal(reopened.status,200);
  const again = await reopened.json();
  assert.equal(again.orders[0].state,'pending');
  assert.equal((await chef({action:'reopen',key:back.input.key})).status,400);
  assert.equal((await post('orders',{...decision,input:{...decision.input,revision:again.revision}},owner)).status,200);
  const state = await worker.fetch(new Request('https://sync/state',{headers:owner}),env);
  assert.equal((await state.json()).orders,true);
  const other = 'chef/links/'+'b'.repeat(43)+'.json';
  const putOther = extra=>bucket.put(other,JSON.stringify({...sheet('b'),mondays:[monday(today)]}),
    {customMetadata:{account:'b',year:today.slice(0,4),base:stamp,...extra}});
  await putOther({});
  const second = await post('chef/s/'+'b'.repeat(43)+'/orders',{input:{...cart(item(5000)),day:today}});
  assert.equal(second.status,200);
  assert.equal((await chef({...cart(item(5000)),day:today})).status,200);
  const latest = await (await post('orders',list,owner)).json();
  const rows = latest.orders.filter(o=>o.state==='pending').map(o=>({key:o.key,buyer:o.buyer,year:o.season,amounts:[4000]}));
  const group = {input:{action:'reserve-group',orders:rows,week:monday(today),revision:latest.revision},harvest:stock};
  await putOther({paused:'1'});
  assert.equal((await post('orders',{...group,sheets:[sheet('a'),sheet('b')]},owner)).status,412);
  assert.equal((await (await post('orders',list,owner)).json()).stock[0].held,12000);
  await putOther({});
  const saved = await post('orders',group,owner);
  assert.equal(saved.status,200);
  assert.equal((await saved.json()).stock[0].held,20000);
  await put({base:'stale'});
  assert.equal((await chef({action:'menu'})).status,412);
  await put({paused:'1'});
  assert.equal((await chef({action:'menu'})).status,410);
  await put({withdrawn:'1'});
  assert.equal((await chef({...cart(),day:today})).status,410);
  assert.equal((await bucket.head('plan')).etag,stamp);
});

test('three kitchens share a short pick, retaining the first hold and billing just the final weight',async()=>{
  const {chef,farm,act,saved,posts,run}=setup();
  const picked=[{...harvest[0],picked:23000}];
  const view=()=>farm({action:'list'},picked);
  await chef(cart(item(8000)),'c');
  await farm(act(await view(),'reserve'),picked,sheet('c'));
  await chef(cart(item(8000)),'b');
  await chef(cart(item(12000)));
  const pending=await view();
  assert.equal(pending.stock[0].free,15000);
  const proposal=act(pending,'reserve',{amounts:[9000]});
  const first=await farm(proposal,picked);
  assert.equal(first.stock[0].held,17000);
  assert.equal(first.orders[0].lines[0].requested,12000);
  assert.equal(first.orders[0].lines[0].approved,9000);
  assert.equal(first.orders[0].invoice,undefined);
  await assert.rejects(farm(proposal,picked));
  const request={key:first.orders[1].key,revision:first.revision,action:'reserve'};
  await assert.rejects(farm({...request,amounts:[7000]},picked,sheet('b')));
  const held=await farm({...request,amounts:[6000]},picked,sheet('b'));
  assert.equal(held.stock[0].free,0);
  assert.equal(held.orders[2].lines[0].approved,8000);
  const own=(await chef()).orders;
  assert.equal(own.length,1);
  assert.equal(own[0].lines[0].approved,9000);
  assert.equal(own[0].lines[0].requested,12000);
  const extra=[{...picked[0],picked:30000}];
  await assert.rejects(farm(act(held,'pack',{packed:[{amount:10000}]}),extra));
  const packed=await farm(act(held,'pack',{packed:[{amount:8500,loss:false}]}),picked);
  assert.equal(packed.stock[0].free,500);
  assert.equal(packed.stock[0].held,14000);
  assert.equal((await saved()).orders[0].invoice.total,1700);
  await run();await run();
  assert.equal(posts.length,1);
  assert.equal(posts[0].body.Line[0].SalesItemLineDetail.Qty,8.5);
});
test('a partial hold can skip a missing line, never bill it, and lose only held weight',async()=>{
  const {farm,chef,act,run,posts}=setup();
  await chef(cart(item(),{row:'micro_pea',unit:'tray',amount:2000,variant:'',cents:800}));
  const v=await farm();
  for(const amounts of [[],[0,0],[12300,0],[10,250],[5000,-1000],[9000,null]]) {
    await assert.rejects(farm(act(v,'reserve',{amounts})));
  }
  await assert.rejects(farm(act(v,'approve',{amounts:[9000,0]})));
  const reserved=await farm(act(v,'reserve',{amounts:[9000,0]}));
  const done=await farm(act(reserved,'pack',{packed:[{amount:8000,loss:true},{amount:0}]}));
  assert.equal(done.stock[0].other,1000);
  assert.equal(done.stock[0].free,15000);
  await run();
  assert.equal(posts[0].body.Line.length,1);
});
test('a planning sheet may not submit or approve new orders',async()=>{
  const {env,farm,chef,act}=setup();
  const plan={...sheet('a'),planning:true};
  await assert.rejects(handle(env,'/kitchen',{input:cart(),sheet:plan},now));
  await chef(cart());
  const v=await farm();
  await assert.rejects(farm(act(v,'reserve'),harvest,plan));
  const read=await handle(env,'/kitchen',{input:{action:'menu'},sheet:plan},now);
  assert.ok(read.weeks.every(w=>!w.items.length));
  assert.equal(read.orders[0].state,'pending');
});

test('dispatch is grower only, after packing, one status change with no new invoice',async()=>{
  const {farm,chef,act,run,saved,posts}=setup();
  await chef(cart());
  let v=await farm();
  await assert.rejects(farm(act(v,'dispatch')));
  v=await farm(act(v,'reserve'));
  await assert.rejects(farm(act(v,'dispatch')));
  v=await farm(act(v,'pack',{packed:[{amount:8500,loss:false}]}));
  await run();
  v=await farm();
  const order=(await saved()).orders[0];
  const command=act(v,'dispatch');
  await assert.rejects(chef(command));
  const out=await farm(command);
  await assert.rejects(farm(command));
  await assert.rejects(farm(act(out,'dispatch')));
  await run();
  assert.equal(posts.length,1);
  assert.equal(posts[0].body.Line[0].Amount,17);
  assert.deepEqual((await saved()).orders[0].invoice,order.invoice);
  assert.equal(out.orders[0].dispatchedAt,now);
  const mine=(await chef()).orders[0];
  assert.equal(mine.dispatchedAt,now);
  assert.equal(mine.lines[0].final,8500);
  assert.equal(mine.invoice,undefined);
  assert.equal((await chef(undefined,'b')).orders.length,0);
  assert.deepEqual(out.stock,v.stock);
});
test('a corrected harvest reveals a shortfall on a final order without rewriting the invoice',async()=>{
  const {farm,chef,act,saved}=setup();
  await chef(cart());
  const done=await farm(act(await farm(),'approve'));
  const original=await saved();
  const corrected=[{...harvest[0],picked:10000}];
  const view=await farm(undefined,corrected);
  assert.equal(ui.pickTotals(view)[0].need,2000);
  assert.equal(ui.uncovered(view)[0].orders[0].key,done.orders[0].key);
  await assert.rejects(farm(act(view,'dispatch'),corrected));
  assert.deepEqual(await saved(),original);
  assert.equal((await farm(act(view,'dispatch'))).orders[0].dispatchedAt,now);
});

test('one weekly save rechecks every link, rejects partial sets and holds all quantities or none',async()=>{
  const {env,chef,farm,saved,run,posts} = setup();
  await chef(cart(),'a');
  await chef(cart(),'b');
  await chef(cart(item(4000)),'a');
  const first = await farm();
  const rows = first.orders.map(o=>({key:o.key,buyer:o.buyer,year:o.season,amounts:[o.lines[0].requested/2]}));
  const both = [sheet('a'),sheet('b')];
  const attempt = (orders,sheets=both) => handle(env,'/farm',{
    input:{action:'reserve-group',week,revision:first.revision,orders},sheets,harvest
  },now);
  const initial = await saved();
  await assert.rejects(attempt(rows.slice(1)),{status:409});
  await assert.rejects(attempt([rows[0],rows[0],rows[2]]),{status:409});
  await assert.rejects(attempt(rows,[sheet('a')]),{status:412});
  await assert.rejects(attempt(rows.map((r,i)=>i ? r : {...r,buyer:'b'})),{status:409});
  await assert.rejects(attempt(rows.map((r,i)=>i===2 ? {...r,amounts:[0]} : r)));
  await assert.rejects(attempt(rows.map((r,i)=>({...r,amounts:[i ? 12000 : 4000]}))),{status:409});
  assert.deepEqual(await saved(),initial);
  assert.deepEqual(await farm({action:'summary'}),{pending:3,packing:0,ready:0,attention:0,nextPack:null});
  await assert.rejects(chef({action:'summary'}));
  const racing = await Promise.allSettled(Array.from({length:8},()=>attempt(rows)));
  assert.equal(racing.filter(r=>r.status==='fulfilled').length,1);
  const view = await farm();
  assert.equal(view.revision,first.revision+1);
  assert.equal(view.stock[0].held,14000);
  assert.deepEqual(view.summary,{pending:0,packing:3,ready:0,attention:0,nextPack:day});
  assert.equal((await chef(undefined,'b')).orders[0].lines[0].approved,6000);
  await run();
  assert.equal(posts.length,0);
});

test('after an ambiguous post the retry window expires without another invoice',async()=>{
  const {chef,farm,act,run,posts,send} = setup();
  await chef(cart());
  await farm(act(await farm(),'approve'));
  await run(async (url,opt)=>{
    const reply = await send(url,opt);
    if (url.includes('/invoice?')) throw Error('Reply was lost');
    return reply;
  });
  assert.equal(posts.length,1);
  await run(send,now+86400000);
  assert.equal(posts.length,1);
  const view = await farm();
  assert.equal(view.summary.attention,1);
  assert.equal(view.summary.ready,1);
  assert.equal(view.orders[0].invoice.state,'check');
});

test('a returned invoice in an unexpected currency is held with its receipt for manual review',async()=>{
  const {chef,farm,act,run,send} = setup();
  await chef(cart());
  await farm(act(await farm(),'approve'));
  await run(async (url,opt)=>{
    assert.equal(opt.redirect,'manual');
    const result = await (await send(url,opt)).json();
    if (result.Invoice) result.Invoice.CurrencyRef = {value:'CAD'};
    return Response.json(result);
  });
  const view = await farm();
  assert.equal(view.orders[0].invoice.id,'5');
  assert.equal(view.orders[0].invoice.state,'check');
  await assert.rejects(farm(act(view,'retry')),{status:409});
});

test('one accepted message per event, single private destination and no billing side effects',async()=>{
  const {chef,farm,act,run,env,posts,saved}=setup();
  const seen=[];
  Object.assign(env,{ORDER_NOTIFY_TO:'desk@example.invalid',ORDER_FROM:'orders@example.invalid',
    EMAIL:{send:async m=>{seen.push(m);return {messageId:'accepted'};}}});
  const req={...cart(),note:'Private text',to:'other@example.invalid'};
  await chef(req);
  const receipt=await chef(req);
  assert.doesNotMatch(JSON.stringify(receipt),/desk@|outbox|notices/);
  const v=await farm();
  await farm(act(v,'reserve'));
  const w=await farm();
  await farm(act(w,'pack',{packed:[{amount:9750}]}));
  await run();
  const {sendPending}=await import('../worker/orders/service.mjs');
  const before=await saved();
  await sendPending(env);
  await sendPending(env);
  assert.equal(seen.length,4);
  assert.equal(posts.length,1);
  assert.equal((await farm()).mail.accepted,4);
  assert.equal((await saved()).revision,before.revision);
  assert.match(seen[2].text,/9.75 lb \(requested 12 lb\)/);
  assert.match(seen[3].text,/Invoice #202/);
  assert.match(seen[3].text,/Total · \$19.50/);
  for (const m of seen) {
    assert.equal(m.to,env.ORDER_NOTIFY_TO);
    assert.deepEqual(Object.keys(m).sort(),['from','subject','text','to']);
    assert.doesNotMatch(m.text,/Private text|other@example/);
  }
});

test('a private sender claims a snapshot once, even with racing polls and a lost acknowledgment',async()=>{
  const {chef,farm,env}=setup();
  const service=(await import('../worker/orders/service.mjs')).default;
  const key='a'.repeat(43);
  const pin=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key));
  env.MAIL_SENDER_SHA256=Buffer.from(pin).toString('hex');
  env.ORDER_NOTIFY_TO='farm@example.invalid';
  const relay=(action,receipt='',secret=key,inbox=env.ORDER_NOTIFY_TO)=>worker.fetch(new Request('https://sync/order-mail',{
    method:'POST',headers:{'x-order-mail':secret,'x-order-action':action,'x-order-inbox':inbox,'x-order-receipt':receipt}
  }),{ORDERS:{fetch:(u,init)=>service.fetch(new Request(u,init),env,{})}});
  await chef(cart());
  assert.equal((await relay('claim','','x'.repeat(43))).status,403);
  assert.equal((await relay('claim','',key,'other@example.invalid')).status,403);
  assert.equal((await relay('verify')).status,200);
  const results=await Promise.all(Array.from({length:8},async()=>await (await relay('claim')).json()));
  const claims=results.filter(x=>x.receipt);
  assert.equal(claims.length,1);
  assert.match(claims[0].text,/Order requested/);
  assert.equal((await relay('accepted','unknown')).status,409);
  assert.equal((await relay('accepted',claims[0].receipt)).status,200);
  assert.equal((await relay('accepted',claims[0].receipt)).status,409);
  assert.equal((await farm()).mail.accepted,1);
  assert.equal((await farm()).mail.pending,0);
});

test('secondary harvest units match the published crop without counting the same weekly SKU twice',async()=>{
  const {farm}=setup();
  const entry={date:day,plantingId:'row',cropId:'tom',marketable:7.25,unit:'lb'};
  const app={state:{engine:{planting:()=>({}),crop:()=>({}),unitOf:()=>'each'}},harvestEntries:()=>[entry]};
  const source={kept:()=>({rows:[entry]}),useOf:()=>({personal:false})};
  const stock=ui.harvestOf(app,source);
  assert.deepEqual(stock,[{...harvest[0],row:'tom__lb',picked:7250}]);
  assert.equal((await farm({action:'list'},stock)).stock[0].free,7250);
  await assert.rejects(farm({action:'list'},[...stock,harvest[0]]));
});

test('review 12 lb and deny two trays before picking, then charge only the 10 lb packed', async () => {
  const {farm,chef,act,run,posts}=setup();
  const reason='Below quality standards';
  await chef(cart(item(),{row:'micro_pea',unit:'tray',amount:2000,variant:'',cents:800}));
  const v=await farm(undefined,[]);
  const review={amounts:[12000,0],decisions:['approve',reason]};
  for (const decisions of [['approve'],['approve','approve'],['approve','Other'],[reason,reason]]) {
    await assert.rejects(farm(act(v,'reserve',{...review,decisions}),[]));
  }
  await assert.rejects(farm(act(v,'reserve',{...review,fixed:true}),[]));
  const held=await farm(act(v,'reserve',review),[]);
  assert.equal(held.stock[0].held,0);
  assert.equal(held.stock[0].needed,12000);
  assert.deepEqual(ui.pickTotals(held).map(g=>[g.row,g.need]),[['tom',12000]]);
  assert.equal(ui.deliveryDays(held)[0].cents,2400);
  const mine=await chef();
  const denied=mine.orders[0].lines[1];
  assert.deepEqual([denied.requested,denied.approved,denied.reservationReason],[2000,0,reason]);
  assert.equal(mine.weeks[0].items.find(i=>i.row==='micro_pea').remaining,4000);
  assert.equal((await chef(undefined,'b')).orders.length,0);
  await run();
  assert.equal(posts.length,0);
  const pack=n=>act(held,'pack',{packed:[{amount:10000},{amount:n}]});
  await assert.rejects(farm(pack(0),[]));
  await assert.rejects(farm(pack(1000)));
  const done=await farm(pack(0));
  assert.equal(done.stock[1].free,4000);
  assert.equal(done.stock[0].free,14000);
  await run();
  assert.equal(posts.length,1);
  assert.deepEqual(posts[0].body.Line.map(l=>[l.SalesItemLineDetail.Qty,l.Amount]),[[10,20]]);
});

test('an earlier delivery has first call on picked stock after fixed holds, regardless of approval order', async () => {
  const {farm,chef,act}=setup();
  const picked=[{...harvest[0],picked:12000}];
  await chef(cart(item(2000)));
  await farm(act(await farm(),'reserve',{amounts:[2000],decisions:['approve'],fixed:true}),picked);
  const review={amounts:[8000],decisions:['approve']};
  await chef({...cart(item(8000)),day:'2027-08-11'},'b');
  const later=await farm(act(await farm(),'reserve',review),picked,sheet('b'));
  await chef(cart(item(8000)));
  const v=await farm(act(await farm(),'reserve',review),picked);
  const [g]=ui.pickTotals(v);
  assert.equal(g.need,6000);
  assert.deepEqual(g.approvedOrders.map(o=>o.key),[later.orders[0].key]);
  assert.deepEqual([v.stock[0].held,v.stock[0].free],[12000,0]);
  const pack=(view,n)=>act(view,'pack',{key:later.orders[0].key,packed:[{amount:n}]});
  await assert.rejects(farm(pack(v,3000),picked));
  const done=await farm(pack(v,2000),picked);
  assert.equal(ui.pickTotals(done).length,0);
  assert.equal(done.stock[0].held,10000);
  assert.equal(done.stock[0].free,0);
});

test('deny every product with a reason and release the whole request without an invoice', async () => {
  const {farm,chef,act,run,posts}=setup();
  await chef(cart());
  const v=await farm();
  await assert.rejects(farm(act(v,'decline',{decisions:['approve']})));
  const done=await farm(act(v,'decline',{decisions:['Short harvest']}));
  assert.equal((await chef()).orders[0].lines[0].declineReason,'Short harvest');
  assert.equal(ui.pickTotals(done).length,0);
  assert.equal(done.stock[0].free,24000);
  await run();
  assert.equal(posts.length,0);
});

test('background QuickBooks drain keeps book revision so immediate dispatch and next-crate pack succeed', async () => {
  const {farm,chef,act,run,send,posts,saved}=setup();
  await chef(cart(item(6000)),'a');
  await chef(cart(item(6000)),'b');
  let v=await farm();
  const orderA=v.orders.find(o=>o.buyer==='a');
  const orderB=v.orders.find(o=>o.buyer==='b');
  v=await farm(act(v,'reserve',{key:orderA.key}),harvest,sheet('a'));
  v=await farm(act(v,'reserve',{key:orderB.key}),harvest,sheet('b'));
  const packedA=await farm(act(v,'pack',{key:orderA.key,packed:[{amount:6000}]}));
  await run();
  assert.equal(posts.length,1);
  assert.equal((await saved()).revision,packedA.revision);
  const dispatchedA=await farm(act(packedA,'dispatch',{key:orderA.key}));
  assert.equal(dispatchedA.orders.find(o=>o.key===orderA.key).dispatchedAt,now);
  assert.equal(dispatchedA.orders.find(o=>o.key===orderA.key).invoice.number,'202');

  const packedB=await farm(act(dispatchedA,'pack',{key:orderB.key,packed:[{amount:6000}]}));
  let releaseInvoice;
  const inflight=new Promise(resolve=>{releaseInvoice=resolve;});
  let postingStarted;
  const waitPosting=new Promise(resolve=>{postingStarted=resolve;});
  const draining=run(async (url,options)=>{
    if (url.includes('/invoice?')) {
      postingStarted();
      await inflight;
    }
    return send(url,options);
  });
  await waitPosting;
  assert.equal((await saved()).revision,packedB.revision);
  const dispatchedB=await farm(act(packedB,'dispatch',{key:orderB.key}));
  releaseInvoice();
  await draining;
  assert.equal(posts.length,2);
  const afterB=await saved();
  assert.equal(afterB.revision,dispatchedB.revision);
  assert.equal(afterB.orders.find(o=>o.key===orderB.key).dispatchedAt,now);
  assert.equal(afterB.orders.find(o=>o.key===orderB.key).invoice.state,'created');

  await chef(cart(item(4000)),'a');
  const beforeApprove=await farm();
  const orderC=beforeApprove.orders.find(o=>o.state==='pending');
  const approvedC=await farm(act(beforeApprove,'approve',{key:orderC.key}),harvest,sheet('a'));
  await run(async (url,options)=>{
    const res=await send(url,options);
    if (url.includes('/invoice?')) throw Error('Lost reply');
    return res;
  });
  assert.equal((await saved()).revision,approvedC.revision);
  await run(send,now+86400000);
  assert.equal((await saved()).revision,approvedC.revision);
  assert.equal((await farm()).orders.find(o=>o.key===orderC.key).invoice.state,'check');
  const dispatchedC=await farm(act(approvedC,'dispatch',{key:orderC.key}));
  assert.equal(dispatchedC.orders.find(o=>o.key===orderC.key).dispatchedAt,now);
});

test('concurrent background drain ETag writes never fail a grower press or double-post an invoice', async () => {
  const {env,farm,chef,act,run,posts,saved}=setup();
  await chef(cart(item(6000)),'a');
  await chef(cart(item(6000)),'b');
  let v=await farm();
  const orderA=v.orders.find(o=>o.buyer==='a');
  const orderB=v.orders.find(o=>o.buyer==='b');
  v=await farm(act(v,'reserve',{key:orderA.key}),harvest,sheet('a'));
  v=await farm(act(v,'reserve',{key:orderB.key}),harvest,sheet('b'));
  const packedA=await farm(act(v,'pack',{key:orderA.key,packed:[{amount:6000}]}));

  const realGet=env.BOOK.get;
  let injectDrain=true;
  env.BOOK.get=async k=>{
    const obj=await realGet(k);
    if (injectDrain && k==='orders/v1') {
      injectDrain=false;
      await run();
    }
    return obj;
  };
  let dispatchedA;
  await assert.doesNotReject(async ()=>{
    dispatchedA=await farm(act(packedA,'dispatch',{key:orderA.key}));
  });
  env.BOOK.get=realGet;
  assert.equal(posts.length,1);
  assert.equal(dispatchedA.orders.find(o=>o.key===orderA.key).dispatchedAt,now);
  assert.equal(dispatchedA.orders.find(o=>o.key===orderA.key).invoice.state,'created');

  const packedB=await farm(act(dispatchedA,'pack',{key:orderB.key,packed:[{amount:6000}]}));
  await Promise.all([run(),run()]);
  assert.equal(posts.length,2);
  assert.equal((await saved()).revision,packedB.revision);

  await chef(cart(item(4000)),'a');
  const pendingC=(await farm()).orders.find(o=>o.state==='pending');
  const approvedC=await farm(act(await farm(),'approve',{key:pendingC.key}),harvest,sheet('a'));
  let injectDispatch=true;
  env.BOOK.get=async k=>{
    const obj=await realGet(k);
    if (injectDispatch && k==='orders/v1') {
      injectDispatch=false;
      await farm(act(approvedC,'dispatch',{key:pendingC.key}));
    }
    return obj;
  };
  await run();
  env.BOOK.get=realGet;
  assert.equal(posts.length,3);
  const finalBook=await saved();
  const savedC=finalBook.orders.find(o=>o.key===pendingC.key);
  assert.equal(savedC.dispatchedAt,now);
  assert.equal(savedC.invoice.state,'created');
  assert.equal(finalBook.revision,approvedC.revision+1);

  await chef(cart(item(2000)),'b');
  const pendingD=(await farm()).orders.find(o=>o.state==='pending');
  await farm(act(await farm(),'approve',{key:pendingD.key}),harvest,sheet('b'));
  let injectKitchenDrain=true;
  env.BOOK.get=async k=>{
    const obj=await realGet(k);
    if (injectKitchenDrain && k==='orders/v1') {
      injectKitchenDrain=false;
      await run();
    }
    return obj;
  };
  await assert.doesNotReject(()=>chef(cart(item(2000)),'a'));
  env.BOOK.get=realGet;
  assert.equal(posts.length,4);
});

test('an error is said over the orders already on the page, and only a first load shows none',async()=>{
  const {farm,chef,act}=setup();
  await chef(cart(item(12000)),'a');
  const reserved=await farm(act(await farm(),'reserve'),harvest,sheet('a'));
  const host={inert:false,isConnected:true,innerHTML:'',classList:{ add(){} },closest:()=>null,querySelector:()=>null,querySelectorAll:()=>[]};
  const press=go=>host.onclick({target:{closest:()=>({dataset:{go},disabled:false})}});
  let next=async()=>structuredClone(reserved);
  const source={};
  await ui.mount(host,input=>next(input),source);
  assert.match(host.innerHTML,/Kitchen a/);
  next=async()=>{ throw Error('Orders changed. Refresh before deciding.'); };
  await press('pack');
  assert.match(host.innerHTML,/Orders changed\. Refresh before deciding\./);
  assert.match(host.innerHTML,/Kitchen a/);
  next=async()=>{ throw Error('Temporary disconnect'); };
  await source.resume();
  assert.match(host.innerHTML,/Temporary disconnect/);
  assert.match(host.innerHTML,/Kitchen a/);
  const cold={...host,innerHTML:''};
  await ui.mount(cold,next);
  assert.match(cold.innerHTML,/Temporary disconnect/);
  assert.match(cold.innerHTML,/Refresh orders/);
});

const heads = () => {
  const s = sheet('a');
  s.crops[0] = {...s.crops[0],unit:'head',price:2.75,weekly:[105]};
  return s;
};
const lettuce = n => ({action:'submit',id:crypto.randomUUID(),day,items:[{row:'tom',variant:'',unit:'head',amount:n*1000,cents:275}]});
test('a declined order of 40 heads goes back to review and holds its share again, unless the share is taken',async()=>{
  const {env,saved} = setup();
  const s = heads();
  const chef = input => handle(env,'/kitchen',{input,sheet:s},now);
  const farm = (input={action:'list'}) => handle(env,'/farm',{input,harvest:[],sheet:s},now);
  const act = async (key,action,more={}) => farm({action,key,revision:(await farm()).revision,...more});
  const left = async () => (await chef({action:'menu'})).weeks[0].items.find(i=>i.row==='tom').remaining;
  await chef(lettuce(40));
  const asked = (await saved()).orders[0], key = asked.key;
  await act(key,'decline',{decisions:['Short harvest']});
  assert.equal(await left(),105000);
  await act(key,'reopen');
  assert.equal(await left(),65000);
  const o = (await saved()).orders[0];
  assert.equal(o.state,'pending');
  assert.deepEqual(o.lines,asked.lines);
  for (const gone of ['approvedAt','declinedAt','planned']) assert.equal(gone in o,false);
  await assert.rejects(act(key,'reopen'),{status:409});

  await act(key,'decline');
  await chef(lettuce(80));
  const before = await saved();
  await assert.rejects(act(key,'reopen'),e=>e.status===409 && /share no longer covers Tomato/.test(e.message));
  assert.deepEqual(await saved(),before);
  // 65 heads is the most that can stand beside the 40.
  await act((await farm()).orders[0].key,'decline');
  await chef(lettuce(65));
  await assert.doesNotReject(act(key,'reopen'));
  assert.equal(await left(),0);
});
test('a reduced approval taken back needs room for the whole request, and frees what it held',async()=>{
  const {chef,farm,act,saved} = setup();
  await chef(cart(item(12000),{row:'micro_pea',unit:'tray',amount:2000,variant:'',cents:800}));
  const v = await farm();
  const held = await farm(act(v,'reserve',{amounts:[5000,0],decisions:['approve','Below quality standards'],fixed:true}));
  assert.equal(held.stock.find(s=>s.row==='tom').held,5000);
  await chef(cart(item(10000)));
  const first = (await farm()).orders.at(-1).key;
  await assert.rejects(farm(act(await farm(),'reopen',{key:first})),{status:409});
  await farm(act(await farm(),'decline'));
  const view = await farm(act(await farm(),'reopen',{key:first}));
  const o = view.orders.find(x=>x.key===first);
  assert.equal(o.state,'pending');
  assert.ok(o.lines.every(l=>!('approved' in l) && !('sku' in l) && !('reservationReason' in l)));
  assert.equal(view.stock.find(s=>s.row==='tom').held,0);
  // and the same order can be decided again
  assert.equal((await farm(act(view,'reserve',{key:first,amounts:[12000,2000],decisions:['approve','approve']}))).orders.find(x=>x.key===first).state,'reserved');
  assert.equal((await saved()).orders.at(-1).planned,true);
  // A fixed share after that keeps its stock whatever the delivery order: nothing of the first approval lingers.
  await farm(act(await farm(),'reopen',{key:first}));
  const fixed = await farm(act(await farm(),'reserve',{key:first,amounts:[4000,1000],decisions:['approve','approve'],fixed:true}));
  assert.equal(fixed.orders.find(x=>x.key===first).planned,false);
  assert.equal(fixed.stock.find(s=>s.row==='tom').byDay,undefined);
});
test('a packed or sent order, a stale page and another kitchen’s link cannot take a decision back',async()=>{
  const {chef,farm,act,saved} = setup();
  await chef(cart());
  const v = await farm();
  await farm(act(v,'reserve'));
  await assert.rejects(farm(act(v,'reopen')),{status:409});
  await assert.rejects(farm(act(await farm(),'reopen'),harvest,sheet('b')),{status:412});
  await assert.rejects(farm(act(await farm(),'reopen'),harvest,null),{status:412});
  await farm(act(await farm(),'pack',{packed:[{amount:12000}]}));
  const packed = await saved();
  await assert.rejects(farm(act(await farm(),'reopen')),e=>e.status===409 && /packed/.test(e.message));
  assert.deepEqual(await saved(),packed);
  await farm(act(await farm(),'dispatch'));
  await assert.rejects(farm(act(await farm(),'reopen')),{status:409});
});
test('an unsent notice of the undone decision is withdrawn, a sent one is corrected once, and the next answer is told',async()=>{
  const {env,chef,farm,act,saved} = setup();
  const seen = [];
  const {sendPending} = await import('../worker/orders/service.mjs');
  const mail = {ORDER_NOTIFY_TO:'desk@example.invalid',ORDER_FROM:'orders@example.invalid',
    EMAIL:{send:async m=>{seen.push(m.subject);return {messageId:'accepted'};}}};
  const kinds = async () => ((await saved()).outbox || []).map(j=>j.subject.replace('[Ordering test] ','').split(' ·')[0]);
  await chef(cart());
  await farm(act(await farm(),'decline'));
  await farm(act(await farm(),'reopen'));
  assert.deepEqual(await kinds(),['Order requested']);

  await farm(act(await farm(),'reserve'));
  Object.assign(env,mail);
  await sendPending(env);
  assert.equal(seen.length,2);
  for (const k of Object.keys(mail)) delete env[k];
  // sent as reserved, then declined unsent, then taken back: the desk was last told it was reserved
  await farm(act(await farm(),'decline'));
  await farm(act(await farm(),'reopen'));
  assert.deepEqual(await kinds(),['Order back in review']);
  assert.match((await saved()).outbox[0].text,/earlier answer no longer stands/);
  await farm(act(await farm(),'reserve'));
  await farm(act(await farm(),'reopen'));
  assert.deepEqual(await kinds(),['Order back in review']);
  await farm(act(await farm(),'reserve'));
  assert.deepEqual(await kinds(),['Order back in review','Reservation confirmed']);
  const ids = (await saved()).outbox.map(j=>j.id);
  assert.equal(new Set(ids).size,ids.length);
  Object.assign(env,mail);
  await sendPending(env);
  assert.equal(seen.length,4);
  assert.match(seen[3],/Reservation confirmed/);
});
test('a notice already on its way when its decision is undone is corrected, and its receipt never drops the next one',async()=>{
  const {env,chef,farm,act,saved} = setup();
  const {sendPending} = await import('../worker/orders/service.mjs');
  await chef(cart());
  let during = async()=>{};
  const seen = [];
  Object.assign(env,{ORDER_NOTIFY_TO:'desk@example.invalid',ORDER_FROM:'orders@example.invalid',
    EMAIL:{send:async m=>{seen.push(m.subject);const go=during;during=async()=>{};await go();return {messageId:'accepted'};}}});
  await sendPending(env);
  await farm(act(await farm(),'reserve'));
  during = async()=>{
    await farm(act(await farm(),'reopen'));
    await farm(act(await farm(),'reserve'));
  };
  await sendPending(env);
  assert.deepEqual(seen.map(s=>s.replace('[Ordering test] ','').split(' ·')[0]),
    ['Order requested','Reservation confirmed','Order back in review','Reservation confirmed']);
  assert.equal((await saved()).outbox.length,0);
});

// The grower's own sign-in, against a made-up Intuit. No request leaves the process.
function signedOut({production=false}={}) {
  const env = {BOOK:fakeBucket().bucket,QBO_SANDBOX_ID:'trial',QBO_SANDBOX_SECRET:'trial-secret',...(production?{QBO_CLIENT_ID:'real',QBO_CLIENT_SECRET:'real-secret'}:{})};
  const calls = [], mails = [];
  const intuit = {company:'Example Farm',mail:200,lastInvoice:{SalesTermRef:{value:'3'},AllowOnlineCreditCardPayment:true,AllowOnlineACHPayment:true}};
  const send = async (url,options={}) => {
    calls.push({url,options});
    const u = new URL(url), q = u.searchParams.get('query') || '';
    if (u.pathname.endsWith('/revoke')) return Response.json({});
    if (u.pathname.endsWith('/tokens/bearer')) return Response.json({access_token:'tok-access',refresh_token:'tok-refresh',expires_in:3600});
    if (u.pathname.includes('/companyinfo/')) return Response.json({CompanyInfo:{CompanyName:intuit.company}});
    if (u.pathname.endsWith('/pdf')) return new Response('%PDF-1.4 made up',{headers:{'content-type':'application/pdf'}});
    if (u.pathname.endsWith('/send')) { mails.push(u); if (intuit.mail==='lost') throw Error('lost'); return Response.json({},{status:intuit.mail}); }
    if (/from Customer/.test(q)) return Response.json({QueryResponse:{Customer:[
      {Id:'40',DisplayName:'KITCHEN A LLC',PrimaryEmailAddr:{Address:'books@a.example'}},{Id:'41',DisplayName:'Someone Else'}]}});
    if (/from Item/.test(q)) return Response.json({QueryResponse:{Item:[{Id:'3',Name:'Vegetables'},{Id:'4',Name:'Flowers'},{Id:'6',Name:'Microgreens'}]}});
    if (/from Invoice/.test(q)) return Response.json({QueryResponse:{Invoice:[intuit.lastInvoice]}});
    const b = JSON.parse(options.body);
    return Response.json({Invoice:{Id:'5',DocNumber:'202',CustomerRef:b.CustomerRef,TotalAmt:b.Line.reduce((n,l)=>n+l.Amount,0)}});
  };
  const farm = (input={action:'list'}) => handle(env,'/farm',{input,harvest,sheet:sheet('a'),origin:'https://sync.example'},now,send);
  const chef = input => handle(env,'/kitchen',{input,sheet:sheet('a')},now,send);
  const back = (more={},at=now) => callback(env,{code:'once',realmId:'100',...more},at,send);
  const signIn = async (more) => { const {go} = (await farm({action:'qb-connect'})).qb; return back({state:new URL(go).searchParams.get('state'),...more}); };
  const settle = (more={}) => farm({action:'qb-save',company:intuit.company,customers:{a:'40'},items:{veg:'3',micro:'6'},kitchens:[{id:'a',name:'Kitchen A'}],...more});
  const invoices = () => calls.filter(c=>/\/invoice\?requestid=/.test(c.url)).map(c=>({url:c.url,body:JSON.parse(c.options.body)}));
  const bill = async () => {
    await chef(cart());
    const v = await farm();
    await farm({action:'approve',key:v.orders[0].key,revision:v.revision});
    await drain(env,send,now);
    return farm();
  };
  return {env,calls,mails,intuit,send,farm,chef,back,signIn,settle,invoices,bill};
}
test('signing in opens Intuit with a one-time state, and nothing can be billed until the company is confirmed',async()=>{
  const {farm,back,signIn,settle,env} = signedOut();
  assert.equal((await farm()).mode,'off');
  const go = new URL((await farm({action:'qb-connect'})).qb.go), state = go.searchParams.get('state');
  assert.equal(go.origin+go.pathname,'https://appcenter.intuit.com/connect/oauth2');
  assert.equal(go.searchParams.get('redirect_uri'),'https://sync.example/quickbooks/callback');
  assert.doesNotMatch(String(go),/trial-secret/);
  assert.equal(await back({state:'guess'}),false);
  assert.equal(await back({state},now+600001),false);
  assert.equal(await back({state,realmId:'../1'}),false);
  assert.equal(await back({state}),true);
  assert.equal(await back({state}),false);
  let v = await farm({action:'qb',kitchens:[{id:'a',name:'Kitchen A'}]});
  assert.equal(v.mode,'off');
  assert.deepEqual([v.qb.signedIn,v.qb.confirmed,v.qb.company,v.qb.mode],[true,false,'Example Farm','sandbox']);
  assert.deepEqual([v.qb.kitchens[0].likely,v.qb.kitchens[0].customer,v.qb.items.veg.likely,v.qb.items.micro.likely],['40','','3','6']);
  assert.doesNotMatch(JSON.stringify(v),/trial-secret|tok-access|tok-refresh|"100"/);
  await assert.rejects(settle({company:'Another'}),/which company/);
  await assert.rejects(settle({customers:{a:'999'}}),/Choose a customer/);
  v = await settle();
  assert.deepEqual([v.mode,v.billTo.a,v.qb.confirmed],['sandbox','books@a.example',true]);
  assert.equal((await env.BOOK.get('orders/v1')),null);
});
test('a kitchen is billed as before: general item, crop in words, its usual terms and pay buttons',async()=>{
  const {signIn,settle,bill,invoices} = signedOut();
  await signIn(); await settle();
  const v = await bill();
  assert.equal(v.orders[0].invoice.state,'created');
  const [{url,body}] = invoices();
  assert.match(url,/^https:\/\/sandbox-quickbooks\.api\.intuit\.com\/v3\/company\/100\/invoice\?requestid=/);
  assert.equal(body.CustomerRef.value,'40');
  assert.deepEqual([body.Line[0].Description,body.Line[0].SalesItemLineDetail.ItemRef.value,body.Line[0].Amount],['Tomato · lb','3',24]);
  assert.deepEqual([body.SalesTermRef?.value,body.BillEmail.Address,body.AllowOnlineCreditCardPayment,body.AllowOnlineACHPayment],['3','books@a.example',true,true]);
});
test('a tray of microgreens goes under Microgreens, and a crop with no item is held',async()=>{
  const {signIn,settle,chef,farm,env,send,invoices} = signedOut();
  await signIn(); await settle({items:{micro:'6'}});
  await chef(cart({row:'micro_pea',unit:'tray',variant:'',cents:800,amount:2000}));
  let v = await farm();
  await farm({action:'approve',key:v.orders[0].key,revision:v.revision});
  await drain(env,send,now);
  assert.equal(invoices().length,1);
  assert.equal(invoices()[0].body.Line[0].SalesItemLineDetail.ItemRef.value,'6');
  await chef(cart()); v = await farm();
  v = await farm({action:'approve',key:v.orders[0].key,revision:v.revision});
  assert.equal(v.orders[0].invoice.state,'check');
});
test('the invoice PDF is read through the service, and one press mails it once to the address shown',async()=>{
  const {signIn,settle,bill,farm,mails,intuit} = signedOut();
  await signIn(); await settle();
  let v = await bill();
  const key = v.orders[0].key, send = more => farm({action:'invoice-send',key,revision:v.revision,to:'books@a.example',...more});
  assert.equal(atob((await farm({action:'invoice-pdf',key})).pdf).slice(0,5),'%PDF-');
  await assert.rejects(send({to:'other@b.example'}),/address changed/);
  assert.equal(mails.length,0);
  v = await send();
  assert.equal(v.orders[0].invoice.mail.state,'sent');
  assert.equal(mails[0].searchParams.get('sendTo'),'books@a.example');
  assert.equal(v.orders[0].invoice.mail.lease,undefined);
  await assert.rejects(send(),/already sent/);
  await assert.rejects(send({again:true}),/already sent/);
  assert.equal(mails.length,1);
  assert.equal(intuit.mail,200);
});
test('two presses mail once, and a lost answer is never repeated by itself',async()=>{
  const {signIn,settle,bill,farm,mails,intuit,env,send:fetcher} = signedOut();
  await signIn(); await settle();
  let v = await bill();
  intuit.mail = 'lost';
  const press = () => farm({action:'invoice-send',key:v.orders[0].key,revision:v.revision,to:'books@a.example'});
  const both = await Promise.allSettled([press(),press()]);
  assert.equal(both.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(mails.length,1);
  await drain(env,fetcher,now+300000);
  v = await farm();
  assert.equal(v.orders[0].invoice.mail.state,'check');
  await assert.rejects(press(),/already sent/);
  assert.equal(mails.length,1);
});
test('an address QuickBooks refuses can be tried again',async()=>{
  const {signIn,settle,bill,farm,mails,intuit} = signedOut();
  await signIn(); await settle();
  let v = await bill();
  intuit.mail = 400;
  const press = () => farm({action:'invoice-send',key:v.orders[0].key,revision:v.revision,to:'books@a.example'});
  v = await press();
  assert.equal(v.orders[0].invoice.mail.state,'failed');
  intuit.mail = 200;
  assert.equal((await press()).orders[0].invoice.mail.state,'sent');
  assert.equal(mails.length,2);
});
test('the real keys end the trial: sign in again, confirm again, and no trial invoice is made in the real books',async()=>{
  const {env,signIn,settle,farm,invoices,bill} = signedOut();
  await signIn(); await settle();
  const t = await farm({action:'qb-test'});
  assert.equal(t.qb.test.number,'202');
  assert.equal(t.orders.length,0);
  assert.equal(invoices()[0].body.Line[1].Amount,12.94);
  Object.assign(env,{QBO_CLIENT_ID:'real',QBO_CLIENT_SECRET:'real-secret'});
  assert.equal((await farm()).mode,'off');
  await signIn({realmId:'200'});
  assert.equal((await farm()).mode,'off');
  await settle();
  assert.equal((await farm()).mode,'production');
  await assert.rejects(farm({action:'qb-test'}),/only in the QuickBooks sandbox/);
  await bill();
  assert.match(invoices().at(-1).url,/^https:\/\/quickbooks\.api\.intuit\.com\/v3\/company\/200\//);
});
test('signing in to another company clears the matches, the same one keeps them, and disconnecting stops billing',async()=>{
  const {signIn,settle,farm,calls,back,env} = signedOut();
  await signIn(); await settle();
  const again = new URL((await farm({action:'qb-connect'})).qb.go).searchParams.get('state');
  assert.deepEqual([await back({state:again}),await back({state:again})],[true,false]);
  assert.equal((await farm()).mode,'sandbox');
  let v = await farm({action:'qb-disconnect'});
  assert.equal(v.mode,'off');
  assert.ok(calls.some(c=>c.url.endsWith('/revoke')));
  assert.ok(!await env.BOOK.get('oauth/sandbox/100/trial'));
  await signIn();
  v = await farm({action:'qb',kitchens:[{id:'a',name:'Kitchen A'}]});
  assert.deepEqual([v.mode,v.qb.kitchens[0].customer],['off','40']);
  await signIn({realmId:'300'});
  v = await farm({action:'qb',kitchens:[{id:'a',name:'Kitchen A'}]});
  assert.deepEqual([v.mode,v.qb.kitchens[0].customer],['off','']);
});
test('saving one kitchen leaves the others matched',async()=>{
  const {signIn,settle,farm} = signedOut();
  await signIn(); await settle();
  const two = [{id:'a',name:'Kitchen A'},{id:'b',name:'Kitchen B'}];
  let v = await settle({customers:{b:'41'},items:{},kitchens:two});
  assert.deepEqual(v.qb.kitchens.map(k=>k.customer),['40','41']);
  v = await settle({customers:{a:''},items:{},kitchens:two});
  assert.deepEqual(v.qb.kitchens.map(k=>k.customer),['','41']);
  assert.equal(v.qb.items.veg.item,'3');
});
test('Intuit’s return page reaches only the order service, says what happened and gives nothing away',async()=>{
  const seen = [];
  const env = {ORDERS:{fetch:async(url,o)=>{ seen.push([url,JSON.parse(o.body)]); return Response.json({ok:seen.length===1}); }}};
  const go = () => worker.fetch(new Request('https://sync.example/quickbooks/callback?code=c&state=s&realmId=100&x=<b>'),env,{});
  const good = await go(), bad = await go();
  assert.deepEqual(seen[0],['https://orders/connect',{code:'c',state:'s',realmId:'100'}]);
  assert.deepEqual([good.status,bad.status],[200,400]);
  assert.match(await good.text(),/signed in/);
  assert.doesNotMatch(await bad.text(),/100|<b>/);
  assert.equal(good.headers.get('referrer-policy'),'no-referrer');
});

// Stateful QuickBooks stand-in for #1083 customer contacts (emails, addresses, paper copy, create/update).
function booksRig({production=false,customers,items}={}) {
  const env = {BOOK:fakeBucket().bucket,QBO_SANDBOX_ID:'trial',QBO_SANDBOX_SECRET:'trial-secret',
    ...(production?{QBO_CLIENT_ID:'real',QBO_CLIENT_SECRET:'real-secret'}:{})};
  const calls = [], mails = [], writes = [], createdByReq = new Map();
  let nextId = 70;
  const qb = {
    company:'Example Farm',
    customers:customers || [
      {Id:'40',SyncToken:'1',Active:true,DisplayName:'Harbor Cafe LLC',
        PrimaryEmailAddr:{Address:'Books@Harbor.example; old@harbor.example, books@harbor.example'},
        BillAddr:{Id:'7',Line1:'PO Box 12',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000',Lat:'41.9'},
        ShipAddr:{Id:'8',Line1:'34 Harbor Road',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'}},
      {Id:'41',SyncToken:'2',Active:true,DisplayName:'Dune House',
        PrimaryEmailAddr:{Address:'desk@dune.example'},
        BillAddr:{Id:'9',Line1:'12 Beach Rd',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'},
        ShipAddr:{Id:'10',Line1:'12 Beach Rd',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'}},
      {Id:'42',SyncToken:'0',Active:false,DisplayName:'Old Bistro',PrimaryEmailAddr:{Address:'old@bistro.example'}}
    ],
    items:items || [
      {Id:'3',Name:'Vegetables',Type:'Service'},
      {Id:'4',Name:'Flowers',Type:'Service'},
      {Id:'6',Name:'Microgreens',Type:'Service'}
    ],
    lastInvoice:{SalesTermRef:{value:'3'},AllowOnlineCreditCardPayment:true,AllowOnlineACHPayment:false},
    writeOutcome:null
  };
  const send = async (url,options={}) => {
    calls.push({url,options});
    const u = new URL(url), q = u.searchParams.get('query') || '', method = options.method || 'GET';
    if (u.pathname.endsWith('/revoke')) return Response.json({});
    if (u.pathname.endsWith('/tokens/bearer')) return Response.json({access_token:'tok-access',refresh_token:'tok-refresh',expires_in:3600});
    if (u.pathname.includes('/companyinfo/')) return Response.json({CompanyInfo:{CompanyName:qb.company}});
    if (u.pathname.endsWith('/pdf')) return new Response('%PDF-1.4 made up',{headers:{'content-type':'application/pdf'}});
    if (u.pathname.endsWith('/send')) { mails.push(u); return Response.json({}); }
    const readMatch = u.pathname.match(/\/customer\/([1-9]\d*)$/);
    if (readMatch && method === 'GET') {
      const c = qb.customers.find(x => x.Id === readMatch[1]);
      return c ? Response.json({Customer:structuredClone(c)}) : new Response('missing',{status:400});
    }
    if (u.pathname.endsWith('/customer') && method === 'POST') {
      const body = JSON.parse(options.body), reqId = u.searchParams.get('requestid') || '';
      writes.push({url,reqId,body});
      const act = typeof qb.writeOutcome === 'function' ? qb.writeOutcome({url,reqId,body}) : qb.writeOutcome;
      if (act && typeof act === 'object') return Response.json(act);
      if (act === 'refuse') return Response.json({Fault:{Error:[{code:'6240'}]}},{status:400});
      if (act === 'lost-before') throw Error('network down');
      if (body.Id) {
        const c = qb.customers.find(x => x.Id === String(body.Id));
        if (!c || c.SyncToken !== String(body.SyncToken)) return Response.json({Fault:{}},{status:400});
        if (body.PrimaryEmailAddr !== undefined) c.PrimaryEmailAddr = structuredClone(body.PrimaryEmailAddr);
        if (body.BillAddr !== undefined) c.BillAddr = structuredClone(body.BillAddr);
        c.SyncToken = String(Number(c.SyncToken)+1);
        if (act === 'lost-after') throw Error('reply dropped');
        return Response.json({Customer:structuredClone(c)});
      }
      let made = reqId && createdByReq.get(reqId);
      if (!made) {
        if (qb.customers.some(x => x.DisplayName.toLowerCase() === String(body.DisplayName || '').toLowerCase())) {
          return Response.json({Fault:{Error:[{code:'6240'}]}},{status:400});
        }
        made = {Id:String(++nextId),SyncToken:'0',Active:true,DisplayName:body.DisplayName,
          ...(body.PrimaryEmailAddr ? {PrimaryEmailAddr:structuredClone(body.PrimaryEmailAddr)} : {}),
          ...(body.BillAddr ? {BillAddr:structuredClone(body.BillAddr)} : {})};
        qb.customers.push(made);
        if (reqId) createdByReq.set(reqId,made);
      }
      if (act === 'lost-after') throw Error('reply dropped');
      if (act === '500') return new Response('error',{status:500});
      return Response.json({Customer:structuredClone(made)});
    }
    if (/from Customer/.test(q)) {
      const includeInactive = /Active IN \(true,\s*false\)/i.test(q);
      let list = qb.customers.filter(c => includeInactive || c.Active !== false);
      const m = q.match(/DisplayName\s*=\s*'((?:\\.|[^'])*)'/i);
      if (m) {
        const want = m[1].replace(/\\'/g,"'").replace(/\\\\/g,'\\').toLowerCase();
        list = list.filter(c => c.DisplayName.toLowerCase() === want);
      }
      return Response.json({QueryResponse:{Customer:structuredClone(list)}});
    }
    if (/from Item/.test(q)) return Response.json({QueryResponse:{Item:structuredClone(qb.items)}});
    if (/from Invoice/.test(q)) return Response.json({QueryResponse:{Invoice:qb.lastInvoice ? [qb.lastInvoice] : []}});
    const b = JSON.parse(options.body);
    return Response.json({Invoice:{Id:'50',DocNumber:'1082',CustomerRef:b.CustomerRef,TotalAmt:b.Line.reduce((n,l)=>n+l.Amount,0)}});
  };
  const kitchens = [{id:'harbor',name:'Harbor Café'},{id:'dune',name:'Dune House'},{id:'newk',name:'New Kitchen'}];
  const farm = (input={action:'list'},s=sheet('harbor')) => handle(env,'/farm',{input:{kitchens,...input},harvest,sheet:s,origin:'https://sync.example'},now,send);
  const signIn = async () => {
    const {go} = (await farm({action:'qb-connect'})).qb;
    assert.equal(await callback(env,{code:'once',realmId:'100',state:new URL(go).searchParams.get('state')},now,send),true);
  };
  const confirmCompany = () => farm({action:'qb-company',company:qb.company});
  const stored = async () => (await env.BOOK.get('quickbooks/v1'))?.text();
  const invoices = () => calls.filter(c => /\/invoice\?requestid=/.test(c.url)).map(c => JSON.parse(c.options.body));
  return {env,qb,calls,mails,writes,kitchens,farm,signIn,confirmCompany,stored,invoices,send};
}

test('rule 8 and 9: confirming the company is separate, sandbox falls back to a service item, real books ask and never guess',async()=>{
  const sb = booksRig({items:[{Id:'1',Name:'Produce',Type:'Category'},{Id:'2',Name:'Box',Type:'Inventory'},{Id:'9',Name:'General Services',Type:'Service'}]});
  await sb.signIn();
  const before = await sb.stored();
  await assert.rejects(sb.farm({action:'qb-contact',company:sb.qb.company,kitchen:'harbor',customer:'40',
    emails:[{email:'books@harbor.example',who:'',on:true}],address:null,paper:false,revision:1}),/Confirm the company/);
  assert.equal(sb.writes.length,0);
  assert.equal(await sb.stored(),before);
  const confirmed = await sb.confirmCompany();
  assert.equal(confirmed.qb.confirmed,true);
  assert.deepEqual([confirmed.qb.items.veg.item,confirmed.qb.items.flower.item,confirmed.qb.items.micro.item],['9','9','9']);
  assert.equal(sb.writes.length,0);

  const prod = booksRig({production:true,items:[{Id:'3',Name:'Vegetables',Type:'Service'},{Id:'9',Name:'Hours',Type:'Service'}]});
  await prod.signIn();
  const pc = await prod.confirmCompany();
  assert.deepEqual([pc.qb.items.veg.item,pc.qb.items.flower.item,pc.qb.items.micro.item],['3','','']);
  const updated = await prod.farm({action:'qb-items',company:prod.qb.company,revision:pc.qb.revision,items:{flower:'9',micro:'9'}});
  assert.deepEqual([updated.qb.items.veg.item,updated.qb.items.flower.item,updated.qb.items.micro.item],['3','9','9']);
});

test('rule 1 and 2: an old record reads as its one email ticked with no address without rewriting, and QB emails and addresses deduplicate',async()=>{
  const rig = booksRig();
  await rig.signIn();
  const raw = JSON.parse(await rig.stored());
  raw.confirmed = true;
  raw.items = {veg:'3',flower:'4',micro:'6'};
  raw.customers = {
    harbor:{id:'40',name:'Harbor Cafe LLC',email:'books@harbor.example',term:'3',card:true,bank:false},
    dune:{id:'41',name:'Dune House',email:'desk@dune.example',term:'',card:false,bank:false}
  };
  const legacyJson = JSON.stringify(raw);
  await rig.env.BOOK.put('quickbooks/v1',legacyJson);
  const v = await rig.farm({action:'qb'});
  assert.equal(await rig.stored(),legacyJson);
  const h = v.qb.kitchens.find(k => k.id === 'harbor');
  const d = v.qb.kitchens.find(k => k.id === 'dune');
  assert.equal(h.ready,true);
  assert.equal(h.address,null);
  assert.equal(h.paper,false);
  assert.deepEqual(h.emails,[
    {email:'books@harbor.example',who:'',on:true,inQb:true},
    {email:'old@harbor.example',who:'',on:false,inQb:true}
  ]);
  assert.equal(h.addresses.length,2);
  assert.deepEqual(h.addresses.map(a => a.from),['Billing address in QuickBooks','Shipping address in QuickBooks']);
  assert.equal(d.addresses.length,1);
  assert.equal(v.billTo.harbor,'books@harbor.example');
  assert.deepEqual(v.billing.harbor,{emails:['books@harbor.example'],address:[],paper:false,ready:true});
  assert.equal(await rig.stored(),legacyJson);
});

test('rule 2, 3, 4, 6 and 7: Harbor Cafe saves two emails and a PO box, updates only that customer, bills and sends without unticked email or rewriting made invoice',async()=>{
  const rig = booksRig();
  await rig.signIn();
  let v = await rig.confirmCompany();
  const h0 = v.qb.kitchens.find(k => k.id === 'harbor');
  const poBox = v.qb.people.find(p => p.id === '40').addresses[0].value;
  // Save Dune House to 41 first, and verify updating Harbor (40) only updates 40 and updating Dune (41) only updates 41.
  v = await rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'dune',customer:'41',
    emails:[{email:'desk@dune.example',who:'Office',on:true}],address:null,paper:false,revision:v.qb.revision});
  assert.equal(rig.writes.at(-1).body.Id,'41');
  assert.equal(rig.writes.at(-1).body.SyncToken,'2');
  assert.equal('BillAddr' in rig.writes.at(-1).body,false);
  assert.deepEqual(Object.keys(rig.writes.at(-1).body).sort(),['Id','PrimaryEmailAddr','SyncToken','sparse']);
  assert.equal(rig.qb.customers.find(c => c.Id === '41').BillAddr.Line1,'12 Beach Rd');

  v = await rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'harbor',customer:'40',
    emails:[
      {email:'books@harbor.example',who:'Dana, bookkeeper',on:true},
      {email:'chef@harbor.example',who:'Chef',on:true},
      {email:'old@harbor.example',who:'',on:false}
    ],
    address:poBox,paper:true,revision:v.qb.revision});
  const w = rig.writes.at(-1).body;
  assert.equal(w.Id,'40');
  assert.equal(w.sparse,true);
  assert.equal(w.SyncToken,'1');
  assert.equal(w.PrimaryEmailAddr.Address,'books@harbor.example, chef@harbor.example');
  assert.deepEqual(w.BillAddr,poBox);
  assert.deepEqual(Object.keys(w).sort(),['BillAddr','Id','PrimaryEmailAddr','SyncToken','sparse']);
  assert.equal(rig.qb.customers.find(c => c.Id === '41').PrimaryEmailAddr.Address,'desk@dune.example');
  const savedHarbor = v.qb.kitchens.find(k => k.id === 'harbor');
  assert.equal(savedHarbor.ready,true);
  assert.equal(savedHarbor.paper,true);
  assert.deepEqual(savedHarbor.address,poBox);
  assert.deepEqual(v.billing.harbor,{emails:['books@harbor.example','chef@harbor.example'],address:['PO Box 12','Exampletown, MA 02000'],paper:true,ready:true});

  // Harbor Cafe buys 20 heads of lettuce ($55).
  const harborSheet = {v:1,restaurant:{id:'harbor',name:'Harbor Café'},updated:day,farm:{name:'Farm'},mondays:[week],
    crops:[{id:'let',kind:'veg',name:'Lettuce',unit:'head',min:1,price:2.75,weekly:[50],photo:'',varieties:[]}],trays:{mixes:[]}};
  const hStock = [{row:'let',sku:'let|head',unit:'head',week,picked:40000}];
  await handle(rig.env,'/kitchen',{input:{action:'submit',id:crypto.randomUUID(),day,items:[{row:'let',variant:'',unit:'head',amount:20000,cents:275}]},sheet:harborSheet},now,rig.send);
  const listed = await handle(rig.env,'/farm',{input:{action:'list'},harvest:hStock,sheet:harborSheet,origin:'https://sync.example'},now,rig.send);
  await handle(rig.env,'/farm',{input:{action:'approve',key:listed.orders[0].key,revision:listed.revision},harvest:hStock,sheet:harborSheet,origin:'https://sync.example'},now,rig.send);
  await drain(rig.env,rig.send,now);
  const inv = rig.invoices()[0];
  assert.equal(inv.CustomerRef.value,'40');
  assert.equal(inv.BillEmail.Address,'books@harbor.example, chef@harbor.example');
  assert.deepEqual(inv.BillAddr,poBox);
  assert.doesNotMatch(JSON.stringify(inv),/old@harbor\.example|34 Harbor Road/);

  // Send refuses any mismatched list (wrong order, missing address, unticked email) and sends only ticked list.
  const ready = await handle(rig.env,'/farm',{input:{action:'list'},harvest:hStock,sheet:harborSheet,origin:'https://sync.example'},now,rig.send);
  const sendOrder = to => handle(rig.env,'/farm',{input:{action:'invoice-send',key:ready.orders[0].key,revision:ready.revision,to},harvest:hStock,sheet:harborSheet,origin:'https://sync.example'},now,rig.send);
  await assert.rejects(sendOrder(['books@harbor.example']),/address changed/);
  await assert.rejects(sendOrder(['books@harbor.example','chef@harbor.example','old@harbor.example']),/address changed/);
  assert.equal(rig.mails.length,0);

  // Changing Harbor's address and email after the invoice is made never rewrites the made invoice, but moves where Send goes.
  const newAddr = {Line1:'99 Dock St',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'};
  v = await rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'harbor',customer:'40',
    emails:[{email:'billing@harbor.example',who:'AP',on:true},{email:'books@harbor.example',who:'Dana',on:true},{email:'old@harbor.example',who:'',on:false}],
    address:newAddr,paper:false,revision:v.qb.revision});
  assert.equal(rig.invoices().length,1);
  const book = await (await rig.env.BOOK.get('orders/v1')).json();
  assert.deepEqual(book.orders[0].invoice.body.BillAddr,poBox);
  await assert.rejects(sendOrder(['books@harbor.example','chef@harbor.example']),/address changed/);
  const sent = await sendOrder(['billing@harbor.example','books@harbor.example']);
  assert.equal(sent.orders[0].invoice.mail.state,'sent');
  assert.equal(rig.mails.length,1);
  assert.equal(rig.mails[0].searchParams.get('sendTo'),'billing@harbor.example,books@harbor.example');
  assert.doesNotMatch(rig.mails[0].searchParams.get('sendTo'),/old@harbor\.example/);
  assert.equal(h0.customer,'');
});

test('rule 4 refusals leave QuickBooks and quickbooks/v1 untouched, and paper-only with address is ready',async()=>{
  const rig = booksRig();
  await rig.signIn();
  let v = await rig.confirmCompany();
  v = await rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'harbor',customer:'40',
    emails:[{email:'books@harbor.example',who:'',on:true}],address:null,paper:false,revision:v.qb.revision});
  const snap = await rig.stored(), writesBefore = rig.writes.length;
  const save = overrides => rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'dune',customer:'41',
    emails:[{email:'desk@dune.example',who:'',on:true}],address:null,paper:false,revision:v.qb.revision,...overrides});
  await assert.rejects(save({company:'Wrong Farm'}),/which company/);
  await assert.rejects(save({emails:[{email:'not-an-email',who:'',on:true}]}),/email/);
  await assert.rejects(save({emails:[{email:'a@b.co,c@d.co',who:'',on:true}]}),/email/);
  await assert.rejects(save({address:{Line1:'12 Main St'}}),/street, town, state and ZIP/);
  await assert.rejects(save({address:'12 Main St'}),/mailing address/);
  await assert.rejects(save({address:{Line1:'12 Main St',City:'Town',CountrySubDivisionCode:'MA',PostalCode:'bad'}}),/street, town, state and ZIP/);
  await assert.rejects(save({address:null,paper:true}),/paper copy/);
  const long1 = 'a'.repeat(42)+'@example.com', long2 = 'b'.repeat(42)+'@example.com';
  await assert.rejects(save({emails:[{email:long1,who:'',on:true},{email:long2,who:'',on:true}]}),/100 characters/);
  await assert.rejects(save({customer:'40'}),/already matched/);
  await assert.rejects(save({revision:v.qb.revision - 1}),/settings changed/);
  assert.equal(rig.writes.length,writesBefore);
  assert.equal(await rig.stored(),snap);

  // QuickBooks refusal saves nothing; unsure answer saves nothing and is safe to press again.
  rig.qb.writeOutcome = 'refuse';
  await assert.rejects(save({}),/refused/);
  assert.equal(await rig.stored(),snap);
  rig.qb.writeOutcome = 'lost-before';
  await assert.rejects(save({}),/Press Save again/);
  assert.equal(await rig.stored(),snap);
  rig.qb.writeOutcome = null;

  // Paper copy with chosen address and no ticked emails is ready (Rule 3); without paper it is not ready.
  const paperAddr = {Line1:'PO Box 7',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'};
  v = await save({emails:[{email:'desk@dune.example',who:'',on:false}],address:paperAddr,paper:true});
  assert.equal(v.qb.kitchens.find(k => k.id === 'dune').ready,true);
  v = await rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'dune',customer:'41',
    emails:[{email:'desk@dune.example',who:'',on:false}],address:paperAddr,paper:false,revision:v.qb.revision});
  assert.equal(v.qb.kitchens.find(k => k.id === 'dune').ready,false);
});

test('rule 2 and 5: a free-form QB address passes back verbatim, and QB changes appear unticked while saved choices stand',async()=>{
  const freeAddr = {Line1:'PO Box 12',Line2:'Wellfleet, MA 02667'};
  const rig = booksRig({customers:[
    {Id:'40',SyncToken:'1',Active:true,DisplayName:'Harbor Cafe',PrimaryEmailAddr:{Address:'books@harbor.example'},BillAddr:{Id:'5', ...freeAddr}}
  ]});
  await rig.signIn();
  let v = await rig.confirmCompany();
  const readBack = v.qb.people[0].addresses[0].value;
  assert.deepEqual(readBack,freeAddr);
  v = await rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'harbor',customer:'40',
    emails:[{email:'books@harbor.example',who:'Dana',on:true}],address:readBack,paper:false,revision:v.qb.revision});
  assert.deepEqual(rig.writes.at(-1).body.BillAddr,freeAddr);

  // Someone edits QuickBooks directly: new email and new billing address.
  rig.qb.customers[0].PrimaryEmailAddr = {Address:'changed@harbor.example'};
  rig.qb.customers[0].BillAddr = {Id:'6',Line1:'77 New Pier',City:'Wellfleet',CountrySubDivisionCode:'MA',PostalCode:'02667'};
  const after = await rig.farm({action:'qb'});
  const h = after.qb.kitchens.find(k => k.id === 'harbor');
  assert.deepEqual(h.emails,[
    {email:'books@harbor.example',who:'Dana',on:true,inQb:false},
    {email:'changed@harbor.example',who:'',on:false,inQb:true}
  ]);
  assert.deepEqual(h.address,freeAddr);
  assert.equal(h.addresses.length,2);
  assert.equal(h.addresses[h.pick].value.Line2,'Wellfleet, MA 02667');
  assert.equal(after.billTo.harbor,'books@harbor.example');
});

test('rule 4 new customer: refuses active or inactive name collisions, and replays one requestid on a repeated press',async()=>{
  const rig = booksRig();
  await rig.signIn();
  let v = await rig.confirmCompany();
  const snap = await rig.stored();
  // Active name collision
  await assert.rejects(rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'k1',name:'Dune House',customer:'new',
    emails:[{email:'a@dune.example',who:'',on:true}],address:null,paper:false,revision:v.qb.revision}),/already in QuickBooks/);
  // Inactive name collision (Active: false)
  await assert.rejects(rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'k2',name:'Old Bistro',customer:'new',
    emails:[{email:'a@bistro.example',who:'',on:true}],address:null,paper:false,revision:v.qb.revision}),/already in QuickBooks/);
  assert.equal(rig.writes.length,0);
  assert.equal(await rig.stored(),snap);

  // First press creates customer in QB then reply drops -> unsure error, nothing saved to quickbooks/v1.
  const countBefore = rig.qb.customers.length;
  const req = {action:'qb-contact',company:rig.qb.company,kitchen:'newk',name:'New Kitchen',customer:'new',
    emails:[{email:'chef@newk.example',who:'Chef',on:true}],
    address:{Line1:'5 Main St',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'},
    paper:false,revision:v.qb.revision};
  rig.qb.writeOutcome = 'lost-after';
  await assert.rejects(rig.farm(req),/Press Save again/);
  assert.equal(await rig.stored(),snap);
  assert.equal(rig.qb.customers.length,countBefore + 1);

  // Repeated press sends the exact same requestid, creates no second customer, and finishes saving.
  rig.qb.writeOutcome = null;
  await assert.doesNotReject(async () => {
    v = await rig.farm(req);
  });
  assert.equal(rig.writes.length,2);
  assert.ok(rig.writes[0].reqId.length >= 8);
  assert.equal(rig.writes[0].reqId,rig.writes[1].reqId);
  assert.equal(rig.qb.customers.length,countBefore + 1);
  assert.equal(v.qb.kitchens.find(k => k.id === 'newk').customer,'71');
  // A third press at the old revision is refused.
  await assert.rejects(rig.farm(req),/settings changed/);
});

test('rule 10: contact emails, addresses and QuickBooks customer names never leave the farm side',async()=>{
  const rig = booksRig({customers:[
    {Id:'40',SyncToken:'1',Active:true,DisplayName:'Private Books Entity LLC',
      PrimaryEmailAddr:{Address:'secret-ap@harbor.example'},
      BillAddr:{Line1:'PO Box 999',City:'SecretTown',CountrySubDivisionCode:'MA',PostalCode:'02667'}}
  ]});
  await rig.signIn();
  let v = await rig.confirmCompany();
  v = await rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'harbor',customer:'40',
    emails:[{email:'secret-ap@harbor.example',who:'Secret Bookkeeper',on:true}],
    address:{Line1:'PO Box 999',City:'SecretTown',CountrySubDivisionCode:'MA',PostalCode:'02667'},
    paper:true,revision:v.qb.revision});
  const s = {...sheet('harbor'),restaurant:{id:'harbor',name:'Harbor Café'}};
  const menu = await handle(rig.env,'/kitchen',{input:{action:'menu'},sheet:s},now,rig.send);
  const sub = await handle(rig.env,'/kitchen',{input:cart(),sheet:s},now,rig.send);
  const sum = await handle(rig.env,'/farm',{input:{action:'summary'},harvest,sheet:s},now,rig.send);
  const book = await (await rig.env.BOOK.get('orders/v1')).json();
  const leak = /secret-ap@harbor\.example|PO Box 999|SecretTown|Private Books Entity|Secret Bookkeeper/i;
  for (const out of [menu,sub,sum,book.outbox || []]) {
    assert.doesNotMatch(JSON.stringify(out),leak);
  }
});

test('rule 4 new customer: ignores browser requestId across kitchens and refuses a mismatched or already-matched customer reply',async()=>{
  const rig = booksRig();
  await rig.signIn();
  let v = await rig.confirmCompany();
  // Two kitchens send the exact same browser requestId; server derives its own and creates two distinct customers.
  v = await rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'bay',name:'Bay Kitchen',customer:'new',
    requestId:'abcd1234',emails:[{email:'books@bay.example',who:'',on:true}],address:null,paper:false,revision:v.qb.revision});
  const bayId = v.qb.people.find(p => p.name === 'Bay Kitchen').id;
  v = await rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'cove',name:'Cove Kitchen',customer:'new',
    requestId:'abcd1234',emails:[{email:'desk@cove.example',who:'',on:true}],address:null,paper:false,revision:v.qb.revision});
  const coveId = v.qb.people.find(p => p.name === 'Cove Kitchen').id;
  assert.notEqual(bayId,coveId);
  assert.notEqual(rig.writes[0].reqId,'abcd1234');
  assert.notEqual(rig.writes[0].reqId,rig.writes[1].reqId);
  const storedAfter = JSON.parse(await rig.stored());
  assert.equal(storedAfter.customers.bay.id,bayId);
  assert.equal(storedAfter.customers.cove.id,coveId);

  // Even if QuickBooks returns a different customer name or an Id already matched to another kitchen, refuse and save nothing.
  const snap = await rig.stored();
  rig.qb.writeOutcome = () => ({Customer:{Id:'99',SyncToken:'0',Active:true,DisplayName:'Bay Kitchen'}});
  await assert.rejects(rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'newk',name:'New Kitchen',customer:'new',
    emails:[{email:'chef@newk.example',who:'',on:true}],address:null,paper:false,revision:v.qb.revision}),/different customer/);
  assert.equal(await rig.stored(),snap);

  rig.qb.writeOutcome = () => ({Customer:{Id:bayId,SyncToken:'0',Active:true,DisplayName:'New Kitchen'}});
  await assert.rejects(rig.farm({action:'qb-contact',company:rig.qb.company,kitchen:'newk',name:'New Kitchen',customer:'new',
    emails:[{email:'chef@newk.example',who:'',on:true}],address:null,paper:false,revision:v.qb.revision}),/already matched/);
  assert.equal(await rig.stored(),snap);
});

test('#1053 made-up farm examples hold through sheet, sync worker, offer, order and invoice', async () => {
  const ChefLinks = require('../js/cheflinks.js');
  const E = require('../js/engine.js');
  const F = require('../js/forecast.js');
  const library = require('../js/library.js');
  const farmPlan = structuredClone(require('../tests/farm/data/backup-plan.json'));
  const engine = E.create(farmPlan, library);
  const model = F.kept(engine, { use: 'commercial' });
  const bistro = farmPlan.customers.find(c => c.kind === 'wholesale');
  const grocer = farmPlan.customers.find(c => c.kind === 'wholesale' && c.id !== bistro.id);
  const built = ChefLinks.buildSheet(farmPlan, engine, bistro.id, model);
  const builtGrocer = ChefLinks.buildSheet(farmPlan, engine, grocer.id, model);

  // Publish through the real sync worker and read back so dropped fields cannot hide.
  const { bucket } = fakeBucket();
  const stamp = (await bucket.put('plan', 'farm-plan')).etag;
  const syncEnv = { PLAN: bucket, SYNC_KEY: crypto.randomUUID() };
  const site = 'https://loftyendeavors.github.io';
  const login = await worker.fetch(new Request('https://sync/login', {
    method: 'POST', headers: { origin: site, 'content-type': 'application/json' },
    body: JSON.stringify({ key: syncEnv.SYNC_KEY })
  }), syncEnv);
  const { token } = await login.json();
  const publish = async (tok, s, create = true) => {
    const put = await worker.fetch(new Request('https://sync/chef/links/' + tok, {
      method: 'PUT',
      headers: { origin: site, authorization: 'Bearer ' + token, 'x-lrf-base': stamp, 'content-type': 'application/json' },
      body: JSON.stringify({ sheet: s, create })
    }), syncEnv);
    assert.equal(put.status, 200);
    const read = await worker.fetch(new Request('https://sync/chef/s/' + tok), syncEnv);
    assert.equal(read.status, 200);
    return (await read.json()).sheet;
  };
  const liveSheet = await publish('b'.repeat(43), built);
  const grocerSheet = await publish('g'.repeat(43), builtGrocer);

  for (const [wk, cropRe, varRe, expectedAmt, overAmt] of [
    ['2027-08-16', /^Lettuce$/, /Meadow Tide/, 2, 3],
    ['2027-06-14', /^Beets$/, /Pewter Rose/, 1, 2],
    ['2027-07-26', /^Asian eggplant$/, /Quill Bell/, 0.5, 1],
  ]) {
    const wi = liveSheet.mondays.indexOf(wk);
    const c = liveSheet.crops.find(x => cropRe.test(x.name));
    const v = c.varieties.find(x => varRe.test(x.name));
    assert.ok(Array.isArray(v.weekly));
    assert.equal(v.weekly[wi], expectedAmt);
    const at = Date.parse(wk + 'T14:00:00Z');
    const env = { BOOK: fakeBucket().bucket };
    const menu = await handle(env, '/kitchen', { input: { action: 'menu' }, sheet: liveSheet }, at);
    const offer = menu.weeks.find(w => w.week === wk).items.find(x => x.row === c.id);
    const vo = offer.varieties.find(x => x.id === v.id);
    assert.equal(vo.cap, Math.round(expectedAmt * 1000));
    assert.equal(vo.remaining, Math.round(expectedAmt * 1000));
    assert.equal(vo.min, Math.min(offer.min, vo.cap));
    await assert.rejects(handle(env, '/kitchen', {
      input: { action: 'submit', id: crypto.randomUUID(), day: wk, items: [{ row: c.id, variant: v.id, unit: c.unit, amount: Math.round(overAmt * 1000), cents: vo.cents }] },
      sheet: liveSheet
    }, at), { status: 409 });
    const after = await handle(env, '/kitchen', {
      input: { action: 'submit', id: crypto.randomUUID(), day: wk, items: [{ row: c.id, variant: v.id, unit: c.unit, amount: Math.round(expectedAmt * 1000), cents: vo.cents }] },
      sheet: liveSheet
    }, at);
    const voAfter = after.weeks.find(w => w.week === wk).items.find(x => x.row === c.id).varieties.find(x => x.id === v.id);
    assert.equal(voAfter.remaining, 0);
    assert.equal(after.weeks.find(w => w.week === wk).items.find(x => x.row === c.id).remaining, offer.cap - Math.round(expectedAmt * 1000));
  }

  // What rounds down to nothing stays in the list with 0 remaining and cannot be ordered.
  const qWeek = '2027-07-26';
  const qAt = Date.parse(qWeek + 'T14:00:00Z');
  const qCrop = grocerSheet.crops.find(x => /^Asian eggplant$/.test(x.name));
  const qVar = qCrop.varieties.find(x => /Quill Bell/.test(x.name));
  assert.ok(Array.isArray(qVar.weekly));
  assert.equal(qVar.weekly[grocerSheet.mondays.indexOf(qWeek)], 0);
  const qEnv = { BOOK: fakeBucket().bucket };
  const qMenu = await handle(qEnv, '/kitchen', { input: { action: 'menu' }, sheet: grocerSheet }, qAt);
  const qOffer = qMenu.weeks.find(w => w.week === qWeek).items.find(x => x.row === qCrop.id);
  const qVo = qOffer.varieties.find(x => x.id === qVar.id);
  assert.ok(qVo && qVo.cap === 0 && qVo.remaining === 0);
  for (const amount of [500, 0]) {
    await assert.rejects(handle(qEnv, '/kitchen', {
      input: { action: 'submit', id: crypto.randomUUID(), day: qWeek, items: [{ row: qCrop.id, variant: qVar.id, unit: qCrop.unit, amount, cents: qVo.cents }] },
      sheet: grocerSheet
    }, qAt), { status: 409 });
  }

  // $9.00 lettuce variety at 30 heads bills $270.00 (not $52.50), refuses stale $1.75 price, and customer price still wins first.
  const pricedPlan = structuredClone(farmPlan);
  const letSheetCrop = built.crops.find(c => c.id === 'lettuce_head');
  const bigVar = letSheetCrop.varieties.find(v => v.weekly.some(n => n >= 30));
  assert.ok(bigVar);
  const wi30 = bigVar.weekly.findIndex(n => n >= 30);
  const wk30 = built.mondays[wi30];
  pricedPlan.assumptions = pricedPlan.assumptions || {};
  pricedPlan.assumptions.sellV = { ...(pricedPlan.assumptions.sellV || {}), [bigVar.id]: { price: 9 } };
  const pEng = E.create(pricedPlan, library);
  const pSheet = await publish('b'.repeat(43), ChefLinks.buildSheet(pricedPlan, pEng, bistro.id, F.kept(pEng, { use: 'commercial' })), false);
  const pLet = pSheet.crops.find(c => c.id === 'lettuce_head');
  assert.equal(pLet.price, 1.75);
  assert.equal(pLet.varieties.find(v => v.id === bigVar.id).price, 9);

  const at30 = Date.parse(wk30 + 'T14:00:00Z');
  const posts = [];
  const qbSend = async (url, options) => {
    if (url.includes('/tokens/')) return Response.json({ access_token: 'valid', refresh_token: 'rot', expires_in: 3600 });
    posts.push(JSON.parse(options.body));
    const b = posts.at(-1);
    return Response.json({ Invoice: { Id: '9', DocNumber: '309', CustomerRef: b.CustomerRef, TotalAmt: b.Line.reduce((n, l) => n + l.Amount, 0) } });
  };
  const invEnv = {
    BOOK: fakeBucket().bucket,
    QBO_MAP: { realm: '100', mode: 'sandbox', customers: { [bistro.id]: '10' }, items: { 'lettuce_head|head': '22' } },
    QBO_CLIENT_ID: 'test', QBO_CLIENT_SECRET: 'test', QBO_REFRESH_TOKEN: 'test'
  };
  await assert.rejects(handle(invEnv, '/kitchen', {
    input: { action: 'submit', id: crypto.randomUUID(), day: wk30, items: [{ row: 'lettuce_head', variant: bigVar.id, unit: 'head', amount: 30000, cents: 175 }] },
    sheet: pSheet
  }, at30), { status: 412 });
  await handle(invEnv, '/kitchen', {
    input: { action: 'submit', id: crypto.randomUUID(), day: wk30, items: [{ row: 'lettuce_head', variant: bigVar.id, unit: 'head', amount: 30000, cents: 900 }] },
    sheet: pSheet
  }, at30);
  const letHarvest = [{ row: 'lettuce_head', sku: 'lettuce_head|head', unit: 'head', week: wk30, picked: 50000 }];
  const view = await handle(invEnv, '/farm', { input: { action: 'list' }, harvest: letHarvest, sheet: pSheet }, at30);
  await assert.doesNotReject(handle(invEnv, '/farm', { input: { action: 'approve', key: view.orders[0].key, revision: view.revision }, harvest: letHarvest, sheet: pSheet }, at30));
  await drain(invEnv, qbSend, at30);
  assert.equal(posts.length, 1);
  assert.equal(posts[0].Line[0].Amount, 270);
  assert.deepEqual(posts[0].Line[0].SalesItemLineDetail, { ItemRef: { value: '22' }, Qty: 30, UnitPrice: 9 });

  const custPlan = structuredClone(pricedPlan);
  custPlan.customers.find(c => c.id === bistro.id).prices = { lettuce_head: { unit: 'head', price: 2.5 } };
  const cEng = E.create(custPlan, library);
  const cSheet = ChefLinks.buildSheet(custPlan, cEng, bistro.id, F.kept(cEng, { use: 'commercial' }));
  const cLet = cSheet.crops.find(c => c.id === 'lettuce_head');
  assert.equal(cLet.price, 2.5);
  assert.equal(cLet.varieties.find(v => v.id === bigVar.id).price, undefined);
});

test('#1053 two orders of a variety, Farm choice plus a variety, and Farm choice defaults all hold', async () => {
  const s = () => ({
    v: 1, restaurant: { id: 'a', name: 'Kitchen a' }, updated: day, farm: { name: 'Farm' }, mondays: [week],
    crops: [{
      id: 'let', kind: 'veg', name: 'Lettuce', unit: 'head', min: 2, price: 2, weekly: [10], photo: '',
      varieties: [
        { id: 'v1', name: 'Crisp', weeks: [0], weekly: [4], price: 5 },
        { id: 'v2', name: 'Butter', weeks: [0], weekly: [6] },
        { id: 'v3', name: 'Tiny', weeks: [0], weekly: [1] }
      ]
    }],
    trays: { mixes: [] }
  });
  const line = (variant, amount, cents = variant === 'v1' ? 500 : 200) => ({ row: 'let', variant, unit: 'head', amount, cents });
  const env = { BOOK: fakeBucket().bucket };
  const chef = input => handle(env, '/kitchen', { input, sheet: s() }, now);

  // Farm's choice keeps the crop's minimum (2) and price ($2).
  await assert.rejects(chef(cart(line('', 1000, 200))), { status: 409 });
  await assert.rejects(chef(cart(line('', 2000, 500))), { status: 412 });

  // Short variety (v3: cap 1 < crop min 2) allows 1, refuses 2.
  await assert.rejects(chef(cart(line('v3', 2000))), { status: 409 });

  // Two orders of v1 cannot exceed its 4-head limit together.
  await chef(cart(line('v1', 2000)));
  await assert.rejects(chef(cart(line('v1', 3000))), { status: 409 });
  await chef(cart(line('v1', 2000)));
  await assert.rejects(chef(cart(line('v1', 2000))), { status: 409 });

  // 6 heads of crop remain (4 used by v1). Single order of Farm's choice (4) + v2 (3) exceeds crop's 6.
  await assert.rejects(chef(cart(line('', 4000), line('v2', 3000))), { status: 409 });
  await assert.rejects(chef(cart(line('v2', 3000), line('', 4000))), { status: 409 });
  const done = await chef(cart(line('', 3000), line('v2', 3000)));
  const itemOffer = done.weeks[0].items[0];
  assert.equal(itemOffer.remaining, 0);
  assert.equal(itemOffer.varieties.find(v => v.id === 'v2').remaining, 0);
  assert.equal(itemOffer.varieties.find(v => v.id === 'v3').remaining, 0);

  // Fresh book: Farm's choice takes 9 of 10 -> v1 (cap 4) is capped by remaining crop (1).
  const env2 = { BOOK: fakeBucket().bucket };
  const chef2 = input => handle(env2, '/kitchen', { input, sheet: s() }, now);
  const after9 = await chef2(cart(line('', 9000)));
  assert.equal(after9.weeks[0].items[0].varieties.find(v => v.id === 'v1').remaining, 1000);
  await assert.rejects(chef2(cart(line('v1', 2000))), { status: 409 });
  await chef2(cart(line('v3', 1000)));
  assert.equal((await chef2({ action: 'menu' })).weeks[0].items[0].remaining, 0);
});

test('#1053 approving, line review and taking back an approval hold named varieties to their limit and price', async () => {
  const mkSheet = (v1Cap = 4, v1Price = 5, v2Cap = 6) => ({
    v: 1, restaurant: { id: 'a', name: 'Kitchen a' }, updated: day, farm: { name: 'Farm' }, mondays: [week],
    crops: [{
      id: 'tom', kind: 'veg', name: 'Tomato', unit: 'lb', min: 1, price: 2, weekly: [18], photo: '',
      varieties: [
        { id: 'v1', name: 'Quirk', weeks: [0], weekly: [v1Cap], price: v1Price },
        { id: 'v2', name: 'Sweet', weeks: [0], weekly: [v2Cap] }
      ]
    }],
    trays: { mixes: [] }
  });
  const { env } = setup();
  const chef = (input, sh = mkSheet()) => handle(env, '/kitchen', { input, sheet: sh }, now);
  const farm = (input = { action: 'list' }, sh = mkSheet()) => handle(env, '/farm', { input, harvest, sheet: sh }, now);

  // Submit 4 lb of v1 at $5/lb and 3 lb of v2 at $2/lb.
  await chef(cart(
    { row: 'tom', variant: 'v1', unit: 'lb', amount: 4000, cents: 500 },
    { row: 'tom', variant: 'v2', unit: 'lb', amount: 3000, cents: 200 }
  ));
  let v = await farm();
  const key1 = v.orders[0].key;

  // Shrinking v1 cap to 3 lb blocks approval even though crop cap (18 lb) easily covers 7 lb.
  await assert.rejects(farm({ action: 'approve', key: key1, revision: v.revision }, mkSheet(3, 5, 6)), { status: 412 });
  // Changing v1 price blocks approval; changing v1 cap to 0 blocks approval.
  await assert.rejects(farm({ action: 'approve', key: key1, revision: v.revision }, mkSheet(4, 6, 6)), { status: 412 });
  await assert.rejects(farm({ action: 'approve', key: key1, revision: v.revision }, mkSheet(0, 5, 6)), { status: 412 });

  // Line review can deny the shrunken v1 while approving v2.
  const partial = await farm({
    action: 'reserve', key: key1, revision: v.revision,
    decisions: ['Unavailable', 'approve'], amounts: [0, 3000]
  }, mkSheet(3, 5, 6));
  assert.equal(partial.orders[0].state, 'reserved');
  // Taking that back against the shrunken sheet is refused (v1 requested 4 > 3).
  await assert.rejects(farm({ action: 'reopen', key: key1, revision: partial.revision }, mkSheet(3, 5, 6)), { status: 409 });
  // Taking it back against the original sheet (v1 cap 4) succeeds.
  v = await farm({ action: 'reopen', key: key1, revision: partial.revision }, mkSheet(4, 5, 6));
  assert.equal(v.orders[0].state, 'pending');

  // Reserve Order 1 at reduced v1 = 2 lb (freeing 2 lb of v1), then kitchen orders 2 lb of v1 in Order 2.
  v = await farm({ action: 'reserve', key: key1, revision: v.revision, amounts: [2000, 3000] });
  await chef(cart({ row: 'tom', variant: 'v1', unit: 'lb', amount: 2000, cents: 500 }));
  v = await farm();
  const key2 = v.orders[0].key;
  // Reopening Order 1 (which wants 4 lb of v1) fails while Order 2 holds 2 lb of v1 (2 + 4 > 4), even though crop cap is 18 lb!
  await assert.rejects(farm({ action: 'reopen', key: key1, revision: v.revision }),
    e => e.status === 409 && /Quirk/.test(e.message));
  // Declining Order 2 frees the 2 lb of v1 so reopening Order 1 succeeds.
  v = await farm({ action: 'decline', key: key2, revision: v.revision });
  v = await farm({ action: 'reopen', key: key1, revision: v.revision });
  assert.equal(v.orders.find(o => o.key === key1).state, 'pending');
});

test('#1053 old sheets without variety weekly or price give today’s offers exactly', async () => {
  const old = sheet('a');
  assert.equal(old.crops[0].varieties[0].weekly, undefined);
  assert.equal(old.crops[0].varieties[0].price, undefined);
  const [offer] = offers({ orders: [], uses: [] }, old, week);
  const vo = offer.varieties[0];
  assert.equal(vo.cap, offer.cap);
  assert.equal(vo.remaining, offer.remaining);
  assert.equal(vo.min, offer.min);
  assert.equal(vo.cents, offer.cents);
  const { chef, farm, act } = setup();
  await chef(cart({ ...item(18000), variant: 'red' }));
  const v = await farm();
  const res = await farm(act(v, 'reserve'));
  assert.equal(res.orders[0].state, 'reserved');
  const back = await farm(act(res, 'reopen'));
  assert.equal(back.orders[0].state, 'pending');
});



