from PIL import Image,ImageDraw,ImageFont
import base64
from fontTools.ttLib import TTFont
import io
f=TTFont(io.BytesIO(base64.b64decode(open('font.b64').read())));f.flavor=None;f.save('f.ttf')
def F(s,w):
    x=ImageFont.truetype('f.ttf',s);x.set_variation_by_axes([w]);return x
R=[('Today',[('today','This evening, December 22'),('may','A full day: Tuesday, May 11')]),('Houses',[('houses','All three, as read at 5:04 pm'),('change','A set point changed, not sent')]),('Map',[('map','The farm, then its gardens'),('garden','A garden pressed')]),('A bed opened',[('bed','Bed 1, the map still in view'),('bedfull','Pulled up: the whole card')]),
('Sent',[('sent','Read back by the house'),('fail','No answer: nothing is lost')]),('More',[('more','Every other page'),('water','Water: your kept drawing')])]
W=4*440+40;H=3*1010+90;S=2;im=Image.new('RGB',(W*S,H*S),'#f3f6f4');d=ImageDraw.Draw(im)
d.text((40*S,24*S),'The planner on a phone, round 2',font=F(28*S,700),fill='#13241c')
n=0
for t,L in R:
    for k,c in L:
        x=40+(n%4)*440;y=90+(n//4)*1010
        if (k,c)==L[0]: d.text((x*S,y*S),t,font=F(20*S,700),fill='#13241c')
        d.text((x*S,(y+28)*S),c,font=F(15*S,400),fill='#586a60')
        m=Image.open(f'out/{k}.png').convert('RGB').resize((390*S,844*S));k_=Image.new('L',m.size,0);ImageDraw.Draw(k_).rounded_rectangle((0,0,390*S-1,844*S-1),44*S,fill=255)
        d.rounded_rectangle(((x-6)*S,(y+58)*S,(x+396)*S,(y+58+856)*S),50*S,fill='#13241c');im.paste(m,(x*S,(y+64)*S),k_);n+=1
im=im.resize((int(W*1.5),int(H*1.5)),Image.LANCZOS);im.save('Phone-layout-round-2.png');print(im.size)
