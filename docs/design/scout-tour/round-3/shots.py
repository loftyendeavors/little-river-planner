"""python3 shots.py: cuts pic/<line>.webp, the small picture of what is lit, from the pictures of rounds 1 and 2 and from the kept boards, with round 2's full color light round it."""
from PIL import Image,ImageDraw,ImageFilter
import os,functools
D='..';A='../../all-together/pictures';OW,OH=480,336
# source: file, width of the units used for its rectangles
S={n:(f'{D}/round-1/pg/{n}.webp',w) for n,w in dict(today=1707,farm=1707,bed=1707,season=1480,fore=1480,succ=1707,orders=1707,nursery=1707,house=1707,crops=1480,seed=1707,yours=1300,p_house=390,p_send=390,p_nurs=390,p_mon=390,p_order=390).items()}
S.update({f'lap{i}':(f'{D}/round-2/fr/lap{i}.webp',1707) for i in range(1,11)});S.update({f'ph{i}':(f'{D}/round-2/fr/ph{i}.webp',390) for i in range(1,6)})
S.update(put=(A+'/putoff-r3.webp',1500),wid=(A+'/widgets-2-today.webp',1300),gro=(A+'/growing-1-overview.webp',1500),one=(A+'/growing-2-one-house.webp',1500),nur=(A+'/nursery-1-nursery.webp',1500),chef=(A+'/chef-3-farm-orders.webp',1500),w2=(A+'/walk-2-before-now-and-movement.webp',1300),w3=(A+'/walk-3-pages-not-seen-before.webp',1500),ph6=(A+'/phone-2-houses-harvest-more.webp',1500),she=(A+'/shell-3-everything-else.webp',1500),gar=(A+'/setup-2-garden.webp',1300),pes=(A+'/pests-1-page.webp',1500),f8=('../../farm-drawing/round-1/film/none',640),fc=(A+'/3-Forecast-press-an-empty-stretch.webp',1500))
# line: source, the lit rectangle, how much wider than it the picture is (or a width in units), shift, no ring
L={
'start.quiet':('ph1',(82,551,52,62),250),
'work.tick':('today',(40,437.5,26,26),330,(100,0)),'work.undo':('put',(667,701,50,28),300,(-100,0)),'work.putoff':('put',(46,808,94,39),330,(60,0)),'work.ahead':('today',(739.3,130,228.4,97),420),
'houses.open':('wid',(264,666,76,22),250,(0,72)),'houses.doors':('gro',(75,1004,105,33),330,(90,-30)),'houses.water':('gro',(289,1106,87,30),330,(-90,10)),
'walk.go':('w3',(77,801,627,102),720,(0,-170)),'walk.leaf':('w2',(966,1660,288,250),700,(-30,40)),'walk.jobs':('w3',(960,1428,310,46),720,(0,-60)),
'trays.go':('wid',(218,666,42,22),250,(20,72)),'trays.open':('nur',(50,1274,838,31),420,(-290,10)),'trays.row':('nur',(993,1114,97,14),330,(-60,0)),'trays.sown':('nur',(1053,1229,138,28),330,(-60,-40)),'trays.rest':('nur',(1080,1199,114,17),260,(-60,-60)),'trays.seed':('nur',(908,1455,283,28),330,(0,-60)),
'chef.go':('orders',(482,18,96,36),360),'chef.open':('orders',(27,180,402,66),440,(0,20)),'chef.short':('orders',(1004,320,92,50),420,(-60,0)),'chef.yes':('orders',(582.2,530,672.8,56),480,(-20,-90)),'chef.sheet':('orders',(1299,649,368,38),440,(0,-90)),'chef.weigh':('chef',(806,2093,147,38),330,(-60,10)),'chef.bill':('chef',(1316,2073,126,18),330,(-70,-10)),'chef.send':('chef',(1364,2211,70,23),300,(-100,-50)),
'pick.go':('today',(1202,76,158,42),420,(60,20)),'pick.type':('ph6',(638,2478,70,46),330,(-120,10)),'pick.behind':('fore',(743.6,207.8,64.7,32),330),'pick.loose':('wid',(750,666,68,22),250,(0,72)),
'beans.go':('wid',(344,666,46,22),250,(0,72)),'beans.none':('lap3',(786,674,436,30),520,(0,-70)),'beans.gap':('lap3',(920,674,136,30),420,(0,-60)),'beans.plan':('fc',(672,1644,170,38),420,(100,-60)),'beans.full':('lap9',None,520,(1005,618)),'beans.due':('today',(30,385,190,36),420,(90,60)),
'end.ask':('wid',(938,666,64,22),250,(-20,72)),
'key.start':('p_mon',(298,204,72,40),390,(-100,30)),'key.late':('put',(340,1335,115,27),290,(0,-40)),'key.chain':('put',(939,801,142,28),330,(-60,-30)),
'key.benches':('nur',(440,732,47,20),250,(0,70)),'key.live':('nur',(498,732,52,20),250,(0,70)),'key.supplies':('nur',(560,732,48,20),250,(0,70)),'key.short':('seed',(641,232,336,36),460,(60,30)),'key.count':('seed',(1573.4,76,109.6,40),330),
'key.bars':('season',(762.3,414.8,116.9,20),420),'key.house':('house',(400,74,309,55),440),'key.star':('house',(50,560,200,44),440,(60,-20)),'key.dry':('house',(884,300,372,112),480),'key.tank':('one',(322,4015,66,32),360,(-70,0)),'key.gear':('house',(1449,74,233,55),420),'key.worst':('pes',(74,1067,462,36),480,(0,30)),'key.spray':('house',(1432,757,102,34),330,(-60,-76)),
'key.crop':('fore',(44,400.8,194,21),330),'key.share':('chef',(58,2035,406,30),450,(0,60)),'key.kitchen':('chef',(910,2608,86,26),330,(-120,50)),
'key.days':('crops',(607,312,430,50),480),'key.price':('crops',(1252.9,217.8,125.1,40),420,(-60,0)),'key.find':('wid',(704,666,38,22),250,(0,72)),'key.versions':('yours',(32,198,332,50),400),'key.parts':('yours',(778,320,476,46),500),'key.save':('yours',(1099,540,157,38),420,(-60,-40)),'key.change':('bed',(753,656,320,40),420,(0,-20)),
'hot.a':('p_house',(14,215,362,148),400,(0,0)),'hot.b':('one',(425,3154,306,66),420,(-10,-40)),'hot.c':('ph6',(798,1702,272,46),290,(-4,-30)),'hot.d':('p_send',(174,684,190,56),390,(-60,-20)),'hot.e':('she',(1104,1499,88,22),330,(-110,0)),
'garden.a':('gar',(56,2186,100,24),330,(100,50)),'garden.b':('gar',(976,316,268,38),300,(-20,40)),'garden.c':('f8',(76,132,152,160),330,(20,0)),'garden.d':('gar',(1040,761,204,32),260,(-44,-60))}
@functools.lru_cache(4)
def src(p):
    if p.endswith('film/none'): return still(8)
    im=Image.open(p).convert('RGB')
    if 'nursery-1' in p or 'growing-2' in p: im=undash(im)
    return im
