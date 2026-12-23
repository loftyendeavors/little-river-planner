"""Pictures for the walk's round 9 drawing, and the one-file page. Run in a work folder: fig/ holds the full-size originals out of Figma file 37IH7940kGHyxGSSatOaAL, b3d/out the plant renders."""
import base64,json,os,sys
import numpy as np
from PIL import Image,ImageFilter,ImageEnhance
R='/home/claude/slide/'; F='/home/claude/w/fig/'; O='/home/claude/b3d/out/'; W=R+'docs/design/proposals/walk-slide/'; Q=R+'docs/design/water-and-steering/'; os.makedirs('pics',exist_ok=True)
I={}
def b(p,m='image/webp'): return f'data:{m};base64,'+base64.b64encode(open(p,'rb').read()).decode()
def put(n,im,q=80): p=f'pics/{n}.webp'; im.save(p,quality=q,method=5); I[n]=b(p)
def keep(n,p): open(f'pics/{n}.webp','wb').write(open(p,'rb').read()); I[n]=b(p)
rgb=lambda p:Image.open(p).convert('RGB')
def bloom(im,n):
    a=np.asarray(im).astype(np.float32); R,G,B=a[...,0],a[...,1],a[...,2]
    if n=='cuke': k=np.clip((R-G*.98)/12,0,1)*np.clip((R-150)/30,0,1)*np.clip((R-B-25)/25,0,1); T=np.stack([np.minimum(255,R*1.0),np.minimum(255,R*.86),R*.16],-1)
    elif n=='pepper': k=np.clip((B-G+4)/10,0,1)*np.clip((G-95)/40,0,1); l=np.minimum(255,G*1.28+14); T=np.stack([l,l,l*.965],-1)
    else: return im
    a[...,:3]+=(T-a[...,:3])*k[...,None]; return Image.fromarray(a.clip(0,255).astype(np.uint8))
def strip(n,pre):
    if os.path.exists(f'pics/{n}.webp') and '--strips' not in sys.argv: I[n]=b(f'pics/{n}.webp'); return
    fs=[f'{O}{pre}_{i}.png' for i in range(13)]
    have=[f if os.path.exists(f) else None for f in fs]
    if None in have: print('missing',pre,[i for i,f in enumerate(have) if not f]); 
    s=Image.new('RGBA',(900*13,900)); last=next(f for f in have if f)
    for i,f in enumerate(have): last=f or last; s.paste(bloom(Image.open(last).convert('RGBA'),n),(900*i,0))
    put(n,s,76)
keep('look',W+'look.webp'); keep('wilt',W+'wilt.webp'); keep('room',W+'room.webp'); keep('dusk',W+'dusk.webp')
for n in('cherry','cuke','pepper'): strip(n,n)
# House B's aisle, as soft as House A's
r=rgb(F+'roomB.png').resize((780,1170),Image.LANCZOS).crop((40,0,740,1170)).resize((780,1304),Image.LANCZOS).filter(ImageFilter.GaussianBlur(9))
put('roomB',Image.blend(ImageEnhance.Color(r).enhance(1.05),Image.new('RGB',r.size,'#f2f6ec'),.40),82)
for h in 'AB': put('house'+h,rgb(F+f'room{h}.png').crop((0,40,1024,1240)).resize((900,1055),Image.LANCZOS),76)
for n in('curl','pale','shoot','thrips','aphids','mites','whitefly','mold','kdef'): put(n,rgb(F+n+'.png'),80)
for n in('small','pale2'): put(n,rgb(F+n+'.png') if os.path.exists(F+n+'.png') else rgb(R+f'pictures/look-sign-{n}.webp'),80)
put('leakB',rgb(F+'leakB.png').resize((900,1350),Image.LANCZOS),78)
s=rgb(F+'soil4.png')
for n,(x,y) in dict(wet=(0,0),moist=(0,512),dry=(512,512)).items(): put(n,s.crop((x,y,x+510,y+510)),84)
for n,f in dict(t_leaves='t-sept',t_fruit='t-crack',t_stems='t-graystem',t2_pests='c-mites',t2_leaves='c-pm',t2_feed='c-kdef',t2_fruit='c-crooked',t2_stems='c-stem').items(): put(n,rgb(Q+f'walk-plant-reading/pictures/{f}.webp').resize((520,520),Image.LANCZOS),76)
st=O+'st12.png'
if os.path.exists(st): a=Image.open(st).convert('RGBA'); w=a.width; put('stem',a.crop((int(w*.12),0,int(w*.88),w)),84)
else: keep('stem',W+'stem.webp'); print('old stem')
h=open('src11.html').read().replace('@@FONT@@',b(R+'fonts/instrument-sans-latin-standard-normal.woff2','font/woff2')).replace('@@IMG@@',json.dumps(I))
open('Walk - round 11.html','w').write(h); print(len(h)//1024,'KB', {k:os.path.getsize(f'pics/{k}.webp')//1024 for k in I})
