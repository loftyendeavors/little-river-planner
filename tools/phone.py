"""The phone's frame in its states, side by side: python3 -I phone.py <app> <out.png> [WxH] [only,…]"""
import functools,http.server,sys,threading,io
from pathlib import Path
from playwright.sync_api import sync_playwright
from PIL import Image
app,out=sys.argv[1],sys.argv[2];W,H=map(int,(sys.argv[3] if len(sys.argv)>3 else '390x844').split('x'))
only=sys.argv[4].split(',') if len(sys.argv)>4 else None
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=app));threading.Thread(target=srv.serve_forever,daemon=True).start()
url=f'http://127.0.0.1:{srv.server_address[1]}/index.html'
fonts=Path('/home/claude/little-river-planner/css/fonts.css').read_text().replace('../fonts/',url.replace('index.html','fonts/'))
SAY="([t,st])=>{const s=document.getElementById('saveState');s.textContent=t;s.dataset.state=st}"
ORD="(()=>{const o={chefOrigin:()=>location.origin+'/',ordersEnabled:()=>true,chefBase:()=>null,run:async()=>{}};LRFApp.linkService=()=>({base:location.origin+'/',key:'x'});LRFApp.sync=()=>o;LRFApp.emit('sync');document.querySelector('[data-view-btn=orders]').dataset.pending='3'})()"
P=lambda n:f"document.querySelector('#phoneBar [data-place={n}]').click()"
STEPS=[('today',None),('houses',P('houses')),('water',"document.querySelector('[data-view-btn=water]').click()"),('harvest',ORD+';'+P('harvest')),('more',P('more')),
 ('trouble',P('today')+";("+SAY+")(['Browser full · not saved · click to retry','error'])"),('moretrouble',P('more')),
 ('menu',"("+SAY+")(['Saved on this device','saved']);document.getElementById('moreSave').click()"),('loose',"document.body.click();document.querySelector('[data-hook=more-loose]').click()"),
 ('find',"document.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));LRFPanels.openLoose(document.querySelector('[data-hook=more-loose]'));document.querySelector('[data-hook=more-find]').click()"),
 ('scout',"LRFFind.close();document.querySelector('[data-hook=more-scout]').click()"),('full',"LRFRiverBar.close();document.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}));document.getElementById('wkFull').click()"),('back',"document.getElementById('phoneBack').click()")]
ims=[]
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=b.new_context(viewport={'width':W,'height':H},has_touch=True);c.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(status=200,content_type='text/css',body=fonts))
    p=c.new_page();p.on('pageerror',lambda e:print('PAGEERROR',e));p.goto(url);p.wait_for_function('window.LRFApp&&LRFApp.state.ready');p.wait_for_timeout(1500)
    for n,js in STEPS:
        if js:p.evaluate("()=>{"+js+"}")
        p.wait_for_timeout(500)
        print(n,p.evaluate("()=>({view:LRFApp.state.view,phone:document.body.className,side:document.documentElement.scrollWidth-innerWidth,rows:getComputedStyle(document.body).gridTemplateRows,small:[...document.querySelectorAll('.np-bar button,.np-foot button,.np-more button,.np-line button')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!='hidden').filter(e=>{const r=e.getBoundingClientRect();return r.width<48||r.height<48}).map(e=>e.id||e.textContent)})"))
        if not only or n in only: ims.append(Image.open(io.BytesIO(p.screenshot())).convert('RGB'))
    b.close()
n=min(5,len(ims));rows=-(-len(ims)//n);o=Image.new('RGB',(n*(W+10),rows*(H+10)),'#777')
for i,m in enumerate(ims):o.paste(m,((i%n)*(W+10),(i//n)*(H+10)))
o.save(out);srv.shutdown()
