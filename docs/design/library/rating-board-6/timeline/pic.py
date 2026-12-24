"""python3 pic.py [scale] [-s]: draws board.js as timeline.png and .webp. -s also saves every laptop page and phone alone in /tmp. Lists what is cut, spills or is under 13 px.
Frame, fonts and figures are read from today-widgets/round-1 and round-4 and from rating-board-3; the bed card from crop-card/round-11, in its own shadow so its styles can't leak."""
import sys,os,re,json,asyncio,importlib.util
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../../..')
r=lambda f:open(f,encoding='utf8').read()
CHECK='''()=>{const o=[],sz={};document.querySelectorAll('.lap,.fr3').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth;p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.closest('.mk')||[...e.childNodes].every(c=>c.nodeType!=3||!c.data.trim()))return;const q=e.getBoundingClientRect(),t=n+' '+e.textContent.slice(0,40);if(!q.width||q.top>P.bottom)return;if(q.right>P.right-6*z||q.left<P.left+4*z)o.push('side '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push('cut '+t);const f=parseFloat(getComputedStyle(e).fontSize);if(f<13)o.push('small '+f+' '+t);sz[f]=(sz[f]||0)+1})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});document.querySelectorAll('.fr3 .pk,.fr3 .ky,.lap .ky').forEach(k=>{if(k.offsetHeight<48)o.push('key '+k.offsetHeight+' '+k.textContent)});o.push('sizes '+JSON.stringify(sz));o.push('height '+document.querySelector('.sheet').offsetHeight);return[...new Set(o)]}'''
def page(board,extra=()):
    s=importlib.util.spec_from_file_location('p1',D+'/today-widgets/round-1/pic.py');p1=importlib.util.module_from_spec(s);s.loader.exec_module(p1)
    css=p1.css()+r(D+'/today-widgets/round-4/today.css')+r(H+'/tl.css')+''.join(r(f) for f in extra if f.endswith('.css'))
    C=D+'/crop-card/round-11/'
    ccss=(r(C+'base.css')+r(C+'sys.css')+r(C+'card.css')).replace(':root',':host')
    farm=r(C+'map/map.js');mo=re.search(r"MO=\[.*?\]",farm)[0];ms=re.search(r"MS=\[.*?\]",farm)[0];dd=re.search(r"dd=n=>\{.*?\}(?=[;,\n])",farm)[0]
    cjs='const '+mo+','+ms+','+dd+',tw=(s,z=13,w=600)=>{const c=tw.c||(tw.c=document.createElement("canvas").getContext("2d"));c.font=w+" "+z+"px IS";return c.measureText(s).width};\n'+r(C+'kit0.js').replace('../../library/',D+'/library/')+r(C+'card.js')+r(H+'/cards.js')
    old=r(D+'/library/rating-board-3/improve/timeline.js').split('const draw=o=>')[0].replace('window.__own=1;','')
    tl4=r(D+'/library/rating-board-3/round-3/tl4.js').split('const draw3=')[0].replace('window.__own=1;','')
    js=p1.js([])+'\n{'+r(D+'/today-widgets/round-4/widgets.js')+'\n{'+old+tl4+r(H+'/bars.js')+''.join(r(f) for f in extra if f.endswith('.js'))+r(board)+'}}'
    os.chdir(os.path.dirname(os.path.abspath(board)))
    return f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}/today-widgets/round-1/"><style>{css}</style><body><script>const HERE="file://{os.path.dirname(os.path.abspath(board))}/";window.CCSS={json.dumps(ccss)};{{{cjs}}}</script><script>document.fonts.load("600 13px IS").then(()=>{{{js}\nplaceMarks()}})</script>'
async def draw(html,out,sc,singles):
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e))
    f=os.path.abspath('f.html');open(f,'w',encoding='utf8').write(html);await g.goto('file://'+f);await g.wait_for_timeout(1000)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=out+'.png')
    if singles:
      n=await g.locator('.alone').count()
      for i in range(n):await g.locator('.alone').nth(i).screenshot(path=f'/tmp/{out}-{i}.png')
    await b.close();os.remove(f)
def run(board,out,extra=()):
    a=[x for x in sys.argv[1:] if x[0]!='-'];asyncio.run(draw(page(board,extra),out,float(a[0]) if a else 1.3,'-s' in sys.argv))
    i=Image.open(out+'.png').convert('RGB');os.path.getsize(out+'.png')>3e6 and i.point(lambda v:min(255,(v+1)//3*3)).save(out+'.png',optimize=True)
    i.save(out+'.webp',quality=88,method=6);print(i.size,os.path.getsize(out+'.png')//1024,'KB png',os.path.getsize(out+'.webp')//1024,'KB webp')
if __name__=='__main__':run(H+'/board.js','timeline')
