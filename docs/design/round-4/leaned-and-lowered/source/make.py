"""The plants of Leaned and lowered, taken apart and put together again.
source/gold.png and striped.png are whole plants made with Figma AI (file 37IH7940kGHyxGSSatOaAL, frames 16:2 and 16:3); they are not photographs, and the leaves are not counted on his plants.
cut.py takes them off their white ground, strip.py straightens the bare stem. Here the canopy (leaves, fruit, the rod inside them) stays as it is and the stem is laid along a new line:
high: the head just under the wire, the stem sweeping up from the bed. low: the canopy 17 in. lower and further along the wire, the rest of the same length of stem lying on the bed.
Writes into ../plants: <plant>.webp, its stems (-high, -low; -t for the canopy turned round) and plants.json, all in inches from the point where the stem leaves the canopy.
Run in a scratch folder: python3 cut.py; python3 strip.py; python3 make.py"""
import numpy as np,cv2,json,os
from PIL import Image
from scipy.spatial import cKDTree
from scipy import ndimage as N
D=os.path.dirname(os.path.abspath(__file__));O=D+'/../plants/';os.makedirs(O,exist_ok=True)
S=19.7;K=13.0;WIRE=84;DROP=17;LEN=66 # source px an inch, picture px an inch, inches
P=dict(gold=dict(cut=1012,rod=409.3,tip=27,gap=3.2,erase=[(398,436,0,127)],s0=976,z0=-.65),striped=dict(cut=1114,rod=431.3,tip=74,gap=2.6,erase=[(422,454,0,90),(426,437,88,108)],s0=1062,z0=1.05))
MOUND=1 # the root under a low heap of soil; 0: a bent root end, tried and put aside
ink=np.array([58,44,24.])
def over(a,b):
    """a over b, both straight alpha 0..1 floats"""
    A=a[...,3:]+b[...,3:]*(1-a[...,3:]);return np.dstack([(a[...,:3]*a[...,3:]+b[...,:3]*b[...,3:]*(1-a[...,3:]))/np.maximum(A,1e-6),A])
def shrink(I,k):
    p=I.copy();p[...,:3]*=p[...,3:];h,w=I.shape[:2];q=cv2.resize(p,(round(w*k),round(h*k)),interpolation=cv2.INTER_AREA);q[...,:3]/=np.maximum(q[...,3:],1e-6);return q
def save(I,f,q=88):
    J=I.copy();J[...,:3]=J[...,:3].clip(0,255);J[...,3]=(J[...,3]*255).clip(0,255);Image.fromarray((J+.5).astype(np.uint8),'RGBA').save(O+f,quality=q,method=6,alpha_quality=95);return os.path.getsize(O+f)//1024
def strips():
    T={}
    for f in P:
        z=np.load(f+'-strip.npz');t=z['T'].astype(np.float32);t[...,3]=t[...,3].clip(0,255)/255;t[...,:3]=t[...,:3].clip(0,255);v=np.arange(-30,31);t[:,np.abs(v)>17,3]=0;T[f]=dict(t=t,X=z['X'],Y=z['Y'],tx=z['tx'],ty=z['ty'],w=np.median(z['w'][60:-30]))
    return T
T=strips()
def tint(a,b):
    """a with the mean and spread of color of b"""
    ma,mb=a[...,3]>.98,b[...,3]>.98;o=a.copy();o[...,:3]=(a[...,:3]-a[...,:3][ma].mean(0))*.95+b[...,:3][mb].mean(0);return o
def widen(t,k):
    h,w=t.shape[:2];x=(np.arange(w)-(w-1)/2)/k+(w-1)/2;return cv2.remap(t,np.tile(x.astype(np.float32),(h,1)),np.tile(np.arange(h,dtype=np.float32)[:,None],(1,w)),cv2.INTER_LINEAR)
def longstem(f):
    """the plant's own stem, then the other plant's, then its own again turned over, joined softly between scars"""
    g='striped' if f=='gold' else 'gold';a=T[f]['t'];b=widen(tint(T[g]['t'][70:-24],a[70:-24]),T[f]['w']/T[g]['w']);c=a[80:-24,::-1];d=b[:,::-1];out=a[:-44]
    for nx in(b,c,d):
        n=40;w=np.linspace(0,1,n)[:,None,None];w=w*w*(3-2*w);m=out[-n:]*(1-w)+nx[:n]*w;out=np.concatenate([out[:-n],m,nx[n:]])
    L=len(out);s=np.arange(L)/S;old=np.clip((s-22)/40,0,1)[:,None];out=out.copy();g=out[...,:3].mean(-1,keepdims=True);out[...,:3]=out[...,:3]*(1-.30*old[...,None])+(g*np.array([1.10,1.0,.72]))*(.30*old[...,None]);out[...,:3]*=(1-.05*old)[...,None];return out
