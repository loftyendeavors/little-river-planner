"""python3 paper.py: the farm and one garden as printed, /tmp/v/farm.pdf and garden.pdf; then pdftoppm -r 220 -png /tmp/v/farm.pdf /tmp/b/farmp (and garden, gardenp)."""
import asyncio
from playwright.async_api import async_playwright
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking']);g=await b.new_page(viewport={'width':1707,'height':898});g.on('pageerror',lambda e:print('ERR',str(e)[:300]));await g.goto('file://'+__import__('os').path.abspath(__file__+'/../../The Map - press it.html'));await g.wait_for_function('window.warm');await g.wait_for_timeout(800)
        await g.pdf(path='/tmp/v/farm.pdf',landscape=True,format='Letter',print_background=True);await g.evaluate("LAP.setAsk('s');garden(1)");await g.wait_for_timeout(1500);await g.pdf(path='/tmp/v/garden.pdf',landscape=True,format='Letter',print_background=True);await b.close()
asyncio.run(m())
