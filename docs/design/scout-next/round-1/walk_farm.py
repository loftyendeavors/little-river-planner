from playwright.sync_api import sync_playwright
import sys
W,H,T=(390,844,'fph') if len(sys.argv)>1 else (1440,900,'fpc')
D='/home/claude/work/shots/'
with sync_playwright() as pw:
    br=pw.chromium.launch(executable_path="/usr/bin/google-chrome",args=["--no-sandbox"])
    ctx=br.new_context(viewport={"width":W,"height":H},locale="en-US",timezone_id="America/New_York",has_touch=T=='fph',device_scale_factor=2 if T=='fph' else 1); p=ctx.new_page(); er=[]; p.on("pageerror",lambda e:er.append(str(e)[:300]))
    p.goto('file:///tmp/sn/farm.html'); p.wait_for_selector('.sn:not([hidden])',timeout=40000); p.wait_for_timeout(1500)
    def s(n): p.wait_for_timeout(700); p.screenshot(path=f'{D}{T}-{n}.png'); print(n,p.evaluate("()=>document.querySelector('.sn').innerText.replace(/\\n+/g,' | ').slice(0,600)"),er)
    key=lambda: p.evaluate("()=>LRFApp.contentKey()")
    def ask(t): p.fill('.sn-ask input',t); p.press('.sn-ask input','Enter')
    k0=key(); s('1')
    ask('which beds are open?'); s('2'); ask('what’s next?'); s('2b')
    pid=p.evaluate("""()=>{const e=LRFApp.state.engine,g=LRFApp.state.plan.gardens.find(g=>g.name==='Front Field South'),b=LRFApp.state.plan.beds.find(b=>b.gardenId===g.id&&b.bed==='4');const x=LRFApp.state.plan.plantings.filter(p=>p.bedId===b.id);LRFApp.select({type:'planting',id:x[0].id});return x.map(p=>[p.id,p.date,e.calc(p).c.name])}"""); print(pid)
    p.wait_for_timeout(1800); s('3')
    p.locator('.sn-pill',has_text='Enough seed').click(); s('4')
    ask('and Front Field South 5?'); s('5')
    p.locator('.sn-pill',has_text='Move to').click(); s('6')
    p.locator('.sn button',has_text='Move it').click(); s('7'); k1=key()
    p.locator('.sn .sn-body button',has_text='Undo').click(); s('8'); k2=key(); print('moved',k1!=k0,'back',k2==k0)
    ask('what is the best way to trellis peas'); s('9')
