import json,base64,glob
from playwright.sync_api import sync_playwright
INK='#36453d'; BLUE='#1f5a99'; FLOOR='#eff1ee'
C=[('Radish','6 in between rows, 3 in in the row',42,3,6,3,[2,2,2],'#1f453a',None),
   ('Lettuce','12 in between rows, 10 in in the row',42,4,12,10,'mid','#97b076',None),
   ('Tomato','48 in between rows, 16 in in the row',60,2,48,16,'pair','#c4866a',None)]
W=352
def rows(top,n,sp): a=(top-(n-1)*sp)/2; return [a+i*sp for i in range(n)]
def tapes(R,sp,t):
    if t=='mid': return [(R[i]+sp/2,sp/2) for i in range(len(R)-1)]
    if t=='pair': return [(r+d,4) for r in R for d in(-4,4)]
    return [(r+o,o) for r,o in zip(R,t)]
def T(x,y,s,c=INK,a='middle',extra=''): return f'<text x="{x}" y="{y}" text-anchor="{a}" fill="{c}" {extra}>{s}</text>'
def arr(x1,y1,x2,y2):
    if y1==y2: h=f'M{x1+4} {y1-3}L{x1} {y1}L{x1+4} {y1+3}M{x2-4} {y1-3}L{x2} {y1}L{x2-4} {y1+3}'
    else: h=f'M{x1-3} {y1+4}L{x1} {y1}L{x1+3} {y1+4}M{x1-3} {y2-4}L{x1} {y2}L{x1+3} {y2-4}'
    return f'<path d="M{x1} {y1}L{x2} {y2}{h}" stroke="{INK}" stroke-width="1.25" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'
def plate(h,body,i): return f'<svg width="{W}" height="{h}" viewBox="0 0 {W} {h}"><defs><clipPath id="p{i}"><rect width="{W}" height="{h}" rx="12"/></clipPath><linearGradient id="f{i}"><stop offset="0" stop-color="{FLOOR}" stop-opacity="0"/><stop offset="1" stop-color="{FLOOR}"/></linearGradient><filter id="s{i}" x="-5%" y="-10%" width="110%" height="125%"><feDropShadow dx="0" dy="1" stdDeviation="1" flood-color="#13241c" flood-opacity=".13"/></filter></defs><g clip-path="url(#p{i})"><rect width="{W}" height="{h}" fill="{FLOOR}"/>{body}</g></svg>'
uid=0
def lying(c):
    global uid; uid+=1; name,sub,top,n,sp,ir,t,col,_=c; H=138; y0=24; bh=102; k=bh/top; x0=48; x1=W-46; R=rows(top,n,sp); Y=lambda v:y0+v*k
    g=f'<rect x="{x0}" y="{y0}" width="{x1-x0+20}" height="{bh}" rx="8" fill="#fff" filter="url(#s{uid})"/>'
    r=max(1.6,min(ir,sp)*k*.43); st=ir*k; clip=f'<clipPath id="b{uid}"><rect x="{x0}" y="0" width="{x1-x0+20}" height="{H}"/></clipPath>'; g+=clip+f'<g clip-path="url(#b{uid})">'
    first=x0+max(r+4,st/2)
    for v in R:
        g+=f'<line x1="{x0+4}" x2="{x1+20}" y1="{Y(v)}" y2="{Y(v)}" stroke="{col}" stroke-width="1.5" opacity=".35"/>'
        x=first
        while x<x1+30: g+=f'<circle cx="{x:.2f}" cy="{Y(v):.2f}" r="{r:.2f}" fill="{col}"/>'; x+=st
    g+='</g>'
    ts=tapes(R,sp,t)
    for y,o in ts: g+=f'<line x1="{x0-12}" x2="{x1+20}" y1="{Y(y)}" y2="{Y(y)}" stroke="{BLUE}" stroke-width="1.75"/>'
    g+=f'<rect x="{x1-14}" y="{y0-4}" width="34" height="{bh+10}" fill="url(#f{uid})"/><rect x="{x1+19}" y="0" width="60" height="{H}" fill="{FLOOR}"/>'
    for y,o in ts: g+=f'<circle cx="{x0-13}" cy="{Y(y)}" r="4.5" fill="{BLUE}" stroke="{FLOOR}" stroke-width="2"/>'+T(x0-21,Y(y)+4,f'{o:g} in' if abs(o)<10 else f'{o:g}',BLUE,'end')
    # arrows
    a=first+st*(1 if st>20 else 6); b=a+st
    if st>=14: g+=arr(a,14,b,14)+T(b+6,18,f'{ir} in',INK,'start')
    else: g+=f'<path d="M{a-10} 14L{a} 14M{a-4} 11L{a} 14L{a-4} 17M{b+10} 14L{b} 14M{b+4} 11L{b} 14L{b+4} 17" stroke="{INK}" stroke-width="1.25" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'+T(b+15,18,f'{ir} in',INK,'start')
    ax=x1+16; g+=arr(ax,Y(R[0]),ax,Y(R[1]))+T(ax+6,(Y(R[0])+Y(R[1]))/2+4,f'{sp} in',INK,'start')
    return plate(H,g,uid)
