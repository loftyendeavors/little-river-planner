"""Captures the real Climate page into page.json.gz: three days, two houses and the page of all houses, on a computer and a phone.
Needs the work folder of the checks first: sh tests/setup.sh. Then: python3 capture.py [app folder]

Dec 22, 2026 is as read that day (greenhouse service, 12:45 pm). The two others stand on the 2026 record (docs/data/houses-climate-2026): July 2
and August 28, put on 2027's calendar, their hours moved one later (the log keeps standard time all summer). Outside by the hour is not in that record:
it is drawn between the day's own low and high at Hyannis, and the wind of those two days is made up."""
import csv, functools, gzip, http.server, json, math, sys, threading
from datetime import datetime, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright
HERE = Path(__file__).resolve().parent; ROOT = HERE.parents[3]; DATA = ROOT / 'docs/data/houses-climate-2026/data'
APP = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/lrf-work/app')
log = {}
for r in csv.DictReader(open(DATA / 'houses_ab_hourly_2026.csv')):
    if r['temp_f']:
        t = datetime.fromisoformat(r['local_date']) + timedelta(hours=int(r['local_hour']) + (1 if r['local_date'] < '2026-11-01' else 0))
        log[(r['house'].lower(), t)] = (float(r['temp_f']), float(r['rh_pct']))
VENT = {'mode': 'OFF', 'man': 0, 'st': 12, 'p1': 7, 'p2': 15, 'p3': 25, 'p4': 50, 'p5': 99, 'threshold': 1, 'openTime': 90, 'rainOR': 1, 'wind1OR': 1, 'wind2OR': 0}
WINTER = [[43, 27, 7, 'NW', 12, 6]] * 3 + [[43, 26, 3, 'NNW', 5, 6], [41, 26, 1, 'N', 3, 5], [39, 26, 1, 'N', 3, 3], [37, 27, 0, 'NE', 2, 18]] + [[36, 27, 1, 'SE', 3, 15]] * 4 + [[37, 28, 2, 'SE', 6, 44]] * 3 + [[39, 31, 5, 'SSE', 10, 40]] * 4 + [[42, 36, 8, 'SSE', 15, 65]] * 3 + [[48, 42, 10, 'SSE', 18, 45]] * 4 + [[51, 45, 10, 'SSE', 18, 50]] * 8 + [[52, 49, 14, 'SE', 26, 92]] * 5 + [[54, 51, 21, 'SSE', 40, 95]] * 5 + [[57, 55, 25, 'SSE', 58, 92]] * 12
NOWA = {0: 43.4, 1: 43.8, 2: 44.2, 3: 44.2, 4: 44.5, 5: 44.7, 6: 44.4, 7: 44.3, 8: 43.9, 9: 47.7, 10: 58, 11: 58.1, 12: 55.5}; RHA = [94.4, 94.5, 94.9, 95, 95.4, 94.9, 94.2, 93.9, 92.6, 88.2, 73.7, 75.5, 72]
NOWB = {0: 43.8, 1: 44.5, 2: 44.2, 3: 45.1, 4: 44.9, 5: 44.8, 6: 45.5, 7: 45, 8: 43.2, 9: 46.8, 10: 53.2, 11: 63.2, 12: 68.5}; RHB = [88.1, 89, 89.3, 89.6, 89.6, 89.5, 89.6, 89.3, 89, 87.9, 81.8, 74.8, 66.5]
DAYS = {
    'winter': {'now': '2026-12-22T12:45:00-05:00', 'sp': (38, 38), 'open': False},
    'hot': {'now': '2027-07-02T10:05:00-04:00', 'rec': '2026-07-02', 'sp': (74, 65), 'open': True, 'low': 71, 'high': 88, 'dew': 68, 'wind': (8, 'SW', 14), 'sky': 20},
    'damp': {'now': '2027-08-28T21:10:00-04:00', 'rec': '2026-08-28', 'sp': (74, 65), 'open': True, 'low': 72, 'high': 79, 'dew': 69, 'wind': (3, 'S', 6), 'sky': 88}}
def out(d, t):   # outside at an hour of an example day: low at 5 am, high at 3 pm
    return round(d['low'] + (d['high'] - d['low']) * (1 + math.cos((t.hour + t.minute / 60 - 15) / 24 * 2 * math.pi)) / 2, 1)
