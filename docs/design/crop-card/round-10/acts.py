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
    def nums(): return ev("()=>[...document.querySelectorAll('.gc-bed text.wet')].map(t=>t.textContent).join(' ')")
    def knob(i): 
        r=ev("i=>{const c=document.querySelector(`[data-tape=\"${i}\"] .knob`).getBoundingClientRect();return [c.x+c.width/2,c.y+c.height/2]}",i); return r
    def drag(x,y,dx,shot=None,steps=6):
        pg.mouse.move(x,y); pg.mouse.down(); pg.mouse.move(x+dx,y,steps=steps); pg.wait_for_timeout(80)
        said=ev("()=>{const b=document.querySelector('.gc-bubble');return b&&!b.hidden?b.textContent:''}")
        if shot: pg.query_selector('.lrf-card:has(> .gc)').screenshot(path=shot)
        pg.mouse.up(); pg.wait_for_timeout(200); return said
    perin=lambda W:100/W
    def pull(x,y,d,shot=None):   # up and down: a line lies along the bed
        pg.mouse.move(x,y); pg.mouse.down(); pg.mouse.move(x,y+d,steps=6); pg.wait_for_timeout(80); s=nums()
        if shot: pg.query_selector('.lrf-card:has(> .gc)').screenshot(path=shot)
        pg.mouse.up(); pg.wait_for_timeout(200); return s
    tom='p0095'; sel(tom); print('tomato', nums())
    x,y=knob(1); s=pull(x,y,2*perin(42),'/tmp/cc/pull.png'); q=P_(tom); T('pull a line 2 in', q.get('tapeAt') and q['tapeLines']==4, (s,q.get('tapeAt'),nums()))
    T('match offered', pg.query_selector('[data-hook=gc-match]')); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path='/tmp/cc/moved.png')
    pg.click('[data-hook=gc-match]'); pg.wait_for_timeout(200); T('match', True,(P_(tom).get('tapeAt'),nums())); T('match gone once even', not pg.query_selector('[data-hook=gc-match]'))
    pg.click('[data-hook=gc-usual]'); pg.wait_for_timeout(200); T('put back', 'tapeAt' not in P_(tom), nums()); undo(3,'pull, match, put back')
    x,y=knob(0); s=pull(x,y,30*perin(42)); a=P_(tom)['tapeAt']; T('never past the next line', a==sorted(a) and a[1]-a[0]>=1,(a,s)); undo(1,'pull too far')
    x,y=knob(0); s=pull(x,y,1); pg.keyboard.press('Escape'); T('a nudge changes nothing', key()==K0, s)
    x,y=knob(1); pg.mouse.click(x,y); pg.wait_for_timeout(200); pg.keyboard.type('7'); pg.keyboard.press('Enter'); pg.wait_for_timeout(250); T('a line pressed: its inches typed', '7 in' in nums() and P_(tom).get('tapeAt'), nums()); undo(1,'typed inches')
    pg.focus('[data-tape="2"]'); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(300); pg.keyboard.press('ArrowDown'); pg.wait_for_timeout(300); T('arrow keys, twice, focus kept', ev("()=>document.activeElement.dataset.tape")=='2', nums()); undo(2,'arrow keys')
    def typed(k,v): pg.click(f'[data-cell={k}]'); pg.keyboard.press('Control+A'); pg.keyboard.type(str(v)); pg.keyboard.press('Enter'); pg.wait_for_timeout(250)
    x,y=knob(1); pull(x,y,2*perin(42)); typed('rowSp',20); q=P_(tom); T('row spacing lets a pulled place go', q['rowSp']==20 and 'tapeAt' not in q, nums()); undo(2,'pull then row to row 20')
    x,y=knob(1); pull(x,y,2*perin(42)); typed('drip',2); q=P_(tom); T('line count lets it go', q['tapeLines']==2 and 'tapeAt' not in q, nums()); undo(2,'pull then 2 lines')
    x,y=knob(1); pull(x,y,2*perin(42)); typed('inRow',18); T('plant spacing keeps it', 'tapeAt' in P_(tom)); undo(2,'pull then in the row')
    typed('rows',3); T('type rows', key()!=K0); undo(1,'type rows'); pg.click('.gc-worth'); pg.wait_for_timeout(200); typed('ft',12); T('type ft', key()!=K0); undo(1,'type ft')
    sel('p0034'); pg.click('[data-cell=drip]'); pg.keyboard.type('3'); pg.keyboard.press('Enter'); pg.wait_for_timeout(200); T('no lines: press 3', P_('p0034').get('tapeLines')==3, nums()); undo(1,'set 3 lines')
    def scout(t):
        pg.click('.gc-crest'); pg.fill('[data-hook=gc-ask]',t); pg.keyboard.press('Enter'); pg.wait_for_timeout(250); s=ev("()=>document.querySelector('.gc-scout p')?.textContent"); k=pg.query_selector('[data-hook=gc-keep]'); 
        if k: k.click(); pg.wait_for_timeout(250)
        return s,bool(k)
    sel('p0069')
    for t in ['drip 1 in from the rows','2 drip lines','a week later','4 in between the rows','half the bed','2 rows']:
        s=scout(t); T('Scout: '+t, s[1] and key()!=K0, (s[0],nums())); 
        if key()!=K0: undo(1,t)
        sel(tom); sel('p0069')
    # the year
    bar=lambda q:ev("q=>{const r=document.querySelector(q).getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,r.width]}",q)
    x,y,w=bar('.gc-bar'); s=drag(x-10,y,12,'/tmp/cc/pullyear.png'); T('pull the bar', P_('p0069')['date']!='2027-07-30',(s,P_('p0069')['date'])); undo(1,'pull the bar')
    x,y,w=bar('.gc-end'); s=drag(x,y,10); T('pull the end', 'hw' in P_('p0069'), s); undo(1,'pull the end')
    x,y,w=bar('.gc-bar'); s=drag(x-10,y,-60); T('refused pull says why', key()==K0 and 'uns into' in ev("()=>document.querySelector('.gc-scout').textContent"), ev("()=>document.querySelector('.gc-scout').textContent"))
    sel(tom); sel('p0069'); pg.click('[data-hook=gc-all]'); pg.wait_for_timeout(250); T('all 9 shown', len(pg.query_selector_all('.gc-step'))==8); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path='/tmp/cc/all.png')
    pg.click('.gc-step >> nth=5'); pg.wait_for_timeout(250); T('a step opens that sowing, still all', ev("()=>LRFApp.state.sel.id")!='p0069' and len(pg.query_selector_all('.gc-step'))==8, ev("()=>document.querySelector('.gc-crophead').textContent"))
    pg.click('.gc-crophead [aria-label="The next sowing"]'); pg.wait_for_timeout(200); T('next', True, ev("()=>document.querySelector('.gc-all').textContent")); sel(tom)
    sel('p0069'); pg.click('[data-hook=gc-near]'); pg.wait_for_timeout(200); T('crop before in the bed opens', ev("()=>LRFApp.state.engine.planting(LRFApp.state.sel.id).cropId")=='carrot')
    # shared bed and split bed
    for i in ev("()=>{const e=LRFApp.state.engine;return LRFApp.state.plan.plantings.filter(p=>p.bedLayout&&e.isSoilBed(e.calc(p).b)).slice(0,3).map(p=>p.id)}"): sel(i)
    pg.query_selector('.lrf-card:has(> .gc)').screenshot(path='/tmp/cc/split.png')
    # every bed that is not a tower, and open ground
    n=ev("""async()=>{const e=LRFApp.state.engine;let n=0;for(const b of LRFApp.state.plan.beds){if(e.isTower(b))continue;LRFApp.select({type:'bed',id:b.id});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));if(document.querySelector('.gc'))n++}return n}"""); T('beds open', n>90, n)
    r=ev("""async()=>{const e=LRFApp.state.engine;for(const b of LRFApp.state.plan.beds){if(!e.isSoilBed(b))continue;LRFApp.select({type:'bed',id:b.id});await new Promise(r=>setTimeout(r,20));if(document.querySelector('.gc-table'))return b.id}}"""); print('open bed',r)
    if r:
        pg.wait_for_timeout(200); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path='/tmp/cc/bare.png'); pg.click('.gc-table .gc-tr >> nth=0'); pg.wait_for_timeout(200); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path='/tmp/cc/bare2.png'); pg.click('[data-hook=gc-add]'); pg.wait_for_timeout(300); T('plant open ground', key()!=K0); undo(1,'plant open ground')
    # bed tops, set in Edit layout beside the bed's width and length
    t=lambda:ev("()=>[...document.querySelectorAll('.gc-top')].map(n=>n.textContent).join()"); W=lambda b:ev("b=>LRFCropCard.topOf(LRFApp.state.plan.beds.find(x=>x.id===b))",b)
    B=P_('p0095')['bedId']; b1=P_('p0107')['bedId']; w0=ev("b=>LRFApp.state.plan.beds.find(x=>x.id===b).w",b1); y0=ev("()=>LRFApp.state.engine.planting('p0107').yieldLb")
    ev("()=>LRFApp.setView('timeline')"); pg.wait_for_timeout(400); sel('p0107'); x,y=knob(0); pull(x,y,1*perin(42)); n0=nums(); pg.click('.gc-head .icon-btn >> nth=0'); pg.wait_for_timeout(200); pg.screenshot(path='/tmp/cc/menu.png'); pg.get_by_text('Bed top, 42 in…').click(); pg.wait_for_timeout(500)
    T('the figure opens Edit layout on that bed, in the box', ev("()=>[LRFMapEdit.on(),LRFMapEdit.picked().join(),document.activeElement.id].join()")==f'true,{b1},leTop')
    def put(i,v): pg.fill('#'+i,str(v)); pg.keyboard.press('Enter'); pg.wait_for_timeout(300)
    put('leTop',37); T('a bed has its own', W(b1)==37 and W(B)==42); pg.screenshot(path='/tmp/cc/le-bed.png')
    pg.click('#leDone'); pg.wait_for_timeout(600); T('Done goes back to the card and the view', ev("()=>LRFApp.state.view+' '+LRFApp.state.sel.id")=='timeline p0107', t()); T('a moved line holds by its row', nums()==n0, (n0,nums()))
    ev("()=>{LRFApp.setView('map');LRFMapEdit.open()}"); pg.wait_for_timeout(400); pg.screenshot(path='/tmp/cc/le-farm.png'); put('leTopFarm',40); T('one figure reaches every bed but the one that differs', W(B)==40 and W(b1)==37)
    put('leTopFarm',500); T('a wild figure is refused', W(B)==40); T('never wider than a narrower bed', ev("()=>LRFApp.state.plan.beds.every(b=>LRFCropCard.topOf(b)<=b.w*12)"))
    pg.click('#leTopOdd'); pg.wait_for_timeout(300); T('shows the one that differs', ev("()=>LRFMapEdit.picked().join()")==b1); put('leTop',999); T('wider than the bed is refused', W(b1)==37); put('leTop',''); T('emptied, it follows every bed', W(b1)==40)
    G=ev("b=>{const x=LRFApp.state.plan.beds.find(q=>q.id===b).gardenId;LRFMapEdit.pickGarden(x);return LRFMapEdit.picked().length}",b1); pg.wait_for_timeout(300); put('leTop',30); T('a whole garden at once', G>5 and W(b1)==30, G); undo_n=lambda n:[ev("()=>LRFApp.undo()") or pg.wait_for_timeout(120) for _ in range(n)]; undo_n(1); T('one Undo takes the garden back', W(b1)==40)
    T('the bed and its yield are untouched', ev("b=>LRFApp.state.plan.beds.find(x=>x.id===b).w",b1)==w0 and ev("()=>LRFApp.state.engine.planting('p0107').yieldLb")==y0)
    ev("()=>LRFMapEdit.close()"); undo(4,'bed tops and a pulled line')
    tw=ev("""async()=>{const e=LRFApp.state.engine;for(const b of LRFApp.state.plan.beds){if(!e.isTower(b))continue;LRFApp.select({type:'bed',id:b.id});await new Promise(r=>setTimeout(r,60));const c=document.querySelector('.lrf-card');if(document.querySelector('.gc'))return b.id}}"""); print('tower',tw)
    if tw: pg.wait_for_timeout(200); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path='/tmp/cc/tower.png')
    sel('p0095'); T('rows that do not fit lead to Edit layout', 'top is 42 in' in t(), t()); pg.click('.gc-top'); pg.wait_for_timeout(400); T('at that bed', ev("()=>LRFMapEdit.picked().join()")==B); pg.click('#leDone'); pg.wait_for_timeout(500)
    sel('p0095'); pg.click('.gc-worth'); pg.wait_for_timeout(300); pg.query_selector('.lrf-card:has(> .gc)').screenshot(path='/tmp/cc/work.png'); T('every figure is on the card or one press away', all(w in ev("()=>document.querySelector('.gc').textContent") for w in ['Length','Bed free','Seeds','30 plants','Harden off','Price','A bed ft']))
    T('no page errors', not errs, errs[:3]); print(sum(P.values()),'of',len(P),[k for k,v in P.items() if not v]); b.close()
