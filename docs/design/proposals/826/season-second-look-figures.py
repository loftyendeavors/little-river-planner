"""Corrected figures, behind season-second-look.html. Run from the repository root."""
import csv,math,statistics as st
B='docs/data/houses-climate-2026/'
es=lambda f:0.6108*math.exp(17.27*((f-32)/1.8)/((f-32)/1.8+237.3))
f=lambda x: float(x) if x not in('',None) else None
H={}
for r in csv.DictReader(open(B+'results/houses_daily_inside_outside.csv')):
    if not '2026-04-02'<=r['date']<='2026-11-12': continue
    H.setdefault(r['house'],[]).append({k:(v if k in('house','date') else f(v)) for k,v in r.items()})
import json
NV={'A':{},'B':{}}  # share of each night a vent or the louvers were open, in tenths, from the 2-minute samples
for t in open('docs/design/proposals/826/season-night-open.txt'):
    h,m,q=t.split()
    for k,c in enumerate(q):
        if c!='-': NV[h.upper()][f'2026-{m}-{k+(2 if m=="04" else 1):02d}']=1 if c=='X' else int(c)/10
P=[t.split(':') for t in open('docs/design/proposals/826/season-house-a-heat.txt').read().split()]; A={r['date']:r for r in H['A']}
dh={'2026-'+p[0]:float(p[1]) for p in P if '2026-'+p[0] in A}
THERM=2*1.977; sp=lambda d: 78 if d<'2026-05-11' else 72 if d<'2026-05-13' else 80 if d<'2026-06-12' else 74 if d<'2026-09-04' else 78
def share(d,to,lift=5):
    free=A[d]['omean']+lift; return 0 if to>=sp(d) else 1 if free>=to else (sp(d)-to)/(sp(d)-free)
dayh=lambda to:sum(h*share(d,to) for d,h in dh.items() if not '2026-09-10'<=d<='2026-09-25')
stray=lambda r:'2026-09-21'<=r['date']<='2026-11-12' and r['night']>66 and (r['h1h'] or 0)<2.5
def damp(h,vent,fix,warm=65,months=None):
    n=c=g=0; m={}
    for r in H[h]:
        if None in(r['night'],r['rhnight'],r['onight'],r['ornight']): continue
        T=r['night']; e=es(T)*r['rhnight']/100; eo=es(r['onight'])*r['ornight']/100; op=NV[h].get(r['date'],0)
        if fix and h=='A' and '2026-09-10'<=r['date']<='2026-09-25': T=max(T,r['onight']+11.8)
        if fix and h=='B' and stray(r): T=max(65,min(T,r['onight']+6)); op=0
        if vent:
            if e>eo: e=eo+(e-eo)*(1-.5*(1-op))      # only the part of the night the vents were shut can gain
            if r['onight']+5<T: c+=208*1.08*(T-r['onight'])*10*(1-op)/.82/1e5*1.977
        if warm>65 and '2026-07-20'<=r['date']<='2026-09-09': g+=.0125*10*max(0,warm-T)*THERM; T=max(T,warm)
        d=100*e/es(T)>=85; n+=d; k=r['date'][5:7]; m[k]=m.get(k,0)+d
    return n,c,g,m
def hot(h,s,wide):
    n=0
    for r in H[h]:
        m,o=r['max'],r['omax']
        if m is None or o is None: continue
        if m>90 and m>o: m=o+max(0,(m-o)-(3 if wide else 0))*(1-s)
        n+=m>90
    return n
if __name__=='__main__':
    for h in 'AB': print(h,'now',damp(h,0,0)[0],damp(h,0,0)[3],'\n  vent',damp(h,1,0)[0],round(damp(h,1,0)[1]),damp(h,1,0)[3],'fix',damp(h,0,1)[0],'both',damp(h,1,1)[0])
    print('A warm, vents on, nothing fixed',{w:(damp('A',1,0,w)[0],round(damp('A',1,0,w)[2])) for w in(65,68,70,72,74)},'vents off',{w:damp('A',0,0,w)[0] for w in(65,68,70,72,74)})
    print('day $',{t:round(dayh(t)*THERM) for t in(66,68,70,72,74,78)})
    print('hot',{h:[[hot(h,s,w) for w in(0,1)] for s in(0,.15,.25)] for h in('A','B','Glass')})
    d=[r for r in H['A'] if r['rhnight'] and r['rhnight']>=85]; print('A damp nights with vents or louvers open over half the night',sum(NV['A'].get(r['date'],0)>=.5 for r in d),'of',len(d)); d=[r for r in H['B'] if r['rhnight'] and r['rhnight']>=85]; print('B',sum(NV['B'].get(r['date'],0)>=.5 for r in d),'of',len(d))
# House A day heat: the loss model by month, never more than the heat it really burned while already at that temperature (2-minute samples)
CAP={66:[97,70,68,113,113,70,152,70],68:[97,69,59,99,98,60,151,70],70:[96,68,48,77,68,47,150,70],72:[96,65,36,51,38,42,150,69],74:[94,62,19,22,19,34,148,69]}
def daycap(to):
    m={}
    for d,h in dh.items():
        if not '2026-09-10'<=d<='2026-09-25': m[int(d[5:7])]=m.get(int(d[5:7]),0)+h*share(d,to)
    return sum(min(v,CAP[to][k-4]) for k,v in m.items())
def tables():
    R=lambda v:int(round(v,-1)); W=(65,68,70,72,74); SH=(0,.15,.25)
    gross=sum(.27*13/24*(r['night']-r['onight']) for r in H['B'] if stray(r)); over=sum(.27*13/24*(r['night']-max(65,min(r['night'],r['onight']+6))) for r in H['B'] if stray(r))
    return {'damp':{'A':[[[damp('A',v,f,w)[0] for w in W] for f in(0,1)] for v in(0,1)],'B':[[damp('B',v,f)[0] for f in(0,1)] for v in(0,1)]},'hot':{h:[[hot(h,s,w) for w in(0,1)] for s in SH] for h in('A','B','Glass')},
     'gas':{'A':R(sum(r['h1h'] or 0 for r in H['A'])*THERM),'B':R((sum(r['h1h'] or 0 for r in H['B'])+gross)*THERM)},'day':[0]+[R(daycap(t)*THERM) for t in(74,72,70,68,66)],'warm':[R(damp('A',1,0,w)[2]) for w in W],'stray':R(over*THERM),'ventgas':{h:R(damp(h,1,0)[1]) for h in 'AB'}}
if __name__=='__main__': print(tables())
