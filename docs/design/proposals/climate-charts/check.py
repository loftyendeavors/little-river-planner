"""Every screen of round 7 at six windows, every mix of steps, every disease, every detail: script errors, text on text, text outside its graph or cut off, anything past the edge, small print, dashes."""
import itertools
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'drawing.html').as_uri();bad=[];n=0
J="""()=>{const o=[],r5=document.querySelector('.r5'),scope=document.querySelector('.r5 .more')||r5;scope.querySelectorAll('.pic svg').forEach(s=>{const n=(s.getAttribute('aria-label')||'').slice(0,34),Q=s.getBoundingClientRect(),t=[...s.querySelectorAll('text')].filter(e=>e.textContent&&+(e.getAttribute('opacity')??1)>.1).map(e=>[e.textContent,e.getBoundingClientRect()]);
t.forEach(([w,r])=>{if(r.left<Q.left-6||r.right>Q.right+6||r.top<Q.top-8||r.bottom>Q.bottom+5)o.push(n+': outside "'+w+'"')});
s.querySelectorAll('text').forEach(e=>{if(+e.getAttribute('font-size')<11)o.push(n+': small '+e.textContent)});
for(let a=0;a<t.length;a++)for(let b=a+1;b<t.length;b++){const p=t[a][1],q=t[b][1],w=Math.min(p.right,q.right)-Math.max(p.left,q.left),h=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(w>1.5&&h>4)o.push(n+': "'+t[a][0]+'" on "'+t[b][0]+'"')}
if(s.querySelector('[stroke-dasharray]'))o.push('dashed');if(/NaN|undefined|Infinity/.test(s.outerHTML))o.push(n+': NaN')});
if(document.documentElement.scrollWidth>innerWidth+1)o.push('wide');if(/NaN|undefined/.test(r5.textContent))o.push('words: NaN');
scope.querySelectorAll('.tile,.fx>div,.st span,.act,.hd,.fig,.eq4,h3,h4,.ds,.do,.wd,.tx,.rt,.go,.sc,.tn>div,.qa summary,.tell,.five div,.at li,.bt button').forEach(e=>{if(e.scrollWidth>e.clientWidth+1)o.push('too wide: '+e.className+' '+e.textContent.slice(0,40))});
const V=document.querySelector('.view1').getBoundingClientRect(),E=document.querySelector('.eq4').getBoundingClientRect(),P=document.querySelector('.plate').getBoundingClientRect();if(E.right>V.right-4)o.push('equipment past the picture');if(P.bottom>E.top)o.push('plate on equipment');
[...(scope===r5?r5.querySelectorAll('.tile'):[scope])].forEach(e=>{if(e.matches('.more')&&innerWidth<=700)return;if(e.scrollHeight>e.clientHeight+3)o.push('too tall: '+(e.dataset.n||e.className)+' '+(e.scrollHeight-e.clientHeight))});
const hit=(a,b)=>{const p=a.getBoundingClientRect(),q=b.getBoundingClientRect();return Math.min(p.right,q.right)-Math.max(p.left,q.left)>1&&Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top)>1};
scope.querySelectorAll('.dr').forEach(e=>{const t=e.querySelector('.r7t'),q=e.querySelector('.ds');if(e.scrollHeight>e.clientHeight+1||hit(q.querySelector('b'),q.querySelector('.wh')))o.push('row crowded: '+e.textContent);if(t&&(hit(q,t)||t.getBoundingClientRect().left<q.getBoundingClientRect().right-2||t.getBoundingClientRect().width<44))o.push('tick out of place: '+e.textContent)});
scope.querySelectorAll('.ac,.dg').forEach(e=>{const k=[...e.children];for(let a=0;a<k.length;a++)for(let b=a+1;b<k.length;b++)if(hit(k[a],k[b]))o.push('card parts overlap: '+k[a].className+' '+k[b].className)});
const W=scope.querySelector('.two');if(W){const k=[...W.querySelectorAll('.pic,.at,.five>div')];for(let a=0;a<k.length;a++)for(let b=a+1;b<k.length;b++)if(hit(k[a],k[b]))o.push('opened parts overlap')}
if(r5.querySelector('.dl'))for(const e of r5.querySelectorAll('.ds')){if(!e.querySelector('.do').textContent.trim())o.push('no action: '+e.textContent);const n=e.querySelector('b').textContent,t=e.querySelector('.wd').textContent;if(/Powdery/.test(n)&&t!=='Weekly look')o.push('powdery mildew moved: '+t);if((/Speck|Bacterial/.test(n)||(/Gray/.test(n)&&r5.querySelector('.plate small').textContent==='House B'))&&t!=='No rule yet')o.push('no rule shown as '+t)}
if(/Tonight, your call|controller/.test(r5.querySelector('.ac .tx small')?.textContent||'')&&/[Pp]owdery/.test(r5.querySelector('.dr.on b').textContent))o.push('powdery mildew given a house setting')
scope.querySelectorAll('.pic').forEach(e=>{if(e.clientHeight<(e.closest('.grid.nt')&&innerHeight<900?70:100))o.push('graph squeezed: '+e.clientHeight)});return o}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,h in((1440,948),(1440,840),(1920,1000),(2560,1300),(390,844),(360,740)):
        g=b.new_page(viewport={'width':w,'height':h});g.on('pageerror',lambda e:bad.append(str(e)));g.goto(F);g.wait_for_timeout(900);f=g.frames[1]
        for d in('damp','may','hot','live'):
            T=[t for t in itertools.product((0,1),repeat=3) if not t[2] and(d in('hot','live') or not t[1])]
            for t in T:
                f.evaluate('o=>go(o)',{'day':d,'on':t});g.wait_for_timeout(60);n+=1;tag=f"{w}x{h} {d} {''.join(map(str,t))}";bad+=[f'{tag}: {x}' for x in f.evaluate(J)]
                for z in f.evaluate("()=>[...document.querySelectorAll('.ds')].map(e=>e.dataset.d)"):
                    f.evaluate("z=>document.querySelector(`[data-d=${z}]`).click()",z);n+=1;bad+=[f'{tag} {z}: {x}' for x in f.evaluate(J)]
                    f.evaluate("()=>open('dis')");n+=1;bad+=[f'{tag} {z} open: {x}' for x in f.evaluate(J)];f.evaluate('()=>close()')
                if t in((0,0,0),(1,1,0))or d in('damp','may'):
                    for k in f.evaluate("()=>[...document.querySelectorAll('.r5 [data-n]')].map(e=>e.dataset.n)"):
                        f.evaluate("k=>document.querySelector(`[data-n=${k}]`).click()",k);n+=1;bad+=[f'{tag} {k} open: {x}' for x in f.evaluate(J)]
                        if f.locator('#ht').count():
                            for q in(0,3,10):f.evaluate("q=>{const r=document.querySelector('#ht');r.value=+r.min+q;r.oninput()}",q);n+=1;bad+=[f'{tag} slider {q}: {x}' for x in f.evaluate(J)]
                        f.evaluate('()=>close()')
                    for q in(-20,-5,0,3,11,24):
                        f.evaluate('q=>{S.h=q;paint()}',q);bad+=[f'{tag} hour {q}: {x}' for x in f.evaluate(J) if 'NaN' in x or 'wide' in x]
                    f.evaluate('()=>{S.h=null;paint()}')
            # a real press: the tick, the figure and the graph all move
            f.evaluate("o=>{S.dz={damp:'gray',may:'bgray'};go(o)}",{'day':d,'on':[0,0,0]});Q=r"()=>[...document.querySelectorAll('.r5 .fx,.r5 .ds,.r5 .tn,.r5 .grid .pic')].map(e=>e.innerHTML.replace(/#?\b[a-z]\d+(_\d+)?\b/g,''))";a=f.evaluate(Q)
            for i in range(f.locator('.st,.r7t').count()):
                f.locator('.st,.r7t').nth(i).click();g.wait_for_timeout(900);z=f.evaluate(Q);m=sum(x!=y for x,y in zip(a,z));a=z
                if w==1440 and h==948:print(d,'step',i+1,'moves',m,'of',len(z))
                if m<1:bad.append(f'{w} {d} step {i+1} moves nothing')
        # the house tabs and the bar above move together; a disease and its button answer a real press
        f.evaluate("()=>{go({day:'may',on:[0,0,0]});go({day:'damp',on:[0,0,0]})}");f.locator('#clViews button').nth(2).click();g.wait_for_timeout(300)
        if g.locator('[data-day=may]').get_attribute('aria-pressed')!='true' or not f.locator('.ds').first.inner_text().startswith('Downy'):bad.append(f'{w} the House B tab did not open House B')
        f.locator('.ds').nth(2).click();f.locator('.r5 .lk[data-n=dis]').click()
        if 'Gray mold' not in f.locator('.more h3').inner_text():bad.append(f'{w} the opened page is not the one picked')
        f.locator('.more [data-f="1"]').click();g.wait_for_timeout(100)
        if not g.locator('#say.on').count():bad.append(f'{w} I found it says nothing')
        f.locator('.more .x').click();f.locator('button.sc').click();f.locator('.qa summary').nth(1).click();g.wait_for_timeout(150)
        if f.locator('.qa details[open]').count()!=1 or 'Autopilot' not in f.locator('.qa details[open]').inner_text():bad.append(f'{w} Scout does not answer')
        f.locator('.tell').click();f.locator('.more .x').click();f.locator('.go').click();g.wait_for_timeout(900)
        if '2 h' not in f.locator('.fx').inner_text() or not f.locator('.go.on').count():bad.append(f'{w} the action does not move the house')
        g.close()
    b.close()
print(n,'screens');print('\n'.join(sorted(set(bad))) or 'clean')
