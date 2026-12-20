"""The walk's leak kinds as photographic renders in the plant kit's light: tape split, fitting, emitter, header.
Each is a patch of bed soil seen from a crouch, about 9 in across. python3 leaks3d.py tape,fitting,emitter,header 600"""
from kit import *
import random
def ftube(P,a,b,m,n=16,up=(0,0,1),flat=1.):
    """Mesh along path P with an elliptical section a (across) by b (up): lay-flat drip tape."""
    P=np.array(P,float); vs=[]; U=np.array(up,float)
    for i in range(len(P)):
        t=nrm(P[min(i+1,len(P)-1)]-P[max(i-1,0)]); s=nrm(np.cross(t,U)); u=nrm(np.cross(s,t))
        for k in range(n):
            th=2*math.pi*k/n; c,sn=math.cos(th),math.sin(th); vs.append(P[i]+s*a*c+u*b*np.sign(sn)*abs(sn)**flat)
    fs=[(j*n+k,j*n+(k+1)%n,(j+1)*n+(k+1)%n,(j+1)*n+k) for j in range(len(P)-1) for k in range(n)]
    return mesh(vs,fs,m)
def ellipse(cx,cy,rx,ry,z,m,wob=.12,seed=1,n=64,soft=False):
    r=np.random.default_rng(seed); ph=r.uniform(0,6,4); vs=[V(cx,cy,z)]; al=[1.]; rings=(.55,.8,1.0) if soft else (1.0,); aa=(1.,.75,0.) if soft else (1.,)
    for rr,a in zip(rings,aa):
        for k in range(n):
            th=2*math.pi*k/n; f=1+wob*(.5*math.sin(3*th+ph[0])+.3*math.sin(5*th+ph[1])+.2*math.sin(8*th+ph[2])); vs.append(V(cx+rx*rr*f*math.cos(th),cy+ry*rr*f*math.sin(th),z)); al.append(a)
    fs=[(0,1+k,1+(k+1)%n) for k in range(n)]
    for j in range(len(rings)-1):
        b0,b1=1+j*n,1+(j+1)*n; fs+=[(b0+k,b1+k,b1+(k+1)%n,b0+(k+1)%n) for k in range(n)]
    o=mesh(vs,fs,m)
    if soft:
        ca=o.data.color_attributes.new('a','FLOAT_COLOR','POINT')
        for i,a in enumerate(al): ca.data[i].color=(a,a,a,1)
    return o
SOIL=lambda:mat('soil','#4e3b2b',.92,noise=9,col2='#3f2f22',bump=.6)
def WETS():
    import kit
    if 'wets' in kit._M: return kit._M['wets']
    m=mat('wets0','#2b2018',.38,noise=11,col2='#20170f',bump=.35); N=m.node_tree.nodes; L=m.node_tree.links; out=N['Material Output']; p=N['Principled BSDF']
    at=N.new('ShaderNodeAttribute'); at.attribute_name='a'; tp=N.new('ShaderNodeBsdfTransparent'); mx=N.new('ShaderNodeMixShader'); L.new(at.outputs['Fac'],mx.inputs[0]); L.new(tp.outputs[0],mx.inputs[1]); L.new(p.outputs[0],mx.inputs[2]); L.new(mx.outputs[0],out.inputs['Surface']); kit._M['wets']=m; return m
