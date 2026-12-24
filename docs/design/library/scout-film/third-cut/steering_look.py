import sys;sys.path.insert(0,'/tmp/real')
from rig import *
D='/home/claude/live/docs/design'
with sync_playwright() as pw:
    b,p=boot(pw,390,844,2,now='2027-07-05T13:00:00Z',phone=True)
    p.screenshot(path='/tmp/real/p_today.jpg',type='jpeg');
    p.evaluate("LRFWalkView.open('g-production-house-a')");p.clock.run_for(1500);p.wait_for_timeout(600);p.screenshot(path='/tmp/real/p_w0.jpg',type='jpeg')
    print(p.evaluate("[...document.querySelectorAll('[data-hook=walk] button')].map(b=>b.innerText.replace(/\\n/g,'/')).slice(0,30)"))
    print(p.errs);b.close()
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);port=serve(D)
    for n,w,h in [('HouseA',1440,1000),('Water',1440,1000),('Feed',1440,1000),('PhoneHouse',430,932),('PhoneWater',430,932),('Dashboard',1440,1000),('TheMap',1440,1000)]:
        x=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1);x.goto(f'http://127.0.0.1:{port}/water-and-steering/{n}.dc.html');x.wait_for_timeout(2500)
        print(n,x.evaluate('[document.documentElement.scrollWidth,document.documentElement.scrollHeight]'));x.screenshot(path=f'/tmp/real/b_{n}.png',full_page=True);x.close()
    b.close()
