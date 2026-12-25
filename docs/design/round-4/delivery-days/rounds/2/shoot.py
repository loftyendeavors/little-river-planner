"""python3 shoot.py [out folder] ['{"place":"mid"}']: laptop.png to laptop-3.png (1707 x 842) and phone.png to phone-3.png (390 x 844) at device scale 2, from page.js, page.css and the parts.
Under the window lies the newest picture of Orders, ../orders/laptop.png; the phone's list wears the styles of ../orders/page.css. The second word tries another way (see T in page.js). Run through: flock /tmp/chrome.lock"""
import os,sys,asyncio
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));O=os.path.abspath(sys.argv[1]) if len(sys.argv)>1 else H;W=sys.argv[2] if len(sys.argv)>2 else '{}'
D=H+'/../../parts/';r=lambda f:open(f,encoding='utf8').read();os.makedirs(O,exist_ok=True)
html=f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;src:url(file://{H}/../../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}{r(D+"parts.css")}{r(H+"/../orders/page.css")}{r(H+"/page.css")}</style><body><script>const PARTS="file://{D}",UNDER="file://{H}/../orders/laptop.png",TRY={W};{r(D+"icons.js")}\n{r(D+"parts.js")}\n{{{r(H+"/page.js")}}}
document.fonts.load("600 15px IS").then(()=>window.ok=1)</script>'''
CHECK='''()=>{const o=[];document.querySelectorAll('.win').forEach((p,n)=>{const P=p.getBoundingClientRect();o.push('window '+(n+1)+': '+P.width+' x '+P.height+(p.scrollHeight>p.clientHeight+1?' TOO FULL':''));p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=(n+1)+' '+(e.textContent||'').trim().slice(0,34);if(!r.width||e.closest('svg'))return;if(e.matches('.press')&&(r.height<47.5||r.width<47.5))o.push('KEY '+t+' '+r.width+'x'+r.height);if(e.children.length||!e.textContent.trim())return;if(r.right>P.right-6||r.left<P.left+4||r.bottom>P.bottom)o.push('past: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push('small: '+t)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1800,'height':1000},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));t=f'{H}/.page-{os.getpid()}.html';open(t,'w',encoding='utf8').write(html);await g.goto('file://'+t);await g.wait_for_function('window.ok',timeout=30000);await g.wait_for_timeout(500)
    print(*await g.evaluate(CHECK),sep='\n')
    for s,f in (('.lapw','laptop'),('.ph','phone')):
      for i in range(await g.locator(s).count()):await g.locator(s).nth(i).screenshot(path=f'{O}/{f}{"" if i==0 else "-%d"%(i+1)}.png')
    await b.close();os.remove(t)
asyncio.run(m())
