from rig import *
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True);p=c.new_page();p.on('pageerror',lambda e:print('E',e))
    p.goto(f'http://127.0.0.1:{serve("/tmp/real/walk11")}/');p.wait_for_timeout(1500);p.screenshot(path='z0.jpg',type='jpeg')
    print(p.evaluate("document.body.innerText.slice(0,700)"))
    n=p.locator('.try button');print(n.count(),[n.nth(i).inner_text() for i in range(n.count())])
    for i in range(1,n.count()):
        n.nth(i).evaluate('e=>e.click()');p.wait_for_timeout(700);p.screenshot(path=f'z{i}.jpg',type='jpeg')
    b.close()
