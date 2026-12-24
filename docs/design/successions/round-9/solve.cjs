// node solve.cjs <repository> <core.json>: every succession on the boards, worked out by the planner's own js/succession.js. Writes states.json.
// core.json is his field beds and plantings of December 21, 2026, put back into the planner's shape by the script in the project note crop-card-preview-plan-2026-12-22.cjs.
const fs=require('fs'),R=process.argv[2]+'/js/',E=require(R+'engine.js'),S=require(R+'succession.js'),F=require(R+'forecast.js'),core=JSON.parse(fs.readFileSync(process.argv[3])),eng=E.create(core,require(R+'library.js'));
const G=Object.fromEntries(core.gardens.map(g=>[g.name,g]));
const bid=(g,b)=>core.beds.find(x=>x.gardenId===G[g].id&&x.bed===String(b)).id;
const doy=d=>Math.round((d-new Date(2027,0,1))/864e5);
const base=F.build(eng,{year:2027,use:'commercial'});
const run=(o)=>{const r=S.planRun(eng,{cropId:'bean_bush',datesFor:'picking',by:'beds',reach:'refill',gardenIds:[],...(o.bedIds?{beds:o.bedIds.length}:{}),from:'2027-08-02',to:'2027-10-03',...o});if(r.error)return{error:r.error};
 return{every:r.every,avg:r.average,tot:r.totals,over:r.overshoot&&r.overshoot.days,sow:r.sowings.map(x=>({g:x.garden.name,b:x.bed.bed,len:x.r.physicalLength,sow:doy(x.sow),a:doy(x.plant),h:doy(x.firstPick),e:doy(x.lastPick),z:doy(x.through),u:x.units,frost:x.frost})),stops:r.stops&&r.stops.map(s=>s.bed.id+': '+s.why),unplaced:r.unplaced.map(u=>[u.started,u.asked,u.every]),wk:r.weeks.map(w=>[doy(w.from),+(w.have||0).toFixed(2),+(w.run||0).toFixed(2)])}};
const fx=[1,2,3].map(n=>bid('Front Field Extension',n)),n10=bid('Front Field North',10),n11=bid('Front Field North',11),s10=bid('Front Field South',10),s6=bid('Front Field South',6),n7=bid('Front Field North',7);
const O={A:run({bedIds:fx,every:21}),A28:run({bedIds:fx}),A4:run({bedIds:[...fx,n10],every:16}),A2:run({bedIds:fx.slice(0,2),every:31}),A1:run({bedIds:fx.slice(0,1),every:63}),B:run({bedIds:[n10,n11,s10],every:21}),
 amt:Object.fromEntries([12,12.6,14].map(w=>[w,run({by:'amount',reach:'spacing',want:w,gardenIds:[G['Front Field Extension'].id],then:[G['Front Field North'].id,G['Front Field South'].id]})]))};
const p=(k,r)=>console.log(k,r.error||('every '+r.every+' avg '+r.avg.run.toFixed(1)+' tot '+r.avg.total.toFixed(1)+' n'+r.tot.sowings+' beds '+r.tot.beds+' '+r.tot.units.toFixed(0)+'lb '+r.tot.feet+'ft | '+r.sow.map(s=>s.g.replace('Front Field ','')+s.b+' '+[s.a,s.h,s.e,s.z].join('/')).join('; ')+' | '+r.wk.map(w=>w[1]+'+'+w[2]).join(' ')+' '+JSON.stringify(r.unplaced)));
for(const k of ['A','A28','A4','A2','A1','B'])p(k,O[k]);for(const w in O.amt)p('amt'+w,O.amt[w]);
// each open bed tried alone for these weeks
const crop=eng.crop('bean_bush');const L=[];
for(const g of core.gardens.filter(g=>/Front Field|FF Ext|Pool|Berry|Hill|Glass GH F|Garden North/.test(g.name)))for(const b of core.beds.filter(b=>b.gardenId===g.id)){
 const best=[];for(let d=0;d<63;d+=7){const from=E.d2s(E.addDays(new Date(2027,7,2),d));const r=S.planRun(eng,{cropId:'bean_bush',datesFor:'picking',by:'beds',reach:'spacing',every:366,from,to:from,bedIds:[b.id],gardenIds:[]});if(!r.error&&r.sowings.length){best.push([doy(r.sowings[0].firstPick),doy(r.sowings[0].plant),+r.sowings[0].units.toFixed(1)])}}
 L.push({g:g.name,b:b.bed,len:b.l,n:best.length,first:best[0],last:best[best.length-1]})}
console.log(L.filter(x=>x.n).map(x=>`${x.g} ${x.b} ${x.len}ft days ${x.n} first ${x.first} last ${x.last}`).join('\n'));
O.held=core.gardens.filter(g=>/Front|FF|Pool/.test(g.name)).map(g=>({g:g.name,beds:core.beds.filter(b=>b.gardenId===g.id).map(b=>({b:b.bed,l:b.l,p:eng.plantingsIn(b.id).map(p=>{const r=eng.calc(p);const c=eng.crop(p.cropId),v=eng.variety(p.varietyId);return{c:c.name,v:v&&v.name,a:doy(r.field),h:doy(r.first),e:doy(r.last),z:doy(eng.occupancyThrough(p,r)),k:eng.cropColor(c),s:r.sow&&doy(r.sow)}})}))}));
O.offer=L;fs.writeFileSync('states.json',JSON.stringify(O));console.log(eng.cropColor(crop));
