import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for nm,vw,vh,mob in [('L',1707,842,0),('P',390,844,1)]:
        g=b.new_context(viewport={'width':vw,'height':vh},has_touch=bool(mob),is_mobile=bool(mob)).new_page();g.on('pageerror',lambda e:print('ERR',str(e)[:300]))
        g.goto('file:///tmp/succ-out/press.html');g.wait_for_timeout(900)
        say=lambda:g.evaluate("()=>(document.querySelector('.hl h2,.hh')||{}).textContent+' | '+T.L.map(s=>s.bed+' '+dS(s.day)).join('; ')")
        def do(a,n=1):
            for _ in range(n):
                t=time.time();q=g.locator(f'[data-a="{a}"]').first
                if not q.count(): print('  no',a);return
                q.dispatch_event('click');g.wait_for_timeout(60)
            g.wait_for_timeout(500);print(' ',a,n,round(time.time()-t-.56,2),say())
        print(nm,say());g.screenshot(path=f'/tmp/succ-out/{nm}0.png')
        do('do');g.screenshot(path=f'/tmp/succ-out/{nm}1.png');do('save');g.screenshot(path=f'/tmp/succ-out/{nm}2.png');do('undo')
        if mob: do('askw')
        do('want:1',6)
        if mob: g.screenshot(path='/tmp/succ-out/Pw.png');do('close')
        do('do');g.screenshot(path=f'/tmp/succ-out/{nm}3.png');do('first:-7',1)if not mob else None
        k=g.evaluate("()=>T.L[1].id");do('row:'+k);g.screenshot(path=f'/tmp/succ-out/{nm}4.png');do('day:7');do('other');do('out')
        if not mob:
            do('keep');do('silent');do('leave');do('bed:Front Field South 6');do('bed:Front Field South 1');do('farm');bb=g.locator("[data-bed=\"Front Field South 10\"]").first.bounding_box();g.mouse.move(bb["x"]+6,bb["y"]+20);g.wait_for_timeout(500);g.screenshot(path='/tmp/succ-out/L5.png');do('last:7',5);do('ver:0');do('want:1',20)
        do('silent');print(g.evaluate("()=>[document.documentElement.scrollWidth,innerWidth]"))
    b.close()
