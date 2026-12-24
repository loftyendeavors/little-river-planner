"""python3 board.py : joins the kit's css, crate2.js, crate.js, board.js and pictures them as board.png and board.webp. Run crate3d.py, pack.py and tower-pics.py first if their files are gone."""
import re,os
from playwright.sync_api import sync_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read();K='../../all-together/kit/'
def small(i):
    # under 3 MB: the palette is made from a picture where the flowers count for more, or the greens take every color
    i=i.resize((1900,round(i.height*1900/i.width)),Image.LANCZOS);ph=Image.new('RGB',(1900,i.height+1200));ph.paste(i);C=i.crop((680,1860,1460,2260)).resize((1900,1200));ph.paste(C,(0,i.height))
    pal=ph.quantize(256,method=Image.Quantize.MAXCOVERAGE,kmeans=8);i.quantize(palette=pal,dither=Image.Dither.FLOYDSTEINBERG).save('board.png',optimize=True)
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
ico=r('../../crop-card/round-11/kit0.js')
open('board.html','w',encoding='utf8').write(f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><title>Towers and flower crates</title><style>{face}{r(K+"base.css")}{r(K+"sys.css")}{r("board.css")}</style><body><script>{r("../round-1/assets.js")}\n{ico}</script><script>window.GEO={r("tw/geo.json")};{r("crate2.js")}\n{{{r("crate.js")}\n{r("board.js")}}}</script></html>')
CHECK='''()=>{const o=[],f={};document.querySelectorAll('.lap,.phn').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim())return;const r=e.getBoundingClientRect(),z=parseFloat(getComputedStyle(e).fontSize);(f[n]=f[n]||new Set).add(z);if(r.right>P.right-6||r.left<P.left+4||r.bottom>P.bottom)o.push(n+' out '+e.textContent.slice(0,30));if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(n+' wide '+e.textContent.slice(0,30));if(z<13)o.push('small '+e.textContent)})});document.querySelectorAll('.phn .key,.phn .v3 span,.phn .n6 span,.phn .bk').forEach(e=>{const r=e.getBoundingClientRect();if(r.width<48||r.height<48)o.push('press '+r.width+'x'+r.height)});return o.concat(Object.entries(f).map(([k,v])=>k+' sizes '+[...v].sort((a,b)=>a-b)))}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=b.new_page(viewport={'width':2520,'height':1200});g.on('console',lambda c:print(c.text));g.on('pageerror',lambda e:print('ERROR',e))
    g.goto('file://'+os.path.abspath('board.html'));g.wait_for_timeout(2500);[print(x) for x in g.evaluate(CHECK)];g.locator('.sheet').screenshot(path='board.png')
    for i in range(2):g.locator('.st:has(.lap)').nth(i).screenshot(path=f'/tmp/tc/lap{i}.png')
    for i in range(g.locator('.row4').count()):g.locator('.row4').nth(i).screenshot(path=f'/tmp/tc/ph{i}.png')
    for i in range(g.locator('.sec').count()):g.locator('.sec').nth(i).screenshot(path=f'/tmp/tc/sec{i}.png')
    b.close()
i=Image.open('board.png').convert('RGB');i.save('board.webp',quality=90,method=6);small(i);print(i.size,os.path.getsize('board.png')//1024,os.path.getsize('board.webp')//1024,'KB')
