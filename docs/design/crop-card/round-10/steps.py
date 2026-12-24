from shot import *
with sync_playwright() as p:
    b,pg,errs=open_(p); ev=pg.evaluate; key=lambda: ev("()=>LRFApp.contentKey()"); K=key(); sel=lambda i:(ev("i=>{LRFApp.select(null);LRFApp.select({type:'planting',id:i})}",i),pg.wait_for_timeout(250))
    def T(n,ok,d=''): print('ok  ' if ok else 'FAIL',n,d)
    for i in ('p0092','p0100','p0048'):
        sel(i); d0=ev("i=>LRFApp.state.engine.planting(i).date",i); t=ev("()=>document.querySelector('.gc-act').textContent"); pg.click('.gc-act'); pg.wait_for_timeout(300)
        T('Scout moves '+i, key()!=K, (d0,t,ev("i=>LRFApp.state.engine.planting(i).date",i),ev("()=>document.querySelector('.gc-scout p')?.textContent"))); ev("()=>LRFApp.undo()"); pg.wait_for_timeout(150); T('undo',key()==K)
    # every figure and step: the records still open and act from inside the step
    for i in ('p0095','p0069'):
        sel(i); pg.click('.gc-worth'); pg.wait_for_timeout(300); T(i+' seed sits in its step', ev("()=>!!document.querySelector('.gc-more li .card-sow')")); pg.fill('[data-hook=card-sow-quantity]','37'); pg.click('[data-hook=card-sow-record]'); pg.wait_for_timeout(300)
        T(i+' its calendar opens and says the seed', '37' in ev("()=>[...document.querySelectorAll('[class*=card-cal]')].map(n=>n.textContent).join(' ')")); pg.keyboard.press('Escape'); pg.wait_for_timeout(200); T(i+' nothing changed', key()==K)
    names=ev("()=>{const e=LRFApp.state.engine;return LRFApp.state.plan.plantings.filter(p=>LRFWeek.steps(e,p).some(s=>s.kind==='potup')).map(p=>p.id)}"); print('pot up in',len(names)); sel(names[0]); pg.click('.gc-worth'); pg.wait_for_timeout(300); print(ev("()=>[...document.querySelectorAll('.gc-more li>span')].map(n=>n.textContent)"))
    bad=ev("""async()=>{const out=[];for(const p of LRFApp.state.plan.plantings){LRFApp.select({type:'planting',id:p.id});document.querySelector('.gc-worth').click();const m=document.querySelector('.gc-more');if(!m){out.push([p.id,'none']);continue}const w=document.querySelector('.gc');if(w.scrollWidth>w.clientWidth)out.push([p.id,'wide']);for(const n of m.querySelectorAll('.gc-cell b,.gc-cell small'))if(n.scrollWidth>n.clientWidth+1)out.push([p.id,n.textContent])}return out}""")
    print('panels with a fault',len(bad),bad[:6],errs); b.close()
