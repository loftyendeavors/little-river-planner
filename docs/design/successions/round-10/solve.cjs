// node solve.cjs <repository> <core.json> <crop id> <out.json>
// One crop, every field bed, every day it could go into the bed: what the planner's own js/succession.js says of that one sowing.
// The crop's own plantings are lifted out first, so that their beds can be offered to them again on other days; they are given back in "own".
// core.json: his field beds and plantings of December 21, 2026 (project note crop-card-preview-plan-2026-12-22.cjs).
const fs=require('fs'),R=process.argv[2]+'/js/',E=require(R+'engine.js'),S=require(R+'succession.js'),Lib=require(R+'library.js');
const core=JSON.parse(fs.readFileSync(process.argv[3])),id=process.argv[4],full=E.create(core,Lib),crop=full.crop(id);
const doy=d=>d?Math.round((d-new Date(2027,0,1))/864e5):null,day=n=>E.d2s(new Date(2027,0,1+n));
const own=core.plantings.filter(p=>p.cropId===id&&!full.calc(p).tw),eng=E.create({...core,plantings:core.plantings.filter(p=>!own.includes(p))},Lib);
// optional: argv[6] a file name ending in own.json works out only his own plantings of the crop, each with its own variety, on every day
const OWN=process.argv[6]==='own';
const nm=b=>[full.gardenOf(b).name,b.bed];
const facts=(e,p,r)=>({sow:doy(r.sow||r.field),a:doy(r.field),h:doy(r.first),e:doy(r.last),z:doy(e.occupancyThrough(p,r))});
const out={crop:crop.name,id,own:own.map(p=>{const r=full.calc(p),b=full.bedOf(p.bedId),v=full.variety(p.varietyId);return{bed:nm(b),v:v?v.name:'',...facts(full,p,r)}}),beds:[],trays:null};
for(const g of OWN?[]:core.gardens.filter(g=>g.type==='field'&&!/Rasp|Crate|Flower/.test(g.name)))for(const b of core.beds.filter(b=>b.gardenId===g.id)){
  const by=[],why={};
  for(let n=95;n<=300;n++){const r=S.planRun(eng,{cropId:id,by:'beds',reach:'spacing',every:366,datesFor:'planting',from:day(n),to:day(n),bedIds:[b.id],gardenIds:[]});
    const x=!r.error&&r.sowings[0];
    if(x&&x.r.harvestDays>0){const f=facts(eng,x.p,x.r);by.push([n,f.sow,f.h,f.e,f.z,+x.units.toFixed(2),x.frost?1:0]);if(!out.unit)out.unit=x.unit;if(!out.trays&&x.nursery)out.trays=Object.fromEntries(Object.entries(x.r).filter(([k,v])=>/tray|cell|plants|seed|plug/i.test(k)&&typeof v!=='object'))}
    else{const w=r.error||(x?'frost before a first picking':(r.unplaced[0]&&(r.unplaced[0].why||(r.unplaced[0].reasons&&r.unplaced[0].reasons[0]&&r.unplaced[0].reasons[0].why))))||'?';why[w]=why[w]||[n,n];why[w][1]=n}}
  const held=eng.plantingsIn(b.id).map(p=>{const r=eng.calc(p),c=eng.crop(p.cropId),v=eng.variety(p.varietyId);return{c:c.name,v:v?v.name:'',k:eng.cropColor(c),a:doy(r.field),h:doy(r.first),e:doy(r.last),z:doy(eng.occupancyThrough(p,r))}});
  out.beds.push({bed:nm(b),l:+b.l,by,why,held});
}
if(OWN)for(const p of own){const b=full.bedOf(p.bedId),by=[];for(let n=95;n<=300;n++){const r=S.planRun(eng,{cropId:id,varietyId:p.varietyId,by:'beds',reach:'spacing',every:366,datesFor:'planting',from:day(n),to:day(n),bedIds:[b.id],gardenIds:[]}),x=!r.error&&r.sowings[0];if(x&&x.r.harvestDays>0){const f=facts(eng,x.p,x.r);by.push([n,f.sow,f.h,f.e,f.z,+x.units.toFixed(2),x.frost?1:0])}}out.beds.push({bed:nm(b),v:full.variety(p.varietyId)?.name||'',l:+b.l,by,held:[]})}
fs.writeFileSync(process.argv[5],JSON.stringify(out));
console.log(out.crop,out.unit,JSON.stringify(out.own),JSON.stringify(out.trays),out.beds.filter(b=>b.by.length).map(b=>b.bed.join(' ')+':'+b.by.length).join(', '));
console.log(JSON.stringify(out.beds.slice(0,8).map(b=>b.why||b.by[60])).slice(0,1500));
