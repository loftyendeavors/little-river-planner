"""python3 test.py: presses through the page in Chrome, by mouse at 1707 x 842 and by touch at 390 x 844 (and two other phones). Says what breaks: script errors, a press that is not taken in the middle of a movement,
a thing that moves under a finger, a movement of anything but transform and opacity, a target too small on the phone."""
import asyncio,sys,os
from playwright.async_api import async_playwright
P='file://'+os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../motion-1-press-it.html');A=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']
bad=[];good=[0]
def ok(c,t):
    good[0]+=bool(c)
    if not c:bad.append(t);print('FAIL',t)
WATCH='''()=>{window.props=new Set();window.loops=new Set();const o=Element.prototype.animate;Element.prototype.animate=function(k,t){(Array.isArray(k)?k:[k]).forEach(f=>Object.keys(f).forEach(p=>!['offset','easing','composite'].includes(p)&&props.add(p)));if(t.iterations==Infinity)loops.add(this.className);if(t.duration>820&&t.iterations==1)props.add('long '+t.duration);return o.call(this,k,t)}}'''
async def lap(b,rm=False):
    c=await b.new_context(viewport={'width':1707,'height':842},reduced_motion='reduce' if rm else 'no-preference');g=await c.new_page();err=[];req=[]
    g.on('pageerror',lambda e:err.append(str(e)));g.on('request',lambda r:r.url.startswith('http') and req.append(r.url));await g.goto(P);await g.wait_for_function('window.ready');await g.wait_for_timeout(900);await g.evaluate(WATCH);W=g.wait_for_timeout;S=lambda:g.evaluate('st()');K=lambda s:g.locator('#lap '+s).first.click(timeout=3000,force=True);N='rm ' if rm else 'lap '
    async def at(q):return await g.evaluate(f"(()=>{{const r=document.querySelector(`#lap {q}`).getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]}})()")
    # two ticks 150 ms apart; nothing moves until the pointer has been away; both fold; undo brings one back
    y0=await at('.jo[data-id=a3]');await K('.jo[data-id=a1] .rg');await W(150);await K('.jo[data-id=a2] .rg');await W(500);y1=await at('.jo[data-id=a3]');ok(y0==y1,N+'a row moved while he was still ticking');await W(1300);n=await g.locator('#lap .jo').count();ok(n==12,N+f'two rows should have folded, {n} left');y2=await at('.jo[data-id=a3]');ok(y2[1]<y1[1]-90,N+'the list did not close up')
    await K('.toast .k');await W(600);ok(await g.locator('#lap .jo').count()==13,N+'undo');
    # a press in the middle of a fold is taken by the row that is under the pointer
    await K('.jo[data-id=a3] .rg');await W(960);q=await at('.jo[data-id=a5] .rg');await g.mouse.click(*q);await W(100);ok(await g.evaluate("WEEK[0].flatMap(x=>x[1]).filter(j=>j.done).length")>=3,N+'press during the fold was lost')
    # pages, quickly one after another
    for p in ['map','time','fore','tasks','map']:await K(f'.tabk[data-a="lgo:{p}"]');await W(70)
    ok((await S())['lpage']=='map',N+'pages pressed quickly');await W(500)
    # close in, turn back in the middle, close in again, bed, next bed, card
    q=await g.evaluate("(()=>{const r=document.querySelector('#lap .mp').getBoundingClientRect(),k=r.width/1204;return[r.x,r.y,k]})()");xy=lambda x,y,v:(q[0]+(x-v[0])*v[2]*q[2],q[1]+(y-v[1])*v[2]*q[2]);V0=(0,19.5,1.0203);VF=(500.5,47.5,4.35);VP=(495,33,3.3)
    await g.mouse.click(*xy(554,158,V0));await W(150);ok((await S())['ML']=='front',N+'close in');await K('[data-a=fitf]');await W(600);ok((await S())['ML']=='all',N+'turned round');ok(await g.locator('#lap .mp .ly').count()==1,N+'one farm left after turning round');await g.mouse.click(*xy(554,158,V0));await W(700)
    await g.mouse.click(*xy(554.8,158,VF));await W(60);await g.mouse.click(*xy(597.4,158,VF));await W(400);ok('Darkstar' in await g.locator('#lap .lcd').inner_text(),N+'second bed pressed in the middle');await g.mouse.click(*xy(554.8,158,VF));await W(300)
    await K('[data-a="move:b21"]');await W(400);await g.mouse.click(*xy(597.4,158,VF));await W(200);await g.mouse.click(*xy(583.2,158,VF));await W(700);ok('opens' in await g.locator('#lap .lcd').inner_text(),N+'changed his mind in the middle of a trade');await g.mouse.click(*xy(597.4,158,VF));await W(600);await K('[data-a=mvyes]');await W(900);await g.mouse.click(*xy(554.8,158,VF));await W(400);ok('Darkstar' in await g.locator('#lap .lcd').inner_text(),N+'traded');await K('.toast .k');await W(500)
    await K('[data-a=mclose]');await K('[data-a=crop]');await W(700);await g.mouse.click(*xy(583.2,158,VP));await W(800);await g.mouse.click(*xy(640,158,VP));await W(500);await g.mouse.click(*xy(583.2,158,VP));await W(500);await K('[data-a=plant]');await W(900);ok((await S())['ML']=='front' and await g.evaluate("layer('front').e.textContent.includes('Evening Star, ')||layer('front').e.textContent.includes('Carrots, Evening')"),N+'planted');await K('.toast .k');await W(500);await K('[data-a=openg]');await W(600);await K('[data-a=mdone]');await W(500)
    # timeline: the day held stays put
    await K('.tabk[data-a="lgo:time"]');await W(500);d=await g.evaluate("document.querySelector('.axz .td').getBoundingClientRect().x");
    for u in ['Weeks','Days','Months','Weeks']:
        await K(f'[data-a="tu:{u}"]');await W(120);
        if not rm:m=await g.evaluate("document.querySelector('.barz .nwl').getBoundingClientRect().x");ok(abs(m-d-10)<16,N+f'today moved while going to {u}: {m-d:.0f}')
        await W(420)
    await g.evaluate("document.querySelector('.tls').scrollLeft=0");await K('[data-a="tu:Months"]');await W(600)
    p=await at('.barz [data-p^="Radish|Donato"]');await g.mouse.click(*p);await W(400);x0=await at('.hot4');await K('[data-a=tlput]');await W(700);x1=await at('.hot4');ok(x1[0]>x0[0]+15,N+'bar put off');await K('[data-a=tlput]');await W(500)
    # forecast, successions, back
    await K('.tabk[data-a="lgo:fore"]');await W(400);await K('[data-a=gap]');await W(80);await K('[data-a="opt:1"]');await K('[data-a="opt:0"]');await W(300);await K('[data-a=plan]');await W(120);await K('[data-a="sn:1"]');await K('[data-a="sn:1"]');await K('[data-a="sn:1"]');await K('[data-a="sn:-1"]');await W(800);s=await S();ok(s['SU']['n']==3 and s['lpage']=='succ',N+'beds changed quickly');ok(await g.locator('#lap .flying').count()==0,N+'nothing left flying');await K('[data-a=sadd]');await W(900);ok((await S())['ADD']==3 and await g.locator('#lap .gh4.in').count()>=9,N+'added');await K('.toast .k');await W(300)
    # putting off beside the list
    await K('.tabk[data-a="lgo:tasks"]');await K('[data-a="lset:3"]');await W(400);await K('.jo[data-id=don] .bd1');await W(200);await K('[data-a="po:127"]');await W(60);await K('[data-a="po:105"]');await W(600);await K('[data-a=poYes]');await W(700);ok(await g.evaluate("document.querySelectorAll('.ldd button')[4].innerText.includes('1 job')"),N+'Friday has the job');await K('.toast .k');await W(500)
    pr=await g.evaluate('[...props]');lo=await g.evaluate('[...loops]');ok(set(pr)<={'transform','opacity','strokeDashoffset','strokeDasharray'},N+f'moved something else: {pr}');ok(not lo or rm==False and all('glow' in x or x=='fi' for x in lo),N+f'loops {lo}')
    if rm:ok(pr==[],N+f'moved with movement off: {pr}')
    ok(not err,N+f'errors {err[:3]}');ok(not req,N+f'asked outside {req[:3]}');await c.close()
