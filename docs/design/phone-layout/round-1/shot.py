import asyncio,sys
from playwright.async_api import async_playwright
ST=sys.argv[1].split(',') if len(sys.argv)>1 else 'today,may,houses,change,apart,sent,fail,water,map,garden,bed,bedfull,more'.split(',')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome'); c=await b.new_context(viewport={'width':900,'height':900},device_scale_factor=2); pg=await c.new_page(); er=[]
        pg.on('pageerror',lambda e:er.append(str(e))); await pg.goto('file:///home/claude/work/phone/Phone-layout-round-1.html'); await pg.evaluate('window.STILL=true'); await pg.wait_for_timeout(400)
        for s in ST:
            await pg.evaluate(f"jump('{s}')"); await pg.wait_for_timeout(450); await (await pg.query_selector('.phone')).screenshot(path=f'out/{s}.png')
        print(er); await b.close()
asyncio.run(main())
