"""Draws made-up photos of a table from above: new packets, one old lot tipped out beside its packet, an empty sheet, and the two ways
Scout sees the table. No supplier's packet is copied. Writes new, lot, next, phone and glasses as .html, and pos.json (where each packet and seed lies)."""
import json,random,math,re
src=open('../round-3/photo.py').read()
env={};exec(src[src.index('import random'):src.index('tilt=')],env);qr=env['qr']
css=re.search(r"<style>.*?</style>",src,re.S).group(0).replace('FONT','node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2')
grain=re.search(r"<svg id=w.*?</svg>",src,re.S).group(0).replace('1600','1842').replace('#4d5d54','#2f4d3d')
css=css.replace('height:1600px','height:1842px')
H=1842
# the variety's own photo is printed on its packet, as on a real one: a packet is known before its name is read
PHOTO={'Mocha F1':'mocha','Marmango F1':'marmango','Kardinata F1':'kardinata','Black Angel F1':'blackangel'}
css+="""<style>.pk .lab{padding:15px 18px 0}.pk h2{font-size:28px;line-height:31px;margin:0 0 1px}.pk .kind{font-size:14.5px;line-height:19px}.pk .facts{display:flex;justify-content:space-between;align-items:flex-start;padding:9px 16px 0 18px}.pk .facts p{line-height:20px}.pk .facts .b{margin:0}.pk .bars{width:74px;height:52px;margin-top:3px}
.pk .pic{position:absolute;left:0;right:0;bottom:0;height:164px;border-radius:0 0 3px 3px;background-size:cover;background-position:50% 46%}.pk .h{height:14px;background:#7a9a4a}
.pk s{background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.2) 41%,transparent 50%),linear-gradient(0deg,rgba(40,34,20,.2),transparent 14%),linear-gradient(90deg,rgba(80,70,50,.12),transparent 7%,transparent 92%,rgba(80,70,50,.18))}</style>"""
def pack(n,k,s,l,g,d,t,i,x,y,a,z=1):
  code=qr(i,64) if t=='j' else '<i class="bars"></i>'
  return f'<div class="pk" style="left:{x}px;top:{y}px;transform:rotate({a}deg) scale({z});transform-origin:0 0"><div class="crimp"></div>{"<div class=h></div>" if t=="h" else ""}<div class="lab"{" style=padding-top:9px" if t=="h" else ""}><h2>{n}</h2><p class="kind">{k}</p></div><div class="facts"><div><p class="b">{s}</p><p>{"Lot" if t=="j" else "Batch"} {l}</p><p>Germ {g}</p></div>{code}</div><div class="pic" style="background-image:url(ph-{PHOTO[n]}.png)"></div><s></s></div>'
G='Hybrid greenhouse, large fruit'
NEW=[('Mocha F1',G,'100 seeds','116529','99%','10/26','j',0,50,96,-1.2),('Mocha F1',G,'50 seeds','116529','99%','10/26','j',5,434,86,0.9),('Marmango F1','Hybrid greenhouse','15 seeds','116290','98%','10/26','j',1,820,100,-0.7),
 ('Kardinata F1','Indeterminate, large','25 seeds','65790','97%','10/26','h',2,54,680,1.1),('Kardinata F1','Indeterminate, large','25 seeds','65790','97%','10/26','h',2,430,690,-1.0),('Black Angel F1','Hybrid determinate','50 seeds','115208','91%','08/26','j',3,818,676,0.8),
 ('Kardinata F1','Indeterminate, large','100 seeds','65785','97%','10/26','h',7,46,1262,-0.8),('Mocha F1',G,'50 seeds','116529','99%','10/26','j',5,436,1268,0.6),('Marmango F1','Hybrid greenhouse','15 seeds','116290','98%','10/26','j',1,822,1258,-1.1)]
