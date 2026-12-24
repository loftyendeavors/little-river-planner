// node --test tests/chef_orders_test.mjs
// Use the real relay with only the Worker's text/photo loader substituted.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
const text = await readFile(new URL('../chef/worker.js',import.meta.url),'utf8');
const relay = text.replace("import { PHOTO, photo, index } from './photos.js';","const PHOTO = /^never$/;")
  .replace("'./shortcut.js'","'"+new URL('../chef/shortcut.js',import.meta.url).href+"'")
  .replace("'./return.js'","'"+new URL('../chef/return.js',import.meta.url).href+"'");
const {default:worker} = await import('data:text/javascript;base64,'+Buffer.from(relay).toString('base64'));
const origin = 'https://kitchen.example';
const link = 'a'.repeat(43);
const path = '/api/s/'+link;
const body = JSON.stringify({input:{action:'menu'}});
const headers = {origin,'content-type':'application/json','content-length':String(body.length)};
function context() {
  const sent = [];
  const env = {SYNC:{fetch:async req => {
    sent.push(req);
    return Response.json({ok:true});
  }}};
  const go = (suffix,settings={})=>worker.fetch(new Request(origin+path+suffix,
    {method:'POST',headers,body,...settings}),env);
  return {sent,go,env};
}
test('orders and planning take separate paths and the relay passes only the intended body',async () => {
  const {sent,go} = context();
  const res = await go('/orders?extra=ignored',{headers:{...headers,cookie:'test=only',authorization:'ignored'}});
  assert.equal(res.status,200);
  assert.equal(res.headers.get('cache-control'),'no-store');
  assert.equal(sent[0].url,'https://sync/chef/s/'+link+'/orders');
  assert.equal(await sent[0].text(),body);
  assert.equal(sent[0].headers.has('authorization'),false);
  assert.equal(sent[0].headers.has('cookie'),false);
  await go('/batches');
  assert.equal(sent[1].url,'https://sync/chef/s/'+link+'/batches');
});
test('the chef relay accepts same-origin JSON posts only for order submission',async () => {
  const {sent,go} = context();
  assert.equal((await go('/orders',{method:'GET',body:undefined})).status,405);
  assert.equal((await go('/orders',{headers:{...headers,origin:'https://other.example'}})).status,403);
  assert.equal((await go('/orders',{headers:{...headers,'content-type':'text/plain'}})).status,403);
  assert.equal((await go('/orders',{headers:{...headers,'content-length':'80000'}})).status,413);
  assert.equal(sent.length,0);
});

test('the calendar opens the first current delivery date with a remaining share',async()=>{
  const module = await readFile(new URL('../chef/src/ordering.js',import.meta.url),'utf8');
  const {firstDelivery} = await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
  const offer={row:'leaf',min:1000,remaining:1000};
  const menu={weeks:[{week:'2027-08-09',items:[offer]}],dates:['2027-08-12','2027-08-13']};
  assert.deepEqual(firstDelivery(menu,'2027-08-09','leaf'),{day:'2027-08-12',offer});
  assert.equal(firstDelivery(menu,'2027-08-16','leaf'),null);
  assert.equal(firstDelivery(menu,'2027-08-09','other'),null);
  offer.remaining=500;
  assert.equal(firstDelivery(menu,'2027-08-09','leaf'),null);
  offer.remaining=1000;
  menu.dates=['2027-08-16'];
  assert.equal(firstDelivery(menu,'2027-08-09','leaf'),null);
});

test('the chef sees their own stage and a changed total through packing and dispatch',async()=>{
  const module = await readFile(new URL('../chef/src/ordering.js',import.meta.url),'utf8');
  const {orderProgress}=await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
  const o={state:'pending',lines:[{requested:12000}]};
  assert.equal(orderProgress(o).step,0);
  o.state='reserved';
  o.lines[0].approved=9000;
  assert.ok(orderProgress(o).changed);
  assert.equal(orderProgress(o).step,1);
  o.state='final';
  o.lines[0].final=8500;
  assert.equal(orderProgress(o).step,2);
  o.dispatchedAt=1;
  assert.equal(orderProgress(o).step,3);
  o.state='declined';
  assert.equal(orderProgress(o).step,-1);
});

