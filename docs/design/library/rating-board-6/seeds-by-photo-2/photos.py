"""flock /tmp/chrome.lock python3 photos.py: saves the packet pictures in pictures.js as pics/<name>.webp, three times their size."""
import os,io,asyncio
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));P=os.path.abspath(H+'/../../../parts');r=lambda f:open(f,encoding='utf8').read()
js='\n'.join(r(f) for f in(P+'/icons.js',P+'/parts.js',H+'/../nursery-2/trays.js',H+'/../seeds-by-photo/packets.js',H+'/pictures.js'))
html=f'<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;src:url(file://{P}/../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}{r(P+"/parts.css")}body{{background:none}}.x{{width:max-content;margin:8px}}</style><body><script>const PARTS="file://{P}/";{js};document.body.innerHTML=DEFS+Object.keys(PIC).map(n=>`<div class="x" id="${{n}}">${{PIC[n]()}}</div>`).join("")</script>'
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':900,'height':900},device_scale_factor=3);f=H+'/.x.html';open(f,'w',encoding='utf8').write(html)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+f);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(400)
    for e in await g.locator('.x').all():Image.open(io.BytesIO(await e.locator('>svg').screenshot(omit_background=True))).save(f'{H}/pics/{await e.get_attribute("id")}.webp',quality=92,method=6)
    await b.close();os.remove(f)
asyncio.run(m());print(len(os.listdir(H+'/pics')),'pictures')
