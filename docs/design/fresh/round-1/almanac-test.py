"""python3 test.py [folder]: presses through the page and keeps pictures of the movements."""
import asyncio,sys,os
from playwright.async_api import async_playwright
O=sys.argv[1] if len(sys.argv)>1 else '/tmp/fresh/t';os.makedirs(O,exist_ok=True);H=os.path.dirname(os.path.abspath(__file__))
async def go():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':1707,'height':842});er=[];g.on('pageerror',lambda e:er.append(str(e)))
    await g.goto('file://'+H+'/almanac-press-it.html');await g.wait_for_function('window.ready');await g.wait_for_timeout(300)
    s=lambda n:g.screenshot(path=f'{O}/{n}.png');t=lambda q:g.locator(q).inner_text();ok=lambda n,c:print('ok  ' if c else 'FAIL',n)
    await s('01');ok('8 jobs',await t('#cnt')=='8 jobs,')
    await g.click('[data-job=cuke]');await g.wait_for_timeout(170);await s('02');await g.wait_for_timeout(700);await s('03')
    ok('drawer open',await g.evaluate("document.querySelector('.lap').classList.contains('open')"))
    await g.click('[data-by="1"]');await g.wait_for_timeout(500);ok('25 lb',await t('[data-act=yes]')=='Picked 25 lb');await g.click('[data-by="-1"]');await g.wait_for_timeout(450);await g.click('[data-act=yes]');await g.wait_for_timeout(620);await s('04');await g.wait_for_timeout(1200);await s('05')
    ok('7 jobs, 47 behind',await t('#cnt')=='7 jobs,' and await t('#beh')=='47')
    await g.click('.say button');await g.wait_for_timeout(700);ok('undo brings it back',await t('#cnt')=='8 jobs,' and await t('#beh')=='67');await s('06')
    for j in('pull','kale'):
      await g.click(f'[data-job={j}]');await g.wait_for_timeout(600)
      if j=='kale':await s('07')
      await g.click('[data-act=yes]');await g.wait_for_timeout(1500)
    ok('late goes',await t('#late')=='');await s('08');await g.click('.say button');await g.wait_for_timeout(700);ok('group comes back',await t('#late')=='1 late');await s('09')
    for j in('pull','kale','let','cuke','tom','set','sow','thr'):
      if await g.evaluate(f"!!S.done['{j}']"):continue
      await g.click(f'[data-job={j}]');await g.wait_for_timeout(550)
      if j in('sow','let'):await s('10'+j)
      await g.click('[data-act=yes]');await g.wait_for_timeout(1100)
    ok('all done',await t('#cnt')=='All done');await g.click('[data-act=wet]');await g.wait_for_timeout(500);await s('11')
    await g.click('[data-nav=Harvest]');await g.wait_for_timeout(200);await s('12');await g.wait_for_timeout(1100);await s('13')
    await g.click('[data-wk="1"]');await g.click('[data-wk="1"]');await g.wait_for_timeout(600);ok('week moves','July 19' in await t('#harv .h1'));await g.mouse.click(1200,300);await g.wait_for_timeout(700);await s('14');print(await t('#harv .h1'))
    await g.click('[data-nav=Today]');await g.wait_for_timeout(900);await s('15');await g.keyboard.press('Tab')
    await g.set_viewport_size({'width':1366,'height':768});await g.wait_for_timeout(200);await s('16');print('errors',er)
    # smoothness: longest frame while the drawer comes and while the ribbon opens
    await g.set_viewport_size({'width':1707,'height':842})
    for n,q in(('ribbon','[data-nav=Harvest]'),('ribbon back','[data-nav=Today]')):
      r=await g.evaluate("q=>new Promise(r=>{const f=[];let l=performance.now(),t0=l;document.querySelector(q).click();const k=t=>{f.push(t-l);l=t;t-t0<800?requestAnimationFrame(k):r(f.sort((a,b)=>a-b))};requestAnimationFrame(k)})",q);print(n,'frames',len(r),'median',round(r[len(r)//2],1),'worst',round(r[-1],1));await g.wait_for_timeout(500)
    await b.close()
asyncio.run(go())
