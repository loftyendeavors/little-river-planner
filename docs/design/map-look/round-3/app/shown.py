"""python3 shown.py old|new dpr [rate]: what reaches the screen: every picture Chrome's display really drew, and the gaps between them."""
import asyncio,sys,json
from playwright.async_api import async_playwright
which=sys.argv[1];dpr=float(sys.argv[2]);rate=float(sys.argv[3]);D='/home/claude/a-map-new/docs/design/';P='file://'+D+('motion/round-2/motion-r2-press-it.html' if which=='old' else 'map-look/round-3/map-r3-4-press-it.html')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);c=await b.new_context(viewport={'width':1707,'height':918 if which=='old' else 890},device_scale_factor=dpr);g=await c.new_page();await g.goto(P);await g.wait_for_function('window.warm',timeout=60000);await g.wait_for_timeout(1000);s=await c.new_cdp_session(g);await s.send('Emulation.setCPUThrottlingRate',{'rate':rate});E=g.evaluate;W=g.wait_for_timeout;bs=await b.new_browser_cdp_session();print(which,'scale',dpr,'slowed',rate)
        async def run(n,f):
            ev=[];done=asyncio.Event();bs.on('Tracing.dataCollected',lambda m:ev.extend(m['value']));bs.once('Tracing.tracingComplete',lambda m:done.set());await bs.send('Tracing.start',{'traceConfig':{'includedCategories':['cc','benchmark','viz']},'transferMode':'ReportEvents'});await f();await bs.send('Tracing.end');await asyncio.wait_for(done.wait(),20)
            shown=[e['ts']/1000+e.get('dur',0)/1000 for e in ev if e.get('name')=='Display::DrawAndSwap' and e.get('ph')=='X' and e.get('dur',0)>60]
            dr=sum(1 for e in ev if e.get('name')=='Display::DrawAndSwap' and e.get('ph')=='X');work=sorted(e['dur']/1000 for e in ev if e.get('name')=='Display::DrawAndSwap' and e.get('ph')=='X' and e.get('dur',0)>60);w=work[len(work)//2] if work else 0
            shown=sorted(shown);gaps=sorted(b-a for a,b in zip(shown,shown[1:]) if b-a<700);print(f"{n:18} shown {len(shown):4} (drawing one takes {w:4.1f} ms)  gap median {gaps[len(gaps)//2] if gaps else 0:5.1f}  worst 1 in 100 {gaps[int(len(gaps)*.99)] if gaps else 0:6.1f}",flush=True)
        async def into():await E('garden(2,{near:1})');await W(620)
        async def wheel():
            await g.mouse.move(620,300)
            for i in range(12):await g.mouse.wheel(0,-60);await W(45)
            await W(500)
            for i in range(12):await g.mouse.wheel(0,60);await W(45)
            await W(300)
        async def pull():
            await g.mouse.move(900,420);await g.mouse.down()
            for i in range(22):await g.mouse.move(900-i*14,420-i*5);await W(16)
            await g.mouse.up();await W(600)
        await run('open a garden',into);await E('ACT.fitf()');await W(1500);await g.mouse.move(620,300)
        for i in range(6):await g.mouse.wheel(0,-90);await W(30)
        await W(1200);await run('pull it',pull);await E('ACT.fitf()');await W(1500);await run('wheel in and out',wheel)
        if which=='new':
            await s.send('Emulation.setCPUThrottlingRate',{'rate':rate});await s.send('Profiler.enable');await s.send('Profiler.setSamplingInterval',{'interval':200});await E('ACT.fitf()');await W(1500);await s.send('Profiler.start');await E('garden(1)');await W(700);r=(await s.send('Profiler.stop'))['profile'];T={};N={n['id']:n for n in r['nodes']}
            for i,d in zip(r['samples'],r['timeDeltas']):k=N[i]['callFrame'];q=k['functionName']+':'+str(k['lineNumber']);T[q]=T.get(q,0)+d/1000
            print(sorted(((round(v,1),k) for k,v in T.items() if 'idle' not in k),reverse=True)[:14])
        await b.close()
asyncio.run(main())
