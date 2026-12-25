"""python3 app/board.py [shoot]: one board, before (round 7) and now, at full size and close up, a number on each change. shoot: takes the pictures first, into /tmp/b, both pages by their own clock."""
import asyncio,os,sys,base64,io
from PIL import Image
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../../../../';T='/tmp/b/';os.makedirs(T,exist_ok=True)
A=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']
FR="window.fr=async(n=1,ms=1000/60)=>{for(let k=0;k<n;k++){step(ms);await new Promise(r=>requestAnimationFrame(r));for(let i=0;i<500&&!ST.idle();i++)await new Promise(r=>setTimeout(r,3));await new Promise(r=>requestAnimationFrame(r))}}"
BED=open(H+'/hand.py').read().split('BED="',1)[1].split('"\n',1)[0]
v=lambda s:f"BB(BED.find(b=>plantsAt(b.id,203).some(p=>LOOK.vOf(p)=='{s}')).id)"
async def shoot():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A)
        for who,src,h in (('o',H+'/../../round-7/The Map - press it.html',''),('n',H+'/../The Map - press it.html',''),('p',H+'/../The Map - press it.html','#r=.5,ph=rd')):
            open(f'/tmp/b/{who}.html','w',encoding='utf8').write(open(src,encoding='utf8').read().replace('const FILM=false','const FILM=true').replace('@media(prefers-reduced-motion:reduce)','@media(max-width:1px)'))
            g=await b.new_page(viewport={'width':1707,'height':898},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',who,e));await g.goto(f'file:///tmp/b/{who}.html{h}');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("()=>{"+BED+";"+FR+"}");E=g.evaluate
            pic=lambda n:g.screenshot(path=f'{T}{who}-{n}.png')
            async def to(q):
                z=await E("()=>{const m=CUR.V.host.getBoundingClientRect(),q="+q+";return[m.x+q[0],m.y+q[1]]}");await g.mouse.move(*z)
            await E('fr(90)');await pic('farm')
            if who=='p':await g.close();continue
            await to(v('Mocha'));await E('fr(60)');await pic('point');await to("BB(GB[11].find(b=>plantsAt(b.id,188).some(p=>p.c=='Dahlia')).id)");await E('fr(60)');await pic('four');await to('[1180,300]');await E('fr(60)')
            await E("LAP.setAsk('r')");await E('fr(80)');await pic('rev');await E("LAP.setAsk('v')");await E('fr(80)')
            await E('garden(1)');await E('fr(130)');await pic('garden');await to("BB('b11')");await E('fr(50)');await pic('gpoint');await to('[1180,60]');await E('ACT.esc()');await E('fr(90)');await g.close()
            g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2);await g.goto(f'file:///tmp/b/{who}.html');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("()=>{"+FR+"}");await g.evaluate('fr(80)');await g.screenshot(path=f'{T}{who}-ph.png');await g.close()
        await b.close()
def data(i,near=0):
    b=io.BytesIO();i.save(b,'WEBP',quality=93);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
MAP=(18,174,2542,1329)
# one picture: n its file, box what of it, w how wide on the board (its pixels are never enlarged softly: close up they are shown hard)
def pic(n,box=MAP,w=1180,tag='',dots=()):
    i=Image.open(T+n+'.png').convert('RGB').crop(box);k=w*1.0/i.width;i=i.resize((w,round(i.height*k)),Image.LANCZOS if k<1.6 else Image.BICUBIC)
    D=''.join(f'<i style="left:{(x-box[0])/(box[2]-box[0])*100:.2f}%;top:{(y-box[1])/(box[3]-box[1])*100:.2f}%">{m}</i>' for m,x,y in dots);return f'<figure style="width:{w}px">{f"<em class={chr(34)}{tag.lower()}{chr(34)}>{tag}</em>" if tag else ""}<div><img src="{data(i)}">{D}</div></figure>'
