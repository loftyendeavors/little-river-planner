"""One picture: the three ways for urgent work, then round 3 and round 4 side by side. python3 board.py <round 3's pictures> <round 4's pictures>"""
import sys,io,re,base64
from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
A,B=sys.argv[1:3];b=io.BytesIO();f=TTFont(io.BytesIO(base64.b64decode(re.search(r'font/woff2;base64,([^)]+)\)',open('Phone-layout-round-4.html').read()).group(1))));f.flavor=None;f.save(b)
def F(s,w):
    b.seek(0);x=ImageFont.truetype(io.BytesIO(b.getvalue()),s);x.set_variation_by_axes([w]);return x
INK,SOFT='#13241c','#586a60';S=1.0;PW,PH=390,844;GAP,PAIR=24,72;COL=PW*2+GAP+PAIR;N=4;W=N*COL+80
TOP=[('today1','1. A card of its own (recommended)'),('today2','2. By the day it is needed'),('today3','3. The first one large'),('behind','1, when a lot is late (example)'),('now','1, this evening, December 22'),('alarm','1, when something can’t wait (example)')]
P=[('today1','Today, May 11'),('now','Today, this evening'),('harvest','Harvest'),('fields','Harvest, further down'),
('picked','Three picks recorded'),('crop','A crop opened'),('houses','The three houses'),('change','A set point changed'),
('apart','Day and night apart'),('zones','Run a zone'),('running','A zone running'),('more','More'),
('map','The farm'),('garden','A garden'),('bed','A bed'),('bedfull','The whole card')]
rows=(len(P)+N-1)//N;RH=PH+116;L={(d,k):Image.open(f'{d}/long-{k}.png').convert('RGB') for d in (A,B) for k in ('today1','harvest')};lh=max(m.height for m in L.values())//2
H=100+90+PH+90+rows*RH+150+lh+60;im=Image.new('RGB',(W,H),'#f3f6f4');d=ImageDraw.Draw(im)
def phone(D,k,x,y):
    m=Image.open(f'{D}/{k}.png').convert('RGB').resize((PW,PH),Image.LANCZOS);a=Image.new('L',m.size,0);ImageDraw.Draw(a).rounded_rectangle((0,0,PW-1,PH-1),44,fill=255);d.rounded_rectangle((x-6,y-6,x+PW+6,y+PH+6),50,fill=INK);im.paste(m,(x,y),a)
d.text((40,28),'The planner on a phone: round 3 and round 4',font=F(36,600),fill=INK);y=100
d.text((40,y),'How urgent work stands out on Today: three ways',font=F(24,600),fill=INK);y+=44
sp=(W-80-6*PW)//5
for i,(k,c) in enumerate(TOP): x=40+i*(PW+sp);d.text((x,y),c,font=F(18,600 if i==0 else 400),fill=INK if i==0 else SOFT);phone(B,k,x,y+40)
y+=40+PH+56
for i,(k,c) in enumerate(P):
    x=40+(i%N)*COL;yy=y+(i//N)*RH;d.text((x,yy),c,font=F(24,600),fill=INK)
    for j,D in enumerate((A,B)): xx=x+j*(PW+GAP);d.text((xx,yy+32),f'Round {3+j}',font=F(16,600 if j else 400),fill=INK if j else SOFT);phone(D,k,xx,yy+62)
y+=rows*RH+20;d.text((40,y),'The two long pages, top to bottom',font=F(24,600),fill=INK);y+=36
for i,k in enumerate(('today1','harvest')):
    for j,D in enumerate((A,B)):
        m=L[D,k];m=m.resize((m.width//2,m.height//2),Image.LANCZOS);x=40+i*2*0+(i*2+j)*(PW+GAP)+i*(PAIR-GAP);d.text((x,y),f'{("Today, May 11","Harvest, July 20")[i]}, round {3+j}: {m.height:,} px',font=F(16,600 if j else 400),fill=INK if j else SOFT);im.paste(m,(x,y+30))
x=40+4*(PW+GAP)+PAIR;d.multiline_text((x,y+30),'Round 4’s Today carries two\nurgent jobs that round 3’s\ndid not: the late peppers\nand the tubers.\n\nHarvest has the same 26 crops.',font=F(18,400),fill=SOFT,spacing=8)
im.save('Phone-layout-round-3-and-4.png');print(im.size)
