"""python3 pic.py 1-offline [scale] [-k]: draws a board as corners-<n>.png and lists what is cut, under 13 px, or under 48 on a phone."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.12
r=lambda f:open(f,encoding='utf8').read();L='../../library/'
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(L+'rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join(r(f) for f in ['look/woods.js','look/land.js','look/look.js','look/farm.js','look/data2.js','look/gardens.js','data.js','c.js',n+'.js'])
photos=sorted(set(re.findall(r'"([a-z]+)",\d\]',r('look/farm.js'))));K='../../all-together/kit/ph/'
pre='<div data-pre style="position:absolute;width:1px;height:1px;overflow:hidden">'+''.join(f'<img data-k="{k}" src="{K}{k}.webp">' for k in photos if os.path.exists(K+k+'.webp'))+'</div>'
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("c.css")}</style><body><script>const PH="{K}";{{{js}\ndocument.body.insertAdjacentHTML("beforeend",`{pre}`);window.go=paint}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.lp,.pn').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth,ph=p.matches('.pn');p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,36);if(!r.width||e.closest('svg'))return;
 if(ph&&e.matches('.K,.k,.x,.jb,.cr,.sw')&&!e.closest('.nt')&&(r.height/z<47.5||r.width/z<47.5))o.push(n+' press '+Math.round(r.width/z)+'x'+Math.round(r.height/z)+' '+t);
 if(e.children.length||!t)return;const fs=parseFloat(getComputedStyle(e).fontSize);if(fs<12.9)o.push(n+' small '+fs+': '+t);if(r.right>P.right-4*z||r.left<P.left+2*z)o.push(n+' side: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+' wide: '+t);
 let c=e.parentElement;while(c&&c!==p){if(c.matches('.cd,.pc,.K,.k,.ms,.fly,.sh,.calm,.bad,.jb,.wr')){const C=c.getBoundingClientRect();if(r.right>C.right+1||r.bottom>C.bottom+1&&getComputedStyle(c).overflow!='hidden')o.push(n+' out of '+c.className+': '+t);break}c=c.parentElement}})
 ;const B=p.querySelector('.br');if(B){const g=B.querySelector('.g1').getBoundingClientRect();o.push('bar '+n+' free '+Math.round(g.width/z))}});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src.split('/').pop())});return[...new Set(o)].slice(0,70)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files','--disable-background-networking']);g=await b.new_page(viewport={'width':2300,'height':1200},device_scale_factor=sc)
    g.on('pageerror',lambda e:print('ERROR',e));g.on('console',lambda c:print('log',c.text[:200]) if c.type=='error' else None);await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.evaluate('document.fonts.load("640 16px IS")');await g.wait_for_timeout(500);await g.evaluate('window.go()');await g.wait_for_timeout(200)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='corners-'+n+'.png');await b.close()
asyncio.run(m())
if '-k' not in sys.argv:os.remove(n+'-f.html')
print(n,Image.open('corners-'+n+'.png').size,os.path.getsize('corners-'+n+'.png')//1024,'KB')
