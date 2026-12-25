"""python3 shoot.py [page.js] : laptop.png (1707 x 842), phone.png and phone-2.png (390 x 844) alone, at device scale 2. Another page file as the first word saves to /tmp/leaned-and-lowered/.
Reads the parts, changes nothing there. Run through: flock /tmp/chrome.lock"""
import sys,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__));H=os.path.abspath(D+'/../../parts');r=lambda f:open(f,encoding='utf8').read()
js=sys.argv[1] if len(sys.argv)>1 else D+'/page.js';O=(D if len(sys.argv)<2 else '/tmp/leaned-and-lowered')+'/'
css=r(H+'/parts.css')+r(D+'/page.css');t=f'{D}/.page.html'
open(t,'w',encoding='utf8').write(f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;src:url(file://{H}/../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}{css}</style><body><script>const PARTS="file://{H}/";{r(H+"/icons.js")}
{r(H+"/parts.js")}
const PLANTS={r(D+"/plants/plants.json")};
{{{r(js)}}}</script>''')
CHECK='''()=>{const o=[];document.querySelectorAll('.lap,.ph').forEach(p=>{const id=p.className,P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{const s=(e.textContent||'').trim().slice(0,30),q=e.getBoundingClientRect();if(e.matches('.k')&&(q.height<47.5||q.width<47.5))o.push(id+' small key '+s+' '+q.width+'x'+q.height);if(!s||e.children.length||!q.width)return;if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(id+' under 13: '+s);if(q.right>P.right-6||q.bottom>P.bottom-6||q.left<P.left+4)o.push(id+' off the edge: '+s);if(!e.closest('svg')&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(id+' cut: '+s)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2840,'height':900},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+t);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(800)
    for l in await g.evaluate(CHECK):print(l)
    for c,f,n in (('.lap','laptop',0),('.ph','phone',0),('.ph','phone-2',1)):
        if await g.locator(c).count()>n:await g.locator(c).nth(n).screenshot(path=O+f+'.png',omit_background=True);print(f,Image.open(O+f+'.png').size)
    await b.close()
asyncio.run(m());os.remove(t)
