"""The figures behind season-round-7.html. Run from the repository root: python3 docs/design/proposals/826/season-round-7-figures.py"""
import csv,math,statistics as st
B='docs/data/houses-climate-2026/'
es=lambda f:0.6108*math.exp(17.27*((f-32)/1.8)/((f-32)/1.8+237.3))
f=lambda x: float(x) if x not in('',None) else None
H={}
for r in csv.DictReader(open(B+'results/houses_daily_inside_outside.csv')):
    if not '2026-04-02'<=r['date']<='2026-11-12': continue
    H.setdefault(r['house'],[]).append({k:(v if k in('house','date') else f(v)) for k,v in r.items()})
import json
# --- House A's heater hours by day (DIF and DAY stages), from the climate archive's 2-minute samples: day, hours by day, hours by night, °F before the heat came on
P=[t.split(':') for t in open('docs/design/proposals/826/season-round-7-house-a-heat.txt').read().split()]; A={r['date']:r for r in H['A']}
dh={'2026-'+p[0]:float(p[1]) for p in P if '2026-'+p[0] in A}
THERM=2*1.977; sp=lambda d: 78 if d<'2026-05-11' else 72 if d<'2026-05-13' else 80 if d<'2026-06-12' else 74 if d<'2026-09-04' else 78
def share(d,to=68,lift=5):  # the share of a day's heat a lower day set point saves: heat goes with how far the set point is over what the house holds unheated
    free=A[d]['omean']+lift; return 1 if free>=to else (sp(d)-to)/(sp(d)-free)
day=sum(h*share(d) for d,h in dh.items() if not '2026-09-10'<=d<='2026-09-25')
# --- damp nights: a vent open a little (208 cfm more, one air change an hour of a 26 x 48 ft house 10 ft high) clears half the extra damp
stray=lambda r:'2026-09-21'<=r['date']<='2026-11-12' and r['night']>66 and (r['h1h'] or 0)<2.5
def damp(h,vent,fix,warm=0):  # warm: House A's night set point at 72 °F, July 20 to September 9
    n=0;c=0
    for r in H[h]:
        if None in(r['night'],r['rhnight'],r['onight'],r['ornight']): continue
        T=r['night']; e=es(T)*r['rhnight']/100; eo=es(r['onight'])*r['ornight']/100
        if fix and h=='A' and '2026-09-10'<=r['date']<='2026-09-25': T=max(T,r['onight']+11.8)
        if fix and h=='B' and stray(r): T=max(65,min(T,r['onight']+6))
        if vent:
            if e>eo: e=(e+eo)/2
            if r['onight']+5<T: c+=208*1.08*(T-r['onight'])*10/.82/1e5*1.977
        if warm and '2026-07-20'<=r['date']<='2026-09-09': T=max(T,72)
        n+=min(100,100*e/es(T))>=85
    return n,c
def hot(h,shade,wide):
    n=0
    for r in H[h]:
        m,o=r['max'],r['omax']
        if m is None or o is None: continue
        if m>90 and m>o: m=o+(m-o)*(.75 if shade else 1)*(.75 if wide else 1)
        n+=m>90
    return n
R=lambda v:round(v,-1)
gross=sum(.27*13/24*(r['night']-r['onight']) for r in H['B'] if stray(r)); over=sum(.27*13/24*(r['night']-max(65,min(r['night'],r['onight']+6))) for r in H['B'] if stray(r))
D={'damp':{'A':[[[damp('A',v,f,w)[0] for w in(0,1)] for f in(0,1)] for v in(0,1)],'B':[[damp('B',v,f)[0] for f in(0,1)] for v in(0,1)]},'hot':{h:[[hot(h,s,w) for w in((0,1) if h=='B' else (0,))] for s in(0,1)] for h in('A','B','Glass')},
 'gas':{'A':R(sum(r['h1h'] or 0 for r in H['A'])*THERM),'B':R((sum(r['h1h'] or 0 for r in H['B'])+gross)*THERM)},'day':R(day*THERM),'stray':R(over*THERM),'warm':R(sum(.0125*10*max(0,72-r['night']) for r in H['A'] if '2026-07-20'<=r['date']<='2026-09-09' and r['night'])*THERM),'ventgas':{h:R(damp(h,1,1)[1]) for h in 'AB'}}
print(json.dumps(D,indent=1))
