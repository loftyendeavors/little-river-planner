"""python3 shot.py [page.js] [out folder]: laptop.png, laptop-2.png (1707 x 842), phone.png, phone-2.png (390 x 844) at device scale 2. Run through: flock /tmp/chrome.lock
The parts draw the page; the bed is the one kept on the Map (bed.js), on a canvas."""
import sys,os,asyncio
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));P=H+'/../../parts/';r=lambda f:open(f,encoding='utf8').read()
page=os.path.abspath(sys.argv[1]) if len(sys.argv)>1 else H+'/harvest.js';out=os.path.abspath(sys.argv[2]) if len(sys.argv)>2 else H
V=sys.argv[3] if len(sys.argv)>3 else ''
js='const V='+repr(V)+';'+r(H+'/look.js')+';const BED=(()=>{'+r(H+'/photos.js')+r(H+'/icons.js')+r(H+'/bed.js')+'return{bed,soil,load,T,tone,OPEN,PICK,box,mix,IMG}})();'
html=f'''<!DOCTYPE html><meta charset="utf-8"><base href="file://{H}/"><style>@font-face{{font-family:IS;src:url(file://{H}/../../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}{r(P+"parts.css")}{r(H+"/harvest.css")}canvas{{display:block}}</style><body><script>const PARTS="file://{P}";{js}LOOK.setPhoto(k=>BED.IMG[k]);{r(P+"icons.js")}\n{r(P+"parts.js")}\n{{{r(H+"/gardens.js")}\n{r(H+"/ffn.js")}\n{r(page)}}}
(async()=>{{await document.fonts.load("600 15px IS");await BED.load();window.paint();window.ok=1}})()</script>'''
CHECK='''()=>{const o=[];document.querySelectorAll('.lap,.ph').forEach(p=>{const P=p.getBoundingClientRect(),id=p.className;p.querySelectorAll('*').forEach(e=>{const t=(e.textContent||'').trim().slice(0,36);if(!t||e.children.length)return;const r=e.getBoundingClientRect();if(!r.width)return;if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(id+' under 13: '+t);if(r.right>P.right-3||r.left<P.left+2)o.push(id+' off the side: '+t);if(!e.closest('svg')&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(id+' cut: '+t);const w=e.closest('.cd');if(w&&!e.closest('[data-runs]')){const W=w.getBoundingClientRect();if(r.right>W.right-7||r.bottom>W.bottom-4)o.push(id+' out of its card: '+t)}});p.querySelectorAll('.k').forEach(e=>{if(e.offsetHeight<48)o.push('key under 48: '+e.textContent)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2300,'height':1200},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));os.makedirs('/tmp/harvest-laptop',exist_ok=True);t='/tmp/harvest-laptop/page.html';open(t,'w',encoding='utf8').write(html);await g.goto('file://'+t);await g.wait_for_function('window.ok',timeout=30000);await g.wait_for_timeout(300)
    print(await g.evaluate(CHECK))
    for i in range(await g.locator('.lap').count()):await g.locator('.lap').nth(i).screenshot(path=f'{out}/laptop{"" if i==0 else "-%d"%(i+1)}.png')
    for i in range(await g.locator('.ph').count()):await g.locator('.ph').nth(i).screenshot(path=f'{out}/phone{"" if i==0 else "-%d"%(i+1)}.png')
    await b.close()
asyncio.run(m())
