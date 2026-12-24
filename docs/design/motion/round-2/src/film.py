"""python3 film.py: the film, 60 frames a second. The page's own clock is stepped a 60th of a second at a time and each frame is pictured, so nothing is staged: it is the page, moving. No sound.
film.py stills: one still every half second, to look at first."""
import asyncio,sys,os,subprocess,base64,time
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));R2='file://'+os.path.abspath(H+'/../motion-r2-press-it.html')+'#film';R1='file://'+os.path.abspath(H+'/../../round-1/motion-1-press-it.html')+'#film';O='/tmp/mo/film';os.makedirs(O,exist_ok=True);FPS=60
A=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync','--allow-file-access-from-files']
tap=lambda t,s:(t,'tap',s);js=lambda t,s:(t,'js',s);say=lambda t,s:(t,'say',s);bed=lambda t,b:(t,'bed',b);gar=lambda t,g:(t,'gar',g)
D='#pls .jo[data-id=don] .bd1'
SIDE=[(4.2,'l','Press a garden.',[(.7,'side',None)]),(3.6,'p','Open a job.',[js(0,"goP('today');ACT.pset('3')"),(1.0,'sidetap',D)]),(4.0,'p','Tick two jobs.',[js(0,"ACT.shut&&ACT.shut('fade');ACT.sheetOff&&ACT.sheetOff();ACT.pset('0')"),(1.0,'sidetap','#pls .jo[data-id=a1] .rg'),(1.35,'sidetap','#pls .jo[data-id=a2] .rg')])]
MAIN=[
(7.4,'l','Roll the wheel: the whole farm, down to one bed.',[(.5,'wheel',(2.6,2.05,'b21')),(4.2,'wheel',(2.2,-2.3,'b21'))]),
(7.0,'l','Press a garden, and its beds come over.',[gar(.5,1),say(2.7,'Press a bed, and its card grows out of it.'),bed(2.9,'b7'),bed(4.3,'b5'),tap(5.6,'#lap [data-a=mclose]')]),
(4.2,'l','Press the arrow as fast as you like. It never makes you wait.',[tap(.5,'#lap [data-a="gturn:1"]'),tap(.95,'#lap [data-a="gturn:1"]'),tap(1.4,'#lap [data-a="gturn:1"]'),tap(1.85,'#lap [data-a="gturn:1"]')]),
(9.2,'l','Play season: the beds fill and empty.',[tap(.4,'#lap [data-a=fitf]'),js(.6,"garden(2,{stay:1})"),js(.62,"MAP().F.setDay(99,{d:.6})"),tap(1.3,'#lap [data-a=play]'),tap(5.2,'#lap [data-a=play]'),say(5.5,'Or pull the season along with your hand.'),(5.8,'pull',(2.9,[210,300,120,188]))]),
(3.6,'l','Open ground: everything else steps back.',[tap(.5,'#lap [data-a=og]'),tap(2.7,'#lap [data-a=og]')]),
(6.6,'l','Move a crop: the beds that can take it brighten.',[js(0,"MAP().F.setDay(188,{now:1})"),js(.05,"garden(2)"),js(.9,"ACT.row('b21')"),tap(1.7,'#lap [data-a^="move:"]'),bed(3.1,'b27'),bed(4.0,'b24'),tap(5.2,'#lap [data-a=mvyes]')]),
(6.0,'p','The same on the phone.',[js(0,"goP('map');for(let i=0;i<60;i++)step(33)"),tap(.7,'#pho [data-a="pturn:1"]'),tap(2.0,'#pho [data-a="bed:b21"]'),tap(3.5,'#pho [data-a=shut].key'),tap(4.4,'#pho [data-a=pwhole]')]),
]
JS='''()=>{document.body.insertAdjacentHTML('beforeend','<div id="w" style="position:fixed;font:680 50px/60px IS;letter-spacing:-.035em;color:#13241c;z-index:5"></div><div id="dot" style="position:fixed;z-index:999;width:50px;height:50px;margin:-25px 0 0 -25px;border-radius:99px;background:rgb(29 95 208/.3);box-shadow:0 0 0 3px rgb(29 95 208/.85);pointer-events:none;opacity:0"></div>');
const W=document.querySelector('#w'),D=document.querySelector('#dot'),L=document.querySelector('#lap'),Q=document.querySelector('#pho');
window.view=(v,k,x,y)=>{L.hidden=v!='l';Q.hidden=v!='p';const E=v=='l'?L:Q;E.style.cssText+=`;transform:scale(${k});left:${x}px;top:${y}px`;if(window.MAP){const F=v=='l'?MAP().F:MAP().PF;if(F){F.fk=k;F.need(3)}}};
window.words=(h,x,y,w)=>{W.style.left=x+'px';W.style.top=y+'px';W.style.width=w+'px';W.innerHTML=h;W.animate([{opacity:0},{opacity:1}],{duration:320})};
window.dot=(x,y)=>{D.style.left=x+'px';D.style.top=y+'px';D.getAnimations().forEach(a=>a.cancel());D.animate([{opacity:0,transform:'scale(1.35)'},{opacity:1,transform:'scale(1)',offset:.28},{opacity:1,transform:'scale(1)',offset:.55},{opacity:0,transform:'scale(1)'}],{duration:700,easing:'ease-out'})};window.hold=(x,y,o)=>{D.style.left=x+'px';D.style.top=y+'px';D.style.opacity=o};
window.press=(x,y)=>{const o={clientX:x,clientY:y,bubbles:true,pointerId:1,isPrimary:true};const e=document.elementFromPoint(x,y);if(!e)return;const sp=e.setPointerCapture;e.setPointerCapture=()=>{};e.dispatchEvent(new PointerEvent('pointerdown',o));(e.isConnected?e:window).dispatchEvent(new PointerEvent('pointerup',o))};
window.where=(k,a)=>{if(k=='tap'){const r=[...document.querySelectorAll(a)].filter(e=>e.offsetParent&&!e.closest('.old,.gone')).pop().getBoundingClientRect();return[r.x+Math.min(r.width/2,170),r.y+r.height/2]}if(k=='mp'){const r=document.querySelector('#lap .mp').getBoundingClientRect(),q=r.width/1204;return[r.x+554*1.0203*q,r.y+(158-19.5)*1.0203*q]}const F=MAP().F,r=F.cv.getBoundingClientRect(),z=r.width/F.W,q=k=='bed'?F.rectOf(BYB(a)):(s=>[F.sx(s[0]),F.sy(s[1]),s[2]*F.s,s[3]*F.s])(SBG(a));return[r.x+(q[0]+q[2]/2)*z,r.y+(q[1]+q[3]*.62)*z]}}'''
ST=lambda p,a,*x:p.evaluate(a,*x)
async def main():
    mode=sys.argv[1] if len(sys.argv)>1 else 'film'
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=A);c=await b.new_context(viewport={'width':1920,'height':1080});n=0;t0=time.time();ff=None
        if mode=='film':ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate','60','-c:v','mjpeg','-i','-','-c:v','libx264','-preset','medium','-crf','20','-maxrate','2400k','-bufsize','4800k','-pix_fmt','yuv420p','-vf','scale=1920:1080:in_range=pc:out_range=tv,format=yuv420p','-movflags','+faststart','-r','60','-an',H+'/../motion-r2-film.mp4'],stdin=subprocess.PIPE)
        async def shot(cdp):
            nonlocal n
            if ff or n%30==0:
                raw=base64.b64decode((await cdp.send('Page.captureScreenshot',{'format':'jpeg','quality':93}))['data'])
                if ff:ff.stdin.write(raw)
                else:open(f'{O}/{n/60:06.2f}.jpg','wb').write(raw)
            n+=1
        step=lambda f:f.evaluate(f"()=>{{step({1000/FPS});return new Promise(r=>requestAnimationFrame(()=>r()))}}")
        # ---- first part: round 1 at the left, this round at the right, pressed at the same moment
        open('/tmp/mo/side.html','w').write(f'<!DOCTYPE html><body style="margin:0;background:#fbfbfa;overflow:hidden"><iframe src="{R1}" style="position:absolute;left:0;top:0;width:960px;height:1080px;border:0"></iframe><iframe src="{R2}" style="position:absolute;left:960px;top:0;width:960px;height:1080px;border:0"></iframe>')
        g=await c.new_page();await g.goto('file:///tmp/mo/side.html');F=[next(f for f in g.frames if x in f.url) for x in('round-1','round-2')]
        for f in F:await f.wait_for_function('window.ready',timeout=60000);await f.evaluate(JS);await f.evaluate("for(let i=0;i<40;i++)step(50)")
        cdp=await c.new_cdp_session(g)
        for d,v,w,E in SIDE:
            for f,h in zip(F,('Before','Smoother')):
                if v=='l':await f.evaluate("goL('map');for(let i=0;i<40;i++)step(40)")
                await f.evaluate(f"view('{v}',{.54 if v=='l' else 1.0},{19 if v=='l' else 285},{330 if v=='l' else 190});words('<span style=\"color:{'#52645a' if h=='Before' else '#1f6b41'}\">{h}</span><br>{w}',{26 if v=='l' else 285},{170 if v=='l' else 34},900)")
            ev=sorted(E,key=lambda e:e[0]);go=[]
            for i in range(int(d*FPS)):
                t=i/FPS
                while ev and ev[0][0]<=t+1e-6:
                    _,k,a=ev.pop(0)
                    for m,f in enumerate(F):
                        if k=='js':await f.evaluate('()=>{'+a+'}')
                        else:
                            q=("mp",None) if k=='side' and m==0 else ("gar",1) if k=='side' else ("tap",a);xy=await f.evaluate('([k,a])=>where(k,a)',list(q));await f.evaluate('([x,y])=>dot(x,y)',xy);go.append((t+.18,f,xy))
                for e in [e for e in go if e[0]<=t+1e-6]:go.remove(e);await e[1].evaluate('([x,y])=>press(x,y)',e[2])
                for f in F:await step(f)
                await shot(cdp)
        await g.close();print(n/60,'side by side')
        # ---- one moment at a time
        g=await c.new_page();g.on('pageerror',lambda e:print('ERROR',str(e)[:300]));await g.goto(R2);await g.wait_for_function('window.ready',timeout=60000);await g.evaluate(JS);cdp=await c.new_cdp_session(g);await g.evaluate("goL('map');for(let i=0;i<60;i++)step(40)")
        for d,v,w,E in MAIN:
            P=(46,30,1830) if v=='l' else (170,430,820);await g.evaluate(f"view('{v}',{1.124 if v=='l' else 1.2},{0 if v=='l' else 1160},{122 if v=='l' else 28})");await g.evaluate('([h,x,y,w])=>words(h,x,y,w)',[w,*P]);ev=sorted(E,key=lambda e:e[0]);go=[];wh=pu=None
            for i in range(int(d*FPS)):
                t=i/FPS
                while ev and ev[0][0]<=t+1e-6:
                    _,k,a=ev.pop(0)
                    if k=='js':await g.evaluate('()=>{'+a+'}')
                    elif k=='say':await g.evaluate('([h,x,y,w])=>words(h,x,y,w)',[a,*P])
                    elif k=='wheel':wh=(t,*a)
                    elif k=='pull':pu=(t,*a)
                    else:xy=await g.evaluate('([k,a])=>where(k,a)',[k,a]);await g.evaluate('([x,y])=>dot(x,y)',xy);go.append((t+.18,xy))
                for e in [e for e in go if e[0]<=t+1e-6]:go.remove(e);await g.evaluate('([x,y])=>press(x,y)',e[1])
                if wh:
                    u=(t-wh[0])/wh[1]
                    if u>=1:wh=None;await g.evaluate('hold(0,0,0)')
                    else:await g.evaluate(f"()=>{{const F=MAP().F,r=F.rectOf(BYB('{wh[3]}'));let x=r[0]+r[2]/2,y=r[1]+Math.min(r[3]/2,40);window.wp=window.wp&&{'false' if u<.005 and wh[2]>0 else 'true'}?wp:[x,y];const c=F.cv.getBoundingClientRect(),z=c.width/F.W;hold(c.x+wp[0]*z,c.y+wp[1]*z,{min(1,u*12,(1-u)*12):.3f});F.zoomBy({wh[2]/(wh[1]*FPS):.5f}*{6*u*(1-u):.4f},...wp)}}")
                if pu:
                    u=(t-pu[0])/pu[1];K=pu[2]
                    if u>=1:pu=None;await g.evaluate("()=>{hold(0,0,0);const F=MAP().F;F._sc=0;F.need()}")
                    else:
                        z=u*(len(K)-1);j=int(z);z-=j;z=z*z*(3-2*z);q=K[j]+(K[j+1]-K[j])*z;await g.evaluate(f"()=>{{const F=MAP().F;F._sc=1;F.setDay({q:.3f},{{now:1}});const r=document.querySelector('#lap .cur2').getBoundingClientRect();hold(r.x+r.width*{q/364:.5f},r.y+r.height*.3,{min(1,u*12,(1-u)*12):.3f})}}")
                await step(g);await shot(cdp)
        if ff:ff.stdin.close();ff.wait()
        await b.close();print(n/60,'seconds of film,',round(time.time()-t0),'to make')
asyncio.run(main())
