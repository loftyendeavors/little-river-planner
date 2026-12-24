"""python3 pic.py board-1 [scale]: type, kit, guide, route and the board's own file together, pictured as <board>.png. Says what is cut, wide or under 13 px."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 else 1.3
r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join(r(f) for f in('../round-1/kit0.js','../round-1/kit.js','route.js','voice.js','guide.js',n+'.js'))
open('/tmp/tour/'+n+'.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{os.getcwd()}/"><style>{face}\n{r("../round-1/base.css")}\n{r("../round-1/sys.css")}\n{r("guide.css")}\n{r("board.css")}</style><body><script>{{const RECT={r("../round-1/rects.json")};{js}\nplaceMarks()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.sheet *').forEach(e=>{if(e.closest('svg')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const t=e.textContent.trim().slice(0,40);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('wide '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push('small '+t)});document.querySelectorAll('.g-bar').forEach(b=>{if(b.scrollHeight>b.offsetHeight+1||b.scrollWidth>b.offsetWidth+1)o.push('bar spills '+b.textContent.slice(0,50))});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,50)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files','--disable-background-networking']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=sc)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file:///tmp/tour/'+n+'.html');await g.wait_for_timeout(900)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
asyncio.run(m())
from PIL import Image
i=Image.open(n+'.png');print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