def endon(c):
    global uid; uid+=1; name,sub,top,n,sp,ir,t,col,_=c; H=138; x0=24; w=W-48; k=w/top; R=rows(top,n,sp); X=lambda v:x0+v*k; s=84
    g=f'<path d="M{x0-10} {H+4}L{x0-4} {s+6}Q{x0-3} {s} {x0+4} {s}L{x0+w-4} {s}Q{x0+w+3} {s} {x0+w+4} {s+6}L{x0+w+10} {H+4}Z" fill="#fff" filter="url(#s{uid})"/>'
    r=max(6,min(min(ir,sp)*k*.45,34))
    for v in R: g+=f'<path d="M{X(v)-r} {s}A{r} {min(r*1.15,46)} 0 0 1 {X(v)+r} {s}Z" fill="{col}"/>'
    for y,o in tapes(R,sp,t): g+=f'<circle cx="{X(y)}" cy="{s}" r="5" fill="{BLUE}" stroke="#fff" stroke-width="2"/>'+T(X(y),s+21,f'{o:g} in',BLUE)
    g+=arr(X(R[0]),20 if sp*k>40 else 30,X(R[1]),20 if sp*k>40 else 30)+T((X(R[0])+X(R[1]))/2,14 if sp*k>40 else 24,f'{sp} in'); return plate(H,g,uid)
def bands(c):
    global uid; uid+=1; name,sub,top,n,sp,ir,t,col,_=c; H=138; x0=12; w=W-24; k=w/top; y0=22; bh=76; R=rows(top,n,sp); X=lambda v:x0+v*k; yb=y0+bh
    g=f'<rect x="{x0}" y="{y0}" width="{w}" height="{bh}" rx="8" fill="#fff" filter="url(#s{uid})"/>'
    r=max(4,min(min(ir,sp)*k*.36,14)); st=max(7,min(ir*k,34)); m=y0+bh/2
    for v in R:
        g+=f'<rect x="{X(v)-r}" y="{y0}" width="{2*r}" height="{bh}" fill="{col}"/>'; q=-4.5
        while q<5: 
            y=m+q*st
            if y0+3<y<yb-3: g+=f'<circle cx="{X(v)}" cy="{y}" r="2" fill="#fff"/>'
            q+=1
    for y,o in tapes(R,sp,t): g+=f'<line x1="{X(y)}" x2="{X(y)}" y1="{y0}" y2="{yb+13}" stroke="{BLUE}" stroke-width="2"/><circle cx="{X(y)}" cy="{yb+13}" r="5" fill="{BLUE}" stroke="{FLOOR}" stroke-width="2"/>'+T(X(y),yb+32,f'{o:g} in',BLUE)
    a,b=X(R[0]),X(R[1]); mid=(a+b)/2; g+=arr(a,12,mid-20 if b-a>60 else b,12).replace('','') if False else arr(a,12,b,12)+f'<rect x="{mid-16}" y="4" width="32" height="15" fill="{FLOOR}"/>'+T(mid,16,f'{sp} in'); return plate(H,g,uid)
OP=[('1','The bed lying down, to scale','Rows run along the bed, as on the Map and in the field. Every plant at its true spacing.',lying),('2','The bed from its end','Drip lines on the soil between the rows. Cannot show spacing in the row.',endon),('3','As now, with rows as solid strips','Same view as round 8; a white dot a plant. Not to scale along the row.',bands)]
h='<div style="display:grid;grid-template-columns:repeat(3,352px);gap:20px 28px">'+''.join(f'<h3 style="margin:0;font:700 18px IS">{c[0]}</h3>' for c in C)
for no,t,d,f in OP: h+=f'<div style="grid-column:1/4;margin-top:12px"><b style="font:700 24px IS">{no}. {t}</b><div style="font:500 15px IS;color:#36453d;margin-top:4px">{d}</div></div>'+''.join(f'<div>{f(c)}</div>' for c in C)
h+='</div>'
import base64,glob
font=glob.glob('/tmp/lrf-work/scratch/node_modules/@fontsource-variable/instrument-sans/files/*latin-wght-normal.woff2')[0]
open('o.html','w').write(f"<style>@font-face{{font-family:IS;src:url(data:font/woff2;base64,{base64.b64encode(open(font,'rb').read()).decode()});font-weight:400 700}}body{{margin:0;padding:32px;background:#fff;font-family:IS;color:#13241c}}svg text{{font:600 11px IS}}svg{{display:block}}</style>"+h)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox']); g=b.new_page(viewport={'width':1176,'height':800},device_scale_factor=2); g.goto('file:///tmp/opt/o.html'); g.wait_for_timeout(400); g.screenshot(path='Crop-card-plants-three-ways.png',full_page=True); b.close()