SMALL='''()=>{const o=[];document.querySelectorAll('#pho [data-a],#pho .k').forEach(e=>{if(!e.offsetParent||e.matches('.scrim')||e.closest('.pg[hidden]'))return;const r=e.getBoundingClientRect();if(r.bottom<80||r.top>innerHeight||!r.width)return;if(r.height<47.5||r.width<47.5)o.push((e.dataset.a||e.textContent)+' '+Math.round(r.width)+'x'+Math.round(r.height))});document.querySelectorAll('#pho *').forEach(e=>{if(e.children.length||!e.textContent.trim()||!e.offsetParent||e.closest('svg'))return;const r=e.getBoundingClientRect();if(parseFloat(getComputedStyle(e).fontSize)<13)o.push('small word '+e.textContent);if(r.width&&(r.right>innerWidth+1||r.left<-1)&&getComputedStyle(e).position!='absolute')o.push('off the side '+e.textContent.slice(0,30));if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'&&e.clientWidth)o.push('cut '+e.textContent.slice(0,30))});return[...new Set(o)]}'''
async def pho(b,w,h,rm=False):
    c=await b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,reduced_motion='reduce' if rm else 'no-preference');g=await c.new_page();err=[];g.on('pageerror',lambda e:err.append(str(e)));await g.goto(P);await g.wait_for_function('window.ready');await g.wait_for_timeout(500);await g.evaluate(WATCH);W=g.wait_for_timeout;S=lambda:g.evaluate('st()');N=f'pho {w}x{h}{" rm" if rm else ""} '
    async def T(s):
        e=g.locator('#pho '+s).first;await e.scroll_into_view_if_needed(timeout=2000);r=await e.bounding_box();await g.touchscreen.tap(r['x']+r['width']/2,r['y']+min(r['height']/2,30))
    async def size(n):
        for x in await g.evaluate(SMALL):ok(False,N+n+': '+x)
    await size('today');await T('.jo[data-id=a1] .rg');await W(200);await T('.jo[data-id=a2] .rg');await W(1500);ok(await g.locator('#pls .jo').count()==12,N+'folded');await size('toast');await T('.toast .k');await W(500);ok(await g.locator('#pls .jo').count()==13,N+'undo')
    await g.evaluate("document.querySelector('#psc').scrollTop=260");await W(200);await size('slim');await T('.ds button:nth-of-type(4)');await W(60);await T('.ds button:nth-of-type(3)');await W(60);await T('.ds button:nth-of-type(4)');await W(400)
    # the marker stands on the date pressed last
    m=await g.evaluate("(()=>{const a=document.querySelector('.ds .mk1').getBoundingClientRect(),b=document.querySelectorAll('.ds button')[3].getBoundingClientRect();return Math.abs(a.x-b.x)})()");ok(m<1.5,N+f'marker off by {m}')
    await T('.jo[data-id=don] .bd1');await W(500);await size('putting off');await T('[data-a="po:127"]');await W(80);await T('[data-a="po:105"]');await W(500);await T('[data-a=poYes]');await W(900);ok((await S())['donOff']==1 and not (await S())['SHT'],N+'put off');await T('.toast .k');await W(400)
    for p in ['map','houses','harvest','more','map']:await T(f'.nb [data-a="ptab:{p}"]');await W(80)
    await W(400);ok((await S())['ptab']=='map' and await g.evaluate("[...document.querySelectorAll('.pg')].filter(p=>!p.hidden).length")==1,N+'pages quickly');await size('map');await T('[data-a="gdn:2"]');await W(400);await size('garden');await T('[data-b=b21]');await W(120);await size('sheet');await g.touchscreen.tap(w/2,100);await W(500);ok(not (await S())['SHT'],N+'pressing outside closes');await T('[data-a=gback]');await W(400)
    await T('.nb [data-a="ptab:houses"]');await W(400);await size('house');a=await g.evaluate("getComputedStyle(document.querySelector('.set')).transform");await T('[data-a="hv:1"]');await T('[data-a="hv:-1"]');await T('[data-a=hsend]');await W(2000);ok(await g.evaluate("getComputedStyle(document.querySelector('.set')).transform")==a,N+'the ring moved before the house answered');await W(1800);ok(await g.evaluate("getComputedStyle(document.querySelector('.set')).transform")!=a,N+'the ring did not move');await size('house done')
    await T('.nb [data-a="ptab:today"]');await W(400);await T('.ds button:nth-of-type(1)');await g.evaluate("document.querySelector('#psc').scrollTop=0");await W(300);await T('[data-a=scout]');await W(2300);await size('Scout');ok(await g.evaluate("document.querySelector('.scb').classList.contains('listen')"),N+'listening');await T('[data-a=scYes]');await W(100);await T('[data-a=scNo]');await W(300);await T('[data-a=scoutOff]');await W(400);ok(not (await S())['SC'],N+'Scout stops')
    pr=await g.evaluate('[...props]');ok(set(pr)<={'transform','opacity','strokeDashoffset','strokeDasharray'},N+f'moved something else: {pr}')
    if rm:ok(pr==[],N+f'moved with movement off {pr}')
    ok(not err,N+f'errors {err[:3]}');await c.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A)
        for f in [lap(b),lap(b,True),pho(b,390,844),pho(b,390,664),pho(b,430,932),pho(b,390,844,True)]:
            try:await f
            except Exception as e:bad.append('stopped: '+str(e)[:300]);print('STOPPED',str(e)[:300])
        await b.close()
    print(good[0],'held,',len(bad),'did not')
asyncio.run(main())
