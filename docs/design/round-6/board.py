"""python3 board.py <folder> "<page name>": the board he gets. Before and now side by side, every change numbered, one plain line for each.
Reads laptop.png, laptop-2.png ... and phone.png, phone-2.png ... (the page alone at device scale 2: laptop 1707 wide, phone 390 wide) and the same names with before- in front.
notes.json: {"names":{"laptop-2":"A zone opened"},"notes":{"laptop":[[x,y,"One plain line"],...],"phone":[...]}}; x,y in the page's own px (1707 or 390 wide), where the number stands on the new picture. Numbers run on over the whole board.
Writes board.webp, and board-phone.webp too when one picture would be taller than the chat shows. Run through: flock /tmp/chrome.lock"""
import sys,os,asyncio,json,html as H
from playwright.async_api import async_playwright
from PIL import Image
Z=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(sys.argv[1]);T=sys.argv[2]
N=json.load(open(D+'/notes.json',encoding='utf8'));nm=N.get('names',{});nt=N.get('notes',{});has=lambda f:os.path.exists(f'{D}/{f}.png')
L=[f for f in ['laptop']+[f'laptop-{i}' for i in range(2,12)] if has(f)];P=[f for f in ['phone']+[f'phone-{i}' for i in range(2,20)] if has(f)]
if not L and not P:sys.exit('no pictures')
for k in nt:
    if not has(k):sys.exit(f'notes for a picture that is not there: {k}')
n=0;num={}
for f in L+P:
    for q in nt.get(f,[]):n+=1;num.setdefault(f,[]).append((n,q))
def pic(f,w,own,marks=()):
    s=w/own;return f'<div class="p" style="width:{w}px"><img src="file://{D}/{f}.png" style="width:{w}px">'+''.join(f'<b style="left:{x*s-15:.0f}px;top:{y*s-15:.0f}px">{i}</b>' for i,(x,y,_) in marks)+'</div>'
def lines(f):return ''.join(f'<li><b>{i}</b><span>{H.escape(q[2])}</span></li>' for i,q in num.get(f,[]))
h='';WL,WP=1090,440
for f in L:
    b=has('before-'+f);h+=f'<section class="l"><h3>{H.escape(nm.get(f,"On the laptop"))}</h3><div class="r">'+(f'<div><h2>Before</h2>{pic("before-"+f,WL,1707)}</div>' if b else '')+f'<div><h2>Now</h2>{pic(f,WL if b else 1500,1707,num.get(f,[]))}</div></div><ol>{lines(f)}</ol></section>'
cells=[]
for f in P:
    b=has('before-'+f);cells.append((2 if b else 1,f'<div class="c" style="width:{WP*2+24 if b else WP}px"><h3>{H.escape(nm.get(f,"On the phone"))}</h3><div class="r f">'+(f'<div><h2>Before</h2>{pic("before-"+f,WP,390)}</div>' if b else '')+f'<div><h2>Now</h2>{pic(f,WP,390,num.get(f,[]))}</div></div><ol class="s">{lines(f)}</ol></div>'))
row=[];rows=[]
for w,c in cells:
    if sum(x for x,_ in row)+w>4:rows.append(row);row=[]
    row.append((w,c))
if row:rows.append(row)
h+=''.join('<section class="ph">'+''.join(c for _,c in r)+'</section>' for r in rows)
page=f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;src:url(file://{Z}/../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}
*{{box-sizing:border-box}}body{{margin:0}}.s0{{width:2304px;padding:52px 48px 60px;background:#fcfcfa;font-family:IS;color:#14231b}}h1{{font:700 56px/60px IS;letter-spacing:-.03em;margin:0 0 6px}}h2{{font:600 24px/30px IS;margin:0 0 10px;color:#52645a}}h3{{font:650 34px/40px IS;letter-spacing:-.02em;margin:0 0 14px}}img{{display:block}}section{{margin-top:44px}}.r{{display:flex;gap:28px}}.f{{gap:24px}}.ph{{display:flex;gap:80px;align-items:flex-start}}
.p{{position:relative}}.l .p{{border-radius:14px;box-shadow:0 0 0 1px #d5ddd6}}.l .p img{{border-radius:14px}}.ph .p img{{border-radius:44px}}.ph .p{{border-radius:44px;box-shadow:0 0 0 4px #14231b}}b{{position:absolute;width:30px;height:30px;border-radius:99px;background:#1d5fd1;color:#fff;font:700 17px/30px IS;text-align:center;box-shadow:0 0 0 3px #fff}}
ol{{list-style:none;margin:22px 0 0;padding:0;columns:2;column-gap:48px}}ol.s{{columns:1}}li{{display:flex;gap:14px;font:450 24px/32px IS;margin:0 0 12px;break-inside:avoid}}li b{{position:static;flex:none;margin-top:1px;box-shadow:none}}</style><div class="s0"><h1>{H.escape(T)}</h1>{h}</div>'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2304,'height':1200},device_scale_factor=1.25)
    f=D+'/.board.html';open(f,'w',encoding='utf8').write(page);await g.goto('file://'+f);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(300)
    two=(await g.locator('.s0').bounding_box())['height']*1.25>7900 and L and P;O=['board','board-phone'] if two else ['board']
    for i,o in enumerate(O):
        if two:await g.evaluate("n=>document.querySelectorAll('section').forEach(e=>e.style.display=(e.matches('.ph')==!!n)?'':'none')",i)
        await g.locator('.s0').screenshot(path=f'{D}/.{o}.png')
    if not two and os.path.exists(D+'/board-phone.webp'):os.remove(D+'/board-phone.webp')
    await b.close();os.remove(f)
    for o in O:
        i=Image.open(f'{D}/.{o}.png').convert('RGB');os.remove(f'{D}/.{o}.png')
        if i.height>7900:i=i.resize((round(i.width*7900/i.height),7900),Image.LANCZOS)
        i.save(f'{D}/{o}.webp',quality=90);print(o,i.size)
asyncio.run(m())