test('reopening a basket after a lost reply only resolves that link’s receipt',async t=>{
  const module = await readFile(new URL('../chef/src/ordering.js',import.meta.url),'utf8');
  const {mountOrders,receiptKey}=await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
  const path = '/r/'+link;
  const scope = await receiptKey(path);
  assert.equal(scope.includes(link),false);
  assert.equal(await receiptKey(path+'/'),scope);
  assert.equal(await receiptKey('/sample'),'');
  const store = new Map();
  globalThis.sessionStorage = {
    setItem:(k,v)=>store.set(k,v), getItem:k=>store.get(k), removeItem:k=>store.delete(k)
  };
  globalThis.location = {pathname:path};
  t.after(()=>{
    delete globalThis.sessionStorage;
    delete globalThis.location;
  });
  const day = '2027-08-12';
  const row = {row:'leaf',unit:'lb',cents:200,name:'Leaf',min:1000,remaining:4000,varieties:[]};
  const payload = {action:'submit',id:crypto.randomUUID(),day,note:'For lunch',
    items:[{row:row.row,variant:'',amount:2000,unit:row.unit,cents:200}]};
  const menu = {dates:[day],weeks:[{week:'2027-08-09',items:[row]}],orders:[]};
  const host = {classList:{add(){}},ownerDocument:{},setAttribute(){},removeAttribute(){},
    closest:()=>({scrollTop:0}),querySelectorAll:()=>[],querySelector:()=>null};
  const reopen = () => mountOrders(host,async()=>menu,()=>null);
  const save = expires=>store.set(scope,JSON.stringify({request:payload,expires}));
  save(Date.now()+60000);
  globalThis.location.pathname='/r/'+'b'.repeat(43);
  await reopen();
  assert.doesNotMatch(host.innerHTML,/For lunch/);
  globalThis.location.pathname=path;
  await reopen();
  assert.match(host.innerHTML,/Retry same request/);
  assert.match(host.innerHTML,/For lunch/);
  let sent;
  await mountOrders(host,async input=>{
    if (input.action==='submit') {
      sent=input;
      throw Error('Lost response');
    }
    return menu;
  },()=>null);
  await host.onclick({target:{closest:()=>({dataset:{do:'submit'}})}});
  assert.deepEqual(sent,payload);
  menu.orders = [{...payload,state:'pending',lines:[{...row,requested:2000}]}];
  await reopen();
  assert.match(host.innerHTML,/My orders/);
  assert.equal(store.size,0);
  menu.orders=[];
  save(Date.now()-1);
  await reopen();
  assert.doesNotMatch(host.innerHTML,/For lunch/);
  assert.equal(store.size,0);
});

test('a remembered address requires the invited browser and keeps ordering separate from planning', async()=>{
  const {env,sent}=context();
  const {linkId}=await import('../chef/shortcut.js');
  const id=await linkId(link);
  const suffix='/api/return/market/'+id+'/orders';
  const cookie='__Secure-lrf-return='+link;
  const post=(extra,path=suffix)=>worker.fetch(new Request(origin+path,{
    method:'POST',body,headers:{...headers,...extra}
  }),env);
  assert.equal((await post({})).status,404);
  assert.equal((await post({cookie:'__Secure-lrf-return='+'b'.repeat(43)})).status,404);
  assert.equal((await post({cookie,origin:'https://other.example'})).status,403);
  assert.equal((await post({cookie},'/api/return/market/orders')).status,404);
  assert.equal(sent.length,0);
  assert.equal((await post({cookie})).status,200);
  assert.equal(sent[0].url,'https://sync/chef/s/'+link+'/orders');
  assert.equal(sent[0].headers.has('cookie'),false);
  assert.equal(sent[0].headers.has('authorization'),false);
  assert.equal(await sent[0].text(),body);
});

test('denied produce remains on the kitchen receipt with its reason and no charge',async()=>{
  const module = await readFile(new URL('../chef/src/ordering.js',import.meta.url),'utf8');
  const {receiptLines,orderProgress}=await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
  const order={state:'reserved',lines:[
    {requested:12000,approved:12000,cents:200},
    {requested:2000,approved:0,cents:800,reservationReason:'Below quality standards'}
  ]};
  const total=()=>receiptLines(order).reduce((sum,l)=>sum+(l.final??l.approved??l.requested)*l.cents/1000,0);
  assert.equal(total(),2400);
  assert.ok(orderProgress(order).changed);
  assert.equal(receiptLines(order)[1].reservationReason,'Below quality standards');
  order.state='declined';
  assert.equal(total(),0);
  assert.deepEqual(receiptLines(order).map(l=>l.requested),[12000,2000]);
  assert.equal(order.lines[0].final,undefined);
});

