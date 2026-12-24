"""python3 ground.py: draws the made-up Hollow Oak Farm from above, 560 x 360 ft, with its grass quieted to plain pale sage ("i dont like that grass"): no stripes, no speckle. air.webp"""
import random,math,os
from playwright.sync_api import sync_playwright
from PIL import Image,ImageFilter
os.chdir(os.path.dirname(os.path.abspath(__file__)));random.seed(11)
W,H=560,360;r=random.uniform
def blob(x,y,R,n=11):
    p=[(x+math.cos(a)*R*r(.82,1.12),y+math.sin(a)*R*r(.82,1.12)) for a in [i*2*math.pi/n for i in range(n)]]
    m=[((p[i][0]+p[(i+1)%n][0])/2,(p[i][1]+p[(i+1)%n][1])/2) for i in range(n)]
    return f'M{m[-1][0]:.1f} {m[-1][1]:.1f}'+''.join(f'Q{p[i][0]:.1f} {p[i][1]:.1f} {m[i][0]:.1f} {m[i][1]:.1f}' for i in range(n))+'Z'
def tree(x,y,R):return f'<path d="{blob(x,y,R)}"/>'
T=[]
for _ in range(115):T.append((r(-5,W+5),r(-6,34)+10*math.sin(_),r(7,14)))
for _ in range(70):T.append((r(-6,34),r(10,H),r(7,13)))
for _ in range(46):T.append((r(505,W+4),r(20,190),r(7,13)))
for x,y,q in((120,262,11),(141,281,9),(262,300,12),(98,300,10),(226,318,10),(420,316,9),(452,322,12),(480,308,8),(520,300,12),(540,322,10)):T.append((x,y,q))
T.sort(key=lambda t:t[1])
mow=''.join(f'<rect x="{x}" y="-20" width="9" height="260" fill="{"#fff" if i%2 else "#1b2c12"}" opacity=".045"/>' for i,x in enumerate(range(0,440,9)))
rows=''.join(f'<path d="M{x} 0v74" stroke="#c6c0a6" stroke-width="1.1" opacity=".5"/>' for x in range(4,96,4))
def roof(x,y,w,h,c1,c2,rot,rib=0):
    s=f'<g transform="translate({x} {y}) rotate({rot})"><rect x="3.500" y="4.500" width="{w}" height="{h}" fill="#0d1a10" opacity=".18"/><rect width="{w}" height="{h}" fill="{c1}"/><rect width="{w}" height="{h/2}" fill="{c2}"/><path d="M0 {h/2}h{w}" stroke="#fff" stroke-width=".6" opacity=".5"/>'
    for i in range(1,rib):s+=f'<path d="M{w*i/rib:.1f} 0v{h}" stroke="#6b7d86" stroke-width=".5" opacity=".6"/>'
    return s+'</g>'
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" width="{W*2}" height="{H*2}" viewBox="0 0 {W} {H}"><defs>
<filter id="g" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" seed="4"/><feColorMatrix values="0 0 0 0 .1 0 0 0 0 .13 0 0 0 0 .06 0 0 0 -1.500 .9"/></filter>
<filter id="b" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".016" numOctaves="4" seed="9"/><feColorMatrix values="0 0 0 0 .56 0 0 0 0 .5 0 0 0 0 .28 0 0 0 1.900 -.86"/></filter>
<filter id="s" x="-5%" y="-5%" width="110%" height="110%"><feGaussianBlur stdDeviation="2.200"/></filter><clipPath id="f"><rect x="40" y="38" width="452" height="196" rx="10"/></clipPath></defs>
<rect width="{W}" height="{H}" fill="#d8e2d5"/>
<g clip-path="url(#f)"><g transform="rotate(-6 280 130)"><rect x="-20" y="-20" width="620" height="320" fill="#d0ddcd"/></g></g>

<g transform="rotate(-6 420 180)"><rect x="372" y="128" width="100" height="78" rx="3" fill="#d9d6c3"/><g transform="translate(374 130)">{rows}</g></g>
<g fill="none" stroke-linecap="round"><path d="M-10 344 C140 330 300 352 570 334" stroke="#eceee6" stroke-width="19"/><path d="M-10 344 C140 330 300 352 570 334" stroke="#d3d8d0" stroke-width=".7" stroke-dasharray="9 7"/><path d="M196 338 C194 300 200 286 204 262 C208 236 250 238 300 240 S400 236 432 226" stroke="#f5f6f0" stroke-width="10"/><path d="M196 338 C194 300 200 286 204 262 C208 236 250 238 300 240 S400 236 432 226" stroke="#eceee6" stroke-width="2.200" opacity=".6"/></g>
{roof(148,240,40,28,'#b6c1ba','#c3cdc6',-6)}{roof(160,266,18,14,'#b6c1ba','#c3cdc6',-6)}{roof(238,250,36,24,'#c0c5bb','#ced2c8',-6)}{roof(318,256,48,26,'#dfe6e4','#f0f4f2',-6,12)}
<ellipse cx="470" cy="262" rx="34" ry="19" fill="#fafbf8"/><ellipse cx="466" cy="258" rx="28" ry="14" fill="#b2d2d6"/>
<rect x="216" y="272" width="7" height="16" rx="2" fill="#e9ebea"/><rect x="217" y="275" width="5" height="4" fill="#34423d"/>
<g fill="#c1d0c2" style="filter:drop-shadow(1.2px 2.4px 2.6px #4d6b5859)">{''.join(tree(*t) for t in T)}</g><g fill="#cad7ca">{''.join(tree(x,y,R*.62) for x,y,R in T)}</g></svg>'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page(viewport={'width':W*2,'height':H*2},device_scale_factor=2);g.set_content(f'<body style="margin:0">{svg}');g.wait_for_timeout(300);g.screenshot(path='air.png');b.close()
Image.open('air.png').convert('RGB').resize((1960,1260),Image.LANCZOS).save('air.webp',quality=80,method=6);os.remove('air.png')
