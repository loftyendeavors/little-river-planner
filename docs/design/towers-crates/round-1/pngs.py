"""Saves the towers and plants with a clear ground into shared/kit/farmlook/towers/ (webp with alpha)."""
import asyncio,re,os,io
from playwright.async_api import async_playwright
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__));K=D+'/../../crop-card/round-11/';O='/home/claude/shared/kit/farmlook/towers/';os.makedirs(O,exist_ok=True);r=lambda f:open(f,encoding='utf8').read()
js='window.DAY=1;'+'\n'.join(r(f) for f in(D+'/assets.js',D+'/crate-assets.js',K+'map/farm.js',K+'kit0.js',K+'kit.js',K+'map/map.js',K+'map/parts.js'))+'\n{'+'\n'.join(r(f) for f in(K+'card.js',D+'/real.js',D+'/t.js',D+'/pngs.js'))+'}'
open('/tmp/tw/pngs.html','w').write(f'<meta charset=utf-8><style>*{{margin:0}}body{{background:transparent}}svg,img{{display:block}}</style><body><script>{js}</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':1600,'height':1400});g.on('pageerror',lambda e:print('ERROR',e))
    await g.goto('file:///tmp/tw/pngs.html');await g.wait_for_timeout(3000)
    for e in await g.query_selector_all('.px'):
      n=await e.get_attribute('id');i=Image.open(io.BytesIO(await e.screenshot(omit_background=True)));i.crop(i.getchannel('A').getbbox()).save(O+n+'.webp',quality=90,method=5)
    await b.close()
asyncio.run(m())
