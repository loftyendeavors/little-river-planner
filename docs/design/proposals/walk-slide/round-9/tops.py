"""Cherry, cucumber and pepper from lean (-1) to bullish (+1): the plant kit of Dec 19 (project note plant-kit-2026-12-19.txt) on round 23's kit.py."""
from kit import *
def L3(a,b,c,u):
    a,b,c=[np.array(x,float) for x in(a,b,c)]; r=b+(c-b)*u if u>=0 else b+(b-a)*u; return r if r.ndim else float(r)
def hx(a,b,c,u):
    f=lambda h:[int(h[i:i+2],16) for i in(1,3,5)]; return '#%02x%02x%02x'%tuple(int(round(min(255,max(0,v)))) for v in L3(f(a),f(b),f(c),u))
CR=((188,48,5.0),(352,52,4.8),(250,58,3.9),(300,65,3.4),(215,74,2.7),(330,76,2.4),(80,83,1.9),(270,85,1.4),(140,62,3.0),(40,64,3.0))
def stalked(rg,b,az,el,stalk,L,W,m,sm,r=.07,droop=.9,fold=.35,cup=0,tip=None,v0=0.,sag=.5,res=(15,22)):
    az,el=math.radians(az),math.radians(el); h=V(math.cos(az),-math.sin(az),0); n=14; P=[np.array(b,float)]
    for i in range(1,n): a=el-sag*(i/n)**1.2; P.append(P[-1]+(h*math.cos(a)+V(0,0,1)*math.sin(a))*stalk/(n-1))
    tube(P,np.linspace(r*1.15,r*.8,n),sm,10); e=math.radians(tip) if tip is not None else el-sag-.25; f=h*math.cos(e)+V(0,0,1)*math.sin(e); blade(rg,P[-1]-f*v0*L,f,nrm(V(0,-1.15,1)-f*np.dot(V(0,-1.15,1),f)+rg.normal(0,.1,3)),L,W,m,droop,fold,cup=cup,v0=0,twist=rg.uniform(-.4,.4),nx=res[0],ny=res[1])
PS=lambda:mat('pst','#6f9440',.5,.2,noise=3,col2='#587a30'); CS=lambda:mat('cst','#8fae62',.6,.5,noise=3,col2='#6f9446')
def glow(m,col,k):
    p=m.node_tree.nodes['Principled BSDF']; p.inputs['Emission Color'].default_value=hexl(col); p.inputs['Emission Strength'].default_value=k; return m
def pflower(rg,p,ax,R,stalk=.045,sb=None):
    ax=nrm(ax); a=nrm(np.cross(ax,V(.2,1,.3))); b=np.cross(ax,a); ph=rg.uniform(0,6); sm=PS()
    if sb is not None: m=(np.array(sb)+p)/2+V(0,0,abs(p[2]-sb[2])*.25+.18); tube([np.array(sb),m,p-ax*.03],[stalk*1.1,stalk,stalk*1.35],sm)
    tube([p-ax*R*.22,p-ax*R*.02],[stalk*1.6,R*.3],sm)
    for k in range(6):
        f=2*math.pi*k/6+ph; o=a*math.cos(f)+b*math.sin(f); s=np.cross(ax,o); vs=[];n=12
        for j in range(n):
            t=j/(n-1); q=p+o*R*math.sin(t*1.5)+ax*R*(.12*math.sin(t*3)-.25*t*t); w=R*.36*math.sin(math.pi*(t*.86+.13))**.75
            for x in(-1,-.5,0,.5,1): vs.append(q+s*w*x+ax*(.09*R*(1-x*x)))
        mesh(vs,grid(n,5),glow(mat('wpet','#ffffff',.6,.1,.3,noise=2,col2='#f3f7e6'),'#ffffff',.38)); o2=a*math.cos(f+.52)+b*math.sin(f+.52); tube([p+ax*R*.05+o2*R*.05,p+ax*R*.3+o2*R*.16,p+ax*R*.36+o2*R*.18,p+ax*R*.62+o2*R*.18],[R*.03,R*.03,R*.075,R*.05],mat('anth','#6d7f9c',.55,0,.1))
