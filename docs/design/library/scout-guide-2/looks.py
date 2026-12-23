"""python3 looks.py -> progress-looks.png: three ways to show how far along he is, at the same moment."""
import asyncio
from playwright.async_api import async_playwright
from film import open_,H,face
from boards import b64,CSS
L=[('A','The ring around her','Her and your progress in one picture. It fills as you go: green is done, amber is left for later. No line at all.','In the film'),('B','She walks along it','One smooth bar, and she stands where you are.',''),('C','Stop by stop','Each place is a stop, and the one you’re at is named. It tells you the most, and it’s the busiest.','')]
async def main():
    async with async_playwright() as p:
        b,g=await open_(p,H,2);c=''
        for l,n,x,f in L:
            await g.evaluate(f'PB="{l}";draw(st_[6]+6.2)');im=b64(await g.locator('#sb').screenshot())
            c+=f'<div><div class="cell"><img src="{im}"></div><div class="lk"><b><em>{l}</em>{n}</b><span>{x}</span>{f"<u>{f}</u>" if f else ""}</div></div>'
        c=f'<h1>How far along you are, three looks</h1><p>All at the same moment: job 6 of 9, four done, one left for later.</p><div class="cols" style="margin-top:34px">{c}</div>'
        k=await b.new_page(viewport={'width':1840,'height':700},device_scale_factor=1.25)
        await k.set_content(f'<meta charset="utf-8"><style>{face}*{{box-sizing:border-box}}body{{margin:0;-webkit-font-smoothing:antialiased}}{CSS}.lk{{padding:22px 6px 0}}.lk b{{display:flex;align-items:center;gap:14px;font-size:27px;line-height:40px}}.lk em{{font-style:normal;width:44px;height:44px;border-radius:50%;background:#1f4fd1;color:#fff;text-align:center;font:700 23px/44px "IS"}}.lk span{{display:block;margin-top:8px;color:#43524a}}.lk u{{display:inline-block;text-decoration:none;margin-top:12px;background:#d6ecdf;color:#1f6b41;font-weight:640;border-radius:10px;padding:4px 14px}}</style><div class="b2">{c}</div>');await k.wait_for_timeout(400);await k.locator('.b2').screenshot(path=H+'/progress-looks.png');await b.close()
asyncio.run(main())
