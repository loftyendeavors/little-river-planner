import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'Climate charts and widgets round 1.html').as_uri()
want=sys.argv[1:]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w in want:   # live-d-all
        d,s,pg=w.split('-');g=b.new_page(viewport={'width':1440 if s=='d' else 390,'height':(1580 if pg=='all' else 1640) if s=='d' else 4000})
        g.on('pageerror',lambda e:print('ERR',w,e));g.on('console',lambda m:print('LOG',m.text) if m.type=='error' else 0)
        g.goto(F);g.wait_for_timeout(900);f=g.frames[1];f.evaluate("o=>go(o)",{'day':d,'page':pg});g.wait_for_timeout(500);g.screenshot(path=f'/tmp/n-{w}.png');g.close()
    b.close()
