"""python3 shot.py out.png W H dpr 'js' [wait]: the page after some presses."""
import asyncio,sys,os
from playwright.async_api import async_playwright
P=os.environ.get('PAGE') or 'file://'+os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../The Map - press it.html')
async def m(jobs):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync'])
        for out,w,h,d,js in jobs:
            U=P
            if js.startswith('#'):h1,js=(js.split('||',1)+[''])[:2];U=P+h1
            g=await b.new_page(viewport={'width':int(w),'height':int(h)},device_scale_factor=float(d));os.environ.get('DAY') and await g.add_init_script("Date.now=()=>+new Date('"+os.environ['DAY']+"T12:00:00')");g.on('pageerror',lambda e:print('ERR',e));g.on('console',lambda e:e.type in('error',) and print('CON',e.text));await g.goto(U);await g.wait_for_function('window.warm',timeout=60000);await g.wait_for_timeout(700)
            for s in js.split('||'):
                if s:
                    try:await asyncio.wait_for(g.evaluate('()=>{'+s+'}'),8)
                    except Exception as e:print('FAIL',s,str(e)[:400])
                    await g.wait_for_timeout(1500)
            print(out,await g.evaluate('window.noWorker||"worker"'));await g.screenshot(path=out);await g.close()
        await b.close()
a=sys.argv[1:];asyncio.run(m([a[i:i+5] for i in range(0,len(a),5)]))
