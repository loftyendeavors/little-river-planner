"""Answers pages, closes, and opens again on another device, with a stand-in for the page's store: python3 try-save.py /tmp/book4 /tmp/shots4"""
import sys,json,threading,functools,http.server
from playwright.sync_api import sync_playwright
D,S=sys.argv[1:3]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
sv=http.server.ThreadingHTTPServer(('127.0.0.1',8124),functools.partial(Q,directory=D));threading.Thread(target=sv.serve_forever,daemon=True).start()
U='http://127.0.0.1:8124/index.html';store={}
MOCK="""window.claude={use:async n=>n!='db'?null:{collection:()=>({doc:id=>({set:async v=>{await window.put(id,JSON.stringify(v))}}),onSnapshot:cb=>{window.all().then(t=>{const o=JSON.parse(t);cb({metadata:{fromCache:false},docs:Object.keys(o).map(id=>({id,data:()=>o[id]}))})})}})}}"""
def ctx(b,w,h,m):
    c=b.new_context(viewport=dict(width=w,height=h),device_scale_factor=1,has_touch=m,is_mobile=m);c.expose_function('put',lambda i,v:store.__setitem__(i,json.loads(v)));c.expose_function('all',lambda:json.dumps(store));c.add_init_script(MOCK);g=c.new_page();g.on('pageerror',lambda e:print('ERROR',e));g.goto(U);g.wait_for_timeout(500);return c,g
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome');c,g=ctx(b,390,844,True)
    g.tap('.cover .go');g.wait_for_timeout(200);print('1 opens',g.evaluate('location.hash'),'keys on a question page:',g.locator('.keys').count())
    g.tap('[data-w="Draw one between them"]');g.wait_for_timeout(200);print('2 answered by its question:',g.inner_text('.where'),g.inner_text('#count'));g.tap('.next');g.wait_for_timeout(300);print('3 on to',g.evaluate('location.hash'))
    g.tap('[data-a=no]');g.tap('.nt');g.keyboard.type('the pill was nicer');g.wait_for_timeout(900);g.tap('.nt');g.tap('.next');g.wait_for_timeout(300);g.tap('[data-a=keep]')
    g.goto(U+'#motion');g.reload();g.wait_for_timeout(500);g.tap('.go');g.wait_for_timeout(5000);f=g.frames[1];print('4 the Map to press:',f.evaluate("[!!window.warm,innerWidth]"));g.screenshot(path=S+'/press-map.png');g.tap('#pclose')
    g.goto(U+'#bed');g.reload();g.wait_for_timeout(500);g.tap('.go');g.wait_for_timeout(2000);g.screenshot(path=S+'/press-bed.png');g.tap('#pclose')
    g.goto(U+'#order');g.reload();g.wait_for_timeout(500);g.screenshot(path=S+'/order.png');g.tap('[data-a=change]');g.wait_for_timeout(500);print('state',g.inner_text('#state'));c.close()
    for k,v in store.items():print('  ',k,{x:v[x] for x in('word','t','q','n','name')})
    c,g=ctx(b,1707,842,False);print('5 opened again elsewhere:',g.inner_text('#count'),'|',g.inner_text('.cover .go'),'|',g.evaluate("[...document.querySelectorAll('.tag')].slice(0,4).map(e=>e.textContent)"))
    g.goto(U+'#motion');g.reload();g.wait_for_timeout(500);g.click('.go');g.wait_for_timeout(5000);g.screenshot(path=S+'/press-map-lap.png');g.click('#pclose');g.goto(U+'#end');g.wait_for_timeout(300);print('6',g.inner_text('.end').split('\n')[:4]);b.close()
