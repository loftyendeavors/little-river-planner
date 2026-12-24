import sys
from PIL import Image
ks=sys.argv[2].split(',');n=int(sys.argv[3]) if len(sys.argv)>3 else 3;w=int(1500/n)
h=int(w*.8);W=Image.new('RGB',(n*w,((len(ks)+n-1)//n)*h),'white')
for i,k in enumerate(ks):
    im=Image.open(f'out/{k}.png').convert('RGB').resize((w-8,h-8),Image.LANCZOS);W.paste(im,((i%n)*w+4,(i//n)*h+4))
W.save(sys.argv[1],quality=88)
