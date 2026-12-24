"""flock /tmp/chrome.lock python3 pic.py [scale]: draws the board as seeds.png and seeds.webp, and lists what spills, is cut, is under 13 px, and keys under 48.
The frame, the small parts and the figures are read from ../../../today-widgets/round-1 and round-4, which must stay."""
import sys,os,re,asyncio,importlib.util
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));T=os.path.abspath(H+'/../../../today-widgets')
if not os.path.exists(H+'/pics/before-count.png'):
    im=Image.open(H+'/../../rating-board-3/round-4/seeds.webp').convert('RGB');k=1.12
    for n,x,y in(('list',48,3964),('count',984,3964)):im.crop((x-1,y,x+445,y+956)).save(H+f'/pics/before-{n}.png')
s=importlib.util.spec_from_file_location('p1',T+'/round-1/pic.py');p1=importlib.util.module_from_spec(s);s.loader.exec_module(p1)
rd=lambda f:open(f,encoding='utf8').read()
css=p1.css()+rd(T+'/round-4/today.css')+rd(H+'/seeds.css');js=p1.js([])+'\n{'+rd(T+'/round-4/widgets.js')+'{'+rd(H+'/packets.js')+rd(H+'/screens.js')+rd(H+'/board.js')+'}}'
os.chdir(H);sc=float(sys.argv[1]) if len(sys.argv)>1 else 1
CHECK='''()=>{const o=[];document.querySelectorAll('.lap,.fr3').forEach((p,n)=>{const P=p.getBoundingClientRect(),id=(p.className=='lap'?'lap':'ph')+n+' ';p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.closest('.mk')||e.closest('.under')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=id+e.textContent.slice(0,40);if(!r.width)return;if(r.right>P.right-6||r.left<P.left+6)o.push('side '+t);if(r.bottom>P.bottom-6)o.push('below '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('cut '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push('small '+t)});p.querySelectorAll('.ky,.pk,.lvk').forEach(k=>{if(k.offsetHeight<48)o.push('key '+k.offsetHeight+' '+id+k.textContent)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});const S=document.querySelector('.sheet').getBoundingClientRect();o.push('sheet '+S.width+' x '+S.height);return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2500,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e))
    base='file://'+T+'/round-1/';f=H+'/f.html';open(f,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="{base}"><style>{css}</style><body><script>const HERE="file://{H}/";{{{js}}}</script>')
    await g.goto('file://'+f);await g.wait_for_timeout(900)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='seeds.png');await b.close();os.remove(f)
asyncio.run(m())
i=Image.open('seeds.png').convert('RGB');i.save('seeds.webp',quality=86,method=6)
if os.path.getsize('seeds.png')>3e6:i.quantize(256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE).save('seeds.png',optimize=True)
print(i.size,os.path.getsize('seeds.png')//1024,'KB png',os.path.getsize('seeds.webp')//1024,'KB webp')
