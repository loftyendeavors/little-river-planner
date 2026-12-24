"""python3 check.py: presses through press.html by mouse, finger and keys, and pictures each step into /tmp/wv."""
import asyncio,os,sys
from playwright.async_api import async_playwright
U='file://'+os.path.join(os.path.dirname(os.path.abspath(__file__)),'press.html');bad=[];ok=0
def t(c,n):
    global ok
    if c:ok+=1
    else:bad.append(n);print('FAIL',n)
async def main():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    g=await b.new_page(viewport={'width':1707,'height':890});errs=[];g.on('pageerror',lambda e:(errs.append(str(e)),print('ERR',e)));g.on('request',lambda r:errs.append('asks '+r.url[:60]) if r.url.startswith('http') else None)
    g.set_default_timeout(5000);await g.goto(U);await g.wait_for_timeout(500);ids=lambda:g.evaluate("[...document.querySelectorAll('.ug .w1')].map(e=>e.dataset.id).filter(Boolean)")
    t(await ids()==['pick','house','water','map','beds','seed'],'July set');t(await g.locator('.wd9 .wk.g').count()==1,'one green key')
    t(await g.evaluate("[...document.images].every(i=>i.naturalWidth)"),'pictures')
    await g.click('.ug [data-id=water]');await g.wait_for_timeout(500);t(await g.locator('.oc9').count()==1,'water opens');await g.screenshot(path='/tmp/wv/c1.png')
    await g.click('.oc9 .wk.g');await g.wait_for_timeout(300);t('7 zones get more' in await g.inner_text('.ug [data-id=water]'),'water approved');t(await g.locator('.oc9').count()==0,'closes')
    await g.click('.say9 button');t(await g.locator('.ug [data-id=water] .dn2').count()==0,'undo')
    await g.click('.ug [data-id=house]');await g.click('.oc9 [data-hs="1"]');t('Open its vents at 80' in await g.inner_text('.oc9'),'House A on the dial');await g.wait_for_timeout(300);await g.screenshot(path='/tmp/wv/c2.png')
    await g.click('.oc9 .wk:not(.g)');t('stays at 78' in await g.inner_text('.ug [data-id=house]'),'leave it')
    await g.click('.ug [data-id=beds]');await g.keyboard.press('Escape');t(await g.locator('.oc9').count()==0,'escape');await g.click('.ug [data-id=map]');await g.mouse.click(30,600);t(await g.locator('.oc9').count()==0,'press outside')
    await g.click('[data-act=farm]');await g.wait_for_timeout(500);t(len(set(await ids()))==8,'whole farm has eight');await g.screenshot(path='/tmp/wv/c3.png')
    await g.click('[data-act=arrange]');await g.click('.ug [data-id=house]');await g.click('[data-size=L]');await g.wait_for_timeout(500);t(await g.locator('.ug .L[data-id=house]').count()==1,'large')
    a=await ids();await g.click('[data-mv="-1"]');t((await ids()).index('house')<a.index('house'),'earlier');await g.click('[data-take=house]');t('house' not in await ids(),'taken away');await g.click('[data-act=undoarr]');t('house' in await ids(),'undo in arranging')
    await g.click('[data-add=weather]');t('weather' in await ids(),'added');await g.wait_for_timeout(500);await g.screenshot(path='/tmp/wv/c4.png');await g.click('[data-act=nav] >> nth=2');t(await g.locator('.as9').count()==1,'asks before leaving');await g.click('.as9 [data-act=keepon]');await g.click('[data-act=save]');t('saved' in await g.inner_text('.say9'),'saved')
    t((await ids())[0]=='house','own order');await g.click('.say9 button');t((await ids())[0]=='pick','undo save')
    await g.focus('.ug [data-id=water]');await g.keyboard.press('Enter');t(await g.locator('.oc9').count()==1,'enter opens');await g.keyboard.press('Escape')
    for D in 'AWO':
        await g.select_option('[name=day]',D);await g.wait_for_timeout(300);t(await g.locator('.wd9 .wk.g').count()==1,'one green '+D)
        for i in await ids():await g.click(f'.ug [data-id={i}]');t(await g.locator('.oc9').count()==1,D+' opens '+i);await g.keyboard.press('Escape')
        await g.click('[data-act=farm]');q=await g.evaluate("(()=>{const r=[...document.querySelectorAll('.ug>*')].reduce((a,e)=>a+Math.round((e.offsetWidth+12)/207)*Math.round((e.offsetHeight+12)/231),0);return r})()");t(q==24,f'farm full {D} {q}')
    await g.select_option('[name=farm]','alarm');t(await g.locator('.al9').count()==1,'alarm');await g.select_option('[name=farm]','small');t(await ids()==['beds','weather','weeks'],'small farm');await g.close()
    for w,h in((360,740),(390,844),(430,932)):
        c=await b.new_context(viewport={'width':w,'height':h},has_touch=True,is_mobile=True,device_scale_factor=2);g=await c.new_page();g.set_default_timeout(5000);g.on('pageerror',lambda e:errs.append(str(e)));await g.goto(U);await g.wait_for_timeout(500)
        t(await g.evaluate("document.documentElement.scrollWidth<=innerWidth"),f'{w} no sideways')
        small="[...document.querySelectorAll('.fr3 button,.fr3 .w1[tabindex]')].filter(e=>e.offsetWidth&&(e.offsetHeight<48||e.offsetWidth<48)).map(e=>e.textContent.slice(0,20)+e.offsetWidth+'x'+e.offsetHeight)"
        over="[...document.querySelectorAll('.w1')].flatMap(w=>[...w.querySelectorAll('.sy b,.sy span,.pl,.nl p,.tri b,.tri span,.wk,.pr b,.pr span,.nr b,.nr span')].filter(e=>{const r=e.getBoundingClientRect(),p=w.getBoundingClientRect(),k=w.querySelector('.ks1');return r.right>p.right-4||r.bottom>p.bottom||(k&&!k.contains(e)&&r.bottom>k.getBoundingClientRect().top)}).map(e=>w.dataset.id+w.className.slice(3,5)+' '+e.textContent.slice(0,24)))"
        await g.tap('.ug [data-id=pick]');await g.wait_for_timeout(450);t(await g.locator('.oc9').count()==1,f'{w} opens');r=await g.evaluate(small);t(not r,f'{w} keys {r}');await g.screenshot(path=f'/tmp/wv/p{w}a.png');await g.tap('.ok9 [data-act=close]')
        for D in 'JOWA':
            await g.select_option('[name=day]',D);await g.wait_for_timeout(200);r=await g.evaluate(over);t(not r,f'{w} {D} spills {r}')
            for i in set(await g.evaluate("[...document.querySelectorAll('.ug .w1')].map(e=>e.dataset.id)")):
                await g.locator(f'.ug [data-id={i}]').tap();r=await g.evaluate("(()=>{const w=document.querySelector('.oc9 .w1');if(!w)return['none'];const k=w.querySelector('.ks1'),y=k?k.getBoundingClientRect().top:w.getBoundingClientRect().bottom;return[...w.querySelectorAll('.sy b,.sy span,.nr span,.pr span')].filter(e=>e.getBoundingClientRect().bottom>y||e.getBoundingClientRect().right>w.getBoundingClientRect().right-6).map(e=>e.textContent)})()");t(not r,f'{w} {D} {i} {r}');await g.tap('.ok9 [data-act=close]')
        await g.select_option('[name=day]','J');await g.locator('.fw9').tap();await g.wait_for_timeout(400);await g.screenshot(path=f'/tmp/wv/p{w}b.png');r=await g.evaluate(over);t(not r,f'{w} farm spills {r}')
        await g.tap('[data-act=arrange]');await g.locator('.ug [data-id=water]').tap();await g.wait_for_timeout(450);r=await g.evaluate(small);t(not r,f'{w} arr keys {r}');await g.screenshot(path=f'/tmp/wv/p{w}c.png');await g.tap('[data-size=S]');await g.tap('[data-take=water]');await g.tap('[data-act=gal]');await g.wait_for_timeout(300);await g.screenshot(path=f'/tmp/wv/p{w}d.png');await g.tap('[data-add=water]');await g.tap('[data-act=save]');t('saved' in await g.inner_text('.say9'),f'{w} saved');await c.close()
    t(not errs,'errors '+str(errs[:3]));await b.close();print(ok,'passed',len(bad),'failed')
asyncio.run(main())
