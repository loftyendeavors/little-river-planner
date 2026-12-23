"""One tall board: before and now side by side, every change numbered, one plain line each. The choice stands at the end."""
from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
P='/home/claude/slide/fonts/instrument-sans-latin-standard-normal.woff2'
for w in(400,600):
    f=TTFont(P); f=instantiateVariableFont(f,{'wght':w,'wdth':100}); f.flavor=None; f.save(f'/tmp/is{w}.ttf')
F=lambda s,w=400:ImageFont.truetype(f'/tmp/is{w}.ttf',s)
INK='#14291f';SOFT='#3b4f44';OR='#c63f12';BG='#eef3ec'; S='../shots/'; N=lambda k:S+f'n390844-{k}.png'
W=1240;M=56; d0=ImageDraw.Draw(Image.new('RGB',(9,9))); num=[0]
def wrap(t,f,w):
    o=[];l=''
    for x in t.split():
        if d0.textlength((l+' '+x).strip(),font=f)>w: o.append(l);l=x
        else: l=(l+' '+x).strip()
    return o+[l]
def rnd(im,r):
    m=Image.new('L',(im.width*2,im.height*2),0); ImageDraw.Draw(m).rounded_rectangle((0,0,im.width*2-1,im.height*2-1),r*2,fill=255); return m.resize(im.size,Image.LANCZOS)
def dot(d,x,y,n,r=23): d.ellipse((x-r-4,y-r-4,x+r+4,y+r+4),fill='#fff'); d.ellipse((x-r,y-r,x+r,y+r),fill=OR); d.text((x,y),str(n),font=F(26,600),fill='#fff',anchor='mm')
def phone(c,f,x,y,w,wash=0):
    i=Image.open(f).convert('RGB'); i=i.crop((0,52 if '/n390' in f or '/o-' in f else 0,780,1688))     # the try-out row is not part of the page
    if wash: i=Image.blend(i,Image.new('RGB',i.size,'#fff'),wash)
    h=round(w*i.height/i.width); i=i.resize((w,h),Image.LANCZOS); c.paste(i,(x,y),rnd(i,round(w*.09))); ImageDraw.Draw(c).rounded_rectangle((x-1,y-1,x+w,y+h),round(w*.09),outline='#b9c7bd',width=2); return h
def notes(d,y,ch,ns):
    f=F(30)
    for n,(_,t) in zip(ns,ch):
        dot(d,M+24,y+18,n)
        for l in wrap(t,f,W-2*M-74): d.text((M+72,y),l,font=f,fill=INK); y+=39
        y+=17
    return y
def row(name,a,b,ch,wash=0,la='Before',lb='Now'):
    """one page, large"""
    pw=476; ph=round(pw*1688/780); c=Image.new('RGB',(W,2600),BG); d=ImageDraw.Draw(c); d.text((M,44),name,font=F(46,600),fill=INK); y=168; xa=M+34; xb=W-M-pw-34
    d.text((xa+pw/2,y-26),la,font=F(28,600),fill=SOFT,anchor='mm'); d.text((xb+pw/2,y-26),lb,font=F(28,600),fill=INK,anchor='mm'); phone(c,a,xa,y,pw,wash); h=phone(c,b,xb,y,pw,wash); ns=[]
    for (fx,fy),t in ch:
        num[0]+=1; ns.append(num[0]); px,py=xb+pw*fx,y+h*fy; r=fx>=.5; mx=xb+pw+34 if r else xb-40; d.line((mx,py,px,py),fill=OR,width=3); d.ellipse((px-6,py-6,px+6,py+6),fill=OR); dot(d,mx,py,ns[-1])
    y=notes(d,y+max(h,ph if '/r7' in a else h)+40,ch,ns); return c.crop((0,0,W,y+26))
