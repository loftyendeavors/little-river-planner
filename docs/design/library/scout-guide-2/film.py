"""python3 film.py film | shots t1 t2 ... | times. Draws from guide.js; the voice is joined afterwards from `times`."""
import re,os,sys,json,glob,base64,asyncio,subprocess
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));B=H+'/../rating-board-2/';r=lambda p:open(p,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(H+'/../rating-board-1/UI-rating-board-1.html')).group(0)
pics={os.path.basename(p)[:-5]:'data:image/webp;base64,'+base64.b64encode(open(p,'rb').read()).decode() for p in glob.glob(B+'pictures/*.webp')}
def page(g=H):
    css=r(B+'style.css')+r(H+'/../home-page-3/page.css')+r(H+'/../home-page-4/page.css')+r(g+'/guide.css')
    f4=r(H+'/../home-page-4/film.js')
    js=''.join(r(B+f+'.js') for f in('beds','kit','w1','w2'))+r(H+'/../home-page-2/page.js')+r(H+'/../home-page-3/page.js')+r(H+'/../home-page-4/page.js')+re.split(r'\nconst FILM=',f4)[0]+'\nconst q='+re.search(r'\nconst q=(.*)',f4).group(1)+'\n'+r(g+'/guide.js')
    return f'<!DOCTYPE html><meta charset="utf-8"><style>{face}{css}body{{background:#fff;padding:0}}</style><body><script>const I={json.dumps(pics)};{js};document.body.innerHTML=FILM().replace(/%([\\w-]+)%/g,(m,k)=>I[k]||m)</script>'
async def open_(p,g=H,scale=1.5):
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    x=await b.new_page(viewport={'width':1200,'height':880},device_scale_factor=scale);x.on('pageerror',lambda e:print('ERROR',e))
    await x.set_content(page(g));await x.wait_for_timeout(500);await x.evaluate('draw(0)');return b,x
FPS=30
async def part(a,z,out):
    async with async_playwright() as p:
        b,g=await open_(p);f=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate',str(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-crf','20','-preset','veryfast','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE)
        for i in range(a,z):
            await g.evaluate(f'draw({i/FPS})');f.stdin.write(await g.screenshot(type='jpeg',quality=92))
        f.stdin.close();assert f.wait()==0;await b.close()
async def main():
    m=sys.argv[1]
    async with async_playwright() as p:
        b,g=await open_(p)
        if m=='times':print(json.dumps(await g.evaluate('({s:st_,y:yt,END,AC,PA,RE,FI,J:J.map(j=>[j.i,j.o])})')))
        if m=='shots':
            for t in sys.argv[2:]:
                await g.evaluate(f'draw({t})');await g.screenshot(path=f'/tmp/s_{float(t):05.1f}.png')
        n=int(await g.evaluate('END')*FPS);await b.close()
    if m=='film':
        await asyncio.gather(part(0,n//2,'/tmp/a.mp4'),part(n//2,n,'/tmp/b.mp4'))
        open('/tmp/l.txt','w').write("file '/tmp/a.mp4'\nfile '/tmp/b.mp4'\n")
        subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i','/tmp/l.txt','-c','copy','-movflags','+faststart',H+'/scout-guides-you-2.mp4'],check=True)
if __name__=='__main__':asyncio.run(main())
