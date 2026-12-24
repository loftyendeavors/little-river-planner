"""python3 build.py ["" print-sheets-color.pdf color]: lays out the sheets and prints them with Chrome (Letter, true size), then says what is wrong on them."""
import json,os,re,sys
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
DAYS=[os.path.basename(f)[6:16] for f in sorted(__import__('glob').glob('data/field-*.json'))]
ALL='field(H,D["2027-03-29"]);field(H,D["2027-06-15"]);field(H,D["2027-05-11"]);sowFull(H,A);nurseryOne(H,A);tags(H,A);pack(H,A,O);week(H,A)'
CALL=sys.argv[1] if len(sys.argv)>1 and sys.argv[1] else ALL;OUT=sys.argv[2] if len(sys.argv)>2 else 'print-sheets-sample.pdf';COL='color' in sys.argv
extra=sys.argv[sys.argv.index('--js')+1] if '--js' in sys.argv else ''
open('sheets-f.html','w',encoding='utf8').write(f'<!doctype html><meta charset="utf-8"><title>Print sheets</title><style>{face}\n{r("sheets.css")}</style><body><main></main><script>{r("sheets.js")}\n{r("field.js")}\nconst A={r("data/apr19.json")},D={{{','.join(chr(34)+d+chr(34)+':'+r('data/field-'+d+'.json') for d in DAYS)}}},O={r("data/orders.json")};{r(extra) if extra else ""};INK.color={str(COL).lower()};document.fonts.load("700 12pt IS").then(()=>{{const H=document.querySelector("main");{CALL};window.done=1}})</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.pg').forEach((p,n)=>{const P=p.getBoundingClientRect(),b=p.querySelector('.bd');if(b.scrollHeight>b.clientHeight+1)o.push(`page ${n+1}: body runs over by ${b.scrollHeight-b.clientHeight}`);p.querySelectorAll('*').forEach(e=>{const t=[...e.childNodes].some(c=>c.nodeType===3&&c.textContent.trim());if(!t)return;const s=e.closest('svg'),k=s?s.getBoundingClientRect().width/(s.viewBox.baseVal.width||1)*72/96:.75,f=parseFloat(getComputedStyle(e).fontSize)*k*(1);if(f<8.99)o.push(`page ${n+1}: ${f.toFixed(1)} pt "${e.textContent.slice(0,30)}"`);const rg=document.createRange();rg.selectNodeContents(e);const r=rg.getBoundingClientRect();if(r.right>P.right-46||r.left<P.left+68)o.push(`page ${n+1}: edge "${e.textContent.slice(0,30)}"`);if(!s&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push(`page ${n+1}: wide "${e.textContent.slice(0,30)}"`)});const L=[...p.querySelectorAll('.lb')];L.forEach((a,i)=>{const c=L[i+1];if(c&&c.parentNode===a.parentNode&&a.getBoundingClientRect().bottom>c.getBoundingClientRect().top+1)o.push(`page ${n+1}: labels touch "${a.textContent.slice(0,24)}"`)})});return[document.querySelectorAll('.pg').length+' pages',...new Set(o)].slice(0,40)}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page();g.on('pageerror',lambda e:print('ERROR',e));g.goto('file://'+os.path.abspath('sheets-f.html'));g.wait_for_function('window.done',timeout=20000)
    for l in g.evaluate(CHECK):print(l)
    if CALL==ALL:   # the two nursery sheets must say the same rows and seeds
        Q='s=>[...document.querySelectorAll(s)].map(e=>[...e.children].map(x=>x.textContent.trim()).filter(Boolean))'
        A=['|'.join([t[0],re.search(r'ows? ([\d–]+)',t[2])[1],re.search(r'([\d,]+) seeds',t[1])[1],re.search(r', ([\d.]+) a cell',t[1])[1]]) for t in g.evaluate(Q,'.pg:not(.nur) .lb:not(.em)')]
        B=['|'.join([t[0],t[1],t[3],t[2]]) for t in g.evaluate(Q,'.nur .lb:not(.em)')]
        l=g.evaluate("""()=>[...document.querySelectorAll('.live')].map(e=>[...e.querySelectorAll('p')].map(p=>p.querySelector('b').textContent+p.querySelectorAll('.lt').length).join())""")
        print('nursery sheets agree' if A==B and l[0]==l[1] else f'NURSERY SHEETS DIFFER {A} {B}',len(A),'sowings',sum(int(x.split('|')[2].replace(',','')) for x in A),'seeds, live',l[0])
    g.pdf(path=OUT,prefer_css_page_size=True,print_background=True);b.close()
os.remove('sheets-f.html')
if not COL and CALL==ALL:
    import glob,subprocess,tempfile,img2pdf
    from PIL import Image
    d=tempfile.mkdtemp();subprocess.run(['pdftoppm','-r','600','-gray','-png',OUT,d+'/p'],check=True);F=sorted(glob.glob(d+'/p*.png'))
    for f in F:i=Image.open(f).convert('L').point([(v+8)//17 for v in range(256)]);q=Image.frombytes('P',i.size,i.tobytes());q.putpalette([v*17 for v in range(16) for _ in 'rgb']);q.save(f,bits=4,optimize=True,dpi=(600,600))
    open(OUT,'wb').write(img2pdf.convert(F,layout_fun=img2pdf.get_layout_fun((612,792))));mb=os.path.getsize(OUT)/1e6;print(f'{OUT} {mb:.1f} MB');assert mb<5
