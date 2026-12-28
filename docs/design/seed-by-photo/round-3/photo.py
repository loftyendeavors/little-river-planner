import json
P=[('Mocha F1','Hybrid greenhouse, large fruit','100 seeds','116529','99%','10/26',0,0,'j'),('Marmango F1','Hybrid greenhouse','15 seeds','110790','98%','10/25',0,1,'j'),('Kardinata F1','Indeterminate, large','25 seeds','65790','97%','10/26',0,2,'h'),
('Black Angel F1','Hybrid determinate','50 seeds','108246','86%','08/25',1,0,'j'),('Mocha F1','Hybrid greenhouse, large fruit','100 seeds','112080','94%','09/25',1,1,'j'),
('Mocha F1','Hybrid greenhouse, large fruit','50 seeds','116529','99%','10/26',2,0,'j'),('Kardinata F1','Indeterminate, large','100 seeds','65785','97%','10/26',2,1,'h'),('Black Angel F1','Hybrid determinate','25 seeds','108246','86%','08/25',2,2,'j'),
('Kardinata F1','Indeterminate, large','25 seeds','53616','96%','7/25',3,0,'h'),('','','','','','',3,1,'k')]
import random
def qr(seed,s):
  r=random.Random(seed);n=21;c=s/n;o=''
  for i in range(n):
    for j in range(n):
      def eye(a,b):
        x,y=i-a,j-b
        if 0<=x<7 and 0<=y<7: return x in(0,6) or y in(0,6) or (2<=x<=4 and 2<=y<=4)
        if -1<=x<=7 and -1<=y<=7: return False
        return None
      e=[v for v in (eye(0,0),eye(0,14),eye(14,0)) if v is not None]
      on=e[0] if e else r.random()<.48
      if on:o+=f'<rect x="{j*c:.2f}" y="{i*c:.2f}" width="{c+.15:.2f}" height="{c+.15:.2f}"/>'
  return f'<svg width="{s}" height="{s}" viewBox="0 0 {s} {s}" fill="#20251f">{o}</svg>'
tilt=[-1.4,1.0,-.6,.7,-1.2,-.8,1.5,.5,-1.1,1.9];bx=[36,326,616,906];h=''
pos=[]
for i,(n,k,s,l,g,d,c,r,t) in enumerate(P):
  x,y=bx[c]+[4,-3,2,0,5,-4,3,-2,0,4][i],212+r*446+[0,6,2,7,-2,-2,8,3,4,0][i];pos.append([x/1200,y/1600,258/1200,360/1600,tilt[i]])
  if t=='k': b=f'<div class="flap"></div><p class="hand">Black<br>Angel ’24</p>'
  elif t=='j': b=f'<div class="crimp"></div><div class="lab"><h2>{n}</h2><p>{k}</p><p class="b">{s}</p><p>Lot {l}</p></div><div class="low"><div><p class="g">Germ {g}</p><p>Tested {d}</p></div>{qr(i,66)}</div><div class="band"></div>'
  else: b=f'<div class="crimp"></div><div class="top"></div><div class="lab"><h2>{n}</h2><p>{k}</p><p class="b">{s}</p><p>Batch {l}</p></div><div class="low"><div><p class="g">Germ {g}</p><p>{d}</p></div><i class="bars"></i></div>'
  h+=f'<div class="pk {t}" style="left:{x}px;top:{y}px;transform:rotate({tilt[i]}deg)">{b}<s></s></div>'
