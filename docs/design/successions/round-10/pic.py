"""python3 pic.py b1|b2|b3 : a board as /tmp/succ-out/<name>.png, with what spills or is too small. python3 pic.py press : the page to press, one file."""
import sys,re,os,asyncio,base64,glob
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
js='\n'.join([r('core.js').split("if(typeof module")[0],r('farm.js'),'const RAW='+r('data.json')+';',r('kit0.js'),r('kit.js'),r('view.js'),"const CROPS={bean:Object.assign(mkCrop(RAW.beans,RAW.own),{k:'#6cbcae',ph:'dragon',title:'Bush beans'}),fennel:Object.assign(mkCrop(RAW.fennel),{k:RAW.fk,ph:'fennel',title:'Fennel',unit:'heads'})};"])
css=f'{face}\n{r("base.css")}\n{r("sys.css")}\n{r("succ.css")}'
os.makedirs('/tmp/succ-out',exist_ok=True)
if n=='press':
    h=f'<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Successions</title><style>{css}\nhtml,body{{margin:0;background:#e4ebe7;min-height:100%}}@media(max-width:699px){{.ph1{{border-radius:0;box-shadow:none;height:calc(100dvh / (100vw / 390px))}}.ph1 .sb1{{display:none}}}}.pgx{{border-radius:0}}</style><body><div id="app"></div><script>{js}\n{r("app.js")}</script></body></html>'
    b64=lambda p:'data:image/webp;base64,'+base64.b64encode(open(p,'rb').read()).decode()
    P={k:b64(f'ph/{k}.webp') for k in ['dawson','affirmed','dragon']}
    h=h.replace('src="ph/${k}.webp"','src="${PH9[k]}"').replace('href="land.webp"','href="${LAND9}"').replace('const RAW=','const PH9='+__import__('json').dumps(P)+',LAND9='+__import__('json').dumps(b64('land.webp'))+';\nconst RAW=',1)
    open('/tmp/succ-out/press.html','w',encoding='utf8').write(h);print(len(h)//1024,'KB');sys.exit()
open(n+'-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{css}</style><body><script>document.fonts.load("600 13px IS").then(()=>{{{js}\n{r(n+".js")}\nplaceMarks()}})</script>')
CHECK='''()=>{const o=[];document.querySelectorAll('.pgx,.ph1,.cs9').forEach((p,n)=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{if(e.closest('svg')||e.children.length||!e.textContent.trim()||e.closest('.mk'))return;const r=e.getBoundingClientRect(),t=e.textContent.slice(0,40);if(!r.width)return;if(r.right>P.right+1||r.left<P.left)o.push(n+1+' side: '+t);if(r.bottom>P.bottom+1&&!e.closest('.ls'))o.push(n+1+' below: '+t);if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(n+1+' small: '+t)})});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1900,'height':1200},device_scale_factor=1.35)
    g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+os.path.abspath(n+'-f.html'));await g.wait_for_timeout(1500)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path=f'/tmp/succ-out/{n}.png');await b.close()
asyncio.run(m());os.remove(n+'-f.html');print(n,Image.open(f'/tmp/succ-out/{n}.png').size)
