"""The bar alone in every state: python3 -I bar.py <app> <out.png> <width,...>"""
import functools,http.server,sys,threading,io
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
app,out=sys.argv[1],sys.argv[2];widths=list(map(int,sys.argv[3].split(',')))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=app));threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_address[1]}/index.html'
fonts=Path('/home/claude/little-river-planner/css/fonts.css').read_text().replace('../fonts/',url.replace('index.html','fonts/'))
SAY="([t,st])=>{const s=document.getElementById('saveState');s.textContent=t;s.dataset.state=st}"
LONG='Browser full · not saved · click to retry'
STATES=[('today, well','sow',None,None),('plan, well','timeline',None,None),('plan, trouble','timeline',(LONG,'error'),None),('orders on, 3 to review, redo','harvest',None,"(()=>{for(const v of ['water','climate','orders'])document.querySelector(`[data-view-btn=${v}]`).hidden=false;document.querySelector('[data-view-btn=orders]').dataset.pending='3';document.getElementById('redoBtn').hidden=false;document.getElementById('undoBtn').disabled=false})()"),
('houses, passphrase','water',('Cloud needs the passphrase · click','error'),None),('off: water climate orders','harvest',None,"(()=>{for(const v of ['water','climate','orders'])document.querySelector(`[data-view-btn=${v}]`).hidden=true})()"),('waiting','sow',('Saved here · cloud waiting','saved'),None),('long name','map',(LONG,'error'),"document.querySelector('.np-farm-name').textContent='The Seventeen Oaks Organic Vegetable Farm'")]
ims=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for w in widths:
        c=b.new_context(viewport={'width':w,'height':842 if w>700 else 844},has_touch=w<700);c.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=fonts))
        p=c.new_page();p.on('pageerror',lambda e:print('PAGEERROR',e));p.goto(url);p.wait_for_function('window.LRFApp&&LRFApp.state.ready');p.wait_for_timeout(1500)
        for name,view,say,js in STATES:
            if js:p.evaluate(js)
            p.evaluate(f"LRFApp.state.view==='{view}'||LRFApp.setView('{view}')")
            p.evaluate(SAY,list(say) if say else ['Saved','saved']);p.wait_for_timeout(250)
            m=p.evaluate("""()=>{const b=document.querySelector('.np-bar'),n=document.querySelector('.np-words'),R=e=>e.getBoundingClientRect();return{gone:b.dataset.gone||'',over:b.scrollWidth-b.clientWidth,words:n.scrollWidth-n.clientWidth,right:Math.round(innerWidth-R(b).right),free:Math.round(R(document.querySelector('.np-acts')).left-R(n).right),name:Math.round(R(document.querySelector('.np-farm-name')).width),cut:[...b.querySelectorAll('button')].filter(e=>e.offsetWidth&&e.scrollWidth>e.clientWidth+1).map(e=>e.id||e.textContent)}}""")
            print(w,name,m)
            ims.append(Image.open(io.BytesIO(p.screenshot(clip={'x':0,'y':0,'width':w,'height':76}))).convert('RGB'))
        c.close()
    b.close()
W=max(i.width for i in ims);o=Image.new('RGB',(W,sum(i.height+6 for i in ims)),'#777');y=0
for i in ims:o.paste(i,(0,y));y+=i.height+6
o.save(out);srv.shutdown()
