import sys;sys.path.insert(0,'/tmp/real')
from rig import *
CATCH='''()=>{const A=LRFApp,W=LRFWeek,E=LRFEngine,t=A.today(),items=[];for(const p of A.state.plan.plantings){let st=[];try{st=W.steps(A.state.engine,p)||[]}catch(e){};for(const s of st){if(!s||s.done||!s.planned)continue;const d=E.d2s(s.planned);if(d<t)items.push({id:p.id,kind:s.kind,date:d})}}
 A.loadInventory;const r=A.recordWork(items,{date:t,follow:false});return JSON.stringify({n:items.length,done:r&&r.done.length,failed:r&&r.failed.slice(0,3)})}'''
PHOTO="()=>{LRFApp.state.mapImageUrl='data/farm-map.jpg';LRFApp.setView('timeline');LRFApp.setView('map')}"
import csv,json,datetime as DT
from zoneinfo import ZoneInfo
TZ=ZoneInfo('America/New_York')
DOC='/home/claude/live/docs/data/houses-climate-2026/'
HR={}
for r in csv.DictReader(open(DOC+'data/houses_ab_hourly_2026.csv',encoding='utf-8')):HR.setdefault((r['house'].lower(),r['local_date']),{})[int(r.get('local_hour') or r.get('hour') or 0)]=r
