"""python3 pic.py [try]: draws board.js as delivery-days.png and .webp (or try.js as /tmp/try.png). Says what is cut, spills, is under 13 px or a key under 48. Run through: flock /tmp/chrome.lock python3 pic.py"""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read();R='../../chef-and-orders/round-2/';T='try' in sys.argv
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
css='\n'.join(r(f) for f in [R+'base.css',R+'sys.css',R+'grow.css',R+'r2.css',R+'o2.css','look.css'])
js='\n'.join(r(R+f) for f in ['kit0.js','kit.js','parts.js'])
open('f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="{R}"><style>{face}\n{css}</style><body><script>{{{js}\n(()=>{{{r(R+"r2.js")}\n{r(R+"o2.js")}\nWORDS[3]="Houses & Fields";{r("page.js")}\n{r("try.js" if T else "board.js")}}})()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.fr,.ph0,.dgf').forEach((p,n)=>{const P=p.getBoundingClientRect(),cut=p.matches('.cut');p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=n+' '+(e.textContent||'').trim().slice(0,34);if(!r.width||e.closest('svg'))return;if(e.matches('.ky,.stp3,.d7 i,.wh,.bk,.gp>div:not(.cl1)')&&(r.height<47.5||r.width<47.5))o.push('KEY '+t+r.width+'x'+r.height);if(e.children.length||!t)return;if(r.right>P.right-6||r.left<P.left+4||(!cut&&r.bottom>P.bottom))if(!e.matches('.veil,.sh'))o.push('past: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('wide: '+t);if(e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<13)o.push('small: '+t)});const L=[...p.querySelectorAll('.lb')].map(e=>e.getBoundingClientRect());L.forEach((a,i)=>L.slice(i+1).forEach(b=>{if(a.left<b.right+8&&b.left<a.right+8&&a.top<b.bottom&&b.top<a.bottom)o.push(n+' labels touch')}))});document.querySelectorAll('.wk7 p,.fa b,.lap .cc').forEach(e=>{if(e.scrollWidth>e.parentElement.clientWidth)o.push('spill '+e.textContent)});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2400,'height':1200})
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath('f.html'));await g.wait_for_timeout(900)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='/tmp/try.png' if T else 'delivery-days.png');await b.close()
asyncio.run(m());os.remove('f.html')
if not T:
  i=Image.open('delivery-days.png').convert('RGB');i.save('delivery-days.webp',quality=88,method=6);print(i.size,os.path.getsize('delivery-days.png')//1024,'KB')
