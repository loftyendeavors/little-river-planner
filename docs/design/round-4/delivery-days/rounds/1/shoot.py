"""python3 shoot.py [out folder] [script] [style] [picture of the page under the window]: laptop.png to laptop-3.png, phone.png to phone-3.png, device scale 2, from page.js + page.css.
The page under the window is Orders of ../../chef-and-orders/round-7: its own files are read, nothing there is changed.
With the polished Orders page: python3 shoot.py . page.js page.css ../orders/laptop.png. Run through: flock /tmp/chrome.lock"""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
a=[os.path.abspath(x) for x in sys.argv[1:]];os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
O=a[0] if a else '.';J=a[1] if len(a)>1 else 'page.js';S=a[2] if len(a)>2 else 'page.css';U='file://'+a[3] if len(a)>3 else '';R='../../chef-and-orders/round-7/'
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
css='\n'.join(r(R+f) for f in ['base.css','sys.css','grow.css','r2.css','o2.css','laptop.css'])+'\n'+r(S)
js='\n'.join(r(R+f) for f in ['kit0.js','kit.js','parts.js'])
orders=r(R+'pages.js').split('const B=(()=>')[0].replace('return{L,P1}','return{L,P1,or,dh,PG,WO,GK}')
CHECK='''()=>{const o=[];document.querySelectorAll('.win').forEach((p,n)=>{const P=p.getBoundingClientRect();o.push('window '+n+': '+P.width+' x '+P.height);p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=n+' '+(e.textContent||'').trim().slice(0,34);if(!r.width||e.closest('svg'))return;if(e.matches('.press')&&(r.height<47.5||r.width<47.5))o.push('KEY '+t+' '+r.width+'x'+r.height);if(e.children.length||!e.textContent.trim())return;if(r.right>P.right-6||r.left<P.left+4||r.bottom>P.bottom)o.push('past: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('wide: '+t);const k=e.closest('.press');if(k&&k!=e&&r.right>k.getBoundingClientRect().right-8)o.push('tight: '+t);if(parseFloat(getComputedStyle(e).fontSize)<14)o.push('small: '+t)})});return[...new Set(o)]}'''
t=f'/tmp/delivery-days/{os.getpid()}.html';base='file://'+os.path.abspath(R)+'/';os.makedirs('/tmp/delivery-days',exist_ok=True);os.makedirs(O,exist_ok=True)
open(t,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="{base}"><style>{face}\n{css}\nbody{{margin:0}}</style><body><script>const UNDER={U!r};{{{js}\n(()=>{{{r(R+"r2.js")}\n{r(R+"o2.js")}\n{orders}\n{r(J)}}})()}}</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2300,'height':1400},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+t);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(700)
    for l in await g.evaluate(CHECK):print(l)
    for s,f in (('.fr','laptop'),('.ph0','phone')):
      for i in range(await g.locator(s).count()):
        n=f'{O}/{f}{"-%d"%(i+1) if i else ""}.png';await g.locator(s).nth(i).screenshot(path=n,omit_background=True);print(n,Image.open(n).size)
    await b.close()
asyncio.run(m());os.remove(t)
