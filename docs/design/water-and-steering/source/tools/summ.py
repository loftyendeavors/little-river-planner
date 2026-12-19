import json,sys;r=json.load(open(sys.argv[1]+'/shots/report.json'))
for k,v in r.items():
  bits=[]
  for f in ('err','fail','old','clip'):
    if v[f]: bits.append(f+'='+str(v[f])[:220])
  if v['nover']: bits.append('over=%d %s'%(v['nover'],v['over'][:4]))
  if v['ndash']: bits.append('dash=%d %s'%(v['ndash'],v['dash'][:2]))
  if v['sideways']: bits.append('SIDEWAYS')
  if v['nsmall']: bits.append('small=%d %s'%(v['nsmall'],v['small'][:8]))
  if bits: print(k, ' | '.join(bits))
