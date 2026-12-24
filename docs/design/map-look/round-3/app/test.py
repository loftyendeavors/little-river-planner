"""python3 test.py: presses through the page with a mouse (1707 x 886 and 1440 x 800) and a finger (390 x 844), movement on and off, and without the worker. Says what breaks: script errors, a press lost, a crop in the wrong bed, a word under 13 px, a target too small on the phone, anything fetched from outside."""
import asyncio,os
from playwright.async_api import async_playwright
P='file://'+os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../map-r3-4-press-it.html');bad=[];good=[0]
def ok(c,t):
    good[0]+=bool(c)
    if not c:bad.append(t);print('FAIL',t,flush=True)
async def mk(b,**k):
    c=await b.new_context(**k);g=await c.new_page();g.err=[];g.req=[];g.on('pageerror',lambda e:g.err.append(str(e)[:200]));g.on('request',lambda r:r.url.startswith('http') and g.req.append(r.url));return c,g
async def lap(b,w,h,rm,nowork=False):
    N=f'laptop {w}{" still" if rm else ""}{" no worker" if nowork else ""}: ';c,g=await mk(b,viewport={'width':w,'height':h},reduced_motion='reduce' if rm else 'no-preference')
    if nowork:await g.add_init_script('delete window.OffscreenCanvas;window.Worker=function(){throw Error("none")}')
    await g.goto(P);await g.wait_for_function('window.warm',timeout=90000);await g.wait_for_timeout(500);E=g.evaluate;W=g.wait_for_timeout
    async def K(q):
        r=await E("q=>{const e=[...document.querySelectorAll('#lap '+q)].filter(e=>e.offsetParent&&!e.closest('.old')&&getComputedStyle(e).visibility!='hidden').pop();if(!e)return null;const r=e.getBoundingClientRect();return[r.x+r.width/2,r.y+Math.min(r.height/2,120)]}",q)
        if not r:return ok(0,N+'not there: '+q)
        await g.mouse.move(*r);await g.mouse.down();await W(20);await g.mouse.up()
    async def G(n):
        r=await E(f"(()=>{{const q=LAP.V.scr(sheetOf({n})),m=document.querySelector('#lap .map').getBoundingClientRect();return[m.x+q[0]+q[2]/2,m.y+q[1]+q[3]/2]}})()");await g.mouse.move(*r);await W(60);await g.mouse.down();await W(20);await g.mouse.up()
    t=lambda q:E("q=>[...document.querySelectorAll('#lap '+q)].filter(e=>e.offsetParent&&!e.closest('.old')).map(e=>e.innerText).join(' ')",q);at=lambda v:E(f"PLA.find(p=>p.v=='{v}'&&p.a<=188&&p.e>=188&&BY[p.b].g==2).b")
    for n in [2,1,7,8,10,0,11,13,12,4,14,15,5,17,6,16,19]:
        await G(n);await W(700 if not rm else 200);ok(await E('LAP.sh&&LAP.sh.g')==n,N+f'garden {n} opens');z=await E("(()=>{const m=document.querySelector('#lap .map').getBoundingClientRect(),r=document.querySelector('.osh').getBoundingClientRect();return[r.left-m.left,m.right-r.right,r.top-m.top,m.bottom-r.bottom]})()");ok(min(z)>=0,N+f'garden {n} stays inside {z}');await E('ACT.esc()');await W(950 if not rm else 150);ok(await E("!LAP.sh&&!document.querySelector('.osh')"),N+f'garden {n} closes')
    await G(2);await W(420);await K('.p2 [data-a="gturn:1"]');await W(90);await K('.p2 [data-a="gturn:-1"]');await W(90);await K('.p2 [data-a="gturn:-1"]');await W(900);ok(await E('LAP.sh.g')==1,N+'quick arrows');ok(await E("document.querySelectorAll('.osh').length")==1,N+'one garden left');await K('.p2 [data-a="gturn:1"]');await W(800)
    await K('.obs [data-k=b21]');await W(120);await K('.obs [data-k=b22]');await W(700);ok('bed 5' in await t('.din'),N+'second bed in the drawer');await K('.obs [data-k=b21]');await W(600);ok('Mocha' in await t('.din') and '$387' in await t('.din'),N+'Mocha and its money')
    b0=await at('Mocha');await K('.din [data-a^=move]');await W(800);ok('Move Mocha' in await t('.act'),N+'move starts');await K('.obs [data-k=b24]');await W(130);await K('.obs [data-k=b27]');await W(130);await K('.obs [data-k=b24]');await W(800);ok('bed 7' in await t('.act') and 'Trade' in await t('.act'),N+'changes his mind: '+await t('.act'))
    await K('.act [data-a=mvyes]');await W(900);ok(await E("PLA.find(p=>p.b=='b24'&&p.v=='Mocha')&&PLA.find(p=>p.b=='b21'&&p.v=='Darkstar')&&1")==1,N+'traded');await K('.toast [data-a=undo]');await W(900);ok(await E("PLA.find(p=>p.b=='b21'&&p.v=='Mocha')&&PLA.find(p=>p.b=='b24'&&p.v=='Darkstar')&&1")==1,N+'undone');ok(await E("document.querySelectorAll('.lif').length")==0,N+'nothing left lifted')
    await E("LAP.move('b21')");await W(500);await K('.act [data-a=mvno]');await W(900);ok(await E("!LAP.mode&&PLA.find(p=>p.b=='b21'&&p.v=='Mocha')&&1")==1,N+'cancel')
    await K('.ohd [data-a=crops]');await W(600);ok('Which' in await t('.din') or 'Plant a crop' in await t('.din'),N+'crops drawer');await K('.din [data-a="crop:Carrots"]');await W(1500);ok('10 have room' in await t('.act'),N+'carrots: '+await t('.act'))
    for i in ['b23','b27','b12']:
        r=await E(f"(()=>{{const q=LAP.V.rectOf(BY['{i}']),m=document.querySelector('#lap .map').getBoundingClientRect();return[m.x+q[0]+q[2]/2,m.y+q[1]+q[3]/2]}})()");await g.mouse.click(*r);await W(160)
    await W(400);ok('Front Field North 10' in await t('.act'),N+'laid in: '+await t('.act'));n=await E("PLA.filter(p=>p.v=='Evening Star'&&p.a==188).length");ok(n==1,N+f'one planting laid in, {n}');await K('.act [data-a=plant]');await W(700);await K('.toast [data-a=undo]');await W(500);ok(await E("PLA.filter(p=>p.v=='Evening Star'&&p.a==188).length")==0,N+'planting undone')
    await K('[data-a=fitf]');await W(1200);await K('.p1 [data-a=og]');await W(900);ok('19 beds' in await t('.act'),N+'open ground');await G(10);await W(800);ok(await E('LAP.sh&&LAP.sh.g')==10,N+'opens a garden inside open ground');await K('.act [data-a=og]');await W(1200);ok(await E('!LAP.mode&&!LAP.sh'),N+'open ground closes')
    s0=await E('LAP.V.s');m=await E("(()=>{const m=document.querySelector('#lap .map').getBoundingClientRect();return[m.x,m.y]})()");x,y=m[0]+700,m[1]+330;await g.mouse.move(x,y);g0=await E(f'LAP.V.at(700,330)')
    for _ in range(8):await g.mouse.wheel(0,-100);await W(30)
    await W(1400);g1=await E(f'LAP.V.at(700,330)');ok(await E('LAP.V.s')>s0*2,N+'the wheel closes in');ok(abs(g0[0]-g1[0])+abs(g0[1]-g1[1])<1.2,N+f'ground under the pointer stays {g0} {g1}');c0=await E('LAP.V.cam.x');await g.mouse.down();await g.mouse.move(x-120,y,steps=6);await g.mouse.up();await W(900);ok(await E('LAP.V.cam.x')>c0,N+'pull and glide');ok(await E("LAP.V.gds.querySelectorAll('canvas').length")<60,N+'pictures are let go');await K('[data-a=fitf]');await W(1300)
    await K('[data-a=play]');await W(1800);d=await E('LAP.d');await K('[data-a=play]');await W(500);ok((d!=188) and await E('!LAP.V.playing'),N+f'season runs and stops {d}');r=await E("(()=>{const r=document.querySelector('#lap .cur').getBoundingClientRect();return[r.x,r.y+15,r.width]})()");await g.mouse.move(r[0]+40,r[1]);await g.mouse.down();await g.mouse.move(r[0]+r[2]*188.4/364,r[1],steps=5);await g.mouse.up();await W(600);ok(abs(await E('LAP.d')-188)<2,N+'season follows the hand')
    for k in ['own','farm','straw','meadow','march','sage']:await E(f"ACT.ground('{k}')");await W(60)
    await W(1200);ok(await E("LAP.V.key")=='sage',N+'grounds');ok(await E("LAP.V.lnd.querySelectorAll('canvas').length")<=3,N+'one ground left')
    sm=await E("[...document.querySelectorAll('#lap *')].filter(e=>!e.children.length&&e.textContent.trim()&&e.offsetParent&&!e.closest('svg')&&parseFloat(getComputedStyle(e).fontSize)<13).map(e=>e.textContent).slice(0,5)");ok(not sm,N+f'small words {sm}');ok(not g.err,N+f'errors {g.err[:3]}');ok(not g.req,N+f'fetched {g.req[:3]}');await c.close()
