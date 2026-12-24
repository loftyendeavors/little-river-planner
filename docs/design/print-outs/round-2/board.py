"""python3 board.py: pictures the two boards from the PDFs that build.py printed (round 1's, and this round's in black and color)."""
import glob,os,re,subprocess
from PIL import Image
import numpy as np
from playwright.sync_api import sync_playwright
os.chdir(os.path.dirname(os.path.abspath(__file__)));r=lambda f:open(f,encoding='utf8').read();os.makedirs('pages',exist_ok=True)
K='/home/claude/shared/kit/' if os.path.exists('/home/claude/shared/kit/') else '../../library/rating-board-3/redraw/'
for f in glob.glob('pages/*'):os.remove(f)
def pic(pdf,pre,dpi=170):
    subprocess.run(['pdftoppm','-r',str(dpi),'-png',pdf,'pages/'+pre],check=True)
    for f in glob.glob(f'pages/{pre}-*.png'):Image.open(f).convert('RGB').save('pages/'+pre+re.search(r'-0*(\d+)\.png',f).group(1)+'.webp',quality=86);os.remove(f)
pic('../round-1/print-sheets-sample.pdf','a',120);pic('print-sheets-sample.pdf','k');pic('print-sheets-color.pdf','c')
subprocess.run(['python3','build.py','sowPacket(H,A)','pages/b.pdf'],check=True,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);pic('pages/b.pdf','b');os.remove('pages/b.pdf')
# the color page as a black laser prints it: gray, through a 75-line screen, one bit
subprocess.run(['pdftoppm','-r','600','-f','1','-l','1','-x','2560','-y','1880','-W','2300','-H','1328','-gray','-singlefile','-png','print-sheets-color.pdf','pages/g'],check=True)
a=np.asarray(Image.open('pages/g.png').convert('L')).astype(float)/255;h,w=a.shape;y,x=np.mgrid[0:h,0:w];u=(x+y)/8*np.pi*2/1.414;v=(x-y)/8*np.pi*2/1.414;t=(np.cos(u)+np.cos(v)+2)/4*.96+.02
Image.fromarray(np.where(a>t,255,20).astype('uint8')).resize((1108,640),Image.LANCZOS).save('pages/gray.webp',quality=88);os.remove('pages/g.png')
face=re.search(r'@font-face\{font-family:"IS"[^}]*\}',r('../../library/rating-board-1/UI-rating-board-1.html')).group(0)
css=face+r(K+'base.css')+r(K+'sys.css')+r('board.css')
CHECK='''()=>{const o=[];document.querySelectorAll('.sheet *').forEach(e=>{if(![...e.childNodes].some(c=>c.nodeType===3&&c.textContent.trim()))return;if(e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).display!=='inline')o.push('wide '+e.textContent.slice(0,40))});document.querySelectorAll('img').forEach(i=>{if(!i.naturalWidth)o.push('no picture '+i.src)});return o}'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--allow-file-access-from-files'])
    for k,n in enumerate(['nursery','others'],1):
        open('b-f.html','w',encoding='utf8').write(f'<!doctype html><meta charset="utf-8"><style>{css}</style><body><script>{r("board.js")};document.body.innerHTML=BOARDS["{n}"]()</script>')
        g=b.new_page(viewport={'width':2400,'height':1400});g.on('pageerror',lambda e:print('ERROR',e));g.goto('file://'+os.path.abspath('b-f.html'));g.wait_for_timeout(1200);print(n,g.evaluate(CHECK));g.locator('.sheet').screenshot(path=f'print-r2-{k}-{n}.png');g.close();print(Image.open(f'print-r2-{k}-{n}.png').size)
    b.close()
os.remove('b-f.html')
