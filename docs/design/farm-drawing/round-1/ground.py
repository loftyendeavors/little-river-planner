"""python3 ground.py: draws the stand-in farm seen from above (made up: no real place, no one's photograph) as aerial.webp, 560 x 360 ft at 4 px a foot; tilt.webp, the same as a drone would see it at an angle; sketch.webp, the same as a pencil sketch on paper."""
import random,math,os
from playwright.sync_api import sync_playwright
from PIL import Image,ImageFilter
os.chdir(os.path.dirname(os.path.abspath(__file__)));random.seed(11)
W,H=560,360;r=random.uniform
def blob(x,y,R,n=11):
    p=[(x+math.cos(a)*R*r(.82,1.12),y+math.sin(a)*R*r(.82,1.12)) for a in [i*2*math.pi/n for i in range(n)]]
    m=[((p[i][0]+p[(i+1)%n][0])/2,(p[i][1]+p[(i+1)%n][1])/2) for i in range(n)]
    return f'M{m[-1][0]:.1f} {m[-1][1]:.1f}'+''.join(f'Q{p[i][0]:.1f} {p[i][1]:.1f} {m[i][0]:.1f} {m[i][1]:.1f}' for i in range(n))+'Z'
def tree(x,y,R):
    c=random.choice(['#3f5a36','#47633b','#38512f','#4f6b40','#5a7046'])
    s=f'<path d="{blob(x+R*.45,y+R*.5,R)}" fill="#0d1a10" opacity=".34"/><path d="{blob(x,y,R)}" fill="{c}"/>'
    for _ in range(int(R*1.6)):
        a,d=r(0,6.28),R*math.sqrt(r(0,.8));s+=f'<circle cx="{x+math.cos(a)*d:.1f}" cy="{y+math.sin(a)*d:.1f}" r="{r(.9,2.6):.1f}" fill="{random.choice(["#fff","#0d1a10","#a9c07a"])}" opacity="{r(.05,.17):.2f}"/>'
    return s
