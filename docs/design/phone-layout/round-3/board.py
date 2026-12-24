"""One picture of every screen. python3 board.py <folder shot.py wrote to> <folder data.py wrote to>"""
import sys,io,base64
from PIL import Image,ImageDraw,ImageFont
from fontTools.ttLib import TTFont
O,W0=sys.argv[1:3];b=io.BytesIO();f=TTFont(io.BytesIO(base64.b64decode(open(W0+'/font.b64').read())));f.flavor=None;f.save(b)
def F(s,w):
    b.seek(0);x=ImageFont.truetype(io.BytesIO(b.getvalue()),s);x.set_variation_by_axes([w]);return x
R=[('Today: what it leads with',[('today1','1. Work first (recommended)'),('today2','2. What’s wrong first'),('today3','3. One at a time'),('now','1, this evening, December 22'),('alarm','1, when something can’t wait (example)')]),
('Harvest: how a pick is recorded',[('harvest','1. On the list (recommended)'),('typing','1, typing a pick'),('picked','1, three picks recorded'),('fields','1, Fields'),('flowers','1, Flowers'),('orders','1, when kitchens have ordered (sample)'),('crop','1, a crop opened')]),
('Harvest: the other two ways',[('pick2','2. One crop at a time'),('crop2','2, type, then Record'),('say','3. Say it'),('hear','3, listening (example words)'),('check','3, check and record'),('quiet','Nothing to pick, December 22')]),
('Houses and Water',[('houses','The three houses'),('change','A set point changed, not sent'),('apart','Day and night apart'),('sent','Read back by the house'),('fail','No answer: nothing is lost'),('zones','Run a zone'),('running','A zone running')]),
('Map and More',[('map','The farm'),('garden','A garden'),('bed','A bed'),('bedfull','The whole card'),('frombed','Opened from a job on Today'),('more','More, Orders added'),('water','Water: your kept drawing')])]
C=7;W=C*430+40;H=len(R)*1000+90;S=1.2;s=lambda v:round(v*S);im=Image.new('RGB',(s(W),s(H)),'#f3f6f4');d=ImageDraw.Draw(im)
d.text((s(40),s(24)),'The planner on a phone, round 3',font=F(s(30),700),fill='#13241c')
for j,(t,L) in enumerate(R):
    y=90+j*1000;d.text((s(40),s(y)),t,font=F(s(22),700),fill='#13241c')
    for i,(k,c) in enumerate(L):
        x=40+i*430;d.text((s(x),s(y+32)),c,font=F(s(16),600 if 'recommended' in c else 400),fill='#13241c' if 'recommended' in c else '#586a60')
        m=Image.open(f'{O}/{k}.png').convert('RGB').resize((s(390),s(844)),Image.LANCZOS);a=Image.new('L',m.size,0);ImageDraw.Draw(a).rounded_rectangle((0,0,s(390)-1,s(844)-1),s(44),fill=255)
        d.rounded_rectangle((s(x-6),s(y+62),s(x+396),s(y+62+856)),s(50),fill='#13241c');im.paste(m,(s(x),s(y+68)),a)
im.save('Phone-layout-round-3.png');print(im.size)
