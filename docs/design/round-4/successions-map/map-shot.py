"""python3 map-shot.py: two gardens opened on the kept Map's own page (map-look/round-7), as north.png and pool.png, and where each bed stands (beds.js). The date strip is left out: here the harvest by week stands in its place. The four lines of words under the beds are left out too: this moment needs the crop, the bed and the sowing day, and the harvest gets the room. The window is 60 px taller than the page's own, so the beds are longer. north-phone.png is the same picture at the page's own height (640, clip 348)."""
import asyncio,os,json
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));F='file://'+H+'/../../map-look/round-7/The Map - press it.html';O={}
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    for name,q in (('north','Front Field North'),('pool','Pool Garden')):
      g=await b.new_page(viewport={'width':1280,'height':700},device_scale_factor=2);await g.goto(F);await g.wait_for_function('window.warm',timeout=60000);await g.wait_for_timeout(1500)
      r=await g.evaluate("q=>{const e=[...document.querySelectorAll('b')].find(e=>e.textContent.startsWith(q)&&!e.children.length);const r=e.getBoundingClientRect();return [r.x,r.y]}",q)
      await g.mouse.click(r[0]+30,r[1]+60);await g.wait_for_timeout(1000)
      if name=='north' or True:await g.wait_for_timeout(2500)
      await g.mouse.move(600,60);await g.wait_for_timeout(1000)
      O[name]=await g.evaluate("[...document.querySelectorAll('button')].map(e=>{const r=e.getBoundingClientRect();return [Math.round(r.x-12),Math.round(r.y-116),Math.round(r.width),Math.round(r.height),e.textContent]}).filter(r=>!r[4]&&r[2]>=20&&(r[3]>100||r[2]>100)).map(r=>r.slice(0,4))")
      await g.evaluate("()=>{document.querySelectorAll('.strip').forEach(e=>e.style.visibility='hidden');document.querySelectorAll('.strip *').forEach(e=>e.style.visibility='hidden');document.querySelectorAll('button').forEach(e=>{if(/^Plant \\d/.test(e.textContent))e.style.visibility='hidden'})}")
      await g.wait_for_timeout(400);await g.screenshot(path=f'{H}/{name}.png',clip={'x':12,'y':116,'width':1256,'height':408});await g.close()
    await b.close()
asyncio.run(m());open(H+'/beds.js','w').write('// written by map-shot.py: x, y, width, height of each bed\nconst BEDAT='+json.dumps(O)+';\n');print(O)

# the words that change are taken off: each line of ground is carried across from its two ends
from PIL import Image
import numpy as np
for f,R in(('north',((750,76,890,102),)),):
    i=np.array(Image.open(f'{H}/{f}.png').convert('RGB')).astype(float)
    for r in R:
        a,b,c,d=[2*v for v in r];t=np.linspace(0,1,c-a)[None,:,None];i[b:d,a:c]=i[b:d,a-6:a].mean(1,keepdims=True)*(1-t)+i[b:d,c:c+6].mean(1,keepdims=True)*t
    Image.open(f'{H}/north.png').save(f'{H}/north-start.png')
    Image.fromarray(i.astype('uint8')).save(f'{H}/{f}.png')
