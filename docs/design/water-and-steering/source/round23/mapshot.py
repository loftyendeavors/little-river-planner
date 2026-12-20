import sys, threading, http.server, functools, socketserver, re
from playwright.sync_api import sync_playwright
FONT='/home/claude/r23/font/node_modules/@fontsource/instrument-sans/files/'
CSS=''.join(f"@font-face{{font-family:'Instrument Sans';font-weight:{w};src:url(https://fonts.gstatic.com/is-{w}.woff2) format('woff2')}}" for w in (400,500,600,700))
def run(D, jobs, out):
    class H(http.server.SimpleHTTPRequestHandler):
        def log_message(self,*a): pass
    srv=socketserver.ThreadingTCPServer(('127.0.0.1',0),functools.partial(H,directory=D)); port=srv.server_address[1]; threading.Thread(target=srv.serve_forever,daemon=True).start()
    with sync_playwright() as p:
        br=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for n,w,press,rm in jobs:
            pg=br.new_page(viewport={'width':w,'height':900},device_scale_factor=2,reduced_motion='reduce' if rm else 'no-preference')
            pg.route('https://fonts.googleapis.com/**',lambda r:r.fulfill(body=CSS,content_type='text/css'))
            pg.route('https://fonts.gstatic.com/is-*',lambda r:r.fulfill(path=FONT+'instrument-sans-latin-'+re.search(r'is-(\d+)',r.request.url).group(1)+'-normal.woff2',content_type='font/woff2'))
            pg.route('https://accounts.google.com/**',lambda r:r.abort())
            pg.goto(f'http://127.0.0.1:{port}/{n}.dc.html'); pg.wait_for_timeout(1800)
            b=pg.locator('button[aria-label^="House A"]').first; box=pg.evaluate("e=>{const r=e.parentElement.getBoundingClientRect();return [r.x,r.y+scrollY,r.width,r.height]}", b.element_handle())
            m=pg.locator('.lkm').first
            if m.count():
                if press: m.click(); pg.wait_for_timeout(200)
                pg.wait_for_timeout(700)  # catch the ring part-way out
            x,y,wd,ht=box
            pg.screenshot(path=f'{out}/{n}-{w}{"-press" if press else ""}{"-still" if rm else ""}.png',full_page=True,clip={'x':x-4,'y':y-4,'width':wd+8,'height':ht+40})
            pg.close()
        br.close()
if __name__=='__main__':
    D=sys.argv[1]; out=sys.argv[2]; import os; os.makedirs(out,exist_ok=True)
    jobs=[]
    for a in sys.argv[3:]:
        n,w,fl=(a.split(':')+[''])[:3]; jobs.append((n,int(w),'p' in fl,'r' in fl))
    run(D,jobs,out)
