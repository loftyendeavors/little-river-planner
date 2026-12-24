"""python3 board.py: ../the-map-board.webp from the pictures app/shot.py took into /tmp/v (B1 to B6 laptop, p1 p2 p3 p5 phone)."""
import asyncio,os
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../../../../../'
F=[('B1','The whole farm','Every garden, bed and house on July 8. White is open, green deepens as picking nears.'),('B2','A garden open','What grows, when to pick it, which variety, and what comes after.'),('B3','A bed','Its card slides in from the edge.'),('B4','Moving a crop','Beds that can take it get a green edge. The two trade places.'),('B5','Open ground','Everything planted steps back.'),('B6','A house','Each variety where it stands along the bed.')]
P=[('p1','The farm, with one garden under it'),('p2','Another garden'),('p3','A bed'),('p5','Moving a crop')]
css='''@font-face{font-family:IS;src:url(file://%sfonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}*{margin:0;box-sizing:border-box}body{width:2600px;padding:70px 60px 80px;background:#fcfdfb;font:450 26px/36px IS;color:#4a5c52;-webkit-font-smoothing:antialiased}h1{font:680 76px/84px IS;letter-spacing:-.035em;color:#16271e}h2{font:660 34px/42px IS;letter-spacing:-.022em;color:#16271e}.w{height:1207px;width:2480px;overflow:hidden;border-radius:26px;margin-top:18px}.w img{width:2480px;margin-top:-64px;display:block}.big{margin-top:44px}.g{display:grid;grid-template-columns:1fr 1fr;gap:52px 40px;margin-top:56px}.g .w{width:1220px;height:594px;border-radius:16px}.g .w img{width:1220px;margin-top:-31.500px}.p{display:grid;grid-template-columns:repeat(4,1fr);gap:40px;margin-top:64px}.p img{width:590px;border-radius:66px;margin-top:18px;display:block;box-shadow:0 0 0 4px #16271e}'''%os.path.abspath(R).__add__('/')
f=lambda i,t,s:f'<h2>{t}</h2><p>{s}</p><div class=w><img src="file:///tmp/v/{i}.png"></div>'
html=f'<meta charset=utf-8><style>{css}</style><h1>The Map</h1><div class=big>{f(*F[0])}</div><div class=big>{f(*F[1])}</div><div class=g>'+''.join(f'<div>{f(*x)}</div>' for x in F[2:])+'</div><div class=p>'+''.join(f'<div><h2>{t}</h2><img src="file:///tmp/v/{i}.png"></div>' for i,t in P)+'</div>'
open('/tmp/bd.html','w').write(html)
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2600,'height':1200});await g.goto('file:///tmp/bd.html');await g.wait_for_timeout(1500);await g.screenshot(path='/home/claude/The Map - board.png',full_page=True);await b.close()
asyncio.run(m())
from PIL import Image
i=Image.open('/home/claude/The Map - board.png').convert('RGB');print(i.size);i.save(H+'/../the-map-board.webp',quality=88)
