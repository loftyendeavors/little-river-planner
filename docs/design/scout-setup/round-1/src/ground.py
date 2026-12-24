"""python3 ground.py: made-up Hollow Oak Farm from above, 560 x 360 ft, in the flat pieces and colors of the shared farm look (kit/farmlook, land.js, sage). Writes air.webp. Places match sketch.webp."""
import random,math,os
from playwright.sync_api import sync_playwright
from PIL import Image
os.chdir(os.path.dirname(os.path.abspath(__file__)));random.seed(11);r=random.uniform;W,H=560,360
def blob(x,y,R,n=9):
    p=[(x+math.cos(a)*R*r(.9,1.08),y+math.sin(a)*R*r(.9,1.08)) for a in [i*2*math.pi/n for i in range(n)]];m=[((p[i][0]+p[(i+1)%n][0])/2,(p[i][1]+p[(i+1)%n][1])/2) for i in range(n)]
    return f'M{m[-1][0]:.1f} {m[-1][1]:.1f}'+''.join(f'Q{p[i][0]:.1f} {p[i][1]:.1f} {m[i][0]:.1f} {m[i][1]:.1f}' for i in range(n))+'Z'
woods=''.join(blob(*q) for q in [(x,r(4,16),r(16,22)) for x in range(-10,580,15)]+[(r(2,12),y,r(15,21)) for y in range(0,370,14)]+[(r(545,556),y,r(17,24)) for y in range(0,215,14)])+f'M-20 -20H580V8H-20ZM-20 0H4V380H-20ZM552 0H580V200H552Z'
alone=''.join(blob(*q) for q in((120,262,10),(141,283,8),(262,302,10),(98,302,9),(226,318,9),(430,318,9),(488,308,8),(520,302,11)))
roof=lambda x,y,w,h,a=('#c3cdc6','#b6c1ba'):f'<g transform="rotate(-6 {x+w/2} {y+h/2})"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="1" fill="{a[0]}"/><rect x="{x}" y="{y+h/2}" width="{w}" height="{h/2}" rx="1" fill="{a[1]}"/></g>'
up=lambda s,h:f'<g style="filter:drop-shadow({h*.35}px {h*.9}px {h*.8}px #33513f55)">{s}</g>'
svg=f'''<svg xmlns="http://www.w3.org/2000/svg" width="1960" height="1260" viewBox="0 0 {W} {H}"><rect width="{W}" height="{H}" fill="#d0ddcd"/><path d="M0 238H560V360H0Z" fill="#dae4d8"/>
{up(f'<path d="{woods}" fill="#c1d0c2"/>',2.2)}<rect x="372" y="128" width="100" height="78" rx="3" fill="#d9d6c3" transform="rotate(-6 422 167)"/>
<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M-10 344C140 330 300 352 570 334" stroke="#eceee6" stroke-width="19"/><path d="M196 336C194 300 200 286 204 262C208 236 250 238 300 240S400 236 432 226" stroke="#f5f6f0" stroke-width="10"/></g>
{up(f'<path d="{alone}" fill="#b6c9b8"/>',1.6)}{up(roof(148,240,40,28)+roof(160,266,18,14),2.6)}{up(roof(238,250,36,24,('#ced7d0','#c3cdc6')),2.6)}{up(roof(318,256,48,26,('#fafbf8','#edf1ec')),2.2)}<ellipse cx="470" cy="262" rx="35" ry="20" fill="#fafbf8"/><ellipse cx="470" cy="262" rx="31" ry="16.500" fill="#b2d2d6"/></svg>'''
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']);g=b.new_page(viewport={'width':1960,'height':1260});g.set_content(f'<body style="margin:0">{svg}');g.wait_for_timeout(300);g.screenshot(path='air.png');b.close()
Image.open('air.png').convert('RGB').save('air.webp',quality=88,method=6);os.remove('air.png');print(os.path.getsize('air.webp')//1024,'KB ground')
