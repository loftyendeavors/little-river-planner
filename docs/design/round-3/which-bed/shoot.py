"""python3 shoot.py start | new | <sketch.js>: element shots at device scale 2.
start: the round 17 drawing's second phone (bed 8, south end) as start-phone.png, without its note marks. new: page.js + page.css as laptop.png (1707 x 842) and phone.png (390 x 844). A sketch goes to /tmp/which-bed/.
The ground, plot, beds, header and keys are the Map's own: ../../map-look/round-4/map/src and app/style.css, read, never changed. Run through: flock /tmp/chrome.lock"""
import sys,re,os,asyncio,json,base64
from playwright.async_api import async_playwright
from PIL import Image
D=os.path.dirname(os.path.abspath(__file__));H=os.path.abspath(D+'/../..');R=os.path.abspath(H+'/../..');M=H+'/map-look/round-4/map/';P=H+'/parts/';W=sys.argv[1];r=lambda f:open(f,encoding='utf8').read()
os.makedirs('/tmp/which-bed',exist_ok=True)
face='@font-face{font-family:IS;src:url(file://'+R+'/fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}'
if W=='start':
    S=H+'/proposals/walk-slide/round-17-bed-finder/';src=r(S+'bed.js').split('const old=')[0]
    use='\n'.join(r(S+u) for u in re.findall(r'^//use (\S+)',src,re.M))
    html=f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{S}"><style>{face}{r(P+"parts.css")}{r(S+"bed.css")}body{{margin:0}}</style><body><script>const PARTS="file://{P}";{r(P+"icons.js")}\n{r(P+"parts.js")}\n{{{use}\n{src}\ndocument.body.innerHTML=P2;window.ok=1}}</script>';out=[('.ph',D+'/start-phone.png')]
else:
    js=D+'/page.js' if W=='new' else W;O=D if W=='new' else '/tmp/which-bed'
    money=re.search(r'const REV=\{.*?\},USE=\{.*?\};',r(H+'/library/rating-board-4/round-2/money.js'),re.S).group(0)
    draw='\n'.join([r(M+'src/'+f) for f in ('look.js','farm.js','rows.js')]+[money]+[r(M+'src/'+f) for f in ('data2.js','ask.js','gardens.js','land.js')])
    icons=re.search(r'const IC2=.*?(?=\nconst pic=)',r(M+'app/ui.js'),re.S).group(0)
    b64=lambda f:'data:image/webp;base64,'+base64.b64encode(open(f,'rb').read()).decode()
    K=H+'/all-together/kit/ph/';ph={f[:-5]:b64(K+f) for f in os.listdir(K) if f.endswith('.webp')};ph['thrips']=b64(H+'/library/rating-board-2/pictures/thrips.webp')
    html=f'<!DOCTYPE html><meta charset="utf-8"><style>{face}{r(M+"app/style.css")}{r(D+"/page.css")}</style><body><script>{draw}\n{icons}\nconst PHO={json.dumps(ph)},IMG={{}};\n{r(js)}\n(async()=>{{await Promise.all([400,500,600,640,660,680].map(w=>document.fonts.load(w+" 16px IS")));await Promise.all(Object.entries(PHO).map(([k,s])=>new Promise(d=>{{const i=new Image;i.onload=()=>{{IMG[k]=i;d()}};i.src=s}})));LOOK.setPhoto(k=>IMG[k]);LOOK.tw.clear();page();window.ok=1}})()</script>'
    out=[('.lp',O+'/laptop.png'),('.fo',O+'/phone.png')]
CHECK='''()=>{const o=[];document.querySelectorAll('.lp,.fo').forEach(p=>{const P=p.getBoundingClientRect(),id=p.className;p.querySelectorAll('*').forEach(e=>{const q=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,34);if(id=='fo'&&e.matches('.k')&&(q.height<47.5||q.width<47.5))o.push('small key '+t+' '+q.width+'x'+q.height);if(!t||e.children.length||!q.width)return;if(parseFloat(getComputedStyle(e).fontSize)<13)o.push(id+' under 13: '+t);if(q.right>P.right-6||q.left<P.left+6||q.bottom>P.bottom-6)o.push(id+' off the edge: '+t);if(!e.closest('svg')&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(id+' cut: '+t)})});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1800,'height':1800},device_scale_factor=2);t=f'/tmp/which-bed/{os.getpid()}.html';open(t,'w',encoding='utf8').write(html)
    g.on('pageerror',lambda e:print('ERROR',e));g.on('console',lambda e:print('log',e.text));await g.goto('file://'+t);await g.wait_for_function('window.ok',timeout=30000);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(500)
    for l in await g.evaluate(CHECK):print(l)
    for c,f in out:await g.locator(c).first.screenshot(path=f,omit_background=True);print(f,Image.open(f).size)
    await b.close();os.remove(t)
asyncio.run(m())
