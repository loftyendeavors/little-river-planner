"""python3 farmdata.py <dump.json> -> farm.js. dump.json is what the running planner answered about his plan (README): beds, plantings with their days, openings, and where carrots fit on July 8."""
import json,sys
d=json.load(open(sys.argv[1]));G=[g['n'] for g in d['gardens']];gi={g['id']:i for i,g in enumerate(d['gardens'])}
PH=dict(l.strip().split('=') for l in open('../photos.txt',encoding='utf8') if '=' in l)
beds=[[b['id'],b['n'],gi[b['g']],b['type'],b['w'],b['l'],round(b['x'],1),round(b['y'],1),1 if b['rot'] else 0] for b in d['beds']]
SHORT={'Tomato, determinate':'Tomatoes','Sunflower, branching':'Sunflower','Sunflower, single':'Sunflower','Seasoning Pepper':'Seasoning pepper','Asian Eggplant':'Eggplant','Bok Choy':'Bok choy','Black Eyed Susan':'Black-eyed Susan','Bachelor’s Button':'Bachelor’s button'}
pl=[[p['b'],SHORT.get(p['c'],p['c']),(p['v'] or '').replace(' XSL',''),p['k'],p['a'],p['h'],p['e'],p['s'],p['a0'],p['a1'],p['r'],p['ft'],p['pl'],PH.get(p['v'] or p['c'],''),p['rows']] for p in d['pl'] if not p['b'].startswith('t') or p['a']<=188<=p['e']]
op=[[o['b'],o['from'],o['to']] for o in d['op']]
sv=[[x['b'],x['st'],x['why'],x['ft']] for x in d['survey']['carrot']]
f=lambda x:json.dumps(x,ensure_ascii=False,separators=(',',':'))
open('../farm.js','w',encoding='utf8').write(f'''// His farm, from the planner's own answers on a copy of his plan (README). Beds: id, name, garden, kind, feet wide, feet long, middle on the 1180 x 700 ground, turned.
const GARD={f(G)};
const BED={f(beds)}.map(b=>({{id:b[0],n:b[1],g:b[2],t:b[3],fw:b[4],fl:b[5],x:b[6],y:b[7],e:b[8]}}));
// bed, crop, variety, color, day in, first pick, last pick, day sown, feet from, feet to, rows, feet, plants, photo. January 1 is day 0
const PLA={f(pl)}.map(p=>({{b:p[0],c:p[1],v:p[2],k:p[3],a:p[4],h:p[5],e:p[6],s:p[7],a0:p[8],a1:p[9],r:p[10],ft:p[11],n:p[12],ph:p[13]}}));
const OPN={f(op)}; // bed, open from, open to
const FIT={f(sv)}; // carrots on July 8: bed, the planner's answer, its words, feet
''');print(len(beds),len(pl),len(op))
