"""The rendered row's parts made ready for the page. python3 bakerow.py PARTSDIR ; writes row/*.webp and row/parts.json (each part's frame in inches)."""
import sys,json,os,math
import numpy as np
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__)); os.makedirs(H+'/row',exist_ok=True); P=sys.argv[1]; F={'t0':(-17,17,-46,4),'t1':(-17,17,-46,4),'t2':(-17,17,-46,4),'hook':(-2.5,2.5,-8,2.5),'elbow':(-16,4,-4,40),'lying':(-3,78,-4,9)}; J={}
for n,(x0,x1,z0,z1) in F.items():
    a=np.array(Image.open(f'{P}/{n}.png').convert('RGBA')).astype(np.float32); h,w=a.shape[:2]; al=a[...,3]/255; sat=a[...,:3].max(2)-a[...,:3].min(2)
    if n in('elbow','lying'):
        sh=(sat<14)&(al<.7); a[...,3]=np.where(sh,np.clip((al-.055)/.945,0,1)*255*1.15,a[...,3]); a[...,:3]=np.where(sh[...,None],np.array([70,52,30]),a[...,:3])
        if n=='elbow': f=np.clip(np.arange(w)/(3.5*22),0,1)[None,:]; a[...,3]=np.where(sh,a[...,3]*f,a[...,3])
        r=np.clip((w-1-np.arange(w))/(2*22),0,1)[None,:]
        if n=='elbow': a[...,3]=np.where(sh,a[...,3]*r,a[...,3])
    im=Image.fromarray(np.clip(a,0,255).astype(np.uint8),'RGBA'); b=im.getbbox(); s=w/(x1-x0); im.crop(b).save(f'{H}/row/{n}.webp',quality=86,method=6)
    J[n]=[round(x0+b[0]/s,3),round((z1*math.cos(math.radians(14)))-b[1]/s,3),round((b[2]-b[0])/s,3),round((b[3]-b[1])/s,3)]
json.dump(J,open(H+'/row/parts.json','w')); print(J)
