"""python3 film.py [seconds ...]: with seconds, pictures of those moments in /tmp/w/f; without, the film tour-marker.mp4. The page's clock is stepped, nothing is recorded in real time."""
import sys,os,asyncio,subprocess,shutil
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H)
import frame
from playwright.async_api import async_playwright
r=lambda f:open(H+'/'+f,encoding='utf8').read()
O='/tmp/w/f';shutil.rmtree(O,ignore_errors=True);os.makedirs(O);FPS=30;LEN=12
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1706,'height':842})
    g.on('pageerror',lambda e:print('ERR',e))
    open('/tmp/w/film.html','w').write(frame.today(r('mark.css')+'body{margin:0}',r('mark.js')+r('scene.js')+r('film.js')))
    await g.goto('file:///tmp/w/film.html');await g.wait_for_timeout(800)
    T=[float(x) for x in sys.argv[1:]] or [i/FPS for i in range(FPS*LEN)]
    for i,t in enumerate(T):
      await g.evaluate(f'setT({t})');await g.screenshot(path=f'{O}/{i:04d}.jpg',type='jpeg',quality=95)
    await b.close()
asyncio.run(m())
if len(sys.argv)<2:
  subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate',str(FPS),'-i',O+'/%04d.jpg','-c:v','libx264','-crf','19','-preset','slow','-pix_fmt','yuv420p','-movflags','+faststart',H+'/tour-marker.mp4'])
  print(os.path.getsize(H+'/tour-marker.mp4')//1024,'KB')
