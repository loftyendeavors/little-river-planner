"""python3 shot.py out.png W H 'js' ...: the built page after some presses, his plan of December 24 and its photos. DAY=2026-12-25"""
import asyncio, functools, http.server, json, os, sys, threading
from playwright.async_api import async_playwright
APP='/home/claude/little-river-planner'
class Q(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
def serve():
    s=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Q,directory=APP)); threading.Thread(target=s.serve_forever,daemon=True).start(); return s.server_port
CLOCK="{const D=Date,at=+new D('%sT12:00:00'),t0=performance.now();globalThis.Date=class extends D{constructor(...a){a.length?super(...a):super(at+performance.now()-t0)}static now(){return at+performance.now()-t0}}}"
async def opened(b, port, w, h, plan='/tmp/s2/plan.json', photos='/tmp/s2/photos.json', dpr=1, day='2026-12-25', **k):
    c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=dpr,service_workers='block',timezone_id='America/New_York',**k); g=await c.new_page(); g.errors=[]
    await g.add_init_script(CLOCK%day); g.on('pageerror',lambda e:(g.errors.append(str(e)),print('ERR',(e.stack or str(e))[:900]))); g.on('console',lambda m:m.type=='error' and 'Failed to load' not in m.text and print('CON',m.text[:400]))
    await g.goto(f'http://127.0.0.1:{port}/#new-map'); await g.wait_for_function('window.LRFApp && LRFApp.state.ready')
    await g.evaluate("t => LRFApp.importBackup(new File([t], 'plan.json'), { exact: true, asked: true })", open(plan).read())
    await g.wait_for_function("document.querySelector('#mapPage').hasAttribute('data-ready') && LRFMapPage.studio().idle()",timeout=60000); await g.wait_for_timeout(300)
    if photos:
        await g.evaluate("m => LRFThumbs.set(m)", json.load(open(photos))); await g.wait_for_timeout(500); await g.wait_for_function("LRFMapPage.studio().idle()"); await g.wait_for_timeout(700)
    return g
async def main(a):
    port=serve()
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for i in range(0,len(a),4):
            out,w,h,js=a[i:i+4]; g=await opened(b,port,int(w),int(h),day=os.environ.get('DAY','2026-12-25'),dpr=float(os.environ.get('DPR','1')))
            for s in js.split('||'):
                if s:
                    try: r=await asyncio.wait_for(g.evaluate('()=>{const P=LRFMapPage,A=P.acts(),V=P.view(),S=P.say(),L=P.lay(),G=n=>L.gardens.find(g=>g.name===n);'+s+'}'),8); r is not None and print(out,r)
                    except Exception as e: print('FAIL',s,str(e)[:500])
                    await g.wait_for_timeout(1500)
            await g.evaluate("document.querySelectorAll('.toast').forEach(t=>t.style.display='none')")
            await g.screenshot(path=out); await g.context.close()
        await b.close()
if __name__=='__main__': asyncio.run(main(sys.argv[1:]))
