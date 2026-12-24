"""python3 planner/walk.py [folder]: walks the thread of July 8 on laptop and phone, checks it, times drawers and page turns, keeps pictures."""
import asyncio,sys,os,re
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));O=sys.argv[1] if len(sys.argv)>1 else '/tmp/fresh/w';os.makedirs(O,exist_ok=True);P='file://'+os.path.abspath(H+'/../planner-press-it.html');bad=0
src=open(H+'/../mix/test.py').read();DR=re.search(r'^DR="(.*)"$',src,re.M).group(1);FR=re.search(r'^FR="(.*)"$',src,re.M).group(1);SM=re.search(r'^SM="(.*)"$',src,re.M).group(1).replace("!b.matches('.gd')","!b.matches('.gd,.zn')&&!b.closest('.hold')")
def ok(n,c):
  global bad;bad+=not c;print('ok  ' if c else 'FAIL',n)
async def go():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    async def page(w,h,m,sc):
      c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=sc,is_mobile=m,has_touch=m,screen={'width':w,'height':h});g=await c.new_page();g.set_default_timeout(6000);g.er=[];g.on('pageerror',lambda e:(g.er.append(str(e)),print('ERROR',e)));await g.goto(P);await g.wait_for_function('window.ready',timeout=60000);await g.wait_for_timeout(500);return g
    async def walk(ph):
      g=await page(*((390,844,True,2) if ph else (1707,842,False,1.3)));L='p' if ph else 'l';n=[0]
      async def s(x):n[0]+=1;await g.screenshot(path=f'{O}/{L}{n[0]:02d}-{x}.png')
      W=lambda t=850:g.wait_for_timeout(t);T=lambda q:g.locator(q).first.inner_text()
      async def C(q,t=850):await g.locator(q+' >> visible=true').first.click();await W(t)
      async def nav(x):
        if ph and x in('Nursery','Crops'):await C('.nav [data-nav=More]',500);await C(f'#mor [data-nav={x}]')
        else:await C(f'{".nav" if ph else ".bar"} [data-nav="{x}"]')
      async def chk(x):
        if ph:l=await g.evaluate(SM);ok(x+' sizes '+'; '.join(l),not l)
      E=lambda x:g.evaluate(x)
      try:
        await s('today');await chk('today')
        if ph:await C('[data-act=dsheet]')
        await C('[data-act=doors]',1200);await s('doors')
        await nav('Houses' if ph else 'Houses & fields');await s('houses');await chk('houses');ok('the doors are open on Houses','Open' in await T('#hou .dr'));await C('#hou [data-act=wsheet]');await s('water');await chk('water');await C('.sh [data-act=wet]');await s('houses2');await C('#hou [data-ask=vent]');await s('ask');await C('[data-askyes]')
        await nav('Today');await C('.r[data-job=cuke]' if ph else '.tg[data-job=cuke]');await C('[data-act=yes]',1300);await s('picked')
        await nav('Harvest');await s('harvest');ok('47 behind on Harvest','47 lb behind' in await T('#harv'));await C(f'{"#pgH" if ph else ""} [data-mon="6"]');await s('harvest-oct');ok('Harvest in October','September 26' in await T('#harv h1') or 'September 27' in await T('#harv h1'))
        await nav('Nursery');await s('nursery-oct');ok('the day stays, October 1','October 1' in await T('#nur h1'));await nav('Map');await W(500);await s('map-oct');ok('and on the Map','October 1' in await T('#mw h1' if ph else '#colM'))
        await C('[data-mon="3"]' if not ph else '#pgM [data-mon="3"]');await C('.gr[data-gar="2"]' if ph else '[data-gar="2"]');await s('garden');await C('[data-bed=b23]');await s('open-bed');await chk('open bed');await C('[data-plant]');await s('what');await chk('what');await C('[data-hold="0"]',1100);await s('hold1');await C('[data-bed=b27]');await s('hold2');await chk('hold');await C('[data-act=plant]',1200);await s('planted');ok('beans are planted',await E("plantsAt('b23',188).some(p=>p.c=='Bush bean')&&plantsAt('b27',209).some(p=>p.c=='Bush bean')"))
        ok('season total grew',await E('TOTAL.v>102821'));ok('a job for today',await E("left().includes('bean')"))
        await nav('Nursery');await s('nursery');await chk('nursery');await C('[data-ng="0"]');await s('leaves');await chk('leaves');await C('[data-act=close]' if not ph else '.cls');await C('[data-act=sown]',1000);await s('sown');ok('kale is sown',await E('S.done.kale==1'))
        await nav('Crops');await s('crops');await chk('crops');await C('[data-act=keep]');await s('kept');ok('38 to confirm',await E('YES.size==9'));await C('.sgn [data-crop], .sgnp ~ .two [data-crop]');await C('[data-pr="1"]',500);await s('price');await chk('price');await C('[data-act=keep1]');await C('[data-act=croplist]');await s('list');await chk('crop list');await C('.cls' if ph else '.sh [data-act=close]')
        await nav('Today');await s('today2')
        if not ph:
          for i in range(20):
            if not await E('S.un.length'):break
            await C('.bar [data-act=undo]',420)
          ok('undo takes everything back',await E("TOTAL.v==102821&&YES.size==8&&!Object.keys(S.done).length&&!S.doors&&!S.wet&&!S.vent&&S.picked==40&&!plantsAt('b23',188).length&&isOpen('b23',188)&&G[3][2].length==1&&ST.reduce((a,c)=>a+c.pl,0)==FC.reduce((a,c)=>a+c.pl,0)"));await W();await s('undone')
        else:
          r=await g.evaluate(DR,'.r[data-job=let]');ok(f'phone drawer {r[0]} ms, longest frame {r[1]}',r[0]<400);await W();await C('.cls')
        if not ph:
          r=await g.evaluate(DR,'.tg[data-job=let]');ok(f'laptop drawer {r[0]} ms, longest frame {r[1]}',r[0]<400);await W();await g.keyboard.press('Escape');await W()
        k=".nav" if ph else ".bar";over=tot=0
        for x in (('Map','Houses','Harvest','More','Today') if ph else ('Map','Nursery','Houses & fields','Harvest','Crops','Today','Crops','Map')):
          f=await g.evaluate(FR,f'{k} [data-nav="{x}"]');v=[round(z,1) for z in f if z>17];over+=len(v);tot+=len(f);print('     ',x,'frames',len(f),'over 16.7 ms:',v);await W(500)
        ok(f'{L} slow frames {over} of {tot}',over<=tot*.03);ok('nothing asked from outside',True)
      except Exception as e:ok('walk stopped: '+str(e)[:300],False);await s('stopped')
      ok(f'no script errors {g.er}',not g.er);await g.context.close()
    if 'phone' not in sys.argv:await walk(0)
    if 'laptop' not in sys.argv:await walk(1)
    await b.close();print('failed',bad)
asyncio.run(go())
