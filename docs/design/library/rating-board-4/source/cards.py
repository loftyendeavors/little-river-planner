import sys;sys.path.insert(0,'/tmp/mapw/src')
from app import run
from PIL import Image,ImageDraw
D='/home/claude/a-map/docs/design/library/rating-board-4/before/'
def s(g):
    w=lambda t=1000:g.wait_for_timeout(t)
    g.evaluate("LRFApp.setView('map');LRFApp.select(null)");w(1500)
    g.evaluate("LRFApp.select({type:'planting',id:LRFApp.state.plan.plantings.find(p=>p.bedId=='b21').id})");w(1200)
    r=g.evaluate("(()=>{const r=document.querySelector('.lrf-card').getBoundingClientRect();return[r.x,r.y,r.width,r.height]})()");print(r)
    g.screenshot(path='/tmp/mapw/k.png');i=Image.open('/tmp/mapw/k.png').convert('RGB').crop([int(v*2) for v in(r[0],r[1],r[0]+r[2],r[1]+r[3])]);i.save(D+'card.webp',quality=92);print(i.size)
run(1707,842,s,app='/tmp/mapw/cardapp',dpr=2)
def m(g):
    w=lambda t=1000:g.wait_for_timeout(t)
    if g.locator('#wkFull').count():g.evaluate("document.getElementById('wkFull').click()");w()
    g.evaluate("LRFApp.setView('map')");w(1500);g.screenshot(path='/tmp/mapw/m0.png');Image.open('/tmp/mapw/m0.png').convert('RGB').save(D+'phone.webp',quality=88)
    g.evaluate("LRFApp.select({type:'planting',id:LRFApp.state.plan.plantings.find(p=>p.bedId=='b21').id})");w(1500);g.screenshot(path='/tmp/mapw/m1.png')
    r=g.evaluate("(()=>{const r=document.querySelector('.lrf-card').getBoundingClientRect();return[r.x,r.y,r.width,r.height]})()");print(r)
run(390,844,m,app='/tmp/mapw/cardapp',dpr=2,mobile=True)
def b(g):
    g.wait_for_timeout(500)
    if g.locator('#wkFull').count():g.evaluate("document.getElementById('wkFull').click()");g.wait_for_timeout(900)
    g.evaluate("LRFApp.setView('map')");g.wait_for_timeout(1500);g.screenshot(path='/tmp/mapw/p1.png');Image.open('/tmp/mapw/p1.png').convert('RGB').save(D+'phone.webp',quality=88)
    g.evaluate("LRFApp.select({type:'planting',id:LRFApp.state.plan.plantings.find(p=>p.bedId=='b21').id})");g.wait_for_timeout(1500);g.screenshot(path='/tmp/mapw/p2.png');Image.open('/tmp/mapw/p2.png').convert('RGB').save(D+'phone-bed.webp',quality=88)
run(390,844,b,dpr=2,mobile=True)
