"""python3 start.py: start-laptop.png and start-phone.png, the page as round 13 drew it, with bush beans chosen (its page to press, one press).
Frame alone at device scale 2. Changes nothing in round 13. Run through: flock /tmp/chrome.lock"""
import asyncio,os
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));U='file://'+os.path.abspath(H+'/../../successions/round-13/successions-press-it.html')
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    c=await b.new_context(viewport={'width':1707,'height':1000},device_scale_factor=2);g=await c.new_page();await g.goto(U);await g.wait_for_function('window.ok');await g.wait_for_timeout(300)
    await g.locator('[data-a="crop:bean_bush"]').first.click();await g.wait_for_timeout(500);await g.mouse.move(5,995)
    await g.locator('#app > *').first.screenshot(path=H+'/start-laptop.png');await c.close()
    c=await b.new_context(viewport={'width':390,'height':900},device_scale_factor=2,has_touch=True);g=await c.new_page();await g.goto(U+'#phone');await g.wait_for_function('window.ok');await g.wait_for_timeout(300)
    await g.locator('[data-a="crop:bean_bush"]').first.tap();await g.wait_for_timeout(500)
    await g.locator('#app > *').first.screenshot(path=H+'/start-phone.png');await b.close()
asyncio.run(m())
