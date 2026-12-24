import functools,http.server,threading,os
from playwright.sync_api import sync_playwright
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
def serve(d='/tmp/lrf-work/app'):
    s=http.server.ThreadingHTTPServer(("127.0.0.1",0),functools.partial(Q,directory=d));threading.Thread(target=s.serve_forever,daemon=True).start();return f"http://127.0.0.1:{s.server_address[1]}/index.html"
def app(p,clock=None,width=1500):
    b=p.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    c=b.new_context(viewport={"width":width,"height":900},timezone_id="America/New_York");g=c.new_page()
    g.on("pageerror",lambda e:print("ERR",e))
    if clock:g.clock.set_fixed_time(clock)
    g.goto(serve());g.wait_for_function("window.LRFApp && LRFApp.state.ready");return b,g
