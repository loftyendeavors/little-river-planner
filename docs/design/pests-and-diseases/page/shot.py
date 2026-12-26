"""python shot.py aug-d-weeks may-p-log ... [-threat]: day, size, tab, threat"""
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'drawing.html').as_uri();Path('/tmp/w').mkdir(exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w in sys.argv[1:]:
        d,s,t,*i=w.split('-',3);vw,vh={'d':(1440,948),'w':(1920,1000),'p':(390,844),'P':(390,2600),'D':(1440,1700)}[s]
        g=b.new_page(viewport={'width':vw,'height':vh});g.on('pageerror',lambda e:print('ERR',w,e));g.on('console',lambda m:m.type=='error' and print('CON',m.text));g.goto(F);g.wait_for_timeout(900);f=g.frames[1];f.evaluate("o=>go(o)",{'day':d,'tab':t,**({'id':i[0]} if i else {})});g.wait_for_timeout(350);g.screenshot(path=f'/tmp/w/{w}.png');g.close()
    b.close()
