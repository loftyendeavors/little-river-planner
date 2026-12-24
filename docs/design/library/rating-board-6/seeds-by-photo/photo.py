"""python3 photo.py: how many packets one picture can hold with the smallest print still readable, and what 150 packets cost in presses and minutes."""
import math,json
MM=25.4;P=(3.25*MM,4.5*MM);L=(4.5*MM,6*MM);NEED=20;GAP=4  # px a letter; mm between packets and at the edge
CAM={'12 megapixel photo':(4032,3024),'4K live picture':(3840,2160),'full HD live picture':(1920,1080)}
def fit(cam,mm,pk):
    k=NEED/mm;W,H=cam[0]/k,cam[1]/k;b=(0,)
    for w,h,n in((W,H,'phone sideways'),(H,W,'phone upright')):
        c,r=int((w-GAP)//(pk[0]+GAP)),int((h-GAP)//(pk[1]+GAP));b=max(b,(c*r,f'{c} by {r}',n))
    return b,(round(W),round(H))
for c,s in CAM.items():
    for mm in(1.2,1.5):print(f'{c:22} print {mm} mm: field {fit(s,mm,P)[1]} mm, common {fit(s,mm,P)[0]}, large {fit(s,mm,L)[0]}')
print('\nletter height in px, 12 megapixel, packets upright, 4 mm apart')
for c,r in((1,1),(2,2),(3,2),(3,3),(4,3),(5,4),(15,10)):
    w,h=c*(P[0]+GAP)+GAP,r*(P[1]+GAP)+GAP
    k=max(min(4032/w,3024/h),min(3024/w,4032/h));print(f'{c*r:4} packets ({w:.0f} x {h:.0f} mm): 1.2 mm = {k*1.2:4.1f} px, 1.5 mm = {k*1.5:4.1f} px')
n=150;ph=math.ceil(n/4);ask=round(n*.08)
# estimates: seconds. Lay four and clear them 9, aim and shoot 3, look into a packet and press 2.5, a question 6
photo=(ph+n+ask,ph*(9+3)+n*2.5+ask*6)
# phone's own camera: shutter, then keep the picture, then back to it: 3 presses a photo
own=(ph*3+n+ask,photo[1]+ph*4)
# typing: pick up 3, find the variety 5 letters and a press, supplier 2, lot 7, year 1, germination 2, size 4, level 1, save 1; 7 things to read at 1.2 s, 0.35 s a press, 2.5 to look inside
t=6+2+7+1+2+4+1+1;typ=(n*t,n*(3+7*1.2+t*.35+2.5))
# the kept count from an unsorted pile: find by 4 letters and a press, one level; 65 lots ask the year once
kep=(n*6+65,n*(3+1.2+6*.35+2.5)+65*2)
for a,b in(('photo, four at a time',photo),('the same with the phone\'s own camera',own),('kept count by hand, no lot or germination',kep),('typing it all',typ)):print(f'{a:44}{b[0]:6} presses {b[1]/60:6.0f} min')
print(ph,'photos,',ask,'questions,',t,'presses a packet typed')
