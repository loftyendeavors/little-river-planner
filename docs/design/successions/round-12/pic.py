"""python3 pic.py [scale]: puts the type, the farm's look, the sowings and s12.js together and pictures the board. Says what spills and what is under 13 px."""
import re,os,sys,asyncio
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));sc=float(sys.argv[1]) if len(sys.argv)>1 else 1
r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
crest=re.search(r'const CREST=.*',r('../../farm-drawing/round-1/bar.js')).group(0)
js='\n'.join([crest]+[r('look/'+f+'.js') for f in('woods','land','look','farm','data2','gardens')]+[r('sow.js'),r('s12.js')]).replace('`ph/','`../../library/rating-board-3/redraw/ph/')
open('b-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("s12.css")}</style><body><script>Promise.all([500,640,700].map(w=>document.fonts.load(w+" 16px IS"))).then(()=>{{{js}}})</script>')
CK='''()=>{const o=[];document.querySelectorAll('.scr,.tile').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,40);if(r.right>P.right||r.left<P.left)o.push(n+' side '+t);if(r.bottom>P.bottom+1)o.push(n+' below '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+' wide '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+' small '+t)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,40)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files','--disable-background-networking','--disable-sync','--disable-component-update']);g=await b.new_page(viewport={'width':2440,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath('b-f.html'));await g.wait_for_selector('body[data-ok]',timeout=20000,state='attached');await g.wait_for_timeout(500)
    for l in await g.evaluate(CK):print(l)
    await g.locator('.sheet').screenshot(path='succ-r12-three-ways.png',timeout=120000);await b.close()
asyncio.run(m());os.remove('b-f.html')
