"""python3 app/film.py [test] [part...]: the page at work under a real mouse, one picture of a sixtieth at a time by its own clock, into /tmp/film/<part>; then all of it into /tmp/film/the-map.mp4. Parts: arrive, point, open, keys, gardens, season, phone. test: one still a step. `join` only puts the parts together."""
import asyncio,sys,os,subprocess,shutil,glob
from playwright.async_api import async_playwright
T='/tmp/film';FPS=60;ARG=sys.argv[1:];TEST='test' in ARG;ALL=['arrive','point','open','keys','gardens','season','phone'];PARTS=[a for a in ARG if a in ALL] or ([] if 'join' in ARG else ALL)
A=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync'];HERE=os.path.dirname(os.path.abspath(__file__))
FR="window.fr=async(ms)=>{step(ms);await new Promise(r=>requestAnimationFrame(r));for(let i=0;i<500&&!ST.idle();i++)await new Promise(r=>setTimeout(r,3));await new Promise(r=>requestAnimationFrame(r))}"
v=lambda s,n=0:f"BB(BED.filter(b=>plantsAt(b.id,203).some(p=>LOOK.vOf(p)=='{s}'))[{n}].id)"
key=lambda q:f"KK('{q}')"
# (seconds the hand takes, where to, then: click, or a line of script; seconds to look; how many times slower)
FREE="LAP.V.scr([711,236,0,0]).slice(0,2)";EDGE="LAP.V.scr([261,205,0,0]).slice(0,2)"
S={'arrive':[(0,FREE,'',1.7,1)],
 'point':[(0,FREE,'',.6,1),(.8,"BB('b18')",'',.5,1),(.35,"BB('b20')",'',.35,1),(.3,"BB('b21')",'',1.2,1),(.45,"BB('b24')",'',.9,1),(.5,"BB('b28')",'',.7,1),(.8,"BB(GB[11].find(b=>plantsAt(b.id,188).some(p=>p.c=='Dahlia')).id)",'',1.2,1),(.8,v('Turkish Delight'),'',1.0,1),(.8,FREE,'',.7,1),
  (.5,EDGE,'',.25,1),(.22,"BB('b21')",'',.62,7),(.2,"BB('b24')",'',.60,7),(.3,FREE,'',.6,1.6)],
 'open':[(0,FREE,'',.4,1),(.8,"BB('b7')",'',.5,1),(.05,"BB('b7')",'click',1.5,1),(.6,"BB('b8')",'',.5,1),(.3,"BB('b11')",'',.8,1),(.06,"BB('b11')",'click',1.8,1),(.8,key('.din .k.sq'),'click',.7,1),(.8,key('.head [data-a=fitf]'),'click',1.1,1),
  (.7,"BB('b7')",'',.45,1),(.05,"BB('b7')",'click',.80,7),(0,"BB('b7')",'',.7,1),(.6,key('.head [data-a=fitf]'),'',.2,1),(.03,key('.head [data-a=fitf]'),'click',.62,6),(0,key('.head [data-a=fitf]'),'',.6,1)],
 'keys':[(0,FREE,'',.2,1),(.8,key('.ak'),'click',1.0,1),(.6,key('.askp [data-a="ask:r"]'),'click',2.0,1),(.7,key('.ak'),'click',.6,1),(.6,key('.askp [data-a="ask:v"]'),'click',1.4,1),(.6,key('.og'),'click',1.5,1),(.3,key('.og'),'click',.8,1),(.5,key('.cr'),'click',1.4,1),(.7,key('.din .dhd .k'),'click',.8,1)],
 'gardens':[(0,FREE,'',.2,1),(.7,'GG(5,.4)','click',1.4,1),(.7,key('.head [data-a="gturn:1"]'),'click',1.6,1),(.6,key('.head [data-a=fitf]'),'click',.9,1),(.7,'GG(19,.5)','click',1.5,1),(.7,key('.head [data-a=fitf]'),'click',1.0,1)],
 'season':[(0,'[700,640]','',.1,1),(0,"[0,0]",'SEASON',12,1),(.4,key('.strip [data-a=today]'),'',.5,1)]}
