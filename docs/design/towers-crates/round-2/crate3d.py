"""The crate and its young plants, seen from straight above, in 3D (inches).
<python with bpy> crate3d.py crate|stock|snap|lisi|sun out.png [seed] [px an inch]
The crate is 16 across and 24 long, filled with mix. A plant stands alone on nothing: the page lays its shadow."""
import bpy,sys,os,random
from math import sin,cos,pi,radians
from mathutils import Vector,noise
a=sys.argv[1:];what,out=a[0],os.path.abspath(a[1]);seed=int(a[2]) if len(a)>2 else 1;ppi=float(a[3]) if len(a)>3 else 40
R=random.Random(seed*97+len(what));bpy.ops.wm.read_factory_settings(use_empty=True);S=bpy.context.scene;C=S.collection
def mat(n,c,rough=.5,sub=0):
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=rough;return m,b
def mesh(v,f,m,smooth=True):
    me=bpy.data.meshes.new('m');me.from_pydata(v,[],f);me.materials.append(m);o=bpy.data.objects.new('o',me);C.objects.link(o)
    for p in me.polygons:p.use_smooth=smooth
    return o
def box(x,y,z,sx,sy,sz,m,bev=.06):
    bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=bpy.context.object;o.scale=(sx,sy,sz);bpy.ops.object.transform_apply(location=False,scale=True);o.data.materials.append(m)
    b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=3;return o
if what=='crate':
    P,_=mat('p',(.045,.052,.048),.42);W,D,H,T=16,24,7,.34
    for sx in(-1,1):box(sx*(W/2-T/2),0,H/2,T,D-2*T,H,P);box(sx*(W/2-T-.12),0,H-.55,.24,D-.5,.18,P)
    for sy in(-1,1):box(0,sy*(D/2-T/2),H/2,W,T,H,P);box(0,sy*(D/2-T-.12),H-.55,W-.5,.24,.18,P)
    for sx in(-1,1):
        for sy in(-1,1):box(sx*(W/2-.62),sy*(D/2-.62),H/2-.02,1.24,1.24,H,P,.16)
    # the mix: fine crumbs, a little perlite and bark
    m,b=mat('soil',(.05,.032,.02),.95);nt=m.node_tree;n1=nt.nodes.new('ShaderNodeTexNoise');n1.inputs['Scale'].default_value=2.2;n1.inputs['Detail'].default_value=12;n1.inputs['Roughness'].default_value=.75
    r=nt.nodes.new('ShaderNodeValToRGB');r.color_ramp.elements[0].position=.32;r.color_ramp.elements[0].color=(.012,.0075,.005,1);r.color_ramp.elements[1].position=.72;r.color_ramp.elements[1].color=(.085,.053,.032,1);tc=nt.nodes.new('ShaderNodeTexCoord')
    nt.links.new(tc.outputs['Object'],n1.inputs['Vector']);nt.links.new(n1.outputs['Fac'],r.inputs['Fac']);nt.links.new(r.outputs['Color'],b.inputs['Base Color'])
    nx,ny=480,720;w,d=W-2*T,D-2*T;v=[];f=[]
    for j in range(ny+1):
        for i in range(nx+1):
            x,y=-w/2+w*i/nx,-d/2+d*j/ny;z=5.6+.10*noise.noise((x*.5,y*.5,seed))+.10*noise.noise((x*2.3,y*2.3,3))+.075*noise.noise((x*6,y*6,9))+.05*noise.noise((x*13,y*13,5));v.append((x,y,z))
    for j in range(ny):
        for i in range(nx):k=j*(nx+1)+i;f.append((k,k+1,k+nx+2,k+nx+1))
    mesh(v,f,m)
    cols=[mat('c%d'%i,c,.95)[0] for i,c in enumerate([(.03,.018,.01),(.085,.05,.028),(.11,.069,.041),(.5,.48,.43)])]
    def crumbs(m,N,lo,hi):
        v=[];f=[]
        for _ in range(N):
            x,y=R.uniform(-w/2,w/2),R.uniform(-d/2,d/2);s=R.uniform(lo,hi);z=5.63+s*.2;k=len(v);an=R.uniform(0,pi);el=R.uniform(.5,1);pts=[(1,0,0),(-1,0,0),(0,el,0),(0,-el,0),(0,0,.7),(0,0,-.7)]
            for p in pts:
                q=[c*s*R.uniform(.7,1.2) for c in p];v.append((x+q[0]*cos(an)-q[1]*sin(an),y+q[0]*sin(an)+q[1]*cos(an),z+q[2]))
            for t in[(0,2,4),(2,1,4),(1,3,4),(3,0,4),(2,0,5),(1,2,5),(3,1,5),(0,3,5)]:f.append(tuple(k+i for i in t))
        mesh(v,f,m,False)
    crumbs(cols[0],9000,.03,.10);crumbs(cols[1],9000,.03,.11);crumbs(cols[2],2600,.03,.12);crumbs(cols[3],170,.025,.05)
    ext=(17,25)
