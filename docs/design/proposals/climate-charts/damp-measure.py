# Which measure of damp fits House A's 2026 outbreak. Run from the repository's root.
import csv,math
from datetime import datetime,timedelta,date
D='docs/data/houses-climate-2026/data/'
def es(f): c=(f-32)/1.8; return 6.112*math.exp(17.62*c/(243.12+c))
def dew(f,rh): g=math.log(rh/100*es(f)/6.112); return 243.12*g/(17.62-g)*1.8+32
L={'A':{},'B':{}}
for r in csv.DictReader(open(D+'houses_ab_hourly_2026.csv')):
    if r['temp_f'] and r['rh_pct']:
        L[r['house']][datetime.fromisoformat(r['local_date'])+timedelta(hours=int(r['local_hour'])+(1 if r['local_date']<'2026-11-01' else 0))]=(float(r['temp_f']),float(r['rh_pct']))
def day(h,d,f):   # noon to noon, so a night is whole
    s=datetime(d.year,d.month,d.day,12); v=[L[h].get(s+timedelta(hours=i)) for i in range(24)]; v=[x for x in v if x]
    return (f(v),len(v))
hrs=lambda c:(lambda v:sum(1 for t,r in v if c(t,r)))
def longest(v):
    b=n=0
    for t,r in v: n=n+1 if r>=85 else 0; b=max(b,n)
    return b
M={'damp85 h':hrs(lambda t,r:r>=85 and 50<=t<=90),'damp85 at 65-80F h':hrs(lambda t,r:r>=85 and 65<=t<=80),'rh90 h':hrs(lambda t,r:r>=90),'rh95 h':hrs(lambda t,r:r>=95),'within 2F of dew h':hrs(lambda t,r:t-dew(t,r)<2),'within 3F of dew h':hrs(lambda t,r:t-dew(t,r)<3),'longest damp':longest,'dry (<75%) h':hrs(lambda t,r:r<75)}
days=[date(2026,4,2)+timedelta(i) for i in range(224)]
for off in (0,):
  for n,f in M.items():
    ser={h:[day(h,d,f)[0] for d in days] for h in 'AB'}
    for w in (1,7,14):
        R={h:[(days[i],sum(ser[h][max(0,i-w+1):i+1])/w) for i in range(w-1,len(days))] for h in 'AB'}
        g=lambda h,a,b:[x for d,x in R[h] if a<=d<=b]
        sight=max(g('A',date(2026,8,17),date(2026,8,27))); before=max(g('A',date(2026,4,15),date(2026,8,12))); sep=max(g('A',date(2026,9,1),date(2026,9,20))); b=max(x for d,x in R['B'])
        first=next((d for d,x in R['A'] if x>before and d>date(2026,8,12)),None)
        print(f"{n:22s} w{w:2d} A before Aug13 max {before:5.1f} | Aug17-27 max {sight:5.1f} | Sep1-20 max {sep:5.1f} | B season max {b:5.1f} | first above earlier max {first}")
mon=lambda h,f:{m:round(sum(day(h,d,f)[0] for d in days if d.month==m)/sum(1 for d in days if d.month==m),1) for m in range(4,12)}
for n in('damp85 h','within 2F of dew h','within 3F of dew h','rh95 h'): print(n,'A',mon('A',M[n]),'B',mon('B',M[n]))
print('-----')
def run(h,off,lo,hi,w=14):
    f=lambda v:sum(1 for t,r in v if r+off>=85 and lo<=t<=hi)
    s=[day(h,d,f)[0] for d in days]; c=[day(h,d,f)[1] for d in days]
    o=[]
    for i in range(w-1,len(days)):
        n=sum(c[i-w+1:i+1]); o.append((days[i],24*sum(s[i-w+1:i+1])/n if n>=24*w*.7 else None))
    return o
def spells(R,k):
    o=[];a=None;p=None
    for d,x in R:
        if x is not None and x>=k: a=a or d; p=d
        elif a: o.append((str(a)[5:],str(p)[5:]));a=None
    if a:o.append((str(a)[5:],str(p)[5:]))
    return o
for h in 'AB':
    for off in(-4,0,4):
        R=run(h,off,50,90); mx=max((x,d) for d,x in R if x is not None)
        print(h,'sensor',off,'peak %.1f h/day on %s'%(mx[0],str(mx[1])[5:]),{k:spells(R,k) for k in(8,10,12)})
R=dict(run('A',0,50,90)); print([(str(d)[5:],round(R[d],1)) for d in days if d in R and R[d] and d.day in(1,8,15,22,29)])
