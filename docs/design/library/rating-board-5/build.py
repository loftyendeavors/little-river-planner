# Makes the board: python3 build.py  ->  site/index.html and site/pics/01..36.webp
# Pictures come from other rounds' folders (pictures.json), so none is kept twice. Made here, not kept in git: img, out, site.
import base64,glob,json,os,shutil,subprocess
from PIL import Image
here=os.path.dirname(os.path.abspath(__file__));os.chdir(here);root=os.path.abspath('../../../..')
os.makedirs('img',exist_ok=True);os.makedirs('site/pics',exist_ok=True)
for n,f in json.load(open('pictures.json')).items(): shutil.copy(os.path.join(root,f),'img/'+n)
shutil.copy(root+'/fonts/instrument-sans-latin-standard-normal.woff2','IS.woff2')
subprocess.run(['python3','shot.py'],check=True)
ids='m1 m2 m3 m4 t1 t2 t3 t4 h1 h2 h3 h4 h5 p1 p2 p3 p4 p5 s1 s2 s3 s4 w1 w2 w3 w4 w5 n1 n2 n3 o1 o2 o3 k1 k2 k3'.split()
for i,k in enumerate(ids,1): Image.open(f'out/{k}.png').convert('RGB').save(f'site/pics/{i:02d}.webp',quality=86,method=6)
font=base64.b64encode(open('IS.woff2','rb').read()).decode()
open('site/index.html','w').write(open('page.html').read().replace('@@FONT@@',font).replace('@@ITEMS@@',open('items.js').read()))
print('site is ready')
