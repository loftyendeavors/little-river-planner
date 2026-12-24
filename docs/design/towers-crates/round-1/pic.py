"""python3 pic.py <board> [scale] [-k]: joins the kept bed card's kit (crop-card/round-11), t.css, t.js and <board>.js and pictures it as <board>.png.
Says what is cut, what is under 13 px, and on a phone what is pressed and under 48 px. -k keeps the page."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.27
K='../../crop-card/round-11/';r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
js='window.DAY=251;\n'+r('assets.js')+'\n'+r('crate-assets.js')+'\n'+'\n'.join(r(K+f) for f in('map/farm.js','kit0.js','kit.js','map/map.js','map/parts.js'))+'\n{\n'+r(K+'card.js')+'\n'+r('real.js')+'\n'+r('t.js')+'\n'+r(n+'.js')+'\n}'
css=face+''.join(r(K+f) for f in('base.css','sys.css','map/map.css','card.css'))+(r('../../print-outs/round-3/sheets.css') if n=='towers-4-planting' else '')+r('t.css')
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{css}</style><body><script>{js}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.bc,.pan,.ph1x,.scr1,.pg').forEach((p,n)=>{const P=p.getBoundingClientRect(),nm=p.className+n;p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim()||e.closest('.mk'))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,30);if(!r.width)return;if(r.right>P.right-6||r.left<P.left+6||r.bottom>P.bottom+1)o.push(nm+' | out: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(nm+' | wide: '+t);if(!p.matches('.pg')&&parseFloat(getComputedStyle(e).fontSize)<13)o.push(nm+' | small: '+t)})});
document.querySelectorAll('.ph1x').forEach((p,n)=>p.querySelectorAll('[data-p]').forEach(e=>{const r=e.getBoundingClientRect();if(r.width<47.5||r.height<47.5)o.push('phone '+(n+1)+' press '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.slice(0,20))}));
document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,50)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2000,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(3000)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv:os.remove(n+'-f.html')
i=Image.open(n+'.png');print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
