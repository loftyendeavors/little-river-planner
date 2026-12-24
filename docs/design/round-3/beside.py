"""python3 beside.py <folder> "<page name>": the first hand-in. Puts start-laptop.png over laptop.png and start-phone.png beside phone.png, same size, as first.png and first.webp.
All four are element shots at device scale 2 (laptop 1707 x 842 CSS px, phone 390 x 844). A missing start-phone.png is left out. A second round: python3 beside.py <folder> "<name>" round-1 sets round-1-laptop.png and round-1-phone.png beside the new ones; laptop-2.png and phone-2.png, if there, stand under them. Run through: flock /tmp/chrome.lock"""
import sys,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(sys.argv[1]);T=sys.argv[2];S=sys.argv[3] if len(sys.argv)>3 else 'start'
has=lambda f:os.path.exists(f'{D}/{f}.png')
for f in ('laptop','phone'):
    if not has(f):sys.exit('missing '+f+'.png')
im=lambda f,w:f'<img src="file://{D}/{f}.png" style="width:{w}px">'
h=f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;src:url(file://{H}/../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}
body{{margin:0}}.s{{width:1480px;padding:44px 40px;background:#fcfcfa;font-family:IS;color:#14231b;box-sizing:border-box}}h1{{font:700 44px/48px IS;letter-spacing:-.03em;margin:0 0 28px}}h2{{font:600 26px/32px IS;margin:32px 0 12px}}img{{display:block}}.p{{width:520px;border-radius:58px;overflow:hidden;box-shadow:0 0 0 4px #14231b;margin:4px}}.r{{display:flex;gap:64px}}</style>
<div class="s"><h1>{T}</h1>{'<h2>Older drawing</h2>'+im(S+'-laptop',1400) if has(S+'-laptop') else ''}<h2>New</h2>{im('laptop',1400)}{'<div style="height:28px"></div>'+im('laptop-2',1400) if has('laptop-2') else ''}<div class="r">{'<div><h2>Older, phone</h2>'+'<div class="p">'+im(S+'-phone',520)+'</div></div>' if has(S+'-phone') else ''}<div><h2>New, phone</h2><div class="p">{im('phone',520)}</div></div></div>{'<div class="r"><div style="width:528px"></div><div><div style="height:28px"></div><div class="p">'+im('phone-2',520)+'</div></div></div>' if has('phone-2') else ''}</div>'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1480,'height':1200},device_scale_factor=1.5)
    t=D+'/.beside.html';open(t,'w',encoding='utf8').write(h);await g.goto('file://'+t);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(300)
    await g.locator('.s').screenshot(path=D+'/first.png');await b.close();os.remove(t)
asyncio.run(m());i=Image.open(D+'/first.png').convert('RGB');i.save(D+'/first.webp',quality=90);print(i.size)
