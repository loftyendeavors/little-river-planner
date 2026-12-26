"""The first page with a stand-in for the store, phone and laptop, answers pressed and kept: python3 try-board.py /tmp/board /tmp/shots"""
import sys,os,json,threading,functools,http.server,datetime
from playwright.sync_api import sync_playwright
D,S=sys.argv[1:3];os.makedirs(S,exist_ok=True);H=os.path.dirname(os.path.abspath(__file__))
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
sv=http.server.ThreadingHTTPServer(('127.0.0.1',8125),functools.partial(Q,directory=D));threading.Thread(target=sv.serve_forever,daemon=True).start()
U='http://127.0.0.1:8125/index.html';b0=json.load(open(H+'/board.json'));b0['at']=datetime.datetime.now(datetime.timezone.utc).isoformat();store={'board/now':b0}
MOCK="""window.claude={use:async n=>{if(n!='db')return null;const L=[],all=async()=>JSON.parse(await window.all()),fire=async()=>{const o=await all();L.forEach(f=>f(o))};
const doc=p=>({set:async v=>{await window.put(p,JSON.stringify(v));fire()},delete:async()=>{await window.put(p,'');fire()},onSnapshot:cb=>{const f=o=>cb({exists:!!o[p],id:p.split('/')[1],data:()=>o[p]});L.push(f);all().then(f)}});
return{doc,collection:c=>({doc:i=>doc(c+'/'+i),onSnapshot:cb=>{const f=o=>cb({metadata:{fromCache:false},docs:Object.keys(o).filter(k=>k.startsWith(c+'/')).map(k=>({id:k.split('/')[1],data:()=>o[k]}))});L.push(f);all().then(f)}})}}}"""
def put(k,v):
    if v:store[k]=json.loads(v)
    else:store.pop(k,None)
def ctx(b,w,h,m):
    c=b.new_context(viewport=dict(width=w,height=h),device_scale_factor=2 if m else 1,has_touch=m,is_mobile=m);c.expose_function('put',put);c.expose_function('all',lambda:json.dumps(store));c.add_init_script(MOCK);g=c.new_page();g.on('pageerror',lambda e:print('ERROR',e));g.goto(U);g.wait_for_timeout(900);return c,g
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c,g=ctx(b,390,844,True);g.screenshot(path=S+'/dash-phone.png',full_page=True)
    print('wider than the screen:',g.evaluate("document.documentElement.scrollWidth>innerWidth"),'| small keys:',g.evaluate("[...document.querySelectorAll('.dash button,.dash a')].filter(e=>e.offsetParent&&!e.closest('.toc')&&e.offsetHeight<48).map(e=>e.textContent)"))
    g.tap('[aria-pressed]:has-text("Yes, this order")');g.wait_for_timeout(200);g.tap('.d-you button');g.wait_for_timeout(200);g.fill('#d-note','The kale row looks wrong');g.tap('.d-key');g.wait_for_timeout(400)
    print('kept:',{k:v for k,v in store.items() if k!='board/now'});print('left to do says',g.inner_text('.you h2 small'))
    g.fill('#d-note','half a thought');store['board/now']['line']='Changed while he types.';store['ratings/x']={};g.evaluate("DASH.paint()");print('typed text stays:',g.input_value('#d-note'))
    g.tap('.d-main');g.wait_for_timeout(500);print('book opens at',g.evaluate('location.hash'));g.tap('[data-a=keep]');g.wait_for_timeout(300);g.tap('#all');g.wait_for_timeout(300);print('back:',g.inner_text('.d-main'));c.close()
    c,g=ctx(b,1707,842,False);g.screenshot(path=S+'/dash-lap.png');g.screenshot(path=S+'/dash-lap-full.png',full_page=True);print('opened again elsewhere:',g.inner_text('.d-main'),'|',g.inner_text('.you h2 small'));c.close()
    c=b.new_context(viewport=dict(width=390,height=844));g=c.new_page();g.on('pageerror',lambda e:print('ERROR no store',e));g.goto(U);g.wait_for_timeout(700);g.screenshot(path=S+'/dash-nostore.png');b.close()
