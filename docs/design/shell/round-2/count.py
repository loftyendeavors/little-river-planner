"""python3 count.py: counts the words and keys of today's saving, sign-in and settings, in the running planner (made-up farm in
/tmp/lrf-work/app), and pictures the phone's first screen. The connected Cloud sync window is staged from the planner's own states."""
import asyncio,os,functools,threading,http.server,json
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__))
class Q(http.server.SimpleHTTPRequestHandler):
  def log_message(self,*a):pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',8792),functools.partial(Q,directory='/tmp/lrf-work/app'));threading.Thread(target=srv.serve_forever,daemon=True).start()
C="""s=>{const e=document.querySelector(s);if(!e)return null;const t=e.innerText;return[t.split(/\\s+/).filter(w=>/[A-Za-z0-9]/.test(w)).length,[...e.querySelectorAll('button,input:not([type=file])')].filter(b=>b.offsetWidth).length]}"""
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=await b.new_page(viewport={'width':1707,'height':842})
    await g.goto('http://127.0.0.1:8792/index.html');await g.wait_for_function('window.LRFApp&&LRFApp.state.ready');await g.wait_for_timeout(2000);R={}
    await g.click('#dataBtn');await g.wait_for_timeout(300);R['menu']=await g.evaluate(C,'#dataMenu');await g.keyboard.press('Escape')
    async def dlg(n,j,s):
      await g.evaluate(j);await g.wait_for_timeout(500);R[n]=await g.evaluate(C,s);await g.keyboard.press('Escape');await g.wait_for_timeout(200)
    await dlg('cloud set-up','LRFBackupUI.openSync()','#syncDlg');await dlg('snapshots','LRFBackupUI.openSnaps()','#snapDlg');await dlg('features','LRFFeaturesView.open()','#featuresDlg')
    await g.evaluate("LRFApp.syncInfo=()=>({supported:true,configured:true,join:true,canJoin:true,url:'https://example.invalid',status:'in-step',savedAt:new Date().toISOString(),cloud:{meta:{savedAt:new Date().toISOString(),label:'Desktop',plantings:601}},label:'Laptop'})")
    await dlg('cloud, connected','LRFBackupUI.openSync()','#syncDlg');print(json.dumps(R),'sum',[sum(v[i] for v in R.values()) for i in(0,1)])
    c=await b.new_context(viewport={'width':390,'height':798},device_scale_factor=2,is_mobile=True,has_touch=True);g=await c.new_page();await g.goto('http://127.0.0.1:8792/index.html');await g.wait_for_timeout(3000)
    await g.evaluate("LRFBackupUI.openSync()");await g.wait_for_timeout(600);await g.screenshot(path=H+'/before/p.png');Image.open(H+'/before/p.png').convert('RGB').save(H+'/before/phone-signin.webp',quality=90);os.remove(H+'/before/p.png');await b.close()
asyncio.run(m())
