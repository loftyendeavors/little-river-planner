from lib import *
import json
import sys
D=sys.argv[1]
JS=r"""D=>{const S=LRFSowView,A=LRFApp,E=LRFEngine,TM=LRFTrayMap,e=A.state.engine,N=LRFNursery,plan=A.state.plan,num=LRFUI.num;
A.state.date=E.s2d(D);
const all=S.figures().list.filter(l=>S.seen(l)&&!l.skipped), stock=A.stockNow(), own=(plan.lrfNext||{}).supplies||null;
const bedName=b=>{const g=e.gardenOf(b)||{};return [g.name,b.bed]};
const line=l=>({key:l.key,kind:l.kind,date:l.date,name:l.name,sub:l.sub,crop:l.crop.name.replace(/^Micro - /,''),variety:l.variety?l.variety.name:'',vid:l.variety?l.variety.id:'',amount:l.amount,unit:l.unit,trays:l.trays,perCell:l.batch?l.batch.seedsPerCell:null,plants:l.batch?l.batch.expectedPlants:null,cells:l.batch?l.batch.cells:null,rows:l.batch?l.batch.rowsSown:null,how:S.handling(l),want:l.estimate,
  onHand:(stock[l.stockKey+'|'+l.stockUnit]||{}).onHand||0,onOrder:(stock[l.stockKey+'|'+l.stockUnit]||{}).onOrder||0,kindOf:e.liveSow&&l.kind==='live'?e.liveSow(l.crop):null,
  to:(l.members||[]).map(m=>{const b=e.bedOf(m.p.bedId);return {bed:b?bedName(b):null,out:m.p.date,plants:m.r.plants,ready:m.p.liveTray?m.p.liveTray:null}}),demand:l.demand&&l.demand.name});
const dayOf=d=>{const L=all.filter(l=>l.date===d&&TM.inTrays(l)),t=TM.dayTrays(L),m=TM.materials(L,id=>N.mixEach(own,id),own&&+own.bagCuFt>0?+own.bagCuFt:N.BAG_CUFT);
  return {date:d,trays:t.trays.map(x=>({at:x.at,of:x.of,n:x.n,cells:x.cells,rows:x.rows,cols:x.cols,wool:x.wool,crops:x.crops,emptyFrom:x.emptyFrom,parts:x.parts.map(p=>({key:p.key,name:p.name,crop:p.crop,from:p.from,to:p.to,cells:p.cells,amount:p.amount,unit:p.unit,before:p.before,after:p.after}))})),rest:t.rest.map(line),mat:{...m,seeds:m.seeds},lines:L.map(line),live:all.filter(l=>l.date===d&&l.kind==='live').map(line)}};
const mon=LRFTrays.monday(D),wk=[...Array(7)].map((_,i)=>E.d2s(E.addDays(E.s2d(mon),i)));
const jobs=S.jobs().filter(j=>wk.includes(j.date)&&!j.skipped&&!j.passed&&S.seen(j)).map(j=>({date:j.date,section:j.section,name:j.name,sub:j.sub,crop:j.crop.name,garden:j.garden&&j.garden.name,trays:j.trays,plants:j.plants,pots:j.pots,containers:j.containers,how:S.handling(j,true),wool:j.members.some(m=>m.r.tw),nursery:j.members.some(m=>m.r.plannedSow&&m.r.sowing),beds:j.members.map(m=>{const b=e.bedOf(m.p.bedId);return b?bedName(b):null}),state:j.state,out:j.members[0].p.date,spec:j.members.map(m=>({inRow:m.r.c.inRow,rowSp:m.r.c.rowSp,rows:m.r.rows,len:m.r.physicalLength||m.r.len,layout:m.r.layout,plants:m.r.plants,next:null})),standing:j.section==='harden'||j.section==='plant'?(()=>{const s=TM.standing(S.figures().list,j.members.map(m=>m.p.id));return s.sowings.map(x=>({sown:x.line.date,part:x.part,at:x.trays.map(t=>t.at),ids:x.trays.map(t=>t.id),others:x.others.map(o=>o.name)}))})():null}));
const direct=all.filter(l=>l.kind==='direct'&&wk.includes(l.date)).map(l=>({...line(l),beds:l.members.map(m=>{const r=e.calc(m.p),b=e.bedOf(m.p.bedId);return {bed:bedName(b),ft:r.physicalLength||r.len||m.p.ft,amount:m.s&&m.s.amount,rows:r.rows||r.c.rows||null,inRow:r.c.inRow,rowSp:r.c.rowSp}})}));
const fw=d=>{const f=LRFCrewSheet.fieldWork(E.s2d(d));return {beds:f.beds.map(b=>({id:b.bed.id,bed:bedName(b.bed),jobs:b.jobs})),also:f.also.map(a=>({bed:bedName(a.bed),what:a.what})),picking:f.picking}};
LRFApp.setView('map');
const M=LRFMap,shapes=M.spaces().map(id=>M.shapeOf(id)).filter(x=>x&&x.placed).map(s=>{const b=e.bedOf(s.id),g=e.gardenOf(b)||{};return {id:s.id,x:s.x,y:s.y,rot:s.rot,W:s.W,L:s.L,round:!!s.round,garden:g.name,gtype:g.type,bed:b.bed,used:e.bedStatus(b,E.s2d(D)).crops.length>0}});
const row=A.seenEngine().benchDay(E.s2d(D));
return {farm:plan.settings.farm,today:D,mon,wk,days:Object.fromEntries(wk.map(d=>[d,dayOf(d)])),jobs,direct,field:Object.fromEntries(wk.map(d=>[d,fw(d)])),shapes,outs:plan.plantings.map(p=>{const r=e.calc(p);if(!r||!r.b||!e.removalOf)return null;const x=e.removalOf(p,r);if(!x||x.actual||!E.validDate(x.out)||E.d2s(x.out)!==D)return null;return {id:r.b.id,bed:bedName(r.b),crop:r.c.name,variety:r.c.vname,kind:x.kind,next:LRFWeek.nextHere?LRFWeek.nextHere(e,p,r,{rem:x}):''}}).filter(Boolean),picks:plan.plantings.map(p=>{const r=e.calc(p);if(!r||!r.b||!(r.harvestDays>0)||!e.pickingOn(p,r,E.s2d(D)))return null;return {id:r.b.id,bed:bedName(r.b),crop:r.c.name,variety:r.c.vname}}).filter(Boolean),fpp:M.feetPerPx(),bench:{total:row.total,cap:row.cap,harden:row.harden},bag:N.BAG_CUFT,bagName:N.BAG_NAME,mixEach:{t128:N.mixEach(own,'tray-128'),t72:N.mixEach(own,'tray-72')}}}"""
with sync_playwright() as p:
    b,g=app(p,D+"T07:00:00")
    g.wait_for_function("LRFApp.state.inventoryRead==='ready'",timeout=30000)
    d=g.evaluate(JS,D);json.dump(d,open(f'data-{D}.json','w'),indent=1)
    t=d['days'][D]
    print(d['farm'],d['bench'],d['bag'],d['mixEach']);print(json.dumps(t['mat'])[:1500])
    for l in t['lines']+t['live']:print(l['name'],'|',l['sub'],'|',l['rows'],l['cells'],l['perCell'],l['amount'],l['unit'],'|',l['how'],'| hand',l['onHand'],l['onOrder'],'|',[(x['bed'],x['out'],x['plants']) for x in l['to']],l['kindOf'])
    print('DIRECT');[print(x['date'],x['name'],x['sub'],x['amount'],x['how'],x['beds']) for x in d['direct']]
    print('JOBS');[print(j['date'],j['section'],j['name'],j['sub'],j['how'],j['beds'],j['nursery'],j['standing']) for j in d['jobs']]
    for k,v in d['field'].items():print(k,len(v['beds']),v['also'][:3],v['picking'],[ (b['bed'],b['jobs']) for b in v['beds']])
    print(len(d['shapes']))
    for w in d['wk']:
        x=d['days'][w];print(w,len(x['trays']),'trays',len(x['lines']),'lines',len(x['live']),'live')
    b.close()
