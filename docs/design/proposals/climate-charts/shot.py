"""python shot.py damp-d hot-p-110 live-w-000-wind ... : day - window - steps ticked - tile to open"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'drawing.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w in sys.argv[1:]:
        d,s,*t=w.split('-');vw,vh={'d':(1440,948),'w':(1920,1000),'p':(390,1900 if len(t)<2 else 844)}[s]
        g=b.new_page(viewport={'width':vw,'height':vh});g.on('pageerror',lambda e:print('ERR',w,e));g.goto(F);g.wait_for_timeout(900);f=g.frames[1];f.evaluate("o=>go(o)",{'day':d,'on':[int(c) for c in (t[0] if t else '000')]});g.wait_for_timeout(250)
        if len(t)>1:f.evaluate("n=>open(n)",t[1]);g.wait_for_timeout(400)
        g.screenshot(path=f'/tmp/w/{w}.png');g.close()
    b.close()
