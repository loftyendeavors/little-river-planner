"""python3 build.py: lays out the sheets and prints them with Chrome to print-sheets-sample.pdf (Letter, true size), then says what is wrong on them."""
import json,os,re,sys
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
CALL=sys.argv[1] if len(sys.argv)>1 else 'sowFull(H,A);nurseryOne(H,A);tags(H,A);field(H,M);pack(H,A,O);week(H,A)';OUT=sys.argv[2] if len(sys.argv)>2 else 'print-sheets-sample.pdf'
open('sheets-f.html','w',encoding='utf8').write(f'<!doctype html><meta charset="utf-8"><title>Print sheets</title><style>{face}\n{r("sheets.css")}</style><body><main></main><script>{r("sheets.js")}\nconst A={r("data/apr19.json")},M={r("data/may19.json")},O={r("data/orders.json")};document.fonts.load("700 12pt IS").then(()=>{{const H=document.querySelector("main");{CALL};window.done=1}})</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.pg').forEach((p,n)=>{const P=p.getBoundingClientRect(),b=p.querySelector('.bd');if(b.scrollHeight>b.clientHeight+1)o.push(`page ${n+1}: body runs over by ${b.scrollHeight-b.clientHeight}`);p.querySelectorAll('*').forEach(e=>{const t=[...e.childNodes].some(c=>c.nodeType===3&&c.textContent.trim());if(!t)return;const s=e.closest('svg'),k=s?s.getBoundingClientRect().width/(s.viewBox.baseVal.width||1)*72/96:.75,f=parseFloat(getComputedStyle(e).fontSize)*k*(1);if(f<8.99)o.push(`page ${n+1}: ${f.toFixed(1)} pt "${e.textContent.slice(0,30)}"`);const r=e.getBoundingClientRect();if(r.right>P.right-40||r.left<P.left+70)o.push(`page ${n+1}: edge "${e.textContent.slice(0,30)}"`);if(!s&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push(`page ${n+1}: wide "${e.textContent.slice(0,30)}"`)});const L=[...p.querySelectorAll('.lb,.ln')];L.forEach((a,i)=>{const c=L[i+1];if(c&&c.parentNode===a.parentNode&&a.getBoundingClientRect().bottom>c.getBoundingClientRect().top+1)o.push(`page ${n+1}: labels touch "${a.textContent.slice(0,24)}"`)})});return[document.querySelectorAll('.pg').length+' pages',...new Set(o)].slice(0,40)}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page();g.on('pageerror',lambda e:print('ERROR',e));g.goto('file://'+os.path.abspath('sheets-f.html'));g.wait_for_function('window.done',timeout=20000)
    for l in g.evaluate(CHECK):print(l)
    if len(sys.argv)<2:   # the two nursery sheets must say the same rows and seeds
        A=g.evaluate('''()=>[...document.querySelectorAll('.pg:not(.nur) .lb:not(.em)')].map(e=>{const t=e.innerText.replace(/\\s+/g,' ');return[e.querySelector('.n').textContent,t.match(/Rows? ([\\d–]+)/)[1],t.match(/([\\d,]+) seeds/)[1],t.match(/, ([\\d.]+) a cell/)[1]].join('|')})''')
        B=g.evaluate('''()=>[...document.querySelectorAll('.nur .ln:not(.em)')].map(e=>{const s=[...e.querySelectorAll(':scope>span')].map(x=>x.textContent);return[s[0],s[1],s[3],s[2]].join('|')})''')
        L='''()=>[...document.querySelectorAll('.live')].map(e=>[...e.querySelectorAll('p')].map(p=>p.querySelector('b').textContent+p.querySelectorAll('.lt').length).join())''';l=g.evaluate(L)
        print('nursery sheets agree' if A==B and l[0]==l[1] else 'NURSERY SHEETS DIFFER',len(A),'sowings',sum(int(x.split('|')[2].replace(',','')) for x in A),'seeds, live',l[0])
    g.pdf(path=OUT,prefer_css_page_size=True,print_background=True);b.close()
os.remove('sheets-f.html')
