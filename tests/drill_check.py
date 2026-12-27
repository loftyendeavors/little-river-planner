"""Issue #635: ten loss drills in real browsers against the sync Worker's own code, plus deliberate faults.

Check mode (runs all ten passing drills, or a comma-separated subset in ONLY=d1,d2,...):
  python3 -I tests/drill_check.py <app-dir> <shots-dir> <repo-dir>

Deliberate faults mode (called by tests/faults.sh drills):
  python3 -I tests/drill_check.py --faults <app-dir> <repo-dir> <scratch-dir> <tests-dir> [page | list] [words...]

Every drill runs on the made-up farm (~600+ plantings) against local tools/sync_dev_server.mjs
(worker/lrf-plan-sync.js), never the live service and never any grower's plan. Each drill verifies
five counts (plantings, ticks, seed on hand, waterings, lab tests) and the second copy
(lrf-next-plan, #597) via tests/plan_store.py.
"""
import functools
import http.server
import io
import json
import os
import re
import shutil
import signal
import socket
import socketserver
import subprocess
import sys
import tarfile
import tempfile
import threading
import time
import urllib.error
import urllib.request
from pathlib import Path

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan_store

KEY = 'two words twice two words twice'
OLD_RECENT_COMMIT = '02659ae'      # before #597 (lrf-next-plan) and #628 (labTests)
OLD_PREKNOWS_COMMIT = '25ce763~1'  # before KNOWS=1 (sync v2 client)

# Deliberate faults: at least one for each kind of loss across all ten drills.
# Tuple: (name, rel_path, was, new, must_fail_substring, only_drill)
FAULTS = [
    (
        'tab close drops pending edits instead of flushing on pagehide',
        'js/store.js',
        "const hidden = () => { if (backend !== 'memory' && dirty && !saving) { clearTimeout(timer); flush(); } };",
        'const hidden = () => {};',
        'd1: tab close mid-debounce flushes planting edit, tick, watering and test',
        'd1',
    ),
    (
        'lost sync PUT ack forgets cfg.sent instead of matching the cloud copy',
        'js/sync.js',
        'if (cfg.sent) {',
        'if (false && cfg.sent) {',
        'd1: lost sync PUT ack after server write recovers in-step with zero loss',
        'd1',
    ),
    (
        'full browser leaves plan count incremented after QuotaExceededError',
        'js/store.js',
        'if (count !== from) uncount(before, from);',
        '/* uncount skipped */',
        'd2: full browser refuses edit and tick honestly without moving count or copy',
        'd2',
    ),
    (
        'offline join drops a planting moved on one device and deleted on the other',
        'js/merge.js',
        "else if (!same(S.get(rec.id), rec)) { out.push(rec); said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'mine' }); }",
        "else if (false && !same(S.get(rec.id), rec)) { out.push(rec); said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'mine' }); }",
        'd3: week offline join keeps moved-vs-deleted plantings, resized bed planting, and reports shared tray',
        'd3',
    ),
    (
        'offline join double-draws seed when both devices tick the same tray',
        'js/merge.js',
        "const seedUse = [...ut.filter(u => (free(u) ? !take(goneUse, u) : whose(u) === 't')), ...um.filter(u => whose(u) === 'm'), ...minus(minus(um.filter(free), us.filter(free)), ut.filter(free))];",
        'const seedUse = [...ut, ...um];',
        'd3: week offline join preserves all counts and converges both devices',
        'd3',
    ),
    (
        'three-weeks-behind join drops plantings added while offline',
        'js/merge.js',
        '      if (!S.has(rec.id)) out.push(rec);                                         // this device added it',
        '      if (!S.has(rec.id)) continue;                                              // dropped',
        'd4: phone three weeks behind converges with laptop and desktop without losing work',
        'd4',
    ),
    (
        'calendar dates parsed as UTC midnight shift by a day across time zones',
        'js/engine.js',
        '    const y = +m[1], mo = +m[2], day = +m[3], d = new Date(y, mo - 1, day);\n    return y >= 100 && d.getFullYear() === y && d.getMonth() === mo - 1 && d.getDate() === day ? d : new Date(NaN);',
        '    const y = +m[1], mo = +m[2], day = +m[3];\n    return y >= 100 ? new Date(Date.UTC(y, mo - 1, day)) : new Date(NaN);',
        'd5: wrong clocks and distant time zone converge with exact counts and zero date shift',
        'd5',
    ),
    (
        'two-window lock skipped lets a second tab write over an open window',
        'js/store.js',
        "if (!lock) { stop('window'); go(); return undefined; }",
        'if (!lock) { go(); return undefined; }',
        'd6: old and new builds in two tabs honour lock, hand off pending edit, and preserve newer fields',
        'd6',
    ),
    (
        'sync outage marks status in-step instead of waiting',
        'js/sync.js',
        "if (kind === 'offline') { st.tries += 1; set('waiting', error.message); schedule('retry', Math.min(timing.retry * 2 ** (st.tries - 1), timing.retryMost)); return; }",
        "if (kind === 'offline') { st.tries += 1; set('in-step'); return; }",
        'd7: slow, refusing, rubbish and 24h-outage faults never claim cloud-saved or lose local work',
        'd7',
    ),
    (
        'loading a backup drops waterFeed waterings and lab tests',
        'js/app.js',
        "const OWN_KEYS = ['crates', 'trayStart', 'trays', 'groups', 'facts', 'waiting', 'supplies', 'runs', 'buyerDemand', 'harvestEntries', 'sales', 'saleItems', 'waterFeed'];",
        "const OWN_KEYS = ['crates', 'trayStart', 'trays', 'groups', 'facts', 'waiting', 'supplies', 'runs', 'buyerDemand', 'harvestEntries', 'sales', 'saleItems'];",
        'd8: cleared browser recovers full plan from backup file with no cloud',
        'd8',
    ),
    (
        'sync auto-joins across a snapshot restore instead of stopping in conflict',
        'js/sync.js',
        "const no = why => { st.joinNote = why || ''; return false; }, lineOf = meta => (meta && typeof meta.line === 'string' ? meta.line : null);",
        "const no = why => { st.joinNote = why || ''; return false; }, lineOf = () => (cfg.line || null);",
        'd9: offline device refuses to join across a snapshot restore and keeps its work',
        'd9',
    ),
    (
        'second copy mirrorDevice skipped on save',
        'js/store.js',
        'mirrorDevice(count, text);',
        '/* mirrorDevice skipped */',
        'd10: second copy stays whole and matches or is plainly older across bursts, sequential saves and clear',
        'd10',
    ),
]


def run_faults_cli():
    """Run deliberate faults mode matching tests/faults.sh protocol."""
    app, repo, scratch, tests = [Path(x).resolve() for x in sys.argv[2:6]]
    mode = sys.argv[6] if len(sys.argv) > 6 else 'page'
    words = [w.lower() for w in sys.argv[7:]]

    if mode == 'list':
        print(json.dumps({'page': len(FAULTS)}))
        sys.exit(0)

    def alone(cmd, timeout, env=None):
        mark = 'LRF_FAULT_RUN=%d.%d' % (os.getpid(), time.time_ns())
        run_env = {**(env or os.environ), **dict([mark.split('=')])}
        p = subprocess.Popen(
            cmd,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            text=True,
            env=run_env,
            start_new_session=True,
        )
        try:
            out, err = p.communicate(timeout=timeout)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid, signal.SIGTERM)
            try:
                out, err = p.communicate(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(p.pid, signal.SIGKILL)
                out, err = p.communicate()
            out += '\ntimed out'
        try:
            os.killpg(p.pid, signal.SIGKILL)
        except OSError:
            pass
        proc_entries = os.listdir('/proc') if os.path.isdir('/proc') else []
        for pid in [x for x in proc_entries if x.isdigit()]:
            try:
                with open('/proc/%s/environ' % pid, 'rb') as fh:
                    if mark.encode() in fh.read().split(b'\0'):
                        os.kill(int(pid), signal.SIGKILL)
            except OSError:
                pass
        return out, err

    def parse_failed(out):
        idx = out.rfind('{"passed"')
        if idx < 0:
            return None
        try:
            data = json.loads(out[idx:])
            return [x['name'] if isinstance(x, dict) else str(x) for x in data['failed']]
        except Exception:
            return None

    faults = FAULTS
    if words:
        faults = [f for f in faults if any(w in f[0].lower() for w in words)]
    faults = faults[int(os.environ.get('FROM', '0')):int(os.environ.get('TO', '999'))]

    copy = scratch / 'mutant-drills'
    shots = scratch / 'mutant-drills-shots'
    caught, missed, broken = [], [], []
    already = None
    plan_runs = ([(None, None, None, None, None, None)] if faults else []) + faults

    for name, rel, was, new, must, only_drill in plan_runs:
        if copy.exists():
            shutil.rmtree(copy)
        shutil.copytree(app, copy, ignore=shutil.ignore_patterns('dev'))
        if name is not None:
            fpath = copy / rel
            text = fpath.read_text(encoding='utf-8')
            if text.count(was) != 1 or was == new:
                broken.append((name, text.count(was)))
                print(f'BROKEN {name} :: text found {text.count(was)} times', flush=True)
                continue
            fpath.write_text(text.replace(was, new), encoding='utf-8')
        env = dict(os.environ)
        base_drills = ','.join(sorted({f[5] for f in faults if f[5]}))
        if only_drill:
            env['ONLY'] = only_drill
        elif base_drills:
            env['ONLY'] = base_drills
        else:
            env.pop('ONLY', None)
        timeout = 300 if only_drill is None else 120
        out, _ = alone(
            [sys.executable, '-I', str(tests / 'drill_check.py'), str(copy), str(shots), str(repo)],
            timeout,
            env=env,
        )
        names = parse_failed(out)
        if name is None:
            if names is None:
                print('with no fault in it the check gives no result: nothing can be shown to be caught', flush=True)
                already = None
            else:
                if names:
                    print('with no fault in it the check already fails: ' + '; '.join(names)[:700], flush=True)
                already = set(names)
            continue
        if names is None or already is None:
            missed.append(name)
            print(f'MISSED {name} :: no result: {out[-250:].replace(chr(10), " ")}', flush=True)
            continue
        fresh = [n for n in names if n not in already]
        hit = [n for n in fresh if must.lower() in n.lower()]
        if hit:
            caught.append(name)
            print(f'caught {name} :: {hit[0]}', flush=True)
        else:
            missed.append(name)
            print(f'MISSED {name} :: expected "{must}", failed: {fresh[:3]}', flush=True)

    print(json.dumps({
        'mode': mode,
        'faults': len(faults),
        'caught': len(caught),
        'missed': missed,
        'broken': [b[0] for b in broken],
    }))
    sys.exit(0)


if len(sys.argv) > 1 and sys.argv[1] == '--faults':
    run_faults_cli()


from playwright.sync_api import sync_playwright

# ───────────────────────────── shared JS helpers ─────────────────────────────

def make_clock_js(iso_utc):
    return f"""(() => {{
  const R = Date;
  window.__drillClockBase = R.parse({json.dumps(iso_utc)});
  window.__drillClockStartReal = R.now();
  window.__drillClockOffsetMs = 0;
  window.__setDrillDayOffset = (days) => {{
    window.__drillClockOffsetMs = days * 86400 * 1000;
  }};
  class D extends R {{
    constructor(...a) {{
      if (a.length) super(...a);
      else super(window.__drillClockBase + (R.now() - window.__drillClockStartReal) + window.__drillClockOffsetMs);
    }}
    static now() {{
      return window.__drillClockBase + (R.now() - window.__drillClockStartReal) + window.__drillClockOffsetMs;
    }}
  }}
  window.Date = D;
}})();"""


COUNTS_JS = """async () => {
  const A = window.LRFApp;
  const plan = A && A.state && A.state.plan;
  if (!plan) return null;
  const plantings = (plan.plantings || []).length;
  let ticks = 0;
  for (const p of (plan.plantings || [])) {
    if (p && p.done && typeof p.done === 'object') {
      ticks += Object.keys(p.done).length;
    }
  }
  const inv = A.inventoryNow ? A.inventoryNow() : (plan.seedInventory || { lots: [] });
  const lots = (inv && Array.isArray(inv.lots)) ? inv.lots : [];
  let seedsTotal = 0;
  for (const l of lots) {
    if (!l || l.deleted) continue;
    if (l.unit === 'seeds') seedsTotal += Number(l.quantity) || 0;
  }
  const wf = (plan.lrfNext && plan.lrfNext.waterFeed) || {};
  const waterings = window.LRFWaterFeed ? LRFWaterFeed.groups(wf, 'run').length : 0;
  const tests = window.LRFLabTests ? LRFLabTests.all(wf).length : ((wf.labTests || []).length + (wf.labReports || []).length);
  return {
    plantings,
    ticks,
    seedLots: lots.filter(l => l && !l.deleted).length,
    seedsTotal: Math.round(seedsTotal * 1000) / 1000,
    waterings,
    tests,
    key: A.contentKey ? A.contentKey() : null,
  };
}"""

SEED_BASELINE_JS = """async (maxSowDay) => {
  const A = window.LRFApp;
  const W = window.LRFWaterFeed;
  const L = window.LRFLabTests;
  const SL = window.LRFSeedLib;
  if (A.loadInventory) await A.loadInventory();
  const g = A.state.plan.gardens.find(x => x.active !== false);
  const beds = A.state.plan.beds.filter(b => b.gardenId === g.id && b.active !== false).slice(0, 2);
  let book = (A.state.plan.lrfNext && A.state.plan.lrfNext.waterFeed) || {};
  const zone = { id: 'z-drill-1', gardenId: g.id, name: 'Drill Zone 1', beds: beds.map(b => b.id), rate: 1.5 };
  book = W.put(book, 'zones', zone);
  book = W.put(book, 'reports', W.run(zone, {
    id: 'run-base-1',
    at: '2027-05-20T08:00:00.000Z',
    entered: '2027-05-20T08:30:00.000Z',
    status: 'Completed',
    elapsed: 20,
    planned: 20,
    meter: 30,
    source: 'Observation',
  }));
  if (L) {
    book = L.save(book, 'lab-base-1', {
      kind: 'soil',
      date: '2027-05-01',
      lab: 'Example Lab',
      reportId: 'R-BASE-1',
      sampleName: 'North Soil',
      gardenId: g.id,
      bedIds: beds.map(b => b.id),
      baseline: true,
      readings: [{ analyte: 'pH', value: '6.5', unit: '', method: '1:1 water' }],
    }, A.state.plan);
  }
  A.saveWaterFeed(book, 'Baseline water and test');

  const sowable = [];
  for (const p of A.state.plan.plantings) {
    if (p.liveTray || p.done) continue;
    const s = A.sowingOf(p);
    if (!s || s.kind !== 'sow' || s.stockUnit !== 'seeds' || !(s.estimate > 0)) continue;
    const d = s.planned;
    const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (maxSowDay && day > maxSowDay) continue;
    const lots = SL.lotsFor(A.inventoryNow(), s.key).filter(
      l => l.unit === 'seeds' && l.life === 'usable' && l.usable === true && Number(l.quantity) >= s.estimate * 3
    );
    if (lots.length >= 1) {
      sowable.push({ id: p.id, day, est: s.estimate, lotId: lots[0].id });
      if (sowable.length >= 10) break;
    }
  }
  if (sowable.length) {
    A.recordSowing(sowable[0].id, { date: sowable[0].day });
  }
  const liveTrays = [];
  for (const p of A.state.plan.plantings) {
    if (!p.liveTray || p.done) continue;
    const s = A.sowingOf(p);
    if (!s || s.kind !== 'sow') continue;
    const d = s.planned;
    const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    if (!maxSowDay || day <= maxSowDay) {
      liveTrays.push({ id: p.id, day });
      if (liveTrays.length >= 4) break;
    }
  }
  const usedBeds = new Set(A.state.plan.plantings.map(p => p.bedId));
  const bigBeds = A.state.plan.beds
    .filter(b => b.active !== false && !b.containerId && !b.towers && Number(b.l) >= 30 && !usedBeds.has(b.id))
    .sort((a, b) => Number(b.l) - Number(a.l))
    .slice(0, 6)
    .map(b => ({ id: b.id, l: b.l, gardenId: b.gardenId }));
  const usedIds = new Set(sowable.map(x => x.id));
  const plainPlantings = A.state.plan.plantings
    .filter(p => !p.liveTray && !p.done && !p.bedLayout && !usedIds.has(p.id) && p.bedId)
    .slice(0, 8)
    .map(p => ({ id: p.id, bedId: p.bedId, date: p.date }));
  return { gardenId: g.id, bedIds: beds.map(b => b.id), sowable, liveTrays, bigBeds, plainPlantings };
}"""

VALIDATE_PLAN_JSON_JS = """(text) => {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object') return { valid: false, plantings: null };
    const hold = window.LRFPlanShape
      ? LRFPlanShape.check(parsed, { crops: LRFLibrary.crops }).filter(x => x.level === 'hold').length
      : 0;
    return { valid: hold === 0, hold, plantings: (parsed.plantings || []).length };
  } catch (_) {
    return { valid: false, plantings: null };
  }
}"""


# ───────────────────────────── local servers ─────────────────────────────

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def start_static_server(directory):
    srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=directory))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    return srv, 'http://127.0.0.1:%d' % srv.server_address[1]


