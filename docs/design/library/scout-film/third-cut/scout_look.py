from prep import *;import clim
with sync_playwright() as pw:
    b,p=boot(pw,1600,1000,now='2027-07-05T11:40:00Z');clim.link(p);p.evaluate(CATCH);p.clock.run_for(2500)
    p.evaluate("LRFApp.setView('climate')")
    for i in range(12):p.clock.run_for(700);p.wait_for_timeout(200)
    p.screenshot(path='c1.jpg',type='jpeg',full_page=True);print(p.evaluate("document.querySelector('#climateView').innerText.slice(0,1500)"))
    p.evaluate("()=>[...document.querySelectorAll('#clCards .cl-name')].find(b=>b.textContent.includes('House A')).click()")
    for i in range(8):p.clock.run_for(700);p.wait_for_timeout(200)
    p.screenshot(path='c2.jpg',type='jpeg');print(p.evaluate("[document.querySelector('#climateView').innerText.slice(0,2500),document.querySelector('#climateView').scrollHeight]"),p.errs);b.close()
