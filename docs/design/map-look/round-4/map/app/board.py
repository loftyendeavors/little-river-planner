"""python3 board.py: ../the-map-board.webp from the pictures app/shot.py took into /tmp/v (B1 to B8 laptop, p1 p2 p3 p5 phone)."""
import asyncio,os
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../../../../../'
F=[('B1','One bed, one word','The photo says the crop, the word says the variety. White is open, green deepens as picking nears.'),('B2','The same farm, its whole season','Every bed runs March to November. Pale is growing, deep is picking, white is open. The thin line is the day.'),('B3','Projected revenue','What each bed earns a foot, and what each garden adds up to.'),('B4','This week','What to pick, what ends, what to plant. The rest steps back.'),('B5','Find','A crop or a variety, wherever it grows.'),('B6','Plant any crop','The beds with room say when you would pick.'),('B7','A garden, its whole season','What follows what, and where a bed stands empty.'),('B8','Carry a crop by hand','Take a bed, let go over another. Undo is one press.')]
P=[('p1','The farm and one garden'),('p2','This week'),('p3','A bed'),('p5','Plant a crop')]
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
