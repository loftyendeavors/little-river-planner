"""The real tower, empty, in 3D (centimetres). Sections and ports a section are the two numbers to change.
<python with bpy> tower3d.py out.png [turn degrees] [px high] [hide back ports 0/1] [view front|top|one] [cups only 0/1]
Prints where each port's opening stands in the picture: section, port, x, y, how much it faces us."""
import bpy,sys,json,os
from math import sin,cos,radians,pi
from mathutils import Vector,Matrix
from bpy_extras.object_utils import world_to_camera_view
a=sys.argv[1:];out=os.path.abspath(a[0]);turn=float(a[1]) if len(a)>1 else 22.5;px=int(a[2]) if len(a)>2 else 1600;hide=a[3]=='1' if len(a)>3 else False;view=a[4] if len(a)>4 else 'front'
SECT,PORTS=(1 if view=='one' else 11),4;SH,R=19.0,11.0
bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;C=S.collection
def mat(n,c,rough=.28,coat=0,sub=0):
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=rough;b.inputs['Coat Weight'].default_value=coat;b.inputs['Subsurface Weight'].default_value=sub;b.inputs['Subsurface Radius'].default_value=(1,1,1);return m
W=mat('white',(.86,.875,.86),.24,.35);LID=mat('lid',(.84,.86,.85),.42,.1);TUB=mat('tub',(.10,.26,.175),.42,.1);IN=mat('inside',(.05,.056,.05),.8);INW=mat('inwall',(.30,.32,.30),.6)
def spin(pts,m,seg=160,name='o'):
    v,f=[],[];n=len(pts)
    for i in range(seg):
        t=2*pi*i/seg;v+=[(r*cos(t),r*sin(t),z) for r,z in pts]
    for i in range(seg):
        for j in range(n-1):f.append((i*n+j,((i+1)%seg)*n+j,((i+1)%seg)*n+j+1,i*n+j+1))
    me=bpy.data.meshes.new(name);me.from_pydata(v,[],f);me.validate();o=bpy.data.objects.new(name,me);C.objects.link(o);me.materials.append(m)
    for p in me.polygons:p.use_smooth=True
    o.modifiers.new('e','EDGE_SPLIT').split_angle=radians(38);return o
base=0
if view!='one':
    spin([(0,0),(27,0),(28.5,1.2),(33.5,32),(34.6,33),(34.6,36)],TUB,name='tub');spin([(0,36.1),(35.6,36.1),(36.5,36.7),(36.5,38),(35.7,38.7),(0,38.9)],LID,name='lid')
    spin([(R+.9,38.8),(R+.9,40.2),(R+.3,40.8),(R-.1,40.8)],W,name='collar');spin([(R-.25,38),(R-.25,45)],W);base=44.5
top=base+SECT*SH
# one section: a barrel with a fine step at its foot, and cups pressed out of its wall
def cup(ang,z):
    """a pocket pressed out of the wall: a round scoop leaning out 45 degrees, cut nearly level, its foot running into the wall; the wall behind it is open"""
    out_=Vector((cos(ang),sin(ang),0));up=Vector((0,0,1));ax=(out_*.70+up*.714).normalized();side=up.cross(out_);n=side.cross(ax).normalized()*-1
    if n.z<0:n=-n
    N=(up*.93+out_*.36).normalized();tip=out_*(R+6.4)+up*z;seg=56;w0,h0=4.6,3.7;A=tip+n*h0-ax*13  # axis foot, so that the lowest line of the scoop ends at the tip
    pt=lambda i,t,k=1.0:A+side*(w0*k*cos(2*pi*i/seg))+n*(h0*k*sin(2*pi*i/seg))+ax*t
    end=lambda i,k=1.0:-((pt(i,0,k)-tip).dot(N))/ax.dot(N)
    rings=[]
    for j in range(16):
        u=j/15;k=.62+.38*u**.55;rings.append([pt(i,end(i)*(.12+.88*u),k) for i in range(seg)])
    def at(i,k,dz):return pt(i,end(i,k),k)+N*dz
    lip=[[at(i,1.055,-.1) for i in range(seg)],[at(i,1.07,.2) for i in range(seg)],[at(i,1.03,.42) for i in range(seg)],[at(i,.955,.36) for i in range(seg)],[at(i,.93,.05) for i in range(seg)]]
    inn=[[pt(i,end(i,.92)*u,.92*(.55+.45*u**.6)) for i in range(seg)] for u in (.99,.85,.65,.45)]
    def sk(R_,m,nm,cap=False):
        v=[tuple(p) for r in R_ for p in r];f=[(k*seg+i,k*seg+(i+1)%seg,(k+1)*seg+(i+1)%seg,(k+1)*seg+i) for k in range(len(R_)-1) for i in range(seg)]
        if cap:f.append(tuple((len(R_)-1)*seg+i for i in range(seg)))
        me=bpy.data.meshes.new(nm);me.from_pydata(v,[],f);me.materials.append(m);o=bpy.data.objects.new(nm,me);C.objects.link(o)
        for p in me.polygons:p.use_smooth=True
    sk(rings+lip,W,'cup');sk([lip[-1]]+inn,INW,'in',True)
    # the opening in the wall behind it
    v=[];f=[];q=7
    for j in range(q+1):
        for i in range(seg):
            k=(.9 if sin(2*pi*i/seg)>0 else .74)*j/q;p=pt(i,0,k);a2=ax.x**2+ax.y**2;b2=2*(p.x*ax.x+p.y*ax.y);c2=p.x**2+p.y**2-(R+.07)**2;t=(-b2+max(0,b2*b2-4*a2*c2)**.5)/(2*a2);v.append(tuple(p+ax*t))
    for j in range(q):
        for i in range(seg):f.append((j*seg+i,j*seg+(i+1)%seg,(j+1)*seg+(i+1)%seg,(j+1)*seg+i))
    me=bpy.data.meshes.new('hole');me.from_pydata(v,[],f);me.materials.append(IN);C.objects.link(bpy.data.objects.new('hole',me))
    # the small clip on the rim
    bpy.ops.mesh.primitive_cube_add(size=1);o=bpy.context.object;o.data.materials.append(W);o.scale=(.55,1.5,2.0);o.rotation_euler=(0,0,ang);o.location=tip+out_*.25+up*-.55;m=o.modifiers.new('b','BEVEL');m.width=.18;m.segments=2
    LP=[at(i,1.0,.4) for i in range(0,seg,4)];return sum(LP,Vector())/len(LP),LP,[p for r in rings+lip for p in r[::2] if (p.x**2+p.y**2)**.5>R-.05]
