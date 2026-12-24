"""python3 build.py: print-r4-sheets.pdf. python3 build.py 'field(H,D["2027-06-15"])' out.pdf [color]: any sheet. Says what is wrong on them."""
import json,os,re,sys
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
DAYS=[os.path.basename(f)[6:16] for f in sorted(__import__('glob').glob('data/field-*.json'))]
FIELD=''.join(f'field(H,D["{d}"]);' for d in ('2027-06-15','2027-03-29','2027-05-11','2027-11-01','2027-09-30'))
OTHER='sowFull(H,A);nurseryOne(H,A);tags(H,A);pack(H,A,O);week(H,A)'
if len(sys.argv)<2:   # his own Field days as lines, the other sheets as 600 dots an inch (their fine patterns make a 48 MB file as lines)
    import glob,subprocess,tempfile,img2pdf;from PIL import Image;from pypdf import PdfWriter
    d=tempfile.mkdtemp();me=os.path.abspath(__file__)
    for c,f in((FIELD,'field'),(OTHER,'other')):subprocess.run([sys.executable,me,c,f'{d}/{f}.pdf'],check=True)
    subprocess.run(['pdftoppm','-r','600','-gray','-png',d+'/other.pdf',d+'/p'],check=True);P=sorted(glob.glob(d+'/p*.png'))
    for f in P:i=Image.open(f).convert('L').point([(v+8)//17 for v in range(256)]);q=Image.frombytes('P',i.size,i.tobytes());q.putpalette([v*17 for v in range(16) for _ in 'rgb']);q.save(f,bits=4,optimize=True,dpi=(600,600))
    open(d+'/o2.pdf','wb').write(img2pdf.convert(P,layout_fun=img2pdf.get_layout_fun((612,792))));w=PdfWriter()
    for f in('field','o2'):w.append(f'{d}/{f}.pdf')
    w.write('print-r4-sheets.pdf');mb=os.path.getsize('print-r4-sheets.pdf')/1e6;print(len(w.pages),f'pages {mb:.1f} MB');assert mb<5;sys.exit()
CALL=sys.argv[1] or FIELD+OTHER
OUT=sys.argv[2] if len(sys.argv)>2 else 'print-sheets-sample.pdf';COL='color' in sys.argv
extra=sys.argv[sys.argv.index('--js')+1] if '--js' in sys.argv else ''
open('sheets-f.html','w',encoding='utf8').write(f'<!doctype html><meta charset="utf-8"><title>Print sheets</title><style>{face}\n{r("sheets.css")}</style><body><main></main><script>{r("sheets.js")}\n{r("field.js")}\nconst A={r("data/apr19.json")},D={{{','.join(chr(34)+d+chr(34)+':'+r('data/field-'+d+'.json') for d in DAYS)}}},O={r("data/orders.json")};{r(extra) if extra else ""};INK.color={str(COL).lower()};document.fonts.load("700 12pt IS").then(()=>{{for(const d in D)if(D[d].farm==="Little River")D[d].ports=44;const H=document.querySelector("main");{CALL};window.done=1}})</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.pg').forEach((p,n)=>{const P=p.getBoundingClientRect(),b=p.querySelector('.bd');if(b.scrollHeight>b.clientHeight+1)o.push(`page ${n+1}: body runs over by ${b.scrollHeight-b.clientHeight}`);p.querySelectorAll('*').forEach(e=>{const t=[...e.childNodes].some(c=>c.nodeType===3&&c.textContent.trim());if(!t)return;const s=e.closest('svg'),k=s?s.getBoundingClientRect().width/(s.viewBox.baseVal.width||1)*72/96:.75,f=parseFloat(getComputedStyle(e).fontSize)*k*(1);if(f<8.99)o.push(`page ${n+1}: ${f.toFixed(1)} pt "${e.textContent.slice(0,30)}"`);const rg=document.createRange();rg.selectNodeContents(e);const r=rg.getBoundingClientRect();if(r.right>P.right-46||r.left<P.left+68)o.push(`page ${n+1}: edge "${e.textContent.slice(0,30)}"`);if(!s&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push(`page ${n+1}: wide "${e.textContent.slice(0,30)}"`)});const L=[...p.querySelectorAll('.lb')];L.forEach((a,i)=>{const c=L[i+1];if(c&&c.parentNode===a.parentNode&&a.getBoundingClientRect().bottom>c.getBoundingClientRect().top+1)o.push(`page ${n+1}: labels touch "${a.textContent.slice(0,24)}"`)})});return[document.querySelectorAll('.pg').length+' pages',...new Set(o)].slice(0,40)}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page();g.on('pageerror',lambda e:print('ERROR',e));g.goto('file://'+os.path.abspath('sheets-f.html'));g.wait_for_function('window.done',timeout=20000)
    for l in g.evaluate(CHECK):print(l)
    if CALL==FIELD+OTHER or CALL==OTHER:   # the two nursery sheets must say the same rows and seeds
        Q='s=>[...document.querySelectorAll(s)].map(e=>[...e.children].map(x=>x.textContent.trim()).filter(Boolean))'
        A=['|'.join([t[0],re.search(r'ows? ([\d–]+)',t[2])[1],re.search(r'([\d,]+) seeds',t[1])[1],re.search(r', ([\d.]+) a cell',t[1])[1]]) for t in g.evaluate(Q,'.pg:not(.nur) .lb:not(.em)')]
        B=['|'.join([t[0],t[1],t[3],t[2]]) for t in g.evaluate(Q,'.nur .lb:not(.em)')]
        l=g.evaluate("""()=>[...document.querySelectorAll('.live')].map(e=>[...e.querySelectorAll('p')].map(p=>p.querySelector('b').textContent+p.querySelectorAll('.lt').length).join())""")
        print('nursery sheets agree' if A==B and l[0]==l[1] else f'NURSERY SHEETS DIFFER {A} {B}',len(A),'sowings',sum(int(x.split('|')[2].replace(',','')) for x in A),'seeds, live',l[0])
    g.pdf(path=OUT,prefer_css_page_size=True,print_background=True);b.close()
os.remove('sheets-f.html')