def sett(d, h):
    v = {**VENT, 'mode': '5-STEP' if d['open'] else 'OFF'}
    return {'h1': {'mode': 'AUTO', 'offset': 2}, 'h2': {'mode': 'OFF', 'offset': 4}, 'c1': {'mode': 'AUTO' if d['open'] else 'OFF', 'offset': 4 if d['open'] else 25}, 'c2': {'mode': 'AUTO', 'offset': 8} if h == 'glass' and d['open'] else {'mode': 'OFF', 'offset': 28}, 'c3': {'mode': 'OFF', 'offset': 30}, 'c4': {'mode': 'OFF', 'offset': 31}, 'vent3': v, 'vent4': {**v, 'openTime': 200}, 'alarm1l': 33, 'alarm1h': 100 if h == 'b' else 95, 'hc_delay': 5 if h == 'a' else 1, 'on2auto': 10, 'clock': '', 'dry': {'mode': 'off'}}
def reading(d, h, t):
    if h == 'glass': return (68, None) if not d.get('rec') else (round(out(d, t) + 6), None)
    if not d.get('rec'):
        T, R = (NOWA, RHA) if h == 'a' else (NOWB, RHB)
        return (T[t.hour], R[t.hour]) if t.date() == datetime(2026, 12, 22).date() and t.hour <= 12 else (T[min(t.hour, 9) if t.hour < 15 else 5], R[5])
    q = datetime.fromisoformat(d['rec']) + timedelta(hours=t.hour, days=(t.date() - d['at'].date()).days)
    return log.get((h, q), (75, 80))