def pairs(name,A,B):
    """two pages a row: (title, before, now, [changes])"""
    pw=268; c=Image.new('RGB',(W,2400),BG); d=ImageDraw.Draw(c); y=70; ns=[]; ch=[]; hh=0
    if name: d.text((M,44),name,font=F(46,600),fill=INK); y=140
    for k,(t,a,b,cs) in enumerate((A,B)):
        x0=M+k*(W-2*M+16)//2; d.text((x0,y-22),t,font=F(32,600),fill=INK); d.text((x0+pw/2,y+42),'Before',font=F(24,600),fill=SOFT,anchor='mm'); d.text((x0+pw+14+pw/2,y+42),'Now',font=F(24,600),fill=INK,anchor='mm')
        if a: h=phone(c,a,x0,y+64,pw)
        else:
            d.rounded_rectangle((x0,y+64,x0+pw,y+64+562),24,outline='#b9c7bd',width=2)
            for q,l in enumerate(wrap('Never drawn in this look',F(26),200)): d.text((x0+pw/2,y+330+q*34),l,font=F(26),fill=SOFT,anchor='mm')
            h=0
        h2=phone(c,b,x0+pw+14,y+64,pw); hh=max(hh,h,h2)
        for (fx,fy),tx in cs:
            num[0]+=1; ns.append(num[0]); ch.append((0,tx)); dot(d,x0+pw+14+pw*fx,y+64+h2*fy,num[0],20)
    y=notes(d,y+64+hh+36,ch,ns); return c.crop((0,0,W,y+10))
def band(t,s):
    ls=wrap(s,F(30),W-2*M); c=Image.new('RGB',(W,120+len(ls)*40),'#dde8dc'); d=ImageDraw.Draw(c); d.text((M,30),t,font=F(42,600),fill=INK)
    for i,l in enumerate(ls): d.text((M,90+i*40),l,font=F(30),fill=SOFT)
    return c
