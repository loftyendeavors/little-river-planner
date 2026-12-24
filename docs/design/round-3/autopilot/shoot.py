"""python3 shoot.py [start|states]: laptop.png and phone.png of page.js; with "states" the board states.png and states.webp (states.js after page.js); with "start" the older drawing (growing/round-2/1-autopilot.js) as start-laptop.png and start-phone.png.
Element shots at device scale 2. Lists what is cut, meets its neighbor, is under 13 px, or is a press under 48 on the phone. Run through: flock /tmp/chrome.lock"""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../..')+'/';r=lambda f:open(D+f,encoding='utf8').read();o='growing/round-1/';me='round-3/autopilot/'
start='start' in sys.argv;states='states' in sys.argv;T='/tmp/autopilot-r3/';os.makedirs(T,exist_ok=True)
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('library/rating-board-1/UI-rating-board-1.html')).group(0)
d14=r('water-and-steering/source/dosa/d14.svgpart').replace('`',"'")
own=r('growing/round-2/1-autopilot.js') if start else r('round-3/what-comes-on-when/symbols.js')+'\n'+r(me+'page.js')+('\n'+r(me+'states.js') if states else '')
open(T+'page.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}{o}"><style>{face}\n{r(o+"base.css")}\n{r(o+"sys.css")}\n{r(o+"grow.css")}\n{r("growing/round-2/r2.css")}\n{"" if start else r(me+"page.css")}</style><body><script>{{const D14=`{d14}`;{r(o+"kit0.js")}\n{r(o+"kit.js")}\n{r(o+"real.js")}\n{r(o+"parts.js")}\n(()=>{{{r("growing/round-2/r2.js")}\n{own}\n}})()}}</script>')
CHECK='''()=>{const o=[],box=x=>{const g=document.createRange();g.selectNodeContents(x);return g.getBoundingClientRect()};document.querySelectorAll('.fr,.ph0').forEach(p=>{const P=p.getBoundingClientRect(),n=p.className;p.querySelectorAll('*').forEach(e=>{const t=(e.textContent||'').trim().slice(0,30);if(!t||e.children.length||e.closest('svg'))return;const r=box(e);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+' small: '+t);if(r.right>P.right-4||r.bottom>P.bottom)o.push(n+' out: '+t)});
const L=[...p.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()&&!e.closest('svg')).map(e=>[e.textContent.trim().slice(0,24),e.closest('.k,.K,.ch3 b')?e.closest('.k,.K,.ch3 b').getBoundingClientRect():box(e)]);
L.forEach((a,i)=>L.slice(i+1).forEach(b=>{const x=Math.min(a[1].right,b[1].right)-Math.max(a[1].left,b[1].left),y=Math.min(a[1].bottom,b[1].bottom)-Math.max(a[1].top,b[1].top);if(x>-5&&y>4)o.push(n+' meet: '+a[0]+' / '+b[0])}));
p.querySelectorAll('.w,.pc').forEach(w=>{if(w.scrollHeight>w.clientHeight+1)o.push(n+' tall by '+(w.scrollHeight-w.clientHeight))});if(n=='ph0'){p.querySelectorAll('.K,.pk .k,.phd>i').forEach(e=>{const b=e.getBoundingClientRect();if(b.width<48||b.height<48)o.push('press under 48: '+e.textContent)});const a=[...p.querySelectorAll('.in>.pc')].pop().getBoundingClientRect(),b=p.querySelector('.pk').getBoundingClientRect();o.push('phone: '+Math.round(b.top-a.bottom)+' px between the last card and the keys')}});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2400,'height':1200},device_scale_factor=1.25 if states else 2)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+T+'page.html');await g.evaluate('document.fonts.ready');await g.wait_for_timeout(500)
    if not start:
      for l in await g.evaluate(CHECK):print(l)
    if states:
      q=H+'/states.png';await g.locator('.sheet').screenshot(path=q);await b.close();i=Image.open(q).convert('RGB');i.save(H+'/states.webp',quality=88);print('states',i.size);return
    a='start-' if start else ''
    for s,f in (('.fr','laptop'),('.ph0','phone')):
      q=f'{H}/{a}{f}.png';await g.locator(s).first.screenshot(path=q);print(a+f,Image.open(q).size)
    await b.close()
asyncio.run(m())
