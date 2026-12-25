"""python3 shoot.py [start]: laptop.png (To sell), -2 (Picked), -3 (Asked), phone.png and phone-2.png of page.js, from ../../parts. With "start" the older drawings: start-laptop.png (library/rating-board-3/round-3/fc3.js, "On the whole screen", one laptop frame of it) and start-phone.png (forecast-crops/round-3, Picked: fc3 has no phone).
Element shots at device scale 2. Lists what is cut, meets its neighbor, is under 13 px, or is a key under 48 on the phone. Run through: flock /tmp/chrome.lock"""
import sys,re,os,asyncio,tempfile
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));O=os.environ.get('OUT',H);D=os.path.abspath(H+'/../..');T=tempfile.mkdtemp();r=lambda f:open(D+'/'+f,encoding='utf8').read()
def parts(folder,js,css,out):
    src=r(folder+js);use='\n'.join(r(folder+m) for m in re.findall(r'^//use (\S+)',src,re.M))
    for n,f,v in re.findall(r'^//data (\S+) (\S+) (.+)$',src,re.M):use+=f'\nconst {n}=(()=>{{{r(folder+f)}\nreturn{{{",".join(v.split())}}}}})();'
    open(out,'w',encoding='utf8').write(f'''<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}/{folder}"><style>@font-face{{font-family:IS;src:url(file://{D}/../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}{r("parts/parts.css")}{r(folder+css)}</style><body><script>{('globalThis.WAY='+os.environ['WAY']+';') if os.environ.get('WAY') else ''}const PARTS="file://{D}/parts/";{r("parts/icons.js")}\n{r("parts/parts.js")}\n{{{use}\n{src}}}</script>''')
def fc3(out):
    B='library/rating-board-3/';o=B+'round-3/';face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('library/rating-board-1/UI-rating-board-1.html')).group(0)
    pre=r(B+'improve/forecast.js').split('/*board*/')[0]
    open(out,'w',encoding='utf8').write(f'''<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}/{o}"><style>{face}\n{r(B+"redraw/base.css")}\n{r(o+"sys.css")}\n{r(B+"improve/forecast.css")}{r(o+"fc3.css")}.sheet{{--w:1987px!important}}#big .lp{{width:1707px;height:842px}}</style><body><script>{{{r(B+"redraw/data.js")}\n{r(B+"redraw/kit.js").replace('src="ph/','src="../redraw/ph/')}\n{r(o+"kit.js")}\n{pre}{r(o+"fc3.js")}}}</script>''')
CHECK='''()=>{const o=[],box=x=>{const g=document.createRange();g.selectNodeContents(x);return g.getBoundingClientRect()};document.querySelectorAll('.lap,.ph').forEach(p=>{const P=p.getBoundingClientRect(),n=p.className;const L=[...p.querySelectorAll('*')].filter(e=>!e.children.length&&(e.textContent||'').trim()).map(e=>[e.textContent.trim().slice(0,24),box(e),e]);
L.forEach(([t,b,e])=>{if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+' small: '+t);if(b.right>P.right-4||b.left<P.left+4)o.push(n+' side: '+t)});
L.forEach((a,i)=>L.slice(i+1).forEach(b=>{if(a[2].closest('.nav')||b[2].closest('.nav'))return;const x=Math.min(a[1].right,b[1].right)-Math.max(a[1].left,b[1].left),y=Math.min(a[1].bottom,b[1].bottom)-Math.max(a[1].top,b[1].top);if(x>-2&&y>5)o.push(n+' meet: '+a[0]+' / '+b[0])}));
if(n=='ph')p.querySelectorAll('.k').forEach(e=>{const b=e.getBoundingClientRect();if(b.width<48||b.height<48)o.push('key under 48: '+e.textContent)})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,40)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    async def shot(html,sel,png,n=0,w=2400,frame=None,check=False):
      g=await b.new_page(viewport={'width':w,'height':1300},device_scale_factor=2);g.on('console',lambda e:print('LOG',e.text));g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+html);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(700)
      if check:
        for l in await g.evaluate(CHECK):print(l)
      for s,f in zip(sel,png):
        s,_,q=s.partition('@');e=g.locator(s).nth(int(q or n));await e.screenshot(path=f'{O}/{f}.png');i=Image.open(f'{O}/{f}.png')
        if frame and i.size!=frame:print(f,'was',i.size);i=i.convert('RGB');c=Image.new('RGB',frame,i.getpixel((i.width//2,6)));c.paste(i.crop((0,0,min(i.width,frame[0]),min(i.height,frame[1]))),((frame[0]-min(i.width,frame[0]))//2,0));c.save(f'{O}/{f}.png')
        print(f,Image.open(f'{O}/{f}.png').size)
      await g.close()
    if 'start' in sys.argv:
      fc3(T+'/s.html');await shot(T+'/s.html',['#big .lp'],['start-laptop'],w=2000,frame=(3414,1684))
      parts('forecast-crops/round-3/','forecast.js','forecast.css',T+'/p.html');await shot(T+'/p.html',['.ph'],['start-phone'])
    else:
      parts('round-4/forecast/','page.js','page.css',T+'/n.html');await shot(T+'/n.html',['.lap','.lap@1','.lap@2','.ph','.ph@1'],['laptop','laptop-2','laptop-3','phone','phone-2'],check=True,w=2000)
    await b.close()
asyncio.run(m())
