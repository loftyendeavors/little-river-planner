"""Puts round 4's data and font, the walk's pictures and the walk itself into page.html. Run from this folder: python3 build.py
The pictures are taken from this round's own page once it stands, or from the finished walk's page: python3 build.py <walk page>.
walk-rules.js and walk-problems.js are the finished walk's own files, byte for byte (round 7, Dec 22 2026, 5:50 pm): its steering rules and its problems are not this round's to change."""
import json,re,sys,os,base64,io,hashlib
from PIL import Image
OUT='Phone-layout-round-5.html'
s=open('../round-4/Phone-layout-round-4.html').read();g=lambda r:re.search(r,s,re.S).group(1);dec=json.JSONDecoder().raw_decode
D,_=dec(s,s.index('const D=')+8);w=open(sys.argv[1] if len(sys.argv)>1 else OUT).read();PICS,_=dec(w,w.index('const PICS=')+11)
for f,h in (('walk-rules.js','eb59633c0454c08e'),('walk-problems.js','4ab5ec8429a4fa07')): assert hashlib.sha256(open(f,'rb').read()).hexdigest()[:16]==h,f+' is not the finished walk\'s'
im=Image.open(io.BytesIO(base64.b64decode(g(r'WATER="data:image/webp;base64,([^"]+)"')))).convert('RGB').crop((52,1316,728,1718));b=io.BytesIO();im.save(b,'WEBP',quality=88)
R={'__CREST__':g(r'crest:`(.*?)`'),'__FONT__':g(r'font/woff2;base64,([^)]+)\)'),'__WMAP__':'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode(),'__DATA__':json.dumps(D,ensure_ascii=False),'__PICS__':json.dumps(PICS),'__WALKCSS__':open('walk.css').read(),'__RULES__':open('walk-rules.js').read(),'__PROBLEMS__':open('walk-problems.js').read(),'__WALK__':open('walk.js').read()}
p=open('page.html').read()
for k,v in R.items(): assert k in p,k;p=p.replace(k,v)
open(OUT,'w').write(p);print(len(p)//1024,'KB')
