"""python3 pic.py <board> [scale]: puts the type, the kit, the Map drawing's code (map/), card.css, card.js and <board>.js together and pictures the board as <board>.png.
Says what spills over its card, what is under 13 px, and on a phone what is pressed and smaller than 48 px or closer than 8. -k keeps the page."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.27
r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
js='window.DAY=192;\n'+'\n'.join(r(f) for f in('map/farm.js','kit0.js','kit.js','map/map.js','map/parts.js'))+'\n{\n'+r('card.js')+'\n'+r(n+'.js')+'\n}'
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{r("sys.css")}\n{r("map/map.css")}\n{r("card.css")}</style><body><script>{js}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.bc').forEach((p,n)=>{const P=p.getBoundingClientRect(),nm=(p.querySelector('.nm')||p).textContent.slice(0,22);p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim()||e.closest('.mk'))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,30);if(!r.width)return;if(r.right>P.right-8||r.left<P.left+8)o.push(nm+' | side: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(nm+' | wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(nm+' | small: '+t)})});
document.querySelectorAll('.ph1x').forEach((p,n)=>{const a=[...p.querySelectorAll('[data-p]')].map(e=>[e,e.getBoundingClientRect()]).filter(x=>x[1].width);a.forEach(([e,r],i)=>{const t=(e.textContent.trim()||e.className.baseVal||e.className||'').slice(0,20);if(r.width<47.5||r.height<47.5)o.push('phone '+(n+1)+' press '+Math.round(r.width)+'x'+Math.round(r.height)+' '+t);a.slice(i+1).forEach(([f,q])=>{if(e.contains(f)||f.contains(e))return;const dx=Math.max(q.left-r.right,r.left-q.right),dy=Math.max(q.top-r.bottom,r.top-q.bottom);if(Math.max(dx,dy)<7.5&&!(e.dataset.p=='row'&&f.dataset.p=='row'))o.push('phone '+(n+1)+' close '+Math.max(dx,dy).toFixed(1)+' '+t+' / '+f.textContent.trim().slice(0,20))})})});
document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,60)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2000,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(1500)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv:os.remove(n+'-f.html')
i=Image.open(n+'.png');print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
