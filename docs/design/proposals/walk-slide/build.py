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
    a=Image.open(P+f'pictures/look-sign-{n}.webp').convert('RGB').resize((1100,1100),Image.BICUBIC).filter(ImageFilter.GaussianBlur(1.1)); a.save(n+'.webp',quality=80); I[n]=b(n+'.webp')
from PIL import ImageEnhance,ImageChops
r=Image.open(O+'room.png').convert('RGB').resize((780,1393),Image.LANCZOS).filter(ImageFilter.GaussianBlur(5))
def veil(im,c,a): return Image.blend(im,Image.new('RGB',im.size,c),a)
veil(ImageEnhance.Color(r).enhance(1.05),'#f2f6ec',.34).save('room.webp',quality=82); I['room']=b('room.webp')
d=ImageChops.multiply(r,Image.new('RGB',r.size,'#ffd9a0')); veil(d,'#f6c987',.30).resize((390,697)).crop((60,150,330,420)).save('dusk.webp',quality=84); I['dusk']=b('dusk.webp')
st=Image.open(O+'st12.png').convert('RGBA'); w=st.width; st.crop((int(w*.12),0,int(w*.88),w)).save('stem.webp',quality=84,method=6); I['stem']=b('stem.webp')
Image.open(P+'docs/design/water-and-steering/walk-plant-reading/pictures/t-thrips.webp').convert('RGB').resize((1100,1100),Image.BICUBIC).filter(ImageFilter.GaussianBlur(.6)).save('thrips.webp',quality=82); I['thrips']=b('thrips.webp')
s=open('src.html').read().replace('@@FONT@@',b(P+'fonts/instrument-sans-latin-standard-normal.woff2','font/woff2')).replace('@@IMG@@',json.dumps(I))
open('Walk - in the house.html','w').write(s); print(len(s)//1024,'KB')
