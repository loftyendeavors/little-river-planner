"""Plant kit, after crop health round 8's kit8.py (tomato parts). 1 unit = 1 inch. X right, Z up, camera along +Y."""
import bpy, math, numpy as np, sys, time, os
from math import comb
B='/home/claude/b3d/'; I=B+'tex/'; O=B+'out/'; V=lambda *a:np.array(a,float); nrm=lambda v:v/(np.linalg.norm(v)+1e-9); _M={}
lin=lambda x:x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4
def hexl(h): return [lin(int(h[i:i+2],16)/255) for i in(1,3,5)]+[1]
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True); _M.clear()
def link(o): bpy.context.scene.collection.objects.link(o); return o
def mat(name,col,rough=.5,sheen=0,sub=0,coat=0,noise=0,col2=None,bump=0,trans=0,ior=1.45,alpha=1):
    if name in _M: return _M[name]
    m=bpy.data.materials.new(name); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; p=N['Principled BSDF']; s=lambda k,v:setattr(p.inputs[k],'default_value',v)
    s('Base Color',hexl(col)); s('Roughness',rough); s('Sheen Weight',sheen); s('Subsurface Weight',sub); s('Subsurface Radius',(.12,.10,.05)); s('Coat Weight',coat)
    if trans: s('Transmission Weight',trans); s('IOR',ior)
    if alpha<1: s('Alpha',alpha)
    if noise:
        t=N.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=noise; t.inputs['Detail'].default_value=6; tc=N.new('ShaderNodeTexCoord'); L.new(tc.outputs['Object'],t.inputs['Vector']); mx=N.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.inputs[6].default_value=hexl(col); mx.inputs[7].default_value=hexl(col2 or col); L.new(t.outputs['Fac'],mx.inputs[0]); L.new(mx.outputs[2],p.inputs['Base Color'])
        if bump: b=N.new('ShaderNodeBump'); b.inputs['Strength'].default_value=bump; b.inputs['Distance'].default_value=.05; L.new(t.outputs['Fac'],b.inputs['Height']); L.new(b.outputs['Normal'],p.inputs['Normal'])
    _M[name]=m; return m
def leafmat(n,tint=(1,1,1),key='',rough=.5,val=1.):
    k=n+key
    if k in _M: return _M[k]
    m=bpy.data.materials.new(k); m.use_nodes=True; N=m.node_tree.nodes; L=m.node_tree.links; p=N['Principled BSDF']; out=N['Material Output']; new=lambda t:N.new('ShaderNode'+t)
    tx=new('TexImage'); tx.image=bpy.data.images.load(I+n+'.png',check_existing=True); tx.extension='CLIP'; hx=new('TexImage'); hx.image=bpy.data.images.load(I+n+'h.png',check_existing=True); hx.image.colorspace_settings.name='Non-Color'; hx.extension='CLIP'
    mu=new('Mix'); mu.data_type='RGBA'; mu.blend_type='MULTIPLY'; mu.inputs[0].default_value=1; mu.inputs[7].default_value=[*(t*val for t in tint),1]; mu.clamp_result=False; L.new(tx.outputs['Color'],mu.inputs[6])
    oi=new('ObjectInfo'); hs=new('HueSaturation'); mr=new('MapRange'); mr.inputs[3].default_value=.76; mr.inputs[4].default_value=1.24; L.new(oi.outputs['Random'],mr.inputs[0]); L.new(mr.outputs[0],hs.inputs['Value']); L.new(mu.outputs[2],hs.inputs['Color'])
    b=new('Bump'); b.inputs['Strength'].default_value=1; b.inputs['Distance'].default_value=.14; L.new(hx.outputs['Color'],b.inputs['Height']); L.new(b.outputs['Normal'],p.inputs['Normal']); L.new(hs.outputs['Color'],p.inputs['Base Color']); p.inputs['Roughness'].default_value=rough; p.inputs['Specular IOR Level'].default_value=.4; p.inputs['Sheen Weight'].default_value=.08
    tr=new('BsdfTranslucent'); h2=new('HueSaturation'); h2.inputs['Value'].default_value=2.0; h2.inputs['Saturation'].default_value=1.1; h2.inputs['Hue'].default_value=.48; L.new(hs.outputs['Color'],h2.inputs['Color']); L.new(h2.outputs['Color'],tr.inputs['Color'])
    mx=new('MixShader'); mx.inputs[0].default_value=.33; L.new(p.outputs[0],mx.inputs[1]); L.new(tr.outputs[0],mx.inputs[2]); tp=new('BsdfTransparent'); ma=new('MixShader'); L.new(tx.outputs['Alpha'],ma.inputs[0]); L.new(tp.outputs[0],ma.inputs[1]); L.new(mx.outputs[0],ma.inputs[2]); L.new(ma.outputs[0],out.inputs['Surface']); _M[k]=m; return m
