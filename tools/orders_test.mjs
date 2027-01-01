// Run with node --test tools/orders_test.mjs. No requests leave the process.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { fakeBucket } from './fake_r2.mjs';
import worker from '../worker/lrf-plan-sync.js';
import { handle, drain } from '../worker/orders/service.mjs';
import { access, target, tokenFile, invoiceBody } from '../worker/orders/quickbooks.mjs';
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
test('a write-off is taken back once, and only its own amount comes free',async () => {
  const {farm} = setup();
  const v = await farm(), use = {...harvest[0],action:'other',reason:'Spoilage'};
  const one = await farm({...use,amount:2500,revision:v.revision});
  const two = await farm({...use,amount:1000,revision:one.revision});
  assert.equal(two.stock[0].free,v.stock[0].free-3500);
  const id = two.uses.find(u=>u.amount===2500).id;
  await assert.rejects(farm({action:'other-undo',use:id,revision:one.revision}),/Orders changed/);
  const back = await farm({action:'other-undo',use:id,revision:two.revision});
  assert.equal(back.stock[0].free,v.stock[0].free-1000);
  assert.deepEqual(back.uses.map(u=>u.amount),[1000]);
  await assert.rejects(farm({action:'other-undo',use:id,revision:back.revision}),/already taken back/);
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
  // a link's year is its week's Monday's, as the service files it: in the first days of January that is still the year before
  const year = monday(today).slice(0,4);
  const current = {...sheet('a'),mondays:[monday(today)]};
  const stock = harvest.map(s=>({...s,week:monday(today)}));
  const put = (extra={})=>bucket.put(path,JSON.stringify(current),{customMetadata:{account:'a',year,base:stamp,...extra}});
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
  const decision = {input:{action:'reserve',buyer:'a',year,revision:view.revision,key:view.orders[0].key},harvest:stock};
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
  const held = await (await post('orders',{...decision,input:{...decision.input,revision:again.revision}},owner)).json();
  // Less, or another day, needs no link. A crop added is priced from the live one.
  const change = {...decision.input,action:'change',revision:held.revision,amounts:[11000]};
  const pea = {row:'micro_pea',unit:'tray',variant:'',amount:1000,cents:800};
  await put({paused:'1'});
  assert.equal((await post('orders',{input:{...change,add:[pea]},harvest:stock},owner)).status,412);
  assert.equal((await post('orders',{input:{...change,action:'offers',day:today},harvest:stock},owner)).status,412);
  const less = await post('orders',{input:change,harvest:stock},owner);
  assert.equal(less.status,200);
  const to = async (view,amounts,more) => post('orders',{input:{...change,amounts,revision:view.revision,...more},harvest:stock},owner);
  await put({base:'old'});
  const lower = await to(await less.json(),[10000]);
  assert.equal(lower.status,200);
  // An amount raised again takes back the weekly share that is still left, so it waits for the live link.
  const low = await lower.json();
  assert.equal((await to(low,[12000])).status,412);
  await put();
  const back12 = await to(low,[12000]);
  assert.equal(back12.status,200);
  const raised = await back12.json();
  assert.equal(raised.orders[0].lines[0].share,undefined);
  assert.equal((await to(raised,[12000],{add:[pea]})).status,200);
  const state = await worker.fetch(new Request('https://sync/state',{headers:owner}),env);
  assert.equal((await state.json()).orders,true);
  const other = 'chef/links/'+'b'.repeat(43)+'.json';
  const putOther = extra=>bucket.put(other,JSON.stringify({...sheet('b'),mondays:[monday(today)]}),
    {customMetadata:{account:'b',year,base:stamp,...extra}});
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
  assert.deepEqual(await farm({action:'summary'}),{pending:3,packing:0,ready:0,attention:0,nextPack:null,bills:0});
  await assert.rejects(chef({action:'summary'}));
  const racing = await Promise.allSettled(Array.from({length:8},()=>attempt(rows)));
  assert.equal(racing.filter(r=>r.status==='fulfilled').length,1);
  const view = await farm();
  assert.equal(view.revision,first.revision+1);
  assert.equal(view.stock[0].held,14000);
  assert.deepEqual(view.summary,{pending:0,packing:3,ready:0,attention:0,nextPack:day,bills:0});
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

test('the farm is told by the greenhouse relay: once each, no address given, and a refusal is held for review',async()=>{
  const {chef,farm,act,env}=setup(), seen=[];
  const {sendPending}=await import('../worker/orders/service.mjs');
  await chef(cart());
  await sendPending(env);
  assert.equal((await farm()).mail.pending,1);
  assert.equal((await farm()).mail.ready,false);
  env.FARM_MAIL={send:async m=>{seen.push(m);return {ok:true};}};
  assert.equal((await farm()).mail.ready,true);
  await sendPending(env);
  await sendPending(env);
  assert.equal(seen.length,1);
  assert.deepEqual(Object.keys(seen[0]).sort(),['subject','text']);
  assert.match(seen[0].subject,/Order requested · Kitchen a/);
  env.FARM_MAIL.send=async()=>{seen.push(0);throw Error('relay');};
  await farm(act(await farm(),'reserve'));
  await sendPending(env);
  await sendPending(env);
  assert.equal(seen.length,2);
  assert.equal((await farm()).mail.review,1);
});
test('orders leave the farm mailbox room for freeze warnings, and what waits goes the next day',async()=>{
  const {env}=setup();
  const {flushNotices}=await import('../worker/orders/notifications.mjs');
  let book={outbox:Array.from({length:45},(_,i)=>({id:'n'+i,subject:'s',text:'t',state:'pending',attempts:0,until:0}))}, sent=0;
  env.FARM_MAIL={send:async()=>{sent++;return {ok:true};}};
  const flush=at=>flushNotices(env,async()=>({book:structuredClone(book)}),async s=>{book=structuredClone(s.book);},undefined,at);
  for (let i=0;i<8;i++) await flush(now);
  assert.equal(sent,40);
  assert.equal(book.outbox.length,5);
  await flush(now+86400000);
  assert.equal(sent,45);
});

test('a finished practice order is taken out with its hold and unsent notices, and nothing else is',async()=>{
  const {chef,farm,act,run,saved,env}=setup();
  await chef(cart(item(4000)));
  await chef(cart(item(6000)),'b');
  const key=(await saved()).orders.find(o=>o.buyer==='a').key;
  const remove=async (more={})=>farm({action:'practice-remove',key,revision:(await saved()).revision,...more});
  await assert.rejects(remove(),e=>e.status===409);
  await farm(act(await farm(),'approve',{key}));
  await assert.rejects(remove(),e=>e.status===409);
  await run();
  await assert.rejects(remove({revision:0}),e=>e.status===409);
  assert.equal((await farm()).stock[0].free,20000);
  const left=await remove();
  assert.deepEqual(left.orders.map(o=>[o.buyer,o.state]),[['b','pending']]);
  assert.equal(left.stock[0].free,24000);
  assert.deepEqual((await saved()).outbox.map(j=>/Kitchen b/.test(j.subject)),[true]);
});
test('an order billed to the real books can never be taken out',async()=>{
  const {chef,farm,act,run,saved,env}=setup();
  env.QBO_MAP.mode='production';
  env.LIVE_COMPANY='100';
  await chef(cart());
  await farm(act(await farm(),'approve'));
  await run();
  assert.equal((await saved()).orders[0].invoice.state,'created');
  await assert.rejects(farm(act(await farm(),'practice-remove')),e=>e.status===409);
  assert.equal((await saved()).orders.length,1);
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
  const intuit = {items:[{Id:'3',Name:'Vegetables'},{Id:'4',Name:'Flowers'},{Id:'6',Name:'Microgreens'}],answered:new Map(),item:null,company:'Example Farm',mail:200,lastInvoice:{SalesTermRef:{value:'3'},AllowOnlineCreditCardPayment:true,AllowOnlineACHPayment:true}};
  const send = async (url,options={}) => {
    calls.push({url,options});
    const u = new URL(url), q = u.searchParams.get('query') || '';
    if (u.pathname.endsWith('/revoke')) return Response.json({});
    if (u.pathname.endsWith('/tokens/bearer')) {
      if (intuit.shut) throw Error('no answer');
      return Response.json({access_token:'tok-access',refresh_token:'tok-refresh',expires_in:3600});
    }
    if (u.pathname.includes('/companyinfo/')) return Response.json({CompanyInfo:{CompanyName:intuit.company}});
    if (u.pathname.endsWith('/pdf')) return new Response('%PDF-1.4 made up',{headers:{'content-type':'application/pdf'}});
    if (u.pathname.endsWith('/send')) { mails.push(u); if (intuit.mail==='lost') throw Error('lost'); return Response.json({},{status:intuit.mail}); }
    const people = [{Id:'40',SyncToken:'0',DisplayName:'KITCHEN A LLC',PrimaryEmailAddr:{Address:'books@a.example'},BillAddr:{Line1:'1 Pier Rd',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'}},
      {Id:'41',SyncToken:'0',DisplayName:'Someone Else'}];
    if (/from Customer/.test(q)) return Response.json({QueryResponse:{Customer:people}});
    if (/\/customer\/\d+$/.test(u.pathname)) return Response.json({Customer:people.find(c=>u.pathname.endsWith('/'+c.Id))});
    if (/from Item/.test(q)) {
      if (intuit.deaf) return new Response('',{status:503});
      const start = Number(/startposition (\d+)/.exec(q)?.[1] || 1);
      return Response.json({QueryResponse:{Item:structuredClone(intuit.items.filter(i=>i.Active !== false).slice(start-1,start+999))}});
    }
    if (u.pathname.endsWith('/item')) return intuit.item(u.searchParams.get('requestid') || '',JSON.parse(options.body));
    if (/from Invoice/.test(q)) return Response.json({QueryResponse:{Invoice:[intuit.lastInvoice]}});
    const b = JSON.parse(options.body);
    return Response.json({Invoice:{Id:'5',DocNumber:'202',CustomerRef:b.CustomerRef,TotalAmt:b.Line.reduce((n,l)=>n+l.Amount,0)}});
  };
  const farm = (input={action:'list'}) => handle(env,'/farm',{input,harvest,sheet:sheet('a'),origin:'https://sync.example'},now,send);
  const chef = input => handle(env,'/kitchen',{input,sheet:sheet('a')},now,send);
  const back = (more={},at=now) => callback(env,{code:'once',realmId:'100',...more},at,send);
  const signIn = async (more) => { const {go} = (await farm({action:'qb-connect'})).qb; return back({state:new URL(go).searchParams.get('state'),...more}); };
  const kitchens = [{id:'a',name:'Kitchen A'}];
  const settle = (more={}) => farm({action:'qb-company',company:intuit.company,kitchens,...more});
  const check = async (more={}) => farm({action:'bill-contact',kitchens,kitchen:'a',business:'Kitchen A LLC',emails:['books@a.example'],
    address:{street:'1 Pier Rd',town:'Exampletown',state:'MA',zip:'02000'},ok:true,revision:(await farm()).billingRevision,...more});
  const invoices = () => calls.filter(c=>/\/invoice\?requestid=/.test(c.url)).map(c=>({url:c.url,body:JSON.parse(c.options.body)}));
  const bill = async () => {
    await chef(cart());
    const v = await farm();
    await farm({action:'approve',key:v.orders[0].key,revision:v.revision});
    await drain(env,send,now);
    return farm();
  };
  return {env,calls,mails,intuit,send,farm,chef,back,signIn,settle,check,invoices,bill};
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
  v = await settle();
  assert.deepEqual([v.mode,v.billTo.a,v.qb.confirmed],['sandbox','',true]);
  assert.equal((await env.BOOK.get('orders/v1')),null);
});
test('a kitchen is billed as before: general item, crop in words, its usual terms and pay buttons',async()=>{
  const {signIn,settle,check,bill,invoices} = signedOut({production:true});
  await signIn(); await settle(); await check();
  const v = await bill();
  assert.equal(v.orders[0].invoice.state,'created');
  const [{url,body}] = invoices();
  assert.match(url,/^https:\/\/quickbooks\.api\.intuit\.com\/v3\/company\/100\/invoice\?requestid=/);
  assert.equal(body.CustomerRef.value,'40');
  assert.deepEqual([body.Line[0].Description,body.Line[0].SalesItemLineDetail.ItemRef.value,body.Line[0].Amount],['Tomato · lb','3',24]);
  assert.deepEqual([body.SalesTermRef?.value,body.BillEmail.Address,body.AllowOnlineCreditCardPayment,body.AllowOnlineACHPayment],['3','books@a.example',true,true]);
});
test('a tray of microgreens goes under Microgreens, and a crop with no item is held',async()=>{
  const {signIn,settle,chef,farm,env,send,invoices} = signedOut();
  await signIn(); const {qb} = await settle(); await farm({action:'qb-items',company:qb.company,revision:qb.revision,items:{veg:''}});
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
  const {signIn,settle,check,bill,farm,mails,intuit} = signedOut({production:true});
  await signIn(); await settle(); await check();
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
  const {signIn,settle,check,bill,farm,mails,intuit,env,send:fetcher} = signedOut({production:true});
  await signIn(); await settle(); await check();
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
test('paid is what QuickBooks says is left, and a voided one is not called paid',async()=>{
  const {signIn,settle,bill,farm,intuit,calls,env} = signedOut({production:true});
  await signIn(); await settle();
  const v = await bill(), key = v.orders[0].key, was = await (await env.BOOK.get('orders/v1')).text();
  const says = async inv => { intuit.lastInvoice = {Id:'5',...inv}; return (await farm({action:'invoice-paid'})).paid; };
  assert.deepEqual(await says({TotalAmt:24,Balance:24}),{});
  assert.deepEqual(await says({TotalAmt:24,Balance:4.5}),{[key]:{left:450}});
  assert.deepEqual(await says({TotalAmt:24,Balance:0}),{[key]:{left:0}});
  assert.deepEqual(await says({TotalAmt:0,Balance:0}),{});
  assert.deepEqual(await says({TotalAmt:24}),{});
  assert.deepEqual(await says({Id:'6',TotalAmt:24,Balance:0}),{});
  const asked = calls.filter(c=>/Id%20in/.test(c.url));
  assert.ok(asked.length && asked.every(c=>!c.options.method && !c.options.body));
  assert.equal(await (await env.BOOK.get('orders/v1')).text(),was);
});
test('two that renew the QuickBooks sign-in at once both get the one that was saved, though the second is refused',async()=>{
  const {env} = setup(), file = tokenFile(env,'sandbox/100'), put = (access,expires) => env.BOOK.put(file,JSON.stringify({refresh:'r',access,expires}));
  await put('old',0);
  const refused = async () => { await put('winner',Date.now()+3600000); return new Response('{}',{status:400}); };
  assert.equal(await access(env,refused,'sandbox/100'),'winner');
  await put('old',0);
  assert.equal(await access(env,async()=>new Response('{}',{status:400}),'sandbox/100'),null);
});
test('an address QuickBooks refuses can be tried again',async()=>{
  const {signIn,settle,check,bill,farm,mails,intuit} = signedOut({production:true});
  await signIn(); await settle(); await check();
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
  const {signIn,settle,farm,calls,back,env} = signedOut({production:true});
  await signIn(); await settle();
  const again = new URL((await farm({action:'qb-connect'})).qb.go).searchParams.get('state');
  assert.deepEqual([await back({state:again}),await back({state:again})],[true,false]);
  assert.equal((await farm()).mode,'production');
  let v = await farm({action:'qb-disconnect'});
  assert.equal(v.mode,'off');
  assert.ok(calls.some(c=>c.url.endsWith('/revoke')));
  assert.ok(!await env.BOOK.get('oauth/production/100/real'));
  await signIn();
  v = await farm({action:'qb',kitchens:[{id:'a',name:'Kitchen A'}]});
  assert.deepEqual([v.mode,v.qb.kitchens[0].customer],['off','40']);
  await signIn({realmId:'300'});
  v = await farm({action:'qb',kitchens:[{id:'a',name:'Kitchen A'}]});
  assert.deepEqual([v.mode,v.qb.kitchens[0].customer],['off','']);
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
  const farm = (input={action:'list'},s=sheet('harbor'),at=now) => handle(env,'/farm',{input:{kitchens,...input},harvest,sheet:s,origin:'https://sync.example'},at,send);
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
  await assert.rejects(sb.farm({action:'qb-test'}),/Confirm the company/);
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

// ── Where each kitchen's invoices go (#1241) ──
const pier = {street:'10 Pier Road',town:'Exampletown',state:'MA',zip:'02000'};
const contact = (rig,more={}) => async at => rig.farm({action:'bill-contact',kitchen:'harbor',business:'Harbor Cafe LLC',emails:['office@harbor.example'],address:pier,ok:true,
  revision:(await rig.farm()).billingRevision,...more},undefined,at);
// Harbor Café buys 12 lb, the order is packed and its invoice made.
async function billed(rig) {
  const s = {...sheet('harbor'),restaurant:{id:'harbor',name:'Harbor Café'}};
  await handle(rig.env,'/kitchen',{input:cart(),sheet:s},now,rig.send);
  const v = await rig.farm({action:'list'},s);
  await rig.farm({action:'approve',key:v.orders[0].key,revision:v.revision},s);
  await drain(rig.env,rig.send,now);
  return rig.farm({action:'list'},s);
}
const mail = (rig,v,to=['office@harbor.example']) => rig.farm({action:'invoice-send',key:v.orders[0].key,revision:v.revision,to});

test('a kitchen’s emails and address are kept with QuickBooks off, and still read checked July 27 the next day',async()=>{
  const rig = booksRig(), july = Date.parse('2027-07-27T14:00:00Z');
  let v = await rig.farm();
  assert.deepEqual(v.billing.harbor,{emails:[],address:[],business:'',place:null,checked:'',paper:false,ready:false});
  assert.equal(v.billingRevision,0);
  await contact(rig)(july);
  v = await rig.farm({action:'list'},undefined,july+86400000);
  assert.deepEqual(v.billing.harbor,{business:'Harbor Cafe LLC',emails:['office@harbor.example'],address:['10 Pier Road','Exampletown, MA 02000'],place:pier,
    checked:'2027-07-27',paper:false,ready:true});
  assert.equal(v.billing.dune.checked,'');
  assert.equal(rig.calls.length,0);
  assert.equal(await rig.env.BOOK.get('orders/v1'),null);
});
test('details nobody has checked are saved without a day, and any change takes the day off',async()=>{
  const rig = booksRig();
  let v = await contact(rig,{address:null,ok:false})();
  assert.deepEqual([v.billing.harbor.emails,v.billing.harbor.place,v.billing.harbor.checked],[['office@harbor.example'],null,'']);
  v = await contact(rig)();
  assert.equal(v.billing.harbor.checked,day);
  v = await contact(rig,{emails:['new@harbor.example'],ok:undefined})();
  assert.deepEqual([v.billing.harbor.emails,v.billing.harbor.checked,v.billing.harbor.ready],[['new@harbor.example'],'',false]);
});
test('Yes is refused without an email or a whole address, and a stale page cannot save over a newer one',async()=>{
  const rig = booksRig();
  await contact(rig)();
  const before = await (await rig.env.BOOK.get('billing/v1')).text();
  for (const [more,why] of [[{address:null},/whole mailing address/],[{emails:[]},/Add an email/],[{address:{...pier,zip:''}},/street, town, state and ZIP/],
    [{address:{...pier,state:'Mass'}},/street, town, state and ZIP/],[{emails:['not an email']},/email address/],[{emails:['a@b.co','A@b.co']},/listed once/],
    [{emails:['a'.repeat(50)+'@b.example','c'.repeat(50)+'@b.example']},/100 characters/],[{kitchen:'nobody'},/Choose a kitchen/],[{revision:0},/details changed/],[{business:'Two\nlines'},/business name/]]) {
    await assert.rejects(contact(rig,more)(),why);
  }
  assert.equal(await (await rig.env.BOOK.get('billing/v1')).text(),before);
});
test('on Intuit’s practice company nothing about a restaurant is written, billed or mailed',async()=>{
  const rig = booksRig();
  await rig.signIn(); await rig.confirmCompany();
  // Matched on the page before, to one of Intuit's made-up customers.
  await rig.env.BOOK.put('quickbooks/v1',JSON.stringify({...JSON.parse(await rig.stored()),customers:{harbor:{id:'40',name:'Harbor Cafe LLC'}}}));
  let v = await contact(rig)();
  assert.equal(v.billing.harbor.checked,day);
  assert.equal(v.billing.harbor.books,undefined);
  v = await billed(rig);
  assert.equal(v.orders[0].invoice.state,'created');
  const [made] = rig.invoices();
  assert.equal(made.CustomerRef.value,'40');
  assert.doesNotMatch(JSON.stringify(made),/harbor\.example|Pier Road|BillEmail|BillAddr/);
  await assert.rejects(mail(rig,v),/practice company/);
  assert.deepEqual([rig.writes.length,rig.mails.length],[0,0]);
  const t = await rig.farm({action:'qb-test'});
  assert.equal(t.qb.test.number,'1082');
});
test('a practice company confirmed before this change still bills, once Intuit answers',async()=>{
  const rig = booksRig();
  await rig.signIn(); await rig.confirmCompany();
  const {standin,...old} = JSON.parse(await rig.stored());
  assert.equal(standin,'40');
  await rig.env.BOOK.put('quickbooks/v1',JSON.stringify(old));
  const v = await billed(rig);
  assert.deepEqual([v.orders[0].invoice.state,rig.invoices()[0]?.CustomerRef.value],['created','40']);
});
test('confirming the real books matches every kitchen, however many',async()=>{
  const many = Array.from({length:25},(_,i)=>({id:'k'+i,name:'Bistro '+i}));
  const rig = booksRig({production:true,customers:many.map((k,i)=>({Id:String(100+i),SyncToken:'0',Active:true,DisplayName:k.name}))});
  await rig.signIn();
  await rig.farm({action:'qb-company',company:rig.qb.company,kitchens:many});
  assert.deepEqual(Object.values(JSON.parse(await rig.stored()).customers).map(c=>c.id),many.map((_,i)=>String(100+i)));
});
test('an unchecked kitchen is packed and billed, and Send waits until its details are checked',async()=>{
  const rig = booksRig({production:true});
  await rig.signIn(); await rig.confirmCompany();
  await contact(rig,{ok:false})();
  const v = await billed(rig), [made] = rig.invoices();
  assert.equal(v.orders[0].invoice.state,'created');
  assert.deepEqual([made.CustomerRef.value,made.BillEmail,made.BillAddr],['40',undefined,undefined]);
  await assert.rejects(mail(rig,v),/Harbor Café’s email and mailing address are not checked/);
  assert.equal(rig.mails.length,0);
  await contact(rig)();
  await assert.rejects(mail(rig,v,['other@harbor.example']),/address changed/);
  assert.equal((await mail(rig,v)).orders[0].invoice.mail.state,'sent');
  assert.equal(rig.mails[0].searchParams.get('sendTo'),'office@harbor.example');
  const book = await (await rig.env.BOOK.get('orders/v1')).json();
  assert.equal(book.orders[0].invoice.body.BillAddr,undefined);
});
test('on the real books an empty address is filled, a different email is left alone until he presses, and the invoice uses his',async()=>{
  const rig = booksRig({production:true,customers:[
    {Id:'40',SyncToken:'1',Active:true,DisplayName:'Harbor Cafe LLC',PrimaryEmailAddr:{Address:'old@harbor.example'}},
    {Id:'41',SyncToken:'2',Active:true,DisplayName:'Dune House'}]});
  await contact(rig)();
  await rig.signIn();
  assert.equal(rig.writes.length,0);
  await rig.confirmCompany();
  assert.deepEqual(rig.writes.map(w=>w.body),[{sparse:true,Id:'40',SyncToken:'1',
    BillAddr:{Line1:'10 Pier Road',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'}}]);
  let v = await rig.farm();
  assert.deepEqual(v.billing.harbor.books,{state:'differs',name:'Harbor Cafe LLC',emails:['old@harbor.example']});
  await billed(rig);
  const [made] = rig.invoices();
  assert.deepEqual([made.BillEmail?.Address,made.BillAddr?.Line1,made.BillAddr?.Line2,made.SalesTermRef?.value],['office@harbor.example','Harbor Cafe LLC','10 Pier Road','3']);
  assert.equal(rig.qb.customers[0].PrimaryEmailAddr.Address,'old@harbor.example');
  v = await contact(rig,{replace:true})();
  assert.equal(rig.qb.customers[0].PrimaryEmailAddr.Address,'office@harbor.example');
  assert.deepEqual(v.billing.harbor.books,{state:'kept',name:'Harbor Cafe LLC'});
  assert.equal(rig.qb.customers[1].SyncToken,'2');
});
test('the same address written another way in QuickBooks is the same, and a different one is shown and kept',async()=>{
  const at = BillAddr => booksRig({production:true,customers:[{Id:'40',SyncToken:'1',Active:true,DisplayName:'Harbor Cafe LLC',PrimaryEmailAddr:{Address:'office@harbor.example'},BillAddr}]});
  const same = at({Id:'7',Line1:'HARBOR CAFE LLC',Line2:'10 Pier Road',Line3:'Exampletown, MA  02000'}), other = at({Id:'7',Line1:'PO Box 12',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'});
  for (const rig of [same,other]) { await rig.signIn(); await rig.confirmCompany(); await contact(rig)(); }
  assert.deepEqual((await same.farm()).billing.harbor.books,{state:'kept',name:'Harbor Cafe LLC'});
  assert.deepEqual((await other.farm()).billing.harbor.books,{state:'differs',name:'Harbor Cafe LLC',address:['PO Box 12','Exampletown, MA 02000']});
  assert.deepEqual([same.writes.length,other.writes.length,other.qb.customers[0].BillAddr.Line1],[0,0,'PO Box 12']);
});
test('a name that is only likely is asked once and never billed on a guess',async()=>{
  const rig = booksRig({production:true,customers:[{Id:'40',SyncToken:'1',Active:true,DisplayName:'Harbor Freight Tools'},{Id:'41',SyncToken:'2',Active:true,DisplayName:'Dune House'}]});
  await rig.signIn(); await rig.confirmCompany();
  let v = await contact(rig)();
  assert.deepEqual(v.billing.harbor.books,{state:'ask',likely:{id:'40',name:'Harbor Freight Tools'}});
  v = await billed(rig);
  assert.equal(v.orders[0].invoice.state,'check');
  assert.deepEqual([rig.writes.length,rig.invoices().length],[0,0]);
  await contact(rig,{kitchen:'dune',business:'Dune House'})();
  // A customer that is another kitchen's, or not there, is not taken.
  v = await contact(rig,{customer:'41'})();
  assert.equal(v.billing.harbor.books.state,'ask');
  rig.qb.customers.push({Id:'43',SyncToken:'0',Active:true,DisplayName:'HC Partners'});
  v = await contact(rig,{customer:'43'})();
  assert.deepEqual(v.billing.harbor.books,{state:'kept',name:'HC Partners'});
  v = await contact(rig)();
  assert.equal(v.billing.harbor.books.state,'kept');
  assert.equal(rig.writes.at(-1).body.Id,'43');
});
test('when QuickBooks does not answer, his details are still saved and it says so',async()=>{
  const rig = booksRig({production:true,customers:[{Id:'40',SyncToken:'1',Active:true,DisplayName:'Harbor Cafe'}]});
  await rig.signIn(); await rig.confirmCompany();
  rig.qb.writeOutcome = 'lost-before';
  let v = await contact(rig)();
  assert.deepEqual([v.billing.harbor.checked,v.billing.harbor.books.state],[day,'later']);
  assert.match(v.billing.harbor.books.reason,/did not confirm/);
  rig.qb.writeOutcome = null;
  v = await contact(rig)();
  assert.equal(v.billing.harbor.books.state,'kept');
});
test('contacts saved on the page before are read once, unchecked, and outlast signing in to the real books',async()=>{
  const rig = booksRig();
  await rig.signIn();
  const old = JSON.parse(await rig.stored());
  old.customers = {harbor:{id:'40',name:'Harbor Cafe LLC',emails:[{email:'office@harbor.example',on:true},{email:'old@harbor.example',on:false}],
    address:{Line1:'10 Pier Road',City:'Exampletown',CountrySubDivisionCode:'MA',PostalCode:'02000'},paper:true},dune:{id:'41',name:'Dune House',email:'desk@dune.example'}};
  await rig.env.BOOK.put('quickbooks/v1',JSON.stringify(old));
  let v = await rig.farm();
  assert.deepEqual([v.billing.harbor.emails,v.billing.harbor.place,v.billing.harbor.checked],[['office@harbor.example'],pier,'']);
  assert.deepEqual([v.billing.dune.emails,v.billing.dune.place],[['desk@dune.example'],null]);
  Object.assign(rig.env,{QBO_CLIENT_ID:'real',QBO_CLIENT_SECRET:'real-secret'});
  const {go} = (await rig.farm({action:'qb-connect'})).qb;
  assert.equal(await callback(rig.env,{code:'once',realmId:'900',state:new URL(go).searchParams.get('state')},now,rig.send),true);
  assert.equal(JSON.parse(await rig.stored()).customers,undefined);
  v = await rig.farm();
  assert.deepEqual([v.billing.harbor.emails,v.billing.dune.emails],[['office@harbor.example'],['desk@dune.example']]);
});
test('emails, addresses and business names never leave the farm side',async()=>{
  const rig = booksRig({production:true});
  await rig.signIn(); await rig.confirmCompany();
  await contact(rig,{business:'Private Entity LLC',emails:['secret-ap@harbor.example'],address:{...pier,street:'PO Box 999'}})();
  await billed(rig);
  const s = {...sheet('harbor'),restaurant:{id:'harbor',name:'Harbor Café'}};
  const out = [await handle(rig.env,'/kitchen',{input:{action:'menu'},sheet:s},now,rig.send),
    await handle(rig.env,'/kitchen',{input:cart(item(2000)),sheet:s},now,rig.send),
    await rig.farm({action:'summary'},s),(await (await rig.env.BOOK.get('orders/v1')).json()).outbox || []];
  for (const part of out) assert.doesNotMatch(JSON.stringify(part),/secret-ap|PO Box 999|Private Entity|Harbor Cafe LLC/);
  assert.doesNotMatch(JSON.stringify(await rig.farm({action:'qb'})),/tok-access|tok-refresh|"100"|production\/100/);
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
  // The farm's phone number reaches the kitchen's page as digits, a farm without one sends none, and nothing else passes for one.
  const dialed = (phone, id = 'ring') => ({ ...built, restaurant: { ...built.restaurant, id }, farm: { ...built.farm, phone } });
  assert.deepEqual((await publish('p'.repeat(43), dialed('5085550123'))).farm, { name: built.farm.name, phone: '5085550123' });
  assert.deepEqual(liveSheet.farm, { name: built.farm.name });
  for (const phone of ['555-0123', '50855501234', 5085550123, 'javascript:1', '']) await assert.rejects(publish('q'.repeat(43), dialed(phone, 'other')), { actual: 400 });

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




// New York clock: EDT is four hours behind UTC, EST five.
const rule = {days:[2,4,6],times:[{from:'14:00',to:'16:00'},{from:'08:00',to:'10:00'}],by:'12:00',before:1};
const morning = {from:'08:00',to:'10:00'};
const at = s => Date.parse(s);
function delivering() {
  const t = setup();
  const on = (date) => ({...sheet('a'),mondays:[monday(date)]});
  const chefAt = (when,date,input={action:'menu'}) => handle(t.env,'/kitchen',{input,sheet:on(date)},at(when));
  const order = (date,time,more={}) => ({...cart(item(1000)),day:date,...(time && {time}),...more});
  const set = async (delivery=rule) => t.farm({action:'delivery-save',revision:(await t.farm()).revision,delivery});
  return {...t,chefAt,order,set};
}

test('the grower saves days, times in order and a cut-off; bad or stale settings and chefs are refused',async()=>{
  const {farm,chef,set,saved,env}=delivering();
  assert.equal((await farm()).delivery,null);
  const view=await set();
  assert.deepEqual(view.delivery.times.map(t=>t.from),['08:00','14:00']);
  const good=await saved();
  for (const bad of [{days:'2'},{days:[2,2]},{days:[0]},{days:[8]},{times:[]},{times:[morning,morning]},
    {times:[{from:'10:00',to:'10:00'}]},{times:[{from:'8:00',to:'10:00'}]},{times:Array.from({length:13},(_,i)=>({from:'08:'+(10+i),to:'10:00'}))},
    {by:'24:00'},{before:8},{before:-1},{before:1.5}]) await assert.rejects(set({...rule,...bad}),{status:400});
  await assert.rejects(farm({action:'delivery-save',revision:view.revision}),{status:400});
  await assert.rejects(farm({action:'delivery-save',revision:view.revision-1,delivery:null}),{status:409});
  await assert.rejects(chef({action:'delivery-save',revision:view.revision,delivery:null}),{status:400});
  assert.deepEqual(await saved(),good);
  const service=(await import('../worker/orders/service.mjs')).default;
  const {bucket}=fakeBucket();
  await bucket.put('plan','plan');
  await bucket.put('chef/links/'+'a'.repeat(43)+'.json',JSON.stringify(sheet('a')),
    {customMetadata:{account:'a',year:'2027',base:(await bucket.head('plan')).etag}});
  const res=await worker.fetch(new Request('https://sync/chef/s/'+'a'.repeat(43)+'/orders',{method:'POST',
    headers:{'content-type':'application/json'},
    body:JSON.stringify({input:{action:'delivery-save',revision:view.revision,delivery:null}})}),
    {PLAN:bucket,SYNC_KEY:crypto.randomUUID(),ORDERS:{fetch:(u,init)=>service.fetch(new Request(u,init),env,{waitUntil:()=>{}})}});
  assert.equal(res.status,400);
  assert.deepEqual(await saved(),good);
  assert.equal((await set(null)).delivery,null);
});

test('with no day on, a chef sees no day and an order from a page left open is refused',async()=>{
  const {chefAt,order,set,saved}=delivering();
  await set({...rule,days:[],times:[]});
  const now='2026-08-10T12:00:00Z';
  assert.deepEqual((await chefAt(now,'2026-08-11')).dates,[]);
  const before=await saved();
  await assert.rejects(chefAt(now,'2026-08-11',order('2026-08-11')),{status:409});
  assert.deepEqual(await saved(),before);
});

test('a day is offered and taken up to the cut-off, then refused with nothing saved',async()=>{
  const {chefAt,order,set,saved}=delivering();
  await set();
  const open='2027-07-28T15:59:00Z', shut='2027-07-28T16:00:00Z'; // Wednesday 11:59 and 12:00
  const menu=await chefAt(open,'2027-07-29');
  assert.equal(menu.dates[0],'2027-07-29');
  assert.ok(menu.dates.every(d=>[2,4,6].includes(new Date(d).getUTCDay())));
  assert.equal(menu.times.length,2);
  assert.equal(menu.cutoffs['2027-07-29'],at(shut));
  assert.deepEqual(menu.weeks.map(w=>w.week),[...new Set(menu.dates.map(monday))]);
  const sent=order('2027-07-29',morning);
  await chefAt(open,'2027-07-29',sent);
  assert.equal((await chefAt(shut,'2027-07-29')).dates[0],'2027-07-31');
  const before=await saved();
  for (const input of [order('2027-07-29',morning),order('2027-07-29'),
    order('2027-07-30',morning),order('2027-07-30'), // Friday
    order('2027-07-31',{from:'09:00',to:'10:00'}),order('2027-07-31',{from:'08:00',to:'16:00'}),order('2027-07-31','08:00')]) {
    await assert.rejects(chefAt(shut,'2027-07-29',input),{status:409});
  }
  assert.deepEqual(await saved(),before);
  // Sent twice: still received after the cut-off, but not with another time or none.
  assert.equal((await chefAt(shut,'2027-07-29',sent)).orders.length,1);
  for (const time of [{from:'14:00',to:'16:00'},undefined]) {
    await assert.rejects(chefAt(shut,'2027-07-29',{...sent,time}),/earlier order/);
  }
  assert.deepEqual(await saved(),before);
});

test('the cut-off follows the New York clock across both daylight-saving changes',async()=>{
  const {chefAt,set}=delivering();
  await set({...rule,days:[1,2,3,4,5,6,7]});
  for (const [date,cutoff] of [
    ['2027-03-14','2027-03-13T17:00:00Z'],['2027-03-15','2027-03-14T16:00:00Z'],
    ['2027-11-07','2027-11-06T16:00:00Z'],['2027-11-08','2027-11-07T17:00:00Z']]) {
    const open=new Date(at(cutoff)-60000).toISOString();
    assert.equal((await chefAt(open,date)).cutoffs[date],at(cutoff),date);
    await assert.rejects(chefAt(cutoff,date,{...cart(item(1000)),day:date}),/closed/);
    await chefAt(open,date,{...cart(item(1000)),day:date});
  }
});

test('same-day ordering refuses a time that has started, and a day with none left',async()=>{
  const {chefAt,order,set}=delivering();
  await set({...rule,by:'23:00',before:0});
  const day='2027-07-29', eight='2027-07-29T12:00:00Z', two='2027-07-29T18:00:00Z';
  await chefAt('2027-07-29T11:59:00Z',day,order(day,morning));
  await assert.rejects(chefAt(eight,day,order(day,morning)),/already started/);
  await chefAt(eight,day,order(day,{from:'14:00',to:'16:00'}));
  assert.equal((await chefAt(eight,day)).dates[0],day);
  assert.notEqual((await chefAt(two,day)).dates[0],day);
  await assert.rejects(chefAt(two,day,order(day)),/closed/);
});

test('with no setting the menu keeps its shape, a time is refused and an old order still answers',async()=>{
  const {chef,set,saved}=delivering();
  const menu=await chef();
  assert.deepEqual(Object.keys(menu),['restaurant','dates','weeks','orders']);
  assert.equal(menu.dates.length,14);
  await assert.rejects(chef({...cart(),time:morning}),{status:409});
  assert.equal((await saved().catch(()=>null))?.orders.length||0,0);
  const sent=cart();
  await chef(sent);
  const first=(await saved()).orders[0];
  assert.equal(first.signature,JSON.stringify([day,'',[['tom','','lb',12000,200]]]));
  assert.equal('time' in first,false);
  await set({...rule,days:[1]});
  assert.equal((await chef(sent)).orders.length,1);
});

test('an order keeps its time through setting changes, both views, the email and billing',async()=>{
  const {chefAt,order,set,farm,act,saved,run,posts}=delivering();
  await set();
  const when='2027-07-28T12:00:00Z', date='2027-07-29';
  await chefAt(when,date,order(date,morning));
  await chefAt(when,date,order(date));
  const sent=(await saved()).orders;
  assert.match((await saved()).outbox[0].text,/Delivery requested for 2027-07-29, 08:00 to 10:00\n/);
  assert.match((await saved()).outbox[1].text,/Delivery requested for 2027-07-29\n/);
  await set({days:[1],times:[{from:'18:00',to:'19:00'}],by:'09:00',before:2});
  await set(null);
  assert.deepEqual((await saved()).orders,sent);
  const view=await farm();
  assert.deepEqual(view.orders.map(o=>o.time),[undefined,morning]);
  assert.deepEqual((await chefAt(when,date)).orders.map(o=>o.time),[undefined,morning]);
  const picked=[{...harvest[0],week:monday(date)}];
  let v=view;
  for (const o of view.orders) {
    v=await farm({action:'approve',key:o.key,revision:v.revision},picked,{...sheet('a'),mondays:[monday(date)]});
  }
  await run();await run();
  assert.equal(posts.length,2);
  assert.deepEqual(v.orders.map(o=>[o.state,o.time]),[['final',undefined],['final',morning]]);
});

// Tomatoes 20 lb asked and approved, 24 lb picked: what the grower changes goes back to what is free and off the harvest sheet.
async function approved(ask=[item(20000),{row:'micro_pea',unit:'tray',amount:1000,variant:'',cents:800}],more={}) {
  const t = setup(), s = {...sheet('a'),crops:[{...sheet('a').crops[0],weekly:[30]}]};
  const chef = input => handle(t.env,'/kitchen',{input,sheet:s},now);
  const farm = (input={action:'list'},h=harvest) => handle(t.env,'/farm',{input,harvest:h,sheet:s},now);
  await chef(cart(...ask));
  const v = await farm();
  const amounts = v.orders[0].lines.map(l=>l.requested);
  await farm(t.act(v,'reserve',{amounts,decisions:amounts.map(()=>'approve'),...more}));
  const change = async (extra,h) => farm(t.act(await farm(),'change',extra),h);
  return {...t,chef,farm,change};
}
const tom = view => view.stock.find(x=>x.row==='tom');
test('20 lb of tomatoes become 12: 8 are free to sell, or 8 come off the harvest sheet, and the same press the other way undoes it',async()=>{
  const {farm,change,chef,act,saved} = await approved();
  assert.equal((await farm()).change,true);
  assert.equal(tom(await farm()).free,4000);
  const less = await change({amounts:[12000,1000]});
  assert.equal(tom(less).free,12000);
  assert.deepEqual([less.orders[0].lines[0].requested,less.orders[0].lines[0].approved],[20000,12000]);
  assert.equal((await chef({action:'menu'})).orders[0].lines[0].approved,12000);
  assert.equal(tom(await change({amounts:[20000,1000]})).free,4000);
  const unpicked = await farm({action:'list'},[]);
  assert.equal(tom(unpicked).needed,20000);
  assert.equal(tom(await change({amounts:[12000,1000]},[])).needed,12000);
  await farm(act(await farm(),'pack',{packed:[{amount:12000},{amount:1000}]}));
  assert.equal((await saved()).orders[0].invoice.total,3200);
});
test('a grower can give more than was asked, take a crop off and put it back, but never take everything off or change a packed order',async()=>{
  const {farm,change,act,saved,chef} = await approved();
  const more = await change({amounts:[22000,0]});
  assert.deepEqual(more.orders[0].lines.map(l=>l.approved),[22000,0]);
  assert.equal(more.orders[0].lines[1].reservationReason,'Taken off');
  const back = await change({amounts:[22000,1000]});
  assert.equal('reservationReason' in back.orders[0].lines[1],false);
  const before = await saved();
  for (const amounts of [[0,0],[22000],[22000,1500],[-1,1000],undefined]) await assert.rejects(change({amounts}),{status:400});
  await assert.rejects(farm(act(await farm(),'change',{amounts:[1000,1000],revision:0})),{status:409});
  await assert.rejects(chef({action:'change',key:before.orders[0].key,amounts:[1000,1000]}));
  assert.deepEqual(await saved(),before);
  await farm(act(await farm(),'pack',{packed:[{amount:22000},{amount:1000}]}));
  await assert.rejects(change({amounts:[1000,1000]}),{status:409});
  await chef(cart(item(2000)));
  await assert.rejects(change({amounts:[1000]}),{status:409});
});
test('an order moves to another day and time, and its produce with it',async()=>{
  const {farm,change} = await approved();
  await farm({action:'delivery-save',revision:(await farm()).revision,delivery:rule});
  const amounts = [20000,1000], next = '2027-08-16';
  const moved = (await change({amounts,day:next,time:{from:'08:00',to:'10:00'}}));
  const o = moved.orders[0];
  assert.deepEqual([o.day,o.week,o.time],[next,next,{from:'08:00',to:'10:00'}]);
  assert.equal(moved.stock.find(x=>x.row==='tom' && x.week===week).free,24000);
  assert.equal(moved.stock.find(x=>x.row==='tom' && x.week===next).needed,20000);
  await farm({action:'delivery-save',revision:moved.revision,delivery:null});
  assert.deepEqual((await change({amounts:[12000,1000]})).orders[0].time,{from:'08:00',to:'10:00'});
  for (const bad of [{day:'2027-08-09'},{day:'2027-08-24'},{day:'soon'}]) await assert.rejects(change({amounts,...bad}),{status:400});
  await assert.rejects(change({amounts,time:{from:'09:00',to:'10:00'}}),{status:409});
});
test('a crop is added at the kitchen’s own price, and goes again when the order goes back to review',async()=>{
  const {farm,change,act} = await approved([item(20000)]);
  const pea = {row:'micro_pea',unit:'tray',variant:'',amount:2000,cents:800};
  const list = await farm(act(await farm(),'offers',{day}));
  assert.deepEqual(list.offers.map(x=>[x.row,x.cents]),[['tom',200],['micro_pea',800]]);
  for (const [bad,status] of [[{cents:700},412],[{row:'fig'},412],[{amount:500},400],[{amount:0},400],[{row:'tom',unit:'lb',cents:200},400]]) {
    await assert.rejects(change({amounts:[20000],add:[{...pea,...bad}]}),{status});
  }
  const o = (await change({amounts:[20000],add:[pea]})).orders[0];
  assert.deepEqual([o.lines[1].name,o.lines[1].approved,o.lines[1].requested,o.lines[1].cents],['Pea',2000,2000,800]);
  assert.equal((await change({amounts:[20000,0]})).orders[0].lines.length,1);
  await change({amounts:[20000],add:[pea]});
  const again = await farm(act(await farm(),'reopen'));
  assert.deepEqual(again.orders[0].lines.map(l=>l.name),['Tomato']);
});
test('a share held from a short harvest grows only by what is picked and free',async()=>{
  const {change} = await approved([item(20000)],{fixed:true});
  await assert.rejects(change({amounts:[25000]}),{status:409});
  assert.equal(tom(await change({amounts:[24000]})).free,0);
  await assert.rejects(change({amounts:[24000],day:'2027-08-16'}),{status:409});
  assert.equal(tom(await change({amounts:[12000]})).free,12000);
});
test('a held share never grows out of what another approved order counts on',async()=>{
  const {env,farm,change} = await approved([item(10000)],{fixed:true});
  await handle(env,'/kitchen',{input:cart(item(12000)),sheet:sheet('b')},now);
  const v = await farm(), other = v.orders.find(o=>o.buyer==='b');
  const both = await handle(env,'/farm',{input:{action:'reserve',key:other.key,revision:v.revision,amounts:[12000],decisions:['approve']},harvest,sheet:sheet('b')},now);
  assert.equal(tom(both).free,2000);
  const mine = both.orders.find(o=>o.buyer==='a').key;
  await assert.rejects(change({key:mine,amounts:[12500]}),{status:409});
  const more = await change({key:mine,amounts:[12000]});
  assert.deepEqual([tom(more).free,tom(more).byDay[day].stock],[0,12000]);
});
test('an order that was moved goes back to review on the day and time the kitchen asked for',async()=>{
  const {farm,change,act,saved} = await approved();
  await farm({action:'delivery-save',revision:(await farm()).revision,delivery:rule});
  const amounts = [20000,1000];
  await change({amounts,day:'2027-08-16',time:{from:'08:00',to:'10:00'}});
  await change({amounts,day:'2027-08-17'});
  await assert.doesNotReject(async()=>farm(act(await farm(),'reopen')));
  const back = (await farm()).orders[0];
  assert.deepEqual([back.day,back.week,back.time,back.state],[day,week,undefined,'pending']);
  assert.equal('asked' in (await saved()).orders[0],false);
});
test('what the grower gives beyond a request leaves the kitchen its weekly share',async()=>{
  const {farm,change,chef,act} = await approved([item(20000)]);
  await chef(cart(item(10000)));
  const first = (await farm()).orders.find(o=>o.state==='reserved').key;
  await change({key:first,amounts:[24000]});
  const next = async () => { const v = await farm(); return {...act(v,'reserve',{amounts:[10000],decisions:['approve']}),key:v.orders.find(o=>o.state==='pending').key}; };
  await assert.doesNotReject(async()=>farm(await next()));
  await change({key:first,amounts:[20000],day:'2027-08-16'});
  assert.equal((await chef({action:'menu'})).weeks[0].items.find(x=>x.row==='tom').remaining,0);
});
test('an amount lowered and raised again takes only the weekly share still left, so a later order can be approved',async()=>{
  const {farm,change,chef,act,saved} = await approved([item(20000)]);
  const left = async () => (await chef({action:'menu'})).weeks[0].items.find(x=>x.row==='tom').remaining;
  await change({amounts:[12000]});
  assert.equal(await left(),18000);
  await change({amounts:[20000]});
  assert.equal(await left(),10000);
  assert.equal((await saved()).orders[0].lines[0].share,undefined);
  await change({amounts:[12000]});
  await chef(cart(item(18000)));
  const first = (await farm()).orders.find(o=>o.state==='reserved').key;
  await change({key:first,amounts:[20000]});
  const v = await farm(), later = v.orders.find(o=>o.state==='pending').key;
  assert.equal(v.orders.find(o=>o.key===first).lines[0].approved,20000);
  await assert.doesNotReject(farm({...act(v,'reserve',{amounts:[18000],decisions:['approve']}),key:later}));
  assert.equal(await left(),0);
  // Back in review, the first order counts as the kitchen sent it again.
  await change({key:later,amounts:[5000]});
  const open = await farm();
  await farm({...act(open,'reopen'),key:first});
  assert.equal(await left(),5000);
});
test('an amount lowered, then raised again, takes its weekly share back: not in season planning, and in full once the crop is no longer offered',async()=>{
  const {farm,act,env,saved,change} = await approved();
  const lower = await change({amounts:[12000,1000]});
  assert.equal(lower.orders[0].lines[0].approved,12000);
  const before = await saved();
  const raise = async s => handle(env,'/farm',{input:act(await farm(),'change',{amounts:[20000,1000]}),harvest,sheet:s},now);
  await assert.rejects(raise({...sheet('a'),planning:true}),{status:412,message:/not up to date/});
  assert.deepEqual(await saved(),before);
  const gone = {...sheet('a'),crops:[{...sheet('a').crops[0],weekly:[0]}]};
  await assert.doesNotReject(raise(gone));
  assert.equal((await farm()).orders[0].lines[0].approved,20000);
  const kitchen = await handle(env,'/kitchen',{input:{action:'menu'},sheet:{...sheet('a'),crops:[{...sheet('a').crops[0],weekly:[30]}]}},now);
  assert.equal(kitchen.weeks[0].items.find(x=>x.row==='tom').remaining,10000);
});
test('an amount raised again never takes the share another order counts on, when the crop or variety is no longer offered or the link is in planning',async()=>{
  const red = {...item(20000),variant:'red'}, blue = {...item(18000),variant:'blue'};
  const vary = (names,weekly=30,more={}) => ({...sheet('a'),...more,crops:[{...sheet('a').crops[0],weekly:[weekly],
    varieties:names.map(id=>({id,name:id,weeks:[0]}))}]});
  const both = vary(['red','blue']);
  // One order lowered from 20 lb to 12, then a second for the 18 lb that frees.
  const two = async () => {
    const t = setup();
    const farm = (s=both,input={action:'list'}) => handle(t.env,'/farm',{input,harvest:[{...harvest[0],picked:60000}],sheet:s},now);
    const chef = input => handle(t.env,'/kitchen',{input,sheet:both},now);
    await chef(cart(red));
    const first = (await farm()).orders[0].key;
    await farm(both,{...t.act(await farm(),'reserve',{amounts:[20000],decisions:['approve']}),key:first});
    const change = async (s,amount,more={}) => farm(s,{...t.act(await farm(),'change',{amounts:[amount],...more}),key:first});
    await change(both,12000);
    await chef(cart(blue));
    const approve = async () => {
      const v = await farm(), second = v.orders.find(o=>o.key!==first).key;
      return farm(both,{...t.act(v,'reserve',{amounts:[18000],decisions:['approve']}),key:second});
    };
    return {change,approve,saved:t.saved};
  };
  for (const s of [vary(['blue']),vary(['red','blue'],0)]) {
    const {change,approve,saved} = await two(), before = await saved();
    await assert.rejects(change(s,20000),{status:412,message:/another of its orders/});
    assert.deepEqual(await saved(),before);
    await approve();
  }
  // Raised with the link live, then moved while it is in planning: the share it holds stays as it was.
  const {change,approve} = await two();
  await change(both,20000);
  await change(vary(['red','blue'],30,{planning:true}),20000,{day:'2027-08-12'});
  await approve();
});
test('a change is refused with another kitchen’s sheet',async()=>{
  const {farm,act,env,saved} = await approved();
  const before = await saved();
  await assert.rejects(handle(env,'/farm',{input:act(await farm(),'change',{amounts:[12000,1000]}),harvest,sheet:sheet('b')},now),{status:412});
  assert.deepEqual(await saved(),before);
});
test('a variety raised again takes only what is left of its own share',async()=>{
  const t = setup(), s = sheet('a');
  s.crops[0] = {...s.crops[0],weekly:[30],varieties:[{id:'v1',name:'Red',photo:'',weeks:[0],weekly:[10]}]};
  const chef = input => handle(t.env,'/kitchen',{input,sheet:s},now), farm = (input={action:'list'}) => handle(t.env,'/farm',{input,harvest,sheet:s},now);
  await chef(cart({...item(10000),variant:'v1'}));
  await farm(t.act(await farm(),'reserve',{amounts:[10000],decisions:['approve']}));
  const first = (await farm()).orders[0].key;
  const change = async amount => farm({...t.act(await farm(),'change',{amounts:[amount]}),key:first});
  await change(4000);
  await chef(cart({...item(6000),variant:'v1'}));
  await change(10000);
  const v = await farm();
  await assert.doesNotReject(farm({...t.act(v,'reserve',{amounts:[6000],decisions:['approve']}),key:v.orders.find(o=>o.state==='pending').key}));
});
test('a change is told to the farm once: in the notice still waiting, or in one of its own',async()=>{
  const {change,saved,env,farm,act} = await approved();
  const mine = async kind => (await saved()).outbox.filter(j=>j.subject.includes(kind));
  await change({amounts:[12000,1000]});
  assert.equal((await mine('Order changed')).length,0);
  assert.match((await mine('Reservation confirmed'))[0].text,/12 lb \(requested 20 lb\)/);
  const book = await saved();
  book.outbox = [];
  await env.BOOK.put('orders/v1',JSON.stringify(book));
  await change({amounts:[11000,1000]});
  await change({amounts:[10000,1000]});
  const told = await mine('Order changed');
  assert.equal(told.length,1);
  assert.match(told[0].text,/10 lb/);
  const held = await saved();
  held.outbox[0].state = 'check';
  await env.BOOK.put('orders/v1',JSON.stringify(held));
  await change({amounts:[9000,1000]});
  const both = await mine('Order changed');
  assert.deepEqual([both.length,new Set(both.map(j=>j.id)).size],[2,2]);
  await farm(act(await farm(),'reopen'));
  assert.equal((await mine('Order changed')).filter(j=>j.state==='pending').length,0);
});

// One item for each crop and unit (#348), against the same made-up Intuit. itemsAt: what it does with the nth item sent, 'lost' (made, and the answer lost), 'down' or a status.
async function named({production=true,itemsAt={}}={}) {
  const t = signedOut({production}), {intuit} = t, sent = [];
  Object.assign(intuit.items[0],{Type:'Service',Taxable:true,SyncToken:'0',IncomeAccountRef:{value:'80',name:'Produce'},SalesTaxCodeRef:{value:'TAX'}});
  Object.assign(intuit.items[1],{Type:'NonInventory',Taxable:false,SyncToken:'0',IncomeAccountRef:{value:'81'},ExpenseAccountRef:{value:'90'}});
  Object.assign(intuit.items[2],{Type:'Service',SyncToken:'0'});
  intuit.item = (req,b) => {
    sent.push({req,...b});
    const how = itemsAt[sent.length];
    if (how === 'down') throw Error('no answer');
    if (typeof how === 'number') return new Response('',{status:how});
    if (req && intuit.answered.has(req)) return Response.json({Item:intuit.answered.get(req)});
    const was = intuit.items.find(i=>i.Id === b.Id);
    if (intuit.items.some(i=>i !== was && i.Name.toLowerCase() === b.Name.toLowerCase())) return Response.json({Fault:{Error:[{code:'6240'}]}},{status:400});
    const item = was ? Object.assign(was,b) : {Id:String(100+intuit.items.length),SyncToken:'0',...b};
    if (!was) intuit.items.push(item);
    intuit.answered.set(req,item);
    if (how === 'lost') throw Error('lost');
    return Response.json({Item:item});
  };
  await t.signIn(); await t.settle();
  const make = (items,more={}) => t.farm({action:'names-make',company:'Example Farm',items,...more}).then(v=>v.names);
  return {...t,sent,make,names:()=>t.farm({action:'names'}).then(v=>v.names)};
}
const crop = (id,name,unit='lb',kind='veg') => ({sku:id+'|'+unit,name,kind});

test('an item carries the crop and unit in its name, the planner’s key as its SKU, and the account and tax of the general item',async()=>{
  const {make,sent,farm} = await named();
  assert.deepEqual((await farm()).itemsMade,[]);
  const got = await make([crop('tomato','Tomatoes'),crop('zinnia','Zinnias','stem','flower')]);
  assert.deepEqual(sent.map(({req,...b})=>b),[
    {Name:'Tomatoes (lb)',Sku:'tomato|lb',Type:'Service',IncomeAccountRef:{value:'80'},Taxable:true,SalesTaxCodeRef:{value:'TAX'}},
    {Name:'Zinnias (stem)',Sku:'zinnia|stem',Type:'NonInventory',IncomeAccountRef:{value:'81'},ExpenseAccountRef:{value:'90'},Taxable:false}]);
  assert.deepEqual([Object.keys(got.made),got.stopped,got.refused],[['tomato|lb','zinnia|stem'],'',{}]);
  assert.deepEqual((await farm()).itemsMade,['tomato|lb','zinnia|stem']);
  await make([crop('tomato','Tomatoes')]);
  assert.equal(sent.length,2);
});
test('an order packed after bills under the crop’s own item, with only the variety beside it; other crops stay as they were',async()=>{
  const {make,bill,invoices} = await named();
  await make([crop('tom','Tomatoes')]);
  await bill();
  const [line] = invoices()[0].body.Line;
  assert.notEqual(line.SalesItemLineDetail.ItemRef.value,'3');
  assert.equal('Description' in line,false);
  const body = invoiceBody({key:'k',buyer:'a',invoice:{date:'2026-07-01'},lines:[{name:'Tomato',variety:'Sungold',unit:'lb',kind:'veg',sku:'tomato|lb',cents:400,final:1000},{name:'Basil',variety:'',unit:'lb',kind:'veg',sku:'basil|lb',cents:100,final:1000}]},
    {customers:{a:'40'},items:{'tomato|lb':'103'},kinds:{veg:'3'}});
  assert.deepEqual(body.Line.map(l=>[l.SalesItemLineDetail.ItemRef.value,l.Description]),[['103','Sungold'],['3','Basil · lb']]);
});
test('nothing is made on a look, before the company is confirmed, for another company, or for a kind whose general item lends no account',async()=>{
  const {make,sent,names,farm} = await named();
  await names();
  await assert.rejects(make([crop('tomato','Tomatoes')],{company:'Another'}),/which company/);
  await assert.rejects(make([crop('pea','Micro peas','tray','micro')]),/billed under/);
  assert.equal((await names()).general.micro,'');
  await farm({action:'qb-disconnect'});
  await assert.rejects(make([crop('tomato','Tomatoes')]),/Connect QuickBooks first/);
  const early = signedOut({production:true}); await early.signIn();
  await assert.rejects(early.farm({action:'names-make',company:'Example Farm',items:[crop('tomato','Tomatoes')]}),/Confirm the company/);
  assert.equal(sent.length,0);
});
test('a lost answer never makes a second item: it is found again by its key, or asked for by the same request',async()=>{
  const {make,sent,intuit,names} = await named({itemsAt:{2:'lost',3:'down'}});
  const got = await make([crop('tomato','Tomatoes'),crop('basil','Basil'),crop('kale','Kale','bunch')]);
  assert.deepEqual([Object.keys(got.made),sent.length,got.stopped],[['tomato|lb'],2,'QuickBooks stopped answering.']);
  assert.deepEqual(Object.keys((await names()).made),['tomato|lb','basil|lb']);
  await make([crop('basil','Basil'),crop('kale','Kale','bunch')]);
  await make([crop('kale','Kale','bunch')]);
  assert.equal(sent[2].req,sent[3].req);
  assert.deepEqual(intuit.items.slice(3).map(i=>i.Sku),['tomato|lb','basil|lb','kale|bunch']);
});
test('a name QuickBooks has already is refused and the others are made; the grower can use that item instead',async()=>{
  const {make,intuit,names,farm,sent} = await named();
  intuit.items.push({Id:'50',Name:'basil (LB)',Type:'Service',SyncToken:'0'},{Id:'51',Name:'Kale (bunch)',Active:false});
  const got = await make([crop('basil','Basil'),crop('kale','Kale','bunch'),crop('tomato','Tomatoes')]);
  assert.deepEqual([Object.keys(got.refused),Object.keys(got.made)],[['basil|lb','kale|bunch'],['tomato|lb']]);
  assert.deepEqual(sent.map(b=>b.Name),['Kale (bunch)','Tomatoes (lb)']);
  assert.ok((await names()).taken.some(t=>t.id === '50'));
  await assert.rejects(farm({action:'names-use',company:'Example Farm',sku:'basil|lb',id:'3',kind:'veg'}),/another item/);
  const {names:used,itemsMade} = await farm({action:'names-use',company:'Example Farm',sku:'basil|lb',id:'50',kind:'veg'});
  assert.deepEqual([used.made['basil|lb'].name,itemsMade],['basil (LB)',['tomato|lb','basil|lb']]);
  await assert.rejects(farm({action:'names-use',company:'Example Farm',sku:'mint|lb',id:'50',kind:'veg'}),/another item/);
});
test('a typed name is kept with QuickBooks off, takes no colon, and a name from an older page is not made',async()=>{
  const off = signedOut();
  assert.deepEqual((await off.farm({action:'names-save',sku:'tomato|lb',name:' Beef:  tomatoes '})).names,{saved:{'tomato|lb':'Beef tomatoes'},right:{}});
  assert.deepEqual([(await off.farm({action:'names'})).names.state,(await off.farm({action:'names'})).names.saved],['off',{'tomato|lb':'Beef tomatoes'}]);
  await assert.rejects(off.farm({action:'names-save',sku:'tomato|lb',name:'x'.repeat(97)}),/shorter/);
  await assert.rejects(off.farm({action:'names-save',sku:'tomato',name:'Tomatoes'}),/Refresh/);
  assert.deepEqual((await off.farm({action:'names-right',sku:'onion|lb',name:'Onions'})).names,{saved:{'tomato|lb':'Beef tomatoes'},right:{'onion|lb':'Onions'}});
  assert.deepEqual((await off.farm({action:'names'})).names.right,{'onion|lb':'Onions'});
  const {farm,make,sent,intuit,names} = await named();
  await farm({action:'names-save',sku:'tomato|lb',name:'Beef tomatoes'});
  await assert.rejects(make([crop('tomato','Tomatoes')]),/another device/);
  assert.equal(sent.length,0);
  intuit.deaf = true;
  assert.deepEqual([(await names()).state,(await names()).saved['tomato|lb']],['quiet','Beef tomatoes']);
  const away = await named();
  await away.farm({action:'names-save',sku:'tomato|lb',name:'Beef tomatoes'});
  await away.env.BOOK.put('oauth/production/100/real',JSON.stringify({refresh:'r',access:'a',expires:0}));
  away.intuit.shut = true;
  const got = await away.names().catch(()=>({}));
  assert.deepEqual([got.state,got.saved?.['tomato|lb']],['quiet','Beef tomatoes']);
});
test('a name changed in QuickBooks is kept by one press, or put back in the practice company, with nothing else of the item changed',async()=>{
  const {make,intuit,names,farm,sent} = await named({production:false});
  await make([crop('tomato','Tomatoes'),crop('basil','Basil')]);
  const [toms,basil] = intuit.items.slice(3);
  Object.assign(toms,{Name:'Toms',Description:'Typed there',UnitPrice:4}); basil.Name = 'Sweet basil';
  let got = await names();
  assert.deepEqual([got.made['tomato|lb'].now,got.made['basil|lb'].now],['Toms','Sweet basil']);
  await make([crop('tomato','Tomatoes')]);
  assert.equal(sent.length,2);
  await assert.rejects(farm({action:'names-back',company:'Example Farm',sku:'tomato|lb',now:'Older'}),/changed again/);
  await farm({action:'names-back',company:'Example Farm',sku:'tomato|lb',now:'Toms'});
  assert.deepEqual([toms.Name,toms.Description,toms.UnitPrice,sent.at(-1).IncomeAccountRef?.value],['Tomatoes (lb)','Typed there',4,'80']);
  got = (await farm({action:'names-keep',company:'Example Farm',sku:'basil|lb',now:'Sweet basil'})).names;
  assert.deepEqual([got.made['basil|lb'].name,'now' in got.made['basil|lb'],basil.Name,sent.length],['Sweet basil',false,'Sweet basil',3]);
});
test('on the real books a name is never written over, and the grower can keep it',async()=>{
  const {make,intuit,farm,sent} = await named();
  await make([crop('tomato','Tomatoes')]);
  intuit.items[3].Name = 'Toms';
  await assert.rejects(farm({action:'names-back',company:'Example Farm',sku:'tomato|lb',now:'Toms'}),/practice company/);
  assert.equal(sent.length,1);
  await farm({action:'names-keep',company:'Example Farm',sku:'tomato|lb',now:'Toms'});
});
test('a crop renamed while its first item may still arrive waits, and one that did arrive reads as changed, never as a second item',async()=>{
  const {make,names,farm,sent} = await named({itemsAt:{1:'down',2:'lost'}});
  const rename = name => farm({action:'names-save',sku:'cuke|lb',name});
  await make([crop('cuke','Cucumbers')]);
  await rename('Slicers');
  assert.match((await make([crop('cuke','Slicers')])).refused['cuke|lb'],/Cucumbers \(lb\)/);
  assert.equal(sent.length,1);
  await rename('Cucumbers');
  await make([crop('cuke','Cucumbers')]);
  await rename('Slicers');
  await make([crop('cuke','Slicers')]);
  assert.equal(sent.length,2);
  assert.deepEqual((await names()).made['cuke|lb'],{name:'Slicers (lb)',kind:'veg',now:'Cucumbers (lb)'});
});
test('a crop the next press never reached is still remembered from the press before, so a rename waits for it',async()=>{
  const {make,sent} = await named({itemsAt:{1:400,2:'down',3:'down'}}), both = [crop('basil','Basil'),crop('kale','Kale','bunch')];
  await make(both);
  await make(both);
  assert.deepEqual(sent.map(i=>i.Sku),['basil|lb','kale|bunch','basil|lb']);
  assert.match((await make([crop('kale','Lacinato','bunch')])).refused['kale|bunch'],/Kale \(bunch\)/);
  assert.equal(sent.length,3);
});
test('an order packed after an item was put away, with no look between, bills under the general item',async()=>{
  const {make,intuit,bill,invoices} = await named();
  await make([crop('tom','Tomatoes')]);
  intuit.items[3].Active = false;
  await bill();
  assert.equal(invoices()[0].body.Line[0].SalesItemLineDetail.ItemRef.value,'3');
});
test('an item put away in QuickBooks is let go, so its crop bills under the general item again and can be made anew',async()=>{
  const {make,intuit,names,bill,invoices,sent} = await named();
  await make([crop('tom','Tomatoes')]);
  Object.assign(intuit.items[3],{Active:false,Name:'Tomatoes (lb) (deleted)'});
  assert.deepEqual((await names()).made,{});
  await bill();
  assert.equal(invoices()[0].body.Line[0].SalesItemLineDetail.ItemRef.value,'3');
  await make([crop('tom','Tomatoes')]);
  assert.notEqual(sent[0].req,sent[1].req);
  assert.equal(intuit.items.length,5);
});
test('a list past a thousand items is read to its end, and an empty answer lets nothing go',async()=>{
  const {make,intuit,names} = await named();
  await make([crop('tomato','Tomatoes')]);
  intuit.items.splice(3,0,...Array.from({length:1200},(_,i)=>({Id:String(5000+i),Name:'Old '+i,Type:'Service'})));
  assert.deepEqual(Object.keys((await names()).made),['tomato|lb']);
  const all = intuit.items; intuit.items = [];
  assert.equal((await names()).state,'quiet');
  intuit.items = all;
  assert.deepEqual(Object.keys((await names()).made),['tomato|lb']);
});
test('items stay with their company: disconnecting keeps them, and another company starts with none',async()=>{
  const {make,farm,signIn,names,settle} = await named();
  await make([crop('tomato','Tomatoes')]);
  await farm({action:'qb-disconnect'});
  assert.deepEqual((await farm()).itemsMade,[]);
  await signIn(); await settle();
  assert.deepEqual((await farm()).itemsMade,['tomato|lb']);
  await signIn({realmId:'200'});
  assert.deepEqual([(await farm()).itemsMade,(await names()).state],[[],'confirm']);
});
// ── The kitchen's own card for where its invoices go (#1052) ──
const own = {restaurant:{id:'harbor',name:'Harbor Café'},farm:{name:'Example Farm'}};
const kept = {business:'Harbor Cafe LLC',emails:['office@harbor.example'],address:pier};
const theirs = {business:'Dune Books',emails:['pat@dunebooks.example'],address:{...pier,street:'PO Box 12'}};
const page = 'a'.repeat(64);
const card = (rig,action='bills',more={},at=now,sheet=own) => handle(rig.env,'/kitchen',{input:{action,...more},sheet,link:page},at,rig.send);
const payer = (rig,key,action='bills',more={},at=now) => handle(rig.env,'/payer',{key,input:{action,...more}},at,rig.send);
const answer = async (rig,take,more={}) => {
  const v = await rig.farm();
  return rig.farm({action:'bill-answer',kitchen:'harbor',take,at:v.billing.harbor.want?.at ?? 1,revision:v.billingRevision,...more});
};

test('a kitchen sees only details the grower has checked, and never another kitchen’s',async()=>{
  const rig = booksRig();
  assert.deepEqual(await card(rig),{name:'Harbor Café',farm:'Example Farm',now:null,said:'',want:null,asked:0,no:null,waiting:false});
  await contact(rig,{ok:false})();
  assert.equal((await card(rig)).now,null);
  await contact(rig)();
  assert.deepEqual((await card(rig)).now,kept);
  const dune = await card(rig,'bills',{},now,{...own,restaurant:{id:'dune',name:'Dune House'}});
  assert.doesNotMatch(JSON.stringify(dune),/harbor|Pier/i);
  assert.equal(rig.calls.length,0);
});
test('a kitchen’s Yes counts for the details it was shown, and it is asked again once they change',async()=>{
  const rig = booksRig();
  await assert.rejects(card(rig,'bills-yes',kept),/details changed/);
  await contact(rig)();
  await assert.rejects(card(rig,'bills-yes',theirs),/details changed/);
  assert.equal((await card(rig,'bills-yes',kept)).said,day);
  assert.deepEqual((await rig.farm()).billing.harbor.said,{on:day,by:'kitchen'});
  await contact(rig)();
  assert.equal((await card(rig)).said,day);
  await contact(rig,{emails:['new@harbor.example']})();
  assert.equal((await card(rig)).said,'');
});
test('a change waits: the next invoice uses the old email until the grower takes the new one, and a made invoice stays as it was',async()=>{
  const rig = booksRig({production:true});
  await rig.signIn(); await rig.confirmCompany();
  await contact(rig)();
  let c = await card(rig,'bills-change',theirs);
  assert.deepEqual([c.now,c.want],[kept,theirs]);
  let v = await billed(rig);
  assert.deepEqual([v.billing.harbor.emails,v.billing.harbor.want.emails,v.billing.harbor.want.address,v.summary.bills],
    [kept.emails,theirs.emails,['PO Box 12','Exampletown, MA 02000'],1]);
  assert.equal(rig.invoices()[0].BillEmail.Address,'office@harbor.example');
  v = await answer(rig,true);
  assert.deepEqual([v.billing.harbor.emails,v.billing.harbor.business,v.billing.harbor.checked,v.billing.harbor.said,v.billing.harbor.want,v.summary.bills],
    [theirs.emails,'Dune Books',day,{on:day,by:'kitchen'},undefined,0]);
  const book = await (await rig.env.BOOK.get('orders/v1')).json();
  assert.equal(book.orders[0].invoice.body.BillEmail.Address,'office@harbor.example');
  c = await card(rig);
  assert.deepEqual([c.now,c.want,c.said],[theirs,null,day]);
  assert.equal(rig.mails.length,0);
});
test('a No keeps the old details, is told to the kitchen until it has read it, and a kitchen with nothing on file can be taken or refused too',async()=>{
  const rig = booksRig();
  await contact(rig)();
  await card(rig,'bills-change',theirs);
  assert.equal((await answer(rig,false)).billing.harbor.want,undefined);
  let c = await card(rig);
  assert.deepEqual([c.now,c.want,c.no],[kept,null,theirs]);
  assert.equal((await card(rig,'bills-seen')).no,null);
  const fresh = booksRig();
  c = await card(fresh,'bills-change',theirs);
  assert.deepEqual([c.now,c.want],[null,theirs]);
  await answer(fresh,true);
  assert.deepEqual((await card(fresh)).now,theirs);
});
test('the grower answers the ask that was on the page, and a save of other details leaves it waiting',async()=>{
  const rig = booksRig();
  await contact(rig)();
  await card(rig,'bills-change',theirs);
  const v = await rig.farm(), {at} = v.billing.harbor.want;
  await card(rig,'bills-change',{...theirs,emails:['someone@else.example'],at:now},now+1000);
  for (const take of [true,false]) await assert.rejects(answer(rig,take,{at}),/kitchen changed this/);
  await contact(rig,{emails:['new@harbor.example']})();
  assert.deepEqual((await rig.farm()).billing.harbor.want?.emails,['someone@else.example']);
  await contact(rig,{...theirs,emails:['someone@else.example']})();
  assert.equal((await rig.farm()).billing.harbor.want,undefined);
  await assert.rejects(answer(rig,true),/kitchen changed this/);
});
test('a kitchen’s press does not throw out what the grower is typing, and asking for what is on file is a yes',async()=>{
  const rig = booksRig();
  const {billingRevision} = await contact(rig)();
  await card(rig,'bills-change',theirs);
  assert.equal((await rig.farm()).billingRevision,billingRevision);
  const c = await card(rig,'bills-change',{...kept,emails:['Office@Harbor.example '],at:now});
  assert.deepEqual([c.want,c.said],[null,day]);
});
test('a page that was not shown a waiting ask can neither wipe it out nor replace it',async()=>{
  const rig = booksRig();
  await contact(rig)();
  const {key} = await card(rig,'bills-link');
  await payer(rig,key,'bills-change',theirs);
  for (const go of [()=>card(rig,'bills-yes',kept),()=>card(rig,'bills-change',{...theirs,business:'Harbor Two'}),()=>card(rig,'bills-change',kept),()=>card(rig,'bills-yes',{...kept,at:1})])
    await assert.rejects(go(),/already waiting/);
  let c = await card(rig);
  assert.deepEqual([c.want,(await rig.farm()).summary.bills],[theirs,1]);
  c = await card(rig,'bills-change',theirs);
  assert.equal(c.asked,now);
  c = await card(rig,'bills-change',{...theirs,business:'Harbor Two',at:c.asked},now+1000);
  assert.deepEqual([c.want.business,c.asked],['Harbor Two',now+1000]);
  assert.deepEqual((await card(rig,'bills-yes',{...kept,at:c.asked})).want,null);
});
test('a kitchen’s new page makes a new key for whoever pays, and the old one ends',async()=>{
  const rig = booksRig();
  await contact(rig)();
  const {key} = await card(rig,'bills-link');
  const {key:next} = await handle(rig.env,'/kitchen',{input:{action:'bills-link'},sheet:own,link:'b'.repeat(64)},now,rig.send);
  assert.notEqual(next,key);
  await assert.rejects(payer(rig,key),/link has ended/);
  assert.equal((await payer(rig,next)).link,'b'.repeat(64));
  await assert.rejects(handle(rig.env,'/kitchen',{input:{action:'bills-link'},sheet:own},now,rig.send),/page again/);
});
test('whoever pays opens this card by a key of its own for 30 days, and nothing else',async()=>{
  const rig = booksRig(), days = n => now+n*86400000;
  await contact(rig)();
  const {key,waiting} = await card(rig,'bills-link');
  assert.match(key,/^[A-Za-z0-9_-]{43}$/);
  assert.equal(waiting,true);
  assert.equal((await card(rig,'bills-link',{},days(20))).key,key);
  assert.deepEqual(await payer(rig,key,'bills',{},days(45)),{name:'Harbor Café',farm:'Example Farm',now:kept,said:'',want:null,asked:0,no:null,waiting:true,buyer:'harbor',link:page});
  await assert.rejects(payer(rig,key,'bills',{},days(51)),/link has ended/);
  await assert.rejects(payer(rig,'x'.repeat(43)),/link has ended/);
  await assert.rejects(payer(rig,key,'bills-link'),/Choose what to do/);
  for (const action of ['menu','submit','list']) await assert.rejects(payer(rig,key,action),/Choose what to do/);
  const c = await payer(rig,key,'bills-change',theirs,days(1));
  assert.deepEqual([c.want,c.waiting],[theirs,false]);
  assert.equal((await rig.farm()).billing.harbor.want.by,'payer');
  await contact(rig,{emails:['new@harbor.example']})();
  assert.deepEqual((await payer(rig,key)).now.emails,['new@harbor.example']);
  assert.doesNotMatch(JSON.stringify(await rig.farm()),new RegExp(key));
});
test('what a kitchen types is checked, and nothing is kept of what is refused',async()=>{
  const rig = booksRig();
  await contact(rig)();
  const before = await (await rig.env.BOOK.get('billing/v1')).text();
  for (const more of [{emails:[]},{emails:['a\u202e@b.example']},{emails:['pät@b.example']},{emails:['a@b.example, c@d.example']},{address:null},{address:{...pier,zip:''}},{business:''},
    {business:'Two\nlines'},{business:'Hidden\u200bname'},{emails:Array.from({length:6},(_,i)=>i+'@b.co')},{business:'x'.repeat(101)},{address:{...pier,street:7}}]) {
    await assert.rejects(card(rig,'bills-change',{...theirs,...more}),e=>e.status===400,JSON.stringify(more));
  }
  assert.equal(await (await rig.env.BOOK.get('billing/v1')).text(),before);
});
test('the card is reached by the kitchen’s own link or the payer’s key, through the chef page alone, and a page turned off ends both',async()=>{
  const book = {BOOK:fakeBucket().bucket}, {bucket} = fakeBucket(), service = (await import('../worker/orders/service.mjs')).default;
  const env = {PLAN:bucket,SYNC_KEY:crypto.randomUUID(),ORDERS:{fetch:(url,options)=>service.fetch(new Request(url,options),book,{waitUntil:()=>{}})}};
  const link = 'a'.repeat(43), stamp = (await bucket.put('plan','plan')).etag, planning = {...sheet('a'),crops:[],trays:{mixes:[]},planning:{mode:'library',catalog:[{kind:'veg',name:'Shiso',scheduled:false,varieties:['Green']}]}};
  const put = (extra={},body=planning)=>bucket.put('chef/links/'+link+'.json',JSON.stringify(body),{customMetadata:{account:'a',year:day.slice(0,4),base:'an older plan',...extra}});
  const post = async (path,input,headers={},host='sync')=>{
    const res = await worker.fetch(new Request('https://'+host+'/chef/'+path+'/bills',{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify({input})}),env);
    return [res.status,await res.json()];
  };
  await put();
  // On Season Planning, and while the sheet is a plan behind.
  let [status,c] = await post('s/'+link,{action:'bills-change',...theirs});
  assert.deepEqual([status,c.want],[200,theirs]);
  assert.equal((await post('s/'+link,{action:'submit'}))[0],400);
  assert.equal((await post('s/'+'b'.repeat(43),{action:'bills'}))[0],404);
  assert.notEqual((await post('s/'+link,{action:'bills'},{origin:'https://elsewhere.example'}))[0],200);
  assert.notEqual((await post('s/'+link,{action:'bills'},{},'sync.example'))[0],200);
  const {key} = (await post('s/'+link,{action:'bills-link'}))[1];
  [status,c] = await post('i/'+key,{action:'bills'});
  assert.deepEqual([status,c.want,c.buyer],[200,theirs,undefined]);
  assert.equal((await post('i/'+link,{action:'bills'}))[0],404);
  assert.equal((await post('s/'+key,{action:'bills'}))[0],404);
  assert.equal((await post('i/'+key,{action:'bills-link'}))[0],400);
  const kept = await (await book.BOOK.get('billing/v1')).text();
  for (const extra of [{paused:'1'},{withdrawn:'1'}]) {
    await put(extra);
    assert.equal((await post('s/'+link,{action:'bills'}))[0],410);
    assert.equal((await post('i/'+key,{action:'bills-change',...theirs,business:'Someone Else'}))[0],404);
  }
  // Turned off and made again for the same kitchen: the old key stays ended, and the new page gives another.
  const again = 'c'.repeat(43);
  await bucket.put('chef/links/'+again+'.json',JSON.stringify(planning),{customMetadata:{account:'a',year:day.slice(0,4),base:'an older plan'}});
  assert.equal((await post('i/'+key,{action:'bills'}))[0],404);
  assert.equal(await (await book.BOOK.get('billing/v1')).text(),kept);
  const next = (await post('s/'+again,{action:'bills-link'}))[1].key;
  [status,c] = await post('i/'+next,{action:'bills'});
  assert.deepEqual([status,c.link,next===key],[200,undefined,false]);
  assert.equal((await bucket.head('plan')).etag,stamp);
});
