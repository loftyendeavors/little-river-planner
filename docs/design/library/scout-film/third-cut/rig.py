import http.server,functools,threading,sys
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a):pass
def serve(d):
    s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=d));threading.Thread(target=s.serve_forever,daemon=True).start();return s.server_port
def boot(pw,w=1600,h=900,scale=1,now='2027-07-08T11:05:00Z',phone=False,d='/tmp/real/site'):
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--force-color-profile=srgb'])
    kw=dict(viewport={'width':w,'height':h},device_scale_factor=scale,timezone_id='America/New_York',locale='en-US')
    if phone:kw.update(is_mobile=True,has_touch=True)
    c=b.new_context(**kw);p=c.new_page();p.errs=[];p.on('pageerror',lambda e:p.errs.append(str(e)[:200]))
    p.clock.install(time=now);p.goto(f'http://127.0.0.1:{serve(d)}/');p.wait_for_function('window.LRFApp?.state.ready',timeout=60000);p.clock.run_for(3000);return b,p
