"""python3 film.py [test]: the page at work, one frame at a time by its own clock, into /tmp/film and then ../the-map.mp4. test: a few stills only."""
import asyncio,sys,os,subprocess,shutil
from playwright.async_api import async_playwright
T='/tmp/film';shutil.rmtree(T,ignore_errors=True);os.makedirs(T);FPS=30;TEST=len(sys.argv)>1
bed=lambda i:f"(()=>{{const S=LAP.sh;if(S&&S.L.Q.has('{i}')){{const q=S.L.Q.get('{i}'),n=S.s.now();return[S.e.offsetLeft+n.x+q[0]+q[2]/2,S.e.offsetTop+q[1]+q[3]*.45]}}const q=LAP.V.rectOf(BY['{i}']);return[q[0]+q[2]/2,q[1]+q[3]/2]}})()"
gar=lambda g:f"(()=>{{const q=LAP.V.scr(sheetOf({g}));return[q[0]+q[2]/2,q[1]+q[3]*.6]}})()"
key=lambda q:f"(()=>{{const e=[...document.querySelectorAll('#lap {q}')].filter(e=>e.offsetParent&&!e.closest('.old')).pop(),r=e.getBoundingClientRect(),m=document.querySelector('#lap .map').getBoundingClientRect();return[r.x+r.width/2-m.x,r.y+r.height/2-m.y]}})()"
# (seconds the hand takes, where to, what it does there, seconds to look)
S=[(0,'[760,560]','',1.1),(1.0,bed('b21'),'LAP.hover(P)',.9),(.7,bed('b31'),'LAP.hover(P)',.9),(.5,gar(2),'LAP.tipOff();LAP.garden(2)',2.2),(.9,bed('b21'),"LAP.bed('b21')",2.3),(.9,key('.drw [data-a^=move]'),"LAP.move('b21')",1.9),(.9,bed('b24'),"LAP.mto('b24')",1.7),(1.0,key('.act [data-a=mvyes]'),'LAP.mvyes()',1.6),(.8,key('.toast [data-a=undo]'),'LAP.undo()',1.2),(.9,key('.topb [data-a="gturn:-1"]'),"ACT.gturn('-1',document.querySelector('#lap .map'))",1.9),(.8,key('.wf'),"ACT.fitf('',document.querySelector('#lap .map'))",1.3),(1.0,key('.p3 [data-a=og]'),'LAP.og()',1.9),(.6,key('.act [data-a=crops]'),'LAP.crops()',1.4),(.8,key('.drw [data-a="crop:Carrots"]'),"LAP.crop('Carrots')",2.0),(.9,bed('b12'),"LAP.lay('b12')",1.6),(.9,key('.act [data-a=plant]'),'LAP.plant()',1.3),(.8,key('.wf'),"ACT.fitf('',document.querySelector('#lap .map'))",1.6),(.9,key('.cur'),'SEASON',9.0),(.1,'[900,600]','',1.0)]
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1.125);g.on('pageerror',lambda e:print('ERR',e))
        await g.goto('file:///tmp/map-film.html');await g.add_style_tag(content='.sw{display:none!important}#lap{inset:0!important}');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("LAP.V.resize();dispatchEvent(new Event('resize'))")
        await g.evaluate("""()=>{const m=document.querySelector('#lap .ovl'),c=document.createElement('div');c.innerHTML='<svg width="30" height="34" viewBox="0 0 30 34"><path d="M4 2v23l6-5 4 9 4.500-2-4-8.500h8Z" fill="#111" stroke="#fff" stroke-width="2" stroke-linejoin="round"/></svg>';c.style.cssText='position:absolute;left:-4px;top:-2px;z-index:99;filter:drop-shadow(0 2px 3px #0006);pointer-events:none';m.append(c);window.CU=c;window.P=[760,560];window.cu=()=>{c.style.transform=`translate(${P[0]}px,${P[1]}px)`};cu();
         window.fr=async()=>{step(1000/30);await new Promise(r=>requestAnimationFrame(r));for(let i=0;i<400&&!ST.idle();i++)await new Promise(r=>setTimeout(r,4));await new Promise(r=>requestAnimationFrame(r))}}""")
        n=0;k=0
        async def shot(force=False):
            nonlocal n
            await g.evaluate('fr()')
            if not TEST or force:await g.screenshot(path=f'{T}/{n:05d}.jpg',type='jpeg',quality=93)
            n+=1
        for _ in range(12):await g.evaluate('fr()')
        for mv,to,do,look in S:
            a=await g.evaluate('P');z=await g.evaluate(to);m=int(mv*FPS)
            for i in range(m):
                t=(i+1)/m;t=t*t*t*(t*(6*t-15)+10);await g.evaluate(f'P=[{a[0]+(z[0]-a[0])*t},{a[1]+(z[1]-a[1])*t}];cu()');await shot()
            if do=='SEASON':
                for i in range(int(look*FPS)):
                    t=(i+1)/(look*FPS);d=70+(330-70)*(t*t*(3-2*t));await g.evaluate(f"LAP.V.setDay({d});(()=>{{const c=document.querySelector('#lap .cur').getBoundingClientRect(),m=document.querySelector('#lap .map').getBoundingClientRect();P=[c.x-m.x+c.width*{d}/364,c.y-m.y+2];cu()}})()");await shot(i%60==0)
            else:
                if do:
                    try:await g.evaluate('()=>{'+do+'}')
                    except Exception as e:print('FAIL',do,str(e)[:200])
                L=int(look*FPS)
                for i in range(L):await shot(i==L-1)
        await b.close();print(n,'frames',n/FPS,'s')
asyncio.run(main())
if not TEST:subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate',str(FPS),'-i',T+'/%05d.jpg','-vf','crop=1920:946:0:0','-c:v','libx264','-preset','medium','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',os.path.dirname(os.path.abspath(__file__))+'/../the-map.mp4'],check=True)
