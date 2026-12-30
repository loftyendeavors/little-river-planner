/* What can still go in a bed under a roof after its planting failed, and who comes up short, worked out by the planner's own code.
 * Made from js/bedchoices.js, which serves field beds only. What differs under a roof:
 *  - only crops the plan already grows in this kind of house are offered, for the plan says nowhere what a house suits;
 *  - plants bought in are offered beside the same crop sown again, for eight weeks in trays is a third of the season;
 *  - a choice is measured in weeks of picking. A season-long crop's yield is a total, and the engine gives all of it to 13 weeks as to 24. */
(function(){
'use strict';
const E=LRFEngine,S=LRFSuccession,Rails=LRFRails,W=LRFWeek,F=LRFForecast,T=LRFTellKitchens,SELL={use:'commercial'};
const LIGHT=9;   // October: from here on the days the plan counts are known to be too few (js/winterlight.js counts winter light for tomatoes sown October to March only)
window.houseCase=function(plan,id,on){
 const before=E.create(plan,LRFLibrary),lostPlan={...plan,plantings:plan.plantings.map(p=>p.id===id?W.fail(p,on,on):p)},eng=E.create(lostPlan,LRFLibrary);
 const p=before.planting(id),r=before.calc(p),y=before.yieldOf(p,r),today=E.s2d(on),env=eng.envOf(r.b),weeks=x=>Math.round(x/7);
 const later=eng.holders(r.b,today,Infinity,id).filter(x=>x.from>today&&x.rect.a0<eng.footprint(p,r).a1&&eng.footprint(p,r).a0<x.rect.a1).sort((a,b)=>a.from-b.from)[0],until=later?E.addDays(later.from,-1):null;
 const place={...(p.ft?{ft:p.ft}:{}),...(p.startFt?{startFt:p.startFt}:{})};
 const usual=c=>{const area=new Map();for(const q of plan.plantings){const v=q.cropId===c&&q.varietyId?before.variety(q.varietyId):null,x=v&&before.calc(q);if(x&&before.isSoilBed(x.b)&&before.envOf(x.b)===env)area.set(v.id,(area.get(v.id)||0)+x.area)}return([...area].sort((a,b)=>b[1]-a[1])[0]||[])[0]};
 /* with nothing kept for the last day in this house, the year ends it */
 const lp=(plan.settings.lastPicking||{})[env],end=lp?E.s2d(`${today.getFullYear()}-${lp}`):new Date(today.getFullYear(),11,31);
 /* less than two weeks of picking is not worth a bed */
 function read(draft,from,extra){
  const at=d=>({...draft,date:E.d2s(d)});let x=eng.evaluate(at(from));if(!x)return null;
  const nursery=x.sow?E.dayDiff(x.field,x.sow):0,fit=eng.fit(at(eng.firstSoundDate(x.c,x.b,E.addDays(from,nursery))));x=fit.r;
  if(!x||!fit.ok||until&&fit.through>until||!(x.harvestDays>x.blackoutDays)||E.dayDiff(end,x.first)<13||x.last.getFullYear()!==today.getFullYear()||S.seasonTrouble(eng,fit.p||draft,x))return null;
  return{crop:x.c,sow:x.sow,field:x.field,first:x.first,last:x.last>end?end:x.last,weeks:weeks(Math.min(x.harvestDays,E.dayDiff(end,x.first)+1)),total:eng.yieldOf(fit.p||draft,x),light:x.first.getMonth()>=LIGHT,...extra}}
 const same=Rails.copyOf(eng,p);for(const k of ['sowOn','harvestEnd','note','ft','startFt'])delete same[k];
 const again=read({...same,...place},today,{again:true});
 const bought=d=>again&&again.sow?read({...same,...place,startedFrom:'plant'},E.s2d(d),{bought:true}):null;
 const kinds=[...new Set(plan.plantings.filter(q=>{const x=before.calc(q);return x&&before.isSoilBed(x.b)&&before.envOf(x.b)===env}).map(q=>q.cropId))].filter(c=>c!==p.cropId);
 const rest=r.layout?[]:kinds.map(c=>{const crop=eng.crop(c);return S.suits(eng,crop,r.b)?read({id:'new-'+c,bedId:r.b.id,cropId:c,varietyId:usual(c),...place},today,{other:crop.family!==r.c.family}):null}).filter(Boolean).sort((a,b)=>a.first-b.first||a.crop.name.localeCompare(b.crop.name));
 /* who is short: the weeks in which what is left is less than what was promised, and only because of this failure */
 const was=F.kept(before,{year:today.getFullYear(),...SELL}),now=F.kept(eng,{year:today.getFullYear(),...SELL}),short=[],c=T.counting(before,eng,id,{today:on});
 const row=was.rows.find(x=>x.cropId===p.cropId),asked=(plan.lrfNext.buyerDemand||[]).filter(x=>row&&x.product===row.key);
 for(const week of [...new Set(asked.map(x=>x.week))].sort()){const left=F.weekSupply(now,eng,row.key,week,SELL).available,had=F.weekSupply(was,before,row.key,week,SELL).available,want=asked.filter(x=>x.week===week).reduce((n,x)=>n+x.amount,0);if(left<want-1e-6&&left<had-1e-6)short.push({week,left,want,had})}
 return{p,r,eng:before,on,today,until,name:(before.variety(p.varietyId)||{}).name,garden:r.g.name,bed:r.b.bed,ft:Math.round(r.physicalLength),lost:{first:r.first,last:r.last,weeks:weeks(r.harvestDays),units:y.units,unit:y.unit},
  blind:!!again&&again.weeks<weeks(r.harvestDays)*0.9&&again.total.units>y.units*0.9,again,bought,rest,short,who:c.who.map(k=>({id:k.id,name:k.name,want:k.lines[0].amounts[0]}))}};
/* the farm's plan of December 21 with what it has no record of: the last day in the heated houses, and two kitchens' orders. Both are said in README.md */
window.drawnPlan=function(){
 const weeks=[];for(let d=E.s2d('2027-06-14');d<E.s2d('2027-10-01');d=E.addDays(d,7))weeks.push(E.d2s(d));
 const order=(buyerId,buyer,amount)=>weeks.map(week=>({id:buyerId+week,buyerId,buyer,week,product:'tomato|lb',cropId:'tomato',name:'Tomatoes',unit:'lb',thing:'',amount}));
 return{...PLAN,settings:{...PLAN.settings,lastPicking:{v:1,heated:'11-25'}},customers:[{id:'c1',name:'Corner Bistro',active:true},{id:'c2',name:'Main Street Grocer',active:true}],lrfNext:{...(PLAN.lrfNext||{}),buyerDemand:[...order('c1','Corner Bistro',20),...order('c2','Main Street Grocer',15)]}}};
})();
