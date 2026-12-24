"""python3 build.py: puts the kept drawings' data and parts, the pictures and the movement together as ../motion-r2-press-it.html. One file, nothing fetched."""
import re,os,base64,subprocess
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));KIT='/home/claude/shared/kit/';MAP='/home/claude/a-map/docs/design/library/rating-board-4/';SUC='/home/claude/a-succ/docs/design/successions/round-9/'
MAPC='081aeb4' # the Map's second drawing, as committed on design/map-board-4
mg=lambda f:subprocess.run(['git','-C','/home/claude/a-map','show',f'{MAPC}:docs/design/library/rating-board-4/'+f],capture_output=True,check=True).stdout
mt=lambda f:mg(f).decode()
r=lambda p:open(p,encoding='utf8').read();o=lambda f:r(os.path.join(H,f))
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(H+'/../../../library/rating-board-1/UI-rating-board-1.html')).group(0)
b64=lambda p:'data:image/webp;base64,'+base64.b64encode(open(p,'rb').read()).decode()
ph={f[:-5]:KIT+'ph/'+f for f in sorted(os.listdir(KIT+'ph')) if f.endswith('.webp')};open('/tmp/mo/land.webp','wb').write(mg('round-2/land.webp'));ph.update(land='/tmp/mo/land.webp',front=SUC+'farm-front.webp')
imgs=','.join(f'"{k}":"{b64(p)}"' for k,p in ph.items())
fix=lambda s:s.replace('src="ph/${k}.webp"','src="${IMG[k]}" draggable="false" alt=""').replace('href="../rating-board-3/redraw/ph/${k}.webp"','href="${IMG[k]}"').replace('href="land.webp"','href="${IMG.land}"').replace('href="farm-front.webp"','href="${IMG.front}"')
blob='const IMG=Object.fromEntries(Object.entries(IMGS).map(([k,v])=>{const s=atob(v.split(",")[1]),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return[k,URL.createObjectURL(new Blob([a],{type:"image/webp"}))]}));'
kit0=fix(r(KIT+'kit0.js'));kit=r(KIT+'kit.js').split('// every data-m')[0]+'const M=()=>"";'
farm='const FARM2=(()=>{'+mt('farm.js')+mt('round-2/money.js')+kit0+kit+'const crest=()=>"",star=()=>"",bar=()=>"";'+fix(mt('round-2/m.js'))+fix(mt('round-2/parts.js'))+'\nreturn{farmMap,sheetBox,sheet,box,BED,PLA,INB,BY,GARD,GB,JD,PF,R,NAMES,OPENC,onDate,till,gardenDay,colorOf,tw,FIT,REV,DEFS,OPN,crateRect,CR}})();'
suc='const SX=(()=>{'+kit+r(SUC+'farmbeds.js').replace('const BEDS=','const BEDS1=')+'\nconst ST0='+r(SUC+'states.json')+';'+fix(r(SUC+'parts.js')).split('// way 2')[0]+'\nreturn{farm,planWk,newWk,ST0,HB,BEDS1}})();'
js='\n'.join([f'const IMGS={{{imgs}}};{blob}',r(KIT+'data.js'),kit0,o('core.js'),o('kit.js'),farm,suc,o('jobs.js'),o('field.js'),o('phone.js'),o('laptop.js'),o('page.js')])
html=f'''<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Movement, round 2</title><style>{face}
{r(KIT+"base.css")}
{r(KIT+"sys.css")}
{o("style.css")}</style><body><div class="strip"></div><div class="wrap"><div class="stage" id="lap"></div><div class="beside" hidden></div><div class="stage" id="pho"></div></div><script>{{{js}
Object.assign(window,{{ACT,WEEK,poBack,counts,Sp,mom:mom,goL,goP,boxIn,setRM:v=>{{RM=v}},say1,MAP:()=>({{F,PF,LGS}}),garden,BYB:i=>FARM2.BY[i],SBG:g=>sbx(g),tlv:()=>TZ&&TZ.now(),st:()=>({{lpage,ptab,GL,GDN,HS,SU,ADD,donOff,fingers,PO:PO&&PO.d,CARDS:CARDS.length,SC:!!SC,TU,MK}})}})}}</script></body></html>'''
open(H+'/../motion-r2-press-it.html','w',encoding='utf8').write(html);print(len(html)//1024,'KB')
