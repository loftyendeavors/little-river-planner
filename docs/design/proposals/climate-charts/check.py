"""Every screen of round 5 at six windows, every mix of steps, every detail: script errors, text on text, text outside its graph or cut off, anything past the edge, small print, dashes."""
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
scope.querySelectorAll('.tile,.fx>div,.st span,.act,.hd,.fig,.eq4,h3,h4').forEach(e=>{if(e.scrollWidth>e.clientWidth+1)o.push('too wide: '+e.className+' '+e.textContent.slice(0,40))});
const V=document.querySelector('.view1').getBoundingClientRect(),E=document.querySelector('.eq4').getBoundingClientRect(),P=document.querySelector('.plate').getBoundingClientRect();if(E.right>V.right-4)o.push('equipment past the picture');if(P.bottom>E.top)o.push('plate on equipment');
[...(scope===r5?r5.querySelectorAll('.tile'):[scope])].forEach(e=>{if(e.matches('.more')&&innerWidth<=700)return;if(e.scrollHeight>e.clientHeight+3)o.push('too tall: '+(e.dataset.n||e.className)+' '+(e.scrollHeight-e.clientHeight))});
scope.querySelectorAll('.pic').forEach(e=>{if(e.clientHeight<110)o.push('graph squeezed: '+e.clientHeight)});return o}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,h in((1440,948),(1440,840),(1920,1000),(2560,1300),(390,844),(360,740)):
        g=b.new_page(viewport={'width':w,'height':h});g.on('pageerror',lambda e:bad.append(str(e)));g.goto(F);g.wait_for_timeout(900);f=g.frames[1]
        for d in('damp','hot','live'):
            T=[t for t in itertools.product((0,1),repeat=3) if not t[2] or(d=='damp' and t[0] and t[1])]
            for t in T:
                f.evaluate('o=>go(o)',{'day':d,'on':t});g.wait_for_timeout(60);n+=1;tag=f"{w}x{h} {d} {''.join(map(str,t))}";bad+=[f'{tag}: {x}' for x in f.evaluate(J)]
                if t in((0,0,0),(1,1,0)):
                    for k in f.evaluate("()=>[...document.querySelectorAll('.r5 [data-n]')].map(e=>e.dataset.n)"):
                        f.evaluate("k=>document.querySelector(`[data-n=${k}]`).click()",k);n+=1;bad+=[f'{tag} {k} open: {x}' for x in f.evaluate(J)];f.evaluate('()=>close()')
                    for q in(-20,-5,0,3,11,24):
                        f.evaluate('q=>{S.h=q;paint()}',q);bad+=[f'{tag} hour {q}: {x}' for x in f.evaluate(J) if 'NaN' in x or 'wide' in x]
                    f.evaluate('()=>{S.h=null;paint()}')
            # a real press: the tick, the figure and the graph all move
            f.evaluate('o=>go(o)',{'day':d,'on':[0,0,0]});a=f.evaluate("()=>[...document.querySelectorAll('.r5 .fx,.r5 .grid .pic')].map(e=>e.innerHTML.replace(/#?\\b[a-z]\\d+(_\\d+)?\\b/g,''))")
            for i in range(f.locator('.st').count()):
                f.locator('.st').nth(i).click();g.wait_for_timeout(900);z=f.evaluate("()=>[...document.querySelectorAll('.r5 .fx,.r5 .grid .pic')].map(e=>e.innerHTML.replace(/#?\\b[a-z]\\d+(_\\d+)?\\b/g,''))");m=sum(x!=y for x,y in zip(a,z));a=z
                if w==1440 and h==948:print(d,'step',i+1,'moves',m,'of',len(z))
                if m<1:bad.append(f'{w} {d} step {i+1} moves nothing')
        g.close()
    b.close()
print(n,'screens');print('\n'.join(sorted(set(bad))) or 'clean')
