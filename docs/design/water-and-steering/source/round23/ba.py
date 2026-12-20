from PIL import Image, ImageDraw, ImageFont
F='/home/claude/r23/font/node_modules/@fontsource/instrument-sans/files/instrument-sans-latin-'
try: fb=ImageFont.truetype(F+'700-normal.woff2',26); fr=ImageFont.truetype(F+'500-normal.woff2',20)
except Exception: fb=ImageFont.truetype(F+'700-normal.woff',26); fr=ImageFont.truetype(F+'500-normal.woff',20)
B='/home/claude/r23/before/'; A='/home/claude/r23/base/'; O=A+'pictures/'
def fit(p,w,hmax=None):
    im=Image.open(p).convert('RGB'); im=im.resize((w,int(im.height*w/im.width)),Image.LANCZOS)
    return im.crop((0,0,w,min(im.height,hmax))) if hmax else im
def sheet(name,groups,gap=24):
    # groups: [(label, [images])]
    W=sum(sum(i.width for i in ims)+gap*(len(ims)-1) for _,ims in groups)+gap*(len(groups)+1)*2
    H=max(max(i.height for i in ims) for _,ims in groups)+70
    s=Image.new('RGB',(W,H),(230,236,232)); d=ImageDraw.Draw(s); x=gap*2
    for lab,ims in groups:
        d.text((x,18),lab,font=fb,fill=(19,36,28))
        for im in ims: s.paste(im,(x,60)); x+=im.width+gap
        x+=gap*3
    s.save(O+name+'.webp',quality=84,method=6); print(name,s.size)
sheet('r23-ba-clock',[('Round 22',[fit(B+'shots/ClockPage-1440.png',860,900)]),('Round 23',[fit(A+'shots/ClockPage-1440.png',860,900)])])
sheet('r23-ba-clock-phone',[('Round 22',[fit(B+'mshots/PhoneClockPage-390-0-Now.png',390,1250),fit(B+'mshots/PhoneClockPage-390-1-Run.png',390,1250)]),
                            ('Round 23',[fit(A+'mshots/PhoneClockPage-390-0-Home.png',390,1250),fit(A+'mshots/PhoneClockPage-390-1-A_zone.png',390,1250)])])
sheet('r23-ba-leaks',[('Round 22',[fit(B+'shots/Leaks-1440.png',760,1500)]),('Round 23',[fit(A+'shots/Leaks-1440.png',760,1500)])])
sheet('r23-ba-walk',[('Round 22',[fit(B+'mshots/PhoneWalk-390-2-What_kind.png',390,760),fit(B+'mshots/PhoneWalk-390-6-Midday.png',390,760)]),
                     ('Round 23',[fit(A+'mshots/PhoneWalk-390-2-What_kind.png',390,760),fit(A+'mshots/PhoneWalk-390-6-Midday.png',390,760)])])
M='/home/claude/r23/mapshots/'
sheet('r23-ba-map',[('Round 22, Water',[fit(M+'before/Water-1440.png',640)]),('Round 23, Water',[fit(M+'Water-1440.png',640)])])
sheet('r23-ba-map-phone',[('Round 22',[fit(M+'before/PhoneWater-390.png',360)]),('Round 23',[fit(M+'PhoneWater-390.png',360)]),('Pressed',[fit(M+'PhoneWater-390-press.png',360)]),('TheMap, round 23',[fit(M+'TheMap-1440.png',520)])])
