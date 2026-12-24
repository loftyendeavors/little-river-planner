"""python3 board.py: after build.py, pictures the three boards. The sheets on them are pictures of print-sheets-sample.pdf itself."""
import base64,glob,os,re,subprocess
from PIL import Image
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read()
K='/home/claude/shared/kit/' if os.path.exists('/home/claude/shared/kit/') else '../../library/rating-board-3/redraw/'
for f in glob.glob('pages/*'):os.remove(f)
def pic(pdf,pre,dpi=170):
    subprocess.run(['pdftoppm','-r',str(dpi),'-gray','-png',pdf,'pages/'+pre],check=True)
    for f in glob.glob(f'pages/{pre}-*.png'):
        Image.open(f).save('pages/'+pre+re.search(r'-0*(\d+)\.png',f).group(1)+'.webp',quality=82);os.remove(f)
pic('print-sheets-sample.pdf','p')
subprocess.run(['python3','build.py',"sowFull(H,A,{towers:1,live:1});field(H,M,{towers:1,crates:1});pack(H,A,O,{orders:1,crates:1});week(H,A,{towers:1,live:1})",'pages/off.pdf'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);pic('pages/off.pdf','o',110);os.remove('pages/off.pdf')
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
css=face+r(K+'base.css')+r(K+'sys.css')+r('board.css');js='const CREST=`'+r('crest.svg')+'`;'+r(K+'kit0.js').split('const pic=')[0]+r('board.js')
CHECK='''()=>{const o=[];document.querySelectorAll('.scr *,.phn *,.sheet *').forEach(e=>{if(e.closest('svg')||!e.childNodes.length||![...e.childNodes].some(c=>c.nodeType===3&&c.textContent.trim()))return;const f=parseFloat(getComputedStyle(e).fontSize);if(f<13)o.push('small '+e.textContent.slice(0,30));if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push('wide '+e.textContent.slice(0,40))});document.querySelectorAll('.phn .k,.phn .pr,.phn .bg').forEach(e=>{const r=e.getBoundingClientRect(),z=r.width/e.offsetWidth;if(r.height/z<47.5||r.width/z<47.5)o.push('press '+e.textContent.slice(0,20)+' '+Math.round(r.width/z)+'x'+Math.round(r.height/z))});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return[...new Set(o)]}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    for n in ['nursery','field-pick-week','printing']:
        open('b-f.html','w',encoding='utf8').write(f'<!doctype html><meta charset="utf-8"><style>{css}</style><body><script>{js};document.body.innerHTML=BOARDS["{n}"]();placeMarks()</script>')
        g=b.new_page(viewport={'width':2400,'height':1400});g.on('pageerror',lambda e:print('ERROR',e));g.goto('file://'+os.path.abspath('b-f.html'));g.wait_for_timeout(900);print(n,g.evaluate(CHECK));g.locator('.sheet').screenshot(path=f'print-{["nursery","field-pick-week","printing"].index(n)+1}-{n}.png');g.close()
        print(Image.open(f'print-{["nursery","field-pick-week","printing"].index(n)+1}-{n}.png').size)
    b.close()
os.remove('b-f.html')
