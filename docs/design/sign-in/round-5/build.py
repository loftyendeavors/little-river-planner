"""Puts the drawing together: build.py <planner repo> <folder with the shots> <folder with the renders and maps> <out.html>"""
import base64,io,json,sys,pathlib
from PIL import Image
repo,shots,ren,out=map(pathlib.Path,sys.argv[1:5]);here=pathlib.Path(__file__).parent
def pic(p,w,q=80):
    im=Image.open(p).convert('RGB');im.thumbnail((w,9999));b=io.BytesIO();im.save(b,'WEBP',quality=q);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
P={f'today-{n}':pic(shots/f'today-{n}.png',w) for n,w in(('phone',1170),('laptop',2160))}
F={}
for s,w in(('wide',2560),('tall',1290)):
    for m in 'ab':F[f'{s}-{m}']='data:image/webp;base64,'+base64.b64encode((ren/f'{s}-{m}.webp').read_bytes()).decode()
    for t in('dawn','day','dusk','night'):
        p=next((q for q in(ren/f'{s}-{t}.webp',ren/f'{s}-{t}.png') if q.exists()),ren/'none')
        if p.exists():F[f'{s}-{t}']=pic(p,w,84)
P['icon']=pic(repo/'icons/icon-192.png',96)
t=(here/'page.html').read_text().replace('@FIELD@',(here/'film.js').read_text()).replace('@FONT@',base64.b64encode((repo/'fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode()).replace('@FILM@',json.dumps(F)).replace('@PICS@',json.dumps(P))
out.write_text(t);print(len(t)//1024,'KB')
