import base64,os,sys,io
from PIL import Image
P='/home/claude/loftyendeavors/little-river-planner/docs/design/water-and-steering/pictures/';R='/home/claude/pr/r2/';D='/home/claude/pr/draw/';B='/home/claude/b3d/'
def b64(b,t): return f'data:{t};base64,'+base64.b64encode(b).decode()
def enc(im,q,F=None):
    o=io.BytesIO(); im.save(o,'WEBP',quality=q,method=4,alpha_quality=85); return o.getvalue()
out={}
S=560
for k,h in (('full','c4bb08e2422c2cd44e057ce8638caf7f'),('cherry','90f060626871529503b50d4d618bbcb6')):
    im=Image.open(P+h+'.webp').convert('RGBA'); n=Image.new('RGBA',(S*13,S))
    for i in range(13): n.paste(im.crop((i*600,0,i*600+600,600)).resize((S,S),Image.LANCZOS),(i*S,0))
    out[k]=enc(n,80)
for k,d in (('cuke',B+'out3/'),('pepper',B+'out5/')):
    n=Image.new('RGBA',(S*13,S)); miss=[]
    have=[i for i in range(13) if os.path.exists(f'{d}{k}_{i}.png')]
    for i in range(13):
        j=min(have,key=lambda x:abs(x-i)); 
        if j!=i: miss.append(i)
        n.paste(Image.open(f'{d}{k}_{j}.png').convert('RGBA').resize((S,S),Image.LANCZOS),(i*S,0))
    if miss: print(k,'missing',miss)
    out[k]=enc(n,80)
st=Image.open(B+'out/stem.png').convert('RGBA'); out['stem']=enc(st.resize((1040,780),Image.LANCZOS),84)
for mm in range(6,16): out[f'sc{mm}']=enc(Image.open(f'{B}out/sc_{mm:02d}.png').convert('RGBA').resize((720,540),Image.LANCZOS),82)
for k,f in (('ball','sg-ball'),('flower','sg-flower'),('pale','sg-pale'),('shoot','sg-shoot'),('small','sg-small')): out[k]=open(R+f+'.webp','rb').read()
import glob
for f in glob.glob('/home/claude/pr/prob/r23-*.webp'):
    n=os.path.basename(f)[:-5]; im=Image.open(f).convert('RGB'); im.thumbnail((360,360)); out[n]=enc(im,80)
for f in glob.glob('/home/claude/pr/fig/out/*.webp'):
    n=os.path.basename(f)[:-5]; im=Image.open(f).convert('RGB'); im.thumbnail((480,480)); out[n]=enc(im,82)
print({k:len(v)//1024 for k,v in out.items()}, sum(map(len,out.values()))//1024,'KB')
import json
s=open(D+'src.html').read().replace('@@HEAR@@',open(D+'hear.js').read()).replace('@@FONT@@',b64(open(R+'instrument-sans.woff2','rb').read(),'font/woff2')).replace('@@IMG@@',json.dumps({k:b64(v,'image/webp') for k,v in out.items()}))
open(D+'walk.html','w').write(s); print(len(s)//1024,'KB html')
