"""Leaf colour+outline and height maps (tomato leaves from the plant kit, round 16)."""
import numpy as np, cv2, os
O='/home/claude/b3d/tex/'
def noise(r,n,s): return cv2.resize(r.standard_normal((int(n/s)+3,int(n/s)+3)).astype(np.float32),(n,n),interpolation=cv2.INTER_CUBIC)
def curve(p,q,b,n=40): t=np.linspace(0,1,n)[:,None]; m=(p+q)/2; d=q-p; c=m+np.array([-d[1],d[0]])*b; return (1-t)**2*p+2*t*(1-t)*c+t*t*q
def save(n,c,a,H): s=np.where(c<=.0031308,12.92*c,1.055*np.power(np.maximum(c,1e-6),1/2.4)-.055); cv2.imwrite(O+n+'.png',(np.dstack([s[...,::-1],a])*255).astype(np.uint8)); cv2.imwrite(O+n+'h.png',(H*65535).astype(np.uint16))
line=lambda im,P,w:cv2.polylines(im,[np.round(P*16).astype(np.int32)],False,255,w,cv2.LINE_AA,4)
soft=lambda m,s,k:np.clip((cv2.GaussianBlur(m,(0,0),s).astype(np.float32)/255-.5)*k+.5,0,1)
def skin(n,r,a,V,F,base,vein,rib,puck,hi):
    S=a.shape[0]; D=lambda im,t:cv2.distanceTransform(255-(im>t).astype(np.uint8)*255,cv2.DIST_L2,5)/S; d,d2=D(V,90),D(F,60); n1,n2,n3=noise(r,S,S*.16),noise(r,S,S*.05),noise(r,S,S*.016)
    H=(1-np.exp(-d/puck))*(.62+.38*(1-np.exp(-d2/.016)))*(1+.17*n1+.11*n2)+.03*n3; H=cv2.GaussianBlur(H,(0,0),S*.003); H=(H-H.min())/(H.max()-H.min())
    b=np.array(base); c=np.ones((S,S,3))*b*(1+.18*n1+.11*n2+.06*n3)[...,None]; c=c+(np.array(hi)-c)*(.28*np.clip(H*1.3-.35,0,1))[...,None]; v=np.exp(-(d/rib)**2); c=c+(np.array(vein)-c)*(v*.55)[...,None]; c=c+(np.array(vein)*.6-c)*(np.exp(-(d2/.0026)**2)*.33*(1-v))[...,None]; save(n,np.clip(c,0,1),a,H)
def blob(m,P,w):
    t=np.linspace(0,1,len(P)); T=np.gradient(P,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True)+1e-9; N=np.c_[-T[:,1],T[:,0]]; h=(w*(1-t)**.62*(1-.25*np.exp(-t*6)))[:,None]; cv2.fillPoly(m,[np.round(np.r_[P+N*h,(P-N*h)[::-1]]*16).astype(np.int32)],255,cv2.LINE_AA,4)
def tomato(i,S=800,lobes=4,term=False):
    r=np.random.default_rng(31+i); m,V,F=[np.zeros((S,S),np.uint8) for _ in range(3)]; mid=curve(np.array([.5,.975])*S,np.array([.5+r.uniform(-.03,.03),.03])*S,r.uniform(-.06,.06),120); t=np.linspace(0,1,120); W=(.235 if term else .215)*S*np.sin(np.pi*t**.66)**.85*(1-.3*t); cv2.fillPoly(m,[np.round(np.r_[mid-np.c_[W,0*W],(mid+np.c_[W,0*W])[::-1]]).astype(np.int32)],255,cv2.LINE_AA); line(V,mid,5)
    for side in(-1,1):
        for k in range(lobes):
            f=.07+r.uniform(-.015,.03)+k*(.8/lobes); p=mid[int(f*119)]; ln=(.40*(1-f)**.72+.02)*S*r.uniform(.86,1.1)*(1 if k else .8); a=np.radians(62-30*f+r.uniform(-6,6)); P=curve(p,p+np.array([side*np.sin(a),-np.cos(a)])*ln,side*.16); line(V,P,2); blob(m,P,S*(.8/lobes)*.5*(1-.35*f))
            for g,l2 in((.42,.34),(.68,.28),(.2,.22),(.55,.22),(.82,.2)):
                for s2 in(-1,1):
                    p2=P[int(g*39)]; a2=a*side+s2*np.radians(46); P2=curve(p2,p2+np.array([np.sin(a2),-np.cos(a2)])*ln*l2*r.uniform(.75,1.15),0,14); line(F,P2,1)
                    if g in(.42,.68) and r.uniform()>.15: blob(m,P2,ln*l2*.42)
    skin(f'leaf{i}',r,soft(m,S*.0085,S*.02),V,F,(.050,.135,.028),(.23,.36,.12),.004,.03,(.115,.235,.05))
for i in range(5): tomato(i,lobes=4 if i<3 else 3,term=i==2)
