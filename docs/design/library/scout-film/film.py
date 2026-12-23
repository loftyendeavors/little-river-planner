"""python3 make.py; python3 film.py film | shots t1 t2 ... | times"""
import sys,os,json,re,asyncio,subprocess,base64
sys.path.insert(0,os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','scout-guide-2'))
import film as F2
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));r=F2.r;FPS=60
def page():
    B=F2.B;css=''.join(r(p) for p in(B+'style.css',H+'/../home-page-3/page.css',H+'/../home-page-4/page.css',H+'/../scout-guide-2/guide.css',H+'/film.css'));f4=r(H+'/../home-page-4/film.js')
    js=''.join(r(B+f+'.js') for f in('beds','kit','w1','w2'))+r(H+'/../home-page-2/page.js')+r(H+'/../home-page-3/page.js')+r(H+'/../home-page-4/page.js')+re.split(r'\nconst FILM=',f4)[0]+'\nconst q='+re.search(r'\nconst q=(.*)',f4).group(1)+'\n'+r(H+'/film.js')+'\n'+r(H+'/farm.js')
    return f'<!DOCTYPE html><meta charset="utf-8"><style>{F2.face}{css}body{{background:#fff;padding:0}}</style><body><script>const I={json.dumps(F2.pics)};{js};document.body.innerHTML=FILM().replace(/%([\\w-]+)%/g,(m,k)=>I[k]||m)</script>'
async def open_(p):
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);x=await b.new_page(viewport={'width':1920,'height':1080});x.on('pageerror',lambda e:print('ERROR',e))
    if not os.path.exists('/tmp/farm.jpg'):
        y=await b.new_page(viewport={'width':1180,'height':700},device_scale_factor=4);await y.set_content(page());s=await y.evaluate('farmSVG()');await y.set_content('<body style="margin:0">'+s);await y.screenshot(path='/tmp/farm.jpg',type='jpeg',quality=92);await y.close()
    await x.set_content(page());await x.wait_for_timeout(500)
    await x.evaluate('async u=>{FM=await createImageBitmap(await (await fetch(u)).blob())}','data:image/jpeg;base64,'+base64.b64encode(open('/tmp/farm.jpg','rb').read()).decode())
    await x.evaluate('draw(T0-1.2)');await x.evaluate('draw(0)');return b,x
async def part(a,z,out):
    async with async_playwright() as p:
        b,g=await open_(p);f=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate',str(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-crf','18','-preset','veryfast','-threads','1','-pix_fmt','yuv420p',out],stdin=subprocess.PIPE)
        for i in range(a,z):
            await g.evaluate(f'draw({i/FPS})');f.stdin.write(await g.screenshot(type='jpeg',quality=93))
        f.stdin.close();assert f.wait()==0;await b.close()
async def main():
    m=sys.argv[1]
    async with async_playwright() as p:
        b,g=await open_(p);n=int(await g.evaluate('END')*FPS)
        if m=='times':print(json.dumps(await g.evaluate('({MI0,s:st_,y:yt,MO0,END,G0,AC,PA,RE,FI,OUT,FLY,tk:DONEAT,J:J.map(j=>j.i)})')))
        if m=='shots':
            for t in sys.argv[2:]:
                await g.evaluate(f'draw({t})');await g.screenshot(path=f'/tmp/v_{float(t):06.2f}.jpg',type='jpeg',quality=90)
        await b.close()
    if m=='film':
        a=int(sys.argv[2]);k=int(sys.argv[3]);await part(n*a//k,n*(a+1)//k,f'/tmp/p{a}.mp4')
if __name__=='__main__':asyncio.run(main())
