"""Stills of the movement, each held at its moment: the pill under a thumb, a page going on and back, a job folding. python3 stills.py page.html outdir"""
import os,sys
from playwright.sync_api import sync_playwright
f,o=sys.argv[1:3]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); pg=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True).new_page(); pg.on('pageerror',lambda e:print('ERR',e)); pg.goto('file://'+os.path.abspath(f)); pg.wait_for_timeout(1500); pg.evaluate("window.SpeechRecognition=undefined")
    snap=lambda n:pg.screenshot(path=f'{o}/{n}.png')
    go=lambda k,s:(pg.evaluate("([k,s])=>{S=NEW();eval(s);way='';at=idx(k);draw()}",[k,s]),pg.wait_for_timeout(700))
    hold=lambda ms:pg.evaluate("ms=>document.getAnimations().forEach(a=>{a.pause();a.currentTime=ms})",ms)
    # the pill: a thumb lands on it, slides right, lets go
    go('full',''); snap('p0'); r=pg.evaluate("(()=>{const r=document.querySelector('.hn').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); pg.mouse.move(*r); pg.mouse.down()
    x=0
    for n,to in (('p1',46),('p2',74)):
        while x<to: x+=2; pg.mouse.move(r[0]+x,r[1])
        pg.wait_for_timeout(250); snap(n)
    pg.wait_for_timeout(200); pg.mouse.move(r[0]+x,r[1]); pg.mouse.up(); pg.wait_for_timeout(600); snap('p3')
    # a page: Next, held at 0, 90, 170 and 300 ms; then Back
    pg.evaluate("window.setTimeout_=window.setTimeout;window.setTimeout=(f,t,...a)=>t===310?0:setTimeout_(f,t,...a)")
    for tag,k,s,js in (('n','full','S.look.full=3',"to('signs')"),('b','signs','S.look.full=3',"to('full','bwd')")):
        for i,ms in enumerate((0,60,130,300)):
            go(k,s)
            if i==0: snap(tag+'0'); continue
            pg.evaluate(js); hold(ms); pg.wait_for_timeout(120); snap(f'{tag}{i}'); pg.evaluate("document.querySelectorAll('.was').forEach(e=>e.remove())")
    # a job: pressed, held on its way to one line
    for i,ms in enumerate((0,70,150,300)):
        go('done','')
        if i: pg.evaluate("document.querySelector('[data-t=\"0\"]').click()"); hold(ms); pg.wait_for_timeout(120)
        snap(f't{i}')
    b.close()
