"""Presses through the drawing on a computer and a phone; fails on a script error, text over text in a chart, text outside its chart, anything past the edge, or a dashed line."""
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'Climate charts and widgets round 1.html').as_uri();bad=[];n=0
J="""()=>{const o=[];document.querySelectorAll('.ch svg.c').forEach((s,i)=>{const R=s.getBoundingClientRect(),n=(s.getAttribute('aria-label')||'').slice(0,34);const t=[...s.querySelectorAll('text')].filter(e=>e.textContent&&!e.closest('[opacity="0"]')&&!e.closest('.cu')).map(e=>[e.textContent,e.getBoundingClientRect()]);
t.forEach(([w,r])=>{if(r.left<R.left-1.5||r.right>R.right+1.5||r.top<R.top-1.5||r.bottom>R.bottom+2)o.push(n+': outside "'+w+'"')});
for(let a=0;a<t.length;a++)for(let b=a+1;b<t.length;b++){const p=t[a][1],q=t[b][1],w=Math.min(p.right,q.right)-Math.max(p.left,q.left),h=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(w>1.5&&h>4)o.push(n+': "'+t[a][0]+'" on "'+t[b][0]+'"')}});
if(document.querySelector('.ch [stroke-dasharray]'))o.push('dashed');if(document.documentElement.scrollWidth>innerWidth+1)o.push('wider than the window '+document.documentElement.scrollWidth);
document.querySelectorAll('.wg,.nc,.ld').forEach(e=>{if(e.scrollWidth>e.clientWidth+1)o.push('too wide: '+e.textContent.slice(0,30))});return o}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,h in((1440,900),(1707,860),(1100,800),(390,844),(360,740)):
        g=b.new_page(viewport={'width':w,'height':h});g.on('pageerror',lambda e:bad.append(str(e)));g.goto(F);g.wait_for_timeout(900);f=g.frames[1]
        for d in('live','hot','damp'):
            for q in('all','a','b'):
                f.evaluate('o=>go(o)',{'day':d,'page':q});g.wait_for_timeout(120);r=f.evaluate(J);n+=1;bad+=[f'{w} {d} {q}: {x}' for x in r]
                f.evaluate("()=>setCur(-6)");k=f.evaluate("()=>document.querySelectorAll('.cu[opacity=\"1\"]').length");f.evaluate("()=>setCur(null)")
                if not k:bad.append(f'{w} {d} {q}: no reading line')
        f.evaluate("()=>go({page:'all',mode:'old'})");f.evaluate("()=>go({mode:'new'})");f.evaluate("()=>document.querySelector('#clCards .cl-name').click()")
        if f.evaluate("()=>S.page")!='a':bad.append('card press')
        g.close()
    b.close()
print(n,'screens');print('\n'.join(bad) or 'clean')
