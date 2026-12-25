import asyncio,sys
from playwright.async_api import async_playwright
P='file:///home/claude/little-river-planner/docs/design/map-look/round-8/The%20Map%20-%20press%20it.html';T='/tmp/bk/m/'
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync'])
    for k,h in (('light',''),('deep','#g=green'),('pill','#r=.5,ph=rd')):
        g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',k,e));await g.goto(P+h);await g.wait_for_function('window.warm',timeout=90000);await g.add_style_tag(content='.sw{display:none!important}');await g.wait_for_timeout(1500);E=g.evaluate
        pic=lambda n:g.screenshot(path=T+k+'-'+n+'.png')
        async def to(i):
            z=await E("i=>{const q=LAP.V.snapOf(BY[i]),m=LAP.V.host.getBoundingClientRect();return[m.x+q[0]+q[2]/2,m.y+q[1]+q[3]/2]}",i);await g.mouse.move(*z);await g.wait_for_timeout(1200)
        await pic('farm')
        if k=='pill':
            await E('LAP.garden(2)');await g.wait_for_timeout(2400);await pic('open');await g.close();continue
        await to('b21');await pic('point');d=await E("GB[11].find(b=>plantsAt(b.id,188).some(p=>p.c=='Dahlia')).id");await to(d);await pic('dahlia');await g.mouse.move(20,300);await g.wait_for_timeout(500)
        for n,gg in (('open',1),('south',2),('level',11),('house',5),('crates',18),('towers',17)):
            try:
                await E('g=>LAP.garden(g)',gg);await g.wait_for_timeout(2600);await pic(n);await E('ACT.esc()');await g.wait_for_timeout(1500)
            except Exception as e:print(k,n,str(e)[:200])
        for a in ('r','s','u'):
            await E("a=>LAP.setAsk(a)",a);await g.wait_for_timeout(1700);await pic('ask-'+a)
        await E("LAP.setAsk('v')");await g.wait_for_timeout(1200)
        for n,js in (('week','LAP.wk()'),('ground','LAP.og()')):
            try:await E(js);await g.wait_for_timeout(1700);await pic(n);await E('ACT.esc()');await g.wait_for_timeout(1500)
            except Exception as e:print(k,n,str(e)[:200])
        for d in (100,150,281):
            await E('d=>LAP.V.setDay(d)',d);await g.wait_for_timeout(1700);await pic('day%d'%d)
        await g.close()
        g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2);await g.goto(P+h);await g.wait_for_function('window.warm',timeout=90000);await g.wait_for_timeout(1500);await g.screenshot(path=T+k+'-ph.png')
        try:await g.evaluate("PHO.garden(5)");await g.wait_for_timeout(1500);await g.screenshot(path=T+k+'-ph2.png')
        except Exception as e:print(str(e)[:200])
        await g.close()
    await b.close()
asyncio.run(m())