T=[]
for _ in range(115):T.append((r(-5,W+5),r(-6,34)+10*math.sin(_),r(7,14)))
for _ in range(70):T.append((r(-6,34),r(10,H),r(7,13)))
for _ in range(46):T.append((r(505,W+4),r(20,190),r(7,13)))
for x,y,q in((120,262,11),(141,281,9),(262,300,12),(98,300,10),(226,318,10),(420,316,9),(452,322,12),(480,308,8),(520,300,12),(540,322,10)):T.append((x,y,q))
T.sort(key=lambda t:t[1])
mow=''.join(f'<rect x="{x}" y="-20" width="9" height="260" fill="{"#fff" if i%2 else "#1b2c12"}" opacity=".045"/>' for i,x in enumerate(range(0,440,9)))
rows=''.join(f'<path d="M{x} 0v74" stroke="#6e5a3e" stroke-width="1.1" opacity=".5"/>' for x in range(4,96,4))
def roof(x,y,w,h,c1,c2,rot,rib=0):
    s=f'<g transform="translate({x} {y}) rotate({rot})"><rect x="3.500" y="4.500" width="{w}" height="{h}" fill="#0d1a10" opacity=".4"/><rect width="{w}" height="{h}" fill="{c1}"/><rect width="{w}" height="{h/2}" fill="{c2}"/><path d="M0 {h/2}h{w}" stroke="#fff" stroke-width=".6" opacity=".5"/>'
    for i in range(1,rib):s+=f'<path d="M{w*i/rib:.1f} 0v{h}" stroke="#6b7d86" stroke-width=".5" opacity=".6"/>'
    return s+'</g>'
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W*2}" height="{H*2}" viewBox="0 0 {W} {H}"><defs>
<filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .1 0 0 0 0 .13 0 0 0 0 .06 0 0 0 -1.500 .9"/></filter>
<filter id="b" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".016" numOctaves="4" seed="9"/><feColorMatrix values="0 0 0 0 .56 0 0 0 0 .5 0 0 0 0 .28 0 0 0 1.900 -.86"/></filter>
<filter id="s" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.200"/></filter><clipPath id="f"><rect x="40" y="38" width="452" height="196" rx="10"/></clipPath></defs>
<rect width="{W}" height="{H}" fill="#7f9058"/>
<g clip-path="url(#f)"><g transform="rotate(-6 280 130)"><rect x="-20" y="-20" width="620" height="320" fill="#8d9d60"/>{mow}</g></g>
<rect width="{W}" height="{H}" filter="url(#b)" opacity=".8"/>
<g transform="rotate(-6 420 180)"><rect x="372" y="128" width="100" height="78" rx="3" fill="#93795a"/><g transform="translate(374 130)">{rows}</g></g>
<g fill="none" stroke-linecap="round"><path d="M-10 344 C140 330 300 352 570 334" stroke="#8b8a80" stroke-width="19"/><path d="M-10 344 C140 330 300 352 570 334" stroke="#d9d3b8" stroke-width=".7" stroke-dasharray="9 7"/><path d="M196 338 C194 300 200 286 204 262 C208 236 250 238 300 240 S400 236 432 226" stroke="#b9a988" stroke-width="10"/><path d="M196 338 C194 300 200 286 204 262 C208 236 250 238 300 240 S400 236 432 226" stroke="#8f9a63" stroke-width="2.200" opacity=".6"/></g>
{roof(148,240,40,28,'#6d6a66','#7f7c77',-6)}{roof(160,266,18,14,'#6d6a66','#7f7c77',-6)}{roof(238,250,36,24,'#8f4a3c','#a35a49',-6)}{roof(318,256,48,26,'#dfe6e4','#f0f4f2',-6,12)}
<ellipse cx="470" cy="262" rx="34" ry="19" fill="#41594f"/><ellipse cx="466" cy="258" rx="28" ry="14" fill="#54706a"/>
<rect x="216" y="272" width="7" height="16" rx="2" fill="#e9ebea"/><rect x="217" y="275" width="5" height="4" fill="#34423d"/>
{''.join(tree(*t) for t in T)}<rect width="{W}" height="{H}" filter="url(#g)" opacity=".5"/></svg>'''
sk=f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W*2}" height="{H*2}" viewBox="0 0 {W} {H}"><defs><filter id="w"><feTurbulence type="fractalNoise" baseFrequency=".02" numOctaves="2" seed="3"/><feDisplacementMap in="SourceGraphic" scale="5"/></filter></defs><rect width="{W}" height="{H}" fill="#f4efe2"/>
{''.join(f'<path d="M0 {y}h{W}" stroke="#bcd0dc" stroke-width=".7"/>' for y in range(14,H,16))}<g filter="url(#w)" fill="none" stroke="#3b4348" stroke-width="1.900" stroke-linejoin="round" font-family="Caveat,Comic Neue,cursive" transform="rotate(-1 280 180)">
<rect x="42" y="40" width="450" height="192"/><rect x="372" y="128" width="100" height="78"/>{''.join(f'<path d="M{x} 130v74"/>' for x in range(382,470,11))}<path d="M0 334C140 322 300 342 560 324M0 352C140 340 300 360 560 342M186 330C190 300 196 270 204 246H420M206 330C208 300 212 274 216 258H420"/><rect x="146" y="240" width="42" height="28"/><rect x="238" y="262" width="36" height="24"/><path d="M238 274h36"/><rect x="318" y="262" width="48" height="26"/><ellipse cx="470" cy="268" rx="34" ry="19"/></g></svg>'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page(viewport={'width':W*2,'height':H*2},device_scale_factor=2)
    for n,s in(('aerial',svg),('sketch',sk)):g.set_content(f'<body style="margin:0">{s}');g.wait_for_timeout(300);g.screenshot(path=n+'.png')
    g=b.new_page(viewport={'width':W*2,'height':H*2},device_scale_factor=4);g.set_content(f'<body style="margin:0">{svg}');g.wait_for_timeout(300);g.screenshot(path='near.png',clip={'x':200,'y':50,'width':520,'height':360});g.screenshot(path='home.png',clip={'x':430,'y':430,'width':340,'height':200});b.close()
Image.open('home.png').convert('RGB').filter(ImageFilter.GaussianBlur(1.4)).save('home.webp',quality=70,method=6);os.remove('home.png')   # 215 to 385 ft across, 215 to 315 down
Image.open('near.png').convert('RGB').filter(ImageFilter.GaussianBlur(1.6)).save('near.webp',quality=66,method=6);os.remove('near.png')   # 100 to 360 ft across, 25 to 205 ft down, 8 px a foot
a=Image.open('aerial.png').convert('RGB').filter(ImageFilter.GaussianBlur(.7));a.save('aerial.webp',quality=74,method=6)
Image.open('sketch.png').convert('RGB').resize((1120,720)).save('sketch.webp',quality=80)
# as a drone looking north at an angle: which point of the straight picture stands at each corner of the tilted one
w,h=a.size;tw,th=1400,900
def coef(dst,src):
    import itertools
    M=[];B=[]
    for(x,y),(u,v)in zip(dst,src):M+=[[x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]];B+=[u,v]
    n=8
    for i in range(n):
        p=max(range(i,n),key=lambda q:abs(M[q][i]));M[i],M[p]=M[p],M[i];B[i],B[p]=B[p],B[i]
        for q in range(n):
            if q!=i:
                f=M[q][i]/M[i][i];M[q]=[c-f*d for c,d in zip(M[q],M[i])];B[q]-=f*B[i]
    return[B[i]/M[i][i] for i in range(n)]
C=coef([(0,0),(tw,0),(tw,th),(0,th)],[(80,130),(w-40,60),(w*.80,h-20),(w*.24,h-50)])
a.transform((tw,th),Image.PERSPECTIVE,C,Image.BICUBIC).save('tilt.webp',quality=76,method=6)
import json;json.dump(C,open('/tmp/setup-w/tilt.json','w'))
for n in('aerial.png','sketch.png'):os.remove(n)
