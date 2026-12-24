"""python3 pic.py [-s]: draws the board as harvest-laptop.png and .webp; -s also each page alone at true size in /tmp. Says what is cut, spills or is under 13 px."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read();R='../round-2/'
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
css='\n'.join(r(f) for f in [R+'base.css',R+'sys.css',R+'grow.css',R+'r2.css','look.css'])
js='\n'.join(r(R+f) for f in ['kit0.js','kit.js','parts.js']);r2=r(R+'r2.js')
open('f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{css}</style><body><script>{{{js}\n(()=>{{{r2}\nWORDS.length=0;WORDS.push("Today","Plan","Nursery","Houses & Fields","Harvest","Crops");{r("gardens.js")}{r("page.js")}\n{r("board.js")}}})()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.fr').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,34);if(!r.width||!t||e.children.length||e.closest('svg'))return;if(r.right>P.right-6||r.bottom>P.bottom)o.push(n+' past: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+' wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+' small: '+t)});const l=p.querySelector('.ls').getBoundingClientRect();o.push('list ends '+(l.bottom-P.top));});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':3700,'height':1200})
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath('f.html'));await g.wait_for_timeout(900)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='harvest-laptop.png')
    if '-s' in sys.argv:
      for i in range(await g.locator('.fr').count()):await g.locator('.fr').nth(i).screenshot(path=f'/tmp/h{i}.png')
    await b.close()
asyncio.run(m());os.remove('f.html')
i=Image.open('harvest-laptop.png').convert('RGB');i.save('harvest-laptop.webp',quality=88,method=6);print(i.size,os.path.getsize('harvest-laptop.png')//1024,'KB')
