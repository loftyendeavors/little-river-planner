"""python3 trees.py -> trees.js: where the trees stand on his own ground (rating-board-4/ground.webp), as rounds: x, y, radius, tone 0 to 2. In ground units, 1180 x 700."""
import numpy as np,cv2,sys,json
from skimage.color import rgb2lab
im=cv2.cvtColor(cv2.imread(sys.argv[1]),cv2.COLOR_BGR2RGB);im=cv2.resize(im,(1770,1050),interpolation=cv2.INTER_AREA)
L=rgb2lab(cv2.bilateralFilter(im,9,30,7)/255.)
lab=lambda c:rgb2lab(np.array(c,float).reshape(1,1,3)/255).reshape(3)
floor=lab((66,91,67));lawn=lab((102,146,84));d=lambda c:np.sqrt((((L-c)*np.array([.8,1,1]))**2).sum(2))
green=(L[...,1]<-5)&(L[...,0]<62)&~(L[...,2]<-4)
G=cv2.GaussianBlur(L[...,0].astype(np.float32),(0,0),1.2);tex=cv2.GaussianBlur(np.abs(G-cv2.GaussianBlur(G,(0,0),9)),(0,0),7)
wood=green&(tex>1.05)&(d(lawn)>7)
# things that are not trees: lawns, gardens, buildings, paths and the ground under the houses
no=np.zeros(wood.shape,np.uint8)
for x0,y0,x1,y1 in [(453,37,755,215),(455,258,716,440),(660,240,1062,475),(800,475,1062,700),(756,179,861,248),(0,267,228,600),(68,166,222,268),(150,395,290,612),(0,398,150,582),(690,60,840,170)]:no[int(y0*1.5):int(y1*1.5),int(x0*1.5):int(x1*1.5)]=1
m=(wood&(no==0)).astype(np.uint8);m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((7,7)));m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,np.ones((9,9)))
path=(L[...,0]>74)|((np.abs(L[...,1])<4)&(L[...,0]>55));m[cv2.dilate(path.astype(np.uint8),np.ones((3,3)))>0]=0
rng=np.random.default_rng(7);D=cv2.distanceTransform(m,cv2.DIST_L2,5);T=[];free=m.copy().astype(np.float32);lum=cv2.GaussianBlur(L[...,0].astype(np.float32),(0,0),9)
cov=np.zeros(m.shape,np.uint8)
for R in (24,19,15,11.5,8.5):
    ys,xs=np.where((D>R*.55)&(m>0));o=rng.permutation(len(ys))
    for i in o[:26000]:
        y,x=ys[i],xs[i]
        if cov[y,x]:continue
        r=R*rng.uniform(.88,1.14);
        if D[y,x]<r*.5:continue
        T.append((x/1.5,y/1.5,r/1.5,lum[y,x]));cv2.circle(cov,(int(x),int(y)),int(r*(1.28 if R>12 else 1.15)),1,-1)
l=np.array([t[3] for t in T]);q=np.quantile(l,[.45,.82]);out=[[round(t[0],1),round(t[1],1),round(t[2],1),int((t[3]>q[0])+0)+int(t[3]>q[1])] for t in T]
# some stand by themselves: the two by the garage, the hedge before the house
out+=[[802,168,14,0],[842,166,14,0],[707,287,9.5,1]]+[[608+i*9.4,221+(i%3-1)*1.2,7.6,1] for i in range(12)]
open('trees.js','w').write('const TREES='+json.dumps(out,separators=(',',':'))+';\n');print(len(out))
