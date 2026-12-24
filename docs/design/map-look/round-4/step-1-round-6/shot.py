"""python3 shot.py: the board. python3 shot.py above|soil|end [date]: one picture alone, 1707 wide, to look at."""
import sys,os,asyncio
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read();one=sys.argv[1:]
css='@font-face{font-family:IS;src:url(../../../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700;font-stretch:75% 100%}*{margin:0;box-sizing:border-box}body{background:#fcfdfb;font-family:IS;color:#16271e;-webkit-font-smoothing:antialiased}canvas{display:block}#b{width:1827px;padding:56px 60px 60px}'+(r('board.css') if os.path.exists('board.css') else '')
js='\n'.join(r(f) for f in('../step-1-round-5/plan.js','../step-1-round-5/photos.js','bed.js','draw.js'))
body=f'<canvas data-w="{one[0]}" data-d="{one[1] if len(one)>1 else ""}"></canvas>' if one else r('board.html')
open('_t.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset=utf-8><style>{css}</style><div id={"o" if one else "b"} style="{"width:1707px" if one else ""}">{body}</div><script>{js}\n(async()=>{{await document.fonts.load("600 15px IS");await load();document.querySelectorAll("canvas[data-w]").forEach(c=>pic(c,c.dataset));window.ok=1}})()</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=1.5)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath('_t.html'));await g.wait_for_function('window.ok',timeout=90000)
    await g.locator('#o' if one else '#b').screenshot(path='/tmp/n-'+one[0]+'.png' if one else 'map-r4-1f-planted-bed.png');await b.close()
try: asyncio.run(m())
finally: os.remove('_t.html')
