"""python3 pic.py farm: draws the farm (July 8, January 11) from the Map's shared look into pics/. python3 pic.py [scale]: draws board.png, checks it, and writes press.html."""
import sys,os,re,json,asyncio,base64,io
from playwright.async_api import async_playwright
from PIL import Image,ImageFilter
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H+'/../round-2');import pic as p2
W={k:os.path.abspath(v) for k,v in p2.where().items()};FACE=p2.FACE;CUKE=os.path.abspath('../../library/rating-board-2/pictures/cuke.webp');os.chdir(H)
K='/home/claude/shared/kit/farmlook/';r=lambda f:open(f,encoding='utf8').read()
ARG=dict(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
async def farm():
  kit='\n'.join(r(K+f) for f in('woods.js','land.js','look.js','farm.js','data2.js','gardens.js'))
  async with async_playwright() as p:
    b=await p.chromium.launch(**ARG);g=await b.new_page();open('f.html','w').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{FACE}</style><body><script>{kit}</script>');await g.goto('file://'+H+'/f.html')
    for n,d in(('farmjul',188),('farmjan',11)):
      u=await g.evaluate("async D=>{await document.fonts.load('640 15px IS');CanvasRenderingContext2D.prototype.fillText=()=>{};const c=document.createElement('canvas');const r=farmPic(c,{W:1707,H:842,s:1.08,x:(853.5-390)/1.08,y:(421-36)/1.08,dpr:2,ground:'sage',D});if(r&&r.then)await r;await new Promise(r=>setTimeout(r,500));return c.toDataURL()}",d)
      i=Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB');i.save(f'pics/{n}.webp',quality=80,method=6);print(n,i.size,os.path.getsize(f'pics/{n}.webp')//1024,'KB')
    await b.close();os.remove('f.html')
  c=Image.open(CUKE).convert('RGB').crop((38,8,98,274));px=c.load();m=Image.new('L',c.size)
  for y in range(c.height):
    for x in range(c.width):
      R,G,B=px[x,y];m.putpixel((x,y),max(0,min(255,int((165-(R+B)/2)*4))))
  bb=m.getbbox();c=c.crop(bb);m=m.crop(bb).filter(ImageFilter.GaussianBlur(.6));a=c.convert('RGBA');a.putalpha(m);a.save('pics/cukeone.webp',quality=92);l=c.convert('L').convert('RGBA');l.putalpha(m);l.save('pics/cukegray.webp',quality=92);print('cucumber',c.size)
CHECK='''()=>{const o=[],R=e=>{const q=document.createRange();q.selectNodeContents(e);return q.getBoundingClientRect()},hit=(a,b)=>a.right>b.left+1&&b.right>a.left+1&&a.bottom>b.top+1&&b.bottom>a.top+1;document.querySelectorAll('.sheet>.lap .lc,.sheet>.lap .bar,.ph,.six>div,.mini .dr.op').forEach(p=>{const Q=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{if(e.tagName=='STYLE'||![...e.childNodes].some(c=>c.nodeType==3&&c.data.trim())||e.closest('.dr:not(.op)'))return;const b=R(e),s=e.closest('svg'),f=parseFloat(getComputedStyle(e).fontSize)*(s?s.clientWidth/300:1);if(!b.width)return;if(b.right>Q.right-6||b.left<Q.left-1)o.push('SIDE '+e.textContent.slice(0,40));if(f<13)o.push('small '+f.toFixed(1)+' '+e.textContent)})});
const L=document.querySelector('.sheet>.lap'),z=L.getBoundingClientRect(),T=[...L.querySelectorAll('.tg')].map(t=>[t.textContent,t.querySelector('button').getBoundingClientRect()]);const beds=BEDS.map(([n,q])=>[n,{left:z.left+X(q[0]),top:z.top+Y(q[1]),right:z.left+X(q[0]+q[2]),bottom:z.top+Y(q[1]+q[3])}]);T.forEach(([n,a],i)=>{T.slice(i+1).forEach(([m,b])=>hit(a,b)&&o.push('LABELS MEET '+n+' / '+m));beds.forEach(([m,b])=>hit(a,b)&&o.push('LABEL ON '+m+': '+n));if(a.right>z.right-10||hit(a,L.querySelector('.lc').getBoundingClientRect()))o.push('LABEL AT EDGE '+n)});
TAG.forEach(t=>{for(let i=1;i<t.d.length;i++){const a=t.d[i-1],b=t.d[i],s={left:z.left+X(Math.min(a[0],b[0]))-1,right:z.left+X(Math.max(a[0],b[0]))+1,top:z.top+Y(Math.min(a[1],b[1]))-1,bottom:z.top+Y(Math.max(a[1],b[1]))+1};T.forEach(([n,q],k)=>TAG[k]!=t&&hit(s,q)&&o.push('LINE OVER LABEL '+t.t+' / '+n));if(i<t.d.length-1)beds.forEach(([m,q])=>hit(s,q)&&o.push('LINE OVER '+m+': '+t.t))}});
document.querySelectorAll('.lc').forEach(l=>{const n=l.querySelector('.now'),t=l.querySelector('.then');if(n&&t){const g=t.getBoundingClientRect().top-n.lastElementChild.getBoundingClientRect().bottom;if(g<4)o.push('PANEL FULL '+n.innerText.slice(0,30)+' '+Math.round(g))}});document.querySelectorAll('img').forEach(i=>i.naturalWidth||o.push('no picture '+i.src.slice(0,60)));return[...new Set(o)]}'''
BEDS=[["Front Field North",[502,48,219,66]],["Front Field South",[502,133,219,66]],["FF Ext North",[750,53,66,49]],["Front Field Extension",[751,126,108,44]],["Berry Patch",[68,184,150,68]],["Berry Patch Small",[226,184,68,68]],["Pool Garden",[59,398,74,191]],["Hill Garden",[239,396,68,235]],["Dahlia Garden",[769,297,89,97]],["Glass GH North",[938,213,111,63]],["Glass GH Front",[937,300,38,100]],["Glass GH East",[1036,309,77,92]],["Glass GH South",[968,418,80,22]],["Cuke Tunnel",[801,490,35,120]],["House A",[848,490,78,120]],["Towers",[934,490,22,121]],["House B",[968,491,60,120]],["Raspberries",[1035,475,29,128]],["Crates",[853,646,191,51]]]
def pics(embed):
  src=r('today.js')+r('board.js');use={k for k in W if re.search(rf"\b{re.escape(k)}\b",src)}
  P={**{k:W[k] for k in use},**{k:f'{H}/pics/{k}.webp' for k in('farmjul','farmjan','cukeone','cukegray')}}
  if embed:P={k:'data:image/webp;base64,'+base64.b64encode(open(v,'rb').read()).decode() for k,v in P.items() if k in('farmjul','cukeone','cukegray','chameleon','deltastar','salanova','sunorange','kardinata')}
  i=Image.open('pics/cukeone.webp');return f'const PIC={json.dumps(P)},CW={i.width/i.height:.4f};'
async def board(sc):
  open('b.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{FACE}{r("today.css")}{r("board.css")}</style><body><script>{pics(0)}const BEDS={json.dumps(BEDS)};{r("today.js")}{r("board.js")}</script>')
  open('press.html','w',encoding='utf8').write(f'<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Today, to press</title><style>{FACE}{r("today.css")}html,body{{min-height:100%}}body:not(.small){{overflow:hidden}}</style></head><body><script>{pics(1)}{r("today.js")}{r("app.js")}</script></body></html>')
  async with async_playwright() as p:
    b=await p.chromium.launch(**ARG);g=await b.new_page(viewport={'width':1800,'height':1200},device_scale_factor=sc);g.on('pageerror',lambda e:print('ERROR',e))
    await g.goto('file://'+H+'/b.html');await g.wait_for_timeout(600)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='board.png');await b.close();os.remove('b.html')
  i=Image.open('board.png');print(i.size,'press.html',os.path.getsize('press.html')//1024,'KB')
asyncio.run(farm() if 'farm' in sys.argv else board(float(sys.argv[1]) if len(sys.argv)>1 else 1))
