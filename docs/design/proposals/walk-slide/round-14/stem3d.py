"""The wheel's stems: one tomato plant's skin and light, a different stem at each width (6 to 16 mm). 1 unit = 1 inch.
python stem3d.py 12,13 outdir [px an inch] [samples]     needs bpy (5.1.2) and round23/kit.py"""
import sys,os
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H+'/../../../water-and-steering/source/round23')
import kit; from kit import *
from mathutils import Euler
kit.O=os.path.abspath(sys.argv[2])+'/'; PI=int(sys.argv[3]) if len(sys.argv)>3 else 380; SP=int(sys.argv[4]) if len(sys.argv)>4 else 40
WI,HI=2.6,4.4
def skin(seed,mm):
    m=bpy.data.materials.new('sk'); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; p=N['Principled BSDF']; new=lambda t:N.new('ShaderNode'+t)
    tc=new('TexCoord'); off=new('Mapping'); off.inputs['Location'].default_value=(seed*3.1,seed*1.7,seed*5.3); L.new(tc.outputs['Object'],off.inputs['Vector'])
    def noise(scale,sc,det,rough=.55):
        mp=new('Mapping'); mp.inputs['Scale'].default_value=sc; L.new(off.outputs[0],mp.inputs['Vector']); n=new('TexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=det; n.inputs['Roughness'].default_value=rough; L.new(mp.outputs[0],n.inputs['Vector']); return n.outputs['Fac']
    st=noise(1,(30,30,.55),4); big=noise(1,(1.6,1.6,.7),3); fine=noise(1,(75,75,48),3); 
    r=new('ValToRGB'); e=r.color_ramp.elements; e[0].position=.28; e[0].color=hexl('#5d8038'); e[1].position=.74; e[1].color=hexl('#a5bf74'); x=e.new(.5); x.color=hexl('#7f9f50'); L.new(st,r.inputs[0])
    r2=new('ValToRGB'); e=r2.color_ramp.elements; e[0].position=.34; e[0].color=hexl('#7e9a4c'); e[1].position=.68; e[1].color=hexl('#a9bd78'); L.new(big,r2.inputs[0])
    mx=new('Mix'); mx.data_type='RGBA'; mx.inputs[0].default_value=.55; L.new(r.outputs[0],mx.inputs[6]); L.new(r2.outputs[0],mx.inputs[7]); L.new(mx.outputs[2],p.inputs['Base Color'])
    b1=new('Bump'); b1.inputs['Strength'].default_value=.35; b1.inputs['Distance'].default_value=.012; L.new(st,b1.inputs['Height'])
    b2=new('Bump'); b2.inputs['Strength'].default_value=.22; b2.inputs['Distance'].default_value=.005; L.new(fine,b2.inputs['Height']); L.new(b1.outputs[0],b2.inputs['Normal']); L.new(b2.outputs[0],p.inputs['Normal'])
    for k,v in (('Roughness',.44),('Specular IOR Level',.42),('Sheen Weight',.35),('Sheen Roughness',.4),('Subsurface Weight',.30),('Subsurface Scale',.09)): p.inputs[k].default_value=v
    p.inputs['Subsurface Radius'].default_value=(.55,.9,.22); return m
def build(mm):
    i=int(round(mm))-6; rg=np.random.default_rng(40+i); r=mm/25.4/2; n=160; z=np.linspace(3.0,-3.0,n); sd=1 if i%2 else -1
    zn=[1.02,.72,1.22,.88,1.10,.66,1.16,.80,1.0,.74,1.14][i]; ph=rg.uniform(0,6)
    bend=.030*np.sin(z*.9+ph)*np.exp(-((z+.2)/2.6)**2)+np.where(z>zn,-sd*.045*(z-zn),0)
    P=np.c_[bend,0*z,z]; R=np.full(n,r)*(1+.10*np.exp(-((z-zn+.02)/.17)**2))*np.where(z>zn,1-.055*np.minimum(1,(z-zn)/.5),1); sk=skin(i+1,mm); at=lambda q:V(np.interp(q,z[::-1],bend[::-1]),0,q)
    obs=[tube(P,R,sk,28)]; Hs=[(P,R)]
    def limb(z0,s,yy,reach,rise,pr,flare,tip=False):
        t=np.linspace(0,1,80); a=at(z0); Q=np.c_[a[0]+s*(reach*t**1.15),yy*np.minimum(1,t*3),z0+rise*t**.92]; rr=pr*(1+flare*np.exp(-t*reach/r*1.5))*(1-.16*t)*(np.sqrt(np.clip(1-t**2.2,.0004,1)) if tip else 1); obs.append(tube(Q,rr,sk,22)); k=np.hypot(Q[:,0]-np.interp(Q[:,2],z[::-1],bend[::-1]),Q[:,1])>r*.8; Hs.append((Q[k],rr[k]))
    limb(zn-.10,sd,-.10,1.25+.2*rg.random(),2.05,.17*r+.052,.95)          # the leaf's stalk, up and away
    limb(zn+.10,sd,-r*.75,.17+r*.35,.42+.12*rg.random(),.030+.05*r,1.2,True)     # the shoot in its joint
    if i in(1,4,7,9): limb(-1.72+.1*(i%3),-sd,.10,1.2,1.75,.16*r+.050,.95)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o=bpy.context.object
    M=o.modifiers.new('r','REMESH'); M.mode='VOXEL'; M.voxel_size=.013; M.use_smooth_shade=True; s=o.modifiers.new('s','SMOOTH'); s.factor=.6; s.iterations=12; o.data.materials.clear(); o.data.materials.append(sk)
    for j,(A,B_) in enumerate(Hs):
        if len(A)<3: continue
        hairs(np.random.default_rng(9*i+j),A,B_,int(620+1500*r) if j==0 else 420,hl=.034,rad=.0011); hairs(np.random.default_rng(90+9*i+j),A,B_,int(40+170*r) if j==0 else 60,hl=.082,rad=.0015)
    h=kit._M['hair']; p=h.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=hexl('#eef4e2'); p.inputs['Alpha'].default_value=.62
def lamps():
    light(sun=3.4,sky=.56,rot=(56,0,-52),size=.22)
    for loc,rot,e,sz,c in (((3.2,3.5,1.5),(-60,0,140),26,3,(1,.97,.9)),((-4,-5,1),(80,0,-38),46,4,(.96,1,1))):
        l=bpy.data.lights.new('a','AREA'); l.energy=e; l.size=sz; l.color=c; o=bpy.data.objects.new('a',l); o.location=loc; d=V(0,0,0)-V(*loc); import mathutils; o.rotation_euler=mathutils.Vector(d).to_track_quat('-Z','Y').to_euler(); link(o)
for tok in sys.argv[1].split(','):
    mm=float(tok); reset(); build(mm); lamps(); shoot('w%02d'%mm,0,0,WI,HI,int(WI*PI),SP)