def start_sync_server(repo_dir):
    sock = socket.socket()
    sock.bind(('127.0.0.1', 0))
    port = sock.getsockname()[1]
    sock.close()
    url = 'http://127.0.0.1:%d' % port
    proc = subprocess.Popen(
        ['node', os.path.join(repo_dir, 'tools', 'sync_dev_server.mjs'), str(port), KEY],
        env={**os.environ, 'LRF_SYNC_DEV': '1'},
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
    )
    for _ in range(200):
        try:
            urllib.request.urlopen(
                urllib.request.Request(url + '/__dev', method='POST', data=b'{}'),
                timeout=5,
            ).read()
            break
        except Exception:
            time.sleep(0.05)
    return proc, url


def dev_call(sync_url, **ask):
    req = urllib.request.Request(sync_url + '/__dev', method='POST', data=json.dumps(ask).encode())
    with urllib.request.urlopen(req, timeout=10) as resp:
        return json.loads(resp.read())


class FaultProxy:
    """Local reverse proxy in front of sync_dev_server.mjs for Drill 7."""

    def __init__(self, backend_url):
        self.backend_url = backend_url
        self.mode = 'normal'
        self.delay_s = 0.0
        proxy = self

        class Handler(http.server.BaseHTTPRequestHandler):
            def log_message(self, *args):
                pass

            def cors_headers(self):
                origin = self.headers.get('Origin') or '*'
                self.send_header('access-control-allow-origin', origin)
                self.send_header(
                    'access-control-allow-headers',
                    'authorization, content-type, x-lrf-base, x-lrf-key, x-lrf-meta, x-lrf-replace, x-lrf-type',
                )
                self.send_header('access-control-allow-methods', 'GET, PUT, POST, DELETE, OPTIONS')
                self.send_header(
                    'access-control-expose-headers',
                    'x-lrf-etag, x-lrf-final-url, x-lrf-meta, x-lrf-token, x-lrf-type, content-type, retry-after',
                )

            def do_OPTIONS(self):
                if proxy.mode == 'gone':
                    self.close_connection = True
                    return
                self.send_response(204)
                self.cors_headers()
                self.end_headers()

            def handle_req(self):
                clen = int(self.headers.get('Content-Length') or 0)
                body = self.rfile.read(clen) if clen else None
                m = proxy.mode
                if m == 'gone':
                    self.connection.close()
                    return
                if m == 'slow':
                    time.sleep(proxy.delay_s)
                elif m == 'refuse_503':
                    payload = b'{"error":"Service temporarily unavailable"}'
                    self.send_response(503)
                    self.cors_headers()
                    self.send_header('content-type', 'application/json')
                    self.send_header('content-length', str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                    return
                elif m == 'refuse_500':
                    payload = b'Internal Server Error'
                    self.send_response(500)
                    self.cors_headers()
                    self.send_header('content-type', 'text/plain')
                    self.send_header('content-length', str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                    return
                elif m == 'refuse_429':
                    payload = b'{"error":"locked","until":"2027-06-10T16:00:00.000Z"}'
                    self.send_response(429)
                    self.cors_headers()
                    self.send_header('content-type', 'application/json')
                    self.send_header('content-length', str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                    return
                elif m == 'rubbish_html':
                    payload = b'<html><body>Captive portal login</body></html>'
                    self.send_response(200)
                    self.cors_headers()
                    self.send_header('content-type', 'text/html')
                    self.send_header('content-length', str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                    return
                elif m == 'rubbish_bad_json':
                    payload = b'{"plan": {"etag": "broken"'
                    self.send_response(200)
                    self.cors_headers()
                    self.send_header('content-type', 'application/json')
                    self.send_header('content-length', str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                    return
                elif m == 'rubbish_corrupt_plan' and self.path == '/plan' and self.command == 'GET':
                    payload = b'not-valid-gzip-payload'
                    self.send_response(200)
                    self.cors_headers()
                    self.send_header('x-lrf-etag', '"corrupt-etag"')
                    self.send_header(
                        'x-lrf-meta',
                        '%7B%22enc%22%3A%22gzip%22%2C%22savedAt%22%3A%222027-06-10T14%3A00%3A00Z%22%7D',
                    )
                    self.send_header('content-length', str(len(payload)))
                    self.end_headers()
                    self.wfile.write(payload)
                    return

                fwd = {k: v for k, v in self.headers.items() if k.lower() not in ('host', 'content-length')}
                req = urllib.request.Request(proxy.backend_url + self.path, data=body, headers=fwd, method=self.command)
                try:
                    with urllib.request.urlopen(req, timeout=20) as resp:
                        data = resp.read()
                        self.send_response(resp.status)
                        for k, v in resp.headers.items():
                            if k.lower() not in ('transfer-encoding', 'connection', 'content-length'):
                                self.send_header(k, v)
                        self.send_header('content-length', str(len(data)))
                        self.end_headers()
                        self.wfile.write(data)
                except urllib.error.HTTPError as err:
                    data = err.read()
                    self.send_response(err.code)
                    for k, v in err.headers.items():
                        if k.lower() not in ('transfer-encoding', 'connection', 'content-length'):
                            self.send_header(k, v)
                    self.send_header('content-length', str(len(data)))
                    self.end_headers()
                    self.wfile.write(data)

            do_GET = do_POST = do_PUT = do_DELETE = handle_req

        self.srv = socketserver.ThreadingTCPServer(('127.0.0.1', 0), Handler)
        threading.Thread(target=self.srv.serve_forever, daemon=True).start()
        self.url = 'http://127.0.0.1:%d' % self.srv.server_address[1]

    def shutdown(self):
        self.srv.shutdown()


# ───────────────────────────── browser helpers ─────────────────────────────

def wait_ready(page, check_inv=True):
    page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=40000)
    page.evaluate('if (window.LRFSync) { LRFSync.timing.push = 200; LRFSync.timing.idle = 200; }')
    if check_inv:
        page.wait_for_function(
            "(() => { const s = LRFApp.state; return !!s.unreadable || !!s.plan.seedInventory || s.inventoryRead === 'ready' || s.inventoryRead === 'failed'; })()",
            timeout=15000,
        )
    page.wait_for_timeout(120)


def wait_saved(page, timeout=15000):
    page.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=timeout)


def wait_count_gt(page, prev_n, timeout=10.0):
    """Wait until the browser's saved plan count moves past prev_n (works even when sync is failing)."""
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        cur = plan_store.read_count(page)
        if cur is not None and int(cur) > prev_n:
            return int(cur)
        page.wait_for_timeout(80)
    raise TimeoutError(f'plan count stayed at {prev_n} after {timeout}s')


def settled(page, status=None, timeout=40000):
    page.wait_for_function(
        "(want) => { const c = LRFApp.syncInfo(); return !c.busy && !['checking', 'sending', 'receiving', 'joining'].includes(c.status) && (!want || c.status === want) && (want !== 'in-step' || LRFApp.contentKey() === (JSON.parse(localStorage.getItem('lrf-next:sync') || '{}').key)); }",
        arg=status,
        timeout=timeout,
    )
    page.wait_for_timeout(120)
    return page.evaluate('LRFApp.syncInfo()')


def inspect_copy(page, wait_same=False, timeout=3.0):
    """Compare working store and lrf-next-plan second copy via tests/plan_store.py."""
    ls_text = plan_store.read_text(page)
    ls_count = plan_store.read_count(page)
    ls_n = int(ls_count) if ls_count is not None else None
    if wait_same and ls_n is not None:
        got = plan_store.wait_for_copy(page, expected_n=ls_n, timeout=timeout)
    else:
        got = plan_store.read_copy(page)
    rec = got.get('record') if isinstance(got, dict) else None
    if not rec:
        return {'relation': 'none', 'lsN': ls_n, 'copyN': None, 'valid': False}
    val = page.evaluate(VALIDATE_PLAN_JSON_JS, rec.get('text') or '')
    valid = bool(val.get('valid'))
    copy_n = rec.get('n')
    relation = 'other'
    if ls_n is not None and copy_n == ls_n and rec.get('text') == ls_text and valid:
        relation = 'same'
    elif ls_n is not None and copy_n == ls_n and rec.get('text') != ls_text:
        relation = 'mismatch-same-n'
    elif ls_n is not None and copy_n is not None and copy_n < ls_n and valid:
        relation = 'plainly-older'
    elif ls_n is not None and copy_n is not None and copy_n > ls_n:
        relation = 'newer-than-ls'
    elif not valid:
        relation = 'corrupt'
    elif ls_n is None and valid:
        relation = 'ls-cleared-copy-valid'
    return {
        'relation': relation,
        'lsN': ls_n,
        'copyN': copy_n,
        'valid': valid,
        'plantings': val.get('plantings'),
    }


def make_page(browser, width, height=900, clock_iso='2027-06-01T14:00:00.000Z', timezone_id=None, sample=False, downloads=False):
    kwargs = {'viewport': {'width': width, 'height': height}}
    if timezone_id:
        kwargs['timezone_id'] = timezone_id
    if downloads:
        kwargs['accept_downloads'] = True
    ctx = browser.new_context(**kwargs)
    if clock_iso:
        ctx.add_init_script(make_clock_js(clock_iso))
    page = ctx.new_page()
    page.set_default_timeout(25000)
    page.errors = []
    page.on('pageerror', lambda e: page.errors.append(str(e)[:300]))
    if sample:
        page.route('**/data/**', lambda r: r.abort())
    return ctx, page


def find_renderer_pids(user_data_dir):
    pids = []
    for entry in os.listdir('/proc'):
        if not entry.isdigit():
            continue
        try:
            with open('/proc/%s/cmdline' % entry, 'rb') as fh:
                cmd = fh.read().decode('utf-8', 'replace')
        except OSError:
            continue
        if user_data_dir in cmd and '--type=renderer' in cmd:
            pids.append(int(entry))
    return pids


def extract_old_build(repo_dir, app_dir, commit, dest):
    os.makedirs(dest, exist_ok=True)
    proc = subprocess.run(
        ['git', '-C', repo_dir, 'archive', commit, 'js', 'css', 'index.html', 'icons'],
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        check=True,
    )
    with tarfile.open(fileobj=io.BytesIO(proc.stdout), mode='r:*') as tf:
        tf.extractall(dest, filter='data')
    idx = os.path.join(dest, 'index.html')
    html = Path(idx).read_text(encoding='utf-8')
    html = re.sub(r'<link[^>]+rel="manifest"[^>]*>\s*', '', html)
    Path(idx).write_text(html, encoding='utf-8')
    shutil.copytree(os.path.join(app_dir, 'data'), os.path.join(dest, 'data'), dirs_exist_ok=True)


def route_origin_to_dir(page, origin, root_dir):
    def handler(route):
        url = route.request.url
        if not url.startswith(origin):
            route.continue_()
            return
        rel = url[len(origin):].split('?')[0].lstrip('/') or 'index.html'
        fpath = os.path.join(root_dir, rel)
        if os.path.isfile(fpath):
            ctype = 'application/octet-stream'
            if fpath.endswith('.html'):
                ctype = 'text/html; charset=utf-8'
            elif fpath.endswith('.js'):
                ctype = 'application/javascript; charset=utf-8'
            elif fpath.endswith('.css'):
                ctype = 'text/css; charset=utf-8'
            elif fpath.endswith('.json'):
                ctype = 'application/json; charset=utf-8'
            elif fpath.endswith('.jpg'):
                ctype = 'image/jpeg'
            elif fpath.endswith('.png'):
                ctype = 'image/png'
            route.fulfill(status=200, content_type=ctype, body=Path(fpath).read_bytes())
        else:
            route.fulfill(status=404, body=b'not found')
    page.route(f'{origin}/**', handler)


# ───────────────────────────── the ten drills ─────────────────────────────

def main():
    target, shots, repo = sys.argv[1], sys.argv[2], sys.argv[3]
    os.makedirs(shots, exist_ok=True)
    photo_path = os.path.join(target, 'data', 'farm-map.jpg')
    only_raw = os.environ.get('ONLY', '').strip()
    only = {x.strip().lower() for x in only_raw.split(',') if x.strip()} if only_raw else None

    results, failed = [], []

    def check(name, ok, detail=None):
        line = ('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:900])
        results.append(line)
        if not ok:
            failed.append(name)
        if os.environ.get('LIVE'):
            print(line[:1000], file=sys.stderr, flush=True)

    def want(drill_id):
        return only is None or drill_id in only

    app_srv, app_origin = start_static_server(target)
    app_url = app_origin + '/index.html'
    sync_proc, sync_url = start_sync_server(repo)

    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
            try:
                # ── DRILL 1: Mid-save kills (passing paths) ──
                if want('d1'):
                    # 1A: Tab close mid-debounce (pagehide flush)
                    name_1a = 'd1: tab close mid-debounce flushes planting edit, tick, watering and test'
                    prof = tempfile.mkdtemp(prefix='lrf-d1a-')
                    try:
                        ctx = pw.chromium.launch_persistent_context(
                            prof, executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], viewport={'width': 1280, 'height': 900}
                        )
                        ctx.add_init_script(make_clock_js('2027-12-20T15:00:00.000Z'))
                        page = ctx.pages[0] if ctx.pages else ctx.new_page()
                        page.goto(app_url)
                        wait_ready(page)
                        sub = page.evaluate(SEED_BASELINE_JS, '2027-12-01')
                        wait_saved(page)
                        inspect_copy(page, wait_same=True)
                        base = page.evaluate(COUNTS_JS)
                        sow1 = sub['sowable'][1]
                        target_pid = sub['plainPlantings'][0]['id']
                        page.evaluate(
                            """([sub, sow1, pid]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              A.updatePlanting(pid, { note: 'd1-pagehide-note' }, 'D1 note');
                              A.recordSowing(sow1.id, { date: sow1.day });
                              let b = A.state.plan.lrfNext.waterFeed;
                              const z = b.zones['z-drill-1'];
                              b = W.put(b, 'reports', W.run(z, { id: 'run-d1-close', at: '2027-06-05T09:00:00.000Z', entered: '2027-06-05T09:10:00.000Z', status: 'Completed', elapsed: 15, planned: 15, meter: 22, source: 'Observation' }));
                              b = L.save(b, 'lab-d1-close', { kind: 'water', date: '2027-06-05', lab: 'Example Lab', reportId: 'R-D1C', sampleName: 'Well', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.8', unit: '', method: 'meter' }] }, A.state.plan);
                              A.saveWaterFeed(b, 'D1 close water and test');
                            }""",
                            [sub, sow1, target_pid],
                        )
                        page.close()
                        time.sleep(0.25)
                        ctx.close()

                        ctx2 = pw.chromium.launch_persistent_context(
                            prof, executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], viewport={'width': 1280, 'height': 900}
                        )
                        ctx2.add_init_script(make_clock_js('2027-12-20T15:00:00.000Z'))
                        p2 = ctx2.pages[0] if ctx2.pages else ctx2.new_page()
                        p2.goto(app_url)
                        wait_ready(p2)
                        after = p2.evaluate(COUNTS_JS)
                        note = p2.evaluate('(id) => (LRFApp.state.plan.plantings.find(x => x.id === id) || {}).note || ""', target_pid)
                        unr = p2.evaluate('LRFApp.state.unreadable')
                        copy_info = inspect_copy(p2)
                        ok_1a = (
                            not unr
                            and note == 'd1-pagehide-note'
                            and after['plantings'] == base['plantings']
                            and after['ticks'] == base['ticks'] + 1
                            and after['seedsTotal'] == round(base['seedsTotal'] - sow1['est'], 3)
                            and after['waterings'] == base['waterings'] + 1
                            and after['tests'] == base['tests'] + 1
                            and copy_info['relation'] in ('same', 'plainly-older')
                            and copy_info['valid']
                        )
                        check(name_1a, ok_1a, {'base': base, 'after': after, 'note': note, 'unr': unr, 'copy': copy_info})

                        # 1B: Renderer SIGKILL after Saved (reuses same profile)
                        name_1b = 'd1: renderer kill after Saved keeps tick, watering and test intact'
                        sow2 = sub['sowable'][2]
                        p2.evaluate(
                            """([sub, sow2]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              A.recordSowing(sow2.id, { date: sow2.day });
                              let b = A.state.plan.lrfNext.waterFeed;
                              const z = b.zones['z-drill-1'];
                              b = W.put(b, 'reports', W.run(z, { id: 'run-d1-kill', at: '2027-06-06T09:00:00.000Z', entered: '2027-06-06T09:10:00.000Z', status: 'Completed', elapsed: 15, planned: 15, meter: 20, source: 'Observation' }));
                              b = L.save(b, 'lab-d1-kill', { kind: 'soil', date: '2027-06-06', lab: 'Example Lab', reportId: 'R-D1K', sampleName: 'South', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.6', unit: '', method: '1:1 water' }] }, A.state.plan);
                              A.saveWaterFeed(b, 'D1 kill water and test');
                            }""",
                            [sub, sow2],
                        )
                        wait_saved(p2)
                        inspect_copy(p2, wait_same=True)
                        for pid in find_renderer_pids(prof):
                            try:
                                os.kill(pid, signal.SIGKILL)
                            except OSError:
                                pass
                        time.sleep(0.35)
                        try:
                            ctx2.close()
                        except Exception:
                            pass

                        ctx3 = pw.chromium.launch_persistent_context(
                            prof, executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], viewport={'width': 1280, 'height': 900}
                        )
                        ctx3.add_init_script(make_clock_js('2027-12-20T15:00:00.000Z'))
                        p3 = ctx3.pages[0] if ctx3.pages else ctx3.new_page()
                        p3.goto(app_url)
                        wait_ready(p3)
                        after_kill = p3.evaluate(COUNTS_JS)
                        unr_kill = p3.evaluate('LRFApp.state.unreadable')
                        copy_kill = inspect_copy(p3)
                        ok_1b = (
                            not unr_kill
                            and after_kill['plantings'] == after['plantings']
                            and after_kill['ticks'] == after['ticks'] + 1
                            and after_kill['seedsTotal'] == round(after['seedsTotal'] - sow2['est'], 3)
                            and after_kill['waterings'] == after['waterings'] + 1
                            and after_kill['tests'] == after['tests'] + 1
                            and copy_kill['relation'] in ('same', 'plainly-older')
                            and copy_kill['valid']
                        )
                        check(name_1b, ok_1b, {'before': after, 'after': after_kill, 'unr': unr_kill, 'copy': copy_kill})

                        # 1C: Split write (COUNT_KEY incremented without updating plan)
                        name_1c = 'd1: split write (count incremented without plan) reopens cleanly and allows saving'
                        prev_text = plan_store.read_text(p3)
                        prev_n = int(plan_store.read_count(p3) or '0')
                        plan_store.write_plan_and_count(p3, prev_text, str(prev_n + 1))
                        ctx3.close()

                        ctx4 = pw.chromium.launch_persistent_context(
                            prof, executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], viewport={'width': 1280, 'height': 900}
                        )
                        ctx4.add_init_script(make_clock_js('2027-12-20T15:00:00.000Z'))
                        p4 = ctx4.pages[0] if ctx4.pages else ctx4.new_page()
                        p4.goto(app_url)
                        wait_ready(p4)
                        split_counts = p4.evaluate(COUNTS_JS)
                        split_unr = p4.evaluate('LRFApp.state.unreadable')
                        p4.evaluate('(id) => LRFApp.updatePlanting(id, { note: "post-split-ok" }, "Post split")', target_pid)
                        wait_saved(p4)
                        post_split_n = int(plan_store.read_count(p4) or '0')
                        ok_1c = (
                            not split_unr
                            and split_counts['plantings'] == after_kill['plantings']
                            and split_counts['ticks'] == after_kill['ticks']
                            and split_counts['waterings'] == after_kill['waterings']
                            and split_counts['tests'] == after_kill['tests']
                            and post_split_n == prev_n + 2
                        )
                        check(name_1c, ok_1c, {'unr': split_unr, 'counts': split_counts, 'postN': post_split_n, 'prevN': prev_n})
                        ctx4.close()
                    except Exception as exc:
                        check(name_1a, False, str(exc)[:300])
                    finally:
                        shutil.rmtree(prof, ignore_errors=True)

                    # 1D: Lost sync PUT /plan ack after server write
                    name_1d = 'd1: lost sync PUT ack after server write recovers in-step with zero loss'
                    prof_s = tempfile.mkdtemp(prefix='lrf-d1d-')
                    try:
                        dev_call(sync_url, wipe=True)
                        ctx = pw.chromium.launch_persistent_context(
                            prof_s, executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], viewport={'width': 1280, 'height': 900}
                        )
                        ctx.add_init_script(make_clock_js('2027-12-20T15:00:00.000Z'))
                        page = ctx.pages[0] if ctx.pages else ctx.new_page()
                        page.goto(app_url)
                        wait_ready(page)
                        sub = page.evaluate(SEED_BASELINE_JS, '2027-12-01')
                        wait_saved(page)
                        page.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Drill1Sync')", [sync_url, KEY])
                        settled(page, 'in-step')
                        base_s = page.evaluate(COUNTS_JS)
                        target_pid = sub['plainPlantings'][0]['id']

                        forwarded = [False]

                        def lose_ack(route):
                            if route.request.method == 'PUT' and '/plan' in route.request.url:
                                hdrs = {k: v for k, v in route.request.headers.items() if k.lower() not in ('host', 'content-length')}
                                req = urllib.request.Request(route.request.url, method='PUT', data=route.request.post_data_buffer, headers=hdrs)
                                try:
                                    urllib.request.urlopen(req, timeout=10).read()
                                    forwarded[0] = True
                                except Exception:
                                    pass
                                route.abort('connectionreset')
                            else:
                                route.continue_()

                        n_1d = int(plan_store.read_count(page) or '0')
                        page.route(f'{sync_url}/**', lose_ack)
                        page.evaluate(
                            """([pid]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              A.updatePlanting(pid, { note: 'd1-lost-ack-note' }, 'Lost ack note');
                              let b = A.state.plan.lrfNext.waterFeed;
                              const z = b.zones['z-drill-1'];
                              b = W.put(b, 'reports', W.run(z, { id: 'run-d1-ack', at: '2027-06-07T09:00:00.000Z', entered: '2027-06-07T09:10:00.000Z', status: 'Completed', elapsed: 12, planned: 12, meter: 16, source: 'Observation' }));
                              A.saveWaterFeed(b, 'Lost ack water');
                            }""",
                            [target_pid],
                        )
                        wait_count_gt(page, n_1d)
                        deadline = time.monotonic() + 10.0
                        while not forwarded[0] and time.monotonic() < deadline:
                            page.wait_for_timeout(100)
                        page.wait_for_timeout(300)
                        ctx.close()

                        ctx2 = pw.chromium.launch_persistent_context(
                            prof_s, executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], viewport={'width': 1280, 'height': 900}
                        )
                        ctx2.add_init_script(make_clock_js('2027-12-20T15:00:00.000Z'))
                        p2 = ctx2.pages[0] if ctx2.pages else ctx2.new_page()
                        p2.goto(app_url)
                        wait_ready(p2)
                        st2 = settled(p2)
                        after_s = p2.evaluate(COUNTS_JS)
                        note_s = p2.evaluate('(id) => (LRFApp.state.plan.plantings.find(x => x.id === id) || {}).note || ""', target_pid)
                        copy_s = inspect_copy(p2)
                        ok_1d = (
                            forwarded[0]
                            and st2['status'] == 'in-step'
                            and note_s == 'd1-lost-ack-note'
                            and after_s['plantings'] == base_s['plantings']
                            and after_s['waterings'] == base_s['waterings'] + 1
                            and after_s['ticks'] == base_s['ticks']
                            and after_s['tests'] == base_s['tests']
                            and copy_s['relation'] in ('same', 'plainly-older')
                            and copy_s['valid']
                        )
                        check(name_1d, ok_1d, {'forwarded': forwarded[0], 'sync': st2, 'after': after_s, 'note': note_s, 'copy': copy_s})
                        ctx2.close()
                    except Exception as exc:
                        check(name_1d, False, str(exc)[:300])
                    finally:
                        shutil.rmtree(prof_s, ignore_errors=True)

                # ── DRILL 2: Full store (passing edit + tick + retry paths) ──
                if want('d2'):
                    name_2a = 'd2: full browser refuses edit and tick honestly without moving count or copy'
                    name_2b = 'd2: freeing room and retrying saves pending edit and tick with exact counts'
                    ctx, page = make_page(browser, 1280, clock_iso='2027-12-20T15:00:00.000Z')
                    try:
                        page.goto(app_url)
                        wait_ready(page)
                        sub = page.evaluate(SEED_BASELINE_JS, '2027-12-01')
                        wait_saved(page)
                        copy_before = inspect_copy(page, wait_same=True)
                        base = page.evaluate(COUNTS_JS)
                        before_n = int(plan_store.read_count(page) or '0')
                        before_text = plan_store.read_text(page)
                        sow1 = sub['sowable'][1]
                        bed_p = sub['plainPlantings'][0]

                        page.evaluate("(bedId) => LRFApp.select({ type: 'bed', id: bedId })", bed_p['bedId'])
                        page.wait_for_timeout(200)
                        page.evaluate(plan_store.refuse_js(quota=True))
                        page.evaluate(
                            """([pid, sow1]) => {
                              LRFApp.updatePlanting(pid, { note: 'd2-full-edit' }, 'Full store edit');
                              LRFApp.recordSowing(sow1.id, { date: sow1.day });
                            }""",
                            [bed_p['id'], sow1],
                        )
                        page.wait_for_function("document.getElementById('saveState').dataset.state === 'error'", timeout=10000)
                        page.wait_for_timeout(150)

                        ui_full = page.evaluate(
                            """() => {
                              const el = document.getElementById('saveState');
                              const noteLine = [...document.querySelectorAll('.card-said, .insp-saved')].find(x => x.offsetParent);
                              return {
                                state: el ? el.dataset.state : null,
                                text: el ? el.textContent : '',
                                cardState: noteLine ? noteLine.dataset.state : null,
                              };
                            }"""
                        )
                        full_n = int(plan_store.read_count(page) or '-1')
                        full_text = plan_store.read_text(page)
                        copy_full = inspect_copy(page)
                        ok_2a = (
                            ui_full['state'] == 'error'
                            and 'Browser full' in ui_full['text']
                            and 'not saved' in ui_full['text']
                            and ui_full['cardState'] != 'saved'
                            and full_n == before_n
                            and full_text == before_text
                            and copy_before['relation'] == 'same'
                            and copy_full['relation'] == 'same'
                            and copy_full['copyN'] == before_n
                            and not page.errors
                        )
                        check(name_2a, ok_2a, {'ui': ui_full, 'beforeN': before_n, 'fullN': full_n, 'copy': copy_full, 'errors': page.errors})

                        # Free room and retry by clicking #saveState
                        page.evaluate(plan_store.allow_js())
                        page.click('#saveState')
                        wait_saved(page)
                        copy_recovered = inspect_copy(page, wait_same=True)
                        page.reload()
                        wait_ready(page)
                        after = page.evaluate(COUNTS_JS)
                        note_after = page.evaluate('(id) => (LRFApp.state.plan.plantings.find(x => x.id === id) || {}).note || ""', bed_p['id'])
                        after_n = int(plan_store.read_count(page) or '-1')
                        ok_2b = (
                            note_after == 'd2-full-edit'
                            and after['plantings'] == base['plantings']
                            and after['ticks'] == base['ticks'] + 1
                            and after['seedsTotal'] == round(base['seedsTotal'] - sow1['est'], 3)
                            and after['waterings'] == base['waterings']
                            and after['tests'] == base['tests']
                            and after_n == before_n + 1
                            and copy_recovered['relation'] == 'same'
                            and not page.errors
                        )
                        check(name_2b, ok_2b, {'base': base, 'after': after, 'note': note_after, 'afterN': after_n, 'copy': copy_recovered})
                    except Exception as exc:
                        check(name_2a, False, str(exc)[:300])
                    finally:
                        ctx.close()

                # ── DRILL 3: Two devices offline for a week (Laptop 1480 + Phone 390) ──
                if want('d3'):
                    name_3a = 'd3: week offline join preserves all counts and converges both devices'
                    name_3b = 'd3: week offline join keeps moved-vs-deleted plantings, resized bed planting, and reports shared tray'
                    dev_call(sync_url, wipe=True)
                    ctx_a, A = make_page(browser, 1480, 900, clock_iso='2027-06-01T14:00:00.000Z')
                    ctx_b, B = make_page(browser, 390, 844, clock_iso='2027-06-01T14:00:00.000Z', sample=True)
                    try:
                        A.goto(app_url)
                        wait_ready(A)
                        sub = A.evaluate(SEED_BASELINE_JS, '2027-05-30')
                        wait_saved(A)
                        A.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Laptop')", [sync_url, KEY])
                        settled(A, 'in-step')
                        A.evaluate('() => LRFApp.sync().setJoin(true)')
                        settled(A, 'in-step')

                        B.goto(app_url)
                        wait_ready(B)
                        B.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Phone')", [sync_url, KEY])
                        settled(B, 'in-step')
                        B.wait_for_function('!LRFApp.isSample()', timeout=30000)
                        B.evaluate('() => LRFApp.sync().setJoin(true)')
                        settled(B, 'in-step')
                        A.evaluate("() => LRFApp.sync().run('poll')")
                        settled(A, 'in-step')

                        base = A.evaluate(COUNTS_JS)
                        sow_a = sub['sowable'][1]
                        sow_b = sub['sowable'][2]
                        sow_both = sub['sowable'][3]
                        live_both = sub['liveTrays'][0]
                        p_move_a = sub['plainPlantings'][0]
                        p_del_a = sub['plainPlantings'][1]
                        bed_resize = sub['bigBeds'][0]
                        bed_add_a = sub['bigBeds'][1]
                        bed_add_b = sub['bigBeds'][2]

                        off_a = [True]
                        off_b = [True]
                        A.route(f'{sync_url}/**', lambda r: r.abort('internetdisconnected') if off_a[0] else r.continue_())
                        B.route(f'{sync_url}/**', lambda r: r.abort('internetdisconnected') if off_b[0] else r.continue_())

                        n_a_before = int(plan_store.read_count(A) or '0')
                        n_b_before = int(plan_store.read_count(B) or '0')
                        A.evaluate(
                            """([sub, sowA, sowBoth, liveBoth, pMoveA, pDelA, bedResize, bedAddA]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              window.__setDrillDayOffset(1);
                              A.addPlantings([
                                { id: LRFApp.uid(), bedId: bedAddA.id, cropId: 'lettuce_head', date: '2027-05-25', ft: 10, startFt: 0 },
                                { id: LRFApp.uid(), bedId: bedAddA.id, cropId: 'radish', date: '2027-08-15', ft: 10, startFt: 15 },
                              ], 'A adds');
                              window.__setDrillDayOffset(2);
                              A.recordSowing(sowA.id, { date: '2027-06-02' });
                              A.recordSowing(sowBoth.id, { date: '2027-06-02' });
                              A.recordSowing(liveBoth.id, { date: '2027-06-02' });
                              window.__setDrillDayOffset(3);
                              const p1 = A.state.plan.plantings.find(x => x.id === pMoveA.id);
                              const nextD = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(p1.date), 7));
                              A.updatePlanting(pMoveA.id, { date: nextD, note: 'moved-laptop' }, 'Move A');
                              A.removePlantings([pDelA.id]);
                              window.__setDrillDayOffset(4);
                              A.updateBeds([bedResize.id], { l: 20 }, 'Shrink bed');
                              let book = A.state.plan.lrfNext.waterFeed;
                              const z = book.zones['z-drill-1'];
                              book = W.put(book, 'reports', W.run(z, { id: 'run-d3-a1', at: '2027-06-05T07:00:00.000Z', entered: '2027-06-05T07:15:00.000Z', status: 'Completed', elapsed: 15, planned: 15, meter: 20, source: 'Observation' }));
                              book = W.put(book, 'reports', W.run(z, { id: 'run-d3-a2', at: '2027-06-07T07:00:00.000Z', entered: '2027-06-07T07:15:00.000Z', status: 'Completed', elapsed: 12, planned: 12, meter: 16, source: 'Observation' }));
                              book = L.save(book, 'lab-d3-a1', { kind: 'soil', date: '2027-06-05', lab: 'Example Lab', reportId: 'R-D3-A1', sampleName: 'South Field', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'Nitrate-N', value: '35', unit: 'ppm', method: 'KCl' }] }, A.state.plan);
                              A.saveWaterFeed(book, 'A water and test');
                            }""",
                            [sub, sow_a, sow_both, live_both, p_move_a, p_del_a, bed_resize, bed_add_a],
                        )
                        B.evaluate(
                            """([sub, sowB, sowBoth, liveBoth, pMoveA, pDelA, bedResize, bedAddB]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              window.__setDrillDayOffset(1);
                              A.addPlantings([
                                { id: LRFApp.uid(), bedId: bedAddB.id, cropId: 'carrot', date: '2027-05-25', ft: 10, startFt: 0 },
                                { id: LRFApp.uid(), bedId: bedAddB.id, cropId: 'beet', date: '2027-08-20', ft: 10, startFt: 15 },
                              ], 'B adds');
                              A.addPlantings([
                                { id: LRFApp.uid(), bedId: bedResize.id, cropId: 'kale', date: '2027-07-10', ft: 35, note: 'planted-on-resized' },
                              ], 'B on resized');
                              window.__setDrillDayOffset(5);
                              A.recordSowing(sowB.id, { date: '2027-06-05' });
                              A.recordSowing(sowBoth.id, { date: '2027-06-05' });
                              A.recordSowing(liveBoth.id, { date: '2027-06-05' });
                              A.removePlantings([pMoveA.id]);
                              const p2 = A.state.plan.plantings.find(x => x.id === pDelA.id);
                              const nextD2 = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(p2.date), 5));
                              A.updatePlanting(pDelA.id, { date: nextD2, note: 'moved-phone' }, 'Move B');
                              window.__setDrillDayOffset(6);
                              let book = A.state.plan.lrfNext.waterFeed;
                              const z = book.zones['z-drill-1'];
                              book = W.put(book, 'reports', W.run(z, { id: 'run-d3-b1', at: '2027-06-04T08:00:00.000Z', entered: '2027-06-04T08:10:00.000Z', status: 'Completed', elapsed: 18, planned: 18, meter: 25, source: 'Observation' }));
                              book = W.put(book, 'reports', W.run(z, { id: 'run-d3-b2', at: '2027-06-06T08:00:00.000Z', entered: '2027-06-06T08:10:00.000Z', status: 'Completed', elapsed: 14, planned: 14, meter: 19, source: 'Observation' }));
                              book = L.save(book, 'lab-d3-b1', { kind: 'sap', date: '2027-06-06', lab: 'Example Lab', reportId: 'R-D3-B1', sampleName: 'Tomato Sap', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'Potassium', value: '4100', unit: 'ppm', method: 'sap' }] }, A.state.plan);
                              A.saveWaterFeed(book, 'B water and test');
                            }""",
                            [sub, sow_b, sow_both, live_both, p_move_a, p_del_a, bed_resize, bed_add_b],
                        )
                        wait_count_gt(A, n_a_before)
                        wait_count_gt(B, n_b_before)

                        dev_call(sync_url, add=7 * 86400)
                        A.evaluate('window.__setDrillDayOffset(7)')
                        B.evaluate('window.__setDrillDayOffset(7)')
                        off_a[0] = False
                        A.evaluate("() => LRFApp.sync().run('online')")
                        settled(A, 'in-step')
                        off_b[0] = False
                        B.evaluate("() => LRFApp.sync().run('online')")
                        settled(B, 'in-step')
                        joined_b = B.evaluate('LRFApp.joined()')
                        A.evaluate("() => LRFApp.sync().run('poll')")
                        settled(A, 'in-step')

                        ca = A.evaluate(COUNTS_JS)
                        cb = B.evaluate(COUNTS_JS)
                        copy_a = inspect_copy(A, wait_same=True)
                        copy_b = inspect_copy(B, wait_same=True)
                        exp_seeds = round(base['seedsTotal'] - sow_a['est'] - sow_b['est'] - sow_both['est'], 3)
                        ok_3a = (
                            ca == cb
                            and ca['plantings'] == base['plantings'] + 5
                            and ca['ticks'] == base['ticks'] + 4
                            and ca['seedsTotal'] == exp_seeds
                            and ca['waterings'] == base['waterings'] + 4
                            and ca['tests'] == base['tests'] + 2
                            and copy_a['relation'] == 'same'
                            and copy_b['relation'] == 'same'
                            and not A.errors
                            and not B.errors
                        )
                        check(name_3a, ok_3a, {'base': base, 'ca': ca, 'cb': cb, 'expSeeds': exp_seeds, 'copyA': copy_a, 'copyB': copy_b})

                        det = B.evaluate(
                            """([sowBoth, liveBoth, pMoveA, pDelA, bedResize]) => {
                              const P = LRFApp.state.plan;
                              const findP = id => P.plantings.find(x => x.id === id) || null;
                              const tp = findP(sowBoth.id);
                              const lv = findP(liveBoth.id);
                              const m1 = findP(pMoveA.id);
                              const m2 = findP(pDelA.id);
                              const bed = P.beds.find(b => b.id === bedResize.id);
                              const onResized = P.plantings.filter(p => p.bedId === bedResize.id && p.note === 'planted-on-resized');
                              return {
                                tpDay: tp && tp.done && tp.done.sow,
                                tpUseLen: tp && tp.workflow && (tp.workflow.seedUse || []).length,
                                liveDay: lv && lv.done && lv.done.sow,
                                m1Note: m1 && m1.note,
                                m2Note: m2 && m2.note,
                                bedL: bed && bed.l,
                                onResizedFt: onResized[0] && onResized[0].ft,
                              };
                            }""",
                            [sow_both, live_both, p_move_a, p_del_a, bed_resize],
                        )
                        rows = (joined_b or {}).get('rows') or []
                        twice_rows = [r for r in rows if isinstance(r, dict) and 'Recorded on both devices' in (r.get('note') or '')]
                        kept_rows = [r for r in rows if isinstance(r, dict) and r.get('where') == 'kept']
                        ok_3b = (
                            det['tpDay'] == '2027-06-02'
                            and det['tpUseLen'] == 1
                            and det['liveDay'] == '2027-06-02'
                            and det['m1Note'] == 'moved-laptop'
                            and det['m2Note'] == 'moved-phone'
                            and det['bedL'] == 20
                            and det['onResizedFt'] == 35
                            and len(twice_rows) == 2
                            and len(kept_rows) == 2
                        )
                        check(name_3b, ok_3b, {'det': det, 'twiceRows': len(twice_rows), 'keptRows': len(kept_rows)})
                    except Exception as exc:
                        check(name_3a, False, str(exc)[:300])
                        check(name_3b, False, str(exc)[:300])
                    finally:
                        ctx_a.close()
                        ctx_b.close()

                # ── DRILL 4: Three devices, Phone 390 three weeks behind ──
                if want('d4'):
                    name_4 = 'd4: phone three weeks behind converges with laptop and desktop without losing work'
                    dev_call(sync_url, wipe=True)
                    ctx_a, A = make_page(browser, 1480, 900, clock_iso='2027-06-01T14:00:00.000Z')
                    ctx_b, B = make_page(browser, 1280, 900, clock_iso='2027-06-01T14:00:00.000Z', sample=True)
                    ctx_c, C = make_page(browser, 390, 844, clock_iso='2027-06-01T14:00:00.000Z', sample=True)
                    try:
                        A.goto(app_url)
                        wait_ready(A)
                        sub = A.evaluate(SEED_BASELINE_JS, '2027-05-30')
                        wait_saved(A)
                        A.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Laptop A')", [sync_url, KEY])
                        settled(A, 'in-step')
                        A.evaluate('() => LRFApp.sync().setJoin(true)')
                        settled(A, 'in-step')

                        for pg, label in [(B, 'Desktop B'), (C, 'Phone C')]:
                            pg.goto(app_url)
                            wait_ready(pg)
                            pg.evaluate('([u, k, l]) => LRFApp.sync().connect(u, k, l)', [sync_url, KEY, label])
                            settled(pg, 'in-step')
                            pg.wait_for_function('!LRFApp.isSample()', timeout=30000)
                            pg.evaluate('() => LRFApp.sync().setJoin(true)')
                            settled(pg, 'in-step')
                        for pg in (A, B, C):
                            pg.evaluate("() => LRFApp.sync().run('poll')")
                            settled(pg, 'in-step')

                        base = A.evaluate(COUNTS_JS)
                        off_c = [True]
                        C.route(f'{sync_url}/**', lambda r: r.abort('internetdisconnected') if off_c[0] else r.continue_())

                        sow_c = sub['sowable'][1]
                        bed_c = sub['bigBeds'][0]
                        note_p_c = sub['plainPlantings'][0]
                        del_p = sub['plainPlantings'][2]
                        n_c_before = int(plan_store.read_count(C) or '0')
                        C.evaluate(
                            """([sub, sowC, bedC, noteP]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              window.__setDrillDayOffset(2);
                              A.addPlantings([{ id: LRFApp.uid(), bedId: bedC.id, cropId: 'basil', date: '2027-07-15', ft: 10, note: 'from-3wk-behind-C' }], 'C add');
                              A.recordSowing(sowC.id, { date: '2027-06-02' });
                              A.updatePlanting(noteP.id, { note: 'edited-offline-by-C' }, 'C note');
                              let book = A.state.plan.lrfNext.waterFeed;
                              const z = book.zones['z-drill-1'];
                              book = W.put(book, 'reports', W.run(z, { id: 'run-d4-c1', at: '2027-06-03T07:00:00.000Z', entered: '2027-06-03T07:10:00.000Z', status: 'Completed', elapsed: 15, planned: 15, meter: 21, source: 'Observation' }));
                              book = L.save(book, 'lab-d4-c1', { kind: 'tissue', date: '2027-06-03', lab: 'Example Lab', reportId: 'R-D4-C1', sampleName: 'C Tissue', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'Nitrogen', value: '4.2', unit: '%', method: 'combustion' }] }, A.state.plan);
                              A.saveWaterFeed(book, 'C offline work');
                            }""",
                            [sub, sow_c, bed_c, note_p_c],
                        )
                        wait_count_gt(C, n_c_before)

                        rounds = [
                            (3, A, B, sub['sowable'][2], sub['bigBeds'][1], 'a', 1),
                            (7, B, A, sub['sowable'][3], sub['bigBeds'][2], 'b', 2),
                            (11, A, B, sub['sowable'][4], sub['bigBeds'][1], 'a', 3),
                            (14, B, A, sub['sowable'][5], sub['bigBeds'][2], 'b', 4),
                            (18, A, B, sub['sowable'][6], sub['bigBeds'][1], 'a', 5),
                            (21, B, A, sub['sowable'][7], sub['bigBeds'][2], 'b', 6),
                        ]
                        prev_day = 0
                        seed_drawn = sow_c['est']
                        for day_num, writer, reader, sow_item, bed_item, tag, ridx in rounds:
                            dev_call(sync_url, add=(day_num - prev_day) * 86400)
                            prev_day = day_num
                            A.evaluate('(d) => window.__setDrillDayOffset(d)', day_num)
                            B.evaluate('(d) => window.__setDrillDayOffset(d)', day_num)
                            date_iso = '2027-06-%02d' % (1 + day_num)
                            seed_drawn += sow_item['est']
                            writer.evaluate(
                                """([sub, sowItem, bedItem, tag, ridx, dateIso]) => {
                                  const A = LRFApp;
                                  const W = LRFWaterFeed;
                                  const L = LRFLabTests;
                                  A.addPlantings([{ id: LRFApp.uid(), bedId: bedItem.id, cropId: 'radish', date: '2027-08-01', ft: 5, startFt: (ridx - 1) * 5, note: 'd4-' + tag + '-' + ridx }], 'R' + ridx);
                                  A.recordSowing(sowItem.id, { date: dateIso });
                                  let book = A.state.plan.lrfNext.waterFeed;
                                  const z = book.zones['z-drill-1'];
                                  book = W.put(book, 'reports', W.run(z, { id: 'run-d4-' + tag + ridx, at: dateIso + 'T07:00:00.000Z', entered: dateIso + 'T07:10:00.000Z', status: 'Completed', elapsed: 10, planned: 10, meter: 14, source: 'Observation' }));
                                  if (ridx % 2 === 0) {
                                    book = L.save(book, 'lab-d4-' + tag + ridx, { kind: 'water', date: dateIso, lab: 'Example Lab', reportId: 'R-D4-' + ridx, sampleName: 'Round ' + ridx, gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.6', unit: '', method: 'meter' }] }, A.state.plan);
                                  }
                                  A.saveWaterFeed(book, 'Round ' + ridx);
                                }""",
                                [sub, sow_item, bed_item, tag, ridx, date_iso],
                            )
                            settled(writer, 'in-step')
                            reader.evaluate("() => LRFApp.sync().run('poll')")
                            settled(reader, 'in-step')

                        A.evaluate('(id) => LRFApp.removePlantings([id])', del_p['id'])
                        settled(A, 'in-step')
                        B.evaluate("() => LRFApp.sync().run('poll')")
                        settled(B, 'in-step')

                        C.evaluate('window.__setDrillDayOffset(21)')
                        off_c[0] = False
                        C.evaluate("() => LRFApp.sync().run('online')")
                        settled(C, 'in-step')
                        A.evaluate("() => LRFApp.sync().run('poll')")
                        settled(A, 'in-step')
                        B.evaluate("() => LRFApp.sync().run('poll')")
                        settled(B, 'in-step')

                        ca, cb, cc = A.evaluate(COUNTS_JS), B.evaluate(COUNTS_JS), C.evaluate(COUNTS_JS)
                        copies = [inspect_copy(pg, wait_same=True)['relation'] for pg in (A, B, C)]
                        ver = A.evaluate(
                            """([noteId, delId]) => ({
                              cNote: (LRFApp.state.plan.plantings.find(p => p.id === noteId) || {}).note || null,
                              cPlanting: LRFApp.state.plan.plantings.some(p => p.note === 'from-3wk-behind-C'),
                              delGone: !LRFApp.state.plan.plantings.some(p => p.id === delId),
                            })""",
                            [note_p_c['id'], del_p['id']],
                        )
                        exp_seeds = round(base['seedsTotal'] - seed_drawn, 3)
                        ok_4 = (
                            ca == cb == cc
                            and ca['plantings'] == base['plantings'] + 6
                            and ca['ticks'] == base['ticks'] + 7
                            and ca['seedsTotal'] == exp_seeds
                            and ca['waterings'] == base['waterings'] + 7
                            and ca['tests'] == base['tests'] + 4
                            and ver == {'cNote': 'edited-offline-by-C', 'cPlanting': True, 'delGone': True}
                            and copies == ['same', 'same', 'same']
                            and not (A.errors or B.errors or C.errors)
                        )
                        check(name_4, ok_4, {'base': base, 'ca': ca, 'cc': cc, 'expSeeds': exp_seeds, 'ver': ver, 'copies': copies})
                    except Exception as exc:
                        check(name_4, False, str(exc)[:300])
                    finally:
                        ctx_a.close()
                        ctx_b.close()
                        ctx_c.close()

                # ── DRILL 5: Clock +1 d NY, Auckland UTC+12, and -1 d NY ──
                if want('d5'):
                    name_5 = 'd5: wrong clocks and distant time zone converge with exact counts and zero date shift'
                    dev_call(sync_url, wipe=True)
                    ctx_a, A = make_page(browser, 1480, 900, clock_iso='2027-06-16T14:00:00.000Z', timezone_id='America/New_York')
                    ctx_b, B = make_page(browser, 390, 844, clock_iso='2027-06-15T14:00:00.000Z', timezone_id='Pacific/Auckland', sample=True)
                    ctx_c, C = make_page(browser, 1280, 900, clock_iso='2027-06-14T14:00:00.000Z', timezone_id='America/New_York', sample=True)
                    try:
                        A.goto(app_url)
                        wait_ready(A)
                        sub = A.evaluate(SEED_BASELINE_JS, '2027-06-10')
                        wait_saved(A)
                        A.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Clock+1d NY')", [sync_url, KEY])
                        settled(A, 'in-step')
                        A.evaluate('() => LRFApp.sync().setJoin(true)')
                        settled(A, 'in-step')

                        for pg, label in [(B, 'Auckland Phone'), (C, 'Clock-1d NY')]:
                            pg.goto(app_url)
                            wait_ready(pg)
                            pg.evaluate('([u, k, l]) => LRFApp.sync().connect(u, k, l)', [sync_url, KEY, label])
                            settled(pg, 'in-step')
                            pg.wait_for_function('!LRFApp.isSample()', timeout=30000)
                            pg.evaluate('() => LRFApp.sync().setJoin(true)')
                            settled(pg, 'in-step')
                        for pg in (A, B, C):
                            pg.evaluate("() => LRFApp.sync().run('poll')")
                            settled(pg, 'in-step')

                        date_js = """() => {
                          const p = LRFApp.state.plan.plantings[0];
                          const r = LRFApp.state.engine.calc(p);
                          const wf = LRFApp.state.plan.lrfNext.waterFeed;
                          return {
                            p0Date: p.date,
                            p0First: r && r.first ? LRFEngine.d2s(r.first) : null,
                            p0Sow: r && r.sow ? LRFEngine.d2s(r.sow) : null,
                            labs: LRFLabTests.all(wf).map(t => [t.id, t.date]).sort(),
                          };
                        }"""
                        pre_a, pre_b, pre_c = A.evaluate(date_js), B.evaluate(date_js), C.evaluate(date_js)
                        base = A.evaluate(COUNTS_JS)

                        off = {'A': True, 'B': True, 'C': True}
                        A.route(f'{sync_url}/**', lambda r: r.abort('internetdisconnected') if off['A'] else r.continue_())
                        B.route(f'{sync_url}/**', lambda r: r.abort('internetdisconnected') if off['B'] else r.continue_())
                        C.route(f'{sync_url}/**', lambda r: r.abort('internetdisconnected') if off['C'] else r.continue_())

                        n_before = {pg: int(plan_store.read_count(pg) or '0') for pg in (A, B, C)}
                        A.evaluate(
                            """([sub]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              A.addPlantings([{ id: LRFApp.uid(), bedId: sub.bigBeds[0].id, cropId: 'lettuce_head', date: '2027-05-25', ft: 10, note: 'd5-a' }], 'A add');
                              A.recordSowing(sub.sowable[1].id, { date: '2027-06-15' });
                              let book = A.state.plan.lrfNext.waterFeed;
                              const z = book.zones['z-drill-1'];
                              book = W.put(book, 'reports', W.run(z, { id: 'run-d5-a', at: '2027-06-16T08:00:00.000Z', entered: new Date().toISOString(), status: 'Completed', elapsed: 15, planned: 15, meter: 20, source: 'Observation' }));
                              book = L.save(book, 'lab-d5-a', { kind: 'soil', date: '2027-06-15', lab: 'Example Lab', reportId: 'R-D5-A', sampleName: 'Ahead', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.6', unit: '', method: '1:1 water' }] }, A.state.plan);
                              book = LRFWalkLog.problem(book, sub.gardenId, '2027-06-15', { code: 'edema', at: new Date().toISOString() });
                              A.saveWaterFeed(book, 'A clock+1d');
                            }""",
                            [sub],
                        )
                        B.evaluate(
                            """([sub]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              A.addPlantings([{ id: LRFApp.uid(), bedId: sub.bigBeds[1].id, cropId: 'carrot', date: '2027-07-10', ft: 10, note: 'd5-b' }], 'B add');
                              A.recordSowing(sub.sowable[2].id, { date: '2027-06-14' });
                              let book = A.state.plan.lrfNext.waterFeed;
                              const z = book.zones['z-drill-1'];
                              book = W.put(book, 'reports', W.run(z, { id: 'run-d5-b', at: '2027-06-15T14:00:00.000Z', entered: new Date().toISOString(), status: 'Completed', elapsed: 12, planned: 12, meter: 17, source: 'Observation' }));
                              book = L.save(book, 'lab-d5-b', { kind: 'water', date: '2027-06-15', lab: 'Example Lab', reportId: 'R-D5-B', sampleName: 'Auckland', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.9', unit: '', method: 'meter' }] }, A.state.plan);
                              A.saveWaterFeed(book, 'B Auckland');
                            }""",
                            [sub],
                        )
                        c_tick = C.evaluate(
                            """([sub]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              A.addPlantings([{ id: LRFApp.uid(), bedId: sub.bigBeds[2].id, cropId: 'beet', date: '2027-07-12', ft: 10, note: 'd5-c' }], 'C add');
                              const futureRefused = !A.recordSowing(sub.sowable[3].id, { date: '2027-06-15' });
                              const pastOk = !!A.recordSowing(sub.sowable[3].id, { date: '2027-06-13' });
                              let book = A.state.plan.lrfNext.waterFeed;
                              const z = book.zones['z-drill-1'];
                              book = W.put(book, 'reports', W.run(z, { id: 'run-d5-c', at: '2027-06-14T08:00:00.000Z', entered: new Date().toISOString(), status: 'Completed', elapsed: 10, planned: 10, meter: 13, source: 'Observation' }));
                              book = L.save(book, 'lab-d5-c', { kind: 'sap', date: '2027-06-14', lab: 'Example Lab', reportId: 'R-D5-C', sampleName: 'Behind', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'Potassium', value: '3900', unit: 'ppm', method: 'sap' }] }, A.state.plan);
                              A.saveWaterFeed(book, 'C clock-1d');
                              return { futureRefused, pastOk };
                            }""",
                            [sub],
                        )
                        for pg in (A, B, C):
                            wait_count_gt(pg, n_before[pg])

                        for tag, pg in [('A', A), ('B', B), ('C', C)]:
                            off[tag] = False
                            pg.evaluate("() => LRFApp.sync().run('online')")
                            settled(pg, 'in-step')
                        for pg in (A, B, C):
                            pg.evaluate("() => LRFApp.sync().run('poll')")
                            settled(pg, 'in-step')

                        ca, cb, cc = A.evaluate(COUNTS_JS), B.evaluate(COUNTS_JS), C.evaluate(COUNTS_JS)
                        post_a, post_b, post_c = A.evaluate(date_js), B.evaluate(date_js), C.evaluate(date_js)
                        copies = [inspect_copy(pg, wait_same=True)['relation'] for pg in (A, B, C)]
                        exp_seeds = round(base['seedsTotal'] - sum(sub['sowable'][i]['est'] for i in (1, 2, 3)), 3)
                        ok_5 = (
                            pre_a == pre_b == pre_c
                            and post_a == post_b == post_c
                            and c_tick == {'futureRefused': True, 'pastOk': True}
                            and ca == cb == cc
                            and ca['plantings'] == base['plantings'] + 3
                            and ca['ticks'] == base['ticks'] + 3
                            and ca['seedsTotal'] == exp_seeds
                            and ca['waterings'] == base['waterings'] + 3
                            and ca['tests'] == base['tests'] + 3
                            and copies == ['same', 'same', 'same']
                            and not (A.errors or B.errors or C.errors)
                        )
                        check(name_5, ok_5, {'pre': (pre_a, pre_b), 'post': (post_a, post_b), 'cTick': c_tick, 'ca': ca, 'copies': copies})
                    except Exception as exc:
                        check(name_5, False, str(exc)[:300])
                    finally:
                        ctx_a.close()
                        ctx_b.close()
                        ctx_c.close()

                # ── DRILL 6: Old build open in one window + new build in another ──
                if want('d6'):
                    name_6a = 'd6: old and new builds in two tabs honour lock, hand off pending edit, and preserve newer fields'
                    name_6b = 'd6: cloud sync between recent old build and new build preserves newer lab tests and concurrent edit'
                    name_6c = 'd6: pre-KNOWS old build is refused by sync service and cannot overwrite newer plan'
                    old_recent_dir = tempfile.mkdtemp(prefix='lrf-d6-recent-')
                    old_pre_dir = tempfile.mkdtemp(prefix='lrf-d6-pre-')
                    old_srv = pre_srv = None
                    try:
                        extract_old_build(repo, target, OLD_RECENT_COMMIT, old_recent_dir)
                        extract_old_build(repo, target, OLD_PREKNOWS_COMMIT, old_pre_dir)
                        old_srv, old_origin = start_static_server(old_recent_dir)
                        pre_srv, pre_origin = start_static_server(old_pre_dir)

                        # 6A: Same browser, same origin: Tab 1 = old build (02659ae), Tab 2 = new build (current)
                        ctx = browser.new_context(viewport={'width': 1280, 'height': 900})
                        ctx.add_init_script(make_clock_js('2027-06-15T14:00:00.000Z'))
                        t_old = ctx.new_page()
                        route_origin_to_dir(t_old, app_origin, old_recent_dir)
                        t_old.goto(app_url)
                        wait_ready(t_old)
                        sub = t_old.evaluate(SEED_BASELINE_JS, '2027-06-10')
                        t_old.evaluate("() => LRFApp.updatePlanting(LRFApp.state.plan.plantings[0].id, { note: 'old-tab-edit' }, 'Old')")
                        wait_saved(t_old)

                        t_new = ctx.new_page()
                        t_new.goto(app_url)
                        wait_ready(t_new)
                        locked_state = t_new.evaluate('LRFApp.windowState()')

                        t_old.evaluate("() => LRFApp.updatePlanting(LRFApp.state.plan.plantings[1].id, { note: 'old-pending-handoff' }, 'Pending')")
                        ok_handoff = False
                        if locked_state == 'window':
                            with t_new.expect_navigation(timeout=30000):
                                t_new.click('#windowUse')
                            wait_ready(t_new)
                            old_after_win = t_old.evaluate('LRFApp.windowState()')
                            old_write_refused = not t_old.evaluate(
                                "() => LRFApp.updatePlanting(LRFApp.state.plan.plantings[2].id, { note: 'illegal' }, 'Illegal')"
                            )
                            p1_note = t_new.evaluate('LRFApp.state.plan.plantings[1].note')
                            t_new.evaluate(
                                """([sub]) => {
                                  let book = LRFApp.state.plan.lrfNext.waterFeed;
                                  book = LRFLabTests.save(book, 'lab-d6-new', { kind: 'soil', date: '2027-06-15', lab: 'Example Lab', reportId: 'R-D6', sampleName: 'NewLab', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.7', unit: '', method: '1:1 water' }] }, LRFApp.state.plan);
                                  LRFApp.saveWaterFeed(book, 'New build labTest');
                                }""",
                                [sub],
                            )
                            wait_saved(t_new)
                            inspect_copy(t_new, wait_same=True)
                            t_new.close()
                            time.sleep(0.25)

                            # Reopen plan containing #628 labTests in old build (02659ae), edit p2, save, then reopen on new build
                            t_old.reload()
                            wait_ready(t_old)
                            old_unr = t_old.evaluate('LRFApp.state.unreadable')
                            t_old.evaluate("() => LRFApp.updatePlanting(LRFApp.state.plan.plantings[2].id, { note: 'edited-by-old' }, 'Old p2')")
                            wait_saved(t_old)
                            t_old.close()
                            time.sleep(0.25)

                            t_new2 = ctx.new_page()
                            t_new2.goto(app_url)
                            wait_ready(t_new2)
                            c_new2 = t_new2.evaluate(COUNTS_JS)
                            p2_note = t_new2.evaluate('LRFApp.state.plan.plantings[2].note')
                            copy_new2 = inspect_copy(t_new2)
                            ok_handoff = (
                                old_after_win == 'moved'
                                and old_write_refused
                                and p1_note == 'old-pending-handoff'
                                and not old_unr
                                and p2_note == 'edited-by-old'
                                and c_new2['tests'] == 1
                                and c_new2['waterings'] == 1
                                and copy_new2['relation'] == 'plainly-older'
                                and copy_new2['valid']
                            )
                        check(name_6a, locked_state == 'window' and ok_handoff, {'locked': locked_state, 'okHandoff': ok_handoff})
                        ctx.close()

                        # 6B: Cloud sync between recent old build (02659ae) and new build (current)
                        dev_call(sync_url, wipe=True)
                        c_new, p_new = make_page(browser, 1480, 900, clock_iso='2027-06-15T14:00:00.000Z')
                        c_old, p_old = make_page(browser, 1280, 900, clock_iso='2027-06-15T14:00:00.000Z', sample=True)
                        try:
                            p_new.goto(app_url)
                            wait_ready(p_new)
                            sub2 = p_new.evaluate(SEED_BASELINE_JS, '2027-06-10')
                            wait_saved(p_new)
                            p_new.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'New Laptop')", [sync_url, KEY])
                            settled(p_new, 'in-step')
                            p_new.evaluate('() => LRFApp.sync().setJoin(true)')
                            settled(p_new, 'in-step')

                            p_old.goto(old_origin + '/index.html')
                            wait_ready(p_old)
                            p_old.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Old Desktop')", [sync_url, KEY])
                            settled(p_old, 'in-step')
                            p_old.evaluate('() => LRFApp.sync().setJoin(true)')
                            settled(p_old, 'in-step')

                            off_old = [True]
                            p_old.route(f'{sync_url}/**', lambda r: r.abort('internetdisconnected') if off_old[0] else r.continue_())
                            p_new.evaluate(
                                """([sub]) => {
                                  let book = LRFApp.state.plan.lrfNext.waterFeed;
                                  book = LRFLabTests.save(book, 'lab-d6-sync-2', { kind: 'water', date: '2027-06-15', lab: 'Example Lab', reportId: 'R-D6-2', sampleName: 'Well', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '7.0', unit: '', method: 'meter' }] }, LRFApp.state.plan);
                                  LRFApp.saveWaterFeed(book, 'New adds 2nd lab');
                                }""",
                                [sub2],
                            )
                            settled(p_new, 'in-step')
                            n_old_before = int(plan_store.read_count(p_old) or '0')
                            p_old.evaluate("() => LRFApp.updatePlanting(LRFApp.state.plan.plantings[3].id, { note: 'old-sync-edit' }, 'Old sync')")
                            wait_count_gt(p_old, n_old_before)

                            off_old[0] = False
                            p_old.evaluate("() => LRFApp.sync().run('online')")
                            settled(p_old, 'in-step')
                            p_new.evaluate("() => LRFApp.sync().run('poll')")
                            settled(p_new, 'in-step')

                            cn = p_new.evaluate(COUNTS_JS)
                            p3_note = p_new.evaluate('LRFApp.state.plan.plantings[3].note')
                            copy_n = inspect_copy(p_new, wait_same=True)
                            ok_6b = (
                                cn['tests'] == 2
                                and cn['waterings'] == 1
                                and p3_note == 'old-sync-edit'
                                and copy_n['relation'] == 'same'
                            )
                            check(name_6b, ok_6b, {'cn': cn, 'p3Note': p3_note, 'copy': copy_n})
                        finally:
                            c_new.close()
                            c_old.close()

                        # 6C: Pre-KNOWS old build (25ce763~1) refused 409 by Worker
                        dev_call(sync_url, wipe=True)
                        c_new, p_new = make_page(browser, 1280, 900, clock_iso='2027-06-15T14:00:00.000Z')
                        c_pre, p_pre = make_page(browser, 1280, 900, clock_iso='2027-06-15T14:00:00.000Z')
                        try:
                            p_new.goto(app_url)
                            wait_ready(p_new)
                            p_new.evaluate(SEED_BASELINE_JS, '2027-06-10')
                            wait_saved(p_new)
                            p_new.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'New')", [sync_url, KEY])
                            settled(p_new, 'in-step')
                            p_new.evaluate('() => LRFApp.sync().setJoin(true)')
                            settled(p_new, 'in-step')
                            key_before = p_new.evaluate('LRFApp.contentKey()')
                            cnt_before = p_new.evaluate(COUNTS_JS)

                            p_pre.goto(pre_origin + '/index.html')
                            wait_ready(p_pre, check_inv=False)
                            p_pre.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'VeryOld')", [sync_url, KEY])
                            p_pre.wait_for_function("() => { const c = LRFApp.syncInfo(); return !c.busy && c.status !== 'checking'; }", timeout=30000)
                            p_pre.evaluate('() => LRFApp.sync().keepMine()')
                            p_pre.wait_for_function('() => !LRFApp.syncInfo().busy', timeout=30000)
                            st_pre = p_pre.evaluate('LRFApp.syncInfo()')

                            p_new.evaluate("() => LRFApp.sync().run('poll')")
                            settled(p_new, 'in-step')
                            ok_6c = (
                                st_pre['status'] == 'error'
                                and 'older planner' in (st_pre.get('error') or '')
                                and p_new.evaluate('LRFApp.contentKey()') == key_before
                                and p_new.evaluate(COUNTS_JS) == cnt_before
                            )
                            check(name_6c, ok_6c, {'stPre': st_pre, 'unchanged': p_new.evaluate('LRFApp.contentKey()') == key_before})
                        finally:
                            c_new.close()
                            c_pre.close()
                    except Exception as exc:
                        check(name_6a, False, str(exc)[:300])
                        check(name_6b, False, str(exc)[:300])
                        check(name_6c, False, str(exc)[:300])
                    finally:
                        if old_srv:
                            old_srv.shutdown()
                        if pre_srv:
                            pre_srv.shutdown()
                        shutil.rmtree(old_recent_dir, ignore_errors=True)
                        shutil.rmtree(old_pre_dir, ignore_errors=True)

                # ── DRILL 7: Service slow, refusing, answering rubbish, gone for a day ──
                if want('d7'):
                    name_7a = 'd7: slow, refusing, rubbish and 24h-outage faults never claim cloud-saved or lose local work'
                    name_7b = 'd7: corrupt gzip response leaves receiver intact and full recovery converges both devices'
                    dev_call(sync_url, wipe=True)
                    proxy = FaultProxy(sync_url)
                    ctx_a, A = make_page(browser, 1480, 900, clock_iso='2027-06-10T14:00:00.000Z')
                    ctx_b, B = make_page(browser, 390, 844, clock_iso='2027-06-10T14:00:00.000Z', sample=True)
                    try:
                        A.goto(app_url)
                        wait_ready(A)
                        sub = A.evaluate(SEED_BASELINE_JS, '2027-06-05')
                        wait_saved(A)
                        A.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Laptop')", [proxy.url, KEY])
                        settled(A, 'in-step')
                        A.evaluate('() => LRFApp.sync().setJoin(true)')
                        settled(A, 'in-step')

                        B.goto(app_url)
                        wait_ready(B)
                        B.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Phone')", [proxy.url, KEY])
                        settled(B, 'in-step')
                        B.wait_for_function('!LRFApp.isSample()', timeout=30000)
                        B.evaluate('() => LRFApp.sync().setJoin(true)')
                        settled(B, 'in-step')
                        A.evaluate("() => LRFApp.sync().run('poll')")
                        settled(A, 'in-step')
                        base = A.evaluate(COUNTS_JS)

                        # Slow (1.2s)
                        proxy.mode = 'slow'
                        proxy.delay_s = 1.2
                        A.evaluate(
                            "([bed]) => LRFApp.addPlantings([{ id: LRFApp.uid(), bedId: bed.id, cropId: 'lettuce_head', date: '2027-05-25', ft: 10, note: 'd7-slow' }], 'Slow')",
                            [sub['bigBeds'][0]],
                        )
                        settled(A, 'in-step')

                        fault_truths = []

                        def probe_fault(mode_name):
                            proxy.mode = mode_name
                            A.evaluate("() => LRFApp.sync().run('poll')")
                            st = settled(A)
                            txt = A.evaluate("document.getElementById('saveState').textContent")
                            fault_truths.append((mode_name, st['status'], txt))

                        proxy.mode = 'refuse_503'
                        n_a = int(plan_store.read_count(A) or '0')
                        A.evaluate("([sow]) => LRFApp.recordSowing(sow.id, { date: '2027-06-08' })", [sub['sowable'][1]])
                        n_a = wait_count_gt(A, n_a)
                        probe_fault('refuse_503')

                        proxy.mode = 'refuse_500'
                        A.evaluate(
                            """() => {
                              const W = LRFWaterFeed;
                              let b = LRFApp.state.plan.lrfNext.waterFeed;
                              b = W.put(b, 'reports', W.run(b.zones['z-drill-1'], { id: 'run-d7-500', at: '2027-06-10T07:00:00.000Z', entered: '2027-06-10T07:10:00.000Z', status: 'Completed', elapsed: 15, planned: 15, meter: 20, source: 'Observation' }));
                              LRFApp.saveWaterFeed(b, 'D7 500');
                            }"""
                        )
                        n_a = wait_count_gt(A, n_a)
                        probe_fault('refuse_500')
                        probe_fault('refuse_429')
                        probe_fault('rubbish_html')
                        probe_fault('rubbish_bad_json')

                        # Gone for 24 h
                        proxy.mode = 'gone'
                        A.evaluate('window.__setDrillDayOffset(1)')
                        dev_call(sync_url, add=86400)
                        A.evaluate(
                            """([sub]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              A.addPlantings([{ id: LRFApp.uid(), bedId: sub.bigBeds[1].id, cropId: 'radish', date: '2027-08-05', ft: 10, note: 'd7-gone' }], 'Gone add');
                              A.recordSowing(sub.sowable[2].id, { date: '2027-06-11' });
                              let b = A.state.plan.lrfNext.waterFeed;
                              b = W.put(b, 'reports', W.run(b.zones['z-drill-1'], { id: 'run-d7-gone', at: '2027-06-11T07:00:00.000Z', entered: '2027-06-11T07:10:00.000Z', status: 'Completed', elapsed: 18, planned: 18, meter: 24, source: 'Observation' }));
                              b = L.save(b, 'lab-d7-gone', { kind: 'soil', date: '2027-06-11', lab: 'Example Lab', reportId: 'R-D7', sampleName: 'Outage Soil', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.4', unit: '', method: '1:1 water' }] }, A.state.plan);
                              A.saveWaterFeed(b, 'Gone water and test');
                            }""",
                            [sub],
                        )
                        wait_count_gt(A, n_a)
                        probe_fault('gone')

                        no_false_cloud = all(st in ('waiting', 'error') and 'Saved · cloud' not in txt for _, st, txt in fault_truths)
                        ok_7a = no_false_cloud and not A.errors
                        check(name_7a, ok_7a, {'faultTruths': fault_truths, 'errors': A.errors})

                        # Service returns -> A syncs -> corrupt gzip on B -> clean recovery on B
                        proxy.mode = 'normal'
                        A.evaluate("() => LRFApp.sync().run('online')")
                        settled(A, 'in-step')

                        b_before_corrupt = B.evaluate(COUNTS_JS)
                        proxy.mode = 'rubbish_corrupt_plan'
                        B.evaluate('window.__setDrillDayOffset(1)')
                        B.evaluate("() => LRFApp.sync().run('poll')")
                        st_b_corrupt = settled(B)
                        b_after_corrupt = B.evaluate(COUNTS_JS)

                        proxy.mode = 'normal'
                        B.evaluate("() => LRFApp.sync().run('poll')")
                        settled(B, 'in-step')

                        ca = A.evaluate(COUNTS_JS)
                        cb = B.evaluate(COUNTS_JS)
                        b_has_all = B.evaluate(
                            """() => {
                              const P = LRFApp.state.plan;
                              const wf = (P.lrfNext && P.lrfNext.waterFeed) || {};
                              const reps = wf.reports || {};
                              return (
                                P.plantings.some(p => p.note === 'd7-slow')
                                && P.plantings.some(p => p.note === 'd7-gone')
                                && !!reps['run-d7-500']
                                && !!reps['run-d7-gone']
                                && LRFLabTests.all(wf).some(t => t.id === 'lab-d7-gone')
                              );
                            }"""
                        )
                        copy_a = inspect_copy(A, wait_same=True)
                        copy_b = inspect_copy(B, wait_same=True)
                        exp_seeds = round(base['seedsTotal'] - sub['sowable'][1]['est'] - sub['sowable'][2]['est'], 3)
                        same_counts = all(ca[k] == cb[k] for k in ('plantings', 'ticks', 'seedLots', 'seedsTotal', 'waterings', 'tests'))
                        ok_7b = (
                            st_b_corrupt['status'] == 'error'
                            and b_after_corrupt == b_before_corrupt
                            and same_counts
                            and b_has_all
                            and ca['plantings'] == base['plantings'] + 2
                            and ca['ticks'] == base['ticks'] + 2
                            and ca['seedsTotal'] == exp_seeds
                            and ca['waterings'] == base['waterings'] + 2
                            and ca['tests'] == base['tests'] + 1
                            and copy_a['relation'] == 'same'
                            and copy_b['relation'] == 'same'
                            and not (A.errors or B.errors)
                        )
                        check(name_7b, ok_7b, {
                            'stB': (st_b_corrupt['status'], st_b_corrupt.get('error')),
                            'intact': b_after_corrupt == b_before_corrupt,
                            'sameCounts': same_counts,
                            'bHasAll': b_has_all,
                            'ca': ca,
                            'cb': cb,
                            'expSeeds': exp_seeds,
                            'copyA': copy_a['relation'],
                            'copyB': copy_b['relation'],
                            'errors': (A.errors, B.errors),
                        })
                    except Exception as exc:
                        check(name_7a, False, str(exc)[:300])
                        check(name_7b, False, str(exc)[:300])
                    finally:
                        ctx_a.close()
                        ctx_b.close()
                        proxy.shutdown()

                # ── DRILL 8: Browser data cleared -> cloud recovery & backup file recovery ──
                if want('d8'):
                    name_8a = 'd8: cleared browser recovers full plan, photo, thumb and snapshot from cloud'
                    name_8b = 'd8: cleared browser recovers full plan from backup file with no cloud'
                    dev_call(sync_url, wipe=True)
                    bk_dir = tempfile.mkdtemp(prefix='lrf-d8-bk-')
                    ctx_a, A = make_page(browser, 1480, 900, clock_iso='2027-06-10T14:00:00.000Z', downloads=True)
                    try:
                        A.goto(app_url)
                        wait_ready(A)
                        sub = A.evaluate(SEED_BASELINE_JS, '2027-06-05')
                        A.evaluate(
                            """([sub]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              const SL = LRFSeedLib;
                              A.addPlantings([
                                { id: LRFApp.uid(), bedId: sub.bigBeds[0].id, cropId: 'lettuce_head', date: '2027-07-02', ft: 10, note: 'd8-p1' },
                                { id: LRFApp.uid(), bedId: sub.bigBeds[1].id, cropId: 'kale', date: '2027-07-12', ft: 10, note: 'd8-p2' },
                              ], 'D8 adds');
                              A.recordSowing(sub.sowable[1].id, { date: '2027-06-08' });
                              const lot = A.inventoryNow().lots.find(l => l.unit === 'seeds' && l.usable === true);
                              if (lot) {
                                A.editStock('Count', (inv, ctx) => SL.adjustLot(inv, lot.id, { quantity: Number(lot.quantity) + 500, reason: 'D8 count' }, ctx));
                              }
                              let b = A.state.plan.lrfNext.waterFeed;
                              b = W.put(b, 'reports', W.run(b.zones['z-drill-1'], { id: 'run-d8-2', at: '2027-06-09T07:00:00.000Z', entered: '2027-06-09T07:10:00.000Z', status: 'Completed', elapsed: 25, planned: 25, meter: 35, source: 'Observation' }));
                              b = L.save(b, 'lab-d8-2', { kind: 'water', date: '2027-06-09', lab: 'Example Lab', reportId: 'R-D8-2', sampleName: 'D8 Water', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.8', unit: '', method: 'meter' }] }, A.state.plan);
                              A.saveWaterFeed(b, 'D8 water and test');
                            }""",
                            [sub],
                        )
                        A.set_input_files('#photosFile', photo_path)
                        A.wait_for_function("LRFApp.state.mapImageUrl.startsWith('blob:')", timeout=15000)
                        thumb_id = A.evaluate(
                            """async () => {
                              const v = LRFApp.state.plan.varieties[0];
                              await LRFApp.keepThumb(v.id, 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
                              return v.id;
                            }"""
                        )
                        wait_saved(A)

                        A.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Original Laptop')", [sync_url, KEY])
                        settled(A, 'in-step')
                        A.evaluate('() => LRFApp.sync().setJoin(true)')
                        settled(A, 'in-step')
                        A.evaluate("() => LRFApp.snapshot('Before browser wipe')")
                        A.wait_for_timeout(600)
                        orig = A.evaluate(COUNTS_JS)

                        with A.expect_download(timeout=20000) as dl_info:
                            A.evaluate('() => LRFApp.exportBackup()')
                        dl = dl_info.value
                        bk_path = os.path.join(bk_dir, dl.suggested_filename)
                        dl.save_as(bk_path)

                        # 8A: Cleared browser -> back from cloud
                        ctx_c, pc = make_page(browser, 1480, 900, clock_iso='2027-06-10T14:00:00.000Z', sample=True)
                        try:
                            pc.goto(app_url)
                            wait_ready(pc)
                            pc.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Wiped Browser')", [sync_url, KEY])
                            settled(pc, 'in-step')
                            pc.wait_for_function('!LRFApp.isSample()', timeout=30000)
                            pc.wait_for_function("LRFApp.state.mapImageUrl.startsWith('blob:')", timeout=15000)
                            pc.wait_for_timeout(850)
                            wait_saved(pc)
                            inspect_copy(pc, wait_same=True)
                            pc.reload()
                            wait_ready(pc)
                            settled(pc, 'in-step')
                            c_cloud = pc.evaluate(COUNTS_JS)
                            extras = pc.evaluate(
                                """async (tid) => ({
                                  hasMap: LRFApp.state.mapImageUrl.startsWith('blob:'),
                                  hasThumb: !!LRFThumbs.get(tid),
                                  hasSnap: (await LRFApp.snapshots()).rows.some(r => !r.auto && r.name === 'Before browser wipe' && r.cloud),
                                })""",
                                thumb_id,
                            )
                            copy_c = inspect_copy(pc, wait_same=True)
                            ok_8a = (
                                c_cloud['plantings'] == orig['plantings']
                                and c_cloud['ticks'] == orig['ticks']
                                and c_cloud['seedsTotal'] == orig['seedsTotal']
                                and c_cloud['waterings'] == orig['waterings']
                                and c_cloud['tests'] == orig['tests']
                                and extras == {'hasMap': True, 'hasThumb': True, 'hasSnap': True}
                                and copy_c['relation'] == 'same'
                                and not pc.errors
                            )
                            check(name_8a, ok_8a, {'orig': orig, 'cloud': c_cloud, 'extras': extras, 'copy': copy_c})
                        finally:
                            ctx_c.close()

                        # 8B: Cleared browser -> back from backup file with NO cloud
                        ctx_b, pb = make_page(browser, 1480, 900, clock_iso='2027-06-10T14:00:00.000Z', sample=True)
                        try:
                            pb.goto(app_url)
                            wait_ready(pb)
                            pb.set_input_files('#importFile', bk_path)
                            pb.wait_for_function('!LRFApp.isSample()', timeout=30000)
                            wait_saved(pb)
                            inspect_copy(pb, wait_same=True)
                            pb.reload()
                            wait_ready(pb)
                            c_bk = pb.evaluate(COUNTS_JS)
                            copy_b = inspect_copy(pb, wait_same=True)
                            ok_8b = (
                                c_bk['plantings'] == orig['plantings']
                                and c_bk['ticks'] == orig['ticks']
                                and c_bk['seedsTotal'] == orig['seedsTotal']
                                and c_bk['waterings'] == orig['waterings']
                                and c_bk['tests'] == orig['tests']
                                and copy_b['relation'] == 'same'
                                and not pb.errors
                            )
                            check(name_8b, ok_8b, {'orig': orig, 'bk': c_bk, 'copy': copy_b})
                        finally:
                            ctx_b.close()
                    except Exception as exc:
                        check(name_8a, False, str(exc)[:300])
                        check(name_8b, False, str(exc)[:300])
                    finally:
                        ctx_a.close()
                        shutil.rmtree(bk_dir, ignore_errors=True)

                # ── DRILL 9: Snapshot restore on Laptop while Phone offline with T2 work ──
                if want('d9'):
                    name_9a = 'd9: offline device refuses to join across a snapshot restore and keeps its work'
                    name_9b = 'd9: openCloud saves an auto-snapshot that restores the offline work cleanly'
                    name_9c = 'd9: keepMine keeps the replaced plan in the cloud and on the other device, which had nothing unsent and opens the plan kept'
                    saw_conflict_ok = True
                    for choice in ('openCloud', 'keepMine'):
                        dev_call(sync_url, wipe=True)
                        ctx_a, A = make_page(browser, 1480, 900, clock_iso='2027-06-15T14:00:00.000Z')
                        ctx_b, B = make_page(browser, 390, 844, clock_iso='2027-06-15T14:00:00.000Z', sample=True)
                        try:
                            A.goto(app_url)
                            wait_ready(A)
                            sub = A.evaluate(SEED_BASELINE_JS, '2027-06-10')
                            wait_saved(A)
                            A.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Laptop')", [sync_url, KEY])
                            settled(A, 'in-step')
                            A.evaluate('() => LRFApp.sync().setJoin(true)')
                            settled(A, 'in-step')

                            B.goto(app_url)
                            wait_ready(B)
                            B.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Phone')", [sync_url, KEY])
                            settled(B, 'in-step')
                            B.wait_for_function('!LRFApp.isSample()', timeout=30000)
                            B.evaluate('() => LRFApp.sync().setJoin(true)')
                            settled(B, 'in-step')
                            A.evaluate("() => LRFApp.sync().run('poll')")
                            settled(A, 'in-step')

                            t0 = A.evaluate(COUNTS_JS)
                            snap_rec = A.evaluate("() => LRFApp.snapshot('Before spring shift')")
                            A.wait_for_timeout(400)

                            A.evaluate(
                                """([sub]) => {
                                  const A = LRFApp;
                                  const W = LRFWaterFeed;
                                  const L = LRFLabTests;
                                  A.addPlantings([{ id: LRFApp.uid(), bedId: sub.bigBeds[0].id, cropId: 'lettuce_head', date: '2027-07-04', ft: 10, note: 't1' }], 'T1');
                                  A.recordSowing(sub.sowable[1].id, { date: '2027-06-12' });
                                  let b = A.state.plan.lrfNext.waterFeed;
                                  b = W.put(b, 'reports', W.run(b.zones['z-drill-1'], { id: 'run-t1', at: '2027-06-12T07:00:00.000Z', entered: '2027-06-12T07:10:00.000Z', status: 'Completed', elapsed: 15, planned: 15, meter: 20, source: 'Observation' }));
                                  b = L.save(b, 'lab-t1', { kind: 'soil', date: '2027-06-12', lab: 'Example Lab', reportId: 'R-T1', sampleName: 'T1', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.5', unit: '', method: '1:1 water' }] }, A.state.plan);
                                  A.saveWaterFeed(b, 'T1 water');
                                }""",
                                [sub],
                            )
                            settled(A, 'in-step')
                            B.evaluate("() => LRFApp.sync().run('poll')")
                            settled(B, 'in-step')

                            off_b = [True]
                            B.route(f'{sync_url}/**', lambda r: r.abort('internetdisconnected') if off_b[0] else r.continue_())
                            n_b_t2 = int(plan_store.read_count(B) or '0')
                            B.evaluate(
                                """([sub]) => {
                                  const A = LRFApp;
                                  const W = LRFWaterFeed;
                                  const L = LRFLabTests;
                                  A.addPlantings([{ id: LRFApp.uid(), bedId: sub.bigBeds[1].id, cropId: 'carrot', date: '2027-07-15', ft: 10, note: 't2-offline' }], 'T2');
                                  A.recordSowing(sub.sowable[2].id, { date: '2027-06-14' });
                                  let b = A.state.plan.lrfNext.waterFeed;
                                  b = W.put(b, 'reports', W.run(b.zones['z-drill-1'], { id: 'run-t2', at: '2027-06-14T07:00:00.000Z', entered: '2027-06-14T07:10:00.000Z', status: 'Completed', elapsed: 12, planned: 12, meter: 16, source: 'Observation' }));
                                  b = L.save(b, 'lab-t2', { kind: 'water', date: '2027-06-14', lab: 'Example Lab', reportId: 'R-T2', sampleName: 'T2', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.9', unit: '', method: 'meter' }] }, A.state.plan);
                                  A.saveWaterFeed(b, 'T2 water');
                                }""",
                                [sub],
                            )
                            wait_count_gt(B, n_b_t2)
                            t2 = B.evaluate(COUNTS_JS)

                            A.evaluate(
                                """async (id) => {
                                  const s = (await LRFApp.snapshots()).rows.find(r => r.id === id);
                                  return await LRFApp.restoreSnapshot(s, { asked: true });
                                }""",
                                snap_rec['id'],
                            )
                            settled(A, 'in-step')

                            off_b[0] = False
                            B.evaluate("() => LRFApp.sync().run('online')")
                            st_b = settled(B)
                            b_conflict_counts = B.evaluate(COUNTS_JS)
                            this_conflict_ok = (
                                st_b['status'] == 'conflict'
                                and 'Whole plans are not joined' in (st_b.get('joinNote') or '')
                                and b_conflict_counts == t2
                            )
                            saw_conflict_ok = saw_conflict_ok and this_conflict_ok

                            if choice == 'openCloud':
                                B.evaluate('() => LRFApp.sync().openCloud()')
                                settled(B, 'in-step')
                                b_after_open = B.evaluate(COUNTS_JS)
                                pre_open = B.evaluate(
                                    """async () => {
                                      const rows = (await LRFApp.snapshots()).rows;
                                      return rows.find(r => r.here && r.name.includes('Before opening the plan from the cloud')) || null;
                                    }"""
                                )
                                recovered_t2 = None
                                if pre_open:
                                    B.evaluate(
                                        """async (id) => {
                                          const r = (await LRFApp.snapshots()).rows.find(x => x.id === id);
                                          return await LRFApp.restoreSnapshot(r, { asked: true });
                                        }""",
                                        pre_open['id'],
                                    )
                                    recovered_t2 = B.evaluate(COUNTS_JS)
                                copy_b = inspect_copy(B, wait_same=True)
                                ok_9b = (
                                    b_after_open['plantings'] == t0['plantings']
                                    and recovered_t2 is not None
                                    and recovered_t2['plantings'] == t2['plantings']
                                    and recovered_t2['ticks'] == t2['ticks']
                                    and recovered_t2['seedsTotal'] == t2['seedsTotal']
                                    and recovered_t2['waterings'] == t2['waterings']
                                    and recovered_t2['tests'] == t2['tests']
                                    and copy_b['relation'] == 'same'
                                )
                                check(name_9b, ok_9b, {'t0': t0, 'afterOpen': b_after_open, 'recovered': recovered_t2, 'copy': copy_b})
                            else:
                                B.evaluate('() => LRFApp.sync().keepMine()')
                                settled(B, 'in-step')
                                A.evaluate("() => LRFApp.sync().run('poll')")
                                st_a = settled(A, 'in-step')
                                a_counts = A.evaluate(COUNTS_JS)
                                kept_t0 = A.evaluate("async n => (await LRFApp.snapshots()).rows.some(r => r.here && r.name.includes('Before opening the plan from the cloud') && r.plantings === n)", t0['plantings'])
                                cloud_has_t0 = B.evaluate(
                                    """async (pCount) => {
                                      const rows = (await LRFApp.snapshots()).rows;
                                      return rows.some(r => r.cloud && r.auto && r.plantings === pCount);
                                    }""",
                                    t0['plantings'],
                                )
                                copy_a = inspect_copy(A, wait_same=True)
                                ok_9c = (
                                    a_counts['plantings'] == t2['plantings']
                                    and a_counts['ticks'] == t2['ticks']
                                    and kept_t0
                                    and cloud_has_t0
                                    and copy_a['relation'] == 'same'
                                )
                                check(name_9c, ok_9c, {'stA': st_a, 'aCounts': a_counts, 'keptT0': kept_t0, 'cloudHasT0': cloud_has_t0, 'copyA': copy_a})
                        except Exception as exc:
                            saw_conflict_ok = False
                            check(name_9b if choice == 'openCloud' else name_9c, False, str(exc)[:300])
                        finally:
                            ctx_a.close()
                            ctx_b.close()
                    check(name_9a, saw_conflict_ok)

                # ── DRILL 10: Second copy (lrf-next-plan) across bursts, sequential saves & clear ──
                if want('d10'):
                    name_10 = 'd10: second copy stays whole and matches or is plainly older across bursts, sequential saves and clear'
                    ctx, page = make_page(browser, 1280, 900, clock_iso='2027-06-15T14:00:00.000Z')
                    try:
                        page.goto(app_url)
                        wait_ready(page)
                        sub = page.evaluate(SEED_BASELINE_JS, '2027-06-10')
                        wait_saved(page)
                        base = page.evaluate(COUNTS_JS)
                        sow1 = sub['sowable'][1]

                        # 20 rapid burst edits across plantings, tick, watering, lab test
                        page.evaluate(
                            """([sub, sow1]) => {
                              const A = LRFApp;
                              const W = LRFWaterFeed;
                              const L = LRFLabTests;
                              for (let i = 0; i < 20; i++) {
                                A.updatePlanting(A.state.plan.plantings[i].id, { note: 'burst-' + i }, 'Burst ' + i);
                              }
                              A.recordSowing(sow1.id, { date: '2027-06-12' });
                              let b = A.state.plan.lrfNext.waterFeed;
                              b = W.put(b, 'reports', W.run(b.zones['z-drill-1'], { id: 'run-burst', at: '2027-06-12T08:00:00.000Z', entered: '2027-06-12T08:10:00.000Z', status: 'Completed', elapsed: 15, planned: 15, meter: 20, source: 'Observation' }));
                              b = L.save(b, 'lab-burst', { kind: 'soil', date: '2027-06-12', lab: 'Example Lab', reportId: 'R-BURST', sampleName: 'Burst', gardenId: sub.gardenId, bedIds: sub.bedIds, readings: [{ analyte: 'pH', value: '6.6', unit: '', method: '1:1 water' }] }, A.state.plan);
                              A.saveWaterFeed(b, 'Burst water and test');
                            }""",
                            [sub, sow1],
                        )
                        wait_saved(page)
                        n_after_burst = int(plan_store.read_count(page) or '0')
                        copy_burst = inspect_copy(page, wait_same=True, timeout=2.0)

                        # 3 sequential debounced writes advancing lsN by +3
                        seq_ok = True
                        for step in range(1, 4):
                            page.evaluate('(s) => LRFApp.updatePlanting(LRFApp.state.plan.plantings[0].id, { note: "seq-" + s }, "Seq")', step)
                            wait_saved(page)
                            c_step = inspect_copy(page, wait_same=True, timeout=2.0)
                            if c_step['relation'] != 'same' or c_step['lsN'] != n_after_burst + step:
                                seq_ok = False
                                break

                        burst_counts = page.evaluate(COUNTS_JS)

                        # Clear localStorage -> verify copy is still whole & valid, then reload & edit cleanly
                        page.evaluate('() => localStorage.clear()')
                        copy_cleared = inspect_copy(page)
                        page.reload()
                        wait_ready(page)
                        page.evaluate("() => LRFApp.updatePlanting(LRFApp.state.plan.plantings[0].id, { note: 'after-clear' }, 'After clear')")
                        wait_saved(page)
                        copy_reopened = inspect_copy(page, wait_same=True, timeout=2.0)

                        ok_10 = (
                            copy_burst['relation'] == 'same'
                            and seq_ok
                            and burst_counts['plantings'] == base['plantings']
                            and burst_counts['ticks'] == base['ticks'] + 1
                            and burst_counts['seedsTotal'] == round(base['seedsTotal'] - sow1['est'], 3)
                            and burst_counts['waterings'] == base['waterings'] + 1
                            and burst_counts['tests'] == base['tests'] + 1
                            and copy_cleared['relation'] == 'ls-cleared-copy-valid'
                            and copy_cleared['valid']
                            and copy_reopened['relation'] in ('same', 'plainly-older')
                            and copy_reopened['valid']
                            and not page.errors
                        )
                        check(name_10, ok_10, {
                            'burst': copy_burst,
                            'seqOk': seq_ok,
                            'counts': burst_counts,
                            'cleared': copy_cleared,
                            'reopened': copy_reopened,
                            'errors': page.errors,
                        })
                    except Exception as exc:
                        check(name_10, False, str(exc)[:300])
                    finally:
                        ctx.close()
            finally:
                browser.close()
    finally:
        sync_proc.terminate()
        try:
            sync_proc.wait(timeout=5)
        except Exception:
            sync_proc.kill()
        app_srv.shutdown()

    for line in results:
        print(line)
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
    sys.stdout.flush()


if __name__ == '__main__':
    main()
