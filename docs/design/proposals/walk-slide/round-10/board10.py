from PIL import Image,ImageDraw,ImageFont
F=lambda s,w:ImageFont.truetype(f'/tmp/is{w}.ttf',s); INK='#14291f'; SO='#3b4f44'; BG='#eef3ec'; W=1240
def rnd(im,r):
    m=Image.new('L',(im.width*2,im.height*2),0); ImageDraw.Draw(m).rounded_rectangle((0,0,im.width*2-1,im.height*2-1),r*2,fill=255); return m.resize(im.size,Image.LANCZOS)
o=Image.new('RGB',(W,4600),BG); d=ImageDraw.Draw(o)
def put(f,box,x,y,w,r=26):
    i=Image.open(f).convert('RGB').crop(box); h=round(w*i.height/i.width); i=i.resize((w,h),Image.LANCZOS); o.paste(i,(x,y),rnd(i,r)); return h
def wrap(t,f,w):
    q=[];l=''
    for x in t.split():
        if d.textlength((l+' '+x).strip(),font=f)>w: q.append(l);l=x
        else: l=(l+' '+x).strip()
    return q+[l]
d.text((50,44),'The bar, three ways',font=F(58,600),fill=INK); d.text((50,122),'What you had a few minutes ago:',font=F(30,400),fill=SO); y=172; y+=put('/tmp/qa1.png',(0,1560,1170,2520),50,y,520)-0
yy=196
for t,x in (('What was wrong','A heavy black ring, a muddy color wash, and every line the same weight.'),('Better in all three','No ring. A larger answer with quieter lines around it. The bar, the pill and the key share one shape.')):
    d.text((620,yy),t,font=F(33,600),fill=INK); yy+=48
    for l in wrap(x,F(30,400),560): d.text((620,yy),l,font=F(30,400),fill=SO); yy+=40
    yy+=26
y+=60
T={3:('A. Sage track, colored pill','My pick. The only color is your answer, so it stands out most. It uses the sage grey you gave a 5.'),1:('B. White pill on the scale','Closest to this morning’s drawing, cleaned up. Shows lean to bullish at a glance.'),2:('C. Colored scale under the words','The lightest. But it looks less like something to press.')}
for L in(3,1,2):
    d.rectangle((0,y,W,y+1),fill='#c9d5cb'); d.text((50,y+30),T[L][0],font=F(44,600),fill=INK)
    for j,l in enumerate(wrap(T[L][1],F(30,400),W-100)): d.text((50,y+92+j*40),l,font=F(30,400),fill=SO)
    yy=y+200; h=put(f'/tmp/L{L}0.png',(0,58,780,1688),50,yy,480,40); d.rounded_rectangle((49,yy-1,530,yy+h),40,outline='#b9c7bd',width=2)
    q=yy
    for i in(1,2,5,3): q+=put(f'/tmp/L{L}{i}.png',(0,1060 if i!=3 else 1060,780,1500),580,q,610,22)-86 if False else 0
    ph=[(1,1300),(2,1300),(5,1300),(3,1300)]; q=yy
    for i,a in ph:
        q+=put(f'/tmp/L{L}{i}.png',(0,1080,780,1512),580,q,610-160,22)+7 if False else 0
    q=yy
    for i in(1,2,5,3): hh=put(f'/tmp/L{L}{i}.png',(0,1256,780,1500),580,q,610,24); q+=hh+44
    y=yy+max(h,q-yy)+56
o=o.crop((0,0,W,y)); o.save('Walk - the bar, three ways.png'); print(o.size); o.save('/tmp/v.png')
