"""Three ideas found in other people's work, drawn with House A's own 2026 readings. Usage: build.py font.woff2 out.html"""
import base64,csv,json,math,sys
from datetime import datetime,timedelta
from pathlib import Path
import numpy as np, contourpy
from scipy.ndimage import gaussian_filter1d
H=Path(__file__).resolve().parent;D=json.loads((H.parent/'data.json').read_text())
L={}
for r in csv.DictReader(open(H.parents[3]/'data/houses-climate-2026/data/houses_ab_hourly_2026.csv')):
    if r['house']=='A' and r['temp_f'] and r['rh_pct']: L[datetime.fromisoformat(r['local_date'])+timedelta(hours=int(r['local_hour'])+(1 if r['local_date']<'2026-11-01' else 0))]=float(r['rh_pct'])
def T(x,y,s,z=13,w=600,f='#13241c',a='start',o=1): return f'<text x="{x:.1f}" y="{y:.1f}" font-size="{z}" font-weight="{w}" fill="{f}" text-anchor="{a}" opacity="{o}">{s}</text>'
def mono(p):
    n=len(p);d=[(p[i+1][1]-p[i][1])/((p[i+1][0]-p[i][0]) or 1) for i in range(n-1)];m=[d[0]]+[0 if d[i-1]*d[i]<=0 else 2/(1/d[i-1]+1/d[i]) for i in range(1,n-1)]+[d[-1]]
    s=f'M{p[0][0]:.1f} {p[0][1]:.1f}'
    for i in range(n-1):
        h=(p[i+1][0]-p[i][0])/3;s+=f'C{p[i][0]+h:.1f} {p[i][1]+m[i]*h:.1f} {p[i+1][0]-h:.1f} {p[i+1][1]-m[i+1]*h:.1f} {p[i+1][0]:.1f} {p[i+1][1]:.1f}'
    return s
