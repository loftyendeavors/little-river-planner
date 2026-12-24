import sys,json;sys.path.insert(0,'/tmp/mapw/src')
from app import run
JS='''()=>{const A=LRFApp,eng=A.state.engine,P=A.state.plan,E=LRFEngine,iso=d=>E.d2s?E.d2s(d):d.toISOString().slice(0,10),D=new Date(2027,6,8);
const doy=d=>d?Math.round((Date.UTC(d.getFullYear(),d.getMonth(),d.getDate())-Date.UTC(2027,0,1))/864e5):null;
const V=new Map(P.varieties.map(v=>[v.id,v]));
const out={gardens:P.gardens.map(g=>({id:g.id,n:g.name})),beds:P.beds.map(b=>({id:b.id,n:b.bed,g:b.gardenId,type:b.type,w:b.w,l:b.l,x:b.px.x,y:b.px.y,rot:b.px.rot})),pl:P.plantings.map(p=>{const r=eng.calc(p),v=V.get(p.varietyId),f=eng.footprint?eng.footprint(p,r):null,y=eng.yieldOf(p,r);return{id:p.id,b:p.bedId,c:(eng.crop(p.cropId)||{}).name,cid:p.cropId,k:eng.cropColor(eng.crop(p.cropId)),v:v&&v.name,a:doy(r.field),h:doy(r.first),e:doy(r.last),z:doy(r.out),s:doy(r.sow),pl:r.plants,rows:r.rows,ft:r.physicalLength,cap:r.cap,a0:f&&f.a0,a1:f&&f.a1,r:f&&f.rows,lb:y&&(y.total??y.amount??null)}}),
 status:Object.fromEntries(P.beds.map(b=>{const s=eng.bedStatus(b,D);return[b.id,{crops:s.crops.map(r=>r.planting.id),rest:s.resting}]}))};
const op=LRFSuccession.openings(eng,{empty:true});
out.op=op.map(o=>({b:o.bedId||(o.bed&&o.bed.id),from:doy(o.from),to:doy(o.to),ft:o.ft??o.len,keys:Object.keys(o).join()}));
out.survey={};
for(const [n,c] of [['carrot','carrot'],['radish','radish'],['bean','bean_bush'],['kale','kale'],['lettuce','lettuce_head']]){out.survey[n]=LRFDrag.survey({cropId:c},D).map(({bed,res})=>({b:bed.id,st:res.state,why:res.reason||res.text||res.why||res.msg||null,keys:Object.keys(res).join(),ft:res.r&&res.r.physicalLength,h:res.r&&doy(res.r.first),e:res.r&&doy(res.r.last)}))}
return out}'''
def s(g):
    d=g.evaluate(JS);json.dump(d,open('/tmp/mapw/dump.json','w'),ensure_ascii=False)
    print(d['pl'][30]);print(d['op'][:4],len(d['op']))
    for n,l in d['survey'].items():
        import collections;print(n,collections.Counter(x['st'] for x in l));print([x for x in l if x['st'] not in('ok',)][:6])
run(1707,842,s)
