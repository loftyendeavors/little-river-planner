"""Opens the book as a phone and as a laptop: python3 try.py /tmp/book2 /tmp/shots"""
import sys,os,threading,functools,http.server
from playwright.sync_api import sync_playwright
D,S=sys.argv[1:3];os.makedirs(S,exist_ok=True)
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
sv=http.server.ThreadingHTTPServer(('127.0.0.1',8123),functools.partial(Q,directory=D));threading.Thread(target=sv.serve_forever,daemon=True).start()
U='http://127.0.0.1:8123/index.html'
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for name,w,h,m in(('phone',390,844,True),('lap',1707,842,False)):
        c=b.new_context(viewport=dict(width=w,height=h),device_scale_factor=2 if m else 1,has_touch=m,is_mobile=m);g=c.new_page();er=[]
        g.on('pageerror',lambda e:er.append(str(e)));g.on('requestfailed',lambda r:er.append(r.url));g.on('response',lambda r:er.append(f'{r.status} {r.url}') if r.status>399 and 'favicon' not in r.url else None)
        g.goto(U);g.wait_for_timeout(400);g.screenshot(path=f'{S}/{name}-cover.png')
        ids=g.evaluate("BOOK.pages.map(p=>p.id)");wide=[];tiny=[]
        for i in ids:
            g.goto(U+'#'+i);g.wait_for_timeout(250)
            if g.evaluate("document.documentElement.scrollWidth>innerWidth"):wide.append(i)
            tiny+=g.evaluate("i=>[...document.querySelectorAll('.side button,.ans button')].filter(e=>e.offsetParent&&(e.offsetHeight<48||e.scrollWidth>e.clientWidth+1)).map(e=>i+':'+e.textContent)",i)
            g.evaluate("document.querySelectorAll('img').forEach(i=>i.loading='eager')");g.evaluate("Promise.all([...document.images].map(i=>i.decode().catch(()=>0)))")
            bad=g.evaluate("[...document.images].filter(i=>!i.naturalWidth).length")
            if bad:er.append(i+' pictures missing')
            if len(sys.argv)<4 or i in sys.argv[3:]:g.screenshot(path=f'{S}/{name}-{i}.png',full_page=True)
        print(name,len(ids),'pages; wider than the screen',wide,'; small or cut keys',tiny,'; errors',er);c.close()
    b.close()
