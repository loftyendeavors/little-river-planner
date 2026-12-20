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
