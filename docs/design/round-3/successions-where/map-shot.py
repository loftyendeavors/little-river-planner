"""python3 map-shot.py: the kept Map's own page (map-look/round-7), Front Field North opened, as map.png. The words over and under beds 10 and 11 are left out; page.js writes them."""
import asyncio,os
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));F='file://'+H+'/../../map-look/round-7/The Map - press it.html'
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1280,'height':920},device_scale_factor=2);await g.goto(F);await g.wait_for_function('window.warm',timeout=60000);await g.wait_for_timeout(1500)
    await g.mouse.click(400,258);await g.wait_for_timeout(3000);await g.mouse.move(600,60);await g.wait_for_timeout(1200)
    await g.evaluate("""()=>{document.querySelectorAll('canvas').forEach(c=>{const r=c.getBoundingClientRect(),x=Math.round(r.x),y=Math.round(r.y),h=Math.round(r.height);if(y==726&&h==150)c.style.clipPath='inset(0 0 60px 0)';if(y==168&&h==708)c.style.clipPath='inset(0 0 58px 0)';if(x==910&&(y==726||y==168))c.style.visibility='hidden'});document.querySelectorAll('button').forEach(e=>{if(/^Plant 3/.test(e.textContent))e.style.visibility='hidden'})}""")
    await g.wait_for_timeout(500);await g.screenshot(path=H+'/map.png',clip={'x':12,'y':116,'width':1256,'height':792});await b.close()
asyncio.run(m())
# the words of beds 10 and 11 go: each line of ground is carried across from its two ends
from PIL import Image
import numpy as np
i=np.array(Image.open(H+'/map.png').convert('RGB')).astype(float)
for x0,y0,x1,y1 in((764,186,904,220),(752,736,908,766),(60,815,340,848),(345,815,500,838),(540,815,660,838),(665,815,1230,848)):
    a,b,c,d=[int(2*v) for v in(x0-12,y0-116,x1-12,y1-116)];t=np.linspace(0,1,c-a)[None,:,None];i[b:d,a:c]=i[b:d,a-6:a].mean(1,keepdims=True)*(1-t)+i[b:d,c:c+6].mean(1,keepdims=True)*t
Image.fromarray(i.astype('uint8')).save(H+'/map.png')
