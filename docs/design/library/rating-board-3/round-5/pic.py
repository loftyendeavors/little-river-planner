"""python3 pic.py putoff-r3 [scale] [-k]: puts redraw/base.css, round-3/sys.css, round 4's n.css, n.js and the parts of its tasks.js, the kits, <name>.css and <name>.js together and pictures the board as <name>.png and <name>.webp.
Lists what spills, what is under 13 px, and phone keys under 48. An element with data-m="3" gets the number 3 at its corner."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.15
r=lambda f:open(f,encoding='utf8').read() if os.path.exists(f) else ''
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../rating-board-1/UI-rating-board-1.html')).group(0)
have={f[:-5] for f in os.listdir('../redraw/ph')};px=[f[:-5] for f in os.listdir('../pictures') if f[:-5] not in have and not f.startswith('now-')]
old=r('../redraw/kit.js').replace('src="ph/','src="../redraw/ph/')
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("../redraw/base.css")}\n{r("../round-3/sys.css")}\n{r("../round-4/n.css")}\n{r(n+".css")}</style><body><script>{{const PX=new Set({px});{r("../redraw/data.js")}\n{old}\n{r("../round-3/kit.js")}\n{r("../round-4/n.js")}\n{r("../round-4/tasks.js").split("/*board*/")[0]}\n{r(n+".js")}\nplaceMarks()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.lap,.fr3').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth,ph=p.className=='fr3';p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.closest('.mk')||e.closest('.fold')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=(ph?'ph':'lap')+n+' '+e.textContent.slice(0,36);if(!r.width)return;if(r.right>P.right-6*z||r.left<P.left+4*z)o.push('side: '+t);if(r.bottom>P.bottom+1&&!e.closest('.cut'))o.push('below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push('small: '+t)});p.querySelectorAll('.g1,.fx').forEach(e=>{});if(ph)p.querySelectorAll('.pk,.jo,.wr,.ar4 i,.crest').forEach(e=>{if(e.offsetHeight<48)o.push('key under 48: '+n+' '+e.offsetHeight+' '+e.textContent.slice(0,30))})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,60)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2160,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(900)
    for l in await g.evaluate(CHECK):print(l)
    print(await g.evaluate("[...document.querySelectorAll('.part')].map(e=>e.querySelector('h2').textContent+' '+Math.round(e.offsetHeight)).join(' | ')"))
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv:os.remove(n+'-f.html')
i=Image.open(n+'.png').convert('RGB');i.save(n+'.webp',quality=84,method=6);print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