# 1 the season as one field: day across, noon to noon down
def field(W=1160,Ht=430,l=78):
    big=W>600;r,t,b=(14 if big else 0),40,34;pw,ph=W-l-r,Ht-t-b;s0=datetime(2026,4,2,12);N=212
    A=np.array([L.get(s0+timedelta(hours=i),np.nan) for i in range(N*24)]);ok=~np.isnan(A);A[~ok]=np.interp(np.flatnonzero(~ok),np.flatnonzero(ok),A[ok])
    G=gaussian_filter1d(A,1.0).reshape(N,24);G=np.vstack([G.T,np.roll(G,-1,0).T[:1]]);G=gaussian_filter1d(G,3.0,axis=1)
    x=l+np.arange(N)/(N-1)*pw;y=t+np.arange(25)/24*ph;c=contourpy.contour_generator(x,y,G,fill_type='OuterOffset')
    B=[(0,60,'#f1e6c8'),(60,75,'#dbe7d3'),(75,85,'#aecfd3'),(85,92,'#5e98c6'),(92,101,'#1d4b82')];s=''
    for lo,hi,col in B:
        for pts,off in zip(*c.filled(lo,hi)):
            s+=f'<path fill="{col}" stroke="{col}" stroke-width=".8" fill-rule="evenodd" d="'+''.join('M'+'L'.join(f'{q[0]:.1f} {q[1]:.1f}' for q in pts[off[i]:off[i+1]])+'Z' for i in range(len(off)-1))+'"/>'
    for i in range(0,25,6):
        yy=t+i/24*ph;s+=f'<path d="M{l} {yy:.1f}H{l+pw}" stroke="#13241c" opacity=".13"/>'+T(0,yy+4,['Noon','6 pm','Midnight','6 am','Noon'][i//6],13,500,'#5d6c64')
    X=lambda d:l+(d-s0).total_seconds()/86400/(N-1)*pw
    for m,n in((5,'May'),(6,'June'),(7,'July'),(8,'August'),(9,'September'),(10,'October')):
        xx=X(datetime(2026,m,1,12));s+=f'<path d="M{xx:.1f} {t}V{t+ph}" stroke="#13241c" opacity=".13"/>'+(T(xx+4,Ht-10,n if big else n[0],13,500,'#5d6c64') if m<11 else '')
    def sun(d):
        n=d.timetuple().tm_yday;dc=math.radians(-23.44*math.cos(2*math.pi*(n+10)/365));h=math.degrees(math.acos((math.sin(math.radians(-.83))-math.sin(math.radians(41.6))*math.sin(dc))/(math.cos(math.radians(41.6))*math.cos(dc))))/15
        q=2*math.pi*(n-81)/364;e=(9.87*math.sin(2*q)-7.53*math.cos(q)-1.5*math.sin(q))/60;z=(13 if d<datetime(2026,11,1) else 12)-(75-70.4)/15-e;return z-h,z+h
    up=[];dn=[]
    for i in range(N):
        d=s0+timedelta(i);dn.append((x[i],t+(sun(d)[1]-12)/24*ph));up.append((x[i],t+(sun(d+timedelta(1))[0]+12)/24*ph))
    for q in(up,dn): s+='<path d="M'+'L'.join(f'{a:.1f} {b:.1f}' for a,b in q)+'" fill="none" stroke="#fff" stroke-width="2" opacity=".9"/>'
    s+=T(x[12],dn[12][1]-6,'Sunset',13,600,'#13241c')+T(x[12],up[12][1]+16,'Sunrise',13,600,'#13241c')
    xs=X(datetime(2026,8,28,0));s+=f'<path d="M{xs:.1f} {t-8}V{t+ph}" stroke="#c2410c" stroke-width="2"/>'+T(xs-8,t-14,'You saw leaf mold',13,700,'#c2410c','end')
    s+=T(X(datetime(2026,9,14)),t+.60*ph,'wet',18 if big else 13,700,'#fff','middle')+T(X(datetime(2026,5,14 if big else 16)),t+.56*ph,'damp',18 if big else 13,700,'#fff','middle')+T(X(datetime(2026,7,14)),t+.09*ph,'dry',18 if big else 13,700,'#13241c','middle')
    return f'<svg viewBox="0 0 {W} {Ht}" role="img" aria-label="Humidity in House A, every hour of the 2026 season">{s}</svg>',B
# 2 tonight as a tide
def tide(W,Ht,a,b):
    q=D['damp']['houses']['a'];P=[(p[0],p[4]) for p in q['pts'] if p[4]]+[(p[0],p[2]) for p in q['fc']];P=[p for p in P if a-1<=p[0]<=b+1]
    X=lambda h:(h-a)/(b-a)*W;Y=lambda v:Ht-46-(v-38)/(100-38)*(Ht-46-96);now=21+10/60;big=W>600
    st=''.join(f'<stop offset="{i/60:.3f}" stop-color="{c}"/>' for i in range(61) for c in [(lambda k:'#%02x%02x%02x'%tuple(round(u+(v-u)*k) for u,v in zip((13,28,48),(74,128,170))))(max(0,min(1,(math.sin(((now+a+(b-a)*i/60)%24-6.6)/13.2*math.pi)*.95 if 6.6<=(now+a+(b-a)*i/60)%24<=19.8 else 0))))])
    pts=[(X(h),Y(v)) for h,v in P];d=mono(pts);area=d+f'L{pts[-1][0]:.1f} {Ht}L{pts[0][0]:.1f} {Ht}Z';yl=Y(85)
    past=[p for p in pts if p[0]<=X(0)+.1]
    s=f'<defs><linearGradient id="sky{W}">{st}</linearGradient><clipPath id="up{W}"><rect width="{W}" height="{yl:.1f}"/></clipPath><clipPath id="pa{W}"><rect width="{X(0):.1f}" height="{Ht}"/></clipPath></defs><rect width="{W}" height="{Ht}" fill="url(#sky{W})"/><path d="{area}" fill="#fff" opacity=".1"/><path d="{area}" fill="#8fc2ff" opacity=".5" clip-path="url(#up{W})"/><path d="M0 {yl:.1f}H{W}" stroke="#8fc2ff" stroke-width="1.5"/>'
    s+=f'<path d="{d}" fill="none" stroke="#fff" stroke-width="4" opacity=".5" stroke-linecap="round"/><path d="{d}" fill="none" stroke="#fff" stroke-width="4" clip-path="url(#pa{W})" stroke-linecap="round"/>'
    def ck(h):
        v=(now+h)%24;hh=int(v);mm=int(round((v-hh)*60/10)*10);hh,mm=(hh+1,0) if mm==60 else (hh,mm);return f'{(hh-1)%12+1}{":%02d"%mm if mm else ""} {"am" if hh%24<12 else "pm"}'
    for i in range(1,len(P)):
        (h0,v0),(h1,v1)=P[i-1],P[i]
        if (v0<85)!=(v1<85):
            h=h0+(85-v0)/(v1-v0)*(h1-h0)
            if a+1<h<b-1: s+=f'<circle cx="{X(h):.1f}" cy="{yl:.1f}" r="5" fill="#fff"/>'+T(X(h)+(10 if v1<85 else -10),(yl+20 if v1<85 else yl-12),('Dry ' if v1<85 else 'Damp ')+ck(h),13,700,'#fff','start' if v1<85 else 'end')
    lo=min((p for p in P if a+2<p[0]<b-2),key=lambda p:p[1]);hi=max((p for p in P if p[0]<-20 or p[0]>0),key=lambda p:p[1])
    if big: s+=T(X(lo[0]),Y(lo[1])+24,f'{round(lo[1])}% low, {ck(lo[0])}',13,600,'#fff','middle')
    hi=max((p for p in P if p[0]>0),key=lambda p:p[1]);
    if big: s+=T(X(hi[0]),Y(hi[1])-12,f'{round(hi[1])}% peak, {ck(hi[0])}',13,600,'#fff','middle')
    nv=[p for p in P if p[0]<=0][-1][1];s+=f'<circle cx="{X(0):.1f}" cy="{Y(nv):.1f}" r="8" fill="#ff7a45" stroke="#fff" stroke-width="3"/>'
    s+=T(24,44,f'{round(nv)}%',32,700,'#fff')+T(24+78,44,'damp and rising',18,600,'#fff')+T(24,66,'House A, humidity',13,500,'#fff',o=.8)+T(W-12,yl+18,'Damp above 85%',13,600,'#cfe4ff','end')
    for k in range(math.ceil((a+now)/6)*6,int(b+now)+1,6):
        if X(k-now)>24 and X(k-now)<W-24: s+=T(X(k-now),Ht-16,{0:'Midnight',6:'6 am',12:'Noon',18:'6 pm'}[k%24],13,500,'#fff','middle',.8)
    return f'<svg viewBox="0 0 {W} {Ht}" role="img" aria-label="House A humidity as a tide">{s}</svg>'
f,B=field();fs,_=field(326,300,54);R=D['risk']['damp']['a']
lev=lambda v:('High','bad') if v>=10 else ('Medium','warn') if v>=7 else ('Low','good')
def nights(v): return ''.join(f'<li class="{lev(x)[1]}"><span>{n}</span><b>{lev(x)[0]}</b><em>{x:.1f} h</em></li>' for n,x in zip(('Tonight','Sun','Mon','Tue','Wed'),[R['now']]+v[:4]))
pos=lambda v:max(2,min(98,v/15*100))
html=f'''<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Climate: ideas from elsewhere</title><style>
@font-face{{font-family:IS;font-weight:400 700;src:url(data:font/woff2;base64,{base64.b64encode(Path(sys.argv[1]).read_bytes()).decode()})}}
*{{box-sizing:border-box;margin:0}}body{{background:#eff1ee;color:#13241c;font:500 15px/1.45 IS,system-ui,sans-serif;font-variant-numeric:tabular-nums}}main{{max-width:1240px;margin:auto;padding:32px 16px 48px;display:grid;gap:40px}}
h1{{font-size:32px;letter-spacing:-.03em;line-height:1.15}}h2{{font-size:24px;letter-spacing:-.026em;line-height:1.2}}header p,.s p{{max-width:72ch;color:#3c4c44;margin-top:4px}}a{{color:inherit}}svg{{display:block;width:100%;height:auto;font-family:IS,system-ui}}
section{{display:grid;gap:16px;min-width:0}}.card{{background:#fff;border-radius:20px;box-shadow:0 1px 2px rgb(19 36 28/.06),0 6px 20px rgb(19 36 28/.07);overflow:hidden;min-width:0}}.pad{{padding:20px 24px}}
.key{{display:flex;flex-wrap:wrap;gap:8px 16px;margin-top:12px;font-size:13px;color:#5d6c64}}.key i{{display:inline-block;width:12px;height:12px;border-radius:4px;margin-right:6px;vertical-align:-1px}}
.two{{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:12px}}.lv{{font-size:56px;font-weight:700;letter-spacing:-.045em;line-height:1}}.lab{{font-size:13px;color:#5d6c64}}.tr{{position:relative;display:grid;grid-template-columns:7fr 3fr 5fr;gap:4px;margin:34px 0 8px}}.tr span{{height:14px;border-radius:7px}}.tr i{{position:absolute;top:-6px;width:26px;height:26px;margin-left:-13px;border-radius:50%;background:#fff;border:7px solid #13241c}}.tn{{display:grid;grid-template-columns:7fr 3fr 5fr;gap:4px;font-size:13px;color:#5d6c64}}
.why{{margin-top:20px;padding-top:16px;border-top:1px solid #e2e7e3}}.why b{{display:block;font-size:18px;letter-spacing:-.02em}}
ul{{list-style:none;padding:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:4px;margin-top:8px}}li{{display:grid;gap:2px;padding:12px;border-radius:12px;color:#fff}}li span,li em{{font-size:13px;font-style:normal;opacity:.92}}li b{{font-size:18px;letter-spacing:-.02em}}.bad{{background:#b3342c}}.warn{{background:#94600a}}.good{{background:#1c7a4b}}h3{{font-size:15px}}h3+ul{{margin-bottom:20px}}
@media(max-width:760px){{main{{gap:32px;padding-top:20px}}.two{{grid-template-columns:minmax(0,1fr)}}h1{{font-size:24px}}h2{{font-size:18px}}.wide{{display:none}}.pad{{padding:16px}}li{{padding:8px 6px}}li b{{font-size:13px}}li span,li em{{font-size:11px}}}}@media(min-width:761px){{.slim{{display:none}}}}
</style></head><body><main><header><h1>Three ideas from elsewhere, with House A’s readings</h1><p>Sketches to react to. Each takes one thing from work I found and draws it with your 2026 numbers. The night shown is August 21.</p></header>
<section><div class="s"><h2>1. The whole season as one picture</h2><p>After <a href="https://weatherspark.com/y/150293/Average-Weather-in-Cape-Cod-Massachusetts-United-States-Year-Round#Figures-ColorTemperature">Weather Spark’s Cape Cod page</a>. Days run across and hours run down, with midnight in the middle. Color is humidity, smoothed over about a week.</p></div><div class="card pad"><div class="wide">{f}</div><div class="slim">{fs}</div><p class="key">Humidity in House A{''.join(f'<span><i style="background:{c}"></i>{n}</span>' for (_,_,c),n in zip(B,('Under 60%','60 to 75%','75 to 85%','85 to 92%, damp','Over 92%, wet')))}</p></div></section>
<section><div class="s"><h2>2. Tonight as a tide</h2><p>After <a href="https://apps.apple.com/app/id1406371071">Tide Guide</a>, which won an Apple Design Award this year. The sky follows the hour, and the times that matter are written on the curve.</p></div><div class="card wide">{tide(1200,400,-38,14)}</div><div class="card slim">{tide(390,320,-14,14)}</div></section>
<section><div class="s"><h2>3. Risk first, then why, then the nights ahead</h2><p>After <a href="https://avalanche.ca">avalanche forecasts</a> and <a href="https://support.ouraring.com/hc/en-us/articles/45979919957395">Oura’s Cumulative Stress</a>. Both turn a slow build-up into one word.</p></div><div class="two"><div class="card pad"><p class="lab">Leaf mold risk, House A</p><p class="lv" style="color:#b3342c">High</p><div class="tr"><span style="background:#cfe5d8"></span><span style="background:#ecd9b4"></span><span style="background:#edc4bf"></span><i style="left:{pos(R['now']):.1f}%"></i></div><div class="tn"><span>Low</span><span>Medium</span><span>High</span></div><div class="why"><b>Damp {R['now']:.1f} hours a day for two weeks</b><span class="lab">Nine of them between 9 pm and 9 am. High starts at 10.</span></div></div>
<div class="card pad"><h3>If the nights stay damp</h3><ul>{nights(R['as'])}</ul><h3>If you heat and vent, 9 pm to 9 am</h3><ul>{nights(R['dry'])}</ul><p class="lab">Worked out from the last seven days, not a forecast.</p></div></div></section></main></body></html>'''
Path(sys.argv[2]).write_text(html)
