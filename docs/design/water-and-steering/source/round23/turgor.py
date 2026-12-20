"""The crop balance tomato (full size, Balanced, u=0) at three turgor states, same seed, framing and light as the
lean-bullish strip (plant kit tops.py). w=0 firm; w~.55 flagging at midday; w=1 still limp by evening.
Wilting only changes angles and tint: every random draw is the same, so each leaf stays itself."""
from kit import *
def L3(a,b,c,u):
    a,b,c=[np.array(x,float) for x in(a,b,c)]; r=b+(c-b)*u if u>=0 else b+(b-a)*u; return r if r.ndim else float(r)
def hx(a,b,c,u):
    f=lambda h:[int(h[i:i+2],16) for i in(1,3,5)]; return '#%02x%02x%02x'%tuple(int(round(min(255,max(0,v)))) for v in L3(f(a),f(b),f(c),u))
CR=((188,48,5.0),(352,52,4.8),(250,58,3.9),(300,65,3.4),(215,74,2.7),(330,76,2.4),(80,83,1.9),(270,85,1.4),(140,62,3.0),(40,64,3.0))
def stemline(w):
    """Main stem from top (s=0) to 18 in down; under wilt the top 6 in bow over to the left."""
    n=200; s=np.linspace(0,18,n); ds=s[1]-s[0]; Sb=6.5; th=np.radians(58)*w**2*np.clip((Sb-s)/Sb,0,1)**1.7
    x=np.zeros(n); z=np.zeros(n); x[-1]=.1*np.sin(-18*.35+1); z[-1]=-18
    for i in range(n-2,-1,-1):
        a=.5*(th[i]+th[i+1]); x[i]=x[i+1]-np.sin(a)*ds; z[i]=z[i+1]+np.cos(a)*ds
    x+=.1*np.sin(-s*.35+1)*np.clip(s/3,0,1)*(1-w)
    return s,np.c_[x,0*x,z]
def tomato(w,u=0.):
    rg=np.random.default_rng(21); ss=1; f=1
    s0,P=stemline(w); at=lambda s:V(np.interp(s,s0,P[:,0]),0,np.interp(s,s0,P[:,2])); z=-s0; r=L3(.135,.2165,.30,u)*f
    tn=tuple(L3((1.75,1.5,1.15),(1.45,1.32,1.10),(.80,.92,.98),u)); dull=(1-.13*w,1-.10*w,1-.20*w); tn=tuple(a*b for a,b in zip(tn,dull))
    S=L3((1.6,3.0,5.0,7.4,9.8,12.6),(1.7,3.4,6.0,8.6,11.4,14.2),(1.9,3.7,6.6,9.2,12,15),u)
    R=stem(P,r*(.35+.65*np.clip(-z/4.2,0,1)**.8),list(S[:5])); hairs(np.random.default_rng(5),P,R,120)
    k,d=L3(.72,1,1.18,u)*f,L3(.7,.78,1.85,u); q=lambda a,b,c:L3(a,b,c,u)
    top=lambda s:1+.5*np.clip((7-s)/7,0,1)  # younger leaves flag hardest
    for a,e,l in CR: leaf(rg,at(.06*l),a+rg.uniform(-12,12),e-62*w,l*k,droop=d*(.55+.09*l)*(1+.5*w),key='h',tint=tn,fold=q(.5,.7,1.)*(1+.5*w),curl=q(.8,.9,1.9)*(1+.75*w),small=l>3.2,rk=q(.75,.95,1.35),cup=q(.2,.3,.85)*(1+.6*w))
    LN=L3((5,5.8,6.4,7,7.4,7.6),(7.2,8.4,9.6,10.2,11,11),(8.2,9.6,10.6,11.2,12,12),u)*f; EL=L3((44,36,28,18,10,4),(42,35,26,16,8,4),(34,26,18,10,4,0),u)
    for s,a,l,e in zip(S,(-16,194,-21,189,-13,190),LN,EL): leaf(rg,at(s),a,e-(58*w)*top(s),l,droop=q(.8,.82,1.5)*(1+.45*w*top(s)),key='h2',tint=tn,fold=q(.4,.5,.95)*(1+.5*w),curl=q(.7,.8,1.6)*(1+.7*w*top(s)),rk=q(.85,1.1,1.4),cup=q(.15,.2,.75)*(1+.6*w))
    col=(hx('#f6e15a','#f2cf1d','#fbf6b0',u),hx('#ecc93a','#e3b50c','#f1e88c',u))
    truss(np.random.default_rng(7),at(q(2.3,4.4,7.6)),-ss,6,q(.62,.92,1.12),q(-1.2,-1.4,-2.4),col,q(.5,.56,.62),q(1,1,.72),2,.26,sag=.35*w)
    sl=np.linspace(3,-18,160); tube(np.c_[.23*np.sin(sl*.9+1),-.02-.25*np.cos(sl*.9+1),sl],.028,mat('string','#f4f6f1',.7)); return 0,-6.7,19,19
if __name__=='__main__':
    px=int(sys.argv[2]) if len(sys.argv)>2 else 900; SPP=int(os.environ.get('SPP','36'))
    for tok in sys.argv[1].split(','):
        n,w=tok.split('='); reset(); c=tomato(float(w)); light(); shoot('turgor_'+n,*c,px,SPP)
