"""python3 pic.py <board> [scale] [-k]: draws a board from the shared look and this folder's scripts, as <board>.png, and lists what spills or is too small."""
import sys,re,os,json,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)))
L='../../library/';R1='../round-1/'
r=lambda f:open(f,encoding='utf8').read() if os.path.exists(f) else ''
FACE=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(L+'rating-board-1/UI-rating-board-1.html')).group(0)
def css():return FACE+'\n'.join(r(f) for f in(L+'rating-board-3/redraw/base.css',L+'rating-board-3/round-3/sys.css',R1+'shell.css','widgets.css','page.css','board.css'))
def where():
    w={}
    for d in(L+'rating-board-2/pictures',L+'rating-board-3/redraw/ph',L+'rating-board-3/pictures',L+'rating-board-3/tray','pics'):
        for f in os.listdir(d):
            if f.endswith('.webp'):w[f[:-5]]=f'{d}/{f}'
    return w
def js(last):
    kit=r(L+'rating-board-3/redraw/kit.js').replace('src="ph/${k}.webp"','src="${IMG2(k)}"')
    shell=re.sub(r'(?m)^const pc=.*$','const pc=(k,s)=>pic(k,s);',r(R1+'shell.js'))
    return '\n'.join(['const WHERE='+json.dumps(where())+',IMG2=k=>(window.IMGS&&IMGS[k])||WHERE[k];',r(L+'rating-board-3/redraw/data.js'),kit,r(L+'rating-board-3/round-3/kit.js'),shell,r('data.js'),r('widgets.js'),r('page.js'),*[r(f) for f in last]])
CHECK='''()=>{const o=[],own=e=>[...e.childNodes].some(c=>c.nodeType==3&&c.data.trim());document.querySelectorAll('.w1').forEach(w=>{const P=w.getBoundingClientRect(),z=P.width/w.offsetWidth,id=w.dataset.id+' '+w.className.split(' ')[1]+' '+w.offsetWidth,k=w.querySelector('.ks1'),kt=k?k.getBoundingClientRect().top:1e9;w.querySelectorAll('*').forEach(e=>{if(!own(e))return;const q=document.createRange();q.selectNodeContents(e);const r=q.getBoundingClientRect(),t=id+': '+e.textContent.slice(0,34);if(!r.width)return;if(r.right>P.right-7*z||r.left<P.left+7*z)o.push('SIDE '+t);if(r.bottom>P.bottom-3*z)o.push('LOW '+t);if(!e.closest('.ks1')&&r.bottom>kt-5*z)o.push('ON KEY '+t+' '+Math.round((r.bottom-kt)/z));if(parseFloat(getComputedStyle(e).fontSize)<13&&parseFloat(getComputedStyle(e).fontSize)>1)o.push('small '+t)})});document.querySelectorAll('.fr3,.lap').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.closest('.w1')||!own(e))return;const r=e.getBoundingClientRect();if(r.width&&(r.right>P.right-5*z||r.left<P.left+4*z))o.push('side '+n+' '+e.textContent.slice(0,40));if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('cut '+n+' '+e.textContent.slice(0,40))});if(p.className.includes('fr3'))p.querySelectorAll('.pk,button').forEach(e=>{if(e.offsetHeight<48&&e.offsetHeight&&!e.closest('.w1'))o.push('under 48: '+e.offsetHeight+' '+e.textContent.slice(0,24))})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src.slice(0,80))});return[...new Set(o)].slice(0,70)}'''
async def draw(n,sc):
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2300,'height':1200},device_scale_factor=sc)
    g.on('pageerror',lambda e:print('ERROR',e))
    open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{css()}</style><body><script>{{{js([n+".js"])}\nplaceMarks()}}</script>')
    await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(700)
    if not await g.locator('.sheet').count():await b.close();sys.exit('no sheet')
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=n+'.png');await b.close()
if __name__=='__main__':
    n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1
    asyncio.run(draw(n,sc))
    if '-k' not in sys.argv:os.remove(n+'-f.html')
    i=Image.open(n+'.png');print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
