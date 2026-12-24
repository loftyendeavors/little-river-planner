"""python3 shot.py: draws the board. python3 shot.py full|head|real: one way alone at the true size, 1707 wide, for looking at."""
import sys,os,asyncio
from playwright.async_api import async_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
one=sys.argv[1] if len(sys.argv)>1 else ''
FACE='@font-face{font-family:IS;src:url(../../../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700;font-stretch:75% 100%}'
css=FACE+'*{margin:0;box-sizing:border-box}body{background:#fcfdfb;font-family:IS;color:#16271e;-webkit-font-smoothing:antialiased}canvas{display:block}#b{width:1827px;padding:56px 60px 60px}'+(r('board.css') if os.path.exists('board.css') else '')
js='\n'.join(r(f) for f in('icons.js','plan.js','leaves.js','bed.js'))
H=628
draw='''const pic=(c,way)=>{const D=2,W=1707,H=%d;c.width=W*D;c.height=H*D;c.style.width=W+'px';c.style.height=H+'px';const g=c.getContext('2d');g.scale(D,D);ground(g,W,H);const p=104,big=14*p+p*.755+44;garden(g,way,(W-big)/2,28,p,430,true);garden(g,way,(W-big)/2,532-10,18.6,71,false);g.font='500 17px IS';g.fillStyle='#33443b';g.textAlign='left';g.fillText('The same garden at the size it has on the whole farm',(W-big)/2+304,565)};'''%H
body='<canvas data-w="%s"></canvas>'%one if one else r('board.html')
open('_t.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset=utf-8><style>{css}</style><div id={"o" if one else "b"} style="width:{"1707px" if one else ""}">{body}</div><script>{js}\n{draw}\n(async()=>{{await document.fonts.load("600 15px IS");await load();document.querySelectorAll("canvas[data-w]").forEach(c=>pic(c,c.dataset.w));window.ok=1}})()</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=2 if one else 1.5)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath('_t.html'));await g.wait_for_function('window.ok',timeout=60000)
    await g.locator('#o' if one else '#b').screenshot(path='/tmp/'+one+'.png' if one else 'map-r4-1-planted-bed.png');await b.close()
asyncio.run(m());os.remove('_t.html')
