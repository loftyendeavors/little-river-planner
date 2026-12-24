"""Draws a board from the parts: python3 draw.py <folder>/<name>.js [scale]   -> <name>.png and <name>.webp beside it.
<name>.css beside it, if there is one, is for placing only. REFUSES to finish when a page sets its own letter size, corner or color, or cuts a word.
--page <css selector> <n> <out.png> saves one page alone at its true size. Run through: flock /tmp/chrome.lock"""
import sys,os,re,asyncio
from playwright.async_api import async_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));a=sys.argv[1:];one=None
if '--page' in a:i=a.index('--page');one=a[i+1:i+4];del a[i:i+4]
F=os.path.abspath(a[0]);D,N=os.path.split(F[:-3]);Z=float(a[1]) if len(a)>1 else 1
r=lambda f:open(f,encoding='utf8').read();own=r(F[:-3]+'.css') if os.path.exists(F[:-3]+'.css') else '';src=r(F);bad=[];use='\n'.join(r(os.path.join(D,m)) for m in re.findall(r'^//use (\S+)',src,re.M))  # //use ../../x/data.js puts a figures file before the page
SZ={'13','15','16','20','30','48','64'};RA={'4','6','8','12','18','99','44'}
for w,t in(('css',own),('js',src)):
    for m in re.finditer(r'font(?:-size)?:\s*(?:\d{3}\s+)?(\d+)px',t):
        if m[1] not in SZ:bad.append(f'{w}: a letter size of its own, {m[1]} px')
    for m in re.finditer(r'border-radius:\s*(\d+)px',t):
        if m[1] not in RA:bad.append(f'{w}: a corner of its own, {m[1]} px')
    for c in sorted(set(x.lower() for x in re.findall(r'#[0-9a-fA-F]{6}\b',t))-{'#ffffff'}):
        if c not in (r(H+'/parts.css')+r(H+'/parts.js')).lower():bad.append(f'{w}: a color of its own, {c}')
html=f'''<!DOCTYPE html><meta charset="utf-8"><base href="file://{D}/"><style>@font-face{{font-family:IS;src:url(file://{H}/../../../fonts/instrument-sans-latin-standard-normal.woff2);font-weight:400 700}}{r(H+"/parts.css")}{own}</style><body><script>const PARTS="file://{H}/";{r(H+"/icons.js")}\n{r(H+"/parts.js")}\n{{{use}\n{src}}}</script>'''
CHECK='''()=>{const o=[];document.querySelectorAll('.lap,.ph').forEach((p,n)=>{const P=p.getBoundingClientRect(),z=P.width/p.offsetWidth,id=(p.matches('.ph')?'phone ':'laptop ')+(n+1),bot=p.querySelector('.nav')?.getBoundingClientRect().top??P.bottom;p.querySelectorAll('*').forEach(e=>{const t=(e.textContent||'').trim().slice(0,36);if(!t||e.children.length)return;const r=e.getBoundingClientRect(),v=e.closest('svg'),fs=parseFloat(getComputedStyle(e).fontSize);if(!r.width)return;if(fs<13)o.push(id+' under 13 px: '+t);if(r.right>P.right-3*z||r.left<P.left+2)o.push(id+' runs off the side: '+t);if(!e.closest('.nav')&&r.bottom>bot+1&&!p.querySelector('[data-runs]'))o.push(id+' runs under the edge: '+t);if(!v&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(id+' cut: '+t);const w=e.closest('.cd');if(w){const W=w.getBoundingClientRect();if(r.right>W.right-7*z||(r.bottom>W.bottom-4*z&&!w.matches('[data-runs]')&&!w.closest('[data-runs]')))o.push(id+' out of its card: '+t)}});
p.querySelectorAll('.k').forEach(e=>{if(e.offsetHeight<48)o.push(id+' a key under 48: '+e.textContent)});p.querySelectorAll('.cd').forEach(e=>{if(e.querySelectorAll('.k.go').length>1)o.push(id+' two solid green keys in one card: '+e.textContent.trim().slice(0,30))});
const g=p.querySelector('.pg');if(g){const c=[...g.children].map(x=>x.getBoundingClientRect()),G=g.getBoundingClientRect(),A=c.reduce((s,r)=>s+(r.width+12*z)*(r.height+12*z),0)/((G.width+12*z)*(G.height+12*z));if(A<.97&&!p.querySelector('[data-runs]'))o.push(id+' has a hole: the cards fill '+Math.round(A*100)+'%')}});
document.querySelectorAll('img,image').forEach(i=>{if(i.tagName=='IMG'&&!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2400,'height':1200},device_scale_factor=Z);t=f'{D}/.{N}.html';open(t,'w',encoding='utf8').write(html)
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:bad.append('ERROR '+str(e)))
    await g.goto('file://'+t);await g.evaluate('document.fonts.ready');await g.wait_for_timeout(500);bad.extend(await g.evaluate(CHECK))
    if one:await g.locator(one[0]).nth(int(one[1])).screenshot(path=one[2])
    elif await g.locator('.sheet').count():await g.locator('.sheet').screenshot(path=f'{D}/{N}.png')
    await b.close();os.remove(t)
asyncio.run(m())
if not one and os.path.exists(f'{D}/{N}.png'):
    i=Image.open(f'{D}/{N}.png').convert('RGB');i.save(f'{D}/{N}.webp',quality=88,method=6);print(N,i.size,os.path.getsize(f'{D}/{N}.png')//1024,'KB')
print('\n'.join(['TO MEND']+bad[:80]) if bad else 'clean');sys.exit(1 if bad else 0)
