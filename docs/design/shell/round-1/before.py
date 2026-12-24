"""python3 before.py: pictures the shell as it runs today (the made-up farm in /tmp/lrf-work/app) into before/. States that need a
second device are staged by answering App.syncInfo() with the planner's own shapes; the words and the look are the app's."""
import asyncio,os,functools,threading,http.server
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));O=os.path.join(H,'before')
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8791),functools.partial(Q,directory='/tmp/lrf-work/app'));threading.Thread(target=srv.serve_forever,daemon=True).start()
U='http://127.0.0.1:8791/index.html'
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    c=await b.new_context(viewport={'width':1707,'height':842},device_scale_factor=1.5);g=await c.new_page()
    g.on('pageerror',lambda e:print('ERR',str(e)[:200]))
    s=lambda n,**k:g.screenshot(path=f'{O}/{n}.png',**k)
    await g.goto(U);await g.wait_for_function('window.LRFApp&&LRFApp.state.ready');await g.wait_for_timeout(2500)
    print(await g.evaluate("()=>[...document.querySelectorAll('header.top button')].map(b=>(b.hidden?'(hidden) ':'')+(b.id||b.dataset.viewBtn)+': '+b.textContent.trim().slice(0,30)+' | '+b.title.slice(0,90)+' | '+Math.round(b.getBoundingClientRect().width)+'x'+Math.round(b.getBoundingClientRect().height)).join('\\n')"))
    await s('map')
    await g.click('#dataBtn');await g.wait_for_timeout(300);print(await g.inner_text('#dataMenu'));await s('menu');await g.keyboard.press('Escape')
    if await g.is_visible('#settleBadge'):
      await g.click('#settleBadge');await g.wait_for_timeout(400);print(await g.inner_text('#looseList'));await s('loose');await g.keyboard.press('Escape')
    await g.keyboard.press('Control+k');await g.wait_for_timeout(500);await s('find0');await g.keyboard.type('tomato');await g.wait_for_timeout(500);await s('find');await g.keyboard.press('Escape');await g.keyboard.press('Escape')
    for n,j in [('snaps','LRFBackupUI.openSnaps()'),('sync','LRFBackupUI.openSync()'),('features','LRFFeaturesView.open()'),('changes','LRFChanges.open()')]:
      await g.evaluate(j);await g.wait_for_timeout(700);await s(n);await g.keyboard.press('Escape');await g.wait_for_timeout(200)
    await g.click('#mapHelp');await g.wait_for_timeout(400);await s('help');print(await g.evaluate("()=>{const r=document.querySelector('.hint').getBoundingClientRect();return [r.x,r.y,r.width,r.height]}"));await g.keyboard.press('Escape')
    print('undo',await g.get_attribute('#undoBtn','title'))
    await g.evaluate("LRFUI.toast('Carrots moved to Front Field North 12.',{label:'Undo',run(){}})");await g.wait_for_timeout(400);await s('toast');await g.wait_for_timeout(200)
    g2=await c.new_page();await g2.goto(U);await g2.wait_for_timeout(3500);await g2.screenshot(path=f'{O}/window2.png');print('w2',await g2.inner_text('#windowStrip'),'|',await g2.inner_text('#saveState'));await g2.close()
    await g.evaluate("""()=>{const cloud={meta:{savedAt:new Date(Date.now()-5400e3).toISOString(),label:'Desktop',plantings:601}};LRFApp.syncInfo=()=>({supported:true,configured:true,url:'https://example.invalid',status:'conflict',cloud,label:'Laptop'});for(const e of['sync'])LRFApp.emit(e)}""");await g.wait_for_timeout(9000);await s('conflict');print(await g.inner_text('#syncStrip'))
    await c.close()
    for w,h,n in [(3440,1310,'wide'),(1280,720,'small')]:
      c=await b.new_context(viewport={'width':w,'height':h},device_scale_factor=1);g=await c.new_page();await g.goto(U);await g.wait_for_timeout(4000);await g.screenshot(path=f'{O}/{n}.png');await c.close()
    c=await b.new_context(viewport={'width':390,'height':844},device_scale_factor=2,is_mobile=True,has_touch=True);g=await c.new_page();await g.goto(U);await g.wait_for_timeout(3500);await g.screenshot(path=f'{O}/phone.png')
    await g.click('#dataBtn');await g.wait_for_timeout(400);await g.screenshot(path=f'{O}/phone-menu.png');await c.close();await b.close()
asyncio.run(m())
from PIL import Image
import glob
for f in glob.glob(O+'/*.png'):Image.open(f).convert('RGB').save(f[:-3]+'webp',quality=88,method=6);os.remove(f)
# the phone's More of round 6, from its own page, at the size of a phone less its clock
async def r6():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);c=await b.new_context(viewport={'width':390,'height':798},device_scale_factor=1.5,has_touch=True,is_mobile=True);g=await c.new_page()
    await g.goto('file:///home/claude/a-phone/docs/design/phone-layout/round-6/Phone-layout-round-6.html');await g.wait_for_timeout(1500);await g.evaluate("go({tab:'more'})");await g.wait_for_timeout(900)
    await g.screenshot(path=O+'/m.png');Image.open(O+'/m.png').convert('RGB').save(O+'/phone-more-round-6.webp',quality=90);os.remove(O+'/m.png');await b.close()
if os.path.exists('/home/claude/a-phone'):asyncio.run(r6())
