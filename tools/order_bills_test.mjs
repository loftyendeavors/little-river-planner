/* What each packed order's invoice waits for (js/orderbills.js), with no browser. Everything here is made up. */
import test from 'node:test';
import assert from 'node:assert/strict';
import B from '../js/orderbills.js';
const billing = buyer => ({emails:[buyer+'@x.example'],checked:buyer==='new' ? '' : '2027-07-01'});
const made = (more={}) => ({state:'created',id:'9',number:'1091',...more});
const order = (key,invoice,more={}) => ({key,name:key,buyer:'old',day:'2027-07-15',state:'final',lines:[],invoice,...more});
const read = (orders,more={}) => B.read({orders,billing,total:()=>1000,practice:false,...more});
const states = got => Object.fromEntries(got.rows.map(r=>[r.key,r.state]));

test('each invoice says what it waits for, and only one that can be sent counts as to send',()=>{
  const got = read([order('ready',made()),order('unchecked',made(),{buyer:'new'}),order('refused',made({mail:{state:'failed',reason:'No'}})),order('unsure',made({mail:{state:'check'}})),
    order('sent',made({mail:{state:'sent',to:'a',at:1}})),order('failed',{state:'check'}),order('differs',made({state:'check'})),order('waiting',{state:'queued'})]);
  assert.deepEqual(states(got),{ready:'send',unchecked:'address',refused:'again',unsure:'unsure',sent:'sent',failed:'trouble',differs:'look',waiting:'making'});
  assert.deepEqual([got.count,got.due],[3,3000]);
});
test('an order not packed has no invoice here, and the practice company sends nothing',()=>{
  const got = read([order('approved',undefined,{state:'reserved'}),order('declined',undefined,{state:'declined'}),order('ready',made())],{practice:true});
  assert.deepEqual(states(got),{ready:'practice'});
  assert.equal(got.count,0);
});
test('what waits for the grower stands over the sent ones, the newest delivery first',()=>{
  const sent = made({mail:{state:'sent',to:'a',at:1}});
  const got = read([order('a',sent,{day:'2027-07-20'}),order('b',made(),{day:'2027-07-01'}),order('c',sent,{day:'2027-07-22'}),order('d',{state:'check'},{day:'2027-07-08'})]);
  assert.deepEqual(got.rows.map(r=>r.key),['d','b','c','a']);
});
test('an invoice QuickBooks says is paid waits for nothing, sent from here or not, and a part payment shows what is left',()=>{
  const sent = made({mail:{state:'sent',to:'a',at:1}});
  const got = read([order('unsent',made()),order('sent',sent),order('part',sent),order('open',made())],{paid:{unsent:{left:0},sent:{left:0},part:{left:400}}});
  assert.deepEqual(states(got),{unsent:'paid',sent:'paid',part:'sent',open:'send'});
  assert.deepEqual([got.count,got.rows.find(r=>r.key==='part').left],[1,400]);
});
