from playwright.sync_api import sync_playwright
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"]); p=br.new_page(viewport={"width":1440,"height":900}); er=[]; p.on("pageerror",lambda e:er.append(str(e)[:300])); p.set_default_timeout(6000)
    p.goto('file:///tmp/sn/new.html'); p.wait_for_selector('.sn:not([hidden])',timeout=20000)
    b=lambda t:(p.locator('.sn button',has_text=t).first.click(),p.wait_for_timeout(700))
    p.fill('.sn-in >> nth=0','Test Farm'); p.fill('.sn-in >> nth=1','2027-05-12'); p.fill('.sn-in >> nth=2','2027-10-04'); b('Next'); b('Field'); p.wait_for_timeout(1500)
    st=lambda: p.evaluate("()=>[SN.place&&SN.place.x,SN.place&&SN.place.y,SN.place&&SN.place.rot].map(Math.round)")
    print('start',st()); r=p.locator('#snGhost .grab').first.bounding_box(); x,y=r['x']+r['width']/2,r['y']+r['height']/2
    p.mouse.move(x,y); p.mouse.down(); p.mouse.move(x-80,y+60,steps=6); p.mouse.up(); p.wait_for_timeout(900); print('dragged',st())
    r=p.locator('#snGhost .turn').first.bounding_box(); x,y=r['x']+r['width']/2,r['y']+r['height']/2
    p.mouse.move(x,y); p.mouse.down(); p.mouse.move(x+200,y+90,steps=8); p.mouse.up(); print('turned',st()); p.wait_for_timeout(1000); p.screenshot(path='/home/claude/work/shots/x1.png')
    b('Keep'); n=lambda:p.evaluate("()=>[LRFApp.state.plan.gardens.length,LRFApp.state.plan.beds.length,LRFApp.state.plan.plantings.length]"); p.wait_for_timeout(700); print('kept',n(),p.evaluate("()=>LRFApp.state.plan.beds[0].px.rot")); p.screenshot(path='/home/claude/work/shots/x2.png')
    b('Undo'); print('undone',n(),p.evaluate("()=>SN.step"));
    if p.evaluate("()=>SN.step")=='kind': b('Field')
    b('Keep'); b('Choose crops'); p.locator('.sn-crop').first.click(); b('Draw me'); b('Plant '); print('planted',n()); b('Undo the planting'); print('undone',n(),p.evaluate("()=>SN.step")); print(er)
    p.goto('file:///tmp/sn/new.html'); p.wait_for_selector('.sn:not([hidden])'); b('I have a plan'); print(p.evaluate("()=>[document.querySelector('.sn').hidden,document.body.className]")); p.screenshot(path='/home/claude/work/shots/x3.png'); print(er)
