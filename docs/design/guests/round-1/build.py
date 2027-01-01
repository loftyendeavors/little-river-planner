"""build.py <planner repo> <project files> <out.html>: puts the drawing into one file"""
import base64,io,json,sys,pathlib
from PIL import Image
repo,pf,out=map(pathlib.Path,sys.argv[1:4]);here=pathlib.Path(__file__).parent;R=pf/'sign-in-streamlined/round-5/renders'
def u(im,w,q=80):
    im=im.convert('RGB');im.thumbnail((w,9999));b=io.BytesIO();im.save(b,'WEBP',quality=q);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
A=Image.open(pf/'new-farm-setup/laptop.webp');B=Image.open(pf/'new-farm-setup/crops-and-first-plan-laptop.jpg');C=Image.open(pf/'new-farm-setup/phone.webp')
k=A.width/1337;j=B.width/1400;m=C.width/1400
a=lambda *x:A.crop([int(v*k) for v in x]);b=lambda *x:B.crop([int(v*j) for v in x])
P={'s0':u(a(678,367,1322,683),1000),'s1':u(a(678,702,1322,1017),1000),'s2':u(b(709,35,1383,366),1000),'s3':u(b(709,384,1383,715),1000),'s4':u(b(709,768,1383,1098),1000),
   's5':u(Image.open(pf/'today-from-sign-in/laptop.png').crop((0,0,2880,1780)),1000),'garden':u(C.crop([int(v*m) for v in(608,24,795,427)]),700),'card':u(Image.open(R/'wide-dusk.webp'),900)}
t=(here/'page.html').read_text()
for a_,b_ in(('@FONT@',base64.b64encode((repo/'fonts/instrument-sans-latin-standard-normal.woff2').read_bytes()).decode()),('@PICS@',json.dumps(P)),('@QR@',(repo/'js/qr.js').read_text()),('@WIDE@',u(Image.open(R/'wide-dusk.webp'),2200)),('@TALL@',u(Image.open(R/'tall-dusk.webp'),900))):t=t.replace(a_,b_)
out.write_text(t);print(len(t)//1024,'KB')
