"""The sign-in picture: a contour-planted farm on a little river, hoop houses lit from inside, the bay behind.
blender --background --python farm.py -- --time dawn --shape wide --width 960 --samples 32 --out out.png [--gpu] [--passes]"""
import bpy, numpy as np, math, sys, os, argparse
from mathutils import Vector
from bpy_extras.object_utils import world_to_camera_view
A=argparse.ArgumentParser();A.add_argument('--time',default='dawn');A.add_argument('--shape',default='wide');A.add_argument('--width',type=int,default=960);A.add_argument('--samples',type=int,default=32);A.add_argument('--out',default='out.png');A.add_argument('--gpu',action='store_true');A.add_argument('--passes',action='store_true');A.add_argument('--save',default='');A.add_argument('--only',default='',help='x0,x1,y0,y1 of the picture, from the bottom left');A.add_argument('--threads',type=int,default=0);A.add_argument('--dense',type=float,default=1.,help='more grass; 3 needs a graphics card')
a=A.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
rng=np.random.default_rng(4)
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;C=S.collection
def lin(h):
    v=[int(h[i:i+2],16)/255 for i in(1,3,5)];return[(c/12.92 if c<=.04045 else((c+.055)/1.055)**2.4)for c in v]
def smooth(a0,b0,x):
    t=np.clip((x-a0)/(b0-a0),0,1);return t*t*(3-2*t)
# ------------------------------------------------------------------ the land
RES=.25;X0,X1,Y0,Y1=-150,170,-38,215
xs=np.arange(X0,X1,RES);ys=np.arange(Y0,Y1,RES);X,Y=np.meshgrid(xs,ys)
def vnoise(x,y,seed):
    r=np.random.default_rng(seed).random((256,256));i=np.floor(x).astype(int);j=np.floor(y).astype(int);u=x-i;v=y-j;u=u*u*(3-2*u);v=v*v*(3-2*v);g=lambda p,q:r[p%256,q%256]
    return(g(i,j)*(1-u)+g(i+1,j)*u)*(1-v)+(g(i,j+1)*(1-u)+g(i+1,j+1)*u)*v
def fbm(x,y,seed,o=4):
    s=0;am=.5
    for k in range(o):s=s+am*vnoise(x*2**k,y*2**k,seed+k);am*=.5
    return s
# The slow sums need scipy, which Blender doesn't carry: they are done once and read from land.npz after.
CACHE=os.path.join(os.path.dirname(os.path.abspath(__file__)),'land.npz');HAVE=dict(np.load(CACHE)) if os.path.exists(CACHE) else {};MADE={}
def once(k,f):
    if k not in HAVE:MADE[k]=HAVE[k]=f()
    return HAVE[k]
class CubicSpline:
    def __init__(s,x,y):
        n=len(x);h=np.diff(x);A_=np.eye(n);b_=np.zeros(n)
        for i in range(1,n-1):A_[i,i-1]=h[i-1];A_[i,i]=2*(h[i-1]+h[i]);A_[i,i+1]=h[i];b_[i]=6*((y[i+1]-y[i])/h[i]-(y[i]-y[i-1])/h[i-1])
        s.x,s.y,s.h,s.m=x,y,h,np.linalg.solve(A_,b_)
    def __call__(s,q,d=0):
        q=np.asarray(q,float);i=np.clip(np.searchsorted(s.x,q)-1,0,len(s.h)-1);h=s.h[i];a_=s.x[i+1]-q;c_=q-s.x[i];m0,m1=s.m[i],s.m[i+1]
        if d:return -m0*a_**2/(2*h)+m1*c_**2/(2*h)+(s.y[i+1]-s.y[i])/h-(m1-m0)*h/6
        return m0*a_**3/(6*h)+m1*c_**3/(6*h)+(s.y[i]/h-m0*h/6)*a_+(s.y[i+1]/h-m1*h/6)*c_
ry=np.array([-60,-30,0,22,44,66,90,116,145,190,240.]);rx=np.array([30,20,7,2,10,9,-8,-32,-64,-96,-120.]);rw=np.array([3.6,3.6,3.4,3.5,3.7,4.2,5.2,7.2,12,30,40.])
RX,RW=CubicSpline(ry,rx),CubicSpline(ry,rw)
yy=np.linspace(-60,240,3000);xx=RX(yy);
def nearest():
    from scipy.spatial import cKDTree
    return cKDTree(np.c_[xx,yy]).query(np.c_[X.ravel(),Y.ravel()])
dd,ii=(lambda t:(t[0],t[1].astype(int)))(once('river',lambda:np.array(nearest(),np.float32)));D=dd.reshape(X.shape);I=ii.reshape(X.shape);WID=RW(yy)[I];ARC=np.r_[0,np.cumsum(np.hypot(np.diff(xx),np.diff(yy)))][I]
bank=D-WID                                       # metres from the water's edge
side=np.sign(X-RX(np.clip(Y,-60,240)))
shoreY=150+ (X+20)*.42+9*np.sin(X*.05)+10*fbm(X*.03,Y*.03,5);shoreY=np.where(X>20,shoreY+ (X-20)*.25,shoreY)
bay=shoreY-Y                                     # metres in from the bay
edge=np.minimum(bank,bay)
H=8.2*(1-np.exp(-np.clip(edge,0,None)/58))+3.4*smooth(20,95,X)*smooth(0,60,edge)+3.6*(fbm(X*.018,Y*.018,11)-.45)*smooth(6,40,edge)
H=once('H',lambda:__import__('scipy.ndimage').ndimage.gaussian_filter(H,6).astype(np.float32)).astype(float)
STEP=1.15;b=np.floor(H/STEP);f=H/STEP-b
# the ground the houses stand on, kept level
HX,HY,HA=51.5,67.,math.radians(-22);ca,sa=math.cos(HA),math.sin(HA);U=(X-HX)*ca+(Y-HY)*sa;V=-(X-HX)*sa+(Y-HY)*ca
NH,HW,HL,GAP=5,7.6,30.,2.6;OFF=5.;PADW=(NH*(HW+GAP))/2+OFF+2
pd=np.maximum(np.abs(U)-PADW,np.abs(V)-(HL/2+5));pad=(1-smooth(4.6,14,pd))*smooth(1.6,6.,bank);padZ=7.1
T=STEP*(b+smooth(.80,1.,f));T=np.where(edge<3,H,T);T=once('T',lambda:__import__('scipy.ndimage').ndimage.gaussian_filter(T,1.2).astype(np.float32)).astype(float);T=T*(1-pad)+padZ*pad
T=np.where(edge>0,T,-1.9*smooth(0,7,-edge));T=np.where(edge>0,T+.32*smooth(0,1.2,edge),T)
lane=np.abs(np.abs(pd)-3.0)*0+np.abs(pd-2.2);                     # a shell lane round the houses
road=np.abs((X-RX(np.clip(Y,-60,240)))-34-6*np.sin(Y*.05))        # and one that follows the river down
laneM=np.maximum(smooth(1.9,1.4,lane),smooth(1.7,1.2,road)*(Y<HY-10)*(Y>-40))
door=np.zeros_like(X)
for h_ in range(5):door=np.maximum(door,smooth(1.5,1.1,np.abs(U-((h_-2)*10.2+5.)))*(V<-14.9)*(V>-22))
laneM=np.maximum(laneM,door)
flat=(f<.80)&(edge>5)&(pd>5)&(laneM<.02)&(road>2.4)
seg=np.floor((ARC+b*17)/47);along=((ARC+b*17)/47-seg)*47;flat&=(along>1.7)
flat&=~((Y>128)&(X>10))&(bay>16)
EDT=lambda k,m:once(k,lambda:__import__('scipy.ndimage').ndimage.distance_transform_edt(m).astype(np.float32)).astype(float);inside=EDT('e1',flat)*RES;SP=1.45;along2=(f<.80)&(edge>5);row=EDT('e2',along2)*RES/SP;rf=row-np.floor(row)
crop=flat&(inside>.55);hump=np.where(crop,.20*np.exp(-((rf-.5)/.26)**2),0)
fid=(b*131+seg*17+(side>0)*7).astype(int)
Z=T+hump-.07*laneM*(door<.1)*smooth(.35,0,np.abs(np.abs(pd-2.2)-.85))+.05*(fbm(X*1.3,Y*1.3,23)-.5)*(edge>0)
soil=np.array(lin('#4a3627'));grass=np.array(lin('#4f7a34'));grass2=np.array(lin('#2f5a33'));shell=np.array(lin('#cfc4a6'));sand=np.array(lin('#bfae86'));mud=np.array(lin('#3a3a2a'))
g=fbm(X*.35,Y*.35,31)[...,None];col=grass*(.45+.9*g)+(grass2-grass)*fbm(X*.05,Y*.05,33)[...,None]*.9
col=np.where(crop[...,None],soil*(.55+.8*fbm(X*2,Y*2,37)[...,None]),col)
bankM=(f>=.80)&(edge>5)&(pd>6);col=np.where(bankM[...,None],grass2*(.5+.9*g),col)
ux,uy=(lambda u,v:(HX+u*ca-v*sa,HY+u*sa+v*ca))(-PADW-1.2,-HL/2-6.4);bx_=float(RX(57.));bw_=float(RW(57.))+2.2;dx_=float(RX(57.,1));dl=math.hypot(1,dx_);pts=[(bx_-(bw_+7)/dl,57+(bw_+7)*dx_/dl+1.5),(bx_-bw_/dl,57+bw_*dx_/dl),(bx_+bw_/dl,57-bw_*dx_/dl),(bx_+(bw_+4)/dl,57-(bw_+4)*dx_/dl+1.),(ux,uy)]
def seg_(p,q):
    t=np.clip(((X-p[0])*(q[0]-p[0])+(Y-p[1])*(q[1]-p[1]))/((q[0]-p[0])**2+(q[1]-p[1])**2),0,1);return np.hypot(X-p[0]-t*(q[0]-p[0]),Y-p[1]-t*(q[1]-p[1]))
foot=np.minimum(seg_(pts[0],pts[1]),np.minimum(seg_(pts[2],pts[3]),seg_(pts[3],pts[4])))+.35*(fbm(X*.7,Y*.7,47)-.5);footM=smooth(1.25,.85,foot)*(edge>.2)*~crop;laneM=np.maximum(laneM*smooth(3.5,7.,bank),footM)
onroad=road<np.abs(lane);ld_=np.where((door>.5)|(footM>.2),.7,np.where(onroad&(Y<HY-10),road,lane));laneM=laneM*smooth(.30,.52,fbm(X*1.6,Y*1.6,43)+.55*smooth(1.6,.9,ld_));crown=smooth(.42,.12,ld_)*(.35+.6*fbm(X*2,Y*2,45))
shc=shell*(.50+.75*fbm(X*4,Y*4,41)[...,None])*(1-.22*smooth(.35,0,np.abs(ld_-.85))[...,None]);shc=shc*(1-crown[...,None])+grass*crown[...,None];col=col*(1-laneM[...,None])+shc*laneM[...,None]
sm=smooth(5,1.5,bay)*(bay<9)*(bay>-30);sm=np.where(bank<bay,0,sm);col=col*(1-sm[...,None])+sand*sm[...,None];wet=smooth(.5,-.2,edge);col=col*(1-wet[...,None])+mud*wet[...,None]
col=np.clip(col,0,1)
def mesh(name,v,f4,colr=None,mat=None,smoothf=True):
    m=bpy.data.meshes.new(name);v=np.asarray(v,np.float32);f4=np.asarray(f4,np.int32);k=f4.shape[1]
    m.vertices.add(len(v));m.vertices.foreach_set('co',v.ravel());m.loops.add(f4.size);m.loops.foreach_set('vertex_index',f4.ravel());m.polygons.add(len(f4));m.polygons.foreach_set('loop_start',np.arange(0,f4.size,k,dtype=np.int32))
    m.update(calc_edges=True)
    if smoothf:m.polygons.foreach_set('use_smooth',np.ones(len(f4),bool))
    if colr is not None:
        c=m.color_attributes.new('Col','FLOAT_COLOR','POINT');c.data.foreach_set('color',np.c_[colr,np.ones(len(v))].astype(np.float32).ravel())
    if mat:m.materials.append(mat)
    o=bpy.data.objects.new(name,m);return o
