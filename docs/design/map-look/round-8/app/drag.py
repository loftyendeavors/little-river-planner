"""python3 drag.py: a crop carried from Pool Garden to Front Field North by a real mouse, on the farm and out of an open garden, and undone. Writes /tmp/b/move.png."""
import asyncio,sys
from playwright.async_api import async_playwright
P='file://'+__import__('os').path.abspath(__file__+'/../../The Map - press it.html')
async def m():
    async with async_playwright() as p:
        b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--disable-background-networking']);g=await b.new_page(viewport={'width':1707,'height':898},device_scale_factor=1.5);g.on('pageerror',lambda e:print('ERR',str(e)[:300]));await g.goto(P);await g.wait_for_function('window.warm');await g.wait_for_timeout(500);E=g.evaluate;W=g.wait_for_timeout
        F=lambda i:E(f"(()=>{{const q=LAP.V.rectOf(BY['{i}']),m=document.querySelector('#lap .map').getBoundingClientRect();return[m.x+q[0]+q[2]/2,m.y+q[1]+q[3]/2]}})()")
        print('whole beds',await E("BED.filter(b=>{const p=plantsAt(b.id,LAP.d)[0];return whole(p)}).length"),'can Dawson',await E("(()=>{const b=BED.find(b=>plantsAt(b.id,203).some(p=>p.v=='Dawson'));return[b.id,canTake(b.id,plantsAt(b.id,203)[0],1).map(c=>bname(c.b)+' '+dt(c.h)+'-'+dt(c.e))]})()"),await E("(()=>{const b=BED.find(b=>plantsAt(b.id,203).some(p=>p.v=='Dawson')),p=plantsAt(b.id,203)[0];return dt(p.a)+' '+dt(p.h)+' '+dt(p.e)})()"))
        src=await E("BED.find(b=>plantsAt(b.id,203).some(p=>p.v=='Dawson')).id");a=await F(src);t=await E(f"canTake('{src}',plantsAt('{src}',203)[0],1).map(c=>c.b.id).find(i=>BY[i].g==1)||canTake('{src}',plantsAt('{src}',203)[0],1)[0].b.id");z=await F(t)
        await g.mouse.move(*a);await g.mouse.down();await g.mouse.move(a[0]+30,a[1]-20,steps=4);await W(900);await g.mouse.move(z[0]+4,z[1]+30,steps=12);await W(500);await g.screenshot(path='/tmp/b/move.png');await g.mouse.up();await W(1400);await g.screenshot(path='/tmp/v/h2.png');print('moved',await E(f"PLA.find(p=>p.v=='Dawson').b=='{t}'"),t,await E("document.querySelectorAll('.hnd').length+' '+LAP.mode"))
        await E("LAP.undo()");await W(600);print('undone',await E(f"PLA.find(p=>p.v=='Dawson').b=='{src}'"))
        # out of an open garden
        await E("garden(10)");await W(1200);B=await E(f"(()=>{{const r=document.querySelector('#lap .obs [data-k={src}]').getBoundingClientRect();return[r.x+r.width/2,r.y+80]}})()")
        await g.mouse.move(*B);await g.mouse.down();await g.mouse.move(B[0]+20,B[1]+30,steps=4);await W(300);await g.mouse.move(400,160,steps=10);await W(200);print('out',await E("[LAP.mode,!!LAP.o.far,!!LAP.sh,!!LAP.o.H]"));z=await F(t);await g.mouse.move(z[0],z[1],steps=12);await W(700);await g.screenshot(path='/tmp/v/h3.png');await g.mouse.up();await W(1200);print('moved',await E(f"PLA.find(p=>p.v=='Dawson').b=='{t}'"));await b.close()
asyncio.run(m())
