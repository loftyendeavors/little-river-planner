import csv,json,math,sys
from datetime import datetime,timedelta,date
sys.path.insert(0,'/home/claude/work'); import real
D='/home/claude/season/docs/data/houses-climate-2026/data/'
def es(f): c=(f-32)/1.8; return 6.112*math.exp(17.62*c/(243.12+c))
def dewf(f,rh): 
    g=math.log(rh/100*es(f)/6.112); return 243.12*g/(17.62-g)*1.8+32
def rhat(f,dew): return 100*es(dew)/es(f)
LOG={'a':{},'b':{}}
for r in csv.DictReader(open(D+'houses_ab_hourly_2026.csv')):
    if r['temp_f'] and r['rh_pct']:
        t=datetime.fromisoformat(r['local_date'])+timedelta(hours=int(r['local_hour'])+(1 if r['local_date']<'2026-11-01' else 0)); LOG[r['house'].lower()][t]=(float(r['temp_f']),float(r['rh_pct']))
HY={r['date']:r for r in csv.DictReader(open(D+'hya_daily.csv'))}
out={}
tl=json.load(open('/home/claude/work/tl.json'))
# ── tonight, as read ──
now=datetime(2026,12,22,17,15); cur={'a':(42,92),'b':(40,79),'glass':(53,None)}
m={'now':now.isoformat(),'houses':{}}
prev={('a',20):None}
for h in cur:
    pts=[]
    for d in (21,22):
        for r in real.hours(h,d):
            t=datetime(2026,12,d,r['hour'],30)
            if t<now: pts.append([round((t-now).total_seconds()/3600,2),r['t'],r['tmin'],r['tmax'],r['rh'] or None])
    pts.append([0,cur[h][0],cur[h][0],cur[h][0],cur[h][1]])
    e=datetime(2026,12,22,17,15).timestamp()
    fc=[[round((x[0]/1000-(datetime(2026,12,22,22,15)-datetime(1970,1,1)).total_seconds())/3600,2),x[1]] for x in tl['live'].get(h,[])]
    m['houses'][h]={'pts':pts,'fc':fc}
o=[[round((datetime(2026,12,d,i,30)-now).total_seconds()/3600,2),v] for d,L in ((21,real.OUT21),(22,real.OUT22)) for i,v in enumerate(L) if v is not None]
wx=[r.split(',') for r in open('/home/claude/work/wx.txt').read().split(';')]
t0=datetime(2026,12,22,16,0)
m['wx']=[[round((t0+timedelta(hours=i)-now).total_seconds()/3600,2),int(x[0]),int(x[1]),int(x[2]),x[3],int(x[4]),int(x[5]),int(x[6]),int(x[7])] for i,x in enumerate(wx)]
m['out']=o+[[0,39]]
out['live']=m
# ── two days of the 2026 record ──
def outcurve(t):
    a=HY[t.strftime('%m-%d')]; lo,hi=float(a['omin']),float(a['omax'])
    # low at 5 am, high at 3 pm; the evening runs to the next day's low
    h=t.hour+t.minute/60
    if h<=15 and h>=5: return lo+(hi-lo)*(1-math.cos((h-5)/10*math.pi))/2
    if h>15: nx=float(HY[(t+timedelta(1)).strftime('%m-%d')]['omin']); return hi+(nx-hi)*(1-math.cos((h-15)/14*math.pi))/2
    pv=float(HY[(t-timedelta(1)).strftime('%m-%d')]['omax']); return pv+(lo-pv)*(1-math.cos((h+9)/14*math.pi))/2
def outdew(t): a=HY[t.strftime('%m-%d')]; return dewf(float(a['omean']),float(a['ormean']))
for k,rec in (('hot',datetime(2026,7,3,14,10)),('damp',datetime(2026,8,21,21,10))):
    m={'now':rec.isoformat(),'houses':{}}
    for h in ('a','b'):
        base=rec.replace(minute=0); pts=[]
        for i in range(-48,1):
            v=LOG[h].get(base+timedelta(hours=i))
            if v: pts.append([round(i+ (0.5-rec.minute/60) if i<0 else 0,2),v[0],None,None,v[1]])
        fc=[[round(i+.5-rec.minute/60,2),LOG[h][base+timedelta(hours=i)][0],LOG[h][base+timedelta(hours=i)][1]] for i in range(1,25) if base+timedelta(hours=i) in LOG[h]]
        m['houses'][h]={'pts':pts,'fc':fc}
    g=lambda t:outcurve(t)+({'hot':6,'damp':1.8}[k] if True else 0)+({'hot':0,'damp':.3}[k])*max(0,math.sin((t.hour-7)/12*math.pi))
    pts=[[i,round(g(rec+timedelta(hours=i)),1),None,None,None] for i in range(-48,1)]
    m['houses']['glass']={'pts':pts,'fc':[[i,round(g(rec+timedelta(hours=i)),1)] for i in range(1,25)]}
    m['out']=[[i,round(outcurve(rec+timedelta(hours=i)),1)] for i in range(-48,1)]
    W=[]
    for i in range(-1,49):
        t=rec.replace(minute=0)+timedelta(hours=i)
        if t.strftime('%m-%d') not in HY or (t+timedelta(1)).strftime('%m-%d') not in HY: break
        f=outcurve(t); dw=outdew(t)
        W.append([round((t-rec).total_seconds()/3600,2),round(f,1),round(min(dw,f),1),8 if k=='hot' else 3,'SW' if k=='hot' else 'S',14 if k=='hot' else 6,15 if k=='hot' else 95,0,round(min(100,rhat(f,min(dw,f))))])
    m['wx']=W; out[k]=m
