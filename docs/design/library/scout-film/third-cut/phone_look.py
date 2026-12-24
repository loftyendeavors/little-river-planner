from rig import *
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c=b.new_context(viewport={'width':1400,'height':1000},device_scale_factor=1);p=c.new_page();p.on('pageerror',lambda e:print('E',e))
    p.goto(f'http://127.0.0.1:{serve("/tmp/real/pl5")}/Phone-layout-round-5.html');p.wait_for_timeout(1500);p.screenshot(path='pl.jpg',type='jpeg');print(p.evaluate("[document.body.innerText.slice(0,900),document.documentElement.scrollHeight,[...document.querySelectorAll('body *')].slice(0,40).map(e=>e.tagName+'.'+e.className+'#'+e.id).join(' ')]"));b.close()