def M(name):
    m=bpy.data.materials.new(name);m.use_nodes=True;n=m.node_tree;n.nodes.clear();return m,n.nodes,n.links
def node(N,t,**k):
    x=N.new(t)
    for q,v in k.items():
        if q in x.inputs:x.inputs[q].default_value=v
        else:setattr(x,q,v)
    return x
def matGround():
    m,N,L=M('ground');o=node(N,'ShaderNodeOutputMaterial');p=node(N,'ShaderNodeBsdfPrincipled',Roughness=.95);at=node(N,'ShaderNodeAttribute',attribute_name='Col');nz=node(N,'ShaderNodeTexNoise',Scale=5.,Detail=6.);bp=node(N,'ShaderNodeBump',Strength=.5,Distance=.12)
    gm=node(N,'ShaderNodeNewGeometry');L.new(gm.outputs['Position'],nz.inputs['Vector']);L.new(at.outputs['Color'],p.inputs['Base Color']);L.new(nz.outputs[0],bp.inputs['Height']);L.new(bp.outputs[0],p.inputs['Normal']);L.new(p.outputs[0],o.inputs[0]);return m
ny,nx=X.shape;idx=np.arange(nx*ny).reshape(ny,nx);quads=np.stack([idx[:-1,:-1],idx[:-1,1:],idx[1:,1:],idx[1:,:-1]],-1).reshape(-1,4)
C.objects.link(mesh('land',np.c_[X.ravel(),Y.ravel(),Z.ravel()],quads,col.reshape(-1,3),matGround()))
def at(fd,x,y):
    v=np.clip((np.atleast_1d(y)-Y0)/RES,0,fd.shape[0]-1.001);u=np.clip((np.atleast_1d(x)-X0)/RES,0,fd.shape[1]-1.001);j,i=v.astype(int),u.astype(int);v=v-j;u=u-i
    return(fd[j,i]*(1-u)+fd[j,i+1]*u)*(1-v)+(fd[j+1,i]*(1-u)+fd[j+1,i+1]*u)*v
# far shore: low wooded land across the bay
def far():                                            # wooded ranges, each paler with the air before it
    n=1500;hz=np.array(lin({'dawn':'#b9b9a6','day':'#a3c4c8','dusk':'#6d6a70','night':'#132a34'}[a.time]))
    for kk_,(y0,hh,sd,air) in enumerate(((930,5,51,.16),(1500,18,57,.36),(2600,38,63,.60))):
        v=[];q=[];c=[];xs_=np.linspace(-1.3*y0,1.3*y0,n);u_=np.arange(n)/n;rows=9
        base=hh*(.10+1.35*fbm(u_*4+sd,u_*0+3.,sd,4)**1.3)*(smooth(.98,.62,u_) if kk_==0 else smooth(-.05,.3,u_) if kk_==1 else 1)
        for k in range(rows):
            t=k/(rows-1);wv=vnoise(xs_*.09,u_*0+k*3.7,sd+k)+.7*vnoise(xs_*.31,u_*0+k*2.3,sd+20+k);z=base*math.sin(t*1.571)+(2.2+1.4*kk_)*(wv+.55*(k>0)) if k else np.full(n,-3.)
            v+=list(zip(xs_,y0+k*2.5*(1+kk_)+xs_*.12,z));tn=(.55+.55*wv)[:,None];c.append(np.array(lin('#2a4a3a'))*tn if k>1 else np.array(lin('#8d8468' if k==0 and kk_==0 else '#2c4a34'))*np.ones((n,1)))
        for k in range(rows-1):
            for i in range(n-1):q.append((k*n+i,k*n+i+1,(k+1)*n+i+1,(k+1)*n+i))
        m,N,L=M('far');o=node(N,'ShaderNodeOutputMaterial');p=node(N,'ShaderNodeBsdfPrincipled',Roughness=1.);t_=node(N,'ShaderNodeAttribute',attribute_name='Col');L.new(t_.outputs['Color'],p.inputs['Base Color']);em=node(N,'ShaderNodeEmission',Strength=.62);em.inputs[0].default_value=(*hz,1);ms=node(N,'ShaderNodeMixShader',Fac=air);L.new(p.outputs[0],ms.inputs[1]);L.new(em.outputs[0],ms.inputs[2]);L.new(ms.outputs[0],o.inputs[0]);C.objects.link(mesh('far',v,q,np.concatenate(c),m))
far()
# ------------------------------------------------------------------ water
def water():
    m,N,L=M('water');o=node(N,'ShaderNodeOutputMaterial');p=node(N,'ShaderNodeBsdfPrincipled',Roughness=.06,IOR=1.33);p.inputs['Base Color'].default_value=(*lin('#07282b'),1)
    gm=node(N,'ShaderNodeNewGeometry');mp=node(N,'ShaderNodeMapping');mp.inputs['Scale'].default_value=(.22,.75,1);L.new(gm.outputs['Position'],mp.inputs[0]);w=node(N,'ShaderNodeTexNoise',Scale=1.3,Detail=4.,Roughness=.55,Distortion=.5);L.new(mp.outputs[0],w.inputs['Vector']);bp=node(N,'ShaderNodeBump',Strength=.30,Distance=.16);L.new(w.outputs[0],bp.inputs['Height']);L.new(bp.outputs[0],p.inputs['Normal']);L.new(p.outputs[0],o.inputs[0])
    C.objects.link(mesh('water',[(-2500,-60,0),(2500,-60,0),(40000,60000,0),(-40000,60000,0)],[(0,1,2,3)],None,m,False))
water()
# ------------------------------------------------------------------ plants
def leafmat(name,trans=.42,rough=.5,base=None):
    m,N,L=M(name);o=node(N,'ShaderNodeOutputMaterial');at=node(N,'ShaderNodeAttribute',attribute_name='tint',attribute_type='INSTANCER');vc=node(N,'ShaderNodeAttribute',attribute_name='Col');mx=node(N,'ShaderNodeMix',data_type='RGBA',blend_type='MULTIPLY');mx.inputs[0].default_value=1
    L.new(at.outputs['Color'],mx.inputs[6]);L.new(vc.outputs['Color'],mx.inputs[7]);d=node(N,'ShaderNodeBsdfPrincipled',Roughness=rough);d.inputs['Specular IOR Level'].default_value=.35;t=node(N,'ShaderNodeBsdfTranslucent');hs=node(N,'ShaderNodeHueSaturation',Hue=.485,Saturation=1.15,Value=1.5);s=node(N,'ShaderNodeMixShader',Fac=trans)
    L.new(mx.outputs[2],d.inputs['Base Color']);L.new(mx.outputs[2],hs.inputs['Color']);L.new(hs.outputs[0],t.inputs[0]);L.new(d.outputs[0],s.inputs[1]);L.new(t.outputs[0],s.inputs[2]);L.new(s.outputs[0],o.inputs[0]);return m
LEAF=leafmat('leaf');WOOD=leafmat('treeleaf',.35,.6)
def leaf(L,W,lift,yaw,curl=.45,sharp=False,ns=6,ruf=.18,r0=.0,seed=0.,h0=0.):
    s=np.linspace(0,1,ns+1);ac=np.array([-1,-.5,0,.5,1]) if not sharp else np.array([-1,0,1.])
    v=[];c=[]
    for q in s:
        pr=(1-q*.95) if sharp else (math.sin(math.pi*min(q,1)**.62*.94+.05)**.75)
        for x in ac:
            r=r0+L*q*math.cos(lift);y=h0+L*(q*math.sin(lift)-curl*q*q)+abs(x)*W*.4*pr+(0 if sharp else math.sin(q*17+x*4+seed*40)*abs(x)*W*ruf);sd=x*W*pr
            v.append((r*math.cos(yaw)-sd*math.sin(yaw),r*math.sin(yaw)+sd*math.cos(yaw),y));k=(.35+.75*q)*(1.18 if x==0 else 1);c.append((k,k,k))
    w=len(ac);fa=[(i*w+j,i*w+j+1,(i+1)*w+j+1,(i+1)*w+j) for i in range(ns) for j in range(w-1)];return v,c,fa
def plant(name,ls,mat=LEAF):
    v=[];c=[];q=[]
    for l in ls:
        n=len(v);v+=l[0];c+=l[1];q+=[tuple(n+i for i in t) for t in l[2]]
    return mesh(name,v,q,np.array(c),mat)
def rosette(n,L,W,l0,l1,curl,seed,ruf=.18,shr=.35):
    r=np.random.default_rng(seed);return[leaf(L*(1-shr*i/n)*r.uniform(.85,1.12),W*(1-.25*i/n),l0+(l1-l0)*i/n+r.uniform(-.08,.08),i*2.4+r.uniform(-.2,.2),curl,False,6,ruf,.02,r.random()) for i in range(n)]
protos=bpy.data.collections.new('protos')
def bush(seed,h,w,n,W=.10):
    r=np.random.default_rng(seed);o=[]
    for i in range(n):
        z=h*(r.random()**.8);o.append(leaf(r.uniform(.22,.36),W*r.uniform(.7,1.2),r.uniform(-.2,.6),r.uniform(0,6.28),.5,False,3,.1,w*r.uniform(.15,1)*(1-.5*z/h),r.random(),z))
    return o
KIND=[]
for i in range(3):KIND.append(plant(f'p00_let{i}',rosette(15,.40,.17,.12,1.35,.40,i)))
for i in range(3):KIND.append(plant(f'p01_kale{i}',rosette(16,.62,.13,.55,1.45,.42,10+i,.30,.2)))
for i in range(3):r=np.random.default_rng(20+i);KIND.append(plant(f'p02_oni{i}',[leaf(r.uniform(.5,.8),.022,r.uniform(1.0,1.5),r.uniform(0,6.28),.25,True,4,0,r.uniform(0,.12)) for _ in range(20)]))
for i in range(3):KIND.append(plant(f'p03_tom{i}',bush(30+i,1.5,.42,90)))
for i in range(3):KIND.append(plant(f'p04_low{i}',bush(40+i,.42,.5,60,.09)))
for i in range(3):r=np.random.default_rng(50+i);KIND.append(plant(f'p05_reed{i}',[leaf(r.uniform(.7,1.5),.026,r.uniform(.95,1.5),r.uniform(0,6.28),.35,True,4,0,r.uniform(0,.35)) for _ in range(34)]))
def dab(l,k):                                        # paint a part its own colour
    return l[0],[tuple(np.array(c)*np.array(k)) for c in l[1]],l[2]
def ball(x,y,z,R,k,n=7,flat=1.):
    v=[];c=[];q=[]
    for i in range(5):
        for j in range(n):
            a_=math.pi*i/4;t=j/n*6.2832;v.append((x+R*math.sin(a_)*math.cos(t),y+R*math.sin(a_)*math.sin(t),z+R*flat*math.cos(a_)));c.append(tuple(np.array(k)*(.75+.35*math.cos(a_))))
    for i in range(4):
        for j in range(n):q.append((i*n+j,i*n+(j+1)%n,(i+1)*n+(j+1)%n,(i+1)*n+j))
    return v,c,q
def move(l,x=0,y=0,z=0):return[(a_+x,b_+y,c_+z) for a_,b_,c_ in l[0]],l[1],l[2]
g1,g2,g3=[np.array(lin(k))*1.5 for k in('#3f8a3c','#5f9a3c','#86a83e')]
def corn(r):
    o=[];h=r.uniform(1.9,2.3)
    for i in range(11):o.append(dab(leaf(r.uniform(.75,1.05),.055,r.uniform(.75,1.1),i*3.14+r.normal(0,.35),.85,True,7,0,.02,0,.15+h*.8*i/11),g2))
    for i in range(6):o.append(dab(leaf(.36,.014,r.uniform(1.0,1.5),i*1.05,.15,True,3,0,0,0,h*.88),lin('#d8bf72')))
    o.append(dab(leaf(.32,.05,1.25,r.uniform(0,6),.1,True,4,0,.05,0,h*.42),np.array(lin('#c9d07a'))*1.3));return o
