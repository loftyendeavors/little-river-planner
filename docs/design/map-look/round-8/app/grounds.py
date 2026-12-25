"""python3 app/grounds.py: light beside deep. The Plan page as the app will show it, the Map above and the Timeline he knows under it, once on each ground; then close up, with the hand on a bed. Into ../5 Light beside deep.webp"""
import asyncio,os,io,base64
from PIL import Image
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../../../../';T='/tmp/g/';os.makedirs(T,exist_ok=True);P='file://'+os.path.abspath(H+'/../The Map - press it.html')
async def shoot(b):
    for k,h in (('light',''),('deep','#g=green')):
        g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',k,e));await g.goto(P+h);await g.wait_for_function('window.warm',timeout=90000);await g.add_style_tag(content='.sw{display:none!important}');await g.wait_for_timeout(1500);await g.screenshot(path=T+k+'-farm.png')
        z=await g.evaluate("(()=>{const q=LAP.V.snapOf(BY.b21),m=LAP.V.host.getBoundingClientRect();return[m.x+q[0]+q[2]/2,m.y+q[1]+q[3]/2]})()");await g.mouse.move(*z);await g.wait_for_timeout(1200);await g.screenshot(path=T+k+'-point.png');await g.mouse.move(20,300);await g.evaluate('LAP.garden(1)');await g.wait_for_timeout(2600);await g.screenshot(path=T+k+'-open.png');await g.close()
        g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2);await g.goto(P+h);await g.wait_for_function('window.warm',timeout=90000);await g.wait_for_timeout(1500);await g.screenshot(path=T+k+'-ph.png');await g.close()
def data(i):
    b=io.BytesIO();i.convert('RGB').save(b,'WEBP',quality=92);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
def im(i,w):return f'<img src="{data(i.resize((w,round(i.height*w/i.width)),Image.LANCZOS))}">'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);await shoot(b)
        t=Image.open(H+'/../../../round-4/timeline/first.webp').convert('RGB');t=t.crop((60,3870,2160,4905));o=lambda k,n:Image.open(T+k+'-'+n+'.png');col=[]
        for k,n,t1 in (('light','1','Light'),('deep','2','Deep green')):
            pt=o(k,'point').crop((630,520,1810,850));col.append(f'<div class="c"><h2><b>{n}</b>{t1}</h2><h3>Plan, Map</h3>{im(o(k,"farm"),1180)}<h3>Plan, Timeline</h3>{im(t,1180)}<h3>Pointing at Mocha</h3>{im(pt,1180)}<h3>A garden opened</h3>{im(o(k,"open"),1180)}<h3>Phone</h3>{im(o(k,"ph"),420)}</div>')
        f=base64.b64encode(open(R+'fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()
        h=f'<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;font-weight:400 700;src:url(data:font/woff2;base64,{f})}}*{{box-sizing:border-box;margin:0}}body{{width:2480px;padding:48px 44px;background:#fbfcf9;color:#13241c;font:400 24px/32px IS}}h1{{font:600 56px/64px IS;letter-spacing:-.035em;margin-bottom:28px}}.r{{display:flex;gap:32px}}.c{{width:1180px}}h2{{font:600 38px/52px IS;letter-spacing:-.02em;display:flex;gap:16px}}h2 b{{width:52px;height:52px;border-radius:50%;background:#1d5fd0;color:#fff;font:600 27px/52px IS;text-align:center}}h3{{font:600 24px/32px IS;margin:28px 0 10px;color:#52645a}}img{{display:block;border-radius:18px;box-shadow:0 0 0 1px #13241c1a}}</style><h1>The Map in the app: light or deep</h1><div class="r">{"".join(col)}</div>'
        g=await b.new_page(viewport={'width':2480,'height':1400});await g.set_content(h);await g.wait_for_timeout(700);await g.screenshot(path=T+'b.png',full_page=True);await b.close()
    i=Image.open(T+'b.png').convert('RGB');print(i.size);i.save(H+'/../5 Light beside deep.webp',quality=88,method=5)
asyncio.run(main())
