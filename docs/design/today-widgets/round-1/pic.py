"""python3 pic.py <board> [scale] [-k]: draws a board from the shared look and this folder's scripts, as <board>.png, and lists what spills or is too small."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)))
L='../../library/'
r=lambda f:open(f,encoding='utf8').read() if os.path.exists(f) else ''
FACE=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(L+'rating-board-1/UI-rating-board-1.html')).group(0)
def css():return FACE+'\n'.join(r(f) for f in(L+'rating-board-3/redraw/base.css',L+'rating-board-3/round-3/sys.css','shell.css','widgets.css','page.css','board.css'))
def js(last):
    have=lambda d:{f[:-5] for f in os.listdir(d) if f.endswith('.webp')}
    ph,px,b2=have(L+'rating-board-3/redraw/ph'),have(L+'rating-board-3/pictures'),have(L+'rating-board-2/pictures')
    where={**{k:L+f'rating-board-2/pictures/{k}.webp' for k in b2},**{k:L+f'rating-board-3/pictures/{k}.webp' for k in px},**{k:L+f'rating-board-3/redraw/ph/{k}.webp' for k in ph}}
    import json
    kit=r(L+'rating-board-3/redraw/kit.js').replace('src="ph/${k}.webp"','src="${IMG2(k)}"')
    shell=re.sub(r'(?m)^const pc=.*$','const pc=(k,s)=>pic(k,s);',r('shell.js'))
    maps='const MAPB=(()=>{'+r(L+'rating-board-2/beds.js')+';return BEDS})();'
    return '\n'.join(['const WHERE='+json.dumps(where)+',IMG2=k=>(window.IMGS&&IMGS[k])||WHERE[k];',maps,r(L+'rating-board-3/redraw/data.js'),kit,r(L+'rating-board-3/round-3/kit.js'),shell,r('data.js'),r('widgets.js'),r('page.js'),*[r(f) for f in last]])
CHECK='''()=>{const o=[];document.querySelectorAll('.wg').forEach(w=>{const P=w.getBoundingClientRect(),z=P.width/w.offsetWidth,ph=!!w.closest('.ph1'),id=w.dataset.id+' '+w.className.split(' ')[1]+(ph?' ph':'');if(w.scrollHeight>w.clientHeight+1)o.push('TALL '+id+' '+(w.scrollHeight-w.clientHeight));w.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=id+': '+e.textContent.slice(0,40);if(!r.width)return;if(r.right>P.right-8*z||r.left<P.left+8*z)o.push('SIDE '+t);if(r.bottom>P.bottom-6*z)o.push('LOW '+t+' '+Math.round((r.bottom-P.bottom)/z));if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('CUT '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push('small '+t)});const f=w.querySelector('footer'),b=f&&f.previousElementSibling;if(b){const q=[...b.querySelectorAll('*')].reduce((m,e)=>Math.max(m,e.getBoundingClientRect().bottom),0);if(q>f.querySelector('.k').getBoundingClientRect().top-3*z)o.push('TOUCH '+id+' '+Math.round((q-f.querySelector('.k').getBoundingClientRect().top)/z))}});document.querySelectorAll('.fr3,.lap').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.closest('.wg')||e.closest('.mk')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect();if(r.width&&(r.right>P.right-6*z||r.left<P.left+4*z))o.push('side '+n+' '+e.textContent.slice(0,40));if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('cut '+n+' '+e.textContent.slice(0,40))});if(p.className.includes('fr3'))p.querySelectorAll('.pk,.k,.x1,button').forEach(e=>{if(e.offsetHeight<48&&e.offsetHeight)o.push('under 48: '+e.offsetHeight+' '+e.textContent.slice(0,24))})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,90)}'''
async def draw(n,sc):
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2300,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e))
    open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{css()}</style><body><script>{{{js([n+".js"])}\nplaceMarks()}}</script>')
    await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(700)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
if __name__=='__main__':
    n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1
    asyncio.run(draw(n,sc))
    if '-k' not in sys.argv:os.remove(n+'-f.html')
    i=Image.open(n+'.png');print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
