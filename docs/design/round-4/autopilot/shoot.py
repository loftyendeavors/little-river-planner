"""python3 shoot.py [A|B, a trial way, kept in /tmp]: laptop.png, laptop-2.png, phone.png, phone-2.png of page.js, drawn with parts/.
Element shots at device scale 2. Lists what is cut, meets its neighbor, is under 13 px, or is a press under 48. Run through: flock /tmp/chrome2.lock"""
import re,os,sys,asyncio
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../..')+'/';r=lambda f:open(D+f,encoding='utf8').read();WAY=sys.argv[1] if len(sys.argv)>1 else '';T='/tmp/autopilot-r4/';os.makedirs(T,exist_ok=True)
CHECK=re.search(r"CHECK='''(.*?)'''",r('round-4/pests/shoot.py'),re.S).group(1)
face=f'@font-face{{font-family:"IS";src:url(file://{D}../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}'
js=f'const WAY="{WAY}",PARTS="file://{D}parts/",HOUSES="file://{D}growing/round-1/houses/";'+r('parts/icons.js')+'\n'+r('parts/parts.js')+'\n{'+r('round-4/what-comes-on-when/symbols.js')+'\n'+r('round-4/autopilot/page.js')+'}'
open(T+'page.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("parts/parts.css")}\n{r("round-4/autopilot/page.css")}</style><body><script>{js}</script>')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':3600,'height':1800},device_scale_factor=2)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+T+'page.html');await g.evaluate('document.fonts.ready');await g.wait_for_timeout(500)
    for l in await g.evaluate(CHECK):print(l)
    for s,n in (('.lap','laptop'),('.ph','phone')):
      for i in range(2):
        q=f'{T if WAY else H+"/"}{WAY}{n}{"-2" if i else ""}.png';await g.locator(s).nth(i).screenshot(path=q);print(os.path.basename(q),Image.open(q).size)
    await b.close()
asyncio.run(m())