R7=lambda k:S+f'r7-{k}.png'
ps=[
 band('1. The words, and bright light','Same page, same parts. Before is the drawing you liked this morning.'),
 row('The plant page',S+'o-full.png',N('full'),[((.30,.835),'The words on the bar are a third larger: 17, up from 13.'),((.68,.80),'The word you chose has a dark ring, so it shows without its color.'),((.12,.655),'The question is larger and bold. The line under the answer is darker.'),((.40,.235),'The flower distance is larger, and its line is thicker with a white edge.'),((.745,.045),'Scout’s button is here, on every page. The third drawing had left it out.')]),
 row('The same page in glare',S+'o-full.png',N('full'),[((.12,.835),'Glare is imitated here, not tested in real sun. The question and the words on the bar have nearly twice the contrast they had. The line under the answer has half as much again.')],wash=.66),
 band('2. Sharper pictures','The sign pictures already existed at full size. The walk was using small copies.'),
 row('Signs',S+'o-signs.png',N('signs'),[((.88,.25),'All five sign pictures are now 1,024 across. They were 448 and stretched.'),((.12,.80),'A sign you pressed lifts out with a ring and a green tick, and its name fits inside.')]),
 row('Stem',S+'o-stem.png',N('stem'),[((.60,.18),'The stripes on the stem are calmer.'),((.88,.845),'Word and millimeters are the same size, so either can be read at a glance.')]),
 band('3. House B and the other crops','Remade for this setting. Before is the walk as you kept it at 7:20 this morning.'),
 pairs('',('Cucumbers',R7('B00'),N('cuke'),[((.10,.30),'House B has its own aisle behind the plant: vines, grow bags, white floor.'),((.80,.48),'The leaves are redrawn, sharper, with true cucumber veins and edges.')]),('Peppers',R7('B01'),N('pepper'),[((.84,.42),'Peppers the same way. No stem sizes on these two, because none exist for them.')])),
 pairs('',('Cherry tomatoes',R7('A02'),N('cherry'),[((.80,.30),'Cherry and grape: same page as full size, without the millimeters.')]),('The first page',R7('first1'),N('home'),[((.10,.10),'One picture a house. Press anywhere on it to start.')])),
 band('4. Where is it?','Redrawn from what you said at 11:31 and 11:35.'),
 row('Your beds, as on the Map',R7('B03'),N('where'),[((.045,.30),'The boxes for door, middle and back are gone. These are your own beds, in map order, in the Map’s colors, with every variety named.'),((.62,.53),'Press the spot and a pin lands there. Slide it to move it. Press it again to take it off. Several pins are fine.'),((.10,.845),'It answers in feet and names the variety, so the job says exactly where to go.'),((.70,.115),'Both houses have a door at each end, so the old word “door” never said which one.')],la='Before (House B)',lb='Now (House A)'),
 band('5. The rest of the walk, in the same look','Same questions and same order as the walk you kept.'),
 pairs('',('Leaks',R7('B02'),N('leak'),[((.88,.45),'The leak photo shows grow bags, as in House B.')]),('Soil',R7('A04'),N('soil'),[((.86,.30),'One large hand in place of three rows. Slide it, or press a word.')])),
 pairs('',('Last Monday’s problems',R7('A05'),N('open'),[((.90,.50),'Four words on one bar, green for gone to clay for worse.')]),('Anything new?',R7('A06'),N('fresh'),[((.50,.375),'Six pictures, edge to edge, so each one is a large thing to press.')])),
 pairs('',('What got done',R7('A07'),N('done'),[((.90,.36),'Rows are taller, with a large tick circle. The count is the big word.')]),('Did last week’s move work?',R7('A08'),N('worked'),[((.12,.45),'Today is the large plant. Last Monday is the round one.')])),
 pairs('',('This week’s move',R7('A10'),N('move'),[((.10,.62),'The move is the big word, with one line on how. The reason moves under Other ways.')]),('This week’s list',R7('A11'),N('week'),[((.06,.185),'Same rows as What got done. A find shows its bed and feet.')])),
]
# lab result, alone with the wording of the choice after it
ps.append(pairs('',('Lab result',R7('lab'),N('lab'),[((.10,.47),'Low, In range and High on the same bar. Green sits in the middle.')]),('Midday',S+'o-mid.png',N('mid2'),[((.12,.45),'Kept as it was, with larger times and words.')])))
def choice():
    c=Image.new('RGB',(W,1030),'#dde8dc'); d=ImageDraw.Draw(c); d.text((M,34),'Your one choice: the words on the bar',font=F(46,600),fill=INK); y=130
    for k,(t,s,f) in enumerate((('A. All five words','You can read and press any word straight off. My pick.','optA'),('B. Only the ends and the one you’re on','Fewer, larger words. The two between are dots, so you slide or count.','optB'))):
        d.text((M,y),t,font=F(36,600),fill=INK); d.text((M,y+50),s,font=F(30),fill=SOFT); i=Image.open(N(f)).convert('RGB').crop((0,1312,780,1518)); i=i.resize((W-2*M,round(206*(W-2*M)/780)),Image.LANCZOS); c.paste(i,(M,y+102),rnd(i,34)); y+=450
    return c
ps.append(choice())
head=Image.new('RGB',(W,200),BG); d=ImageDraw.Draw(head); d.text((M,50),'The walk, round 9: what changed',font=F(60,600),fill=INK); d.text((M,132),f'{num[0]} numbered changes. The look you liked is kept: photo, fade, one column, one bar, one key.',font=F(28),fill=SOFT)
H=200+sum(p.height for p in ps); o=Image.new('RGB',(W,H),BG); o.paste(head,(0,0)); y=200
for p in ps: o.paste(p,(0,y)); y+=p.height
o.save('Walk round 9 - what changed.png'); print(o.size,num)
n=5; hh=-(-H//n)
v=Image.new('RGB',(n*400,round(hh*390/W)+4),'#777')
for i in range(n): q=o.crop((0,i*hh,W,min(H,(i+1)*hh))); v.paste(q.resize((390,round(q.height*390/W)),Image.LANCZOS),(i*400,0))
v.save('/tmp/bv.png')
