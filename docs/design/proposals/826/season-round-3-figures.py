# Where the figures in season-round-3.html come from: House A, April 2 to November 12, 2026.
import csv,math,statistics as st,datetime as dt
B='docs/data/houses-climate-2026/'  # run from the repository's root
es=lambda f:0.6108*math.exp(17.27*((f-32)/1.8)/((f-32)/1.8+237.3))
def inv(e):
    x=math.log(e/0.6108); return (237.3*x/(17.27-x))*1.8+32
f=lambda x: float(x) if x not in('',None) else None
T={r['date']:r for r in csv.DictReader(open(B+'results/house_a_2026_daily_tomato_metrics.csv'))}
N=[]
for r in csv.DictReader(open(B+'results/houses_daily_inside_outside.csv')):
    if r['house']!='A' or r['date'] not in T: continue
    t=T[r['date']]; ni,rh,no,ro=[f(r[k]) for k in('night','rhnight','onight','ornight')]; eo=es(no)*ro/100
    N.append(dict(d=r['date'],ni=ni,rh=rh,no=no,ro=ro,best=min(100,eo/es(ni)*100),need=max(0,inv(eo/.85)-no),lift=ni-no,gap=es(ni)*rh/100-eo,heat=f(t['heatNight']),hi=f(r['max']),ohi=f(r['omax']),mean=f(t['mean']),tgt=f(t['tgt']),vpd=f(t['vpdday']),h1=f(t['h1h']),g90=f(t['gt90']),mj=f(t['mj']),vent=f(t['ventday'])))
wk=lambda d:(lambda x:x-dt.timedelta(x.weekday()))(dt.date.fromisoformat(d))

if __name__=='__main__':
    damp=[n for n in N if n['rh']>=85]; dry=[n for n in damp if n['best']<85]; rest=[n for n in damp if n['best']>=85]
    print('damp nights',len(damp),'| outside air at house temperature under 85%',len(dry),'| the rest',len(rest),'| of those, dried by 4 F over outside',sum(n['need']<=4 for n in rest))
    hot=[n for n in N if n['hi']>90]; print('days over 90 F',len(hot),'| outside under 85 F',sum(n['ohi']<85 for n in hot))
    warm=[n for n in N if n['mean']-n['tgt']>3]; print('days 3 F over the light target',len(warm),'| nights over 5 F warmer than outside',sum(n['lift']>5 for n in warm))