test('named varieties follow their own limit, short minimum, zero state and price while Farm’s choice stays unchanged',async()=>{
  const module = await readFile(new URL('../chef/src/ordering.js',import.meta.url),'utf8');
  const {mountOrders,firstDelivery} = await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
  const makeMenu = (overrides={}) => ({
    restaurant:'Wicked Oyster',
    dates:['2027-08-18'],
    weeks:[{
      week:'2027-08-16',
      items:[
        {row:'lettuce',name:'Lettuce',photo:'',unit:'head',kind:'veg',min:2000,cents:175,cap:114000,remaining:114000,
          varieties:[
            {id:'meadow',name:'Meadow Tide',photo:'',min:2000,cents:175,cap:2000,remaining:2000},
            {id:'fancy',name:'Fancy Crisp',photo:'',min:2000,cents:900,cap:30000,remaining:30000},
            {id:'none',name:'Sold Out',photo:'',min:2000,cents:175,cap:0,remaining:0}
          ],...overrides.lettuce},
        {row:'beets',name:'Beets',photo:'',unit:'bunch',kind:'veg',min:2000,cents:300,cap:6000,remaining:6000,
          varieties:[{id:'pewter',name:'Pewter Rose',photo:'',min:1000,cents:300,cap:1000,remaining:1000}]},
        {row:'eggplant',name:'Asian eggplant',photo:'',unit:'lb',kind:'veg',min:1000,cents:400,cap:2500,remaining:2500,
          varieties:[{id:'quill',name:'Quill Bell',photo:'',min:500,cents:400,cap:500,remaining:500}]}
      ]
    }],
    orders:[]
  });
  let menu = makeMenu();
  const submitted = [];
  const host = {classList:{add(){}},ownerDocument:{},setAttribute(){},removeAttribute(){},
    closest:()=>({scrollTop:0}),querySelectorAll:()=>[],querySelector:()=>null};
  await mountOrders(host,async input=>{
    if (input.action==='submit') {
      submitted.push(input);
      return {...menu,orders:[{...input,state:'pending',lines:input.items.map(l=>({...l,name:l.row,variety:l.variant,requested:l.amount}))}]};
    }
    return menu;
  },()=>'',undefined,undefined,undefined,async()=>{});
  const card = i => host.innerHTML.match(new RegExp(`<article[^>]*data-i="${i}"[\\s\\S]*?<\\/article>`))[0];
  const pick = (i,val) => host.onchange({target:{tagName:'SELECT',id:'',value:val,closest:()=>({dataset:{i:String(i)}})}});
  const click = (i,op) => host.onclick({target:{closest:()=>({dataset:{do:op},closest:()=>({dataset:{i:String(i)}})})}});
  const type = (i,val,valid=true) => host.onchange({target:{tagName:'INPUT',value:String(val),valueAsNumber:Number(val),validity:{valid,badInput:false},closest:()=>({dataset:{i:String(i)}})}});

  // Example 1: Lettuce Meadow Tide capped at 2 heads (crop has 114).
  pick(0,'meadow');
  assert.match(card(0),/\$1\.75\/head/);
  assert.match(card(0),/Up to 2 heads more this week/);
  click(0,'more');
  assert.match(card(0),/Up to 0 heads more this week/);
  assert.match(card(0),/data-do="more"[^>]*disabled/);
  click(0,'more'); // cannot pass 2 heads even if triggered directly
  assert.match(host.innerHTML,/2 heads × \$1\.75/);

  // Variety with its own $9.00 price: 30 heads is $270.00, not $52.50.
  pick(0,'fancy');
  assert.match(card(0),/\$9\.00\/head/);
  assert.match(card(0),/Up to 30 heads more this week/);
  type(0,'30',true);
  assert.match(host.innerHTML,/Fancy Crisp · 30 heads × \$9\.00/);
  assert.match(host.innerHTML,/\$270\.00/);

  // Farm's choice stays at crop price ($1.75) and reflects what varieties already took from the crop (114 - 32 = 82).
  pick(0,'');
  assert.match(card(0),/\$1\.75\/head/);
  assert.match(card(0),/Up to 82 heads more this week/);
  // Putting Farm's choice in the basket caps a variety that still has more of its own share left.
  pick(0,'fancy');
  type(0,'10',true);
  pick(0,'');
  type(0,'101',true); // 101 Farm's choice + 10 Fancy Crisp + 2 Meadow Tide = 113 of 114 crop heads
  pick(0,'fancy');
  assert.match(card(0),/Up to 1 head more this week/);
  pick(0,'');
  type(0,'0',true);
  pick(0,'fancy');
  type(0,'30',true);

  // Zero variety stays in list, says "None left to order this week", and cannot be added.
  pick(0,'none');
  assert.match(card(0),/Sold Out/);
  assert.match(card(0),/None left to order this week/);
  assert.match(card(0),/data-do="more"[^>]*disabled/);
  click(0,'more');
  assert.doesNotMatch(host.innerHTML,/Sold Out ·/);

  // Example 2: Beets Pewter Rose is 1 bunch under usual minimum 2.
  pick(1,'pewter');
  assert.match(card(1),/Up to 1 bunch more this week<\/small>/);
  assert.doesNotMatch(card(1),/data-do="more"[^>]*disabled/);
  click(1,'more');
  assert.match(host.innerHTML,/Pewter Rose · 1 bunch × \$3\.00/);

  // Example 3: Asian eggplant Quill Bell is 0.5 lb under usual minimum 1 lb.
  pick(2,'quill');
  assert.match(card(2),/Up to 0\.5 lb more this week<\/small>/);
  assert.doesNotMatch(card(2),/data-do="more"[^>]*disabled/);
  click(2,'more');
  assert.match(host.innerHTML,/Quill Bell · 0\.5 lb × \$4\.00/);

  // Refresh keeps a valid $9.00 variety basket intact, then submits variety prices and amounts accurately.
  await host.onclick({target:{closest:()=>({dataset:{do:'reload'}})}});
  assert.match(host.innerHTML,/Fancy Crisp · 30 heads × \$9\.00/);
  host.onclick({target:{closest:()=>({dataset:{do:'review'}})}});
  await host.onclick({target:{closest:()=>({dataset:{do:'submit'}})}});
  assert.equal(submitted.length,1);
  assert.deepEqual(submitted[0].items,[
    {row:'lettuce',unit:'head',cents:175,variant:'meadow',amount:2000},
    {row:'lettuce',unit:'head',cents:900,variant:'fancy',amount:30000},
    {row:'beets',unit:'bunch',cents:300,variant:'pewter',amount:1000},
    {row:'eggplant',unit:'lb',cents:400,variant:'quill',amount:500}
  ]);

  // Refresh clears basket when a variety's own price or remaining drops.
  await host.onclick({target:{closest:()=>({dataset:{do:'shop'}})}});
  pick(0,'fancy');
  type(0,'10',true);
  menu = makeMenu({lettuce:{varieties:[
    {id:'meadow',name:'Meadow Tide',photo:'',min:2000,cents:175,cap:2000,remaining:2000},
    {id:'fancy',name:'Fancy Crisp',photo:'',min:2000,cents:950,cap:30000,remaining:30000}
  ]}});
  await host.onclick({target:{closest:()=>({dataset:{do:'reload'}})}});
  assert.match(host.innerHTML,/The offer changed/);
  assert.match(host.innerHTML,/Add produce with \+/);

  // firstDelivery still opens a week when crop remaining is under crop min but a short variety can be ordered.
  const shortMenu = {dates:['2027-06-16'],weeks:[{week:'2027-06-14',items:[
    {row:'beets',min:2000,remaining:1000,varieties:[{id:'pewter',min:1000,remaining:1000}]}
  ]}]};
  assert.equal(firstDelivery(shortMenu,'2027-06-14','beets')?.day,'2027-06-16');
  shortMenu.weeks[0].items[0].varieties[0].remaining = 0;
  assert.equal(firstDelivery(shortMenu,'2027-06-14','beets'),null);
});

