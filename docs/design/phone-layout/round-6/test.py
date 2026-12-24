"""Presses through the page by touch, as on his phone, in Chrome or in WebKit, Safari's engine. python3 test.py [webkit]
Every screen: nothing off the side, nothing cut, nothing under 13, nothing pressed under 48 (press.py measures the gaps too). Then the jobs, with their presses counted."""
import asyncio,sys,os
from playwright.async_api import async_playwright
U='file://'+os.path.abspath('Phone-layout-round-6.html');WK='webkit' in sys.argv
CHECK='''()=>{const W=innerWidth,o=[];const walk=!document.querySelector('#walk').hidden;for(const e of document.querySelectorAll('.phone button,.phone input,.phone b,.phone span,.phone p,.phone h1,.phone h2,.phone small,.phone u')){const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||!r.height||e.closest('svg,.kb,.pills,.w-ticks,.w-words')||walk&&!e.closest('#walk'))continue;const n=(e.ariaLabel||e.textContent).trim().slice(0,30);if(r.right>W+1||r.left<-1)o.push('off '+n);if(e.scrollWidth>e.clientWidth+2&&c.display!='inline'&&c.textOverflow!='ellipsis'&&e.tagName!='INPUT')o.push('cut '+n);if(n&&!e.children.length&&parseFloat(c.fontSize)<13)o.push('tiny '+c.fontSize+' '+n);if((e.tagName=='BUTTON'||e.tagName=='INPUT'&&e.type!='range')&&(r.height<47.5||r.width<47.5))o.push('small '+Math.round(r.width)+'x'+Math.round(r.height)+' '+n)}
const h=document.querySelector('.h3 .tt'),k=document.querySelector('.h3 .wk');if(h&&k)for(const e of h.querySelectorAll('small,h1')){const g=document.createRange();g.selectNodeContents(e);if(g.getBoundingClientRect().right>k.getBoundingClientRect().left)o.push('head runs under Week: '+e.textContent)}
const s=document.querySelector('.scr');if(s&&s.scrollWidth>s.clientWidth)o.push('sideways');return [...new Set(o)]}'''
async def main():
    async with async_playwright() as p:
        b=await (p.webkit.launch() if WK else p.chromium.launch(executable_path='/usr/bin/google-chrome'));bad=0
        for w,h in [(390,664),(390,844),(430,932),(360,640)]:
            c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True);pg=await c.new_page();er=[];pg.on('pageerror',lambda e:er.append(str(e)));await pg.goto(U);await pg.wait_for_timeout(300)
            first=await pg.evaluate("st.tab+' '+st.date+' '+document.querySelector('h1').textContent");L=await pg.evaluate('Object.keys(J)')
            for s in L:
                await pg.evaluate(f"window.STILL=true;jump('{s}')");await pg.wait_for_timeout(50);r=await pg.evaluate(CHECK)
                if r:bad+=1;print('  ',w,s,r[:6])
            await pg.evaluate("window.STILL=false");R=[]
            async def job(name,start,*steps):
                await pg.evaluate(f"jump('{start}')");await pg.wait_for_timeout(420);n=0
                for q in steps:
                    if callable(q):await q();continue
                    e=pg.locator(q).first;await e.scroll_into_view_if_needed();await e.tap();n+=1;await pg.wait_for_timeout(420)
                return n
            bar=lambda i:f'#bar button[data-t={i}]';ev=pg.evaluate;ty=lambda t:(lambda:pg.keyboard.type(t))
            R.append(('opens on',first))
            n=await job('','today1','[data-did=late]');await pg.wait_for_timeout(500);R.append(('tick a job',n,await ev("[...st.done].join()"),'rows left in Urgent',await ev("document.querySelectorAll('.gp')[0].querySelectorAll('.jo').length"),(await pg.inner_text('.said')).replace('\n',' ')))
            await pg.locator('.said .key').tap();await pg.wait_for_timeout(200);R.append(('  Undo, done',await ev('st.done.size')))
            for i in ('map','houses','harvest','more','today'):
                await pg.locator(bar(i)).tap();await pg.wait_for_timeout(420)
            R.append(('the five places, back on',await ev("st.tab"),'ghosts left',await ev("document.querySelectorAll('.ghost').length")))
            n=await job('','now',bar('houses'),'.house >> nth=0',*['[aria-label=Raise]']*4,'.send .ink');R.append(('House A up 4 and sent',n,'while it goes:',await pg.inner_text('.send .ink')));await pg.wait_for_timeout(2100);R.append(('  set',await ev('H.a.set'),(await pg.inner_text('.send')).replace('\n',' ')))
            n=await job('','today1','.jo .key:has-text("Look")','.card .ink');await pg.wait_for_timeout(2000);R.append(('Autopilot\'s suggestion, looked at and accepted',n,'vents',await ev('H.a.vsp')))
            n=await job('','today1','.ofr .ink')
            for i in range(14):
                if not await pg.locator('.gd').count():break
                await pg.locator('.gd .key').nth(0 if i==2 else 1).tap();await pg.wait_for_timeout(900)
            R.append(('Scout through the day',i,'done',await ev('st.done.size'),(await pg.inner_text('.sheet')).replace('\n',' ')))
            n=await job('','mon1','.scout','.sheet .key:has-text("Walk")');R.append(('the walk, through Scout',n,await ev("document.querySelector('#walk').hidden?'':Walk.pg")))
            n=await job('','mayhouse','[aria-label=Lower]','.send .ink');await pg.wait_for_timeout(2000);R.append(('vents by hand',n,await ev('H.a.vsp')))
            k=await job('','today1',bar('harvest'),'.box >> nth=0',ty('84'));a=await pg.inner_text('.typ');box=await pg.locator('.typ').bounding_box();await pg.locator('[data-save]').tap();await pg.wait_for_timeout(150);await pg.keyboard.type('31');await pg.locator('[data-save]').tap();await pg.wait_for_timeout(150);await ev('document.activeElement.blur()');await pg.wait_for_timeout(200)
            R.append(('a pick, from Today',k+1,await ev('JSON.stringify(st.picks)'),a.replace('\n',' '),(await pg.inner_text('.wkc')).replace('\n',' ')))
            n=await job('','today1','.dt button >> nth=5');R.append(('Saturday',n,(await pg.inner_text('.h3 .tt')).replace('\n',' '),(await pg.locator('.gh').all_inner_texts())));await pg.locator('.wk').tap();await pg.wait_for_timeout(300);R.append(('Week',(await pg.inner_text('.h3 .tt')).replace('\n',' ')))
            await ev("jump('today1')");await ev("document.querySelector('.scr').scrollTop=400");await pg.wait_for_timeout(200);R.append(('scrolled: slim dates',await pg.locator('#mini .dt').is_visible(),'heading under them at',await ev("(()=>{const t=document.querySelector('#mini').getBoundingClientRect().bottom;return [...document.querySelectorAll('.gh')].map(e=>Math.round(e.getBoundingClientRect().top-t)).filter(x=>x>=-1&&x<40)})()")))
            n=await job('','mon1','.go2 >> nth=0');R.append(('start the walk',n,await ev('Walk.pg')))
            while await ev("!document.querySelector('#walk').hidden"):
                await pg.wait_for_timeout(200)
                if await ev("document.querySelector('[data-next]').disabled"):await pg.locator('#walk .w-an button, #walk .w-r').nth(1).tap();await pg.wait_for_timeout(60)
                await pg.locator('#walk [data-next]').tap();await pg.wait_for_timeout(100)
            R.append(('  walked, back on',await ev('st.tab'),(await pg.inner_text('.go2 >> nth=0')).replace('\n',' / ')))
            await ev("jump('more')");await pg.locator('.find1').tap();await pg.wait_for_timeout(200);await pg.keyboard.type('contessa');await pg.wait_for_timeout(100);R.append(('find',await pg.locator('#hits .row').count(),'hits'));await pg.locator('#hits .row').first.tap();await pg.wait_for_timeout(500);R.append(('  opens',await ev("st.tab+' '+st.bed")))
            for s in ('change','mayhouse'):
                await ev(f"jump('{s}')");await pg.wait_for_timeout(200)
                if s=='mayhouse':await pg.locator('[aria-label=Raise]').last.tap();await pg.wait_for_timeout(300)
                k=await pg.locator('[aria-label=Raise]').last.bounding_box();q=await pg.locator('.send').bounding_box();ok=k['y']+k['height']<=q['y'];bad+=not ok;R.append(('  '+s+': keys end',round(k['y']+k['height']),'Send starts',round(q['y'])))
            print(w,h,'script errors',er,len(L),'screens');bad+=len(er)
            if (w,h)==(390,664):
                for r in R:print('   ',*r)
            await c.close()
        await b.close();print('CLEAN' if not bad else f'{bad} FAULTS')
asyncio.run(main())
