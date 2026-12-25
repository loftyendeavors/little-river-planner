"""Draws the six pictures in one go: flock /tmp/chrome.lock python3 shoot.py [scale]. Same page as ../../parts/draw.py makes."""
import os,re,sys,asyncio
from playwright.async_api import async_playwright
D=os.path.dirname(os.path.abspath(__file__));H=os.path.abspath(D+'/../../parts');r=lambda f:open(f,encoding='utf8').read()
src=r(D+'/timeline.js');use='\n'.join(r(D+'/'+m) for m in re.findall(r'^//use (\S+)',src,re.M))
html=f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}/"><style>@font-face{{font-family:IS;src:url(file://{H}/../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}{r(H+"/parts.css")}{r(D+"/timeline.css")}</style><body><script>{("globalThis.WAY='"+os.environ["WAY"]+"';") if os.environ.get("WAY") else ""}const PARTS="file://{H}/";{r(H+"/icons.js")}\n{r(H+"/parts.js")}\n{{{use}\ndocument.fonts.load("600 15px IS").then(()=>document.fonts.load("400 15px IS")).then(()=>{{{src}}})}}</script>'
S=[('.lap',2,os.environ.get('OUT') or 'laptop')]
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2400,'height':1200},device_scale_factor=float(sys.argv[1]) if len(sys.argv)>1 else 2)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e,(e.stack or '')[:300]));t=D+'/.shoot.html';open(t,'w',encoding='utf8').write(html)
    try:
      await g.goto('file://'+t);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(700)
      for s,n,o in S:await g.locator(s).nth(n).screenshot(path=f'{D}/{o}.png',timeout=8000)
    finally:await b.close();os.remove(t)
asyncio.run(m())
