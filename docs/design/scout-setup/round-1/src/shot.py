"""python3 shot.py l|p <folder>: walks the page with the mouse and pictures every screen."""
import sys,os
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.abspath(__file__));dev,out=sys.argv[1:3];os.makedirs(out,exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);W=(1731,918) if dev=='l' else (430,920)
    if dev=='p':W=(760,920)
    g=b.new_page(viewport={'width':W[0],'height':W[1]},device_scale_factor=1.5 if dev=='l' else 2);err=[];g.on('pageerror',lambda e:err.append(str(e)));g.goto('file://'+D+'/../scout-setup-3-press-it.html#'+dev);g.wait_for_function('window.ready')
    def pic(n):
        g.wait_for_function('!T.moving()',timeout=8000);g.wait_for_timeout(500);g.mouse.move(2,2);g.wait_for_timeout(120);g.locator('.app').screenshot(path=f'{out}/{n}.png')
    k=lambda a:g.locator(f'.app [data-a="{a}"]:visible').last.click()
    pic('0-hi');k('start');pic('1-place');g.fill('[data-k=addr]','40 Hollow Oak Road, Millbrook');k('find');pic('2-found');k('keepname');pic('3-frosts');k('keepfrost');pic('4-ground');k('gk:sketch');pic('4b-sketch');k('keepground');g.fill('[data-k=len]','48');pic('4c-size');k('back:ground');k('gk:air');k('keepground');pic('5-garden');k('keepgarden');pic('6-crops');k('six');pic('7-plan');k('plant');pic('8-today');k('gotall');pic('9-next')
    print(err,g.evaluate('T.count()'));b.close()