def tomato(r):
    o=[dab(l,g1) for l in bush(int(r.integers(1e6)),1.75,.34,110,.075)]
    for _ in range(12):t=r.uniform(0,6.28);R=r.uniform(.24,.36);o.append(ball(R*math.cos(t),R*math.sin(t),r.uniform(.25,1.3),r.uniform(.045,.065),lin(['#c8321e','#d8642a','#e0922e'][r.integers(3)])))
    return o
def squash(r):
    o=[]
    for i in range(13):
        t=i*2.4;R=r.uniform(.05,.28);h=r.uniform(.30,.55);l=leaf(r.uniform(.38,.5),.23,.25,t,.35,False,5,.12,R,r.random(),h);o.append(dab(l,g1*.95))
    for i in range(3):
        t=r.uniform(0,6.28);o+=[dab(leaf(.17,.05,.75,t+k*1.257,.2,True,3,0,.0,0,0),np.array(lin('#f0b428'))*1.5) for k in range(5)][0:0];x,y=.3*math.cos(t),.3*math.sin(t);o+=[move(dab(leaf(.15,.05,.7,k*1.257,.2,True,3,0,0,0,0),np.array(lin('#e8a010'))*.85),x,y,.52) for k in range(5)]
    return o
def cabbage(r):
    k=np.array(lin('#6fa39a'))*1.35;return[dab(leaf(.44*r.uniform(.9,1.1),.24,.25+.5*(i%2),i*2.4,.25,False,6,.10,.03),k) for i in range(9)]+[ball(0,0,.20,.19,np.array(lin('#a9cbb0'))*1.05,12,.9)]
def chard(r):
    o=[]
    for i in range(12):
        t=i*2.4+r.normal(0,.2);st=np.array(lin(['#c22a62','#e0a020','#e9e2cc','#b8332a'][i%4]))*.9;l_=r.uniform(1.0,1.35);o.append(dab(leaf(.36,.028,l_,t,.05,True,3,0,.03),st));o.append(dab(leaf(.36,.12,l_-.25,t,.45,False,5,.25,.03+.34*math.cos(l_),r.random(),.34*math.sin(l_)),g1*.9))
    return o
def carrot(r):return[dab(leaf(r.uniform(.28,.45),.030,r.uniform(.6,1.45),r.uniform(0,6.28),.45,True,4,0,r.uniform(0,.10)),g2*1.15) for _ in range(44)]
def sunflower(r):
    h=r.uniform(1.6,2.1);o=[dab(leaf(.36,.15,.35,i*2.4,.45,False,4,.05,.03,0,.25+h*.6*i/7),g1) for i in range(8)]+[dab(leaf(h,.022,1.54,0,0,True,3,0),g1)]
    # the heads look at the morning sun
    ax=np.array([-.80,-.35,.49]);u=np.cross(ax,(0,0,1));u/=np.linalg.norm(u);w=np.cross(u,ax);c0=np.array([0,0,h]);v=[];c=[];q=[]
    for k in range(18):
        t=k/18*6.2832;d=u*math.cos(t)+w*math.sin(t);e=u*-math.sin(t)+w*math.cos(t);n=len(v);v+=[tuple(c0+d*.10-e*.03),tuple(c0+d*.10+e*.03),tuple(c0+d*.16+e*.032+ax*.02),tuple(c0+d*.22),tuple(c0+d*.16-e*.032+ax*.02)][:4]+[];c+=[tuple(np.array(lin('#f0b400'))*.95)]*4;q.append((n,n+1,n+2,n+3))
    o.append((v,c,q));b_=ball(0,0,0,.10,np.array(lin('#4a2c18'))*1.2,10,.5);o.append(move(b_,*(c0+ax*.02)));return o
def zinnia(r):
    o=[dab(l,g1) for l in bush(int(r.integers(1e6)),.62,.30,46,.055)]
    for _ in range(9):
        t=r.uniform(0,6.28);R=.30*math.sqrt(r.random());k=np.array(lin(['#e2ac14','#d98a4a','#9a3a62','#e9dcb8','#e6c23a'][r.integers(5)]))*.8;o.append(ball(R*math.cos(t),R*math.sin(t),r.uniform(.62,.80),.062,k,9,.5))
    return o
def vine(r):
    o=[dab(leaf(2.45,.018,1.55,0,0,True,3,0),g2*.8)]
    for i in range(26):z=.25+2.1*i/26;o.append(dab(leaf(r.uniform(.30,.46),.13,r.uniform(-.25,.45),i*2.4,.55,False,4,.18,.02,r.random(),z),g1))
    for i in range(6):
        z=.35+.30*i;t=r.uniform(0,6.28)
        for k in range(4):o.append(ball(.13*math.cos(t)+r.normal(0,.03),.13*math.sin(t)+r.normal(0,.03),z-.06*k,.052,lin(['#c5301e','#cf4a22','#dc8a2e','#b5b84a','#8fae4a','#7fa648'][i])))
    return o
for k_,f_ in enumerate((corn,tomato,squash,cabbage,chard,carrot,sunflower,zinnia,vine)):
    for i in range(3):KIND.append(plant(f'p{8+k_:02d}_{f_.__name__}{i}',f_(np.random.default_rng(100+10*k_+i))))
FINE=min(2.,max(.5,a.dense/2.))
def tree(seed,pine=False):
    r=np.random.default_rng(seed);P=[];K=[]
    if pine:
        h=r.uniform(8,11)
        for t in range(46):
            z=h*(.2+.8*(t/46)**.9);R=((1-t/47)**.8*2.5+.2)*r.uniform(.6,1.15);an=t*2.4
            for _ in range(int(34*FINE*(1-t/70))):
                q=R*r.random()**.6;e=an+r.normal(0,.30);P.append((q*math.cos(e),q*math.sin(e),z+q*.10-q*q*.05+r.normal(0,.13)));K.append(.4+.65*q/R)
        s=.34/FINE**.35
    else:
        # a crown of some ninety separate sprays at the ends of the boughs, ragged, with sky between them
        h=r.uniform(6.8,10.);cw=r.uniform(2.5,3.5);lob=[(r.uniform(0,6.28),r.uniform(-.3,.9),r.uniform(.25,.6)) for _ in range(6)]
        for i in range(96):
            z=r.uniform(-.75,1.);an=i*2.4+r.normal(0,.3);rr=math.sqrt(max(.05,1-z*z*(.85 if z>0 else 1.3)));bump=1+sum(w*max(0,math.cos(an-t)*rr*.8+z*q*.6-.35) for t,q,w in lob)*.8;q=r.random()**.38*bump
            bx,by,bz=cw*rr*q*math.cos(an),cw*rr*q*math.sin(an),h*.62+h*.36*z*min(1.15,.55+.5*q);R=r.uniform(.38,.95)
            n=int(210*FINE*(R/.6)**2);d=r.normal(size=(n,3))*np.array((R*.58,R*.58,R*.30));d[:,2]-=.18*np.hypot(d[:,0],d[:,1]);out=np.hypot(bx,by)/cw*.5+.5*(z*.5+.5)
            for e in d:P.append((bx+e[0],by+e[1],bz+e[2]));K.append((.40+.50*out)*(.75+.35*r.random())+.16*max(-1,min(1,e[2]/R*2)))
        s=.17/FINE**.4
    P=np.array(P);K=np.array(K);n=len(P);t=r.normal(size=(n,3));t/=np.linalg.norm(t,axis=1)[:,None];u=np.cross(t,r.normal(size=(n,3)));u/=np.linalg.norm(u,axis=1)[:,None];sz=s*r.uniform(.6,1.25,n)[:,None]
    v=np.stack([P-t*sz,P+u*sz*.55,P+t*sz,P-u*sz*.55],1).reshape(-1,3);c=np.repeat(K,4)[:,None]*np.ones(3);q=np.arange(4*n).reshape(-1,4)
    an=np.linspace(0,6.283,8,endpoint=False);tv=[];tq=[]
    for z,R in((-.4,.3),(h*.7,.12)):tv+=[(R*math.cos(e),R*math.sin(e),z) for e in an]
    nn=len(v);tq=[(nn+i,nn+(i+1)%8,nn+8+(i+1)%8,nn+8+i) for i in range(8)]
    return mesh(('p07_pine' if pine else 'p06_oak')+str(seed%10),np.r_[v,np.array(tv)],np.r_[q,np.array(tq)],np.r_[c,np.ones((16,3))*np.array([.5,.32,.3])],WOOD)
for i in range(3):KIND.append(tree(60+i))
for i in range(3):KIND.append(tree(70+i,True))
for o in KIND:protos.objects.link(o)
def scatter(name,P,yaw,scale,which,tint):
    n=len(P);m=bpy.data.meshes.new(name);m.vertices.add(n);m.vertices.foreach_set('co',np.asarray(P,np.float32).ravel())
    def at_(nm,ty,dat,key):x=m.attributes.new(nm,ty,'POINT');x.data.foreach_set(key,np.asarray(dat).ravel())
    at_('rot','FLOAT_VECTOR',np.c_[rng.normal(0,.06,n),rng.normal(0,.06,n),yaw].astype(np.float32),'vector');at_('scl','FLOAT',np.asarray(scale,np.float32),'value');at_('which','INT',np.asarray(which,np.int32),'value');at_('tint','FLOAT_COLOR',np.c_[tint,np.ones(n)].astype(np.float32),'color')
    o=bpy.data.objects.new(name,m);C.objects.link(o);ng=bpy.data.node_groups.new(name,'GeometryNodeTree');ng.interface.new_socket('G',in_out='INPUT',socket_type='NodeSocketGeometry');ng.interface.new_socket('G',in_out='OUTPUT',socket_type='NodeSocketGeometry');N,L=ng.nodes,ng.links
    gi=N.new('NodeGroupInput');go=N.new('NodeGroupOutput');mp=N.new('GeometryNodeMeshToPoints');ip=N.new('GeometryNodeInstanceOnPoints');ci=N.new('GeometryNodeCollectionInfo');ci.inputs[0].default_value=protos;ci.inputs[1].default_value=True;ci.inputs[2].default_value=True;ip.inputs['Pick Instance'].default_value=True
    def na(nm,ty):x=N.new('GeometryNodeInputNamedAttribute');x.data_type=ty;x.inputs[0].default_value=nm;return x.outputs[0]
    L.new(gi.outputs[0],mp.inputs[0]);L.new(mp.outputs[0],ip.inputs['Points']);L.new(ci.outputs[0],ip.inputs['Instance']);L.new(na('which','INT'),ip.inputs['Instance Index']);L.new(na('rot','FLOAT_VECTOR'),ip.inputs['Rotation']);L.new(na('scl','FLOAT'),ip.inputs['Scale']);L.new(ip.outputs[0],go.inputs[0]);o.modifiers.new('g','NODES').node_group=ng
