from playwright.sync_api import sync_playwright
from PIL import Image
import sys
errs=[]
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome')
    for W,H in((390,844),(390,664),(360,640)):
        pg=b.new_context(viewport={'width':W,'height':H},device_scale_factor=2,has_touch=True,is_mobile=True).new_page()
        pg.on('pageerror',lambda e:errs.append(str(e))); pg.goto('file:///home/claude/slide3/Walk - in the house.html'); pg.wait_for_timeout(900); n=[0]
        def shot(): pg.wait_for_timeout(560); pg.screenshot(path=f's{W}{H}-{n[0]}.png'); n[0]+=1
        rects=lambda: pg.evaluate("[...document.querySelectorAll('.pg button,.rail,.tx')].map(b=>{const r=b.getBoundingClientRect();return [r.left,r.top,r.width,r.height].map(Math.round).join()}).join('|')")
        info=lambda: pg.evaluate("(()=>{const g=e=>document.querySelector(e).getBoundingClientRect();return {foot:Math.round(innerHeight-g('.ft').bottom),photo:Math.round(g('.sh').top-g('.ph').top),stop:Math.round(g('.rail').width/document.querySelectorAll('.rail>.lb span').length)+'x'+Math.round(g('.rail').height),over:[...document.querySelectorAll('.tx small,.tx b,.tx p')].filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.textContent)}})()")
        word=lambda: (pg.evaluate("(()=>{const r=document.querySelector('.rl');return r.dataset.t!='*'?r.dataset.t:[...r.children].sort((a,b)=>b.style.opacity-a.style.opacity)[0].textContent})()"))+' | '+pg.locator('[data-n]').inner_text()
        def drag(sel,fx,dx,steps=14):
            r=pg.evaluate("s=>{const r=document.querySelector(s).getBoundingClientRect();return [r.left,r.top,r.width,r.height]}",sel); x=r[0]+r[2]*fx; y=r[1]+r[3]*.55
            pg.mouse.move(x,y); pg.mouse.down(); at0=pg.evaluate("document.querySelector('.hn').getBoundingClientRect().left")
            pg.wait_for_timeout(60); jump=abs(pg.evaluate("document.querySelector('.hn').getBoundingClientRect().left")-at0)
            for i in range(steps): pg.mouse.move(x+dx*(i+1)/steps,y); pg.wait_for_timeout(16)
            pg.wait_for_timeout(140); pg.mouse.move(x+dx,y+1); pg.mouse.up(); return round(jump,1)
        def press(fx):
            r=pg.evaluate("(()=>{const r=document.querySelector('.rail').getBoundingClientRect();return [r.left,r.top,r.width,r.height]})()"); pg.mouse.click(r[0]+r[2]*fx,r[1]+r[3]/2)
        tab=lambda i:(pg.locator(f'[data-j="{i}"]').click(),pg.wait_for_timeout(380))
        tab(0); shot(); a=rects(); print(W,H,info(),word()); press(.7); shot(); print('  press Lush:',word()); j=drag('.rail',.1,75); print('  drag from far left, jump',j,':',word()); drag('.ph',.6,-240); shot(); print('  photo drag:',word(),'still' if a==rects() else 'MOVED')
        tab(1); shot(); print(info(),word()); press(.2); press(.5); shot(); print('  press two:',word(),pg.locator('.pk.mk').count()); press(.5); pg.wait_for_timeout(100); print('  press again:',pg.locator('.pk.mk').count())
        tab(2); shot(); print(info(),word()); pg.evaluate("say('twelve')"); shot(); print('  ',word()); pg.evaluate("say('thirteen, eleven')"); shot(); print('  ',word(),pg.locator('.tx p').inner_text())
        tab(3); shot(); print(info(),word()); press(.5); shot(); print('  ',word()); press(.85); shot(); print('  ',word()); b4=word(); pg.mouse.click(60,300); pg.wait_for_timeout(200); print('  tap on photo changes nothing:',b4==word())
        tab(4); shot(); print(info(),word()); press(.5); shot(); print('  ',word())
        ims=[Image.open(f's{W}{H}-{i}.png').resize((W,H)) for i in range(n[0])]; half=(len(ims)+1)//2; c=Image.new('RGB',((W+12)*half,(H+12)*2),'#777')
        for i,m in enumerate(ims): c.paste(m,((i%half)*(W+12),(i//half)*(H+12)))
        c.save(f'sheet{W}{H}.png')
        if W==390 and H==844:
            for x in ['twelve','Twelve eleven thirteen','121311','12 mm','ate','twelve and a half','plant two eleven','hello','12:13','nine point five','forty']: print('   heard',x,pg.evaluate('t=>sizes(t)',x))
print('errors',errs)
