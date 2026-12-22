"""Every screen of round 4 at five windows, both versions, every detail: script errors, text on text, text cut off or outside its graph, anything past the edge, dashes."""
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'drawing.html').as_uri();bad=[];n=0
J="""()=>{const o=[],r4=document.querySelector('.r4');const scope=document.querySelector('.r4 .more')||r4;scope.querySelectorAll('.pic svg').forEach(s=>{const n=(s.getAttribute('aria-label')||'').slice(0,30),Q=s.getBoundingClientRect(),t=[...s.querySelectorAll('text')].filter(e=>e.textContent&&!e.closest('.tg')).map(e=>[e.textContent,e.getBoundingClientRect()]);
t.forEach(([w,r])=>{if(r.left<Q.left-9||r.right>Q.right+9||r.top<Q.top-14||r.bottom>Q.bottom+5)o.push(n+': outside "'+w+'"')});
for(let a=0;a<t.length;a++)for(let b=a+1;b<t.length;b++){const p=t[a][1],q=t[b][1],w=Math.min(p.right,q.right)-Math.max(p.left,q.left),h=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(w>1.5&&h>5)o.push(n+': "'+t[a][0]+'" on "'+t[b][0]+'"')}
if(s.querySelector('[stroke-dasharray]'))o.push('dashed');if(/NaN|undefined/.test(s.innerHTML))o.push(n+': NaN')});
if(document.documentElement.scrollWidth>innerWidth+1)o.push('wide');
scope.querySelectorAll('.tile,.fx>div,.todo li>div,.do,h3,.eq4').forEach(e=>{if(e.scrollWidth>e.clientWidth+1)o.push('too wide: '+e.className+' '+e.textContent.slice(0,40))});
[...(scope===r4?r4.querySelectorAll('.tile'):[scope])].forEach(e=>{if(e.matches('.more')&&innerWidth<700)return;if(e.scrollHeight>e.clientHeight+3)o.push('too tall: '+(e.dataset.n||e.className)+' '+(e.scrollHeight-e.clientHeight))});
scope.querySelectorAll('.pic').forEach(e=>{if(e.clientHeight<90)o.push('graph squeezed: '+e.clientHeight)});return o}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,h in((1440,948),(1707,908),(2560,1248),(390,844),(360,740)):
        g=b.new_page(viewport={'width':w,'height':h});g.on('pageerror',lambda e:bad.append(str(e)));g.goto(F);g.wait_for_timeout(900);f=g.frames[1]
        for d in('live','hot','damp'):
            for v in(1,2):
                f.evaluate('o=>go(o)',{'day':d,'ver':v});g.wait_for_timeout(120);n+=1;bad+=[f'{w} {d} {v}: {x}' for x in f.evaluate(J)]
                f.evaluate('()=>setH(-7)');bad+=[f'{w} {d} {v} at 7 h ago: {x}' for x in f.evaluate(J) if 'NaN' in x];f.evaluate('()=>setH(0)')
                for k in f.evaluate("()=>[...document.querySelectorAll('.r4 [data-n]')].map(e=>e.dataset.n)"):
                    f.evaluate("k=>document.querySelector(`[data-n=${k}]`).click()",k);n+=1;bad+=[f'{w} {d} {v} {k} open: {x}' for x in f.evaluate(J)];f.evaluate('()=>close()')
        g.close()
    b.close()
print(n,'screens');print('\n'.join(sorted(set(bad))) or 'clean')
