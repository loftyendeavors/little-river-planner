from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page(viewport={'width':1707,'height':842});g.on('pageerror',lambda e:print('ERR',e));g.goto('file:///tmp/succ-out/press.html');g.wait_for_timeout(900)
    H=lambda:g.evaluate("()=>document.querySelector('.hl h2').textContent+' / rows '+document.querySelectorAll('.br9').length+' / plan '+T.L.length")
    def at(k):
        q=g.locator(f'[data-bed="{k}"]').first.bounding_box();g.mouse.move(q['x']+q['width']/2,q['y']+q['height']/2);g.wait_for_timeout(600);return q
    print(H());q=at('Front Field Extension 1');print('point',H());g.screenshot(path='/tmp/succ-out/hov.png');g.mouse.click(q['x']+q['width']/2,q['y']+q['height']/2);g.wait_for_timeout(600);print('press',H());g.mouse.move(800,20);g.wait_for_timeout(500);print('away',H())
    q=at('Front Field South 1');g.mouse.click(q['x']+q['width']/2,q['y']+q['height']/2);g.wait_for_timeout(400);print('taken',g.locator('.ts9').inner_text())
    g.locator('.wk9.none').first.click() if g.locator('.wk9.none').count() else None;g.wait_for_timeout(300);print('week',H())
    m=b.new_context(viewport={'width':390,'height':844},is_mobile=True,has_touch=True).new_page();m.goto('file:///tmp/succ-out/press.html');m.wait_for_timeout(900);m.locator('[data-a=do]').tap();m.wait_for_timeout(700);m.screenshot(path='/tmp/succ-out/ph.png');m.locator('[data-a=undo]').tap();m.wait_for_timeout(500);print('phone undo',m.locator('.hh').inner_text());b.close()
