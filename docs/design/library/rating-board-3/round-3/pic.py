"""python3 pic.py cal [scale]: puts sys.css, <name>.css, ../redraw's data and small parts, kit.js and <name>.js together and pictures the board as <name>.png and <name>.webp.
Says what spills over its page and what is under 13 px (outside .tiny). Numbers: an element with data-m="3" gets the number 3 at its corner (data-mp="dx,dy" moves it)."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 else 1.5
r=lambda f:next((open(p,encoding="utf8").read() for p in (f,"../improve/"+f) if os.path.exists(p)),"")
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../rating-board-1/UI-rating-board-1.html')).group(0)
js=r(n+'.js');u=re.match(r'// uses ([\w ]+)',js);pre=''.join(r(x+'.js').split('/*board*/')[0]+'\n' for x in u[1].split()) if u else '';pcss=''.join(r(x+'.css') for x in u[1].split()) if u else ''
old=r('../redraw/kit.js').replace('src="ph/','src="../redraw/ph/')
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("../redraw/base.css")}\n{r("sys.css")}\n{pcss}{r(n+".css")}</style><body><script>{{{r("../redraw/data.js")}\n{old}\n{r("kit.js")}\n{pre}{js}\nif(!window.__own)placeMarks()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.lp,.p').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim()||e.closest('.mk'))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,34);if(!r.width)return;if(r.right>P.right-6*z||r.left<P.left+2*z)o.push(n+1+' side: '+t);if(r.bottom>P.bottom+1&&!p.closest('.one'))o.push(n+1+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'&&!e.closest('.clip'))o.push(n+1+' wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13&&!e.closest('.tiny'))o.push(n+1+' small: '+t)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,40)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2000,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(800)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').nth(int(os.environ.get('NTH','0'))).screenshot(path=n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv: os.remove(n+'-f.html')
i=Image.open(n+'.png').convert('RGB');i.save(n+'.webp',quality=86,method=6);print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