row=lambda *a:'<div class="row">'+''.join(a)+'</div>'
def sec(t,body,L=()):return f'<section><h2>{t}</h2>{body}<ol>'+''.join(f'<li><b>{n}</b><span>{x}</span></li>' for n,x in L)+'</ol></section>'
def two(n,box,w=1180,o=(),d=()):return row(pic('o-'+n,box,w,'Before',o),pic('n-'+n,box,w,'Now',d))
def board():
    B=sec('The whole farm',two('farm',MAP,1180,(),[(1,1415,470),(2,1690,308),(3,905,1004),(4,1735,857)]),[(1,'One deep green that shines from the middle. Open a garden and the light goes behind it'),(2,'The garden is smoked glass on the ground, not a slab of tan. The beds are the light on the page'),(3,'Resting beds and the empty ends of crates step back into the garden'),(4,'A house is bluer, with its ribs')])
    C=(655,540,1395,832);B+=sec('Squared beside the pill',row(pic('p-farm',C,1180,'Pill, on the same green'),pic('n-farm',C,1180,'Now, softly squared',[(5,936,620),(6,832,826)])),[(5,'The corner is a fifth of the bed\u2019s width, the same share on every bed and at every size'),(6,'The photo has the same corner, so more of it is seen')])
    B+=sec('One light round the group',two('point',(560,520,1960,1140),1180,(),[(7,790,640),(8,1345,556)])+two('four',(640,830,1960,1140),1180,(),[(9,1416,945)]),[(7,'Before, each Mocha had its own light. Now one light lies round both, and only the bed under the hand has the fine edge'),(8,'The words stand on the garden\u2019s own line and do not move while the hand stays in it'),(9,'Four dahlias in two rows, still one group. The two in Glass GH Front come up more softly')])
    B+=sec('A garden opened',two('garden',MAP,1180,(),[(10,2228,640),(11,1596,620)])+two('gpoint',(780,330,1900,1160),1180),[(10,'The number of a resting bed can be read'),(11,'Open is pure white, and it is the brightest thing on the farm because it needs you')])
    B+=sec('Projected revenue',two('rev',MAP,1180,(),[(12,1560,857)]),[(12,'More money is a richer green. Before, the best beds were the darkest; on this ground they would sink')])
    P=(0,0,780,1688);B+='<section><h2>The phone, and what is worse</h2>'+row(pic('o-ph',P,440,'Before'),pic('n-ph',P,440,'Now'),'<ol class="v" style="width:1400px"><li><b>13</b><span>Worse: the page is darker than the tan one, and on a bright day outside a dark screen is harder to read. I have not seen it on your iPhone in the sun</span></li><li><b>14</b><span>Worse: the soil has lost its earth color. Gardens and ground are now one family of green</span></li><li><b>15</b><span>Not in it: a ground that changes with the sun and the season. You said the green for now, so that waits</span></li></ol>')+'</section>'
    face=base64.b64encode(open(R+'fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()
    return f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;font-weight:400 700;src:url(data:font/woff2;base64,{face})}}*{{box-sizing:border-box;margin:0}}body{{width:2480px;padding:56px 44px 40px;background:#eef2ef;color:#13241c;font:450 26px/36px IS;-webkit-font-smoothing:antialiased}}h1{{font:680 58px/64px IS;letter-spacing:-.03em;margin-bottom:40px}}section{{margin-bottom:60px}}h2{{font:660 38px/46px IS;letter-spacing:-.02em;margin-bottom:18px}}h3{{font:620 28px/36px IS;margin-bottom:14px}}.row{{display:flex;gap:32px;margin-bottom:26px}}.row>figure[style*="772"]{{margin-right:0}}.col{{display:flex;flex-direction:column;gap:24px}}figure>div{{position:relative;border-radius:18px;overflow:hidden}}img{{display:block;width:100%}}em{{display:block;font:640 24px/32px IS;font-style:normal;color:#1f6b41;margin-bottom:8px}}em.before,em[class^="before"]{{color:#6b776f}}figure i{{position:absolute;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;background:#1d5fd0;color:#fff;font:680 23px/42px IS;text-align:center;font-style:normal;border:2px solid #fff;box-shadow:0 2px 8px #0006}}ol{{list-style:none;padding:0;margin-top:6px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px 40px}}ol.v{{display:flex;flex-direction:column;gap:22px;width:620px;margin:44px 0 0 10px}}li{{display:flex;gap:16px}}li b{{flex:none;width:38px;height:38px;border-radius:50%;background:#1d5fd0;color:#fff;font:680 20px/38px IS;text-align:center}}</style><h1>The Map, round 8: color, squared beds, one light</h1>{B}'''
async def draw():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':2480,'height':1400});await g.set_content(board());await g.wait_for_timeout(800);await g.screenshot(path=T+'board.png',full_page=True);await b.close()
if 'shoot' in sys.argv:asyncio.run(shoot())
asyncio.run(draw());i=Image.open(T+'board.png').convert('RGB');print(i.size);i.save(H+'/../3 Before and now.webp',quality=88,method=5)
