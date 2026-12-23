"""A soft-focus greenhouse aisle to stand behind the walk's plants. Two rows of the same tomato, a pale path, a bright poly roof."""
import sys
from turgor import *
reset()
def plant(w,u,seed):
    before=set(bpy.data.objects); tomato(w,u); obs=[o for o in bpy.data.objects if o not in before]
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]; bpy.ops.object.convert(target='MESH'); bpy.ops.object.join(); o=bpy.context.object; o.location=(0,0,-500); return o
A=plant(0,.0,1); B=plant(.12,.35,2); rg=np.random.default_rng(3)
for side in(-1,1):
    for row in range(3):
        for k in range(15):
            for lev in range(5):
                s=(A,B)[int(rg.integers(0,2))]; o=bpy.data.objects.new('i',s.data); o.scale=[rg.uniform(1.0,1.25)]*3; o.rotation_euler=(rg.uniform(-.1,.1),0,rg.uniform(0,6.28))
                o.location=(side*(21+row*30)+rg.uniform(-3,3),24+k*17+rg.uniform(-3,3),104-lev*21+rg.uniform(-3,3)); link(o)
def flat(n,col,vs,rough=.9,em=0):
    m=bpy.data.materials.new(n); m.use_nodes=True; p=m.node_tree.nodes['Principled BSDF']; p.inputs['Base Color'].default_value=hexl(col); p.inputs['Roughness'].default_value=rough
    if em: p.inputs['Emission Color'].default_value=hexl(col); p.inputs['Emission Strength'].default_value=em
    return mesh(vs,[(0,1,2,3)],m,smooth=False)
flat('path','#d9d6c8',[(-14,0,0),(14,0,0),(14,420,0),(-14,420,0)]); flat('soil','#6f6652',[(-200,0,-.5),(200,0,-.5),(200,420,-.5),(-200,420,-.5)]); flat('end','#f3f7ee',[(-200,420,0),(200,420,0),(200,420,220),(-200,420,220)],em=1.6)
for y in range(40,420,48):   # hoops
    t=np.linspace(0,np.pi,40); tube(np.c_[150*np.cos(t),0*t+y,60+95*np.sin(t)],1.1,mat('hoop','#dfe4e0',.4))
light(sun=4.5,sky=1.15,rot=(38,-20,-30),size=.3)
c=bpy.data.cameras.new('c'); o=link(bpy.data.objects.new('c',c)); bpy.context.scene.camera=o; c.lens=34; c.sensor_width=24; o.location=(0,-34,66); o.rotation_euler=(math.radians(91),0,0); c.dof.use_dof=True; c.dof.focus_distance=22; c.dof.aperture_fstop=.045; c.clip_end=3000
render('room',560,1000,int(sys.argv[1]) if len(sys.argv)>1 else 40,exposure=.3,transparent=False)
