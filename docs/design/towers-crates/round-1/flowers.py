"""Flowers as they look from above: a leafy rosette with its bloom, cut from the variety photos of the kit; and a crate's soil. Writes crate-assets.js and a sheet to look at."""
import cv2,numpy as np,json,base64,io
from math import sin,cos,pi
from PIL import Image,ImageFilter,ImageEnhance,ImageDraw,ImageChops
K='../../library/rating-board-3/redraw/ph/';rng=np.random.default_rng(4)
def uri(i,q=88):
    b=io.BytesIO();i.save(b,'WEBP',quality=q,method=5);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
# name: photo, rectangle that holds the bloom (124 px photo), leaf photo, leaf tint, leaf share
F={'pink':('stoxpink',(14,16,112,94),'butter',(.86,.97,.96)),'rose':('stoxrose',(4,2,118,70),'butter',(.86,.97,.96)),'silver':('stoxsilver',(4,8,120,64),'butter',(.86,.97,.96)),'lily':('lily',(12,2,110,88),'romaine',(.95,1.05,.8)),'sun':('sunfill',(10,8,116,112),None,None)}
def bloom(f,r):
    cv2.setRNGSeed(7)
    im=cv2.imread(K+f+'.webp');im=cv2.resize(im,None,fx=4,fy=4,interpolation=cv2.INTER_LANCZOS4);x0,y0,x1,y1=[4*v for v in r];m=np.full(im.shape[:2],cv2.GC_BGD,np.uint8);m[y0:y1,x0:x1]=cv2.GC_PR_FGD
    hsv=cv2.cvtColor(im,cv2.COLOR_BGR2HSV).astype(int);flat=(hsv[...,1]<34)&(hsv[...,2]>120) if f!='stoxsilver' else (hsv[...,2]<198)&(hsv[...,1]<26);
    cx,cy=(x0+x1)//2,(y0+y1)//2;w,h=(x1-x0)//4,(y1-y0)//4;m[cy-h//2:cy+h//2,cx-w//2:cx+w//2]=cv2.GC_FGD
    m[flat&(m!=cv2.GC_FGD)&(m!=0)]=cv2.GC_PR_BGD;cv2.grabCut(im,m,None,np.zeros((1,65)),np.zeros((1,65)),6,cv2.GC_INIT_WITH_MASK)
    a=np.where((m==1)|(m==3),255,0).astype(np.uint8);a=cv2.morphologyEx(a,cv2.MORPH_OPEN,np.ones((5,5)));a=cv2.GaussianBlur(a,(0,0),2);o=Image.fromarray(np.dstack([im[...,::-1],a]));return o.crop(o.getchannel('A').point(lambda v:255 if v>30 else 0).getbbox())
def tint(i,t):
    a=np.array(i).astype(float)
    if t:a[...,:3]=np.clip(a[...,:3]*np.array(t),0,255)
    return Image.fromarray(a.astype('uint8'))
