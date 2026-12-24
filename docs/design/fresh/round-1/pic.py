"""python3 pic.py out.png 'expression giving html' width [scale]: one picture. Loads the farm's drawing, the three directions and his photos."""
import sys,os,asyncio,base64,json,glob
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H);rd=lambda f:open(f,encoding='utf8').read()
b64=lambda f,m:f'data:{m};base64,'+base64.b64encode(open(f,'rb').read()).decode()
KIT='/home/claude/shared/kit/ph/'
FONT='@font-face{font-family:IS;font-weight:400 700;font-stretch:75% 100%;src:url('+b64('../../../../fonts/instrument-sans-latin-standard-normal.woff2','font/woff2')+')}'
FONT+='@font-face{font-family:BG;font-weight:200 800;font-stretch:75% 100%;src:url('+b64('../../../../fonts/bricolage-grotesque-latin-standard-normal.woff2','font/woff2')+')}'+''.join('@font-face{font-family:BA;font-weight:%d;src:url(%s)}'%(w,b64(f'type/barlow-semi-condensed-latin-{w}-normal.woff2','font/woff2')) for w in(500,600,700))
FILES=['farm/woods.js','farm/land.js','farm/look.js','farm/farm.js','farm/data2.js','farm/gardens.js','day.js','season.js','slim.js','a.js','b.js','c.js','board.js']
def html(expr,only=None):
    ph={os.path.basename(f)[:-5]:b64(f,'image/webp') for f in glob.glob(KIT+'*.webp')};cut={os.path.basename(f)[:-5]:b64(f,'image/webp') for f in glob.glob('pics/*.webp')}
    css='\n'.join(rd(f) for f in ['a.css','b.css','c.css','board.css'] if os.path.exists(f))
    js='\n'.join(rd(f) for f in FILES if os.path.exists(f))
    return f'<!DOCTYPE html><meta charset="utf-8"><style>{FONT}\n{css}</style><body></body><script>const PH={json.dumps(ph)},CUT={json.dumps(cut)};\n{js}\n(async()=>{{await Promise.all([...[400,500,560,600,640,660,680,700].map(w=>document.fonts.load(w+" 20px IS")),document.fonts.load("700 20px BG"),...[500,600,700].map(w=>document.fonts.load(w+" 20px BA"))]);document.body.innerHTML=({expr});await paintAll();window.done=1}})()</script>'
async def main(out,expr,w,sc):
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking']);g=await b.new_page(viewport={'width':w,'height':900},device_scale_factor=sc)
        g.on('pageerror',lambda e:print('ERROR',e));f='/tmp/fresh/page.html';open(f,'w',encoding='utf8').write(html(expr));await g.goto('file://'+f);await g.wait_for_function('window.done',timeout=60000);await g.wait_for_timeout(200)
        await g.screenshot(path=out,full_page=True);await b.close()
if __name__=='__main__':asyncio.run(main(sys.argv[1],sys.argv[2],int(sys.argv[3]),float(sys.argv[4]) if len(sys.argv)>4 else 1))
