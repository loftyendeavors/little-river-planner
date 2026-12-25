"""python3 app/film.py [test] [part...]: the page at work under a real mouse, one picture of a sixtieth at a time by its own clock, into /tmp/film/<part>; then all of it into /tmp/film/the-map.mp4. Parts: arrive, light, open, gardens, season, phone. test: one still a step. `join` only puts the parts together."""
import asyncio,sys,os,subprocess,shutil,glob
from playwright.async_api import async_playwright
T='/tmp/film';FPS=60;ARG=sys.argv[1:];TEST='test' in ARG;ALL=['arrive','light','open','gardens','season','phone'];PARTS=[a for a in ARG if a in ALL] or ([] if 'join' in ARG else ALL)
A=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync'];HERE=os.path.dirname(os.path.abspath(__file__))
FR="window.fr=async(ms)=>{step(ms);await new Promise(r=>requestAnimationFrame(r));for(let i=0;i<500&&!ST.idle();i++)await new Promise(r=>setTimeout(r,3));await new Promise(r=>requestAnimationFrame(r))}"
v=lambda s,n=0:f"BB(BED.filter(b=>plantsAt(b.id,203).some(p=>LOOK.vOf(p)=='{s}'))[{n}].id)"
key=lambda q:f"KK('{q}')"
# (seconds the hand takes, where to, then: click, or a line of script; seconds to look; how many times slower)
S={'arrive':[(0,'[1180,700]','',1.7,1)],
 'light':[(0,'[1180,300]','',.7,1),(.8,"BB('b18')",'',.5,1),(.35,"BB('b20')",'',.35,1),(.3,"BB('b21')",'',1.1,1),(.45,"BB('b24')",'',.9,1),(.5,"BB('b28')",'',.7,1),(.8,"BB('b9')",'',1.2,1),(.8,v('Chameleon'),'',1.1,1),(.7,v('Turkish Delight'),'',.9,1),(.8,'[1250,560]','',.9,1),
  (.5,"[430,560]",'',.25,1),(.22,"BB('b21')",'',.62,7),(.2,"BB('b24')",'',.60,7),(.3,'[1180,300]','',.6,1.6)],
 'open':[(0,'[1180,300]','',.4,1),(.8,"BB('b7')",'',.5,1),(.05,"BB('b7')",'click',1.5,1),(.6,"BB('b8')",'',.5,1),(.3,"BB('b11')",'',.8,1),(.06,"BB('b11')",'click',1.6,1),(.8,key('.din .k.sq'),'click',.7,1),(.8,key('.topb [data-a=fitf]'),'click',1.1,1),
  (.7,"BB('b7')",'',.45,1),(.05,"BB('b7')",'click',.80,7),(0,"BB('b7')",'',.7,1),(.6,key('.topb [data-a=fitf]'),'',.2,1),(.03,key('.topb [data-a=fitf]'),'click',.62,6),(0,key('.topb [data-a=fitf]'),'',.6,1)],
 'gardens':[(0,'[1180,300]','',.2,1),(.6,v('Dragon'),'',.35,1),(.05,v('Dragon'),'click',1.3,1),(.6,key('.topb [data-a=fitf]'),'click',.9,1),(.8,'GG(5,.4)','click',1.3,1),(.7,key('.topb [data-a="gturn:1"]'),'click',1.35,1),(.15,key('.topb [data-a="gturn:1"]'),'click',1.35,1),(.6,key('.topb [data-a=fitf]'),'click',.9,1),(.7,'GG(19,.5)','click',1.5,1),(.7,key('.topb [data-a=fitf]'),'click',1.0,1)],
 'season':[(0,'[700,640]','',.1,1),(0,"[0,0]",'SEASON',12,1),(.4,key('.p3 [data-a=today]'),'',.5,1)]}
