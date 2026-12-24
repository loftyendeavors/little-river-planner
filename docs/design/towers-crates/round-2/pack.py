"""Packs the rendered crate and plants, and the flower photos cropped to the bloom, into crate2.js. Renders come from crate3d.py in /tmp/tc/r."""
import base64,io,json
from PIL import Image,ImageFilter,ImageEnhance
R='/tmp/tc/r/';P='../../all-together/kit/ph/'
def uri(i,q=88):
    b=io.BytesIO();i.save(b,'WEBP',quality=q,method=6);return 'data:image/webp;base64,'+base64.b64encode(b.getvalue()).decode()
O={'crate':uri(Image.open(R+'crate.png').convert('RGBA'),84)}
for k in('stock','snap','lisi'):
    O[k]=[];O[k+'S']=[]
    for n in range(1,5):
        im=Image.open(R+f'{k}-{n}.png').convert('RGBA');O[k].append(uri(im.resize((320,320),Image.LANCZOS),86))
        a=im.getchannel('A').resize((100,100)).filter(ImageFilter.GaussianBlur(2.2));s=Image.new('RGBA',(100,100),(10,8,5,0));s.putalpha(a);O[k+'S'].append(uri(s,60))
# x, y, side of the bloom in a 124 px photo
CROP={'stoxpink':(14,6,96),'stoxsilver':(14,2,84),'frappe':(20,22,80),'madame':(14,10,92),'cannes':(8,8,108),'potomac':(6,6,112),'stoxrose':(8,2,96)}
O['ph']={}
for k,(x,y,s) in CROP.items():O['ph'][k]=uri(Image.open(P+k+'.webp').convert('RGB').crop((x,y,x+s,y+s)).resize((264,264),Image.LANCZOS).filter(ImageFilter.UnsharpMask(1.6,60,2)),88)
open('crate2.js','w').write('window.C2='+json.dumps(O)+';');print(len(json.dumps(O))//1024,'KB')
