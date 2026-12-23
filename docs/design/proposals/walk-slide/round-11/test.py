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
        tap=lambda s:(pg.locator(s).first.tap(),pg.wait_for_timeout(380))
        track=[]; moved=[]; tiny=set()
        def step(press=None):
            a=rects()
            if press: press()
            if a!=rects(): moved.append(name())
            for t in small(): tiny.add((name(),)+tuple(t))
            if low()<8: moved.append(name()+' key at '+str(low()))
            track.append(name()+':'+head()); pg.wait_for_timeout(320); tap('[data-n]')
        tap('[data-h="A"]'); step(lambda:rail(.7)); step(lambda:(rail(.2),rail(.5))); pg.evaluate("hush();say('twelve, fourteen, thirteen')"); pg.wait_for_timeout(500); step(); step(); step(lambda:rail(.5)); step(lambda:rail(.5)); step(lambda:rail(.4)); tap('[data-g="0"]'); step(lambda:rail(.1)); step(lambda:rail(.5)); step(lambda:bed(2,.2)); step(); step(lambda:tap('[data-t="0"]')); step(); step(); step(); back=name()
        tap('[data-h="B"]'); step(lambda:rail(.3)); step(); step(lambda:rail(.8)); step(lambda:bed(2,.62)); step(); 
        print(W,H,rm,'\n  ',' > '.join(track),'\n   ends on',back,name(),'| moved after a press:',moved,'| under 48 px:',sorted(tiny))
        if rm is None:
            pg.evaluate("S.at=[];at=idx('where');way='';draw()"); pg.wait_for_timeout(400); L=lambda:pg.evaluate("S.at.map(a=>a.b+'@'+a.f.toFixed(2)).join()")+' "'+head()+' / '+pg.locator('.tx p').inner_text()+'"'
            r=[L()]; bed(3,.5); r.append(L()); bed(1,.05); r.append(L()); bed(1,.09); r.append('press the pin: '+L()); q=pg.evaluate("(()=>{const q=document.querySelector('.bx').getBoundingClientRect(),b=document.querySelector('[data-bed=\"3\"]').getBoundingClientRect();return [b.left+b.width/2,q.top+q.height*.5]})()")
            pg.mouse.move(*q); pg.mouse.down(); [pg.mouse.move(q[0],q[1]+i*10) for i in range(1,11)]; pg.mouse.up(); pg.wait_for_timeout(100); r.append('slide it down: '+L()); print('   beds:',' | '.join(r))
        # back all the way, and a drag that lands far from the handle
        if rm is None and H==844:
            pg.evaluate("at=idx('full');way='';draw()"); pg.wait_for_timeout(300); r=pg.evaluate("(()=>{const r=document.querySelector('.rail').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()"); h=lambda:pg.evaluate("document.querySelector('.hn').getBoundingClientRect().left"); h0=h(); pg.mouse.move(r[0]+20,r[1]+40); pg.mouse.down(); pg.wait_for_timeout(80); print('   landing moves the handle by',h()-h0); pg.mouse.up()
print('errors',errs)
