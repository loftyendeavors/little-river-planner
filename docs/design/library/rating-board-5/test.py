import os
os.makedirs("/tmp/look",exist_ok=True)
from playwright.sync_api import sync_playwright
STUB='''window.__db={};window.claude={use:async n=>n=='db'?{collection:c=>({doc:id=>({set:async v=>{window.__db[id]=v}}),onSnapshot:f=>{const docs=Object.entries(JSON.parse(sessionStorage.x||'{}')).map(([id,v])=>({id,data:()=>v}));setTimeout(()=>f({docs,metadata:{fromCache:false}}),50)}})}:null}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    for w,h,n in [(390,844,'ph'),(1707,842,'lap')]:
        c=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2 if w<500 else 1);pg=c.new_page();er=[]
        pg.on('pageerror',lambda e:er.append(str(e)));pg.on('console',lambda m:er.append(m.text) if m.type=='error' else None)
        pg.add_init_script(STUB);pg.goto('file://'+os.path.abspath('site/index.html'));pg.wait_for_timeout(700)
        pg.screenshot(path=f'/tmp/look/{n}1.png')
        a=pg.locator('article').first;a.locator('[data-k="4"]').click();a.locator('.n').click();a.locator('textarea').fill('test <b>');pg.wait_for_timeout(900)
        print(n,'saved',pg.evaluate('JSON.stringify(__db)'),'wide',pg.evaluate('document.documentElement.scrollWidth'),pg.locator('#state').inner_text().replace('\n',' / '))
        pg.locator('article').nth(1).scroll_into_view_if_needed();pg.wait_for_timeout(200);pg.screenshot(path=f'/tmp/look/{n}2.png')
        a.locator('.pic').click();pg.wait_for_timeout(300);pg.screenshot(path=f'/tmp/look/{n}3.png');pg.locator('#bigx').click()
        for i in range(8): pg.locator('#next').click();pg.wait_for_timeout(120)
        pg.wait_for_timeout(300);pg.screenshot(path=f'/tmp/look/{n}4.png')
        bad=pg.evaluate("[...document.images].filter(i=>i.complete&&!i.naturalWidth&&i.src).map(i=>i.src)");print('bad pics',bad,'errors',er)
        pg.reload();pg.wait_for_timeout(500);print('after reopen',pg.locator('#state').inner_text().replace('\n',' / '),pg.locator('nav .on').inner_text())
        small=pg.evaluate("[...document.querySelectorAll('button')].filter(b=>b.offsetParent&&b.offsetHeight<44).map(b=>b.textContent)");print('small keys',small)
    b.close()
