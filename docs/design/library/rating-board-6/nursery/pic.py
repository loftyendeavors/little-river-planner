"""flock /tmp/chrome.lock python3 pic.py [nursery|nursery-phone] [scale] [-b]: -b draws the Before pictures again; draws a board as .png and .webp and lists what spills, is cut, is under 13 px, and keys under 48.
The frame and small parts are read from ../../../today-widgets/round-1 and round-4, the smaller pages from ../../rating-board-3/round-4/nursery.js; they must stay.
The "Before" pictures are drawn once from the kept page's own sources."""
import sys,os,re,asyncio,importlib.util
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));T=os.path.abspath(H+'/../../../today-widgets');L=os.path.abspath(H+'/../../rating-board-3')
s=importlib.util.spec_from_file_location('p1',T+'/round-1/pic.py');p1=importlib.util.module_from_spec(s);s.loader.exec_module(p1)
rd=lambda f:open(f,encoding='utf8').read()
old=rd(L+'/round-4/nursery.js').split('/*board*/')[0]
css=p1.css()+rd(T+'/round-4/today.css')+rd(H+'/nur.css')
def js(b):
  os.chdir(T+'/round-1');k=p1.js([]);os.chdir(H)
  return k+'\n{'+rd(T+'/round-4/widgets.js')+'{'+rd(H+'/parts.js')+'const OLD=(()=>{'+old+'return{BENCH,LIVE,SUP}})();'+rd(H+'/pages.js')+rd(H+'/'+b+'.js')+'}}'
CHECK='''()=>{const o=[];document.querySelectorAll('.lap,.fr3,.crp').forEach((p,n)=>{const z=p.closest('.zz')?1:0,P=p.getBoundingClientRect(),id=p.className+n+' ';p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.closest('.mk')||e.closest('.under')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=id+e.textContent.slice(0,40);if(!r.width)return;if(r.right>P.right-6||r.left<P.left+4)o.push('side '+t);if(r.bottom>P.bottom-4)o.push('below '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('cut '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push('small '+t)});if(!z)p.querySelectorAll('.ky,.pk,.k').forEach(k=>{if(k.offsetHeight<48)o.push('key '+k.offsetHeight+' '+id+k.textContent)})});document.querySelectorAll('.lst').forEach(e=>o.push('list ends '+Math.round(e.offsetTop+e.offsetHeight)));document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});const S=document.querySelector('.sheet').getBoundingClientRect();o.push('sheet '+S.width+' x '+S.height);return[...new Set(o)]}'''
async def before(g):
    r4=L+'/round-4/';r=lambda f:rd(r4+f)
    face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',rd(L+'/../rating-board-1/UI-rating-board-1.html')).group(0)
    have={f[:-5] for f in os.listdir(L+'/redraw/ph')};px=[f[:-5] for f in os.listdir(L+'/pictures') if f[:-5] not in have and not f.startswith('now-')]
    f=H+'/b.html';open(f,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{r4}"><style>{face}{r("../redraw/base.css")}{r("../round-3/sys.css")}{r("n.css")}</style><body><script>{{const PX=new Set({px});{r("../redraw/data.js")}\n'+r('../redraw/kit.js').replace('src="ph/','src="../redraw/ph/')+f'\n{r("../round-3/kit.js")}\n{r("n.js")}\n{old}\ndocument.body.innerHTML="<div class=sheet style=padding:0>"+WEEK({{h:842}})+PN1+PNT(1)+"</div>";document.querySelectorAll(".fr3").forEach(e=>e.style.margin="60px");document.body.style.background="#fbfbfa";document.querySelector(".sheet").style.background="#fbfbfa"}}</script>')
    await g.goto('file://'+f);await g.wait_for_timeout(700)
    await g.locator('.lap').screenshot(path='pics/before-week.png')
    for i,n in enumerate(['day','tray']):r=await g.locator('.fr3').nth(i).bounding_box();await g.screenshot(path=f'pics/before-{n}.png',full_page=True,clip={'x':r['x']-3,'y':r['y']-3,'width':396,'height':850})
    os.remove(f)
async def m(name,sc):
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2500,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e))
    if '-b' in sys.argv or not os.path.exists('pics/before-week.png'):await before(g)
    f=H+'/f.html';open(f,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{T}/round-1/"><style>{css}</style><body><script>const HERE="file://{H}/";{{{js(name)}}}</script>')
    await g.goto('file://'+f);await g.wait_for_timeout(900)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=name+'.png');await b.close();os.remove(f)
os.chdir(H)
if __name__=='__main__':
    name=sys.argv[1] if len(sys.argv)>1 else 'nursery';sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1
    asyncio.run(m(name,sc))
    i=Image.open(name+'.png').convert('RGB');i.save(name+'.webp',quality=88,method=6)
    if os.path.getsize(name+'.png')>3e6:i.quantize(256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.NONE).save(name+'.png',optimize=True)
    print(i.size,os.path.getsize(name+'.png')//1024,'KB png',os.path.getsize(name+'.webp')//1024,'KB webp')
