"""python3 photos.py: cuts each variety's photo tight on the crop, evens the light a little, writes photos.js. The photos are the seed companies': for his own farm's drawings only, his own replace them."""
import base64,io,json,os
from PIL import Image,ImageOps
os.chdir(os.path.dirname(os.path.abspath(__file__)));D='../../../'
# middle across, middle down, size, as parts of the photo
CUT=dict(gatsbi=(.67,.53,.46),snap=(.5,.44,.72),quirk=(.42,.42,.52),dragon=(.55,.50,.58),tropea=(.66,.29,.50),shallot=(.46,.53,.74),aji=(.46,.52,.56),sunrise=(.48,.47,.60),honeysnax=(.50,.42,.56),goldstar=(.47,.38,.54),evening=(.66,.42,.46),contessa=(.72,.36,.46),mocha=(.51,.32,.42),darkstar=(.52,.49,.46),adirondack=(.56,.52,.66),donato=(.43,.47,.40),french=(.5,.5,.6),blushella=(.5,.5,.6),purpleheart=(.5,.5,.6),knbravo=(.5,.5,.6),nabai=(.5,.45,.7),amarosa=(.5,.5,.7),banana=(.5,.5,.7),pinto=(.5,.5,.7),deco=(.5,.5,.6),amai=(.5,.5,.6),mellow=(.5,.5,.6),caraflex=(.5,.5,.7),rose=(.5,.5,.7),sparky=(.5,.5,.6),sunorange=(.5,.5,.6),grapeburst=(.5,.5,.6),eggplant=(.5,.5,.7),chameleon=(.5,.5,.7),fennel=(.5,.5,.7))
out={}
for k,(cx,cy,s) in CUT.items():
    f=next((p for p in(D+f'library/rating-board-3/pictures/{k}.webp',D+f'all-together/kit/ph/{k}.webp') if os.path.exists(p)),None)
    if not f: print('none',k);continue
    i=Image.open(f).convert('RGB');w=min(i.size);z=s*w;x=min(max(cx*i.width-z/2,0),i.width-z);y=min(max(cy*i.height-z/2,0),i.height-z)
    i=i.crop((round(x),round(y),round(x+z),round(y+z))).resize((168,168),Image.LANCZOS)
    m=__import__('PIL.ImageStat').ImageStat.Stat(ImageOps.grayscale(i)).mean[0]/255;import math;g=max(.72,min(1.15,math.log(.50)/math.log(m)));i=i.point([round(255*(v/255)**g) for v in range(256)]*3)
    b=io.BytesIO();i.save(b,'WEBP',quality=88);out[k]='data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
open('photos.js','w').write('const PHOTO='+json.dumps(out)+';\n');print(len(out),os.path.getsize('photos.js')//1024,'KB')
