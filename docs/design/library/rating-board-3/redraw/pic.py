"""python3 pic.py cal [scale]: puts <name>.js, kit.js, data.js, base.css and <name>.css together and pictures it as <name>.png; says what spills and what is under 13 px (outside .tiny)."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 else 1.5
r=lambda f:open(f,encoding='utf8').read() if os.path.exists(f) else ''
js=r(n+'.js');u=re.match(r'// uses (\w+)',js)  # a board can start from another one's parts
if u: js=r(u[1]+'.js').split('document.body.innerHTML')[0]+js
css=(r(u[1]+'.css') if u else '')+r(n+'.css')
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../rating-board-1/UI-rating-board-1.html')).group(0)
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{css}</style><body><script>{{{r("data.js")}\n{r("kit.js")}\n{js}}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.lp,.p').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim()||e.closest('.mk'))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,34);if(!r.width)return;if(r.right>P.right-6||r.left<P.left+2)o.push(n+1+' side: '+t);if(r.bottom>P.bottom+1)o.push(n+1+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'&&!e.closest('.clip'))o.push(n+1+' wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13&&!e.closest('.tiny'))o.push(n+1+' small: '+t)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,40)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2000,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(800)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
asyncio.run(m());os.remove(n+'-f.html');print(n,os.path.getsize(n+'.png')//1024,'KB')
