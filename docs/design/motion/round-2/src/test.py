"""python3 test.py: presses through the page in Chrome, by mouse at 1707 x 842 and by touch on three phone sizes, with movement on and off, then steps single movements frame by frame.
Says what breaks: script errors, a press lost in the middle of a movement, a row that moves under the hand, a jump in place or speed when a movement is turned round, anything animated but transform and opacity, a target or a word too small on the phone."""
import asyncio,sys,os
from playwright.async_api import async_playwright
P='file://'+os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../motion-r2-press-it.html');A=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']
bad=[];good=[0]
def ok(c,t):
    good[0]+=bool(c)
    if not c:bad.append(t);print('FAIL',t)
WATCH='''()=>{window.props=new Set();const o=Element.prototype.animate;Element.prototype.animate=function(k,t){(Array.isArray(k)?k:[k]).forEach(f=>Object.keys(f).forEach(p=>!['offset','easing','composite'].includes(p)&&props.add(p)));return o.call(this,k,t)}}'''
FINE={'transform','opacity','strokeDashoffset','strokeDasharray','clipPath'}
async def lap(b,rm):
    c=await b.new_context(viewport={'width':1707,'height':918},reduced_motion='reduce' if rm else 'no-preference');g=await c.new_page();err=[];req=[];N='laptop, still: ' if rm else 'laptop: '
    g.on('pageerror',lambda e:err.append(str(e)));g.on('request',lambda r:r.url.startswith('http') and req.append(r.url));await g.goto(P);await g.wait_for_function('window.warm');await g.wait_for_timeout(500);await g.evaluate("document.querySelector('.strip')&&0");await g.evaluate(WATCH);W=g.wait_for_timeout;S=lambda:g.evaluate('st()');E=g.evaluate
    async def at(q):return await E("q=>{const r0=[...document.querySelectorAll('#lap '+q)].filter(e=>e.offsetParent&&!e.closest('.gone,.old')).pop();if(!r0)throw Error('no '+q);const r=r0.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]}",q)
    async def K(q):
        x,y=await at(q);await g.mouse.move(x,y);await g.mouse.down();await W(25);await g.mouse.up()
    txt=lambda q:E("q=>[...document.querySelectorAll('#lap '+q)].filter(e=>e.offsetParent).map(e=>e.innerText).join(' ')",q)
    rows=lambda:E("[...document.querySelectorAll('#lap .lyr:not(.old) .jo:not(.gone)')].filter(e=>e.offsetParent).length")
    await E('goL("tasks");ACT.lset("0")');await W(800);n0=await rows();y0=await at('.jo[data-id=a4]');await K('.jo[data-id=a1] .rg');await W(150);await K('.jo[data-id=a2] .rg');await W(500);y1=await at('.jo[data-id=a4]');ok(y0==y1,N+'a row moved while he was still ticking')
    await W(1500);ok(await rows()==n0-2,N+'two rows fold');ok((await at('.jo[data-id=a4]'))[1]<y1[1]-90,N+'the list closes up');await K('.toast .k');await W(900);ok(await rows()==n0-1,N+'Undo')
    await K('.jo[data-id=a3] .rg');await W(1050);await K('.jo[data-id=a5] .rg');await W(100);ok(await E("WEEK[0].flatMap(x=>x[1]).find(j=>j.id=='a5').done"),N+'a press during the fold is taken by the row under the pointer');await W(1600)
    for p in ['map','time','fore','tasks','map']:await K(f'.tabk[data-a="lgo:{p}"]');await W(70)
    ok((await S())['lpage']=='map',N+'pages pressed quickly');await W(900)
    F=lambda x:E('(()=>{const F=MAP().F;return '+x+'})()')
    r=await E("(()=>{const r=document.querySelector('#lap .fld').getBoundingClientRect();return[r.x,r.y,r.width/1683]})()");pt=lambda q:F(f"[{r[0]}+({q}[0]+{q}[2]/2)*{r[2]},{r[1]}+({q}[1]+{q}[3]/2)*{r[2]}]")
    async def B(b):
        x,y=await pt(f"F.rectOf(BYB('{b}'))");await g.mouse.move(x,y);await g.mouse.down();await W(20);await g.mouse.up()
    await K('[data-a=fitf]');await W(1300);x,y=await pt("F.rectOf(BYB('b21'))");await g.mouse.move(x,y);g0=await F(f"F.ground(({x}-{r[0]})/{r[2]},({y}-{r[1]})/{r[2]})")
    for _ in range(9):await g.mouse.wheel(0,-100);await W(40)
    await W(900);g1=await F(f"F.ground(({x}-{r[0]})/{r[2]},({y}-{r[1]})/{r[2]})");ok(abs(g0[0]-g1[0])+abs(g0[1]-g1[1])<1,N+f'the ground under the pointer stays: {g0} {g1}');ok(await F('F.s')>4,N+'the wheel closes in')
    c0=await F('F.cam.x');await g.mouse.down();await g.mouse.move(x-60,y,steps=5);c1=await F('F.cam.x');s1=await F('F.s');ok(abs((c1-c0)*s1*r[2]-60)<9,N+f'the land follows the hand: {(c1-c0)*s1:.0f} for 60');await g.mouse.move(x-160,y,steps=4);await g.mouse.up();c2=await F('F.cam.x');await W(700);ok(rm or await F('F.cam.x')>c2,N+'let go, it glides on')
    for _ in range(5):await K('[data-a="gturn:1"]');await W(60)
    ok((await S())['GL']==7 or (await S())['GL'] in (0,8,10),N+'five quick arrows, garden '+str((await S())['GL']));await K('[data-a=fitf]');await W(100);await E('garden(2)');await W(1300)
    await K('[data-a="row:b21"]');await W(150);await K('[data-a="row:b22"]');await W(900);ok((await S())['CARDS']==1,N+'one bed card');ok('South 5' in await txt('.lcd'),N+'the card of the second bed');await K('[data-a=mclose]');await W(800);await B('b21');await W(900);ok('Mocha' in await txt('.lcd'),N+'a bed pressed on the map');ok('$387' in await txt('.lcd'),N+'its money')
    await K('[data-a="move:b21"]');await W(1000);await B('b24');await W(150);await B('b27');await W(120);await B('b24');await W(900);t=await txt('.gft');ok('Darkstar to bed 4' in t,N+'changes his mind in the middle of a move: '+t[:80]);await K('[data-a=mvyes]');await W(1100);ok(await E("BYB&&WEEK&&true"),'');await K('[data-a="row:b24"]');await W(800);t=await txt('.lcd');ok('Mocha' in t and '$387' in t,N+'the money goes with the crop: '+t[:60]);await K('.toast .k');await W(1900);ok(await F('F.mvs.length')==0,N+'nothing left lifted');await E('ACT.mclose()');await W(500)
    await K('[data-a=og]');await W(120);await K('[data-a=og]');await W(100);await K('[data-a=og]');await W(900);ok((await S())['MK']=='og',N+'open ground pressed quickly');await K('.gft [data-a=og]');await W(900)
    n=len(await E("FARM2.PLA.map(p=>p.b)")) if await E("typeof FARM2!='undefined'") else 0
    await K('[data-a=libo]');await W(700);await K('[data-a=crop]');await W(1100);await K('[data-a="row:b23"]');await W(150);await K('[data-a="row:b27"]');await W(900);ok('Bed 10' in await txt('.gft'),N+'laid in, then in another bed');await K('[data-a=plant]');await W(1100);await K('[data-a="row:b27"]');await W(700);ok('Evening Star' in await txt('.lcd'),N+'planted');await K('.toast .k');await W(900);await E('ACT.mclose()');await W(500)
    await K('[data-a=play]');await W(1500);d1=await F('F.D');await K('[data-a=play]');await W(500);ok(await F('!F.play'),N+'pause');cx,cy=await at('.cur2');await g.mouse.move(cx,cy);await g.mouse.down();await g.mouse.move(cx+100,cy,steps=6);d2=await F('F.day.q.v.k');await g.mouse.up();ok(abs(d2-(182+100/470/r[2]*364))<4,N+f'the season follows the hand: {d2:.0f}');await W(700);await E('MAP().F.setDay(188)');await W(700)
    ok(await E("document.querySelectorAll('#lap .spot').length")<2,N+'no marks left')
    await K('.tabk[data-a="lgo:time"]');await W(900)
    for u in ['Weeks','Days','Months','Weeks','Months']:await K(f'[data-a="tu:{u}"]');await W(140)
    await W(1000);ok((await S())['TU']=='Months',N+'Days, Weeks, Months quickly')
    await K('.tabk[data-a="lgo:fore"]');await W(700);await K('[data-a=gap]');await W(80);await E("ACT.opt('1');ACT.opt('0')");await W(700);await K('[data-a=plan]');await W(150)
    for d in ['1','1','1','-1']:await K(f'[data-a="sn:{d}"]');await W(60)
    await W(900);s=await S();ok(s['SU']['n']==3 and s['lpage']=='succ',N+f'beds changed quickly {s["SU"]}');await K('[data-a=sadd]');await W(1000);ok((await S())['ADD']==3,N+'added');await K('.toast .k');await W(600);ok(not (await S())['ADD'],N+'taken back')
    await K('.tabk[data-a="lgo:tasks"]');await W(700);await E("ACT.lset('3')");await W(800);await K('.jo[data-id=don] .bd1');await W(200);await K('[data-a="po:127"]');await W(60);await K('[data-a="po:105"]');await W(700);await K('[data-a=poYes]');await W(1100);ok((await S())['donOff']==1,N+'put off a day');await K('.toast .k');await W(900);ok(not (await S())['donOff'],N+'put back')
    ok(await E("document.querySelectorAll('#lap .flying,#lap .gone,#lap .old').length")==0,N+'nothing left behind');pr=await E('[...props]');ok(set(pr)<=FINE and (not rm or not pr),N+f'moved: {pr}');ok(not err,N+f'errors {err[:3]}');ok(not req,N+f'asked outside {req[:3]}');await c.close()
