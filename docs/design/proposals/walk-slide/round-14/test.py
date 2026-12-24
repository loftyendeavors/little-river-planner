"""Presses through the whole walk: python3 test.py page.html [which screens, as 0124]. Every page, both houses, 390 and 360 wide, tall and short, once with reduced motion."""
import sys,os
from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    ALL=[(390,844,None),(390,844,'reduce'),(390,664,None),(360,780,None),(360,640,None)]
    for W,H,rm in [ALL[int(k)] for k in (sys.argv[2] if len(sys.argv)>2 else '01234')]:
        pg=b.new_context(viewport={'width':W,'height':H},device_scale_factor=2,has_touch=True,is_mobile=True,reduced_motion=rm).new_page()
        pg.on('pageerror',lambda e:errs.append((e.stack or str(e))[:160])); pg.goto('file://'+os.path.abspath(sys.argv[1])); pg.wait_for_timeout(1300); pg.evaluate("hush()"); tiny=set(); T=[]
        ev=pg.evaluate; name=lambda:ev("PAGES[at][0]"); live="document.querySelector('#app>.pg:not(.was)')"
        head=lambda:ev("(()=>{const r=%s.querySelector('.rl');if(!r)return'';return[...r.children].filter(e=>+getComputedStyle(e).opacity>.5).map(e=>e.textContent).join(' ')})()"%live)
        small=lambda:ev("[...%s.querySelectorAll('button,.rail,input')].filter(e=>getComputedStyle(e).pointerEvents!='none'&&getComputedStyle(e).opacity>0).map(e=>{const r=e.getBoundingClientRect();return[Math.round(Math.min(r.width,r.height)),e.className+' '+(e.getAttribute('aria-label')||e.textContent).trim().slice(0,14)]}).filter(x=>x[0]<48&&x[0]>0)"%live)
        def tap(s,w=520): pg.locator('#app>.pg:not(.was) '+s).first.tap(); pg.wait_for_timeout(w)
        def rail(f): r=ev("(()=>{const r=%s.querySelector('.rail').getBoundingClientRect();return[r.left,r.top,r.width,r.height]})()"%live); pg.touchscreen.tap(r[0]+r[2]*f,r[1]+r[3]/2); pg.wait_for_timeout(420)
        def bed(n,f): q=ev("n=>{const q=document.querySelector('.bx').getBoundingClientRect(),b=document.querySelector(`[data-bed=\"${n}\"]`).getBoundingClientRect();return[b.left+b.width/2,q.top,q.height]}",n); pg.touchscreen.tap(q[0]+14,q[1]+(1-f)*q[2]); pg.wait_for_timeout(330)
        def look(): T.append(name()+':'+head()); [tiny.add((name(),)+tuple(x)) for x in small()]
        def press(x): pg.touchscreen.tap(W/2+x,H*.4); pg.wait_for_timeout(1300)
        def nxt(): look(); tap('[data-n]')
        want=lambda n:name()==n or errs.append(f'{W}x{H} wanted {n}, on {name()} after {T[-3:]}')
        # House A
        tap('[data-h="A"]'); rail(.7); nxt(); want('signs'); nxt(); want('card'); a=ev("trial"); pg.touchscreen.tap(W-12,H*.35); pg.wait_for_timeout(100); T.append('card moves %.2f px'%((ev("trial")-a)*53.98)); nxt(); want('wheel')
        px=ev("WH.px"); T.append('mm kept %.3f'%px); assert abs(px-ev("trial"))<.002
        look(); g=ev("WH.gap"); press(-g); look(); ev("WH.x")==10 or errs.append('press left: '+str(ev("WH.x"))); press(g*2 if W>400 else g); look(); nxt(); T.append('dots '+str(ev("document.querySelectorAll('.dt .ok').length"))); look(); tap('[data-n]',900); look()
        tap('.ty',250); pg.locator('.tn').fill('13.5'); pg.locator('.tn').press('Enter'); pg.wait_for_timeout(1300); look(); tap('[data-n]'); want('stem'); T.append(str(ev("S.mm"))); look(); tap('[data-p="1"]'); want('wheel'); T.append('again plant %s'%(ev("S.pl")+1)); press(g); look(); ev("S.mm[1]=WH.v;S.pl=2;way='';at=idx('stem');draw()"); pg.wait_for_timeout(300); nxt(); want('cherry')
        rail(.5); nxt(); want('lowered'); look(); tap('[data-n]',3600); look(); y=ev("S.low.yes"); rail(.62); look(); tap('[data-no]'); want('rows'); look(); tap('[data-r="2E"]',200); look(); tap('[data-n]'); want('lowered'); look(); T.append(str(ev("S.low"))); tap('[data-n]'); want('mid')
        rail(.5); nxt(); rail(.5); nxt(); want('open'); rail(.4); nxt(); want('fresh'); tap('[data-g="0"]'); tap('[data-p="0"]'); nxt(); rail(.5); nxt(); want('where'); bed(2,.2); nxt(); want('fresh'); nxt(); want('done'); tap('[data-t="0"]'); nxt(); want('worked'); nxt(); want('move'); nxt(); want('week'); nxt(); want('endA'); look()
        # back from the end: every page once, no page twice in a row
        L=[]; 
        for _ in range(16):
            L.append(name()+(str(ev("S.pl")) if name()=='wheel' else ''));
            if name()=='home': break
            tap('[data-b]',480)
        T.append('BACK '+' '.join(L)); ev("S.look.full=3;way='';at=idx('endA');draw()"); pg.wait_for_timeout(400)
        # House B, and No
        tap('[data-n]'); want('cuke'); rail(.3); nxt(); nxt(); want('loweredB'); tap('[data-no]'); want('leak'); rail(.8); nxt(); bed(2,.62); nxt(); nxt(); want('endB'); nxt(); want('home')
        # skips: no card, no stems
        ev("hush();S=NEW();S.look.full=3;localStorage.clear();mmMem=null;way='';at=idx('signs');draw()"); pg.wait_for_timeout(500); nxt(); want('card'); tap('[data-no]'); want('wheel'); look(); tap('[data-n]'); want('cherry'); T.append('skipped '+str(ev("S.mm")))
        cut=[]
        for k in ev("PAGES.map(p=>p[0])"):
            ev(f"way='';at=idx('{k}');draw()"); pg.wait_for_timeout(420); look() if k in('wheel','rowsB') else [tiny.add((k,)+tuple(x)) for x in small()]
            c=ev("[...document.querySelectorAll('.tx p,.tx small,.rl b,.wh,.k,.bd em,.mz b,.slots small,.slots b,.trio b,.f3 b,.hs p,.rows b,.rows small,.osd b,.rwf b,.rwf button')].filter(e=>{const g=document.createRange();g.selectNodeContents(e);const r=g.getBoundingClientRect(),big=e.closest('.rl');return r.width&&getComputedStyle(e).opacity>.5&&(!big&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline'||r.left<4||r.right>innerWidth-4)}).map(e=>e.textContent)"); c and cut.append(k+': '+' / '.join(c))
            lo=ev("(()=>{const f=%s.querySelector('.ft');return f?Math.round(innerHeight-f.getBoundingClientRect().bottom):99})()"%live); lo<8 and cut.append(k+' key low')
        print(W,H,rm or '','\n  ',' > '.join(T),'\n   under 48:',sorted(tiny),'\n   cut:',cut,flush=True); pg.close()
    b.close()
print('errors',len(errs),sorted(set(errs))[:6])