def answer(d, path, ask):
    at = d['at']; day, night = d['sp']; prog = {'difst': '04:00', 'difsp': night, 'dayst': '06:00', 'daysp': day, 'nitst': '18:00', 'nitsp': night}
    if path == '/houses/status': return {'configured': True, 'notices': [], 'changes': True}
    if path == '/houses/now':
        r = {}
        for h, n in (('a', 'Production House A'), ('b', 'Production House B'), ('glass', 'Glass GH')):
            t, rh = reading(d, h, at); u = (at - timedelta(minutes=2)).isoformat()
            p = {**prog, **({k: 52 for k in ('difsp', 'daysp', 'nitsp')} if h == 'glass' and not d['open'] else {})}
            if not d['open']: t = {'a': 56, 'b': 67, 'glass': 68}[h]
            sp = p['daysp'] if 6 <= at.hour < 18 else p['nitsp']; hot = d['open'] and t > sp + 5
            r[h] = {'name': n, 'at': u, 'readAt': u, 't': round(t), 'rh': 0 if rh is None else round(rh), 'setF': sp, 'heat1': False, 'heat2': False, 'vent': 99 if hot else 0, 'cool': [hot, False, False, False], 'alarm': 'NONE', 'prog': p, 'writes': True, 'hold': False, 'set': {k: v for k, v in sett(d, h).items() if k != 'dry'}}
        return r
    if path == '/houses/hours':
        o = []
        for i in range(24):
            t = datetime.fromisoformat(ask['date']).replace(tzinfo=at.tzinfo) + timedelta(hours=i)
            if t > at or t < at - timedelta(days=2): break
            v, rh = reading(d, ask['house'], t); warm = d['open'] and v > day + 5
            o.append({'date': ask['date'], 'hour': i, 'n': 30, 't': v, 'tmin': v - 1.5, 'tmax': v + 1.5, 'rh': rh or 0, 'setF': day if 6 <= i < 18 else night, 'heatPct': 0, 'heat2Pct': 0, 'vent': 99 if warm else 0, 'coolPct': 100 if warm else 0, 'outF': out(d, t) if d.get('rec') else 36 + max(0, i - 8) * 1.7})
        return o
    if path == '/houses/night': return {'date': ask['date'], 'complete': True, 'lowF': 72 if d['open'] else 43, 'outLowF': d.get('low', 34), 'heaterHours': 0}
    if path == '/houses/settings': return {'house': ask['house'], 'set': sett(d, ask['house']), 'can': ['h1', 'h2', 'c1', 'c2', 'c3', 'c4', 'vent3', 'vent4', 'alarm1l', 'alarm1h'], 'run': False, 'guardF': 34, 'runs': {}, 'kept': {} if d['open'] else {'vent3': '2027-03-15', 'c1': '2027-03-15'}}
    if path == '/houses/weather':
        t0 = at.replace(minute=0); rows = []
        for i in range(48):
            t = t0 + timedelta(hours=i)
            f, dew, w, wd, g, s = WINTER[i] if not d.get('rec') else (round(out(d, t)), min(d['dew'], round(out(d, t))), d['wind'][0], d['wind'][1], d['wind'][2], d['sky'])
            rows.append([t.isoformat(), f, dew, None, w, wd, g, s, 0, round(100 * math.exp(17.6 * (dew - 32) / 1.8 / (243 + (dew - 32) / 1.8) - 17.6 * (f - 32) / 1.8 / (243 + (f - 32) / 1.8)))])
        now = {'at': at.isoformat(), 'station': 'Hyannis airport (KHYA)', 'tempF': rows[0][1], 'dewF': rows[0][2], 'rh': rows[0][9], 'windMph': 14 if not d.get('rec') else d['wind'][0], 'windDir': rows[0][5], 'sky': 'Mostly Clear' if rows[0][7] < 50 else 'Fog'}
        al = [] if d.get('rec') else [{'event': 'High Wind Watch', 'from': '2026-12-24T07:00:00-05:00', 'to': '2026-12-25T01:00:00-05:00', 'text': 'South winds 25 to 35 mph with gusts to 60 mph possible.'}]
        return {'place': 'Osterville MA', 'source': 'National Weather Service point forecast', 'madeAt': at.isoformat(), 'readAt': at.isoformat(), 'now': now, 'alerts': al, 'periods': [], 'cols': ['t', 'tempF', 'dewF', 'chillF', 'windMph', 'windDir', 'gustMph', 'skyPct', 'popPct', 'rh'], 'hours': rows, 'alertsOk': True, 'obsOk': True}
    return None
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(APP))); threading.Thread(target=srv.serve_forever, daemon=True).start()
base = f'http://127.0.0.1:{srv.server_address[1]}'; got = {}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--no-sandbox'])
    for dn, d in DAYS.items():
        d['at'] = datetime.fromisoformat(d['now'])
        for size, (w, hh) in {'d': (1280, 900), 'w': (1707, 860), 'p': (390, 844)}.items():
            c = b.new_context(viewport={'width': w, 'height': hh}, timezone_id='America/New_York', service_workers='block', reduced_motion='reduce'); g = c.new_page(); err = []
            g.on('pageerror', lambda e: err.append(str(e)))
            def reply(route, request, d=d):
                path, _, q = route.request.url.split('/sync', 1)[1].partition('?')
                route.fulfill(status=404 if path == '/houses/season' else 200, content_type='application/json', body=json.dumps(answer(d, path, dict(x.split('=') for x in q.split('&') if x))))
            g.route('**/sync/houses/**', reply); g.route('https://**', lambda r: r.abort())
            g.clock.install(time=d['at']); g.goto(base + '/index.html'); g.wait_for_function('() => window.LRFApp && LRFApp.state')
            g.wait_for_function('() => LRFApp.state.ready', timeout=60000)
            g.evaluate("() => { LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 }); LRFApp.setFeature('climate', true); LRFApp.setFeature('water', true); }")
            g.evaluate("() => (document.body.classList.contains('phone') ? LRFSowView.openPage('climate') : LRFApp.setView('climate'))")
            def run(n=40):
                for _ in range(n): g.clock.run_for(100); g.wait_for_timeout(15)
            run(60)
            def keep(name):
                # the page as it stands: scripts, hidden views and dialogs left out
                got[f'{dn}-{size}-{name}'] = g.evaluate("""() => { const c = document.body.cloneNode(true); c.querySelectorAll('script, template, noscript, dialog:not([open])').forEach(e => e.remove());
                  c.querySelectorAll('.view').forEach(v => { if (v.id !== 'climateView') v.remove(); }); return { html: c.innerHTML, cls: document.body.className, data: { ...document.body.dataset } }; }""")
                g.screenshot(path=f'/tmp/cap-{dn}-{size}-{name}.png')
            keep('all')
            g.evaluate("() => document.querySelector('[data-page=season]').click()"); run(12); keep('season'); g.evaluate("() => document.querySelector('[data-page=now]').click()"); run(12)
            for h, word in (('a', 'House A'), ('b', 'House B'), ('glass', 'Glass GH')):
                g.evaluate("n => [...document.querySelectorAll('#clCards .cl-name')].find(b => b.textContent.includes(n)).click()", word); run(12)
                for tab in ('controls',):
                    g.evaluate("t => document.querySelector(`[data-hook=climate-tab-${t}]`).click()", tab); run(12); keep(f'{h}-{tab}')
                g.evaluate("() => document.querySelector('[data-hook=climate-close]').click()"); run(12)
            print(dn, size, err, {k: len(v['html']) for k, v in got.items() if k.startswith(f'{dn}-{size}')}); c.close()
    b.close()
raw = json.dumps(got).encode(); (HERE / 'page.json.gz').write_bytes(gzip.compress(raw, 9, mtime=0)); print(len(raw), (HERE / 'page.json.gz').stat().st_size)
