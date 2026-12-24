"""python3 perf.py old|new [dpr] [rate]: frame times while the Map moves by itself, through the same moves on both pages: into a garden, a pull, wheel in and out, the next gardens, back to the farm, the season."""
import asyncio,sys
from playwright.async_api import async_playwright
which=sys.argv[1];dpr=float(sys.argv[2]) if len(sys.argv)>2 else 1;rate=float(sys.argv[3]) if len(sys.argv)>3 else 4
D='/home/claude/a-map-new/docs/design/';P='file://'+D+('motion/round-2/motion-r2-press-it.html' if which=='old' else 'map-look/round-3/map-r3-4-press-it.html')
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);c=await b.new_context(viewport={'width':1707,'height':918 if which=='old' else 890},device_scale_factor=dpr);g=await c.new_page();await g.goto(P);await g.wait_for_function('window.warm',timeout=90000);await g.wait_for_timeout(1200)
        s=await c.new_cdp_session(g);await s.send('Emulation.setCPUThrottlingRate',{'rate':rate});await g.wait_for_timeout(500);out={}
        async def run(n,f):
            await g.evaluate("()=>{window.T=[];window.go=1;let l=performance.now();const f=t=>{T.push(t-l);l=t;go&&requestAnimationFrame(f)};requestAnimationFrame(t=>{l=t;requestAnimationFrame(f)})}");await f();t=await g.evaluate("()=>{go=0;return T}");out[n]=t;v=sorted(t);print(f"{n:22} frames {len(v):4}  median {v[len(v)//2]:6.1f}  worst 1 in 100 {v[min(len(v)-1,int(len(v)*.99))]:6.1f}  longest {v[-1]:6.1f}  late {sum(x>17.5 for x in v):3} of {len(v)}",flush=True)
        E=g.evaluate;W=g.wait_for_timeout
        async def into():await E('garden(2,{near:1})');await W(1300)
        async def home():await E("ACT.fitf()");await W(1300)
        async def turn():
            for i in range(4):await E('ACT.gturn("1")');await W(420)
            await W(700)
        async def wheel():
            await g.mouse.move(620,300)
            for i in range(12):await g.mouse.wheel(0,-60);await W(45)
            await W(500)
            for i in range(12):await g.mouse.wheel(0,60);await W(45)
            await W(600)
        async def pull():
            await g.mouse.move(700,420);await g.mouse.down()
            for i in range(22):await g.mouse.move(700-i*14,420-i*5);await W(16)
            await g.mouse.up();await W(800)
        async def season():await E('ACT.play()');await W(6000);await E('ACT.play()');await W(300)
        await run('open a garden',into);await run('pull it',pull);await run('wheel in and out',wheel);await run('next garden, 4 times',turn);await run('back to the farm',home);await run('season',season)
        a=sorted(x for t in out.values() for x in t);print(f"{'ALL':22} frames {len(a):4}  median {a[len(a)//2]:6.1f}  worst 1 in 100 {a[int(len(a)*.99)]:6.1f}  longest {a[-1]:6.1f}   ({which}, scale {dpr}, slowed {rate})");await b.close()
asyncio.run(main())
