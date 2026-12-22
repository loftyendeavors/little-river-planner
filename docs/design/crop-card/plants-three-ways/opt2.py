import sys; sys.path.insert(0,'/home/claude/kit')
src=open('/tmp/opt/opt.py').read().split("OP=[")[0]; exec(src)
from shot import open_
def lying(c,W=352):
    global uid; uid+=1; name,sub,top,n,sp,ir,t,col,_=c; H=138; y0=26; bh=100; k=bh/top; x0=50; R=rows(top,n,sp); Y=lambda v:y0+v*k; ts=tapes(R,sp,t); end=W-58
    g=f'<rect x="{x0}" y="{y0}" width="{W}" height="{bh}" rx="8" fill="#fff" filter="url(#s{uid})"/>'
    st=ir*k; r=max(1.5,min(ir,sp)*k*.36); 
    if ts: r=max(1.5,min(r,min(abs(o) for y,o in ts)*k-1.8))
    first=x0+max(r+6,st/2); g+=f'<defs><linearGradient id="w{uid}"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#fff"/></linearGradient></defs>'
    for v in R:
        x=first; g+=f'<line x1="{x0+5}" x2="{end}" y1="{Y(v)}" y2="{Y(v)}" stroke="{col}" stroke-width="1.5" opacity=".3"/>'
        while x<end+r: g+=f'<circle cx="{x:.2f}" cy="{Y(v):.2f}" r="{r:.2f}" fill="{col}"/>'; x+=st
    for y,o in ts: g+=f'<line x1="{x0-12}" x2="{end}" y1="{Y(y)}" y2="{Y(y)}" stroke="{BLUE}" stroke-width="1.75"/>'
    g+=f'<rect x="{end-30}" y="{y0+1}" width="30" height="{bh-2}" fill="url(#w{uid})"/><rect x="{end}" y="{y0+1}" width="60" height="{bh-2}" fill="#fff"/>'
    for y,o in ts: g+=f'<circle cx="{x0-13}" cy="{Y(y)}" r="5" fill="{BLUE}" stroke="{FLOOR}" stroke-width="2"/>'+T(x0-22,Y(y)+4,f'{abs(o):g} in',BLUE,'end')
    a=first; 
    while a<x0+30: a+=st
    b=a+st
    if st>=14: g+=arr(a,15,b,15)+T(b+7,19,f'{ir} in',INK,'start')
    else: g+=f'<path d="M{a-10} 15L{a} 15M{a-4} 12L{a} 15L{a-4} 18M{b+10} 15L{b} 15M{b+4} 12L{b} 15L{b+4} 18" stroke="{INK}" stroke-width="1.25" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'+T(b+16,19,f'{ir} in',INK,'start')
    j=0; g+=arr(end+12,Y(R[j]),end+12,Y(R[j+1]))+T(end+18,(Y(R[j])+Y(R[j+1]))/2+4,f'{sp} in',INK,'start'); return plate(H,g,uid)
E_=[('p0069',('Radish','',42,3,6,3,[2,2,2],'#1f453a',None)),('LET',('Lettuce','',42,4,12,10,'mid','#97b076',None)),('p0008',('Tomato','',42,2,20,16,'pair','#c4866a',None))]
with sync_playwright() as p:
    b,pg,errs=open_(p,scale=2,h=1000); ims=[]
    for i,(pid,c) in enumerate(E_):
        r=pg.evaluate("""([id,svg])=>{const e=LRFApp.state.engine,P=LRFApp.state.plan.plantings;if(id==='LET')id=P.find(p=>p.cropId==='lettuce_head'&&e.isSoilBed(e.calc(p).b)).id;LRFApp.select(null);LRFApp.select({type:'planting',id});const x=e.calc(e.planting(id));return [id,x.rowSp,x.rows,x.inRow,x.b.w,e.cropColor(x.c),[...document.querySelectorAll('.wet')].map(n=>n.textContent).join()]}""",[pid,'']); print(r)
        c=c[:7]+(pg.evaluate("()=>document.querySelector('.gc-plan .crop circle').getAttribute('fill')"),None)
        pg.wait_for_timeout(500); pg.evaluate("s=>{document.querySelector('.gc-plan').innerHTML=s}",lying(c)); pg.wait_for_timeout(150); f=f'/tmp/opt/c{i}.png'; pg.query_selector('.lrf-card:has(> .gc)').screenshot(path=f); ims.append(f)
    b.close(); b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    h='<h2>1. The bed lying down, to scale (recommended)</h2><p>Rows run along the bed, as you walk it. Every plant at its true spacing, no plant cut in half. Drip lines run the length and are pulled by their knobs at the bed’s end.</p><div class=g>'+''.join(f'<img src="file://{f}">' for f in ims)+'</div>'
    for t,d,f in [('2. The bed from its end','Best for where the drip lies. Cannot show spacing in the row.',endon),('3. As now, with rows as solid strips','Tidier than the dots, but still a short slice of the bed and not to scale along the row.',bands)]: h+=f'<h2>{t}</h2><p>{d}</p><div class=g>'+''.join(f'<div>{f(c)}</div>' for _,c in E_)+'</div>'
    font=glob.glob('/tmp/lrf-work/scratch/node_modules/@fontsource-variable/instrument-sans/files/*latin-wght-normal.woff2')[0]
    open('o2.html','w').write(f"<style>@font-face{{font-family:IS;src:url(data:font/woff2;base64,{base64.b64encode(open(font,'rb').read()).decode()});font-weight:400 700}}body{{margin:0;padding:36px;background:#dfe6df;font:500 15px IS;color:#13241c}}h2{{font:700 24px IS;margin:40px 0 4px}}h2:first-of-type{{margin-top:0}}p{{margin:0 0 18px;color:#36453d}}.g{{display:grid;grid-template-columns:repeat(3,384px);gap:28px;justify-items:center}}img{{width:384px;border-radius:20px;box-shadow:0 8px 24px #13241c22}}svg text{{font:600 11px IS}}svg{{display:block}}</style>"+h)
    g=b.new_page(viewport={'width':1280,'height':800},device_scale_factor=2); g.goto('file:///tmp/opt/o2.html'); g.wait_for_timeout(500); g.screenshot(path='Crop-card-plants-three-ways.png',full_page=True); b.close()
