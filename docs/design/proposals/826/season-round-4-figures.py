# Where the figures in season-round-4.html come from: three houses, April 2 to November 12, 2026.
import datetime as dt
import csv,math,statistics as st
B='docs/data/houses-climate-2026/'  # run from the repository's root
es=lambda f:0.6108*math.exp(17.27*((f-32)/1.8)/((f-32)/1.8+237.3))
f=lambda x: float(x) if x not in('',None) else None
H={}
for r in csv.DictReader(open(B+'results/houses_daily_inside_outside.csv')):
    if not '2026-04-02'<=r['date']<='2026-11-12': continue
    H.setdefault(r['house'],[]).append({k:(v if k in('house','date') else f(v)) for k,v in r.items()})
# --- morning heat, real local time, half hours from midnight (climate archive, 2-minute samples)
A={6:"19 26 23 33 33 38 41 43 64 76 75 75 89 81 60 30",7:"18 12 22 18 25 25 29 24 69 90 94 94 94 89 70 30",8:"8 13 10 17 12 19 15 23 60 84 89 86 87 82 80 60",9:"54 55 50 51 50 49 48 50 68 93 91 92 91 91 93 91",10:"25 27 27 28 28 29 28 29 52 67 60 63 64 62 62 58",11:"29 29 24 31 27 28 48 65 60 59 62 57 62 58 61 56"}
SR={4:6.05,5:5.38,6:5.11,7:5.32,8:5.82,9:6.34,10:6.87,11:6.4}; days={6:25,7:31,8:31,9:30,10:31,11:12}; start={6:4,7:4,8:4,9:4,10:4,11:3}
gross=net=0
for m,s in A.items():
    p=[int(x)/100 for x in s.split()]; base=sum(p[:int(start[m]*2)-1])/(int(start[m]*2)-1); e=SR[m]-1
    for i in range(int(start[m]*2),16):
        w=max(0,min(e,(i+1)/2)-i/2); gross+=days[m]*w*p[i]; net+=days[m]*w*max(0,p[i]-base)
print('Heat 1 from the 4 am rise to an hour before sunrise: gross',round(gross),'h; over the night rate',round(net),'h = $',round(net*3.954))
# --- damp nights: a vent open a little clears half the extra damp (one air change an hour becomes two)
K=.5; S=.25
def rh2(r):
    ei=es(r['night'])*r['rhnight']/100; eo=es(r['onight'])*r['ornight']/100
    return min(100,(eo+(1-K)*(ei-eo))/es(r['night'])*100) if ei>eo else r['rhnight']
hi2=lambda r: r['omax']+(r['max']-r['omax'])*(1-S) if r['max']>90 and r['max']>r['omax'] else r['max']
wk=lambda d:(lambda x:x-dt.timedelta(x.weekday()))(dt.date.fromisoformat(d))
D={}; weeks=sorted({wk(r['date']) for r in H['A']})
for h,a in H.items():
    W={w:[] for w in weeks}
    for r in a: W[wk(r['date'])].append(r)
    o={}
    for key,now,then,bad in(('damp',lambda r:r['rhnight'],rh2,lambda v:v>=85),('hot',lambda r:r['max'],hi2,lambda v:v>90)):
        rows=[]; ok=lambda r:None not in((r['night'],r['rhnight'],r['onight'],r['ornight']) if key=='damp' else (r['max'],r['omax']))
        for i,w in enumerate(weeks):
            pool=[r for j in range(max(0,i-1),min(len(weeks),i+2)) for r in W[weeks[j]] if ok(r)]; own=[r for r in W[w] if ok(r)]
            if len(pool)<6: rows.append(None); continue
            rows.append([round(st.median(map(now,pool)),1),round(st.median(map(then,pool)),1),len(own),sum(bad(now(r)) for r in own),sum(bad(then(r)) for r in own)])
        if any(rows): o[key]=rows; print(h,key,sum(x[3] for x in rows if x),'->',sum(x[4] for x in rows if x),'missing weeks',rows.count(None))
    D[h]=o
