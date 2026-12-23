import base64,json,io,os,sys
import numpy as np
from PIL import Image,ImageFilter
P='/home/claude/little-river-planner/'; O='/home/claude/b3d/out/'
b=lambda p,m='image/webp':f'data:{m};base64,'+base64.b64encode(open(p,'rb').read()).decode()
def strip(pre,n,old,out):
    if all(os.path.exists(f'{O}{pre}{i:02d}.png') for i in range(n)):
        s=Image.new('RGBA',(900*n,900)); [s.paste(Image.open(f'{O}{pre}{i:02d}.png').convert('RGBA'),(900*i,0)) for i in range(n)]; s.save(out,quality=76,method=5)
    else: print('old',pre); Image.open(old).save(out,quality=80)
    return b(out)
I={'look':strip('hl',13,P+'pictures/look-full.webp','look.webp'),'wilt':strip('hw',17,O+'wilt.webp','wilt.webp')}
for n in('curl','pale','shoot'):
    a=Image.open(P+f'pictures/look-sign-{n}.webp').convert('RGB').resize((1000,1000),Image.LANCZOS).filter(ImageFilter.UnsharpMask(3,70,2)); a.save(n+'.webp',quality=80); I[n]=b(n+'.webp')
I['thrips']=b(P+'docs/design/water-and-steering/walk-plant-reading/pictures/t-thrips.webp')
s=open('src.html').read().replace('@@FONT@@',b(P+'fonts/instrument-sans-latin-standard-normal.woff2','font/woff2')).replace('@@IMG@@',json.dumps(I))
open('Walk - one photo, one big slider.html','w').write(s); print(len(s)//1024,'KB')