SMALL='''()=>{const o=[];const S=document.querySelector('#pho'),vis=e=>e.offsetParent&&!e.closest('.old,.gone,.rcp')&&(()=>{const r=e.getBoundingClientRect();return r.width&&r.bottom>90&&r.top<innerHeight&&r.right>0&&r.left<innerWidth})();S.querySelectorAll('[data-a],.k').forEach(e=>{if(!vis(e)||e.matches('.scrim'))return;const r=e.getBoundingClientRect();if(r.height<47.5||r.width<47.5)o.push((e.dataset.a||e.textContent)+' '+Math.round(r.width)+'x'+Math.round(r.height))});S.querySelectorAll('*').forEach(e=>{if(e.children.length||!e.textContent.trim()||e.closest('svg')||!vis(e))return;const r=e.getBoundingClientRect();if(parseFloat(getComputedStyle(e).fontSize)<12.9)o.push('small word '+e.textContent);if(r.right>innerWidth+1||r.left<-1)o.push('off the side '+e.textContent.slice(0,30))});return[...new Set(o)]}'''
async def pho(b,w,h,rm=False):
    c=await b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,device_scale_factor=2,reduced_motion='reduce' if rm else 'no-preference');g=await c.new_page();err=[];g.on('pageerror',lambda e:err.append(str(e)));await g.goto(P);await g.wait_for_function('window.ready');await g.wait_for_timeout(900);await g.evaluate(WATCH);W=g.wait_for_timeout;S=lambda:g.evaluate('st()');E=g.evaluate;N=f'phone {w}x{h}{", still" if rm else ""}: '
    async def T(q):
        r=await E("q=>{const e=[...document.querySelectorAll('#pho '+q)].filter(e=>e.offsetParent&&!e.closest('.gone,.old')).pop();if(!e)throw Error('no '+q);let r=e.getBoundingClientRect();if(r.bottom>innerHeight-90&&e.closest('.sc')&&!e.closest('.wv')){e.scrollIntoView({block:'center'});r=e.getBoundingClientRect()}return[r.x+r.width/2,r.y+r.height/2]}",q);await g.touchscreen.tap(*r)
    async def size(n):
        x=await E(SMALL);ok(not x,N+n+': '+'; '.join(x[:6]))
    rows=lambda:E("document.querySelectorAll('#pls .lyr:not(.old) .jo:not(.gone)').length+(document.querySelector('#pls .lyr')?0:document.querySelectorAll('#pls .jo:not(.gone)').length)")
    await W(900);await size('Map first');await T('.nb [data-a="ptab:today"]');await W(900);await size('Today');n0=await rows();await T('.jo[data-id=a1] .rg');await W(200);await T('.jo[data-id=a2] .rg');await W(1900);ok(await rows()==n0-2,N+'two rows fold');await size('Undo bar');await T('.toast .k');await W(900);ok(await rows()==n0-1,N+'Undo')
    await E("document.querySelector('#psc').scrollTop=260");await W(250);await size('slim dates')
    for i in (4,2,4):await T(f'#pds>button:nth-of-type({i})');await W(70)
    await W(800);m=await E("(()=>{const a=document.querySelector('#pds .mw').getBoundingClientRect(),b=document.querySelectorAll('#pds>button')[3].getBoundingClientRect();return[a.x-b.x,a.height-b.height]})()");ok(max(map(abs,m))<1.6,N+f'marker off by {m}')
    await T('.jo[data-id=don] .bd1');await W(900);await size('putting off');await T('[data-a="po:127"]');await W(80);await T('[data-a="po:105"]');await W(600);await T('[data-a=poYes]');await W(1200);s=await S();ok(s['donOff']==1 and not s['CARDS'],N+'put off');await T('.toast .k');await W(900)
    # the card pulled down by its head
    await T('.jo[data-id=don] .bd1');await W(900);y=await E("document.querySelector('#pho .wv .hh').getBoundingClientRect().y+20");cd=await c.new_cdp_session(g);tp=lambda t,y:cd.send('Input.dispatchTouchEvent',{'type':t,'touchPoints':[] if t=='touchEnd' else [{'x':w/2,'y':y}]})
    await tp('touchStart',y);
    for i in range(1,11):await tp('touchMove',y+i*12);await W(16)
    if '--see' in sys.argv:await g.screenshot(path='/tmp/mo/see.png')
    d=await E("document.querySelector('#pho .wv .hh').getBoundingClientRect().y+20")-y;ok(abs(d-120)<8,N+f'the card follows the finger: 120 px gave {d:.0f}');await tp('touchEnd',y+120);await W(1100);ok(not (await S())['CARDS'],N+'let go at speed, it closes')
    for p in ['map','houses','harvest','more','map']:await T(f'.nb [data-a="ptab:{p}"]');await W(80)
    await W(900);ok((await S())['ptab']=='map' and await E("[...document.querySelectorAll('#pho .pg')].filter(p=>!p.hidden).length")==1,N+'pages quickly');await size('Map');await T('[data-a="pturn:1"]');await W(120);await T('[data-a="pturn:1"]');await W(80);await T('[data-a="pturn:-1"]');await W(900);gd=(await S())['GDN'];ok(gd==2,N+f'gardens quickly {gd}');await T('[data-a="bed:b21"]');await W(900);await size('bed card');await g.touchscreen.tap(w/2,110);await W(800);ok(not (await S())['CARDS'],N+'a press outside closes');await T('[data-a=pog]');await W(900);await size('Open ground');await T('[data-a^=pspot]');await W(900);await T('[data-a=pog]');await W(800);await T('[data-a=pseason]');await W(800);await size('Season');await T('[data-a=pplay]');await W(900);await T('[data-a=pplay]');await W(300);await T('.psn [data-a=pseason]');await W(700)
    await T('.nb [data-a="ptab:houses"]');await W(800);await size('House');await T('[data-a="hv:1"]');await T('[data-a="hv:-1"]');await W(500);await T('[data-a=hsend]');await W(4500);await size('House done')
    await T('.nb [data-a="ptab:today"]');await W(700);await T('#pds>button:nth-of-type(1)');await W(700);await g.evaluate("document.querySelector('#psc').scrollTop=0");await W(400);await T('[data-a=scout]');await W(3000);await size('Scout');await g.wait_for_selector('#pho [data-a=scYes]',timeout=6000) if not await E("!!document.querySelector('#pho [data-a=scYes]')") else 0;await T('[data-a=scYes]');await W(150);await T('[data-a=scNo]');await W(500);await T('[data-a=scoutOff]');await W(700);ok(not (await S())['SC'],N+'Scout stops')
    ok(await E("document.querySelectorAll('#pho .flying,#pho .gone,#pho .old').length")==0,N+'nothing left behind');pr=await E('[...props]');ok(set(pr)<=FINE and (not rm or not pr),N+f'moved: {pr}');ok(not err,N+f'errors {err[:3]}');await c.close()
