"""python3 mapshot.py: draws his farm on July 8 from the Map's shared look, as pics/map.webp."""
import asyncio,os,base64,io
from playwright.async_api import async_playwright
from PIL import Image
import pic
K='/home/claude/shared/kit/farmlook/'
s='\n'.join(open(K+f,encoding='utf8').read() for f in('woods.js','land.js','look.js','farm.js','data2.js','gardens.js'))
async def go():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page()
        g.on('pageerror',lambda e:print('ERROR',e))
        open('m-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{pic.FACE}</style><body style="font:15px IS">x<canvas id="c"></canvas><script>{s}</script>')
        await g.goto('file://'+os.path.abspath('m-f.html'))
        u=await g.evaluate("async()=>{await document.fonts.load('640 15px IS');await new Promise(r=>setTimeout(r,500));const c=document.getElementById('c');CanvasRenderingContext2D.prototype.fillText=()=>{};const r=farmPic(c,{W:1263,H:758,s:1.083,x:583,y:350,dpr:2.2,ground:'sage',D:188});if(r&&r.then)await r;await new Promise(r=>setTimeout(r,800));return c.toDataURL('image/png')}")
        await b.close();os.remove('m-f.html')
        i=Image.open(io.BytesIO(base64.b64decode(u.split(',')[1]))).convert('RGB');print(i.size);i.save('pics/map.webp',quality=84);i.resize((1263,758)).save('/tmp/wv/m.png')
asyncio.run(go())