test('Ask for more puts one note in Chef inbox, once across double-press and lost reply, without moving basket or orders',async t=>{
  const module = await readFile(new URL('../chef/src/ordering.js',import.meta.url),'utf8');
  const {mountOrders,askNote} = await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
  const store = new Map();
  globalThis.sessionStorage = {
    setItem:(k,v)=>store.set(k,v), getItem:k=>store.get(k), removeItem:k=>store.delete(k)
  };
  globalThis.location = {pathname:'/r/'+link};
  t.after(()=>{
    delete globalThis.sessionStorage;
    delete globalThis.location;
  });
  const menu = {
    restaurant:'Wicked Oyster',
    dates:['2026-06-30'],
    weeks:[{
      week:'2026-06-29',
      items:[
        {row:'cucumbers',name:'Cucumbers',photo:'',unit:'lb',kind:'veg',min:1000,cents:400,cap:147000,remaining:147000,
          varieties:[
            {id:'quirk',name:'Quirk',photo:'',min:1000,cents:400,cap:9000,remaining:9000},
            {id:'none',name:'Zero Pick',photo:'',min:1000,cents:400,cap:0,remaining:0}
          ]}
      ]
    }],
    orders:[]
  };
  assert.equal(
    askNote(menu.weeks[0].items[0],menu.weeks[0].items[0].varieties[0],'2026-06-28',9000,20000),
    'Could we get 20 lb of Quirk cucumbers for the week of June 28? The page offers 9 lb.'
  );
  // Simulate appendChefNote idempotency on (id, side, text).
  const inbox = [];
  let dropOnce = false;
  let releaseFirst;
  const firstInFlight = new Promise(resolve => { releaseFirst = resolve; });
  let askCalls = 0;
  let orderSubmits = 0;
  const sendNote = async (text,id) => {
    askCalls++;
    if (askCalls === 1) await firstInFlight;
    const prior = inbox.find(n => n.id === id);
    if (!prior) inbox.push({id,side:'chef',text});
    else assert.equal(prior.text,text);
    if (dropOnce) {
      dropOnce = false;
      throw Error('Delivery unconfirmed. Retry this note or check Notes.');
    }
    return inbox;
  };
  const host = {classList:{add(){}},ownerDocument:{},setAttribute(){},removeAttribute(){},
    closest:()=>({scrollTop:0}),querySelectorAll:()=>[],querySelector:()=>null};
  const mount = () => mountOrders(host,async input=>{
    if (input.action==='submit') orderSubmits++;
    return menu;
  },()=>'',undefined,undefined,undefined,sendNote);
  await mount();
  const card = () => host.innerHTML.match(/<article[^>]*data-i="0"[\s\S]*?<\/article>/)[0];
  const pick = val => host.onchange({target:{tagName:'SELECT',id:'',value:val,closest:()=>({dataset:{i:'0'}})}});
  const click = op => host.onclick({target:{closest:()=>({dataset:{do:op},closest:()=>({dataset:{i:'0'}})})}});
  const type = (val,valid=false) => host.onchange({target:{tagName:'INPUT',value:String(val),valueAsNumber:Number(val),validity:{valid,badInput:false},closest:()=>({dataset:{i:'0'}})}});

  // Choose Quirk, put 2 lb in basket, then type 20 lb (over 9 lb limit).
  pick('quirk');
  click('more');
  click('more');
  assert.match(host.innerHTML,/Quirk · 1\.5 lb × \$4\.00/);
  type('20',false);
  assert.match(card(),/That’s 11 lb more than we have\. You can ask\./);
  assert.match(card(),/Ask for 20 lb/);
  // Basket stays at 1.5 lb.
  assert.match(host.innerHTML,/Quirk · 1\.5 lb × \$4\.00/);

  // Pressing Ask for 20 lb twice while in flight fires only one note.
  const p1 = click('ask');
  const p2 = click('ask');
  assert.match(card(),/Sending…/);
  releaseFirst();
  await Promise.all([p1,p2]);
  assert.equal(askCalls,1);
  assert.equal(inbox.length,1);
  assert.equal(inbox[0].text,'Could we get 20 lb of Quirk cucumbers for the week of June 29? The page offers 9 lb.');
  assert.match(card(),/Asked\. The farm will answer\./);
  assert.match(host.innerHTML,/Quirk · 1\.5 lb × \$4\.00/);
  assert.equal(orderSubmits,0);

  // Zero variety: lost reply on Ask for 5 lb, then retry in place reuses the same UUID -> still one note in inbox.
  pick('none');
  assert.match(card(),/None left to order this week/);
  type('5',false);
  assert.match(card(),/That’s 5 lb more than we have\. You can ask\./);
  assert.match(card(),/Ask for 5 lb/);
  dropOnce = true;
  await click('ask');
  assert.equal(inbox.length,2);
  assert.match(card(),/Delivery unconfirmed/);
  assert.match(card(),/Ask for 5 lb/);
  // Link token never enters sessionStorage.
  for (const [k,v] of store) {
    assert.equal(k.includes(link),false);
    assert.equal(v.includes(link),false);
  }
  await click('ask');
  assert.equal(inbox.length,2);
  assert.equal(inbox[1].text,'Could we get 5 lb of Zero Pick cucumbers for the week of June 29? None left to order this week.');
  assert.match(card(),/Asked\. The farm will answer\./);

  // Lost reply followed by closing and reopening the dialog still reuses the stored UUID.
  dropOnce = true;
  type('8',false);
  await click('ask');
  assert.equal(inbox.length,3);
  await mount();
  pick('none');
  type('8',false);
  await click('ask');
  assert.equal(inbox.length,3);
  assert.match(card(),/Asked\. The farm will answer\./);

  // Clicking Ask for more directly (without typing an amount) sends a plain ask and leaves orders untouched.
  pick('quirk');
  await click('ask');
  assert.equal(inbox.length,4);
  assert.equal(inbox[3].text,'Could we get more Quirk cucumbers for the week of June 29? The page offers 9 lb.');
  assert.match(card(),/Asked\. The farm will answer\./);
  assert.equal(orderSubmits,0);
});

