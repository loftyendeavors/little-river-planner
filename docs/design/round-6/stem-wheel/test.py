"""python3 test.py: presses through stem-press-it.html on the phone and the laptop, then measures how it moves beside round 15's page on one held clock, 60 frames a second."""
import os
from playwright.sync_api import sync_playwright
H=os.path.dirname(os.path.abspath(__file__));NEW='file://'+H+'/stem-press-it.html';OLD='file://'+os.path.abspath(H+'/../../proposals/walk-slide/round-15/walk-r15-press-it.html')+'#wheel'
bad=[]
def ok(n,c,x=''):
    print('ok ' if c else 'BAD',n,x);c or bad.append(n)
SMALL="()=>[...document.querySelectorAll('button,.fd')].map(e=>{const r=e.getBoundingClientRect();return[e.textContent||e.ariaLabel,r.width,r.height,r.left>=0&&r.right<=innerWidth+.5&&r.top>=0&&r.bottom<=innerHeight+.5,e.scrollWidth>e.clientWidth+1]}).filter(x=>x[1]<47.9||x[2]<47.9||!x[3]||x[4])"
SEE="()=>{const w=[...document.querySelectorAll('.wd')].filter(e=>+e.style.opacity>.9).map(e=>e.textContent).join('+'),n=[...document.querySelectorAll('.n')].filter(e=>+e.querySelector('small').style.opacity>.9).map(e=>e.innerText.replace(/\\s+/g,' ')).join('+');return[+WH.x.toFixed(3),n,w,document.querySelector('.tr').innerText.replace(/\\s+/g,' '),document.querySelector('.kr').innerText.replace(/\\s+/g,' ')].join(' | ')}"
CLOCK="let T=1000,Q=[],K=0;performance.now=()=>T+8;window.requestAnimationFrame=f=>(Q.push(f),++K);window.tick=()=>{T+=1000/60;const q=Q;Q=[];q.forEach(f=>f(T))};window.clk=()=>T;HTMLElement.prototype.setPointerCapture=()=>{}"
MEAS="""([from,to,ms,y,start])=>{const el=document.querySelector('.wh'),old=!!WH.set,ev=(t,x)=>{const e=new PointerEvent(t,{pointerId:7,clientX:x,clientY:y,bubbles:true,button:0});Object.defineProperty(e,'timeStamp',{value:clk()});el.dispatchEvent(e)};old?WH.set(start):WH.at(start);tick();tick();
 const gap=old?132:WH.gap,n=Math.round(ms/(1000/60)),R=[],mm=()=>old?+document.querySelector('.unit').style.opacity:Math.max(...[...document.querySelectorAll('.n small')].map(e=>+e.style.opacity)),W=()=>old?[...document.querySelectorAll('[data-w]')].map(e=>+e.classList.contains('on')):[...document.querySelectorAll('.wd')].map(e=>+e.style.opacity);
 ev('pointerdown',from);let follow=0;for(let i=1;i<=n;i++){const X=from+(to-from)*i/n;ev('pointermove',X);tick();if(WH.x>6&&WH.x<16)follow=Math.max(follow,Math.abs(WH.x-(start-(X-from-Math.sign(to-from)*5)/gap))*gap);R.push([WH.x,mm(),...W()])}const rel=R.length;ev('pointerup',to);for(let i=0;i<70;i++){tick();R.push([WH.x,mm(),...W()])}
 const end=WH.x,dir=Math.sign(from-to),c=R.slice(rel-1),sp=c.slice(1).map((r,i)=>(r[0]-c[i][0])*gap),v0=(R[rel-1][0]-R[rel-2][0])*gap;let over=0;c.forEach(r=>over=Math.max(over,dir*(r[0]-end)*gap));if(dir*(end-c[0][0])<0)over=0;let word=0;for(let i=1;i<R.length;i++)for(let k=2;k<7;k++)word=Math.max(word,Math.abs(R[i][k]-R[i-1][k]));
 return{lands:+end.toFixed(3),followPx:+follow.toFixed(2),fingerPxPerFrame:+v0.toFixed(1),firstFramePx:+sp[0].toFixed(1),pastItPx:+over.toFixed(2),frames:sp.findIndex((q,i)=>sp.slice(i).every(z=>Math.abs(z)<.05)),wordJump:+word.toFixed(2)}}"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    def page(url,w,h,**k):
        c=b.new_context(viewport={'width':w,'height':h},**k);g=c.new_page();g.on('pageerror',lambda e:bad.append('script error '+str(e)));g.on('console',lambda m:m.type=='error' and bad.append('console '+m.text));return g
    for w,h,name,k in((390,844,'phone',{}),(360,640,'small phone',{}),(1707,842,'laptop',{}),(1366,768,'small laptop',{}),(390,844,'phone, reduced motion',{'reduced_motion':'reduce'})):
        print('\n'+name);g=page(NEW,w,h,**k);g.goto(NEW);g.wait_for_timeout(600);big=w>700;Y=300 if h>700 else 200;box=g.locator('.wh').bounding_box();cx=box['x']+box['width']/2;sp=lambda:g.evaluate(SMALL)
        ok('starts',(s:=g.evaluate(SEE)).startswith('12 | 12 mm | Balanced'),s);ok('keys 48 and in sight',not(q:=sp()),q)
        gap=g.evaluate('WH.gap');at=(lambda n:cx+(n-11)*gap) if big else (lambda n:cx+(n-g.evaluate('WH.x'))*gap)
        # slide slowly and hold: it lands on the nearest size
        d=1.3*gap*(1 if big else -1);x0=at(12);g.mouse.move(x0,Y);g.mouse.down();g.mouse.move(x0+d,Y,steps=20);g.wait_for_timeout(120);mid=g.evaluate('WH.x');g.mouse.up();g.wait_for_timeout(900)
        ok('slide and let go',abs(mid-13.3)<.1 and g.evaluate(SEE).startswith('13 | 13 mm | Lush'),f'{mid:.2f} -> '+g.evaluate(SEE))
        g.mouse.click(at(12),Y);g.wait_for_timeout(700);ok('press a stem',g.evaluate(SEE).startswith('12 | 12 mm | Balanced'),g.evaluate(SEE));g.mouse.click(at(13),Y);g.wait_for_timeout(700)
        g.click('[data-k]');ok('plant 1 kept','Plant 1 13 Plant 2 Plant 3' in g.evaluate(SEE),g.evaluate(SEE))
        g.click('[data-t]');ok('field, keys 48',not(q:=sp()),q);g.keyboard.type('11.4');g.click('[data-k]');g.wait_for_timeout(800);ok('typed 11.4 stays 11.4','11 | 11.4 mm | Balanced' in g.evaluate(SEE),g.evaluate(SEE))
        g.click('[data-k]');ok('plant 3, key says Done',g.evaluate(SEE).endswith('Done'),g.evaluate(SEE));g.keyboard.press('Tab');g.focus('.wh')
        for _ in range(4):g.keyboard.press('ArrowRight');g.wait_for_timeout(600)
        s=g.evaluate(SEE);ok('arrow keys',s.startswith('15 | 15 mm | Bullish'),s);g.click('[data-k]');g.wait_for_timeout(1000);s=g.evaluate(SEE);ok('all three: the middle one',s=='13 | 13 mm | Lush | Plant 1 13 Plant 2 11.4 Plant 3 15 | Next',s);ok('keys 48 at the end',not(q:=sp()),q)
        if big:ok('last week and what it counts toward',g.locator('.rs').inner_text().split()==['Last','Monday','12','mm','Counts','toward','More','fruit'],g.locator('.rs').inner_text().replace('\n',' '))
        else:g.screenshot(path=f'/tmp/stemwork/end-{w}x{h}.png')
        g.click('[data-p="1"]');g.wait_for_timeout(900);s=g.evaluate(SEE);ok('back to plant 2',s.startswith('11 | 11.4 mm | Balanced') and s.endswith('Done'),s)
        g.click('[data-t]');g.keyboard.type('12.4');g.keyboard.press('Enter');g.wait_for_timeout(700);s=g.evaluate(SEE);ok('12.4 is over 12, Lush',s.startswith('12 | 12.4 mm | Lush'),s)
        g.click('[data-t]');g.keyboard.type('99');g.keyboard.press('Enter');g.wait_for_timeout(300);ok('99 is not taken',g.evaluate(SEE).startswith('12 | 12.4'));g.screenshot(path=f'/tmp/stemwork/{w}x{h}.png')
        if 'reduced' in name:g.mouse.click(at(13),Y);g.wait_for_timeout(40);ok('jumps, does not glide',g.evaluate('WH.x')==13)
        g.context.close()
    print('\nhow it moves, phone, round 15 then now')
    def meas(u):
        g=page(u,390,844);g.add_init_script(CLOCK);g.goto(u);g.wait_for_timeout(600);o=[g.evaluate(MEAS,a) for a in([300,170,400,300,10],[300,200,90,300,9],[120,300,100,300,14],[330,60,90,300,8],[330,60,90,300,14.9])];g.context.close();return o
    A,B=meas(OLD),meas(NEW)
    for n,o,m in zip(['slow slide, let go moving','flick on','flick back','hard throw','hard throw into 16'],A,B):print(f'{n}\n  15  {o}\n  now {m}')
    ok('never passes its size',all(m['pastItPx']<.5 for m in B));ok('follows the finger',all(m['followPx']<.05 for m in B))
    # the real cost of a frame on this machine
    COST="async()=>{const f=[];let l=0;const old=!!WH.set;WH[old?'to':'glide'](old?6:6,0,2);await new Promise(r=>{(function s(t){if(l)f.push(t-l);l=t;f.length<100?requestAnimationFrame(s):r()})(0)});f.shift();f.sort((a,b)=>a-b);return[f[50],f[94]].map(q=>+q.toFixed(1))}"
    for n,u in(('15',OLD),('now',NEW)):g=page(u,390,844,device_scale_factor=2);g.goto(u);g.wait_for_timeout(700);print('frame ms, middle and 95th,',n,g.evaluate(COST));g.context.close()
    b.close()
print('\n'+('TO MEND '+'; '.join(bad) if bad else 'all passed'))
