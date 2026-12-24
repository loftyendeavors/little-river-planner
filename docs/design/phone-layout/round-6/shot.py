"""Pictures screens of the page inside a phone's edge, 390 by 844 at twice the size. python3 shot.py <out folder> [screen,screen]
"""
import asyncio,sys,os
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));O=sys.argv[1];os.makedirs(O,exist_ok=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome');c=await b.new_context(viewport={'width':900,'height':900},device_scale_factor=2);pg=await c.new_page()
        pg.on('pageerror',lambda e:print('ERROR',e));await pg.goto('file://'+H+'/Phone-layout-round-6.html');await pg.evaluate(f"window.STILL=true");await pg.wait_for_timeout(400)
        L=sys.argv[2].split(',') if len(sys.argv)>2 and sys.argv[2]!='board' else await pg.evaluate('Object.keys(J)')
        for s in L:
            n,_,y=s.partition('@');await pg.evaluate(f"jump('{n}')");await pg.wait_for_timeout(200)
            if y:await pg.evaluate(f"document.querySelector('.scr').scrollTop={y}")
            await pg.wait_for_timeout(120);await (await pg.query_selector('.phone')).screenshot(path=f'{O}/{n}{"-"+y if y else ""}.png')
        await b.close()
asyncio.run(main())
