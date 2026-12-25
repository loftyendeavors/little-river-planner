"""python3 app/grounds.py: the two looks he is choosing between, side by side on one board: whole farm, pointing, a garden opened, three days of the year, the phone, and the Timeline he knows. Into ../6 Deep gardens or soil.webp"""
import asyncio,os,io,base64
from PIL import Image
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../../../../';T='/tmp/g/';os.makedirs(T,exist_ok=True);P='file://'+os.path.abspath(H+'/../The Map - press it.html')
async def shoot(b):
    for k,h in (('light','#g=light'),('deep','#g=green'),('duo','#g=duo'),('earth','#g=earth'),('loam','#g=loam')):
        g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',k,e));await g.goto(P+h);await g.wait_for_function('window.warm',timeout=90000);await g.add_style_tag(content='.sw{display:none!important}');await g.wait_for_timeout(1500);await g.screenshot(path=T+k+'-farm.png')
        z=await g.evaluate("(()=>{const q=LAP.V.snapOf(BY.b21),m=LAP.V.host.getBoundingClientRect();return[m.x+q[0]+q[2]/2,m.y+q[1]+q[3]/2]})()");await g.mouse.move(*z);await g.wait_for_timeout(1200);await g.screenshot(path=T+k+'-point.png');await g.mouse.move(20,300);await g.evaluate('LAP.garden(1)');await g.wait_for_timeout(2600);await g.screenshot(path=T+k+'-open.png');await g.close()
        g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2);await g.goto(P+h);await g.wait_for_function('window.warm',timeout=90000);await g.wait_for_timeout(1500);await g.screenshot(path=T+k+'-ph.png');await g.close()
def data(i):
    b=io.BytesIO();i.convert('RGB').save(b,'WEBP',quality=92);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
def im(i,w):return f'<img src="{data(i.resize((w,round(i.height*w/i.width)),Image.LANCZOS))}">'
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);await shoot(b)
        for k in ('duo','loam'):
            g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1.5);await g.goto(P+'#g='+k);await g.wait_for_function('window.warm',timeout=90000);await g.add_style_tag(content='.sw{display:none!important}')
            for d in (20,118,290):await g.evaluate(f'LAP.V.setDay({d})');await g.wait_for_timeout(2600);await g.screenshot(path=T+f'{k}-{d}.png')
            await g.close()
        o=lambda n:Image.open(T+n+'.png');t=Image.open(H+'/../../../round-4/timeline/first.webp').convert('RGB').crop((60,3870,2160,4905))
        fig=lambda t,i,w:f'<figure style="width:{w}px"><figcaption>{t}</figcaption>{im(i,w)}</figure>';num=lambda n,t:f'<h2><b>{n}</b>{t}</h2>';cr=(630,560,1810,950)
        col=lambda k,n,t:f'<div style="width:1180px">{num(n,t)}{im(o(k+"-farm"),1180)}{fig("Pointing at Mocha",o(k+"-point").crop(cr),1180)}{fig("A garden opened",o(k+"-open"),1180)}<div class="r three">{"".join(fig(m,o(f"{k}-{d}"),382) for d,m in((20,"January"),(118,"April"),(290,"October")))}</div></div>'
        body=f'<div class="r">{col("duo",3,"Light page, deep gardens")}{col("loam",5,"Light page, dark soil")}</div><div class="r" style="margin-top:40px">{fig("The Timeline, the next tab",t,1180)}<div class="r ph">{fig("3",o("duo-ph"),268)}{fig("5",o("loam-ph"),268)}</div></div>'
        f=base64.b64encode(open(R+'fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()
        h=f'<!DOCTYPE html><meta charset="utf-8"><style>@font-face{{font-family:IS;font-weight:400 700;src:url(data:font/woff2;base64,{f})}}*{{box-sizing:border-box;margin:0}}body{{width:2480px;padding:44px 44px 60px;background:#fff;color:#13241c;font:400 24px/32px IS}}.r{{display:flex;gap:32px;align-items:flex-start}}.ph{{gap:32px}}.three{{gap:17px}}h2{{font:600 38px/52px IS;letter-spacing:-.02em;display:flex;gap:16px;margin:20px 0 14px}}h2.s{{margin-top:52px}}h2 b{{width:52px;height:52px;border-radius:50%;background:#1d5fd0;color:#fff;font:600 27px/52px IS;text-align:center;letter-spacing:0}}figcaption{{font:600 24px/32px IS;margin:16px 0 10px;color:#52645a}}img{{display:block;border-radius:16px;box-shadow:0 0 0 1px #13241c1f}}</style>{body}'
        g=await b.new_page(viewport={'width':2480,'height':1400});await g.set_content(h);await g.wait_for_timeout(700);await g.screenshot(path=T+'b.png',full_page=True);await b.close()
    i=Image.open(T+'b.png').convert('RGB');print(i.size);i.save(H+'/../6 Deep gardens or soil.webp',quality=88,method=5)
asyncio.run(main())
