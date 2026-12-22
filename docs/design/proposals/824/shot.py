from playwright.sync_api import sync_playwright
# Pictures of the drawing at 1280 and 390, into /tmp/doors-*.png
from pathlib import Path
F=(Path(__file__).resolve().parent/'drawing.html').as_uri()
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for n,w,h in(('d',1280,900),('p',390,844)):
        c=b.new_page(viewport={'width':w,'height':h}); err=[]
        c.on('pageerror',lambda e:err.append(str(e)))
        c.goto(F); c.wait_for_timeout(300)
        c.screenshot(path='/tmp/doors-'+n+'1.png')
        sc="document.querySelector('[data-page]:not([hidden]) .cl-scroll')"
        c.evaluate(sc+".scrollTop=420"); c.wait_for_timeout(100); c.screenshot(path='/tmp/doors-'+n+'2.png')
        c.evaluate(sc+".scrollTop=0"); c.evaluate("document.querySelector('[data-page]:not([hidden]) [data-kind=doors]').click()"); c.evaluate(sc+".scrollTop=170"); c.wait_for_timeout(100); c.screenshot(path='/tmp/doors-'+n+'3.png')
        c.evaluate("document.querySelector('[data-page]:not([hidden]) [data-hook=climate-tab-controls]').click()"); c.evaluate(sc+".scrollTop=400"); c.wait_for_timeout(100); c.screenshot(path='/tmp/doors-'+n+'4.png')
        print(n,err,c.evaluate("[document.documentElement.scrollWidth,innerWidth]"))
    b.close()
