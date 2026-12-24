# Draws every idea as out/<id>.png. Run build.py first: it puts the pictures and the lettering in place.
import sys,glob,os
from playwright.sync_api import sync_playwright
ids=sys.argv[1].split(',') if len(sys.argv)>1 else None
js=''.join(open(f).read()+'\n' for f in ['kit.js']+sorted(glob.glob('d[0-9].js')))
page='''<!DOCTYPE html><meta charset=utf-8><style>@font-face{font-family:IS;src:url(IS.woff2);font-weight:400 700}*{margin:0}body{background:#fff}svg{display:block;font-family:IS;font-variant-numeric:tabular-nums}</style><div id=r></div><script>'''+js+'''
window.go=k=>{sd=7;uid=0;document.getElementById('r').innerHTML=`<svg id="s" width="400" height="320" viewBox="0 0 400 320">${DEFS}${D[k]()}</svg>`;return Promise.all([document.fonts.ready,...[...document.querySelectorAll('image')].map(i=>new Promise(r=>{const m=new Image();m.onload=m.onerror=r;m.src=i.getAttribute('href')}))])}</script>'''
open('one.html','w').write(page)
os.makedirs('out',exist_ok=True)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    pg=b.new_page(viewport={'width':420,'height':340},device_scale_factor=3)
    pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('file://'+os.path.abspath('one.html'))
    for k in ids or pg.evaluate('Object.keys(D)'):
        try:
            pg.evaluate('k=>go(k)',k);pg.wait_for_timeout(120);pg.locator('#s').screenshot(path=f'out/{k}.png')
        except Exception as e: print(k,str(e)[:300])
    b.close()