async def turn(b):
    # each movement alone, then turned round in its middle: place and speed carry on. Steps of a 60th of a second
    for n,st,pre,a,z,val in [('page','p',"0","goP('map')","goP('today')","document.querySelector('#pho .pg:not([hidden])[data-p=map]')?.getBoundingClientRect().x??390"),
        ('date marker','p',"0","ACT.pset('5')","ACT.pset('1')","document.querySelector('#pds .mw').getBoundingClientRect().x"),
        ('job card','p',"ACT.pset('3')","ACT.job('don',document.querySelector('#pls .lyr:not(.old) .jo[data-id=don] .bd1'))","ACT.shut()","document.querySelector('#pho .wv')?new DOMMatrix(getComputedStyle(document.querySelector('#pho .wv')).transform).f:null"),
        ('map, closer','l',"goL('map')","garden(2,{near:1})","ACT.fitf()","MAP().F.cam.z*300"),
        ('timeline','l',"goL('time')","ACT.tu('Weeks')","ACT.tu('Months')","tlv().lp*300")]:
        g=await b.new_page(viewport={'width':1707 if st=='l' else 390,'height':842});await g.goto(P+'#film');await g.wait_for_function('window.ready');await g.evaluate(f"document.querySelector('#lap').hidden={'false' if st=='l' else 'true'};document.querySelector('#pho').hidden={'false' if st=='p' else 'true'}")
        async def run(turnat,k=70):
            o=[]
            for i in range(k):
                if i==turnat:await g.evaluate('()=>{'+z+'}')
                await g.evaluate('step(1000/60)');v=await g.evaluate(val)
                if v is None:break
                o.append(v)
            return o
        await g.evaluate('()=>{'+pre+'}');await g.evaluate('for(let i=0;i<80;i++)step(20)');await g.evaluate('()=>{'+a+'}');f=await run(-1);D=abs(f[-1]-f[0]) or 1;sp=[y-x for x,y in zip(f,f[1:])];ac=[y-x for x,y in zip(sp,sp[1:])];top=max(map(abs,sp))/D;hard=max(map(abs,ac))/D;over=max((x-f[-1])*(1 if f[-1]>f[0] else -1) for x in f)/D
        ok(top<.09,N0+n+f' fastest {top:.3f} of the way a frame');ok(hard<.025,N0+n+f' speed changes by {hard:.3f}');ok(over<.004,N0+n+f' goes past its end by {over:.3f}')
        await g.evaluate('()=>{'+z+'}');await g.evaluate('for(let i=0;i<80;i++)step(20)');await g.evaluate('()=>{'+a+'}');f=await run(14);sp=[y-x for x,y in zip(f,f[1:])];ac=[y-x for x,y in zip(sp,sp[1:])];h2=max(map(abs,ac))/D;ok(h2<.03,N0+n+f' turned round: speed changes by {h2:.3f}')
        print(f'   {n}: fastest {top*100:.1f}% of the way in a frame, hardest change of speed {hard*100:.1f}%, turned round in the middle {h2*100:.1f}%');await g.close()
N0='steps: '
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A);w=[x for x in sys.argv[1:] if x[0]!='-']
        for k,f in [('lap',lambda:lap(b,False)),('lap',lambda:lap(b,True)),('pho',lambda:pho(b,390,844)),('pho',lambda:pho(b,390,664)),('pho',lambda:pho(b,430,932)),('pho',lambda:pho(b,390,844,True)),('turn',lambda:turn(b))]:
            if w and k not in w:continue
            try:await f()
            except Exception as e:
                bad.append('stopped: '+str(e)[:300]);print('STOPPED',k,str(e)[:400])
                if b.contexts:await b.contexts[-1].pages[0].screenshot(path='/tmp/mo/stop-'+k+'.png')
        await b.close()
    print(good[0],'held,',len(bad),'did not')
asyncio.run(main())