names=sorted(o.name for o in KIND);K0={k:[i for i,n in enumerate(names) if n.startswith(f'p{k:02d}')] for k in range(17)}
# what stands in each field: kind, colour, spacing in the row, size
CROPS=[(0,'#74b23c',.46,1.15),(9,'#ffffff',.60,1.0),(11,'#ffffff',.60,1.1),(15,'#ffffff',.42,1.0),(12,'#ffffff',.42,1.1),(8,'#ffffff',.45,.95),(1,'#2f7a62',.55,1.2),(13,'#ffffff',.26,1.05),(14,'#ffffff',.46,.95),(10,'#ffffff',.70,1.15),(2,'#3c8160',.30,1.15),(0,'#5a2036',.46,1.05),(4,'#7dbb45',.42,1.2),(0,'#a9cf5a',.46,1.1)]
PLAN=[0,1,2,3,4,5,6,7,9,11,10,1,2,13,12,6,2,11,4,0,8,10,5,13,7,6,9,13,5,0,9,5,6,4];CAM=np.array([0,-46.]);rows=np.where(crop)
# walk every row's crest, keeping plants a set step apart
crest=crop&(np.abs(rf-.5)<.5*RES/SP*1.35);cy,cx=np.where(crest);px=xs[cx]+rng.uniform(-.1,.1,len(cx));py=ys[cy]+rng.uniform(-.1,.1,len(cx));fi=fid[cy,cx];fu,fn=np.unique(fi,return_inverse=True);seen=np.abs(np.arctan2(px-CAM[0],py-CAM[1]))<.62;cnt=np.bincount(fn,seen.astype(float));mid=np.bincount(fn,np.hypot(px,py+46)*seen)/np.maximum(cnt,1);mx_=np.bincount(fn,px*seen)/np.maximum(cnt,1)
order=np.argsort(np.where(cnt>40,mid,1e6+mid));slot=np.empty(len(fu),int);slot[order]=np.arange(len(fu));ct=np.array(PLAN)[slot[fn]%len(PLAN)]
if a.samples<20:print([(int(k),round(float(mx_[o])),round(float(mid[o])),int(cnt[o])) for k,o in enumerate(order[:34])])
sp=np.array([c[2] for c in CROPS])[ct];key=(np.floor(px/sp).astype(np.int64)*100003+np.floor(py/sp).astype(np.int64));_,u=np.unique(key,return_index=True);px,py,ct,sp=px[u],py[u],ct[u],sp[u]
ang=np.abs(np.arctan2(px-CAM[0],py-CAM[1]));dist=np.hypot(px-CAM[0],py-CAM[1]);keep=(ang<math.radians(42))&(rng.random(len(px))<np.clip(1.25-dist/260,.35,1));px,py,ct=px[keep],py[keep],ct[keep];n=len(px);print('plants',n)
kk=np.array([c[0] for c in CROPS])[ct];which=np.array([K0[k][r] for k,r in zip(kk,rng.integers(0,3,n))]);tc=np.array([lin(c[1]) for c in CROPS])[ct]*(.80+.42*rng.random(n))[:,None]*(.75+.5*fbm(px*.12,py*.12,61))[:,None]
young=.62+.55*fbm(fid[np.clip(((py-Y0)/RES).astype(int),0,ny-1),np.clip(((px-X0)/RES).astype(int),0,nx-1)]*.37,np.zeros(n),71)
scatter('crops',np.c_[px,py,at(Z,px,py)-.02],np.where(kk==14,rng.normal(0,.25,n),rng.uniform(0,6.28,n)),np.array([c[3] for c in CROPS])[ct]*young*1.25*rng.uniform(.85,1.15,n)*(1+dist[keep]*.0012),which,tc)
def pick(mask,n,seed):
    r=np.random.default_rng(seed);yi,xi=np.where(mask);k=r.choice(len(yi),min(n,len(yi)),replace=False);return xs[xi[k]]+r.uniform(-.12,.12,len(k)),ys[yi[k]]+r.uniform(-.12,.12,len(k))
view=np.abs(np.arctan2(X-CAM[0],Y-CAM[1]))<math.radians(41)
# reeds and marsh grass at the water, tussocks on the terrace banks
x,y=pick(view&(edge>-.5)&(edge<4.2)&(laneM<.15)&(fbm(X*.22,Y*.22,81)>.36),26000,1);n=len(x);t=(np.array(lin('#a3b45a'))+(np.array(lin('#5f9a4a'))-np.array(lin('#a3b45a')))*smooth(.38,.62,fbm(x*.13,y*.13,83))[:,None])*(.65+.8*rng.random((n,1)))*(1-.35*fbm(x*.1,y*.1,82))[:,None];scatter('reeds',np.c_[x,y,at(Z,x,y)-.05],rng.uniform(0,6.28,n),rng.uniform(.55,1.15,n),rng.choice(K0[5],n),t)
lawn=view&(pd<2.4)&(laneM<.05);inh=np.zeros_like(lawn)
for h in range(NH):inh|=(np.abs(U-((h-(NH-1)/2)*(HW+GAP)+OFF))<HW/2+.1)&(np.abs(V)<HL/2+.1)
x,y=pick(lawn&~inh,int(34000*a.dense),12);n=len(x);t=np.array(lin('#86b352'))*(.75+.8*rng.random((n,1)));scatter('lawn',np.c_[x,y,at(Z,x,y)-.03],rng.uniform(0,6.28,n),rng.uniform(.10,.26,n),rng.choice(K0[5],n),t)
x,y=pick(view&(edge>.4)&~crop&(laneM<.05)&(pd>1)&(Y<200),int(60000*a.dense),2);n=len(x);t=np.array(lin('#6b9c45'))*(.6+.8*rng.random((n,1)));scatter('tuft',np.c_[x,y,at(Z,x,y)-.04],rng.uniform(0,6.28,n),rng.uniform(.16,.42,n),rng.choice(K0[5],n),t)
# woods: behind the houses, along the ridge and in small clumps by the water
wood=(edge>9)&(pd>9)&(((Y>108+.12*np.abs(X-40))&(X>8)&(fbm(X*.035,Y*.035,91)>.36))|((X<-34)&(Y>62)&(fbm(X*.05,Y*.05,93)>.55))|((X>86)&(Y>50)&(fbm(X*.045,Y*.045,95)>.45)))
x,y=pick(view&wood,900,3);keepT=np.ones(len(x),bool)
for i in range(len(x)):
    if keepT[i]:keepT[(np.hypot(x-x[i],y-y[i])<3.1)&(np.arange(len(x))>i)]=False
x,y=x[keepT],y[keepT];n=len(x);pn=rng.random(n)<.35;t=np.where(pn[:,None],np.array(lin('#21503a')),np.array([lin(k) for k in('#3a6e34','#4f7f34','#2f6440','#6a8a3a','#42763c')])[rng.integers(0,5,n)])*(.6+.75*rng.random((n,1)));print('trees',n)
scatter('woods',np.c_[x,y,at(Z,x,y)-.1],rng.uniform(0,6.28,n),rng.uniform(.62,1.12,n),np.where(pn,rng.choice(K0[7],n),rng.choice(K0[6],n)),t)
x,y=pick(view&(edge>2.)&(edge<8)&~crop&(laneM<.02)&(pd>4)&(road>2.6)&(Y<150)&(fbm(X*.16,Y*.16,97)>.5),150,9);n=len(x);t=np.array([lin(k) for k in('#4c7c3a','#2f6440','#7f9a48','#5d8a4a')])[rng.integers(0,4,n)]*(.7+.7*rng.random((n,1)));scatter('woods',np.c_[x,y,at(Z,x,y)-.9],rng.uniform(0,6.28,n),rng.uniform(.14,.30,n),rng.choice(K0[6],n),t)
R_=np.random.default_rng(12);n=int(5200*min(1.,a.dense/2+.3));x=R_.uniform(-780,980,n);d_=R_.random(n)**1.6*75;keep=fbm(x*.012,d_*.05,53)>.27;x,d_=x[keep],d_[keep];y=912+d_+x*.12;n=len(x);pn=R_.random(n)<.5;t=np.where(pn[:,None],np.array(lin('#55796c')),np.array(lin('#71906c')))*(.75+.55*R_.random((n,1)));scatter('far',np.c_[x,y,-3.2+d_*.06],R_.uniform(0,6.28,n),R_.uniform(.7,1.5,n),np.where(pn,R_.choice(K0[7],n),R_.choice(K0[6],n)),t)
# marsh grass where the river leaves the picture
x,y=pick((Y<6)&(edge>-.4)&(edge<9)&~crop&(laneM<.05),int(6000*min(3.,a.dense)),21);n=len(x);t=np.array([lin('#8fae52'),lin('#a3b45a'),lin('#5f9a4a')])[rng.integers(0,3,n)]*(.6+.7*rng.random((n,1)));scatter('reeds',np.c_[x,y,at(Z,x,y)-.05],rng.uniform(0,6.28,n),rng.uniform(.4,.95,n),rng.choice(K0[5],n),t)
if MADE:np.savez_compressed(CACHE,**HAVE)
# ------------------------------------------------------------------ hoop houses
def simple(name,colr,rough=.5,metal=0.,emit=None,es=0.):
    m,N,L=M(name);o=node(N,'ShaderNodeOutputMaterial');p=node(N,'ShaderNodeBsdfPrincipled',Roughness=rough,Metallic=metal);p.inputs['Base Color'].default_value=(*lin(colr),1)
    if emit:p.inputs['Emission Color'].default_value=(*lin(emit),1);p.inputs['Emission Strength'].default_value=es
    L.new(p.outputs[0],o.inputs[0]);return m
def film():
    m,N,L=M('film');o=node(N,'ShaderNodeOutputMaterial');t=node(N,'ShaderNodeBsdfTranslucent');t.inputs[0].default_value=(.93,.95,.90,1);tr=node(N,'ShaderNodeBsdfTransparent');gl=node(N,'ShaderNodeBsdfGlossy',Roughness=.16);d=node(N,'ShaderNodeBsdfDiffuse');d.inputs[0].default_value=(.80,.85,.82,1)
    a1=node(N,'ShaderNodeMixShader',Fac=.42);a2=node(N,'ShaderNodeMixShader',Fac=.22);a3=node(N,'ShaderNodeMixShader');fr=node(N,'ShaderNodeFresnel',IOR=1.45);nz=node(N,'ShaderNodeTexNoise',Scale=.9,Detail=3.);bp=node(N,'ShaderNodeBump',Strength=.25,Distance=.1);L.new(nz.outputs[0],bp.inputs['Height']);L.new(bp.outputs[0],gl.inputs['Normal']);L.new(bp.outputs[0],fr.inputs['Normal'])
    L.new(t.outputs[0],a1.inputs[1]);L.new(tr.outputs[0],a1.inputs[2]);L.new(a1.outputs[0],a2.inputs[1]);L.new(d.outputs[0],a2.inputs[2]);a1.inputs[0].default_value=.58;a2.inputs[0].default_value=.14;L.new(fr.outputs[0],a3.inputs[0]);L.new(a2.outputs[0],a3.inputs[1]);L.new(gl.outputs[0],a3.inputs[2]);L.new(a3.outputs[0],o.inputs[0]);return m
GLOW={'dawn':.55,'day':0.,'dusk':1.35,'night':.75}[a.time]
FILM,STEEL,TIMBER,DARK=film(),simple('steel','#aab3b0',.35,.9),simple('timber','#8b8273',.8),simple('dark','#20302a',.7)
bulb=simple('bulb','#ffd89a',.5,0,'#ffb75e',38*GLOW)
rad=HW/2;wall=1.25;arcA=np.linspace(0,math.pi,25)
prof=[(-rad,-.5),(-rad,wall*.6)]+[(-rad*math.cos(t),wall+math.sin(t)*2.75) for t in arcA]+[(rad,wall*.6),(rad,-.5)]
def tube(pts,R,mat,name,seg=6):
    cu=bpy.data.curves.new(name,'CURVE');cu.dimensions='3D';cu.bevel_depth=R;cu.bevel_resolution=1
    for p in pts:
        s=cu.splines.new('POLY');s.points.add(len(p)-1);s.points.foreach_set('co',np.c_[np.asarray(p,float),np.ones(len(p))].ravel())
    cu.materials.append(mat);o=bpy.data.objects.new(name,cu);C.objects.link(o);return o
