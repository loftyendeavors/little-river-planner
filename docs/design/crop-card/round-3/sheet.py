import sys
from shot import *
from PIL import Image
picks=sys.argv[2:]; out=sys.argv[1]; full='--full' in picks; picks=[x for x in picks if x!='--full']
with sync_playwright() as p:
    b,pg,errs=open_(p, h=1300 if full else 860, scale=2); ims=[]
    for k,a in enumerate(picks):
        crop,bed=a.split(','); i=pg.evaluate("""([c,b])=>{const e=LRFApp.state.engine,q=LRFApp.state.plan.plantings.filter(p=>p.cropId.startsWith(c)&&(!b||p.bedId.includes(b))&&(b||e.isSoilBed(e.calc(p).b)));return (q[Math.floor(q.length/2)]||q[0]||{}).id}""",[crop,bed]); 
        pg.evaluate("i=>LRFApp.select({type:'planting',id:i})",i); pg.wait_for_timeout(450); el=pg.query_selector('.lrf-card:has(> .cc)'); print(a,i,pg.evaluate("()=>{const c=document.querySelector('.cc');return [c.scrollHeight,c.parentElement.clientHeight]}")); el.screenshot(path=f'/tmp/cc/s{k}.png'); ims.append(Image.open(f'/tmp/cc/s{k}.png'))
    o=Image.new('RGB',(sum(i.width for i in ims)+20*(len(ims)-1),max(i.height for i in ims)),'#bbb'); x=0
    for i in ims: o.paste(i,(x,0)); x+=i.width+20
    o.save(out); print(errs); b.close()
