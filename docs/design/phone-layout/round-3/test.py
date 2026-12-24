"""Presses through the drawing by touch at three phone sizes, and counts the presses each job takes. python3 test.py [folder for pictures]"""
import asyncio,sys,os
from playwright.async_api import async_playwright
O=sys.argv[1] if len(sys.argv)>1 else None;U='file://'+os.path.abspath('Phone-layout-round-3.html')
CHECK='''()=>{const W=innerWidth,o=[],bar=document.querySelector('#bar').getBoundingClientRect().top;for(const e of document.querySelectorAll('.phone button,.phone input,.phone b,.phone span,.phone p,.phone h2')){const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||e.closest('.pills')||e.closest('svg'))continue;const n=(e.ariaLabel||e.textContent).slice(0,30);if(r.right>W+1||r.left<-1)o.push('off '+n);if(e.scrollWidth>e.clientWidth+2&&c.display!='inline'&&c.textOverflow!='ellipsis'&&e.tagName!='INPUT')o.push('cut '+n);if((e.tagName=='BUTTON'||e.tagName=='INPUT'&&e.type!='range')&&(r.height<43.5||r.width<40))o.push('small '+Math.round(r.width)+'x'+Math.round(r.height)+' '+n)}
const s=document.querySelector('.scr');if(s&&s.scrollWidth>s.clientWidth)o.push('sideways');return [...new Set(o)]}'''
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome');ok=True
        for w,h in [(390,664),(320,568),(430,932)]:
            c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True);pg=await c.new_page();er=[]
            pg.on('pageerror',lambda e:er.append(str(e)));await pg.goto(U);await pg.wait_for_timeout(200)
            for s in await pg.evaluate('Object.keys(J)'):
                await pg.evaluate(f"window.STILL=true;jump('{s}')");await pg.wait_for_timeout(60);r=await pg.evaluate(CHECK)
                if r: print('  ',w,s,r);ok=False
                if O and w==390: await pg.screenshot(path=f'{O}/p-{s}.png')
            await pg.evaluate("window.STILL=false")
            async def job(name,start,*steps):
                await pg.evaluate(f"jump('{start}')");await pg.wait_for_timeout(500);n=0
                for q in steps:
                    if callable(q): await q();continue
                    e=pg.locator(q).first;await e.scroll_into_view_if_needed();await e.tap();n+=1;await pg.wait_for_timeout(330)
                return name,n
            bar=lambda i:f'#bar button:nth-child({i})'
            async def hold():
                e=await pg.locator('[aria-label=Raise]').first.bounding_box();s=await c.new_cdp_session(pg);x,y=e['x']+30,e['y']+30
                await s.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
                for _ in range(100):
                    if await pg.evaluate('(spOf("a")).day')>=42: break
                    await pg.wait_for_timeout(15)
                await s.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]});await pg.wait_for_timeout(700)
            ty=lambda t:(lambda:pg.keyboard.type(t));R=[]
            R.append(await job('set point, from Today, held','today1','.trio button.h >> nth=0',hold));held=await pg.evaluate('spOf("a").day');await pg.locator('.send .ink').tap();await pg.wait_for_timeout(1400);R.append(('  held to',held,'sent',await pg.evaluate('H.a.set')))
            up='[aria-label=Raise]';R.append(await job('set point, by Houses, pressed','today1',bar(3),'.scr button.card >> nth=0',up,up,up,up,'.send .ink'));await pg.wait_for_timeout(1200);R.append(('  sent',await pg.evaluate('H.a.set')))
            R.append(await job('set point, typed','today1','.trio button.h >> nth=0','.num',ty('42'),'.scr h2 >> nth=0','.send .ink'));await pg.wait_for_timeout(1200);R.append(('  sent',await pg.evaluate('H.a.set')))
            R.append(await job('tick a job','today1','.job .tick >> nth=1'));R.append(('  done',await pg.evaluate('[...st.done]')))
            async def bed():
                q=await pg.evaluate("(()=>{const r=document.querySelector('[data-b=\"20\"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");await pg.touchscreen.tap(*q)
            R.append(await job('a named bed: map, garden, bed','today1',bar(2),'.under .row:has-text("Front Field South")','.under .row >> nth=2'));R.append(('  bed',await pg.evaluate('st.bed')))
            R.append(await job('next bed','bed','[aria-label="Next bed"]'));R.append(('  bed',await pg.evaluate('st.bed')))
            R.append(await job('a job\'s bed, and back','today1','.job .go >> nth=2','.top button >> nth=0'));R.append(('  at',await pg.evaluate('st.tab')))
            box='[data-row="%d"] .box'
            R.append(await job('pick, on the list','today1',bar(4),box%0,ty('84'),box%1,ty('31'),box%2,ty('22.5'),box%0,ty('18')));await pg.evaluate('document.activeElement.blur()');R.append(('  three crops, one twice',await pg.evaluate('JSON.stringify(st.picks)'),await pg.inner_text('.said')))
            await pg.tap('.said .key');R.append(('  undone, left',await pg.evaluate('st.picks.length')))
            await pg.evaluate("st.hv=2");R.append(await job('pick, one at a time','pick2',bar(4),'[data-row="0"] .go',ty('84'),'.scr .key.ink'));R.append(('  kept',await pg.evaluate('JSON.stringify(st.picks)')))
            R.append(await job('picks, spoken','say',bar(4),'.said .ink',lambda:pg.wait_for_timeout(2700),'.send .ink'));R.append(('  kept',await pg.evaluate('JSON.stringify(st.picks)')))
            R.append(await job('run a zone','today1',bar(3),'.seg button >> nth=1','.scr .card .row >> nth=0','.zone .key >> nth=4'));await pg.wait_for_timeout(1300);R.append(('  running',await pg.evaluate('ZONES[st.zone][0]+st.zp')))
            R.append(await job('one at a time: done, later','today3','.one .ink','.one .key >> nth=0'));R.append(('  next',await pg.inner_text('.one h2')))
            # two quick presses count once; a change waits on every page
            await pg.evaluate("jump('today1')");await pg.locator('.job .tick').nth(1).dblclick();R.append(('  double press',await pg.evaluate('st.done.size')))
            await pg.evaluate("jump('change')");await pg.tap(bar(4));R.append(('  unsent change stands on Harvest',await pg.is_visible('.send .ink')))
            # what stands over the bar never lands on the key that raised it
            for s in ('change','apart'):
                await pg.evaluate(f"jump('{s}')");await pg.wait_for_timeout(400)
                if s=='apart': await pg.locator('[aria-label=Raise]').last.tap();await pg.wait_for_timeout(400)
                k=await pg.locator('[aria-label=Raise]').last.bounding_box();q=await pg.locator('.send').bounding_box();R.append(('  '+s+': key ends',round(k['y']+k['height']),'send starts',round(q['y'])))
                if k['y']+k['height']>q['y']: print('  ',w,s,'SEND COVERS A KEY');ok=False
            print(w,h,'errors',er)
            if w==390:
                for r in R: print('   ',*r)
            await c.close()
        await b.close();print('layout clean' if ok else 'LAYOUT FAULTS ABOVE')
asyncio.run(main())
