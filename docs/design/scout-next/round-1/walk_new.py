from playwright.sync_api import sync_playwright
import sys
W,H,T=(390,844,'ph') if len(sys.argv)>1 else (1440,900,'pc')
D='/home/claude/work/shots/'
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=br.new_context(viewport={"width":W,"height":H},locale="en-US",timezone_id="America/New_York",has_touch=T=='ph',device_scale_factor=2 if T=='ph' else 1); p=ctx.new_page(); er=[]; p.on("pageerror",lambda e:er.append(str(e)[:300]))
    p.goto('file:///tmp/sn/new.html'); p.wait_for_selector('.sn:not([hidden])',timeout=20000); p.wait_for_timeout(500)
    def s(n): p.wait_for_timeout(500); p.screenshot(path=f'{D}{T}-{n}.png'); print(n,p.evaluate("()=>document.querySelector('.sn').innerText.replace(/\\n+/g,' | ').slice(0,330)"),er)
    def b(t):
        try: p.locator('.sn button',has_text=t).first.click(timeout=4000)
        except Exception as e: print('NOCLICK',t); p.screenshot(path=D+T+'-fail.png'); print(p.evaluate("()=>document.querySelector('.sn').innerText.slice(0,400)"),er); raise SystemExit
    s('n1'); p.fill('.sn-in >> nth=0','Hollow Oak Farm'); p.fill('.sn-in >> nth=1','2027-05-12'); p.fill('.sn-in >> nth=2','2027-10-04'); p.locator('.sn-in >> nth=2').blur(); s('n2'); b('Next'); s('n3'); b('Field'); p.wait_for_timeout(2500); s('n4')
    b('Keep'); p.wait_for_timeout(700); s('n5'); b('Add another'); b('Unheated'); p.wait_for_timeout(2000); s('n6'); b('Keep'); p.wait_for_timeout(700); b('Choose crops')
    p.wait_for_timeout(300); print(er)
    p.set_default_timeout(4000)
    for c in ('Tomato','Lettuce','Carrot','Kale','Basil'): p.locator('.sn-crop',has_text=c).first.click()
    s('n7'); b('Draw me'); p.wait_for_timeout(500); s('n8'); b('Plant '); p.wait_for_timeout(900); s('n9'); b('Look around'); p.wait_for_timeout(500); s('n10'); p.click('#pmark'); s('n11')
    print(p.evaluate("()=>JSON.stringify(LRFApp.state.plan.plantings.slice(0,14).map(x=>{const c=LRFApp.state.engine.calc(x);return [c.c.name,LRFApp.bedLabel(c.b),String(c.field).slice(4,10),c.plants]}))"))