def cflower(rg,p,ax,R,sb=None):
    ax=nrm(ax); a=nrm(np.cross(ax,V(.2,1,.3))); b=np.cross(ax,a); ph=rg.uniform(0,6)
    if sb is not None: tube([np.array(sb),(np.array(sb)+p)/2+V(0,0,.12),p],[.05,.045,.06],CS())
    for k in range(5):
        f=2*math.pi*k/5+ph; o=a*math.cos(f)+b*math.sin(f); s=np.cross(ax,o); vs=[];n=12
        for j in range(n):
            t=j/(n-1); q=p+ax*R*(.55*min(1,t*1.8)-.22*max(0,t-.5))+o*R*(.16+.95*t**1.5); w=R*(.12+.52*math.sin(math.pi*min(1,t*.78+.1)))*(1-.55*max(0,t-.72)/.28)
            for x in(-1,-.5,0,.5,1): vs.append(q+s*w*x+ax*(.1*R*x*x))
        mesh(vs,grid(n,5),glow(mat('ypet','#ffdd00',.5,.1,0,noise=3,col2='#f7cd00'),'#ffd800',.32))
def tendril(rg,b,az,L,r=.022):
    az=math.radians(az); h=V(math.cos(az),-math.sin(az),0); P=[]; n=80
    for i in range(n): t=i/(n-1); k=max(0,t-.45)/.55; c=.26*k**.5*(1-.35*k); P.append(np.array(b)+h*L*(t-.32*k)+V(0,0,L*(.55*t-.35*t*t))+V(0,0,1)*c*math.sin(k*26)+h*c*math.cos(k*26)-h*c)
    tube(P,np.linspace(r,r*.6,n),mat('ten','#a3c070',.55,.2))
def tomato(u):   # cherry
    rg=np.random.default_rng(34); ss=-1; f=.88
    z=np.linspace(0,-18,200); P=np.c_[.1*np.sin(z*.35+1)*np.clip(-z/3,0,1),0*z,z]; at=lambda s:V(np.interp(s,-z,P[:,0]),0,-s); r=L3(.135,.2165,.30,u)*f
    tn=tuple(L3((1.75,1.5,1.15),(1.45,1.32,1.10),(.80,.92,.98),u)); S=L3((1.6,3.0,5.0,7.4,9.8,12.6),(1.7,3.4,6.0,8.6,11.4,14.2),(1.9,3.7,6.6,9.2,12,15),u)
    R=stem(P,r*(.35+.65*np.clip(-z/4.2,0,1)**.8),list(S[:5])); hairs(np.random.default_rng(5),P,R,120)
    k,d=L3(.72,1,1.18,u)*f,L3(.7,.78,1.85,u); q=lambda a,b,c:L3(a,b,c,u)
    for a,e,l in CR: leaf(rg,V(0,0,-.06*l),180-a+rg.uniform(-12,12),e,l*k,droop=d*(.55+.09*l),key='h',tint=tn,fold=q(.5,.7,1.),curl=q(.8,.9,1.9),small=l>3.2,rk=q(.75,.95,1.35),cup=q(.2,.3,.85))
    LN=L3((5,5.8,6.4,7,7.4,7.6),(7.2,8.4,9.6,10.2,11,11),(8.2,9.6,10.6,11.2,12,12),u)*f; EL=L3((44,36,28,18,10,4),(42,35,26,16,8,4),(34,26,18,10,4,0),u)
    for s,a,l,e in zip(S,(-16,194,-21,189,-13,190),LN,EL): leaf(rg,at(s),180-a,e,l,droop=q(.8,.82,1.5),key='h2',tint=tn,fold=q(.4,.5,.95),curl=q(.7,.8,1.6),rk=q(.85,1.1,1.4),cup=q(.15,.2,.75))
    col=(hx('#f6e15a','#f2cf1d','#fbf6b0',u),hx('#ecc93a','#e3b50c','#f1e88c',u))
    truss(np.random.default_rng(7),at(q(2.3,4.4,7.6)),-ss,10,q(.62,.92,1.12)*.86,q(-1.2,-1.4,-2.4),col,q(.5,.56,.62)*.8,q(1,1,.72),3,.26)
    s=np.linspace(3,-18,160); tube(np.c_[.23*np.sin(s*.9+1),-.02-.25*np.cos(s*.9+1),s],.028,mat('string','#f4f6f1',.7)); return 0,-6.7,19,19