Z=1.28
pos={'new':[[x/1200,y/H,258*Z/1200,360*Z/H,a] for *_,x,y,a in NEW]}
R=random.Random(11);S=[]
# a tipped-out lot: thick in the middle, thinner at the edge, no two so near that their marks meet
cx,cy=640,1110
while len(S)<84:
  r=abs(R.gauss(0,1))*235;t=R.random()*math.tau;x,y=cx+r*1.12*math.cos(t),cy+r*math.sin(t)
  if not(130<x<1070 and 360<y<1690) or (x<520 and y<640):continue
  if any(math.hypot(x-a,y-b)<54 for a,b,*_ in S):continue
  S.append((x,y,R.random()*360,R.uniform(.88,1.12),R.choice(('#c9a466','#d2b075','#bd9558','#c8a870','#b98f52'))))
pos['seeds']=[[x/1200,y/H] for x,y,*_ in S]
def seed(x,y,a,z,c):
  fuzz=''.join(f'<path d="M{13*math.cos(q):.1f} {9.5*math.sin(q):.1f}L{15.5*math.cos(q+.12):.1f} {11.8*math.sin(q+.12):.1f}"/>' for q in [i*math.tau/22 for i in range(22)])
  return f'<g transform="translate({x+4:.1f} {y+6:.1f}) rotate({a:.0f}) scale({z*1.3:.2f})" opacity=".34" filter="url(#bl)"><path d="M-13 1C-13-7-4-10 4-9 10-8 14-3 13 1 12 7 4 10-3 9-9 8-13 6-13 1Z" fill="#3b3322"/></g><g transform="translate({x:.1f} {y:.1f}) rotate({a:.0f}) scale({z*1.3:.2f})"><g stroke="{c}" stroke-width="1" opacity=".55">{fuzz}</g><path d="M-14 1C-13-7-4-10 4-9 10-8 14-3 13 1 12 7 4 10-3 9-9 8-13 6-14 1Z" fill="{c}"/><path d="M-13 1C-13-7-4-10 4-9 10-8 14-3 13 1 12 7 4 10-3 9-9 8-13 6-13 1Z" fill="url(#sd)"/><path d="M-7 1C-6-4 3-5 7-1" fill="none" stroke="#6d4f22" stroke-opacity=".35" stroke-width="1.6"/></g>'
