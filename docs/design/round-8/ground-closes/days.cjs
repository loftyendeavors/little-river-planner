// node days.cjs <planner repository> <core.json>: Scout's days, asked of the planner's own files. The last day with ten hours of light (js/farmcore.js, FAO-56, his 41.63° N),
// then for each crop he grows in open ground the last day it can go in and still be first picked by then (js/engine.js, the days of the variety he grows).
// The engine counts the same days in October as in May: it has no figure for how much slower a crop grows as the days shorten, so the real days are earlier.
const J=process.argv[2]+'/js/',E=require(J+'engine.js'),L=require(J+'library.js'),F=require(J+'farmcore.js'),c=JSON.parse(require('fs').readFileSync(process.argv[3])),e=E.create(c,L);
const lat=c.settings.weather.lat,h=s=>F.solarGeometry(lat,s).daylightHours,add=(s,n)=>E.d2s(E.addDays(E.s2d(s),n));
let end='2027-09-01';while(h(add(end,1))>=10)end=add(end,1);let back=add(end,1);while(h(back)<10)back=add(back,1);console.log('last day with 10 hours',end,h(end).toFixed(2),'| ten hours again',back,h(back).toFixed(2));
const type=id=>c.gardens.find(g=>g.id===c.beds.find(b=>b.id===id).gardenId).type,seen={};
for(const p of c.plantings){if(type(p.bedId)!=='field')continue;const v=c.varieties.find(v=>v.id===p.varietyId),k=e.crop(p.cropId).name+', '+(v?v.name:'no variety');if(seen[k])continue;
let d='2027-11-30',r;for(;d>'2027-06-01';d=add(d,-1)){r=e.calc({id:'_',cropId:p.cropId,varietyId:p.varietyId,bedId:'hill-garden-3',date:d});if(r&&E.d2s(r.first)<=end)break}seen[k]=[d,E.dayDiff(r.first,r.field)]}
for(const[k,[d,n]]of Object.entries(seen).sort((a,b)=>a[1][0]<b[1][0]?1:-1).slice(0,12))console.log(d,n+' days',k);
