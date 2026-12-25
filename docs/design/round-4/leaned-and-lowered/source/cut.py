"""Cut the two plants from their near white ground: alpha with clean, decontaminated edges."""
import numpy as np,cv2,sys
from scipy import ndimage as N
import os;S=os.path.dirname(os.path.abspath(__file__))+'/'
def cut(f):
    c=cv2.imread(S+f+'.png')[:,:,:3][:,:,::-1].astype(np.float32);bg=np.array([np.median(c[:60,:120,i]) for i in range(3)]);print(f,c.shape,'ground',bg,'min corner',c[:60,:120].min())
    d=bg-c;m=d.max(2);sat=c.max(2)-c.min(2)
    core=(m>34)|(sat>26);core=N.binary_opening(core,iterations=1)|((m>60));lab,n=N.label(core,np.ones((3,3)));sz=N.sum(core,lab,range(1,n+1));core=np.isin(lab,1+np.nonzero(sz>150)[0])
    # near white spots inside an object (a shine on fruit, a cut face) stay solid; true gaps are as white as the ground
    hole=~core;lab,n=N.label(hole);sz=N.sum(hole,lab,range(1,n+1));mw=N.minimum(m,lab,range(1,n+1))
    for i in range(n):
        if sz[i]<400 and mw[i]>7:core[lab==i+1]=True
    inn=N.binary_erosion(core,iterations=2);inn=inn|(core&(m>150));dist,ix=N.distance_transform_edt(~inn,return_indices=True);F=c[ix[0],ix[1]]
    v=bg-F;a=(d*v).sum(2)/np.maximum(1,(v*v).sum(2));a=np.clip(a,0,1);a[inn]=1;a[dist>5]=0;a=np.where(~core&(m<5),0,a);a=np.clip((a-.06)/.86,0,1)
    col=np.where(a[...,None]>.02,(c-(1-a[...,None])*bg)/np.maximum(a[...,None],.02),F);k=np.clip((a[...,None]-.35)/.5,0,1);col=np.clip(col*k+F*(1-k),0,255);col[inn]=c[inn]
    return np.dstack([col,a*255]).astype(np.float32)
if __name__=='__main__':
    for f in('gold','striped'):
        i=cut(f);np.save(f+'.npy',i);b=np.zeros_like(i[...,:3])+np.array([[40,60,120]]);a=i[...,3:]/255;cv2.imwrite(f+'-cut.png',(i[...,:3]*a+b*(1-a))[:,:,::-1])
