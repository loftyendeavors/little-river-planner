"""Cuts the pictures and writes the board with its review book, flat, into the folder named: python3 make.py /home/claude/board. First seg.py. /tmp/bk5/october.png is step-1/october-both-ways.png of the branch new-map-pictures."""
import json,os,re,shutil,sys
from PIL import Image
from spec import *
Image.MAX_IMAGE_PIXELS=None
R=H+'/../';X=json.load(open(H+'/boxes.json'));O=sys.argv[1]+'/';shutil.rmtree(O,ignore_errors=True);os.makedirs(O)
C={};cw,ch=360,216;cells=[];n=0
def pic(s):
    if s[0]=='f':
        i=Image.open(s[1]).convert('RGB');q=s[2]
        return i.crop([round(v*(i.width if k%2==0 else i.height)/1000) for k,v in enumerate((q[0],q[1],q[0]+q[2],q[1]+q[3]))]) if q else i
    x,y,w,h=X[s[1]+'/board'][s[2]];return Image.open(R+'round-6/'+s[1]+'/board.webp').convert('RGB').crop((x,y,x+w,y+h))
P=[p for p in P if not p['shots'] or any(s[0]!='f' or os.path.exists(s[1]) for s in p['shots'])]   # a page whose drawing isn't in yet waits
for p in P:
    L=[]
    for s in p['shots']:
        if s[0]=='f' and not os.path.exists(s[1]):print('MISSING',s[1]);continue
        k=str(s[:3])
        if k not in C:
            i=pic(s);n+=1;f=f'i{n}.webp';j=i if i.width<2200 else i.resize((2200,round(i.height*2200/i.width)),Image.LANCZOS);j.save(O+f,quality=88,method=5);C[k]=(f,j)
        f,j=C[k];L.append([f,j.width,j.height,0,0,j.width,j.height,s[3]])
    p['shots']=L;p['th']=len(cells)
    if L:
        j=Image.open(O+L[0][0]).convert('RGB');s=max(cw/j.width,ch/j.height);j=j.resize((round(j.width*s),round(j.height*s)),Image.LANCZOS);x=(j.width-cw)//2;cells.append(j.crop((x,0,x+cw,ch)))
    else:cells.append(Image.new('RGB',(cw,ch),'#e2eae5'))
cols=8;rows=-(-len(cells)//cols);S=Image.new('RGB',(cw*cols,ch*rows),'white')
for i,c in enumerate(cells):S.paste(c,(i%cols*cw,i//cols*ch))
S.save(O+'small.webp',quality=82,method=5)
def curl(o):
    if isinstance(o,str):return re.sub(r"(?<=\w)'",'’',o)
    if isinstance(o,(list,tuple)):return[curl(v) for v in o]
    if isinstance(o,dict):return{k:curl(v) for k,v in o.items()}
    return o
open(O+'pages.js','w').write('const BOOK='+json.dumps(curl(dict(sec=SEC,pages=P,cols=cols,rows=rows)),ensure_ascii=False,separators=(',',':')).replace('<','\\u003c')+';\n')
open(O+'book.js','w').write(open(H+'/book.js').read().replace("'img/'+","").replace("'press/'+",""));open(O+'book.css','w').write(open(H+'/book.css').read().replace('img/small.webp','small.webp'));[shutil.copy(H+'/'+f,O) for f in('dash.js','dash.css')];shutil.copy(H+'/index.html',O)
shutil.copy(R+'../../fonts/instrument-sans-latin-standard-normal.woff2',O+'sans.woff2');shutil.copy(R+'round-6/stem-wheel/stem-press-it.html',O+'stem.html')
f=os.listdir(O);print(len(P),'pages',n,'pictures',len(f),'files',round(sum(os.path.getsize(O+x) for x in f)/2**20,1),'MB')