L={'butter':Image.open('/tmp/tw/cut/butter-young.png').convert('RGBA'),'romaine':Image.open('/tmp/tw/cut/romaine.png').convert('RGBA')};out={};S=300
for n,(f,r,lf,t) in F.items():
    c=Image.new('RGBA',(S,S))
    if lf:
        for k in range(5 if lf=='butter' else 6):
            l=tint(L[lf],t)
            if lf=='romaine':l=l.crop((60,0,260,250))
            l.thumbnail((150,150) if lf=='butter' else (128,128));p=Image.new('RGBA',(S,S));p.paste(l,(S//2-l.width//2,S//2-l.height-2 if lf=='romaine' else S//2-l.height+4),l);p=p.rotate(k*(360/(5 if lf=='butter' else 6))+13*k%17,resample=Image.BICUBIC);sh=Image.new('RGBA',(S,S),(10,24,14,0));sh.putalpha(p.getchannel('A').filter(ImageFilter.GaussianBlur(6)).point(lambda v:v*2//5));c.alpha_composite(sh,(0,3));c.alpha_composite(p)
    b=bloom(f,r);z={'sun':250,'lily':190}.get(n,176);b.thumbnail((z,z),Image.LANCZOS);b=b.filter(ImageFilter.UnsharpMask(1.5,70,2));q=Image.new('RGBA',(S,S));e=b.height/b.width
    if e<.8 and n!='pink':
        for ang,dy in((180,-b.height//3),(95,0),(0,b.height//4)):
            r2=b.rotate(ang,expand=True,resample=Image.BICUBIC);t2=Image.new('RGBA',(S,S));t2.paste(r2,(S//2-r2.width//2,S//2-r2.height//2+dy),r2)
            d2=Image.new('RGBA',(S,S),(30,20,20,0));d2.putalpha(t2.getchannel('A').filter(ImageFilter.GaussianBlur(5)).point(lambda v:v*9//20));q.alpha_composite(d2,(0,3));q.alpha_composite(t2)
        am=np.array(q.getchannel('A')).astype(float);Y,X=np.mgrid[0:S,0:S]-S/2;th=np.arctan2(Y,X);am*=np.clip((84+6*np.sin(9*th)+4*np.sin(5*th+1)-np.hypot(X,Y))/2.5,0,1);q.putalpha(Image.fromarray(am.astype('uint8')));q=q.resize((int(S*.86),)*2,Image.LANCZOS);q2=Image.new('RGBA',(S,S));q2.paste(q,((S-q.width)//2,)*2,q);q=q2
    else:q.paste(b,(S//2-b.width//2,S//2-b.height//2),b)
    sh=Image.new('RGBA',(S,S),(10,20,12,0));sh.putalpha(q.getchannel('A').filter(ImageFilter.GaussianBlur(9)).point(lambda v:v*11//20));c.alpha_composite(sh,(2,7));c.alpha_composite(q)
    # a soft shadow on the soil
    g=Image.new('RGBA',(S,S),(20,14,8,0));g.putalpha(c.getchannel('A').filter(ImageFilter.GaussianBlur(10)).point(lambda v:v*3//5));w=Image.new('RGBA',(S,S));w.alpha_composite(g,(5,9));w.alpha_composite(c);out[n]=w
# a snapdragon from above: narrow lance leaves in whorls, and the upright spike seen end on, a small ruffled rosette of two-lipped florets
def snap(col,seed,Q=3):
    g=np.random.default_rng(seed);N=S*Q;c=Image.new('RGBA',(N,N))
    def lay(poly,fill,edge,rib=None):
        nonlocal c
        m=Image.new('L',(N,N),0);d=ImageDraw.Draw(m);d.polygon(poly,fill=255);m=m.filter(ImageFilter.GaussianBlur(Q*.5));sh=Image.new('RGBA',(N,N),(14,26,14,0));sh.putalpha(ImageChops.offset(m.filter(ImageFilter.GaussianBlur(Q*2.4)),Q,2*Q).point(lambda v:v//3));c.alpha_composite(sh)
        a=np.zeros((N,N,3));inn=np.array(m.filter(ImageFilter.GaussianBlur(Q*3.2))).astype(float)/255;a[:]=np.array(edge);a+=(np.array(fill)-np.array(edge))*np.clip(inn*1.5-.35,0,1)[...,None];p=Image.fromarray(np.clip(a,0,255).astype('uint8'));
        if rib:ImageDraw.Draw(p).line(rib,fill=tuple(int(v) for v in np.clip(np.array(fill)*1.16,0,255)),width=int(Q*1.1))
        p.putalpha(m);c.alpha_composite(p)
    for ring,(n,L,W,sd) in enumerate([(9,114,21,0),(9,98,20,.45),(8,76,17,.2)]):
        for k in range(n):
            t=2*pi*(k+sd)/n+g.normal(0,.07);l=L*g.uniform(.9,1.06)*Q;w=W*Q/2;bend=g.uniform(-.13,.13);pts=[];mid=[]
            us=np.linspace(0,1,16);f=lambda u:(N/2+l*u*cos(t+bend*u),N/2+l*u*sin(t+bend*u));wd=lambda u:w*(4*u*(1-u))**.62*(1.18-.45*u)
            for u in us:x,y=f(u);mid.append((x,y));pts.append((x-wd(u)*sin(t),y+wd(u)*cos(t)))
            for u in us[::-1]:x,y=f(u);pts.append((x+wd(u)*sin(t),y-wd(u)*cos(t)))
            v=g.uniform(.9,1.12);lay(pts,np.array([98,130,72])*v*(1+.07*ring),np.array([54,84,46])*v,mid[1:-2])
    base=np.array(col)
    for n,r0,sz,lt in((9,36,17,.86),(7,24,16,.98),(5,12,14,1.08),(1,0,11,1.16)):
        off=g.uniform(0,1)
        for k in range(n):
            t=2*pi*(k+off)/max(n,1);cx,cy=N/2+r0*Q*cos(t),N/2+r0*Q*sin(t)
            for part,(dr,ss,li) in enumerate(((5,1.0,1.0),(-4,.74,1.13))):   # lower lip, wide and ruffled; upper lip, smaller and paler
                px,py=cx+dr*Q*cos(t),cy+dr*Q*sin(t);A_=np.linspace(0,2*pi,44,endpoint=False);ph=g.uniform(0,6);R=sz*ss*Q*(1+.13*np.sin(5*A_+ph)+.05*np.sin(9*A_));pts=[(px+R[i]*(.78*cos(A_[i])*cos(t)-sin(A_[i])*sin(t))*.82,py+R[i]*(.78*cos(A_[i])*sin(t)+sin(A_[i])*cos(t))*.82) for i in range(44)]
                lay(pts,np.clip(base*lt*li+14*li,0,255),base*lt*.74)
            d=ImageDraw.Draw(c)
            if n>5:d.ellipse([cx-2.6*Q,cy-2.6*Q,cx+2.6*Q,cy+2.6*Q],fill=(250,214,96,255))
    c=c.resize((S,S),Image.LANCZOS);z=np.array(c).astype(float);z[...,:3]*=(1+cv2.GaussianBlur(g.normal(size=(S,S)),(0,0),1.6)*.22)[...,None];c=Image.fromarray(np.clip(z,0,255).astype('uint8'));g2=Image.new('RGBA',(S,S),(20,14,8,0));g2.putalpha(c.getchannel('A').filter(ImageFilter.GaussianBlur(9)).point(lambda v:v*3//5));w=Image.new('RGBA',(S,S));w.alpha_composite(g2,(5,9));w.alpha_composite(c);return w
for n,col,sd in(('snap',(236,112,84),3),('snap1',(206,62,112),5),('snap2',(240,158,74),9)):out[n]=snap(col,sd)
# soil: damp mix, crumbs of two sizes
h,w=640,960;z=np.zeros((h,w))
for s,a in((1.2,.9),(3,1.2),(9,1.0),(40,1.3)):
    t=cv2.GaussianBlur(rng.normal(size=(h,w)),(0,0),s);z+=a*t/t.std()
z=(z-z.min())/(z.max()-z.min());base=np.array([112,88,66])*(.62+.72*z[...,None]);sp=rng.random((h,w))>.9994;base[sp]=[190,176,154];soil=Image.fromarray(np.clip(base,0,255).astype('uint8'))
json.dump({k:uri(v) for k,v in out.items()}|{'soil':uri(soil,80)},open('/tmp/tw/ca.json','w'));open('crate-assets.js','w').write('window.CA='+open('/tmp/tw/ca.json').read()+';')
sheet=soil.resize((1860,640)).copy()
for j,v in enumerate(out.values()):sheet.paste(v,((j%6)*305+10,20+(j//6)*305),v)
sheet.save('/tmp/tw/v.png')
