"""python3 film.py [test]: the page at work under a real mouse, one frame at a time by its own clock, into /tmp/film and then ../the-map.mp4. test: a few stills only."""
import asyncio,sys,os,subprocess,shutil
from playwright.async_api import async_playwright
T='/tmp/film';shutil.rmtree(T,ignore_errors=True);shutil.rmtree(T+'p',ignore_errors=True);os.makedirs(T);os.makedirs(T+'p');FPS=30;TEST=len(sys.argv)>1
A=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']
FR="window.fr=async()=>{for(let k=0;k<2;k++){step(1000/60);await new Promise(r=>requestAnimationFrame(r))}for(let i=0;i<400&&!ST.idle();i++)await new Promise(r=>setTimeout(r,4));await new Promise(r=>requestAnimationFrame(r))}"
v=lambda s:f"BB(BED.find(b=>plantsAt(b.id,203).some(p=>p.v=='{s}')).id)"
key=lambda q:f"KK('{q}')"
# (seconds the hand takes, where to, then: click, down, up, or a line of script; seconds to look)
S=[(0,'[860,300]','',1.0),(.8,v('Mocha'),'',1.7),(.6,v('Darkstar'),'',1.2),(.7,v('Dragon'),'',1.4),(.7,"BB('b7')",'click',2.3),
 (.7,"BB('b8')",'',1.3),(.4,"BB('b11')",'',.8),(.05,"BB('b11')",'click',2.0),(.7,key('.din .k.sq'),'click',.7),(.8,key('.topb [data-a=fitf]'),'click',1.4),
 (.8,"GG(19,.5)",'click',2.8),(.8,key('.topb [data-a=fitf]'),'click',1.2),
 (.8,key('[data-a=arr]'),'click',1.1),(.7,'GG(16)','down',.1),(1.0,'(()=>{const q=GG(16);return[q[0]-10,q[1]-86]})()','up',.8),(.7,'GG(12)','click',.4),(.7,key('.act [data-a=aturn]'),'click',1.1),(.8,'GG(12)','down',.1),(1.0,'(()=>{const q=GG(13,1),c=GG(12);return[q[0]+4,q[1]+58]})()','up',1.0),(.6,key('.act [data-a=azero]'),'click',1.3),(.5,key('.act [data-a=mdone]'),'click',1.3),
 (.8,key('.p3 [data-a=crops]'),'click',1.0),(.7,key('.din [data-a="crop:Carrots"]'),'click',1.6),(.8,"BB('b12')",'click',1.6),(.7,key('.act [data-a=plant]'),'click',1.5),(.6,key('.toast [data-a=undo]'),'click',.6),(.5,key('.topb [data-a=fitf]'),'click',1.2),
 (.7,"(()=>{const c=document.querySelector('#lap .cur').getBoundingClientRect(),m=document.querySelector('#lap .map').getBoundingClientRect();return[c.x-m.x+c.width*LAP.d/364,c.y-m.y+2]})()",'SEASON',6.5),(.8,key('.p3 [data-a=today]'),'click',.8),(.1,key('.p3 [data-a=today]'),'click',1.8)]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A);g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1.125);g.on('pageerror',lambda e:print('ERR',e))
        await g.goto('file:///tmp/map-film.html');await g.add_style_tag(content='.sw{display:none!important}#lap{inset:0!important}');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("dispatchEvent(new Event('resize'))")
        H=open(os.path.dirname(os.path.abspath(__file__))+'/hand.py').read();BED=H.split('BED="',1)[1].split('"\n',1)[0]
        await g.evaluate("()=>{"+BED+";"+FR+""";const m=document.querySelector('#lap .ovl'),c=document.createElement('div');c.innerHTML='<svg width="30" height="34" viewBox="0 0 30 34"><path d="M4 2v23l6-5 4 9 4.500-2-4-8.500h8Z" fill="#111" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';c.style.cssText='position:absolute;left:-4px;top:-2px;z-index:99;filter:drop-shadow(0 2px 3px #0006);pointer-events:none';m.append(c);window.P=[860,300];window.cu=()=>{c.style.transform=`translate(${P[0]}px,${P[1]}px)`};cu()}""")
        n=0;M0=await g.evaluate("(()=>{const m=document.querySelector('#lap .map').getBoundingClientRect();return[m.x,m.y]})()")
        async def shot(force=False):
            nonlocal n
            await g.evaluate('fr()')
            if not TEST or force:await g.screenshot(path=f'{T}/{n:05d}.jpg',type='jpeg',quality=93)
            n+=1
        async def to(q):await g.evaluate(f'P=[{q[0]},{q[1]}];cu()');await g.mouse.move(M0[0]+q[0],M0[1]+q[1])
        for _ in range(30):await g.evaluate('fr()')
        for mv,wh,do,look in S:
            a=await g.evaluate('P');z=await g.evaluate(wh);m=int(mv*FPS)
            for i in range(m):t=(i+1)/m;t=t*t*t*(t*(6*t-15)+10);await to([a[0]+(z[0]-a[0])*t,a[1]+(z[1]-a[1])*t]);await shot()
            if do=='click':
                await g.mouse.down();await shot();await shot();await g.mouse.up()
            elif do=='down':await g.mouse.down()
            elif do=='up':await g.mouse.up()
            if do=='SEASON':
                for i in range(int(look*FPS)):t=(i+1)/(look*FPS);d=203+(318-203)*(t/.42)**2*(3-2*t/.42) if t<.42 else 318-(318-96)*((t-.42)/.58)**2*(3-2*(t-.42)/.58);await g.evaluate(f"LAP.V.setDay({d});(()=>{{const c=document.querySelector('#lap .cur').getBoundingClientRect(),m=document.querySelector('#lap .map').getBoundingClientRect();P=[c.x-m.x+c.width*{d}/364,c.y-m.y+2];cu()}})()");await shot(i%60==0)
            else:
                L=int(look*FPS)
                for i in range(L):await shot(i==L-1)
        await b.close();print(n,'frames',n/FPS,'s')
