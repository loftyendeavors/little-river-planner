"""python3 film.py -> how-it-moves.mp4 and 4-how-it-moves.png (stills of the same film), from film.js."""
import re,os,sys,json,glob,base64,asyncio,subprocess
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));B=H+'/../rating-board-2/';r=lambda p:open(p,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(H+'/../rating-board-1/UI-rating-board-1.html')).group(0)
pics={os.path.basename(p)[:-5]:'data:image/webp;base64,'+base64.b64encode(open(p,'rb').read()).decode() for p in glob.glob(B+'pictures/*.webp')}
css=r(B+'style.css')+r(H+'/../home-page-3/page.css')+r(H+'/page.css')
js=''.join(r(B+f+'.js') for f in('beds','kit','w1','w2'))+r(H+'/../home-page-2/page.js')+r(H+'/../home-page-3/page.js')+r(H+'/page.js')+r(H+'/film.js')
FPS=30;STILLS=[[1.0,1.72,2.08,3.2],[6.9,8.2,9.0,9.8],[14.8,16.0,17.1,18.6],[21.2,21.42,22.4,24.1]]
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
            f.stdin.close();assert f.wait()==0;os.replace(tmp,H+'/how-it-moves.mp4')
        else:
            out=os.environ.get('OUT','/tmp/stills');os.makedirs(out,exist_ok=True)
            for a,row in enumerate(STILLS):
                for c,t in enumerate(row):
                    await g.evaluate(f'draw({t})');await g.locator('#ph').screenshot(path=f'{out}/{a}{c}.png')
            off={(0,3):390};crop=[(44,470),(196,470),(90,600),(0,820)];cap=[['You press','The tick draws','It folds, and the next one comes up','Undo stays for 3 seconds'],['You press','The box opens in the row','The bar fills','The row says it is covered, then goes'],['You press','The button shows the sending','The controller answers, and the ring moves','One press puts it back'],['You press','The page slides in','The marker is where you pressed','Pull from the edge, and it follows']]
            img=lambda a,c:'data:image/png;base64,'+base64.b64encode(open(f'{out}/{a}{c}.png','rb').read()).decode()
            rows=''.join(f'<div style="margin-top:44px"><div class="kk"><i class="pinn">{a+1}</i><b>{T}</b><span>{X}</span></div><div style="display:grid;grid-template-columns:repeat(4,390px);gap:28px;margin-top:16px">'+''.join(f'<div><div style="height:{crop[a][1]-crop[a][0]}px;overflow:hidden;border-radius:22px;box-shadow:0 0 0 1px #c9d4cd"><img src="{img(a,c)}" style="width:390px;margin-top:-{off.get((a,c),crop[a][0])}px;display:block"></div><p style="font-size:19px;line-height:25px;margin:10px 4px 0;color:#43524a">{cap[a][c]}</p></div>' for c in range(4))+'</div></div>' for a,(T,X) in enumerate(await g.evaluate('STEPS.map(z=>[z[1],z[2]])')))
            await g.set_viewport_size({'width':1740,'height':900});await g.evaluate('h=>document.body.innerHTML=h',f'<div class="board" style="width:1740px"><h1>How it moves</h1><p>Stills from the film, how-it-moves.mp4. Every movement answers a press and says what happened. The blue dot is your finger.</p>{rows}</div>');await g.wait_for_timeout(400)
            await g.locator('.board').screenshot(path=H+'/4-how-it-moves.png')
        await b.close()
asyncio.run(m(sys.argv[1] if sys.argv[1:] else 'film'))
