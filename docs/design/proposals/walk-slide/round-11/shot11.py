from playwright.sync_api import sync_playwright
from PIL import Image
import sys
src=open('shot10.py').read(); exec(src[src.index('P=['):src.index('\nwith')])
tag=sys.argv[1]; w,h=map(int,(sys.argv[2] if len(sys.argv)>2 else '390x844').split('x'))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True).new_page(); pg.on('pageerror',lambda e:print('ERR',e))
    pg.goto('file:///home/claude/w/r9/Walk - round 11.html'); pg.wait_for_timeout(1300); pg.evaluate("window.SpeechRecognition=undefined")
    for i,(k,st) in enumerate(P):
        pg.evaluate("([k,s])=>{S=NEW();eval(s);way='';at=idx(k);draw()}",[k,st]); pg.wait_for_timeout(600); pg.screenshot(path=f'/tmp/{tag}{i}.png')
        if i in(0,2,3,7): print(k,pg.evaluate("""()=>{const r=document.querySelector('.rail'),h=r&&r.querySelector('.hn');return r?[r.dataset.pad,h&&[h.offsetWidth,h.offsetHeight]]:0}"""))
