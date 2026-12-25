"""flock /tmp/chrome.lock python3 shoot.py start|new : element shots at device scale 2, from the shared parts (../../parts).
start: the first laptop and phone of ../../scout-setup/round-3/library.js as start-laptop.png and start-phone.png.
new: crops.js + page.js + page.css as laptop.png, laptop-2.png (later: one crop's varieties), phone.png, phone-2.png."""
import sys,os,re,asyncio
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));P=os.path.normpath(H+'/../../parts');S=os.path.normpath(H+'/../../scout-setup/round-3')
r=lambda f:open(f,encoding='utf8').read();new=sys.argv[1]!='start'
# photos: ../../photos/<id>.webp by ../../photos/names.json; 1: on a white ground
import json
Q=os.path.normpath(H+'/../../photos')
def photos():
    ids=json.loads(r(Q+'/names.json'));out={}
    for n,i in ids.items():
        f=f'{Q}/{i}.webp'
        if not os.path.exists(f):continue
        m=Image.open(f).convert('RGB');w,h=m.size;out[n]=['file://'+f,int(sum(min(m.getpixel(c))>244 for c in ((3,3),(w-4,3),(3,h-4),(w-4,h-4)))>=3 and min(m.getpixel((w//2,3)))>244)]
    return out
if new:D,css,src=H,r(H+'/page.css'),f'window.WAYB={int(sys.argv[1]=="band")};const PHOTO={json.dumps(photos())};'+r(H+'/crops.js')+'\n'+r(H+'/page.js');out=[('.lap',0,'laptop'),('.lap',1,'laptop-2'),('.ph',0,'phone'),('.ph',1,'phone-2')]
else:
    lib=r(S+'/library.js');D,css=S,r(S+'/library.css')+'.mk{display:none}';src='\n'.join(r(os.path.join(S,m)) for m in re.findall(r'^//use (\S+)',lib,re.M))+'\n'+lib;out=[('.lap',0,'start-laptop'),('.ph',0,'start-phone')]
html=f'''<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}/"><style>@font-face{{font-family:IS;src:url(file://{P}/../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}{r(P+"/parts.css")}{css}</style><body><script>const PARTS="file://{P}/";{r(P+"/icons.js")}\n{r(P+"/parts.js")}\n{{{src}}}</script>'''
CHECK='''()=>{const o=[];document.querySelectorAll('.lap,.ph').forEach((p,n)=>{const P=p.getBoundingClientRect(),ph=p.matches('.ph');p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=n+' '+(e.textContent||'').trim().slice(0,34);if(!r.width||e.closest('svg'))return;if(ph&&e.matches('.k,.ti,.gs a,.fi')&&(r.height<47.5||r.width<47.5))o.push('KEY '+t);if(!(e.textContent||'').trim()||e.children.length)return;if(r.right>P.right-4&&!e.closest('.gs')||r.left<P.left+4||r.bottom>P.bottom&&!e.closest('.cat'))o.push('past: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('cut: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push('small: '+t)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2400,'height':1400},device_scale_factor=2)
    g.on('console',lambda c:print(c.text));g.on('pageerror',lambda e:print('ERROR',e));t=f'/tmp/crop-library-{os.getpid()}.html';open(t,'w',encoding='utf8').write(html)
    await g.goto('file://'+t);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(900)
    if new:print('\n'.join(await g.evaluate(CHECK)) or 'clean')
    if sys.argv[1] in ('all','band'):  # for the eye only: the whole scroll, to /tmp
        await g.add_style_tag(content='.lap:first-child{height:auto!important}');await g.locator('.lap').first.screenshot(path=f'/tmp/cl/{sys.argv[1]}.png');return
    for s,i,f in out:await g.locator(s).nth(i).screenshot(path=f'{H}/{f}.png',omit_background=True);print(f,Image.open(f'{H}/{f}.png').size)
    await b.close();os.remove(t)
asyncio.run(m())
