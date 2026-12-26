"""Reads GitHub and puts it on the board: python3 github.py  (writes the "gh" and "all" parts of board.json; needs gh). Then the board is written to the store."""
import json,subprocess,os,datetime
H=os.path.dirname(os.path.abspath(__file__));R='repos/loftyendeavors/little-river-planner'
def api(p,*a):
    o=subprocess.run(['gh','api','--paginate',f'{R}/{p}',*a],capture_output=True,text=True);assert o.returncode==0,o.stderr[:300]
    d=json.JSONDecoder();s=o.stdout.strip();out=[]
    while s:
        v,i=d.raw_decode(s);out+=v if isinstance(v,list) else [v];s=s[i:].strip()
    return out
B=json.load(open(H+'/board.json'));K=json.load(open(H+'/words.json'))   # words.json: plain words for a pull request, and which issue it finishes
now=datetime.datetime.now(datetime.timezone.utc)
def checks(sha):
    st={x['context']:x['state'] for x in api(f'commits/{sha}/status')[0]['statuses']}.get('All checks')
    new={}   # only the newest run of each name: a stopped older run is not a failure
    for p in api(f'commits/{sha}/check-runs?per_page=100'):
        for c in p['check_runs']:
            if c['name'] not in new or (c['started_at'] or '')>(new[c['name']]['started_at'] or ''):new[c['name']]=c
    a=new.get('All checks')
    if a and a['status']=='completed' and a['conclusion'] in('success','failure'):return 'green' if a['conclusion']=='success' else 'red'   # main
    if any(c['status']!='completed' for c in new.values()):return 'running'
    if st in('success','failure'):return {'success':'green','failure':'red'}[st]
    if any(c['conclusion']=='failure' for c in new.values()):return 'red'
    return 'green' if new.get('All checks',{}).get('conclusion')=='success' else 'none'
prs=[];old=0
for p in api('pulls?state=open&per_page=100'):
    k=K['prs'].get(str(p['number']))
    if not k:old+=1;continue
    s=checks(p['head']['sha']) if not p['draft'] else 'draft'
    if s=='none' and k.get('base'):s='running'
    if not k.get('held') and s!='draft' and api(f"pulls/{p['number']}")[0].get('mergeable') is False:s='behind'
    prs.append(dict(n=p['number'],t=k['t'],s=s,say=k.get('say',''),held=bool(k.get('held')),url=p['html_url']))
rank={'behind':0,'red':0,'running':1,'draft':2,'none':3,'green':4};prs.sort(key=lambda x:(x['n'] not in K['ready'],rank[x['s']],x['n']))
for x in prs:x['ready']=x['n'] in K['ready'] and x['s']=='green'
m=api('commits/main')[0];mc=checks(m['sha'])
iss=[i for i in api('issues?labels=redesign&state=all&per_page=100') if 'pull_request' not in i]
closed={i['number'] for i in iss if i['state']=='closed'};every={i['number'] for i in iss}
ready={n for x in prs if x['ready'] for n in K['prs'][str(x['n'])].get('ends',[])}&every-closed;going=set(K['building'])&every-closed-ready
merged=[p for p in api('pulls?state=closed&base=main&sort=updated&direction=desc&per_page=30') if p['merged_at']][:60];merged.sort(key=lambda p:p['merged_at'],reverse=True)
openi=sum(1 for i in api('issues?state=open&per_page=100') if 'pull_request' not in i)
B['gh']=dict(at=now.isoformat(),main=dict(s=mc,when=m['commit']['committer']['date']),prs=prs,old=old,open=openi,merged=sum(1 for p in merged if p['merged_at'][:10]>=(now-datetime.timedelta(days=1)).isoformat()[:10]),last=[dict(n=p['number'],t=K['merged'].get(str(p['number']),p['title'].replace('Nothing looks different: ',''))[:120],when=p['merged_at'],url=p['html_url']) for p in merged[:4]])
B['all']=dict(of=len(every),done=len(closed),ready=len(ready),going=len(going))
B['at']=now.isoformat();json.dump(B,open(H+'/board.json','w'),ensure_ascii=False,indent=1);print(json.dumps(dict(all=B['all'],gh={k:v for k,v in B['gh'].items()}),ensure_ascii=False)[:3500])
