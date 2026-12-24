from prep import *
with sync_playwright() as pw:
    b,p=boot(pw,390,844,2,now='2027-07-05T12:05:00Z',phone=True);p.evaluate(CATCH);p.clock.run_for(2500);p.screenshot(path='x_today.jpg',type='jpeg')
    p.evaluate("LRFWalkView.open('g-production-house-a')");p.clock.run_for(800);p.get_by_text('How do the plants look?').first.tap();p.clock.run_for(900)
    def bs():return p.evaluate("[...document.querySelectorAll('[data-hook=walk] button')].filter(b=>b.getClientRects().length).map(b=>(b.innerText||b.getAttribute('aria-label')||'').replace(/\\n/g,'/'))")
    seq=['Lush','*','*','*','*','*','*','*']
    for i,a in enumerate(seq):
        if a!='*':p.locator('[data-hook=walk] button:visible',has_text=a).first.tap();p.clock.run_for(900);p.wait_for_timeout(200)
        p.screenshot(path=f'x{i}.jpg',type='jpeg');l=bs();print(i,l)
        last=p.locator('[data-hook=walk] button:visible').last
        try:last.tap(timeout=1500)
        except Exception as e:print('no',str(e)[:80]);break
        p.clock.run_for(1000);p.wait_for_timeout(250)
    print(p.errs);b.close()
    # the harvest by Scout
    b,p=boot(pw,390,844,2,now='2027-07-05T12:05:00Z',phone=True);p.evaluate(CATCH);p.clock.run_for(2500);p.get_by_role('button',name='Scout').first.tap();p.clock.run_for(1200)
    i=p.locator('input[placeholder*=Scout]:visible,textarea:visible').first
    for n,t in (('y1','I picked 22 lb of cucumbers in Cuke Tunnel bed 1'),):
        i.fill(t);i.press('Enter');p.clock.run_for(2500);p.wait_for_timeout(300);p.screenshot(path=n+'.jpg',type='jpeg')
    print(p.evaluate("[...document.querySelectorAll('button')].filter(b=>b.getClientRects().length).map(b=>b.innerText.trim()).filter(Boolean).slice(0,60)"))
    for w in('Confirm','Yes','Save','Record'):
        c=p.locator('button:visible',has_text=w)
        if c.count():print('press',c.first.inner_text());c.first.tap();break
    p.clock.run_for(2500);p.wait_for_timeout(300);p.screenshot(path='y2.jpg',type='jpeg');b.close()
