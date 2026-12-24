"""python3 film.py [test]: the page at work, one frame at a time by its own clock, into /tmp/film and then ../the-map.mp4. test: a few stills only."""
import asyncio,sys,os,subprocess,shutil
from playwright.async_api import async_playwright
T='/tmp/film';shutil.rmtree(T,ignore_errors=True);shutil.rmtree(T+'p',ignore_errors=True);os.makedirs(T);FPS=30;TEST=len(sys.argv)>1
bed=lambda i:f"(()=>{{const S=LAP.sh;if(S&&S.L.Q.has('{i}')){{const q=S.L.Q.get('{i}'),n=S.s.now();return[S.e.offsetLeft+n.x+q[0]+q[2]/2,S.e.offsetTop+q[1]+q[3]*.45]}}const q=LAP.V.rectOf(BY['{i}']);return[q[0]+q[2]/2,q[1]+q[3]/2]}})()"
gar=lambda g:f"(()=>{{const q=LAP.V.scr(sheetOf({g}));return[q[0]+q[2]/2,q[1]+q[3]*.6]}})()"
key=lambda q:f"(()=>{{const e=[...document.querySelectorAll('#lap {q}')].filter(e=>e.offsetParent&&!e.closest('.old')).pop(),r=e.getBoundingClientRect(),m=document.querySelector('#lap .map').getBoundingClientRect();return[r.x+r.width/2-m.x,r.y+r.height/2-m.y]}})()"
# (seconds the hand takes, where to, what it does there, seconds to look)
row=lambda i,f:f"(()=>{{const S=LAP.sh,q=S.L.Q.get('{i}'),n=S.s.now();return[S.e.offsetLeft+n.x+q[0]+q[2]*{f},S.e.offsetTop+q[1]+q[3]/2]}})()"
def ask(a,look):return[(.55,key('.p3 [data-a=askm]'),'LAP.menu(1)',.75),(.6,key(f'.askp [data-a="ask:{a}"]'),f"LAP.setAsk('{a}')",look)]
SRC="BED.find(b=>plantsAt(b.id,203).some(p=>p.v=='Dawson')).id"
S=[(0,'[700,560]','',1.5)]+ask('s',2.9)+[(.8,gar(1),'LAP.garden(1)',2.6),(.8,row('b12',.62),"LAP.step('b12',203)",1.2),(.7,key('.din [data-a="crop:Kale"]'),"LAP.crop('Kale')",1.9),(.7,key('.act [data-a=plant]'),'LAP.plant()',1.5),(.7,key('.toast [data-a=undo]'),'LAP.undo()',.9)]+ask('v',2.0)+[(.7,key('.topb [data-a=fitf]'),'ACT.fitf()',1.3)]+ask('r',2.4)+ask('u',1.9)+ask('v',1.3)+[
 (.8,bed('SRC'),'DOWN',.2),(1.5,bed('DST'),'',.6),(0,bed('DST'),'UP',2.0),(.8,key('.toast [data-a=undo]'),'LAP.undo()',1.0),
 (.7,key('.p3 [data-a=crops]'),'LAP.crops()',1.1),(.7,key('.din [data-a="crop:Carrots"]'),"LAP.crop('Carrots')",1.5),(.7,key('.act [data-a="dstep:-1"]'),'LAP.V.setDay(LAP.d-1)',.25)]+[(.02,key('.act [data-a="dstep:-1"]'),'LAP.V.setDay(LAP.d-1)',.16)]*9+[(.3,key('.act [data-a="dstep:-1"]'),'',.8),(.6,key('.act [data-a=mdone]'),'LAP.back()',1.0),
 (.7,key('.p3 [data-a=wk]'),'LAP.wk()',2.0),(.7,key('.act [data-a=wk]'),'LAP.wk()',.7),
 (.8,"(()=>{const c=document.querySelector('#lap .cur').getBoundingClientRect(),m=document.querySelector('#lap .map').getBoundingClientRect();return[c.x-m.x+c.width*LAP.d/364,c.y-m.y+2]})()",'SEASON',7),(.8,key('.p3 [data-a=today]'),'LAP.V.setDay(PEAK)',1.8)]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1.125);g.on('pageerror',lambda e:print('ERR',e))
        await g.goto('file:///tmp/map-film.html');await g.add_style_tag(content='.sw{display:none!important}#lap{inset:0!important}');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("LAP.V.resize();dispatchEvent(new Event('resize'))")
        await g.evaluate("""()=>{const m=document.querySelector('#lap .ovl'),c=document.createElement('div');c.innerHTML='<svg width="30" height="34" viewBox="0 0 30 34"><path d="M4 2v23l6-5 4 9 4.500-2-4-8.500h8Z" fill="#111" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';c.style.cssText='position:absolute;left:-4px;top:-2px;z-index:99;filter:drop-shadow(0 2px 3px #0006);pointer-events:none';m.append(c);window.CU=c;window.P=[760,560];window.cu=()=>{c.style.transform=`translate(${P[0]}px,${P[1]}px)`};cu();
         window.fr=async()=>{step(1000/30);await new Promise(r=>requestAnimationFrame(r));for(let i=0;i<400&&!ST.idle();i++)await new Promise(r=>setTimeout(r,4));await new Promise(r=>requestAnimationFrame(r))}}""")
        ids=await g.evaluate("(()=>{const s="+SRC+",p=plantsAt(s,203)[0],T=canTake(s,p,1).map(c=>c.b.id);return[s,T.find(i=>BY[i].g==1)||T[0]]})()");print(ids);n=0;k=0;HELD=[];M0=await g.evaluate("(()=>{const m=document.querySelector('#lap .map').getBoundingClientRect();return[m.x,m.y]})()")
        async def shot(force=False):
            nonlocal n
            await g.evaluate('fr()')
            if not TEST or force:await g.screenshot(path=f'{T}/{n:05d}.jpg',type='jpeg',quality=93)
            n+=1
        for _ in range(12):await g.evaluate('fr()')
        for mv,to,do,look in S:
            a=await g.evaluate('P');z=await g.evaluate(to.replace('SRC',ids[0]).replace('DST',ids[1]));m=int(mv*FPS)
            for i in range(m):
                t=(i+1)/m;t=t*t*t*(t*(6*t-15)+10);await g.evaluate(f'P=[{a[0]+(z[0]-a[0])*t},{a[1]+(z[1]-a[1])*t}];cu()')
                if HELD:await g.mouse.move(M0[0]+a[0]+(z[0]-a[0])*t,M0[1]+a[1]+(z[1]-a[1])*t)
                await shot()
            if do in('DOWN','UP'):
                m0=await g.evaluate("(()=>{const m=document.querySelector('#lap .map').getBoundingClientRect();return[m.x,m.y]})()");q=await g.evaluate('P')
                if do=='DOWN':await g.mouse.move(m0[0]+q[0],m0[1]+q[1]);await g.mouse.down();HELD.append(1)
                else:HELD.clear();await g.mouse.up()
                for i in range(int(look*FPS)):await shot(i==int(look*FPS)-1)
            elif do=='SEASON':
                for i in range(int(look*FPS)):
                    t=(i+1)/(look*FPS);d=min(330,203+(330-203)*(t/.32)**2*(3-2*t/.32)) if t<.32 else 330-(330-80)*((t-.32)/.68)**2*(3-2*(t-.32)/.68);await g.evaluate(f"LAP.V.setDay({d});(()=>{{const c=document.querySelector('#lap .cur').getBoundingClientRect(),m=document.querySelector('#lap .map').getBoundingClientRect();P=[c.x-m.x+c.width*{d}/364,c.y-m.y+2];cu()}})()");await shot(i%60==0)
            else:
                if do:
                    try:await g.evaluate('()=>{'+do+'}')
                    except Exception as e:print('FAIL',do,str(e)[:200])
                L=int(look*FPS)
                for i in range(L):await shot(i==L-1)
        await b.close();print(n,'frames',n/FPS,'s')
