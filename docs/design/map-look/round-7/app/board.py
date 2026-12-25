"""python3 app/board.py [shoot]: one board, before (round 6) and now, at full size and close up, a number on each change. shoot: takes the pictures first, into /tmp/b, both pages by their own clock."""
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
        for who,src in (('o',H+'/../../round-6/The Map - press it.html'),('n',H+'/../The Map - press it.html')):
            open(f'/tmp/b/{who}.html','w',encoding='utf8').write(open(src,encoding='utf8').read().replace('const FILM=false','const FILM=true').replace('@media(prefers-reduced-motion:reduce)','@media(max-width:1px)'))
            g=await b.new_page(viewport={'width':1707,'height':898},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',who,e));await g.goto(f'file:///tmp/b/{who}.html');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("()=>{"+BED+";"+FR+"}");E=g.evaluate
            pic=lambda n:g.screenshot(path=f'{T}{who}-{n}.png')
            async def to(q):
                z=await E("()=>{const m=CUR.V.host.getBoundingClientRect(),q="+q+";return[m.x+q[0],m.y+q[1]]}");await g.mouse.move(*z)
            await E('fr(70)');await pic('farm')
            # the hand comes to a bed, and goes on to the next
            await to(v('Mocha'));
            for i,n in enumerate((3,4,6)):await E(f'fr({n})');await pic(f'h{i}')
            await E('fr(40)');await pic('point');await to(v('Darkstar'))
            for i,n in enumerate((4,3,4)):await E(f'fr({n})');await pic(f'm{i}')
            await E('fr(40)');await to('[1180,300]');await E('fr(60)')
            # a garden opens, and closes
            await to("BB('b7')");await E('fr(40)');await g.mouse.down();await g.mouse.up()
            for i,n in enumerate((6,6,7,11)):await E(f'fr({n})');await pic(f'open{i}')
            await E('fr(110)');await to('[1180,60]');await E('fr(20)');await pic('garden');await to("BB('b11')");await E('fr(40)');await g.mouse.down();await E('fr(3)');await g.mouse.up();await E('fr(8)');await pic('pick0');await E('fr(60)');await pic('pick');await E('ACT.esc()');await E('fr(50)');await E('ACT.esc()');await E('fr(90)')
            await E('garden(17)')
            for i,n in enumerate((9,7)):await E(f'fr({n})');await pic(f'tow{i}')
            await E('fr(100)');await E("ACT.gturn('1',document.querySelector('.topb .k.sq'))")
            for i,n in enumerate((9,8)):await E(f'fr({n})');await pic(f'next{i}')
            await E('fr(100)');await E('ACT.esc()');await E('fr(90)');await E('garden(19)');await E('fr(110)');await pic('crates');await E('ACT.esc()');await E('fr(90)');await E('garden(5)');await E('fr(110)');await pic('house');await E('ACT.esc()');await E('fr(90)')
            await E('LAP.V.setDay(100)');await E('fr(60)');await E('LAP.V.setDay(110)')
            for i,n in enumerate((8,7)):await E(f'fr({n})');await pic(f'sea{i}')
            await E('fr(60)');await E('LAP.V.setDay(262)');await E('fr(60)');await E('LAP.V.setDay(285)');await E('fr(22)');await pic('clr');await g.close()
            g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2);await g.goto(f'file:///tmp/b/{who}.html');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("()=>{"+FR+"}");await g.evaluate('fr(50)');await g.screenshot(path=f'{T}{who}-ph.png');z=await g.evaluate("(()=>{const r=document.querySelectorAll('#pho .pb')[3].getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]})()");await g.mouse.move(*z);await g.mouse.down();await g.evaluate('fr(4)');await g.mouse.up();await g.evaluate('fr(4)');await g.screenshot(path=f'{T}{who}-ph1.png');await g.evaluate('fr(12)');await g.screenshot(path=f'{T}{who}-ph2.png');await g.close()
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
    B=sec('1. The pill, close up',two('farm',(1028,284,1392,522),1180,(),[(1,1094,296),(2,1094,508),(3,1118,420),(4,1310,400)])+two('farm',(660,884,1388,1128),1180,(),[(5,930,1051),(6,1180,912)]),[(1,'One edge, made by light and shadow. Before: an outline, a light line inside it and a white ring round the picture'),(2,'The picture sits in the bed with one even margin all round'),(3,'Open is a quiet ivory. Before, white was the loudest thing on the farm'),(4,'Resting is of the same stuff as every other bed'),(5,'A word never runs across two parts of a bed'),(6,'One size of letter on the whole farm, crates too: 13. Before it changed from garden to garden, 12.25 to 14.5, so most names are a little smaller now')])
    B+=sec('The same bed opened',two('garden',(752,360,1770,1040),1180,(),[(7,1417,700),(8,1595,600)])+two('house',(520,330,1560,1030),1180,(),[(9,1010,812)]),[(7,'Rows with nothing in them are a shade lighter, no longer white strips'),(8,'Open and resting beds have the same body and shade'),(9,'Several varieties: each part ends round and lies over the next, as in crates')])
    B+=sec('The whole farm',two('farm',MAP),[])
    B+=sec('2. The hover',two('point',(560,520,1960,1140),1180,(),[(10,786,600),(11,1105,556),(12,1414,960)]),[(10,'The edge is lit on the bed itself. No ring beside it, no dark line between'),(11,'The words stand on the line of the garden names, right above the bed. They cover no bed'),(12,'Dusk, not mud')])
    S=(655,530,1395,840);B+='<section><h3>From Mocha to Darkstar: the first fifth of a second</h3>'+row(*[pic(f'o-m{i}',S,772,'Before' if not i else '&nbsp;') for i in range(3)])+row(*[pic(f'n-m{i}',S,772,'Now' if not i else '&nbsp;',[(13,957,590)] if i==1 else ()) for i in range(3)])+f'<ol><li><b>13</b><span>One light. It leaves one bed and goes over to the next. The name is solid from the first frame</span></li></ol></section>'
    B+=sec('Picking a bed',two('pick0',(1040,330,1840,1070),1180,(),[(14,1548,980)]),[(14,'The bed gives under the finger. Let go, the light goes out from its edge once, the dusk deepens and the others fall back')])
    B+='<section><h2>3. The motion</h2><h3>A garden opens</h3>'+row(*[pic(f'o-open{i}',MAP,576,'Before' if not i else '&nbsp;') for i in range(4)])+row(*[pic(f'n-open{i}',MAP,576,'Now' if not i else '&nbsp;',[(15,560,470)] if i==1 else [(16,2380,1200)] if i==3 else ()) for i in range(4)])+'<ol><li><b>15</b><span>Every bed travels as itself: picture, rows and number. Its ends stay round, its photo stays a photo</span></li><li><b>16</b><span>The words come with their bed, not all at the end</span></li></ol></section>'
    B+='<section><h3>Towers, and from one garden to the next</h3>'+row(pic('o-tow1',MAP,576,'Before'),pic('o-next1',MAP,576,'&nbsp;'),pic('n-tow1',MAP,576,'Now',[(17,880,480)]),pic('n-next1',MAP,576,'&nbsp;',[(18,1330,700)]))+'<ol><li><b>17</b><span>Towers travel one by one and stay round: a row turns like a string of beads. Before: one stretched picture</span></li><li><b>18</b><span>With the arrows, one garden goes home while the next opens out of its own place</span></li></ol></section>'
    C=(655,275,1395,840);B+='<section><h3>The season runs</h3>'+row(pic('o-sea1',C,772,'Before, mid-change'),pic('n-sea1',C,772,'Now, planting',[(19,865,330)]),pic('n-clr',C,772,'Now, cleared',[(20,763,330)]))+'<ol><li><b>19</b><span>A planted bed runs out of its picture. So does the first picking, one green deeper</span></li><li><b>20</b><span>A cleared bed draws back into its picture, and that goes last</span></li></ol></section>'
    P=(0,0,780,1688);Q=(0,740,780,1400);B+='<section><h2>The phone</h2>'+row(pic('o-ph',P,440,'Before'),pic('n-ph',P,440,'Now',[(21,52,1100)]),'<div class="col">'+pic('n-ph1',Q,700,'Now, pressed',[(22,740,1160)])+pic('n-ph2',Q,700,'&nbsp;',[(23,60,900)])+'</div>','<ol class="v"><li><b>21</b><span>The same bed as on the Map: same light, same shade, same margin</span></li><li><b>22</b><span>Let go, and the light is on it</span></li><li><b>23</b><span>The card grows out of the bed, and the photo goes along. Closed, both go back</span></li></ol>')+'</section>'
    face=base64.b64encode(open(R+'fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()
    return f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;font-weight:400 700;src:url(data:font/woff2;base64,{face})}}*{{box-sizing:border-box;margin:0}}body{{width:2480px;padding:56px 44px 40px;background:#eef2ef;color:#13241c;font:450 26px/36px IS;-webkit-font-smoothing:antialiased}}h1{{font:680 58px/64px IS;letter-spacing:-.03em;margin-bottom:40px}}section{{margin-bottom:60px}}h2{{font:660 38px/46px IS;letter-spacing:-.02em;margin-bottom:18px}}h3{{font:620 28px/36px IS;margin-bottom:14px}}.row{{display:flex;gap:32px;margin-bottom:26px}}.row>figure[style*="772"]{{margin-right:0}}.col{{display:flex;flex-direction:column;gap:24px}}figure>div{{position:relative;border-radius:18px;overflow:hidden}}img{{display:block;width:100%}}em{{display:block;font:640 24px/32px IS;font-style:normal;color:#1f6b41;margin-bottom:8px}}em.before,em[class^="before"]{{color:#6b776f}}figure i{{position:absolute;transform:translate(-50%,-50%);width:46px;height:46px;border-radius:50%;background:#1d5fd0;color:#fff;font:680 23px/42px IS;text-align:center;font-style:normal;border:2px solid #fff;box-shadow:0 2px 8px #0006}}ol{{list-style:none;padding:0;margin-top:6px;display:grid;grid-template-columns:repeat(3,1fr);gap:14px 40px}}ol.v{{display:flex;flex-direction:column;gap:22px;width:620px;margin:44px 0 0 10px}}li{{display:flex;gap:16px}}li b{{flex:none;width:38px;height:38px;border-radius:50%;background:#1d5fd0;color:#fff;font:680 20px/38px IS;text-align:center}}</style><h1>The Map, round 7: the pill, the hover, the motion</h1>{B}'''
async def draw():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':2480,'height':1400});await g.set_content(board());await g.wait_for_timeout(800);await g.screenshot(path=T+'board.png',full_page=True);await b.close()
if 'shoot' in sys.argv:asyncio.run(shoot())
asyncio.run(draw());i=Image.open(T+'board.png').convert('RGB');print(i.size);i.save(H+'/../the-map-before-and-now.webp',quality=88,method=5)
