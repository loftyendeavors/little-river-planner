"""Lean and lower: one row of tomatoes on its strings, rendered. 1 unit = 1 inch. X along the row, Z up.
python row3d.py what outdir texdir px samples     what: before | after | parts. Needs bpy 5.1.2, round23/kit.py and round23/tex.py's leaves.
Leaves, stems and fruit are near life size on a low wire (66 in.), so each vine can be told apart on a phone. Not his house's height."""
import sys,os,math
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H+'/../../../water-and-steering/source/round23')
import kit; from kit import *
import mathutils
kit.O=os.path.abspath(sys.argv[2])+'/'; kit.I=os.path.abspath(sys.argv[3])+'/'; PX=int(sys.argv[4]); SP=int(sys.argv[5])
WIRE,LAY,GAP,LEAFY,R=66.,5.2,15.,33.,.40
AZ,EL=float(os.environ.get('AZ',0)),float(os.environ.get('EL',14))
def fruit(rg,p,r,c1,c2):
    n=nrm(rg.normal(0,.35,3)+V(0,-.2,1)); bpy.ops.mesh.primitive_uv_sphere_add(segments=28,ring_count=18,radius=r,location=tuple(p)); o=bpy.context.object; o.scale=(1,1,.9); bpy.ops.object.shade_smooth(); o.data.materials.append(mat('fr'+c1,c1,.22,0,.12,.35,noise=.55,col2=c2))
    a=nrm(np.cross(n,V(.2,1,.3))); b=np.cross(n,a); cm=mat('calyx','#5f8436',.55,.2)
    for k in range(5): f=2*math.pi*k/5+rg.uniform(-.2,.2); d=a*math.cos(f)+b*math.sin(f); tube([p+n*r*.88,p+n*r*.96+d*r*.42,p+n*r*.72+d*r*.80],np.array([.10,.09,.015])*r,cm,4)
    return p+n*r*.95
FR={'g':('#8fb65a','#a9c777'),'b':('#c9b458','#a9bc62'),'o':('#e0702e','#e59a3c'),'r':('#cc2c1b','#b02416')}
def cluster(rg,z,side,kind,n,r=1.22):
    rm=mat('rachis',G1,.6,.45,noise=3,col2=G2); P=[V(0,0,z),V(side*1.5,-1.9,z+.5),V(side*2.5,-2.7,z-1.6),V(side*2.7,-2.9,z-5.2)]; tube(P,[.17,.15,.13,.08],rm,8)
    for i in range(n):
        t=.42+.58*i/(n-1); q=(1-t)**3*P[0]+3*t*(1-t)**2*P[1]+3*t*t*(1-t)*P[2]+t**3*P[3]; s=1 if i%2 else -1; k=kind if not(i>=n-1 and kind in'ro') else 'b' if kind=='o' else 'o'
        rr=r*rg.uniform(.9,1.06)*(.82 if kind=='g' else 1); c=q+V(s*rr*.86,-.35*rr+rg.uniform(-.3,.3),-rr*.75); e=fruit(rg,c,rr,*FR[k]); tube([q,(q+e)/2+V(0,0,.25),e],[.08,.09,.08],rm,6)
def top(v):
    """One vine's leafy part, its tip at z=0, down to -LEAFY. Three of them, no two alike."""
    rg=np.random.default_rng(60+v); ss=1 if v%2 else -1; z=np.linspace(1.2,-LEAFY-4,120); P=np.c_[.22*np.sin(z*.33+v),.18*np.cos(z*.27+v),z]; stem(P,R*(.38+.62*np.clip(-z/9,0,1)**.7),[])
    at=lambda q:V(.22*math.sin(-q*.33+v),.18*math.cos(-q*.27+v),-q); tn=(1.62,1.52,1.06)
    for a,e,l in((184,50,5.6),(356,56,5.2),(262,62,4.4),(318,68,3.8),(215,76,3.1),(80,82,2.6),(20,74,3.4)): leaf(rg,at(.30*l-.6),a+rg.uniform(-14,14),e+6,l,droop=.62,key='t%d'%v,tint=tn,fold=.6,curl=.9,small=False,res=(9,13))
    s=2.6; i=0
    while s<LEAFY-1.5:
        L=min(10.8,6.2+s*.55)*rg.uniform(.92,1.08); az=(-20 if (i%2==0)==(ss>0) else 200)+rg.uniform(-26,26)+(0 if i%3 else (52 if i%2 else -52)); leaf(rg,at(s),az,34-min(30,s*1.3)+rg.uniform(-6,6),L,droop=.95+.012*s,key='u%d'%v,tint=tn,fold=.5,curl=.85,res=(9,13)); s+=1.9+.024*s; i+=1
    truss(np.random.default_rng(7+v),at(5.4),-ss,5,1.15,-1.5,('#f6d52a','#e8bd18'),.62,1,2,.26)
    for q,sd,k,n in((11.5,ss,'g',5),(17.8,-ss,'b' if v else 'g',5),(23.8,ss,'o',6),(29.4,-ss,'r',6)): cluster(rg,-q,sd,k,n)
