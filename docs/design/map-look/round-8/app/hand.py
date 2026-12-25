"""python3 hand.py outdir W H dpr step...: the page under a real mouse. A step: js:... | move:js giving [x,y] on the map | down | up | click | wait:ms | shot:name | burst:name,n,ms"""
import asyncio,sys,os
from playwright.async_api import async_playwright
P=os.environ.get('PAGE') or 'file://'+os.path.abspath(os.path.dirname(os.path.abspath(__file__))+'/../The Map - press it.html')
BED="window.BB=i=>{const L=CUR,S=L.sh;if(S&&S.L.Q.has(i)){const q=S.L.Q.get(i),n=S.s.now();return[S.e.offsetLeft+n.x+q[0]+q[2]/2,S.e.offsetTop+q[1]+q[3]*.45]}const q=L.V.rectOf(BY[i]);return[q[0]+q[2]/2,q[1]+q[3]/2]};window.GG=(g,f=.5)=>{const q=CUR.V.scr(sheetOf(g));return[q[0]+q[2]/2,q[1]+q[3]*f]};window.KK=s=>{const e=[...document.querySelectorAll('#lap '+s)].filter(e=>e.offsetParent&&!e.closest('.old')).pop(),r=e.getBoundingClientRect(),m=document.querySelector('#lap .map').getBoundingClientRect();return[r.x+r.width/2-m.x,r.y+r.height/2-m.y]}"
async def m():
    o,W,H,d=sys.argv[1:5];os.makedirs(o,exist_ok=True)
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking','--disable-component-update','--disable-sync']);g=await b.new_page(viewport={'width':int(W),'height':int(H)},device_scale_factor=float(d));g.on('pageerror',lambda e:print('ERR',e));g.on('console',lambda e:e.type=='error' and print('CON',e.text))
        await g.goto(P);await g.wait_for_function('window.warm',timeout=60000);await g.wait_for_timeout(900);await g.evaluate('()=>{'+BED+'}')
        for s in sys.argv[5:]:
            k,_,v=s.partition(':')
            if k=='js':
                r=await g.evaluate('()=>{'+v+'}')
                if r is not None:print(r)
            elif k=='move':
                q=await g.evaluate("()=>{const m=CUR.V.host.getBoundingClientRect(),q="+v+";return[m.x+q[0],m.y+q[1]]}");await g.mouse.move(*q,steps=14)
            elif k=='down':await g.mouse.down()
            elif k=='up':await g.mouse.up()
            elif k=='click':await g.mouse.down();await g.mouse.up()
            elif k=='wait':await g.wait_for_timeout(int(v))
            elif k=='shot':await g.screenshot(path=f'{o}/{v}.png')
            elif k=='burst':
                n,c,ms=v.split(',')
                for i in range(int(c)):await g.screenshot(path=f'{o}/{n}{i}.jpg',type='jpeg',quality=80);await g.wait_for_timeout(int(ms))
        await b.close()
asyncio.run(m())
