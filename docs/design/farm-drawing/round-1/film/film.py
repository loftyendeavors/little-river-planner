"""python3 film/film.py stills 3 9.5 ...  pictures those seconds; python3 film/film.py part 0 14  writes one piece; python3 film/film.py join  puts the pieces together. 1920 x 1080, 60 frames a second."""
import sys,re,os,subprocess,glob
from playwright.sync_api import sync_playwright
D=os.path.dirname(os.path.dirname(os.path.abspath(__file__)));os.chdir(D);O='/tmp/setup-w/film/';r=lambda f:open(f,encoding='utf8').read()
if sys.argv[1]=='join':
    ps=sorted(glob.glob(O+'part-*.mp4'));open(O+'l.txt','w').write(''.join(f"file '{p}'\n" for p in ps));subprocess.run(['ffmpeg','-v','error','-y','-f','concat','-safe','0','-i',O+'l.txt','-c','copy','-movflags','+faststart','setup-5-making-a-garden.mp4'],check=True);sys.exit()
ARG=['--no-sandbox','--allow-file-access-from-files','--disable-background-networking','--disable-sync','--disable-component-update']
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=ARG)
    if not os.path.exists(O+'ground.jpg'):   # the same made-up ground, 8 px a foot
        ns={'__file__':D+'/ground.py'};exec(r('ground.py').split('sk=f')[0],ns);g=b.new_page(viewport={'width':1120,'height':720},device_scale_factor=4);g.set_content('<body style="margin:0">'+ns['svg']);g.wait_for_timeout(400);g.screenshot(path=O+'ground.jpg',type='jpeg',quality=88,clip={'x':260,'y':40,'width':720,'height':430});g.close()
    face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
    js='\n'.join(r(f) for f in('farm.js','kit0.js','kit.js','bar.js','m.js','parts.js','g.js','film/film.js'))
    open(O+'f.html','w').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n'+'\n'.join(r(f) for f in('base.css','sys.css','bar.css','map.css','setup.css','film/film.css'))+f'</style><body><script>document.fonts.load("620 13px IS").then(()=>{{{js};window.ok=1}})</script>')
    g=b.new_page(viewport={'width':1920,'height':1080});g.on('pageerror',lambda e:print('ERROR',e));g.goto('file://'+O+'f.html');g.wait_for_function('window.ok');g.evaluate('frame(0)');g.wait_for_timeout(500)
    shot=lambda t:(g.evaluate(f'frame({t})'),g.screenshot(type='jpeg',quality=92))[1]
    if sys.argv[1]=='stills':
        for t in sys.argv[2:]:open(f'{O}s-{float(t):05.1f}.jpg','wb').write(shot(float(t)))
    else:
        a,z=map(float,sys.argv[2:4]);tmp=f'{O}tmp-{int(a):02d}.mp4'
        f=subprocess.Popen(['ffmpeg','-v','error','-y','-f','image2pipe','-c:v','mjpeg','-framerate','60','-i','-','-vf','scale=in_range=full:out_range=tv,format=yuv420p','-c:v','libx264','-preset','medium','-crf','20','-tune','animation','-color_range','tv',tmp],stdin=subprocess.PIPE)
        for i in range(round(a*60),round(z*60)):f.stdin.write(shot(i/60))
        f.stdin.close();assert f.wait()==0;os.rename(tmp,f'{O}part-{int(a):02d}.mp4')
    b.close()
