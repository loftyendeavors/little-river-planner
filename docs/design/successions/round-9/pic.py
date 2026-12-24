"""python3 pic.py b1 [scale]: puts the styles, the data, the parts and <name>.js together, pictures the board as out/<name>.png and says what spills or is too small."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 else 1.35
r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join([r('data.js'),r('farmbeds.js').replace('const BEDS=','const BEDS1='),'const ST0='+r('states.json')+';',r('kit0.js'),r('kit.js'),r('parts.js'),r(n+'.js')])
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{r("sys.css")}\n{r("succ.css")}</style><body><script>document.fonts.load("600 13px IS").then(()=>{{{js}\nplaceMarks()}})</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.scr,.ph1').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim()||e.closest('.mk'))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,40);if(!r.width)return;if(r.right>P.right-4*z||r.left<P.left+2*z)o.push(n+1+' side: '+t);if(r.bottom>P.bottom+1)o.push(n+1+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+1+' wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+1+' small: '+t)})});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(1200)
    for l in await g.evaluate(CHECK):print(l)
    os.makedirs('/tmp/succ-out',exist_ok=True);await g.locator('.sheet').screenshot(path=f'/tmp/succ-out/{n}.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv: os.remove(n+'-f.html')
print(n,Image.open(f'/tmp/succ-out/{n}.png').size,os.path.getsize(f'/tmp/succ-out/{n}.png')//1024,'KB')