CUR="const c=document.createElement('div');c.innerHTML='<svg width=\"30\" height=\"34\" viewBox=\"0 0 30 34\"><path d=\"M4 2v23l6-5 4 9 4.500-2-4-8.500h8Z\" fill=\"#111\" stroke=\"#fff\" stroke-width=\"2\" stroke-linejoin=\"round\"/></svg>';c.style.cssText='position:fixed;left:-4px;top:-2px;z-index:99;filter:drop-shadow(0 2px 3px #0006);pointer-events:none';document.body.append(c);const w=document.createElement('div');w.style.cssText='position:fixed;left:50%;top:80px;transform:translateX(-50%);z-index:98;height:32px;padding:0 16px;border-radius:99px;background:#1d5fd0;color:#fff;font:600 15px/32px IS;opacity:0';document.body.append(w);window.slow=n=>{w.textContent=n+' times slower';w.style.opacity=n>1.7?1:0};window.P=[860,300];const o=document.querySelector('#lap .map').getBoundingClientRect();window.cu=()=>{c.style.transform=`translate(${o.x+P[0]}px,${o.y+P[1]}px)`};cu()"
async def lap(b,part):
    D=f'{T}/{part}';shutil.rmtree(D,ignore_errors=True);os.makedirs(D);g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',e))
    await g.goto('file:///tmp/map-film.html');await g.add_style_tag(content='.sw{display:none!important}#lap{inset:0!important}');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("dispatchEvent(new Event('resize'))")
    BED=open(HERE+'/hand.py').read().split('BED="',1)[1].split('"\n',1)[0];await g.evaluate("()=>{"+BED+";"+FR+";"+CUR+"}")
    if part=='season':await g.evaluate('LAP.V.setDay(97)')
    n=0;M0=await g.evaluate("(()=>{const m=document.querySelector('#lap .map').getBoundingClientRect();return[m.x,m.y]})()")
    async def shot(k=1,force=False):
        nonlocal n
        await g.evaluate(f'fr({1000/FPS/k})')
        if not TEST or force:await g.screenshot(path=f'{D}/{n:05d}.jpg',type='jpeg',quality=94)
        n+=1
    async def to(q):await g.evaluate(f'P=[{q[0]},{q[1]}];cu()');await g.mouse.move(M0[0]+q[0],M0[1]+q[1])
    for _ in range(0 if part=='arrive' else 70):await g.evaluate('fr(16.667)')
    for mv,wh,do,look,k in S[part]:
        await g.evaluate(f'slow({k if k==int(k) else 1})')
        if do=='SEASON':
            for i in range(int(look*FPS)):
                t=(i+1)/(look*FPS);d=97+(319-97)*t;await g.evaluate(f"LAP.V.setDay({d});(()=>{{const c=document.querySelector('#lap .cur').getBoundingClientRect(),m=document.querySelector('#lap .map').getBoundingClientRect();P=[c.x-m.x+c.width*{d}/364,c.y-m.y+2];cu()}})()");await shot(1,i%120==0)
            continue
        a=await g.evaluate('P');z=await g.evaluate(wh);m=int(mv*FPS*k)
        for i in range(m):t=(i+1)/m;t=t*t*t*(t*(6*t-15)+10);await to([a[0]+(z[0]-a[0])*t,a[1]+(z[1]-a[1])*t]);await shot(k)
        if not m:await to(z)
        if do=='click':
            await g.mouse.down()
            for _ in range(5):await shot(1)
            await g.mouse.up()
        L=int(look*FPS*k)
        for i in range(L):await shot(k,i==L-1)
    print(part,n,'pictures',round(n/FPS,1),'s',flush=True);await g.close()