WATER=lambda:mat('water','#ffffff',.04,trans=.86,ior=1.33,coat=.5)
PUD=lambda:mat('pud','#3b2b1d',.02,coat=.8)
POLY=lambda:mat('poly','#1d201e',.42,coat=.25,noise=40,col2='#262a27')
def ground(rg,wet=None,puddle=None):
    me=bpy.ops.mesh.primitive_plane_add(size=60,location=(0,6,0)); o=bpy.context.active_object; o.data.materials.append(SOIL())
    clod=mat('clod','#6a5139',.95,noise=20,col2='#4a3828',bump=.8); dark=mat('clod2','#4a382a',.95,noise=20,col2='#382a1f',bump=.8)
    def ico():
        t=(1+5**.5)/2; v=[(-1,t,0),(1,t,0),(-1,-t,0),(1,-t,0),(0,-1,t),(0,1,t),(0,-1,-t),(0,1,-t),(t,0,-1),(t,0,1),(-t,0,-1),(-t,0,1)]
        f=[(0,11,5),(0,5,1),(0,1,7),(0,7,10),(0,10,11),(1,5,9),(5,11,4),(11,10,2),(10,7,6),(7,1,8),(3,9,4),(3,4,2),(3,2,6),(3,6,8),(3,8,9),(4,9,5),(2,4,11),(6,2,10),(8,6,7),(9,8,1)]
        v=[nrm(V(*a)) for a in v]; c={}
        def mid(a,b):
            k=(min(a,b),max(a,b))
            if k not in c: v.append(nrm((v[a]+v[b])/2)); c[k]=len(v)-1
            return c[k]
        g=[]
        for a,b,d in f: ab,bd,da=mid(a,b),mid(b,d),mid(d,a); g+=[(a,ab,da),(b,bd,ab),(d,da,bd),(ab,bd,da)]
        return np.array(v),g
    IV,IF=ico()
    for m_,share in ((clod,.6),(dark,.4)):
        vs=[];fs=[]
        for i in range(int(2400*share)):
            x,y=rg.uniform(-6,6),rg.uniform(-3,10); r=rg.uniform(.02,.08)*(1 if rg.uniform()<.9 else 2.2); a=rg.uniform(0,6.3)
            if puddle and ((x-puddle[0])/(puddle[2]*1.25))**2+((y-puddle[1])/(puddle[3]*1.25))**2<1: continue
            sc=np.array([r,r*rg.uniform(.7,1.3),r*rg.uniform(.35,.6)]); P=IV*sc*(1+.15*rg.normal(0,1,(len(IV),1))); P=P@np.array([[math.cos(a),-math.sin(a),0],[math.sin(a),math.cos(a),0],[0,0,1]]).T+V(x,y,r*.15)
            b=len(vs); vs+=list(P); fs+=[(b+p,b+q,b+w) for p,q,w in IF]
        mesh(vs,fs,m_,smooth=False)
    for i in range(14):  # a little straw and old roots
        x,y=rg.uniform(-7,7),rg.uniform(-3,14); a=rg.uniform(0,6.3); L=rg.uniform(.5,1.2); tube([V(x,y,.03),V(x+math.cos(a)*L*.5,y+math.sin(a)*L*.5,.06),V(x+math.cos(a)*L,y+math.sin(a)*L,.03)],.014,mat('straw','#b59a63',.8,noise=30,col2='#8c7546'))
    if wet: ellipse(*wet,.012,WETS(),seed=3,soft=True,wob=.2)
    if puddle: ellipse(*puddle,.025,PUD(),wob=.22,seed=5)
def drops(rg,pts,r0=.03,r1=.06):
    m=WATER()
    for p in pts:
        bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=10,radius=rg.uniform(r0,r1),location=tuple(p)); bpy.context.active_object.data.materials.append(m); bpy.ops.object.shade_smooth()
def jet(rg,p,v,g=-9.0,T=.32,r=.022,n=40,spread=0,drop=24):
    """A water stream from p with velocity v (in/s scaled), falling under g: a tube that breaks into drops."""
    t=np.linspace(0,T,n); P=np.array([p+v*s+V(0,0,.5*g*s*s) for s in t]); cut=int(n*.62)
    tube(P[:cut],np.linspace(r,r*.7,cut),WATER(),8)
    drops(rg,[P[cut+int(k*(n-cut-1)/max(1,drop-1))]+rg.normal(0,.05+spread,3) for k in range(drop)],r*.8,r*1.5)
    return P[-1]
def camera(fov=30,loc=(0,-4.6,6.6),aim=(0,1.3,0)):
    c=bpy.data.cameras.new('c'); o=link(bpy.data.objects.new('c',c)); bpy.context.scene.camera=o; c.lens_unit='FOV'; c.angle=math.radians(fov)
    o.location=loc; d=V(*aim)-V(*loc); o.rotation_euler=(math.atan2(math.hypot(d[0],d[1]),-d[2]),0,math.atan2(d[1],d[0])-math.pi/2)
def tape(y0=0,x0=-9,x1=9,z=.13,wav=.08):
    x=np.linspace(x0,x1,90); P=np.c_[x,y0+wav*np.sin(x*.45),0*x+z]; return ftube(P,.32,.11,POLY(),flat=.55)
def scene_tape(rg):
    ground(rg,wet=(1.1,1.8,3.4,2.1),puddle=(1.4,1.4,1.5,.75))
    x=np.linspace(-9,9,120); y=.9+.1*np.sin(x*.4); P=np.c_[x,y,0*x+.12]; ftube(P,.32,.11,POLY(),flat=.55)
    # the split: a dark slit and a fan of thin streams from it
    ftube(np.c_[np.linspace(-.25,.25,6),.9+.1*np.sin(np.linspace(-.25,.25,6)*.4)-.31,np.full(6,.19)],.012,.035,mat('slit','#050605',.6))
    for k in range(9):
        a=math.radians(-40+10*k); v=V(math.sin(a)*3.2,-1.2-1.6*math.cos(a)*.3,4.6+rg.uniform(-.6,.6)); jet(rg,V(-.2+.05*k,.62,.2),v*1.0,g=-30,T=.34,r=.024,drop=10,spread=.02)