paper='<div style="position:absolute;left:62px;top:270px;width:1076px;height:1500px;transform:rotate(-.5deg);background:linear-gradient(120deg,#fdfdfb,#f1f1ec 60%,#e8e8e2);border-radius:2px;box-shadow:0 1px 1px rgba(6,16,10,.4),6px 12px 30px rgba(6,16,10,.3)"></div>'
svg='<svg width=1200 height=1842 style="position:absolute;inset:0"><defs><filter id=bl><feGaussianBlur stdDeviation="2.4"/></filter><radialGradient id=sd cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff" stop-opacity=".42"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#4b330f" stop-opacity=".5"/></radialGradient></defs>'+''.join(seed(*s) for s in S)+'</svg>'
LOT=('Mocha F1',G,'100 seeds','112080','94%','09/25','j',4,112,64,-2.2)
pos['packet']=[112/1200,64/H,258*1.34/1200,360*1.34/H,-2.2]
end='<div id=l></div>'
head='<meta charset=utf8>'+css+grain
open('new.html','w').write(head+''.join(pack(*p,z=Z) for p in NEW)+end)
open('lot.html','w').write(head+paper+pack(*LOT,z=1.34)+svg+end)
open('next.html','w').write(head+paper+end)
# the two ways she sees: a phone held over the sheet, with the sheet on its screen; and the glasses on the table among packets
ring=''.join(f'<circle cx="{x:.0f}" cy="{y:.0f}" r="25" fill="none" stroke="#1f6b43" stroke-width="6"/>' for x,y,*_ in S)
sheet=paper+pack(*LOT,z=1.34)+svg
look='<style>body{width:1200px;height:840px!important;overflow:hidden}.in{position:absolute;width:1200px;height:1842px;transform-origin:0 0}</style>'
open('phone.html','w').write(head+look+f'<div class=in style="transform:translate(-130px,-560px) scale(1.2)">{sheet}</div><div style="position:absolute;left:372px;top:58px;width:456px;height:900px;border-radius:64px;background:#101a15;box-shadow:0 2px 3px rgba(6,16,10,.5),0 40px 80px rgba(6,16,10,.5)"><div style="position:absolute;inset:16px;border-radius:50px;overflow:hidden;background:#24402f"><div class=in style="transform:scale(.3534)">{sheet}<svg width=1200 height=1842 style="position:absolute;inset:0">{ring}</svg></div></div><div style="position:absolute;left:178px;top:32px;width:100px;height:26px;border-radius:20px;background:#101a15"></div></div>')
rim='M118 96C190 66 330 62 420 88c26 8 34 28 32 58-8 118-62 190-174 190-104 0-160-62-172-176-3-32-4-54 12-64Z'
specs=f'<svg viewBox="0 0 1040 420" style="position:absolute;left:170px;top:250px;width:860px;overflow:visible"><defs><linearGradient id=gl x2=".7" y2="1"><stop stop-color="#f4faf6" stop-opacity=".62"/><stop offset=".45" stop-color="#cfe0d6" stop-opacity=".22"/><stop offset="1" stop-color="#8fb3a0" stop-opacity=".34"/></linearGradient><linearGradient id=fr y2="1" x2="0"><stop stop-color="#33423a"/><stop offset=".25" stop-color="#141d18"/><stop offset="1" stop-color="#0b110e"/></linearGradient><filter id=gs x="-20%" y="-20%" width="140%" height="160%"><feGaussianBlur stdDeviation="16"/></filter></defs><g filter="url(#gs)" opacity=".5" transform="translate(10 34)" fill="none" stroke="#06100a" stroke-width="42"><path d="{rim}"/><path d="{rim}" transform="matrix(-1 0 0 1 1040 0)"/></g><g fill="none" stroke="url(#fr)" stroke-linecap="round"><path d="M112 112 30 96M928 112l82-16" stroke-width="44"/><path d="M446 132c34-34 114-34 148 0" stroke-width="32"/></g><g fill="url(#gl)" stroke="url(#fr)" stroke-width="36" stroke-linejoin="round"><path d="{rim}"/><path d="{rim}" transform="matrix(-1 0 0 1 1040 0)"/></g><path d="M128 84C200 56 330 52 410 74M912 84c-72-28-202-32-282-10" fill="none" stroke="#fff" stroke-opacity=".24" stroke-width="5" stroke-linecap="round"/><path d="M168 246 292 110M206 276 340 120M700 246 824 110" stroke="#fff" stroke-opacity=".3" stroke-width="16" stroke-linecap="round"/><g><circle cx="74" cy="104" r="19" fill="#0a120e" stroke="#54665c" stroke-width="4"/><circle cx="74" cy="104" r="8" fill="#6fa78a"/><circle cx="70" cy="100" r="3" fill="#fff"/><circle cx="966" cy="104" r="9" fill="#f6fbf8"/></g></svg>'
seen='<div class=in style="transform:translate(-190px,-604px) scale(1.12)">'+''.join(pack(*p,z=Z) for p in NEW)+'</div>'
table='<div style="position:absolute;inset:0;background:#2f4d3d"></div>'
lens=lambda d,flip:f'<svg width=0 height=0 style="position:absolute"><clipPath id={d} clipPathUnits="userSpaceOnUse"><path d="{rim}" transform="translate(170 250) scale(.827){" matrix(-1 0 0 1 1040 0)" if flip else ""}"/></clipPath></svg><div style="position:absolute;inset:0;clip-path:url(#{d})">{table}{seen}</div>'
# more of the table round the glasses, so that they are whole in an upright picture too
wide='<style>body{position:absolute;left:169px;top:118px;overflow:visible!important}html{overflow:hidden}</style>'
open('glasses.html','w').write(head+look+wide+table.replace('inset:0','inset:-118px -169px')+f'<div style="position:absolute;inset:0;filter:blur(9px)">{seen}</div><div style="position:absolute;inset:-118px -169px;background:rgba(24,48,36,.34)"></div>'+specs.replace('<g fill="url(#gl)"','<g fill="none"').replace('</svg>','</svg>',1)+lens('le',0)+lens('re',1)+specs.replace('filter="url(#gs)" opacity=".5"','opacity="0"'))
json.dump(pos,open('pos.json','w'))
