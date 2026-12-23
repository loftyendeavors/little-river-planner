from playwright.sync_api import sync_playwright
from PIL import Image
import sys
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for W,H in((390,844),(360,640)):
        pg=b.new_context(viewport={'width':W,'height':H},device_scale_factor=2,has_touch=True,is_mobile=True).new_page()
        pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto('file:///home/claude/slide/Walk - slide the plant.html'); pg.wait_for_timeout(700)
        n=[0]
        def shot(): pg.wait_for_timeout(420); pg.screenshot(path=f's{W}-{n[0]}.png'); n[0]+=1
        def rects(): return pg.evaluate("[...document.querySelectorAll('.pg button')].filter(b=>getComputedStyle(b).visibility!='hidden').map(b=>{const r=b.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round).join()})")
        def fit(): return pg.evaluate("(()=>{const g=document.querySelector('.pg').getBoundingClientRect(),f=document.querySelector('.ft').getBoundingClientRect(),s=document.querySelector('.stage').getBoundingClientRect();return {foot:Math.round(innerHeight-f.bottom),stage:Math.round(s.height),over:[...document.querySelectorAll('.pg button,.say b,.say p,.q p')].filter(e=>e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).visibility!='hidden').map(e=>e.textContent)}})()")
        def drag(dx,steps=12):
            r=pg.evaluate("(()=>{const r=document.querySelector('.stage').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height*.6]})()"); x,y=r; x-=dx/2
            pg.mouse.move(x,y); pg.mouse.down(); 
            for i in range(steps): pg.mouse.move(x+dx*(i+1)/steps,y); pg.wait_for_timeout(16)
            pg.wait_for_timeout(120); pg.mouse.move(x+dx,y+1); pg.mouse.up()
        word=lambda: pg.locator('.say b').inner_text()+' | '+pg.locator('[data-n]').inner_text()
        for tab,drags in ((0,[80]),(1,[-300]),(2,[70]),(3,[70,130])):
            pg.locator(f'[data-j="{tab}"]').click(); shot(); a=rects(); print(W,tab,fit(),word())
            for d in drags: drag(d); shot(); print('   drag',d,word(),'moved' if [r for r in rects() if r not in a and r not in []] else 'still')
        pg.locator('[data-j="1"]').click(); pg.locator('.see').click(); shot(); print(word())
        # a finger that lands and lifts changes nothing
        pg.locator('[data-j="3"]').click(); pg.wait_for_timeout(350); before=word(); pg.locator('.stage').click(position={'x':40,'y':100}); pg.wait_for_timeout(300); print('tap only:',before==word())
        ims=[Image.open(f's{W}-{i}.png').resize((W,H)) for i in range(n[0])]; c=Image.new('RGB',((W+12)*len(ims),H),'#777')
        for i,m in enumerate(ims): c.paste(m,(i*(W+12),0))
        c.save(f'sheet{W}.png')
print('errors',errs)