def line(f,low,turn=0):
    """the way of the stem from the canopy to the root, in inches from the point where it leaves the canopy (z above the bed). turn: the canopy is turned round"""
    p=P[f];t=T[f];i=int(np.argmin(np.abs(t['Y']-(p['cut']-16))));top=WIRE-p['gap']-(DROP if low else 0);z=lambda y:top-(y-p['tip'])/S;c=int(np.argmin(np.abs(t['Y']-p['cut'])));q=-1 if turn else 1;x0=q*(t['X'][i]-t['X'][c])/S;h=z(t['Y'][i]);d=np.array([q*t['tx'][i],-t['ty'][i]]);z0=p['z0']
    W=(25 if low else 24)+0*h;A=np.array([x0,h]);B=A+d*h*(.62 if low else .60);D=np.array([x0-W,z0]);C=D+np.array([W*(.56 if low else .50),0]);u=np.linspace(0,1,1500)[:,None];Q=(1-u)**3*A+3*(1-u)**2*u*B+3*(1-u)*u*u*C+u**3*D
    arc=np.hypot(*np.diff(Q,axis=0).T).sum();lay=LEN-arc;n=1200;x=np.linspace(0,lay,n)[1:];e=np.clip(x/6,0,1)*np.clip((lay-x)/5,0,1);wav=.30*np.sin(x*.21+(1 if low else 2.2))*e;v=np.clip((x-(lay-5.5))/5.5,0,1);hump=0 if MOUND else 1.15*np.exp(-((lay-2.3-x)/1.25)**2);dive=-1.5*v**2.2 if MOUND else -2.0*np.clip((x-(lay-1.9))/1.9,0,1)**1.6
    Q=np.concatenate([Q,np.stack([D[0]-x,z0+wav*.6+hump+dive],1)]);s=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(Q,axis=0).T))]);u=np.arange(0,s[-1],.02);return np.stack([np.interp(u,s,Q[:,0]),np.interp(u,s,Q[:,1])],1),i,lay
def stem(f,low,turn=0,mound=0):
    p=P[f];z0=p['z0'];Q,i,lay=line(f,low,turn);tex=longstem(f);tex=tex[:,::-1] if turn else tex;Z=2;k=K*Z;x0=Q[:,0].min()-4;x1=Q[:,0].max()+3;z1=Q[:,1].max()+.4;zb=-4;w=int((x1-x0)*K)*Z;h=int((z1-zb)*K)*Z
    px=np.stack([(Q[:,0]-x0)*k,(z1-Q[:,1])*k],1);g=np.gradient(px,axis=0);g/=np.hypot(*g.T)[:,None];g=N.gaussian_filter1d(g,20,axis=0,mode='nearest');g/=np.hypot(*g.T)[:,None]
    yy,xx=np.mgrid[0:h,0:w];q=np.stack([xx.ravel(),yy.ravel()],1).astype(np.float32);tr=cKDTree(px);d,j=tr.query(q,distance_upper_bound=1.1*k,workers=-1);ok=np.isfinite(d);j=np.where(ok,j,0);r=q-px[j];nx,ny=-g[j,1],g[j,0];v=(r[:,0]*nx+r[:,1]*ny)/k*S;al=(r*g[j]).sum(1)/k*S
    s=i+(j*.02*S)+al;m=cv2.remap(tex.astype(np.float32),(v+30).astype(np.float32).reshape(h,w),s.astype(np.float32).reshape(h,w),cv2.INTER_LINEAR,borderMode=cv2.BORDER_CONSTANT,borderValue=(0,0,0,0));m[...,3]*=ok.reshape(h,w)
    # light from above: the upper side of the bent stem a little lighter, the under side darker and cooler, most where it lies
    lit=(-ny*np.clip(v/11,-1,1)).reshape(h,w)*-1;lit=np.where(True,-(ny*np.clip(v/11,-1,1)).reshape(h,w),0);hh=(z1-yy/k)-z0+.15;near=np.clip(1-(hh-1)/14,0,1);m[...,:3]*=(1+(.10+.10*near)*lit)[...,None]*np.where(lit<0,1+.20*lit*near,1)[...,None];m[...,2]*=1-.02*near
    # it goes into the soil at its root: nothing below the bed's line there
    xi=x0+xx/k;end=Q[-1,0]
    if MOUND:
        u=xi-end-1.2;zm=-.62+1.25*np.exp(-np.abs(u/2.5)**2.4)+.05*np.sin(xi*3.1)*np.exp(-(u/3)**2);soil=np.clip((zm-hh)*k/1.6,0,1)*(np.abs(u)<5.5);m[...,3]*=1-soil
    else:soil=(xi<end+2.4)&(hh<-.42+.10*np.sin(xi*9)+.06*np.sin(xi*23));m[...,3]*=1-soil
    # soft shadow on the bed under what lies there: close and dark, wide and pale
    c=np.zeros((h,w),np.float32);c2=c.copy()
    for a in range(0,len(px),12):
        z=Q[a,1]-z0+.15;f1=np.clip(1-max(0,z-.15)/1.6,0,1);f2=np.clip(1-max(0,z-.15)/9,0,1)**1.5
        if f1>0:cv2.circle(c,(int(px[a,0]+.12*k),int((z1-z0+.37)*k)),int(.34*k),float(f1),-1)
        if f2>0:cv2.circle(c2,(int(px[a,0]+.25*k*max(1,z)),int((z1-z0+.45)*k)),int(.55*k),float(f2),-1)
    sh=.50*cv2.GaussianBlur(c,(0,0),.20*k)+.26*cv2.GaussianBlur(c2,(0,0),.62*k);hole=np.exp(-(((xi-end-.35)/1.5)**2+((hh+.42)/.34)**2));sh=np.clip(sh+.42*hole*(1-MOUND),0,.75);sh=sh*(hh<3.0)
    b=np.dstack([np.broadcast_to(ink,(h,w,3)),sh]);I=over(m,b.astype(np.float32))
    if MOUND: # a low heap of soil over the root: lit from above, gone at its foot
        d=np.clip((zm-hh)/1.25,0,1)[...,None];c3=np.array([236,224,203.])*(1-d)+np.array([206,187,152.])*d;fa=soil*np.clip((hh+1.0)/.5,0,1)*np.clip((zm+.55)/.35,0,1);f0=.34*np.exp(-(u/3.2)**2)*np.exp(-((hh+.80)/.20)**2);I=over(np.dstack([c3,fa]).astype(np.float32),over(np.dstack([np.broadcast_to(ink,(h,w,3)),f0*(1-fa)]).astype(np.float32),I))
    fe=np.clip((yy/k*S-(16-13))/10,0,1) if False else 1;I[...,3]*=fe;I=shrink(I,1/Z);print(f,'low' if low else 'high','lies',round(lay,1),'in.',I.shape);return I,x0,z1
