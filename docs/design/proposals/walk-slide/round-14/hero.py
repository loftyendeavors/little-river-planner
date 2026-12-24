"""The row drawn large, by the page's own code: python3 hero.py page.html outdir"""
import os,sys,base64
from playwright.sync_api import sync_playwright
f,o=sys.argv[1:3]; H=os.path.dirname(os.path.abspath(__file__))
JS="""([fn,W,Hh,s,wy,cx,am,lv,edge,bg])=>{const c=document.createElement('canvas');c.width=W*2;c.height=Hh*2;const g=c.getContext('2d');g.scale(2,2);g.imageSmoothingQuality='high';if(bg){g.fillStyle=bg;g.fillRect(0,0,W,Hh)}const F=q=>eval('('+q+')');(fn==='flat'?flatArt:rowArt)(g,W,Hh,s,wy,cx,F(am),F(lv),{edge});return c.toDataURL('image/png')}"""
E=lambda t:f"i=>{{const e=ez(({t}-(3-clamp(i,-4,3))*230)/1500);return 12*e}}"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_page(); pg.goto('file://'+os.path.abspath(f)); pg.wait_for_timeout(1500); pg.add_script_tag(content=open(H+'/tried/flat.js').read())
    for n,a in {'h-before':['row',1190,1080,12.4,90,595-60,'i=>0','i=>0',None,'#f5f8f2'],'h-after':['row',1190,1080,12.4,90,595-60,'i=>12','i=>1',None,'#f5f8f2'],
                'h-mid':['row',1190,1080,12.4,90,535,E(1450),E(1450).replace('12*e','e'),None,'#f5f8f2'],'h-flat':['flat',1190,1080,12.4,90,535,'i=>12','i=>1',None,'#f5f8f2']}.items():
        open(f'{o}/{n}.png','wb').write(base64.b64decode(pg.evaluate(JS,a).split(',')[1]))
    b.close()
