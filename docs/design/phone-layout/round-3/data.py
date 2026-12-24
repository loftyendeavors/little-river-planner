"""Round 3's data: round 2's own data (his plan, map and photos) with the chef link's crop photos beside it. Run from this folder: python3 data.py <folder of photos> <out folder>"""
import json,re,sys,base64,io
from PIL import Image
src,out=sys.argv[1:3]
s=open('../round-2/Phone-layout-round-2.html').read()
D,_=json.JSONDecoder().raw_decode(s,s.index('const D=')+8)
def pic(f):
    a=Image.open(f'{src}/{f}.jpg').convert('RGB');m=min(a.size);w,h=a.size
    b=io.BytesIO();a.crop(((w-m)//2,(h-m)//2,(w+m)//2,(h+m)//2)).resize((112,112),Image.LANCZOS).save(b,'WEBP',quality=80);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
for k in 'bean carrot cosmos cucumber eggplant fennel grape kale onion parsley potato radish raspberry blackberry lettuce v_mellowstar v_oranos v_kardinata v_mocha v_sunpeach v_sunorange'.split(): D['ph'][k]=pic(k)
g=lambda r:re.search(r,s,re.S).group(1)
json.dump(D,open(out+'/data.json','w'),ensure_ascii=False)
open(out+'/water.uri','w').write(g(r'WATER="(data:image/webp;base64,[^"]+)"'));open(out+'/font.b64','w').write(g(r'font/woff2;base64,([^)]+)\)'));open(out+'/crest.svg','w').write(g(r'crest:`(.*?)`'))
