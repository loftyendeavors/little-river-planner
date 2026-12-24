"""python3 land.py -> land.webp: his own ground (../ground.webp), every shape where it was, turned into one calm green.
Each color of the drawing is led to a quiet one near it; the woods keep their crowns as soft light and shadow only."""
import numpy as np,cv2,sys
from scipy.ndimage import gaussian_filter as G
from skimage.color import rgb2lab,lab2rgb
im=cv2.cvtColor(cv2.imread('../ground.webp'),cv2.COLOR_BGR2RGB)
for x0,y0,x1,y1 in((800,487,848,601),(858,487,933,616),(957,487,1032,616)):im[y0*3:y1*3,x0*3:x1*3]=(51,79,61)   # the three houses: the page draws them itself
h=lambda s:tuple(int(s[i:i+2],16) for i in(1,3,5))
P=[ # what it is, his color, the quiet one, how much of its own detail stays
('floor',(51,79,61),'#38574a',.34),('dark',(36,66,55),'#345245',.3),('crown',(74,107,73),'#40624f',.3),('light',(84,146,80),'#4a6e58',.26),
('lawn',(102,141,82),'#527a5e',.2),('soil',(143,124,89),'#5d7159',.15),('soil2',(120,98,64),'#566952',.2),('path',(217,207,183),'#80967c',.22),('gravel',(185,176,161),'#6f8874',.22),
('roof',(97,100,108),'#54706a',.42),('roofd',(72,74,84),'#4b645e',.42),('gar',(165,167,155),'#6d867a',.42),('pool',(146,192,202),'#6299a0',.3),('glass',(108,143,136),'#62938c',.4),('white',(236,240,227),'#8aa18e',.4),('road',(106,106,97),'#61796a',.3)]
def lab(c):return rgb2lab(np.array(c,float).reshape(1,1,3)/255).reshape(3)
src=np.array([lab(p[1]) for p in P]);dst=np.array([lab(h(p[2])) for p in P]);keep=np.array([p[3] for p in P])
s=cv2.bilateralFilter(im,11,26,9);s=cv2.medianBlur(s,7);L=rgb2lab(s/255.).astype(np.float32)
H,W=L.shape[:2];num=np.zeros_like(L);den=np.zeros((H,W,1),np.float32);wood=np.zeros((H,W),np.float32)
for i in range(len(P)):
    d=((L-src[i])**2*np.array([.55,1.35,1.35])).sum(2);w=np.exp(-d/62.)[...,None]+1e-9
    num+=w*(dst[i]+keep[i]*(L-src[i])*np.array([1,.6,.6]));den+=w
    if i<4:wood+=w[...,0]
O=num/den;wood=wood/den[...,0]
wood=G(cv2.morphologyEx((wood>.5).astype(np.float32),cv2.MORPH_OPEN,np.ones((13,13))),3)
O=O*(1-wood[...,None]*.75)+np.dstack([G(O[...,k],3.4) for k in range(3)])*wood[...,None]*.75
# crowns: light from the upper left, soft
lum=G(L[...,0],4.5);gx=np.roll(lum,-5,1)-np.roll(lum,5,1);gy=np.roll(lum,-5,0)-np.roll(lum,5,0)
O[...,0]+=wood*np.clip((gx+gy)*.26,-3.2,3.4)
# the wood stands higher than the lawn: a soft shadow falls from its edge, down and to the right
sh=np.roll(np.roll(G(wood,8),14,0),10,1);O[...,0]-=np.clip(sh-wood,0,1)*5
rng=np.random.default_rng(4);O[...,0]+=G(rng.normal(size=(H,W)),1.1)*1.1
o=np.clip(lab2rgb(O),0,1);cv2.imwrite('land.png',cv2.cvtColor((o*255).astype('uint8'),cv2.COLOR_RGB2BGR))
from PIL import Image
i=Image.open('land.png');i.save('land.webp',quality=90,method=6)
i.resize((1475,875),Image.LANCZOS).save('/tmp/amap/land.png')
import os;os.remove('land.png');print(os.path.getsize('land.webp')//1024,'KB')
