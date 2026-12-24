"""Puts the film together. python3 film.py shots 5 12.4 | film. Pictures come from clips/, words from ov/."""
import sys,os,json,subprocess,bisect,math
import cv2,numpy as np
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from times import *;import overlays as O
cv2.setNumThreads(1);W,H=1920,1080;FPS=60;D='/tmp/film/';R='/home/claude/live/docs/design/proposals/walk-slide/'
B=[78.32,81.27,84.17,87.12,90.05,92.97,95.9]
q=lambda t,a,d:min(1,max(0,(t-a)/d));eo=lambda x:1-(1-x)**3;eio=lambda x:4*x*x*x if x<.5 else 1-(-2*x+2)**3/2
class Clip:
    def __init__(s,n):
        j=json.load(open(f'{D}clips/{n}/clip.json'));s.n=n;s.T=[f[0] for f in j['frames']];s.F=[f[1] for f in j['frames']];s.E=j['events'];s.c={};i=cv2.imread(f'{D}clips/{n}/{s.F[0]}');s.w,s.h=i.shape[1],i.shape[0]
    def get(s,t,z,css):
        """the frame at t, near the size it is shown at"""
        f=s.F[max(0,bisect.bisect_right(s.T,t+1e-4)-1)];full=s.w/css;m=min(full,2**(math.ceil(math.log2(max(.2,z*1.05))*6)/6));k=(f,round(m,4))
        if k not in s.c:
            if len(s.c)>3:s.c.pop(next(iter(s.c)))
            i=cv2.imread(f'{D}clips/{s.n}/{f}');s.c[k]=i if m>=full*.999 else cv2.resize(i,None,fx=m/full,fy=m/full,interpolation=cv2.INTER_AREA)
        return s.c[k],s.c[k].shape[1]/css
CL={}
def clip(n):
    if n not in CL:CL[n]=Clip(n)
    return CL[n]
def cam(K,t):
    """K: [(t, seconds, values)]; each move eases from where the last one left off"""
    v=list(K[0][2])
    for a,d,to in K[1:]:
        x=eio(q(t,a,d))
        if x>0:v=[math.exp(math.log(p)*(1-x)+math.log(r)*x) if i==len(v)-1 else p+(r-p)*x for i,(p,r) in enumerate(zip(v,to))]
    return v
def rgba(f):
    i=cv2.imread(f,cv2.IMREAD_UNCHANGED).astype(np.float32);a=i[:,:,3:]/255;return i[:,:,:3]*a,a
OV={c[0]:rgba(f'{D}ov/{c[0]}.png') for c in O.C};END_=rgba(f'{D}ov/end.png')
def put(im,o,x,y,a=1.):
    c,al=o;x,y=int(round(x)),int(round(y));h,w=al.shape[:2];x0,y0,x1,y1=max(0,x),max(0,y),min(W,x+w),min(H,y+h)
    if a<=0 or x1<=x0 or y1<=y0:return
    s=(slice(y0-y,y1-y),slice(x0-x,x1-x));r=im[y0:y1,x0:x1];r[:]=np.clip(r*(1-al[s]*a)+c[s]*a+.5,0,255).astype(np.uint8)
