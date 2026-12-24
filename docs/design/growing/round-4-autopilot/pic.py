"""python3 pic.py autopilot: draws autopilot.png and .webp, and says what is cut, spills, is under 13 px, or is a press under 48.
Shared parts come from ../round-1, ../round-2 and ../round-3, which must stay. Run it through: flock /tmp/chrome.lock"""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];r=lambda f:open(f,encoding='utf8').read();o='../round-1/'
B={'autopilot':'1-autopilot'}[n]
i=Image.open(f'../round-2/houses-r2-{B}.png').convert('RGB');k=1.12
i.crop((round(48*k),round(204*k),round(1755*k),round(1046*k))).save(f'before-{n}-laptop.png');i.crop((round(1803*k),round(206*k),round(2199*k),round(1056*k))).save(f'before-{n}-phone.png')
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
d14=r('../../water-and-steering/source/dosa/d14.svgpart').replace('`',"'")
css='\n'.join(r(f) for f in [o+'base.css',o+'sys.css',o+'grow.css','../round-2/r2.css','../round-3/look.css','look.css'])
js='\n'.join(r(o+f) for f in ['kit0.js','kit.js','real.js','parts.js'])
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{css}</style><body><script>{{const D14=`{d14}`;{js}\n(()=>{{{r("../round-2/r2.js")}\n{r("../round-3/equipment.js")}\n{r("../round-3/common.js")}\n{r(n+".js")}\n}})()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.fr,.ph0').forEach((p,n)=>{if(p.closest('.hf'))return;const id=(p.matches('.ph0')?'phone ':'page ')+n,P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,34);if(!r.width||!t||e.children.length)return;const v=e.closest('svg');const fs=parseFloat(getComputedStyle(e).fontSize);if(v){const V=v.getBoundingClientRect(),vb=v.viewBox.baseVal,z=vb&&vb.width?V.width/vb.width:1;if(fs*z<12.9)o.push(id+' small svg '+(fs*z).toFixed(1)+': '+t);if(getComputedStyle(v).overflow!='visible'&&(r.right>V.right+1||r.left<V.left-1||r.bottom>V.bottom+2))o.push(id+' svg cut: '+t);return}
 if(r.right>P.right-6||r.left<P.left+2)o.push(id+' side: '+t);if(r.bottom>P.bottom+1&&!p.dataset.runs)o.push(id+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(id+' wide: '+t);if(fs<13)o.push(id+' small: '+t);const w=e.closest('.cd,.pc');if(w){const W=w.getBoundingClientRect();if(r.right>W.right-3||r.bottom>W.bottom-1)o.push(id+' out of card: '+t)}});
 p.querySelectorAll('.ky,.cy').forEach(e=>{const r=e.getBoundingClientRect();if(r.height<47.5)o.push(id+' press '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.trim().slice(0,20))});
 p.querySelectorAll('.cd').forEach(e=>{const r=e.getBoundingClientRect();if(!p.dataset.runs)o.push(id+' card ends '+Math.round(r.bottom-P.top)+' of '+Math.round(P.height)+(e.scrollHeight>e.clientHeight+1?' SPILLS '+(e.scrollHeight-e.clientHeight):''))});
 if(p.matches('.ph0')){const pk=p.querySelector('.pk'),l=(pk||p.querySelector('.nbar')).getBoundingClientRect().top;p.querySelectorAll('.pc').forEach(c=>{if(c.closest('.pk'))return;const b=c.getBoundingClientRect().bottom;if(b>l-4&&!p.dataset.runs)o.push(id+' under the keys by '+Math.round(b-l))})}
 });document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,80)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2300,'height':1200},device_scale_factor=1.03)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(500)
    if not await g.locator('.sheet').count():await b.close();sys.exit('no board')
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
asyncio.run(m())
for f in [n+'-f.html',f'before-{n}-laptop.png',f'before-{n}-phone.png']:os.remove(f)
i=Image.open(n+'.png').convert('RGB');i.save(n+'.webp',quality=88,method=6)
if os.path.getsize(n+'.png')>3e6:i.quantize(256,dither=0).save(n+'.png',optimize=True)
print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
