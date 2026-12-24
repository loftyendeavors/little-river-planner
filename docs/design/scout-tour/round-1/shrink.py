"""python3 shrink.py <captures>: the other drawings' pages, as captured with the six-word bar, made small enough to keep."""
import sys,glob,os
from PIL import Image
os.makedirs('pg',exist_ok=True)
for f in glob.glob(sys.argv[1]+'/*.png'):
    im=Image.open(f).convert('RGB');n=os.path.basename(f)[:-4];w=780 if n[:2]=='p_' else 1900
    if im.width>w:im=im.resize((w,round(im.height*w/im.width)),Image.LANCZOS)
    im.save(f'pg/{n}.webp',quality=82,method=6)
print(sum(os.path.getsize(f) for f in glob.glob('pg/*'))//1024,'KB')
