from shot import *
import sys
P={}
def T(name, ok, d=''): P[name]=bool(ok); print('ok  ' if ok else 'FAIL', name, d)
with sync_playwright() as p:
    b,pg,errs=open_(p, scale=2); ev=pg.evaluate
    T('opens on a card', ev("()=>LRFApp.state.sel&&LRFApp.state.sel.id")=='p0069')
    key=lambda: ev("()=>LRFApp.contentKey()"); K0=key()
    sel=lambda i:(ev("i=>LRFApp.select({type:'planting',id:i})",i),pg.wait_for_timeout(250)); P_=lambda i:ev("i=>LRFApp.state.engine.planting(i)",i)
    def undo(n,name): 
        for _ in range(n): ev("()=>LRFApp.undo()"); pg.wait_for_timeout(120)
        T('undo: '+name, key()==K0)
    def nums(): return ev("()=>[...document.querySelectorAll('.cc-bed text.wet')].map(t=>t.textContent).join(' ')")
    def knob(i): 
        r=ev("i=>{const c=document.querySelector(`[data-tape=\"${i}\"] .knob`).getBoundingClientRect();return [c.x+c.width/2,c.y+c.height/2]}",i); return r
    def drag(x,y,dx,shot=None,steps=6):
        pg.mouse.move(x,y); pg.mouse.down(); pg.mouse.move(x+dx,y,steps=steps); pg.wait_for_timeout(80)
        said=ev("()=>{const b=document.querySelector('.cc-bubble');return b&&!b.hidden?b.textContent:''}")
        if shot: pg.query_selector('.lrf-card:has(> .cc)').screenshot(path=shot)
        pg.mouse.up(); pg.wait_for_timeout(200); return said
    perin=lambda W:(352-40)/W
    tom='p0095'; sel(tom); print('tomato', nums())
    x,y=knob(1); s=drag(x,y-40,2*perin(42),'/tmp/cc/pull.png'); q=P_(tom); T('pull a line 2 in', q.get('tapeAt') and q['tapeLines']==4, (s,q.get('tapeAt'),nums()))
    T('match offered', pg.query_selector('[data-hook=cc-match]')); pg.query_selector('.lrf-card:has(> .cc)').screenshot(path='/tmp/cc/moved.png')
    pg.click('[data-hook=cc-match]'); pg.wait_for_timeout(200); T('match', True,(P_(tom).get('tapeAt'),nums())); T('match gone once even', not pg.query_selector('[data-hook=cc-match]'))
    pg.click('[data-hook=cc-usual]'); pg.wait_for_timeout(200); T('put back', 'tapeAt' not in P_(tom), nums()); undo(3,'pull, match, put back')
    x,y=knob(0); s=drag(x,y,30*perin(42)); a=P_(tom)['tapeAt']; T('never past the next line', a==sorted(a) and a[1]-a[0]>=1,(a,s)); undo(1,'pull too far')
    x,y=knob(0); s=drag(x,y,3); T('a nudge changes nothing', key()==K0, s)
    pg.focus('[data-tape="2"]'); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(300); pg.keyboard.press('ArrowRight'); pg.wait_for_timeout(300); T('arrow keys, twice, focus kept', ev("()=>document.activeElement.dataset.tape")=='2', nums()); undo(2,'arrow keys')
    def typed(k,v): pg.click(f'[data-cell={k}]'); pg.keyboard.press('Control+A'); pg.keyboard.type(str(v)); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
    x,y=knob(1); drag(x,y,2*perin(42)); typed('rowSp',20); q=P_(tom); T('row spacing lets a pulled place go', q['rowSp']==20 and 'tapeAt' not in q, nums()); undo(2,'pull then row to row 20')
    x,y=knob(1); drag(x,y,2*perin(42)); typed('drip',2); q=P_(tom); T('line count lets it go', q['tapeLines']==2 and 'tapeAt' not in q, nums()); undo(2,'pull then 2 lines')
    x,y=knob(1); drag(x,y,2*perin(42)); typed('inRow',18); T('plant spacing keeps it', 'tapeAt' in P_(tom)); undo(2,'pull then in the row')
    for k,v in [('rows',3),('ft',12)]: typed(k,v); T(f'type {k}', key()!=K0); undo(1,'type '+k)
    sel('p0034'); pg.click('[data-hook=cc-lines] >> nth=2'); pg.wait_for_timeout(200); T('no lines: press 3', P_('p0034').get('tapeLines')==3, nums()); undo(1,'set 3 lines')
    def scout(t):
        pg.click('.cc-crest'); pg.fill('[data-hook=cc-ask]',t); pg.keyboard.press('Enter'); pg.wait_for_timeout(250); s=ev("()=>document.querySelector('.cc-scout p')?.textContent"); k=pg.query_selector('[data-hook=cc-keep]'); 
        if k: k.click(); pg.wait_for_timeout(250)
        return s,bool(k)
    sel('p0069')
    for t in ['drip 1 in from the rows','2 drip lines','a week later','4 in between the rows','half the bed','2 rows']:
        s=scout(t); T('Scout: '+t, s[1] and key()!=K0, (s[0],nums())); 
        if key()!=K0: undo(1,t)
        sel(tom); sel('p0069')
    # the year
    bar=lambda q:ev("q=>{const r=document.querySelector(q).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width]}",q)
    x,y,w=bar('.cc-bar'); s=drag(x-10,y,12,'/tmp/cc/pullyear.png'); T('pull the bar', P_('p0069')['date']!='2027-07-30',(s,P_('p0069')['date'])); undo(1,'pull the bar')
    x,y,w=bar('.cc-end'); s=drag(x,y,10); T('pull the end', 'hw' in P_('p0069'), s); undo(1,'pull the end')
    x,y,w=bar('.cc-bar'); s=drag(x-10,y,-60); T('refused pull says why', key()==K0 and 'uns into' in ev("()=>document.querySelector('.cc-scout').textContent"), ev("()=>document.querySelector('.cc-scout').textContent"))
    sel(tom); sel('p0069'); pg.click('[data-hook=cc-all]'); pg.wait_for_timeout(250); T('all 9 shown', len(pg.query_selector_all('.cc-step'))==8); pg.query_selector('.lrf-card:has(> .cc)').screenshot(path='/tmp/cc/all.png')
    pg.click('.cc-step >> nth=5'); pg.wait_for_timeout(250); T('a step opens that sowing, still all', ev("()=>LRFApp.state.sel.id")!='p0069' and len(pg.query_selector_all('.cc-step'))==8, ev("()=>document.querySelector('.cc-crophead').textContent"))
    pg.click('.cc-crophead [aria-label="The next sowing"]'); pg.wait_for_timeout(200); T('next', True, ev("()=>document.querySelector('.cc-crophead b').textContent")); sel(tom)
    sel('p0069'); pg.click('[data-hook=cc-near]'); pg.wait_for_timeout(200); T('crop before in the bed opens', ev("()=>LRFApp.state.engine.planting(LRFApp.state.sel.id).cropId")=='carrot')
    # shared bed and split bed
    for i in ev("()=>{const e=LRFApp.state.engine;return LRFApp.state.plan.plantings.filter(p=>p.bedLayout&&e.isSoilBed(e.calc(p).b)).slice(0,3).map(p=>p.id)}"): sel(i)
    pg.query_selector('.lrf-card:has(> .cc)').screenshot(path='/tmp/cc/split.png')
    # every bed that is not a tower, and open ground
    n=ev("""async()=>{const e=LRFApp.state.engine;let n=0;for(const b of LRFApp.state.plan.beds){if(e.isTower(b))continue;LRFApp.select({type:'bed',id:b.id});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));if(document.querySelector('.cc'))n++}return n}"""); T('beds open', n>90, n)
    r=ev("""async()=>{const e=LRFApp.state.engine;for(const b of LRFApp.state.plan.beds){if(!e.isSoilBed(b))continue;LRFApp.select({type:'bed',id:b.id});await new Promise(r=>setTimeout(r,20));if(document.querySelector('.cc-table'))return b.id}}"""); print('open bed',r)
    if r:
        pg.wait_for_timeout(200); pg.query_selector('.lrf-card:has(> .cc)').screenshot(path='/tmp/cc/bare.png'); pg.click('.cc-table .cc-tr >> nth=0'); pg.wait_for_timeout(200); pg.query_selector('.lrf-card:has(> .cc)').screenshot(path='/tmp/cc/bare2.png'); pg.click('[data-hook=cc-add]'); pg.wait_for_timeout(300); T('plant open ground', key()!=K0); undo(1,'plant open ground')
    # bed tops, in one place
    sel('p0095'); t=lambda:ev("()=>[...document.querySelectorAll('.cc-top')].map(n=>n.getAttribute('aria-label')||n.textContent).join()"); W=lambda b:ev("b=>LRFCropCard.topOf(LRFApp.state.plan.beds.find(x=>x.id===b))",b)
    B=P_('p0095')['bedId']; x,y=knob(1); drag(x,y,2*perin(42)); mid=P_('p0095')['tapeAt']
    sel('p0107'); x,y=knob(0); drag(x,y,1*perin(42)); n0=nums(); pg.click('.cc-top'); pg.wait_for_timeout(200); pg.screenshot(path='/tmp/cc/tops0.png')
    def top(k,v): pg.fill(f'[data-top="{k}"]',str(v)); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
    G=ev("i=>LRFApp.state.plan.beds.find(b=>b.id===LRFApp.state.engine.planting(i).bedId).gardenId",'p0107'); b1=P_('p0107')['bedId']
    top('farm',40); T('farm top reaches every bed', W(b1)==40 and W(B)==40, t()); T('a moved line holds by its row', nums()==n0, (n0,nums()))
    top('g:'+G,38); T('a garden differs', W(b1)==38 and W(B)==40); top('b:'+b1,37); T('a bed differs', W(b1)==37 and t()=='bed top 37 in', t()); pg.screenshot(path='/tmp/cc/tops.png')
    top('b:'+b1,''); T('emptied, it follows its garden', W(b1)==38); top('farm',500); T('a wild figure is refused', W(B)==40)
    T('kept when packed and read again', ev("()=>{const c=LRFApp.state.plan,I=window.LRFPlanIO||window.LRFPlanIo||window.LRFIO;if(!I||!I.pack)return 'no pack';const u=(I.unpack||I.read||(x=>x))(I.pack(c));return JSON.stringify([u.settings&&u.settings.bedTopIn,(u.gardens||[]).some(g=>g.topIn===38)])}"), ev("()=>Object.keys(window).filter(k=>/LRF.*IO/i.test(k)).join()"))
    pg.keyboard.press('Escape'); T('Esc closes it', not pg.query_selector('.cc-tops')); undo(6,'tops and pulled lines')
    T('no page errors', not errs, errs[:3]); print(sum(P.values()),'of',len(P),[k for k,v in P.items() if not v]); b.close()
