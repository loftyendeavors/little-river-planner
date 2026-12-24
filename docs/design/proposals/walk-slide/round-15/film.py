"""python3 film.py page.html out.mp4: both movements at 60 frames a second, drawn frame by frame on a held clock"""
import os,subprocess,sys,tempfile
from playwright.sync_api import sync_playwright
f,o=map(os.path.abspath,sys.argv[1:3]);T=tempfile.mkdtemp();N=560
CLOCK="let T=0,Q=[],K=0;performance.now=()=>T;window.requestAnimationFrame=f=>(Q.push(f),++K);window.tick=()=>{T+=1000/60;const q=Q;Q=[];q.forEach(f=>f(T))}"
DOT="const d=document.createElement('div');d.id='fg';d.style.cssText='position:fixed;z-index:99;left:-23px;top:-23px;width:46px;height:46px;border-radius:23px;background:#13241c2e;box-shadow:0 0 0 2px #fff9;opacity:0';document.body.append(d);window.fg=(x,y,a)=>{d.style.transform=`translate(${x}px,${y}px)`;d.style.opacity=a}"
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for k in('lower','wheel'):
        pg=b.new_page(viewport={'width':390,'height':844},device_scale_factor=1.5);pg.add_init_script(CLOCK);pg.goto('file://'+f+'#'+k);pg.wait_for_timeout(700)
        if k=='wheel': pg.evaluate("S.start=9;S.pl=0;S.mm=[0,0,0];draw()")
        pg.evaluate(DOT);pg.evaluate("tick();tick()")
        for n in range(N):
            if k=='lower':
                if n==50: pg.evaluate("fg(195,792,1)")
                if n==62: pg.evaluate("fg(0,0,0);document.querySelector('[data-y]').click()")
                if n==290: pg.evaluate("fg(105,720,1)")
                if n==302: pg.evaluate("fg(0,0,0);document.querySelector('[data-u]').click()")
            else:
                # a drag that follows the finger, then a throw, then two presses on a neighbor
                def drag(n0,x0,d,c,v,to,t):
                    q=(n-n0)/c
                    if 0<=q<1: e=q*q*(2-q) ;pg.evaluate(f"WH.set({x0}+{d}*{e});fg({300-d*131*e},300,1)")
                    if n==n0+c: pg.evaluate(f"fg(0,0,0);WH.to({to},{v},{t})")
                drag(40,9,1.5,26,3.4,12,.5);drag(130,12,1.7,20,5,15,.56);drag(230,15,-1.6,24,-4,12,.52)
                for a,to,x in((330,13,327),(400,12,63),(460,13,327)):
                    if n==a: pg.evaluate(f"fg({x},300,1)")
                    if n==a+8: pg.evaluate(f"fg(0,0,0);WH.to({to},0,.38)")
            pg.evaluate("tick()");pg.screenshot(path=f'{T}/{k}{n:04d}.jpg',type='jpeg',quality=94)
        pg.close()
    b.close()
subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate','60','-i',f'{T}/lower%04d.jpg','-framerate','60','-i',f'{T}/wheel%04d.jpg','-filter_complex','[0]pad=iw+90:ih+60:30:30:0xe4ebe7[a];[1]pad=iw+60:ih+60:30:30:0xe4ebe7[b];[a][b]hstack,crop=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p','-c:v','libx264','-crf','18','-preset','slow','-movflags','+faststart',o],check=True);print(o,os.path.getsize(o)//1024,'KB')
