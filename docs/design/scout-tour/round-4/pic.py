"""python3 pic.py: draws the board from shots/ as tour-marker.png and .webp, and says what is cut or under 13 px. Run shots.py first."""
import os,re,asyncio,sys
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H);r=lambda f:open(f,encoding='utf8').read();OUT=sys.argv[1] if len(sys.argv)>1 else 'tour-marker'
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
open('f.html','w').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}{r("board.css")}</style><body><script>{r("board.js")}</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2330,'height':1200})
    g.on('pageerror',lambda e:print('ERR',e));await g.goto('file://'+H+'/f.html');await g.wait_for_timeout(900)
    for l in await g.evaluate("()=>[...document.querySelectorAll('.sheet *')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'||(e.tagName=='IMG'&&!e.naturalWidth)).map(e=>(e.src||e.className)+' '+e.textContent.slice(0,40))"):print(l)
    await g.locator('.sheet').screenshot(path='/tmp/w/board.png');await b.close()
asyncio.run(m());os.remove('f.html')
i=Image.open('/tmp/w/board.png').convert('RGB');i.save(OUT+'.webp',quality=88,method=6);i.quantize(256,method=Image.Quantize.MEDIANCUT,dither=Image.Dither.FLOYDSTEINBERG).save(OUT+'.png',optimize=True)
print(i.size,os.path.getsize(OUT+'.png')//1024,'KB',os.path.getsize(OUT+'.webp')//1024,'KB')
