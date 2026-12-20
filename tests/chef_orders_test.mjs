// node --test tests/chef_orders_test.mjs
// Use the real relay with only the Worker's text/photo loader substituted.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import test from 'node:test';
const text = await readFile(new URL('../chef/worker.js',import.meta.url),'utf8');
const relay = text.replace("import { PHOTO, photo, index } from './photos.js';","const PHOTO = /^never$/;");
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
  return {sent,go};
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
