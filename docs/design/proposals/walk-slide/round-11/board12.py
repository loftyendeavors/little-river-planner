from PIL import Image,ImageDraw,ImageFont
F=lambda s,w:ImageFont.truetype(f'/tmp/is{w}.ttf',s); INK='#14291f'; SO='#3b4f44'; BG='#dde6da'; PW=680; X=(50,770); W=1500; PH=round(PW*1612/780)
def rnd(sz,r):
    m=Image.new('L',(sz[0]*2,sz[1]*2),0); ImageDraw.Draw(m).rounded_rectangle((0,0,sz[0]*2-1,sz[1]*2-1),r*2,fill=255); return m.resize(sz,Image.LANCZOS)
M=rnd((PW,PH),54)
def new(t,h):
    o=Image.new('RGB',(W,h),BG); d=ImageDraw.Draw(o); d.text((50,40),t,font=F(58,600),fill=INK); return o,d
def ph(o,f,x,y): o.paste(Image.open(f).convert('RGB').crop((0,76,780,1688)).resize((PW,PH),Image.LANCZOS),(x,y),M)
def wrap(d,t,f,w):
    q=[];l=''
    for x in t.split():
        if d.textlength((l+' '+x).strip(),font=f)>w: q.append(l);l=x
        else: l=(l+' '+x).strip()
    return q+[l]
# 1: before and now
o,d=new('1 of 3: before and now',7000); y=140
for k,t in (('full',('Font: the five words are no longer squeezed.','Pill: wider than it is tall, with room around the word.')),('mid',('Spacing: Flagged no longer crowds the line under it.','Font: the same lettering as the five-word bar.')),('stem',('Bar and Next: the same height and corners.','The word leads. Its millimeters are smaller and lighter.'))):
    for x,p,l in ((X[0],'B','Before'),(X[1],'Q','Now')): d.text((x+PW//2,y+22),l,font=F(38,600),fill=INK if p=='Q' else SO,anchor='mm'); ph(o,f'/tmp/{p}_{k}.png',x,y+58)
    y+=58+PH+26
    for l in t: d.text((W//2,y+18),l,font=F(35,600),fill=INK,anchor='mm'); y+=48
    y+=44
o=o.crop((0,0,W,y)); o.save('Walk 1 of 3 - before and now.png'); print(o.size)
G=((2,'House A','Walk 2 of 3 - House A pages.png',('full','signs','stem','cherry','mid','soil','open','fresh','pest','much')),(3,'the rest of A, and House B','Walk 3 of 3 - jobs and House B.png',('where','done','worked','move','week','cuke','pepper','leak','leakat','moveB')))
for n,t,f,ks in G:
    o,d=new(f'{n} of 3: {t}',8000); y=140
    for i in range(0,len(ks),2):
        for j,k in enumerate(ks[i:i+2]): ph(o,f'/tmp/Q_{k}.png',X[j],y)
        y+=PH+44
    o=o.crop((0,0,W,y)); o.save(f); print(o.size)
