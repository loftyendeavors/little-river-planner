"""python3 build.py -> laptop.png, phone.png and what-came-from-where.png beside it, from page.js and rating board 2's parts."""
import re,os,sys,glob,base64,asyncio
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));B=os.path.join(H,'../rating-board-2/');r=lambda p:open(p,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(H+'/../rating-board-1/UI-rating-board-1.html')).group(0)
pics={os.path.basename(p)[:-5]:'data:image/webp;base64,'+base64.b64encode(open(p,'rb').read()).decode() for p in glob.glob(B+'pictures/*.webp')}
css=r(B+'style.css')+'''
body{padding:0;background:#fff}.lapin2{width:1320px;padding:18px;background:var(--sage);font:400 15px/20px "IS";color:var(--ink);font-variant-numeric:tabular-nums}.phin2{width:390px;padding:14px 12px;background:var(--sage);font:400 15px/20px "IS";color:var(--ink);font-variant-numeric:tabular-nums}
.lapin2 .col>:last-child{flex:1}.gh{font:640 15px/20px "IS";padding-top:10px;color:var(--mut)}.gh:first-child{padding-top:2px}.gh.hot{color:var(--hot)}.gh.ok{color:var(--ok)}
img.wide{width:100%;height:150px;object-fit:cover;border-radius:14px;display:block;margin-top:12px}.plantph{background:#eef2ef;object-position:50% 0}.crops{display:grid;grid-template-columns:repeat(4,1fr);gap:18px 28px;align-content:center}.crops>div{margin-top:0!important}.threes{display:grid;grid-template-columns:repeat(3,1fr);gap:32px;align-items:start}.ground{background:var(--sage);border-radius:26px;padding:14px;margin-top:14px;font:400 15px/20px "IS";color:var(--ink);font-variant-numeric:tabular-nums}.kk{position:relative;padding-left:50px}.threes .kk{min-height:118px}.kk .pinn{left:0;right:auto;top:0;box-shadow:none}.kk b{display:block;font-size:23px}.kk span{color:#43524a;font-size:18px;line-height:25px;display:block}.nm{position:relative;display:flex;flex-direction:column}.nm>.w{flex:1}.pinn{position:absolute;right:-9px;top:-9px;width:34px;height:34px;border-radius:50%;background:#1f4fd1;color:#fff;font:700 17px/34px "IS";text-align:center;z-index:5;box-shadow:0 0 0 3px #fff}
.board{width:1900px;padding:44px;background:#fff;font:400 20px/28px "IS";color:#13241c}.board h1{font-size:46px;letter-spacing:-.025em}.board>p{max-width:1100px;margin:10px 0 28px;color:#43524a}.two{display:grid;grid-template-columns:1320px 1fr;gap:44px;align-items:start}.fr{border-radius:26px;overflow:hidden;box-shadow:0 0 0 1px #c9d4cd}
.key{display:grid;grid-template-columns:repeat(3,1fr);gap:22px 34px;margin-top:34px}.key div{position:relative;padding-left:50px}.key .pinn{left:0;right:auto;top:0;box-shadow:none}.key b{display:block;font-size:21px}.key span{color:#43524a;font-size:18px;line-height:25px;display:block}.key .st b:after{content:"changed";margin-left:10px;font:600 15px/24px "IS";background:#f8e8cb;color:#8a5606;border-radius:7px;padding:3px 9px;white-space:nowrap}'''
js=''.join(r(B+f+'.js') for f in('beds','kit','w1','w2')).replace('class="ph" viewBox','class="ph" viewBox')+r(H+'/page.js')+r(H+'/key.js')+r(H+'/short-order.js')
import json
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
        for n,expr,w in(('laptop','LAP()',1320),('phone','PHO()',390),('what-came-from-where','BOARD()',1900),('short-order','SHORT2()',1500)):
            g=await b.new_page(viewport={'width':w,'height':900},device_scale_factor=2 if n in('laptop','phone') else 1.25);g.on('pageerror',lambda e:print('ERROR',e))
            await g.set_content(f'<!DOCTYPE html><meta charset="utf-8"><style>{face}{css}</style><body><script>const I={json.dumps(pics)};{js};document.body.innerHTML=({expr}).replace(/%([\\w-]+)%/g,(m,k)=>I[k]||m)</script>');await g.wait_for_timeout(500)
            print(n,await g.evaluate("[...document.querySelectorAll('.col')].map(c=>[...c.children].map(e=>{const w=e.matches('.w')?e:e.querySelector('.w');return Math.round(e.offsetHeight)+(w.scrollWidth>w.clientWidth+1?' WIDE':'')}).join(', ')).join(' | ')"))
            await g.locator('body>*').first.screenshot(path=f'{H}/{n}.png');await g.close()
        await b.close()
asyncio.run(m())