def canopy(f):
    p=P[f];I=np.load(f+'.npy').astype(np.float32);I[...,3]/=255;h,w=I.shape[:2];y,x=np.mgrid[0:h,0:w]
    for a,b,c,d in p['erase']:I[c:d,a:b,3]*=np.clip((np.arange(c,d)-(d-3))/3,0,1)[:,None]
    t=T[f];ix=np.interp(y[:,0],t['Y'][np.argsort(t['Y'])],t['X'][np.argsort(t['Y'])]);on=(np.abs(x-ix[:,None])<24)&(y>p['cut']-40);I[...,3]=np.where(on,I[...,3]*np.clip((p['cut']-y)/12,0,1),np.where(y>p['cut']+4,0,I[...,3]))
    ys,xs=np.nonzero(I[...,3]>.03);y0,y1,x0,x1=max(0,ys.min()-3),ys.max()+4,xs.min()-3,xs.max()+4;J=shrink(I[y0:y1,x0:x1],K/S);return J,(x0-p['rod'])/S,-(y0-p['tip'])/S
if __name__=='__main__':
    M=dict(k=K,wire=WIRE,drop=DROP,p={});tot=0
    for f in P:
        c,cx,cz=canopy(f);tot+=save(c,f+'.webp');t=T[f];ci=int(np.argmin(np.abs(t['Y']-P[f]['cut'])));a=(t['X'][ci]-P[f]['rod'])/S;h=WIRE-P[f]['gap']-(P[f]['cut']-P[f]['tip'])/S
        # x, z: where the picture's corner stands from the point where the stem leaves the canopy; rod: how far the rod stands from it
        e=dict(w=c.shape[1],h=c.shape[0],x=round(cx-a,3),z=round(cz+(P[f]['cut']-P[f]['tip'])/S,3),rod=round(-a,3),top=round((P[f]['cut']-P[f]['tip'])/S,3),high=round(h,3),low=round(h-DROP,3),stem={})
        for low in(0,1):
            for turn in(0,1):
                s,x0,z1=stem(f,low,turn);n=('low' if low else 'high')+('-t' if turn else '');tot+=save(s,f'{f}-{n}.webp');e['stem'][n]=dict(w=s.shape[1],h=s.shape[0],x=round(x0,3),z=round(z1,3))
        M['p'][f]=e
    json.dump(M,open(O+'plants.json','w'));print('KB',tot)
