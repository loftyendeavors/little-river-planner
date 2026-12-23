"""python3 shot.py [width] [folder] -> a picture of each question, and a list of script errors, text that spills and text under 13 px."""
import asyncio,sys
from playwright.async_api import async_playwright
W=int(sys.argv[1]) if len(sys.argv)>1 else 1280;D=sys.argv[2] if len(sys.argv)>2 else '/home/claude/b3/out';Q=[int(x) for x in sys.argv[3].split(',')] if len(sys.argv)>3 else range(5)
CHECK='''()=>{const o=[];const v=document.querySelector('.grp:not([hidden])');if(document.documentElement.scrollWidth>innerWidth+1)o.push('page scrolls sideways '+document.documentElement.scrollWidth);
v.querySelectorAll('.w').forEach(w=>{const W=w.getBoundingClientRect(),id=w.closest('.it').id;w.querySelectorAll('*').forEach(e=>{if(e.closest('svg')&&e.tagName!='text'||!e.textContent.trim()||e.children.length&&e.tagName!='text')return;const r=e.getBoundingClientRect();if(r.width&&(r.right>W.right+1||r.left<W.left-1||r.bottom>W.bottom+1))o.push(id+' spills: '+e.textContent.slice(0,40));if(e.scrollWidth>e.clientWidth+2&&e.clientWidth&&getComputedStyle(e).display!='inline')o.push(id+' too wide: '+e.textContent.slice(0,40));if(!e.closest('.home')){const f=e.closest('svg')?r.height/1.25:parseFloat(getComputedStyle(e).fontSize);if(f<12.4)o.push(id+' small '+f.toFixed(1)+': '+e.textContent.slice(0,30))}})});return [...new Set(o)]}'''
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':W,'height':900},device_scale_factor=1)
        g.on('pageerror',lambda e:print('ERROR',e));await g.goto('file://'+D+'/index.html');await g.wait_for_timeout(900);await g.add_style_tag(content='.dock{display:none!important}')
        for i in Q:
            await g.locator('#jump button').nth(i).click();await g.wait_for_timeout(250)
            for l in await g.evaluate(CHECK): print(i+1,l)
            await g.locator('.grp').nth(i).screenshot(path=f'{D}/q{i+1}-{W}.png')
        await b.close()
asyncio.run(m())
