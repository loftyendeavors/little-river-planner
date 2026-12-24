from recorder import *;from times import *
from prep import boot,CATCH;import clim
from playwright.sync_api import sync_playwright
which=sys.argv[1:]
SEED='''()=>{const A=LRFApp;try{window.__inv=JSON.stringify(Object.keys(A.state)).slice(0,300)}catch(e){}}'''
def start(pw,phone,now,clim_=True,s=None):
    b,p=boot(pw,390 if phone else 1600,844 if phone else 900,s or (2.5 if phone else 1.6),now=now,phone=phone);p.set_default_timeout(6000)
    if clim_:clim.link(p)
    p.add_style_tag(content='*{-webkit-tap-highlight-color:transparent!important}');p.evaluate(CATCH);off(p,2.5);p.clock.pause_at(p.evaluate('Date.now()')/1000+.5);return b,p
def map_(pw):
    b,p=start(pw,False,'2027-07-05T11:40:00Z',s=2);r=Rec('map',p,0);r.snap();r.hold(6);r.save();b.close()
def end(pw):
    b,p=start(pw,False,'2027-07-05T11:40:00Z',s=1.6);p.evaluate("document.querySelector('.lib-close,[aria-label*=\"library\" i]')");r=Rec('end',p,96.);r.snap()
    p.locator('button:visible',has_text='Play season').first.click();r.live(101.2);r.save();b.close()
def today(pw):
    b,p=start(pw,True,'2027-07-05T11:42:00Z');r=Rec('today',p,at('m1',-.6));r.snap();r.hold(at('m1',1.2))
    r.hold(10.4);r.save();b.close()
def scout(pw):
    b,p=start(pw,True,'2027-07-05T12:05:00Z');r=Rec('scout',p,9.9);r.snap()
    r.press(p.get_by_role('button',name='Scout').first,10.15);r.to(10.7);i=p.locator('input[placeholder*=Scout]:visible,textarea:visible').first
    words=[('I',0),(' picked',.12),(' 22',.5),(' lb',1.0),(' of cucumbers',1.35),(' in Cuke',2.5),(' Tunnel',2.85),(' bed',3.4),(' 1',3.7)];s=''
    i.focus()
    for w,d in words:r.hold(at('h2',d+.1));s+=w;i.fill(s)
    r.to(en('h2',.15));i.press('Enter');r.to(20.0,1.2)
    for n in range(3):p.wait_for_timeout(60)
    r.press(p.locator('button:visible',has_text='Record harvest').first,at('h3',.12));p.wait_for_timeout(150);r.to(at('m3',1.5),1.2);r.save();b.close()
def climate(pw):
    vent={"mode":"5-STEP","man":0,"st":4,"p1":7,"p2":15,"p3":25,"p4":50,"p5":99,"threshold":1,"openTime":90,"rainOR":1,"wind1OR":1,"wind2OR":0}
    clim.service["propose"]={"ok":True,"say":"House A vents start to open at 76°F, not 84°F","confirm":"a vent3=st:4","change":{"id":"c1","status":"proposed"}}
    clim.service.update({"crop":{"a":{"key":"tomato","name":"tomatoes","sun":1,"sky":"Bright"}},"prog_by_house":{"a":{"daysp":72,"nitsp":67,"difsp":67}}})
    b,p=start(pw,False,'2027-07-05T11:40:00Z',s=2);p.evaluate("LRFApp.setView('climate')")
    for i in range(8):p.clock.run_for(500);p.wait_for_timeout(120)
    off(p,1);r=Rec('climate',p,at('m3',.3));r.snap()
    r.press(p.locator('#climateView button:visible').get_by_text('House A',exact=True).first,at('m3',1.9),tap=False);r.to(at('m3',4.8),1.3)
    H=lambda t:p.locator('.cl-house button:visible',has_text=t).first
    r.press(H('Controls'),at('m3',5.0),tap=False);r.press(H('Use it'),at('h4',.12),tap=False);r.live(at('h4',.7))
    while not H('Send to House A').is_enabled() and r.t<34:r.live(r.t+.05)
    print('send ready at',round(r.t,2));r.press(H('Send to House A'),max(r.t,32.3),tap=False);clim.service["modes"]={"vent3":vent,"vent4":vent};r.live(at('m4',.6));r.to(35.6,1.0);r.save();print(clim.service['sent']);b.close()
