"""python3 build.py: puts the kept drawings' data and parts, the pictures and the movement together as ../motion-1-press-it.html. One file, nothing fetched."""
import re,os,base64,io
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));KIT='/home/claude/shared/kit/';MAP='/home/claude/a-map/docs/design/library/rating-board-4/';SUC='/home/claude/a-succ/docs/design/successions/round-9/'
r=lambda p:open(p,encoding='utf8').read();o=lambda f:r(os.path.join(H,f))
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(H+'/../../../library/rating-board-1/UI-rating-board-1.html')).group(0)
b64=lambda p:'data:image/webp;base64,'+base64.b64encode(open(p,'rb').read()).decode()
ph={f[:-5]:KIT+'ph/'+f for f in sorted(os.listdir(KIT+'ph')) if f.endswith('.webp')};ph.update(ground=MAP+'ground.webp',front=SUC+'farm-front.webp')
imgs=','.join(f'"{k}":"{b64(p)}"' for k,p in ph.items())
fix=lambda s:s.replace('src="ph/${k}.webp"','src="${IMG[k]}" draggable="false" alt=""').replace('href="../rating-board-3/redraw/ph/${k}.webp"','href="${IMG[k]}"').replace('href="ground.webp"','href="${IMG.ground}"').replace('href="farm-front.webp"','href="${IMG.front}"')
blob='const IMG=Object.fromEntries(Object.entries(IMGS).map(([k,v])=>{const s=atob(v.split(",")[1]),a=new Uint8Array(s.length);for(let i=0;i<s.length;i++)a[i]=s.charCodeAt(i);return[k,URL.createObjectURL(new Blob([a],{type:"image/webp"}))]}));'
kit0=fix(r(KIT+'kit0.js'));kit=r(KIT+'kit.js').split('// every data-m')[0]+'const M=()=>"";'
farm='const FARM=(()=>{'+kit+r(MAP+'farm.js')+fix(r(MAP+'map.js'))+fix(r(MAP+'parts.js'))+'\nreturn{farm,BED,PLA,INB,BY,GARD,JD,PALE,OPENC,OPENT,inkOn,box,till,closeNames,names,GNAMES,GN,vt,txt,tw,DCALL,HS,FIT,phot,note,lead,add(a){const p={b:a[0],c:a[1],v:a[2],k:a[3],a:a[4],h:a[5],e:a[6],s:a[7],a0:a[8],a1:a[9],r:a[10],ft:a[11],n:a[12],ph:a[13]};PLA.push(p);return p},del(p){PLA.splice(PLA.indexOf(p),1)}}})();'
suc='const SX=(()=>{'+kit+r(SUC+'farmbeds.js').replace('const BEDS=','const BEDS1=')+'\nconst ST0='+r(SUC+'states.json')+';'+fix(r(SUC+'parts.js')).split('// way 2')[0]+'\nreturn{farm,planWk,newWk,ST0,HB,BEDS1}})();'
js='\n'.join([f'const IMGS={{{imgs}}};{blob}',r(KIT+'data.js'),kit0,o('core.js'),o('kit.js'),farm,suc,o('jobs.js'),o('phone.js'),o('laptop.js'),o('page.js')])
html=f'''<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><title>Movement, round 1</title><style>{face}
{r(KIT+"base.css")}
{r(KIT+"sys.css")}
{o("style.css")}</style><body><div class="strip"></div><div class="wrap"><div class="stage" id="lap"></div><div class="beside" hidden></div><div class="stage" id="pho"></div></div><script>{{{js}
Object.assign(window,{{ACT,WEEK,poBack,counts,mom:mom,goL,goP,layer,setRM:v=>{{RM=v}},st:()=>({{lpage,ptab,ML:ML&&ML.n,HS,SU,ADD,donOff,fingers,PO:PO&&PO.d,SHT:!!SHT,SC:!!SC,TU,MM}})}})}}</script></body></html>'''
open(H+'/../motion-1-press-it.html','w',encoding='utf8').write(html);print(len(html)//1024,'KB')
