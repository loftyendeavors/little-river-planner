"""Pictures every screen. python3 shot.py <out folder> [screen,screen]"""
import asyncio,sys,os
from playwright.async_api import async_playwright
O=sys.argv[1];os.makedirs(O,exist_ok=True);U='file://'+os.path.abspath('Phone-layout-round-3.html')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome');c=await b.new_context(viewport={'width':900,'height':900},device_scale_factor=2);pg=await c.new_page();er=[]
        pg.on('pageerror',lambda e:er.append(str(e)));await pg.goto(U);await pg.evaluate('window.STILL=true');await pg.wait_for_timeout(300)
        L=sys.argv[2].split(',') if len(sys.argv)>2 else await pg.evaluate('Object.keys(J)')
        for s in L:
            await pg.evaluate(f"jump('{s}')");await pg.wait_for_timeout(350);await (await pg.query_selector('.phone')).screenshot(path=f'{O}/{s}.png')
        print(len(L),'pictures; errors:',er);await b.close()
asyncio.run(main())