async def pho(b,rm,w=390,h=844):
    N=f'phone {w}{" still" if rm else ""}: ';c,g=await mk(b,viewport={'width':w,'height':h},has_touch=True,is_mobile=True,device_scale_factor=2,reduced_motion='reduce' if rm else 'no-preference');await g.goto(P);await g.wait_for_function('window.warm',timeout=90000);await g.wait_for_timeout(500);E=g.evaluate;W=g.wait_for_timeout
    async def K(q):
        r=await E("q=>{const e=[...document.querySelectorAll('#pho '+q)].filter(e=>e.offsetParent&&!e.closest('.old')&&getComputedStyle(e).visibility!='hidden').pop();if(!e)return null;e.scrollIntoView({block:'nearest'});const r=e.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]}",q)
        if not r:return ok(0,N+'not there: '+q)
        await g.touchscreen.tap(*r)
    t=lambda q:E("q=>[...document.querySelectorAll('#pho '+q)].filter(e=>e.offsetParent&&!e.closest('.old')).map(e=>e.innerText).join(' ')",q)
    small=lambda n:E("()=>[...document.querySelectorAll('#pho [data-a]')].filter(e=>{if(!e.offsetParent||e.closest('.old')||e.matches('.scrim')||getComputedStyle(e).visibility=='hidden')return 0;const r=e.getBoundingClientRect();if(r.bottom<50||r.top>innerHeight-10||r.width==0)return 0;return r.width<47.5||r.height<47.5}).map(e=>e.dataset.a)")
    ok(not await small(1),N+f'too small {await small(1)}');await K('[data-a="gturn:1"]');await W(80);await K('[data-a="gturn:1"]');await W(1000);ok('FF Ext North' not in await t('.tt') and await E('PHO.g')==3,N+'arrows '+await t('.tt'));await E('PHO.garden(2)');await W(1100);await K('[data-k=b21]');await W(800);ok('Mocha' in await t('.sht'),N+'bed sheet');ok(not await small(1),N+f'too small in the sheet {await small(1)}');await K('.sht [data-a^=move]');await W(1200);ok('Move Mocha' in await t('.tt'),N+'move');await K('[data-k=b24]');await W(500);await K('.k3 [data-a=mvyes]');await W(900);ok(await E("PLA.find(p=>p.b=='b24'&&p.v=='Mocha')&&1")==1,N+'traded');await K('.toast [data-a=undo]');await W(900);ok(await E("PLA.find(p=>p.b=='b21'&&p.v=='Mocha')&&1")==1,N+'undone')
    await K('.k3 [data-a=og]');await W(1000);ok('Open ground' in await t('.tt'),N+'open ground');await K('.k3 [data-a=crops]');await W(700);await K('[data-a="crop:Carrots"]');await W(1100);await K('[data-k=b23]');await W(600);await K('.k3 [data-a=plant]');await W(900);ok('Evening Star' in await t('.soil') or await E("PLA.some(p=>p.b=='b23'&&p.v=='Evening Star')"),N+'planted');await K('.toast [data-a=undo]');await W(600);await K('.k3 [data-a=season]');await W(900);ok(await E("(()=>{const r=document.querySelector('.sea').getBoundingClientRect(),n=document.querySelector('.nb').getBoundingClientRect();return Math.abs(r.bottom-n.top)<2})()"),N+'the season sheet stands on the bar');ok(not await small(1),N+f'too small in the season {await small(1)}');await K('.sea [data-a=play]');await W(1500);await K('.sea [data-a=play]');await W(400);ok(await E('PHO.d')!=188,N+'season');await K('.sea [data-a=season]');await W(700)
    ok(await E("document.documentElement.scrollWidth<=innerWidth"),N+'nothing wider than the screen');sm=await E("[...document.querySelectorAll('#pho *')].filter(e=>!e.children.length&&e.textContent.trim()&&e.offsetParent&&!e.closest('svg')&&parseFloat(getComputedStyle(e).fontSize)<13).map(e=>e.textContent).slice(0,5)");ok(not sm,N+f'small words {sm}');ok(not g.err,N+f'errors {g.err[:3]}');await c.close()
async def main():
    import sys
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);w=sys.argv[1:] or ['a','b','c','d']
        for k,f in dict(a=lambda:lap(b,1707,886,False),b=lambda:lap(b,1440,844,True),c=lambda:lap(b,1440,844,False,True),d=lambda:pho(b,False),e=lambda:pho(b,True,360,740)).items():
            if k in w:
                try:await f()
                except Exception as x:ok(0,f'{k} stopped: {str(x)[:300]}')
        await b.close();print('good',good[0],'bad',len(bad))
asyncio.run(main())
