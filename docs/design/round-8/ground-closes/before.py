"""python3 before.py <app folder> <core.json> <out folder>: today's planner on his plan (the owner's copy of December 21), the Season window"""
import sys,json,threading,functools,http.server
from playwright.sync_api import sync_playwright
app,core,out=sys.argv[1:4]
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(s,*a):pass
s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=app));threading.Thread(target=s.serve_forever,daemon=True).start()
u=f'http://127.0.0.1:{s.server_address[1]}/index.html'
plan=json.load(open(core));plan['lrfNext']={'source':'backup','attic':'none','backup':'2027-01-01T00:00:00.000Z','startedAt':'2027-01-01T00:00:00.000Z'}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for n,(w,h) in {'laptop':(1707,842),'phone':(390,844)}.items():
        c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2);g=c.new_page();g.on('pageerror',lambda e:print('ERR',str(e)[:200]))
        g.add_init_script("if(!localStorage.getItem('lrf-next:plan')){localStorage.setItem('lrf-next:plan',%s)}"%json.dumps(json.dumps(plan)))
        g.goto(u);g.wait_for_timeout(5000);print(g.evaluate("[LRFApp.state.view,LRFApp.state.plan.plantings.length,LRFApp.state.plan.settings.farm]"))
        g.evaluate("LRFSeason.openDates()");g.wait_for_timeout(800);g.screenshot(path=f'{out}/before-{n}.png')
    b.close()
