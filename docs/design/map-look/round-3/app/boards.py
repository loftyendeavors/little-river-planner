"""python3 boards.py laptop|phone: whole screens of the page after a few presses, on one board."""
import asyncio,sys,os
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));P='file://'+os.path.abspath(H+'/../map-r3-4-press-it.html');T='/tmp/mapl/bd';os.makedirs(T,exist_ok=True)
L=[('The whole farm','Press a garden.',''),('A garden open','Each bed the way it lies. Its last piece says what comes next.','garden(1)'),('A bed','Its card slides in from the edge.','garden(2)||LAP.bed("b21")'),('Moving a crop','Beds that can take it turn green. The two trade places.','garden(2)||LAP.move("b21")||LAP.mto("b24")')]
F=[('The whole farm','One garden under it, lying level.',''),('Another garden','Press it, or an arrow.','PHO.garden(1)'),('A bed','','PHO.bed("b21")'),('Open ground','19 beds, 407 ft.','PHO.og()'),('Moving Mocha','One press for the bed, one for yes.','PHO.move("b21")||PHO.mto("b24")'),('The season','Pull it, or play it.','ACT.season()||PHO.V.setDay(231)')]
async def main(k):
    lap=k=='laptop';J=L if lap else F
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync'])
        for i,(t,s,js) in enumerate(J):
            g=await b.new_page(viewport={'width':1707,'height':842} if lap else {'width':390,'height':844},device_scale_factor=1.4527 if lap else 2);await g.add_init_script("document.addEventListener('DOMContentLoaded',()=>{const s=document.createElement('style');s.textContent='.sw{display:none!important}#lap{inset:0!important}';document.head.append(s)})");await g.goto(P);await g.wait_for_function('window.warm',timeout=60000);await g.wait_for_timeout(800)
            for x in js.split('||'):
                if x:await g.evaluate('()=>{'+x+'}');await g.wait_for_timeout(1300)
            await g.screenshot(path=f'{T}/{k}{i}.png');await g.close()
        face=open(P[7:],encoding='utf8').read();face=face[face.index('@font-face'):];face=face[:face.index('}')+1]
        fig=lambda i,t,s:f'<figure><p><b>{t}</b> {s}</p><img src="file://{T}/{k}{i}.png"></figure>'
        css='figure{margin:52px 0 0}img{width:2480px;border-radius:29px}' if lap else '.g{display:grid;grid-template-columns:repeat(3,780px);gap:60px 70px;margin-top:44px}img{width:780px;border-radius:88px;box-shadow:0 0 0 5px #13241c}figure p{min-height:44px}figure b{margin-right:8px}'
        html=f'<meta charset=utf-8><style>{face}*{{margin:0;box-sizing:border-box}}body{{width:2600px;padding:64px 60px 80px;background:#fbfbfa;font:450 28px/36px IS;color:#52645a;font-variant-numeric:tabular-nums}}h1{{font:680 68px/74px IS;letter-spacing:-.035em;color:#13241c}}b{{font:680 34px/40px IS;letter-spacing:-.02em;color:#13241c;margin-right:10px}}img{{display:block;margin-top:16px}}{css}</style><h1>{"The Map" if lap else "The Map on the phone"}</h1><div class=g>'+''.join(fig(i,t,s) for i,(t,s,_) in enumerate(J))+'</div>'
        open(f'{T}/{k}.html','w').write(html);g=await b.new_page(viewport={'width':2600,'height':1200});await g.goto(f'file://{T}/{k}.html');await g.wait_for_timeout(1200);await g.screenshot(path=H+('/../map-r3-2-laptop.png' if lap else '/../map-r3-3-phone.png'),full_page=True);await b.close()
asyncio.run(main(sys.argv[1]))
