"""python3 pic.py 1-autopilot [scale] [-k]: draws one board (1-autopilot, 2-air, 3-feed, 4-clocks) as houses-r2-<n>.png and lists
what spills over, is cut, is under 13 px, or is a press under 48 on a phone. Shared parts and pictures come from ../round-1."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.12
r=lambda f:open(f,encoding='utf8').read();o='../round-1/'
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
d14=r('../../water-and-steering/source/dosa/d14.svgpart').replace('`',"'")
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="../round-1/"><style>{face}\n{r(o+"base.css")}\n{r(o+"sys.css")}\n{r(o+"grow.css")}\n{r("r2.css")}</style><body><script>{{const D14=`{d14}`;{r(o+"kit0.js")}\n{r(o+"kit.js")}\n{r(o+"real.js")}\n{r(o+"parts.js")}\n(()=>{{{r("r2.js")}\n{r(n+".js")}\n}})()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.fr,.ph0').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,34);if(!r.width||!t||e.children.length)return;const fs=parseFloat(getComputedStyle(e).fontSize);if(e.closest('svg')){const v=e.closest('svg').getBoundingClientRect(),vb=e.closest('svg').viewBox.baseVal,z=vb&&vb.width?v.width/vb.width:1;if(fs*z<12.9)o.push(n+1+' small svg '+(fs*z).toFixed(1)+': '+t);if(r.right>v.right+2||r.left<v.left-2)o.push(n+1+' svg cut: '+t);return}if(r.right>P.right-6||r.left<P.left+2)o.push(n+1+' side: '+t);if(r.bottom>P.bottom+1)o.push(n+1+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+1+' wide: '+t);if(fs<13)o.push(n+1+' small: '+t);const w=e.closest('.w,.pc,.pr1,.sk,.lead2,.k,.K,.SG,.sg');if(w&&w!==e){const W=w.getBoundingClientRect();if(r.right>W.right-3||r.bottom>W.bottom-1)o.push(n+1+' out of card: '+t)}});
 if(p.matches('.ph0')){const bar=p.querySelector('.nbar').getBoundingClientRect(),pk=p.querySelector('.pk'),lim=pk?pk.getBoundingClientRect().top:bar.top;p.querySelectorAll('.pc,.pr1,.lead2').forEach(c=>{if(c.closest('.pk'))return;const r=c.getBoundingClientRect();if(r.bottom>lim-4)o.push('phone '+(n+1)+' runs under the keys by '+Math.round(r.bottom-lim)+': '+c.textContent.trim().slice(0,24))})}
 p.querySelectorAll('.w').forEach(w=>{if(w.scrollHeight>w.clientHeight+1)o.push(n+1+' tall by '+(w.scrollHeight-w.clientHeight)+': '+w.textContent.trim().slice(0,30));if(w.getBoundingClientRect().bottom>P.bottom-8)o.push(n+1+' card past the frame: '+w.textContent.trim().slice(0,30))})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});
 document.querySelectorAll('.ph0').forEach((p,n)=>p.querySelectorAll('.K,.pk .k,.SG i,.phd>i,.pr1').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.height<47.5||r.width<47.5))o.push('phone '+(n+1)+' press '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.trim().slice(0,20))}));return[...new Set(o)].slice(0,60)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2300,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(600)
    if not await g.locator('.sheet').count(): await b.close(); sys.exit('no board')
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='houses-r2-'+n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv: os.remove(n+'-f.html')
print(n,Image.open('houses-r2-'+n+'.png').size,os.path.getsize('houses-r2-'+n+'.png')//1024,'KB')
