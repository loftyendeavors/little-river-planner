"""python3 pic.py <board> [scale]: puts the type, base.css, sys.css, map.css, farm.js, kit0.js, kit.js, map.js, parts.js and <board>.js together and pictures the board as <board>.png.
Says what spills over its page and what is under 13 px outside the map. -k keeps the page."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.35
r=lambda f:open(f,encoding='utf8').read() if os.path.exists(f) else ''
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join(r(f) for f in('farm.js','kit0.js','kit.js','map.js','parts.js',n+'.js'))
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{r("sys.css")}\n{r("map.css")}</style><body><script>{{{js}}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.lp,.p').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim()||e.closest('.mk'))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,34);if(!r.width)return;if(r.right>P.right-4*z||r.left<P.left+2*z)o.push(n+1+' side: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'&&!e.closest('.clip'))o.push(n+1+' wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13&&!e.closest('.tiny'))o.push(n+1+' small: '+t)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,40)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2000,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(1500)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv:os.remove(n+'-f.html')
i=Image.open(n+'.png');print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
