"""Makes the one-file page from src.html and the pictures kept in this repository. python3 build.py [out.html]"""
import base64,json,os,sys
H=os.path.dirname(os.path.abspath(__file__)); W=os.path.dirname(H); R=os.path.abspath(W+'/../../../..')
b=lambda p,m='image/webp':f'data:{m};base64,'+base64.b64encode(open(p,'rb').read()).decode()
I={n:b(f'{W}/{n}.webp') for n in('look','wilt','room','dusk')}
for f in sorted(os.listdir(W+'/round-9/pics')): I[f[:-5]]=b(f'{W}/round-9/pics/{f}')
I['uleaf']=b(R+'/docs/design/water-and-steering/walk-plant-reading/pictures/u-leaf.webp')
for m in range(6,17):
    for k in 'ws': I[f'{k}{m:02d}']=b(f'{H}/stems/{k}{m:02d}.webp')
for n in('t0','t1','t2','hook','elbow','lying'): I['r_'+n]=b(f'{H}/row/{n}.webp')
h=open(H+'/src.html').read().replace('@@FONT@@',b(R+'/fonts/instrument-sans-latin-standard-normal.woff2','font/woff2')).replace('@@IMG@@',json.dumps(I))
o=sys.argv[1] if len(sys.argv)>1 else 'Walk - round 14.html'; open(o,'w').write(h); print(o,len(h)//1024,'KB',len(I),'pictures')
