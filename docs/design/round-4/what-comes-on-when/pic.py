"""python3 pic.py: laptop.png, phone.png and phone-2.png (a number pressed) of page.js; "close": the check with louvers at 72, heater at 68, into /tmp; with "start" the older drawing's start-laptop.png and start-phone.png.
Element shots at device scale 2. Lists what is cut, too small, or a press under 48 on the phone. Run through: flock /tmp/chrome.lock"""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../..')+'/';r=lambda f:open(D+f,encoding='utf8').read();o='growing/round-1/';me='round-4/what-comes-on-when/'
start='start' in sys.argv;close='close' in sys.argv;T='/tmp/what-comes-on-when/';os.makedirs(T,exist_ok=True)
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('library/rating-board-1/UI-rating-board-1.html')).group(0)
own=r('growing/round-2/2-air.js') if start else r(me+'symbols.js')+'\n'+r(me+'page.js')
open(T+'page.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}{o}"><style>{face}\n{r(o+"base.css")}\n{r(o+"sys.css")}\n{r(o+"grow.css")}\n{r("growing/round-2/r2.css")}\n{"" if start else r(me+"page.css")}</style><body><script>{"window.TEST={v:72,vn:69,ht:68,hn:65};" if close else ""}{{{r(o+"kit0.js")}\n{r(o+"kit.js")}\n{r(o+"real.js")}\n{r(o+"parts.js")}\n(()=>{{{r("growing/round-2/r2.js")}\n{own}\n}})()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.fr,.ph0').forEach(p=>{const P=p.getBoundingClientRect(),n=p.className;p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,30);if(!r.width||!t||e.children.length)return;if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+' small: '+t);if(r.right>P.right-4||r.bottom>P.bottom)o.push(n+' out: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+' wide: '+t)});
p.querySelectorAll('.r3').forEach(w=>{const a=w.querySelector('.l3'),b=w.querySelector('.np,.sp').getBoundingClientRect();if(b.left<a.getBoundingClientRect().left)return;a.querySelectorAll('b,small').forEach(x=>{const g=document.createRange();g.selectNodeContents(x);if(g.getBoundingClientRect().right>b.left-6)o.push(n+' meets its key: '+x.textContent)});if(n=='ph0'&&(b.width<48||b.height<48))o.push('press under 48')})});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2400,'height':1200},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+T+'page.html');await g.evaluate('document.fonts.ready');await g.wait_for_timeout(500)
    if not start:
      for l in await g.evaluate(CHECK):print(l)
    a='start-' if start else '';O=T if close else H
    await g.locator('.fr').first.screenshot(path=f'{O}/{a}laptop.png');await g.locator('.ph0').first.screenshot(path=f'{O}/{a}phone.png');
    if not start:await g.locator('.ph0').nth(1).screenshot(path=f'{O}/phone-2.png')
    await b.close()
asyncio.run(m())