def walk(pw):
    b,p=start(pw,True,'2027-07-05T12:20:00Z',False);p.evaluate("LRFWalkView.open('g-production-house-a')");off(p,1.5)
    W=lambda t:p.locator('[data-hook=walk] button:visible',has_text=t).first
    p.locator('[data-hook=walk]').get_by_text('How do the plants look?').first.tap();off(p,1.5);r=Rec('walk',p,at('h5',.7));r.snap()
    r.press(W('Lush'),at('h6',1.75));r.press(W('Next'),at('m6',1.35));r.press(W('None of these'),at('m6',2.0))
    for w,d in(('13',.25),('14',1.0),('13',1.85)):
        r.press(W(w),at('h7',d));r.press(p.locator('[data-hook=walk] button:visible').last,at('h7',d+.42))
    r.to(at('m7',.9));r.save();b.close()
def lever(pw):
    vent={"mode":"5-STEP","man":0,"st":3,"p1":7,"p2":15,"p3":25,"p4":50,"p5":99,"threshold":1,"openTime":90,"rainOR":1,"wind1OR":1,"wind2OR":0}
    clim.service.update({"open":False,"crop":{"a":{"key":"tomato","name":"tomatoes","sun":1,"sky":"Bright","walk":{"lean":1,"saw":"The full-size tomatoes looked lush"}}},"can_extra":["steer","pilot"],"modes":{"steer":{"lean":0,"speed":0},"vent3":vent,"vent4":vent},"prog_by_house":{"a":{"daysp":72,"nitsp":67,"difsp":67}}})
    b,p=start(pw,False,'2027-07-05T11:40:00Z',s=2.4);p.evaluate("LRFApp.setView('climate')")
    for i in range(8):p.clock.run_for(500);p.wait_for_timeout(120)
    p.locator('#climateView button:visible').get_by_text('House A',exact=True).first.click();off(p,1.5);p.locator('#climateView button:visible',has_text='Controls').first.click();off(p,1.5)
    t0=M0+5*SHOT;r=Rec('lever',p,t0-.3);r.snap();H=lambda t:p.locator('.cl-house button:visible',has_text=t).first
    r.press(H('Steer'),t0+.35,tap=False);r.to(t0+.95);s=p.locator('.cl-house [data-hook=climate-steering]:visible').first;bb=s.bounding_box();print(bb)
    r.press(s.locator('button[aria-label^="Balance: 1 step to fruit"]').first,t0+1.35,tap=False);r.to(t0+SHOT+1.2,1.);print(s.inner_text());r.save(box=bb);b.close()
def jobs(pw):
    """Scout's jobs screen, filmed from its own branch (scout-day-guide, b9b0925) on the same plan"""
    import rig;from playwright.sync_api import sync_playwright
    b,p=boot(pw,390,844,2.5,now='2027-07-05T11:42:00Z',phone=True,d='/tmp/real2/site');p.set_default_timeout(6000);p.add_style_tag(content='*{-webkit-tap-highlight-color:transparent!important}');p.evaluate(CATCH);off(p,2.5);p.clock.pause_at(p.evaluate('Date.now()')/1000+.5)
    t0=M0+SHOT;r=Rec('jobs',p,t0-.3);r.snap();K=lambda k:p.locator(f'[data-hook={k}]').first
    r.press(K('guide-start'),t0+.4);r.live(t0+1.75);r.press(K('guide-yes'),t0+1.85);r.live(t0+SHOT+.5);r.save();b.close()
S=dict(jobs=jobs,map=map_,end=end,today=today,scout=scout,climate=climate,walk=walk,lever=lever)
with sync_playwright() as pw:
    for w in which:S[w](pw)
