"""python3 shoot.py [start]: laptop.png and phone.png of page.js; with "start" round 2 (pests-and-diseases/page-round-2, its laptop's first screen and its phone) as start-laptop.png and start-phone.png.
Element shots at device scale 2. Lists what is cut, meets its neighbor, is under 13 px, or is a press under 48. Run through: flock /tmp/chrome.lock"""
import sys,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../..')+'/';r=lambda f:open(D+f,encoding='utf8').read()
start='start' in sys.argv;R='pests-and-diseases/page-round-2/';B=R if start else 'round-3/pests/';T='/tmp/pests-r3/';os.makedirs(T,exist_ok=True)
face=lambda n:f'@font-face{{font-family:"{n}";src:url(file://{D}../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}'
if start:
    css=''.join(r(R+f)+'\n' for f in ('base.css','sys.css','pests.css'));js=''.join(r(R+f)+'\n' for f in ('kit0.js','kit.js','pests.js'))+r(R+'page.js').split('const tile=')[0]+"\ndocument.body.innerHTML=`<div class='sheet' style='width:2300px'><div style='display:flex;gap:40px'>${PG({},'one')}${scr(phonePage)}</div></div>`;"
else:
    css=r('parts/parts.css')+r('round-3/pests/page.css');js=f'const PARTS="file://{D}parts/";'+r('parts/icons.js')+'\n'+r('parts/parts.js')+'\n{'+r('round-3/pests/page.js')+'}'
open(T+'page.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}{B}"><style>{face("IS")}\n{css}</style><body><script>{js if not start else "{"+js+"}"}</script>')
CHECK='''()=>{const o=[],box=x=>{const g=document.createRange();g.selectNodeContents(x);return g.getBoundingClientRect()};document.querySelectorAll('.lap,.ph').forEach(p=>{const P=p.getBoundingClientRect(),n=p.className,nav=p.querySelector('.nav')?.getBoundingClientRect().top??P.bottom;
p.querySelectorAll('.cd').forEach(e=>{const b=e.getBoundingClientRect();if(b.bottom>nav+1)o.push(n+' under the edge by '+Math.round(b.bottom-nav)+': '+e.textContent.slice(0,24));if(e.scrollHeight>e.clientHeight+1)o.push(n+' card too full by '+(e.scrollHeight-e.clientHeight)+': '+e.textContent.slice(0,24))});
const L=[...p.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()).map(e=>[e.textContent.trim().slice(0,24),box(e),e]);L.forEach(([t,b,e])=>{if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+' small: '+t);if(b.right>P.right-4)o.push(n+' out: '+t);const w=e.closest('.rk>div,.lk>div,.cd');if(w&&b.right>w.getBoundingClientRect().right+1)o.push(n+' wide: '+t)});
L.forEach((a,i)=>L.slice(i+1).forEach(b=>{if(a[2].closest('.nav')||b[2].closest('.nav'))return;const x=Math.min(a[1].right,b[1].right)-Math.max(a[1].left,b[1].left),y=Math.min(a[1].bottom,b[1].bottom)-Math.max(a[1].top,b[1].top);if(x>0&&y>5)o.push(n+' meet: '+a[0]+' / '+b[0])}));
p.querySelectorAll('.k').forEach(e=>{const b=e.getBoundingClientRect();if(b.width<48||b.height<48)o.push(n+' press under 48: '+e.textContent)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2400,'height':1200},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+T+'page.html');await g.evaluate('document.fonts.ready');await g.wait_for_timeout(500)
    if not start:
      for l in await g.evaluate(CHECK):print(l)
    for s,f in ((('.lp','start-laptop'),('.p.scr','start-phone')) if start else (('.lap','laptop'),('.ph','phone'))):
      q=f'{H}/{f}.png';await g.locator(s).first.screenshot(path=q);print(f,Image.open(q).size)
    await b.close()
asyncio.run(m())
