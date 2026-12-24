"""python3 test.py [folder]: opens the page at phone and laptop size, writes notes, copies them, and pictures it"""
import asyncio,sys,os
from playwright.async_api import async_playwright
O=sys.argv[1] if len(sys.argv)>1 else '/tmp/look';F='file://'+os.path.dirname(os.path.abspath(__file__))+'/tour-r3-lines.html'
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking'])
    for n,w,h in(('ph',390,844),('small',360,740),('lap',1280,842)):
      c=await b.new_context(viewport=dict(width=w,height=h),device_scale_factor=2 if w<500 else 1,has_touch=w<500,permissions=['clipboard-read','clipboard-write']);g=await c.new_page();bad=[];g.on('pageerror',lambda e:bad.append(str(e)));await g.goto(F);await g.wait_for_timeout(500)
      print(n,await g.evaluate('''()=>({lines:document.querySelectorAll('.l').length,wide:document.documentElement.scrollWidth-innerWidth,spill:[...document.querySelectorAll('.w,.say,.route a')].filter(e=>e.scrollWidth>e.clientWidth+1).length,low:[...document.querySelectorAll('button:not(.p),a')].filter(e=>e.getBoundingClientRect().height<48).length,small:[...document.querySelectorAll('main *')].filter(e=>e.childElementCount==0&&e.textContent.trim()&&parseFloat(getComputedStyle(e).fontSize)<14).length,len:document.body.scrollHeight})'''))
      await g.screenshot(path=f'{O}/pg-{n}-1.png')
      a=g.locator('[data-id="houses.doors"]');await a.locator('.say').scroll_into_view_if_needed();await a.locator('.say').click();await a.locator('textarea').fill('Get both doors open by nine.');await g.screenshot(path=f'{O}/pg-{n}-2.png');await a.locator('[data-a=done]').click()
      a=g.locator('[data-id="chef.what"]');await a.locator('.say').click();await a.locator('textarea').fill('Chefs hate "surprises" <b>');await a.locator('[data-a=done]').click()
      await a.locator('.mine').scroll_into_view_if_needed();await g.screenshot(path=f'{O}/pg-{n}-3.png')
      await g.reload();await g.wait_for_timeout(300);print('  after reload:',await g.locator('#bar button').inner_text());await g.locator('#bar button').click();await g.wait_for_timeout(200);t=await g.evaluate('navigator.clipboard.readText()');print('  ',await g.locator('#bar button').inner_text(),'|',t.count('Mine:'),'notes copied')
      if n=='ph':
        print(t);await g.evaluate("navigator.clipboard.writeText=()=>Promise.reject();document.execCommand=()=>false");await g.locator('#bar button').click();await g.wait_for_timeout(200);print('  refused:',await g.locator('#all textarea').count())
        await g.locator('[data-id="chef.short"] .p').click();await g.evaluate('''document.querySelector('[data-id="move.plan"]').scrollIntoView()''');await g.wait_for_timeout(700);await g.screenshot(path=f'{O}/pg-{n}-4.png')
        await g.evaluate('''document.querySelector('[data-id="back.ten"]').scrollIntoView()''');await g.wait_for_timeout(900);await g.screenshot(path=f'{O}/pg-{n}-5.png')
      print('  errors',bad);await c.close()
    await b.close()
asyncio.run(m())
