"""python3 pic.py crop-library|walk [scale]: draws a board as ../<board>.png and .webp and names what spills, is cut, is under 13 px, or a key under 48. Run it through: flock /tmp/chrome.lock python3 pic.py ...
The frame, letters and icons are read from ../../../today-widgets (rounds 1 and 4), the planted bed from ../../../map-look/round-4/step-1-round-9."""
import sys,os,re,asyncio,importlib.util,json
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../../..');r=lambda f:open(f,encoding='utf8').read()
s=importlib.util.spec_from_file_location('p1',D+'/today-widgets/round-1/pic.py');p1=importlib.util.module_from_spec(s);s.loader.exec_module(p1)
css=p1.css()+r(D+'/today-widgets/round-4/today.css')+r(H+'/setup.css');base=p1.js([]);os.chdir(H)
n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 else 1.3
bed=r(D+'/map-look/round-4/step-1-round-9/bed.js').replace("'All season'","(b.say||'All season')").replace("'Until '","'To '")
w4=r(D+'/today-widgets/round-4/widgets.js').split("const HB=")[0]+'\n'.join(l for l in r(D+'/today-widgets/round-4/widgets.js').split('\n') if l.startswith(('const head=','const sline=')))
js=base+'\n{const SR="../../scout-setup/round-2/src/";'+w4+r('data.js')+r('parts.js')+"\nconst BED=(()=>{const KIND={},icon=()=>{},PHOTO=Object.fromEntries(Object.values(PHO).map(k=>[k,IMG2(k)]));"+bed+"\nreturn{load,garden,ground}})();\n"+r('screens.js')+r(n+'.js')+'\nplaceMarks();document.fonts.load("600 15px IS").then(paint).then(()=>window.ok=1)}'
CHECK='''()=>{const o=[],sz={};const T=e=>[...e.childNodes].some(c=>c.nodeType==3&&c.data.trim());document.querySelectorAll('.pan,.wh,.sl,.fr3,.bx,.view,.crp').forEach(w=>{const P=w.getBoundingClientRect(),z=w.closest('.half,.sm3')?0:1;w.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||!T(e))return;const r=e.getBoundingClientRect(),t=w.className.slice(0,8)+': '+e.textContent.slice(0,44);if(!r.width)return;if(r.right>P.right-3||r.left<P.left+1||r.bottom>P.bottom+1)o.push('OUT '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('CUT '+t);const f=parseFloat(getComputedStyle(e).fontSize);if(f<13)o.push('small '+f+' '+t);sz[f]=(sz[f]||0)+1});if(w.matches('.pan')&&w.scrollHeight>w.clientHeight+1)o.push('TALL '+w.textContent.slice(0,30)+' '+(w.scrollHeight-w.clientHeight));if(z)w.querySelectorAll('.ky,.sqk,.vk').forEach(k=>{if(k.offsetHeight<48)o.push('KEY '+k.offsetHeight+k.textContent)});const E=w.querySelector(':scope>.endk');if(E&&E.previousElementSibling){const g=(E.getBoundingClientRect().top-E.previousElementSibling.getBoundingClientRect().bottom);if(g<4)o.push('TOUCH '+w.textContent.slice(0,30)+' '+g)}});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});o.push('sizes '+JSON.stringify(sz));return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e))
    f=H+f'/{n}-f.html';open(f,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="../../../today-widgets/round-1/"><style>{css}</style><body><script>{js}</script>')
    try:
      await g.goto('file://'+f);await g.wait_for_function('window.ok',timeout=60000);await g.wait_for_timeout(500)
      for l in await g.evaluate(CHECK):print(l)
      await g.locator('.sheet').screenshot(path=f'../{n}.png')
    finally:
      await b.close();os.remove(f)
asyncio.run(m())
i=Image.open(f'../{n}.png').convert('RGB');i.save(f'../{n}.webp',quality=86,method=6)
if os.path.getsize(f'../{n}.png')>3e6:i.quantize(256,dither=Image.Dither.FLOYDSTEINBERG).save(f'../{n}.png',optimize=True)
print(i.size,os.path.getsize(f'../{n}.png')//1024,'KB png',os.path.getsize(f'../{n}.webp')//1024,'KB webp')
