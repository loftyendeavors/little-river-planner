import sys
from PIL import Image
for f in sys.argv[1:]:
    i=Image.open(f).convert('RGB');n='/home/claude/shared/look/s-'+f.split('/')[-1].rsplit('.',1)[0]+'.jpg'
    i.thumbnail((1300,1900));i.save(n,quality=88);print(n,i.size)
