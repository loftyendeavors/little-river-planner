"""python3 app/passing.py out.png [page]: a hand that passes over many beds without stopping, one picture every 33 ms by the page's own clock, 24 pictures on one sheet. This is how round 7's clumsy light was found, so it is how this one is judged."""
import asyncio,sys,os
from PIL import Image
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));BED=open(H+'/hand.py').read().split('BED="',1)[1].split('"\n',1)[0]
FR="window.fr=async(ms)=>{step(ms);await new Promise(r=>requestAnimationFrame(r));for(let i=0;i<500&&!ST.idle();i++)await new Promise(r=>setTimeout(r,3));await new Promise(r=>requestAnimationFrame(r))}"
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':1707,'height':842},device_scale_factor=1);g.on('pageerror',lambda e:print('ERR',e));await g.goto(sys.argv[2] if len(sys.argv)>2 else 'file:///tmp/map-film.html#h=10');await g.add_style_tag(content='.sw{display:none!important}#lap{inset:0!important}');await g.wait_for_function('window.warm',timeout=90000);await g.evaluate("dispatchEvent(new Event('resize'))");await g.evaluate("()=>{"+BED+";"+FR+"}")
        for _ in range(40):await g.evaluate('fr(16.667)')
        M=await g.evaluate("(()=>{const m=document.querySelector('#lap .map').getBoundingClientRect();return[m.x,m.y]})()");a=await g.evaluate("BB('b18')");z=await g.evaluate("BB('b27')");a=[a[0]-46,a[1]];out=[];q=await g.evaluate("LAP.V.scr(sheetOf(2))");clip={'x':M[0]+q[0]-30,'y':M[1]+q[1]-44,'width':q[2]+60,'height':q[3]+66}
        N=int(os.environ.get('N',24))
        for i in range(N*2):
            t=min(1,i/(N*2-10));x=a[0]+(z[0]-a[0])*t;await g.mouse.move(M[0]+x,M[1]+a[1]);await g.evaluate('fr(16.667)')
            if i%2:
                f=f'/tmp/v/ps{i}.png';await g.screenshot(path=f,clip=clip);im=Image.open(f).convert('RGB');X=int(x-q[0]+30);[im.putpixel((X+dx,int(a[1]-q[1]+44+dy)),(220,30,30)) for dx in range(-3,4) for dy in range(-3,4)];out.append(im)
        await b.close();w,h=out[0].size;c=4;o=Image.new('RGB',(c*(w+6),((len(out)+c-1)//c)*(h+6)),'#fff')
        for i,im in enumerate(out):o.paste(im,((i%c)*(w+6),(i//c)*(h+6)))
        o.save(sys.argv[1])
asyncio.run(m())
