"""python3 app/board.py: one board, before and now, a number on each change. Pictures from app/shots.sh in /tmp/b."""
import asyncio,os,base64,io
from PIL import Image
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../../../../'
def im(p,box=None,w=1180):
    i=Image.open('/tmp/b/'+p+'.png').convert('RGB')
    if box:i=i.crop(box)
    if i.width>w*2:i=i.resize((w*2,round(i.height*w*2/i.width)),Image.LANCZOS)
    b=io.BytesIO();i.save(b,'WEBP',quality=92);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode(),i.width/i.height
MAP=(18,174,2542,1329);face=base64.b64encode(open(R+'fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()
def pic(p,box=None,dots=(),tag='',w=1180):
    s,a=im(p,box,w);b=box or (0,0,1,1);D=''.join(f'<i style="left:{(x-b[0])/(b[2]-b[0])*100:.2f}%;top:{(y-b[1])/(b[3]-b[1])*100:.2f}%">{n}</i>' for n,x,y in dots);return f'<figure>{f"<em class={chr(34)}{tag.lower()}{chr(34)}>{tag}</em>" if tag else ""}<div style="aspect-ratio:{a:.4f}"><img src="{s}">{D}</div></figure>'
def sec(t,body,L=()):return f'<section><h2>{t}</h2>{body}<ol>'+''.join(f'<li><b>{n}</b>{x}</li>' for n,x in L)+'</ol></section>'
two=lambda a,b:f'<div class="two">{a}{b}</div>'
B=sec('The whole farm',two(pic('o/farm',MAP,tag='Before'),pic('n/farm',MAP,[(1,1380,1190),(2,72,700),(3,1290,430),(4,2499,430),(5,640,985)],'Now')),[(1,'Roads, house, pool and woods are gone. One vibrant green with a light grass texture'),(2,'Centered, with even room all round. It re-centers itself on any arrangement'),(3,'Picture at the south end, name above it, on the farm as in the garden. Soil slightly darker, edges finer'),(4,'New key: Arrange'),(5,'Crates in alphabetical order, the same here and when opened')])
B+=sec('A garden opened',two(pic('o/g',MAP,tag='Before'),pic('n/g',MAP,[(6,56,425),(7,56,972),(8,56,1125)],'Now')),[(6,'Number at the north'),(7,'Picture at the south, right above the variety'),(8,'Below it: variety, then its date, then what follows')])
B+=sec('Crates',two(pic('o/cr',MAP,tag='Before'),pic('n/cr',MAP,[(9,618,556),(10,1890,556)],'Now')),[(9,'One crop, one bed, one picture, like every other garden'),(10,'Being picked, growing, still to plant, done: four parts, each with its count')])
PT=(585,470,1945,1180)
B+=sec('Pointing at a bed: three ways, all in the page',f'<div class="three">{pic("n/pt",PT,tag="1 Sunlight, recommended",w=780)}{pic("n/pt2",PT,tag="2 Lift",w=780)}{pic("n/pt3",PT,tag="3 Vine",w=780)}</div>',[('1','The farm steps into shade; the bed and its kin stay in the sun'),('2','No shade. The bed leans toward the hand, a ring runs out to its kin'),('3','A line grows from bed to bed')])
B+=sec('Picking a bed, and arranging the farm',two(pic('n/pick',MAP,[(11,1335,640)]),pic('n/arr',MAP,[(12,2330,900),(13,1790,1272)])),[(11,'The picked bed stays up in the light while its card is open'),(12,'Drag any garden. It lines up with its neighbors and never lands on another'),(13,'Turn a garden, undo, or start over')])
s1,a1=im('o/ph',None,390);s2,a2=im('n/ph',None,390)
B+=f'<section><h2>The phone</h2><div class="ph"><figure><em class="before">Before</em><img src="{s1}"></figure><figure><em class="now">Now</em><div style="width:390px"><img src="{s2}"><i style="left:4.5%;top:46%">14</i></div></figure><ol><li><b>14</b>Number first, then the picture, the name and the date</li><li><b></b>The same green, the same order inside a bed</li></ol></div></section>'
html=f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;font-weight:400 700;src:url(data:font/woff2;base64,{face})}}*{{box-sizing:border-box;margin:0}}body{{width:2480px;padding:56px 44px 60px;background:#eef2ef;color:#13241c;font:450 24px/34px IS;-webkit-font-smoothing:antialiased}}h1{{font:680 54px/60px IS;letter-spacing:-.03em;margin-bottom:44px}}section{{margin-bottom:56px}}h2{{font:660 32px/40px IS;letter-spacing:-.02em;margin-bottom:16px}}.two{{display:grid;grid-template-columns:1fr 1fr;gap:32px}}.three{{display:grid;grid-template-columns:1fr 1fr 1fr;gap:28px}}figure{{position:relative}}figure>div{{position:relative;border-radius:18px;overflow:hidden}}img{{display:block;width:100%}}em{{display:block;font:640 22px/30px IS;font-style:normal;color:#52645a;margin-bottom:8px}}em:not(.before){{color:#1f6b41}}figure i{{position:absolute;transform:translate(-50%,-50%);width:42px;height:42px;border-radius:50%;background:#1d5fd0;color:#fff;font:680 22px/38px IS;text-align:center;font-style:normal;border:2px solid #fff;box-shadow:0 2px 8px #0006}}ol{{list-style:none;padding:0;margin-top:18px;display:grid;grid-template-columns:repeat(3,1fr);gap:10px 36px}}li{{display:flex;gap:14px}}li b{{flex:none;width:34px;height:34px;border-radius:50%;background:#1d5fd0;color:#fff;font:680 19px/34px IS;text-align:center}}li b:empty{{visibility:hidden}}.ph{{display:flex;gap:48px;align-items:flex-start}}.ph figure{{width:390px}}.ph img{{border-radius:36px}}.ph figure>div{{border-radius:36px}}.ph ol{{display:block;width:760px;margin:20px 0 0 20px}}.ph li{{margin-bottom:14px}}</style><h1>The Map, round 6</h1>{B}'''
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':2480,'height':1400});await g.set_content(html);await g.wait_for_timeout(600);await g.screenshot(path='/tmp/b/board.png',full_page=True);await b.close()
asyncio.run(m());i=Image.open('/tmp/b/board.png').convert('RGB');print(i.size);i.save(H+'/../the-map-before-and-now.png')