# the phone: a finger instead of an arrow
G=lambda n,f=.5:f"(()=>{{const q=PHO.V.scr(sheetOf({n}));return[q[0]+q[2]*{f},q[1]+q[3]*.5]}})()"
pk=lambda q:f"(()=>{{const e=[...document.querySelectorAll('{q}')].filter(e=>e.offsetParent&&!e.closest('.old')).pop(),r=e.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]}})()"
# where the finger goes, then: tap, or drawn across from there to here; seconds to look; how many times slower
PS=[('[330,700]','',.7,1),(G(5),'tap',1.5,1),('[60,470]',(330,-270),1.3,1),(pk('.phd [data-a=shutg]'),'tap',1.0,1),(G(2,.3),'tap',.62,5),('[300,420]','',.8,1),(pk('.bds [data-k=b21]'),'tap',1.6,1),(pk('.sht [data-a=mclose]'),'tap',.8,1),(pk('.phd [data-a=shutg]'),'tap',.62,5),('[330,700]','',.4,1),(pk('.k3 [data-a=og]'),'tap',1.4,1),(pk('.pk [data-a=og]'),'tap',1.2,1)]
async def pho(b):
    D=f'{T}/phone';shutil.rmtree(D,ignore_errors=True);os.makedirs(D);g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2.4);g.on('pageerror',lambda e:print('ERR',e));await g.goto('file:///tmp/map-film.html');await g.wait_for_function('window.warm',timeout=90000)
    await g.evaluate("()=>{"+FR+";document.head.append(Object.assign(document.createElement('style'),{textContent:'.sw{display:none!important}'}));const c=document.createElement('div');c.style.cssText='position:fixed;left:-21px;top:-21px;width:42px;height:42px;border-radius:50%;background:#0f1f1755;border:2px solid #fffc;z-index:999;pointer-events:none';document.body.append(c);window.P=[195,560];window.cu=k=>{c.style.transform=`translate(${P[0]}px,${P[1]}px) scale(${k||1})`};cu()}")
    n=0;tag=[]
    async def shot(k=1,force=False):
        nonlocal n
        await g.evaluate(f'fr({1000/FPS/k})')
        if not TEST or force:await g.screenshot(path=f'{D}/{n:05d}.jpg',type='jpeg',quality=94)
        tag.append(k);n+=1
    for _ in range(40):await g.evaluate('fr(16.667)')
    async def go(z,m):
        a=await g.evaluate('P')
        for i in range(m):t=(i+1)/m;t=t*t*(3-2*t);await g.evaluate(f'P=[{a[0]+(z[0]-a[0])*t},{a[1]+(z[1]-a[1])*t}];cu()');await shot()
    for wh,do,look,k in PS:
        z=await g.evaluate(wh)
        if isinstance(do,tuple):
            x0,dx=do;await go([x0,z[1]],24);await g.mouse.move(x0,z[1]);await g.mouse.down()
            for i in range(1,17):x=x0+dx*(i/16)**1.4;await g.mouse.move(x,z[1]);await g.evaluate(f'P=[{x},{z[1]}];cu(.8)');await shot()
            await g.mouse.up()
        else:
            await go(z,30 if do else 20)
            if do:
                await g.mouse.move(*z);await g.mouse.down()
                for q in(.92,.84,.78,.76,.76,.76):await g.evaluate(f'cu({q})');await shot()
                await g.mouse.up()
        L=int(look*FPS*k)
        for i in range(L):
            if i==3:await g.evaluate('cu(1)')
            await shot(k,i==L-1)
    cut=[i for i in range(1,n) if tag[i]!=tag[i-1]];open(f'{T}/slow.txt','w').write('+'.join(f'between(n,{a},{b-1})' for a,b in zip(cut[::2],cut[1::2])))
    print('phone',n,'pictures',round(n/FPS,1),'s',cut,flush=True);await g.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A)
        for q in PARTS:await (pho(b) if q=='phone' else lap(b,q))
        await b.close()
if PARTS:asyncio.run(main())
if not TEST and ('join' in ARG or PARTS==ALL):
    V=['arrive','point','open','keys','gardens','season'];I=[]
    # beside the phone, while it runs slower: the same words as on the laptop
    async def tagpic():
        async with async_playwright() as p:
            b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A);g=await b.new_page(viewport={'width':300,'height':80},device_scale_factor=1.125);await g.goto('file:///tmp/map-film.html');await g.evaluate("document.body.innerHTML='<div id=q style=\"position:fixed;left:20px;top:16px;height:38px;padding:0 18px;border-radius:99px;background:#1d5fd0;color:#fff;font:600 17px/38px IS\">5 times slower</div>'");await g.locator('#q').screenshot(path=T+'/slow.png');await b.close()
    asyncio.run(tagpic())
    for q in V+['phone']:I+=['-framerate',str(FPS),'-i',f'{T}/{q}/%05d.jpg']
    f=''.join(f'[{i}:v]scale=1920:-2:flags=lanczos,crop=1920:946:0:0,setsar=1[a{i}];' for i in range(6))+'[6:v]scale=-2:906:flags=lanczos,pad=1920:946:(ow-iw)/2:20:color=0xe4ebe7,setsar=1[p6];[p6][7:v]overlay=1200:40:enable=\''+open(T+'/slow.txt').read()+'\',setsar=1[a6];'+''.join(f'[a{i}]' for i in range(7))+'concat=n=7:v=1,format=yuv420p'
    subprocess.run(['ffmpeg','-y','-loglevel','error',*I,'-i',T+'/slow.png','-filter_complex',f,'-c:v','libx264','-preset','medium','-crf','19','-movflags','+faststart',f'{T}/part.mp4'],check=True);os.replace(T+'/part.mp4',T+'/the-map.mp4')
