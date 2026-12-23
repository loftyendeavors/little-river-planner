"""Makes drawing.html, round 7. Set LRF to a checkout of the planner (css/app.css, the font and the walk's plant pictures)."""
import base64,gzip,json,os,re
from pathlib import Path
H=Path(__file__).resolve().parent;R_=Path(os.environ.get('LRF',H.parents[3]));rd=lambda p:Path(p).read_text()
old=json.loads(gzip.decompress((H/'pages.json.gz').read_bytes()));P={};SC={}
def block(h,start):
    """the element that opens at start, to its own close"""
    t=re.match(r'<(\w+)',h[start:]).group(1);d=0
    for m in re.finditer(rf'<{t}\b|</{t}>',h[start:]):
        d+=1 if m.group(0)[1]!='/' else -1
        if d==0:return h[start:start+m.end()]
for k,v in old.items():
    day,sz,pg=k.split('-');h=v['html']
    if pg=='all':
        i=h.index('<div class="cl-desk"');b=block(h,i);v=dict(v,html=h[:i]+'<div class="cl-desk" id="clDesk"></div>'+h[i+len(b):]);P[f'{day}-{sz}']=v
    if pg=='a' and sz=='d':SC[day]=block(h,re.search(r'<div class="scene[^>]*id="clScene"',h).start())
font=base64.b64encode((R_/'fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode()
SC['may']=block(old['damp-d-b']['html'],re.search(r'<div class="scene[^>]*id="clScene"',old['damp-d-b']['html']).start())
def plant(n):
    """one upright plant from the walk's own picture strip"""
    from io import BytesIO
    from PIL import Image
    f=Image.open(R_/f'pictures/look-{n}.webp').convert('RGBA').crop((2800,0,3360,560));o=BytesIO();f.save(o,'WEBP',quality=80);return 'data:image/webp;base64,'+base64.b64encode(o.getvalue()).decode()
PL={'tomato':plant('full'),'cucumber':plant('cucumber'),'pepper':plant('pepper')}
css=f'@font-face{{font-family:"Instrument Sans";font-weight:400 700;font-stretch:75% 100%;src:url(data:font/woff2;base64,{font})}}\n'+rd(R_/'css/app.css')+rd(H/'r7.css')
js=lambda o:json.dumps(o,separators=(',',':')).replace('</','<\\/')
page='<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body><script>const DATA='+rd(H/'data.json')+',PAGES='+js(P)+',SCENE='+js(SC)+',PLANT='+js(PL)+';'+rd(H/'r7.js')+'</script></body></html>'
out=rd(H/'shell.html').replace('__DATA__',base64.b64encode(gzip.compress(page.encode(),9,mtime=0)).decode());(H/'drawing.html').write_text(out);print(len(out))
