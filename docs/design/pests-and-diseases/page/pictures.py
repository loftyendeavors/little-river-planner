"""python3 pictures.py: the three pages as sharp still pictures, computer and phone, in /tmp/pic. He judges a round from these."""
from playwright.sync_api import sync_playwright
from pathlib import Path
F=(Path(__file__).resolve().parent/'drawing.html').as_uri();Path('/tmp/pic').mkdir(exist_ok=True)
J=[('1 Coming weeks',1440,948,'weeks'),('2 Releases and sprays',1440,948,'log'),('3 Alerts and learning',1440,948,'alerts'),('p1',390,844,'weeks'),('p2',390,844,'log'),('p3',390,844,'alerts')]
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for n,w,h,t in J:
        g=b.new_page(viewport={'width':w,'height':h},device_scale_factor=2)
        g.goto(F);g.wait_for_timeout(900);f=g.frames[1]
        f.evaluate("o=>go(o)",{'day':'aug','tab':t});g.wait_for_timeout(400)
        g.locator('iframe').screenshot(path=f'/tmp/pic/{n}.png')
        print(n,f.evaluate("[innerWidth,innerHeight,document.documentElement.scrollHeight]"));g.close()
    b.close()
