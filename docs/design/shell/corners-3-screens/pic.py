"""python3 pic.py shots [today harvest houses] | board: draws every page alone at its true size into shots/, then the board from them.
The pages come from ../../today-widgets/round-4, ../../chef-and-orders/round-3-harvest and ../../growing/round-3, which must stay. Run it through: flock /tmp/chrome.lock"""
import sys,re,os,importlib.util
from playwright.sync_api import sync_playwright
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));D=os.path.abspath(H+'/../..')
r=lambda f:open(f,encoding='utf8').read()
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r(D+'/library/rating-board-1/UI-rating-board-1.html')).group(0)
SH='.shot{font:400 15px/20px "IS",sans-serif;color:var(--ink);font-variant-numeric:tabular-nums;-webkit-font-smoothing:antialiased}'
own=lambda n:r(f'{H}/{n}')
def today():
  s=importlib.util.spec_from_file_location('p1',D+'/today-widgets/round-1/pic.py');p=importlib.util.module_from_spec(s);s.loader.exec_module(p)
  t=D+'/today-widgets/round-4/';b=r(t+'board.js');b=b[:b.index("document.body.innerHTML=")].replace('const W=400','const W=WH')
  w=r(t+'widgets.js');k=w.index('const wdays=');e=w.index('const bench=');w=w[:k]+w[k:e].replace('H=92','H=92').replace('(373-7*w)/6','(WW-7*w)/6').replace('0 0 373','0 0 ${WW}').replace('width="373"','width="${WW}"').replace('H373','H${WW}')+w[e:]
  w=w.replace('mx=Math.max(...m),W=373','mx=Math.max(...m),W=WW')
  return D+'/today-widgets/round-1/',p.css()+r(t+'today.css')+SH+own('today.css'),p.js([])+'\n{let WW=373,WH=400;'+w+b+own('bar.js')+own('today.js')+'}'
def harvest():
  R=D+'/chef-and-orders/round-2/';T=D+'/chef-and-orders/round-3-harvest/'
  return T,'\n'.join(r(R+f) for f in['base.css','sys.css','grow.css','r2.css'])+r(T+'look.css')+SH+own('harvest.css'),'\n'.join(r(R+f) for f in['kit0.js','kit.js','parts.js'])+'\n(()=>{'+r(R+'r2.js')+'\nWORDS.length=0;WORDS.push("Today","Plan","Nursery","Houses & Fields","Harvest","Crops");'+r(T+'gardens.js')+r(T+'page.js')+own('bar.js')+own('harvest.js')+'})()'
def houses():
  G=D+'/growing/';o=G+'round-1/';d14=r(D+'/water-and-steering/source/dosa/d14.svgpart').replace('`',"'")
  cut=lambda n:(lambda s:s[:s.index('put(`')])(r(G+f'round-3/{n}.js'))
  base='\n'.join([r(G+'round-2/r2.js'),r(G+'round-3/equipment.js'),r(G+'round-3/common.js')])
  scope=re.sub(r'(^|\})([^{}]+)\{',lambda m:m.group(1)+','.join('.fd '+x.strip() for x in m.group(2).split(','))+'{',re.sub(r'/\*.*?\*/','',r(G+'round-3/feed.css')).replace('\n',''))
  return o,'\n'.join(r(f) for f in[o+'base.css',o+'sys.css',o+'grow.css',G+'round-2/r2.css',G+'round-3/look.css',G+'round-3/clocks.css'])+scope+SH+own('houses.css'),f'const D14=`{d14}`;'+'\n'.join(r(o+f) for f in['kit0.js','kit.js','real.js','parts.js'])+'\n(()=>{'+base+'\nconst FB=(()=>{'+cut('feed')+'\nreturn{body:`<div class="fd">${LF.slice(LF.indexOf(\'<div class="pg3">\')+17).replace(/<\\/div><\\/div>$/,"")}</div>`}})();\n'+cut('clocks')+own('bar.js')+own('houses.js')+'})()'
CHECK='''()=>{const o=[];document.querySelectorAll('.shot').forEach(s=>{const p=s.querySelector('.lap,.fr,.fr3,.ph0'),P=p.getBoundingClientRect(),id=s.id;const g=p.querySelector('.bx .g1');if(g)o.push(id+' bar free '+Math.round(g.getBoundingClientRect().width));
 p.querySelectorAll('*').forEach(e=>{const r=e.getBoundingClientRect(),t=(e.textContent||'').trim().slice(0,34);if(!r.width||!t||e.children.length||e.closest('svg'))return;const fs=parseFloat(getComputedStyle(e).fontSize);if(r.right>P.right-6||r.left<P.left+2)o.push(id+' side: '+t);if(fs<13)o.push(id+' small: '+t);if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!='inline')o.push(id+' cut: '+t);const w=e.closest('.wd,.cd,.sk,.cr,.kc,.zr');if(w){const W=w.getBoundingClientRect();if(r.right>W.right+1||(r.bottom>W.bottom+1))o.push(id+' out: '+t)}});
 p.querySelectorAll('.wd').forEach(w=>{if(w.scrollHeight>w.clientHeight+1)o.push(id+' tall '+w.dataset.id+' '+(w.scrollHeight-w.clientHeight))});
 const f=p.querySelector('.gr4,.ls,.wk');if(f){const F=f.getBoundingClientRect();o.push(id+' first at '+Math.round(F.left-P.left)+','+Math.round(F.top-P.top)+' ends '+Math.round(F.bottom-P.top))}});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)].slice(0,60)}'''
def go(base,css,js,want,sc,vw=3600):
  with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files']);g=b.new_page(viewport={'width':vw,'height':1400},device_scale_factor=sc)
    g.on('pageerror',lambda e:print('ERROR',e));f=H+'/f.html';open(f,'w',encoding='utf8').write(f'<!DOCTYPE html><meta charset="utf-8"><base href="file://{base}"><style>{face}{css}</style><body><script>{{{js}}}</script>')
    g.goto('file://'+f);g.wait_for_timeout(900)
    if want:
      for l in g.evaluate(CHECK):print(l)
      for s in g.query_selector_all('.shot'):
        i=s.get_attribute('id');s.query_selector('.lap,.fr,.fr3,.ph0').screenshot(path=f'{H}/shots/{i}.png',omit_background=True)
    else:g.locator('.sheet').screenshot(path=H+'/screens.png')
    b.close();os.remove(f)
if sys.argv[1]=='shots':
  for n in sys.argv[2:] or['today','harvest','houses']:
    go(*globals()[n](),1,1)
  for f in os.listdir(H+'/shots'):
    if f.endswith('.png') and 'phone' not in f:Image.open(f'{H}/shots/{f}').convert('RGB').save(f'{H}/shots/{f[:-4]}.webp',quality=92,method=6);os.remove(f'{H}/shots/{f}')
else:
  i=Image.open(D+'/shell/corners-1/corners-4-screens.png').convert('RGB');i.crop((40,280,2540,1975)).save(H+'/before.png')
  go(H+'/',own('board.css'),own('board.js'),0,1,2400)
  i=Image.open(H+'/screens.png').convert('RGB');i.save(H+'/screens.webp',quality=88,method=6)
  if os.path.getsize(H+'/screens.png')>3e6:i.quantize(256,method=Image.Quantize.MAXCOVERAGE,kmeans=1,dither=Image.Dither.FLOYDSTEINBERG).save(H+'/screens.png',optimize=True)
  os.remove(H+'/before.png');print(i.size,os.path.getsize(H+'/screens.png')//1024,'KB')