def pepper(u):
    rg=np.random.default_rng(5); q=lambda a,b,c:L3(a,b,c,u); sm=PS(); z=np.linspace(.2,-16,160); S=L3((1.2,2.9,5.0,7.5,10.3,13.2),(1.2,3.0,5.2,7.8,10.6,13.4),(1.1,2.7,4.8,7.4,10.2,13.2),u); P=np.c_[.06*np.sin(z*.5),0*z,z]; stem(P,q(.10,.16,.25)*(.42+.58*np.clip(-z/5,0,1)),list(S[:5]),('#6f9440','#587a30'),.25,.22)
    tn=tuple(L3((2.2,1.9,1.3),(1.55,1.4,1.12),(1.05,1.02,.98),u)); k=q(.70,1,1.22)
    for i,s in enumerate(S):
        for g in(0,1): stalked(rg,(0,0,-s),(i*47+g*176+8)%360,(58,46,36,28,20,14)[i],(.5,1,1.5,1.9,2.1,2.2)[i]*k,(2.2,3.8,5.2,6.2,6.8,7)[i]*k*(1-.1*g),(1.25,2.2,3.1,3.7,4.1,4.2)[i]*k,leafmat(f'pp{(i+g)%3}',tn,'t',.36),sm,q(.04,.05,.07),q(.8,.95,1.25),q(.3,.4,.6),cup=q(0,.05,.3))
    for i in range(6): stalked(rg,(0,0,0),i*61,74-i*3,.14,(1.2+.14*i)*k,.66*k,leafmat('pp0',tuple(t*1.2 for t in tn),'tt',.36),sm,.03,.6,.8)
    for i,(s,sd) in enumerate(((S[1],1),(S[2],-1),(S[3],1))): pflower(rg,V(sd*q(.9,1.05,1.2),-1.2,-s-q(.85,.95,1.05)),V(sd*.3,-.68,-.68),q(.28,.31,.34),q(.026,.032,.04),(0,-.1,-s))
    return 0,-6.6,17,17
def cucumber(u):
    rg=np.random.default_rng(6); q=lambda a,b,c:L3(a,b,c,u); n=6; gap=q(4.4,3.7,2.5); S=[.1]+[.1+gap*(i-.45) for i in range(1,n)]; z=np.linspace(.3,-18,180); P=np.c_[.09*np.sin(z*.6),0*z,z]; stem(P,q(.10,.17,.29)*(.5+.5*np.clip(-z/5,0,1)),S[1:],('#9dba6b','#7fa34f'),.22,.25)
    tn=tuple(L3((2.0,1.65,1.25),(1.5,1.3,1.08),(1.0,1.0,.95),u)); k=q(.72,1,1.28)
    for i,s in enumerate(S):
        sd=1 if i%2 else -1; l=(2.0,3.6,5.4,6.8,7.6,8)[i]*k; stalked(rg,(0,0,-s),(0 if sd>0 else 180)+sd*(38-6*i),(60,50,42,34,28,24)[i],(1,1.9,2.8,3.4,3.8,4)[i]*k,l,l,leafmat(f'cc{i%3}',tn,'s',.6),CS(),q(.05,.07,.10),q(.6,.8,1.3),q(.2,.25,.5),tip=8-11*i,v0=.25,cup=q(.1,.2,.5)); tendril(rg,(0,0,-s),180 if sd>0 else 0,q(3.4,2.8,1.7),q(.026,.024,.02))
    for i in range(6): stalked(rg,(0,0,.25),i*62,74,.2,q(.9,1.25,2.0),q(.9,1.25,2.0),leafmat('cc1',tuple(t*1.2 for t in tn),'t',.6),CS(),.04,.4,1.1,tip=q(58,60,40))
    for i in(1,2,3): sd=-1 if i%2 else 1; cflower(rg,V(sd*q(1.0,1.2,1.4),-3.8,-S[i]-.1),V(sd*.45,-.85,.25),q(.52,.62,.72),(0,-.1,-S[i]))
    return 0,-7.6,19,19
K={'cherry':tomato,'pepper':pepper,'cuke':cucumber}
SPP=int(os.environ.get('SPP','36'))
if __name__=='__main__':
    N=int(sys.argv[2]); px=int(sys.argv[3]); fr=[int(x) for x in sys.argv[4].split(',')] if len(sys.argv)>4 else range(N)
    for i in fr:
        for k in sys.argv[1].split(','):
            if os.path.exists(O+f'{k}_{i}.png'): continue
            reset(); c=K[k](-1+2*i/(N-1)); light(); shoot(f'{k}_{i}',*c,px,SPP)
