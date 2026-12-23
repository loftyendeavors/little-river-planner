from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
P='/home/claude/little-river-planner/fonts/instrument-sans-latin-standard-normal.woff2'
for w in(400,600):
    f=TTFont(P); ax={a.axisTag:a.defaultValue for a in f['fvar'].axes}; ax['wght']=w; f=instantiateVariableFont(f,ax); f.flavor=None; f.save(f'/tmp/is{w}.ttf')
F=lambda s,w=400:ImageFont.truetype(f'/tmp/is{w}.ttf',s)
INK='#14291f';SOFT='#41554a';OR='#d4491a';BG='#eef3ec'
A='/home/claude/slide2/s390844-%d.png';B='/home/claude/slide3/s390844-%d.png'
rows=[
 ('Plant',A%1,B%1,[((.93,.30),'The plant stands in a greenhouse aisle, not on blank white.'),((.70,.70),'The white slab is gone. The photo fades into the words.'),((.97,.835),'The bar’s color is the scale: straw is lean, deep green is bullish. The handle is plain white.'),((.965,.085),'Back and Close are round buttons at the top. One large key at the bottom.')]),
 ('Signs',A%4,B%4,[((.05,.835),'A sign you pressed lifts out white with a green tick.'),((.90,.30),'Still weak: this photo is small and looks soft. To be remade.')]),
 ('Stem','/home/claude/slide2/m1.png','/home/claude/slide3/m1.png',[((.66,.36),'A close-up of a stem, with no arrows or marks on it.'),((.70,.70),'The size leads, then its word. Before, they shared one line.'),((.05,.935),'The microphone sits beside the key. It pulses while it listens.')]),
 ('Midday',A%10,B%10,[((.95,.52),'7 pm is a round picture in evening light.'),((.05,.565),'The large photo is marked 1 pm, with a sun.'),((.97,.835),'Green to clay: firm to limp.')]),
 ('Amount',A%12,B%12,[((.80,.52),'The dots are centered and larger where it has spread.'),((.74,.70),'Same large answer, same bar as every other page.')]),
]
W=1240;pw=470;ph=round(pw*844/390);M=60;gap=56;d0=ImageDraw.Draw(Image.new('RGB',(9,9)))
def wrap(t,f,w):
    o=[];l=''
    for x in t.split():
        if d0.textlength((l+' '+x).strip(),font=f)>w: o.append(l);l=x
        else: l=(l+' '+x).strip()
    return o+[l]
def rnd(im,r):
    m=Image.new('L',(im.width*2,im.height*2),0); ImageDraw.Draw(m).rounded_rectangle((0,0,im.width*2-1,im.height*2-1),r*2,fill=255); return m.resize(im.size,Image.LANCZOS)
def dot(d,x,y,n,r=23):
    d.ellipse((x-r-4,y-r-4,x+r+4,y+r+4),fill='#fff'); d.ellipse((x-r,y-r,x+r,y+r),fill=OR); d.text((x,y),str(n),font=F(27,600),fill='#fff',anchor='mm')
small=round(pw*.62);sh=round(small*844/390)
def page(row,k):
    name,a,b,ch=row; fx=F(29); lines=[wrap(t,fx,W-2*M-70) for _,t in ch]; H=130+ph+50+sum(len(l)*38+22 for l in lines)+30
    c=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(c); d.text((M,48),f'{k}. {name}',font=F(46,600),fill=INK)
    xa=M+40;xb=W-M-pw-40;y=130
    d.text((xa+small/2,y+22),'Before',font=F(27,600),fill=SOFT,anchor='mm'); ia=Image.open(a).convert('RGB').resize((small,sh),Image.LANCZOS); c.paste(ia,(xa,y+48),rnd(ia,30))
    d.line((xa+small+34,y+48+sh/2,xb-34,y+48+sh/2),fill=SOFT,width=4); e=xb-34; d.line((e-16,y+48+sh/2-14,e,y+48+sh/2,e-16,y+48+sh/2+14),fill=SOFT,width=4)
    ib=Image.open(b).convert('RGB').resize((pw,ph),Image.LANCZOS); c.paste(ib,(xb,y),rnd(ib,44)); d.rounded_rectangle((xb-1,y-1,xb+pw,y+ph),44,outline='#c5d1c9',width=2)
    # markers sit on the edge nearest the thing they point at
    ty=y+ph+50
    for n,(((fx_,fy),t),ls) in enumerate(zip(ch,lines),1):
        px,py=xb+pw*fx_,y+ph*fy; right=fx_>=.5; mx=xb+pw+44 if right else xb-44
        d.line((mx,py,px,py),fill=OR,width=3); d.ellipse((px-6,py-6,px+6,py+6),fill=OR); dot(d,mx,py,n)
        dot(d,M+24,ty+17,n)
        for l in ls: d.text((M+70,ty),l,font=fx,fill=INK); ty+=38
        ty+=22
    return c
ps=[page(r,i+1) for i,r in enumerate(rows)]
head=Image.new('RGB',(W,190),BG); d=ImageDraw.Draw(head); d.text((M,56),'The walk: what changed',font=F(60,600),fill=INK); d.text((M,132),'Second drawing to third. Orange numbers mark each change.',font=F(30),fill=SOFT)
H=head.height+sum(p.height for p in ps); o=Image.new('RGB',(W,H),BG); o.paste(head,(0,0)); y=head.height
for p in ps: o.paste(p,(0,y)); ImageDraw.Draw(o).line((M,y,W-M,y),fill='#c9d5cb',width=2); y+=p.height
o.save('Walk - what changed.png'); print(o.size); o.resize((W//2,H//2)).save('mk.png')
