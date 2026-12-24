"""python3 planner/walk.py [folder]: walks the thread of July 8 on laptop and phone, checks it, times drawers and page turns, keeps pictures."""
import asyncio,sys,os,re
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));O=sys.argv[1] if len(sys.argv)>1 else '/tmp/fresh/w';os.makedirs(O,exist_ok=True);P='file://'+os.path.abspath(H+'/../planner-press-it.html');bad=0
src=open(H+'/../mix/test.py').read();DR=re.search(r'^DR="(.*)"$',src,re.M).group(1);FR=re.search(r'^FR="(.*)"$',src,re.M).group(1);SM=re.search(r'^SM="(.*)"$',src,re.M).group(1).replace("!b.matches('.gd')","!b.matches('.gd,.zn')&&!b.closest('.hold')&&!b.matches('.tb,.to')")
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
        cam="(()=>{const V=VV(),q=g=>V.scr(sheetOf(g)),r=document.querySelector(PHN?'.fw':'.farm .map').getBoundingClientRect(),z=r.width/V.mw;return g=>{const a=q(g);return[r.left+(a[0]+a[2]/2)*z,r.top+(a[1]+a[3]/2)*z]}})()"
        async def garden(k):
          x,y=await E(f'({cam})({k})');await (g.touchscreen.tap(x,y) if ph else g.mouse.click(x,y));await W(1300)
        big=lambda:T('#hero' if ph else '#colT .now')
        await s('today');await chk('today');a=await big();ok('one big thing: the doors','Open both doors by 9' in a)
        await C('.yes [data-act=doors]' if ph else '#colT [data-act=doors]',1000);await s('doors');ok('9 jobs left of 10',await E("sum().startsWith('9 jobs')&&!$$('.lst,.sh').some(e=>/Open both doors/.test(e.textContent))"));ok('then 67 lb of cucumbers','67' in await big() and 'Pick 20 lb' in await T('.yes .two' if ph else '#colT .now'))
        await nav('Houses' if ph else 'Houses & fields');await s('houses');await chk('houses');ok('the doors are open on Houses','Open' in await T('#hou .dr'))
        await C('#hou [data-act=wsheet]');await s('water');await chk('water');await C('.sh [data-act=wet]');await C('#hou [data-ask=vent]');await s('ask');await C('[data-askyes]')
        await nav('Today');await C('.yes [data-job=cuke]' if ph else '#colT [data-job=cuke]');await s('cuke');await C('.sh [data-act=yes]',1300);await s('picked');ok('off the list',await E("S.done.cuke==1&&S.picked==60"))
        await C('[data-scn]');await s('scout-next');await g.keyboard.press('Escape');await W(500);await C('.scl [data-act=quiet]');ok('Scout is quiet',await g.locator('.scl').count()==0);await C('.say button');ok('and back',await g.locator('.scl').count()==1)
        if not ph:await C('.sck');await s('scout');await C('.sh [data-act=close]')
        await nav('Harvest');await s('walk');await chk('walk');ok('20 lb stand on the walk','20' in await T('#harv' if ph else '#hwa'))
        await C('#harv [data-job=let]' if ph else '#hwa [data-job=let]');await C('.sh [data-act=yes]',1000);await C('.rows [data-job=tom]' if ph else '#hwa [data-job=tom]');await C('.sh [data-act=yes]',1000);await s('walked')
        await C('[data-hv=bills]');await s('bills-next');await C('[data-hv=orders]');await s('orders');await chk('orders');await C('[data-pack=h]');await s('packed');await C('[data-hv=bills]');await s('bills');await chk('bills');await C('[data-send=h]');ok('invoice 1088',await E('S.sent.h==1'))
        await C('[data-hv=stock]');await s('stock');await chk('stock');await C('[data-shelf="0"]');await s('offer');await C('.cls' if ph else '.sh [data-act=close]');await C('[data-hv=fore]');await s('forecast');await chk('forecast')
        await C(f'{"#pgH" if ph else ""} [data-mon="6"]');await s('forecast-oct');await nav('Nursery');await s('nursery-oct');ok('the day stays, October 1','October 1' in await T('#nur h1'));await nav('Map');await W(900);await s('map-oct');ok('and on the Map',await E('VV().dn==273'))
        await C('[data-mon="3"]' if not ph else '#pgM [data-mon="3"]',1200);await s('map');await chk('map');await garden(2);await W(700);await s('garden');ok('Front Field South is open',await E('S.gar==2'))
        await C('[data-bed=b21]' if ph else '.osh [data-k=b21]');await s('bed');await chk('bed');await C('[data-mv]',1500);await s('move');await C('[data-bed=b24]' if ph else '.osh [data-k=b24]',1300)
        if not ph:await s('move2');await C('.act [data-a=mvyes]',1500)
        await s('traded');ok('Mocha and Darkstar traded',await E("plantsAt('b24',188)[0].v=='Mocha'&&plantsAt('b21',188)[0].v=='Darkstar'"))
        await C('[data-bed=b23]' if ph else '.osh [data-k=b23]');await s('open-bed');await C('.sh [data-plant]');await s('what');await chk('what');await C('[data-hold="0"]',1300);await C('[data-bed=b27]' if ph else '.osh [data-k=b27]');await s('hold');await chk('hold');await C('[data-act=plant]',1500);await s('planted');ok('beans are planted',await E("plantsAt('b23',188).some(p=>p.c=='Bush bean')&&plantsAt('b27',209).some(p=>p.c=='Bush bean')"));ok('season total grew',await E('TOTAL.v>102821'));ok('a job for today',await E("left().includes('bean')"))
        await C('.mt >> visible=true >> [data-nav=Timeline]' if ph else '.bar [data-nav=Timeline]');await s('timeline');await chk('timeline');
        if not ph:
          un=await E('S.un.length');await C('[data-rep=b23]');await s('repeat');ok('beans repeat from the grip',await E(f'S.un.length=={un}+1'));await C('.say button')
        await C('[data-tg="-1"] >> visible=true');await s('timeline-ffn');ok('beds 10 and 11, with their key',await E("$$('.tpl').some(e=>/beds 10 and 11/.test(e.textContent))"));await C('[data-tg="1"] >> visible=true');await C('.tb[data-tb=b18]');await s('timeline-bed');await g.keyboard.press('Escape');await W(500)
        await nav('Nursery');await s('nursery');await chk('nursery');await C('[data-ng="0"]');await s('leaves');await chk('leaves');await C('.sh [data-act=close]' if not ph else '.cls');await C('[data-act=sown]',1000);await s('sown');ok('kale is sown',await E('S.done.kale==1'))
        await nav('Crops');await s('crops');await chk('crops');await C('[data-act=keep]');ok('38 to confirm',await E('YES.size==9'));await C('.sgn [data-crop], .sgnp ~ .two [data-crop]');await C('[data-pr="1"]',500);await s('price');await chk('price');await C('[data-act=keep1]');await C('[data-act=croplist]');await s('list');await chk('crop list');await C('.cls' if ph else '.sh [data-act=close]')
        await nav('Today');await s('today2');un=await E('S.un.length')
        for i in range(30):
          if not await E('S.un.length'):break
          if ph:await E('ACT.undo()');await W(420)
          else:await C('.bar [data-act=undo]',420)
        ok(f'undo takes all {un} steps back',await E("TOTAL.v==102821&&YES.size==8&&!Object.keys(S.done).length&&!S.doors&&!S.wet&&!S.vent&&S.picked==40&&!Object.keys(S.pack).length&&!Object.keys(S.sent).length&&!plantsAt('b23',188).length&&isOpen('b23',188)&&plantsAt('b21',188)[0].v=='Mocha'&&G[3][2].length==1&&TOT[20]==4448"));await W();await s('undone')
        if ph:ok('and all 8 jobs stand on the list again',await E("$$('.lst [data-w]').filter(e=>e.offsetHeight>30&&getComputedStyle(e).visibility=='visible').length==8"))
        r=await g.evaluate(DR,'.r[data-job=let]' if ph else '.tg[data-job=let]');ok(f'{"phone" if ph else "laptop"} drawer {r[0]} ms, longest frame {r[1]}',r[0]<400);await W();await g.keyboard.press('Escape');await W()
        k=".nav" if ph else ".bar";over=tot=0
        for x in (('Map','Houses','Harvest','More','Today') if ph else ('Map','Timeline','Nursery','Houses & fields','Harvest','Crops','Today','Crops','Map','Today')):
          f=await g.evaluate(FR,f'{k} [data-nav="{x}"]');v=[round(z,1) for z in f if z>17];over+=len(v);tot+=len(f);print('     ',x,'frames',len(f),'over 16.7 ms:',v);await W(600)
        print(f'      {L} frames over 16.7 ms while turning pages: {over} of {tot}')
        if not ph:await nav('Map');await C('[data-act=play]',3500);await s('play');ok('the season plays',await E('S.D>200&&S.play==1'));await C('[data-act=play]',600)
      except Exception as e:ok('walk stopped: '+str(e)[:300],False);await s('stopped')
      ok(f'no script errors {g.er}',not g.er);await g.context.close()
    if 'phone' not in sys.argv:await walk(0)
    if 'laptop' not in sys.argv:await walk(1)
    await b.close();print('failed',bad)
asyncio.run(go())
