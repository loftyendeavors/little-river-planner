from shot import *
with sync_playwright() as p:
    b,pg,errs=open_(p, reduced_motion='reduce')   # read at rest, not while the card's height is on its way
    r=pg.evaluate("""async()=>{const e=LRFApp.state.engine,out=[];for(const p of LRFApp.state.plan.plantings){LRFApp.select({type:'planting',id:p.id});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));const c=document.querySelector('.gc');if(!c){out.push([p.id,p.cropId,null]);continue}const k=c.parentElement;const box=[...c.querySelectorAll('.gc-cell b,.gc-cell small')].filter(n=>n.scrollWidth>n.clientWidth+1).map(n=>n.textContent);out.push([p.id,p.cropId,k.scrollHeight-k.clientHeight,k.clientHeight,c.scrollHeight,box, c.scrollWidth>c.clientWidth])}return out}""")
    n=[x for x in r if x[2] is None]; f=[x for x in r if x[2] is not None]
    print('cards',len(f),'none',len(n),'fit',sum(x[2]<=0 for x in f),'max over',max(x[2] for x in f),'max client',max(x[3] for x in f)); 
    import collections; print(collections.Counter((x[1][:12],x[2]) for x in f if x[2]>0).most_common(25)); print('cut', collections.Counter(t for x in f for t in x[5]).most_common(12)); print('wide',sum(x[6] for x in f), errs[:3]); b.close()
