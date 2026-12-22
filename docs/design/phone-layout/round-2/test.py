import asyncio
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        for w,h in [(390,664),(320,568),(430,932)]:
            c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=2,has_touch=True,is_mobile=True); pg=await c.new_page(); er=[]
            pg.on('pageerror',lambda e:er.append(str(e))); await pg.goto('file:///home/claude/work/phone/Phone-layout-round-2.html'); await pg.evaluate('window.STILL=true')
            bad=[]
            for s in 'today,may,houses,change,apart,sent,fail,water,map,garden,bed,bedfull,more'.split(','):
                await pg.evaluate(f"jump('{s}')"); await pg.wait_for_timeout(120)
                r=await pg.evaluate('''()=>{const W=innerWidth,o=[];for(const e of document.querySelectorAll('.phone button,.phone b,.phone span,.phone p,.phone h2')){const r=e.getBoundingClientRect();if(!r.width||e.closest('.pills')||e.closest('svg'))continue;if(r.right>W+1||r.left<-1)o.push('off '+e.textContent.slice(0,30));if(e.scrollWidth>e.clientWidth+2&&getComputedStyle(e).display!='inline'&&getComputedStyle(e).textOverflow!='ellipsis')o.push('cut '+e.textContent.slice(0,30));if(e.tagName=='BUTTON'&&(r.height<40||r.width<40))o.push('small '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.slice(0,20))}const s=document.querySelector('.scr');if(s&&s.scrollWidth>s.clientWidth)o.push('sideways');return [...new Set(o)]}''')
                if r: bad.append((s,r))
                if (w,h)==(390,664) and s in('change','bed','map'): await pg.screenshot(path=f'out/s-{s}.png')
            # the jobs, by touch
            await pg.evaluate("jump('today')"); await pg.tap('#bar button:nth-child(3)'); await pg.tap('.scr button.card:nth-of-type(1)')
            for _ in range(4): await pg.tap('button[aria-label=Raise]')
            a=await pg.inner_text('.send'); await pg.tap('#bar button:nth-child(1)'); keep=await pg.is_visible('.send .ink'); await pg.tap('.send .ink'); await pg.wait_for_timeout(1300); z=await pg.inner_text('.send')
            await pg.tap('.send .key'); back=await pg.evaluate('H.a.set')
            print('label clashes',await pg.evaluate('''()=>{let n=0;const T=document.createElement('div');document.body.append(T);for(const k of ['a','b','glass'])for(let s=33;s<=90;s++){T.innerHTML='<div style="width:326px">'+scale(k,s)+'</div>';const q=[...T.querySelectorAll('text')].map(e=>e.getBoundingClientRect());for(let i=0;i<3;i++)for(let j=i+1;j<3;j++)if(q[i].left<q[j].right&&q[j].left<q[i].right&&q[i].top<q[j].bottom-2&&q[j].top<q[i].bottom-2)n++}T.remove();return n}''')); # texts
            await pg.evaluate("jump('apart')"); await pg.tap('button[aria-label=Raise] >> nth=1'); ap=await pg.inner_text('.send b'); await pg.tap('.send .ink'); await pg.wait_for_timeout(1300); await pg.tap('.send .key'); print('apart:',ap,'| back',await pg.evaluate('JSON.stringify([H.a.set,H.a.sp])')); await pg.evaluate("jump('garden')"); await pg.wait_for_timeout(100)
            q=await pg.evaluate("(()=>{const r=document.querySelector('[data-b=\"20\"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()"); await pg.touchscreen.tap(*q); bed=await pg.evaluate('st.bed')
            await pg.evaluate("jump('houses');go({house:'glass'})"); low=await pg.evaluate("document.querySelector('[aria-label=Lower]').disabled")
            print(w,h,bad,er,'|',a.split(chr(10))[0],'| kept on Today',keep,'|',z.split(chr(10))[0],'| back',back,'| bed',bed,'| glass low stopped',low); await c.close()
        await b.close()
asyncio.run(main())
