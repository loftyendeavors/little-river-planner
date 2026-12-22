'use strict';
const assert = require('node:assert/strict');
const W = require('../js/waterfeed.js'), L = require('../js/labtests.js'), M = require('../js/merge.js'), SH = require('./plan_shape.cjs');
const check = (name, fn) => { fn(); passed++; console.log('ok', name); };
let passed = 0;
const product = W.product('p',{name:'Test blend',bag:25,n:12,p:3,k:6});
let base = W.put({},'products',product);
base = W.put(base,'recipes',{id:'r',name:'Standard mix',gallons:5,items:{p:4}});
const tank = {id:'t',name:'Feed tank',gardenId:'g',gallons:5,recipeId:'r',beds:['bed']};
base = W.put(base,'tanks',tank);
base = W.put(base,'receipts',{id:'stock',productId:'p',at:'2027-01-01T00:00:00.000Z',lb:100});
const clock = h => '2027-03-10T'+h+':00.000Z';
const mix = (book,id,at,job=W.cycle(book,tank.id),extra={}) => W.refill(book,tank,{id,job,at,entered:at,gallons:5,remainder:2,actual:{p:2.4},...extra});
const add = (book,r) => W.put(book,'reports',r);
const pa={gardens:[],beds:[],plantings:[]};
const file = b=>JSON.stringify({...pa,lrfNextKeep:{v:1,keep:{waterFeed:b}}});
function joined(start,l,r) {
  const out=M.joinTexts(file(start),file(l),file(r));
  assert.equal(out.ok,true,out.why);
  return out.plan.lrfNextKeep.keep.waterFeed;
}
const anchor=W.cycle(base,'t'), a=mix(base,'A',clock('07:18')), first=add(base,a), obs={...a,id:'B',entered:clock('08:05')};
check('Measured partial records only fresh fertilizer and preserves carryover',()=>{assert.equal(W.stock(first,'p').balance,97.6);assert.equal(a.remainder,2);assert.deepEqual(a.beds,['bed']);});
check('Actual unknown is distinct from zero',()=>{const r=mix(base,'x',clock('07:18'),anchor,{remainder:null,actual:{p:null}});assert.equal(r.remainder,null);assert.equal(r.items.p.lb,null);assert.equal(W.stock(add(base,r),'p').uncertain,true);assert.equal(mix(base,'x',clock('07:18'),anchor,{remainder:0,actual:{p:0}}).items.p.lb,0);});
check('Label and fresh weights survive recipe edits',()=>{const later=W.put(W.put(first,'products',{...product,n:50}),'recipes',{...base.recipes.r,items:{p:12}});assert.equal(W.groups(later,'refill')[0].chosen.items.p.n,12);assert.equal(W.stock(later,'p').used,2.4);});
check('Both offline arrival orders debit one physical refill; replay stays at one',()=>{for(const b of [joined(base,first,add(base,obs)),joined(base,add(base,obs),first)]){assert.equal(W.groups(b,'refill')[0].reports.length,2);assert.equal(W.stock(b,'p').balance,97.6);assert.equal(W.stock(joined(base,b,first),'p').used,2.4);}});
const two=joined(base,first,add(base,obs));
check('Choosing a different observation of the same physical job preserves the next cycle',()=>assert.equal(W.cycle(two,'t'),W.cycle({...two,accepted:{[anchor]:'B'}},'t')));
check('Late entry uses physical time; a separate later job with the same quantity counts',()=>{const late=W.occurrence(first,'t',clock('07:18'),W.cycle(first,'t'));assert.equal(late,anchor);const separate=add(first,mix(first,'C',clock('13:10')));assert.equal(W.groups(separate,'refill').length,2);assert.equal(W.stock(separate,'p').balance,95.2);});
check('A new disagreement after review remains visible',()=>{const resolved={...two,review:{A:'same',B:'same'},accepted:{[anchor]:'B'}};const r=mix(base,'Z',clock('07:18'),anchor,{actual:{p:9}});const g=W.groups(add(resolved,r),'refill')[0];assert.equal(g.chosen.id,'B');assert.equal(g.unsettled[0].id,'Z');});
check('A reviewed separate physical refill charges once and can be taken back on replay',()=>{const separated={...two,review:{B:'separate'}};assert.equal(W.stock(separated,'p').used,4.8);const back={...separated,voids:{B:true},cancelled:{B:true}};assert.equal(W.stock(joined(two,back,separated),'p').used,2.4);});
check('Undo with a lost response and a later offline observation cannot reinstate a debit',()=>{const back={...first,voids:{A:true},cancelled:{[anchor]:true}};const m=joined(base,back,add(base,obs));assert.equal(W.stock(m,'p').used,0);assert.notEqual(W.nextJob(m,anchor),anchor);});
check('Measured, rated and unknown gallons remain distinct',()=>{const z={id:'z',gardenId:'g',name:'Zone',rate:null,beds:['bed']};const r=W.run(z,{id:'run',at:clock('10:00'),entered:clock('10:00'),elapsed:8,planned:20,status:'Interrupted',source:'Grower'});let b=add(base,r);assert.deepEqual(W.water(W.groups(b,'run')[0]),{basis:'Unknown',gallons:null});b=add(b,{...r,id:'evidence',source:'Controller',meter:11});assert.equal(W.groups(b,'run').length,1);assert.equal(W.water(W.groups(b,'run')[0]).gallons,11);assert.deepEqual(W.water({chosen:{...r,rate:2},reports:[]}),{basis:'Estimated',gallons:16});const cont=W.run(z,{id:'next',at:clock('11:00'),entered:clock('11:00'),elapsed:12,status:'Completed',source:'Grower'});assert.equal(W.groups(add(b,cont),'run').reduce((sum,g)=>sum+g.chosen.elapsed,0),20);assert.equal(W.groups(b,'run')[0].chosen.status,'Interrupted');});
check('Per-acre targets use treated area and unknown analysis stays unknown',()=>{assert.equal(W.targetPounds(4356,{n:100}).n,10);assert.equal(W.targetPounds(4356,{n:100}).p,null);assert.equal(W.nutrientTotals({p:{lb:10,n:12,p:null,k:0}}).p,null);assert.equal(W.nutrientTotals({p:{lb:10,n:12,p:3,k:6}}).n,1.2);});
check('Public plan and portable backup shapes cover the saved records',()=>{for(const plan of [{...pa,lrfNext:{waterFeed:two}},JSON.parse(file(two))])assert.deepEqual(SH.check(plan),{unknown:[],wrong:[]});});
check('A later conflicting observation retains the initially charged quantity until review',()=>{
  const original={...a,id:'z',entered:clock('07:19')};
  const other={...obs,id:'a',items:{p:{...a.items.p,lb:4}}};
  const merged=joined(base,add(base,original),add(base,other));
  assert.equal(W.stock(merged,'p').used,2.4);assert.equal(W.groups(merged,'refill')[0].unsettled.length,1);
});
check('Conflicting controller meter readings stay unknown until reviewed',()=>{
  const r=W.run({id:'z',name:'Drip',gardenId:'g'},{id:'origin',entered:clock('11:00'),at:clock('10:00'),elapsed:8,planned:20,status:'Interrupted',source:'Observation'});
  let b=add(base,r);
  for(const [id,meter] of [['m1',2],['m2',9]]) b=add(b,{...r,id,meter,entered:clock('12:00')});
  let g=W.groups(b,'run')[0];assert.equal(W.water(g).gallons,null);assert.ok(g.unsettled.length);
  g=W.groups({...b,accepted:{[r.job]:'m2'},review:{origin:'same',m1:'same',m2:'same'}},'run')[0];assert.equal(W.water(g).gallons,9);
});
check('Tape estimates use bed length, line count, and the rating per hundred feet',()=>{
  const z={gardenId:'g',beds:['one'],tapeRate:0.4,lines:2};
  assert.equal(W.zoneRate(z,[{id:'one',gardenId:'g',l:50}]),0.4);
  assert.equal(W.zoneRate(z,[{id:'one',gardenId:'g',l:100}]),0.8);
  assert.equal(W.zoneRate(z,[]),null);
  assert.equal(W.tapeFlow([{l:50},{l:50}],2,0.4),0.8);assert.throws(()=>W.tapeFlow([],2,0.4));assert.throws(()=>W.tapeFlow([{l:50}],1.5,0.4));
});
check('Recipe concentration responds to dilution; missing actual batch volume stays unknown',()=>{
  const first=W.recipeConcentration(base,'r',100), next=W.recipeConcentration(base,'r',200);
  assert.ok(Math.abs(first.n-115.033)<0.02);assert.equal(next.n,first.n/2);
  assert.equal(mix(base,'x',clock('07:18'),anchor,{gallons:'',actual:{p:2}}).gallons,null);
});
const zone={id:'north',gardenId:'field',name:'North line'};
const sampleRun=(id,at,params)=>W.run(zone,{id,at:clock(at),entered:clock(at),elapsed:10,status:'Completed',source:'Observation',...params});
const skipped=sampleRun('skip','09:00',{status:'Skipped',elapsed:''});
const flow=sampleRun('actual','09:00',{status:'Interrupted',elapsed:8,meter:15});
const later=sampleRun('later','10:00',{meter:0});
const runs=(...items)=>W.groups(items.reduce(add,{}),'run');
check('A row that is no record, or a watering or a refill with no note of when it was written down, leaves every sum as it was; a watering with no time never stops groups and is counted in noTime',()=>{
  const all=[flow,later].reduce(add,first), sums=b=>[W.runSummary(W.groups(b,'run')).metered,W.runSummary(W.groups(b,'run')).started,W.stock(b,'p').used,W.lastMix(b,'t').id];
  const was=sums(all);
  for(const odd of [null,'x',7,[]]) assert.deepEqual(sums({...all,reports:{...all.reports,odd}}),was);
  for(const entered of [undefined,null,'']) for(const id of ['actual','A']) assert.deepEqual(sums(add(all,{...all.reports[id],entered})),was);
  const untimed=add(all,{...later,id:'zz',job:'zz',entered:clock('23:00'),at:undefined});
  let defaultGroups;
  assert.doesNotThrow(()=>{ defaultGroups = W.groups(untimed,'run'); },'Untimed watering beside others must not throw in groups');
  assert.deepEqual(defaultGroups.map(g=>g.id),[flow.job,later.job,'zz']);
  assert.equal(W.runSummary(defaultGroups).noTime,1);
  assert.deepEqual(W.groups(untimed,'run',{untimed:true}).map(g=>g.id),[flow.job,later.job,'zz']);
  const alone = add({}, {...later, id: 'solo', job: 'solo', entered: clock('23:00'), at: undefined});
  const aloneGroups = W.groups(alone, 'run');
  assert.equal(aloneGroups.length, 1);
  assert.equal(W.runSummary(aloneGroups).noTime, 1);
});
check('Skipped runs contribute no starts; zero metered, estimated and unknown stay distinct',()=>{
  const estimates={...sampleRun('rating','11:00',{}),rate:2};
  const unknown=sampleRun('unknown','12:00',{elapsed:4,planned:10,status:'Interrupted'});
  const r=W.runSummary(runs(skipped,later,estimates,unknown));
  assert.deepEqual([r.started,r.skipped,r.interrupted,r.minutes,r.metered,r.estimated,r.unknown],[3,1,1,24,0,20,1]);
  assert.throws(()=>sampleRun('bad','08:00',{status:'Skipped',elapsed:8}));
});
check('A disputed start withholds elapsed time and volume in both arrival orders',()=>{
  for (const [first,second] of [[skipped,flow],[flow,skipped]]) {
    const group=runs(first,{...second,entered:clock('11:00')})[0], r=W.runSummary([group]);
    assert.equal(W.water(group).gallons,null);
    assert.deepEqual([r.started,r.skipped,r.minutes,r.unknown,r.disputed,r.reviews.length],[0,0,0,1,1,1]);
  }
});
check('Compatible evidence can supply planned time and a meter after an earlier decision',()=>{
  const origin={...flow,meter:null};
  let b={...add({},origin),accepted:{[flow.job]:origin.id},review:{[origin.id]:'same'}};
  b=add(b,{...flow,id:'controller',planned:20,meter:15,entered:clock('10:00')});
  let g=W.groups(b,'run')[0];assert.equal(g.planned,20);assert.equal(W.water(g).gallons,15);assert.equal(g.unsettled.length,0);
  b=add(b,{...flow,id:'correction',meter:19,entered:clock('11:00')});
  g=W.groups(b,'run')[0];assert.ok(g.unsettled.length);assert.equal(W.water(g).gallons,null);
});
check('Two rated flows with no meter hold the water volume for review, without losing elapsed minutes',()=>{
  const original={...flow,meter:null,rate:1}, other={...original,id:'other',rate:3,entered:clock('11:00')};
  const g=runs(original,other)[0];
  assert.equal(W.water(g).gallons,null);assert.equal(W.runSummary([g]).minutes,8);assert.ok(g.unsettled.length);
  const sameScope={...original,id:'scope',beds:['south']};
  assert.ok(runs(original,sameScope)[0].unsettled.length);
  assert.equal(W.sameRunEvidence(original,sameScope),false);assert.equal(W.sameRunEvidence(original,other),false);
  assert.equal(W.sameRunEvidence({...original,beds:['a','b']},{...original,beds:['b','a']}),true);
  const withheld={...other,rate:null};
  for (const [first,second] of [[original,withheld],[withheld,original]]) {
    const held=runs(first,{...second,entered:clock('12:00')})[0];
    assert.equal(W.water(held).gallons,null);assert.ok(held.unsettled.length);
  }
  const metered=runs(original,{...other,meter:18})[0];assert.equal(W.water(metered).gallons,18);
});
const poundsEqual=(a,b)=>assert.ok(Math.abs(a-b)<1e-9, a+' vs '+b);
const supply=(kind,id,time,bags,loose,reference='')=>W.stockEntry(product,kind,{id,at:time,entered:time,bags,loose,reference});
const count=supply('count','count',clock('07:00'),3,21.3);
const received=supply('delivery','receipt',clock('09:10'),1,3,'Demo line 1');
check('Receiving bags and loose pounds preserves the physical pounds and cannot imply an opening count',()=>{
  const empty=add({},received), s=W.stock(empty,'p');
  assert.equal(s.received,28);assert.equal(s.balance,null);
  assert.equal(W.stock(W.put(empty,'products',{...product,bag:50}),'p').received,28);
  assert.equal(received.bagLb,25);assert.throws(()=>supply('count','empty',clock('09:00'),'',''));
  assert.throws(()=>supply('delivery','fraction',clock('09:00'),1.5,2));
  assert.equal(W.stock(add(empty,supply('count','zero',clock('10:01'),0,'')),'p').balance,0);
});
check('An absolute count resets the stock baseline and a backdated use only changes history before it',()=>{
  const b=add(add(base,count),a), before=W.stock(b,'p');
  poundsEqual(before.balance,93.9);assert.equal(before.rows.at(-1).kind,'refill');
  const old=mix(base,'past',clock('06:20'),'historical',{actual:{p:null}});
  const backfilled=add(b,{...old,entered:clock('12:30')});
  poundsEqual(W.stock(backfilled,'p').balance,93.9);assert.equal(W.stock(backfilled,'p').uncertain,false);
  assert.equal(W.stock({...backfilled,voids:{count:true}},'p').uncertain,true);
  poundsEqual(W.stock(add(b,received),'p').balance,121.9);
});
check('Delivery replay joins once; a disputed receipt prevents ordering until reviewed',()=>{
  const start=add(base,count), next={...received,id:'other',items:{p:{name:product.name,lb:31}}};
  for(const merged of [joined(start,add(start,next),add(start,received)),joined(start,add(start,received),add(start,next))]) {
    const inv=W.stock(merged,'p');assert.equal(inv.rows.filter(r=>r.kind==='delivery').length,1);
    assert.equal(inv.review,true);assert.equal(W.purchase(product,inv,200,10).bags,null);
    const resolved={...merged,accepted:{[received.job]:'other'},review:{receipt:'same',other:'same'}};
    poundsEqual(W.stock(resolved,'p').balance,127.3);assert.equal(W.stock(resolved,'p').review,false);
  }
  const fractional=add(add(add({},supply('count','fractional',clock('06:00'),0,0.3)),
    mix(base,'one',clock('08:00'),'one',{actual:{p:0.1}})),mix(base,'two',clock('10:00'),'two',{actual:{p:0.2}}));
  assert.equal(W.stock(fractional,'p').balance,0);
  const midnight=supply('delivery','cross','2027-03-11T00:01:00.000Z',1,3,'Demo line 1');
  assert.equal(midnight.job,received.job);assert.equal(W.groups(add(add({},received),midnight),'delivery').length,1);
});
check('Same-minute count conflicts and ambiguous movement order require reconciliation',()=>{
  const b=add(base,count), disagree=supply('count','different',clock('07:00'),3,8);
  assert.equal(W.stock(add(b,disagree),'p').review,true);
  const sameMinute={...received,at:'2027-03-10T07:00:45.000Z'};
  assert.equal(W.stock(add(b,sameMinute),'p').review,true);
  assert.equal(W.stock(add(add(b,sameMinute),supply('count','later',clock('12:30'),2,0)),'p').review,false);
  const c1=supply('count','first','2027-03-10T11:00:12.000Z',2,0);
  const c2=supply('count','last','2027-03-10T11:00:48.000Z',2,0);
  const middle=supply('delivery','middle','2027-03-10T11:00:33.000Z',0,5,'line');
  const around=add(add(add({},c1),c2),middle);
  assert.equal(W.stock(around,'p').review,true);
  assert.equal(W.stock({...around,accepted:{[c1.job]:'last'},review:{first:'same',last:'same'}},'p').review,false);
  const amendment={...received,id:'amend',at:clock('11:00')};
  const atEdge=add(add(add({},received),amendment),c1);
  assert.equal(W.stock(atEdge,'p').review,true);
});
check('Whole-bag purchases use reserve before subtracting usable stock, with exact boundaries',()=>{
  assert.equal(W.purchase(product,{balance:5},50,10).bags,2);
  assert.equal(W.purchase(product,{balance:55},50,10).bags,0);
  assert.equal(W.purchase(product,{balance:54.999999},50,10).bags,1);
  assert.equal(W.purchase(product,{balance:null},50,10).bags,null);
  assert.equal(W.purchase(product,{balance:-2},50,10).bags,null);
  assert.equal(W.purchase(product,{balance:50},30,10).bags,0);
  assert.equal(W.purchase(product,{balance:0},0.0001,0).bags,1);
  for(const input of [count,received]) assert.deepEqual(SH.check(JSON.parse(file(add({},input)))),{unknown:[],wrong:[]});
});
const injectedRow=(mode,treated,more={})=>({...sampleRun('fed','13:15',{elapsed:'',meter:200}),
  feed:W.injectedFeed(base,tank,mode,100,treated),...more});