def soft(i,blur,tint,k):
    i=cv2.resize(i,(480,270),interpolation=cv2.INTER_AREA);i=cv2.GaussianBlur(i,(0,0),blur);i=cv2.resize(i,(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32);return np.clip(i*(1-k)+np.array(tint[::-1],np.float32)*k,0,255).astype(np.uint8)
def crop(n,x,y,w):
    i=cv2.imread(f'{D}clips/{n}/00000.jpg');s=i.shape[1]/1600;return i[int(y*s):int((y+w*9/16)*s),int(x*s):int((x+w)*s)]
room=cv2.imread(R+'room.webp');rh=int(room.shape[1]*9/16);room=room[(room.shape[0]-rh)//2:][:rh]
BG=dict(map=soft(crop('map',700,130,850),7,(228,236,230),.52),room=soft(room,6,(236,242,234),.5))
g=np.linspace(0,1,H)[:,None,None];BG['dark']=np.repeat((np.array([44,64,23],np.float32)*(1-g)+np.array([30,38,12],np.float32)*g),W,1).astype(np.uint8)
# the phone: its edge and shadow, once, at 2.5 px to a point with 70 points around it
PS,PP=2.5,70
def phone_art():
    w,h=int((390+2*PP)*PS),int((844+2*PP)*PS);m=np.zeros((h,w),np.uint8)
    def rr(m,x,y,ww,hh,r,v):
        x,y,ww,hh,r=[int(k*PS) for k in(x,y,ww,hh,r)];cv2.rectangle(m,(x+r,y),(x+ww-r,y+hh),v,-1);cv2.rectangle(m,(x,y+r),(x+ww,y+hh-r),v,-1)
        for cx,cy in((x+r,y+r),(x+ww-r,y+r),(x+r,y+hh-r),(x+ww-r,y+hh-r)):cv2.circle(m,(cx,cy),r,v,-1,cv2.LINE_AA)
    sh=m.copy();rr(sh,PP-4,PP+14,398,844,50,255);sh=cv2.GaussianBlur(sh,(0,0),26*PS/2)
    ed=m.copy();rr(ed,PP-9,PP-9,408,862,53,255);sc=m.copy();rr(sc,PP,PP,390,844,44,255);return sh,ed,sc
SH,ED,SC=phone_art()
def phone(im,c,t,v):
    fy,sx,sy,z=v;fx=195;src,s=c.get(t,z,390)
    A=np.float32([[z/PS,0,sx-(fx+PP)*z],[0,z/PS,sy-(fy+PP)*z]]);wa=lambda m:cv2.warpAffine(m,A,(W,H),flags=cv2.INTER_LINEAR if z/PS>.5 else cv2.INTER_AREA)
    x0,x1=max(0,int(sx-(195+PP)*z)),min(W,int(sx+(195+PP)*z)+1)
    a=wa(SH)[:,x0:x1,None].astype(np.float32)*(.42/255);b=im[:,x0:x1].astype(np.float32)*(1-a)
    e=wa(ED)[:,x0:x1,None].astype(np.float32)/255;b=b*(1-e)+np.array([28,35,16],np.float32)*e
    m=wa(SC)[:,x0:x1,None].astype(np.float32)/255;f=cv2.warpAffine(src,np.float32([[z/s,0,sx-fx*z],[0,z/s,sy-fy*z]]),(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE)[:,x0:x1]
    im[:,x0:x1]=np.clip(b*(1-m)+f*m+.5,0,255).astype(np.uint8)
    for et,ex,ey in c.E:
        u=t-et
        if -.22<u<.42:
            a=q(u,-.22,.18)*(1-q(u,.14,.28));r=(25-6*(1-abs(min(1,max(-1,u/.12)))))*z;X,Y=int(sx+(ex-fx)*z),int(sy+(ey-fy)*z);dot(im,X,Y,r,a)
def dot(im,X,Y,r,a):
    k=int(r+8);x0,y0,x1,y1=max(0,X-k),max(0,Y-k),min(W,X+k),min(H,Y+k)
    if x1<=x0 or y1<=y0:return
    m=np.zeros((2*k,2*k),np.uint8);cv2.circle(m,(k,k),int(r),150,-1,cv2.LINE_AA);cv2.circle(m,(k,k),int(r),255,4,cv2.LINE_AA);o=np.zeros((2*k,2*k,3),np.float32);cv2.circle(o,(k,k),int(r),(140,86,36),-1);cv2.circle(o,(k,k),int(r),(255,255,255),4,cv2.LINE_AA)
    al=(m[y0-Y+k:y1-Y+k,x0-X+k:x1-X+k,None]/255.*a).astype(np.float32);rg=im[y0:y1,x0:x1];rg[:]=np.clip(rg*(1-al)+o[y0-Y+k:y1-Y+k,x0-X+k:x1-X+k]*al,0,255).astype(np.uint8)
def arrow():
    n=4;P=np.array([[0,0],[0,31],[7.5,24.5],[12.6,36.2],[18,33.8],[13,22.4],[23,22.4]],np.float32);k=np.zeros((60*n,48*n),np.uint8);i=k.copy();pts=((P+5)*n*1.15).astype(np.int32);cv2.fillPoly(k,[pts],255);cv2.polylines(k,[pts],True,255,int(5*n));cv2.fillPoly(i,[pts],255)
    k,i=[cv2.resize(x,(48,60),interpolation=cv2.INTER_AREA).astype(np.float32)/255 for x in(k,i)];c=np.ones((60,48,3),np.float32)*255*(1-i[:,:,None])+np.array([28,35,16])*i[:,:,None];return (c*k[:,:,None]).astype(np.float32),k[:,:,None]
AR=arrow()
def desk(im,c,t,v,css):
    cx,cy,w=v;z=W/w;src,s=c.get(t,z,css);f=cv2.warpAffine(src,np.float32([[z/s,0,W/2-cx*z],[0,z/s,H/2-cy*z]]),(W,H),flags=cv2.INTER_LINEAR,borderMode=cv2.BORDER_REPLICATE);im[:]=f
    if c.E:
        E=c.E;p=None;a=1
        for i,(et,ex,ey) in enumerate(E):
            a0=(E[i-1][1],E[i-1][2]) if i else (ex+170,ey+150);
            if t<et-.75 and i==0:return
            if t<et:
                x=eio(q(t,et-.75,.62));p=(a0[0]+(ex-a0[0])*x,a0[1]+(ey-a0[1])*x);a=q(t,et-.75,.2) if not i else 1;break
        if p is None:p=E[-1][1:];a=1-q(t,E[-1][0]+1.1,.3)
        for et,ex,ey in E:
            u=t-et
            if 0<=u<.4:dot(im,int(W/2+(ex-cx)*z),int(H/2+(ey-cy)*z),12+34*eo(u/.4),.75*(1-u/.4))
        put(im,AR,W/2+(p[0]-cx)*z-6,H/2+(p[1]-cy)*z-6,a)
P=1350  # where the phone stands
S=[ # from, kind, clip, ground, camera, size
(0,'d','map',None,[(0,0,(1050,425,1100)),(.2,6.2,(1190,500,800))],1600),
(5.25,'p','today','map',[(0,0,(422,P,540,1.17)),(5.6,1.5,(560,P,540,1.72)),(8.3,1.4,(470,P,540,1.3))],390),
(10.0,'p','scout','map',[(0,0,(422,P,540,1.17)),(10.5,1.2,(640,P,560,1.6)),(15.15,1.1,(300,P,540,1.62)),(20.9,1.0,(330,P,540,1.4))],390),
(22.05,'d','climate',None,[(0,0,(800,450,1600)),(23.1,1.6,(900,300,1180)),(26.3,1.3,(1040,330,1080)),(30.5,1.2,(1035,505,1130)),(33.95,1.5,(262,300,700))],1600),
(35.6,'p','walk','room',[(0,0,(422,P,540,1.17)),(37.2,3.4,(380,P,540,1.5)),(44.6,1.3,(500,P,540,1.5)),(49.4,1.2,(422,P,540,1.17))],390),
(51.3,'p','walk2','room',[(0,0,(422,P,540,1.17)),(53.2,1.0,(422,P,540,1.21)),(59.3,3.,(480,P,540,1.42)),(66.6,2.6,(500,P,540,1.5)),(74.6,1.0,(500,P,540,1.42))],390),
(B[0],'p','cal','dark',[(0,0,(422,P,540,1.19)),(B[0],2.9,(300,P,540,1.5))],390),
(B[1],'p','jobs','dark',[(0,0,(422,P,540,1.17)),(B[1]+.5,1.5,(560,P,540,1.42))],390),
(B[2],'p','count','dark',[(0,0,(422,P,540,1.17)),(B[2]+.2,2.6,(440,P,540,1.3))],390),
(B[3],'d','fore',None,[(0,0,(740,416,1480)),(B[3]+.35,1.7,(850,545,900))],1500),
(B[4],'d','water',None,[(0,0,(720,405,1440)),(B[4]+.3,2.4,(720,398,1412))],1440),
(B[5],'d','lever',None,[(0,0,(800,430,1540)),(B[5]+.1,1.5,(1010,345,1120))],1600),
(B[6],'d','end',None,[(0,0,(1050,425,1100)),(B[6],6,(1040,430,1010))],1600)]
def frame(t):
    i=max(j for j,s in enumerate(S) if s[0]<=t);t0,k,n,bg,K,css=S[i];c=clip(n);v=cam(K,t);u=t-t0
    if k=='p':
        im=BG[bg].copy();v[3]*=(1+.0022*u);e=eo(q(u,0,.5))
        if i and S[i-1][1]!='p' or bg=='dark':v[2]+=60*(1-e)
        phone(im,c,t,v)
    else:
        im=np.empty((H,W,3),np.uint8);desk(im,c,t,v,css)
    if t<.5:im[:]=(im*(.0+eo(t/.5))+np.array([30,38,12])*(1-eo(t/.5))).astype(np.uint8)
    for n_,who,tx,a0,z0,pl in O.C:
        if a0-.05<=t<=z0+.2:
            a=eo(q(t,a0-.05,.2))*(1-q(t,z0,.18));o=OV[n_];h,w=o[1].shape[:2];dy=14*(1-eo(q(t,a0-.05,.3)))
            if pl=='low':
                x=(W-w)/2;put(im,o,x,H-h-14+dy,a)
            else:put(im,o,110,(H-h)/2+dy,a)
    if t>101.05:
        a=eio(q(t,101.05,.8));b=cv2.GaussianBlur(cv2.resize(im,(480,270),interpolation=cv2.INTER_AREA),(0,0),.5+7*a);b=cv2.resize(b,(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32);b=b*(1-.62*a)+np.array([230,236,228],np.float32)*.62*a;im=np.clip(im*(1-a)+b*a,0,255).astype(np.uint8) if a<1 else np.clip(b,0,255).astype(np.uint8)
        put(im,END_,0,18*(1-eo(q(t,101.4,.7))),q(t,101.4,.5))
    if t>104.3:im=(im*(1-q(t,104.3,.65))+np.array([30,38,12])*q(t,104.3,.65)).astype(np.uint8)
    return im
if __name__=='__main__':
    m=sys.argv[1]
    if m=='shots':
        for t in map(float,sys.argv[2:]):cv2.imwrite(f'{D}shot_{t:06.2f}.jpg',frame(t),[1,88])
    elif m=='part':
        i,k=int(sys.argv[2]),int(sys.argv[3]);N=int(END*FPS);a,z=N*i//k,N*(i+1)//k
        f=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(FPS),'-i','-','-c:v','libx264','-crf','17','-preset','veryfast','-threads','1','-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-vf','scale=out_color_matrix=bt709',f'{D}p{i}.mp4'],stdin=subprocess.PIPE)
        for j in range(a,z):f.stdin.write(cv2.cvtColor(frame(j/FPS),cv2.COLOR_BGR2RGB).tobytes())
        f.stdin.close();assert f.wait()==0
    else:
        P_=[subprocess.Popen([sys.executable,__file__,'part',str(i),'2']) for i in range(2)];assert all([p.wait()==0 for p in P_])
        open(D+'l.txt','w').write("file 'p0.mp4'\nfile 'p1.mp4'\n");subprocess.run(['ffmpeg','-y','-loglevel','error','-f','concat','-safe','0','-i',D+'l.txt','-c','copy','-movflags','+faststart',D+'silent.mp4'],check=True)