def mesh(vs,fs,m,uv=None,lk=True,smooth=True):
    me=bpy.data.meshes.new('m'); me.from_pydata([tuple(v) for v in vs],[],fs); me.materials.append(m)
    if uv is not None: l=me.uv_layers.new(); idx=np.empty(len(me.loops),int); me.loops.foreach_get('vertex_index',idx); l.data.foreach_set('uv',np.array(uv,float)[idx].ravel())
    me.polygons.foreach_set('use_smooth',[smooth]*len(me.polygons)); o=bpy.data.objects.new('m',me); return link(o) if lk else o
grid=lambda a,b:[(j*b+i,j*b+i+1,(j+1)*b+i+1,(j+1)*b+i) for j in range(a-1) for i in range(b-1)]
def tube(P,R,m,res=10):
    P=np.array(P,float); R=np.broadcast_to(R,(len(P),)).astype(float)
    if 3<=len(P)<=4: K=len(P)-1; u=np.linspace(0,1,K+1); t=np.linspace(0,1,20); R=np.interp(t,u,R); w=.35*np.sin(np.pi*t)[:,None]; P=sum(comb(K,k)*(t**k*(1-t)**(K-k))[:,None]*P[k] for k in range(K+1))*(1-w)+np.c_[[np.interp(t,u,P[:,j]) for j in range(3)]].T*w
    c=bpy.data.curves.new('t','CURVE'); c.dimensions='3D'; c.bevel_depth=1; c.bevel_resolution=res//2; c.use_fill_caps=True; sp=c.splines.new('POLY'); sp.points.add(len(P)-1)
    for i,(p,r) in enumerate(zip(P,R)): sp.points[i].co=(*p,1); sp.points[i].radius=r
    sp.use_smooth=True; c.materials.append(m); return link(bpy.data.objects.new('t',c))
def blade(rg,p,f,up,L,W,m,droop=.8,fold=.35,wave=.06,cup=0,v0=0.,twist=0,nx=15,ny=22):
    f=nrm(f); s=nrm(np.cross(f,up)); u=nrm(np.cross(s,f)); vs=[];uv=[]; q=np.array(p,float); ph=rg.uniform(0,6.3)
    for j in range(ny):
        t=j/(ny-1); a=droop*t**1.25; fd=nrm(f*math.cos(a)-u*math.sin(a)); ud=nrm(np.cross(s,fd))
        if j: q=q+fd*L/(ny-1)
        sd=s*math.cos(twist*t)+ud*math.sin(twist*t); u3=nrm(np.cross(sd,fd))
        for i in range(nx): x=(i/(nx-1)-.5)*2; e=abs(x); z=fold*e**1.2*W*.4-cup*W*e**2.3+wave*W*e*math.sin(t*8+ph+(0 if x<0 else 1.8))+.03*W*e*e*math.sin(t*15+ph*2+(0 if x<0 else 2.4)); vs.append(q+sd*x*W*.5*(1-.15*fold-.1*cup)+u3*z); uv.append((i/(nx-1),v0+(t*.98+.01)*(1-v0)))
    return mesh(vs,grid(ny,nx),m,uv)
