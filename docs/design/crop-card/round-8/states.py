# states.py <out> [w] : the card in the states a grower meets, side by side
import sys
from shot import *
from PIL import Image
out=sys.argv[1]; phone=len(sys.argv)>2
Q="""(f)=>{const e=LRFApp.state.engine;const x=LRFApp.state.plan.plantings.find(p=>{const r=e.calc(p);return r&&eval(f)});return x&&x.id}"""
W=[("onion","r.c.id==='onion'",None),("carrot5","r.c.id==='carrot'&&p.rowsPerBed===4",None),("shared","p.bedLayout&&r.c.id==='tomato'",None),("part","r.c.id==='cabbage'&&p.ft",None),("tower","r.tw",None),("cane","r.c.id==='raspberry'&&!e.isSoilBed(r.b)",None),("all","p.id==='p0069'","[data-hook=gc-all]"),("more","p.id==='p0095'",".gc-worth"),("open",None,None)]
with sync_playwright() as p:
    b,pg,errs=open_(p,*( (390,844,2) if phone else (1707,860,2) ),**({'has_touch':True,'is_mobile':True} if phone else {})); ims=[]
    if phone: pg.evaluate("()=>document.getElementById('wkFull').click()"); pg.wait_for_timeout(700); pg.evaluate("()=>LRFApp.setView('map')"); pg.wait_for_timeout(400)
    for name,f,click in W:
        if f:
            i=pg.evaluate(Q,f)
            if not i: print('none',name); continue
            pg.evaluate("i=>{LRFApp.select(null);LRFApp.select({type:'planting',id:i})}",i)
        else: pg.evaluate("()=>{const e=LRFApp.state.engine;LRFApp.select(null);const bd=LRFApp.state.plan.beds.find(b=>e.isSoilBed(b)&&!e.plantingsIn(b.id).length)||LRFApp.state.plan.beds[14];LRFApp.select({type:'bed',id:bd.id})}")
        pg.wait_for_timeout(450)
        if click: pg.click(click); pg.wait_for_timeout(350)
        el=pg.query_selector('.lrf-card:has(> .gc)')
        if not el: print('no card',name); continue
        print(name, f and i, pg.evaluate("()=>{const c=document.querySelector('.gc');return [c.scrollHeight,c.parentElement.clientHeight]}"))
        el.screenshot(path='/tmp/cc/st.png'); ims.append(Image.open('/tmp/cc/st.png').copy())
    cols=5; rows=[ims[i:i+cols] for i in range(0,len(ims),cols)]; wmax=max(sum(i.width+20 for i in r) for r in rows); o=Image.new('RGB',(wmax,sum(max(i.height for i in r)+20 for r in rows)),'#bbb'); y=0
    for r in rows:
        x=0
        for i in r: o.paste(i,(x,y)); x+=i.width+20
        y+=max(i.height for i in r)+20
    o.save(out); print(errs); b.close()
