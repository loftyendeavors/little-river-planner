// node figures.cjs: works out where open ground can still finish a crop, from the plan and the solver of successions/round-11. Writes figures.js
const p=__dirname+'/../../successions/round-11/',fs=require('fs'),E=require(p+'engine11.js'),CJ=(()=>{const c=require(p+'crops.json');for(const x of Object.values(c.crops||c))if(x&&x.n==='Carrots')x.pr=3.75;return c})(),F=E.mkFarm(CJ),AP=101,FR=303;
// every variety he has, not only the one he grows most
const fit=(b,g)=>F.sow.flatMap(id=>{const C=E.cropOf(F,id);let best=null;for(const v of C.q.vs){const T=C.q.t[v];if(!T)continue;const d=Object.keys(T).map(Number).filter(d=>d>=g.a&&T[d][0]>=AP&&T[d][3]<=g.z&&!T[d][5]&&T[d][2]<=310)[0];if(d==null)continue;const r=E.rec(C,{c:id,bed:b.k,v,day:d});const x={c:C.name.replace(/ \(.*/,''),v,k:C.q.k,s:r.sow,a:r.a,h:r.h,e:r.e,z:r.z,u:Math.round(r.u),un:C.unit,usd:Math.round(r.u*C.q.pr),same:!!(C.q.f&&[g.prev,g.next].some(q=>q&&F.crops[q.c].f==C.q.f))};if(!best||x.usd>best.usd)best=x}return best?[best]:[]}).sort((a,b)=>b.usd-a.usd);
const O={},FITS={},per={};let n=0,all=0;
F.beds.forEach(b=>{E.opens(b).forEach(g=>{const f=fit(b,g).filter(x=>!x.same);if(!f.length)return;n++;(per[b.g]??=new Set).add(b.n);if(!b.p.length)all++;(O[b.k]??=[]).push([g.a,Math.min(g.z,FR),f.length,f[0].usd]);if(['Front Field North 2','Front Field North 10'].includes(b.k))FITS[b.k+' '+g.a]=f})});
const OG=Object.fromEntries(Object.entries(per).map(([k,v])=>[k,v.size]));
let hit=0;F.beds.forEach(b=>b.p.forEach((x,i)=>b.p.slice(i+1).forEach(y=>{if(x.a!=y.a&&x.a<=y.z&&y.a<=x.z)hit++})));
// radishes a week: as planned, and the three changes (up to three, a week or two each, in free ground) that spread them best
const R=E.cropOf(F,'radish'),wk=L=>E.give(R,L).map(x=>+x.toFixed(1)),BY={'Front Field North 14':-7,'Front Field North 4':14,'Front Field North 5':14},mv=R.own.map(s=>s.day>200&&BY[s.bed]?{...s,day:s.day+BY[s.bed]}:s),RW=[wk(R.own),wk(mv)],MOV=Object.fromEntries(R.own.filter(s=>s.day>200&&BY[s.bed]).map(s=>{const r=E.rec(R,{...s,day:s.day+BY[s.bed]}),o=E.rec(R,s);return[s.bed,{a:r.a,h:r.h,e:r.e,z:r.z,oa:o.a,oh:o.h}]}));
console.log(RW.map(w=>w.slice(20).join(' ')).join('\n'),MOV);
fs.writeFileSync(__dirname+'/figures.js','// written by figures.cjs. bed: [open from, to (first frost at the latest), crops that finish there, the most one earns]\nconst ROOM='+JSON.stringify(O)+',FITS='+JSON.stringify(FITS)+',OPENBEDS='+JSON.stringify(OG)+',NOPEN='+Object.values(OG).reduce((a,b)=>a+b,0)+',RADISH='+JSON.stringify(RW)+',MOV='+JSON.stringify(MOV)+',NBEDS='+F.beds.length+';\n');
console.log('stretches',n,'beds',Object.values(OG).reduce((a,b)=>a+b,0),'of',F.beds.length,'empty all season',all,'booked twice',hit,OG);
for(const k in O)if(/Hill|Field (North|South)/.test(k))console.log(k,O[k].map(o=>E.dTo(o[0],o[1])+' '+o[2]+' $'+o[3]).join('; '));
console.log(FITS['Front Field North 2 197'].map(x=>[x.c,x.v,E.dS(x.s),E.dTo(x.h,x.e),x.u,x.un,x.usd].join(' ')).join('\n'));
