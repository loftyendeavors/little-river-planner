/* How each crop would read on an invoice, and what keeps one from being made (js/invoicenames.js), with no browser. Everything here is made up. */
import test from 'node:test';
import assert from 'node:assert/strict';
import N from '../js/invoicenames.js';
const row = (sku,planner,kind='veg',thing='') => ({sku,planner,kind,thing});
const named = (rows,more={},refused) => Object.fromEntries(N.list(rows,{saved:{},made:{},taken:[],...more},refused).map(c=>[c.sku,c]));

test('a note in brackets is left off, a kind of crop stays where another crop needs it, and a colon never comes through',()=>{
  const got = named([row('cuke|lb','Cucumber (trellised)'),row('snack|each','Cucumber (Snack)'),row('onion|lb','Onion (bulb)'),row('lettuce|head','Lettuce'),row('cress|tray','Micro - Cress','micro'),
    row('garlic|bunch|scapes','Garlic','veg','Scapes'),row('odd|lb','Squash: winter')]);
  assert.deepEqual(Object.values(got).map(c=>c.full),['Cucumbers (lb)','Snack cucumbers (each)','Onions (lb)','Lettuce (head)','Micro cress (tray)','Garlic scapes (bunch)','Squash winter (lb)']);
  assert.deepEqual(Object.values(got).filter(c=>c.short || c.why).map(c=>c.sku),['cuke|lb','snack|each','onion|lb']);
  assert.equal(named([row('pepper|lb','Pepper'),row('shishito|lb','Pepper (type:  shishito)')])['shishito|lb'].name,'type shishito peppers');
});
test('two crops that print the same hold each other until one is renamed; by another unit they are two names',()=>{
  const rows = [row('a|tray','Micro Arugula','micro'),row('b|tray','Micro - Arugula','micro'),row('a|lb','Micro Arugula','micro')];
  const got = named(rows);
  assert.deepEqual([!!got['a|tray'].why,!!got['b|tray'].why,got['a|lb'].why],[true,true,undefined]);
  assert.equal(Object.values(named(rows,{saved:{'b|tray':'Micro wild arugula'}})).filter(c=>c.why).length,0);
});
test('a name QuickBooks has, or one made for a crop no longer grown, is said before anything is made',()=>{
  const rows = [row('kale|bunch','Kale'),row('new|lb','Basil')];
  const got = named(rows,{taken:[{id:'9',name:'KALE (bunch)'}],made:{'old|lb':{name:'Basil (lb)',kind:'veg'}}});
  assert.deepEqual([got['kale|bunch'].use,/another season/.test(got['new|lb'].why),got['old|lb'].gone],['9',true,true]);
});
test('Invoices says what waits: names to look at first, then new crops, then names changed, then nothing',()=>{
  const rows = [row('onion|lb','Onion (bulb)'),row('kale|bunch','Kale'),row('basil|lb','Basil')], all = {'onion|lb':{name:'Onions (lb)'},'kale|bunch':{name:'Kale (bunch)'},'basil|lb':{name:'Basil (lb)'}};
  const say = made => N.waiting(N.list(rows,{saved:{},made,taken:[]}));
  assert.equal(say({}).note,'1 of 3 names need a look first');
  assert.equal(N.waiting(N.list(rows,{saved:{},right:{'onion|lb':'Onions'},made:{},taken:[]})).note,'3 names to check');
  // Said of the name as it was: another name from the plan is looked at again, and a typed one is the grower's own.
  assert.deepEqual([{right:{'onion|lb':'Shallots'}},{saved:{'onion|lb':'Red onions'}}].map(more=>named(rows,more)['onion|lb'].look),[true,false]);
  const {'basil|lb':_,...two} = all;
  assert.equal(say(two).title,'1 New Crop Has No Item Yet');
  assert.equal(say({...all,'kale|bunch':{name:'Kale (bunch)',now:'Greens'}}).title,'1 Name Changed In QuickBooks');
  assert.equal(say(all),null);
});
