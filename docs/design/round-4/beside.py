"""python3 beside.py <folder> "<page name>" [before]: what he gets. Every picture of the page, the drawing before over (laptop) or beside (phone) the new one, at one size, as first.png and first.webp.
Reads laptop.png, laptop-2.png ... and phone.png, phone-2.png ... (element shots at device scale 2: laptop 1707 x 842 CSS px, phone 390 x 844) and the same names with before- in front, where there is one.
titles.json in the folder, if there is one, names them in a few words: {"laptop-2":"A bed open"}. Run through: flock /tmp/chrome.lock"""
import sys,os,asyncio,json
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(sys.argv[1]);T=sys.argv[2];S=sys.argv[3] if len(sys.argv)>3 else 'before'
has=lambda f:os.path.exists(f'{D}/{f}.png');names=json.load(open(D+'/titles.json',encoding='utf8')) if os.path.exists(D+'/titles.json') else {}
if not has('laptop') and not has('phone'):sys.exit('no pictures')
im=lambda f,w:f'<img src="file://{D}/{f}.png" style="width:{w}px">'
L=[f for f in ['laptop']+[f'laptop-{i}' for i in range(2,9)] if has(f)];P=[f for f in ['phone']+[f'phone-{i}' for i in range(2,9)] if has(f)]
t=lambda f:names.get(f,'')
h=''
for f in L:
    b=has(f'{S}-{f}');h+=f'<section>{"<h3>"+t(f)+"</h3>" if t(f) else ""}{"<h2>Before</h2>"+im(S+"-"+f,1400) if b else ""}<h2>New</h2>{im(f,1400)}</section>'
rows=[];cell=lambda f,l,n='':f'<div class="c"><h2>{l}{" <i>"+n+"</i>" if n else ""}</h2><div class="p">{im(f,436)}</div></div>'
for f in P:
    c=([cell(f'{S}-{f}','Before',t(f))] if has(f'{S}-{f}') else [])+[cell(f,'New',t(f))]
    if rows and len(rows[-1])+len(c)<=3:rows[-1]+=c
    else:rows.append(c)
h+=''.join(f'<section class="r">{"".join(r)}</section>' for r in rows)
h=f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;src:url(file://{H}/../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}
body{{margin:0}}.s{{width:1480px;padding:44px 40px;background:#fcfcfa;font-family:IS;color:#14231b;box-sizing:border-box}}h1{{font:700 44px/48px IS;letter-spacing:-.03em;margin:0 0 8px}}h2{{font:600 24px/32px IS;margin:24px 0 10px}}h2 i{{font-style:normal;font-weight:450;color:#52645a;font-size:20px}}h3{{font:650 30px/36px IS;letter-spacing:-.02em;margin:40px 0 0}}img{{display:block}}section+section{{margin-top:40px}}.p{{width:436px;border-radius:50px;overflow:hidden;box-shadow:0 0 0 4px #14231b;margin:4px}}.r{{display:flex;gap:34px}}</style>
<div class="s"><h1>{T}</h1>{h}</div>'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1480,'height':1200},device_scale_factor=1.5)
    # the chat shows at most 8000 px: a tall board is saved a little smaller instead of being shrunk there
    f=D+'/.beside.html';open(f,'w',encoding='utf8').write(h);await g.goto('file://'+f);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(300)
    # the chat shows at most 8000 px: a board taller than that becomes two, first (laptop) and first-phone
    q=(await g.locator('.s').bounding_box())['height']*1.5;two=q>7950 and L and P;O=['first','first-phone'] if two else ['first']
    for n,o in enumerate(O):
        if two:await g.evaluate("n=>document.querySelectorAll('section').forEach(e=>e.style.display=(e.matches('.r')==!!n)?'':'none')",n)
        await g.locator('.s').screenshot(path=f'{D}/{o}.png')
    if not two and os.path.exists(D+'/first-phone.webp'):os.remove(D+'/first-phone.webp')
    await b.close();os.remove(f)
    for o in O:
        i=Image.open(f'{D}/{o}.png').convert('RGB')
        if i.height>7950:i=i.resize((round(i.width*7950/i.height),7950),Image.LANCZOS)
        i.save(f'{D}/{o}.webp',quality=90);print(o,i.size)
asyncio.run(m())