# the phone, after the laptop: a finger instead of an arrow
pk=lambda q:f"(()=>{{const e=[...document.querySelectorAll('{q}')].filter(e=>e.offsetParent&&!e.closest('.old')).pop(),r=e.getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]}})()"
PS=[('[195,560]',0,1.0),(pk('#pho .pb:nth-child(4)'),1,1.9),('[60,120]',1,.9),("(()=>{const q=PHO.V.scr(sheetOf(1));return[q[0]+q[2]/2,q[1]+q[3]*.55]})()",1,1.8)]
async def phone():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=A);g=await b.new_page(viewport={'width':390,'height':844},device_scale_factor=2);g.on('pageerror',lambda e:print('ERR',e))
        await g.goto('file:///tmp/map-film.html');await g.wait_for_function('window.warm',timeout=90000)
        await g.evaluate("()=>{"+FR+""";const c=document.createElement('div');c.style.cssText='position:fixed;left:-21px;top:-21px;width:42px;height:42px;border-radius:50%;background:#0f1f1766;border:2px solid #fffc;z-index:999;pointer-events:none';document.body.append(c);window.P=[195,560];window.cu=k=>{c.style.transform=`translate(${P[0]}px,${P[1]}px) scale(${k||1})`};cu()}""")
        n=0
        async def shot(force=False):
            nonlocal n
            await g.evaluate('fr()')
            if not TEST or force:await g.screenshot(path=f'{T}p/{n:05d}.jpg',type='jpeg',quality=93)
            n+=1
        for _ in range(12):await g.evaluate('fr()')
        for wh,press,look in PS:
            a=await g.evaluate('P');z=await g.evaluate(wh);m=18 if press else 0
            for i in range(m):t=(i+1)/m;t=t*t*(3-2*t);await g.evaluate(f'P=[{a[0]+(z[0]-a[0])*t},{a[1]+(z[1]-a[1])*t}];cu()');await shot()
            if press:
                await g.mouse.move(*z);await g.mouse.down()
                for k in(.86,.76,.76):await g.evaluate(f'cu({k})');await shot()
                await g.mouse.up()
            L=int(look*FPS)
            for i in range(L):
                if i==2:await g.evaluate('cu(1)')
                await shot(i==L-1)
        await b.close();print(n,'phone frames')
asyncio.run(main());asyncio.run(phone())
O=os.path.dirname(os.path.abspath(__file__))+'/../the-map.mp4'
if not TEST:subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate',str(FPS),'-i',T+'/%05d.jpg','-framerate',str(FPS),'-i',T+'p/%05d.jpg','-filter_complex','[0:v]crop=1920:946:0:0,setsar=1[a];[1:v]scale=-2:906:flags=lanczos,pad=1920:946:(ow-iw)/2:20:color=0xdfe6e1,setsar=1[b];[a][b]concat=n=2:v=1,format=yuv420p','-c:v','libx264','-preset','medium','-crf','18','-movflags','+faststart',O],check=True)
