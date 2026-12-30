/* What the page asks of the planner's own code: which crops have weeks with nothing to pick, and which sowings would fill them. Every date, bed
 * and amount comes from js/succession.js, js/shortweeks.js and js/forecast.js, worked out as the page is pressed. */
(function(){
'use strict';
const E=LRFEngine,F=LRFForecast,S=LRFSuccession,W=LRFShortWeeks,C=LRFCrateJob,TINY=1e-6,iso=E.d2s,add=E.addDays,apart=E.dayDiff;
const FIRST=6;   // sowings offered at most before any are asked for
const total=(l,f)=>l.reduce((n,x)=>n+f(x),0);
window.makeFarm=function(plan,today){
 let eng,model,weeks,memo;const past=[],year=plan.settings.year;
 const build=p=>E.create(p,window.LRFLibrary||window.LRFLib||undefined),wake=()=>{eng=build(plan);model=F.build(eng,{year,use:'commercial'});weeks=F.periods(model,'week');memo=new Map()};
 wake();
 const garden=id=>plan.gardens.find(g=>g.id===id),place=id=>{const b=eng.bedOf(id),g=garden(b.gardenId);return {garden:g.name,number:b.bed,name:`${g.name} ${b.bed}`,kind:eng.spaceKind(b)}};
 const kindOf=p=>eng.spaceKind(eng.bedOf(p.bedId)),inWeeks=row=>weeks.map(w=>row?F.sum(row.days,w.i0,w.i1):0),day=i=>model.date(i);
 /* the forecast of these plantings and no others */
 const alone=(e,list,row)=>F.build({...e,plan:{...e.plan,plantings:list.map(x=>x.p)}},{year,use:'commercial'}).rows.find(r=>r.cropId===row.cropId&&r.unit===row.unit);
 function crops(){
  if(memo.has('crops'))return memo.get('crops');
  const can=new Set(S.candidates(eng,false)),out=[];
  for(const row of model.rows){const c=eng.crop(row.cropId);if(row.group==='micro'||!(row.total>TINY)||!can.has(c)||out.some(x=>x.id===c.id))continue;
   const have=inWeeks(row),list=plan.plantings.filter(p=>p.cropId===c.id).map(p=>({p,r:eng.calc(p)})).filter(x=>x.r&&x.r.harvestDays>0),used=have.map((n,i)=>n>TINY?i:-1).filter(i=>i>=0);
   const kinds={};for(const x of list){const k=kindOf(x.p);(kinds[k]=kinds[k]||[]).push(x)}
   out.push({id:c.id,name:c.name,unit:row.unit,price:c.price||0,row,have,list,kinds,total:row.total,sown:new Set(list.map(x=>x.p.date)).size,first:list.reduce((d,x)=>x.r.first<d?x.r.first:d,list[0].r.first),last:list.reduce((d,x)=>x.r.last>d?x.r.last:d,list[0].r.last),a:used[0],z:used.at(-1),
    gaps:S.emptyWeeks(eng,model,row).filter(g=>iso(g.to)>=today).map(g=>({from:iso(g.from),to:iso(g.to)}))})}
  /* the other weeks with nothing between the first picking and the last: too hot for the crop, or too few to call a break */
  for(const c of out){c.rests=[];const e=eng.crop(c.id);for(let k=c.a;k<=c.z;k++){const w=weeks[k];if(c.have[k]>TINY||c.gaps.some(g=>iso(w.start)>=g.from&&iso(w.end)<=g.to))continue;const last=c.rests.at(-1),hot=eng.blackoutOverlapDays(e,w.start,w.end)>3;if(last&&last.k===k-1&&last.hot===hot){last.k=k;last.to=w.end;last.n++}else c.rests.push({k,from:w.start,to:w.end,hot,n:1})}}
  memo.set('crops',out);return out}
 const crop=id=>crops().find(c=>c.id===id);
 /* how many days one planting is picked, the middle one of those in the plan */
 const lasts=(c,kind)=>{const l=(c.kinds[kind]||c.list).map(x=>x.r.harvestDays).sort((a,b)=>a-b);return l[l.length>>1]};
 /* where it may go: the gardens that grow it already come first */
 function places(id){const c=crop(id),own=new Set(c.list.map(x=>eng.bedOf(x.p.bedId).gardenId));
  return S.runGardens(eng,eng.crop(id)).filter(g=>(g.kind==='bed'&&(own.has(g.garden.id)||g.garden.type==='field'))||(g.kind!=='bed'&&c.kinds[g.kind]&&own.has(g.garden.id))).map(g=>({id:g.garden.id,name:g.garden.name,kind:g.kind,own:own.has(g.garden.id),n:g.spaces})).sort((a,b)=>b.own-a.own)}
 /* a planting day of the towers or the crates, planted once more */
 function job(c,kind,from){
  const days=[...new Set(c.kinds[kind].map(x=>x.p.date))].sort(),near=days.map(d=>[d,Math.min(...c.kinds[kind].filter(x=>x.p.date===d).map(x=>Math.abs(apart(x.r.first,E.s2d(from)))))]).sort((a,b)=>a[1]-b[1])[0][0];
  if(kind==='tower')return W.jobOf(eng,{day:near,set:null});
  const p=c.kinds[kind].find(x=>x.p.date===near).p,list=C.byDay(eng,eng.bedOf(p.bedId)).get(near)||C.byDay(eng,p.bedId).get(near)||[],set=C.sets(eng,list).find(s=>s.flowers.some(f=>f.p.id===p.id));return set&&W.jobOf(eng,{day:near,set})}
 const read=(e,x,extra)=>{const y=e.yieldOf(x.p,x.r);return {beds:[x.p.bedId],sow:x.r.sow||x.r.field,plant:x.r.field,first:x.r.first,last:x.r.last,units:y?y.units:0,frost:S.frostNote(e,x.p,x.r),list:[x],...extra}};
 /* ask: {kind, from, to, n: sowings or 0 for as few as fill the weeks, each: towers a sowing, off: gardens left out, moved, out} */
 function propose(id,ask){
  const key=JSON.stringify([id,{...ask,off:[...ask.off||[]],out:[...ask.out||[]]}]);if(memo.has(key))return memo.get(key);
  const c=crop(id),span=apart(E.s2d(ask.to),E.s2d(ask.from))+1,long=Math.max(7,lasts(c,ask.kind)),least=Math.max(1,Math.ceil(span/long));
  let r=null;
  if(ask.n)r=lay(c,ask,ask.n,span,long);
  else for(let n=Math.min(least,FIRST),most=ask.want?9:FIRST;n<=most;n++){const x=lay(c,ask,n,span,long);if(!r||x.open<r.open||(ask.want&&x.open===r.open&&x.short<r.short))r=x;if((!x.open&&x.short<.05)||x.sowings.length<n)break}
  memo.set(key,r);return r}
 function lay(c,ask,n,span,long){
  const every=Math.max(1,Math.min(long,Math.floor(span/n))),from=E.s2d(ask.from),out=new Set(ask.out||[]),off=new Set(ask.off||[]),all=places(c.id).filter(g=>g.kind===ask.kind&&!off.has(g.id)),missed=[];let sowings=[],e=eng;
  const grow=list=>build({...plan,plantings:[...plan.plantings,...list]});
  if(ask.kind==='bed'){
   const base={cropId:c.id,kind:'bed',by:'beds',reach:'spacing',today};
   const x=all.length?S.planRun(eng,{...base,every,datesFor:'picking',from:ask.from,to:iso(add(from,(n-1)*every)),gardenIds:[all[0].id],then:all.slice(1).map(g=>g.id),drop:[...out]}):{error:'Choose a garden.'};
   if(x.error)return {error:x.error,sowings:[],own:weeks.map(()=>0),open:99,every,n,units:0,missed};
   sowings=x.sowings.map(s=>read(eng,{p:s.p,r:s.r},{n:s.n,units:s.units}));missed.push(...x.unplaced.map(u=>u.target||u.n));
   for(const s of sowings){const to=(ask.moved||{})[s.n];if(!to)continue;
    const rest=sowings.filter(q=>q!==s).flatMap(q=>q.list.map(y=>y.p)),y=S.planRun(grow(rest),{...base,varietyId:to.varietyId||s.list[0].p.varietyId,every:366,datesFor:'planting',from:to.date,to:to.date,gardenIds:[],bedIds:[to.bedId||s.beds[0]]}),z=y.sowings&&y.sowings[0];
    if(z)Object.assign(s,read(eng,{p:{...z.p,id:s.list[0].p.id},r:z.r},{units:z.units}));else s.why=y.error||(y.unplaced&&y.unplaced[0]&&y.unplaced[0].reasons&&y.unplaced[0].reasons[0].why)||'That bed is taken then.'}
  }else{
   const j0=job(c,ask.kind,ask.from);if(!j0)return {error:'None planted yet.',sowings:[],own:weeks.map(()=>0),open:99,every,n,units:0,missed};
   const j=ask.each&&ask.kind==='tower'?{...j0,n:ask.each,stands:Array.from({length:ask.each},(_,i)=>j0.stands[i%j0.stands.length])}:j0;
   /* before the first planting or after the last, a week at a time from it, passing over the weeks with no room */
   if(ask.way){const step=ask.way==='earlier'?-7:7,edge=[...new Set(c.kinds[ask.kind].map(x=>x.p.date))].sort().at(step<0?0:-1),found=[];
    for(let k=1;k<=8&&found.length<n;k++){const d=iso(add(E.s2d(edge),k*step)),got=W.plantOn(e,j,d,{today,after:ops=>build({...e.plan,plantings:[...e.plan.plantings,...ops.map(o=>o.after)]})});if(got){e=got.next;found.push(got)}else missed.push(add(j.first,apart(E.s2d(d),E.s2d(j.day))))}
    found.sort((a,b)=>a.sow-b.sow).forEach((g,i)=>{if(!out.has(i+1))sowings.push(from2(g,i+1))})}
   const back=false,order=ask.way?[]:Array.from({length:n},(_,k)=>back?n-k:k+1);
   for(const k of order){if(out.has(k))continue;const aim=add(from,(k-1)*every+Math.min(3,every-1));let got=null;
    const shift=(ask.moved||{})[k];
    for(const slip of shift?[0]:[0,-1,1,-2,2,-3,3,-7,7]){const d=shift?shift.date:iso(add(E.s2d(j.day),apart(aim,j.first)+slip));got=W.plantOn(e,j,d,{today,after:ops=>build({...e.plan,plantings:[...e.plan.plantings,...ops.map(o=>o.after)]})});if(got)break}
    if(!got){missed.push(aim);continue}
    e=got.next;sowings.push(from2(got,k))}
   function from2(got,k){const mine=got.list.filter(x=>x.p.cropId===c.id);return {n:k,beds:got.beds,sow:got.sow,plant:got.field,first:got.first,last:got.last,units:total(mine,x=>{const y=got.next.yieldOf(x.p,x.r);return y?y.units:0}),list:got.list,starts:W.starts(got),towers:ask.kind==='tower'?got.n:0,crates:ask.kind==='containers'?got.n:0,plants:total(mine,x=>x.r.plants)}}
   sowings.sort((a,b)=>a.sow-b.sow)}
  /* one that frost takes before anything is picked is not offered */
  sowings=sowings.filter(s=>s.why||(s.units>TINY&&s.last>=s.first));
  const list=sowings.flatMap(s=>s.list),row=list.length?alone(e,list,c.row):null,own=inWeeks(row),a=E.s2d(ask.from),z=E.s2d(ask.to);
  const inside=weeks.map((w,i)=>i).filter(i=>weeks[i].start>=a&&weeks[i].start<=z),rate=total(inside,i=>own[i]+c.have[i])/Math.max(1,inside.length),short=ask.want?Math.max(0,ask.want-rate):0;
  const open=weeks.filter((w,i)=>w.start>=a&&w.start<=z&&!(own[i]+c.have[i]>TINY)).length;
  return {sowings,own,open,short,rate,every,n,units:total(own,x=>x),missed,each:ask.kind==='tower'&&sowings[0]?sowings[0].towers:0}}
 return {year,today,with:list=>build({...plan,plantings:[...plan.plantings,...list.map(x=>x.p)]}),get weeks(){return weeks},get eng(){return eng},day,crops,crop,places,propose,place,garden,lasts:(id,k)=>lasts(crop(id),k),
  index:d=>model.index(d),
  open:(id,kind)=>places(id).filter(g=>g.kind===kind),
  put(id,p){const run='run-'+(past.length+1);past.push(plan);plan={...plan,plantings:[...plan.plantings,...p.sowings.flatMap(s=>s.list.map(x=>({...x.p,run:{id:run,n:s.n}})))]};wake()},
  /* what is planned of it and not sown yet: those set out on one day in one garden are one sowing */
  next(id){const c=crop(id),sets=new Map();for(const x of c.list){const sow=x.r.sow||x.r.field;if(iso(sow)<today)continue;const b=eng.bedOf(x.p.bedId),k=x.p.date+'|'+(eng.spaceKind(b)==='bed'?b.gardenId:eng.spaceKind(b)),y=eng.yieldOf(x.p,x.r),had=sets.get(k);
    if(had){had.ids.push(x.p.id);had.beds.push(b.id);had.units+=y?y.units:0;had.last=x.r.last>had.last?x.r.last:had.last}else sets.set(k,{key:k,ids:[x.p.id],beds:[b.id],kind:eng.spaceKind(b),sow,plant:x.r.field,first:x.r.first,last:x.r.last,units:y?y.units:0,variety:x.p.varietyId})}
   return [...sets.values()].sort((a,b)=>a.sow-b.sow).map((s,k)=>({...s,n:k+1,towers:s.kind==='tower'?new Set(s.beds).size:0,crates:s.kind==='containers'?new Set(s.beds).size:0}))},
  /* the beds one of these sowings could move to on its own day, with the others in place */
  fits(id,ask,n){const key='fits'+JSON.stringify([id,{...ask,off:[...ask.off],out:[...ask.out]},n]);if(memo.has(key))return memo.get(key);
   const all=propose(id,ask).sowings,s=all.find(x=>x.n===n),rest=all.filter(x=>x!==s).flatMap(x=>x.list.map(y=>y.p)),e=build({...plan,plantings:[...plan.plantings,...rest]}),set=new Set(s.beds);
   for(const g of places(id).filter(g=>g.kind==='bed'&&!ask.off.has(g.id)))for(const b of plan.beds)if(b.gardenId===g.id&&b.active!==false&&!set.has(b.id)){const p={...s.list[0].p,id:'try',bedId:b.id,date:iso(s.plant)},r=e.calc(p);if(r&&!e.conflicts(p,r).length)set.add(b.id)}
   memo.set(key,set);return set},
  shift(ids,days,on){if(!on)past.push(plan);const w=new Set(ids);plan={...plan,plantings:plan.plantings.map(p=>w.has(p.id)?{...p,date:iso(add(E.s2d(p.date),days))}:p)};wake()},
  drop(ids){past.push(plan);const w=new Set(ids);plan={...plan,plantings:plan.plantings.filter(p=>!w.has(p.id))};wake()},
  varieties:id=>plan.varieties.filter(v=>v.cropId===id),
  undo(){if(past.length)plan=past.pop();wake()}}}
})();
