"""python3 pic.py <board> [scale]: draws <board>.js as <board>.png and .webp. The bar, letters and icons come from today-widgets/round-1, the bed from map-look/round-4/step-1-round-9. Run through: flock /tmp/chrome.lock"""
import sys,os,asyncio,importlib.util
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../../..');M=D+'/map-look/round-4/step-1-round-9/'
r=lambda f:open(f,encoding='utf8').read()
CHECK='''()=>{const o=[];document.querySelectorAll('.phn,.lap,.ntz,.tab').forEach(w=>{const P=w.getBoundingClientRect();w.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const r=e.getBoundingClientRect(),t=w.className+': '+e.textContent.slice(0,50);if(!r.width)return;if(r.right>P.right-3||r.left<P.left-1||r.bottom>P.bottom+1)o.push('OUT '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('CUT '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push('small '+t)});w.querySelectorAll('.key,.sq,.rd,.pill,.seg').forEach(k=>{if(k.offsetHeight<48)o.push('KEY '+k.offsetHeight+' '+k.textContent)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
def page(css,js,folder):
    s=importlib.util.spec_from_file_location('p1',D+'/today-widgets/round-1/pic.py');p1=importlib.util.module_from_spec(s);s.loader.exec_module(p1);os.chdir(folder)
    os.chdir(D+'/today-widgets/round-1');a,b=p1.css(),p1.js([]);os.chdir(folder)
    m='\n'.join(r(f) for f in(H+'/farm-data.js',M+'icons.js',M+'bed.js',H+'/map.js')).replace('const ground=','const ground0=').replace('up(w/2,w/2,()=>head(','if(!o.bare)up(w/2,w/2,()=>head(')
    return f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}/today-widgets/round-1/"><style>{a}\n{css}</style><body><script>{{{b}\nconst PHOTO={{}};window.DRAW={{}};{{const MAPX=(()=>{{{m}\n{js[0]}\nreturn{{ks:[...new Set([...JUL5,...JUL8].flatMap(b=>b.now.map(q=>q.ph)).filter(Boolean)),...(typeof MORE=="undefined"?[]:MORE)],load:loadBy}}}})();window.MAPX=MAPX}}\n{{{js[1]}}}\n(async()=>{{await document.fonts.load("600 15px IS");await MAPX.load(MAPX.ks);document.querySelectorAll("canvas[data-f]").forEach(c=>{{const W=+c.dataset.w,H=+c.dataset.h,Q=2;c.width=W*Q;c.height=H*Q;c.style.width=W+"px";c.style.height=H+"px";const g=c.getContext("2d");g.scale(Q,Q);DRAW[c.dataset.f](g,W,H)}});window.ok=1}})()}}</script>'
async def shot(html,folder,name,sc,sel='.sheet0'):
  f=folder+'/_'+name+'.html';open(f,'w',encoding='utf8').write(html)
  try:
   async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2500,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e))
    await g.goto('file://'+f);await g.wait_for_function('window.ok',timeout=15000);await g.wait_for_timeout(500)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator(sel).screenshot(path=folder+'/'+name+'.png');await b.close()
  finally: os.remove(f)
  i=Image.open(folder+'/'+name+'.png').convert('RGB');i.save(folder+'/'+name+'.webp',quality=88,method=6);k=os.path.getsize(folder+'/'+name+'.png')
  if k>3e6:i.quantize(256,dither=Image.Dither.FLOYDSTEINBERG).save(folder+'/'+name+'.png',optimize=True)
  print(name,i.size,k//1024,'KB, now',os.path.getsize(folder+'/'+name+'.png')//1024)
if __name__=='__main__':
    n=sys.argv[1];asyncio.run(shot(page(r(H+'/look.css'),(r(H+'/draw.js'),r(H+'/'+n+'.js')),H),H,n,float(sys.argv[2]) if len(sys.argv)>2 else 1))
