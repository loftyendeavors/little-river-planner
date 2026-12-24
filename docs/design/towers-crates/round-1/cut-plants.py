"""Cuts single plants out of his own tower photos (not in the repository). Each: photo, box in the photo's pixels, a rough hand outline inside it. GrabCut finds the leaf edge.
Writes plant-<name>.webp with a clear ground, and /tmp/tw/cut/sheet.png to look at."""
import cv2,numpy as np,sys
from PIL import Image
P='/home/claude/shared/look/towers/';K=1.1646
# name: (photo, scale, [outline in displayed pixels])
A={
'expertise':('7-mixed-row-lids-and-tubs.jpg',K,[(672,712),(745,690),(760,650),(790,625),(785,600),(830,585),(870,575),(910,550),(960,555),(955,600),(990,620),(985,655),(1035,690),(1050,715),(1110,712),(1085,745),(1035,760),(1035,870),(990,885),(960,840),(915,835),(895,815),(850,860),(800,865),(780,820),(775,880),(735,870),(700,850),(712,800),(690,770)]),
'cook':('3-one-head-green-tubs-open.jpg',K,[(130,1110),(190,1000),(330,845),(500,770),(600,710),(700,770),(840,730),(900,620),(1040,640),(1170,720),(1270,830),(1330,960),(1400,1100),(1390,1170),(1455,1270),(1410,1350),(1420,1580),(1360,1660),(1280,1725),(1190,1700),(1110,1740),(990,1740),(960,1620),(860,1640),(760,1500),(740,1760),(620,1870),(540,1880),(430,1810),(270,1720),(165,1560),(210,1330),(150,1240)]),
'codex':('7-mixed-row-lids-and-tubs.jpg',K,[(955,950),(985,900),(1010,872),(1065,880),(1100,920),(1110,960),(1155,1010),(1150,1040),(1240,1060),(1250,1120),(1240,1230),(1200,1275),(1160,1230),(1110,1180),(1100,1250),(1040,1280),(960,1260),(925,1180),(945,1130),(900,1090),(870,1180),(840,1150),(850,1090),(850,1030),(905,1035),(960,1020)]),
'cecelia':('5-mixed-varieties-empty-port-seen.jpg',K,[(600,1740),(610,1690),(690,1660),(690,1580),(740,1550),(800,1580),(820,1540),(900,1518),(1000,1530),(1080,1570),(1110,1640),(1165,1690),(1175,1760),(1220,1830),(1215,1900),(1170,1935),(1110,1930),(1110,1990),(1060,2030),(960,2035),(900,2000),(850,2060),(790,2090),(745,2050),(750,1990),(690,1960),(665,1890),(700,1860),(630,1830)]),
'romaine':('2-romaine-ports-seen-BEST.jpg',1,[(320,850),(350,795),(420,800),(415,765),(480,730),(560,725),(570,770),(560,860),(545,900),(600,945),(640,1010),(625,1055),(560,1010),(520,950),(480,965),(445,930),(405,925),(440,915),(420,880),(370,885)]),
'basil':('1-basil-two-towers-lid-and-tub.jpg',1,[(598,985),(625,950),(690,945),(755,965),(790,1000),(800,1070),(790,1130),(770,1200),(755,1265),(715,1230),(715,1165),(690,1130),(650,1110),(620,1080),(622,1010)]),
'butter-young':('7-mixed-row-lids-and-tubs.jpg',K,[(410,1000),(440,990),(465,960),(490,960),(520,985),(548,1010),(545,1045),(510,1070),(470,1070),(430,1050)]),
'frilly-young':('7-mixed-row-lids-and-tubs.jpg',K,[(382,690),(410,665),(445,655),(490,665),(520,690),(560,720),(550,755),(510,745),(470,735),(440,750),(400,740)])}
out=[]
for n in (sys.argv[1:] or A):
    f,k,pts=A[n];im=cv2.imread(P+f);p=(np.array(pts)*k).astype(np.int32);x0,y0=np.maximum(p.min(0)-60,0);x1,y1=p.max(0)+60;im=im[y0:y1,x0:x1];p=p-[x0,y0]
    s=min(1,900/max(im.shape[:2]));im=cv2.resize(im,None,fx=s,fy=s,interpolation=cv2.INTER_AREA);p=(p*s).astype(np.int32);h,w=im.shape[:2]
    poly=np.zeros((h,w),np.uint8);cv2.fillPoly(poly,[p],255);d=max(4,int(.03*max(p.max(0)-p.min(0))));ker=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
    outer=cv2.dilate(poly,ker(d));inner=cv2.erode(poly,ker(d*2));m=np.full((h,w),cv2.GC_BGD,np.uint8);m[outer>0]=cv2.GC_PR_FGD;m[inner>0]=cv2.GC_FGD
    lab=cv2.cvtColor(im,cv2.COLOR_BGR2LAB).astype(int);white=(np.abs(lab[...,1]-128)<7)&(np.abs(lab[...,2]-130)<10)&(lab[...,0]>140);m[white&(outer>0)]=cv2.GC_BGD
    if n!='codex':
        skin=(lab[...,1]>134)&(lab[...,0]>110);m[skin]=cv2.GC_BGD
    cv2.grabCut(im,m,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK);a=np.where((m==1)|(m==3),255,0).astype(np.uint8);a[outer==0]=0
    a=cv2.morphologyEx(a,cv2.MORPH_OPEN,ker(2));c,l,st,_=cv2.connectedComponentsWithStats(a);big=1+np.argmax(st[1:,4]);a=np.where((l==big)|((st[l][...,4]>st[big,4]*.02)&(l>0)),255,0).astype(np.uint8)
    a=cv2.GaussianBlur(cv2.erode(a,ker(1)),(0,0),.9);rgba=np.dstack([cv2.cvtColor(im,cv2.COLOR_BGR2RGB),a]);y,x=np.where(a>20);i=Image.fromarray(rgba[y.min():y.max()+1,x.min():x.max()+1])
    i.thumbnail((640,640),Image.LANCZOS);i.save(f'/tmp/tw/cut/{n}.png');out.append((n,i));print(n,i.size)
S=Image.new('RGB',(4*420,2*420),'#f4f6f4')
for j,(n,i) in enumerate(out):
    t=i.copy();t.thumbnail((400,400));S.paste(t,((j%4)*420+10,(j//4)*420+10),t)
S.save('/tmp/tw/cut/sheet.png')