def string_(z0,z1): sl=np.linspace(z0,z1,200); tube(np.c_[.42*np.sin(sl*.62),.42*np.cos(sl*.62),sl],.085,mat('string','#fbfbf6',.6),6)
def hook():
    m=mat('steel','#59645f',.28,0,0,.4); t=np.linspace(-.55*math.pi,math.pi,26); tube([V(.95*math.cos(a)*-1,0,.95*math.sin(a)) for a in t][::-1]+[V(.95,0,-1.6),V(.3,0,-2.4),V(0,0,-3)],.17,m,8)
    b=mat('spool','#f4f5ef',.5); bpy.ops.mesh.primitive_cylinder_add(radius=.95,depth=3.4,location=(0,0,-4.6),vertices=32); bpy.context.object.data.materials.append(b); bpy.ops.object.shade_smooth()
    for z in(-2.9,-6.3): bpy.ops.mesh.primitive_cylinder_add(radius=1.35,depth=.28,location=(0,0,z),vertices=32); bpy.context.object.data.materials.append(mat('spool2','#2f6b45',.45))
def bark():
    """Old bare vine: duller and browner than the top, streaked along its length."""
    if 'bark' in kit._M: return kit._M['bark']
    m=mat('bark','#7d9447',.55,.12,.10); N=m.node_tree.nodes; L=m.node_tree.links; p=N['Principled BSDF']; tc=N.new('ShaderNodeTexCoord'); n=N.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=2.4; n.inputs['Detail'].default_value=6; L.new(tc.outputs['Object'],n.inputs['Vector']); c=N.new('ShaderNodeValToRGB'); e=c.color_ramp.elements; e[0].position=.25; e[0].color=hexl('#5d7a34'); e[1].position=.78; e[1].color=hexl('#829b4c'); L.new(n.outputs['Fac'],c.inputs[0]); L.new(c.outputs[0],p.inputs['Base Color']); b=N.new('ShaderNodeBump'); b.inputs['Strength'].default_value=.12; b.inputs['Distance'].default_value=.03; L.new(n.outputs['Fac'],b.inputs['Height']); L.new(b.outputs[0],p.inputs['Normal']); return m
def bare(P,rad,every=4.6,first=3.,seed=1):
    """A bare vine with a joint every few inches, and the pale scar where each leaf was taken off."""
    P=np.array(P,float); rad=np.broadcast_to(rad,(len(P),)).astype(float).copy(); g=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; rg=np.random.default_rng(seed); J=np.arange(first,g[-1]-1.5,every)+rg.uniform(-.7,.7,len(np.arange(first,g[-1]-1.5,every)))
    for q in J: rad*=1+.10*np.exp(-((g-q)/.5)**2)
    tube(P,rad,bark(),16)
    for k,q in enumerate(J):
        c=V(*[np.interp(q,g,P[:,a]) for a in range(3)]); t=nrm(V(*[np.interp(q+.2,g,P[:,a]) for a in range(3)])-c); u=nrm(np.cross(t,V(0,1,0))); d=nrm(u*(1 if k%2 else -1)*.75+V(0,-.65,0)); rr=np.interp(q,g,rad)
        bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=12,radius=.27,location=tuple(c+d*rr*.70)); o=bpy.context.object; o.scale=(1,1,1.0); bpy.ops.object.shade_smooth(); o.data.materials.append(mat('scar','#a3a468',.8,noise=3,col2='#858a50'))
def elbow(up=34,run=9.,rad=7.5):
    """Lying vine, its bend, and the bare piece going up. x=0 is the string."""
    a=np.linspace(0,math.pi/2,30); B=np.c_[-rad+rad*np.sin(a),0*a,rad-rad*np.cos(a)]; P=np.r_[np.c_[np.linspace(-rad-run,-rad,40)[:-1],0*np.arange(39),np.zeros(39)],B,np.c_[0*np.arange(30),0*np.arange(30),np.linspace(rad,rad+up,31)[1:]]]; P[:,2]+=LAY
    bare(P,R*(1.42-.36*np.clip((P[:,2]-LAY-rad*.3)/18,0,1)),seed=5)
def coll(n,f):
    c=bpy.data.collections.new(n); a=set(bpy.context.scene.collection.all_objects); f()
    for o in list(bpy.context.scene.collection.all_objects):
        if o not in a:
            for u in list(o.users_collection): u.objects.unlink(o)
            c.objects.link(o)
    return c
def put(c,p): o=bpy.data.objects.new('i',None); o.instance_type='COLLECTION'; o.instance_collection=c; o.location=tuple(p); return link(o)
def box(x0,x1,y0,y1,z0,z1,m,b=.6):
    bpy.ops.mesh.primitive_cube_add(size=1,location=((x0+x1)/2,(y0+y1)/2,(z0+z1)/2)); o=bpy.context.object; o.scale=(x1-x0,y1-y0,z1-z0); bpy.ops.object.transform_apply(scale=True); q=o.modifiers.new('b','BEVEL'); q.width=b; q.segments=5; o.data.materials.append(m); bpy.ops.object.shade_smooth(); return o
