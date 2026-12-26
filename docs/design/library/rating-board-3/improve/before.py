"""python3 before.py: pictures the version each piece goes on from (../redraw), without its numbers, into before/."""
import re,os,asyncio,io
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));R=os.path.join(H,'..','redraw');os.chdir(R)
r=lambda f:open(f,encoding='utf8').read() if os.path.exists(f) else ''
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../rating-board-1/UI-rating-board-1.html')).group(0)
# board, what to picture (selector, which one), name
W=[('cal','.lp',1,'cal-lap'),('cal','.p',4,'cal-ph'),('crops','.row>div>.lp',2,'crops-open'),('crops','.row>div>.lp',0,'crops-shut'),('crops','.p',2,'crops-ph'),('delay','.lp',0,'delay-lap'),('delay','.p',0,'delay-ph'),('forecast','.lp',0,'forecast'),('timeline','.lp',1,'timeline')]
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2200,'height':1200},device_scale_factor=1.5);last=''
    for n,s,i,o in W:
      if n!=last:
        open('_b.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{r(n+".css")}\n.mk{{display:none!important}}</style><body><script>{{{r("data.js")}\n{r("kit.js")}\n{r(n+".js")}}}</script>')
        await g.goto('file://'+os.path.abspath('_b.html'));await g.wait_for_timeout(700);last=n
        print(n,await g.evaluate("()=>[...document.querySelectorAll('.lp,.p')].map((e,i)=>e.className+Math.round(e.offsetWidth)+'x'+Math.round(e.offsetHeight)).join(' ')"))
      im=Image.open(io.BytesIO(await g.locator(s).nth(i).screenshot(omit_background=True))).convert('RGB');im.save(os.path.join(H,'before',o+'.webp'),quality=88,method=6);print(o,im.size)
    await b.close()
asyncio.run(m());os.remove('_b.html')
