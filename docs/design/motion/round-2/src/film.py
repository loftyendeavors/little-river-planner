"""python3 film.py [stills]: the ten moments as one film. The page's own clock is stepped a thirtieth of a second at a time and each frame is pictured, so nothing is staged: it is the page, moving.
film.py stills writes one still for every half second to look at; film.py frames 12.3 13.0 pictures those seconds."""
import asyncio,sys,os,subprocess,base64,time
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));P='file://'+os.path.abspath(H+'/../motion-1-press-it.html')+'#film';O='/tmp/mo/film';os.makedirs(O,exist_ok=True);FPS=30
A=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']
p=lambda t,s:(t,'tap',s);at=lambda t,x,y,v:(t,'map',(x,y,v));js=lambda t,s:(t,'js',s);say=lambda t,s:(t,'say',s)
V0=(0,19.5,1.0203);VF=(500.5,47.5,4.35);VP=(495,33,3.3)
S=[ # seconds, where, words, what is pressed
(6.6,'p','Tick two jobs.',[js(0,"goP('today')"),p(.9,'#pls .jo[data-id=a1] .rg'),p(1.45,'#pls .jo[data-id=a2] .rg'),say(2.0,'Nothing moves while<br>you are still pressing.'),say(3.0,'Then the rows<br>fold away.'),say(4.3,'Undo opens the last one<br>in its own place.'),p(4.6,'#pho .toast .k')]),
(5.0,'p','Scroll, and the dates<br>grow slim.',[(.6,'scroll',(0,230,1.0)),say(2.4,'Press a day. The marker<br>goes to your finger.'),p(2.8,'#pho .ds button:nth-of-type(4)')]),
(8.2,'p','Put off a job.',[p(.5,'#pls .jo[data-id=don] .bd1'),say(1.9,'The bar slides from<br>where it was planned.'),p(2.2,'#pho [data-a="po:127"]'),p(3.6,'#pho [data-a="po:105"]'),say(4.9,'Donato goes to Friday.'),p(5.1,'#pho [data-a=poYes]')]),
(8.6,'p','A page slides in from<br>the side it lies on.',[p(.6,'#pho .nb [data-a="ptab:houses"]'),say(2.0,'Autopilot suggests.<br>You approve.'),p(2.6,'#pho [data-a=hsend]'),say(3.3,'The key fills as<br>the house answers.'),say(5.6,'Only then does<br>the ring move.')]),
(6.4,'p','Scout asks.',[js(0,"goP('today');ACT.pset('0');document.querySelector('#psc').scrollTop=0"),p(.7,'#pho [data-a=scout]'),say(2.8,'Blue means<br>she is listening.'),p(4.1,'#pho [data-a=scYes]'),say(4.3,'Her ring fills,<br>job by job.')]),
(6.4,'l','Press a garden. The ground you pressed stays under you.',[js(0,"goL('map')"),at(1.0,597,158,V0),at(2.4,554.8,170,VF),at(3.5,597.4,170,VF),say(2.3,'Press a bed, then another. The ring goes with you.'),at(4.6,554.8,170,VF)]),
(6.2,'l','Two crops trade places before you agree.',[p(.3,'#lap [data-a="move:b21"]'),at(1.6,597.4,170,VF),p(3.4,'#lap [data-a=mvyes]'),say(3.4,'Trade them, or change your mind with Undo.'),p(4.9,'#lap .toast .k')]),
(5.6,'l','Planting: the map goes to where the crop fits.',[p(.4,'#lap [data-a=crop]'),at(1.7,583.2,158,VP),say(1.6,'The crop goes into the bed you press.'),p(3.4,'#lap [data-a=plant]')]),
(8.6,'l','Days, Weeks, Months: today stays where it is.',[js(0,"if(st().donOff){poBack();counts()}goL('time')"),p(.9,'#lap [data-a="tu:Weeks"]'),p(2.4,'#lap [data-a="tu:Months"]'),say(3.6,'Press a planting and its dates open.'),(3.8,'bar','Radish|Donato'),p(5.3,'#lap [data-a=tlput]'),say(5.2,'Put it off, and the bar slides.')]),
(8.2,'l','A suggestion shows in the empty weeks.',[js(0,"goL('fore')"),p(.7,'#lap [data-a=gap]'),p(2.3,'#lap [data-a=plan]'),say(2.6,'It goes with you into Successions.'),p(3.7,'#lap [data-a="sn:1"]'),say(3.7,'Change the beds, and the rest answers.'),p(4.7,'#lap [data-a="sn:1"]'),p(5.9,'#lap [data-a="sn:1"]')]),
]
JS='''()=>{document.body.insertAdjacentHTML('beforeend','<div id="w" style="position:fixed;font:680 60px/68px IS;letter-spacing:-.035em;color:#13241c"></div><div id="dot" style="position:fixed;z-index:999;width:54px;height:54px;margin:-27px 0 0 -27px;border-radius:99px;background:rgb(29 95 208/.32);box-shadow:0 0 0 3px rgb(29 95 208/.85);pointer-events:none;opacity:0"></div>');
const W=document.querySelector('#w'),D=document.querySelector('#dot'),L=document.querySelector('#lap'),Q=document.querySelector('#pho');window.view=v=>{L.hidden=v!='l';Q.hidden=v!='p';if(v=='l'){const k=1.075;L.style.cssText+=`;transform:scale(${k});left:${(1920-1707*k)/2}px;top:${1080-842*k}px;border-radius:24px 24px 0 0`;W.style.cssText+=';left:46px;top:46px;font-size:52px;line-height:60px;width:1820px'}else{const k=1.215;Q.style.cssText+=`;transform:scale(${k});left:1130px;top:26px`;W.style.cssText+=';left:150px;top:400px;font-size:64px;line-height:74px;width:900px'}};
window.words=h=>{W.innerHTML=h;W.animate([{opacity:0},{opacity:1}],{duration:240})};let T=0;window.dot=(x,y)=>{D.style.left=x+'px';D.style.top=y+'px';D.getAnimations().forEach(a=>a.cancel());D.animate([{opacity:0,transform:'scale(1.4)'},{opacity:1,transform:'scale(1)',offset:.28},{opacity:1,transform:'scale(1)',offset:.6},{opacity:0,transform:'scale(1)'}],{duration:620,easing:'ease-out'})};
window.press=(x,y)=>{const o={clientX:x,clientY:y,bubbles:true,pointerId:1};const e=document.elementFromPoint(x,y);e.dispatchEvent(new PointerEvent('pointerdown',o));setTimeout(()=>e.isConnected?e.dispatchEvent(new PointerEvent('pointerup',o)):dispatchEvent(new PointerEvent('pointerup',o)),0)};
window.where=(k,a)=>{if(k=='tap'){const r=document.querySelector(a).getBoundingClientRect();return[r.x+Math.min(r.width/2,r.width>300&&!a.includes('hsend')?150:1e4),r.y+r.height/2]}if(k=='bar'){const r=document.querySelector(`.barz [data-p^="${a}"]`).getBoundingClientRect();return[r.x+r.width*.3,r.y+r.height/2]}const r=document.querySelector('#lap .mp').getBoundingClientRect(),k2=r.width/1204,[x,y,v]=a;return[r.x+(x-v[0])*v[2]*k2,r.y+(y-v[1])*v[2]*k2]}}'''
async def main():
    mode=sys.argv[1] if len(sys.argv)>1 else 'film';want=[float(x) for x in sys.argv[2:]]
    async with async_playwright() as pw:
        b=await pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=A);g=await b.new_page(viewport={'width':1920,'height':1080});g.on('pageerror',lambda e:print('ERROR',e));await g.goto(P);await g.wait_for_function('window.ready');await g.evaluate(JS);await g.evaluate("for(let i=0;i<40;i++)step(100)");c=await g.context.new_cdp_session(g);n=0;t0=time.time();ff=None
        if mode=='film':ff=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate',str(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-preset','medium','-crf','19','-pix_fmt','yuv420p','-vf','scale=1920:1080:in_range=pc:out_range=tv,format=yuv420p','-movflags','+faststart','-r',str(FPS),H+'/../motion-2-film.mp4'],stdin=subprocess.PIPE)
        for d,v,w,E in S:
            await g.evaluate(f"view('{v}');words({w!r})");ev=[]
            for e in E:ev+=[(e[0],e[1],e[2])]+([(e[0]+.17,'go',e)] if e[1] in('tap','map','bar') else [])
            ev.sort(key=lambda e:e[0]);sc=None
            for f in range(int(d*FPS)):
                t=f/FPS
                while ev and ev[0][0]<=t+1e-6:
                    _,k,a=ev.pop(0)
                    if k=='js':await g.evaluate('()=>{'+a+'}')
                    elif k=='say':await g.evaluate('h=>words(h)',a)
                    elif k=='scroll':sc=(t,)+a
                    elif k=='go':xy=await g.evaluate('([k,a])=>where(k,a)',[a[1],a[2]]);await g.evaluate('([x,y])=>press(x,y)',xy);await g.evaluate('()=>new Promise(r=>setTimeout(r,0))')
                    else:await g.evaluate('([k,a])=>dot(...where(k,a))',[k,a])
                if sc and t-sc[0]<=sc[3]+.05:
                    q=min(1,(t-sc[0])/sc[3]);q=q*q*(3-2*q);await g.evaluate(f"document.querySelector('#psc').scrollTop={sc[1]+(sc[2]-sc[1])*q}")
                await g.evaluate(f"()=>{{step({1000/FPS});return new Promise(r=>requestAnimationFrame(()=>r()))}}")
                now=n/FPS;take=mode=='film' or mode=='stills' and n%15==0 or mode=='frames' and any(abs(x-now)<.5/FPS for x in want)
                if take:
                    q=await c.send('Page.captureScreenshot',{'format':'jpeg','quality':93});raw=base64.b64decode(q['data'])
                    if ff:ff.stdin.write(raw)
                    else:open(f'{O}/{now:06.2f}.jpg','wb').write(raw)
                n+=1
        if ff:ff.stdin.close();ff.wait()
        await b.close();print(n/FPS,'seconds of film,',round(time.time()-t0),'to make')
asyncio.run(main())
