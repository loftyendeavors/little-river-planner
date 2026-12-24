import sys,os;os.makedirs("/tmp/look",exist_ok=True)
from PIL import Image
f,n=sys.argv[1],sys.argv[2];cols=int(sys.argv[3]) if len(sys.argv)>3 else 2
im=Image.open(f).convert('RGB');W,H=im.size;print(W,H);w=W//cols;h=1300;k=0
v=im.copy();v.thumbnail((1500,2500));v.save(f'/tmp/look/{n}.jpg',quality=88)
for y in range(0,H,h):
    for x in range(cols):
        im.crop((x*w,y,min(W,(x+1)*w+20),min(H,y+h+20))).save(f'/tmp/look/{n}-{y//h}{"abcd"[x]}.jpg',quality=90);k+=1
print(k)
