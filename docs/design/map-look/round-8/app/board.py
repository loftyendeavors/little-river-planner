"""python3 app/board.py [shoot]: before (the page of December 24, commit 06d829e, taken from git) and now, one under the other at full width so it can be read on a phone, a number on each change. shoot: takes the pictures first, into /tmp/b, both pages by their own clock."""
import asyncio,os,sys,base64,io,subprocess
from PIL import Image
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../../../../';T='/tmp/b/';os.makedirs(T,exist_ok=True);PAGE='The Map - press it.html'
A=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']
FR="window.fr=async(n=1,ms=1000/60)=>{for(let k=0;k<n;k++){step(ms);await new Promise(r=>requestAnimationFrame(r));for(let i=0;i<500&&!ST.idle();i++)await new Promise(r=>setTimeout(r,3));await new Promise(r=>requestAnimationFrame(r))}}"
BED=open(H+'/hand.py').read().split('BED="',1)[1].split('"\n',1)[0]
async def shoot():
    old=subprocess.run(['git','-C',H,'show','06d829e:docs/design/map-look/round-8/'+PAGE],capture_output=True,check=True).stdout.decode()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A)
        for who,src in (('o',old),('n',open(H+'/../'+PAGE,encoding='utf8').read())):
            open(f'{T}{who}.html','w',encoding='utf8').write(src.replace('const FILM=false','const FILM=true').replace('@media(prefers-reduced-motion:reduce)','@media(max-width:1px)'))
            g=await b.new_page(viewport={'width':1707,'height':898},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',who,e));await g.goto(f'file://{T}{who}.html');await g.wait_for_function('window.warm',timeout=90000);await g.add_style_tag(content='.sw{display:none!important}');await g.evaluate("()=>{"+BED+";"+FR+"}");E=g.evaluate
            pic=lambda n:g.screenshot(path=f'{T}{who}-{n}.png')
            async def to(q):
                z=await E("()=>{const m=CUR.V.host.getBoundingClientRect(),q="+q+";return[m.x+q[0],m.y+q[1]]}");await g.mouse.move(*z)
            box=lambda q:E("()=>{const m=CUR.V.host.getBoundingClientRect(),q="+q+";return[m.x+q[0],m.y+q[1],q[2],q[3]]}")
            await E('fr(90)');await pic('farm');await to("BB('b21')");await E('fr(70)');await pic('point');open(f'{T}{who}-ffs.txt','w').write(repr(await box('CUR.V.scr(sheetOf(2))')));await to('[1180,300]');await E('fr(60)')
            await E('garden(1)');await E('fr(130)');await pic('garden');await E('ACT.esc()');await E('fr(90)');await E('LAP.V.setDay(20)');await E('fr(90)');await pic('jan');await g.close()
            for n,js in (('ph',''),('ph5','PHO.garden(5)')):
                g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2);await g.goto(f'file://{T}{who}.html');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("()=>{"+FR+"}");await g.evaluate('fr(80)')
                if js:await g.evaluate('()=>{'+js+'}');await g.evaluate('fr(110)')
                await g.screenshot(path=f'{T}{who}-{n}.png');await g.close()
        await b.close()
def data(i):
    b=io.BytesIO();i.save(b,'WEBP',quality=92);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
W=1600
def pic(n,box=None,w=W,tag='',dots=(),cls=''):
    i=Image.open(T+n+'.png').convert('RGB');box=box or (0,0,*i.size);i=i.crop(tuple(round(v) for v in box));i=i.resize((w,round(i.height*w/i.width)),Image.LANCZOS)
    D=''.join(f'<i style="left:{x}%;top:{y}%">{m}</i>' for m,x,y in dots);return f'<figure class="{cls}" style="width:{w}px">{f"<em class={tag.lower()}>{tag}</em>" if tag else ""}<div><img src="{data(i)}">{D}</div></figure>'