def scene_fitting(rg):
    ground(rg,wet=(.2,1.4,2.4,1.7),puddle=(.25,1.2,1.0,.55))
    x=np.linspace(-9,-.55,60); ftube(np.c_[x,1+.06*np.sin(x*.5),0*x+.13],.32,.11,POLY(),flat=.55)
    x=np.linspace(.55,9,60); ftube(np.c_[x,1+.06*np.sin(x*.5),0*x+.13],.32,.11,POLY(),flat=.55)
    body=mat('fit','#2f4a35',.38,coat=.4,noise=50,col2='#27402d')
    for sx in(-1,1):  # lock nuts with ribs, the barbed body between
        bpy.ops.mesh.primitive_cylinder_add(vertices=48,radius=.34,depth=.42,location=(sx*.4,1,.2),rotation=(0,math.pi/2,0)); o=bpy.context.active_object; o.data.materials.append(body); bpy.ops.object.shade_smooth()
        for r in range(12):
            th=2*math.pi*r/12; bpy.ops.mesh.primitive_cube_add(size=1,location=(sx*.4,1+.35*math.cos(th),.2+.35*math.sin(th)),rotation=(th,0,0)); c=bpy.context.active_object; c.scale=(.4,.05,.04); c.data.materials.append(body)
    bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=.2,depth=.5,location=(0,1,.2),rotation=(0,math.pi/2,0)); bpy.context.active_object.data.materials.append(body); bpy.ops.object.shade_smooth()
    # beads on the nut, a drip falling, a thin weep running down
    drops(rg,[V(.2+rg.uniform(-.1,.1),.66,.18+rg.uniform(-.12,.12)) for _ in range(5)],.03,.05)
    drops(rg,[V(.22,.62,.0),V(.2,.62,-.01)],.06,.08); tube([V(.2,.64,.05),V(.21,.63,.02),V(.22,.62,.005)],.02,WATER())
    for k in range(4): jet(rg,V(.15+.03*k,.66,.24),V(.4+.2*k,-1.8,2.4+.3*k),g=-30,T=.3,r=.02,drop=7)
def scene_emitter(rg):
    ground(rg,wet=(1.8,2.6,2.6,1.6),puddle=(2.2,2.8,.9,.5))
    x=np.linspace(-9,9,80); tube(np.c_[x,1+.05*np.sin(x*.3),0*x+.36],.34,POLY(),16)
    em=mat('emit','#1d6a8f',.4,coat=.3)
    bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=.32,depth=.22,location=(-.6,.66,.42),rotation=(math.pi/2,0,0)); bpy.context.active_object.data.materials.append(em); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.07,depth=.22,location=(-.6,.5,.42),rotation=(math.pi/2,0,0)); bpy.context.active_object.data.materials.append(em)
    for k in range(3): jet(rg,V(-.6+.03*k,.42,.44),V(2.4+.3*k,-.4,3.0+.4*k),g=-9.5,T=.62,r=.028,drop=18,spread=.03)
def scene_header(rg):
    ground(rg,wet=(.2,.5,3.4,1.9),puddle=(.4,-.35,1.4,.55))
    x=np.linspace(-9,9,80); tube(np.c_[x,.5+0*x,0*x+.5],.5,POLY(),18)
    sc=mat('valve','#c8231b',.35,coat=.45,noise=60,col2='#b51f18'); dk=mat('valveb','#1d201e',.4)
    for tx in(-1.6,1.7):  # red tape valves on the far side: body, barb into the header, lever handle on top, tape running away down the bed
        bpy.ops.mesh.primitive_cylinder_add(vertices=40,radius=.24,depth=.62,location=(tx,1.12,.45),rotation=(math.pi/2,0,0)); bpy.context.active_object.data.materials.append(sc); bpy.ops.object.shade_smooth()
        bpy.ops.mesh.primitive_cylinder_add(vertices=32,radius=.27,depth=.14,location=(tx,1.36,.45),rotation=(math.pi/2,0,0)); bpy.context.active_object.data.materials.append(sc); bpy.ops.object.shade_smooth()
        bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.11,depth=.3,location=(tx,.85,.48),rotation=(math.pi/2,0,0)); bpy.context.active_object.data.materials.append(dk)
        bpy.ops.mesh.primitive_cylinder_add(vertices=24,radius=.09,depth=.16,location=(tx,1.12,.74)); bpy.context.active_object.data.materials.append(sc)
        bpy.ops.mesh.primitive_cube_add(size=1,location=(tx,1.12,.84)); h=bpy.context.active_object; h.scale=(.16,.62,.07); h.data.materials.append(sc); bpy.ops.object.shade_smooth()
        y=np.linspace(1.42,12,60); ftube(np.c_[tx+.12*np.sin(y*.5),y,.13+.28*np.clip((1.95-y)/0.55,0,1)],.3,.1,POLY(),flat=.55)
    for k in range(10):
        a=math.radians(-35+7*k); jet(rg,V(-.3+.06*k,.05,.75),V(math.sin(a)*2.4,-1.4,5.2+rg.uniform(-.8,.4)),g=-26,T=.42,r=.026,drop=10,spread=.03)
S={'tape':scene_tape,'fitting':scene_fitting,'emitter':scene_emitter,'header':scene_header}
if __name__=='__main__':
    px=int(sys.argv[2]) if len(sys.argv)>2 else 600; spp=int(os.environ.get('SPP','48'))
    for k in sys.argv[1].split(','):
        reset(); rg=np.random.default_rng(11); S[k](rg); light(); camera(); render('leak_'+k,px,px,spp,exposure=.25,transparent=False)
