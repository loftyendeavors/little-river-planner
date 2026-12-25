"""python3 shoot.py [ways, one letter a page, e.g. aba] [prefix]: laptop.png, laptop-2.png, laptop-3.png (1707 x 842) and phone.png, phone-2.png, phone-3.png (390 x 844) at device scale 2, from pages.js, page.css and the parts. Prints what is under 13 px, cut, off its card, or a key under 48. Run through: flock /tmp/chrome2.lock"""
import os,sys,asyncio
from playwright.async_api import async_playwright
W=(sys.argv[1] if len(sys.argv)>1 else 'bbc');X=sys.argv[2] if len(sys.argv)>2 else ''
H=os.path.dirname(os.path.abspath(__file__));D=H+'/../../parts/';r=lambda f:open(f,encoding='utf8').read()
html=f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;src:url(file://{H}/../../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}{r(D+"parts.css")}{r(H+"/page.css")}</style><body><script>const PARTS="file://{D}";{r(D+"icons.js")}\n{r(D+"parts.js")}\n{{const V={{o:"{W[0]}",i:"{W[1]}",n:"{W[2]}"}};{r(H+"/pages.js")}}}
document.fonts.load("600 15px IS").then(()=>window.ok=1)</script>'''
CHECK='''()=>{const o=[];document.querySelectorAll('.lap,.ph').forEach((p,n)=>{const id=p.className+(n%3+1);p.querySelectorAll('*').forEach(e=>{const t=(e.textContent||'').trim().slice(0,36);if(!t||e.children.length||e.closest('svg'))return;const r=e.getBoundingClientRect();if(!r.width)return;if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(id+' under 13: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(id+' cut: '+t);const w=e.closest('.cd,.paper');if(w){const W=w.getBoundingClientRect();if(r.right>W.right-7||r.bottom>W.bottom-4)o.push(id+' out of its card: '+t)}});p.querySelectorAll('.cd,.paper').forEach(c=>{const h=c.scrollHeight-c.clientHeight;if(h>1)o.push(id+' card too full by '+h);const g=p.querySelector('.nav');if(c.getBoundingClientRect().bottom>(g?g.getBoundingClientRect().top:p.getBoundingClientRect().bottom-20))o.push(id+' past the end: '+c.textContent.slice(0,20))});p.querySelectorAll('.k').forEach(e=>{if(e.offsetHeight<48||e.offsetWidth<48)o.push(id+' key under 48: '+e.textContent)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1800,'height':1000},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));t=H+'/.page.html';open(t,'w',encoding='utf8').write(html);await g.goto('file://'+t);await g.wait_for_function('window.ok',timeout=30000);await g.wait_for_timeout(500)
    print(*await g.evaluate(CHECK),sep='\n')
    for s,f in (('.lap','laptop'),('.ph','phone')):
      for i in range(await g.locator(s).count()):await g.locator(s).nth(i).screenshot(path=f'{H}/{X}{f}{"" if i==0 else "-%d"%(i+1)}.png')
    await b.close();os.remove(t)
asyncio.run(m())
