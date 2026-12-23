import sys
from kit import *
def skin():
    m=bpy.data.materials.new('sk'); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; p=N['Principled BSDF']; new=lambda t:N.new('ShaderNode'+t)
    tc=new('TexCoord'); mp=new('Mapping'); mp.inputs['Scale'].default_value=(13,13,.55); L.new(tc.outputs['Object'],mp.inputs['Vector'])
    a=new('TexNoise'); a.inputs['Scale'].default_value=1.6; a.inputs['Detail'].default_value=5; L.new(mp.outputs[0],a.inputs['Vector'])
    b=new('TexNoise'); b.inputs['Scale'].default_value=1.1; b.inputs['Detail'].default_value=3; L.new(tc.outputs['Object'],b.inputs['Vector'])
    r=new('ValToRGB'); e=r.color_ramp.elements; e[0].position=.30; e[0].color=hexl('#5f8440'); e[1].position=.72; e[1].color=hexl('#a3bd78'); x=e.new(.5); x.color=hexl('#83a457'); L.new(a.outputs['Fac'],r.inputs[0])
    mx=new('Mix'); mx.data_type='RGBA'; mx.blend_type='SOFT_LIGHT'; mx.inputs[0].default_value=.55; L.new(r.outputs[0],mx.inputs[6]); L.new(b.outputs['Fac'],mx.inputs[7]); L.new(mx.outputs[2],p.inputs['Base Color'])
    bp=new('Bump'); bp.inputs['Strength'].default_value=.28; bp.inputs['Distance'].default_value=.02; L.new(a.outputs['Fac'],bp.inputs['Height']); L.new(bp.outputs[0],p.inputs['Normal'])
    for k,v in (('Roughness',.52),('Sheen Weight',.7),('Sheen Roughness',.35),('Subsurface Weight',.22),('Subsurface Scale',.10)): p.inputs[k].default_value=v
    p.inputs['Subsurface Radius'].default_value=(.5,.8,.25); return m
def build(mm):
    r=mm/25.4/2; n=120; z=np.linspace(3.2,-3.4,n); P=np.c_[0*z,0*z,z]; sk=skin(); obs=[tube(P,np.full(n,r),sk,24)]; Hs=[(P,np.full(n,r),5)]
    pr=.30*r+.052
    for sx,z0,yy,sd in((1,.80,-.06,8),(-1,-1.55,.05,9)):
        t=np.linspace(0,1,70); Q=np.c_[sx*2.4*t,yy*np.minimum(1,t*4),z0+.95*t**.75-.10*t*t]; rr=pr*(1+1.0*np.exp(-np.clip(np.abs(Q[:,0])-r,0,9)*5.5))*(1-.16*t); obs.append(tube(Q,rr,sk,20)); k=np.abs(Q[:,0])>r*.9; Hs.append((Q[k],rr[k],sd))
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o=bpy.context.object
    M=o.modifiers.new('r','REMESH'); M.mode='VOXEL'; M.voxel_size=.014; M.use_smooth_shade=True; s=o.modifiers.new('s','CORRECTIVE_SMOOTH' if False else 'SMOOTH'); s.factor=.6; s.iterations=14; o.data.materials.clear(); o.data.materials.append(sk)
    for A,R,sd in Hs: hairs(np.random.default_rng(sd),A,R,430,hl=.075,rad=.0016); 
for tok in sys.argv[1].split(','):
    mm=float(tok); reset(); build(mm); light(sun=4.2,sky=.80,rot=(62,-10,-62),size=.12); shoot('st%02d'%mm,0,0,4.35,4.35,int(sys.argv[2]),int(os.environ.get('SPP','32')))
