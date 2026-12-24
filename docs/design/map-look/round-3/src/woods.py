"""python3 woods.py -> woods.js: his woodland as one soft shape with two quiet tones inside, from trees.js (trees.py)."""
import json,numpy as np,cv2
T=json.loads(open('trees.js').read().split('=',1)[1].rstrip(';\n'))[:-15]
K=3;P=330;W,H=(1180+2*P)*K,(700+2*P)*K
def disc(L,m,dx=0,dy=0):
    a=np.zeros((H,W),np.uint8)
    for x,y,r,k in L:cv2.circle(a,(int((x+P+dx*r)*K),int((y+P+dy*r)*K)),int(r*m*K),255,-1)
    return a
el=lambda r:cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(2*r+1,2*r+1))
def edge(a):  # the picture's own border: carry the woods past it
    b=a.copy();q=P*K;b[:q]=b[q+2];b[-q:]=b[-q-3];b[:,:q]=0;b[:,-q:]=255;return b
def path(a,sig,small,eps):
    a=(cv2.GaussianBlur(a.astype(np.float32),(0,0),sig*K)>127).astype(np.uint8);out=[]
    cs,h=cv2.findContours(a,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    for c in cs:
        if cv2.contourArea(c)<small*K*K:continue
        c=c[:,0].astype(float);n=max(8,int(len(c)/K/eps));i=np.linspace(0,len(c),n,endpoint=False).astype(int);g=c[i]/K-P;m=(g+np.roll(g,-1,0))/2
        f=lambda v:('%.1f'%v).replace('.0','').replace('-0','-0') if abs(v)>=.05 else '0'
        d='M'+f(m[-1][0])+' '+f(m[-1][1])
        for p,q in zip(g,m):d+='Q'+f(p[0])+' '+f(p[1])+' '+f(q[0])+' '+f(q[1])
        out.append(d+'Z')
    return ''.join(out)
big=[t for t in T if t[2]>8]
m=disc(T,1.06);m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,el(34*K));m=cv2.morphologyEx(m,cv2.MORPH_OPEN,el(7*K))
# roads, paths, gardens and buildings stay clear
m[:,:int((P+8)*K)]=0;cl=np.zeros_like(m)
for x0,y0,x1,y1 in [(0,166,226,400),(0,398,286,596),(453,60,850,180),(453,180,870,470),(870,200,1062,470),(806,470,1074,700),(1000,235,1104,430)]:cl[(y0+P)*K:(y1+P)*K,(x0+P)*K:(x1+P)*K]=255
cl=cv2.GaussianBlur(cl.astype(np.float32),(0,0),7*K)>127;m[cl]=0;m=(cv2.GaussianBlur(cv2.morphologyEx(m,cv2.MORPH_OPEN,el(6*K)).astype(np.float32),(0,0),12*K)>127).astype(np.uint8)*255;m=edge(m)
cv2.ellipse(m,(int((170+P)*K),int((682+P)*K)),(80*K,34*K),0,0,360,255,-1);m=(cv2.GaussianBlur(m.astype(np.float32),(0,0),3*K)>127).astype(np.uint8)*255
n,lb,st,_=cv2.connectedComponentsWithStats(255-m)
for i in range(1,n):
    if st[i,4]<26000*K*K:m[lb==i]=255
i1=cv2.erode(m,el(9*K));i1=(cv2.GaussianBlur(i1.astype(np.float32),(0,0),9*K)>118).astype(np.uint8)*255  # the crown of the wood, lighter, well inside its edge
i3=cv2.erode(m,el(24*K));i3=(cv2.GaussianBlur(i3.astype(np.float32),(0,0),14*K)>112).astype(np.uint8)*255
o={'edge':path(m,8,2500,20)}
if 0:o={'edge':path(m,8,2500,20),'mid':path(edge(i1),9,2500,16),'deep':path(edge(i3),8,900,12)}
open('woods.js','w').write('const WOODS='+json.dumps(o)+';\n');print({k:len(v) for k,v in o.items()})
