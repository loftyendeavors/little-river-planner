"""python3 pic.py fields-1-the-idea [scale] [-k]: puts the type, the kit, field.css, field.js and <name>.js together and pictures the board as <name>.png.
Says what spills, what is under 13 px and, on a phone, what is pressed and smaller than 48 px or closer than 8. -k keeps the page."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.27
r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join(r(f) for f in('kit0.js','kit.js','data.js','field.js',n+'.js')).replace('/*CARD*/',r('bed/card.js').split('// ---- his plantings')[0].replace("const BD=","const BD=")+r('bed/card.js')[r('bed/card.js').index('// ---- his plantings'):])
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{r("sys.css")}\n{r("field.css")}\n.bcx{{{r("bed/card.css")}}}\n{r("boards.css")}</style><body><script>{js}\neven();placeMarks()</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.dw,.ph1,.bc,.cel,.panel,.lay').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim()||e.closest('.mk'))return;const r=e.getBoundingClientRect(),t=p.className+' '+e.textContent.slice(0,30);if(!r.width)return;if(r.right>P.right-5||r.left<P.left+3)o.push(' side: '+t);if(r.bottom>P.bottom-2)o.push(' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'&&!e.closest('.sf'))o.push(' wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(' small: '+t)})});
document.querySelectorAll('.sf').forEach(f=>{const g=f.querySelector('.fg').getBoundingClientRect(),F=f.getBoundingClientRect(),u=[...f.querySelectorAll('.un1,.dd1,.xx i')].filter(e=>e.getBoundingClientRect().width).sort((a,b)=>a.getBoundingClientRect().left-b.getBoundingClientRect().left)[0];if(g.right>(u?u.getBoundingClientRect().left-1:F.right-4))o.push('field tight: '+f.dataset.k+' '+f.textContent)});
document.querySelectorAll('.ph1').forEach((p,n)=>{const a=[...p.querySelectorAll('.kb,.bk1,.sf,.nb1 span')].map(e=>[e,e.getBoundingClientRect()]);a.forEach(([e,r],i)=>{const t=e.textContent.trim().slice(0,20);if(r.width<47.5||r.height<47.5)o.push('phone '+(n+1)+' press '+Math.round(r.width)+'x'+Math.round(r.height)+' '+t)})});
document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,60)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2000,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(900)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv:os.remove(n+'-f.html')
i=Image.open(n+'.png').convert('RGB');i.save(n+'.webp',quality=88,method=6);print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
