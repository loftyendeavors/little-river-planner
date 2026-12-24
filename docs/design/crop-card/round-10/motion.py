# motion.py : what moves, frame by frame, and nothing where the computer asks for less; the head with a photo in it
from shot import *
from PIL import Image
def frames(pg, act, probe, n=6):
    return pg.evaluate("""async([act,probe,n])=>{const f=()=>new Promise(r=>requestAnimationFrame(r));eval(act);await f();const out=[],t0=performance.now();while(performance.now()-t0<330){await f();out.push([Math.round(performance.now()-t0),eval(probe)])}return out.filter((_,i)=>i%Math.max(1,Math.floor(out.length/n))==0)}""",[act,probe,n])
with sync_playwright() as p:
    b,pg,errs=open_(p,scale=2)
    H="Math.round(document.querySelector('.lrf-card').getBoundingClientRect().height)"
    print('sowings open, card height', frames(pg,"document.querySelector('[data-hook=gc-all]').click()",H)); pg.wait_for_timeout(300)
    print('and shut', frames(pg,"document.querySelector('[data-hook=gc-all]').click()",H)); pg.wait_for_timeout(300)
    print('next sowing, bar left', frames(pg,"document.querySelector('[aria-label=\"The next sowing\"]').click()","Math.round(document.querySelector('.gc-bar').getBoundingClientRect().left)")); pg.wait_for_timeout(300)
    print('figures panel, scroll', frames(pg,"document.querySelector('.gc-worth').click()","Math.round(document.querySelector('.lrf-card').scrollTop)")); pg.wait_for_timeout(600)
    print('scroll at rest', pg.evaluate("()=>{const c=document.querySelector('.lrf-card');return [c.scrollTop,document.querySelector('.gc-more').getBoundingClientRect().top-c.getBoundingClientRect().top]}"))
    print('another crop, picture opacity', frames(pg,"LRFApp.select({type:'planting',id:'p0095'})","+(+getComputedStyle(document.querySelector('.gc-year')).opacity).toFixed(2)")); pg.wait_for_timeout(300)
    # photos (the made-up farm's own test pictures stand in)
    pics=json.load(open('/tmp/lrf-work/app/data/thumbs.json')); pics=pics.get('thumbs',pics); v=[x for x in pics.values() if isinstance(x,str)][:4]; print(len(v))
    ims=[]
    for i,u in zip(['p0069','p0095','p0034','p0001'],v):
        pg.evaluate("([i,u])=>{const q=LRFApp.state.engine.planting(i);LRFThumbs.putAll({[q.varietyId]:u});LRFApp.select(null);LRFApp.select({type:'planting',id:i})}",[i,u]); pg.wait_for_timeout(600); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path='/tmp/x.png'); ims.append(Image.open('/tmp/x.png').copy())
    o=Image.new('RGB',(sum(i.width+20 for i in ims),max(i.height for i in ims)),'#bbb'); x=0
    for i in ims: o.paste(i,(x,0)); x+=i.width+20
    o.save('/tmp/photo.png'); print(errs); b.close()
    b,pg,errs=open_(p,reduced_motion='reduce'); print('less motion, card height', frames(pg,"document.querySelector('[data-hook=gc-all]').click()",H)); b.close()
