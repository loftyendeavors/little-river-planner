"""python shot.py damp-d-1 hot-p-2 ... : day - window - version, optionally -tile to open one"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'drawing.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w in sys.argv[1:]:
        d,s,v,*t=w.split('-');vw,vh={'d':(1440,948),'w':(1707,908),'p':(390,2100 if not t else 844)}[s]
        g=b.new_page(viewport={'width':vw,'height':vh});g.on('pageerror',lambda e:print('ERR',w,e));g.goto(F);g.wait_for_timeout(900);f=g.frames[1];f.evaluate("o=>go(o)",{'day':d,'ver':int(v)});g.wait_for_timeout(300)
        if t:f.evaluate("n=>open(n)",t[0]);g.wait_for_timeout(400)
        g.screenshot(path=f'/tmp/r-{w}.png');g.close()
    b.close()
