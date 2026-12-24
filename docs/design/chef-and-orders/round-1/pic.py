"""python3 pic.py <board> [scale]: puts the type, base.css, sys.css, shell.css, orders.css, kit0.js, kit.js, shell.js, parts.js, farmparts.js and <board>.js together and pictures the board
as <board>.png. Says what spills over, and what is under 13 px. -k keeps the page. Variety photos are board 3's (../../library/rating-board-3/redraw/ph)."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.35
r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join(r(f) for f in('kit0.js','kit.js','shell.js','parts.js','farmparts.js',n+'.js')).replace('src="ph/','src="../../library/rating-board-3/redraw/ph/')
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{r("sys.css")}\n{r("shell.css")}\n{r("orders.css")}</style><body><script>{{{js}\nplaceMarks();wid()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.fr,.ph0,.pp,.msg,.stp,.pan').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||!e.textContent.trim()||e.closest('.mk')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,40);if(!r.width)return;if(r.right>P.right-4*z||r.left<P.left+2*z)o.push(p.className+n+' side: '+t);if(r.bottom>P.bottom+1)o.push(p.className+n+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(p.className+n+' wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(p.className+n+' small: '+t)})});
document.querySelectorAll('.ph0').forEach((p,n)=>p.querySelectorAll('.prw,.pk2,.bk,.scb,.drs>div,[data-press],.c48,.c56,.pm .b,.mo span,.vc span,.t9,.x9').forEach(e=>{if(e.offsetHeight<48)o.push('phone '+n+' press under 48: '+e.offsetHeight+' '+e.textContent.slice(0,30))}));
document.querySelectorAll('.ph0').forEach((p,n)=>{const I=p.querySelector('.cf')||p.querySelector('.in'),P=p.getBoundingClientRect(),f=p.querySelector('.foot9,.nbar'),y=e=>Math.round(e.getBoundingClientRect().bottom-P.top);let m=0;[...I.children].forEach(e=>m=Math.max(m,y(e)));o.push('phone '+n+' content to '+m+' of '+(f?Math.round(f.getBoundingClientRect().top-P.top):844))});
document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,60)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2000,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(1300)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv:os.remove(n+'-f.html')
i=Image.open(n+'.png');print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
