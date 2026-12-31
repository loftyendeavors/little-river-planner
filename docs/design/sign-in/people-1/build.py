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
def crop(p,box,w):
    im=Image.open(p).convert('RGB');W,H=im.size;im=im.crop((int(box[0]*W),int(box[1]*H),int(box[2]*W),int(box[3]*H)));im.thumbnail((w,9999));b=io.BytesIO();im.save(b,'WEBP',quality=86);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
src=lambda n:next(q for q in(ren/f'{n}.webp',ren/f'{n}.png') if q.exists())
P['sm-laptop']=crop(src('wide-dawn'),(.0,.0,1,1),420);P['sm-phone']=crop(src('tall-dusk'),(0,.0,1,1),220);P['sm-tablet']=crop(src('tall-night'),(0,.12,1,.75),260)
P['beds']=crop(src('wide-day'),(.02,.42,.42,.98),700);P['farm']=crop(src('wide-day'),(.3,.12,1,.85),700);P['card']=crop(src('wide-dusk'),(.05,.05,1,.95),1300)
P['icon']=pic(repo/'icons/icon-192.png',96)
t=(here/'page.html').read_text().replace('@FIELD@',(here/'../round-5/film.js').read_text()).replace('@FONT@',base64.b64encode((repo/'fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode()).replace('@FILM@',json.dumps(F)).replace('@PICS@',json.dumps(P))
out.write_text(t);print(len(t)//1024,'KB')
