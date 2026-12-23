"""python3 film.py -> scout-guides-you.mp4; python3 film.py stills -> the board of stills from it."""
import re,os,sys,json,glob,base64,asyncio,subprocess
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));B=H+'/../rating-board-2/';r=lambda p:open(p,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(H+'/../rating-board-1/UI-rating-board-1.html')).group(0)
pics={os.path.basename(p)[:-5]:'data:image/webp;base64,'+base64.b64encode(open(p,'rb').read()).decode() for p in glob.glob(B+'pictures/*.webp')}
css=r(B+'style.css')+r(H+'/../home-page-3/page.css')+r(H+'/../home-page-4/page.css')+r(H+'/guide.css')
js=''.join(r(B+f+'.js') for f in('beds','kit','w1','w2'))+r(H+'/../home-page-2/page.js')+r(H+'/../home-page-3/page.js')+r(H+'/../home-page-4/page.js')+re.split(r'\nconst FILM=',r(H+'/../home-page-4/film.js'))[0]+'\nconst q='+re.search(r'\nconst q=(.*)',r(H+'/../home-page-4/film.js')).group(1)+'\n'+r(H+'/guide.js')
FPS=30;STILLS=[(1.6,'You press Scout','Once, at the top of Today.'),(5.4,'She asks','The job she means is the large one.'),(6.72,'“Yes.”','The tick draws, it lifts away, and the next comes up.'),(10.42,'“Not yet.”','It drops to “Left for now”. She goes on.'),(17.5,'“Twenty-two.”','She says the amount back before saving it.'),(23.78,'“Yes.”','One word a job, and the list closes up.'),(35.0,'This needs your press','Nothing goes to a house on a spoken yes.'),(41.5,'What is left','She says what stays, and stops.')]
async def m(mode):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        g=await b.new_page(viewport={'width':1200,'height':880},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERROR',e))
        await g.set_content(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}{css}body{{background:#fff;padding:0}}</style><body><script>const I={json.dumps(pics)};{js};document.body.innerHTML=FILM().replace(/%([\\w-]+)%/g,(m,k)=>I[k]||m)</script>');await g.wait_for_timeout(500);await g.evaluate('draw(0)')
        if mode=='film':
            n=int(await g.evaluate('END')*FPS);tmp=H+'/tmp.mp4'
            f=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','image2pipe','-framerate',str(FPS),'-c:v','mjpeg','-i','-','-c:v','libx264','-crf','20','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart',tmp],stdin=subprocess.PIPE)
            for i in range(n):
                await g.evaluate(f'draw({i/FPS})');f.stdin.write(await g.screenshot(type='jpeg',quality=92))
            f.stdin.close();assert f.wait()==0;os.replace(tmp,H+'/scout-guides-you.mp4')
        else:
            pass
            cells=''
            for i,(t,a,x) in enumerate(STILLS):
                await g.evaluate(f'draw({t})');im=base64.b64encode(await g.locator('#ph').screenshot()).decode()
                cells+=f'<div><div class="kk" style="min-height:118px"><i class="pinn">{i+1}</i><b>{a}</b><span>{x}</span></div><img src="data:image/png;base64,{im}" style="width:390px;display:block;border-radius:44px"></div>'
            await g.set_viewport_size({'width':1760,'height':900});await g.evaluate('h=>document.body.innerHTML=h',f'<div class="board" style="width:1760px"><h1>Scout takes you through the day</h1><p>Stills from the film, scout-guides-you.mp4. Thursday, July 8, from your plan. What was picked, found and late is made up.</p><div style="display:grid;grid-template-columns:repeat(4,390px);gap:46px 32px">{cells}</div></div>');await g.wait_for_timeout(400)
            await g.locator('.board').screenshot(path=H+'/scout-guides-you.png')
        await b.close()
asyncio.run(m(sys.argv[1] if sys.argv[1:] else 'film'))