P=[]
for s in range(SECT):
    z0=top-(s+1)*SH;spin([(R-.55,z0-.4),(R-.5,z0+.05),(R-.02,z0+.28),(R,z0+.8),(R,z0+SH-.9),(R-.1,z0+SH-.35),(R-.5,z0+SH-.1),(R-.55,z0+SH+.2)],W,name=f's{s}')
    for p in range(PORTS):
        d=turn+360/PORTS*p+(180/PORTS if s%2 else 0);t=radians(d-90)
        face=cos(radians(d))
        if hide and face<-.05:continue
        c,lp,al=cup(t,z0+SH-4.6);P.append((s,p,c,lp,al,face,((d+180)%360)-180))
if view!='one':spin([(R-.4,top),(R+.25,top+.1),(R+.35,top+.6),(R+.2,top+1.7),(R-.8,top+2.7),(R*.5,top+3.3),(0,top+3.45)],W,name='cap')
else:spin([(R-.5,top+.1),(R-1.2,top+.1),(R-1.4,top-.6),(1.6,top-1.1),(1.5,top-1.5),(0,top-1.5)],W)
# soft daylight, one side
S.world=bpy.data.worlds.new('w');S.world.use_nodes=True;S.world.node_tree.nodes['Background'].inputs[0].default_value=(.93,.97,1,1);S.world.node_tree.nodes['Background'].inputs[1].default_value=.62
def area(loc,to,size,e,c=(1,1,1),sy=None):
    l=bpy.data.lights.new('l','AREA');l.shape='RECTANGLE';l.size=size;l.size_y=sy or size;l.energy=e;l.color=c;o=bpy.data.objects.new('l',l);C.objects.link(o);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler()
mid=(top+0)/2
if view=='one':
    area((-55,-70,70),(0,0,8),50,60000,(1,.985,.95))
else:
    area((-190,-190,mid+120),(0,0,mid),90,520000,(1,.985,.95),260);area((230,-60,mid),(0,0,mid),60,60000,(.95,.98,1),300)
cam=bpy.data.cameras.new('c');cam.type='ORTHO';co=bpy.data.objects.new('c',cam);C.objects.link(co);S.camera=co;cam.clip_end=5000
if view=='front':
    el=radians(9);h=top+16;wcm=100;cam.ortho_scale=h*1.0;tgt=Vector((0,0,h/2-7));S.render.resolution_x=int(px*wcm/h);S.render.resolution_y=px
elif view=='top':
    el=radians(89.9);cam.ortho_scale=84;tgt=Vector((0,0,mid));S.render.resolution_x=S.render.resolution_y=px
else:
    el=radians(90 if len(a)>5 and a[5]=='flat' else 38);el=min(el,radians(89.9));cam.ortho_scale=48;tgt=Vector((0,0,9));S.render.resolution_x=S.render.resolution_y=px
d=Vector((0,-cos(el),sin(el)));co.location=tgt+d*1200;co.rotation_euler=(-d).to_track_quat('-Z','Y').to_euler()
S.render.engine='CYCLES';S.cycles.samples=48;S.cycles.use_denoising=True;S.render.film_transparent=True;S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=.75
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA';S.render.filepath=out;S.render.threads_mode='FIXED';S.render.threads=2
bpy.context.view_layer.update();w,h=S.render.resolution_x,S.render.resolution_y
J=[]
xy=lambda c:(lambda q:[round(q.x*w,1),round((1-q.y)*h,1)])(world_to_camera_view(S,co,c))
for s,p,c,lp,al,f,deg in P:J.append([s,p,*xy(c),round(f,3),round(deg,1),[xy(q) for q in lp],[xy(q) for q in al]])
json.dump({'w':w,'h':h,'cm':h/(top+16) if view=='front' else w/cam.ortho_scale,'ports':J},open(out[:-4]+'.json','w'));os.environ.get('ONLY_JSON') or bpy.ops.render.render(write_still=True)