test('old sheets without variety limits or prices keep working as before, and readPublished checks optional variety fields',async()=>{
  const module = await readFile(new URL('../chef/src/ordering.js',import.meta.url),'utf8');
  const {mountOrders} = await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
  const {readPublished} = await import('../chef/src/harvest.ts');
  const oldMenu = {
    restaurant:'Wicked Oyster',
    dates:['2027-08-18'],
    weeks:[{week:'2027-08-16',items:[
      {row:'leaf',name:'Lettuce',photo:'',unit:'head',kind:'veg',min:2000,cents:175,cap:10000,remaining:10000,
        varieties:[{id:'old',name:'Old Variety',photo:''}]}
    ]}],
    orders:[]
  };
  const host = {classList:{add(){}},ownerDocument:{},setAttribute(){},removeAttribute(){},
    closest:()=>({scrollTop:0}),querySelectorAll:()=>[],querySelector:()=>null};
  await mountOrders(host,async()=>oldMenu,()=>'');
  host.onchange({target:{tagName:'SELECT',id:'',value:'old',closest:()=>({dataset:{i:'0'}})}});
  assert.match(host.innerHTML,/\$1\.75\/head/);
  assert.match(host.innerHTML,/Up to 10 heads more this week · min 2/);
  assert.doesNotMatch(host.innerHTML,/Ask for more/);
  host.onclick({target:{closest:()=>({dataset:{do:'more'},closest:()=>({dataset:{i:'0'}})})}});
  assert.match(host.innerHTML,/Old Variety · 2 heads × \$1\.75/);

  const base = {
    v:1,updated:'2027-07-05',farm:{name:'Little River'},restaurant:{id:'a',name:'Kitchen'},
    kinds:['veg'],mondays:['2027-08-02','2027-08-09'],
    crops:[{id:'lettuce',name:'Lettuce',kind:'veg',unit:'head',price:1.75,min:2,photo:'',weekly:[10,8],
      varieties:[{id:'meadow',name:'Meadow Tide',photo:'',weeks:[0]}]}]
  };
  assert.ok(readPublished({sheet:base}));
  const withLimits = structuredClone(base);
  withLimits.crops[0].varieties[0].weekly = [2,0];
  withLimits.crops[0].varieties[0].price = 9;
  assert.ok(readPublished({sheet:withLimits}));
  const withZero = structuredClone(base);
  withZero.crops[0].varieties[0].weekly = [0,0];
  assert.ok(readPublished({sheet:withZero}));
  const overCrop = structuredClone(withLimits);
  overCrop.crops[0].varieties[0].weekly = [11,0];
  assert.equal(readPublished({sheet:overCrop}),undefined);
  const outsideWeek = structuredClone(withLimits);
  outsideWeek.crops[0].varieties[0].weekly = [2,1];
  assert.equal(readPublished({sheet:outsideWeek}),undefined);
  const wrongLen = structuredClone(withLimits);
  wrongLen.crops[0].varieties[0].weekly = [2];
  assert.equal(readPublished({sheet:wrongLen}),undefined);
  const negWeekly = structuredClone(withLimits);
  negWeekly.crops[0].varieties[0].weekly = [-1,0];
  assert.equal(readPublished({sheet:negWeekly}),undefined);
  const badPrice = structuredClone(withLimits);
  badPrice.crops[0].varieties[0].price = 0;
  assert.equal(readPublished({sheet:badPrice}),undefined);
  const nanPrice = structuredClone(withLimits);
  nanPrice.crops[0].varieties[0].price = Number.NaN;
  assert.equal(readPublished({sheet:nanPrice}),undefined);
});

