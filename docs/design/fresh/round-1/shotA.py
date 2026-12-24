"""Pictures of direction A, from the Today part's own page to press (branch of that part), kept as they stood."""
import asyncio,sys
from playwright.async_api import async_playwright
from PIL import Image
P='file:///home/claude/a-widgets-new/docs/design/today-widgets/round-3/press.html'
async def go():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for w,h,n,sc in((1707,842,'13',1.4),(390,800,'24',2)):
            c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=sc,has_touch=w<500,is_mobile=w<500);g=await c.new_page();await g.goto(P);await g.wait_for_timeout(1200)
            await g.screenshot(path=f'/tmp/fresh/zA{n[0]}.png')
            t=g.get_by_text('See the list').first
            if await t.count():
                await t.click();await g.wait_for_timeout(1200)
            else:print('no list key',w)
            await g.screenshot(path=f'/tmp/fresh/zA{n[1]}.png');await c.close()
        await b.close()
    for i in '1234':Image.open(f'/tmp/fresh/zA{i}.png').convert('RGB').save(f'pics/zA{i}.webp',quality=88)
asyncio.run(go())
