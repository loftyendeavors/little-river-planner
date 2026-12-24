"""Cuts the boards into pictures and writes the book, flat, into the folder named: python3 make.py /tmp/book2"""
import json,os,re,shutil,sys
from PIL import Image
from spec import *
Image.MAX_IMAGE_PIXELS=None
H=os.path.dirname(os.path.abspath(__file__));R=H+'/../../';F=json.load(open(H+'/boards.json'));X=json.load(open(H+'/boxes.json'))
O=sys.argv[1]+'/';shutil.rmtree(O,ignore_errors=True);os.makedirs(O)
def box(b,i,I):
    if isinstance(i,tuple):x,y,w,h=[v*I.width/1000 for v in i]
    else:
        B=[X[b][j] for j in (i if isinstance(i,list) else [i])];x=min(q[0] for q in B);y=min(q[1] for q in B);w=max(q[0]+q[2] for q in B)-x;h=max(q[1]+q[3] for q in B)-y
    p=6;return max(0,int(x-p)),max(0,int(y-p)),min(I.width,int(x+w+p)),min(I.height,int(y+h+p))
cw,ch=360,216;cells=[];n=0
for p in P:
    b=p['b'];I=Image.open(R+F[b]).convert('RGB');S=[(box(b,i,I),c) for i,c in p['shots']];G=[];done={}
    for q,c in sorted(S,key=lambda e:(e[0][1],e[0][0])):
        por=(q[3]-q[1])>(q[2]-q[0])*1.2
        for g in G:
            if abs(g[1][0][1]-q[1])<60 and .8<(q[3]-q[1])/(g[1][0][3]-g[1][0][1])<1.25:g[1].append(q);break
        else:G.append((por,[q]))
    for por,L in G:
        n+=1;x0=min(q[0] for q in L);y0=min(q[1] for q in L);x1=max(q[2] for q in L);y1=max(q[3] for q in L)
        A=I.crop((x0,y0,x1,y1));f=f'i{n}.webp';A.save(O+f,quality=86,method=5)
        for q in L:done[q]=[f,A.width,A.height,q[0]-x0,q[1]-y0,q[2]-q[0],q[3]-q[1]]
    p['shots']=[done[q]+[c] for q,c in S]
    q=S[0][0];C=I.crop(q);s=max(cw/C.width,ch/C.height);C=C.resize((round(C.width*s),round(C.height*s)),Image.LANCZOS);x=(C.width-cw)//2;p['th']=len(cells);cells.append(C.crop((x,0,x+cw,ch)))
cols=8;rows=-(-len(cells)//cols);S=Image.new('RGB',(cw*cols,ch*rows),'white')
for i,c in enumerate(cells):S.paste(c,(i%cols*cw,i//cols*ch))
S.save(O+'small.webp',quality=82,method=5)
def curl(o):
    if isinstance(o,str):return re.sub(r"(?<=\w)'",'’',o)
    if isinstance(o,(list,tuple)):return[curl(v) for v in o]
    if isinstance(o,dict):return{k:curl(v) for k,v in o.items() if k!='b'}
    return o
open(O+'pages.js','w').write('const BOOK='+json.dumps(curl(dict(sec=SEC,pages=P,cols=cols,rows=rows)),ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')+';\n')
j=open(H+'/book.js').read().replace("'img/'+","").replace("'press/'+","");open(O+'book.js','w').write(j)
open(O+'book.css','w').write(open(H+'/book.css').read().replace('img/small.webp','small.webp'));shutil.copy(H+'/index.html',O)
for a,b in {R+'../../fonts/instrument-sans-latin-standard-normal.woff2':'sans.woff2',R+'proposals/walk-slide/round-15/walk-r15-press-it.html':'walk.html',R+'proposals/walk-slide/round-15/walk-r15-movement.mp4':'film-walk.mp4',R+'scout-tour/round-4/tour-marker.mp4':'film-tour.mp4',R+'successions/round-13/successions-press-it.html':'successions.html'}.items():shutil.copy(a,O+b)
f=os.listdir(O);print(n,'pictures',len(f),'files',sum(os.path.getsize(O+x) for x in f)/2**20,'MB')
