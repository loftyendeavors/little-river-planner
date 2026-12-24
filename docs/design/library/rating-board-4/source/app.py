"""Runs the planner on his plan."""
import sys,threading,functools,http.server
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
S=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory='/tmp/lrf-work/app'));threading.Thread(target=S.serve_forever,daemon=True).start()
FAKE="(()=>{const R=Date,off=new R(2027,6,8,10).getTime()-R.now();class D extends R{constructor(...a){if(a.length)super(...a);else super(R.now()+off)}static now(){return R.now()+off}}window.Date=D})();"
import base64
FONT='@font-face{font-family:"Instrument Sans";font-weight:400 700;src:url(data:font/woff2;base64,'+base64.b64encode(open('/tmp/lrf-work/scratch/node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2','rb').read()).decode()+')}'
def run(w,h,steps,dpr=1.5,mobile=False,backup='/tmp/mapw/his.zip',app=None):
    global S
    if app:
        S=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=app));threading.Thread(target=S.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=dpr,has_touch=mobile,is_mobile=mobile);g=c.new_page();g.add_init_script(FAKE)
        g.on('pageerror',lambda e:print('ERR',str(e)[:300]))
        g.goto(f'http://127.0.0.1:{S.server_address[1]}/index.html');g.wait_for_function('window.LRFApp&&LRFApp.state.ready',timeout=60000);g.wait_for_timeout(900)
        if backup:
            g.set_input_files('#importFile',backup);g.wait_for_timeout(1500)
            for _ in range(3):
                if g.get_by_text('Replace plan',exact=True).count():g.get_by_text('Replace plan',exact=True).last.click();break
                g.wait_for_timeout(700)
            g.wait_for_timeout(5000)
            g.add_style_tag(content=FONT);g.evaluate("document.fonts.load('600 13px \"Instrument Sans Variable\"')");g.wait_for_timeout(300)
        print(g.evaluate('[LRFApp.state.plan.plantings.length,LRFApp.state.plan.beds.length,LRFApp.isSample()]'))
        r=steps(g);b.close();return r
