"""Crops as they stand in a bed, seen from above, grown leaf by leaf and lit in Blender (pip install bpy).
   python3 grow.py <out folder> [size] [samples] [kinds,…] [seeds]"""
import bpy, sys, os, math, numpy as np
OUT=sys.argv[1]; SIZE=int(sys.argv[2]) if len(sys.argv)>2 else 320; SAMPLES=int(sys.argv[3]) if len(sys.argv)>3 else 48
rgb=lambda h: np.array([int(h[i:i+2],16)/255 for i in (1,3,5)])
lin=lambda c: np.where(c<=.04045,c/12.92,((c+.055)/1.055)**2.4)
smooth=lambda a,b,x: (lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
PARTS=[]
def add(v,f,c,mat='leaf'): PARTS.append((v,f,c,mat))
def grid(nu,nv): i=np.arange((nu-1)*(nv-1)).reshape(nu-1,nv-1); r,q=np.divmod(i.ravel(),nv-1); a=r*nv+q; return np.stack([a,a+1,a+nv+1,a+nv],1)
def noise(r,n=5):
    k=r.uniform(-1,1,(n,2))*3.2+np.sign(r.uniform(-1,1,(n,2))); p=r.uniform(0,6.28,n); return lambda x,y: sum(np.sin(k[i,0]*x+k[i,1]*y+p[i]) for i in range(n))/n
WIDE={
 'round':lambda t: np.power(np.sin(np.pi*np.clip(.05+.95*t,0,1)**.8),.55)*(.55+.5*t),
 'fan':  lambda t: np.sqrt(np.clip(1-((t-.62)/.4)**2,0,1))*(t>.62)+(t<=.62)*(.16+.84*smooth(0,.62,t)),
 'long': lambda t: np.power(np.sin(np.pi*np.clip(.04+.96*t,0,1)),.7)*(.8+.2*t),
 'spoon':lambda t: np.where(t<.34,.07+.03*t,np.power(np.sin(np.pi*np.clip((t-.34)/.66,0,1)**.8),.62)+.07*(1-t)),
 'heart':lambda t: np.where(t<.24,.035,np.power(np.sin(np.pi*np.clip((t-.24)/.76,0,1)**.58),.8)),
 'point':lambda t: np.where(t<.12,.05,np.power(np.sin(np.pi*np.clip((t-.12)/.88,0,1)**.62),.85)),
}
CALM=dict(frill=.72,waves=.6,teeth=.6,veins=.3,leaves=.8)   # a plant is seen at about 40 pixels: shape, midrib and light tell it, and the rest is noise
few=lambda n: max(3,round(n*CALM['leaves']))
def leaf(r,o,turn,L,W,rise,droop,z0,c0,c1,at=(0,0),NU=56,NV=37,roll=0):
    """One leaf from the plant's middle outward. rise: how steep it leaves the crown, in radians; droop: how much of that it loses by the tip."""
    t=np.linspace(0,1,NU)[:,None]; s=np.linspace(-1,1,NV)[None,:]; T=np.repeat(t,NV,1); S=np.repeat(s,NU,0)
    pitch=rise-droop*T; dt=1/(NU-1); X=np.cumsum(np.cos(pitch)*dt,0)*L; Z=np.cumsum(np.sin(pitch)*dt,0)*L
    f=WIDE[o['shape']](T); lob=o.get('lobes',0)
    if lob: f=f*(1-lob*np.abs(np.sin(np.pi*(T*o.get('nl',3.5)+.12)))**2.2*smooth(.1,.3,T)*(1-smooth(.86,1,T)))
    jag=o.get('jag',0)*CALM['teeth']
    if jag: f=f*(1+jag*(np.abs(((T*o.get('nj',12))%1)-.5)*2-.5)*smooth(.1,.3,T))
    side=S*f*W; bend=(r.random()-.5)*o.get('bend',.35); Y=side*np.cos(o.get('cup',.35)*np.abs(S))+bend*L*T*T
    n1=noise(r); n2=noise(r,7); A=np.abs(S)
    ruf=o.get('ruffle',.1)*CALM['frill']; fr=o.get('waves',6)*CALM['waves']
    ph=r.uniform(0,6.28,4); sgn=np.where(S<0,0,1)
    wave=np.sin(T*fr*6.28+ph[0]+sgn*ph[1])*.62+np.sin(T*fr*2.3*6.28+ph[2]+sgn*ph[3])*.38
    edge=np.power(A,2.4)*smooth(.12,.4,T)*(.75+.35*T)
    Zz=Z+o.get('cup',.35)*A*A*f*W*.7+wave*edge*ruf*W*1.2-.03*W*(1-A)**6
    Y=Y+np.sign(S)*np.cos(T*fr*6.28*1.1+ph[1])*edge*ruf*W*.35; X=X+np.sin(T*fr*6.28*.9+ph[3])*edge*ruf*W*.4*T
    # the tip has its own ruffle
    tip=smooth(.8,1,T); Zz=Zz+tip*np.sin(S*fr*1.1+ph[2])*ruf*W*.55; X=X+tip*np.cos(S*fr*1.3+ph[0])*ruf*W*.35
    nv=o.get('veins',6); q=(T-A*.33*np.minimum(1,W/L*2.2))*nv; vd=np.abs((q%1)-.5)*2; side_v=smooth(.80,1,vd)*smooth(.04,.16,A)*(1-smooth(.75,1,A))*smooth(.08,.2,T)*CALM['veins']
    mid=np.exp(-(A*f/o.get('mid',.055))**2)*(1-.55*T)
    pil=o.get('pillow',.05)*CALM['veins']; Zz=Zz+pil*W*(-(side_v*.8)+.45*n2(T*9,S*5))*smooth(.1,.3,T)+mid*W*.02
    # colors: from the heart out, the midrib and side veins, blotches, and a rim of another color where it has one
    g=np.clip(smooth(.0,.85,T)*.75+.25*A+.05*n1(T*3,S*2),0,1)[...,None]; C=c0*(1-g)+c1*g
    rib=rgb(o.get('rib','#dfe9b4')); C=C*(1-(mid*o.get('ribs',.8))[...,None])+rib*(mid*o.get('ribs',.8))[...,None]
    C=C*(1-(side_v*o.get('vein',.3))[...,None])+rib*(side_v*o.get('vein',.3))[...,None]
    if 'rim' in o: e=(np.clip(smooth(.45,1,np.maximum(A*smooth(.2,.5,T),smooth(.55,1,T)))+.25*n1(T*5,S*4)*smooth(.3,.6,T),0,1)*o.get('rims',.9))[...,None]; C=C*(1-e)+rgb(o['rim'])*e
    C=np.clip(C*(1+.02*n2(T*14,S*8))[...,None],0,1)
    if roll: Yr=Y*np.cos(roll)-Zz*np.sin(roll)*0; Zz=Zz+Y*np.sin(roll); Y=Yr
    ca,sa=math.cos(turn),math.sin(turn); V=np.stack([X*ca-Y*sa+at[0],X*sa+Y*ca+at[1],Zz+z0],-1).reshape(-1,3)
    add(V,grid(NU,NV),C.reshape(-1,3))
def ball(at,q,color,shade=None,squash=1,mat='fruit',n=28,bump=0,r=None,stretch=(1,1),turn=0):
    u=np.linspace(0,np.pi,n)[:,None]; w=np.linspace(0,2*np.pi,2*n)[None,:]; x=np.sin(u)*np.cos(w); y=np.sin(u)*np.sin(w); z=np.cos(u)*np.ones_like(w); k=1
    if bump: m=noise(r,9); k=1+bump*m(x*4,y*4+z*3)
    P=np.stack([x*k*q*stretch[0],y*k*q*stretch[1],z*k*q*squash],-1).reshape(-1,3); ca,sa=math.cos(turn),math.sin(turn); P=np.stack([P[:,0]*ca-P[:,1]*sa,P[:,0]*sa+P[:,1]*ca,P[:,2]],1)+np.array(at)
    g=((1-z)/2).reshape(-1,1); C=color*(1-g*.5)+(shade if shade is not None else color*.6)*g*.5; add(P,grid(n,2*n),np.clip(C,0,1),mat)
def tube(P,R,C,mat='leaf',n=8):
    """A stalk along points P with radii R."""
    P=np.asarray(P,float); D=np.gradient(P,axis=0); D/=np.linalg.norm(D,axis=1,keepdims=True)+1e-9; up=np.array([.13,.21,.97]); A=np.cross(D,up); A/=np.linalg.norm(A,axis=1,keepdims=True)+1e-9; B=np.cross(D,A)
    w=np.linspace(0,2*np.pi,n); V=(P[:,None]+np.asarray(R)[:,None,None]*(A[:,None]*np.cos(w)[None,:,None]+B[:,None]*np.sin(w)[None,:,None])).reshape(-1,3); add(V,grid(len(P),n),np.repeat(np.asarray(C),n,0),mat)
def rosette(r,o):
    turn=r.uniform(0,6.28)
    for k,(n,L,W,rise,droop,z0,c0,c1) in enumerate(o['rings']):
        n=few(n) if n>5 else n; W*=1.12; turn+=math.pi/n+r.random()*.3
        for i in range(n): leaf(r,o,turn+i/n*6.283+(r.random()-.5)*.22,L*r.uniform(.92,1.06),W*r.uniform(.92,1.08),rise+r.uniform(-.06,.06),droop+r.uniform(-.08,.08),z0+r.random()*.012,rgb(c0),rgb(c1),roll=(r.random()-.5)*.35)
def dome(r,n,l,o,c0,c1,h=.42,reach=.74,lift=.35):
    """Many small leaves over a round plant: the outer ones lie, the middle ones stand."""
    n=round(n*.6); l*=1.22
    for i in range(n):
        d=math.sqrt((i+.5)/n); a=i*2.39996+r.uniform(-.25,.25); k=(1-d)[()] if hasattr(d,'item') else 1-d; g=.25+.75*k; q=r.uniform(.9,1.12)
        leaf(r,o,a+r.uniform(-.5,.5),l*q,l*o.get('wide',.42)*q,lift+.5*k,.9,h*(1-d*d)+r.uniform(-.02,.03),rgb(c0[0])*(1-k)+rgb(c0[1])*k,rgb(c1[0])*(1-k)+rgb(c1[1])*k,at=((d*reach-.42*l)*math.cos(a),(d*reach-.42*l)*math.sin(a)),NU=26,NV=19,roll=r.uniform(-.3,.3))
def under(R,c='#1f4a28',z=-.05):
    w=np.linspace(0,2*np.pi,40); q=np.linspace(0,R,4); V=np.stack([np.outer(q,np.cos(w)),np.outer(q,np.sin(w)),np.full((4,40),z)],-1).reshape(-1,3); add(V,grid(4,40),np.repeat(rgb(c)[None],160,0))
def hang(r,places,L,q,color,shade,prof,z=.44,**k):
    """Fruit where a plant carries it: no two at the same turn, one half under a leaf."""
    m=r.uniform(-.25,.25)
    for x,y,a,f in places: a+=m+r.uniform(-.2,.2); fruit(r,(x*math.cos(m)-y*math.sin(m),x*math.sin(m)+y*math.cos(m),z+r.uniform(-.02,.03)),a,L*f,q*(.35+.65*f),rgb(color),rgb(shade),prof,**k)
def crown(r,n,R,c,shade,q): ball((0,0,q*.4),q,rgb(c),rgb(shade),.8)
def compound(r,turn,L,n,o,z0,rise,droop,c0,c1,size=.34,end=1.1):
    """A leaf of leaflets on a stalk: tomato, bean, squash's cousins."""
    t=np.linspace(0,1,12); pitch=rise-droop*t; x=np.concatenate([[0],np.cumsum(np.cos(pitch))[:-1]])/12*L; z=np.concatenate([[0],np.cumsum(np.sin(pitch))[:-1]])/12*L+z0
    P=np.stack([x*math.cos(turn),x*math.sin(turn),z],1); tube(P,np.linspace(.022,.01,12),np.repeat(rgb(o.get('rib','#a9c47a'))[None],12,0))
    for i in range(n):
        j=int(4+7*i/n)
        for s in(-1,1): leaf(r,o,turn+s*r.uniform(.85,1.1),L*size*r.uniform(.85,1.1),L*size*.32,.1,.5,P[j][2],c0,c1,at=P[j][:2],NU=30,NV=21,roll=s*.2)
    leaf(r,o,turn+r.uniform(-.1,.1),L*size*end,L*size*end*.36,-.05,.4,P[-1][2],c0,c1,at=P[-1][:2],NU=34,NV=23)
def frond(r,turn,L,z0,rise,droop,c,w=.32,n=11,thick=.011):
    n=round(n*.62); thick*=1.7
    t=np.linspace(0,1,14); pitch=rise-droop*t; x=np.concatenate([[0],np.cumsum(np.cos(pitch))[:-1]])/14*L; z=np.concatenate([[0],np.cumsum(np.sin(pitch))[:-1]])/14*L+z0; b=(r.random()-.5)*.35
    P=np.stack([x*math.cos(turn)-b*x*x*math.sin(turn),x*math.sin(turn)+b*x*x*math.cos(turn),z],1); tube(P,np.linspace(.02,.006,14),np.repeat(c[None],14,0),n=5)
    for i in range(n):
        f=.3+.68*i/n; p=np.array([np.interp(f,t,P[:,k]) for k in range(3)]); l=L*w*math.sin(math.pi*(.25+.72*(f-.3)/.7))
        for s in(-1,1):
            a=turn+b*2*f+s*r.uniform(.7,.95); d=np.array([math.cos(a),math.sin(a),r.uniform(.0,.25)]); e=p+d*l; tube([p,(p+e)/2,e],[thick,thick*.8,thick*.4],np.repeat((c*r.uniform(.85,1.15))[None],3,0),n=4)
            for q in(.35,.55,.75,.92):
                for s2 in(-1,1): a2=a+s2*.75; m=p+d*l*q; e2=m+np.array([math.cos(a2),math.sin(a2),r.uniform(-.1,.3)])*l*.36*(1.2-q*.6); tube([m,e2],[thick*.75,thick*.35],np.repeat(np.clip(c*r.uniform(.9,1.25),0,1)[None],2,0),n=4)
def blossom(r,at,R,c0,c1,eye,rows=((14,1,.0),(12,.76,.3),(9,.5,.65))):
    o=dict(shape='long',ruffle=.05,waves=2,veins=0,vein=0,ribs=.05,rib=c1,cup=.25,pillow=0,bend=.1)
    for n,l,rise in rows:
        tn=r.uniform(0,6)
        for i in range(n): leaf(r,o,tn+i/n*6.283,R*l,R*l*.24,rise,.3,at[2]+rise*.05*R,rgb(c0),rgb(c1),at=at[:2],NU=16,NV=11)
    ball((at[0],at[1],at[2]+.1*R),R*.2,rgb(eye),None,.6,'fruit',16,.12,r)

LET=dict(shape='fan',ruffle=.17,waves=4,veins=5,pillow=.06,cup=.45,vein=.3,mid=.06,rib='#eef5c4')
def lettuce(r):  rosette(r,{**LET,'rings':[(7,.98,.52,.28,.55,0,'#8fc94a','#4c9f2b'),(6,.80,.50,.55,.65,.04,'#a9d95a','#6dbb36'),(6,.60,.40,.82,.65,.10,'#cbe97a','#95d24d'),(5,.38,.28,1.1,.55,.17,'#f1f8bd','#cbea84')]})
def redleaf(r):  rosette(r,{**LET,'rim':'#8a2138','rims':.95,'rings':[(7,.98,.52,.28,.55,0,'#7f9a45','#7a2036'),(6,.80,.50,.55,.65,.04,'#93b04f','#8c2b40')]}); rosette(r,{**LET,'rim':'#a8465a','rims':.8,'rings':[(6,.60,.40,.82,.65,.10,'#c3da76','#a04a58')]}); rosette(r,{**LET,'rings':[(5,.37,.27,1.1,.55,.17,'#f1f8bd','#cbea84')]})
def oakleaf(r):  rosette(r,{**LET,'shape':'round','lobes':.5,'nl':3.4,'ruffle':.1,'waves':3,'rings':[(8,.98,.38,.30,.55,0,'#96cc50','#4c9c2f'),(7,.78,.34,.6,.6,.05,'#b2db62','#71b93e'),(6,.56,.27,.85,.6,.11,'#d2ec82','#a0d554'),(5,.35,.19,1.1,.5,.16,'#f1f8bd','#cbea84')]})
def romaine(r):  rosette(r,{**LET,'shape':'long','ruffle':.09,'waves':3,'mid':.1,'ribs':1,'rib':'#f1f6d6','rings':[(7,.98,.36,.42,.5,0,'#93c553','#358a35'),(6,.78,.32,.72,.55,.05,'#acd460','#56a63e'),(5,.56,.26,.95,.5,.11,'#cfe783','#86c350'),(4,.35,.18,1.15,.4,.17,'#f1f8bd','#c6e47c')]})
BRA=dict(shape='round',ruffle=.10,waves=3,veins=6,pillow=.05,cup=.55,vein=.55,mid=.06,rib='#dfeadb',ribs=.9)
def wrap(r,turn,q,z0,reach,c0,c1,NU=56,NV=57):
    """A leaf closed over the head: from low on one side across the top, its edge a little loose."""
    T=np.repeat(np.linspace(0,1,NU)[:,None],NV,1); S=np.repeat(np.linspace(-1,1,NV)[None],NU,0); f=np.power(np.sin(np.pi*np.clip(.06+.90*T,0,1)),.5); lat=-1.35+T*(1.35+reach*.75); lon=S*f*1.15; A=np.abs(S)
    n1=noise(r); e=np.maximum(smooth(.75,1,A),smooth(.86,1,T)); q=q*(1+.035*e+.012*n1(T*6,S*5)*e); x=np.sin(lat)*np.cos(lon); y=np.sin(lon)*np.ones_like(lat); z=np.cos(lat)*np.cos(lon); x=-x*-1
    v=(T-A*.3)*6; vd=np.abs((v%1)-.5)*2; side=smooth(.86,1,vd)*smooth(.03,.12,A)*(1-smooth(.7,.98,A)); mid=np.exp(-(A*f/.05)**2)*(1-.6*T); g=(np.clip(1-T+.15*n1(T*3,S*3),0,1))[...,None]; C=rgb(c0)*(1-g)+rgb(c1)*g; k=np.clip(mid*.9+side*.5+.35*smooth(.93,1,np.maximum(A,T)),0,1)[...,None]; C=C*(1-k)+rgb('#e6f0d6')*k
    ca,sa=math.cos(turn),math.sin(turn); add(np.stack([(x*ca-y*sa)*q,(x*sa+y*ca)*q,z*q*.85+z0],-1).reshape(-1,3),grid(NU,NV),C.reshape(-1,3))
def cabbage(r):
    rosette(r,{**BRA,'rings':[(7,.98,.47,.22,.45,0,'#8fb8a0','#3f7d68'),(6,.80,.45,.5,.7,.03,'#9cc3a6','#549178')]}); q=.44
    o={**BRA,'cup':1.0,'ruffle':.05,'vein':.6}
    a0=r.uniform(0,6); ball((0,0,.24),q*.97,rgb('#cfe3b4'),rgb('#7fae86'),.85,'leaf',40,.01,r)
    for i in range(4): wrap(r,a0+i*1.75,q*(1.0+.022*i),.24,(.95,1.05,.85,.62)[i],('#a3c99c','#afd1a2','#bcd9aa','#cbe2b4')[i],('#7fb08b','#8bb892','#98c398','#a8cd9f')[i])
def heads(r,c0,c1,crownc,shade,size,n,bump):
    rosette(r,{**BRA,'shape':'long','lobes':.12,'ruffle':.16,'waves':4,'rings':[(8,.98,.34,.32,.5,0,'#7fae93','#2f6e59'),(7,.8,.32,.62,.6,.04,'#8fbb9a','#417f66')]})
    for i in range(n):
        a=i*2.39996; d=size*math.sqrt(i/n)*.98; q=size*(1.32/math.sqrt(n))*(1-.18*d/size)*r.uniform(.9,1.1); ball((d*math.cos(a),d*math.sin(a),.36+.24*math.sqrt(max(0,1-(d/size)**2*.9))),q,rgb(crownc)*r.uniform(.93,1.05),rgb(shade),.9,'curd',18,bump,r)
def broccoli(r): under(.45);heads(r,0,0,'#5c9150','#1f4a30',.48,60,.24)
def cauliflower(r): under(.45);heads(r,0,0,'#e6dfc2','#b3a878',.50,46,.22)
def kale(r): under(.45);rosette(r,dict(shape='long',ruffle=.27,waves=9,veins=7,pillow=.10,cup=.3,vein=.3,mid=.06,rib='#cfe0b8',ribs=.95,jag=.05,nj=22,rings=[(9,.98,.30,.32,.5,0,'#6ba377','#246650'),(8,.82,.29,.6,.6,.04,'#78b080','#32775a'),(7,.62,.24,.9,.55,.09,'#8ec08a','#4a9068'),(6,.38,.16,1.15,.4,.14,'#b4d796','#74b275')]))
def lacinato(r): rosette(r,dict(shape='long',ruffle=.06,waves=9,veins=14,pillow=.22,cup=.3,vein=.1,mid=.09,rib='#b9cfae',ribs=1,rings=[(10,.98,.17,.36,.5,0,'#4f7d66','#16453a'),(8,.82,.16,.66,.55,.04,'#5b8a6e','#1f5344'),(7,.58,.13,.95,.5,.09,'#77a37d','#356b53')]))
def chard(r):
    under(.45)
    c=['#e0284a','#f2a51d','#f05a35'][int(r.integers(3))]
    rosette(r,dict(shape='spoon',ruffle=.2,waves=4,veins=6,pillow=.16,cup=.35,vein=.55,mid=.13,rib=c,ribs=1.3,rings=[(7,.98,.33,.36,.5,0,'#3f8a43','#1b5a31'),(6,.76,.29,.7,.55,.05,'#54a04c','#28713a'),(4,.48,.2,1.0,.45,.1,'#7dbb5c','#439247')]))
def root(r,c,shade,q): ball((.02,-.02,.05),q,rgb(c),rgb(shade),.75,'fruit',36,.02,r)
def beet(r):     rosette(r,dict(shape='spoon',ruffle=.13,waves=4,veins=6,pillow=.09,cup=.35,vein=.6,mid=.1,rib='#b01f4e',ribs=1.2,rings=[(6,.98,.27,.30,.5,.1,'#4f8a45','#1f5632'),(5,.8,.25,.55,.55,.13,'#5d9a4c','#2c693a')])); root(r,'#a3214f','#4f0d28',.27)
def radish(r):   rosette(r,dict(shape='spoon',lobes=.3,nl=3,ruffle=.14,waves=4,veins=5,pillow=.08,cup=.3,vein=.35,mid=.07,rib='#dcebb6',ribs=.9,rings=[(6,.98,.26,.26,.5,.1,'#83bb58','#3d8638'),(5,.76,.23,.5,.5,.13,'#92c661','#4e9a41')])); root(r,'#e5274f','#8f0f30',.30)
def turnip(r):   rosette(r,dict(shape='spoon',lobes=.35,nl=3,ruffle=.12,waves=4,veins=5,pillow=.06,cup=.3,vein=.35,mid=.07,rib='#dcebb6',ribs=.9,rings=[(6,.98,.26,.26,.5,.1,'#83bb58','#3d8638'),(5,.76,.23,.5,.5,.13,'#92c661','#4e9a41')])); root(r,'#e9e6d6','#a9b48a',.33)
def carrot(r):
    under(.5)
    for n,l,rise,c in((11,1.02,.35,'#2f7d3a'),(10,.86,.65,'#46963f'),(8,.62,.95,'#68b04b')):
        a=r.uniform(0,6)
        for i in range(n): frond(r,a+i/n*6.283+r.uniform(-.15,.15),l*r.uniform(.88,1.04),.05,rise,.6,rgb(c),thick=.015)
    for x,y,a,f in((-.19,.03,-.92,.94),(.0,-.02,-.75,1.06),(.18,-.0,-.6,.9)): fruit(r,(x,y,.62),a+r.uniform(-.06,.06),.95*f,.105*f,rgb('#ef7613'),rgb('#9c3a03'),HORN,.02,stem='#5fa045',sl=.16)
def fernleaf(r): 
    for n,l,rise,c in((10,1.0,.3,'#2f7d3a'),(9,.84,.6,'#469a40'),(8,.62,.9,'#68b34b'),(6,.38,1.1,'#8cc85c')):
        a=r.uniform(0,6)
        for i in range(n): frond(r,a+i/n*6.283+r.uniform(-.15,.15),l*r.uniform(.88,1.04),.02,rise,.55,rgb(c),.36,9,.016)
def parsley(r):
    under(.6); dome(r,64,.3,dict(shape='fan',jag=.35,nj=4,lobes=.3,nl=2.4,ruffle=.3,waves=3,veins=3,pillow=.05,vein=.2,rib='#b9dc8a',cup=.1,wide=.52),('#3f8c3a','#63ad48'),('#256f30','#4b9c43'))
def onion(r):
    for i in range(16):
        a=i*2.4+r.uniform(-.2,.2); l=r.uniform(.72,1.02); rise=r.uniform(.45,1.05); t=np.linspace(0,1,16); pitch=rise-r.uniform(.5,1.1)*t; x=np.cumsum(np.cos(pitch))/16*l; z=np.cumsum(np.sin(pitch))/16*l; b=r.uniform(-.35,.35)
        P=np.stack([x*math.cos(a)-b*x*x*math.sin(a),x*math.sin(a)+b*x*x*math.cos(a),z],1)+np.array([r.uniform(-.09,.09),r.uniform(-.09,.09),0]); g=smooth(.05,.4,t)[:,None]; c=rgb(['#3f8f4c','#2f7d45','#57a354'][i%3]); C=rgb('#eef2d4')*(1-g)+c*g; tube(P,.062*np.sqrt(np.clip(1-t**3,0,1))+.004,C,'leaf',10)
    for i in range(7): a=i*2.4; ball((.1*math.sqrt(i)*math.cos(a)*.6,.1*math.sqrt(i)*math.sin(a)*.6,.02),.07,rgb('#f7f6e6'),rgb('#d5dcb0'),1)
def spinach(r): under(.45);rosette(r,dict(shape='spoon',ruffle=.05,waves=2,veins=5,pillow=.14,cup=.4,vein=.25,mid=.06,rib='#b9dc8c',ribs=.7,rings=[(7,.98,.34,.28,.5,0,'#4d9a48','#17602f'),(7,.78,.31,.55,.55,.04,'#5caa4e','#24763a'),(6,.54,.24,.85,.5,.08,'#7cc05c','#3a9144'),(4,.32,.15,1.1,.4,.12,'#a4d574','#5fad4e')]))
def basil(r):    rosette(r,dict(shape='point',ruffle=.03,waves=2,veins=5,pillow=.13,cup=-.35,vein=.3,mid=.05,rib='#b7e07e',ribs=.6,bend=.15,rings=[(4,.98,.36,.25,.5,0,'#57ab3f','#25752a'),(4,.88,.34,.4,.6,.05,'#63b844','#2f8630'),(4,.66,.27,.55,.7,.12,'#76c74e','#409a38'),(4,.44,.19,.75,.7,.18,'#93d95f','#57b145'),(4,.24,.11,.95,.6,.23,'#b5e97a','#7ccb57')]))
VINE=dict(shape='point',jag=.42,nj=4.5,lobes=.18,nl=2.5,ruffle=.12,waves=2,veins=5,pillow=.08,cup=-.25,vein=.3,mid=.045,rib='#a8c97b',ribs=.7)
def vines(r,o,c,n=3,size=.42):
    for k,(m,l,rise,z) in enumerate(((7,1.0,.25,0),(6,.78,.5,.08),(5,.5,.8,.16))):
        a=r.uniform(0,6)
        for i in range(m): compound(r,a+i/m*6.283,l*r.uniform(.9,1.05),n,o,z,rise,.75,rgb(c[k][0]),rgb(c[k][1]),size)
G3=(('#4f9440','#1f5f2e'),('#5fa648','#2b7236'),('#7cbd58','#42913f'))
def fruit(r,at,turn,L,q,color,shade,prof,bend=0,lobes=0,depth=.08,tilt=0,streak=None,stem='#7fa84a',sl=.22,flat=.92,n=40,m=36):
    t=np.linspace(0,1,n); w=np.linspace(0,2*np.pi,m); x=(t-.5)*L; b=bend*L*(4*(t-.5)**2-1); R=q*prof(t); ph=r.uniform(0,6)
    lob=1-depth*(1-np.abs(np.cos(lobes*w/2+ph)))[None,:]**1.5 if lobes else np.ones((1,m))
    Y=b[:,None]+R[:,None]*np.cos(w)[None]*lob; Zf=R[:,None]*np.sin(w)[None]*lob*flat; Xf=np.repeat(x[:,None],m,1); ct,st=math.cos(tilt),math.sin(tilt); Xt=Xf*ct-Zf*st; Zt=Xf*st+Zf*ct; ca,sa=math.cos(turn),math.sin(turn)
    V=np.stack([Xt*ca-Y*sa+at[0],Xt*sa+Y*ca+at[1],Zt+at[2]],-1).reshape(-1,3); g=((1-np.sin(w)[None])/2)*np.ones((n,1)); C=color*(1-g[...,None]*.55)+shade*g[...,None]*.55
    if streak is not None: k=(np.clip(np.sin(w*9+ph)*.5+.5,0,1)**2)[None,:,None]*.55*np.ones((n,1,1)); C=C*(1-k)+streak*k
    neck=smooth(.93,1,1-t)[:,None,None]*.0; add(V,grid(n,m),np.clip(C,0,1).reshape(-1,3),'fruit')
    p0=np.array([(-.5*L),b[0]]); P=[]
    for i in range(6): u=i/5; X0=p0[0]-u*sl*L*.9; Y0=p0[1]+u*u*sl*L*.5; P.append([(X0*ct)*ca-Y0*sa+at[0],(X0*ct)*sa+Y0*ca+at[1],at[2]+X0*st+u*.03])
    tube(P,np.linspace(q*.2,q*.13,6),np.repeat(rgb(stem)[None],6,0),'leaf',10)
    cap=np.array([[P[0][0],P[0][1],P[0][2]]]); ball(P[0],q*.36,rgb(stem),None,.6,'leaf',12,.15,r)
BELL=lambda t: np.power(np.clip(1-np.abs((t-.36)/.64)**2.6*(t>.36)-np.abs((.36-t)/.4)**3*(t<=.36),0,1),.55)*(1-.16*t)
HORN=lambda t: np.power(np.clip(t*9,0,1),.5)*np.power(np.clip(1-t,0,1),.62)*1.05
CUKE=lambda t: np.power(np.clip(1-np.abs(2*t-1)**4,0,1),.5)
EGG =lambda t: np.power(np.clip(1-np.abs((t-.6)/.4)**2.3*(t>.6)-np.abs((.6-t)/.68)**2.6*(t<=.6),0,1),.55)
ZUCH=lambda t: np.power(np.clip(1-np.abs(2*t-1)**5,0,1),.5)*(.72+.28*t)
def star(r,p,q):
    o=dict(shape='long',ruffle=0,veins=0,vein=0,ribs=0,pillow=0,cup=.1,bend=.1)
    for i in range(6): leaf(r,o,i*1.047+r.random()*.3,q*.62,q*.12,.35,.9,p[2]+q*.93,rgb('#6aa648'),rgb('#3e8a37'),at=p[:2],NU=10,NV=5)
def tomato(r):
    under(.45)
    vines(r,VINE,G3)
    for x,y,q,z in((-.2,-.12,.22,.44),(.23,-.17,.2,.42),(.03,.2,.23,.46),(-.4,.2,.17,.34),(.42,.18,.18,.34)): p=(x+r.uniform(-.03,.03),y+r.uniform(-.03,.03),z); ball(p,q,rgb('#ee3320'),rgb('#a3140c'),.88); star(r,p,q)
def cherry(r):
    under(.45)
    vines(r,VINE,G3)
    for i in range(13): a=i*2.4; d=.13*math.sqrt(i)+.02; p=(d*math.cos(a),d*math.sin(a),.46-.1*d); q=r.uniform(.1,.12); ball(p,q,rgb(['#ef3a1f','#f04a22','#e92d22','#f7931e'][i%4]),rgb('#a3140c'),.95); star(r,p,q)
def pepper(r):
    under(.5); rosette(r,dict(shape='point',ruffle=.05,waves=2,veins=5,pillow=.08,cup=-.2,vein=.3,mid=.045,rib='#a9d47f',ribs=.6,rings=[(9,.98,.27,.25,.6,0,'#4e9a40','#1f682d'),(8,.76,.24,.5,.7,.08,'#5cab48','#2c7c36'),(7,.5,.19,.8,.7,.16,'#7ac258','#419743')]))
    hang(r,((-.3,.2,2.5,1),(.32,.12,.5,.95),(-.02,-.34,-1.3,1.05)),.44,.175,'#dd2a18','#72100a',BELL,bend=.03,lobes=4,depth=.2)
def eggplant(r):
    under(.5); rosette(r,dict(shape='point',ruffle=.1,waves=2,veins=5,pillow=.08,cup=-.2,vein=.35,mid=.06,rib='#b59ac0',ribs=.8,rings=[(8,.98,.36,.25,.6,0,'#6aa05a','#2f6b3c'),(7,.74,.31,.5,.7,.08,'#79b064','#3f7f47'),(5,.42,.18,.9,.6,.18,'#93c478','#559755')]))
    hang(r,((-.32,.16,2.2,1),(.26,-.26,-.6,1.08)),.68,.165,'#472060','#160722',EGG,bend=.06,stem='#6d8f4d')
BIG=dict(shape='heart',jag=.16,nj=7,ruffle=.14,waves=3,veins=5,pillow=.09,cup=.25,vein=.4,mid=.05,rib='#bcd98f',ribs=.8)
def cucumber(r):
    under(.5); rosette(r,{**BIG,'rings':[(6,1.0,.44,.22,.45,0,'#66ab4c','#2c7836'),(6,.74,.36,.5,.6,.1,'#79bd55','#3d8f3d'),(4,.42,.24,.8,.6,.2,'#9ad368','#59ab49')]})
    hang(r,((-.3,-.1,1.2,1),(.3,.06,1.75,.92)),.86,.1,'#2c742e','#0f3a19',CUKE,z=.52,bend=.07,lobes=7,depth=.08,streak=rgb('#79b65a'),sl=.1)
    blossom(r,(-.02,.42,.5),.17,'#ffd21c','#ffc107','#e79a00',((5,1,.3),(5,.7,.7)))
def squash(r):
    under(.5); rosette(r,{**BIG,'rings':[(6,1.0,.48,.24,.45,0,'#5fa34f','#27703a'),(5,.76,.4,.5,.6,.1,'#73b558','#378540'),(4,.42,.24,.85,.6,.2,'#97cf6d','#5aa84d')]})
    hang(r,((-.28,-.12,.95,1),(.26,-.22,2.0,.85)),.78,.115,'#f3b213','#9b6003',ZUCH,z=.5,bend=.04,lobes=6,depth=.05,stem='#5f8f3d',sl=.16)
    blossom(r,(.12,.36,.5),.22,'#ffc21c','#ff9f0a','#e79a00',((5,1,.5),(5,.6,.9)))
def bean(r):
    under(.6); dome(r,30,.5,dict(shape='heart',ruffle=.05,waves=2,veins=5,pillow=.07,cup=-.2,vein=.35,mid=.04,rib='#b3d884',ribs=.6,wide=.42),('#4f9c40','#72bb52'),('#2b7a36','#4c9f45'),.36,.62)
    for x,y,a,f in((-.34,-.22,.5,1),(-.26,-.34,.32,.9),(.3,.3,.75,1),(.42,.2,.95,.85),(.12,-.44,2.3,.9),(-.2,.42,2.6,1)):
        a+=r.uniform(-.25,.25); t=np.linspace(-1,1,20); l=.27*f; X=t*l; Y=.07*t*t; c,sn=math.cos(a),math.sin(a); tube(np.stack([X*c-Y*sn+x,X*sn+Y*c+y,.60-.05*t*t],1),.036*np.sqrt(np.clip(1-t**6,0,1))*(1+.12*np.cos(t*17))+.003,np.repeat(rgb('#a9dd68')[None],20,0),'fruit',12)
def flower(r):
    under(.45)
    rosette(r,dict(shape='point',ruffle=.05,waves=2,veins=4,pillow=.06,cup=.1,vein=.25,mid=.05,rib='#b6d48f',ribs=.6,rings=[(8,.98,.24,.25,.5,0,'#5c9f4c','#2a6d38'),(7,.7,.2,.6,.6,.06,'#70b255','#3b8442')]))
    c=[('#f2487d','#ff7fa3'),('#ff6b3d','#ff8f55'),('#e8315a','#f4577a'),('#ffb526','#ffc94f')][int(r.integers(4))]
    for x,y,q in((-.24,-.2,.36),(.3,-.08,.33),(-.02,.32,.34)): blossom(r,(x,y,.42),q,c[0],c[1],'#f6c22d')
def sunflower(r):
    under(.45)
    rosette(r,{**BIG,'rings':[(7,.98,.36,.25,.5,0,'#66a84f','#2d7439')]}); blossom(r,(0,0,.42),.68,'#ffb400','#ffd02e','#4a2a12',((20,1,.05),(18,.86,.25))); ball((0,0,.45),.26,rgb('#5a3517'),rgb('#2b1608'),.5,'curd',28,.1,r)
def strawberry(r):
    under(.6); o=dict(shape='round',jag=.2,nj=8,ruffle=.05,waves=2,veins=7,pillow=.1,cup=.25,vein=.4,mid=.04,rib='#a9d488',ribs=.6); a0=r.uniform(0,6)
    for n,d,z in((8,.60,0),(6,.34,.16),(3,.1,.3)):
        for i in range(n):
            a=a0+i/n*6.283+d*3; x,y=d*math.cos(a),d*math.sin(a); tube([(x*.2,y*.2,z*.5),(x*.6,y*.6,z+.08),(x,y,z+.1)],[.018,.016,.014],np.repeat(rgb('#8fc06a')[None],3,0))
            for s2 in(-1.25,0,1.25): leaf(r,o,a+s2+r.uniform(-.1,.1),.36,.17,.3,.7,z+.1,rgb('#4a9a42'),rgb('#246f31'),at=(x,y),NU=30,NV=21)
    for x,y,a,f in((-.36,.24,2.4,1),(.38,.2,.6,.9),(.1,-.42,-1.2,1.05),(-.4,-.3,3.9,.8)): fruit(r,(x+r.uniform(-.04,.04),y+r.uniform(-.04,.04),.46),a,.30*f,.125*f,rgb('#dc1f22'),rgb('#7e0a10'),lambda t: np.power(np.clip(t*7,0,1),.5)*np.power(np.clip(1-t**1.6,0,1),.62),.02,stem='#4f9a3e',sl=.12)
    blossom(r,(.36,-.24,.5),.12,'#f4f3e8','#fbfaf2','#e8b923',((5,1,.2),))
def pumpkin(r):
    under(.5); rosette(r,{**BIG,'rings':[(7,1.0,.46,.24,.45,0,'#5fa34f','#27703a'),(6,.76,.36,.5,.6,.1,'#73b558','#378540')]}); w=np.linspace(0,2*np.pi,90)[None]; u=np.linspace(0,np.pi,30)[:,None]; k=1-.11*(1-np.abs(np.cos(w*5)))**1.4; q=.36; sn=np.sin(u)**.8; z=np.cos(u)*(.72-.0*u)-.22*np.exp(-(u/.35)**2)
    P=np.stack([sn*np.cos(w)*k*q,sn*np.sin(w)*k*q,z*np.ones_like(w)*q+.34],-1).reshape(-1,3); g=np.clip((1-np.abs(np.cos(w*5)))**2*.6*np.ones_like(u)+(1-z)*.12,0,1).reshape(-1,1); add(P,grid(30,90),rgb('#ec8a1e')*(1-g)+rgb('#a34a07')*g,'fruit'); a=r.uniform(0,6); tube([(0,0,.5),(.02*math.cos(a),.02*math.sin(a),.62),(.09*math.cos(a),.09*math.sin(a),.70)],[.055,.04,.05],np.repeat(rgb('#6f8a45')[None],3,0),n=9)
def bush(r):     rosette(r,{**BIG,'jag':0,'shape':'point','rings':[(9,.98,.31,.25,.5,0,'#63a84f','#2a7238'),(8,.74,.28,.55,.6,.06,'#78bb58','#3a8841'),(6,.46,.2,.9,.55,.12,'#9ad16b','#59a94d')]})
KINDS={f.__name__:f for f in(lettuce,redleaf,oakleaf,romaine,cabbage,broccoli,cauliflower,kale,lacinato,chard,beet,radish,turnip,carrot,fernleaf,parsley,onion,spinach,basil,tomato,cherry,pepper,eggplant,cucumber,squash,bean,strawberry,pumpkin,flower,sunflower,bush)}

def material(name,rough,trans,coat=0,sub=0):
    m=bpy.data.materials.new(name); m.use_nodes=True; N=m.node_tree.nodes; K=m.node_tree.links; N.clear(); a=N.new('ShaderNodeVertexColor'); a.layer_name='c'; b=N.new('ShaderNodeBsdfPrincipled'); b.inputs['Roughness'].default_value=rough; b.inputs['Coat Weight'].default_value=coat; b.inputs['Specular IOR Level'].default_value=.35; K.new(a.outputs[0],b.inputs['Base Color']); out=N.new('ShaderNodeOutputMaterial'); last=b
    if trans: t=N.new('ShaderNodeBsdfTranslucent'); h=N.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value=1.15; h.inputs['Value'].default_value=1.5; K.new(a.outputs[0],h.inputs['Color']); K.new(h.outputs[0],t.inputs['Color']); x=N.new('ShaderNodeMixShader'); x.inputs[0].default_value=trans; K.new(b.outputs[0],x.inputs[1]); K.new(t.outputs[0],x.inputs[2]); last=x
    K.new(last.outputs[0],out.inputs[0]); return m
def render(kind,seed,path):
    PARTS.clear(); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; r=np.random.default_rng(seed*101+sum(map(ord,kind))); KINDS[kind](r)
    M={'leaf':material('leaf',.42,.28),'fruit':material('fruit',.34,0,.15),'curd':material('curd',.8,0)}
    R=np.percentile(np.concatenate([np.hypot(p[0][:,0],p[0][:,1]) for p in PARTS]),99.95)
    for mat in M:
        P=[p for p in PARTS if p[3]==mat]
        if not P: continue
        off=np.cumsum([0]+[len(p[0]) for p in P]); V=np.concatenate([p[0] for p in P])/R; F=np.concatenate([p[1]+o for p,o in zip(P,off)]); C=np.concatenate([p[2] for p in P])
        me=bpy.data.meshes.new(mat); me.vertices.add(len(V)); me.vertices.foreach_set('co',V.ravel()); me.loops.add(F.size); me.loops.foreach_set('vertex_index',F.ravel().astype(np.int32)); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,F.size,4,dtype=np.int32)); me.update(calc_edges=True); me.polygons.foreach_set('use_smooth',np.ones(len(F),bool))
        at=me.color_attributes.new('c','FLOAT_COLOR','POINT'); at.data.foreach_set('color',np.concatenate([lin(np.clip(C,0,1)),np.ones((len(C),1))],1).ravel()); ob=bpy.data.objects.new(mat,me); me.materials.append(M[mat]); sc.collection.objects.link(ob)
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=2.06; co=bpy.data.objects.new('c',cam); co.location=(0,0,6); sc.collection.objects.link(co); sc.camera=co
    s=bpy.data.lights.new('s','SUN'); s.energy=4.3; s.angle=.18; s.color=(1,.95,.86); so=bpy.data.objects.new('s',s); so.rotation_euler=(-.7,-.62,0); sc.collection.objects.link(so)
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.86,.93,1,1); w.node_tree.nodes['Background'].inputs[1].default_value=.68
    sc.render.engine='CYCLES'; cy=sc.cycles; cy.samples=SAMPLES; cy.use_denoising=True; cy.max_bounces=6; sc.render.film_transparent=True; sc.render.resolution_x=sc.render.resolution_y=SIZE; sc.view_settings.view_transform='Standard'; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.filepath=path; bpy.ops.render.render(write_still=True)
if __name__=='__main__':
    os.makedirs(OUT,exist_ok=True); ks=sys.argv[4].split(',') if len(sys.argv)>4 and sys.argv[4]!='all' else list(KINDS); seeds=[int(x) for x in sys.argv[5].split(',')] if len(sys.argv)>5 else [1]
    for k in ks:
        for s in seeds:
            p=f'{OUT}/{k}-{s}.png'
            try: render(k,s,p); print(k,s,flush=True)
            except Exception as e: print('ERR',k,repr(e)[:300],flush=True)
