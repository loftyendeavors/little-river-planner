"""Draws three made-up photos of a table from above: new packets, one old lot tipped out beside its packet, and an empty sheet.
No supplier's packet is copied. Writes new.html, lot.html, next.html and pos.json (where each packet and seed lies)."""
import json,random,math,re
src=open('../round-3/photo.py').read()
env={};exec(src[src.index('import random'):src.index('tilt=')],env);qr=env['qr']
css=re.search(r"<style>.*?</style>",src,re.S).group(0).replace('FONT','node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2')
grain=re.search(r"<svg id=w.*?</svg>",src,re.S).group(0).replace('1600','1900')
css=css.replace('height:1600px','height:1900px')
H=1900
def pack(n,k,s,l,g,d,t,i,x,y,a,z=1):
  bar=qr(i,66) if t=='j' else '<i class="bars"></i>'
  top='<div class="top"></div>' if t=='h' else ''
  return f'<div class="pk {t}" style="left:{x}px;top:{y}px;transform:rotate({a}deg) scale({z});transform-origin:0 0"><div class="crimp"></div>{top}<div class="lab"><h2>{n}</h2><p>{k}</p><p class="b">{s}</p><p>{"Lot" if t=="j" else "Batch"} {l}</p></div><div class="low"><div><p class="g">Germ {g}</p><p>{"Tested " if t=="j" else ""}{d}</p></div>{bar}</div>{"<div class=band></div>" if t=="j" else ""}<s></s></div>'
G='Hybrid greenhouse, large fruit'
NEW=[('Mocha F1',G,'100 seeds','116529','99%','10/26','j',0,60,44,-1.2),('Mocha F1',G,'50 seeds','116529','99%','10/26','j',5,452,34,.9),('Marmango F1','Hybrid greenhouse','15 seeds','116290','98%','10/26','j',1,842,50,-.7),
 ('Kardinata F1','Indeterminate, large','25 seeds','65790','97%','10/26','h',2,68,538,1.1),('Kardinata F1','Indeterminate, large','25 seeds','65790','97%','10/26','h',2,446,550,-1.0),('Black Angel F1','Hybrid determinate','50 seeds','115208','91%','08/26','j',3,838,532,.8),
 ('Kardinata F1','Indeterminate, large','100 seeds','65785','97%','10/26','h',7,56,1034,-.8),('Mocha F1',G,'50 seeds','116529','99%','10/26','j',5,456,1040,.6),('Marmango F1','Hybrid greenhouse','15 seeds','116290','98%','10/26','j',1,846,1026,-1.1)]
Z=1.26
pos={'new':[[x/1200,y/H,258*Z/1200,360*Z/H,a] for *_,x,y,a in NEW]}
R=random.Random(11);S=[]
# a tipped-out lot: thick in the middle, thinner at the edge, a few seeds touching
cx,cy=600,1020
while len(S)<84:
  r=abs(R.gauss(0,1))*190;t=R.random()*math.tau;x,y=cx+r*1.35*math.cos(t),cy+r*math.sin(t)
  if not(150<x<1050 and 700<y<1370):continue
  if any(math.hypot(x-a,y-b)<(30 if len(S)%14 else 25) for a,b,*_ in S):continue
  S.append((x,y,R.random()*360,R.uniform(.88,1.12),R.choice(('#c9a466','#d2b075','#bd9558','#c8a870','#b98f52'))))
pos['seeds']=[[x/1200,y/H] for x,y,*_ in S]
def seed(x,y,a,z,c):
  fuzz=''.join(f'<path d="M{13*math.cos(q):.1f} {9.5*math.sin(q):.1f}L{15.5*math.cos(q+.12):.1f} {11.8*math.sin(q+.12):.1f}"/>' for q in [i*math.tau/22 for i in range(22)])
  return f'<g transform="translate({x+4:.1f} {y+6:.1f}) rotate({a:.0f}) scale({z*.95:.2f})" opacity=".34" filter="url(#bl)"><path d="M-13 1C-13-7-4-10 4-9 10-8 14-3 13 1 12 7 4 10-3 9-9 8-13 6-13 1Z" fill="#3b3322"/></g><g transform="translate({x:.1f} {y:.1f}) rotate({a:.0f}) scale({z*.95:.2f})"><g stroke="{c}" stroke-width="1" opacity=".55">{fuzz}</g><path d="M-14 1C-13-7-4-10 4-9 10-8 14-3 13 1 12 7 4 10-3 9-9 8-13 6-14 1Z" fill="{c}"/><path d="M-13 1C-13-7-4-10 4-9 10-8 14-3 13 1 12 7 4 10-3 9-9 8-13 6-13 1Z" fill="url(#sd)"/><path d="M-7 1C-6-4 3-5 7-1" fill="none" stroke="#6d4f22" stroke-opacity=".35" stroke-width="1.6"/></g>'
paper='<div style="position:absolute;left:76px;top:566px;width:1050px;height:940px;transform:rotate(-.6deg);background:linear-gradient(120deg,#fdfdfb,#f1f1ec 60%,#e8e8e2);border-radius:2px;box-shadow:0 1px 1px rgba(6,16,10,.4),6px 12px 30px rgba(6,16,10,.3)"></div>'
svg='<svg width=1200 height=1900 style="position:absolute;inset:0"><defs><filter id=bl><feGaussianBlur stdDeviation="2.4"/></filter><radialGradient id=sd cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#4b330f" stop-opacity=".5"/></radialGradient></defs>'+''.join(seed(*s) for s in S)+'</svg>'
LOT=('Mocha F1',G,'100 seeds','112080','94%','09/25','j',4,84,52,-1.6)
pos['packet']=[84/1200,52/H,258*1.26/1200,360*1.26/H,-1.6]
end='<div id=l></div>'
head='<meta charset=utf8>'+css+grain
open('new.html','w').write(head+''.join(pack(*p,z=Z) for p in NEW)+end)
open('lot.html','w').write(head+paper+pack(*LOT,z=1.26)+svg+end)
open('next.html','w').write(head+paper+end)
json.dump(pos,open('pos.json','w'))
