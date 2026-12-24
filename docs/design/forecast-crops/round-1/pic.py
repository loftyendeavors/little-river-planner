"""python3 pic.py 1-picked [scale] [-k]: draws one board as crops-<name>.png and lists what spills over, is cut, is under 13 px, or is a press under 48 on a phone."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.12
r=lambda f:open(f,encoding='utf8').read() if os.path.exists(f) else ''
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n'+'\n'.join(r(x) for x in('base.css','sys.css','grow.css','fc.css',n+'.css'))+'</style><body><script>{'+'\n'.join(r(x) for x in('data.js','kit0.js','kit.js','parts.js','parts2.js'))+'\n(()=>{'+r(n+'.js')+'\n})()}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.fr,.ph0,.pop').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,34);if(!r.width||!t||e.children.length||e.closest('svg'))return;const fs=parseFloat(getComputedStyle(e).fontSize);if(r.top>P.bottom)return;if(r.right>P.right-6||r.left<P.left+2)o.push(n+1+' side: '+t);if(r.bottom>P.bottom+1&&!e.closest('.cut'))o.push(n+1+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+1+' wide: '+t);if(fs<13)o.push(n+1+' small: '+t);const w=e.closest('.pn,.pc,.sug,.k,.K,.pop,.bxv,.act');if(w&&w!==e&&!e.closest('.cut')){const W=w.getBoundingClientRect();if(r.right>W.right-3||r.bottom>W.bottom-1)o.push(n+1+' out of card: '+t)}});
p.querySelectorAll('.G').forEach(g=>{const c=[...g.children].filter(e=>e.textContent.trim());for(let i=1;i<c.length;i++){const a=document.createRange();a.selectNodeContents(c[i-1]);const b=document.createRange();b.selectNodeContents(c[i]);const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();if(x.right>y.left+1&&Math.abs(x.top-y.top)<12&&x.width&&y.width)o.push(n+1+' overlap: '+c[i-1].textContent.trim().slice(0,20)+' / '+c[i].textContent.trim().slice(0,20))}});
if(p.matches('.ph0')){const bar=p.querySelector('.nbar').getBoundingClientRect(),pk=p.querySelector('.pk'),lim=pk?pk.getBoundingClientRect().top:bar.top;p.querySelectorAll('.pc,.pr1').forEach(c=>{if(c.closest('.pk')||c.closest('.cut'))return;const r=c.getBoundingClientRect();if(r.bottom>lim-4)o.push('phone '+(n+1)+' runs under by '+Math.round(r.bottom-lim)+': '+c.textContent.trim().slice(0,24))})}});
document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});
document.querySelectorAll('.ph0').forEach((p,n)=>p.querySelectorAll('.K,.pk .k,.SG i,.phd>i,.pr1,.li2,.prs').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.height<47.5||r.width<47.5))o.push('phone '+(n+1)+' press '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.trim().slice(0,20))}));return[...new Set(o)].slice(0,60)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2300,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(600)
    if not await g.locator('.sheet').count(): await b.close(); sys.exit('no board')
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='crops-'+n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv: os.remove(n+'-f.html')
print(n,Image.open('crops-'+n+'.png').size,os.path.getsize('crops-'+n+'.png')//1024,'KB')
