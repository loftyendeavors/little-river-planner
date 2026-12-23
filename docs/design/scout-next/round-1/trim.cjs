// Two faults of the copy, not of his farm: how tower layers share their ports was lost, and two beds show a clash his live plan does not (its Loose ends count nothing, Dec 22).
const R='/home/claude/little-river-planner/js/',fs=require('fs'),IO=require(R+'planio.js'),E=require(R+'engine.js'),L=require(R+'library.js');global.LRFEngine=E;global.LRFLibrary=L;
const Rails=require(R+'rails.js');const raw=JSON.parse(fs.readFileSync('plan.json','utf8'));const un=IO.unpack||IO.expand;let p=un(raw);p=p.core||p;
for(let i=0;i<40;i++){const e=E.create(p,L),c=Rails.cleanup(e);if(!c.count)break;for(const g of c.groups){const n=e.gardenOf(g.bed).name;if(/Tower/.test(n))p.plantings=p.plantings.filter(x=>x.id!==g.late.id);else{const x=p.plantings.find(x=>x.id===g.late.id),d=E.addDays(E.s2d(x.date),g.days+1);console.log(n,g.r.c.name,x.date,'->',E.d2s(d));x.date=E.d2s(d);}}}
console.log(p.plantings.length,Rails.cleanup(E.create(p,L)).count);fs.writeFileSync('plan.json',JSON.stringify(IO.pack(p)));
