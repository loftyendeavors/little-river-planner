/* Inventory's groups and who a crop is offered to (js/orderstock.js), with no browser. Everything here is made up. */
import test from 'node:test';
import assert from 'node:assert/strict';
import S from '../js/orderstock.js';
const WEEK = '2027-07-12', today = '2027-07-15';
const stock = (row,free,more={}) => ({row,unit:'lb',week:WEEK,picked:0,out:0,held:0,other:0,free,...more});
const pick = (row,date,amount,week=WEEK) => ({row,unit:'lb',week,date,amount,cropId:row,plantingId:'p1'});
const order = (name,row,amount,more={}) => ({key:name,buyer:name,name,week:WEEK,day:'2027-07-17',state:'reserved',lines:[{row,unit:'lb',approved:amount,requested:amount}],...more});
const read = more => S.read({stock:[],orders:[],picks:[],keepsOf:()=>6,today,week:WEEK,...more});
const brief = list => list.map(g=>[g.slot.row,g.date,g.amount,g.state]);

test('Monday’s cucumbers are getting old, Wednesday’s are free, and the two add up to what is free',()=>{
  const got = read({stock:[stock('cuke',22000)],picks:[pick('cuke','2027-07-12',30000),pick('cuke','2027-07-14',20000)]});
  assert.deepEqual(brief(got.old),[['cuke','2027-07-12',2000,'old']]);
  assert.deepEqual(brief(got.free),[['cuke','2027-07-14',20000,'fresh']]);
});
test('a picking past its days can be written off for a week, and then leaves the page',()=>{
  const at = (date,week) => read({stock:[{...stock('kale',5000),week}],picks:[pick('kale',date,5000,week)]});
  assert.deepEqual(brief(at('2027-07-08','2027-07-05').old),[['kale','2027-07-08',5000,'gone']]);
  assert.deepEqual(brief(at('2027-07-02','2027-06-28').old),[['kale','2027-07-02',5000,'gone']]);
  assert.deepEqual(at('2027-07-01','2027-06-28').old,[]);
});
test('what is promised is said by kitchen, and what has left the farm no longer is',()=>{
  const orders = [order('Wicked','tom',40000),order('Guest','tom',9000,{state:'final',lines:[{row:'tom',unit:'lb',approved:9000,requested:9000,final:8000}]}),
    order('Gone','tom',5000,{state:'final',dispatchedAt:'x'}),order('Asked','tom',7000,{state:'pending'}),order('Later','tom',7000,{week:'2027-07-19'})];
  const got = read({stock:[stock('tom',24000)],picks:[pick('tom','2027-07-15',90000)],orders});
  assert.deepEqual(got.free[0].promised.map(p=>[p.name,p.amount]),[['Wicked',40000],['Guest',8000]]);
});
test('a crop of this week with nothing free stands under All promised, with what is still to pick',()=>{
  const got = read({stock:[stock('dill',0,{held:3000,picked:3000}),stock('mint',0,{needed:2000}),stock('old',0,{week:'2027-07-05',picked:9000}),stock('none',0)]});
  assert.deepEqual(got.done.map(g=>g.slot.row),['dill','mint']);
});
test('a crop of last week written off whole stays for a week, so the write-off can be taken back',()=>{
  const old = {...stock('kale',0,{other:9000,picked:9000}),week:'2027-07-05'}, use = {id:'u',row:'kale',unit:'lb',week:'2027-07-05',amount:9000,reason:'Spoilage'};
  const at = when => read({stock:[old],uses:[{...use,at:when+'T15:00:00.000Z'}]}).done.map(g=>g.slot.row);
  assert.deepEqual([at('2027-07-15'),at('2027-07-08'),at('2027-07-07')],[['kale'],['kale'],[]]);
});
test('kitchens stand by who bought it last, and each knows its next delivery',()=>{
  const kitchens = ['Ana','Bo','Cy'].map(name=>({id:name,name})), orders = [order('Bo','cuke',20000,{day:'2027-07-13',state:'final',dispatchedAt:'x'}),order('Cy','cuke',5000,{day:'2027-07-06',week:'2027-07-05',state:'final',dispatchedAt:'x'}),
    order('Cy','tom',1000),order('Ana','cuke',9000,{state:'declined'})];
  const got = S.buyers({kitchens,orders,rowIsCrop:r=>r==='cuke',unit:'lb',today});
  assert.deepEqual(got.map(k=>[k.name,k.last?.amount,k.next?.day]),[['Bo',20000,undefined],['Cy',5000,'2027-07-17'],['Ana',undefined,undefined]]);
});
test('a kitchen is quoted its own price, then the farm’s, then what it last paid; never another kitchen’s',()=>{
  const at = (name,day,cents,more={}) => ({...order(name,'cuke',5000,{day,...more.order}),lines:[{row:'cuke',unit:'lb',approved:5000,cents,...more.line}]});
  const orders = [at('Dune','2027-07-13',225),at('Dune','2027-07-01',200),at('Harbor','2027-07-14',300),at('Dune','2027-07-14',150,{order:{state:'declined'}}),at('Dune','2027-07-14',175,{line:{variant:'v1'}})];
  const cost = more => S.priceFor({slot:{row:'cuke',unit:'lb'},buyer:'Dune',orders,...more});
  assert.equal(cost({own:{unit:'lb',price:3},listed:[{unit:'lb',price:2.5}]}),300);
  assert.equal(cost({own:{unit:'case',price:30},listed:[{unit:'lb',price:2.5}]}),250);
  assert.equal(cost({listed:[{unit:'',price:2.5}]}),225);
  assert.equal(cost({listed:[{unit:'lb',price:4},{unit:'lb',price:6}]}),0);
  assert.equal(cost({buyer:'New'}),0);
});
test('only the oldest picking of a crop can be written off, because that is the one the service takes it from',()=>{
  const got = read({stock:[stock('cuke',22000)],picks:[pick('cuke','2027-07-12',30000),pick('cuke','2027-07-14',20000)]});
  assert.deepEqual([got.old[0].first,got.free[0].first],[true,false]);
});
