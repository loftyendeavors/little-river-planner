import json,os,shutil,re
from PIL import Image
from spec import *
Image.MAX_IMAGE_PIXELS=None
R='/home/claude/little-river-planner/docs/design/'
F=json.load(open('boards.json'));F.update(fw='towers-crates/round-1/farm-with.webp',fo='towers-crates/round-1/farm-without.webp',ff='map-look/round-3/features-off.webp')
O='site/img/';shutil.rmtree('site/img',ignore_errors=True);os.makedirs(O)
C={};done={}
def im(b):
    if b not in C:C.clear();f=F[b];C[b]=Image.open(f if f[0]=='/' else R+f).convert('RGB')
    return C[b]
def box(b,i):
    I=im(b)
    if i=='w':return(0,0,I.width,I.height)
    if isinstance(i,tuple):x,y,w,h=i
    elif isinstance(i,list):
        B=[X[b][j] for j in i];x=min(q[0] for q in B);y=min(q[1] for q in B);w=max(q[0]+q[2] for q in B)-x;h=max(q[1]+q[3] for q in B)-y
        lab=88 if b in('s1','s2','s3') else 0;y-=lab;h+=lab   # these rows keep their own headings
    else:
        x,y,w,h=X[b][i]
        if w<480 and 985<h<1000:y+=h-956;h=956
    p=8;return max(0,x-p),max(0,y-p),min(I.width,x+w+p),min(I.height,y+h+p)
need={}
for p in P:
    for b,i,c in p['shots']:need.setdefault(b,{})[str(i)]=box(b,i)
for b,m in need.items():
    I=im(b);groups=[]
    for k,q in sorted(m.items(),key=lambda e:(e[1][1],e[1][0])):
        por=(q[3]-q[1])>(q[2]-q[0])*1.2
        for G_ in groups:
            if por and G_[0] and abs(G_[1][0][1][1]-q[1])<60:G_[1].append((k,q));break
        else:groups.append((por,[(k,q)]))
    for n,(por,L) in enumerate(groups,1):
        x0=min(q[0] for _,q in L);y0=min(q[1] for _,q in L);x1=max(q[2] for _,q in L);y1=max(q[3] for _,q in L)
        A=I.crop((x0,y0,x1,y1));z=1
        if len(L)==1 and A.width>2000:z=2000/A.width;A=A.resize((2000,round(A.height*z)),Image.LANCZOS)
        f=f'{b}-{n}.webp';A.save(O+f,quality=84,method=5)
        for k,q in L:done[b,k]=[f,A.width,A.height,round((q[0]-x0)*z),round((q[1]-y0)*z),round((q[2]-q[0])*z),round((q[3]-q[1])*z)]
for p in P:p['shots']=[done[b,str(i)]+[c] for b,i,c in p['shots']]
g=[p for p in P if p.get('gallery')][0];g['gal']=[]
for n,c in G:
    I=Image.open(R+'all-together/pictures/'+n+'.webp').convert('RGB')
    if I.width>1800:I=I.resize((1800,round(I.height*1800/I.width)),Image.LANCZOS)
    m='kept-'+n.lower()+'.webp';I.save(O+m,quality=78,method=5);g['gal'].append([m,I.width,I.height,0,0,I.width,I.height,c])
# one sheet of small pictures
cw,ch=360,216;cells=[]
def cell(q):
    I=Image.open(O+q[0]).convert('RGB').crop((q[3],q[4],q[3]+q[5],q[4]+q[6]));s=max(cw/I.width,ch/I.height);I=I.resize((round(I.width*s),round(I.height*s)),Image.LANCZOS)
    x=(I.width-cw)//2;y=0;return I.crop((x,y,x+cw,y+ch))
for p in P:
    if p['shots']:p['th']=len(cells);cells.append(cell(p['shots'][0]))
g['th']=len(cells)
for q in g['gal']:q.append(len(cells));cells.append(cell(q))
cols=8;S=Image.new('RGB',(cw*cols,ch*-(-len(cells)//cols)),'white')
for i,c in enumerate(cells):S.paste(c,(i%cols*cw,i//cols*ch))
S.save(O+'small.webp',quality=80,method=5)
json.dump(dict(sec=SEC,pages=P,cols=cols,rows=-(-len(cells)//cols)),open('site/pages.json','w'),ensure_ascii=False)
def curl(o):
    if isinstance(o,str):
        if re.fullmatch(r'[\w.\-]*',o):return o
        o=re.sub(r'(^|[\s(:])"',r'\1“',o).replace('"','”');return re.sub(r"(?<=\w)'",'’',o)
    if isinstance(o,(list,tuple)):return[curl(v) for v in o]
    if isinstance(o,dict):return{k:curl(v) for k,v in o.items()}
    return o
P=curl(P);SEC=curl(SEC)
D='const BOOK='+json.dumps(dict(sec=SEC,pages=P,cols=cols,rows=-(-len(cells)//cols)),ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')+';\n'
os.remove('site/pages.json');open('site/pages.js','w').write(D)
fs=os.listdir(O);print(len(P),'pages',len(fs),'pictures',sum(os.path.getsize(O+f) for f in fs)//2**20,'MB')
