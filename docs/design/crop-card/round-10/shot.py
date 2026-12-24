import sys, json
from playwright.sync_api import sync_playwright
F='file:///tmp/cc/Crop-card-round-10.html'
def open_(p, w=1707, h=860, scale=1, **k):
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']); c=b.new_context(viewport={'width':w,'height':h}, device_scale_factor=scale, **k); pg=c.new_page(); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(F); pg.wait_for_function("window.LRFApp&&LRFApp.state.engine&&LRFApp.state.plan.plantings.length>100", timeout=60000); pg.wait_for_timeout(1200)
    return b,pg,errs
FIND="""([crop,bed])=>{const P=LRFApp.state.plan.plantings,e=LRFApp.state.engine;const q=P.filter(p=>p.cropId.startsWith(crop)&&(!bed||p.bedId===bed));const p=q[Math.floor(q.length/2)]||q[0];return p&&p.id}"""
if __name__=='__main__':
    with sync_playwright() as p:
        b,pg,errs=open_(p, scale=2)
        for name,crop,bed in [a.split(',') for a in sys.argv[1:]]:
            i=pg.evaluate(FIND,[crop,bed]); pg.evaluate("i=>LRFApp.select({type:'planting',id:i})",i); pg.wait_for_timeout(500)
            el=pg.query_selector('.lrf-card:has(> .gc)') or pg.query_selector('.gc'); print(name,i,el and el.bounding_box()); 
            if el: el.screenshot(path=f'/tmp/cc/{name}.png')
        pg.screenshot(path='/tmp/cc/full.png'); print(errs); b.close()
