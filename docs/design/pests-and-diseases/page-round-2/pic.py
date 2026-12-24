"""python3 pic.py page|threat|releases [scale] [-k]: puts the kit, pests.css, pests.js and <name>.js together, pictures the board as <name>.png and lists what spills or is under 13 px. -k keeps the html."""
import sys,os,base64
from playwright.sync_api import sync_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];sc=float(sys.argv[2]) if len(sys.argv)>2 and sys.argv[2][0]!='-' else 1.4
r=lambda f:open(f,encoding='utf8').read()
font=base64.b64encode(open('../../../../fonts/instrument-sans-latin-standard-normal.woff2','rb').read()).decode()
face='@font-face{font-family:"IS";font-weight:400 700;src:url(data:font/woff2;base64,'+font+')}'
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r("base.css")}\n{r("sys.css")}\n{r("pests.css")}</style><body><script>{{{r("kit0.js")}\n{r("kit.js")}\n{r("pests.js")}\n{r(n+".js")}\nplaceMarks()}}</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.lp,.p').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth,ph=p.classList.contains('p');p.querySelectorAll('*').forEach(e=>{const t=e.textContent.trim().slice(0,40);if(!t||e.closest('.mk,.fold'))return;const leaf=!e.children.length,r=e.getBoundingClientRect();if(!r.width)return;if(leaf&&(r.right>P.right-6*z||r.left<P.left+2*z))o.push(n+1+' side: '+t);if(leaf&&!p.matches('.scr,.one')&&r.bottom>P.bottom+1)o.push(n+1+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&!['inline','table-row'].includes(getComputedStyle(e).display)&&!e.closest('svg'))o.push(n+1+' wide: '+t);if(leaf&&parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+1+' small: '+t);const w=e.closest('.w');if(leaf&&w){const W=w.getBoundingClientRect();if(r.right>W.right-4*z||r.bottom>W.bottom-2*z)o.push(n+1+' out of its card: '+t)}});const R=[...p.querySelectorAll('.r')];R.forEach(q=>{const a=q.querySelector('.t'),b=q.querySelector('.v');if(!a||!b)return;const k=[...a.children].map(c=>c.getBoundingClientRect().right),v=b.getBoundingClientRect().left;if(Math.max(...k)>v-4*z)o.push(n+1+' touching: '+q.textContent.slice(0,40))})});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,50)}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=sc)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e));g.goto('file://'+os.path.abspath(n+'-f.html'));g.wait_for_timeout(900)
    for l in g.evaluate(CHECK):print(l)
    for q in g.evaluate("()=>[...document.querySelectorAll('[data-h]')].map(e=>e.dataset.h+' '+e.offsetHeight+' high')"):print(q)
    g.locator('.sheet').screenshot(path=n+'.png');b.close()
if '-k' not in sys.argv:os.remove(n+'-f.html')
i=Image.open(n+'.png').convert('RGB');i.save(n+'.png',optimize=True);print(n,i.size,os.path.getsize(n+'.png')//1024,'KB')
