import csv,functools,gzip,http.server,json,math,sys,threading
from datetime import datetime,timedelta
from playwright.sync_api import sync_playwright
sys.path.insert(0,'/home/claude/work'); import real
src=open('/home/claude/setup/docs/design/proposals/1046-824/capture.py').read()
src=src[:src.index('class Quiet')].replace("HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[3]","HERE = Path('/home/claude/work'); ROOT = Path('/home/claude/season')")
exec(src)
WX=[r.split(',') for r in open('/home/claude/work/wx.txt').read().split(';')]
DAYS['live']={'now':'2026-12-22T17:15:00-05:00','sp':(38,38),'open':False,'live':1}
NOW={'a':(42,92,38),'b':(40,79,38),'glass':(53,0,52)}
def ans(d,path,ask):
    if not d.get('live'): return answer(d,path,ask)
    r=answer({**DAYS['winter'],'at':d['at']},path,ask)
    if path=='/houses/now':
        for h,(t,rh,s) in NOW.items():
            r[h].update(t=t,rh=rh,setF=s); r[h]['prog']={'difst':'04:00' if h=='a' else '06:00','difsp':s,'dayst':'06:00' if h=='a' else '08:00','daysp':s,'nitst':'18:00' if h=='a' else '17:00','nitsp':s}
    if path=='/houses/hours': return real.hours(ask['house'],int(ask['date'][-2:])) if ask['date'][:7]=='2026-12' else []
    if path=='/houses/night': return {'date':ask['date'],'complete':True,'lowF':40 if ask['house']!='glass' else 49,'outLowF':35,'heaterHours':0} if ask['date']=='2026-12-22' else None
    if path=='/houses/weather':
        t0=datetime.fromisoformat('2026-12-22T16:00:00-05:00')
        r['hours']=[[(t0+timedelta(hours=i)).isoformat(),int(x[0]),int(x[1]),None,int(x[2]),x[3],int(x[4]),int(x[5]),int(x[6]),int(x[7])] for i,x in enumerate(WX)]
        r['now']={'at':'2026-12-22T16:05:00-05:00','station':'Hyannis airport (KHYA)','tempF':39,'dewF':25,'rh':56,'windMph':0,'windDir':'N','sky':'Clear'}
        r['alerts']=[{'event':'High Wind Watch','from':'2026-12-24T07:00:00-05:00','to':'2026-12-25T01:00:00-05:00','text':'South winds 20 to 30 mph with gusts to 60 mph possible.'}]
    return r
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self,*a): pass
srv=http.server.ThreadingHTTPServer(('127.0.0.1',0),functools.partial(Quiet,directory='/tmp/lrf-work/app')); threading.Thread(target=srv.serve_forever,daemon=True).start()
base=f'http://127.0.0.1:{srv.server_address[1]}'
SIZES={'d':(1440,900),'p':(390,844),'dt':(1440,2600),'pt':(390,5200)}
def open_page(b,dn,size):
    d=DAYS[dn]; d['at']=datetime.fromisoformat(d['now']); w,hh=SIZES[size]
    c=b.new_context(viewport={'width':w,'height':hh},timezone_id='America/New_York',service_workers='block',reduced_motion='reduce'); g=c.new_page(); g.on('pageerror',lambda e:print('ERR',e))
    def reply(route,request):
        path,_,q=route.request.url.split('/sync',1)[1].partition('?'); r=ans(d,path,dict(x.split('=') for x in q.split('&') if x))
        route.fulfill(status=404 if path=='/houses/season' or r is None else 200,content_type='application/json',body=json.dumps(r))
    g.route('**/sync/houses/**',reply); g.route('https://**',lambda r:r.abort())
    g.clock.install(time=d['at']); g.goto(base+'/index.html'); g.wait_for_function('() => window.LRFApp && LRFApp.state && LRFApp.state.ready',timeout=60000)
    g.evaluate("() => { LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 }); LRFApp.setFeature('climate', true); LRFApp.setFeature('water', true); }")
    g.evaluate("() => (document.body.classList.contains('phone') ? LRFSowView.openPage('climate') : LRFApp.setView('climate'))")
    run(g,60); return g
def run(g,n=14):
    for _ in range(n): g.clock.run_for(100); g.wait_for_timeout(15)