def W2(u,v,z):return(HX+u*ca-v*sa,HY+u*sa+v*ca,padZ+z)
inP=[]
GLASS=1
def glass(u0,v0,v1):
    m,N,L=M('glass');o=node(N,'ShaderNodeOutputMaterial');t=node(N,'ShaderNodeBsdfTransparent');t.inputs[0].default_value=(.90,.96,.93,1);g=node(N,'ShaderNodeBsdfGlossy',Roughness=.03);f=node(N,'ShaderNodeFresnel',IOR=1.5);x=node(N,'ShaderNodeMixShader');L.new(f.outputs[0],x.inputs[0]);L.new(t.outputs[0],x.inputs[1]);L.new(g.outputs[0],x.inputs[2]);L.new(x.outputs[0],o.inputs[0])
    e,rg,b=2.7,5.1,.55;white=simple('white','#eef0e8',.45);kn=simple('knee','#c9c2b0',.8);R=rad
    P=lambda u,v,z:W2(u0+u,v,z)
    C.objects.link(mesh('gl',[P(-R,v0,b),P(-R,v1,b),P(-R,v1,e),P(-R,v0,e),P(0,v0,rg),P(0,v1,rg),P(R,v0,e),P(R,v1,e),P(R,v0,b),P(R,v1,b)],[(0,1,2,3),(3,2,5,4),(4,5,7,6),(6,7,9,8)],None,m,False))
    for v in(v0,v1):C.objects.link(mesh('ge',[P(-R,v,b),P(R,v,b),P(R,v,e),P(-R,v,e)],[(0,1,2,3)],None,m,False));C.objects.link(mesh('gg',[P(-R,v,e),P(R,v,e),P(0,v,rg)],[(0,1,2)],None,m,False))
    C.objects.link(mesh('kn',[P(-R,v0,0),P(R,v0,0),P(R,v1,0),P(-R,v1,0),P(-R,v0,b),P(R,v0,b),P(R,v1,b),P(-R,v1,b)],[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],None,kn,False))
    tube([[P(-R,v,b),P(-R,v,e),P(0,v,rg),P(R,v,e),P(R,v,b)] for v in np.linspace(v0,v1,26)],.035,white,'gm');tube([[P(u,v0-.05,z),P(u,v1+.05,z)] for u,z in((-R,b),(R,b),(-R,e),(R,e),(0,rg),(-R/2,(e+rg)/2),(R/2,(e+rg)/2))],.06,white,'gp')
    for v in(v0-.03,v1+.03):tube([[P(u,v,b),P(u,v,rg-(rg-e)*abs(u)/R)] for u in np.linspace(-R,R,8)]+[[P(-R,v,e),P(R,v,e)],[P(-.9,v,0),P(-.9,v,2.3),P(.9,v,2.3),P(.9,v,0)]],.05,white,'gf')
    tube([[P(-.4,v0,rg+.05),P(-.4,v1,rg+.05)]],.07,white,'ridge')
for h in range(NH):
    u0=(h-(NH-1)/2)*(HW+GAP)+OFF;v0,v1=-HL/2,HL/2;bows=np.linspace(v0,v1,17);fv=[];fq=[];sub=np.linspace(v0,v1,49)
    for v in sub:
        near=min(abs(v-bows));sag=.05*math.sin(math.pi*min(1,near/(HL/32)))
        for(pu,pz)in prof:fv.append(W2(u0+pu*(1-sag/rad*(pz>wall)),v,pz-sag*(pz>wall)))
    w=len(prof)
    if h==GLASS:glass(u0,v0,v1);w=0
    for i in range(48 if w else 0):
        for j in range(w-1):
            if j in(1,w-3) and i%1==0 and h%2==0:continue                       # sides rolled up on some
            fq.append((i*w+j,i*w+j+1,(i+1)*w+j+1,(i+1)*w+j))
    if w:C.objects.link(mesh(f'film{h}',fv,fq,None,FILM))
    if w:tube([[W2(u0+pu*1.004,v,pz*1.004) for pu,pz in prof] for v in bows],.045,STEEL,f'bows{h}')
    if w:tube([[W2(u0+s*rad,v0,z),W2(u0+s*rad,v1,z)] for s in(-1,1) for z in(.08,wall)]+[[W2(u0,v0,wall+2.72),W2(u0,v1,wall+2.72)]]+[[W2(u0+s*rad*.71,v0,wall+1.93),W2(u0+s*rad*.71,v1,wall+1.93)] for s in(-1,1)],.045,STEEL,f'purl{h}')
    for v,s in(((v0-.02,-1),(v1+.02,1)) if w else ()):
        DW=1.25;OPEN=s<0 and h in(0,3);hd=2.45;zt=lambda u:wall+2.75*math.sqrt(max(0,1-(u/rad)**2))
        us=[-rad,-3.4,-2.9,-2.2,-DW];lf=[W2(u0+u,v,-.5) for u in us]+[W2(u0+u,v,zt(u)) for u in us];rt_=[W2(u0-u,v,-.5) for u in us]+[W2(u0-u,v,zt(u)) for u in us]
        for ev in(lf,rt_):C.objects.link(mesh(f'end{h}{s}',ev,[(i,i+1,i+6,i+5) for i in range(4)],None,FILM,False))
        tu=np.linspace(-DW,DW,7);C.objects.link(mesh(f'end{h}{s}',[W2(u0+u,v,hd) for u in tu]+[W2(u0+u,v,zt(u)) for u in tu],[(i,i+1,i+8,i+7) for i in range(6)],None,FILM,False))
        for e in(-1,1):
            c0=e*(DW*(1.5 if OPEN else .5));vv=v+(.07*s if OPEN else 0);a0,b0=c0-DW/2,c0+DW/2
            C.objects.link(mesh('leafdoor',[W2(u0+a0,vv,.05),W2(u0+b0,vv,.05),W2(u0+b0,vv,hd),W2(u0+a0,vv,hd)],[(0,1,2,3)],None,FILM,False));tube([[W2(u0+a0,vv,.05),W2(u0+b0,vv,.05),W2(u0+b0,vv,hd),W2(u0+a0,vv,hd),W2(u0+a0,vv,.05),W2(u0+b0,vv,hd)]],.05,TIMBER,'leafdoor')
        tube([[W2(u0-DW*2.1,v+.05*s,hd+.06),W2(u0+DW*2.1,v+.05*s,hd+.06)]],.05,STEEL,'rail')
        # louver over the door
        lv=[W2(u0+u,v+.03*s,z) for u,z in((-.55,2.75),(.55,2.75),(.55,3.55),(-.55,3.55))];C.objects.link(mesh('louver',lv,[(0,1,2,3)],None,DARK,False));tube([lv+[lv[0]]]+[[W2(u0-.55,v+.06*s,z),W2(u0+.55,v+.06*s,z)] for z in(2.9,3.05,3.2,3.35)],.028,STEEL,'louver')
        DW=1.25;tube([[W2(u0-DW,v,0),W2(u0-DW,v,2.45),W2(u0+DW,v,2.45),W2(u0+DW,v,0)],[W2(u0-rad*.74,v,0),W2(u0-rad*.74,v,wall+1.75)],[W2(u0+rad*.74,v,0),W2(u0+rad*.74,v,wall+1.75)],[W2(u0-rad,v,.1),W2(u0+rad,v,.1)]],.065,TIMBER,f'frame{h}{s}')
    for r_ in((-2.7,-1.45,1.45,2.7) if h!=GLASS else ()):
        for v in np.arange(v0+1.0,v1-1.0,.5):inP.append((*W2(u0+r_+rng.uniform(-.06,.06),v+rng.uniform(-.1,.1),0),h))
    if 0:
        for v in np.arange(v0+2.5,v1-1,3.6):
            for s in(-1.4,1.4):
                me=bpy.data.meshes.new('b');o=None
                x,y,z=W2(u0+s,v,3.15);C.objects.link(mesh('bulb',[(x-.09,y-.5,z),(x+.09,y-.5,z),(x+.09,y+.5,z),(x-.09,y+.5,z)],[(0,1,2,3)],None,bulb,False))
    if GLOW:
        for v in np.linspace(v0+3.75,v1-3.75,4):
            ld=bpy.data.lights.new('in','AREA');ld.shape='RECTANGLE';ld.size=3;ld.size_y=6;ld.energy=1050*GLOW*(1.1 if h%2 else .8);ld.color=lin('#ffa24a');lo=bpy.data.objects.new('in',ld);lo.location=W2(u0,v,2.9);lo.visible_camera=lo.visible_glossy=lo.visible_transmission=False;C.objects.link(lo)
# plants inside: vines hung on strings in three houses, leafy greens in one
inP=np.array(inP);n=len(inP);ty=inP[:,3].astype(int);vine=ty!=2;t=np.where(vine[:,None],np.ones(3),np.array(lin('#7fbf4a')))*(.85+.4*rng.random((n,1)));scatter('inside',inP[:,:3],rng.uniform(0,6.28,n),np.where(vine,1.0,1.15)*rng.uniform(.92,1.1,n),[rng.choice(K0[16 if q_ else 0]) for q_ in vine],t)
soilm=simple('bedsoil','#3d2c20',.95);u1=(GLASS-2)*(HW+GAP)+OFF
for h in(0,2,3,4):
    u0=(h-2)*(HW+GAP)+OFF
    for c_ in(-2.1,2.1):C.objects.link(mesh('bedsoil',[W2(u0+c_-1.15,-HL/2+.6,.09),W2(u0+c_+1.15,-HL/2+.6,.09),W2(u0+c_+1.15,HL/2-.6,.09),W2(u0+c_-1.15,HL/2-.6,.09)],[(0,1,2,3)],None,soilm,False))
bench=simple('bench','#b9b4a4',.7);tray=simple('tray','#1f2a26',.6);tp=[];tt=[]
for c_,wd_ in((-2.35,2.0),(2.35,2.0)):
    C.objects.link(mesh('bench',[W2(u1+c_-wd_/2,-14,.86),W2(u1+c_+wd_/2,-14,.86),W2(u1+c_+wd_/2,14,.86),W2(u1+c_-wd_/2,14,.86)],[(0,1,2,3)],None,bench,False));tube([[W2(u1+c_+e*wd_/2,y,.0),W2(u1+c_+e*wd_/2,y,.86)] for e in(-1,1) for y in np.arange(-14,14.1,4)]+[[W2(u1+c_+e*wd_/2,-14,.86),W2(u1+c_+e*wd_/2,14,.86)] for e in(-1,1)],.04,STEEL,'bench')
    for y in np.arange(-13.6,13.6,.72):
        for e in(-.62,0.,.62):
            C.objects.link(mesh('tray',[W2(u1+c_+e+x_*.27,y+z_*.32,.91) for x_,z_ in((-1,-1),(1,-1),(1,1),(-1,1))],[(0,1,2,3)],None,tray,False));k=lin(['#8fce4a','#4f9a48','#b6d65a','#7a2f4a','#5fae6a'][int(rng.integers(5))])
            for a_ in(-.16,.0,.16):
                for b_ in(-.22,-.07,.08,.23):tp.append(W2(u1+c_+e+a_,y+b_,.92));tt.append(np.array(k)*rng.uniform(.8,1.25))
