"""python3 planner/build.py: planner-press-it.html, all six pages in one self-contained file for laptop and phone."""
import sys,os,json,re;sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))+'/..')
import pic
rd=pic.rd;b64=pic.b64;F='../../../../fonts/'
farm=''.join(rd('farm/'+f)+'\n' for f in('woods.js','land.js','look.js','farm.js','data2.js','gardens.js'));keys=set(re.findall(r'"ph":"(\w+)"|ph:\'(\w+)\'',farm));keys={a or b for a,b in keys}
have={os.path.basename(f)[:-5]:f for f in pic.glob.glob(pic.KIT+'*.webp')};use={k for k in have if re.search(rf'["\']{k}["\']',farm) or re.search(rf'[`\n]{k}\|',rd('season.js'))}
PH={k:b64(have[k],'image/webp') for k in sorted(use)};CUT={k:b64(f'pics/{k}.webp','image/webp') for k in('cuke','mellow','contessa','goldstar','chameleon','gatsbi','plant-expertise','fennel','plant-basil')}
b=rd('b.js');b=b[b.index('const FAMC='):b.index('const row=')]
# the season band keeps the family's calm colors
ho=rd('planner/family/houses.js')
for x,y in((".12,'#e2946f'","o.full?.94:.12,o.full?'#86b06a':'#e2946f'"),(".58,'#86b06a'","o.full?.94:.58,'#86b06a'")):
  assert x in ho;ho=ho.replace(x,y)
fam='const FAM=(()=>{'+rd('planner/family/lib.js')+'\n'+rd('planner/family/trays.js')+'\nconst nur=(()=>{'+rd('planner/family/nursery.js')+'\nreturn{bench,DIM,need}})(),hou=(()=>{'+ho+'\nreturn{scene,shell,bush,Z,Z7,DRY,GY,LX,RX,STAR}})(),cro=(()=>{'+rd('planner/family/crops.js')+'\nreturn{stream,ST,famOf}})();return{tray,sprite,PAINT,nur,hou,cro}})();'
fam=fam.replace('return{tray,sprite','const har=(()=>{'+rd('planner/family/geo.js')+'\n'+rd('planner/family/beds.js')+'\n'+rd('planner/family/harvest.js')+'\nreturn{GEO,garden,cukeI}})(),ord=(()=>{'+rd('planner/family/orders.js')+'\nreturn{paper,rail}})();return{tray,sprite').replace('PAINT,nur,hou,cro}','PAINT,nur,hou,cro,har,ord}').replace('class=\"abs\" style=\"','style=\"position:absolute;')
# the Map part's engine, as it stands; only what is named here differs
def eng(f,*ch):
  t=rd('planner/map/'+f)
  for x,y in ch:
    assert x in t,x;t=t.replace(x,y)
  return t
ui=eng('ui.js');ui=ui[:ui.index('const NARROW=')]
engine='const MP=(()=>{const REV={};'+eng('core.js')+'\n'+eng('view.js',("this.w.postMessage({t:'plan',PLA})","this.w.postMessage({t:'plan',PLA,OPN})"))+'\n'+eng('desk.js',('122+Math.max(0,(H-L.h)/2.6)','30+Math.max(0,(H-L.h)/2)'),('(V.mw-412)','(V.mw-780)'))+'\n'+ui+'\nconst PHB={};ACT.esc=null;return{ST,View,Desk,GO,PHB,canTake,use:k=>{CUR=LAP=k}}})();'
paint=eng('paint.js',("m.PLA.forEach(p=>PLA.push(p));","m.PLA.forEach(p=>PLA.push(p));OPN.length=0;m.OPN.forEach(o=>OPN.push(o));"))
font='@font-face{font-family:BG;font-weight:200 800;font-stretch:75% 100%;src:url('+b64(F+'bricolage-grotesque-latin-standard-normal.woff2','font/woff2')+')}@font-face{font-family:IS;font-weight:400 700;font-stretch:75% 100%;src:url('+b64(F+'instrument-sans-latin-standard-normal.woff2','font/woff2')+')}'
open('planner-press-it.html','w',encoding='utf8').write(f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Little River</title><style>{font}{rd("planner/planner.css")}</style></head><body><script id="draw">{farm}</script><script id="paint">{paint}</script><script>const PH={json.dumps(PH)},CUT={json.dumps(CUT)},IMG={{}};\n{engine}\n{rd("season.js")}\n{b}\n{fam}\n{rd("planner/pages.js")}\n{rd("planner/planner.js").replace("/*FARM*/",rd("planner/farm.js")+rd("planner/harvest.js")+rd("planner/timeline.js")+rd("planner/scout.js"))}</script></body></html>')
print(len(PH),'photos',os.path.getsize('planner-press-it.html')//1024,'KB')
