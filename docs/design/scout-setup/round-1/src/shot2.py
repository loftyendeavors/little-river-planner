"""python3 shot2.py <folder>: the other states: Quiet, a refusal, a choice of one's own, stopping, on both devices."""
import sys,os
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.abspath(__file__));out=sys.argv[1];os.makedirs(out,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for dev in 'lp':
        g=b.new_page(viewport={'width':1731,'height':918} if dev=='l' else {'width':760,'height':920},device_scale_factor=1.5 if dev=='l' else 2);err=[];g.on('pageerror',lambda e:err.append(str(e)));g.goto('file://'+D+'/../scout-setup-3-press-it.html#'+dev);g.wait_for_function('window.ready')
        def pic(n):
            g.wait_for_function('!T.moving()',timeout=8000);g.wait_for_timeout(500);g.mouse.move(2,2);g.wait_for_timeout(120);g.locator('.app').screenshot(path=f'{out}/{dev}-{n}.png')
        k=lambda a:g.locator(f'.app [data-a="{a}"]:visible').last.click()
        k('alone');g.fill('[data-k=addr]','40 Hollow Oak Road, Millbrook');k('find');pic('q1-name');g.fill('[data-k=name]','Hollow Oak Farm');k('keepname');pic('q2-frosts');k('keepfrost');pic('q2b-need');g.fill('[data-k=fl]','May 12');g.press('[data-k=fl]','Tab');g.fill('[data-k=ff]','Oct 4');g.press('[data-k=ff]','Tab');g.wait_for_timeout(100);k('keepfrost');k('gk:none');k('keepground');pic('q3-garden');g.fill('[data-k=n]','8');g.press('[data-k=n]','Tab');g.wait_for_timeout(100);k('keepgarden');pic('q4-crops');[k('crop:'+c) for c in('tomato_cherry','kale','radish')];pic('q5-three');k('later');pic('q6-later');k('nottoday');pic('q7-nottoday');k('goon');k('quiet');pic('q8-wake');g.fill('[data-k=say]','zinn');g.wait_for_timeout(200);pic('q9-find');g.fill('[data-k=say]','');k('six');pic('q10-plan');k('plant');pic('q11-today')
        print(dev,err,g.evaluate('T.count()'));g.close()
    b.close()
