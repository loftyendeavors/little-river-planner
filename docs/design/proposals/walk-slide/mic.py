from playwright.sync_api import sync_playwright
from PIL import Image
stub='''window.SpeechRecognition=window.webkitSpeechRecognition=class{start(){window.__r=this;this.live=1}abort(){if(this.live){this.live=0;setTimeout(()=>this.onend&&this.onend(),20)}}};window.talk=(t,fin)=>{const x=[{transcript:t}];x.isFinal=fin;window.__r.onresult({results:[x]})}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome'); c=b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,has_touch=True,is_mobile=True); c.add_init_script(stub); pg=c.new_page(); er=[]; pg.on('pageerror',lambda e:er.append(str(e)))
    pg.goto('file:///home/claude/slide3/Walk - in the house.html'); w=lambda:(pg.evaluate("(()=>{const r=document.querySelector('.rl');return r.dataset.t!='*'?r.dataset.t:[...r.children].sort((a,b)=>b.style.opacity-a.style.opacity)[0].textContent})()"))+' | '+pg.locator('.tx p').inner_text()+' | '+pg.locator('[data-n]').inner_text()
    pg.locator('[data-j="2"]').click(); pg.wait_for_timeout(700); pg.screenshot(path='m0.png'); print(w())
    pg.evaluate("talk('hello there',true)"); pg.wait_for_timeout(200); print(w()); pg.wait_for_timeout(2300); print(w())
    pg.evaluate("talk('fourteen',false)"); pg.wait_for_timeout(1000); print(w()); pg.evaluate("talk('scratch that',true)"); pg.wait_for_timeout(200); print('scratch:',w(),pg.locator('.slots b').all_inner_texts())
    pg.evaluate("talk('fourteen 13 fifteen',true)"); pg.wait_for_timeout(600); pg.screenshot(path='m1.png'); print(w())
    # typed instead
    pg.locator('.slots label').nth(1).click(); pg.keyboard.type('9'); pg.keyboard.press('Enter'); pg.wait_for_timeout(500); print('typed 9:',w(),pg.locator('.slots b').all_inner_texts()); print('errors',er)
