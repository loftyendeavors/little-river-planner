"""python3 pic.py <board> [scale] [-k]: puts the type, the kit, his farm, the frame, g.js and <board>.js together and pictures the board as <board>.png. Says what spills, what is under 13 px, which words touch in a map and which phone presses are under 48. -k keeps the page."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.35
r=lambda f:open(f,encoding='utf8').read() if os.path.exists(f) else ''
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join(r(f) for f in('farm.js','kit0.js','kit.js','bar.js','m.js','parts.js','g.js',n+'.js')).replace('src="ph/','src="../../library/rating-board-3/redraw/ph/')
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{r("sys.css")}\n{r("bar.css")}\n{r("map.css")}\n{r("setup.css")}</style><body><script>document.fonts.load("620 13px IS").then(()=>{{{js}}})</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.scr,.ph0,.tile').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||!e.textContent.trim()||e.closest('.mk')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,40);if(!r.width)return;if(r.right>P.right-4*z||r.left<P.left+2*z)o.push(n+' side: '+t);if(r.bottom>P.bottom+1)o.push(n+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+' wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+' small: '+t)});
p.querySelectorAll('svg.fm').forEach(s=>{const B=[...s.querySelectorAll('text')].map(t=>[t.getBoundingClientRect(),t.textContent]);for(let i=0;i<B.length;i++)for(let j=i+1;j<B.length;j++){const a=B[i][0],b=B[j][0];if(a.left<b.right-1&&b.left<a.right-1&&a.top+3*z<b.bottom-3*z&&b.top+3*z<a.bottom-3*z)o.push(n+' TOUCH '+B[i][1]+' / '+B[j][1])}})});
document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});document.querySelectorAll('.ph0 [data-p]').forEach(e=>{if(e.offsetHeight<48||e.offsetWidth<48)o.push('press '+e.offsetWidth+'x'+e.offsetHeight+' '+e.textContent.slice(0,20))});return[...new Set(o)].slice(0,60)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files','--disable-background-networking','--disable-sync','--disable-component-update']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(1800)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png',timeout=120000);await b.close()
asyncio.run(m())
if '-k' not in sys.argv:os.remove(n+'-f.html')
i=Image.open(n+'.png').convert('RGB');i.save(n+'.webp',quality=84,method=5);print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