def undot(c):
    # a board's blue numbered dot is a note on the drawing, not part of the page: filled from what stands round it
    import numpy as np
    from scipy import ndimage as nd
    a=np.asarray(c).astype(float);m=(abs(a[...,0]-29)<34)&(abs(a[...,1]-95)<34)&(abs(a[...,2]-208)<34)
    lab,n=nd.label(nd.binary_closing(m,iterations=2));keep=np.zeros(m.shape,bool)
    for i,sl in enumerate(nd.find_objects(lab),1):
        h,w=sl[0].stop-sl[0].start,sl[1].stop-sl[1].start
        if max(h,w)>=14 and max(h,w)<60: yy,xx=np.ogrid[:m.shape[0],:m.shape[1]];R=max(h,w)/2+7;keep|=(yy-(sl[0].start+sl[0].stop)/2)**2+(xx-(sl[1].start+sl[1].stop)/2)**2<=R*R
    if not keep.any(): return c
    # each row of the hole takes the pixel just left or right of it, whichever is nearer
    ix=nd.distance_transform_edt(keep,sampling=(9,1),return_distances=False,return_indices=True)
    return Image.fromarray(a[ix[0],ix[1]].astype('uint8'))
def still(sec):
    # a still of the garden film he praised
    import subprocess,io
    return Image.open(io.BytesIO(subprocess.check_output(['ffmpeg','-v','error','-ss',str(sec),'-i','../../farm-drawing/round-1/setup-5-making-a-garden.mp4','-frames:v','1','-f','image2pipe','-c:v','png','-']))).convert('RGB')
