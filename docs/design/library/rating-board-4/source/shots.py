import sys;sys.path.insert(0,'/tmp/mapw/src')
from app import run
from PIL import Image
D='/home/claude/a-map/docs/design/library/rating-board-4/before/'
def s(g):
    w=lambda t=1200:g.wait_for_timeout(t)
    def sh(n):g.mouse.move(850,3);g.evaluate("document.getElementById(\"tip\").hidden=true");w(200);g.screenshot(path='/tmp/mapw/b.png');Image.open('/tmp/mapw/b.png').convert('RGB').resize((1707,842),Image.LANCZOS).save(D+n+'.webp',quality=90,method=6)
    g.evaluate("LRFApp.setView('map');LRFApp.select(null)");w(2000);sh('season')
    g.get_by_text('Carrots',exact=True).first.click();w(1500);sh('place');g.keyboard.press('Escape');w()
    g.evaluate("LRFApp.select({type:'bed',id:'b13'})");w();sh('open');g.evaluate("LRFApp.select(null)");w(600)
    g.locator('button:has-text("Whole season")').last.click();w(500);g.get_by_text('On this date').last.click();w(1500)
    g.evaluate("LRFMap.fitGarden('g2')");w(1500);g.evaluate("LRFApp.select({type:'planting',id:LRFApp.state.plan.plantings.find(p=>p.bedId=='b21').id})");w(1500);sh('close')
run(1707,842,s,dpr=2)
