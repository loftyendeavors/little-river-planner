"""Round 3's figures, from the 2026 hourly record: writes them into data.json. Run from this folder.
Damp: 85% or more at 50 to 90 °F. Every average is over the 14 days (336 hours) up to that hour, over the hours read."""
import csv,json
from datetime import datetime,timedelta
from pathlib import Path
H=Path(__file__).resolve().parent;D=H.parents[2]/'data/houses-climate-2026/data/houses_ab_hourly_2026.csv'
L={'a':{},'b':{}}
for r in csv.DictReader(open(D)):
    if r['temp_f'] and r['rh_pct']: L[r['house'].lower()][datetime.fromisoformat(r['local_date'])+timedelta(hours=int(r['local_hour'])+(1 if r['local_date']<'2026-11-01' else 0))]=(float(r['temp_f']),float(r['rh_pct']))
damp=lambda v:v[1]>=85 and 50<=v[0]<=90
hot=lambda v:v[0]>85
def flags(h,now,f,n=336): return [(now-timedelta(hours=i),L[h].get(now-timedelta(hours=i))) for i in range(n-1,-1,-1)]
def avg(h,now,f):
    k=[f(v) for t,v in flags(h,now,f) if v]; return round(24*sum(k)/len(k),2) if len(k)>=235 else None
def blocks(h,now,f,n=14):  # hours in each 24 hours up to now, oldest first
    return [sum(1 for i in range(24) if (v:=L[h].get(now-timedelta(hours=24*b+i))) and f(v)) for b in range(n-1,-1,-1)]
def ahead(h,now,f,dry):    # the next 7 days if each is like the last seven; dry: nothing damp from 9 pm to 9 am
    past=blocks(h,now,f,14); wk=[(t,v) for t,v in flags(h,now,f,168) if v and f(v)]
    each=sum(1 for t,v in wk if not dry or 9<=t.hour<21)/7
    return [round((sum(past[n:])+each*n)/14,2) for n in range(1,8)]
R={}
for k,now in(('hot',datetime(2026,7,3,14)),('damp',datetime(2026,8,21,21))):
    R[k]={h:{'now':avg(h,now,damp),'back':[avg(h,now-timedelta(d),damp) for d in range(28,-1,-1)],'days':blocks(h,now,damp),'as':ahead(h,now,damp,0),'dry':ahead(h,now,damp,1),
      'hour':[sum(1 for t,v in flags(h,now,damp) if v and t.hour==q and damp(v)) for q in range(24)],'hot':blocks(h,now,hot),'hotnow':avg(h,now,hot)} for h in 'ab'}
s=datetime(2026,4,15,21)
R['season']={h:[[(s+timedelta(d)).date().isoformat(),avg(h,s+timedelta(d),damp)] for d in range(212)] for h in 'ab'}
d=json.loads((H/'data.json').read_text());d['risk']=R;(H/'data.json').write_text(json.dumps(d,separators=(',',':')))
if __name__=='__main__':
    for k in('hot','damp'): print(k,json.dumps(R[k]))
    for h in 'ab':
        o=[];a=None
        for q,v in R['season'][h]:
            if v and v>=10: a=a or q;p=q
            elif a:o.append((a,p));a=None
        print(h,'evenings at 10 or more',o,'highest',max((v,q) for q,v in R['season'][h] if v))
