"""python3 pic.py [scale]: draws new.png, and lists words that spill or are too small."""
import sys,os,json,asyncio
from playwright.async_api import async_playwright
H=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,H+'/../round-2');import pic as p2
W={k:os.path.abspath(v) for k,v in p2.where().items()};FACE=p2.FACE;os.chdir(H)
K='/home/claude/shared/kit/farmlook/';r=lambda f:open(f,encoding='utf8').read()
kit='\n'.join(r(K+f) for f in('woods.js','land.js','look.js','farm.js','data2.js','gardens.js'))
CHECK='''()=>{const o=[];document.querySelectorAll('.sheet>.lap,.ph').forEach(p=>{const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{if(![...e.childNodes].some(c=>c.nodeType==3&&c.data.trim())||e.tagName=='STYLE')return;const q=document.createRange();q.selectNodeContents(e);const b=q.getBoundingClientRect(),f=parseFloat(getComputedStyle(e).fontSize)*(e.closest('svg')?e.closest('svg').clientWidth/300:1);if(!b.width)return;if(b.right>P.right-4||b.left<P.left+4)o.push('SIDE '+e.textContent.slice(0,40));if(f<13)o.push('small '+f.toFixed(1)+' '+e.textContent)})});document.querySelectorAll('.jb').forEach((a,i,L)=>{const A=a.getBoundingClientRect();[...L].slice(i+1).forEach(b=>{const B=b.getBoundingClientRect();if(a.parentNode==b.parentNode&&A.right>B.left&&B.right>A.left&&A.bottom>B.top&&B.bottom>A.top)o.push('PILLS MEET '+a.textContent+' / '+b.textContent)})});document.querySelectorAll('.r').forEach(r=>{const a=[...r.children].map(c=>{const q=document.createRange();q.selectNodeContents(c);return q.getBoundingClientRect()});for(let i=1;i<a.length;i++)if(a[i].width&&a[i-1].width&&a[i].left<a[i-1].right+4)o.push('TOUCH '+r.innerText.replace(/\\n/g,' | '))});document.querySelectorAll('img').forEach(i=>i.naturalWidth||o.push('no picture '+i.src));return[...new Set(o)]}'''
async def go(sc):
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':1800,'height':1200},device_scale_factor=sc)
    g.on('pageerror',lambda e:print('ERROR',e))
    open('n-f.html','w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><style>{FACE}{r("new.css")}</style><body><script>const WHERE={json.dumps(W)};</script><script>{kit}</script><script>{{{r("new.js")};window.go=maps}}</script>')
    await g.goto('file://'+H+'/n-f.html')
    if '-names' in sys.argv:print(await g.evaluate("()=>JSON.stringify({n:NAMES.slice(0,40).map(N=>{try{const m=nameOf(N,{S:3,D:188});return[m.t,sheetOf(m.g).map(Math.round)]}catch(e){return[String(N),e.message]}})})"))
    await g.evaluate('()=>go()');await g.wait_for_timeout(700)
    for l in await g.evaluate(CHECK):print(l)
    await g.locator('.sheet').screenshot(path='new.png');await b.close();os.remove('n-f.html')
asyncio.run(go(float(sys.argv[1]) if len(sys.argv)>1 else 1))
