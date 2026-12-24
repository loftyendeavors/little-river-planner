// node solve.cjs <repository> <core.json> <out.json>
// What the planner's own js/succession.js says of ONE sowing, for each of his field crops and varieties, on every day it can go in: on one open 20 ft bed
// (Front Field North 10), with nothing else in the way. A bed's own plantings then say which of those days it has room for (core.js). Also: every field bed's plantings.
// core.json: his field beds and plantings of December 21, 2026 (project note crop-card-preview-plan-2026-12-22.cjs).
const fs=require('fs'),R=process.argv[2]+'/js/',E=require(R+'engine.js'),S=require(R+'succession.js'),Lib=require(R+'library.js');
const core=JSON.parse(fs.readFileSync(process.argv[3])),full=E.create(core,Lib),eng=E.create({...core,plantings:[]},Lib);
const doy=d=>d?Math.round((d-new Date(2027,0,1))/864e5):null,day=n=>E.d2s(new Date(2027,0,1+n));
const ref=core.beds.find(b=>full.gardenOf(b).name==='Front Field North'&&b.bed==='10');
const field=core.gardens.filter(g=>g.type==='field'&&!/Rasp|Crate/.test(g.name)),out={crops:{},beds:[]};
for(const g of field)for(const b of core.beds.filter(b=>b.gardenId===g.id))out.beds.push({g:g.name,n:b.bed,l:+b.l,p:full.plantingsIn(b.id).map(p=>{const r=full.calc(p),v=full.variety(p.varietyId);return{c:p.cropId,v:v?v.name:'',vid:p.varietyId||'',ft:p.ft||0,s:doy(r.sow||r.field),a:doy(r.field),h:doy(r.first),e:doy(r.last),z:doy(full.occupancyThrough(p,r))}}).sort((a,b)=>a.a-b.a)});
const ids='radish bean_bush turnip carrot c_1a14830d-051c-4f85-b1ec-41ee51ee7d80 kohlrabi fennel pea cabbage kale lettuce_head zinnia cosmos c_509bd618-2833-4bd4-a9fa-e6e5e5cda500 c_934fe240-bea7-47cc-9caf-9f6902cfc4d6 c_d69cac29-7474-403d-b1d8-9dc467a729f9 basil cucumber'.split(' ');
for(const c of core.plantings.map(p=>p.cropId))if(!out.crops[c]){const q=full.crop(c);out.crops[c]={n:q.name,k:full.cropColor(q),f:q.family||'',pr:q.price,t:{}}}
for(const id of ids){const c=full.crop(id);if(!c){console.log('no',id);continue}const vs=new Map();for(const p of core.plantings.filter(p=>p.cropId===id&&field.some(g=>g.id===full.bedOf(p.bedId).gardenId)))vs.set(p.varietyId||'',(full.variety(p.varietyId)||{}).name||'');if(!vs.size){const p=core.plantings.find(p=>p.cropId===id);vs.set(p&&p.varietyId||'',p&&p.varietyId?full.variety(p.varietyId).name:'')}
 const o=out.crops[id]=out.crops[id]||{n:c.name,k:full.cropColor(c),f:c.family||'',pr:c.price,t:{}};o.vs=[...vs.values()];
 for(const [vid,vn] of vs){const T={};for(let n=95;n<=300;n++){const r=S.planRun(eng,{cropId:id,...(vid?{varietyId:vid}:{}),by:'beds',reach:'spacing',every:366,datesFor:'planting',from:day(n),to:day(n),bedIds:[ref.id],gardenIds:[]}),x=!r.error&&r.sowings[0];if(!x||!(x.r.harvestDays>0))continue;T[n]=[doy(x.r.sow||x.r.field),doy(x.r.first),doy(x.r.last),doy(eng.occupancyThrough(x.p,x.r)),+(x.units/ref.l).toFixed(4),x.frost?1:0,x.r.trays||0];o.u=x.unit}o.t[vn]=T;const k=Object.keys(T);console.log(c.name,vn,o.u,k.length,k[0],JSON.stringify(T[k[0]]),k[k.length-1],JSON.stringify(T[k[k.length-1]]))}}
fs.writeFileSync(process.argv[4],JSON.stringify(out));
