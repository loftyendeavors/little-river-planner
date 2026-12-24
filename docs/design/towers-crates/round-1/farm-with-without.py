"""Draws the farm with and without towers, crates and pots, in the Map's look (shared/kit/farmlook), as farm-with.webp and farm-without.webp."""
import asyncio,re,os
from playwright.async_api import async_playwright
from PIL import Image
K='/home/claude/shared/kit/farmlook/';r=lambda f:open(f,encoding='utf8').read();here=os.path.dirname(os.path.abspath(__file__))
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(here+'/../../library/rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join(r(K+f) for f in('woods.js','land.js','look.js','farm.js','data2.js','gardens.js'))
go='''document.fonts.load('16px IS').then(()=>{const all=[7,8,0,10,1,2,9,3,11,13,12,4,14,15,5,17,6,16,19],few=all.filter(g=>![17,16,19].includes(g));[all,few].forEach((L,i)=>{if(i)for(let j=NAMES.length;j--;)if([17,16,19].includes(NAMES[j][0]))NAMES.splice(j,1);const c=document.getElementById('c'+i),W=820,H=520,s=1.9,X=940,Y=572;farmPic(c,{W,H,s,x:X,y:Y,dpr:1.5,ground:'sage',D:188,only:L,names:0});drawNames(c.getContext('2d'),{S:s,ox:X-W/2/s,oy:Y-H/2/s,D:188,has:new Set(L)})});
 document.title='ok'})'''
open('/tmp/tw/farm.html','w').write(f'<meta charset=utf-8><style>{face}</style><canvas id=c0></canvas><canvas id=c1></canvas><script>{js}\n{go}</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':900,'height':1100},device_scale_factor=1.5)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file:///tmp/tw/farm.html');await g.wait_for_timeout(1500)
    for i,n in enumerate(('with','without')):
      await g.locator(f'#c{i}').screenshot(path='/tmp/tw/f.png');Image.open('/tmp/tw/f.png').convert('RGB').save(f'{here}/farm-{n}.webp',quality=88)
    await b.close()
asyncio.run(m())