test('refresh falls back when a selected variety disappears, in-flight ask keeps newer edits, and ask notes cite the menu offer',async()=>{
  const module = await readFile(new URL('../chef/src/ordering.js',import.meta.url),'utf8');
  const {mountOrders} = await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
  const host = {classList:{add(){}},ownerDocument:{},setAttribute(){},removeAttribute(){},
    closest:()=>({scrollTop:0}),querySelectorAll:()=>[],querySelector:()=>null};

  // 1. Selected variety removed on refresh with empty basket falls back to Farm's choice.
  let menu = {
    restaurant:'Wicked Oyster',dates:['2027-08-18'],orders:[],
    weeks:[{week:'2027-08-16',items:[
      {row:'lettuce',name:'Lettuce',photo:'',unit:'head',kind:'veg',min:2000,cents:175,cap:114000,remaining:114000,
        varieties:[{id:'meadow',name:'Meadow Tide',photo:'',min:2000,cents:175,cap:2000,remaining:2000}]}
    ]}]
  };
  await mountOrders(host,async()=>menu,()=>'');
  host.onchange({target:{tagName:'SELECT',id:'',value:'meadow',closest:()=>({dataset:{i:'0'}})}});
  assert.match(host.innerHTML,/Up to 2 heads more this week/);
  menu = structuredClone(menu);
  menu.weeks[0].items[0].varieties = [];
  await host.onclick({target:{closest:()=>({dataset:{do:'reload'}})}});
  assert.match(host.innerHTML,/Up to 114 heads more this week/);
  assert.doesNotMatch(host.innerHTML,/None left to order this week/);
  assert.doesNotMatch(host.innerHTML,/data-do="more"[^>]*disabled/);

  // 2 & 3. Menu offer in note despite unsent basket lines, retry error matching, and keeping newer input during in-flight send.
  const cukMenu = {
    restaurant:'Wicked Oyster',dates:['2026-06-30'],orders:[],
    weeks:[{week:'2026-06-29',items:[
      {row:'cucumbers',name:'Cucumbers',photo:'',unit:'lb',kind:'veg',min:1000,cents:400,cap:10000,remaining:10000,
        varieties:[{id:'quirk',name:'Quirk',photo:'',min:1000,cents:400,cap:9000,remaining:9000}]}
    ]}]
  };
  const notes = [];
  let release, failNext = false;
  let gate = null;
  await mountOrders(host,async()=>cukMenu,()=>'',undefined,undefined,undefined,async(text,id)=>{
    notes.push({text,id});
    if (gate) await gate;
    if (failNext) {
      failNext = false;
      throw Error('Delivery unconfirmed.');
    }
  });
  const pick = val => host.onchange({target:{tagName:'SELECT',id:'',value:val,closest:()=>({dataset:{i:'0'}})}});
  const type = (val,valid) => host.onchange({target:{tagName:'INPUT',value:String(val),valueAsNumber:Number(val),validity:{valid,badInput:false},closest:()=>({dataset:{i:'0'}})}});
  const click = op => host.onclick({target:{closest:()=>({dataset:{do:op},closest:()=>({dataset:{i:'0'}})})}});

  // Put 8 lb of Farm's choice in unsent basket, then ask for 20 lb of Quirk: note must cite menu offer (9 lb), not 2 lb.
  type('8',true);
  pick('quirk');
  assert.match(host.innerHTML,/Up to 2 lb more this week/);
  type('20',false);
  failNext = true;
  await click('ask');
  assert.equal(notes[0].text,'Could we get 20 lb of Quirk cucumbers for the week of June 29? The page offers 9 lb.');
  assert.match(host.innerHTML,/Delivery unconfirmed\./);

  // Retry 20 lb while typing 30 lb before the 20 lb send resolves: 30 lb stays visible instead of being wiped.
  gate = new Promise(r => { release = r; });
  const pendingAsk = click('ask');
  type('30',false);
  release();
  await pendingAsk;
  gate = null;
  assert.equal(notes[1].id,notes[0].id);
  assert.match(host.innerHTML,/Ask for 30 lb/);
  assert.doesNotMatch(host.innerHTML,/Asked\. The farm will answer\./);

  // With 10 lb of Farm's choice in the unsent basket, Quirk still cites "The page offers 9 lb." (not "None left").
  pick('');
  type('10',true);
  pick('quirk');
  type('20',false);
  await click('ask');
  assert.equal(notes[2].text,'Could we get 20 lb of Quirk cucumbers for the week of June 29? The page offers 9 lb.');
});

