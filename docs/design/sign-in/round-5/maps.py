import OpenEXR,numpy as np,sys
from PIL import Image
from scipy.ndimage import gaussian_filter as G,maximum_filter as Mx
for s,cam in(('wide',(0,-46,36)),('tall',(6,-46,36))):
    f=OpenEXR.File(f'{s}.exr');ch={}
    for p in f.parts:
        for k,c in p.channels.items():ch[k.split('.',1)[1]]=c.pixels
    P=np.stack([ch['Position.'+c] for c in 'XYZ'],-1);I=np.rint(ch['Object Index.X']).astype(int);sky=I==0
    d=np.linalg.norm(P-np.array(cam),axis=-1);d[sky]=1e5;print(s,d.shape,d.min(),[int(x) for x in np.percentile(d,[1,10,50,90])])
    near=1/np.clip(d,20,None);near=G(Mx(near,3),2.0)              # 1/distance, soft, so nothing tears
    z=np.clip(P[...,2],0,16);z[sky]=16
    A=np.stack([np.clip(near*24,0,1),G(z,1.0)/16,np.zeros_like(z)],-1)
    boat=G((I==10).astype(float),1);A[...,2]=0
    water=G(((I==5)).astype(float),.8)
    wind=np.zeros(I.shape);wind[I==2]=.40;wind[I==3]=.85;wind[I==4]=.30;wind=G(wind,1.5)
    house=G(((I==7)|(I==8)).astype(float),1)
    B=np.stack([water,wind,house],-1)
    ys,xs=np.where(I==10);print('boat',xs.mean()/I.shape[1],ys.mean()/I.shape[0],np.ptp(xs)/I.shape[1])
    Image.fromarray((A*255+.5).astype(np.uint8)).save(f'{s}-a.webp',quality=92,method=6);Image.fromarray((np.clip(B,0,1)*255+.5).astype(np.uint8)).save(f'{s}-b.webp',quality=88,method=6)
    Image.fromarray((np.clip(B,0,1)*255).astype(np.uint8)).save(f'{s}-b.png')
