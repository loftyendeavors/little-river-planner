"""python3 before.py: round 1 as he saw it, at his laptop's 1707 x 842 and a 390 x 844 phone, into before/."""
from playwright.sync_api import sync_playwright
from pathlib import Path
from PIL import Image
import io
H=Path(__file__).resolve().parent;F=(H.parent/'page/drawing.html').as_uri();(H/'before').mkdir(exist_ok=True)
J=[('lap-now',1707,842,'weeks',0),('lap-log',1707,842,'log',0),('lap-alerts',1707,842,'alerts',0),('ph-now',390,844,'weeks',0),('ph-open',390,844,'weeks',1),('ph-log',390,844,'log',0),('ph-alerts',390,844,'alerts',0)]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for n,w,h,t,o in J:
        g=b.new_page(viewport={'width':w,'height':h+(48 if w>700 else 56)},device_scale_factor=2 if w<700 else 1.4);g.goto(F);g.wait_for_timeout(700);f=g.frames[1]
        f.evaluate('o=>go(o)',{'day':'aug','tab':t,**({'id':'gray-mold'} if o else {})});g.wait_for_timeout(400)
        if o:f.evaluate("()=>{const e=document.querySelector('.tile.de');const m=document.scrollingElement;m.scrollTop=e.getBoundingClientRect().top+m.scrollTop-150}");g.wait_for_timeout(200)
        i=Image.open(io.BytesIO(g.locator('iframe').screenshot())).convert('RGB');i.save(H/f'before/{n}.webp',quality=86)
        print(n,i.size,f.evaluate("[innerWidth,innerHeight,document.documentElement.scrollHeight]"))
        if n=='lap-now':print(f.evaluate("()=>rows().map(a=>a.map(r=>[r.id,r.s.t]))"))
        if n=='ph-now':print(f.evaluate("()=>[...document.querySelectorAll('.rw')].slice(0,13).map(e=>Math.round(e.getBoundingClientRect().bottom+document.scrollingElement.scrollTop))"))
        g.close()
    b.close()
