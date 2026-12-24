import sys,json
from playwright.sync_api import sync_playwright
# shots.py plan.json : many states in one browser. plan: [[name, 'L'|'P', [acts]]...]
P=json.load(open(sys.argv[1]));dl,dp=(1.4,2)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking'])
    for name,mode,acts in P:
        m=mode=='P';c=b.new_context(viewport={'width':390,'height':844} if m else {'width':1707,'height':842},device_scale_factor=dp if m else dl,reduced_motion='reduce');g=c.new_page();g.on('pageerror',lambda e:print(name,'ERR',str(e)[:300]))
        g.goto('file:///tmp/succ-out/succ-r11-4-press-it.html');g.wait_for_selector('[data-a]');g.wait_for_timeout(250)
        for a in acts:
            if a.startswith('hover='):g.locator(f'[data-a="{a[6:]}"]').first.hover();g.wait_for_timeout(200);continue
            q=g.locator(f'[data-a="{a}"]').first
            if not q.count():print(name,'no',a);continue
            q.dispatch_event('click')
        g.wait_for_timeout(200);g.screenshot(path=f'/tmp/succ-out/s-{name}.png')
        o=g.evaluate("""()=>{const o=[];document.querySelectorAll('#app *').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim())return;const s=getComputedStyle(e);if(parseFloat(s.fontSize)<13)o.push('small '+e.textContent.slice(0,30)+s.fontSize);if(e.scrollWidth>e.clientWidth+2&&s.overflow!='visible'&&s.display!='inline')o.push('cut '+e.textContent.slice(0,30));const r=e.getBoundingClientRect();if(r.right>innerWidth+1)o.push('off '+e.textContent.slice(0,30))});
          if(innerWidth<700){const B=[...document.querySelectorAll('[data-a]')].filter(e=>!e.closest('svg')).map(e=>[e,e.getBoundingClientRect()]);B.forEach(([e,r])=>{if(r.width&&(r.width<47.5||r.height<47.5))o.push('thumb '+(e.getAttribute('aria-label')||e.textContent).slice(0,40)+' '+Math.round(r.width)+'x'+Math.round(r.height))})}
          return[...new Set(o)].slice(0,12)}""")
        if o:print(name,o)
        c.close()
    b.close()
