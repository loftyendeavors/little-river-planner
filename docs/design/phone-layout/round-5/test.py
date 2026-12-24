"""Presses through the drawing by touch at three phone sizes, and counts the presses each job takes. python3 test.py [folder for pictures]"""
import asyncio,sys,os
from playwright.async_api import async_playwright
O=sys.argv[1] if len(sys.argv)>1 else None;U='file://'+os.path.abspath('Phone-layout-round-5.html')
# every answer that stays on its page is pressed; nothing on the page may change place or size but the words in it
STILL='''async()=>{const w=document.querySelector('#walk'),at=()=>[...w.querySelectorAll('button,h1,.w-stage,.w-bd')].map(e=>{const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height].map(Math.round).join()}).join('|');let n=0;const bad=[];
for(let i=0;;i++){const L=[...w.querySelectorAll('[aria-pressed],[data-w],[data-v]')].filter(b=>!b.matches('[data-photo],[data-opt],[data-fig],[data-id],[data-else]'));if(i>=L.length)break;const a=at(),t=L[i].textContent.trim();L[i].click();await new Promise(r=>setTimeout(r,20));n++;if(at()!=a)bad.push(t)}return [n,bad]}'''
CHECK='''()=>{const W=innerWidth,o=[],bar=document.querySelector('#bar').getBoundingClientRect().top;for(const e of document.querySelectorAll('.phone button,.phone input,.phone b,.phone span,.phone p,.phone h1,.phone h2')){const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||e.closest('.w-ticks,.w-words')&&r.bottom>innerHeight||!document.querySelector('#walk').hidden&&!e.closest('#walk')||e.closest('.pills')||e.closest('svg')||e.closest('.kb'))continue;const n=(e.ariaLabel||e.textContent).slice(0,30);if(r.right>W+1||r.left<-1)o.push('off '+n);if(e.scrollWidth>e.clientWidth+2&&c.display!='inline'&&c.textOverflow!='ellipsis'&&e.tagName!='INPUT')o.push('cut '+n);if((e.tagName=='BUTTON'||e.tagName=='INPUT'&&e.type!='range')&&(r.height<43.5||r.width<40))o.push('small '+Math.round(r.width)+'x'+Math.round(r.height)+' '+n)}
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
            tot=0
            for d,hs in (('0628','A'),('0628','B'),('0705','A'),('0712','A')):
                await pg.evaluate("jump('mon1')");await pg.evaluate(f"Walk.open('{d}','{hs}')")
                for q in await pg.evaluate("(()=>{const s=Walk.state;s[s.h].look={full:2,cherry:0,cuke:-1,pepper:0};return ['look:'+(s.h=='A'?'full':'cuke'),'signs:'+(s.h=='A'?'full':'cuke'),...(s.h=='A'?['stem:0','stem:1']:['leaks','drain']),...(s.day=='0628'&&s.h=='A'?['mid','soil','worked','done']:[]),...(s.day=='0628'?[]:['open:K']),'set','new','move','also']})()"):
                    if q=='signs:cuke': continue
                    await pg.evaluate(f"Walk.show('{d}','{hs}','{q}')");await pg.wait_for_timeout(40);n,bad=await pg.evaluate(STILL);tot+=n
                    r=await pg.evaluate(CHECK)
                    if r: print('  ',w,d,hs,q,r);ok=False
                    if bad: print('  ',w,d,hs,q,'MOVED BY',bad);ok=False
            print(w,h,'answers pressed on the walk, nothing moved:',tot)
            await pg.evaluate("jump('mon1')");await pg.evaluate("window.STILL=false")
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
            R.append(await job('set point, from Today, held','today1','.trio button >> nth=0',hold));held=await pg.evaluate('spOf("a").day');await pg.locator('.send .ink').tap();await pg.wait_for_timeout(1400);R.append(('  held to',held,'sent',await pg.evaluate('H.a.set')))
            up='[aria-label=Raise]';R.append(await job('set point, by Houses, pressed','today1',bar(3),'.scr button.house >> nth=0',up,up,up,up,'.send .ink'));await pg.wait_for_timeout(1200);R.append(('  sent',await pg.evaluate('H.a.set')))
            R.append(await job('set point, typed','today1','.trio button >> nth=0','.num',ty('42'),'.scr .t32 >> nth=0','.send .ink'));await pg.wait_for_timeout(1200);R.append(('  sent',await pg.evaluate('H.a.set')))
            R.append(await job('tick a job','today1','.job .tick >> nth=0'));R.append(('  done',await pg.evaluate('[...st.done]')))
            async def bed():
                q=await pg.evaluate("(()=>{const r=document.querySelector('[data-b=\"20\"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()");await pg.touchscreen.tap(*q)
            R.append(await job('a named bed: map, garden, bed','today1',bar(2),'.under .row:has-text("Front Field South")','.under .row >> nth=2'));R.append(('  bed',await pg.evaluate('st.bed')))
            R.append(await job('next bed','bed','[aria-label="Next bed"]'));R.append(('  bed',await pg.evaluate('st.bed')))
            R.append(await job('a job\'s bed, and back','today1','.job .go >> nth=0','.top button >> nth=0'));R.append(('  at',await pg.evaluate('st.tab')))
            box='[data-row="%d"] .box'
            R.append(await job('pick, on the list','today1',bar(4),box%0,ty('84'),box%1,ty('31'),box%2,ty('22.5'),box%0,ty('18')));await pg.evaluate('document.activeElement.blur()');R.append(('  three crops, one twice',await pg.evaluate('JSON.stringify(st.picks)'),await pg.inner_text('.said')))
            await pg.tap('.said .key');R.append(('  undone, left',await pg.evaluate('st.picks.length')))
            R.append(await job('run a zone','today1',bar(3),'.seg button >> nth=1','.scr .card .row >> nth=0','.zone .run >> nth=4'));await pg.wait_for_timeout(1300);R.append(('  running',await pg.evaluate('ZONES[st.zone][0]+st.zp')))
            R.append(await job('late jobs, opened','behind','.scr .card .row >> nth=0'));R.append(('  shown',await pg.evaluate("document.querySelectorAll('.job').length")))
            R.append(await job('a page under More','today1',bar(5),'.doors button >> nth=3'));R.append(('  page',await pg.evaluate('st.page')))
            # the walk, counted from the icon, with the least he has to press
            async def walk(h):
                n=0;seen=[]
                while await pg.evaluate("!document.querySelector('#walk').hidden"):
                    await pg.wait_for_timeout(330);seen.append(await pg.evaluate('Walk.pg'))
                    if await pg.evaluate("document.querySelector('[data-next]').disabled"): await pg.locator('#walk .w-an button, #walk .w-r').nth(1).tap();n+=1;await pg.wait_for_timeout(60)
                    await pg.locator('#walk [data-next]').tap();n+=1;await pg.wait_for_timeout(120)
                return n,seen
            for v,where in ((1,'card'),(2,'houses'),(3,'jobs')):
                await pg.evaluate(f"jump('mon{v}')");e=pg.locator('.scr .key:has-text("Walk")').first;q=await e.bounding_box();e2=await pg.locator('.scr .key:has-text("Walk")').nth(1).bounding_box();top=await pg.evaluate("document.querySelector('#bar').getBoundingClientRect().top");await e.tap();await pg.wait_for_timeout(200)
                R.append((f'start House A, way {v} ({where})',1,await pg.evaluate('Walk.pg'),'its key ends',round(q['y']+q['height']),"House B's",round(e2['y']+e2['height']),'the bar starts',round(top)))
            await pg.evaluate("jump('mon1')");await pg.locator('.go2').nth(0).tap();n,s=await walk('A');R.append(('walk House A, all as it looks',n+1,s))
            R.append(('  back on',await pg.evaluate('st.tab'),(await pg.inner_text('.go2 >> nth=0')).replace('\n',' / ')))
            await pg.locator('.go2').nth(1).tap();n,s=await walk('B');R.append(('walk House B',n+1,s))
            # one record: ticked on Today, not asked on the walk; ticked on the walk, done on Today
            await pg.evaluate("jump('mon1')");await pg.locator('.job .tick').nth(0).tap();await pg.wait_for_timeout(330);await pg.locator('.go2').nth(0).tap();n,s=await walk('A');R.append(('ticked on Today first: walk House A',n+1,'asks what got done:','done' in s,'asks if the move worked:','worked' in s))
            await pg.evaluate("jump('mon1')");await pg.locator('.go2').nth(0).tap();await pg.evaluate("Walk.show('0705','A','done')");await pg.wait_for_timeout(350);await pg.locator('.w-tk').tap();await pg.locator('[data-home]').tap();R.append(('ticked on the walk: on Today it is',await pg.evaluate("document.querySelector('.job').className"),'left at',await pg.evaluate("Walk.sum('0705','A').stage")))
            R.append(await job('carry on where it was left','half','.go2 >> nth=0'));R.append(('  at',await pg.evaluate('Walk.pg')))
            R.append(await job('a problem found: thrips, a few plants, one spot','wnew','[data-g=pests]','[data-id=thrips]','[data-next]','[data-c="2|door"]','[data-next]'));R.append(('  back at',await pg.evaluate('Walk.pg'),await pg.evaluate('Walk.state.A.found.length')))
            R.append(await job("tick a job the walk gave",'both','.job:has-text("thrips") .tick'));R.append(('  done',await pg.evaluate("[...st.done].filter(x=>x.includes('thrips')).length")))
            R.append(await job("a walk's job: its bed",'thu','.job .go >> nth=0'));R.append(('  bed',await pg.evaluate('D.G[st.g]+" "+D.B[st.bed][1]')))
            R.append(await job('a lab result, low, from Today','thu','.halves .row >> nth=0','.go2 >> nth=0','[data-a=low]','[data-next]'));R.append(('  says',(await pg.inner_text('.go2 >> nth=0')).replace('\n',' / ')))
            R.append(await job('finish a walk left on Monday, from Thursday','left','.job .go >> nth=0'));R.append(('  at',await pg.evaluate('Walk.pg'),await pg.evaluate('Walk.state.day+Walk.state.h')))
            # a job not ticked comes back late the next Monday, once
            await pg.evaluate("jump('both')");await pg.evaluate("day2('0712')");await pg.wait_for_timeout(200);R.append(('next Monday, late',await pg.evaluate("lateWalk().map(j=>j.t+' ('+j.why+')')"),'badge',await pg.inner_text('#bar .dot')))
            await pg.locator('.job .tick').nth(0).tap();await pg.wait_for_timeout(330);R.append(('  one ticked: rows still',await pg.evaluate("document.querySelectorAll('.job').length"),'badge',await pg.inner_text('#bar .dot')))
            # two quick presses count once; a change waits on every page
            await pg.evaluate("jump('today1')");await pg.locator('.job .tick').nth(0).dblclick();R.append(('  double press',await pg.evaluate('st.done.size')))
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
