"""flock /tmp/chrome.lock python3 print.py   Run before draw.py. Writes field-sheets.pdf (the four real days) and pics/ (the poor printer, the kept pages), and checks every page:
nothing cut, touching or outside the paper, and no letter smaller than on round 5's page. (draw.py can't see into the sheets.)"""
import os,subprocess,sys,json
from PIL import Image
from playwright.sync_api import sync_playwright
H=os.path.dirname(os.path.abspath(__file__));P=H+'/../../parts/';r=lambda f:open(f,encoding='utf8').read();os.chdir(H);os.makedirs('pics',exist_ok=True)
html=lambda w:f'''<!DOCTYPE html><meta charset="utf-8"><title>Field</title><base href="file://{H}/"><style>@font-face{{font-family:IS;src:url(file://{P}../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}</style><body><script>window.PRINT="{w}";const PARTS="file://{P}";{r(P+"icons.js")}\n{r(P+"parts.js")}\n{{{r("field-sheet.js")}}}
Promise.all(['400','600','700'].map(w=>document.fonts.load(w+' 12pt IS'))).then(()=>{{go();window.done=1}})</script>'''
src=r('../round-5/build.py');CHECK=src.split("CHECK='''")[1].split("'''")[0]
SIZES='''()=>{const o={};document.querySelectorAll('.pg').forEach(p=>p.querySelectorAll('*').forEach(e=>{const t=[...e.childNodes].filter(c=>c.nodeType===3&&c.data.trim()).map(c=>c.data.trim()).join(' ');if(!t)return;const z=parseFloat(getComputedStyle(e).fontSize)*(e.closest('svg')?1:.75);(o[z.toFixed(2)]=o[z.toFixed(2)]||new Set).add(t.slice(0,18))}));return Object.fromEntries(Object.entries(o).map(([k,v])=>[k,[...v].slice(0,3)]))}'''
bad=0
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    for w,out in(('all','field-sheets.pdf'),('color','/tmp/field-color.pdf'),('odd','/tmp/field-odd.pdf')):
        g=b.new_page();g.on('pageerror',lambda e:print('ERROR',e));t=f'{H}/.p.html';open(t,'w').write(html(w));g.goto('file://'+t);g.wait_for_function('window.done',timeout=9000)
        L=g.evaluate(CHECK);print(w,*L,sep='\n  ');bad+=sum(x.startswith('page') for x in L);print('  letters',json.dumps(g.evaluate(SIZES),ensure_ascii=False));g.pdf(path=out,prefer_css_page_size=True,print_background=True);os.remove(t)
    b.close()
subprocess.run(['pdftoppm','-r','150','-f','2','-l','2','-singlefile','-mono','field-sheets.pdf','/tmp/fs-mono'],check=True);Image.open('/tmp/fs-mono.pbm').convert('L').crop((92,238,1275,815)).save('pics/poor-printer.png',optimize=True)
for n in(1,2):subprocess.run(['pdftoppm','-r','72','-f',str(n),'-l',str(n),'-singlefile','-png','../round-5/field-sheets.pdf',f'/tmp/fs{n}'],check=True);Image.open(f'/tmp/fs{n}.png').convert('RGB').save(f'pics/kept-{n}.webp',quality=90,method=6)
print('sheets clean' if not bad else f'{bad} TO MEND')