def sec(t,body,L=()):return f'<section><h2>{t}</h2>{body}'+(('<ol>'+''.join(f'<li><b>{n}</b><span>{x}</span></li>' for n,x in L)+'</ol>') if L else '')+'</section>'
def near(who):
    x,y,w,h=eval(open(f'{T}{who}-ffs.txt').read());k=1.5;return ((x-14)*k,(y-44)*k,(x+w+14)*k,(y+h+16)*k)
two=lambda n,o=(),d=():pic('o-'+n,None,W,'Before',o)+pic('n-'+n,None,W,'Now',d)
def board():
    B=sec('The whole farm',two('farm',(),[(1,50,14),(2,24.4,29),(3,64,36.5)]),[(1,'The page is light and stands still, in the app\u2019s own sage. The top bar and keys are the app\u2019s'),(2,'Each garden is a white card, like everything else in the app, so Plant a crop is the one solid green'),(3,'What is worse: open beds are white on white. The green line shows them, but they call less than on the dark ground')])
    B+=sec('Pointing at Mocha',pic('o-point',near('o'),W,'Before')+pic('n-point',near('n'),W,'Now',[(4,34.4,26)]),[(4,'Kept as you chose it: a line on the bed you would press, a tray under its group. Nothing else changes')])
    B+=sec('A garden opened',two('garden'))
    B+=sec('January',two('jan',(),[(5,59,50)]),[(5,'In winter nothing grows, and the farm looks at rest')])
    P=lambda a,t,d=():pic(a,None,620,t,d,'ph');row=lambda *x:'<div class="row">'+''.join(x)+'</div>'
    B+=sec('The phone',row(P('o-ph','Before'),P('n-ph','Now',[(6,73,8.4),(7,72,66.5)])),[(6,'The farm fills the screen and every garden has its name'),(7,'What is worse: the glass houses and Houses A and B are below the fields, not to the right as on the laptop')])+sec('House A on the phone',row(P('o-ph5','Before'),P('n-ph5','Now',[(8,12.5,45)])),[(8,'A garden you press stays a map. Each variety has its name, upright')])
    face=base64.b64encode(open(R+'fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()
    return f'''<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;font-weight:400 700;src:url(data:font/woff2;base64,{face})}}*{{box-sizing:border-box;margin:0}}body{{width:1720px;padding:60px 60px 40px;background:#fff;color:#13241c;font:400 36px/48px IS;-webkit-font-smoothing:antialiased}}h1{{font:600 68px/76px IS;letter-spacing:-.03em;margin-bottom:48px}}section{{margin-bottom:84px}}h2{{font:600 48px/58px IS;letter-spacing:-.02em;margin-bottom:20px}}figure{{margin-bottom:32px}}figure>div{{position:relative;border-radius:24px;box-shadow:0 0 0 2px #13241c26}}img{{display:block;width:100%;border-radius:24px}}.ph>div,.ph img{{border-radius:66px}}.ph>div{{box-shadow:0 0 0 5px #13241c}}.row{{display:flex;gap:80px;justify-content:center}}em{{display:block;font:600 36px/48px IS;font-style:normal;color:#1f6b41;margin-bottom:12px}}em.before{{color:#52645a}}figure i{{position:absolute;transform:translate(-50%,-50%);width:64px;height:64px;border-radius:50%;background:#1d5fd0;color:#fff;font:600 34px/60px IS;text-align:center;font-style:normal;border:3px solid #fff;box-shadow:0 2px 8px #0006}}ol{{list-style:none;padding:0;display:grid;gap:18px}}li{{display:flex;gap:20px}}li b{{flex:none;width:52px;height:52px;border-radius:50%;background:#1d5fd0;color:#fff;font:600 28px/52px IS;text-align:center}}</style><h1>The Map: before and now</h1>{B}'''
async def draw():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':1720,'height':1400});await g.set_content(board());await g.wait_for_timeout(800);await g.screenshot(path=T+'board.png',full_page=True);await b.close()
if 'shoot' in sys.argv:asyncio.run(shoot())
asyncio.run(draw());i=Image.open(T+'board.png').convert('RGB');print(i.size);i.save(H+'/../3 Before and now.webp',quality=86,method=5)