def bed(x0=-400,x1=400):
    box(x0,x1,-13,13,-4,0,mat('bed','#fbfaf0',.8,noise=.12,col2='#f1f1e4'),1.3); box(x0,x1,-90,60,-9,-3.4,mat('path','#d0b48c',.9,noise=.09,col2='#c6a97f'),.5)
def cam(cx,cz,w,h,px):
    c=bpy.data.cameras.new('c'); o=link(bpy.data.objects.new('c',c)); bpy.context.scene.camera=o; c.type='ORTHO'; c.ortho_scale=max(w,h); az,el=math.radians(AZ),math.radians(EL); d=V(math.sin(az)*math.cos(el),-math.cos(az)*math.cos(el),math.sin(el)); o.location=tuple(V(cx,0,cz)+d*600); o.rotation_euler=mathutils.Vector(tuple(-d)).to_track_quat('-Z','Y').to_euler(); c.clip_end=3000; bpy.context.scene.render.resolution_x=int(px); return h/w
def lights(): light(sun=3.3,sky=.80,rot=(50,0,-34),size=.35)
def row(state):
    T=[coll('T%d'%v,lambda:top(v)) for v in range(3)]; Hk=coll('H',hook); bed(); tube([V(-400,0,WIRE),V(400,0,WIRE)],.16,mat('cable','#6b7671',.35,0,0,.3),8)
    rg=np.random.default_rng(3); up=[1.5,-1.0,2.6,.2,3.0,-.6,1.8,.6,2.2,-.4,1.2,2.8]
    for i in range(-6,8):
        over,head=(2,WIRE-3.2+up[i%12]*.9) if state=='before' else (3,WIRE-15+.25*(up[i%12]-1)); x=i*GAP; rx=x-over*GAP; y=(i%3-1)*2.3; lane=LAY-1+((i%3))*.9
        put(T[i%3],(x,0,head)); put(Hk,(x,0,WIRE))
        c=coll('s%d'%i,lambda:(string_(WIRE-6-0,head-LEAFY+2)))
        for o in c.objects: o.location=(x,0,0); link(o)
        a=np.linspace(0,1,60); rad=7.; pts=[V(rx,y,-1),V(rx+.4,y,2.2),V(rx+2.6,y,lane-.6),V(rx+6,y,lane)]; t=np.linspace(0,1,24); A=np.array([(1-u)**3*pts[0]+3*u*(1-u)**2*pts[1]+3*u*u*(1-u)*pts[2]+u**3*pts[3] for u in t]); th=np.linspace(0,math.pi/2,30)
        Lx=np.linspace(rx+6,x-rad,40)[1:-1]; Bn=np.c_[x-rad+rad*np.sin(th),y*(np.cos(th)**1.5),lane+rad-rad*np.cos(th)]; Vt=np.linspace(lane+rad,head-LEAFY,30)[1:]; P=np.r_[A,np.c_[Lx,0*Lx+y,lane+.35*np.sin(Lx*.21+i)],Bn,np.c_[0*Vt+x,0*Vt,Vt]]; stem(P,R*1.08,[],('#93ab62','#74904a'))
    for x in(-52,-14,24,62): tube([V(x-3,-5.5,-.2),V(x-3,-5.5,LAY-1),V(x+3,5.5,LAY-1),V(x+3,5.5,-.2)],.2,mat('hoop','#ffffff',.4),8)
def catcher():
    bpy.ops.mesh.primitive_plane_add(size=600,location=(0,0,0)); bpy.context.object.is_shadow_catcher=True
def lying(L=78.):
    """The root end and the bare vine along the bed, laid out from x=0."""
    pts=[V(-.1,0,-.1),V(.4,0,2.2),V(2.4,0,LAY-.4),V(6,0,LAY)]; A=np.array([(1-u)**3*pts[0]+3*u*(1-u)**2*pts[1]+3*u*u*(1-u)*pts[2]+u**3*pts[3] for u in np.linspace(0,1,24)]); x=np.linspace(6,L,90)[1:]
    bare(np.r_[A,np.c_[x,0*x,0*x+LAY]],R*1.42,seed=2)
def part(n,f,x0,x1,z0,z1,px=22,shadow=False):
    reset(); f(); lights(); shadow and catcher(); w,h=x1-x0,z1-z0; k=math.cos(math.radians(EL)); cam((x0+x1)/2,(z0+z1)/2,w,h*k,w*px); render(n,round(w*px),round(h*k*px),SP,exposure=.35)
PARTS={'t0':(lambda:top(0),-17,17,-46,4),'t1':(lambda:top(1),-17,17,-46,4),'t2':(lambda:top(2),-17,17,-46,4),'hook':(hook,-2.5,2.5,-8,2.5),
 'elbow':(elbow,-16,4,-4,40),'lying':(lying,-3,78,-4,9),'bed':(bed,-60,60,-40,8,14)}
if __name__=='__main__':
    what=sys.argv[1]
    if what in('before','after'): reset(); row(what); lights(); W,Hh=112,96; cam(8,30,W,Hh,PX); render(what,PX,PX*Hh/W,SP,exposure=.35)
    else:
        for k in what.split(','): part(k,*PARTS[k])
