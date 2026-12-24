from shot import *
with sync_playwright() as p:
    b,pg,errs=open_(p,390,844,2,has_touch=True,is_mobile=True); ev=pg.evaluate
    pg.wait_for_timeout(800); pg.evaluate("()=>document.getElementById('wkFull').click()"); pg.wait_for_timeout(700); print(ev("()=>document.body.className+' '+LRFApp.state.view+' '+innerWidth")); ev("()=>LRFApp.setView('map')"); pg.wait_for_timeout(500); ev("()=>LRFApp.select({type:'planting',id:'p0095'})"); pg.wait_for_timeout(700)
    r=ev("()=>{const n=document.querySelector('[data-tape=\"1\"]');n.scrollIntoView({block:'center'});const g=n.querySelector('.grab').getBoundingClientRect(),c=document.querySelector('.gc').getBoundingClientRect();return [g.x,g.y,g.width,g.height,c.width,document.documentElement.scrollWidth]}"); print('grab',r)
    k0=ev("()=>LRFApp.contentKey()"); s=pg.context.new_cdp_session(pg); x,y=r[0]+r[2]/2,r[1]+r[3]/2
    s.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
    for i in range(1,8): s.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y+i*3}]}); pg.wait_for_timeout(30)
    pg.screenshot(path='/tmp/cc/phone.png'); s.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]}); pg.wait_for_timeout(300)
    print(ev("()=>LRFApp.state.engine.planting('p0095').tapeAt")); ev("()=>LRFApp.undo()"); pg.wait_for_timeout(100); print('undone',ev("()=>LRFApp.contentKey()")==k0, errs); b.close()
    b,pg,errs=open_(p,1707,860,1); pg.evaluate("()=>LRFApp.setView('timeline')"); pg.wait_for_timeout(800); pg.evaluate("()=>LRFApp.select({type:'planting',id:'p0107'})"); pg.wait_for_timeout(700); pg.screenshot(path='/tmp/cc/timeline.png'); print(errs); b.close()
