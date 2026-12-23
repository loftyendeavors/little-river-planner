from PIL import Image,ImageDraw,ImageFont
F=lambda s,w:ImageFont.truetype(f'/tmp/is{w}.ttf',s); INK='#14291f'; SO='#3b4f44'; BG='#e6ede3'; W=1500
def rnd(im,r):
    m=Image.new('L',(im.width*2,im.height*2),0); ImageDraw.Draw(m).rounded_rectangle((0,0,im.width*2-1,im.height*2-1),r*2,fill=255); return m.resize(im.size,Image.LANCZOS)
o=Image.new('RGB',(W,5200),BG); d=ImageDraw.Draw(o)
def put(f,box,x,y,w,r=30):
    i=Image.open(f).convert('RGB').crop(box); h=round(w*i.height/i.width); o.paste(i.resize((w,h),Image.LANCZOS),(x,y),rnd(i.resize((w,h)),r)); return h
def wrap(t,f,w):
    q=[];l=''
    for x in t.split():
        if d.textlength((l+' '+x).strip(),font=f)>w: q.append(l);l=x
        else: l=(l+' '+x).strip()
    return q+[l]
def num(n,x,y,r=25):
    d.ellipse((x-r,y-r,x+r,y+r),fill=INK); d.text((x,y),str(n),font=F(30,600),fill='white',anchor='mm')
L,R,CW=50,775,675
d.text((50,44),'Look B, refined',font=F(60,600),fill=INK)
d.text((L,142),'Before',font=F(34,600),fill=SO); d.text((R,142),'Now',font=F(34,600),fill=INK)
y=196
for i,t in ((0,None),(2,None),(3,None)):
    b=(0,1070,780,1688); h=put(f'/tmp/L1{i}.png',b,L,y,CW); put(f'/tmp/N{i}.png',b,R,y,CW)
    if i==0: k=CW/780; Y=lambda p:y+(p-1070)*k
    if i==0:
        num(1,R+34,Y(1330)); num(2,R+CW*.70,Y(1352)+6); num(3,R+34,Y(1200))
        num(4,R+CW-34,Y(1514))
    if i==3: num(5,R+34,y+(1330-1070)*k)
    y+=h+22
y+=16
for n,t,x in ((1,'One lettering on every bar.','Five words were set in a squeezed cut and three words in the normal one. All bars now use one cut, close to the heading’s own shape.'),
 (2,'Room inside the pill.','It was taller than it was wide on short words. It is now always wider than tall, with even space round the word and a softer shadow.'),
 (3,'Even space down the page.','The question, the answer and the line under it no longer touch. The answer is slightly smaller, so it stops crowding them.'),
 (4,'Bar and Next match.','Same height, same corners, and the pill’s corners follow the bar’s. The bar is slimmer. The area you can press stays large.'),
 (5,'Two clear levels.','On the stem page the word leads and its millimeters sit under it, smaller and lighter.')):
    num(n,L+25,y+22); d.text((L+72,y),t,font=F(34,600),fill=INK); yy=y+46
    for l in wrap(x,F(31,400),W-2*L-72): d.text((L+72,yy),l,font=F(31,400),fill=SO); yy+=41
    y=yy+22
y+=14; d.text((50,y),'The same look on other pages',font=F(44,600),fill=INK); y+=78; w=450
for j,i in enumerate((1,4,5,6,7,8)):
    h=round(w*1610/780); put(f'/tmp/N{i}.png',(0,78,780,1688),50+(j%3)*(w+25),y+(j//3)*(h+25),w,40)
y+=2*h+75
o=o.crop((0,0,W,y)); o.save('Walk - look B refined.png'); print(o.size); o.save('/tmp/v.png')
