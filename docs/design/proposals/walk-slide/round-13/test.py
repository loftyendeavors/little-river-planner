from playwright.sync_api import sync_playwright
import sys
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for W,H in((390,844),(390,664),(360,640)):
      for rm in((None,'reduce') if (W,H)==(390,844) else (None,)):
        pg=b.new_context(viewport={'width':W,'height':H},device_scale_factor=2,has_touch=True,is_mobile=True,reduced_motion=rm).new_page()
        pg.on('pageerror',lambda e:errs.append((e.stack or str(e))[:300])); pg.goto('file://'+__import__('os').path.abspath(__import__('sys').argv[1])); pg.wait_for_timeout(1200); pg.evaluate("hush()")
        name=lambda: pg.evaluate("PAGES[at][0]"); head=lambda: pg.evaluate("(()=>{const r=document.querySelector('.rl');return r.dataset.t!='*'?r.dataset.t:[...r.children].sort((a,b)=>b.style.opacity-a.style.opacity)[0].textContent})()")
        rects=lambda: pg.evaluate("[...document.querySelectorAll('.pg .rd,.pg .k,.rail,.tx,.sp')].map(b=>{const r=b.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round).join()}).join('|')")
        small=lambda: pg.evaluate("[...document.querySelectorAll('.pg button,.rail')].filter(e=>getComputedStyle(e).pointerEvents!='none').map(e=>{const r=e.getBoundingClientRect();return [Math.round(Math.min(r.width,r.height)),e.className+' '+(e.getAttribute('aria-label')||e.textContent).trim().slice(0,14)]}).filter(x=>x[0]<48)")
        low=lambda: pg.evaluate("(()=>{const f=document.querySelector('.ft');return f?Math.round(innerHeight-f.getBoundingClientRect().bottom):0})()")
        def rail(fx): r=pg.evaluate("(()=>{const r=document.querySelector('.rail').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()"); pg.touchscreen.tap(r[0]+r[2]*fx,r[1]+r[3]/2); pg.wait_for_timeout(380)
        def bed(n,f):
            q=pg.evaluate("n=>{const q=document.querySelector('.bx').getBoundingClientRect(),b=document.querySelector(`[data-bed=\"${n}\"]`).getBoundingClientRect();return [b.left+b.width/2,q.top,q.height]}",n); pg.touchscreen.tap(q[0]+14,q[1]+(1-f)*q[2]); pg.wait_for_timeout(330)
        tap=lambda s:(pg.locator(s).first.tap(),pg.wait_for_timeout(520))
        track=[]; moved=[]; tiny=set()
        def step(press=None):
            a=rects()
            if press: press()
            if a!=rects(): moved.append(name())
            for t in small(): tiny.add((name(),)+tuple(t))
            if low()<8: moved.append(name()+' key at '+str(low()))
            track.append(name()+':'+head()); pg.wait_for_timeout(320); tap('[data-n]')
        tap('[data-h="A"]'); step(lambda:rail(.7)); step(lambda:(rail(.2),rail(.5))); pg.evaluate("hush();say('twelve, fourteen, thirteen')"); pg.wait_for_timeout(500); step(); step(); step(lambda:rail(.9)); step(lambda:rail(.5)); step(lambda:rail(.5)); step(lambda:rail(.4)); tap('[data-g="0"]'); tap('[data-p="0"]'); step(lambda:rail(.1)); step(lambda:rail(.5)); step(lambda:bed(2,.2)); step(); step(lambda:tap('[data-t="0"]')); step(); step(); step(); back=name()
        tap('[data-h="B"]'); step(lambda:rail(.3)); step(); step(lambda:rail(.1)); step(lambda:rail(.8)); step(lambda:bed(2,.62)); step(); 
        print(W,H,rm,'\n  ',' > '.join(track),'\n   ends on',back,name(),'| moved after a press:',moved,'| under 48 px:',sorted(tiny))
        if rm is None:
            pg.evaluate("S.at=[];at=idx('where');way='';draw()"); pg.wait_for_timeout(400); L=lambda:pg.evaluate("S.at.map(a=>a.b+'@'+a.f.toFixed(2)).join()")+' "'+head()+' / '+pg.locator('.tx p').inner_text()+'"'
            r=[L()]; bed(3,.5); r.append(L()); bed(1,.05); r.append(L()); bed(1,.09); r.append('press the pin: '+L()); q=pg.evaluate("(()=>{const q=document.querySelector('.bx').getBoundingClientRect(),b=document.querySelector('[data-bed=\"3\"]').getBoundingClientRect();return [b.left+b.width/2,q.top+q.height*.5]})()")
            pg.mouse.move(*q); pg.mouse.down(); [pg.mouse.move(q[0],q[1]+i*10) for i in range(1,11)]; pg.mouse.up(); pg.wait_for_timeout(100); r.append('slide it down: '+L()); print('   beds:',' | '.join(r))
        # the pages new in round 12: every key on them, by pressing
        T=[]; look=lambda:T.append(name()+(':'+head() if pg.locator('.rl').count() else '')); go=lambda k:(pg.evaluate(f"way='';at=idx('{k}');draw()"),pg.wait_for_timeout(480)); at_=lambda k:tiny.update((name(),)+tuple(x) for x in small() if x[0])
        pg.evaluate("hush();S=NEW();S.look.full=3"); go('fresh'); tap('[data-g="0"]'); look(); at_(0); tap('[data-n]'); look(); tap('[data-w="1"]'); look(); at_(0); tap('[data-ph]'); look(); at_(0); tap('[data-n]'); look(); tap('[data-s="0"]'); look(); tap('[data-n]'); tap('[data-n]'); tap('[data-n]'); look(); tap('[data-n]'); look(); bed(1,.24); look(); at_(0); tap('[data-n]'); look()
        go('lab'); rail(.1); look(); tap('[data-f]'); look()
        for j,v in enumerate(('2.8','3.5','5')): pg.locator('.slots input').nth(j).fill(v); pg.locator('.slots input').nth(j).press('Enter')
        look(); at_(0); tap('[data-n]'); look()
        go('move'); tap('[data-ow]'); look(); tap('[data-w="1"]'); look(); at_(0); tap('[data-n]'); look(); tap('[data-n]'); look(); tap('[data-add]'); pg.evaluate("hush()"); pg.locator('.nw input').fill('Fix the clip on the back vent'); look(); at_(0); tap('[data-n]'); look(); tap('[data-n]'); look(); at_(0); tap('[data-h="B"]'); look(); go('endB'); look(); tap('[data-n]'); look(); at_(0)
        for k in ('done',): go(k); [ (tap(f'[data-t="{i}"]')) for i in range(3)]; look(); at_(0)
        N=T; T=[]
        go('stem'); pg.evaluate("hush();S.mm=[0,0,0];localStorage.clear();mmMem=null;draw()"); tap('[data-eye]'); look(); at_(0); [tap('[data-d="1"]') for _ in range(4)]; tap('[data-n]'); look(); at_(0); tap('[data-re]'); look(); tap('[data-d="-1"]'); tap('[data-n]'); tap('[data-n]'); look(); px=pg.evaluate('MMPX()'); at_(0)
        tap('[data-d="1"]'); tap('[data-d="1"]'); look(); lane=pg.evaluate("document.querySelector('.ln').getBoundingClientRect().width"); T.append(f'lane {lane:.2f}px = {lane/px:.2f} mm'); tap('[data-wh]'); look(); tap('[data-n]'); look(); tap('[data-n]'); rail(.1); look(); tap('[data-n]'); tap('[data-d="-1"]'); look(); tap('[data-n]'); look(); T.append(str(pg.evaluate('S.mm')))
        go('stem'); pg.evaluate("hush();S.mm=[0,0,0];draw()"); tap('[data-eye]'); look(); go('card'); tap('[data-no]'); look(); rail(.6); look(); at_(0)
        go('wire'); rail(.9); look(); tap('[data-how]'); look(); [ (rail(f),look()) for f in (.35,.6,.95)]; at_(0); tap('[data-n]'); look(); go('done'); pg.evaluate("S.done=[];draw()"); tap('[data-t="0"]'); tap('.chg'); look(); tap('[data-r="4W"]'); rail(.6); look(); at_(0); tap('[data-n]'); T.append(pg.locator('.chg').inner_text()); at_(0)
        go('move'); tap('.nt'); look(); go('soil'); tap('[data-x]'); T.append(pg.locator('[data-h="A"] .k').inner_text()); tap('[data-h="A"]'); look(); go('home'); at_(0); tap('[data-h="O"]'); look(); tap('[data-o="3"]'); look(); at_(0); tap('[data-n]'); look()
        print('   round 13:',' > '.join(T)); T=N
        cut=[]
        for k in pg.evaluate("PAGES.map(p=>p[0])"): go(k); c=pg.evaluate("[...document.querySelectorAll('.tx p,.tx small,.rl b,.wh,.k,.bd em,.mz b,.slots small,.trio b,.f3 b,.hs p,.rows b,.rows small,.osd b,.osd small,.cd p,.hq2 b,.chg')].filter(e=>{const g=document.createRange();g.selectNodeContents(e);const r=g.getBoundingClientRect(),big=e.closest('.rl');return r.width&&getComputedStyle(e).opacity>.5&&(!big&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'||r.left<4||r.right>innerWidth-4)}).map(e=>e.textContent)"); c and cut.append(k+': '+' / '.join(c)); k!='home' and low()<8 and cut.append(k+' key low')
        print('   new pages:',' > '.join(T),'\n   under 48 px:',sorted(tiny),'| cut words:',cut)
        # back all the way, and a drag that lands far from the handle
        if rm is None and H==844:
            pg.evaluate("at=idx('full');way='';draw()"); pg.wait_for_timeout(300); r=pg.evaluate("(()=>{const r=document.querySelector('.rail').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()"); h=lambda:pg.evaluate("document.querySelector('.hn').getBoundingClientRect().left"); h0=h(); pg.mouse.move(r[0]+20,r[1]+40); pg.mouse.down(); pg.wait_for_timeout(80); print('   landing moves the handle by',h()-h0); pg.mouse.up()
print('errors',errs)
