"""Three plants of a kind side by side, 160 px each: python3 bake.py <renders> <pictures>"""
import sys,os,glob
from PIL import Image
src,out=sys.argv[1:3]; kinds=sorted({os.path.basename(f).rsplit('-',1)[0] for f in glob.glob(src+'/*.png')}); size=0
for k in kinds:
    m=Image.new('RGBA',(480,160))
    for i in range(3): m.paste(Image.open(f'{src}/{k}-{i+1}.png').convert('RGBA').resize((160,160),Image.LANCZOS),(i*160,0))
    m.save(f'{out}/bed-{k}.webp',quality=82,alpha_quality=88,method=6); size+=os.path.getsize(f'{out}/bed-{k}.webp')
print(len(kinds),'kinds',size//1024,'KB')
