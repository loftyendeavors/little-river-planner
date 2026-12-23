"""python3 pic.py page.html out.png [scale]: puts the face in and pictures .sheet, says what spills"""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
src,out=sys.argv[1:3];sc=float(sys.argv[3]) if len(sys.argv)>3 else 1
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../rating-board-1/UI-rating-board-1.html'),encoding='utf8').read()).group(0)
t=src.replace('.html','-f.html');open(t,'w',encoding='utf8').write(open(src,encoding='utf8').read().replace('FACE',face))
CHECK='''()=>{const o=[];document.querySelectorAll('.p,.lp').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim())return;const r=e.getBoundingClientRect();if(!e.closest('.ch')&&r.right>P.right-6)o.push(n+1+' right: '+e.textContent.slice(0,40));if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+1+' wide: '+e.textContent.slice(0,40));if(!e.closest('.ls')&&r.bottom>P.bottom+1)o.push(n+1+' below: '+e.textContent.slice(0,30));if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+1+' small: '+e.textContent.slice(0,30))})});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=sc)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(t));await g.wait_for_timeout(700)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=out);await b.close()
asyncio.run(m())
