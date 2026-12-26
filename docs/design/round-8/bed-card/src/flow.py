"""python3 flow.py: presses through the drip lines on both sizes, and lays every kind of bed's card side by side to look at."""
import asyncio
from playwright.async_api import async_playwright
from PIL import Image
U='file:///tmp/shop-bed/m/The Map - press it.html'
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    for ph in (0,1):
        g=await b.new_page(viewport={'width':390 if ph else 1707,'height':844 if ph else 842},device_scale_factor=1);g.on('pageerror',lambda e:print('ERR',e))
        await g.goto(U+('#phone' if ph else ''));await g.wait_for_function('window.warm');await g.wait_for_timeout(500);K='PHO' if ph else 'LAP'
        async def J(s,w=700):
            r=await g.evaluate('()=>{'+s+'}');await g.wait_for_timeout(w);return r
        root='#pho' if ph else '#lap'
        async def press(t):
            await g.locator(root+' [data-a="'+t+'"]:visible').first.click();await g.wait_for_timeout(500)
        said=lambda:J("const r=document.querySelector('%s'),d=[...r.querySelectorAll('.dpr')].pop(),q=k=>d.querySelector(k);return q('.dph .g1').innerText.replace(/\\n/,', ')+' | '+((q('.sg9 .on')||{}).innerText||'neither')+' | '+[...d.parentElement.querySelectorAll('.ll')].map(e=>+e.dataset.y).join(' ')"%root,0)
        await J(K+'.garden(2)',1600)
        if ph:await J("document.querySelector('.sw').style.display='none'",0)
        await J(K+'.bed("b21")',900);print('bed 4:',await said());await press('dpw:b21,mid');print('  between:',await said());await g.screenshot(path=f'shots/f{ph}-a.png')
        await press('dpa:b21');print('  counts',end=' ')
        for d in ['-1','-1','1','1','1','1']:
            if await g.locator(root+f' [data-a="dpn:{d}"]:visible').first.get_attribute('aria-disabled')=='true':print('stop',end=' ');continue
            await press('dpn:'+d);print(await J("return "+K+".ln.at.join(',')",0),end=' | ')
        print();await press('dpx');await press('dpw:b21,on');print('  on again:',await said())
        # a line drawn by the hand
        await press('dpa:b21');bx=await g.locator(root+' .lie.big:visible').bounding_box();k=bx['height']/42;x=bx['x']+60;y=bx['y']+15*k
        await g.mouse.move(x,y);await g.mouse.down();await g.mouse.move(x,y+20,steps=5);await g.mouse.move(x,y+3*k,steps=5);await g.mouse.up();await g.wait_for_timeout(400);print('  drawn:',await J('return '+K+'.ln.i+": "+'+K+'.ln.at.join()',0));await g.screenshot(path=f'shots/f{ph}-b.png')
        small=await J("return [...document.querySelectorAll('%s button')].filter(e=>e.offsetParent&&e.closest('.cc,.din')).map(e=>[e.dataset.a,Math.round(e.offsetWidth),Math.round(e.offsetHeight)]).filter(x=>x[1]<48||x[2]<48).join(' | ')"%root,0);print('  under 48:',small or 'none')
        await press('dps');print('  same for all:',await J('return '+K+'.ln.at.join()',0));await press('dpx')
        await press('dpa:b21');await press('dpv:1');await press('dpy');print('  saved:',await said());await g.screenshot(path=f'shots/f{ph}-c.png');await press('dpw:b21,on');print('  straight:',await said());await g.wait_for_timeout(1200);await press('undo');print('  undone:',await said())
        small=await J("return [...document.querySelectorAll('%s button')].filter(e=>e.offsetParent&&e.closest('.cc,.din')).map(e=>[e.dataset.a,Math.round(e.offsetWidth),Math.round(e.offsetHeight)]).filter(x=>x[1]<48||x[2]<48).join(' | ')"%root,0);print('  under 48 on the card:',small or 'none')
        await J(K+'.shut()',700);H=[];P=[]
        for gd,ids in ((2,['b26','b29','b32']),(1,['b7']),(5,['b42','b43']),(0,['b0','b2']),(7,['b50'])):
            await J(K+'.shut();'+('if(PHO.gd)PHO.closeG();' if ph else ''),900);await J(K+'.garden(%d)'%gd,1400)
            for i in ids or (await J('return GB[%d].map(b=>b.id)'%gd,0))[:3]:
                await J(K+'.bed("%s")'%i,900);t=await J("const r=document.querySelector('%s'),e=[...r.querySelectorAll('.dph .g1')].pop(),c=[...r.querySelectorAll('.cc,.din>.lyr:not(.old)')].pop();if(!c)return null;const R=c.getBoundingClientRect(),o=[...c.querySelectorAll('.dph,.dph small,.dph b,.sg9 button,.fg9 b,.fg9')].filter(e=>e.scrollWidth>e.clientWidth+1&&e.clientWidth).map(e=>e.innerText);const bd=PHO&&PHO.gd&&PHO.gd.bds.querySelector('[data-k=\"%s\"]');return {t:e?e.innerText.replace(/\\n/g,', '):'no block',on:(c.querySelector('.sg9 .on')||{}).innerText,top:Math.round(R.top),h:c.scrollHeight,over:o.join('; '),seen:bd?Math.round(R.top-bd.getBoundingClientRect().bottom):''}"%(root,i),0);print('  ',gd,i,t)
                if t:
                    f=f'shots/x{ph}-{i}.png';await g.screenshot(path=f);P.append(f)
                await J(K+'.shut()',600)
        S=[Image.open(f) for f in P]
        S=[i if ph else i.crop((1280,130,1707,842)) for i in S]
        w,h=S[0].size;n=6;W=Image.new('RGB',(n*(w+10),((len(S)-1)//n+1)*(h+10)),'white')
        for j,i in enumerate(S):W.paste(i,((j%n)*(w+10),(j//n)*(h+10)))
        W.save(f'shots/sheet{ph}.png');print(W.size);await g.close()
    await b.close()
asyncio.run(m())
