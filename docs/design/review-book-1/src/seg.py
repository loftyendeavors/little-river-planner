import cv2,numpy as np,json,sys
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
R='/home/claude/little-river-planner/docs/design/'
B=json.load(open('boards.json'))
out={}
for k,f in B.items():
    p=f if f[0]=='/' else R+f
    im=np.array(Image.open(p).convert('RGB'));H,W=im.shape[:2]
    s=0.25;sm=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA).astype(int)
    bg=sm[2,2];d=np.abs(sm-bg).max(2)
    m=(d>4).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    n,l,st,_=cv2.connectedComponentsWithStats(m)
    bx=[(x/s,y/s,w/s,h/s) for x,y,w,h,a in st[1:] if w/s>240 and h/s>120]
    # drop boxes inside others
    bx=[b for b in bx if not any(c!=b and c[0]<=b[0]+8 and c[1]<=b[1]+8 and c[0]+c[2]>=b[0]+b[2]-8 and c[1]+c[3]>=b[1]+b[3]-8 for c in bx)]
    bx.sort(key=lambda b:b[1]);rows=[]
    for b in bx:
        for r in rows:
            if abs(r[0][1]-b[1])<90:r.append(b);break
        else:rows.append([b])
    o=[b for r in rows for b in sorted(r)]
    out[k]=[[int(v) for v in b] for b in o]
    print(k,(W,H),len(o),' '.join(f'{int(x)},{int(y)},{int(w)}x{int(h)}' for x,y,w,h in o))
json.dump(out,open('boxes.json','w'))
