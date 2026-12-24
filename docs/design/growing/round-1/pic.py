"""python3 pic.py overview [scale] [-k]: draws one board (overview, house, phone) as growing-<n>.png and lists what spills over, is cut or is under 13 px. -k keeps the page."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.35
r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{r("sys.css")}\n{r("grow.css")}</style><body><script>{{{r("kit0.js")}\n{r("kit.js")}\n{r("real.js")}\n{r("parts.js")}\n{r(n+".js")}\nplaceMarks()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.fr,.ph0').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;p.querySelectorAll('*').forEach(e=>{if(e.closest('.mk'))return;const r=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,34);if(!r.width||!t||e.children.length)return;if(e.closest('svg')){return}if(r.right>P.right-6*z||r.left<P.left+2*z)o.push(n+1+' side: '+t);if(r.bottom>P.bottom+1&&!e.closest('.clip'))o.push(n+1+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'&&!e.closest('.clip'))o.push(n+1+' wide: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+1+' small: '+t);const w=e.closest('.w,.cell,.pc,.pr1,.sk,.lead2');if(w){const W=w.getBoundingClientRect();if(r.right>W.right-4*z||r.bottom>W.bottom-2*z)o.push(n+1+' out of card: '+t)}});
 p.querySelectorAll('.w,.lead2,.mx .cell').forEach(w=>{if(w.scrollHeight>w.clientHeight+1)o.push(n+1+' tall by '+(w.scrollHeight-w.clientHeight)+': '+w.textContent.trim().slice(0,30))})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});
 document.querySelectorAll('.ph0').forEach((p,n)=>{const k=[...p.querySelectorAll('.K,.pk .k,.SG i,.phd>i,.pr1,.sld')].map(e=>[e,e.getBoundingClientRect()]).filter(x=>x[1].width);k.forEach(([e,r])=>{if(r.height<47.5||r.width<47.5)o.push('phone '+(n+1)+' press '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.trim().slice(0,20))})});return[...new Set(o)].slice(0,70)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2000,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(700)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='growing-'+n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv: os.remove(n+'-f.html')
print(n,Image.open('growing-'+n+'.png').size,os.path.getsize('growing-'+n+'.png')//1024,'KB')