check('Injected nutrients use the immutable stock concentration and treated gallons',()=>{
  const partial=injectedRow('part',100), all=injectedRow('whole'), g=runs(partial)[0];
  assert.ok(Math.abs(W.feedDelivery(g).totals.n-0.096)<1e-12);
  assert.ok(Math.abs(W.feedDelivery(runs(all)[0]).totals.n-0.192)<1e-12);
  const altered=W.put(add(base,partial),'products',{...product,n:88});
  assert.ok(Math.abs(W.feedDelivery(W.groups(altered,'run')[0]).totals.n-0.096)<1e-12);
  assert.equal(W.stock(altered,product.id).used,W.stock(base,product.id).used);
  assert.deepEqual(SH.check(JSON.parse(file(altered))),{unknown:[],wrong:[]});
});
check('Legacy runs, water-only runs, and missing volume have separate delivery states',()=>{
  const old=sampleRun('old','13:15',{meter:120});
  assert.equal(W.feedDelivery(runs(old)[0]),null);
  assert.equal(W.feedDelivery(runs({...old,feed:{mode:'plain'}})[0]).plain,true);
  const unknown=injectedRow('whole',null,{meter:null,elapsed:10,rate:null});
  assert.equal(W.feedDelivery(runs(unknown)[0]).gallons,null);
  assert.ok(Math.abs(W.feedDelivery(runs({...unknown,feed:{...unknown.feed,mode:'part',treated:100}})[0]).totals.n-0.096)<1e-12);
  assert.equal(W.feedDelivery(runs({...old,feed:W.injectedFeed(base,tank,'part',100,'')})[0]).gallons,null);
  assert.throws(()=>W.injectedFeed(base,tank,'whole',0));
});
check('Complementary time and gallon reports yield the same metered delivery in either order',()=>{
  const timed=injectedRow('whole',null,{id:'time',meter:null,elapsed:20,rate:2});
  const metered={...timed,id:'meter',meter:120,elapsed:null,rate:null,source:'Hunter flow report'};
  delete metered.feed;
  for(const [first,second] of [[timed,metered],[metered,timed]]) {
    const group=runs(first,{...second,entered:clock('14:00')})[0];
    assert.equal(group.unsettled.length,0);assert.equal(group.elapsed,20);
    assert.equal(W.water(group).gallons,120);assert.equal(W.feedDelivery(group).gallons,120);
    assert.equal(W.runSummary([group]).minutes,20);
  }
});
check('Two conflicting injector observations hold nutrients without losing measured water',()=>{
  const fed=injectedRow('whole'), plain={...fed,id:'off',feed:{mode:'plain'}};
  assert.equal(W.sameRunEvidence(fed,plain),false);
  const group=runs(fed,plain)[0];
  assert.equal(W.water(group).gallons,200);assert.equal(W.feedDelivery(group).held,true);
  assert.equal(W.runSummary([group]).reviews.length,1);
});
check('A lower subsequent meter reading puts partial fertilized gallons under review',()=>{
  const fed=injectedRow('part',100,{meter:null,elapsed:15,rate:10});
  const lower={...fed,id:'meter',meter:40,source:'Hunter flow report'};
  delete lower.feed;
  const group=runs(fed,lower)[0];
  assert.equal(W.water(group).gallons,40);assert.equal(W.feedDelivery(group).held,true);assert.equal(group.unsettled.length,1);
  const only=runs(injectedRow('whole'))[0];
  assert.equal(W.runSummary([only]).unknownMinutes,1);assert.equal(W.water(only).gallons,200);
});
check('Accepting a controller report for a watering keeps the injector evidence the grower recorded',()=>{
  const fed=injectedRow('whole'), controller={...fed,id:'controller',meter:180,source:'Controller record',entered:clock('14:00')};
  delete controller.feed;
  const both=add(add(base,fed),controller), open=W.groups(both,'run')[0];
  assert.equal(W.feedDelivery(open).held,true);
  const settled=W.groups({...both,accepted:{[open.id]:'controller'},review:{fed:'same',controller:'same'}},'run')[0];
  assert.equal(settled.chosen.id,'controller');assert.equal(W.water(settled).gallons,180);
  assert.ok(Math.abs((W.feedDelivery(settled)?.totals?.n ?? NaN)-0.1728)<1e-12);
  const plain={...fed,id:'plain',feed:{mode:'plain'},entered:clock('14:05')};
  const three=add(both,plain), unsure=W.groups({...three,accepted:{[open.id]:'controller'},review:{fed:'same',controller:'same',plain:'same'}},'run')[0];
  assert.equal(W.feedDelivery(unsure).held,true);
});
check('Tank mixes are the feed; logged waterings stand in only where they account for more, and the two are never added',()=>{
  const mixes=[{n:0.5,p:0.1,k:0.5},{n:0.5,p:0.1,k:0.5}], logged=[{n:0.3,p:0.06,k:0.3}];
  const both=W.injectorFeed(mixes,logged);
  assert.equal(both.basis,'tanks');assert.equal(both.counted.n,1);assert.equal(both.counted.count,2);
  assert.equal(W.injectorFeed(mixes,[]).counted.n,1);
  const more=W.injectorFeed([mixes[0]],[{n:0.4,p:0.08,k:0.4},{n:0.4,p:0.08,k:0.4}]);
  assert.equal(more.basis,'waterings');assert.equal(more.counted.n,0.8);
  assert.equal(W.injectorFeed([],logged).basis,'waterings');
  assert.equal(W.injectorFeed([],[]).basis,null);assert.equal(W.injectorFeed([],[]).counted,null);
  const partly=W.injectorFeed([mixes[0],{n:null,p:null,k:null}],[]);
  assert.equal(partly.counted.n,0.5);assert.equal(partly.counted.unknown,1);
  assert.equal(W.injectorFeed([{n:null,p:null,k:null}],[]).counted.n,null);
});
check('Each injector is counted by itself: one tank’s mixes and another tank’s logged waterings are both fed',()=>{
  const two=W.gardenFeed([{n:0.4,p:0.1,k:0.4,tank:'a'}],[{n:0.2,p:0.05,k:0.2,tank:'b'}]);
  assert.ok(Math.abs(two.counted.n-0.6)<1e-12);assert.equal(two.mixes,1);assert.equal(two.waterings,1);assert.equal(two.rows.length,2);
  const one=W.gardenFeed([{n:0.4,p:0.1,k:0.4,tank:'a'}],[{n:0.2,p:0.05,k:0.2,tank:'a'}]);
  assert.equal(one.counted.n,0.4);assert.equal(one.mixes,1);assert.equal(one.waterings,0);
  const holes=W.gardenFeed([{n:null,p:null,k:null,tank:'a'},{n:0.1,p:0,k:0,tank:'b'}],[{n:0.3,p:0,k:0,tank:'a'},{n:null,p:null,k:null,tank:'a'}]);
  assert.ok(Math.abs(holes.counted.n-0.4)<1e-12);assert.equal(holes.unknownMixes,1);assert.equal(holes.unknownWaterings,1);
  assert.equal(W.gardenFeed([],[]).counted,null);
  const label=W.gardenFeed([{n:0.4,p:0.1,k:0.2,tank:'a'},{n:0.3,p:null,k:null,tank:'b'}],[]);
  assert.ok(Math.abs(label.counted.n-0.7)<1e-12);assert.equal(label.counted.p,null);assert.equal(label.counted.k,null);
  const untagged=W.gardenFeed([{n:0.4,p:0.1,k:0.4,tank:'a'}],[{n:0.4,p:0.1,k:0.4}]);
  assert.equal(untagged.counted.n,0.4);assert.equal(untagged.rows.length,1);
});
check('Target nitrogen ppm scales with ratio and volume and returns to the same ppm from the actual mix',()=>{
  for(const ratio of [50,100,200]) for(const gallons of [5,20,50]) {
    const lb=W.stockWeight(100,17,gallons,ratio);
    const b=W.put(base,'recipes',{id:'target',name:'Mix',gallons,items:{p:lb}});
    assert.ok(Math.abs(W.recipeConcentration({...b,products:{p:{...product,n:17}}},'target',ratio).n-100)<1e-9);
  }
  assert.throws(()=>W.stockWeight(100,0,5,100)); assert.throws(()=>W.stockWeight('',17,5,100));
});
check('Two devices keep each garden setting whole and preserve settings for independent gardens',()=>{
  const initial={tankId:'first',since:clock('10:00')}, off={tankId:'',since:clock('12:00')}, other={tankId:'next',since:clock('11:00')};
  const b={...base,constantFeed:{g:initial}}, m=joined(b,{...b,constantFeed:{g:off,a:initial}},{...b,constantFeed:{g:other,b:other}});
  assert.ok([off,other].some(v=>JSON.stringify(v)===JSON.stringify(m.constantFeed.g)));
  assert.deepEqual(m.constantFeed.a,initial);assert.deepEqual(m.constantFeed.b,other);
  assert.deepEqual(SH.check({...pa,lrfNext:{waterFeed:m}}),{unknown:[],wrong:[]});
});
check('Mixing needs no bag size; loose stock still counts and missing pack sizes never round an order',()=>{
  const p=W.product('p',{name:'Sample',n:10}), input={at:clock('10:00'),bags:0,loose:12};
  assert.equal(p.bag,null);assert.equal(W.stockEntry(p,'count',input).items.p.lb,12);
  assert.throws(()=>W.stockEntry(p,'count',{...input,bags:1}));assert.equal(W.purchase(p,{balance:10},30,0).bags,null);
  assert.equal(W.purchase(p,{balance:30},30,0).bags,0);
});
check('Lab baselines mark pre-season Baseline, July 2.6 In range, >12 months Check due, remember sample areas, and fit shape',()=>{
  const plan={
    settings:{year:2027,frostLast:'05-08',frostFirst:'10-18'},
    gardens:[{id:'g-house-a',name:'House A'},{id:'g-house-b',name:'House B'}],
    beds:[{id:'b-a1',gardenId:'g-house-a'},{id:'b-a2',gardenId:'g-house-a'},{id:'b-b1',gardenId:'g-house-b'}],
    plantings:[{id:'p-a1',bedId:'b-a1',date:'2027-04-03'},{id:'p-b1',bedId:'b-b1',date:'2027-04-03'}],
  };
  assert.equal(W.addLabMonths('2024-02-29',12),'2025-02-28');
  assert.equal(W.isLabOverdue('2026-03-15','2027-03-15'),false);
  assert.equal(W.isLabOverdue('2026-03-15','2027-03-16'),true);
  assert.throws(()=>L.save({}, 'bad-date', {kind:'soil',sampleName:'House A',date:'2027-02-30',gardenId:'g-house-a',readings:[{analyte:'Soluble salts',value:'1.1',unit:'mmhos/cm',method:''}]}, plan));
  assert.throws(()=>L.save({}, 'bad-empty', {kind:'soil',sampleName:'House A',date:'2027-03-10',gardenId:'g-house-a',readings:[]}, plan));
  let b1=L.save({}, 'lab-mar', {
    kind:'soil',gardenId:'g-house-a',bedIds:['b-a1'],sampleName:'Tunnel A East',reportId:'L-101',date:'2027-03-10',baseline:true,
    readings:[
      {analyte:'Soluble salts',value:'1.1',unit:'mmhos/cm',method:'SME'},
      {analyte:'Nitrate-N',value:'8',unit:'ppm',method:'SME'},
      {analyte:'Ammonium-N',value:'2',unit:'ppm',method:'SME'},
      {analyte:'pH',value:'6.4',unit:'',method:'1:1'},
      {analyte:'Organic matter',value:'5.2',unit:'%',method:''},
    ],
  }, plan);
  const marStatus=W.labReportStatus(L.all(b1)[0],plan,{asOf:'2027-07-20'});
  assert.equal(marStatus.status,'Baseline');
  assert.equal(marStatus.preSeason,true);
  assert.equal(marStatus.dueOn,'2028-03-10');
  const rem=L.rememberedArea(b1,'  tunnel a   east ');
  assert.equal(rem.gardenId,'g-house-a');
  assert.deepEqual(rem.bedIds,['b-a1']);
  // Second report omitting gardenId automatically uses the remembered house and beds for the same sample name
  let b2;
  assert.doesNotThrow(()=>{b2=L.save(b1,'lab-jul',{kind:'soil',sampleName:'tunnel a east',reportId:'L-204',date:'2027-07-10',baseline:false,readings:[{analyte:'Soluble salts',value:'2.6',unit:'mmhos/cm',method:'SME'},{analyte:'Nitrate-N',value:'140',unit:'ppm',method:'SME'}]},plan);},'Second report must recall remembered area');
  const julRow=L.all(b2).find(r=>r.id==='lab-jul');
  assert.equal(julRow.gardenId,'g-house-a');
  assert.deepEqual(julRow.bedIds,['b-a1']);
  const julStatus=W.labReportStatus(julRow,plan,{asOf:'2027-07-20'});
  assert.equal(julStatus.status,'In range');
  assert.equal(W.labReportStatus({...julRow,readings:[{analyte:'Soluble salts',value:'1.8',unit:'mmhos/cm',method:'SME'}]},plan,{asOf:'2027-07-20'}).status,'Below target');
  assert.equal(W.labReportStatus({...julRow,readings:[{analyte:'Soluble salts',value:'4.3',unit:'mmhos/cm',method:'SME'}]},plan,{asOf:'2027-07-20'}).status,'Above target');
  let b3=L.save(b2, 'lab-old', {kind:'soil',gardenId:'g-house-b',sampleName:'House B soil',reportId:'L-010',date:'2026-03-10',baseline:true,readings:[{analyte:'Soluble salts',value:'2.6',unit:'mmhos/cm',method:'SME'},{analyte:'Nitrate-N',value:'130',unit:'ppm',method:'SME'}]}, plan);
  const oldRow=L.all(b3).find(r=>r.id==='lab-old');
  assert.equal(W.labReportStatus(oldRow,plan,{asOf:'2027-07-20'}).status,'Check due');
  // Non-soil tests (tissue, water) must never appear in soil baselines or alter soil figures
  const bWithNonSoil=L.save(b3,'lab-tissue',{kind:'tissue',gardenId:'g-house-a',sampleName:'House A leaf',date:'2027-07-15',baseline:false,readings:[{analyte:'Soluble salts',value:'6.5',unit:'mmhos/cm',method:'Leaf'}]},plan);
  const sumA=W.houseLabSummary(bWithNonSoil,'g-house-a',plan,{asOf:'2027-07-20'});
  assert.equal(sumA.reports.length,2,'Non-soil tests must be excluded from houseLabSummary');
  assert.equal(sumA.baseline.id,'lab-mar');
  assert.equal(sumA.inSeason.id,'lab-jul');
  assert.equal(sumA.status,'In range');
  assert.equal(sumA.checkDue,false);
  // #636 expected example: April 8 House A soil report (pH 7.2, salts 1.4 mmhos/cm, potassium 210 ppm) -> due April 8, 2028, house salts read 1.4
  const bApr8=L.save({},'lab-apr8',{
    kind:'soil',gardenId:'g-house-a',sampleName:'House A',lab:'UMass',reportId:'L-408',date:'2027-04-08',baseline:true,
    readings:[
      {analyte:'pH',value:'7.2',unit:'',method:'1:1'},
      {analyte:'Soluble salts',value:'1.4',unit:'mmhos/cm',method:'SME'},
      {analyte:'Potassium',value:'210',unit:'ppm',method:'Modified Morgan'},
    ],
  },plan);
  const sumApr8=W.houseLabSummary(bApr8,'g-house-a',plan,{asOf:'2027-05-01'});
  assert.equal(sumApr8.dueOn,'2028-04-08');
  assert.equal(sumApr8.latest.solubleSalts,1.4);
  assert.equal(sumApr8.latest.ph,7.2);
  const bRemoved=L.remove(b3,'lab-jul');
  assert.equal(Array.isArray(bRemoved.labTests),true);
  assert.equal(L.all(bRemoved).length,2);
  assert.equal(L.rememberedArea(bRemoved,'Tunnel A East').gardenId,'g-house-a');
  // Unreadable dates imported by join or file never crash status or house summaries
  assert.equal(W.isLabOverdue('2027-02-30','2028-07-20'),false);
  let badDateStatus;
  assert.doesNotThrow(()=>{badDateStatus=W.labReportStatus({id:'bad-d',gardenId:'g-house-a',bedIds:[],date:'2027-02-30',solubleSalts:1.1},plan,{asOf:'2027-07-20'});},'Unreadable lab date must not throw');
  assert.equal(badDateStatus.status,'Check date');
  assert.equal(badDateStatus.dueOn,null);
  assert.equal(badDateStatus.overdue,false);
  const badOnlySum=W.houseLabSummary({labReports:[{id:'bad-d',gardenId:'g-house-b',bedIds:[],date:'2027-02-30',solubleSalts:2.5}]},'g-house-b',plan,{asOf:'2027-07-20'});
  assert.equal(badOnlySum.status,'Check date');
  assert.equal(badOnlySum.dueOn,null);
  assert.equal(badOnlySum.checkDue,false);
  assert.equal(badOnlySum.inSeason,null);
  const mixedBadSum=W.houseLabSummary({labTests:[julRow],labReports:[{id:'bad-d2',gardenId:'g-house-a',bedIds:[],date:'2027-02-30',solubleSalts:2.5}]},'g-house-a',plan,{asOf:'2027-07-20'});
  assert.equal(mixedBadSum.latest.id,'lab-jul');
  assert.equal(mixedBadSum.status,'In range');
  assert.equal(mixedBadSum.reports[1].status,'Check date');
  assert.deepEqual(SH.check({...pa,lrfNext:{waterFeed:b3}}),{unknown:[],wrong:[]});
  assert.deepEqual(SH.check(JSON.parse(file(b3))),{unknown:[],wrong:[]});
});
check('Fertility targets default cleanly, judge checks in mS/cm, never judge from probe alone, integrate #313 lab baselines, re-judge on target edits, and fit shape',()=>{
  const plan={
    settings:{year:2027,frostLast:'05-08',frostFirst:'10-18',timeZone:'America/New_York'},
    gardens:[
      {id:'g-house-a',name:'House A',type:'greenhouse'},
      {id:'g-house-b',name:'House B',type:'greenhouse'},
      {id:'g-crate',name:'Crate Yard',type:'field'},
    ],
    beds:[
      {id:'ha-1',gardenId:'g-house-a',bed:'1',type:'IG'},
      {id:'hb-1',gardenId:'g-house-b',bed:'1',type:'IG'},
      {id:'hb-2',gardenId:'g-house-b',bed:'2',type:'IG'},
      {id:'hb-3',gardenId:'g-house-b',bed:'3',type:'IG'},
      {id:'cr-1',gardenId:'g-crate',bed:'Flower Crates',type:'CT'},
    ],
    crops:[
      {id:'c_snack_cuc',name:'Cucumber (Snack)',family:'Cucurbit'},
      {id:'c_bush_tom',name:'Tomato (Bush)',family:'Solanaceae'},
      {id:'c_peppermint',name:'Peppermint',family:'Lamiaceae'},
      {id:'c_pepper_cress',name:'Pepper cress',family:'Brassica'},
      {id:'c_tomatillo',name:'Tomatillo',family:'Solanaceae'},
    ],
    plantings:[
      {id:'p-tom',bedId:'ha-1',cropId:'tomato',date:'2027-04-10'},
      {id:'p-pep',bedId:'hb-2',cropId:'pepper',date:'2027-04-03'},
      {id:'p-cuc',bedId:'hb-1',cropId:'cucumber',date:'2027-04-03'},
      {id:'p-cuc-snack',bedId:'hb-1',cropId:'c_snack_cuc',date:'2027-05-01'},
      {id:'p-basil',bedId:'hb-3',cropId:'basil',date:'2027-04-10'},
      {id:'p-snap',bedId:'cr-1',cropId:'snapdragon',date:'2027-04-12'},
      {id:'p-statice',bedId:'cr-1',cropId:'statice',date:'2027-04-12'},
      {id:'p-mint',bedId:'hb-3',cropId:'c_peppermint',date:'2027-04-15'},
      {id:'p-cress',bedId:'hb-3',cropId:'c_pepper_cress',date:'2027-04-15'},
      {id:'p-tomatillo',bedId:'ha-1',cropId:'c_tomatillo',date:'2027-04-15'},
    ],
  };
  const defaults=W.cropTargetsList({});
  assert.equal(defaults.length,5);
  assert.equal(W.cropTargetFor({},plan.plantings[0],plan).id,'tomato_in_ground');
  assert.equal(W.cropTargetFor({},plan.plantings[1],plan).judgedBy,'drain');
  assert.equal(W.cropTargetFor({},plan.plantings[3],plan).id,'cucumber_grow_bags');
  assert.equal(W.cropTargetFor({},plan.plantings[5],plan).id,'flowers_medium_containers');
  assert.equal(W.cropTargetFor({},plan.plantings[6],plan).id,'flowers_light_containers');
  assert.equal(W.cropTargetFor({},plan.plantings[4],plan),null);
  assert.equal(W.plantingFertility({},plan.plantings[4],plan,{asOf:'2027-06-01'}).status,'No target');
  assert.equal(W.plantingFertility({},plan.plantings[7],plan,{asOf:'2027-06-01'}).status,'No target');
  assert.equal(W.plantingFertility({},plan.plantings[8],plan,{asOf:'2027-06-01'}).status,'No target');
  assert.equal(W.plantingFertility({},plan.plantings[9],plan,{asOf:'2027-06-01'}).status,'No target');
  assert.equal(W.plantingFertility({},plan.plantings[1],plan,{asOf:'2027-06-01'}).status,'Check due');
  // Probe readings with 0, 1, or 2 matched checks never produce a verdict or judge the crop
  let probeBook={
    soil:{
      r1:{id:'ec-1',gardenId:'g-house-b',gateway:'Main GW',channel:'soil_moisture_ec_ch2',kind:'ec',value:4.9,unit:'mS/cm',at:'2027-05-01T14:00:00Z'},
      r2:{id:'ec-2',gardenId:'g-house-b',gateway:'Main GW',channel:'soil_moisture_ec_ch2',kind:'ec',value:4.8,unit:'mS/cm',at:'2027-05-05T14:00:00Z'},
      r3:{id:'ec-3',gardenId:'g-house-b',gateway:'Main GW',channel:'soil_moisture_ec_ch2',kind:'ec',value:4.7,unit:'mS/cm',at:'2027-05-08T14:00:00Z'},
    },
    probePlacements:{
      plb1:{id:'plb1',gateway:'Main GW',channel:'soil_moisture_ec_ch2',gardenId:'g-house-b',bedId:'hb-1',startAt:'2027-04-20T00:00:00Z',endAt:null},
    },
  };
  probeBook=W.saveFertilityCheck(probeBook,{id:'chk-pour-1',plantingId:'p-cuc',date:'2027-05-01',method:'pour',ec:2.4},plan);
  probeBook=W.saveFertilityCheck(probeBook,{id:'chk-pour-2',plantingId:'p-cuc',date:'2027-05-05',method:'pour',ec:2.5},plan);
  const twoMatched=W.plantingFertility(probeBook,plan.plantings[2],plan,{asOf:'2027-06-01'});
  assert.equal(twoMatched.probe.matchedCount,2);
  assert.equal(twoMatched.probe.faint,true);
  assert.equal(twoMatched.probe.verdict,null);
  assert.equal(twoMatched.status,'Check due');
  const b3Cal=W.saveFertilityCheck(probeBook,{id:'chk-pour-3',plantingId:'p-cuc',date:'2027-05-08',method:'pour',ec:2.3},plan);
  const threeMatched=W.plantingFertility(b3Cal,plan.plantings[2],plan,{asOf:'2027-06-01'});
  assert.equal(threeMatched.probe.matchedCount,3);
  assert.equal(threeMatched.probe.faint,false);
  assert.equal(threeMatched.probe.verdict,null);
  assert.equal(threeMatched.status,'Check due');
  // Grower checks in mS/cm judge crops directly
  let bCheck=W.saveFertilityCheck(b3Cal,{id:'fc-pep',plantingId:'p-pep',date:'2027-05-12',method:'drain',ec:3.7,note:'Afternoon drain'},plan);
  bCheck=W.saveFertilityCheck(bCheck,{id:'fc-cuc',plantingId:'p-cuc',date:'2027-05-12',method:'drain',ec:3.3},plan);
  bCheck=W.saveFertilityCheck(bCheck,{id:'fc-cuc-snack',plantingId:'p-cuc-snack',date:'2027-05-12',method:'drain',ec:3.3},plan);
  bCheck=W.saveFertilityCheck(bCheck,{id:'fc-snap',plantingId:'p-snap',date:'2027-05-12',method:'pour',ec:1.6},plan);
  assert.equal(W.plantingFertility(bCheck,plan.plantings[1],plan,{asOf:'2027-06-01'}).status,'In range');
  assert.equal(W.plantingFertility(bCheck,plan.plantings[2],plan,{asOf:'2027-06-01'}).status,'Above target');
  assert.equal(W.plantingFertility(bCheck,plan.plantings[5],plan,{asOf:'2027-06-01'}).status,'Below target');
  // #313 pre-season lab baseline reads Baseline on House A tomatoes, then in-season lab reads In range; non-soil test is ignored
  bCheck=L.save(bCheck,'lab-tom-spring',{kind:'soil',gardenId:'g-house-a',sampleName:'House A soil',date:'2027-03-15',baseline:true,readings:[{analyte:'Soluble salts',value:'1.8',unit:'mmhos/cm',method:'SME'}]},plan);
  const bCheckTissue=L.save(bCheck,'lab-tom-tissue',{kind:'tissue',gardenId:'g-house-a',sampleName:'House A leaf',date:'2027-05-15',baseline:false,readings:[{analyte:'Soluble salts',value:'6.0',unit:'mmhos/cm',method:''}]},plan);
  assert.equal(W.plantingFertility(bCheckTissue,plan.plantings[0],plan,{asOf:'2027-06-01'}).status,'Baseline','Non-soil tests must not judge plantingFertility');
  const bTomInSeason=L.save(bCheck,'lab-tom-jul',{kind:'soil',gardenId:'g-house-a',sampleName:'House A soil',date:'2027-07-05',baseline:false,readings:[{analyte:'Soluble salts',value:'2.8',unit:'mmhos/cm',method:'SME'}]},plan);
  assert.equal(W.plantingFertility(bTomInSeason,plan.plantings[0],plan,{asOf:'2027-07-20'}).status,'In range');
  assert.equal(W.plantingFertility(bTomInSeason,plan.plantings[0],plan,{asOf:'2028-07-20'}).status,'Check due');
  // Changing cucumber target re-judges every planting of that crop
  const bWidened=W.saveCropTarget(bTomInSeason,'cucumber_grow_bags',{feedMin:2.0,feedMax:2.5,rootMin:2.0,rootMax:3.6,judgedBy:'drain'});
  assert.equal(W.plantingFertility(bWidened,plan.plantings[2],plan,{asOf:'2027-06-01'}).status,'In range');
  assert.equal(W.plantingFertility(bWidened,plan.plantings[3],plan,{asOf:'2027-06-01'}).status,'In range');
  const bReset=W.resetCropTarget(bWidened,'cucumber_grow_bags');
  assert.equal(W.plantingFertility(bReset,plan.plantings[2],plan,{asOf:'2027-06-01'}).status,'Above target');
  assert.throws(()=>W.saveCropTarget({},'bad_rev',{label:'Bad',judgedBy:'drain',rootMin:4.0,rootMax:2.0}));
  assert.throws(()=>W.saveFertilityCheck({}, {id:'bad-c',plantingId:'p-pep',date:'2027-02-30',method:'drain',ec:3.5}, plan));
  const fullShapePlan={...plan,seedInventory:{lots:[],adjustments:[]},cropTargets:undefined};
  delete fullShapePlan.cropTargets;
  const fullWf={...bWidened};
  assert.deepEqual(SH.check({gardens:plan.gardens,beds:plan.beds,plantings:plan.plantings,crops:plan.crops,lrfNext:{waterFeed:fullWf}}),{unknown:[],wrong:[]});
  assert.deepEqual(SH.check(JSON.parse(JSON.stringify({gardens:plan.gardens,beds:plan.beds,plantings:plan.plantings,crops:plan.crops,lrfNextKeep:{v:1,keep:{waterFeed:fullWf}}}))),{unknown:[],wrong:[]});
});
check('#406: unplanted and failed plantings do not trigger Check due, lab nitrate is checked alongside soluble salts, and grow-bag vs in-ground targets respect bed and garden type',()=>{
  const plan={
    settings:{year:2027,frostLast:'05-08',frostFirst:'10-18',timeZone:'America/New_York'},
    gardens:[
      {id:'g-house',name:'House A',type:'greenhouse'},
      {id:'g-field',name:'North Field',type:'field'},
    ],
    beds:[
      {id:'h-1',gardenId:'g-house',bed:'1',type:'IG'},
      {id:'f-1',gardenId:'g-field',bed:'1',type:'IG'},
      {id:'c-1',gardenId:'g-field',bed:'Crates',type:'CT'},
    ],
    crops:[
      {id:'c_snack_cuc',name:'Cucumber (Snack)',family:'Cucurbit'},
    ],
    plantings:[
      {id:'p-tom-house',bedId:'h-1',cropId:'tomato',date:'2027-04-10'},
      {id:'p-tom-failed',bedId:'h-1',cropId:'tomato',date:'2027-04-10',failed:{on:'2027-05-01'}},
      {id:'p-tom-ct',bedId:'c-1',cropId:'tomato',date:'2027-04-10'},
      {id:'p-pep-field',bedId:'f-1',cropId:'pepper',date:'2027-05-15'},
      {id:'p-cuc-field',bedId:'f-1',cropId:'c_snack_cuc',date:'2027-05-15'},
      {id:'p-pep-ct',bedId:'c-1',cropId:'pepper',date:'2027-05-15'},
    ],
  };
  // Before planting date: Not planted (unless a pre-season lab baseline exists)
  assert.equal(W.plantingFertility({},plan.plantings[0],plan,{asOf:'2026-12-13'}).status,'Not planted');
  const withBase=L.save({},'lab-pre',{kind:'soil',gardenId:'g-house',sampleName:'House A',date:'2027-03-10',baseline:true,readings:[{analyte:'Soluble salts',value:'1.2',unit:'mmhos/cm',method:'SME'}]},plan);
  assert.equal(W.plantingFertility(withBase,plan.plantings[0],plan,{asOf:'2027-03-20'}).status,'Baseline');
  // Once planted with no checks: Check due
  assert.equal(W.plantingFertility({},plan.plantings[0],plan,{asOf:'2027-06-01'}).status,'Check due');
  // Failed planting: Ended (never Check due)
  assert.equal(W.plantingFertility({},plan.plantings[1],plan,{asOf:'2027-06-01'}).status,'Ended');
  // Grow-bag vs in-ground bed/garden matching
  assert.equal(W.cropTargetFor({},plan.plantings[2],plan),null);
  assert.equal(W.cropTargetFor({},plan.plantings[3],plan),null);
  assert.equal(W.cropTargetFor({},plan.plantings[4],plan),null);
  assert.equal(W.cropTargetFor({},plan.plantings[5],plan).id,'pepper_grow_bags');
  // Lab report evaluates nitrate even when soluble salts are in range
  const midLab={id:'lab-mid',gardenId:'g-house',bedIds:['h-1'],date:'2027-07-10',solubleSalts:2.6,nitrate:45};
  assert.equal(W.labReportStatus(midLab,plan,{asOf:'2027-07-20'}).status,'Below target');
  assert.equal(W.labReportStatus({...midLab,nitrate:260},plan,{asOf:'2027-07-20'}).status,'Above target');
  assert.equal(W.labReportStatus({...midLab,nitrate:150},plan,{asOf:'2027-07-20'}).status,'In range');
});
check('#535: labReportStatus and plantingFertility judge default day by farm timezone instead of UTC', () => {
  const realDate = Date;
  function withClock(iso, fn) {
    const ms = realDate.parse(iso);
    class FakeDate extends realDate {
      constructor(...a) {
        super(...(a.length ? a : [ms]));
      }
      static now() {
        return ms;
      }
    }
    global.Date = FakeDate;
    try {
      return fn();
    } finally {
      global.Date = realDate;
    }
  }
  const nyPlan = {
    settings: { year: 2026, frostLast: '05-08', frostFirst: '10-18', timeZone: 'America/New_York' },
    gardens: [{ id: 'g-house', name: 'House A', type: 'greenhouse' }],
    beds: [{ id: 'b-1', gardenId: 'g-house', bed: '1', type: 'IG' }],
    plantings: [
      { id: 'p-tom', bedId: 'b-1', cropId: 'tomato', date: '2026-04-10' },
      { id: 'p-dec17', bedId: 'b-1', cropId: 'tomato', date: '2026-12-17' },
      { id: 'p-pep', bedId: 'b-1', cropId: 'pepper', date: '2026-04-10' },
    ],
  };
  const noTzPlan = { ...nyPlan, settings: { year: 2026, frostLast: '05-08', frostFirst: '10-18' } };
  const laPlan = { ...nyPlan, settings: { ...nyPlan.settings, timeZone: 'America/Los_Angeles' } };
  const dec16Lab = { id: 'lab-dec16', gardenId: 'g-house', bedIds: ['b-1'], date: '2025-12-16', solubleSalts: 2.5 };
  const labBook = { labReports: [dec16Lab] };
  const handLabBook = {
    fertilityChecks: [{ id: 'hand-dec16', plantingId: 'p-tom', cropId: 'tomato', bedId: 'b-1', gardenId: 'g-house', date: '2025-12-16', method: 'lab', ec: 2.5, baseline: false, note: '' }],
  };
  const staleDrainBook = {
    fertilityChecks: [{ id: 'drain-dec9', plantingId: 'p-pep', cropId: 'pepper', bedId: 'b-1', gardenId: 'g-house', date: '2026-12-09', method: 'drain', ec: 3.7, baseline: false, note: '' }],
  };
  // Dec 16 at 8:00 PM EST = 2026-12-17T01:00:00Z (UTC is already Dec 17, farm day is still Dec 16)
  withClock('2026-12-17T01:00:00.000Z', () => {
    const nyStatus = W.labReportStatus(dec16Lab, nyPlan);
    assert.equal(nyStatus.overdue, false, 'Dec 16 8pm ET lab test must not be overdue');
    assert.equal(nyStatus.status, 'In range');
    assert.equal(W.labReportStatus(dec16Lab, noTzPlan).overdue, false);
    assert.equal(W.houseLabSummary(labBook, 'g-house', nyPlan).checkDue, false);
    assert.equal(W.plantingFertility(handLabBook, nyPlan.plantings[0], nyPlan).status, 'In range', 'Dec 16 8pm ET plantingFertility hand lab check must not be overdue');
    assert.equal(W.plantingFertility(labBook, nyPlan.plantings[0], nyPlan).status, 'In range');
    assert.equal(W.plantingFertility({}, nyPlan.plantings[1], nyPlan).status, 'Not planted', 'Dec 16 8pm ET plantingFertility Dec 17 planting must read Not planted');
    assert.equal(W.plantingFertility(staleDrainBook, nyPlan.plantings[2], nyPlan, { staleDays: 7 }).status, 'In range');
  });
  // Dec 17 at 12:05 AM EST = 2026-12-17T05:05:00Z (now Dec 17 in America/New_York -> overdue)
  withClock('2026-12-17T05:05:00.000Z', () => {
    const nextDay = W.labReportStatus(dec16Lab, nyPlan);
    assert.equal(nextDay.overdue, true, 'Dec 17 12:05am ET lab test must be overdue');
    assert.equal(nextDay.status, 'Check due');
    assert.equal(W.houseLabSummary(labBook, 'g-house', nyPlan).checkDue, true);
    assert.equal(W.plantingFertility(labBook, nyPlan.plantings[0], nyPlan).status, 'Check due');
    assert.equal(W.plantingFertility(handLabBook, nyPlan.plantings[0], nyPlan).status, 'Check due');
    assert.equal(W.plantingFertility({}, nyPlan.plantings[1], nyPlan).status, 'Check due');
    assert.equal(W.plantingFertility(staleDrainBook, nyPlan.plantings[2], nyPlan, { staleDays: 7 }).status, 'Check due');
  });
  // Dec 16 at 10:00 PM PST = 2026-12-17T06:00:00Z (Dec 17 in NY/UTC, still Dec 16 in America/Los_Angeles)
  withClock('2026-12-17T06:00:00.000Z', () => {
    const laStatus = W.labReportStatus(dec16Lab, laPlan);
    assert.equal(laStatus.overdue, false, 'Dec 16 10pm PT lab test must respect plan timeZone');
    assert.equal(W.plantingFertility(handLabBook, laPlan.plantings[0], laPlan).status, 'In range');
  });
});
check('#535: untimed station waterings and missing report IDs at the same instant never stop groups or farmWeek', () => {
  const E = require('../js/engine.js');
  const L = require('../js/library.js');
  const FW = require('../js/farmweek.js');
  assert.equal(W.hasTime('2027-05-04T10:00:00.000Z'), true);
  assert.equal(W.hasTime('2027-05-04T10:00'), true);
  for (const bad of [undefined, null, '', 'noon', '2027-02-30T10:00:00.000Z', 123]) {
    assert.equal(W.hasTime(bad), false, 'Bad time must fail hasTime: ' + String(bad));
  }
  // Station runs with missing or empty at never throw or falsely collide as overlapping runs
  const st1 = { ...flow, id: 'st-no-at-1', job: 'st-job-1', controller: 'Main', station: 1, at: undefined };
  const st2 = { ...flow, id: 'st-no-at-2', job: 'st-job-2', controller: 'Main', station: 1, at: '' };
  const st3 = { ...flow, id: 'st-no-at-3', job: 'st-job-3', controller: 'Main', station: 1, at: '' };
  let stationGroups;
  assert.doesNotThrow(() => { stationGroups = W.groups({ reports: { r1: flow, st1, st2, st3 } }, 'run'); }, 'Untimed station waterings must not throw in groups');
  assert.equal(stationGroups.length, 4);
  assert.equal(stationGroups.filter(g => g.workConflict).length, 0, 'Empty-time station runs must not collide');
  assert.equal(W.runSummary(stationGroups).noTime, 3);
  // Two waterings written at the same instant, one with no id, never stop groups or farmWeek
  const sameEntered = { ...flow, id: undefined, job: 'no-id-job', entered: flow.entered, at: later.at };
  let sameInstantGroups;
  assert.doesNotThrow(() => { sameInstantGroups = W.groups({ reports: { r1: flow, r2: sameEntered } }, 'run'); }, 'Same-instant waterings with missing id must not throw in groups');
  assert.equal(sameInstantGroups.length, 2);
  // Same job, same entered instant: report with a real id stays chosen ahead of one without id
  const sameJobMissingId = { ...flow, id: undefined, elapsed: 99 };
  const mergedJob = W.groups({ reports: { bad: sameJobMissingId, good: flow } }, 'run');
  assert.equal(mergedJob.length, 1);
  assert.equal(mergedJob[0].chosen.id, flow.id, 'Real report id must stay chosen ahead of missing id');
  // Two waterings at the exact same at and entered, one missing id, never stop groups
  const sameAtMissingId = { ...flow, id: undefined, job: 'same-at-no-id' };
  let sameAtGroups;
  assert.doesNotThrow(() => { sameAtGroups = W.groups({ reports: { a: flow, b: sameAtMissingId } }, 'run'); }, 'Same-at waterings with missing id must not throw in groups');
  assert.equal(sameAtGroups.length, 2);
  // Controller run equidistant from two typed waterings, one missing id
  const hwRun = { ...flow, id: 'hw:1:1:1:1', job: 'hw:1:1:1:1', source: 'Controller' };
  let hwGroups;
  assert.doesNotThrow(() => { hwGroups = W.groups({ reports: { a: flow, b: sameAtMissingId, c: hwRun } }, 'run'); }, 'Controller join with missing-id watering must not throw');
  assert.equal(hwGroups.length, 2);
  // farmWeek also succeeds when two waterings share the same entered instant and one has no id
  const minPlan = {
    settings: { year: 2027, frostLast: '05-08', frostFirst: '10-18', timeZone: 'America/New_York' },
    gardens: [{ id: 'g-ha', name: 'House A', type: 'greenhouse', measuredSize: { v: 1, widthFt: 30, lengthFt: 100 } }],
    beds: [{ id: 'b-ha1', gardenId: 'g-ha', bed: '1', type: 'IG', w: 3, l: 80 }],
    plantings: [{ id: 'p-ha1', bedId: 'b-ha1', cropId: 'tomato', date: '2027-04-10', w: 3, l: 80 }],
    lrfNext: {
      waterFeed: {
        zones: { z1: { id: 'z1', gardenId: 'g-ha', name: 'House A drip', beds: ['b-ha1'], rate: 2 } },
        reports: {
          r1: { id: 'r1', job: 'j1', kind: 'run', gardenId: 'g-ha', zoneId: 'z1', beds: ['b-ha1'], label: 'House A drip', at: '2027-05-04T12:00:00.000Z', entered: '2027-05-04T12:00:00.000Z', status: 'Completed', elapsed: 15, meter: 30, rate: 2, source: 'Observation' },
          r2: { id: undefined, job: 'j2', kind: 'run', gardenId: 'g-ha', zoneId: 'z1', beds: ['b-ha1'], label: 'House A drip', at: '2027-05-05T12:00:00.000Z', entered: '2027-05-04T12:00:00.000Z', status: 'Completed', elapsed: 10, meter: 20, rate: 2, source: 'Observation' },
        },
      },
    },
  };
  const eng = E.create(minPlan, L);
  let weekOut;
  assert.doesNotThrow(() => { weekOut = FW.farmWeek(eng, '2027-05-12'); }, 'farmWeek must not throw when two waterings share entered and one has no id');
  assert.equal(weekOut.valves['g-ha'][0].lastWeek.runs, 2);
});
check('zone longest run (maxMinutes) and bag maxRuns validate, store, read legacy backups unset, and compute daily hard max (#800)', () => {
  assert.equal(W.zoneMaxMinutes(null), null);
  assert.equal(W.zoneMaxMinutes(''), null);
  assert.equal(W.zoneMaxMinutes(1), 1);
  assert.equal(W.zoneMaxMinutes(240), 240);
  assert.throws(() => W.zoneMaxMinutes(0), /longest run/);
  assert.throws(() => W.zoneMaxMinutes(241), /longest run/);
  assert.throws(() => W.zoneMaxMinutes(15.5), /whole minutes/);
  assert.equal(W.zoneMaxRuns(null), null);
  assert.equal(W.zoneMaxRuns(''), null);
  assert.equal(W.zoneMaxRuns(10), 10);
  assert.throws(() => W.zoneMaxRuns(0), /most runs/);
  assert.throws(() => W.zoneMaxRuns(49), /most runs/);
  assert.throws(() => W.zoneMaxRuns(4.5), /whole number/);
  // Older backup zone without maxMinutes or maxRuns opens with both unset
  const legacyZone = { id: 'z-old', gardenId: 'g-ha', name: 'Old valve', beds: ['b-ha1'], rate: 2 };
  assert.deepEqual(W.readZoneLimits(legacyZone), { maxMinutes: null, maxRuns: null, maxSet: false });
  assert.deepEqual(W.zoneHardMax(legacyZone, { kind: 'out' }), { maxSet: false, maxMinutes: null, maxRuns: null, max: null });
  // setZoneLimits updates limits without dropping existing zone fields
  const baseBook = { zones: { 'z-old': { ...legacyZone, controller: '175', station: 4 } } };
  const withLim = W.setZoneLimits(baseBook, 'z-old', { maxMinutes: 45 });
  assert.equal(withLim.zones['z-old'].maxMinutes, 45);
  assert.equal(withLim.zones['z-old'].controller, '175');
  assert.equal(withLim.zones['z-old'].station, 4);
  assert.deepEqual(W.zoneHardMax(withLim.zones['z-old'], { kind: 'out' }), { maxSet: true, maxMinutes: 45, maxRuns: null, max: 45 });
  assert.deepEqual(W.zoneHardMax(withLim.zones['z-old'], { kind: 'house' }), { maxSet: true, maxMinutes: 45, maxRuns: null, max: 135 });
  // Bag zone hard max uses minutesARun * maxRuns, defaulting maxRuns to current runsADay when unset
  const bagBook = W.setZoneLimits(baseBook, 'z-old', { maxMinutes: 6 });
  assert.deepEqual(W.zoneHardMax(bagBook.zones['z-old'], { kind: 'bags', minutesARun: 3, runsADay: 10 }), { maxSet: true, maxMinutes: 6, maxRuns: 10, max: 30 });
  const bagExplicit = W.setZoneLimits(bagBook, 'z-old', { maxRuns: 14 });
  assert.deepEqual(W.zoneHardMax(bagExplicit.zones['z-old'], { kind: 'bags', minutesARun: 3, runsADay: 10 }), { maxSet: true, maxMinutes: 6, maxRuns: 14, max: 42 });
  // Clearing maxMinutes returns to unset
  const cleared = W.setZoneLimits(bagExplicit, 'z-old', { maxMinutes: '' });
  assert.deepEqual(W.readZoneLimits(cleared.zones['z-old']), { maxMinutes: null, maxRuns: 14, maxSet: false });
  assert.deepEqual(W.zoneHardMax(cleared.zones['z-old'], { kind: 'bags', minutesARun: 3, runsADay: 10 }), { maxSet: false, maxMinutes: null, maxRuns: null, max: null });
  assert.throws(() => W.setZoneLimits(baseBook, 'missing', { maxMinutes: 30 }), /saved irrigation zone/);
});
check('#760: Ended now eligibility, back-calculation across midnight and DST, window preview, and controller sync matching', () => {
  // Only Completed runs with a positive duration offer Ended now (never Interrupted, Skipped, or gallons-only)
  assert.equal(W.canEndNow('Completed', '20'), true);
  assert.equal(W.canEndNow('Completed', 2.5), true);
  assert.equal(W.canEndNow('Interrupted', '20'), false);
  assert.equal(W.canEndNow('Skipped', '20'), false);
  assert.equal(W.canEndNow('Completed', ''), false);
  assert.equal(W.canEndNow('Completed', '0'), false);
  assert.equal(W.canEndNow('Completed', '-5'), false);
  // Back-calculating start in physical UTC ms: June 25 noon EDT -> 11:40 am EDT, flooring seconds
  assert.equal(W.runStartFromEnd('2027-06-25T16:00:37.412Z', 20), '2027-06-25T15:40:00.000Z');
  // Crossing midnight: June 26 00:10 EDT -> June 25 23:50 EDT
  assert.equal(W.runStartFromEnd('2027-06-26T04:10:00.000Z', 20), '2027-06-26T03:50:00.000Z');
  // Spring forward DST: March 14 03:10 EDT -> 01:50 EST
  assert.equal(W.runStartFromEnd('2027-03-14T07:10:00.000Z', 20), '2027-03-14T06:50:00.000Z');
  // Fall back DST crossing: Nov 7 01:10 EST -> 01:50 EDT
  assert.equal(W.runStartFromEnd('2027-11-07T06:10:00.000Z', 20), '2027-11-07T05:50:00.000Z');
  // Fall back DST inside second 1 am EST hour: Nov 7 01:55 EST -> 01:35 EST (not 05:35Z EDT)
  assert.equal(W.runStartFromEnd('2027-11-07T06:55:00.000Z', 20), '2027-11-07T06:35:00.000Z');
  assert.equal(W.runStartFromEnd('2027-06-25T16:00:00.000Z', 0), null);
  assert.equal(W.runStartFromEnd('2027-06-25T16:00:00.000Z', ''), null);
  assert.equal(W.runStartFromEnd('not-a-time', 20), null);
  // Start–end preview formatting in America/New_York
  const ny = { timeZone: 'America/New_York' };
  assert.equal(W.runWindow('2027-06-25T15:40:00.000Z', 20, ny), '11:40 am \u2013 noon');
  assert.equal(W.runWindow('2027-06-25T15:00:00.000Z', 60, ny), '11 am \u2013 noon');
  assert.equal(W.runWindow('2027-06-26T03:50:00.000Z', 20, ny), 'June 25, 11:50 pm \u2013 June 26, 12:10 am');
  assert.equal(W.runWindow('2027-03-14T06:50:00.000Z', 20, ny), '1:50 am EST \u2013 3:10 am EDT');
  assert.equal(W.runWindow('2027-11-07T05:50:00.000Z', 20, ny), '1:50 am EDT \u2013 1:10 am EST');
  assert.equal(W.runWindow('2027-11-07T06:35:00.000Z', 20, ny), '1:35 am \u2013 1:55 am');
  assert.equal(W.runWindow('2027-06-25T15:40:00.000Z', '', ny), '');
  assert.equal(W.runWindow('2027-06-25T15:40:00.000Z', 0, ny), '');
  // Matching manual Ended now with controller hw: report in both arrival orders and across sync
  const hb = { id: 'z-hb', gardenId: 'g-hb', name: 'House B drip', beds: ['b1'], rate: 2 };
  const otherZone = { id: 'z-ha', gardenId: 'g-ha', name: 'House A drip', beds: ['a1'], rate: 2 };
  const hw1140 = { ...W.run(hb, { id: 'hw:hb-1:add1', at: '2027-06-25T15:40:00.000Z', entered: '2027-06-25T16:00:00.000Z', elapsed: 20, status: 'Completed', source: 'Controller record' }), job: JSON.stringify([hb.id, '2027-06-25T15:40:00.000Z', 'hw']) };
  const manualNoon = W.run(hb, { id: 'm-noon', at: '2027-06-25T16:00:00.000Z', entered: '2027-06-25T16:00:00.000Z', elapsed: 20, status: 'Completed', source: 'Grower observation' });
  const manualBack = W.run(hb, { id: 'm-1140', at: W.runStartFromEnd('2027-06-25T16:00:00.000Z', 20), entered: '2027-06-25T16:00:00.000Z', elapsed: 20, status: 'Completed', source: 'Grower observation' });
  // Default noon (20 min gap) never merges solely on duration; preserves 5-min window
  const sNoon = W.runSummary(W.groups(add(add(base, hw1140), manualNoon), 'run'));
  assert.deepEqual([sNoon.started, sNoon.minutes], [2, 40]);
  // Back-calculated 11:40 matches controller in both arrival orders and both sync orders, keeping entered distinct
  for (const bookMerged of [
    add(add(base, manualBack), hw1140),
    add(add(base, hw1140), manualBack),
    joined(base, add(base, manualBack), add(base, hw1140)),
    joined(base, add(base, hw1140), add(base, manualBack)),
  ]) {
    const gs = W.groups(bookMerged, 'run');
    const sum = W.runSummary(gs);
    assert.deepEqual([gs.length, sum.started, sum.minutes, sum.reviews.length], [1, 1, 20, 0]);
    assert.equal(bookMerged.reports['m-1140'].at, '2027-06-25T15:40:00.000Z');
    assert.equal(bookMerged.reports['m-1140'].entered, '2027-06-25T16:00:00.000Z');
    assert.deepEqual(SH.check({ ...pa, lrfNext: { waterFeed: bookMerged } }), { unknown: [], wrong: [] });
  }
  // Exact 5-minute matching boundary preserved (5 min joins, 6 min stays separate)
  const manual5m = W.run(hb, { id: 'm-5m', at: '2027-06-25T15:45:00.000Z', entered: '2027-06-25T16:05:00.000Z', elapsed: 20, status: 'Completed', source: 'Grower observation' });
  const manual6m = W.run(hb, { id: 'm-6m', at: '2027-06-25T15:46:00.000Z', entered: '2027-06-25T16:06:00.000Z', elapsed: 20, status: 'Completed', source: 'Grower observation' });
  assert.deepEqual([W.runSummary(W.groups(add(add(base, hw1140), manual5m), 'run')).started, W.runSummary(W.groups(add(add(base, hw1140), manual5m), 'run')).minutes], [1, 20]);
  assert.deepEqual([W.runSummary(W.groups(add(add(base, hw1140), manual6m), 'run')).started, W.runSummary(W.groups(add(add(base, hw1140), manual6m), 'run')).minutes], [2, 40]);
  // Different zone at identical start and duration stays distinct; genuinely separate earlier run stays distinct; old log never rewritten
  const manualOtherZone = W.run(otherZone, { id: 'm-other', at: '2027-06-25T15:40:00.000Z', entered: '2027-06-25T16:00:00.000Z', elapsed: 20, status: 'Completed', source: 'Grower observation' });
  assert.equal(W.runSummary(W.groups(add(add(base, hw1140), manualOtherZone), 'run')).minutes, 40);
  const hwEarlier = { ...W.run(hb, { id: 'hw:hb-0:add1', at: '2027-06-25T12:00:00.000Z', entered: '2027-06-25T12:20:00.000Z', elapsed: 20, status: 'Completed', source: 'Controller record' }), job: JSON.stringify([hb.id, '2027-06-25T12:00:00.000Z', 'hw']) };
  const twoPhysical = add(add(add(base, hwEarlier), hw1140), manualBack);
  assert.deepEqual([W.runSummary(W.groups(twoPhysical, 'run')).started, W.runSummary(W.groups(twoPhysical, 'run')).minutes], [2, 40]);
  const withOldLog = add(add(base, manualNoon), hw1140);
  W.groups(withOldLog, 'run');
  assert.equal(withOldLog.reports['m-noon'].at, '2027-06-25T16:00:00.000Z');
});
console.log(JSON.stringify({passed,of:passed,failed:[]}));
