"""The pictures on each board of round 6, once: python3 seg.py. Boxes are counted from the top, left to right."""
import cv2,numpy as np,json,glob,os
from PIL import Image
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../round-6/';out={}
for f in sorted(glob.glob(R+'*/board.webp')):
    im=np.array(Image.open(f).convert('RGB'));s=.5;sm=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA).astype(int)
    m=cv2.morphologyEx((np.abs(sm-sm[2,2]).max(2)>4).astype(np.uint8),cv2.MORPH_CLOSE,np.ones((3,3),np.uint8));st=cv2.connectedComponentsWithStats(m)[2]
    bx=[(int(x/s),int(y/s),int(w/s),int(h/s)) for x,y,w,h,a in st[1:] if w/s>400 and h/s>500];bx.sort(key=lambda b:(round(b[1]/90),b[0]));out[f[len(R):-5]]=bx
json.dump(out,open(H+'/boxes.json','w'));print({k:v for k,v in out.items()})
