"""python3 bodies.py <folder of the Map drawing, rating-board-4>: pictures the pages that stand under the new frame, without their own
header, into pages/. The Forecast is the one kept at 8:01 pm (../../library/rating-board-3); the Map is the newest drawing (branch of the
Map round, not kept yet)."""
import sys,re,os,asyncio,io,shutil,tempfile
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));L=os.path.join(H,'../../library');MAP=sys.argv[1]
r=lambda p:open(p,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(L+'/rating-board-1/UI-rating-board-1.html')).group(0)
R=L+'/rating-board-3/';fj=r(R+'improve/forecast.js').split('/*board*/')[0]
i=fj.find('document.body.innerHTML');fj=fj[:i] if i>0 else fj
fh=f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r(R+"redraw/base.css")}\n{r(R+"improve/sys.css")}\n{r(R+"improve/forecast.css")}\nbody{{background:#e4ebe7;font:400 15px/20px "IS";color:#13241c;font-variant-numeric:tabular-nums}}.lp{{border-radius:0;height:auto!important}}</style><body><script>{{{r(R+"redraw/data.js")}\n'+r(R+'redraw/kit.js').replace('src="ph/','src="'+os.path.abspath(R+'redraw/ph')+'/')+f'\n{r(R+"improve/kit.js")}\n{fj}\nconst Q=new URLSearchParams(location.hash.slice(1));document.body.innerHTML=page(47,0);document.querySelector(".lp").style.width=Q.get("w")+"px";shade();if(Q.get("w")<1300)[...document.querySelector(".bar").children].slice(-1)[0].remove()}}</script>'
T=tempfile.mkdtemp();f=T+'/f.html';open(f,'w',encoding='utf8').write(fh)
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    for n,w,h in [('fc-1707',1707,776),('fc-rail',1507,842),('fc-1280',1280,660),('fc-3440',2764,1250)]:
      g=await b.new_page(viewport={'width':w,'height':h},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',e));await g.goto(f'file://{f}#w={w}');await g.wait_for_timeout(900)
      print(n,await g.evaluate("h=>[...document.querySelectorAll('.t.r')].filter(r=>r.getBoundingClientRect().bottom<=h).length+' crops, a week is '+Math.round(document.querySelector('.t.r').children[5].getBoundingClientRect().width)",h))
      Image.open(io.BytesIO(await g.screenshot())).convert('RGB').save(f'{H}/pages/{n}.webp',quality=90,method=6);await g.close()
    j='\n'.join(r(MAP+'/'+x) for x in('farm.js','kit0.js','kit.js','map.js','parts.js')).replace('../rating-board-3/redraw/ph',os.path.abspath(R+'redraw/ph'))
    a=j.replace('src="ph/','src="'+os.path.abspath(R+'redraw/ph')+'/')
    # the page is written beside the Map's own files in a copy, so nothing there is touched
    C=T+'/map';shutil.copytree(MAP,C);open(C+'/b.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}\n{r(MAP+"/base.css")}\n{r(MAP+"/sys.css")}\n{r(MAP+"/map.css")}\nbody{{background:#e4ebe7;font:400 15px/20px "IS";color:#13241c;font-variant-numeric:tabular-nums}}</style><body><script>{{{a}\ndocument.fonts.load("640 13px IS").then(()=>{{document.body.innerHTML=screen(library()+`<div class="mp">${{wholeSeason()}}${{scale(50,1.02)}}</div><div class="rt">${{tools()}}${{opened}}${{colorkey("Whole season","422 plantings on the map",GROUPS,"<div class=\\"kr\\"><span class=\\"sq1\\"></span>Dim the photo</div>")}}</div>`+strip())}})}}</script>')
    g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',e));await g.goto(f'file://{C}/b.html');await g.wait_for_timeout(1800)
    im=Image.open(io.BytesIO(await g.screenshot())).convert('RGB');im.crop((0,99,im.width,im.height)).save(f'{H}/pages/map-1707.webp',quality=88,method=6);await b.close()
asyncio.run(m());shutil.rmtree(T)
