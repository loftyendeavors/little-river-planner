"""Answers pages, closes, and opens again on another device, with a stand-in for the page's store: python3 try-save.py /tmp/book2 /tmp/shots"""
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
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    c,g=ctx(b,390,844,True)
    g.tap('.cover .go');g.wait_for_timeout(200);print('1 opens',g.evaluate('location.hash'))
    g.tap('[data-a=keep]');g.tap('.next');g.wait_for_timeout(600);print('2 Next goes to the open question first:',g.evaluate("location.hash+' '+(document.querySelector('.asks').getBoundingClientRect().top|0)"));g.screenshot(path=S+'/q.png')
    g.tap('.op button >> nth=1');g.wait_for_timeout(300);print('3 "write it" opens the notes:',g.evaluate("document.activeElement.tagName+' '+document.querySelector('.ans').className"));g.keyboard.type('House A before the towers');g.wait_for_timeout(900);g.screenshot(path=S+'/note.png')
    g.tap('.nt');g.tap('.next');g.wait_for_timeout(300);print('4 then on:',g.evaluate('location.hash'))
    g.tap('[data-a=change]');g.wait_for_timeout(200)
    g.tap('.hero');g.wait_for_timeout(300);g.screenshot(path=S+'/view.png');g.tap('[data-v=size]');g.wait_for_timeout(200);g.tap('[data-v=next]');g.wait_for_timeout(200);print('5 large picture:',g.inner_text('#vcap'));g.tap('#vclose')
    g.goto(U+'#tour');g.reload();g.wait_for_timeout(400);g.tap('.go');g.wait_for_timeout(900);print('6 film:',g.evaluate("(v=>[v.videoWidth,v.readyState,v.error&&v.error.code])(document.querySelector('video'))"));g.tap('#pclose')
    for h in('lower','successions'):
        g.goto(U+'#'+h);g.reload();g.wait_for_timeout(400);k=g.locator('.go');n=k.count()
        for i in range(n):
            k.nth(i).tap();g.wait_for_timeout(1200);print('7',h,g.inner_text('#pname'),[len(f.content()) for f in g.frames[1:]]);g.screenshot(path=f'{S}/press-{h}-{i}.png');g.tap('#pclose')
    print('state',g.inner_text('#state'),json.dumps(store,ensure_ascii=False));c.close()
    c,g=ctx(b,1707,842,False);print('8 opened again elsewhere:',g.inner_text('#count'),'|',g.inner_text('.cover .go'),'|',g.evaluate("[...document.querySelectorAll('.tag')].slice(0,3).map(e=>e.textContent)"))
    g.goto(U+'#harvest');g.reload();g.wait_for_timeout(500);print('9',g.evaluate("[document.querySelector('.keys .on').textContent,document.querySelector('.op .on').textContent,document.querySelector('textarea').value]"))
    for i in g.evaluate("BOOK.pages.map(p=>p.id)"):g.goto(U+'#'+i);g.wait_for_timeout(60);g.click('[data-a=keep]') if i not in store else 0
    g.wait_for_timeout(600);g.goto(U+'#end');g.wait_for_timeout(300);print('10',g.inner_text('.end').split('\n')[:3],len(store),'saved');g.screenshot(path=S+'/end.png');b.close()
