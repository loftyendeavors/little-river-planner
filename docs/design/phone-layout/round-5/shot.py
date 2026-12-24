"""Pictures every screen of a round, and Today and Harvest at their whole length. python3 shot.py <page.html> <out folder> [screen,screen]"""
import asyncio,sys,os
from playwright.async_api import async_playwright
U,O='file://'+os.path.abspath(sys.argv[1]),sys.argv[2];os.makedirs(O,exist_ok=True)
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome');c=await b.new_context(viewport={'width':900,'height':900},device_scale_factor=2);pg=await c.new_page();er=[]
        pg.on('pageerror',lambda e:er.append(str(e)));await pg.goto(U);await pg.evaluate('window.STILL=true');await pg.wait_for_timeout(300)
        L=sys.argv[3].split(',') if len(sys.argv)>3 else await pg.evaluate('Object.keys(J)')
        for s in L:
            await pg.evaluate(f"jump('{s}')");await pg.wait_for_timeout(250);await (await pg.query_selector('.phone')).screenshot(path=f'{O}/{s}.png')
        c=await b.new_context(viewport={'width':390,'height':3000},device_scale_factor=2,is_mobile=True,has_touch=True);pg=await c.new_page();await pg.goto(U);await pg.evaluate('window.STILL=true')
        for s in ('mon1','today1','both','harvest') if 'round-5' in U else ('today1','harvest'):
            await pg.evaluate(f"jump('{s}');for(const q of ['.strip2','#bar'])document.querySelector(q).style.display='none'");await pg.wait_for_timeout(200)
            h=await pg.evaluate("Math.max(...[...document.querySelectorAll('.scr>.card')].map(e=>e.getBoundingClientRect().bottom))+12");await pg.screenshot(path=f'{O}/long-{s}.png',clip={'x':0,'y':0,'width':390,'height':h})
        print(len(L),'pictures; errors:',er);await b.close()
asyncio.run(main())
