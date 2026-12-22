from shot import *
from PIL import Image, ImageDraw, ImageFont
F1='/tmp/lrf-work/scratch/node_modules/@fontsource-variable/instrument-sans/files/'
with sync_playwright() as p:
    b,pg,errs=open_(p, scale=2); ev=pg.evaluate; ims=[]
    def cap(n): pg.wait_for_timeout(500); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path=f'/tmp/cc/f{n}.png'); ims.append(f'/tmp/cc/f{n}.png')
    cap(0)
    ev("()=>LRFApp.select({type:'planting',id:'p0095'})"); pg.wait_for_timeout(400); r=ev("()=>{const c=document.querySelector('[data-tape=\"1\"] .knob').getBoundingClientRect();return [c.x+6,c.y-30]}")
    pg.mouse.move(*r); pg.mouse.down(); pg.mouse.move(r[0]+15,r[1],steps=5); cap(1); pg.keyboard.press('Escape'); pg.mouse.move(*r,steps=3); pg.mouse.up(); pg.wait_for_timeout(200)
    ev("()=>LRFMapEdit.open({bedId:LRFApp.state.engine.planting('p0107').bedId,field:'leTop'})"); pg.wait_for_timeout(700); el=pg.query_selector('#leForm') ; r=ev("()=>{const a=document.querySelector('#leForm').parentElement.getBoundingClientRect();return [a.x,a.y,a.width,Math.min(a.height,540)]}"); pg.screenshot(path='/tmp/cc/f2.png',clip=dict(zip(['x','y','width','height'],r))); ims.append('/tmp/cc/f2.png'); wide=r[2]; print(errs,r)
    lab=["Radish: one line of time, one bed, four figures under each","Tomato: a drip line being pulled; the figure under it follows","Edit layout: the bed top beside the bed’s width and length"]
    html="<body style='margin:0;background:#c9d8c8;font:600 17px Instrument Sans,Helvetica,Arial;color:#13241c'><div style='display:flex;gap:36px;padding:36px;align-items:flex-start'>"+"".join(f"<div style='width:{wide if i.endswith("f2.png") else 384}px'><p style='margin:0 0 14px;line-height:1.35;height:46px'>{t}</p><img src='file://{i}' style='width:100%;border-radius:20px;display:block;box-shadow:0 8px 24px #13241c22'></div>" for i,t in zip(ims,lab))+"</div>"
    open('/tmp/cc/f.html','w').write(html); c=b.new_context(viewport={'width':1300,'height':740},device_scale_factor=2); q=c.new_page(); q.goto('file:///tmp/cc/f.html'); q.wait_for_timeout(500); q.screenshot(path='/tmp/cc/Crop-card-round-5.png',full_page=True); b.close()