# damp hours a night, 5 pm to 9 am, House A and B, the season
S={}
for h in 'ab':
    L=[];d=date(2026,4,2)
    while d<=date(2026,11,12):
        s=datetime(d.year,d.month,d.day,17); hv=[LOG[h].get(s+timedelta(hours=i)) for i in range(16)]
        L.append([d.isoformat(),sum(1 for v in hv if v and v[1]>=85),sum(1 for v in hv if v)]); d+=timedelta(1)
    S[h]=L
out['season']=S
# each night of the season, hour by hour from 5 pm to 9 am: 1 damp (85% or more), 0 not, - not read
out['nightly']={h:[[d.isoformat(),''.join('-' if not LOG[h].get(datetime(d.year,d.month,d.day,17)+timedelta(hours=i)) else '1' if LOG[h][datetime(d.year,d.month,d.day,17)+timedelta(hours=i)][1]>=85 else '0' for i in range(16))] for d in [date(2026,4,2)+timedelta(k) for k in range(225)]] for h in 'ab'}
runs={}
for h in 'ab':
    R=[];st=None;n=0
    for d,c,k in S[h]+[['2026-11-13',0,16]]:
        if c>=8: st=st or d; n+=1
        else:
            if n>=5: R.append([st,n])
            st=None;n=0
    runs[h]=R
out['runs']=runs; print('runs',runs)
# the last seven days
def days(h,upto,n=7):
    f=list(csv.DictReader(open(D+f'house_{h}_daily.csv'))); r={x['date'][-5:]:x for x in f}; o=[]
    for i in range(n-1,-1,-1):
        d=(upto-timedelta(i)); x=r.get(d.strftime('%m-%d')); o.append([d.strftime('%a'),float(x['min']),float(x['max']),None if not x else sum(1 for q in range(24) if LOG[h].get(datetime(d.year,d.month,d.day,q),(0,0))[0]>85)] if x else [d.strftime('%a'),None,None,None])
    return o
out['hot']['week']={h:days(h,date(2026,7,3)) for h in 'ab'}
out['damp']['week']={h:days(h,date(2026,8,21)) for h in 'ab'}
# as read by the service: night ending on that date, burner hours of the backup (its estimate), lowest inside, lowest outside
out['live']['nights']=[['Dec 16',0,0,55,54],['Dec 17',.9,.7,40,35],['Dec 18',1,.6,40,28],['Dec 19',1.1,1.1,40,28],['Dec 20',.9,.7,40,30],['Dec 21',.9,.8,40,27],['Dec 22',1.2,1.1,40,35]]
# hour by hour from 6 am to 9 pm: 1 over 85 °F
out['daily']={h:[[d.isoformat(),''.join('1' if LOG[h].get(datetime(d.year,d.month,d.day,6)+timedelta(hours=i),(0,0))[0]>85 else '0' for i in range(16))] for d in [date(2026,6,20)+timedelta(k) for k in range(14)]] for h in 'ab'}
json.dump(out,open('/home/claude/work/r2/data.json','w'),separators=(',',':'))
for k in('hot','damp'):
    A=out[k]['houses']['a'];B=out[k]['houses']['b'];p=A['pts'][-1];q=B['pts'][-1]
    print(k,'A',p,round(dewf(p[1],p[4]),1),'B',q,round(dewf(q[1],q[4]),1),'out',out[k]['wx'][1])
    print('  over85 last24',sum(1 for x in A['pts'] if x[0]>=-24 and x[1]>85),sum(1 for x in B['pts'] if x[0]>=-24 and x[1]>85),'damp24',sum(1 for x in A['pts'] if x[0]>=-24 and x[4]>=85),sum(1 for x in B['pts'] if x[0]>=-24 and x[4]>=85))
    print('  fc A',A['fc'][:24]); print('  wx',[(w[0],w[1],w[2]) for w in out[k]['wx']][:30])
d=dewf(42,92); print('live dewA',d,'dewB',dewf(40,79)); print([ (w[0],w[2]) for w in out['live']['wx']][:22])
d=dewf(68.4,94.9); print('dew',d,[ (t,round(rhat(t,d))) for t in range(68,78)])
print(out['hot']['week'],[x for x in S['a'] if '2026-08-07'<x[0]<'2026-08-23'])