test('a chef changes delivery day without emptying the basket when the week fits, while short weeks stay disabled and pending stays locked',async()=>{
  const module = await readFile(new URL('../chef/src/ordering.js',import.meta.url),'utf8');
  const {mountOrders} = await import('data:text/javascript;base64,'+Buffer.from(module).toString('base64'));
  const makeWeek = (week,lettuce={}) => ({
    week,
    items:[
      {
        row:'lettuce',name:'Lettuce',photo:'',unit:'head',kind:'veg',min:2000,cents:175,cap:10000,remaining:10000,
        varieties:[
          {id:'meadow',name:'Meadow Tide',photo:'',min:2000,cents:175,cap:4000,remaining:4000},
          {id:'fancy',name:'Fancy Crisp',photo:'',min:2000,cents:900,cap:6000,remaining:6000}
        ],
        ...lettuce
      },
      {row:'beets',name:'Beets',photo:'',unit:'bunch',kind:'veg',min:2000,cents:300,cap:6000,remaining:6000,varieties:[]}
    ]
  });
  const menu = {
    restaurant:'Harbor Kitchen',
    dates:['2027-08-12','2027-08-13','2027-08-19','2027-08-26','2027-09-02','2027-09-09','2027-09-16'],
    weeks:[
      makeWeek('2027-08-09'),
      makeWeek('2027-08-16',{
        remaining:8000,
        varieties:[
          {id:'meadow',name:'Meadow Tide',photo:'',min:2000,cents:175,cap:2000,remaining:2000},
          {id:'fancy',name:'Fancy Crisp',photo:'',min:2000,cents:900,cap:4000,remaining:4000}
        ]
      }),
      makeWeek('2027-08-23',{
        varieties:[
          {id:'meadow',name:'Meadow Tide',photo:'',min:2000,cents:175,cap:1000,remaining:1000},
          {id:'fancy',name:'Fancy Crisp',photo:'',min:2000,cents:900,cap:6000,remaining:6000}
        ]
      }),
      makeWeek('2027-08-30',{remaining:3000}),
      makeWeek('2027-09-06',{
        varieties:[
          {id:'meadow',name:'Meadow Tide',photo:'',min:2000,cents:225,cap:4000,remaining:4000},
          {id:'fancy',name:'Fancy Crisp',photo:'',min:2000,cents:900,cap:6000,remaining:6000}
        ]
      }),
      makeWeek('2027-09-13',{
        varieties:[
          {id:'meadow',name:'Meadow Tide',photo:'',min:4000,cents:175,cap:6000,remaining:6000},
          {id:'fancy',name:'Fancy Crisp',photo:'',min:2000,cents:900,cap:6000,remaining:6000}
        ]
      })
    ],
    orders:[]
  };
  const submitted = [];
  let dropOnce = false;
  const host = {classList:{add(){}},ownerDocument:{},setAttribute(){},removeAttribute(){},
    closest:()=>({scrollTop:0}),querySelectorAll:()=>[],querySelector:()=>null};
  await mountOrders(host,async input=>{
    if (input.action==='submit') {
      submitted.push(input);
      if (dropOnce) {
        dropOnce = false;
        throw Error('Lost response');
      }
      return {...menu,orders:[{...input,state:'pending',lines:input.items.map(l=>({...l,name:l.row,variety:l.variant,requested:l.amount}))}]};
    }
    return menu;
  },()=>'');
  const pick = (i,val) => host.onchange({target:{tagName:'SELECT',id:'',value:val,closest:()=>({dataset:{i:String(i)}})}});
  const pickDay = val => host.onchange({target:{tagName:'SELECT',id:'co-day',value:val}});
  const click = (i,op) => host.onclick({target:{closest:()=>({dataset:{do:op},closest:()=>({dataset:{i:String(i)}})})}});
  const action = op => host.onclick({target:{closest:()=>({dataset:{do:op}})}});
  const dayOption = d => host.innerHTML.match(new RegExp(`<option value="${d}"[^>]*>`))[0];

  // Fill a basket on Thu Aug 12: 2 heads Meadow Tide + 2 heads Farm's choice lettuce (4 heads total) + 2 bunches beets.
  pick(0,'meadow');
  click(0,'more');
  pick(0,'');
  click(0,'more');
  pick(0,'meadow');
  click(1,'more');
  action('review');
  host.oninput({target:{tagName:'TEXTAREA',value:'Leave by back door'}});
  action('shop');

  // The day picker stays enabled; same-week and fitting weeks are offered, short/price/min weeks are disabled.
  assert.doesNotMatch(host.innerHTML,/<select id="co-day"[^>]*disabled/);
  assert.match(dayOption('2027-08-12'),/selected/);
  assert.doesNotMatch(dayOption('2027-08-13'),/disabled/);
  assert.doesNotMatch(dayOption('2027-08-19'),/disabled/);
  assert.match(dayOption('2027-08-26'),/disabled/);
  assert.match(dayOption('2027-09-02'),/disabled/);
  assert.match(dayOption('2027-09-09'),/disabled/);
  assert.match(dayOption('2027-09-16'),/disabled/);

  // Move to another day in the same week: basket, varieties and selected dropdown stay intact.
  pickDay('2027-08-13');
  assert.match(dayOption('2027-08-13'),/selected/);
  assert.match(host.innerHTML,/Meadow Tide · 2 heads × \$1\.75/);
  assert.match(host.innerHTML,/2 bunches × \$3\.00/);

  // Attempting to switch to a short week is refused and leaves the day and basket untouched.
  pickDay('2027-08-26');
  assert.match(dayOption('2027-08-13'),/selected/);
  assert.match(host.innerHTML,/Meadow Tide · 2 heads × \$1\.75/);

  // Move to another week that fits: basket, varieties, amounts and note stay, and limits reflect the new week.
  pickDay('2027-08-19');
  assert.match(dayOption('2027-08-19'),/selected/);
  assert.match(host.innerHTML,/Meadow Tide · 2 heads × \$1\.75/);
  assert.match(host.innerHTML,/Up to 0 heads more this week/);
  action('review');
  assert.match(host.innerHTML,/Leave by back door/);

  // While a sent request waits for confirmation (pending), the day stays locked and retry sends the same day and items.
  dropOnce = true;
  await action('submit');
  assert.equal(submitted.length,1);
  assert.equal(submitted[0].day,'2027-08-19');
  assert.equal(submitted[0].note,'Leave by back door');
  assert.deepEqual(submitted[0].items,[
    {row:'lettuce',unit:'head',cents:175,variant:'meadow',amount:2000},
    {row:'lettuce',unit:'head',cents:175,variant:'',amount:2000},
    {row:'beets',unit:'bunch',cents:300,variant:'',amount:2000}
  ]);
  pickDay('2027-08-12');
  await action('submit');
  assert.equal(submitted.length,2);
  assert.equal(submitted[1].id,submitted[0].id);
  assert.equal(submitted[1].day,'2027-08-19');

  // Once the basket is empty again, previously short weeks are offered again.
  action('shop');
  assert.doesNotMatch(dayOption('2027-08-26'),/disabled/);
});
