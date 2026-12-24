"""python3 pic.py forecast|crops [-s]: draws a board as PNG and WebP, and names what is cut, spills, overlaps or is under 13 px. -s also saves each laptop page and phone alone in /tmp.
python3 pic.py before: takes the round 1 pages at true size for the Before pictures."""
import sys,re,os,asyncio
from playwright.async_api import async_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));n=sys.argv[1];R='../round-1/'
r=lambda f:open(f,encoding='utf8').read() if os.path.exists(f) else ''
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
kit='\n'.join(r(R+x) for x in('data.js','kit0.js','kit.js','parts.js','parts2.js'))
def page(css,js):
  return f'<!DOCTYPE html><meta charset="utf-8"><base href="{R}"><style>{face}\n'+'\n'.join(r(R+x) for x in('base.css','sys.css','grow.css','fc.css'))+css+'</style><body><script>{'+kit+'\n(()=>{'+js+'\n})()}</script>'
CHECK='''()=>{const o=[],sz={};document.querySelectorAll('.fr,.ph0,.pop,.cd9').forEach((p,n)=>{if(p.closest('.half'))return;const P=p.getBoundingClientRect();p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,34);if(!r.width||!t||![...e.childNodes].some(c=>c.nodeType==3&&c.data.trim())||e.closest('svg'))return;const cs=getComputedStyle(e),fs=parseFloat(cs.fontSize);(sz[fs]=sz[fs]||new Set).add(t);if(r.top>P.bottom)return;if(r.right>P.right-6||r.left<P.left+2)o.push(n+' side: '+t);if(r.bottom>P.bottom+1&&!e.closest('.cut'))o.push(n+' below: '+t);if(e.scrollWidth>e.clientWidth+1&&cs.display!='inline')o.push(n+' wide: '+t);if(fs<13)o.push(n+' small: '+t)});
p.querySelectorAll('.G,.kv,.lr').forEach(g=>{const c=[...g.children].filter(e=>e.textContent.trim());for(let i=1;i<c.length;i++){const a=document.createRange();a.selectNodeContents(c[i-1]);const b=document.createRange();b.selectNodeContents(c[i]);const x=a.getBoundingClientRect(),y=b.getBoundingClientRect();if(x.right>y.left+1&&Math.abs(x.top-y.top)<12&&x.width&&y.width)o.push(n+' overlap: '+c[i-1].textContent.trim().slice(0,20)+' / '+c[i].textContent.trim().slice(0,20))}});
if(p.matches('.ph0')){const lim=(p.querySelector('.pk')||p.querySelector('.nbar')).getBoundingClientRect().top;p.querySelectorAll('.pc').forEach(c=>{if(c.closest('.cut')||c.matches('.cut'))return;const r=c.getBoundingClientRect();if(r.bottom>lim-4)o.push('phone '+n+' runs under by '+Math.round(r.bottom-lim))});p.querySelectorAll('.k,.SG i,.phd>i,.pil,.pil u,.xk9').forEach(e=>{const r=e.getBoundingClientRect();if(r.width&&(r.height<47.5||r.width<43.5))o.push('phone press '+Math.round(r.width)+'x'+Math.round(r.height)+' '+e.textContent.trim().slice(0,20))})}});
document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});o.push('sizes '+Object.keys(sz).map(k=>k+':'+sz[k].size+(sz[k].size<4?' ('+[...sz[k]].join('/')+')':'')).join('  '));return[...new Set(o)].slice(0,70)}'''
async def m():
  async with async_playwright() as p:
    b=await p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=await b.new_page(viewport={'width':2500,'height':1200})
    g.on('console',lambda c:print('log',c.text));g.on('pageerror',lambda e:print('ERROR',e))
    async def go(h):
      open('f.html','w',encoding='utf8').write(h);await g.goto('file://'+os.path.abspath('f.html'));await g.wait_for_timeout(700)
    if n=='before':
      for f,css,L in(('1-picked','',['picked']),('2-buyers','',['asked']),('3-figures',r(R+'3-figures.css'),['crop','prices'])):
        await go(page(css,r(R+f+'.js')))
        for i,k in enumerate(L):
          await g.locator('.fr').nth(i).screenshot(path='/tmp/b.png');Image.open('/tmp/b.png').convert('RGB').save(f'before-{k}.webp',quality=84,method=6)
    else:
      await go(page(r('look.css'),r('kit.js')+r(n+'.js')))
      for l in await g.evaluate(CHECK):print(l)
      await g.locator('.sheet').screenshot(path=n+'.png')
      if '-s' in sys.argv:
        for i in range(await g.locator('.full .fr,.full .ph0').count()):await g.locator('.full .fr,.full .ph0').nth(i).screenshot(path=f'/tmp/{n}{i}.png')
    await b.close();os.remove('f.html')
asyncio.run(m())
if n!='before':
  i=Image.open(n+'.png').convert('RGB');i.save(n+'.webp',quality=88,method=6);print(i.size,os.path.getsize(n+'.png')//1024,'KB png',os.path.getsize(n+'.webp')//1024,'KB webp')
