"""Every screen of the drawing at five windows: script errors, text on text or outside its chart, anything past the edge, dashes, and that a pressed hour reads."""
from pathlib import Path
from playwright.sync_api import sync_playwright
F=(Path(__file__).resolve().parent/'Climate charts round 3.html').as_uri();bad=[];n=0
J="""()=>{const o=[];document.querySelectorAll('.ch svg.c').forEach(s=>{const R=s.getBoundingClientRect(),n=(s.getAttribute('aria-label')||'').slice(0,30);const t=[...s.querySelectorAll('text')].filter(e=>e.textContent&&!e.closest('.cu')).map(e=>[e.textContent,e.getBoundingClientRect()]);
t.forEach(([w,r])=>{if(r.left<R.left-1.5||r.right>R.right+1.5||r.top<R.top-2||r.bottom>R.bottom+2)o.push(n+': outside "'+w+'"')});
for(let a=0;a<t.length;a++)for(let b=a+1;b<t.length;b++){const p=t[a][1],q=t[b][1],w=Math.min(p.right,q.right)-Math.max(p.left,q.left),h=Math.min(p.bottom,q.bottom)-Math.max(p.top,q.top);if(w>1.5&&h>4)o.push(n+': "'+t[a][0]+'" on "'+t[b][0]+'"')}});
if(document.querySelector('.ch [stroke-dasharray]'))o.push('dashed');if(document.documentElement.scrollWidth>innerWidth+1)o.push('wide');
document.querySelectorAll('.wg2,.w1,.tr3,.ld2,.hero,.fg').forEach(e=>{if(e.scrollWidth>e.clientWidth+1)o.push('too wide: '+e.className+' '+e.textContent.slice(0,30));if(e.scrollHeight>e.clientHeight+2&&!e.matches('.tr3,.ld2,.fg'))o.push('too tall: '+e.className)});document.querySelectorAll('.act').forEach(e=>{const r=e.getBoundingClientRect();[...e.children].forEach(c=>{if(c.getBoundingClientRect().right>r.right+1)o.push('act runs out')})});return o}"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--no-sandbox'])
    for w,h in((1440,900),(1707,860),(2560,1200),(390,844),(360,740)):
        g=b.new_page(viewport={'width':w,'height':h});g.on('pageerror',lambda e:bad.append(str(e)));g.goto(F);g.wait_for_timeout(1000);f=g.frames[1]
        for d in('live','hot','damp'):
            for q in('all','a','b'):
                for fm in('trend','days','clock'):
                    f.evaluate('o=>go(o)',{'day':d,'page':q,'form':fm});g.wait_for_timeout(100);n+=1;bad+=[f'{w} {d} {q} {fm}: {x}' for x in f.evaluate(J)]
                f.evaluate("()=>setCur(-6)")
                if not f.evaluate("()=>document.querySelectorAll('.cu[opacity=\"1\"]').length"):bad.append(f'{w} {d} {q}: no reading')
                f.evaluate("()=>setCur(null)")
                for s in('[data-n]','[data-s]'):   # the nights behind a press, and back
                    if f.evaluate("s=>{const b=document.querySelector(s);if(!b)return false;b.click();return true}",s):n+=1;bad+=[f'{w} {d} {q} {s}: {x}' for x in f.evaluate(J)]
            f.evaluate('o=>go(o)',{'day':d,'page':'all','form':'old'});n+=1
        g.close()
    b.close()
print(n,'screens');print('\n'.join(bad) or 'clean')
