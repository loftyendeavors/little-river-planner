"""Packs the rendered tower and the cut-out plants into assets.js: pictures as data addresses, where each port stands, and the front of each port to lay over a stem."""
import json,base64,io,sys
import numpy as np
from PIL import Image,ImageDraw,ImageFilter,ImageEnhance
from scipy.spatial import ConvexHull
R='/tmp/tw/r/'
def uri(i,q=90):
    b=io.BytesIO();i.save(b,'WEBP',quality=q,method=5);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
def lift(i,b=1.05,c=1.0):
    a=i.getchannel('A');r=ImageEnhance.Contrast(ImageEnhance.Brightness(i.convert('RGB')).enhance(b)).enhance(c);r.putalpha(a);return r
out={}
def tower(name,src,H):
    im=Image.open(R+src+'.png').convert('RGBA');J=json.load(open(R+src+'.json'));k=H/im.height;cm=J['cm']*k;D={'cm':round(cm,4),'ports':[],'fronts':{}}
    big=lift(im,1.045);im2=big.resize((round(im.width*k),H),Image.LANCZOS);D.update(w=im2.width,h=im2.height,img=uri(im2,92))
    for s,p,x,y,f,d,lp,al in J['ports']:
        D['ports'].append([s,p,round(x*k,2),round(y*k,2),f,d])
        key=str(d)
        if key in D['fronts'] or (s not in (2,3) and len(J['ports'])>4):continue
        pts=np.array(al);h=pts[ConvexHull(pts).vertices];m=Image.new('L',im.size,0);g=ImageDraw.Draw(m);g.polygon([tuple(q) for q in h],fill=255);lpn=np.array(lp);c=lpn.mean(0);g.polygon([tuple(c+(q-c)*.86) for q in lpn],fill=0)
        # only what lies in front of the opening: below the line through its middle
        a=np.array(m).astype(float);yy,xx=np.mgrid[0:im.height,0:im.width];a[yy<c[1]-1]=0;cut=big.copy();cut.putalpha(Image.fromarray((np.minimum(a,np.array(big.getchannel('A')))).astype('uint8')).filter(ImageFilter.GaussianBlur(.8)))
        bx=(int(h[:,0].min())-3,int(h[:,1].min())-3,int(h[:,0].max())+4,int(h[:,1].max())+4);cr=cut.crop(bx);w2,h2=max(1,round(cr.width*k)),max(1,round(cr.height*k));D['fronts'][key]=[round(bx[0]*k-x*k,2),round(bx[1]*k-y*k,2),round(cr.width*k,2),round(cr.height*k,2),uri(cr.resize((w2,h2),Image.LANCZOS),92)]
    out[name]=D
tower('big','t1',2600);tower('mid','t1',1300);tower('one','one',620);tower('flat','flat',620)
t=lift(Image.open(R+'top.png').convert('RGBA'),1.06).resize((260,260),Image.LANCZOS);out['top']={'img':uri(t),'w':260}
# plants: anchor where the stem meets the port (shares of the picture), width in cm when half grown
PL={'expertise':(.5,.70,19,1.16),'cook':(.5,.66,20,1.04),'codex':(.46,.62,19,1.22),'cecelia':(.52,.66,19.5,1.07),'romaine':(.47,.70,18,1.10),'basil':(.55,.62,13,1.10)};out['plants']={}
for n,(ax,ay,w,b) in PL.items():
    i=lift(Image.open(f'/tmp/tw/cut/{n}.png').convert('RGBA'),b);i.thumbnail((300,300),Image.LANCZOS);a=i.getchannel('A');pad=26;s=Image.new('RGBA',(i.width+2*pad,i.height+2*pad),(20,34,24,0));sa=Image.new('L',s.size,0);sa.paste(a,(pad,pad));s.putalpha(sa.filter(ImageFilter.GaussianBlur(9)));sm=s.resize((s.width//3,s.height//3))
    out['plants'][n]={'img':uri(i,88),'w':i.width,'h':i.height,'ax':ax,'ay':ay,'cm':w,'sh':uri(sm,70),'pad':pad}
open('assets.js','w').write('window.A='+json.dumps(out)+';');print(len(json.dumps(out))//1024,'KB')
