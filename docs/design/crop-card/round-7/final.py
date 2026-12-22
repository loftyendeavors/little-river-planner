# final.py : the picture that is sent, six cards at one size, one height
from shot import *
with sync_playwright() as p:
    b,pg,errs=open_(p, scale=2, h=1100); ev=pg.evaluate; ims=[]
    def cap(n): pg.wait_for_timeout(500); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path=f'/tmp/cc/f{n}.png',animations='allow'); ims.append(f'/tmp/cc/f{n}.png')
    sel=lambda i:(ev("i=>{LRFApp.select(null);LRFApp.select({type:'planting',id:i})}",i),pg.wait_for_timeout(500)); find=lambda f:ev("f=>{const e=LRFApp.state.engine;const x=LRFApp.state.plan.plantings.find(p=>{const r=e.calc(p);return r&&eval(f)});return x&&x.id}",f)
    pg.mouse.move(5,5); cap(0)
    sel('p0095'); r=ev("()=>{const c=document.querySelector('[data-tape=\"1\"] .knob').getBoundingClientRect();return [c.x+6,c.y-30]}")
    pg.mouse.move(*r); pg.mouse.down(); pg.mouse.move(r[0]+16,r[1],steps=5); cap(1); pg.mouse.move(*r,steps=3); pg.mouse.up(); pg.mouse.move(5,5)
    sel(find("r.c.id==='lettuce_head'&&e.isSoilBed(r.b)")); cap(2)
    sel(find("r.c.id==='raspberry'&&!e.isSoilBed(r.b)")); cap(3)
    sel(find("r.tw")); cap(4)
    sel('p0069'); pg.click('[data-hook=gc-all]'); pg.mouse.move(5,5); cap(5); print(errs, ev("()=>LRFApp.contentKey()")[:12])
    lab=["Radish: the bed is white in both pictures, the crop is the only colour","Tomato, a drip line being pulled. The bed-top warning is in Scout’s line now","Lettuce: pale crops can be seen","Raspberries in pots, on the same plate","A tower, the same way","“Sowing 3 of 9” pressed: every sowing"]
    html="<body style='margin:0;background:#c9d8c8;font:600 17px Instrument Sans,Helvetica,Arial;color:#13241c'><div style='display:grid;grid-template-columns:repeat(3,384px);gap:36px;padding:36px;align-items:start'>"+"".join(f"<div><p style='margin:0 0 14px;line-height:1.35;height:46px'>{t}</p><img src='file://{i}' style='width:100%;border-radius:20px;display:block;box-shadow:0 8px 24px #13241c22'></div>" for i,t in zip(ims,lab))+"</div>"
    open('/tmp/cc/f.html','w').write(html); c=b.new_context(viewport={'width':1296,'height':900},device_scale_factor=2); q=c.new_page(); q.goto('file:///tmp/cc/f.html'); q.wait_for_timeout(500); q.screenshot(path='/tmp/cc/Crop-card-round-7.png',full_page=True); b.close()
