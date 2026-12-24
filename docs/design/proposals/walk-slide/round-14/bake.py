"""The rendered stems made ready for the wheel. python3 bake.py RAWDIR... ; writes stems/w06..w16.webp, their soft twins, and stems/sizes.json.
Each stem is measured on its own outline, below the leaf joint, so 12 mm is 12 mm on the phone. Its stalks blur and fade before they reach the next stem."""
import sys,json,os,glob
import numpy as np
from PIL import Image,ImageFilter
H=os.path.dirname(os.path.abspath(__file__)); PI=380; out={}
def find(mm):
    for d in sys.argv[1:]:
        for n in(f'w{mm:02d}.png',f'w{mm:02d}.webp'):
            if os.path.exists(f'{d}/{n}'): return f'{d}/{n}'
for mm in range(6,17):
    im=Image.open(find(mm)).convert('RGBA'); a=np.array(im).astype(np.float32); h,w=a.shape[:2]; y0=h/2; al=a[...,3]/255
    rows=[]; 
    for z in np.linspace(-.45,.25,30):
        r=al[int(y0-z*PI)]; c=w//2; l=c
        while r[l]>.72: l-=1
        k=c
        while r[k]>.72: k+=1
        rows.append((k-l-1,(k+l)/2))
    wd=float(np.median([r[0] for r in rows])); cx=float(np.median([r[1] for r in rows])); out[mm]=[round(wd,1),round(cx,1)]
    rad=mm/25.4/2*PI; x=np.abs(np.arange(w)-cx)
    pm=a.copy(); pm[...,:3]*=al[...,None]
    P=Image.fromarray(np.clip(pm,0,255).astype(np.uint8),'RGBA'); b=np.array(P.filter(ImageFilter.GaussianBlur(9))).astype(np.float32)
    t=np.clip((x-rad*1.12-14)/(.34*PI),0,1)[None,:,None]; t=t*t*(3-2*t); mixd=pm*(1-t)+b*t; f=np.clip(1-(x-rad*1.12-.16*PI)/(.34*PI),0,1); f=(f*f*(3-2*f))[None,:,None]; mixd*=f
    def save(p,n,q,size=None):
        A=p[...,3:4]/255; rgb=np.where(A>0,p[...,:3]/np.maximum(A,1e-4),0); im=Image.fromarray(np.clip(np.concatenate([rgb,p[...,3:4]],2),0,255).astype(np.uint8),'RGBA')
        if size: im=im.resize(size,Image.LANCZOS)
        im.save(f'{H}/stems/{n}.webp',quality=q,method=6,alpha_quality=90)
    save(mixd,f'w{mm:02d}',84)
    S=Image.fromarray(np.clip(mixd,0,255).astype(np.uint8),'RGBA').filter(ImageFilter.GaussianBlur(11)); s=np.array(S).astype(np.float32); fog=np.array([238,243,234]); k=.44; s[...,:3]=s[...,:3]*(1-k)+fog*k*s[...,3:4]/255; save(s,f's{mm:02d}',80,(w//3,h//3))
json.dump({'pxPerInch':PI,'size':[w,h],'stem':out},open(H+'/stems/sizes.json','w')); print(out); print({m:round(out[m][0]/PI*25.4,2) for m in out})
