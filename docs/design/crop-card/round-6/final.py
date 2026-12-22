from shot import *
from PIL import Image, ImageDraw, ImageFont
F1='/tmp/lrf-work/scratch/node_modules/@fontsource-variable/instrument-sans/files/'
with sync_playwright() as p:
    b,pg,errs=open_(p, scale=2); ev=pg.evaluate; ims=[]
    def cap(n): pg.wait_for_timeout(500); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path=f'/tmp/cc/f{n}.png'); ims.append(f'/tmp/cc/f{n}.png')
    cap(0)
    ev("()=>LRFApp.select({type:'planting',id:'p0095'})"); pg.wait_for_timeout(400); r=ev("()=>{const c=document.querySelector('[data-tape=\"1\"] .knob').getBoundingClientRect();return [c.x+6,c.y-30]}")
    pg.mouse.move(*r); pg.mouse.down(); pg.mouse.move(r[0]+15,r[1],steps=5); cap(1); pg.keyboard.press('Escape'); pg.mouse.move(*r,steps=3); pg.mouse.up(); pg.wait_for_timeout(200)
    ev("()=>{LRFApp.undo();LRFApp.select({type:'planting',id:'p0069'})}"); pg.wait_for_timeout(300); pg.set_viewport_size({'width':1707,'height':1500}); ev("()=>LRFApp.select({type:'planting',id:'p0095'})"); pg.wait_for_timeout(300); pg.click('.gc-worth'); pg.mouse.move(5,5); cap(2); wide=384; print(errs)
    lab=["Radish: each plant with its room, each line measured from its row","Tomato: a line being pulled; Scout offers the day that is right","“$612 102 lb” pressed: every figure once, and the steps to record"]
    html="<body style='margin:0;background:#c9d8c8;font:600 17px Instrument Sans,Helvetica,Arial;color:#13241c'><div style='display:flex;gap:36px;padding:36px;align-items:flex-start'>"+"".join(f"<div style='width:{wide if i.endswith("f2.png") else 384}px'><p style='margin:0 0 14px;line-height:1.35;height:46px'>{t}</p><img src='file://{i}' style='width:100%;border-radius:20px;display:block;box-shadow:0 8px 24px #13241c22'></div>" for i,t in zip(ims,lab))+"</div>"
    open('/tmp/cc/f.html','w').write(html); c=b.new_context(viewport={'width':1300,'height':900},device_scale_factor=2); q=c.new_page(); q.goto('file:///tmp/cc/f.html'); q.wait_for_timeout(500); q.screenshot(path='/tmp/cc/Crop-card-round-6.png',full_page=True); b.close()
