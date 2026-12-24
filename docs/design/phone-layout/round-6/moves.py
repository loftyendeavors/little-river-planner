"""Six stills of how a press moves, taken from the page itself run twelve times slower. python3 moves.py <out folder>"""
import asyncio,sys,os
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));O=sys.argv[1];os.makedirs(O,exist_ok=True);X=12
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome');c=await b.new_context(viewport={'width':900,'height':900},device_scale_factor=2);g=await c.new_page();ev=g.evaluate
        await g.goto('file://'+H+'/Phone-layout-round-6.html');await g.wait_for_timeout(400);ph=g.locator('.phone')
        await ev(f"()=>{{const s=window.setTimeout;window.setTimeout=(f,t,...a)=>s(f,(t||0)*{X},...a);window.slow=()=>document.getAnimations().forEach(a=>a.playbackRate=1/{X});window.dot=(e)=>{{document.querySelector('#fg')?.remove();if(!e)return;const r=document.querySelector(e).getBoundingClientRect(),q=document.querySelector('.phone').getBoundingClientRect(),d=document.createElement('i');d.id='fg';d.style.cssText=`position:absolute;z-index:99;width:46px;height:46px;border-radius:50%;background:rgb(29 95 208/.3);box-shadow:0 0 0 3px rgb(29 95 208/.8);left:${{r.x+r.width/2-q.x-23}}px;top:${{r.y+r.height/2-q.y-23}}px`;document.querySelector('.phone').append(d)}}}}")
        async def press(q):await ev(f"()=>{{document.querySelector(`{q}`).click();requestAnimationFrame(()=>window.slow())}}")
        snap=lambda n:ph.screenshot(path=f'{O}/{n}.png')
        await ev("jump('today1')");await g.wait_for_timeout(5000);T='[data-did=late]'
        await ev(f"dot('{T}')");await snap('m1');await ev('dot()')
        await press(T);await g.wait_for_timeout(int(170*X));await snap('m2')
        await ev("()=>new Promise(r=>{const f=()=>{const k=document.querySelector('.did').closest('.rk');if(k.style.height=='0px'){requestAnimationFrame(()=>{window.slow();r()})}else requestAnimationFrame(f)};f()})");await g.wait_for_timeout(int(45*X));await snap('m3')
        await g.wait_for_timeout(int(400*X))
        await ev("jump('now')");await g.wait_for_timeout(5000);B='#bar [data-t=houses]'
        await press(B);await g.wait_for_timeout(int(95*X));await ev(f"dot('{B}')");await snap('m4');await ev('dot()')
        await ev("jump('change')");await g.wait_for_timeout(5000)
        await press('.send .ink');await g.wait_for_timeout(int(560*X));await snap('m5');await g.wait_for_timeout(int(700*X));await snap('m6')
        await b.close()
asyncio.run(main())
