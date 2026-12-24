"""python3 pic.py settings|cards: draws the board from shots/ as .png and .webp. Run shots.py first, both through flock /tmp/chrome.lock."""
import os,re,asyncio,sys
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H);r=lambda f:open(f,encoding='utf8').read();O=sys.argv[1]
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
open('f.html','w').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}{r("board.css")}</style><body><script>{r(O+".js")}</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2600,'height':1200})
    g.on('pageerror',lambda e:print('ERR',e));await g.goto('file://'+H+'/f.html');await g.wait_for_timeout(900)
    for l in await g.evaluate("()=>[...document.querySelectorAll('.sheet *')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'||(e.tagName=='IMG'&&!e.naturalWidth)).map(e=>(e.src||e.className)+' '+e.textContent.slice(0,40))"):print(l)
    await g.locator('.sheet').screenshot(path='/tmp/st/board.png');await b.close()
asyncio.run(m());os.remove('f.html')
i=Image.open('/tmp/st/board.png').convert('RGB');i.save(O+'.webp',quality=88,method=6);i.quantize(256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.FLOYDSTEINBERG).save(O+'.png',optimize=True)
print(O,i.size,os.path.getsize(O+'.png')//1024,'KB',os.path.getsize(O+'.webp')//1024,'KB')