n=len(tp);scatter('inside',np.array(tp),rng.uniform(0,6.28,n),rng.uniform(.24,.40,n),rng.choice(K0[0],n),np.array(tt))
# a shingled packing shed at the end of the row
def shed(cx,cy,w,l,h,yaw):
    z=float(at(Z,cx,cy)[0])-.1;c,s=math.cos(yaw),math.sin(yaw);P=lambda x,y,q:(cx+x*c-y*s,cy+x*s+y*c,z+q);rf_=h+w*.42
    v=[P(-w/2,-l/2,-1),P(w/2,-l/2,-1),P(w/2,l/2,-1),P(-w/2,l/2,-1),P(-w/2,-l/2,h),P(w/2,-l/2,h),P(w/2,l/2,h),P(-w/2,l/2,h)]
    m,N,L=M('shingle');o=node(N,'ShaderNodeOutputMaterial');p=node(N,'ShaderNodeBsdfPrincipled',Roughness=.9);br=node(N,'ShaderNodeTexBrick',Scale=1.);br.inputs['Color1'].default_value=(*lin('#8f8c80'),1);br.inputs['Color2'].default_value=(*lin('#6f6c62'),1);br.inputs['Mortar'].default_value=(*lin('#5d5a50'),1);br.inputs['Brick Width'].default_value=.15;br.inputs['Row Height'].default_value=.17;br.inputs['Mortar Size'].default_value=.008;tc=node(N,'ShaderNodeTexCoord');cx_=node(N,'ShaderNodeCombineXYZ');sx=node(N,'ShaderNodeSeparateXYZ');ad=node(N,'ShaderNodeMath');L.new(tc.outputs['Object'],sx.inputs[0]);L.new(sx.outputs[0],ad.inputs[0]);L.new(sx.outputs[1],ad.inputs[1]);L.new(ad.outputs[0],cx_.inputs[0]);L.new(sx.outputs[2],cx_.inputs[1]);L.new(cx_.outputs[0],br.inputs['Vector']);L.new(br.outputs[0],p.inputs['Base Color']);L.new(p.outputs[0],o.inputs[0])
    C.objects.link(mesh('shed',v,[(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],None,m,False));C.objects.link(mesh('gab',[P(-w/2,-l/2,h),P(w/2,-l/2,h),P(0,-l/2,rf_),P(-w/2,l/2,h),P(w/2,l/2,h),P(0,l/2,rf_)],[(0,1,2),(4,3,5)],None,m,False))
    e=.35;C.objects.link(mesh('roof',[P(-w/2-e,-l/2-e,h-.3),P(0,-l/2-e,rf_+.06),P(0,l/2+e,rf_+.06),P(-w/2-e,l/2+e,h-.3),P(w/2+e,-l/2-e,h-.3),P(w/2+e,l/2+e,h-.3)],[(0,1,2,3),(1,4,5,2)],None,simple('roof','#4c5550',.6),False))
    win=simple('win','#ffd28a' if GLOW else '#2a3a3a',.2,0,'#ffb75e' if GLOW else None,1.1*GLOW+.25);tr_=simple('trim','#e9ebe2',.6)
    for x0,x1,z0,z1,mt in((-1.35,1.35,0,2.3,simple('barnin','#6b4a2c',.9,0,'#ffae55' if GLOW else '#c98a4a',(.30*GLOW+.05))),(-w/2+.5,-w/2+1.5,1.2,2.2,win),(w/2-1.5,w/2-.5,1.2,2.2,win)):
        C.objects.link(mesh('o',[P(x0,-l/2-.03,z0),P(x1,-l/2-.03,z0),P(x1,-l/2-.03,z1),P(x0,-l/2-.03,z1)],[(0,1,2,3)],None,mt,False));tube([[P(x0,-l/2-.05,z0),P(x0,-l/2-.05,z1),P(x1,-l/2-.05,z1),P(x1,-l/2-.05,z0)]]+([[P((x0+x1)/2,-l/2-.05,z0),P((x0+x1)/2,-l/2-.05,z1)],[P(x0,-l/2-.05,(z0+z1)/2),P(x1,-l/2-.05,(z0+z1)/2)]] if mt is win else []),.06,tr_,'t')
    for y0 in(-l/2+1.2,-.5,l/2-2.2):C.objects.link(mesh('o',[P(-w/2-.03,y0,1.2),P(-w/2-.03,y0+1,1.2),P(-w/2-.03,y0+1,2.2),P(-w/2-.03,y0,2.2)],[(0,1,2,3)],None,win,False))
sx_,sy_=W2(-PADW+5,-3,0)[:2];shed(sx_,sy_,7.4,11.,3.5,HA)
def solid(cx,cy,cz,yaw,parts,mt,nm='prop'):
    c_,s_=math.cos(yaw),math.sin(yaw);v=[];q=[]
    for x0,x1,y0,y1,z0,z1,*tp_ in parts:
        k=len(v);t_=tp_[0] if tp_ else 1.;mx,my=(x0+x1)/2,(y0+y1)/2
        for z,f_ in((z0,1.),(z1,t_)):
            for x,y in((x0,y0),(x1,y0),(x1,y1),(x0,y1)):x=mx+(x-mx)*f_;y=my+(y-my)*f_;v.append((cx+x*c_-y*s_,cy+x*s_+y*c_,cz+z))
        q+=[(k,k+1,k+2,k+3),(k+4,k+5,k+6,k+7),(k,k+1,k+5,k+4),(k+1,k+2,k+6,k+5),(k+2,k+3,k+7,k+6),(k+3,k,k+4,k+7)]
    C.objects.link(mesh(nm,v,q,None,mt,False))
gz=lambda x,y:float(at(Z,x,y)[0])
white_=simple('wt','#e9ebe2',.55);roof_=simple('rf','#3f4844',.6);stone=simple('stone','#5f5e58',.9);red_=simple('tractor','#2f6f52',.35);blk=simple('tyre','#17191a',.85);rim=simple('rim','#d9b23a',.5)
rz=gz(sx_,sy_)-.1+3.5+7.4*.42
solid(sx_,sy_,rz,HA,[(-.75,.75,-.75,.75,-.5,1.05)],white_);solid(sx_,sy_,rz,HA,[(-1.,1.,-1.,1.,1.05,2.0,.05)],roof_);solid(sx_,sy_,rz,HA,[(-.45,.45,-.78,.78,.1,.85),(-.78,.78,-.45,.45,.1,.85)],simple('cup','#ffd28a' if GLOW else '#33443f',.3,0,'#ffb75e' if GLOW else None,1.2*GLOW))
solid(sx_,sy_,gz(sx_,sy_)-1.2,HA,[(-3.74,3.74,-5.54,5.54,-1.5,1.35)],stone)
# a lean-to with crates under it
L_=lambda u,v:(sx_+u*ca-v*sa,sy_+u*sa+v*ca)
solid(sx_,sy_,gz(sx_,sy_),HA,[(5.6,5.75,-4.6,-4.45,-.5,2.3),(5.6,5.75,-.1,.05,-.5,2.3),(5.6,5.75,4.4,4.55,-.5,2.3)],TIMBER)
C.objects.link(mesh('prop',[(*L_(3.6,-5.),gz(sx_,sy_)+3.1),(*L_(6.1,-5.),gz(sx_,sy_)+2.25),(*L_(6.1,5.),gz(sx_,sy_)+2.25),(*L_(3.6,5.),gz(sx_,sy_)+3.1)],[(0,1,2,3)],None,roof_,False))
if GLOW:
    x_,y_=L_(0,-6.6);ld=bpy.data.lights.new('lamp','POINT');ld.energy=420*GLOW;ld.color=lin('#ffb25e');ld.shadow_soft_size=.25;lo=bpy.data.objects.new('lamp',ld);lo.location=(x_,y_,gz(sx_,sy_)+3.0);C.objects.link(lo)
def wheel(x,y,z,R,w,yaw):
    ax=(math.cos(yaw),math.sin(yaw));v=[];q=[];sg=22
    for off,rr in((-w/2,R*.55),(-w/2,R*.93),(-w*.3,R),(w*.3,R),(w/2,R*.93),(w/2,R*.55)):
        for k in range(sg):t=k/sg*6.2832;v.append((x+ax[0]*off-ax[1]*rr*math.cos(t),y+ax[1]*off+ax[0]*rr*math.cos(t),z+R+rr*math.sin(t)))
    for i in range(5):
        for k in range(sg):q.append((i*sg+k,i*sg+(k+1)%sg,(i+1)*sg+(k+1)%sg,(i+1)*sg+k))
    C.objects.link(mesh('prop',v,q,None,blk))
    for e in(-1,1):
        vv=[(x+ax[0]*w*.38*e,y+ax[1]*w*.38*e,z+R)]+[(x+ax[0]*w*.42*e-ax[1]*R*.6*math.cos(k/sg*6.2832),y+ax[1]*w*.42*e+ax[0]*R*.6*math.cos(k/sg*6.2832),z+R+R*.6*math.sin(k/sg*6.2832)) for k in range(sg)];C.objects.link(mesh('prop',vv,[(0,1+k,1+(k+1)%sg) for k in range(sg)],None,rim,False))
def tractor(x,y,yaw):                                 # drives along its own +y
    z=min(gz(x,y),gz(x+.8,y));c_,s_=math.cos(yaw),math.sin(yaw);W=lambda u,v:(x+u*c_-v*s_,y+u*s_+v*c_)
    for u in(-.85,.85):wheel(*W(u,-.75),z,.78,.42,yaw);wheel(*W(u*.86,1.35),z,.44,.26,yaw)
    solid(x,y,z,yaw,[(-.36,.36,.05,1.95,.72,1.42,.93),(-.45,.45,-1.15,.1,.62,1.0)],red_);solid(x,y,z,yaw,[(-1.1,-.62,-1.35,-.05,1.45,1.6,.9),(.62,1.1,-1.35,-.05,1.45,1.6,.9)],red_);solid(x,y,z,yaw,[(-.30,.30,1.95,2.02,.78,1.34)],DARK);solid(x,y,z,yaw,[(-.28,.28,-1.0,-.55,1.0,1.18),(-.28,.28,-1.05,-.95,1.18,1.6)],blk)
    tube([[(*W(-.42,-1.1),z+1.),(*W(-.42,-1.1),z+2.35)],[(*W(.42,-1.1),z+1.),(*W(.42,-1.1),z+2.35)],[(*W(.25,1.1),z+1.4),(*W(.25,1.1),z+2.05)],[(*W(0,.05),z+1.3),(*W(0,-.3),z+1.55)]],.04,blk,'prop');solid(x,y,z,yaw,[(-.72,.72,-1.35,.15,2.35,2.43)],white_)
    # a harvest wagon behind
    solid(x,y,z,yaw,[(-.85,.85,-5.1,-2.1,.72,.86)],TIMBER);tube([[(*W(0,-1.2),z+.6),(*W(0,-2.1),z+.75)]],.05,blk,'prop')
    for u in(-.78,.78):wheel(*W(u,-4.4),z,.36,.2,yaw);wheel(*W(u,-2.8),z,.36,.2,yaw)
    for i in range(18):
        u,v=-.55+.55*(i%3),-4.8+.48*((i//3)%6);solid(*W(u,v),z+.86,yaw,[(-.24,.24,-.2,.2,0,.3)],crate_[i%3])
        gp.append((*W(u,v),z+1.13));gt.append(np.array(lin(['#7fbf4a','#c5402a','#a9cf5a','#d99a2e'][i%4])))
crate_=[simple('cr'+str(i),k,.8) for i,k in enumerate(('#b08d57','#9a7844','#c5a56b'))];gp=[];gt=[]
def pads():
    r_=np.random.default_rng(8);m,N,L=M('lily');o=node(N,'ShaderNodeOutputMaterial');p=node(N,'ShaderNodeBsdfPrincipled',Roughness=.35);vc=node(N,'ShaderNodeAttribute',attribute_name='Col');L.new(vc.outputs['Color'],p.inputs['Base Color']);L.new(p.outputs[0],o.inputs[0]);v=[];q=[];c=[];done=[]
    for cl_ in range(46):
        y0=r_.uniform(-16,92);sd=r_.choice((-1,1));w=float(RW(y0));x0=float(RX(y0))+sd*w*r_.uniform(.55,.95)
        for _ in range(r_.integers(8,26)):
            x=x0+r_.normal(0,.9);y=y0+r_.normal(0,1.7);R=r_.uniform(.22,.5)
            if D[int((y-Y0)/RES)%ny,int((x-X0)/RES)%nx]>WID[int((y-Y0)/RES)%ny,int((x-X0)/RES)%nx]-.1 or any((x-a_)**2+(y-b_)**2<(R+d_)**2*.8 for a_,b_,d_ in done):continue
            done.append((x,y,R));n0=len(v);a0=r_.uniform(0,6.28);g_=np.array(lin(['#4f8f3c','#7fae45','#2f7348'][r_.integers(3)]))*r_.uniform(.7,1.25);v.append((x,y,.035));c.append(g_*.8)
            for k in range(15):t=a0+.22+k/14*5.84;v.append((x+R*math.cos(t),y+R*math.sin(t),.03+.03*r_.random()));c.append(g_*(1.15 if k%2 else .95))
            for k in range(14):q.append((n0,n0+1+k,n0+2+k))
    C.objects.link(mesh('lily',v,q,np.array(c),m,False));print('pads',len(done))
pads()
# harvest crates by the shed
crate=[simple('crate'+str(i),k,.8) for i,k in enumerate(('#b08d57','#9a7844','#c5a56b'))]
def box(cx,cy,cz,w,l,h,yaw,mt):
    c_,s_=math.cos(yaw),math.sin(yaw);P=lambda x,y,z:(cx+x*c_-y*s_,cy+x*s_+y*c_,cz+z);v=[P(x*w/2,y*l/2,z) for z in(0,h) for x,y in((-1,-1),(1,-1),(1,1),(-1,1))];C.objects.link(mesh('crate',v,[(0,1,2,3),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],None,mt,False))
for i in range(13):
    x,y=W2(-PADW+9.4+(i%5)*.75,-9+(i//5)*.6*0+rng.uniform(-.1,.1),0)[:2];box(x,y,float(at(Z,x,y)[0])+(i//5)*.36,.62,.45,.33,HA+rng.uniform(-.15,.15),crate[i%3])
# one small boat on the river, for scale
def boat(x,y,yaw):
    c,s=math.cos(yaw),math.sin(yaw);P=lambda u,v,z:(x+1.45*(u*c-v*s),y+1.45*(u*s+v*c),1.45*z);ns=14;v=[];q=[];t=np.linspace(-1,1,ns)
    for i,k in enumerate(t):
        w=.78*(1-abs((k-.0))**2.6);z=.40+.26*k*k*k*k
        for e,zz in((-1,z),(-.72,.05),(0,.03),(.72,.05),(1,z)):v.append(P(k*2.2,e*w,zz))
    for i in range(ns-1):
        for j in range(4):q.append((i*5+j,i*5+j+1,(i+1)*5+j+1,(i+1)*5+j))
    C.objects.link(mesh('hull',v,q,None,simple('hull','#e6e4d6',.45)))
    for k in(-.45,.15):C.objects.link(mesh('seat',[P(k*2.2-.13,-.62,.30),P(k*2.2+.13,-.62,.30),P(k*2.2+.13,.62,.30),P(k*2.2-.13,.62,.30)],[(0,1,2,3)],None,TIMBER,False))
    tube([[P(t_*2.2,e*.78*(1-abs(t_)**2.6),.41+.26*t_**4) for t_ in np.linspace(-1,1,25)] for e in(-1,1)],.05,TIMBER,'oar')
    for e in(-1,1):
        tube([[P(-.35,e*.30,.92),P(-.10,e*.85,.47),P(.28,e*2.25,.06)]],.032,TIMBER,'oar');C.objects.link(mesh('oar',[P(.22,e*2.0,.10),P(.40,e*2.05,.09),P(.52,e*2.62,.0),P(.32,e*2.62,.0)],[(0,1,2,3)],None,TIMBER,False))
    if a.time=='night':return
    def lathe(pr,mt,sg=18):
        v=[P(cx+R*math.cos(t),R*sq*math.sin(t),z) for cx,R,z,sq in pr for t in np.linspace(0,6.283,sg,endpoint=False)];C.objects.link(mesh('oar',v,[(i*sg+j,i*sg+(j+1)%sg,(i+1)*sg+(j+1)%sg,(i+1)*sg+j) for i in range(len(pr)-1) for j in range(sg)],None,mt))
    coat=simple('coat','#d9a62e',.85);skin=simple('skin','#8a5a3c',.7);straw=simple('straw','#d8c08a',.9);band=simple('band','#2c4a3c',.8);jean=simple('jean','#2f4a5c',.9)
    lathe([(-.62,.20,.42,1.2),(-.62,.23,.55,1.2),(-.60,.20,.75,1.25),(-.57,.23,1.0,1.35),(-.55,.20,1.13,1.4),(-.54,.08,1.21,1.),(-.54,.05,1.22,1.)],coat);lathe([(-.53,.06,1.18,1),(-.53,.075,1.28,1),(-.53,.115,1.36,1),(-.53,.115,1.46,1),(-.53,.05,1.55,1)],skin)
    lathe([(-.53,.34,1.455,1),(-.53,.26,1.475,1),(-.53,.145,1.49,1)],straw);lathe([(-.53,.147,1.485,1),(-.53,.142,1.535,1)],band);lathe([(-.53,.142,1.535,1),(-.53,.12,1.62,1),(-.53,.07,1.645,1),(-.53,.001,1.64,1)],straw)
    for e in(-1,1):tube([[P(-.56,e*.27,1.08),P(-.50,e*.36,.88),P(-.33,e*.31,.93)]],.062,coat,'oar');tube([[P(-.55,e*.13,.48),P(-.15,e*.17,.56),P(.12,e*.17,.18)]],.085,jean,'oar')
def person(x,y,yaw,shirt,bend=0.,load=False):
    if a.time=='night':return                          # nobody picks in the dark
    z=gz(x,y);c_,s_=math.cos(yaw),math.sin(yaw);hipz=.86
    def P(u,v,h):                                    # bends forward (+v) at the hip
        if h>hipz:d=h-hipz;v,h=v+d*math.sin(bend),hipz+d*math.cos(bend)
        return(x+u*c_-v*s_,y+u*s_+v*c_,z+h)
    def turn(pr,mt,sg=14):
        v=[P(R*1.25*math.cos(t) if R>.13 and h_<1.45 else R*math.cos(t),R*math.sin(t)*(.75 if h_<1.45 else 1),h_) for R,h_ in pr for t in np.linspace(0,6.283,sg,endpoint=False)];C.objects.link(mesh('oar',v,[(i*sg+j,i*sg+(j+1)%sg,(i+1)*sg+(j+1)%sg,(i+1)*sg+j) for i in range(len(pr)-1) for j in range(sg)],None,mt))
    sm_=simple('shirt',shirt,.85);jn=simple('jean','#2f4a5c',.9);sk=simple('skin',['#8a5a3c','#c08a66','#6a4430'][int(rng.integers(3))],.7);sw=simple('straw','#d8c08a',.9)
    for e in(-1,1):tube([[P(e*.10,0,.03),P(e*.10,.02,.45),P(e*.09,0,.88)]],.085,jn,'oar')
    turn([(.17,.84),(.18,1.0),(.185,1.25),(.17,1.38),(.07,1.46)],sm_);turn([(.05,1.44),(.065,1.52),(.10,1.58),(.105,1.68),(.05,1.77)],sk);turn([(.29,1.665),(.13,1.70),(.125,1.80),(.06,1.83),(.001,1.825)],sw)
    hz=.95 if load else 1.0-.42*bend
    for e in(-1,1):
        sh_=P(e*.22,0,1.36);hd_=(x+e*.17*c_-(.42+.35*bend)*s_,y+e*.17*s_+(.42+.35*bend)*c_,z+hz);md=tuple((np.array(sh_)+np.array(hd_))/2+np.array((e*.09*c_,e*.09*s_,-.05)));tube([[sh_,md,hd_]],.05,sm_,'oar')
    if load:
        q_=(x-.52*s_,y+.52*c_);solid(*q_,z+.88,yaw,[(-.27,.27,-.19,.19,0,.28)],crate_[0]);gp.append((*q_,z+1.12));gt.append(np.array(lin('#8fce4a')))
def spot(x,y):                                        # the nearest path between rows
    i,j=int((y-Y0)/RES),int((x-X0)/RES);w_=8;g_=(crop[i-w_:i+w_,j-w_:j+w_])*(np.abs(rf[i-w_:i+w_,j-w_:j+w_]-.5)<.2);d_=__import__('numpy').where(~(crop[i-w_:i+w_,j-w_:j+w_]&(np.abs(rf[i-w_:i+w_,j-w_:j+w_]-.5)<.28)))
    if not len(d_[0]):return x,y
    k=np.argmin((d_[0]-w_)**2+(d_[1]-w_)**2);return X0+(j-w_+d_[1][k])*RES,Y0+(i-w_+d_[0][k])*RES
for px_,py_,yw,sh,bn,lo_ in((-19,31,2.6,'#e9e2cc',1.05,False),(-17.2,33.5,-.6,'#3f7f8f',1.0,False),(-23,22,.4,'#d9a62e',0.,True),(25,18,.9,'#4f8a5a',.95,False),(30,33,2.2,'#e9e2cc',.0,True),(38,21,-1.2,'#3f7f8f',.9,False)):person(*spot(px_,py_),yw,sh,bn,lo_)
u0_=(0-2)*(HW+GAP)+OFF
for u_,v_,yw,sh,ld_ in((u0_+.3,-HL/2-2.2,HA+3.0,'#d9a62e',True),(u0_+3*(HW+GAP)-.4,-HL/2-3.4,HA+.3,'#e9e2cc',False)):person(*W2(u_,v_,0)[:2],yw,sh,0.,ld_)
tx,ty_=W2(PADW*.34,-HL/2-6.9,0)[:2];tractor(tx,ty_,HA+math.pi/2)
n=len(gp);scatter('inside',np.repeat(np.array(gp),4,0)+rng.normal(0,.09,(n*4,3))*np.array((1,1,.2)),rng.uniform(0,6.28,n*4),rng.uniform(.28,.42,n*4),rng.choice(K0[0],n*4),np.repeat(np.array(gt),4,0))
def bridge(yb):
    cx=float(RX(yb));dx=float(RX(yb,1));L=math.hypot(1,dx);tx_,ty__=1/L,-dx/L;w=float(RW(yb))+2.6;bw=1.05;N_=34;P=lambda a_,b_,h_:(cx+tx_*a_-ty__*b_,yb+ty__*a_+tx_*b_,h_)
    za,zb=gz(*P(-w,0,0)[:2]),gz(*P(w,0,0)[:2]);dk=lambda a_:za+(zb-za)*(a_/w+1)/2+1.15*(1-(a_/w)**2)+.08
    for i in range(N_):a0=-w+2*w*i/N_;a1=a0+2*w/N_*.86;C.objects.link(mesh('prop',[P(a0,-bw,dk(a0)),P(a1,-bw,dk(a1)),P(a1,bw,dk(a1)),P(a0,bw,dk(a0))],[(0,1,2,3)],None,wood_[i%3],False))
    A_=np.linspace(-w,w,25)
    for e in(-1,1):
        tube([[P(k,e*bw,dk(k)-.08) for k in A_]],.12,wood_[1],'prop');tube([[P(k,e*bw,dk(k)+1.0) for k in A_],[P(k,e*bw,dk(k)+.55) for k in A_]],.045,wood_[0],'prop');tube([[P(k,e*bw,dk(k)-.1),P(k,e*bw,dk(k)+1.08)] for k in np.linspace(-w,w,9)]+[[P(k,e*bw,-1.5),P(k,e*bw,dk(k))] for k in(-w*.45,w*.45)],.07,wood_[2],'prop')
wood_=[simple('wd'+str(i),k,.85) for i,k in enumerate(('#a89a80','#8b7d64','#b9ab90'))]
bridge(57.)
def sail(x,y,sz,yaw):
    c_,s_=math.cos(yaw),math.sin(yaw);P=lambda u,v,h:(x+sz*(u*c_-v*s_),y+sz*(u*s_+v*c_),sz*h);ns=11;v=[];q=[]
    for i,k in enumerate(np.linspace(-1,1,ns)):
        w=.95*(1-max(k,-.2)**2 if k>0 else 1-.25*k*k);zz=.75+.25*k*k
        for e,h_ in((-1,zz),(-.6,.0),(0,-.1),(.6,.0),(1,zz)):v.append(P(k*3.4,e*w,h_))
    for i in range(ns-1):
        for j in range(4):q.append((i*5+j,i*5+j+1,(i+1)*5+j+1,(i+1)*5+j))
    C.objects.link(mesh('sail',v,q,None,white_));cl_=simple('cloth','#f3efe2',.8)
    for b_ in(((.6,1.2),(-3.0,1.3),(.6,9.4)),((.9,1.1),(3.3,1.0),(.75,7.8))):
        v=[];q=[];A0,B0,C0=[np.array((p_[0],0,p_[1])) for p_ in b_];m_=8
        for i in range(m_+1):
            for j in range(m_+1-i):a_,b__=i/m_,j/m_;p_=A0*(1-a_-b__)+C0*a_+B0*b__;v.append(P(p_[0],.75*b__*(1-a_-b__)*3+.2*b__,p_[2]))
        ix=lambda i,j:sum(m_+1-k for k in range(i))+j
        for i in range(m_):
            for j in range(m_-i):
                q.append((ix(i,j),ix(i,j+1),ix(i+1,j)))
                if j<m_-i-1:q.append((ix(i,j+1),ix(i+1,j+1),ix(i+1,j)))
        C.objects.link(mesh('sail',v,q,None,cl_))
    tube([[P(.7,0,.6),P(.7,0,9.8)],[P(.7,0,1.2),P(-3.1,.2,1.3)]],.07*sz,TIMBER,'sail')
for x,y,sz,yw in((34,330,1.9,.5),(78,455,1.9,.35),(-120,520,2.0,2.7)):sail(x,y,sz,yw)
def light_(x,y):
    R=np.random.default_rng(3);xs_=np.linspace(-1,1,60);v=[];q=[]
    for j in range(24):
        for i in range(60):r_=math.hypot(xs_[i],(j/23*2-1));v.append((x+xs_[i]*95,y+(j/23*2-1)*26+xs_[i]*20,5.2*max(0,1-r_**2.2)*(.6+.8*float(vnoise(np.array(i*.3),np.array(j*.3),7)))-.5))
    for j in range(23):
        for i in range(59):q.append((j*60+i,j*60+i+1,(j+1)*60+i+1,(j+1)*60+i))
    C.objects.link(mesh('far',v,q,None,simple('dune','#c0ae84',1.)));sg=20;v0_=list(v)
    def turn(pr,mt):
        v=[(x+r_*math.cos(t),y+r_*math.sin(t),h_) for r_,h_ in pr for t in np.linspace(0,6.283,sg,endpoint=False)];C.objects.link(mesh('far',v,[(i*sg+j,i*sg+(j+1)%sg,(i+1)*sg+(j+1)%sg,(i+1)*sg+j) for i in range(len(pr)-1) for j in range(sg)],None,mt))
    turn([(3.3,2),(2.3,17.5)],white_);turn([(3.1,17.5),(3.1,18.1),(1.6,18.1)],roof_);turn([(1.5,18.1),(1.5,20.6)],simple('lamp','#ffe3a8',.3,0,'#ffcf7a',(2.+16*GLOW)));turn([(2.1,20.6),(1.2,21.8),(.05,22.8)],roof_)
    k=R.choice(len(v0_),2600);p_=np.array(v0_)[k]+np.c_[R.uniform(-1.5,1.5,(2600,2)),np.zeros(2600)];p_=p_[(p_[:,2]>.7)&(np.hypot(p_[:,0]-x,p_[:,1]-y)>5)&(abs(p_[:,0]-x-13)>7)];m_=len(p_);bs=R.random(m_)<.05
    scatter('far',p_-np.array((0,0,.35)),R.uniform(0,6.28,m_),np.where(bs,R.uniform(.22,.42,m_),R.uniform(1.6,3.2,m_)),np.where(bs,R.choice(K0[6],m_),R.choice(K0[5],m_)),np.where(bs[:,None],np.array(lin('#4c7048')),np.array(lin('#9aa860')))*R.uniform(.7,1.25,(m_,1)))
    solid(x+13,y+1,3.4,.2,[(-5,5,-3.2,3.2,0,4.2)],white_,'far');solid(x+13,y+1,7.6,.2,[(-5.4,5.4,-3.6,3.6,0,3.,.25)],roof_,'far')
light_(150.,470.)
BY=30.;boat(float(RX(BY))-.3,BY,math.atan2(1,float(RX(BY,1)))+math.pi)
# ------------------------------------------------------------------ light, camera, picture
LT={'dawn':dict(el=13,az=-62,sun=8.2,col='#ffbe74',hor='#ffd9a0',mid='#4d9a98',top='#0c4552',glow='#ffb45c',g=1.5,amb=2.5,cam=.74,ex=.78),
 'day':dict(el=40,az=-60,sun=4.6,col='#fff0d8',hor='#cfe3dc',mid='#4f97a6',top='#17596f',glow='#fff3d8',g=.25,amb=1.0,cam=.7,ex=.95),
 'dusk':dict(el=9,az=-66,sun=3.4,col='#ff9a5c',hor='#f0a066',mid='#3a7488',top='#0b2c40',glow='#ff8a3c',g=1.3,amb=2.9,cam=.60,ex=1.32),
 'night':dict(el=38,az=-40,sun=.55,col='#a8cbe0',hor='#2f6470',mid='#0d3040',top='#041019',glow='#7fb0c0',g=.2,amb=2.6,cam=.72,ex=1.45)}[a.time]
el,az=math.radians(LT['el']),math.radians(LT['az'])
Wd=bpy.data.worlds.new('w');S.world=Wd;Wd.use_nodes=True;N,L=Wd.node_tree.nodes,Wd.node_tree.links;N.clear()
def ma(op,x,y=None,**k):
    n=node(N,'ShaderNodeMath',operation=op,**k)
    for i,v in enumerate((x,y)):
        if v is None:continue
        if isinstance(v,(int,float)):n.inputs[i].default_value=v
        else:L.new(v,n.inputs[i])
    return n.outputs[0]
tc=node(N,'ShaderNodeTexCoord');sp_=node(N,'ShaderNodeSeparateXYZ');L.new(tc.outputs['Generated'],sp_.inputs[0]);up=ma('MAXIMUM',sp_.outputs[2],0.)
rp=node(N,'ShaderNodeValToRGB');L.new(ma('POWER',up,.6),rp.inputs[0]);e=rp.color_ramp.elements;e[0].position=0;e[0].color=(*lin(LT['hor']),1);e[1].position=.52;e[1].color=(*lin(LT['top']),1);q=rp.color_ramp.elements.new(.21);q.color=(*lin(LT['mid']),1)
dt=node(N,'ShaderNodeVectorMath',operation='DOT_PRODUCT');dt.inputs[1].default_value=(math.sin(az),math.cos(az),.08);L.new(tc.outputs['Generated'],dt.inputs[0]);toward=ma('POWER',ma('MAXIMUM',ma('MULTIPLY_ADD',dt.outputs['Value'],.5),0.),11.)
toward.node.inputs[0].links[0].from_node.inputs[0].links[0].from_node.inputs[2].default_value=.5
low=ma('POWER',ma('SUBTRACT',1.,ma('MINIMUM',up,1.)),7.);gm=node(N,'ShaderNodeMix',data_type='RGBA',blend_type='ADD');gm.inputs[7].default_value=(*lin(LT['glow']),1);L.new(rp.outputs[0],gm.inputs[6]);L.new(ma('MULTIPLY',ma('MULTIPLY',toward,low),LT['g']),gm.inputs[0]);gm.clamp_factor=False
cz=node(N,'ShaderNodeTexNoise',Scale=2.2,Detail=5.,Roughness=.55,Distortion=.4);mp=node(N,'ShaderNodeMapping');mp.inputs['Scale'].default_value=(1,1,9);L.new(tc.outputs['Generated'],mp.inputs[0]);L.new(mp.outputs[0],cz.inputs['Vector'])
cl=ma('MULTIPLY',ma('MULTIPLY',ma('MAXIMUM',ma('SUBTRACT',cz.outputs[0],.52),0.),3.2),ma('MINIMUM',ma('MULTIPLY',up,26.),1.));cm=node(N,'ShaderNodeMix',data_type='RGBA',blend_type='ADD');cm.clamp_factor=False;cm.inputs[7].default_value=(*[c*.8 for c in lin(LT['hor'])],1);L.new(gm.outputs[2],cm.inputs[6]);L.new(cl,cm.inputs[0])
lp=node(N,'ShaderNodeLightPath');see=ma('MAXIMUM',lp.outputs['Is Camera Ray'],lp.outputs['Is Glossy Ray']);bg1=node(N,'ShaderNodeBackground');bg2=node(N,'ShaderNodeBackground');ow=node(N,'ShaderNodeOutputWorld');mx=node(N,'ShaderNodeMixShader');L.new(cm.outputs[2],bg1.inputs[0]);L.new(cm.outputs[2],bg2.inputs[0]);bg1.inputs[1].default_value=LT['amb'];bg2.inputs[1].default_value=LT['cam'];L.new(see,mx.inputs[0]);L.new(bg1.outputs[0],mx.inputs[1]);L.new(bg2.outputs[0],mx.inputs[2]);L.new(mx.outputs[0],ow.inputs[0])
sd=bpy.data.lights.new('sun','SUN');sd.energy=LT['sun'];sd.angle=math.radians(.9);sd.color=lin(LT['col']);so=bpy.data.objects.new('sun',sd);C.objects.link(so);dv=Vector((math.sin(az)*math.cos(el),math.cos(az)*math.cos(el),math.sin(el)));so.rotation_euler=dv.to_track_quat('Z','Y').to_euler()
cd=bpy.data.cameras.new('cam');cam=bpy.data.objects.new('cam',cd);C.objects.link(cam);S.camera=cam;cd.sensor_width=36;cd.clip_end=90000
if a.shape=='wide':cam.location=(0,-46,36);tgt=Vector((12,60,9.0));cd.lens=32;asp=1080/1920
else:cam.location=(6,-46,36);tgt=Vector((27,60,5));cd.lens=30;cd.sensor_fit='HORIZONTAL';cd.lens=44;asp=2.17
cam.rotation_euler=(tgt-cam.location).to_track_quat('-Z','Y').to_euler()
S.render.engine='CYCLES';cy_=S.cycles;cy_.samples=a.samples;cy_.use_adaptive_sampling=True;cy_.adaptive_threshold=.02;cy_.use_denoising=True;cy_.denoiser='OPENIMAGEDENOISE';cy_.max_bounces=8;cy_.transparent_max_bounces=12;cy_.transmission_bounces=6;cy_.sample_clamp_indirect=6;cy_.caustics_reflective=False;cy_.caustics_refractive=False
if a.gpu:
    pr=bpy.context.preferences.addons['cycles'].preferences
    for t in('CUDA','OPTIX','HIP','ONEAPI'):
        try:
            pr.compute_device_type=t;pr.get_devices();ok=[d for d in pr.devices if d.type==t]
            if ok:
                for d in pr.devices:d.use=d.type==t
                cy_.device='GPU';print('GPU',t,[d.name for d in ok]);break
        except TypeError:pass
if a.threads:S.render.threads_mode='FIXED';S.render.threads=a.threads
S.render.resolution_x=a.width;S.render.resolution_y=round(a.width*asp);S.render.resolution_percentage=100;S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Base Contrast';S.view_settings.exposure=LT['ex']
if a.passes:
    cid={'land':1,'crops':2,'reeds':3,'tuft':3,'lawn':3,'woods':4,'water':5,'far':6,'inside':8,'lily':9,'hull':10,'seat':10,'oar':10,'sail':6,'prop':1}
    for o in list(C.objects)+list(protos.objects):
        nm=o.name.split('.')[0];o.pass_index=cid.get(nm,1 if nm[:3] in('p00','p01','p02','p03','p04','p10','p11','p12','p13','p15') else {'p05':3,'p06':4,'p07':4,'p08':2,'p09':2,'p14':2,'p16':8}.get(nm[:3],7))
    vl=S.view_layers[0];vl.use_pass_position=True;vl.use_pass_object_index=True;cy_.use_denoising=False
    S.render.image_settings.media_type='MULTI_LAYER_IMAGE';S.render.image_settings.file_format='OPEN_EXR_MULTILAYER';S.render.image_settings.color_depth='32'
elif a.out.endswith('.webp'):
    S.render.image_settings.file_format='WEBP';S.render.image_settings.quality=95
else:S.render.image_settings.file_format='PNG'
S.render.filepath=os.path.abspath(a.out)
if a.only:S.render.use_border=S.render.use_crop_to_border=True;S.render.border_min_x,S.render.border_max_x,S.render.border_min_y,S.render.border_max_y=map(float,a.only.split(','))
if a.save:bpy.ops.wm.save_as_mainfile(filepath=os.path.abspath(a.save))
if a.samples:bpy.ops.render.render(write_still=True)
print('done',a.out)
