"""python3 before.py: the same moments of the kept drawing (farm-drawing/round-1/setup-2-garden.js), drawn again from its own source at true size, without the numbers."""
import re,os,asyncio
from playwright.async_api import async_playwright
O='/home/claude/design/docs/design/';S=O+'farm-drawing/round-1/';OUT=O+'round-7/making-a-garden/'
r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(O+'library/rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join(r(S+f) for f in('farm.js','kit0.js','kit.js','bar.js','m.js','parts.js','g.js','setup-2-garden.js')).replace('src="ph/','src="../../library/rating-board-3/redraw/ph/')
css='\n'.join(r(S+f) for f in('base.css','sys.css','bar.css','map.css','setup.css'))
H='/tmp/making-a-garden-before.html'
open(H,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{S}"><style>{face}\n{css}\n.mk{{display:none!important}}</style><body><script>document.fonts.load("620 13px IS").then(()=>{{{js}}})</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+H);await g.wait_for_timeout(1800)
    for i,n in((0,'laptop'),(1,'laptop-2')):await g.locator('.scr').nth(i).screenshot(path=f'{OUT}before-{n}.png')
    for i,n in((0,'phone'),(1,'phone-2')):
        e=g.locator('.ph0').nth(i);print(await e.bounding_box());await e.screenshot(path=f'{OUT}before-{n}.png')
    await b.close()
asyncio.run(m())