def undash(im):
    # the board's own blue dashed line is not on the page: each of its rows takes the pixels above it
    import numpy as np
    a=np.asarray(im).copy().astype(int);blue=(a[...,2]>150)&(a[...,2]-a[...,0]>60)&(a[...,0]<150)&(a[...,1]<150)
    for y in [y for y in range(8,a.shape[0]) if blue[y].mean()>.25]:
        a[y]=np.where(blue[y][:,None],a[y-7],a[y])
    return Image.fromarray(a.astype('uint8'))
def cut(k,v):
    f,r,w=v[:3];sh=v[3] if len(v)>3 else (0,0);p,u=S[f];im=src(p);z=im.size[0]/u;H=im.size[1]/z
    if r is None: cx,cy=sh
    else: cx,cy=r[0]+r[2]/2+sh[0],r[1]+r[3]/2+sh[1]
    w=min(w,u);h=w*OH/OW;x=min(u-w,max(0,cx-w/2));y=min(H-h,max(0,cy-h/2))
    c=im.crop((round(x*z),round(y*z),round((x+w)*z),round((y+h)*z))).resize((OW,OH),Image.LANCZOS)
    c=undot(c)
    if r:
        q=OW/w;g=3*2;b=[(r[0]-x)*q-g,(r[1]-y)*q-g,(r[0]+r[2]-x)*q+g,(r[1]+r[3]-y)*q+g];R=min(20,(b[3]-b[1])/2)
        m=Image.new('L',(OW,OH),0);ImageDraw.Draw(m).rounded_rectangle([b[0]-4,b[1]-4,b[2]+4,b[3]+4],R+4,fill=150);m=m.filter(ImageFilter.GaussianBlur(9))
        hole=Image.new('L',(OW,OH),255);ImageDraw.Draw(hole).rounded_rectangle(b,R,fill=0)
        from PIL import ImageChops
        c.paste((31,107,65),mask=ImageChops.multiply(m,hole));d=ImageDraw.Draw(c);d.rounded_rectangle([b[0]-3,b[1]-3,b[2]+3,b[3]+3],R+3,outline=(255,255,255),width=9);d.rounded_rectangle(b,R,outline=(31,107,65),width=5)
    c.save(f'pic/{k}.webp',quality=82,method=6);return c
if __name__=='__main__':
    os.chdir(os.path.dirname(os.path.abspath(__file__)));os.makedirs('pic',exist_ok=True);C=[(k,cut(k,v)) for k,v in L.items()]
    n=7;sheet=Image.new('RGB',(n*250,(len(C)+n-1)//n*196),'white');d=ImageDraw.Draw(sheet)
    for i,(k,c) in enumerate(C): sheet.paste(c.resize((240,168)),(i%n*250,i//n*196+22));d.text((i%n*250,i//n*196+6),k,fill='black')
    sheet.save('/tmp/look/shots.png');print(len(C),sheet.size)
