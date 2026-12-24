"""python3 pic.py [scale]: the board (successions.png, .webp) and the page to press (successions-press-it.html). Lists what is cut or under 13 px. Run through flock /tmp/chrome.lock."""
import sys,os,asyncio,page
from playwright.async_api import async_playwright
from PIL import Image
H=page.H;r=page.r;sc=float(sys.argv[1]) if len(sys.argv)>1 else 1
CK='''()=>{const o=[],z={};document.querySelectorAll('.sp').forEach((p,n)=>{const id=(p.parentElement.id||n);p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const q=e.getBoundingClientRect(),b=(e.closest('.xsow,.xhand,.xl1,.xl2')||p).getBoundingClientRect(),t=id+' '+e.textContent.slice(0,40);if(!q.width||e.closest('.xgt'))return;if(q.right>b.right+1||q.left<b.left-1)o.push('side '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('cut '+t);const f=parseFloat(getComputedStyle(e).fontSize);if(f<13)o.push('small '+f+' '+t);z[f]=(z[f]||0)+1})});o.push(JSON.stringify(z));return[...new Set(o)]}'''
PRESS='''const el=document.getElementById('app'),W=()=>innerWidth<900||location.hash=='#phone';let A;const go=()=>{const p=W();el.innerHTML='';el.className=p?'phone':'';el.replaceWith(el.cloneNode(false));const e=document.getElementById('app');e.style.zoom=p?1:Math.min(1,innerWidth/1707);window.A=mount(e,{phone:p,real:document.getElementById('real').checked});document.querySelectorAll('#tp button').forEach((b,i)=>b.classList.toggle('on',(i==1)==p))};document.getElementById('b0').onclick=()=>{location.hash='';go()};document.getElementById('b1').onclick=()=>{location.hash='phone';go()};document.getElementById('real').onchange=go;go();'''.replace("const el=document.getElementById('app'),W","const W").replace("el.innerHTML='';el.className=p?'phone':'';el.replaceWith(el.cloneNode(false));const e=document.getElementById('app');","const x=document.getElementById('app'),e=document.createElement('div');e.id='app';if(p)e.className='phone';x.replaceWith(e);").replace('let A;','')
PC='''body{margin:0;background:#cfdad3}#app.phone{width:390px;margin:0 auto}#tp{display:flex;gap:8px;align-items:center;justify-content:center;padding:8px;font:500 15px/20px IS;color:#13241c}#tp button{height:44px;padding:0 16px;border:0;border-radius:12px;background:#e4ebe7;font:600 15px/44px IS;cursor:pointer}#tp .on{background:#fff}#tp label{display:flex;align-items:center;gap:8px;height:44px;padding:0 12px}#tp input{width:20px;height:20px}'''
async def m():
  open(H+'/successions-press-it.html','w',encoding='utf8').write(page.html('<div id="tp"><button id="b0">Laptop</button><button id="b1">Phone</button><label><input type="checkbox" id="real">With my Pool Garden beans</label></div><div id="app"></div>',PRESS,PC))
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2400,'height':1200},device_scale_factor=sc)
    g.on('pageerror',lambda e:print('ERROR',e));g.on('console',lambda c:print('log',c.text))
    f=H+'/f.html';open(f,'w',encoding='utf8').write(page.html('',r(H+'/board.js'),r(H+'/board.css')));await g.goto('file://'+f);await g.wait_for_function('window.ok',timeout=90000);await g.wait_for_timeout(600)
    for l in await g.evaluate(CK):print(l)
    await g.locator('.sheet').screenshot(path='successions.png',timeout=120000);await b.close();os.remove(f)
if __name__=='__main__':
    os.chdir(H);asyncio.run(m());i=Image.open('successions.png').convert('RGB');i.save('successions.webp',quality=88,method=6)
    os.path.getsize('successions.png')>3e6 and i.quantize(256,dither=Image.Dither.NONE).save('successions.png',optimize=True)
    print(i.size,*(f'{f} {os.path.getsize(f)//1024} KB' for f in('successions.png','successions.webp','successions-press-it.html')))
