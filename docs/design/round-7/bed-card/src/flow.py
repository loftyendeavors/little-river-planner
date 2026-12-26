import asyncio
from playwright.async_api import async_playwright
U='file:///home/claude/shop/bed-card/m/The Map - press it.html'
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync'])
    for ph in (0,1):
        g=await b.new_page(viewport={'width':390 if ph else 1707,'height':844 if ph else 842},device_scale_factor=1);g.on('pageerror',lambda e:print('ERR',e))
        await g.goto(U+('#phone' if ph else ''));await g.wait_for_function('window.warm');await g.wait_for_timeout(500);K='PHO' if ph else 'LAP'
        async def J(s,w=1100):
            r=await g.evaluate('()=>{'+s+'}');await g.wait_for_timeout(w);return r
        press=lambda t:g.locator(('#pho' if ph else '#lap')+' [data-a="'+t+'"]:visible').first.click()
        await J(K+'.garden(2)',1800)
        print('bed 4');await J(K+'.bed("b21")');await press('dpa:b21');await g.wait_for_timeout(500);await press('dpi:1');await press('dpv:-1');await press('dps');await g.wait_for_timeout(300)
        print(await J('return '+K+'.ln.at.join()',0));await press('dpn:1');print(await J('return '+K+'.ln.at.join()',0));await press('dpu');await press('dpn:-1');print(await J('return '+K+'.ln.at.join()',0))
        await press('dpi:2');await press('dpv:1')
        small=await J("return [...document.querySelectorAll('%s button')].filter(e=>e.offsetParent&&e.closest('.cc,.din')).map(e=>[e.dataset.a,Math.round(e.offsetWidth),Math.round(e.offsetHeight)]).filter(x=>x[1]<48||x[2]<48).join(' | ')"%('#pho' if ph else '#lap'),0);print('under 48:',small)
        await press('dpy');await g.wait_for_timeout(700);print(await J("return document.querySelector('.dph p').innerText",0));await press('undo');await g.wait_for_timeout(700);print(await J("return document.querySelector('.dph p').innerText",0))
        await J(K+'.shut()',700);await press('gset');await g.wait_for_timeout(700)
        for _ in range(3):await press('gfr:1')
        print(await J("return document.querySelector('.mvs').innerText",0));await press('gsy');await g.wait_for_timeout(900);print(await J("return plantsAt('b21',200)[0].e+' '+document.querySelectorAll('.mvs').length",0));await press('undo');await g.wait_for_timeout(500);print(await J("return plantsAt('b21',200)[0].e",0))
        await J(K+'.shut()',900)
        for gd in (0,1,3,4,5,6,7,15,16,17,19):
            await J(K+'.garden(%d)'%gd,1500);await J(K+'.settings()',500);t=await J("const e=[...document.querySelectorAll('.gst')].pop();return e?e.innerText.replace(/\\n+/g,' / '):'none'",0);print(gd,t[:200]);await J(K+'.shut()',500)
            if gd in(3,5,6,1) :
                ids=await J('return GB[%d].map(b=>b.id)'%gd,0)
                for i in ids:
                    await J(K+'.bed("%s")'%i,350);t=await J("const e=[...document.querySelectorAll('.dph p')].pop();const x=[...document.querySelectorAll('.din>.lyr:not(.old),.cc')].pop();return (e?e.innerText.replace(/\\n/g,', '):'no lines block')+' '+(x?x.scrollHeight+'/'+x.clientHeight:'')",0);print('  ',i,t)
                    if not ph and i in('b43','b46','b34'):await g.screenshot(path=f't-{i}.png')
                    await J('if('+K+'.mode)'+K+'.back();'+K+'.shut()',400);await J('if('+('!PHO.gd' if ph else '!LAP.sh')+')'+K+'.garden(%d)'%gd,900)
        await g.close()
    await b.close()
asyncio.run(m())
