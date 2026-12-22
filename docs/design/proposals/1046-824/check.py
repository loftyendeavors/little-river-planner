"""Presses everything the drawing offers, on a computer and a phone, and looks for anything past the edge from 360 to 1920 wide.   python3 check.py"""
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'drawing.html').as_uri();ok=bad=0
def t(name,v):
    global ok,bad
    if v: ok+=1
    else: bad+=1; print('FAILED',name)
OVER="""()=>{const w=innerWidth,o=[];for(const e of document.querySelectorAll('.su *,.hb *,.hand *,.do1 *,.card-cal *')){if(e.closest('svg')||e.closest('.su-pic'))continue;const r=e.getBoundingClientRect();if(!r.width)continue;if(r.right>w+1||r.left<-1||(e.clientWidth&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline'&&!e.matches('.cl-link,.cs-grp,.hb-tk,.hb-tk *,.dw>header span')))o.push(e.className+':'+(e.textContent||'').slice(0,24))}return o.slice(0,4)}"""
SMALL="()=>[...document.querySelectorAll('.su button,.hb button')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height<40&&!e.matches('.cl-link')}).map(e=>e.textContent.slice(0,20)+' '+Math.round(e.getBoundingClientRect().height)).slice(0,5)"
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,h in((1280,900),(390,844)):
        c=b.new_page(viewport={'width':w,'height':h});err=[];c.on('pageerror',lambda e:err.append(str(e)));c.goto(F);c.wait_for_timeout(1500);f=c.frames[1];n=f'{w} '
        T=lambda q:f.evaluate("q=>(document.querySelector(q)||{}).textContent||''",q)
        P=lambda q:(f.locator(q).first.click(),c.wait_for_timeout(320))
        C=lambda q:f.locator(q).count()
        # Setup
        t(n+'opens on Setup',C('.su-r')==11 and C('[data-hook=climate-tab-gear]')==0)
        P('.su-r[data-k=heater] .su-h');t(n+'heaters 150,000, natural gas',T('[data-k=heater] .su-fig b')=='150,000' and 'Natural gas' in T('[data-k=heater] .cs-nt') and '1.5' in T('.su-p') and not C('.su-ask'))
        P('.su-r[data-k=cloth] .su-h');t(n+'no whole roof under a roof vent',not C('[data-a="set:cloth:side:Whole roof"]'));P('.su-r[data-k=ridge] .su-h');P('[data-a="drop:ridge"]');t(n+'vent out, said',"taken out" in T('.su-add'));P('.su-r[data-k=cloth] .su-h');P('[data-a="set:cloth:side:Whole roof"]');t(n+'whole roof without one','whole roof' in T('[data-k=cloth] .cs-nt') and f.locator('.su-cl').count()==1);P('[data-a=undo]');t(n+'side back','east side' in T('[data-k=cloth] .cs-nt'));P('[data-a=adding]');P('[data-a="add:ridge"]');t(n+'vent back',C('.su-r[data-k=ridge]')==1);f.evaluate("()=>{GEAR.a.ridge={long:48,gap:null,by:'Vent C',src:Q};go('a','setup','')}");c.wait_for_timeout(200)
        P('.su-r[data-k=cloth] .su-h');t(n+'cloth opens, fuel is gas',C('.su-r.open')==1 and 'Natural gas' in T('[data-k=heater] .cs-nt'));t(n+'cloth facts','White, 20 × 48' in T('[data-k=cloth] .cs-nt') and T('[data-k=cloth] .su-fig b')=='20%');t(n+'no whole roof','Whole roof' not in T('.su-list'));t(n+'9%','9%' in T('.su-say'))
        P('[data-a="set:cloth:side:Both"]');t(n+'both sides: 18%','18%' in T('.su-say') and f.locator('.su-cl').count()==2);P('[data-a=undo]');t(n+'side undone',f.locator('.su-cl').count()==1)
        P('[data-a="st:cloth:op:1"]');t(n+'25%',T('[data-k=cloth] .su-fig b')=='25%');P('[data-a=undo]')
        P('.su-r[data-k=usual] .su-h');P('[data-a=usual]');t(n+'usual day set','9 to 4 pm' in T('[data-k=usual] .su-fig'));P('[data-a="set:usual:far:Half"]');t(n+'half way','half way' in T('[data-k=usual] .cs-nt'))
        if w>800: f.locator('.su-hot[data-k=louvers] rect').first.click(force=True);c.wait_for_timeout(300);t(n+'picture picks the row',C('.su-r.open[data-k=louvers]')==1);t(n+'tag',"4 × 36" in T('.su-tag'))
        P('.su-r[data-k=ridge] .su-h');f.locator('[data-sel="ridge:by"]').select_option('Vent D');c.wait_for_timeout(300);t(n+'worked by','Vent' in T('[data-k=ridge] .cs-nt') and 'D' in T('[data-k=ridge] .cs-nt'));P('[data-a=undo]')
        P('[data-a=adding]');t(n+'add list',C('.su-add .btn')>=3);P('[data-a="add:net"]');t(n+'net added',C('.su-r[data-k=net]')==1 and 'Kept shut' in T('[data-k=doors] .cs-nt') and not C('.su-r[data-k=usual]'));P('[data-a="drop:net"]');t(n+'net gone',not C('.su-r[data-k=net]') and C('.su-r[data-k=usual]')==1)
        P('#clViews [data-id=b]');t(n+'B: west','More use on the west' in T('[data-k=cloth] .cs-nt'));P('#clViews [data-id=glass]');t(n+'glass','Heat' in T('[data-k=boiler] .cs-nt'));P('#clViews [data-id=cuke]');t(n+'cuke','50' in T('[data-k=net] .su-fig'));t(n+'cuke doors shut','Kept shut' in T('[data-k=doors] .cs-nt'));P('[data-a=adding]');P('[data-a="add:cloth"]');t(n+'cuke cloth covers the whole roof','whole roof' in T('[data-k=cloth] .cs-nt'));P('[data-a="drop:cloth"]');P('[data-a=undo]');t(n+'drop undone',C('.su-r[data-k=cloth]')==1);P('.su-r[data-k=cloth] .su-h');P('[data-a="drop:cloth"]')
        if w<800: t(n+'press sizes '+str(f.evaluate(SMALL)),not f.evaluate(SMALL))
        # Controls
        c.click('nav [data-d=hot]');f.evaluate("()=>go('a','controls')");c.wait_for_timeout(200)
        t(n+'south too','Open the south door too' in T('.hb'));P('[data-door=south]');t(n+'picture opens it','Leave both open' in T('.hb') and f.evaluate("()=>D.south")==1);P('[data-a=undoor]');t(n+'door undone',f.evaluate("()=>D.south")==0);P('[data-a="door:south:0.5"]');t(n+'half',f.evaluate("()=>D.south")==.5);t(n+'all the way','all the way' in T('.hb'))
        f.locator('[data-door=south]').scroll_into_view_if_needed();r=f.locator('[data-door=south]').bounding_box();y=r['y']+r['height']/2;x=r['x']+r['width']*.7;c.mouse.move(x,y);c.mouse.down();c.mouse.move(x+r['width']*.1,y,steps=4);c.mouse.move(x+r['width']*.2,y,steps=4);c.mouse.up();c.wait_for_timeout(350);t(n+'slides open',f.evaluate("()=>D.south")==1)
        t(n+'on since June 29','June' in T('.hb') and C('.cs-pl.did')==1);P('[data-a="today:off"]');t(n+'took it off','Marked: off' in T('.hb'));P('[data-a=uncloth]');t(n+'cloth undone',f.evaluate("()=>S.off")=='')
        P('[data-a="why:cloth"]');t(n+'why',C('.hb-curve')==1 and 'too little to tell' in T('.hb-why'))
        c.click('nav [data-d=damp]');c.wait_for_timeout(200);t(n+'late','11' in T('.hb') and 'Take the cloth off now' in T('.hb'));t(n+'shut it','Shut the north door' in T('.hb'))
        c.click('nav [data-d=winter]');c.wait_for_timeout(200);P('[data-a=todo]');t(n+'to do','On To do' in T('.hb'));P('[data-a=todo]')
        P('[data-cal=on]');t(n+'calendar',C('.card-cal')==1);P('[data-day="06-22"]');t(n+'his day','22' in T('.hb') and 'Scout said' in T('.hb'));P('[data-a=scout]');t(n+'back to Scout','Scout said' not in T('.hb'))
        if w<800: t(n+'press sizes '+str(f.evaluate(SMALL)),not f.evaluate(SMALL))
        P('.hb .cs-grp .cl-link');t(n+'link to Setup',C('.su-r.open[data-k=doors]')==1)
        P('[data-page=now]');t(n+'and back',C('.hb')==1);f.evaluate("()=>go('glass','controls')");c.wait_for_timeout(150);t(n+'glass door','not measured' in T('.hb'))
        # one record: the side chosen in Setup shows in Controls' house; all houses
        c.click('nav [data-d=damp]');f.evaluate("()=>go('','all')");c.wait_for_timeout(200);t(n+'main page','Take the cloth off now' in T('.cl-card[data-id=a]') and 'Take the cloth off now' not in T('.cl-card[data-id=b]'))
        P('.cl-card[data-id=a] .do1 .cl-link');t(n+'main page leads to Controls',C('.hb')==1)
        t(n+'no script errors '+str(err),not err);c.close()
    for w in(360,390,430,768,1024,1280,1440,1707,1920):
        c=b.new_page(viewport={'width':w,'height':900});c.goto(F);c.wait_for_timeout(1300);f=c.frames[1]
        for js in["go('a','setup','cloth')","go('b','setup','cloth')","go('a','setup','heater')","go('a','setup','usual')","go('cuke','setup','net')","go('cuke','setup','');act('add:cloth')","go('glass','setup','boiler')","act('adding')","go('a','controls')","act('why:cloth')","go('b','controls')","go('glass','controls')","go('','all')"]:
            f.evaluate("()=>{"+js+"}");o=f.evaluate(OVER);t(f'{w} {js} past the edge {o}',not o)
        c.close()
    b.close()
print(ok,'passed',bad,'failed')
