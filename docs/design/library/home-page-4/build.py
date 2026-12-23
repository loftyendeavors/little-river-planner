"""python3 build.py [names] -> the pictures beside it, from page.js, the boards here and rating board 2's parts."""
import re,os,sys,glob,base64,asyncio,json
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));B=os.path.join(H,'../rating-board-2/');r=lambda p:open(p,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(H+'/../rating-board-1/UI-rating-board-1.html')).group(0)
pics={os.path.basename(p)[:-5]:'data:image/webp;base64,'+base64.b64encode(open(p,'rb').read()).decode() for p in glob.glob(B+'pictures/*.webp')}
css=r(B+'style.css')+r(H+'/../home-page-3/page.css')+r(H+'/page.css')
parts=''.join(r(B+f+'.js') for f in('beds','kit','w1','w2'))+r(H+'/../home-page-2/page.js')+r(H+'/../home-page-3/page.js')+r(H+'/../home-page-3/boards.js')+r(H+'/page.js')
BOARDS=json.loads(r(H+'/boards.json')) # name: [file, expression, width, scale]
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for n,(f,expr,w,s) in BOARDS.items():
            if sys.argv[1:] and n not in sys.argv[1:]:continue
            g=await b.new_page(viewport={'width':w,'height':900},device_scale_factor=s);g.on('pageerror',lambda e:print('ERROR',e))
            js=parts+''.join(r(H+'/'+x) for x in f)
            await g.set_content(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}{css}</style><body><script>const I={json.dumps(pics)};{js};document.body.innerHTML=({expr}).replace(/%([\\w-]+)%/g,(m,k)=>I[k]||m)</script>');await g.wait_for_timeout(500)
            print(n,await g.evaluate("[...document.querySelectorAll('.col')].map(c=>[...c.children].map(e=>{const w=e.matches('.w')?e:e.querySelector('.w')||e;return Math.round(e.offsetHeight)+(w.scrollWidth>w.clientWidth+1?' WIDE':'')}).join(', ')).join(' | ')"))
            print('  blank at the foot:',await g.evaluate("[...document.querySelectorAll('.lapin2 .col')].map(c=>{const l=c.lastElementChild,h=l.offsetHeight,s=l.style.flex;l.style.flex='none';l.style.alignSelf='stretch';const n=l.offsetHeight;l.style.flex=s;return h-n}).join(', ')"))
            await g.locator('body>*').first.screenshot(path=f'{H}/{n}.png');await g.close()
        await b.close()
asyncio.run(m())
