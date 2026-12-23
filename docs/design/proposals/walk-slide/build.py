import base64,json
from PIL import Image
P='/home/claude/little-river-planner/'; b=lambda p,m='image/webp':f'data:{m};base64,'+base64.b64encode(open(p,'rb').read()).decode()
Image.open('/home/claude/b3d/out/wilt.webp').save('wilt.webp',quality=74,method=6)
I={'look':b(P+'pictures/look-full.webp'),'wilt':b('wilt.webp')}
for n in range(6,16): I[f's{n}']=b(P+f'pictures/stem-{n}.webp')
for n in('curl','pale','shoot'): I[n]=b(P+f'pictures/look-sign-{n}.webp')
s=open('src.html').read().replace('@@FONT@@',b(P+'fonts/instrument-sans-latin-standard-normal.woff2','font/woff2')).replace('@@IMG@@',json.dumps(I))
open('Walk - slide the plant.html','w').write(s); print(len(s)//1024,'KB')