G1,G2='#7c9a52','#62823f'
def leaf(rg,b,az,el,L,droop=1.,key='',tint=(1,1,1),fold=.35,curl=.6,small=True,rk=1.,cup=.12,val=1.,res=(15,22)):
    az,el=math.radians(az),math.radians(el); h=V(math.cos(az),-math.sin(az),0); n=36; P=[np.array(b,float)]; D=[]; sw=rg.uniform(-.25,.25); sv=nrm(np.cross(h,V(0,0,1)))
    for i in range(n):
        t=i/(n-1); a=el-droop*1.35*t**1.15; d=nrm((h+sv*sw*t)*math.cos(a)+V(0,0,1)*math.sin(a)); D.append(d)
        if i: P.append(P[-1]+d*L/(n-1))
    t=np.linspace(0,1,n); R=(.01*L+.016)*rk*(1-.66*t)*(1+.7*np.exp(-t*L/.3)); rm=mat('rachis',G1,.6,.45,noise=3,col2=G2); tube(P,R,rm,10 if res[0]>9 else 4); up0=nrm(V(0,-.62,1))
    def one(t,side,sz,off,w=.62,tx=None):
        i=min(n-1,int(t*(n-1))); d=D[i]; s=nrm(np.cross(d,up0)); u=nrm(np.cross(s,d)); o=math.radians(off+rg.uniform(-14,14)); f=nrm(d*math.cos(o)+s*side*math.sin(o)-V(0,0,1)*(.24*droop+rg.uniform(0,.18))+rg.normal(0,.11,3)); sz*=rg.uniform(.82,1.15); q=P[i]+f*sz*.16
        if sz>.5 and res[0]>9: tube([P[i],P[i]+f*sz*.08+u*.02,q+f*sz*.03],[R[i]*.6,R[i]*.48,R[i]*.36],rm)
        blade(rg,q,f,nrm(u+s*side*rg.uniform(-.25,.45)+rg.normal(0,.16,3)),sz,sz*w*rg.uniform(.9,1.1)*1.42,leafmat(f'leaf{int(rg.integers(0,2)) if tx is None else tx}',tint,key,val=val),curl*rg.uniform(.6,1.5)*(1+.4*droop),fold*rg.uniform(.5,1.6),twist=rg.uniform(-.5,.5),cup=cup*rg.uniform(0,2),nx=res[0],ny=res[1])
    for t_,z,o in((.36,.34,78),(.60,.40,68),(.82,.35,54)): one(t_+.02,-1,z*L,o); one(t_-.02,1,z*L,o)
    if small:
        for t_,s_,z in((.46,1,.10),(.49,-1,.085),(.70,-1,.11),(.73,1,.08),(.26,1,.07),(.24,-1,.06)): one(t_,s_,z*L,70,.74,3+int(rg.integers(0,2)))
    one(1,1,.44*L,0,.72,2)
def hairs(rg,P,R,dens=150,hl=.07,rad=.0032):
    c=bpy.data.curves.new('h','CURVE'); c.dimensions='3D'; c.bevel_depth=rad; c.bevel_resolution=0; P=np.array(P,float); g=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]; R=np.broadcast_to(R,(len(P),)); at=lambda s:V(*[np.interp(s,g,P[:,j]) for j in range(3)])
    for k in range(int(g[-1]*dens)):
        s=rg.uniform(0,g[-1]); p=at(s); t=nrm(at(min(g[-1],s+.05))-at(max(0,s-.05))); a=nrm(np.cross(t,rg.normal(0,1,3))); d=nrm(a+t*rg.uniform(-.5,.5)); l=hl*rg.uniform(.35,1.3); r=np.interp(s,g,R); sp=c.splines.new('POLY'); sp.points.add(1)
        for j,(u,w) in enumerate(((0,1),(1,.3))): sp.points[j].co=(*(p+a*r*.97+d*l*u),1); sp.points[j].radius=w
    c.materials.append(mat('hair','#e6eedb',.45)); link(bpy.data.objects.new('h',c))
def stem(P,R,nodes=(),col=('#86a35c','#64833f'),k=.14,w=.30):
    P=np.array(P,float); R=np.broadcast_to(R,(len(P),)).astype(float).copy(); g=np.r_[0,np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=1))]
    for s in nodes: R*=1+k*np.exp(-((g-s)/w)**2)
    tube(P,R,mat('st'+col[0],col[0],.6,.6,noise=1.4,col2=col[1]),16); return R
def flower(rg,p,ax,R=.5,col=('#f2cf1d','#e3b50c'),openk=1.):
    ax=nrm(ax); a=nrm(np.cross(ax,V(.2,1,.3))); b=np.cross(ax,a); ph=rg.uniform(0,6); pm=mat('petal',col[0],.55,.2,.25,noise=3,col2=col[1])
    for k in range(5): f=2*math.pi*k/5+ph+.6; o=a*math.cos(f)+b*math.sin(f); tube([p+o*R*.85*t*openk-ax*R*(.05+.4*t*t*openk) for t in np.linspace(0,1,6)],np.array([.03,.05,.05,.04,.022,.005])*R*2,mat('cal','#6d8f3f',.6))
    for k in range(6):
        f=2*math.pi*k/6+ph; o=a*math.cos(f)+b*math.sin(f); s=np.cross(ax,o); vs=[];n=10;tw=rg.uniform(-.3,.3)
        for j in range(n):
            t=j/(n-1); q=p+o*R*(1.05*math.sin(t*1.45)/math.sin(1.45))*openk+ax*R*(.1*math.sin(t*2.5)-.62*t**3*openk+.7*t*(1-openk)); w=R*.3*math.sin(math.pi*(t*.8+.18))**1.1*(1-.5*t**3)
            for x in(-1,-.5,0,.5,1): vs.append(q+s*w*x+ax*(.1*R*x*x+tw*x*R*.1))
        mesh(vs,grid(n,5),pm)
    tube([p+ax*R*t for t in(0,.12,.4,.66,.86)],np.array([.14,.19,.175,.09,.035])*R,mat('cone','#e8b51a',.5,0,.2),12)