CUR="const m=document.querySelector('#lap .ovl'),c=document.createElement('div');c.innerHTML='<svg width=\"30\" height=\"34\" viewBox=\"0 0 30 34\"><path d=\"M4 2v23l6-5 4 9 4.500-2-4-8.500h8Z\" fill=\"#111\" stroke=\"#fff\" stroke-width=\"2\" stroke-linejoin=\"round\"/></svg>';c.style.cssText='position:absolute;left:-4px;top:-2px;z-index:99;filter:drop-shadow(0 2px 3px #0006);pointer-events:none';m.append(c);const w=document.createElement('div');w.style.cssText='position:absolute;left:50%;top:18px;transform:translateX(-50%);z-index:98;height:38px;padding:0 18px;border-radius:99px;background:#fffbe9;color:#13241c;font:660 17px/38px IS;opacity:0';m.append(w);window.slow=n=>{w.textContent=n+' times slower';w.style.opacity=n>1.7?1:0};window.P=[860,300];window.cu=()=>{c.style.transform=`translate(${P[0]}px,${P[1]}px)`};cu()"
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
pk=lambda q:f"(()=>{{const e=[...document.querySelectorAll('{q}')].filter(e=>e.offsetParent&&!e.closest('.old')).pop(),r=e.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]}})()"
PS=[('[195,560]',0,.6,1),(pk('#pho .pb:nth-child(4)'),1,1.5,1),('[60,120]',1,.9,1),(pk('#pho .pb:nth-child(2)'),1,.62,5),('[60,120]',1,.8,1)]
async def pho(b):
    D=f'{T}/phone';shutil.rmtree(D,ignore_errors=True);os.makedirs(D);g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2.4);g.on('pageerror',lambda e:print('ERR',e));await g.goto('file:///tmp/map-film.html');await g.wait_for_function('window.warm',timeout=90000)
    await g.evaluate("()=>{"+FR+";const c=document.createElement('div');c.style.cssText='position:fixed;left:-21px;top:-21px;width:42px;height:42px;border-radius:50%;background:#0f1f1755;border:2px solid #fffc;z-index:999;pointer-events:none';document.body.append(c);window.P=[195,560];window.cu=k=>{c.style.transform=`translate(${P[0]}px,${P[1]}px) scale(${k||1})`};cu()}")
    n=0;tag=[]
    async def shot(k=1,force=False):
        nonlocal n
        await g.evaluate(f'fr({1000/FPS/k})')
        if not TEST or force:await g.screenshot(path=f'{D}/{n:05d}.jpg',type='jpeg',quality=94)
        tag.append(k);n+=1
    for _ in range(40):await g.evaluate('fr(16.667)')
    for wh,press,look,k in PS:
        a=await g.evaluate('P');z=await g.evaluate(wh);m=34 if press else 0
        for i in range(m):t=(i+1)/m;t=t*t*(3-2*t);await g.evaluate(f'P=[{a[0]+(z[0]-a[0])*t},{a[1]+(z[1]-a[1])*t}];cu()');await shot()
        if press:
            await g.mouse.move(*z);await g.mouse.down()
            for q in(.92,.84,.78,.76,.76,.76):await g.evaluate(f'cu({q})');await shot()
            await g.mouse.up()
        L=int(look*FPS*k)
        for i in range(L):
            if i==3:await g.evaluate('cu(1)')
            await shot(k,i==L-1)
    print('phone',n,'pictures',round(n/FPS,1),'s',[i for i in range(1,n) if tag[i]!=tag[i-1]],flush=True);await g.close()
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A)
        for q in PARTS:await (pho(b) if q=='phone' else lap(b,q))
        await b.close()
if PARTS:asyncio.run(main())
if not TEST and ('join' in ARG or PARTS==ALL):
    V=['arrive','light','open','gardens','season'];I=[]
    # beside the phone, while it runs slower: the same words as on the laptop
    async def tagpic():
        async with async_playwright() as p:
            b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A);g=await b.new_page(viewport={'width':300,'height':80},device_scale_factor=1.125);await g.goto('file:///tmp/map-film.html');await g.evaluate("document.body.innerHTML='<div id=q style=\"position:fixed;left:20px;top:16px;height:38px;padding:0 18px;border-radius:99px;background:#fffbe9;color:#13241c;font:660 17px/38px IS\">5 times slower</div>'");await g.locator('#q').screenshot(path=T+'/slow.png');await b.close()
    asyncio.run(tagpic())
    for q in V+['phone']:I+=['-framerate',str(FPS),'-i',f'{T}/{q}/%05d.jpg']
    f=''.join(f'[{i}:v]scale=1920:-2:flags=lanczos,crop=1920:946:0:0,setsar=1[a{i}];' for i in range(5))+'[5:v]scale=-2:906:flags=lanczos,pad=1920:946:(ow-iw)/2:20:color=0xdfe6e1,setsar=1[p5];[p5][6:v]overlay=1200:40:enable=\'between(n,300,485)\',setsar=1[a5];'+''.join(f'[a{i}]' for i in range(6))+'concat=n=6:v=1,format=yuv420p'
    subprocess.run(['ffmpeg','-y','-loglevel','error',*I,'-i',T+'/slow.png','-filter_complex',f,'-c:v','libx264','-preset','medium','-crf','19','-movflags','+faststart',f'{T}/part.mp4'],check=True);os.replace(T+'/part.mp4',T+'/the-map.mp4')