# the phone, after the laptop: the same page at a phone's size, a finger instead of an arrow; real presses
pk=lambda q:f"(()=>{{const e=[...document.querySelectorAll('{q}')].filter(e=>e.offsetParent&&!e.closest('.old')).pop(),r=e.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]}})()"
PS=[('[195,560]',0,1.3),(pk('#pho .tls [data-a=askm]'),1,1.0),(pk('.asks [data-a="ask:s"]'),1,2.0),("(()=>{const q=PHO.V.scr(sheetOf(1));return[q[0]+q[2]/2,q[1]+q[3]*.55]})()",1,2.4),(pk('#pho .tls [data-a=find]'),1,1.4),(pk('#pho .fnd .rw:first-child'),1,2.6)]
async def phone():
    os.makedirs(T+'p')
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2);g.on('pageerror',lambda e:print('ERR',e))
        await g.goto('file:///tmp/map-film.html');await g.wait_for_function('window.warm',timeout=90000)
        await g.evaluate("""()=>{const c=document.createElement('div');c.style.cssText='position:fixed;left:-21px;top:-21px;width:42px;height:42px;border-radius:50%;background:#0f1f1766;border:2px solid #fffc;z-index:999;pointer-events:none';document.body.append(c);window.P=[195,560];window.cu=k=>{c.style.transform=`translate(${P[0]}px,${P[1]}px) scale(${k||1})`};cu();
         window.fr=async()=>{step(1000/30);await new Promise(r=>requestAnimationFrame(r));for(let i=0;i<400&&!ST.idle();i++)await new Promise(r=>setTimeout(r,4));await new Promise(r=>requestAnimationFrame(r))}}""")
        n=0
        async def shot(force=False):
            nonlocal n
            await g.evaluate('fr()')
            if not TEST or force:await g.screenshot(path=f'{T}p/{n:05d}.jpg',type='jpeg',quality=93)
            n+=1
        for _ in range(12):await g.evaluate('fr()')
        for to,press,look in PS:
            a=await g.evaluate('P');z=await g.evaluate(to);m=20 if press else 0
            for i in range(m):t=(i+1)/m;t=t*t*(3-2*t);await g.evaluate(f'P=[{a[0]+(z[0]-a[0])*t},{a[1]+(z[1]-a[1])*t}];cu()');await shot()
            if press:
                for k in(.86,.76):await g.evaluate(f'cu({k})');await shot()
                await g.mouse.click(*z);await g.evaluate('cu(.86)')
            L=int(look*FPS)
            for i in range(L):
                if i==2:await g.evaluate('cu(1)')
                await shot(i==L-1)
        await b.close();print(n,'phone frames')
asyncio.run(main());asyncio.run(phone())
O=os.path.dirname(os.path.abspath(__file__))+'/../the-map.mp4'
if not TEST:subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate',str(FPS),'-i',T+'/%05d.jpg','-framerate',str(FPS),'-i',T+'p/%05d.jpg','-filter_complex','[0:v]crop=1920:946:0:0,setsar=1[a];[1:v]scale=-2:906:flags=lanczos,pad=1920:946:(ow-iw)/2:20:color=0xdfe6e1,setsar=1[b];[a][b]concat=n=2:v=1,format=yuv420p','-c:v','libx264','-preset','medium','-crf','18','-movflags','+faststart',O],check=True)