def truss(rg,b,side,n,k=1.,depth=-1.3,col=('#f2cf1d','#e3b50c'),fr=.56,op=1.,buds=2,lk=.275,sag=0.):
    L=(1.6+lk*n)*k; t=np.linspace(0,1,24); P=np.array([np.array(b)+V(side*(1.35*k*(1-math.exp(-2.6*x))+.1*L*x),depth*min(1,x*2.2),.3*k*math.sin(min(1,x*2.4)*math.pi)-L*.86*max(0,x-.1)**1.12-sag*L*x) for x in t]); rm=mat('rachis',G1,.6,.45,noise=3,col2=G2); tube(P,np.linspace(.085,.036,24)*k,rm)
    for i,x in enumerate(np.linspace(.4,1,n)):
        q=V(*[np.interp(x,t,P[:,j]) for j in range(3)]); s=1 if i%2 else -1; e=q+V(s*.5*k,-.3*k,-.05); kn=q+V(s*.4*k,-.15*k,.13*k); tube([q,kn,e],[.03*k,.036*k,.028*k],rm)
        if i>=n-buds: tube([e,e+V(s*.03,-.04,-.16)*k,e+V(s*.04,-.05,-.34)*k],np.array([.05,.085,.01])*k,mat('cal','#6d8f3f'))
        else: flower(rg,e,V(s*.45,-.75,-.6-sag)+rg.normal(0,.15,3),fr*k,col,op)
def light(sun=3.5,sky=.82,rot=(48,-16,-38),size=.10):
    w=bpy.data.worlds.new('w'); bpy.context.scene.world=w; w.use_nodes=True; N=w.node_tree.nodes; L=w.node_tree.links; bg=N['Background']; tc=N.new('ShaderNodeTexCoord'); sp=N.new('ShaderNodeSeparateXYZ'); cr=N.new('ShaderNodeValToRGB'); mp=N.new('ShaderNodeMapRange'); mp.inputs[1].default_value=-1; L.new(tc.outputs['Generated'],sp.inputs[0]); L.new(sp.outputs[2],mp.inputs[0]); L.new(mp.outputs[0],cr.inputs[0]); e=cr.color_ramp.elements; e[0].color=(.16,.18,.12,1); e[1].color=(.92,.97,1,1); x=e.new(.48); x.color=(.40,.46,.36,1); x=e.new(.60); x.color=(.78,.86,.88,1); L.new(cr.outputs[0],bg.inputs[0]); bg.inputs[1].default_value=sky
    l=bpy.data.lights.new('s','SUN'); l.energy=sun; l.angle=size; l.color=(1,.95,.86); o=bpy.data.objects.new('s',l); o.rotation_euler=[math.radians(a) for a in rot]; link(o)
def render(n,px,py,spp,exposure=.15,thr=.03,transparent=True):
    t=time.time(); sc=bpy.context.scene; r=sc.render; r.engine='CYCLES'; r.resolution_x=int(px); r.resolution_y=int(py); r.film_transparent=transparent
    cy=sc.cycles; cy.device='CPU'; cy.samples=spp; cy.use_denoising=True; cy.use_adaptive_sampling=True; cy.adaptive_threshold=thr; cy.max_bounces=6; cy.transparent_max_bounces=24; cy.diffuse_bounces=3; cy.transmission_bounces=8; sc.view_settings.view_transform='AgX'; sc.view_settings.look='AgX - Medium High Contrast'; sc.view_settings.exposure=exposure; r.image_settings.file_format='PNG'; r.image_settings.color_mode='RGBA'; r.filepath=O+n+'.png'; bpy.ops.render.render(write_still=True); print(n,round(time.time()-t),flush=True)
def shoot(n,cx,cz,w,h,px,spp=40):
    c=bpy.data.cameras.new('c'); o=link(bpy.data.objects.new('c',c)); bpy.context.scene.camera=o; c.type='ORTHO'; c.ortho_scale=max(w,h); o.location=(cx,-200,cz); o.rotation_euler=(math.pi/2,0,0); c.clip_end=2000; render(n,px,px*h/w,spp)
