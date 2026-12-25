"""States a phone can be in that phone.py does not reach: first run, practice, Scout's guide over the bar, paper."""
import functools,http.server,sys,threading,io
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
app,out=sys.argv[1],sys.argv[2]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=app));threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_address[1]}/index.html'
fonts=Path('/home/claude/little-river-planner/css/fonts.css').read_text().replace('../fonts/',url.replace('index.html','fonts/'))
ims=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    def page(time=None,sample=False):
        c=b.new_context(viewport={'width':390,'height':844},has_touch=True,timezone_id='America/New_York');c.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=fonts))
        p=c.new_page();p.on('pageerror',lambda e:print('PAGEERROR',e))
        if time:p.clock.install(time=time)
        p.goto(url);p.wait_for_function('window.LRFApp&&LRFApp.state.ready');p.wait_for_timeout(1500);return p
    snap=lambda p:ims.append(Image.open(io.BytesIO(p.screenshot())).convert('RGB'))
    p=page('2027-05-11T12:00:00Z');snap(p)
    p.evaluate("document.querySelector('#swWrap').parentElement.scrollTop=400");p.wait_for_timeout(200)
    p.evaluate("document.querySelector('[data-hook=guide-start]').click()");p.wait_for_timeout(1500);snap(p)
    p.evaluate("LRFUI.toast('Carrots sown today · Bed 4 · 250 seeds off stock',{label:'Undo',run(){}})");
    p=page('2027-05-11T12:00:00Z');p.evaluate("(()=>{const d=document.querySelector('.tk-date,.tk-wk-date');d&&d.click()})()");p.wait_for_timeout(500);snap(p)
    p=page('2027-05-11T12:00:00Z');p.evaluate("document.body.classList.add('practice');document.getElementById('copyBand').hidden=false;document.getElementById('moreSave').hidden=true;LRFPhoneBar.open();const s=document.getElementById('saveState');s.textContent='Save failed';s.dataset.state='error'");p.wait_for_timeout(300);snap(p)
    p=page('2027-05-11T12:00:00Z');p.evaluate("document.getElementById('firstRun').hidden=false");p.wait_for_timeout(300);snap(p)
    p.evaluate("LRFPhoneBar.open()");p.wait_for_timeout(300);snap(p)
    b.close()
o=Image.new('RGB',(400*len(ims),844),'#777')
for i,m in enumerate(ims):o.paste(m,(i*400,0))
o.save(out)
