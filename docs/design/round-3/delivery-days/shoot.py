"""python3 shoot.py start|new|<sketch.js>: shots of the laptop frame and the phone alone, device scale 2.
start: the round 3 drawing as start-laptop.png and start-phone.png. new: page.js + page.css as laptop.png, phone.png and phone-2.png. A sketch goes to /tmp/delivery-days/<name>-laptop.png and -phone.png.
Reads the frame and shared styles from ../../chef-and-orders/round-2, changes nothing there. Run through: flock /tmp/chrome.lock"""
import sys,re,os,asyncio,json
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
W=sys.argv[1];R='../../chef-and-orders/round-2/';D='../../delivery-windows/round-3/'
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
css='\n'.join(r(R+f) for f in ['base.css','sys.css','grow.css','r2.css','o2.css'])+'\n'+r(D+'look.css')
js='\n'.join(r(R+f) for f in ['kit0.js','kit.js','parts.js'])
if W=='start':
    b=r(D+'board.js').split('// the line on Orders')[0]
    page=r(D+'page.js')+'\n'+b+'\ndocument.body.innerHTML=`<div class="sheet">${lapP(S0,{})}${P(S0)}</div>`';out=('start-laptop.png','start-phone.png')
elif W=='new':
    css+='\n'+r('page.css');page=r('page.js');out=('laptop.png','phone.png','phone-2.png')
else:
    n=os.path.splitext(os.path.basename(W))[0];c=os.path.splitext(W)[0]+'.css'
    css+='\n'+(r(c) if os.path.exists(c) else '');page=r(W);out=(f'/tmp/delivery-days/{n}-laptop.png',f'/tmp/delivery-days/{n}-phone.png')
CHECK='''()=>{const o=[];document.querySelectorAll('.fr,.ph0').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=n+' '+(e.textContent||'').trim().slice(0,34);if(!r.width||e.closest('svg'))return;if(e.matches('.ky,.stp3,.stp3 i,.d7 i,.bk,.press,.phd>i')&&(r.height<47.5||r.width<47.5))o.push('KEY '+t+' '+r.width+'x'+r.height);if(e.children.length||!t)return;if(r.right>P.right-6||r.left<P.left+4||r.bottom>P.bottom)o.push('past: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('wide: '+t);if(e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<13)o.push('small: '+t)})});return[...new Set(o)]}'''
t=f'/tmp/delivery-days/{os.getpid()}.html';base='file://'+os.path.abspath(R)+'/'
os.makedirs('/tmp/delivery-days',exist_ok=True)
open(t,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="{base}"><style>{face}\n{css}\nbody{{margin:0}}</style><body><script>{{{js}\n(()=>{{{r(R+"r2.js")}\n{r(R+"o2.js")}\nWORDS[3]="Houses & Fields";{page}}})()}}</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2400,'height':1400},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+t);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(700)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.fr').first.screenshot(path=out[0],omit_background=True);await g.locator('.ph0').first.screenshot(path=out[1],omit_background=True)
    if len(out)>2:await g.locator('.ph0').nth(1).screenshot(path=out[2],omit_background=True)
    await b.close()
asyncio.run(m());os.remove(t)
from PIL import Image
for f in out:print(f,Image.open(f).size)