else:
    ST={ # leaf: long, wide, shape, colors(dark, light), pairs or whorl, lift
     'stock':dict(c=((.055,.125,.055),(.12,.22,.10)),n=13,turn=137.5,L=(1.0,2.15),w=.30,tip=.75,wave=.05,rough=.62),
     'snap':dict(c=((.035,.125,.022),(.085,.22,.045)),n=16,turn=0,L=(.45,1.75),w=.25,tip=.42,wave=.015,rough=.36),
     'lisi':dict(c=((.07,.16,.10),(.15,.27,.17)),n=10,turn=0,L=(.4,1.35),w=.46,tip=.5,wave=.01,rough=.55),
     'sun':dict(c=((.04,.14,.02),(.10,.25,.045)),n=8,turn=0,L=(.6,2.5),w=.72,tip=.35,wave=.05,rough=.5)}[what]
    m,b=mat('leaf',ST['c'][0],ST['rough']);nt=m.node_tree;at=nt.nodes.new('ShaderNodeVertexColor');at.layer_name='Col';nt.links.new(at.outputs['Color'],b.inputs['Base Color']);b.inputs['Subsurface Weight'].default_value=.12;b.inputs['Subsurface Radius'].default_value=(.05,.12,.03)
    V=[];F=[];CO=[]
    n=ST['n'];NU,NV=26,14
    for i in range(n):
        u=i/(n-1) # 0 the lowest, oldest leaf
        if ST['turn']:az=radians(i*ST['turn']+R.uniform(-9,9));age=1-u
        else:
            pr=i//2;az=radians((i%2)*180+(pr%2)*90+pr*7+R.uniform(-8,8));age=1-pr/((n//2)-1)
        L=ST['L'][0]+(ST['L'][1]-ST['L'][0])*(age**.8 if ST['turn'] else min(1,1.15*age+.05 if age<.8 else 1.0-.25*(age-.8)/.2));L*=R.uniform(.92,1.06);W=L*ST['w']*R.uniform(.93,1.07)
        z0=.25+(1-age)*(1.0 if ST['turn'] else 2.6);lift=radians(8+62*(1-age)**1.4+R.uniform(-5,5));droop=1.15*age+.25;ph=R.uniform(0,6);lt=R.uniform(-.12,.12);k0=len(V);roll=R.uniform(-.16,.16)
        for p in range(NU+1):
            t=p/NU;s=sin(pi*t**(.62+ST['tip']*.55))**.82 if 0<t<1 else 0
            if what=='sun':s=(sin(pi*t**.55)**.8 if 0<t<1 else 0)
            s=max(s,.05 if t<.25 else .0);
            # along the leaf: rises, then bows over
            ang=lift-droop*t*.9;rr=L*t*(cos(lift)*.55+cos(ang)*.45)+.06;zz=z0+L*t*sin(lift)-.32*droop*L*t*t
            for q in range(NV+1):
                c=q/NV*2-1;y=c*W*.5*s;cup=.20*W*(abs(c)**1.6)*s+.0;wv=ST['wave']*sin(t*17+ph+c*1.3)*abs(c)**2*1.4;vein=.018*L*max(0,1-abs(c)*9)
                lat=.011*L*sin((t*9-abs(c)*1.6)*2*pi)*(abs(c)<.94)*abs(c)**.4
                X,Y,Z=rr,y,zz+cup+wv-vein+lat+roll*y
                V.append((X*cos(az)-Y*sin(az),X*sin(az)+Y*cos(az),Z))
                d,l=ST['c'];mid=max(0,1-abs(c)*8);g=min(1,max(0,.25+.5*(1-age)+lt+.12*sin((t*9-abs(c)*1.6)*2*pi)));col=[(d[e]+(l[e]-d[e])*g)*(.62 if e!=1 else .74) for e in range(3)];col=[col[e]+(l[e]*1.55-col[e])*mid*.7 for e in range(3)];CO.append((*col,1))
        for p in range(NU):
            for q in range(NV):k=k0+p*(NV+1)+q;F.append((k,k+1,k+NV+2,k+NV+1))
    # the growing tip closes the middle
    for i in range(6):
        az=radians(i*62+20);k0=len(V);L=.34
        for p in range(7):
            for q in range(5):
                t=p/6;c=q/4*2-1;y=c*.085*sin(pi*(.12+.88*t)**.7);X=-.05+L*t*.8;Z=(1.35 if ST['turn'] else 3.0)+.12*sin(t*2)+.05*abs(c);V.append((X*cos(az)-y*sin(az),X*sin(az)+y*cos(az),Z));CO.append((*[e*(.8+.25*t) for e in ST['c'][1]],1))
        for p in range(6):
            for q in range(4):k=k0+p*5+q;F.append((k,k+1,k+6,k+5))
    o=mesh(V,F,m);ca=o.data.color_attributes.new('Col','FLOAT_COLOR','POINT')
    for i,c in enumerate(CO):ca.data[i].color=c
    so=o.modifiers.new('s','SOLIDIFY');so.thickness=.02;sb=o.modifiers.new('u','SUBSURF');sb.render_levels=1
    ext=(5,5)
S.world=bpy.data.worlds.new('w');S.world.use_nodes=True;bg=S.world.node_tree.nodes['Background'];bg.inputs[0].default_value=(.90,.96,1,1);bg.inputs[1].default_value=.85
l=bpy.data.lights.new('sun','SUN');l.energy=3.4;l.angle=radians(9);l.color=(1,.96,.89);o=bpy.data.objects.new('sun',l);C.objects.link(o);o.rotation_euler=Vector((.55,-.62,-1.0)).to_track_quat('-Z','Y').to_euler()
cam=bpy.data.cameras.new('c');cam.type='ORTHO';cam.ortho_scale=max(ext);co=bpy.data.objects.new('c',cam);C.objects.link(co);S.camera=co;co.location=(0,0,100);cam.clip_end=500
S.render.resolution_x=round(ext[0]*ppi);S.render.resolution_y=round(ext[1]*ppi);S.render.engine='CYCLES';S.cycles.samples=72;S.cycles.use_denoising=True;S.render.film_transparent=True;S.view_settings.view_transform='AgX';S.view_settings.look='AgX - Medium High Contrast';S.view_settings.exposure=.55
S.render.image_settings.file_format='PNG';S.render.image_settings.color_mode='RGBA';S.render.filepath=out;S.render.threads_mode='FIXED';S.render.threads=2;bpy.ops.render.render(write_still=True)