cards=''.join(f'<div class="card" style="left:{bx[i]+2}px;top:{36+[0,5,-2,3][i]}px;transform:rotate({[-.6,.8,-.4,1][i]}deg)">{qr(50+i,96)}<b class="c{i}">{t}</b></div>' for i,t in enumerate(('Full','¾','½','¼')))
open('photo.html','w').write('''<meta charset=utf8><style>@font-face{font-family:Cav;src:url(node_modules/@fontsource/caveat/files/caveat-latin-600-normal.woff2)}@font-face{font-family:IS;src:url(FONT);font-weight:400 700}
body{margin:0;width:1200px;height:1600px;position:relative;overflow:hidden;background:#b9a88e;font-family:IS,sans-serif;color:#23291f}
#w{position:absolute;inset:0}#l{position:absolute;inset:0;background:radial-gradient(120% 110% at 24% 4%,rgba(255,252,240,.2),transparent 52%),radial-gradient(130% 120% at 45% 35%,transparent 55%,rgba(8,18,12,.42));mix-blend-mode:normal;pointer-events:none}
.pk{position:absolute;width:258px;height:360px;border-radius:3px;background:linear-gradient(100deg,#fdfcf8,#f4f2ea 45%,#fbfaf5 62%,#e9e6dc);box-shadow:0 1px 1px rgba(6,16,10,.4),5px 9px 12px rgba(6,16,10,.33),12px 24px 38px rgba(6,16,10,.24)}
.pk s{position:absolute;inset:0;border-radius:3px;background:linear-gradient(115deg,transparent 30%,rgba(255,255,255,.55) 41%,transparent 50%),linear-gradient(0deg,rgba(80,70,50,.13),transparent 18%),linear-gradient(90deg,rgba(80,70,50,.12),transparent 7%,transparent 92%,rgba(80,70,50,.18))}
.crimp{height:26px;border-bottom:1px solid #d5d1c4;background:repeating-linear-gradient(90deg,#efede4 0 3px,#e4e1d6 3px 5px)}
.lab{padding:20px 20px 0}h2{font-size:29px;line-height:32px;margin:0 0 4px;font-weight:650;letter-spacing:-.5px}p{margin:0;font-size:15.5px;line-height:22px;color:#4b5247}.b{color:#23291f;font-weight:600;margin-top:12px}
.low{position:absolute;left:20px;right:18px;bottom:46px;display:flex;justify-content:space-between;align-items:end}.g{font-weight:600;color:#23291f}.band{position:absolute;left:0;right:0;bottom:0;height:26px;background:#2b4a3c;border-radius:0 0 3px 3px}
.h .top{height:14px;background:#7a9a4a}.h h2{font-size:28px}.h .low{bottom:26px}.bars{width:82px;height:56px;background:repeating-linear-gradient(90deg,#20251f 0 2px,transparent 2px 5px,#20251f 5px 6px,transparent 6px 10px,#20251f 10px 13px,transparent 13px 15px)}
.k{background:linear-gradient(100deg,#c9a679,#bd9868 50%,#c8a578 65%,#ad8a5c)}.flap{height:64px;background:linear-gradient(#b8925f,#c39d6c);clip-path:polygon(0 0,100% 0,88% 100%,12% 100%);filter:drop-shadow(0 2px 1px rgba(60,40,15,.5))}.hand{font:600 58px/54px Cav;color:#2a2723;text-align:center;margin-top:46px;transform:rotate(-4deg)}
.card{position:absolute;width:254px;height:132px;background:#fff;border-radius:4px;display:flex;align-items:center;justify-content:space-around;box-shadow:0 1px 1px rgba(6,16,10,.35),3px 6px 10px rgba(6,16,10,.24)}.card b{font-size:54px;font-weight:650;letter-spacing:-1.5px;color:#13241c}.c1,.c2,.c3{font-size:80px!important}
.k s{background:linear-gradient(0deg,rgba(60,40,15,.16),transparent 18%),linear-gradient(90deg,rgba(60,40,15,.12),transparent 7%,transparent 92%,rgba(60,40,15,.2))}</style><svg id=w width=1200 height=1600><filter id=f x=0 y=0 width=100% height=100%><feTurbulence type=fractalNoise baseFrequency=".7" numOctaves=3 seed=4 /><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 .95  .5 0 0 0 -.19"/></filter><rect width=1200 height=1600 fill="#4d5d54"/><rect width=1200 height=1600 filter="url(#f)" opacity=".5"/></svg>'''.replace('FONT','node_modules/@fontsource-variable/instrument-sans/files/instrument-sans-latin-wght-normal.woff2')+cards+h+'<div id=l></div>')
json.dump(pos,open('pos.json','w'));print(pos)
