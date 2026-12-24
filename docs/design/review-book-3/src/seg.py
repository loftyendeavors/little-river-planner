import cv2,numpy as np,json
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
R='/home/claude/little-river-planner/docs/design/'
B=json.load(open('boards.json'));out={}
for k,f in B.items():
    im=np.array(Image.open(R+f).convert('RGB'));H,W=im.shape[:2]
    s=0.5;sm=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA).astype(int)
    m=(np.abs(sm-sm[2,2]).max(2)>2).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((3,3),np.uint8))
    n,l,st,_=cv2.connectedComponentsWithStats(m)
    bx=[(x/s,y/s,w/s,h/s) for x,y,w,h,a in st[1:] if w/s>200 and h/s>80]
    bx=[b for b in bx if not any(c!=b and c[0]<=b[0]+8 and c[1]<=b[1]+8 and c[0]+c[2]>=b[0]+b[2]-8 and c[1]+c[3]>=b[1]+b[3]-8 for c in bx)]
    bx.sort(key=lambda b:b[1]);rows=[]
    for b in bx:
        for r in rows:
            if abs(r[0][1]-b[1])<90:r.append(b);break
        else:rows.append([b])
    out[k]=[[int(v) for v in b] for r in rows for b in sorted(r)]
    q=1000/W;print(k,f'{W}x{H}',' '.join(f'{i}:{int(x*q)},{int(y*q)},{int(w*q)}x{int(h*q)}' for i,(x,y,w,h) in enumerate(out[k])))
json.dump(out,open('boxes.json','w'))
