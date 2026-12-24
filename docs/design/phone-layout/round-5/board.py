"""One picture: the three places for Monday's walk, round 4 and round 5 side by side, then the finished walk's own pages beside this round's.
python3 board.py <round 4's pictures> <round 5's pictures> <the finished walk's pictures>"""
import sys,io,re,base64
from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
A,B,W7=sys.argv[1:4];b=io.BytesIO();f=TTFont(io.BytesIO(base64.b64decode(re.search(r'font/woff2;base64,([^)]+)\)',open('Phone-layout-round-5.html').read()).group(1))));f.flavor=None;f.save(b)
def F(s,w):
    b.seek(0);x=ImageFont.truetype(io.BytesIO(b.getvalue()),s);x.set_variation_by_axes([w]);return x
INK,SOFT='#13241c','#586a60';PW,PH=390,844;GAP,PAIR=24,72;COL=PW*2+GAP+PAIR;N=4;W=N*COL+80
TOP=[('mon1','1. A card of its own (recommended)'),('mon2','2. On the houses'),('mon3','3. Among the house jobs'),('half','1, House A left half done'),('one','1, House A walked'),('both','1, both walked, their jobs below')]
AFT=[('thu','Thursday: three at the lab'),('wpage','Weekly walk, opened from Thursday'),('wlab','A result comes back'),('left','Thursday, House B never finished'),('later','Next Monday, two jobs not ticked'),('jun','June 28, four jobs late')]
P=[('today1','mon1','Today, on a walk Monday'),('houses','hword','The three houses'),('change','change','A set point changed'),('apart','apart','Day and night apart'),
('water','water','Water'),('now','now','Today, this evening'),('zones','zones','Run a zone'),('harvest','harvest','Harvest'),
('map','map','The farm'),('garden','garden','A garden'),('bed','bed','A bed'),('more','more','More')]
Q=[('wpick','The plants'),('wstem','A stem'),('wopen','Last Monday’s find'),('wnew','Anything new?'),('wfind','How much of it?'),('wwhere','Where is it?'),('wmove','This week’s move'),('wend','Its end')]
RH=PH+116;H=100+2*(44+40+PH+56)+3*RH+60+2*RH+60;im=Image.new('RGB',(W,H),'#f3f6f4');d=ImageDraw.Draw(im)
mask=Image.new('L',(PW*2,PH*2),0);ImageDraw.Draw(mask).rounded_rectangle((0,0,PW*2-1,PH*2-1),88,fill=255);mask=mask.resize((PW,PH),Image.LANCZOS)
def phone(D,k,x,y):
    m=Image.open(f'{D}/{k}.png').convert('RGB').resize((PW,PH),Image.LANCZOS);d.rounded_rectangle((x-6,y-6,x+PW+5,y+PH+5),50,fill=INK);im.paste(m,(x,y),mask)
d.text((40,28),'The planner on a phone: round 4 and round 5',font=F(36,600),fill=INK);y=100
sp=(W-80-6*PW)//5
for h,L in (('Where Monday’s walk stands on Today: three ways',TOP),('The rest of the week, and the Monday after',AFT)):
    d.text((40,y),h,font=F(24,600),fill=INK);y+=44
    for i,(k,c) in enumerate(L): x=40+i*(PW+sp);r=h[0]=='W' and i==0;d.text((x,y),c,font=F(18,600 if r else 400),fill=INK if r else SOFT);phone(B,k,x,y+40)
    y+=40+PH+56
def pairs(L,n):
    global y
    for i,(D0,k0,k1,c) in enumerate(L):
        x=40+(i%N)*COL;yy=y+(i//N)*RH;d.text((x,yy),c,font=F(24,600),fill=INK)
        for j,(D,k) in enumerate(((D0,k0),(B,k1))): xx=x+j*(PW+GAP);d.text((xx,yy+32),n[j],font=F(16,600 if j else 400),fill=INK if j else SOFT);phone(D,k,xx,yy+62)
    y+=(len(L)+N-1)//N*RH
pairs([(A,a,z,c) for a,z,c in P],('Round 4','Round 5'))
d.text((40,y),'The walk: its finished pages, and the same questions in this round’s parts',font=F(28,600),fill=INK);y+=60
pairs([(W7,k,k,c) for k,c in Q],('The walk, round 7','Phone, round 5'))
im=im.crop((0,0,W,y-10));im.save('Phone-layout-round-4-and-5.png');print(im.size)
