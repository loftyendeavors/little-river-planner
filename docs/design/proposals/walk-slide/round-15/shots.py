"""python3 shots.py page.html outdir: every state at its true size, laptop 1707 x 842 and phone 390 x 844, both at 2x"""
import os,sys
from playwright.sync_api import sync_playwright
f,o=sys.argv[1:3];only=sys.argv[3:]
L=[('lap-ask','S.view="ask"','lower'),('lap-done','S.view="done"','lower'),('lap-wheel','S.start=14;S.pl=2;S.mm=[13,11,0]','wheel')]
P=[('ph-ask','S.view="ask"','lower'),('ph-done','S.view="done"','lower'),('ph-change','S.view="change";S.rows[3]=0','lower'),('ph-cuke','S.view="ask";S.rows[3]=1;S.crop=1','lower'),('ph-cuke-done','S.view="done"','lower'),('ph-wheel','S.crop=0;S.start=13;S.pl=0;S.mm=[0,0,0]','wheel'),('ph-wheel-mid','S.start=12.45','wheel')]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for W,Hh,A in((1707,842,L),(390,844,P)):
        pg=b.new_page(viewport={'width':W,'height':Hh},device_scale_factor=2);pg.on('pageerror',lambda e:print('ERR',(e.stack or str(e))[:400]));pg.goto('file://'+os.path.abspath(f));pg.wait_for_timeout(700)
        for n,s,k in A:
            if only and n not in only: continue
            pg.evaluate(f"{s};S.page='{k}';draw()");pg.wait_for_timeout(500);pg.screenshot(path=f'{o}/{n}.png')
            c=pg.evaluate("[...document.querySelectorAll('button')].map(e=>{const r=e.getBoundingClientRect();return[Math.round(Math.min(r.width,r.height)),e.textContent.trim().slice(0,20),r.right>innerWidth||r.bottom>innerHeight-8,e.scrollWidth>e.clientWidth]}).filter(x=>x[0]<48||x[2]||x[3])");c and print(n,c)
    # the round before, for the board's left side
    B=os.path.abspath(__file__+'/../../../../all-together/night-dec-23/press/walk-r14-press-through.html')
    for W,Hh,A in((1707,842,[('was-lap','lowered','')]),(390,844,[('was-ask','lowered',''),('was-done','lowered',"document.querySelector('#app>.pg:not(.was) [data-n]').click()"),('was-wheel','wheel','WH.at(13)')])):
        if only and not any(n in only for n,_,_ in A): continue
        pg=b.new_page(viewport={'width':W,'height':Hh},device_scale_factor=2);pg.goto('file://'+B);pg.wait_for_timeout(1200);pg.evaluate("document.body.classList.add('nb')")
        for n,k,x in A: pg.evaluate(f"way='';at=idx('{k}');draw()");pg.wait_for_timeout(700);x and pg.evaluate(x);pg.wait_for_timeout(3600);pg.screenshot(path=f'{o}/{n}.png')
    b.close()
