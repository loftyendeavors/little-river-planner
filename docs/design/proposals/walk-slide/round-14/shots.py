"""python3 shots.py page.html outdir WxH[@dpr] name[:state[|after]] ...   a leading "nb " state hides the row of page names"""
import os,sys
from playwright.sync_api import sync_playwright
f,o,wh=sys.argv[1:4];wh,_,d=wh.partition('@');W,H=map(int,wh.split('x'))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');pg=b.new_context(viewport={'width':W,'height':H},device_scale_factor=float(d or 2),has_touch=True,is_mobile=True).new_page();pg.on('pageerror',lambda e:print('ERR',(e.stack or str(e))[:400]));pg.goto('file://'+os.path.abspath(f));pg.wait_for_timeout(1500);pg.evaluate("window.SpeechRecognition=undefined")
    if os.environ.get('NB'): pg.evaluate("document.body.classList.add('nb')")
    for a in sys.argv[4:]:
        n,_,s=a.partition(':');s,_,after=s.partition('|');pg.evaluate("([k,s])=>{S=NEW();trial=null;eval(s);way='';at=idx(k);draw()}",[n.split('.')[0],s]);pg.wait_for_timeout(700)
        if after: pg.evaluate(after);pg.wait_for_timeout(int(os.environ.get('WAIT','350')))
        pg.screenshot(path=f'{o}/{n}.png')
    b.close()
