"""flock /tmp/chrome.lock python3 build.py            field-sheets.pdf, the four real days
   ... build.py 'field(H,D["2027-06-15"])' out.pdf [color] [--js extra.js]   any page"""
import json,os,re,sys,glob
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
A=sys.argv[1:];extra=''
if '--js' in A:i=A.index('--js');extra=r(A[i+1]);del A[i:i+2]
col='color' in A;A=[a for a in A if a!='color']
CALL=A[0] if A else ''.join(f'field(H,D["2027-{d}"]);' for d in('06-15','05-11','03-29','11-01'));OUT=A[1] if len(A)>1 else 'field-sheets.pdf'
D={os.path.basename(f)[6:16]:json.load(open(f)) for f in glob.glob('../round-4/data/field-*.json')}
open('/tmp/f5.html','w').write(f'<!doctype html><meta charset=utf-8><title>Field</title><style>{face}{r("field.css")}</style><body><main></main><script>{r("field.js")}\n{extra}\nconst D={json.dumps(D)};INK.color={str(col).lower()};document.fonts.load("700 12pt IS").then(()=>{{const H=document.querySelector("main");{CALL};window.done=1}})</script>')
CHECK='''()=>{const o=[...(window.info||[])];document.querySelectorAll('.pg').forEach((p,n)=>{const P=p.getBoundingClientRect(),F=p.querySelector('.ft').getBoundingClientRect();const T=[];p.querySelectorAll('.bd *').forEach(e=>{if(![...e.childNodes].some(c=>c.nodeType===3&&c.textContent.trim()))return;const g=document.createRange();g.selectNodeContents(e);const r=g.getBoundingClientRect(),z=parseFloat(getComputedStyle(e).fontSize)*(e.closest('svg')?96/72*.75:.75);T.push([r,e.textContent.slice(0,24),e]);if(z<8.99)o.push(`page ${n+1}: ${z.toFixed(1)} pt ${e.textContent}`);if(r.right>P.right-46||r.left<P.left+68||r.bottom>F.top+2)o.push(`page ${n+1}: outside "${e.textContent.slice(0,30)}"`);if(!e.closest('svg')&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push(`page ${n+1}: wide "${e.textContent.slice(0,40)}" ${e.scrollWidth-e.clientWidth}`)});
for(let i=0;i<T.length;i++)for(let j=i+1;j<T.length;j++){const a=T[i][0],b=T[j][0];if(T[i][2].contains(T[j][2]))continue;const w=Math.min(a.right,b.right)-Math.max(a.left,b.left),h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top);if(w>1&&h>4)o.push(`page ${n+1}: touch "${T[i][1]}" "${T[j][1]}"`)}});return[document.querySelectorAll('.pg').length+' pages',...new Set(o)].slice(0,40)}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page();g.on('pageerror',lambda e:print('ERROR',e));g.goto('file:///tmp/f5.html');g.wait_for_function('window.done',timeout=8000)
    for l in g.evaluate(CHECK):print(l)
    g.pdf(path=OUT,prefer_css_page_size=True,print_background=True);b.close()
