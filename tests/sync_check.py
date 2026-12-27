"""Step A (0.21) in a real browser: cloud sync and snapshots, against the sync Worker's own code served on this computer.

usage: python3 -I sync_check.py <app-or-site-dir> <shots-dir> <repo-dir> [plan-file farm-photo]

Two browsers stand in for two computers. A opens the plan the app folder ships with; B starts with no plan. Against the built
site (which ships no plan, and has the real typefaces and the service worker) give a plan file and a farm photo: A loads them
first.

The rules under test:
  - the plan open in a browser is the one worked on, connection or none; a change is sent a moment after it is made;
  - a write never lands on a plan the sender has not seen: when both have changed, nothing is sent and nothing is replaced,
    the page says so in every view, and the choice is his (on a device left on "Ask me which plan to keep", as every device starts; joining is tests/join_check.py);
  - a newer plan is opened by itself, at start-up and on a page left open, only over a plan that has not been changed, and
    never in the middle of something; one that cannot be opened by itself is offered;
  - whatever replaces a whole plan (the cloud's plan, a snapshot, a backup file), the plan that was open is kept as a
    snapshot first, and can be gone back to from the page;
  - the passphrase is typed once and is not kept in the browser;
  - anything that opens to be filled in has an x that leaves without doing anything, and Escape does the same.
"""
import functools, http.server, json, os, socket, socketserver, subprocess, sys, threading, time, urllib.request, urllib.error
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan_store
from pages import shown

target, shots, repo = sys.argv[1], sys.argv[2], sys.argv[3]
PLAN_FILE = sys.argv[4] if len(sys.argv) > 4 else None
PHOTO = sys.argv[5] if len(sys.argv) > 5 else os.path.join(target, 'data', 'farm-map.jpg')
os.makedirs(shots, exist_ok=True)
results, failed = [], []
KEY = 'two words twice two words twice'

def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:900]))
    if not ok:
        failed.append(name)
    if os.environ.get('LIVE'):
        print(results[-1][:1000], file=sys.stderr, flush=True)
    if not ok and os.environ.get('STOP_AT_FAIL'):
        print('\n'.join(results)); print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed, 'stopped': True}), flush=True); os._exit(1)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
ORIGIN = 'http://127.0.0.1:%d' % server.server_address[1]
url = ORIGIN + '/index.html'

sock = socket.socket(); sock.bind(('127.0.0.1', 0)); PORT = sock.getsockname()[1]; sock.close()
SYNC = 'http://127.0.0.1:%d' % PORT
service = subprocess.Popen(['node', os.path.join(repo, 'tools', 'sync_dev_server.mjs'), str(PORT), KEY], env={**os.environ, 'LRF_SYNC_DEV': '1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def cloud(path, method='GET', token=None, body=None, headers=None, raw=False):
    req = urllib.request.Request(SYNC + path, method=method, data=body, headers={'origin': ORIGIN, **({'authorization': 'Bearer ' + token} if token else {}), **(headers or {})})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            data = r.read()
            return (r.status, data if raw else json.loads(data or b'{}'), dict(r.headers))
    except urllib.error.HTTPError as e:
        data = e.read()
        return (e.code, data if raw else json.loads(data or b'{}'), dict(e.headers))
def dev(**ask):
    with urllib.request.urlopen(urllib.request.Request(SYNC + '/__dev', method='POST', data=json.dumps(ask).encode()), timeout=20) as r:
        return json.loads(r.read())
for _ in range(300):
    try:
        dev()
        break
    except Exception:
        time.sleep(0.05)
TOKEN = [None]
def token():
    if not TOKEN[0]:
        TOKEN[0] = cloud('/login', 'POST', body=json.dumps({'key': CURRENT[0]}).encode(), headers={'content-type': 'application/json'})[1]['token']
    return TOKEN[0]
CURRENT = [KEY]
def state():
    return cloud('/state', token=token())[1]

FIT = """(() => { const out = []; for (const d of document.querySelectorAll('dialog[open]')) { const r = d.getBoundingClientRect(); if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(['dialog off screen', Math.round(r.right), Math.round(r.bottom)]); for (const el of d.querySelectorAll('button, b, span, small, p, h2, label, input')) { if (!el.offsetParent) continue; if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible' && el.tagName !== 'INPUT') out.push(['clipped', el.id || el.className, el.textContent.slice(0, 40)]); const e = el.getBoundingClientRect(); if (e.right > r.right + 0.5 || e.left < r.left - 0.5) out.push(['outside its window', el.id || el.className, el.textContent.slice(0, 40)]); } }
  const top = document.querySelector('header.np-bar'), s = document.getElementById('saveState'), sr = s.getBoundingClientRect(), nav = document.querySelector('nav.np-words').getBoundingClientRect(), next = document.getElementById('findBtn').getBoundingClientRect();
  if (document.documentElement.scrollWidth > innerWidth) out.push(['page scrolls sideways', document.documentElement.scrollWidth]);
  if (s.offsetParent && (s.scrollWidth > s.clientWidth + 1 || sr.left < nav.right - 0.5 || next.width && sr.right > next.left + 0.5)) out.push(['save indicator does not fit', s.textContent, Math.round(sr.left), Math.round(nav.right), Math.round(sr.right), Math.round(next.left)]);
  for (const strip of document.querySelectorAll('.first-run:not([hidden])')) { const r = strip.getBoundingClientRect(); for (const el of strip.querySelectorAll('button, p')) { const e = el.getBoundingClientRect(); if (e.right > r.right + 0.5 || el.scrollWidth > el.clientWidth + 1) out.push(['strip', el.id, Math.round(e.right), Math.round(r.right)]); } }
  return out; })()"""
PLANTS = "(() => { let x = 2166136261; const t = JSON.stringify(LRFApp.state.plan.plantings.map(p => [p.id, p.bedId, p.date, p.cropId, p.varietyId, p.ft])); for (let i = 0; i < t.length; i++) x = Math.imul(x ^ t.charCodeAt(i), 16777619); return (x >>> 0) + ':' + LRFApp.state.plan.plantings.length; })()"
STORED_PLANTINGS = "(text, n) => !!text && JSON.parse(text).plantings.length === n"
def stored_len(page):
    t = plan_store.read_text(page)
    return len(json.loads(t)['plantings']) if t else None
# The plan kept to compare with (js/kept.js), read straight from the browser's database, beside what cloud sync says of it. The database is
# opened only where it already exists: opening it by name here first would make an empty one that the page could not then set up.
KEPT = """async () => {
  const names = (await indexedDB.databases()).map(d => d.name), out = { there: names.includes('lrf-next-kept'), etag: null, bytes: null, length: null, n: null, odd: null };
  out.base = (JSON.parse(localStorage.getItem('lrf-next:sync') || '{}').base) || null; out.says = LRFApp.syncInfo().kept; out.note = LRFApp.syncInfo().keptNote;
  const viaSync = await LRFApp.sync().keptPlan(); out.via = viaSync ? viaSync.etag : null;
  if (!out.there) return out;
  const db = await new Promise((res, rej) => { const r = indexedDB.open('lrf-next-kept'); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
  const get = k => new Promise((res, rej) => { const q = db.transaction('plan').objectStore('plan').get(k); q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error); });
  const note = await get('note'), text = await get('text'); db.close();
  if (note) { out.etag = note.etag; out.bytes = note.bytes; }
  if (typeof text === 'string') { const plan = JSON.parse(text); out.length = text.length; out.n = plan.plantings.length; out.odd = LRFMerge.unkeyed(plan).filter(x => !(x.pattern in LRFMerge.NO_IDS) || x.why === 'repeated').length; out.self = LRFMerge.merge(plan, plan, plan).plan === plan; }
  return out; }"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def device(width, sample=False, scheme=None):
        ctx = browser.new_context(viewport={'width': width, 'height': 900}, accept_downloads=True, **({'color_scheme': scheme} if scheme else {}))
        page = ctx.new_page(); page.set_default_timeout(25000)
        page.errors = []
        page.on('pageerror', lambda e: page.errors.append(str(e)[:300]))
        if sample:
            page.route('**/data/**', lambda r: r.abort())
        return page
    def settle(page, frames=2):
        page.evaluate(
            "(n) => new Promise(res => { const step = k => k <= 0 ? res() : requestAnimationFrame(() => step(k - 1)); step(n); })",
            frames,
        )
    def appears(page, fn, timeout=8000):
        try:
            page.wait_for_function(fn, timeout=timeout)
            return True
        except Exception:
            return False
    def ready(page):
        page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=40000)
        page.evaluate("LRFSync.timing.push = 250")
        appears(
            page,
            "(() => { const s = LRFApp.state; return !!s.unreadable || !!s.plan.seedInventory || s.inventoryRead === 'ready' || s.inventoryRead === 'failed'; })()",
            15000,
        )
        appears(
            page,
            "(() => { const s = LRFApp.state; return !!s.unreadable || !(s.plan.lrfNext && s.plan.lrfNext.source === 'bundled' && s.bundled && s.bundled.thumbs) || (window.LRFThumbs && LRFThumbs.count() > 0); })()",
            15000,
        )
        settle(page)
    def settled(page, status=None, timeout=40000):
        page.wait_for_function("(want) => { const c = LRFApp.syncInfo(); return !c.busy && c.status !== 'checking' && c.status !== 'sending' && c.status !== 'receiving' && (!want || c.status === want); }", arg=status, timeout=timeout)
        settle(page)
        return page.evaluate("LRFApp.syncInfo()")
    def answer(page, yes=True):
        """The in-page question on top: press its button."""
        ok = appears(page, "document.querySelectorAll('dialog[open]').length && [...document.querySelectorAll('dialog[open]')].pop().querySelector('.dialog-actions .btn.primary, .dialog-actions .btn.danger') && ![...document.querySelectorAll('dialog[open]')].pop().classList.contains('bk')")
        if not ok:
            return None
        text = page.evaluate("[...document.querySelectorAll('dialog[open]')].pop().innerText")
        page.evaluate("(yes) => { const d = [...document.querySelectorAll('dialog[open]')].pop(), b = d.querySelectorAll('.dialog-actions .btn'); (yes ? b[b.length - 1] : b[0]).click(); }", yes)
        settle(page)
        return text
    def toast(page):
        return page.evaluate("document.getElementById('toast').textContent")
    def change(page, n=1):
        page.evaluate("(n) => { for (let i = 0; i < n; i++) LRFApp.removePlantings([LRFApp.state.plan.plantings.filter(p => !p.liveTray).pop().id]); }", n)
    def save_text(page):
        return page.evaluate("document.getElementById('saveState').textContent")
    def snaps(page):
        return page.evaluate("LRFApp.snapshots().then(s => s.rows.map(r => ({ id: r.id, name: r.name, auto: !!r.auto, here: !!r.here, cloud: !!r.cloud, n: r.plantings, kind: r.kind })))")

    A = device(1480); B = device(1280, sample=True)
    try:
        # ── 1. before anything is set up ──
        A.goto(url); ready(A)
        if PLAN_FILE:
            A.set_input_files('#importFile', PLAN_FILE)
            A.wait_for_function("!LRFApp.isSample()", timeout=60000)
            A.wait_for_function("LRFThumbs.count() > 100 && document.getElementById('saveState').dataset.state === 'saved'", timeout=180000)
            settle(A)
        n0 = A.evaluate("LRFApp.state.plan.plantings.length")
        A.set_input_files('#photosFile', PHOTO)
        appears(A, "LRFApp.state.mapImageUrl.startsWith('blob:') && /farm photo is set/.test(document.getElementById('toast').textContent)", 15000)
        settle(A)
        first = A.evaluate("({ sync: LRFApp.syncInfo(), save: document.getElementById('saveState').textContent, stored: localStorage.getItem('lrf-next:sync'), strip: document.getElementById('syncStrip').hidden, label: LRFChanges.running() })")
        check('with no cloud set up, nothing about it shows but its key on the farm’s page', first['sync']['status'] == 'off' and not first['sync']['configured'] and first['stored'] is None and first['strip'] and 'cloud' not in first['save'].lower() and first['label'] == (os.environ.get('LRF_LABEL') or '(LRF_LABEL is not set)'), first)
        A.click('#dataBtn')
        settle(A)
        check('the farm’s page offers Devices and sync, and Earlier versions', A.locator('#syncBtn').is_visible() and A.locator('#snapBtn').is_visible())
        A.screenshot(path=os.path.join(shots, 'menu.png'))
        A.click('#syncBtn')
        appears(A, "!!document.querySelector('#syncDlg[open]')")
        settle(A)
        form = A.evaluate("({ open: !!document.querySelector('#syncDlg[open]'), fields: ['syncUrl', 'syncKey', 'syncLabel'].map(id => !!document.getElementById(id)), type: document.getElementById('syncKey').type, focus: document.activeElement.id })")
        check('Devices and sync opens as a window with three fields, the passphrase hidden as it is typed', form['open'] and all(form['fields']) and form['type'] == 'password' and form['focus'] == 'syncUrl', form)
        check('it fits at 1480', A.evaluate(FIT) == [], A.evaluate(FIT))
        A.screenshot(path=os.path.join(shots, 'sync-form.png'))
        A.fill('#syncUrl', SYNC)
        A.fill('#syncKey', 'half typed')
        A.keyboard.press('Escape')
        appears(A, "!document.querySelector('#syncDlg')")
        settle(A)
        gone = A.evaluate("({ open: !!document.querySelector('#syncDlg'), stored: localStorage.getItem('lrf-next:sync'), status: LRFApp.syncInfo().status })")
        check('Escape leaves it, from inside a field, and nothing is kept or sent', not gone['open'] and gone['stored'] is None and gone['status'] == 'off' and state()['plan'] is None, gone)
        A.evaluate("LRFBackupUI.openSync()")
        appears(A, "!!document.querySelector('#syncDlg[open]')")
        A.fill('#syncUrl', SYNC)
        A.click('#syncClose')
        appears(A, "!document.querySelector('#syncDlg')")
        settle(A)
        check('so does the x', A.evaluate("!document.querySelector('#syncDlg') && localStorage.getItem('lrf-next:sync') === null"))

        # ── 2. signing in ──
        A.evaluate("LRFBackupUI.openSync()")
        appears(A, "!!document.querySelector('#syncDlg[open]')")
        settle(A)
        A.fill('#syncUrl', SYNC); A.fill('#syncKey', 'not the passphrase'); A.fill('#syncLabel', 'Work laptop'); A.click('#syncConnect')
        appears(A, "document.getElementById('syncSay') && /not the passphrase/i.test(document.getElementById('syncSay').textContent)")
        wrong = A.evaluate("({ say: document.getElementById('syncSay').textContent, kind: document.getElementById('syncSay').dataset.kind, open: !!document.querySelector('#syncDlg[open]'), stored: localStorage.getItem('lrf-next:sync'), url: document.getElementById('syncUrl').value, focus: document.activeElement.id })")
        check('a wrong passphrase is refused in words, the window stays, the address typed is kept', 'not the passphrase' in wrong['say'].lower() and 'more tr' in wrong['say'] and wrong['kind'] == 'bad' and wrong['open'] and wrong['stored'] is None and wrong['url'] == SYNC and wrong['focus'] == 'syncKey', wrong)
        A.fill('#syncUrl', 'http://127.0.0.1:9'); A.fill('#syncKey', KEY); A.click('#syncConnect')
        appears(A, "/could not be reached/.test(document.getElementById('syncSay').textContent)", 60000)
        check('an address nothing answers at says so', 'could not be reached' in A.evaluate("document.getElementById('syncSay').textContent") and A.evaluate("localStorage.getItem('lrf-next:sync')") is None)
        A.fill('#syncUrl', SYNC); A.fill('#syncKey', KEY); A.click('#syncConnect')
        a1 = settled(A, 'in-step')
        appears(A, "document.getElementById('syncHost') && /in step/.test((document.getElementById('syncSay') || {}).textContent || '')")
        settle(A)
        held = state()
        stored = A.evaluate("localStorage.getItem('lrf-next:sync')")
        everything = A.evaluate("JSON.stringify(Object.entries(localStorage)) + document.documentElement.innerHTML")
        check('the right one connects, and the plan is sent', a1['status'] == 'in-step' and held['plan'] and held['plan']['meta']['plantings'] == n0 and held['plan']['meta']['label'] == 'Work laptop' and held['plan']['meta']['enc'] == 'gzip', [a1['status'], held['plan']])
        check('the passphrase is nowhere in the browser afterwards: not stored, not left in the page', KEY not in everything and '"token":"v1.' in stored, stored[:200])
        k1 = A.evaluate(KEPT)
        check('the plan that was sent is kept in the browser\'s database to compare with later, under the cloud\'s stamp for it', k1['there'] and k1['etag'] == held['plan']['etag'] and k1['etag'] == k1['base'] and k1['via'] == k1['etag'] and k1['says'] is True and k1['n'] == n0 and k1['length'] == k1['bytes'] and k1['length'] == held['plan']['meta']['bytes'], k1)
        check('it is a plan the merge can read: every list of records in it has ids, and joined with itself it comes back as it is', k1['odd'] == 0 and k1['self'] is True, k1)
        check('the photos went with it', held['files']['map'] and held['files']['map']['size'] == os.path.getsize(PHOTO) and held['files']['thumbs'] and held['files']['thumbs']['size'] > 100000, [held['files'], os.path.getsize(PHOTO)])   # the farm photo is sent as it is: the cloud's copy is as large as the file given above, whatever photo the farm has
        dlg = A.evaluate("({ host: document.getElementById('syncHost').innerText, cloud: document.getElementById('syncCloud').parentElement.innerText.replace(/\\s+/g, ' '), here: document.getElementById('syncHere').innerText.replace(/\\s+/g, ' '), says: document.getElementById('syncState').textContent, state: document.getElementById('syncState').dataset.state, say: document.getElementById('syncSay').textContent, label: document.getElementById('syncLabel').value })")
        check('the window then says what each side holds', dlg['host'] == SYNC.replace('http://', '') and 'Work laptop' in dlg['cloud'] and str(n0) in dlg['cloud'] and str(n0) in dlg['here'] and 'In step' in dlg['says'] and dlg['state'] == 'in-step' and 'in step' in dlg['say'] and dlg['label'] == 'Work laptop', dlg)
        check('and fits', A.evaluate(FIT) == [], A.evaluate(FIT))
        A.screenshot(path=os.path.join(shots, 'sync-connected.png'))
        A.click('#syncClose')
        appears(A, "!document.querySelector('#syncDlg')")
        settle(A)
        ind = A.evaluate("({ text: document.getElementById('saveState').textContent, state: document.getElementById('saveState').dataset.state, title: document.getElementById('saveState').title })")
        check('the save indicator answers for the cloud copy too', ind['text'].startswith('Saved · cloud ') and ind['state'] == 'saved' and 'sent to the cloud' in ind['title'], ind)
        A.click('#dataBtn')
        settle(A)
        check('the farm’s page says it is in the cloud, and what "Save now" does', A.evaluate("LRFApp.syncInfo().status") == 'in-step' and A.locator('#syncBtn small').inner_text() == 'On' and 'cloud' in A.locator('#saveSaid').inner_text() and 'cloud' in A.evaluate("document.getElementById('saveNowNote').textContent"), [A.locator('#saveSaid').inner_text(), A.evaluate("document.getElementById('saveNowNote').textContent")])

        # ── 3. a change is sent ──
        e1 = state()['plan']['etag']; puts = len(dev()['keys'])
        change(A)
        went = appears(A, "LRFApp.contentKey() && LRFApp.syncInfo().cloud && LRFApp.syncInfo().cloud.etag !== '%s' && LRFApp.syncInfo().status === 'in-step'" % e1, 30000)
        s2 = state()
        check('a change made here is in the cloud a moment later', went and s2['plan']['etag'] != e1 and s2['plan']['meta']['plantings'] == n0 - 1, s2['plan'])
        k2 = A.evaluate(KEPT)
        check('and the plan kept to compare with has moved with it', k2['etag'] == s2['plan']['etag'] and k2['etag'] == k2['base'] and k2['n'] == n0 - 1 and k2['says'] is True, k2)
        A.evaluate("LRFApp.undo()"); A.wait_for_function("LRFApp.syncInfo().cloud.etag !== '%s' && LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy" % s2['plan']['etag'], timeout=30000)
        check('so is undoing it', state()['plan']['meta']['plantings'] == n0)
        # 900 ms pause proves polling with nothing changed sends nothing back (past timing.push = 250 ms)
        calls = A.evaluate("(async () => { const before = (await LRFApp.sync().run('poll')).cloud.etag; await new Promise(r => setTimeout(r, 900)); return [before, LRFApp.syncInfo().cloud.etag, LRFApp.syncInfo().status]; })()")
        check('with nothing changed, a look at the cloud sends nothing', calls[0] == calls[1] == state()['plan']['etag'] and calls[2] == 'in-step', calls)
        A.keyboard.press('Control+s'); appears(A, "/Saved to the cloud at/.test(document.getElementById('toast').textContent)")
        check('Ctrl+S, with a cloud and no folder, sends the plan now and downloads nothing', 'Saved to the cloud at' in toast(A), toast(A))

        # ── 4. the second computer ──
        B.goto(url); ready(B)
        b0 = B.evaluate("({ sample: LRFApp.isSample(), strip: !document.getElementById('firstRun').hidden, text: document.getElementById('firstNone').textContent, cloud: !document.getElementById('firstCloud').hidden, map: !!LRFApp.state.mapImageUrl })")
        check('a browser with no plan offers "Get it from the cloud" on its strip', b0['sample'] and b0['strip'] and b0['cloud'] and 'from the cloud' in b0['text'] and not b0['map'], b0)
        check('the strip still fits at 1280', B.evaluate(FIT) == [], B.evaluate(FIT))
        B.click('#firstCloud')
        appears(B, "!!document.querySelector('#syncDlg[open]')")
        settle(B)
        B.fill('#syncUrl', SYNC.replace('http://', 'http://')); B.fill('#syncKey', KEY); B.fill('#syncLabel', 'Second computer'); B.click('#syncConnect')
        b1 = settled(B, 'in-step', 60000)
        plan_store.wait_for(B, "(t, n) => !!t && JSON.parse(t).plantings.length === n && LRFApp.state.mapImageUrl.startsWith('blob:') && LRFThumbs.count() > 100", n0, timeout=8.0)
        settle(B)
        got = B.evaluate("({ n: LRFApp.state.plan.plantings.length, sample: LRFApp.isSample(), strip: document.getElementById('firstRun').hidden, toast: document.getElementById('toast').textContent, map: LRFApp.state.mapImageUrl.slice(0, 5), thumbs: LRFThumbs.count(), undo: LRFApp.state.undo.length })")
        got['stored'] = stored_len(B)
        check('it signs in and the plan opens there: every planting, the farm photo, the variety photos', b1['status'] == 'in-step' and got['n'] == n0 and not got['sample'] and got['strip'] and got['map'] == 'blob:' and got['thumbs'] > 100 and got['stored'] == n0, got)
        check('the two browsers hold the same plantings', A.evaluate(PLANTS) == B.evaluate(PLANTS), [A.evaluate(PLANTS), B.evaluate(PLANTS)])
        kb = B.evaluate(KEPT)
        check('the browser that opened the cloud\'s plan keeps that plan to compare with', kb['there'] and kb['etag'] == state()['plan']['etag'] and kb['etag'] == kb['base'] and kb['n'] == n0 and kb['says'] is True, kb)
        same_key = A.evaluate("LRFApp.contentKey()") == B.evaluate("LRFApp.contentKey()")
        check('and the same plan altogether (one fingerprint)', same_key, [A.evaluate("LRFApp.contentKey()"), B.evaluate("LRFApp.contentKey()")])
        e2 = state()['plan']['etag']
        B.wait_for_timeout(1500)   # proves opening the cloud plan sends nothing back (past timing.push = 250 ms and store.save = 700 ms)
        settled(B)
        check('opening it there sends nothing back', state()['plan']['etag'] == e2 and B.evaluate("LRFApp.syncInfo().status") == 'in-step', [e2, state()['plan']['etag']])
        check('the window fits at 1280 too', B.evaluate(FIT) == [], B.evaluate(FIT))
        B.evaluate("document.querySelector('#syncDlg') && document.getElementById('syncClose').click()")
        B.reload(); ready(B); bs = settled(B, 'in-step')
        appears(B, "LRFApp.state.mapImageUrl.startsWith('blob:')")
        check('after a reload it is still there, still in step, and nothing is sent', B.evaluate("LRFApp.state.plan.plantings.length") == n0 and state()['plan']['etag'] == e2 and B.evaluate("LRFApp.state.mapImageUrl.slice(0, 5)") == 'blob:', bs['status'])

        # ── 5. a newer plan opens by itself on a page left open ──
        change(A); A.wait_for_function("LRFApp.syncInfo().cloud.etag !== '%s' && LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy" % e2, timeout=30000)
        note_of = "(id) => LRFApp.state.plan.plantings.find(p => p.id === id).note || ''"
        kept_joins = "LRFSnaps.list().then(l => l.filter(s => s.auto && s.join).map(s => ({ n: s.plantings, name: s.name })))"
        B.evaluate("LRFSync.timing.idle = 300; 0")
        # on the Map, the seed used typed on a planting's card, waiting for its button: nothing is drawn over it, however long the pause
        B.evaluate("""() => { const A = LRFApp, e = A.state.engine; A.setView('map'); A.select({ type: 'planting', id: A.state.plan.plantings.find(q => { const r = e.calc(q), s = A.sowingOf(q);
          return r && !e.isPool(r.b) && !q.failed && s && !s.done && !s.sown && !s.failed && (s.unit === 'seeds' || s.unit === 'g'); }).id }); }""")
        B.get_by_role('button', name='All details', exact=True).click()
        B.click('#mapPage [data-hook="gc-worth"]')
        B.fill('[data-hook="card-sow-quantity"]', '7'); B.keyboard.press('Tab')
        B.wait_for_timeout(1700)   # proves the figure itself holds the page: past the 1500 ms touch pause
        look = "['joining', 'in-step'].includes(LRFApp.syncInfo().status) && !LRFApp.syncInfo().busy"
        B.evaluate("LRFApp.sync().run('focus')"); appears(B, look, 20000)
        B.wait_for_timeout(900)   # past three idle retries
        figure = B.evaluate("({ status: LRFApp.syncInfo().status, n: LRFApp.state.plan.plantings.length, used: (document.querySelector('[data-hook=\"card-sow-quantity\"]') || {}).value })")
        check('with a figure typed on a card on the Map and not yet recorded, the newer plan waits', figure == {'status': 'joining', 'n': n0, 'used': '7'}, figure)
        B.evaluate("LRFSync.timing.idle = 1e8"); B.wait_for_timeout(400)   # no retry between the two pages: the next look is asked for below
        # a variety's Details half filled in, the cursor already in another box: the same
        B.evaluate("() => { LRFApp.setView('seeds'); LRFSeeds.select({ type: 'variety', id: LRFApp.state.plan.varieties.find(v => v.active !== false && !v.deleted).id }); }"); settle(B)
        if not B.evaluate("!!document.querySelector('[data-hook=\"seed-card-edit\"]')"):
            B.click('[data-hook="seed-card-row"][data-row="details"] [data-hook="seed-card-row-head"]')
        B.click('[data-hook="seed-card-edit"]')
        B.fill('[data-hook="seed-card-form"] [name="dtmMin"]', '58')
        B.select_option('[data-hook="seed-card-form"] [name="basis"]', 'transplant'); B.focus('[data-hook="seed-card-form"] [name="notes"]')
        B.wait_for_timeout(1700)   # proves the form itself holds the page: past the 1500 ms touch pause
        B.evaluate("LRFSync.timing.idle = 300; LRFApp.sync().run('focus')"); appears(B, look, 20000)
        B.wait_for_timeout(900)   # past three idle retries
        held = B.evaluate("({ status: LRFApp.syncInfo().status, n: LRFApp.state.plan.plantings.length, days: (document.querySelector('[data-hook=\"seed-card-form\"] [name=\"dtmMin\"]') || {}).value, basis: (document.querySelector('[data-hook=\"seed-card-form\"] [name=\"basis\"]') || {}).value, strip: document.getElementById('syncStrip').hidden })")
        check('with a form half filled in, the newer plan waits, and the page asks nothing', held['status'] == 'joining' and held['n'] == n0 and held['days'] == '58' and held['basis'] == 'transplant' and held['strip'], held)
        B.click('[data-hook="seed-card-form"] .btn:not(.primary)')
        # the cursor left in a filled box that says nothing new does not hold it
        B.evaluate("LRFApp.setView('farm')"); B.click('#farmName')
        settled(B, 'in-step')
        appears(B, "/newer plan was opened from the cloud/.test(document.getElementById('toast').textContent)")
        came = B.evaluate("({ n: LRFApp.state.plan.plantings.length, toast: document.getElementById('toast').textContent, strip: document.getElementById('syncStrip').hidden, view: LRFApp.state.view, box: document.activeElement.id, asked: document.querySelectorAll('dialog[open]').length })")
        check('left alone, the page opens the newer plan by itself, with no press and no question, says so, and stays on its view', came['n'] == n0 - 1 and A.evaluate(PLANTS) == B.evaluate(PLANTS) and 'Work laptop' in came['toast'] and 'Earlier versions' in came['toast'] and came['strip'] and came['view'] == 'farm' and came['box'] == 'farmName' and came['asked'] == 0, came)
        kj = B.evaluate(kept_joins)
        check('the plan that was there is kept, beside the 20 automatic snapshots rather than among them', any(s['n'] == n0 and 'Before opening the plan from the cloud' in s['name'] for s in kj), kj)

        # a change made here in the very moment before the swap, while the plan here is being kept: it is not replaced
        pid = A.evaluate("LRFApp.state.plan.plantings[0].id")
        A.evaluate("(id) => LRFApp.updatePlanting(id, { note: 'from the laptop' }, 'A note')", pid); settled(A, 'in-step')
        A.wait_for_function("LRFApp.contentKey() === JSON.parse(localStorage.getItem('lrf-next:sync')).key && LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy", timeout=30000)
        laptop = state()['plan']['etag']
        B.evaluate("""(id) => { const add = LRFSnaps.add; LRFSnaps.add = async (...a) => { LRFSnaps.add = add; const r = await add(...a); LRFApp.updatePlanting(id, { note: 'typed just before' }, 'A note'); window.changedIn = true; return r; }; }""", pid)
        B.evaluate("LRFApp.setView('seeds')"); B.click('#sdSearch'); B.keyboard.type('a')   # the cursor stays in the search
        B.wait_for_timeout(1700)   # past the 1500 ms touch pause
        B.evaluate("LRFApp.sync().run('poll')")
        check('a search left with the cursor in it does not hold the newer plan back', appears(B, "window.changedIn === true", 20000) and B.evaluate("document.activeElement.id") == 'sdSearch')
        appears(B, "['conflict', 'in-step'].includes(LRFApp.syncInfo().status) && !LRFApp.syncInfo().busy", 20000); settle(B)
        late = B.evaluate("(id) => ({ note: (LRFApp.state.plan.plantings.find(p => p.id === id) || {}).note, n: LRFApp.state.plan.plantings.length, strip: (document.getElementById('syncStripText') || { innerText: '' }).innerText })", pid)
        check('a change made as the newer plan was about to open is still here, nothing is sent, and the page asks which plan to keep', late['note'] == 'typed just before' and 'different plans' in late['strip'] and state()['plan']['etag'] == laptop and A.evaluate(note_of, pid) == 'from the laptop', late)
        B.click('#stripOpen'); answer(B, True); settled(B, 'in-step')
        check('and the choice of the cloud’s plan is made there', B.evaluate(note_of, pid) == 'from the laptop', B.evaluate(note_of, pid))
        e2 = state()['plan']['etag']

        # one that cannot be opened by itself, since the plan here cannot be kept first: it is offered
        B.evaluate("LRFApp.setView('timeline')")
        change(A); A.wait_for_function("LRFApp.syncInfo().cloud.etag !== '%s' && LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy" % e2, timeout=30000)
        e3 = state()['plan']['etag']
        B.evaluate("window.addSnap = LRFSnaps.add; LRFSnaps.add = async () => { throw new Error('no room'); }; 0")
        B.wait_for_timeout(1700)   # past the 1500 ms touch pause after the press above
        B.evaluate("void LRFApp.sync().run('focus')")
        appears(B, "LRFApp.syncInfo().status === 'newer' || !!document.querySelector('dialog[open]')", 40000); bn = B.evaluate("LRFApp.syncInfo()")
        offer = B.evaluate("({ n: LRFApp.state.plan.plantings.length, strip: !document.getElementById('syncStrip').hidden, text: (document.getElementById('syncStripText') || { innerText: '' }).innerText.replace(/\\s+/g, ' '), buttons: [...document.querySelectorAll('#syncStrip button')].map(b => b.textContent), save: document.getElementById('saveState').textContent, ask: document.getElementById('saveState').dataset.ask, view: LRFApp.state.view, asked: document.querySelectorAll('dialog[open]').length })")
        check('a newer plan that cannot be opened by itself, since the plan here cannot be kept first, is offered across the page; the plan here stays and no question is put up', bn['status'] == 'newer' and offer['asked'] == 0 and offer['n'] == n0 - 1 and offer['strip'] and 'newer plan is in the cloud' in offer['text'] and 'Work laptop' in offer['text'] and str(n0 - 2) in offer['text'] and offer['buttons'] == ['Open it', 'Not now'] and offer['view'] == 'timeline', offer)
        check('the indicator says so and a click on it opens Devices and sync', offer['save'] == 'Newer plan in the cloud · click' and offer['ask'] == 'cloud', offer['save'])
        check('strip and indicator fit at 1280', B.evaluate(FIT) == [], B.evaluate(FIT))
        B.screenshot(path=os.path.join(shots, 'newer-strip.png'))
        B.evaluate("document.getElementById('stripLater') && document.getElementById('stripLater').click()")
        appears(B, "document.getElementById('syncStrip').hidden")
        settle(B)
        check('"Not now" puts the strip away; the indicator still says it', B.evaluate("document.getElementById('syncStrip').hidden") and save_text(B) == 'Newer plan in the cloud · click' and B.evaluate("LRFApp.state.plan.plantings.length") == n0 - 1)
        B.click('#saveState')
        appears(B, "!!document.querySelector('#syncDlg[open]')")
        settle(B)
        win = B.evaluate("({ open: !!document.querySelector('#syncDlg[open]'), note: (document.getElementById('syncNote2') || {}).innerText, btn: (document.getElementById('syncOpen') || {}).textContent, state: document.getElementById('syncState').textContent })")
        check('the window explains it and has the one button', win['open'] and 'newer plan' in (win['note'] or '') and win['btn'] == 'Open it' and 'Older than' in win['state'], win)
        B.evaluate("LRFSnaps.add = window.addSnap; 0")
        B.click('#syncOpen')
        bo = settled(B, 'in-step')
        plan_store.wait_for(B, "(t, n) => !!t && JSON.parse(t).plantings.length === n && document.getElementById('saveState').textContent.startsWith('Saved · cloud')", n0 - 2, timeout=8.0)
        settle(B)
        after = B.evaluate("({ n: LRFApp.state.plan.plantings.length, strip: document.getElementById('syncStrip').hidden, save: document.getElementById('saveState').textContent })")
        after['stored'] = stored_len(B)
        check('"Open it" brings the newer plan over, with no further question since nothing here had changed', after['n'] == n0 - 2 and after['stored'] == n0 - 2 and after['strip'] and after['save'].startswith('Saved · cloud') and A.evaluate(PLANTS) == B.evaluate(PLANTS), after)
        bsn = snaps(B)
        check('the plan that was there is kept as a snapshot', any(s['auto'] and s['here'] and s['n'] == n0 - 1 and 'Before opening the plan from the cloud' in s['name'] for s in bsn), bsn)
        B.evaluate("document.querySelector('#syncDlg') && document.getElementById('syncClose').click()")

        # ── 6. both changed: nothing is sent, nothing is replaced ──
        change(A); A.wait_for_function("LRFApp.syncInfo().cloud.etag !== '%s' && LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy" % e3, timeout=30000)
        e4 = state()['plan']['etag']
        change(B, 3)
        bc = settled(B, 'conflict')
        plan_store.wait_for(B, STORED_PLANTINGS, n0 - 5, timeout=8.0)
        settle(B)
        conflict = B.evaluate("({ n: LRFApp.state.plan.plantings.length, strip: !document.getElementById('syncStrip').hidden, bad: document.getElementById('syncStrip').classList.contains('bad'), text: document.getElementById('syncStripText').innerText.replace(/\\s+/g, ' '), buttons: [...document.querySelectorAll('#syncStrip button')].map(b => b.textContent), save: document.getElementById('saveState').textContent })")
        conflict['stored'] = stored_len(B)
        kc = B.evaluate(KEPT)
        check('when both have changed, the plan kept is still the one the two computers started from', kc['etag'] == e3 and kc['etag'] == kc['base'] and kc['via'] == e3 and kc['n'] == n0 - 2 and kc['says'] is True, kc)
        check('a change on the computer that is behind is kept there and not sent: the cloud is as the other left it', bc['status'] == 'conflict' and state()['plan']['etag'] == e4 and state()['plan']['meta']['plantings'] == n0 - 3 and conflict['n'] == n0 - 5 and conflict['stored'] == n0 - 5, [bc['status'], conflict])
        check('the page says so in words, with both plans described and both choices', conflict['strip'] and conflict['bad'] and 'different plans' in conflict['text'] and str(n0 - 3) in conflict['text'] and str(n0 - 5) in conflict['text'] and 'Nothing is sent or replaced until you choose' in conflict['text'] and conflict['buttons'] == ['Open the cloud’s plan', 'Keep this plan, and save it over the cloud’s'] and conflict['save'] == 'Cloud holds another plan · click', conflict)
        check('it fits at 1280', B.evaluate(FIT) == [], B.evaluate(FIT))
        B.screenshot(path=os.path.join(shots, 'conflict-strip.png'))
        for v in ['map', 'sow', 'harvest', 'seeds']:
            B.evaluate("(v) => LRFApp.setView(v)", v)
            settle(B)
            if B.evaluate("document.getElementById('syncStrip').hidden || document.getElementById('syncStrip').getBoundingClientRect().height < 20"):
                check('the strip shows on every view (%s)' % v, False)
        check('the strip shows on every view', True)
        change(B)
        plan_store.wait_for(B, STORED_PLANTINGS, n0 - 6, timeout=8.0)
        B.wait_for_timeout(500)   # proves more edits while in conflict are kept locally and still not sent (past timing.push = 250 ms)
        check('more work there is kept and still not sent', state()['plan']['etag'] == e4 and stored_len(B) == n0 - 6 and B.evaluate("LRFApp.syncInfo().status") == 'conflict')
        B.evaluate("LRFApp.sync().run('poll')"); settled(B, 'conflict')
        B.keyboard.press('Control+s')
        appears(B, "/Not sent to the cloud|Saved to the cloud/.test(document.getElementById('toast').textContent) && !LRFApp.syncInfo().busy")
        settle(B)
        check('neither a look at the cloud nor Ctrl+S sends it', state()['plan']['etag'] == e4 and 'Not sent to the cloud' in toast(B), toast(B))
        B.click('#saveState')
        appears(B, "!!document.querySelector('#syncDlg[open]')")
        settle(B)
        cw = B.evaluate("({ note: document.getElementById('syncNote2').innerText, buttons: [...document.querySelectorAll('.np-sync-keys button')].map(b => b.textContent), now: document.getElementById('syncNow').disabled, fit: %s })" % FIT)
        check('the window offers the same two choices, and "Sync now" is off until one is taken', 'Nothing is sent or replaced until you choose one' in cw['note'] and 'never merged' not in cw['note'] and cw['buttons'] == ['Open the cloud’s plan', 'Keep this device’s plan'] and cw['now'] and cw['fit'] == [], cw)
        B.screenshot(path=os.path.join(shots, 'conflict-window.png'))
        B.click('#syncKeep'); asked = answer(B, False)
        check('"Keep this plan" asks first, in figures; Cancel changes nothing', asked and str(n0 - 6) in asked and str(n0 - 3) in asked and 'keeps the replaced plan as an earlier version' in asked and state()['plan']['etag'] == e4 and B.evaluate("LRFApp.syncInfo().status") == 'conflict', asked)
        B.click('#syncKeep'); answer(B, True); settled(B, 'in-step')
        s6 = state(); kept = [k for k in dev()['keys'] if k.startswith('snap/auto-')]
        check('confirmed, the cloud holds this plan', s6['plan']['etag'] != e4 and s6['plan']['meta']['plantings'] == n0 - 6 and s6['plan']['meta']['label'] == 'Second computer', s6['plan'])
        check('and the cloud has kept the plan it replaced', len(kept) == 1, dev()['keys'])
        B.evaluate("document.querySelector('#syncDlg') && document.getElementById('syncClose').click()")
        e5 = s6['plan']['etag']
        # A, not told of that plan yet, is changed: it becomes a choice there too
        change(A)
        ac = settled(A, 'conflict')
        check('changed before it had looked, the other computer is given the choice between two plans, and nothing is sent', ac['status'] == 'conflict' and state()['plan']['etag'] == e5 and 'different plans' in A.evaluate("document.getElementById('syncStripText').innerText"), ac['status'])
        check('the strip fits at 1480', A.evaluate(FIT) == [], A.evaluate(FIT))
        A.click('#stripOpen'); asked = answer(A, False)
        check('"Open the cloud’s plan" over changed work asks first, and says the plan here is kept as a snapshot', asked and 'The plan here is kept first' in asked and str(n0 - 4) in asked and A.evaluate("LRFApp.state.plan.plantings.length") == n0 - 4, asked)
        A.click('#stripOpen')
        answer(A, True)
        settled(A, 'in-step')
        appears(A, "LRFApp.state.plan.plantings.length === %d && document.getElementById('syncStrip').hidden && document.getElementById('saveState').dataset.state === 'saved'" % (n0 - 6))
        settle(A)
        asn = snaps(A)
        check('confirmed, the cloud’s plan is open here and the two browsers agree again', A.evaluate("LRFApp.state.plan.plantings.length") == n0 - 6 and A.evaluate(PLANTS) == B.evaluate(PLANTS) and A.evaluate("document.getElementById('syncStrip').hidden") and state()['plan']['etag'] == e5, A.evaluate("LRFApp.state.plan.plantings.length"))
        check('and the work that was replaced can be gone back to', any(s['auto'] and s['here'] and s['n'] == n0 - 4 for s in asn), asn)

        # ── 7. start-up ──
        change(B, 1); B.wait_for_function("LRFApp.syncInfo().cloud.etag !== '%s' && LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy" % e5, timeout=30000)
        e6 = state()['plan']['etag']
        # the plan guard at start-up (#218): A's stored plan, changed here and with one variety listed twice, is held. The cloud holds a
        # newer plan, which a reload below opens by itself over an unchanged plan; over a held one nothing is pulled, sent or written
        whole = plan_store.read_text(A); dup = json.loads(whole)
        dup['plantings'][0]['note'] = 'Monday, not yet sent'; dup['varieties'].append(dict(dup['varieties'][0])); dup = json.dumps(dup)
        plan_store.write_text(A, dup)
        A.reload()
        ready(A)
        appears(A, "!LRFApp.syncInfo().busy && LRFApp.syncInfo().status !== 'checking'", 15000)
        for why in ('start', 'poll', 'focus'):
            A.evaluate("w => LRFApp.sync() && LRFApp.sync().run(w)", why)
        A.wait_for_timeout(1000)   # proves a held stored plan triggers no pull, send or write at start-up
        hd = A.evaluate(f"async (s) => ({{ held: !!LRFApp.state.unreadable, status: LRFApp.syncInfo().status, same: (await {plan_store.READ_TEXT_JS}()) === s }})", dup)
        check('a stored plan held at start-up (a variety listed twice) is not replaced by the cloud’s newer plan: nothing is pulled or sent, the text stored is as it was', hd['held'] and hd['status'] == 'held' and hd['same'] and state()['plan']['etag'] == e6, hd)
        plan_store.write_text(A, whole)
        A.reload()
        ready(A)
        settled(A, 'in-step', 60000)
        appears(A, "LRFApp.state.plan.plantings.length === %d && /newer plan was opened from the cloud/.test(document.getElementById('toast').textContent)" % (n0 - 7))
        settle(A)
        up = A.evaluate("({ n: LRFApp.state.plan.plantings.length, toast: document.getElementById('toast').textContent, strip: document.getElementById('syncStrip').hidden })")
        check('opened again with nothing changed since its last sync, a browser takes the newer plan by itself and says so', up['n'] == n0 - 7 and 'newer plan was opened from the cloud' in up['toast'] and 'Earlier versions' in up['toast'] and up['strip'] and state()['plan']['etag'] == e6, up)
        check('keeping the plan it had as a snapshot', any(s['auto'] and s['n'] == n0 - 6 for s in snaps(A)), snaps(A))
        change(A, 1); A.wait_for_function("LRFApp.syncInfo().cloud.etag !== '%s' && LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy" % e6, timeout=30000)
        e7 = state()['plan']['etag']
        B.evaluate("LRFSync.timing.push = 600000")
        change(B, 2)
        plan_store.wait_for(B, STORED_PLANTINGS, n0 - 9, timeout=8.0)   # changed there, and closed before it was sent
        B.reload(); ready(B); bcs = settled(B, 'conflict', 60000)
        check('opened again with unsent work, and the cloud moved on: nothing is opened over it and nothing is sent', bcs['status'] == 'conflict' and B.evaluate("LRFApp.state.plan.plantings.length") == n0 - 9 and state()['plan']['etag'] == e7 and not B.evaluate("document.getElementById('syncStrip').hidden"), bcs['status'])
        B.click('#stripOpen'); answer(B, True); settled(B, 'in-step')

        # ── 8. no connection ──
        A.route(SYNC + '/**', lambda r: r.abort())
        change(A, 1)
        aw = settled(A, 'waiting')
        plan_store.wait_for(A, "(t, n) => !!t && JSON.parse(t).plantings.length === n && document.getElementById('saveState').textContent === 'Saved here · cloud waiting'", n0 - 9, timeout=8.0)
        settle(A)
        off = A.evaluate("({ save: document.getElementById('saveState').textContent, state: document.getElementById('saveState').dataset.state, n: LRFApp.state.plan.plantings.length, strip: document.getElementById('syncStrip').hidden, fit: %s })" % FIT)
        off['stored'] = stored_len(A)
        check('with no connection a change is kept here, and the indicator says the cloud is waiting, without alarm', aw['status'] == 'waiting' and off['save'] == 'Saved here · cloud waiting' and off['state'] == 'saved' and off['n'] == n0 - 9 and off['stored'] == n0 - 9 and off['strip'] and off['fit'] == [], off)
        A.reload(); ready(A); settled(A, 'waiting', 60000)
        check('the planner opens and works with no connection, the unsent change still there', A.evaluate("LRFApp.state.plan.plantings.length") == n0 - 9 and A.evaluate("LRFApp.syncInfo().status") == 'waiting')
        A.unroute(SYNC + '/**')
        A.evaluate("window.dispatchEvent(new Event('online'))"); settled(A, 'in-step')
        check('when the connection is back the change is sent, with no question', state()['plan']['meta']['plantings'] == n0 - 9 and state()['plan']['etag'] != e7)

        # ── 9. snapshots ──
        A.click('#dataBtn'); A.click('#snapBtn'); appears(A, "document.querySelectorAll('#snapList .np-version').length > 0")
        lst = A.evaluate("({ rows: [...document.querySelectorAll('#snapList .np-version')].map(r => [r.querySelector('b').textContent, r.dataset.auto, r.dataset.where]), rules: document.getElementById('snapRules').textContent, fit: %s })" % FIT)
        check('Earlier versions lists what has been kept so far: this browser’s automatic ones, and what the cloud keeps', any(r[1] == '1' and r[2] == 'this device' for r in lst['rows']) and any(r[2] == 'the cloud' and 'before it was replaced' in r[0] for r in lst['rows']) and 'stays until you delete it' in lst['rules'] and lst['fit'] == [], lst)
        check('the first change of the day kept the plan as it stood before it, once, however often the page was opened since', len([r for r in lst['rows'] if r[0].startswith('Start of ') and r[1] == '1' and r[2] == 'this device']) == 1, lst['rows'])
        A.fill('#snapName', 'Before releasing pins'); A.click('#snapTake')
        appears(A, "[...document.querySelectorAll('#snapList .np-version')].some(r => r.querySelector('b').textContent === 'Before releasing pins' && r.dataset.where === 'this device and the cloud')", 15000)
        row = A.evaluate("(() => { const r = [...document.querySelectorAll('#snapList .np-version')].find(r => r.querySelector('b').textContent === 'Before releasing pins'); return r && { where: r.dataset.where, auto: r.dataset.auto, text: r.innerText.replace(/\\s+/g, ' '), first: r === document.querySelector('#snapList .np-version'), say: document.getElementById('snapSay').textContent, name: document.getElementById('snapName').value }; })()")
        check('a named snapshot is taken with one click, listed first, and copied to the cloud', row and row['where'] == 'this device and the cloud' and row['auto'] == '' and str(n0 - 9) in row['text'] and row['first'] and 'Kept' in row['say'] and row['name'] == '', row)
        check('the list fits at 1480', A.evaluate(FIT) == [], A.evaluate(FIT))
        A.screenshot(path=os.path.join(shots, 'snapshots.png'))
        A.keyboard.press('Escape')
        appears(A, "!document.querySelector('#snapDlg')")
        settle(A)
        check('Escape closes it', A.evaluate("!document.querySelector('#snapDlg')"))
        change(A, 4)
        settle(A)
        before_restore = A.evaluate(PLANTS)
        A.evaluate("LRFBackupUI.openSnaps()"); appears(A, "[...document.querySelectorAll('#snapList .np-version b')].some(n => n.textContent === 'Before releasing pins')")
        A.evaluate("[...document.querySelectorAll('#snapList .np-version')].find(r => r.querySelector('b').textContent === 'Before releasing pins').querySelector('[data-act=restore]').click()")
        asked = answer(A, False)
        check('going back asks first and says what will happen; Cancel changes nothing', asked and 'Go back to “Before releasing pins”?' in asked and str(n0 - 9) in asked and 'is kept first' in asked and A.evaluate(PLANTS) == before_restore, asked)
        A.evaluate("[...document.querySelectorAll('#snapList .np-version')].find(r => r.querySelector('b').textContent === 'Before releasing pins').querySelector('[data-act=restore]').click()")
        answer(A, True); appears(A, "/as it was at/.test(document.getElementById('toast').textContent)", 20000)
        back = A.evaluate("({ n: LRFApp.state.plan.plantings.length, toast: document.getElementById('toast').innerText, dlg: !!document.querySelector('#snapDlg'), map: LRFApp.state.mapImageUrl.slice(0, 5), thumbs: LRFThumbs.count(), undo: LRFApp.state.undo.length })")
        back['stored'] = stored_len(A)
        check('confirmed, the plan is what it was, photos and all', back['n'] == n0 - 9 and back['stored'] == n0 - 9 and 'Before releasing pins' in back['toast'] and 'Take it back' in back['toast'] and not back['dlg'] and back['map'] == 'blob:' and back['thumbs'] > 100, back)
        A.click('#toast .toast-action'); appears(A, "LRFApp.state.plan.plantings.length === %d" % (n0 - 13), 20000); appears(A, "/Taken back/.test(document.getElementById('toast').textContent)", 30000)
        check('"Take it back" returns to the plan as it was before going back, with no second question', A.evaluate(PLANTS) == before_restore and 'Taken back' in toast(A), [A.evaluate(PLANTS), before_restore, toast(A)])
        sent = appears(A, "LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.syncInfo().cloud.meta.plantings === %d" % (n0 - 13), 60000)
        check('and what is open is what the cloud holds', sent and state()['plan']['meta']['plantings'] == n0 - 13, state()['plan']['meta'])
        # the other computer sees the named snapshot, and can go back to it
        B.evaluate("LRFApp.sync().run('focus')"); settled(B, 'in-step')
        B.evaluate("LRFBackupUI.openSnaps()"); appears(B, "[...document.querySelectorAll('#snapList .np-version b')].some(n => n.textContent === 'Before releasing pins')", 15000)
        brow = B.evaluate("(() => { const r = [...document.querySelectorAll('#snapList .np-version')].find(r => r.querySelector('b').textContent === 'Before releasing pins'); if (r) r.open = true; return r && { where: r.dataset.where, text: r.innerText.replace(/\\s+/g, ' '), fit: %s }; })()" % FIT)
        check('a named snapshot taken on one computer is listed on the other', brow and brow['where'] == 'the cloud' and 'from Work laptop' in brow['text'] and brow['fit'] == [], brow)
        B.screenshot(path=os.path.join(shots, 'snapshots-1280.png'))
        B.evaluate("[...document.querySelectorAll('#snapList .np-version')].find(r => r.querySelector('b').textContent === 'Before releasing pins').querySelector('[data-act=restore]').click()")
        answer(B, True); appears(B, "LRFApp.state.plan.plantings.length === %d" % (n0 - 9), 20000)
        check('and can be gone back to from there', B.evaluate("LRFApp.state.plan.plantings.length") == n0 - 9)
        B.wait_for_function("LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.syncInfo().cloud.meta.plantings === %d" % (n0 - 9), timeout=40000)
        A.evaluate("LRFApp.sync().run('focus')")
        settled(A, 'in-step')
        appears(A, "LRFApp.state.plan.plantings.length === %d" % (n0 - 9))
        settle(A)
        check('which the first computer then opens in its turn', A.evaluate("LRFApp.state.plan.plantings.length") == n0 - 9 and A.evaluate(PLANTS) == B.evaluate(PLANTS))
        with A.expect_download() as dl:
            A.evaluate("LRFBackupUI.openSnaps()"); appears(A, "[...document.querySelectorAll('#snapList .np-version b')].some(n => n.textContent === 'Before releasing pins')")
            A.evaluate("[...document.querySelectorAll('#snapList .np-version')].find(r => r.querySelector('b').textContent === 'Before releasing pins').querySelector('[data-act=download]').click()")
        path = dl.value.path(); text = open(path, encoding='utf-8').read(); filed = json.loads(text)
        check('a snapshot downloads as an ordinary plan file', dl.value.suggested_filename.endswith('Before-releasing-pins.json') and len(filed['plantings']) == n0 - 9 and 'lrfNextKeep' in filed, dl.value.suggested_filename)
        A.evaluate("[...document.querySelectorAll('#snapList .np-version')].find(r => r.querySelector('b').textContent === 'Before releasing pins').querySelector('[data-act=delete]').click()")
        asked = answer(A, True)
        appears(A, "![...document.querySelectorAll('#snapList .np-version')].some(r => r.querySelector('b').textContent === 'Before releasing pins' && r.dataset.where === 'this device and the cloud')", 15000)
        settle(A)
        check('deleting one asks first and removes it here and in the cloud; the plan is not touched', asked and 'Delete “Before releasing pins”?' in asked and not any(s['name'] == 'Before releasing pins' for s in snaps(A)) and not any('s-' in k and k.startswith('snap/s-') for k in dev()['keys']) and A.evaluate("LRFApp.state.plan.plantings.length") == n0 - 9, [asked, dev()['keys']])
        A.click('#snapClose')
        # #485: two synced devices each recording first work — the newer Plan of record stands on both and the earlier stays under another name
        rec_js = """(() => {
          const eng = LRFApp.state.engine, today = LRFApp.today();
          const p = LRFApp.state.plan.plantings.find(x => !x.established && x.date && x.date < '2027-06-01' && LRFSeedLib.sowing(eng, x));
          if (!p) return null;
          const s = LRFSeedLib.sowing(eng, p);
          const done = LRFApp.recordWork([{ id: p.id, kind: s.kind }], { date: today });
          return done ? { id: p.id, por: !!done.planOfRecord } : null;
        })()"""
        rA = A.evaluate(rec_js)
        A.wait_for_function("async () => (await LRFApp.snapshots()).rows.some(r => /^Plan of record /.test(r.name) && r.plantings === %d && r.cloud)" % (n0 - 9), timeout=20000)
        A.evaluate("LRFApp.undo()")
        A.wait_for_function("LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.syncInfo().cloud.meta.plantings === %d && LRFApp.contentKey() === (JSON.parse(localStorage.getItem('lrf-next:sync') || '{}').key)" % (n0 - 9), timeout=40000)
        B.evaluate("LRFApp.sync().run('focus')"); settled(B, 'in-step')
        rB = B.evaluate("""(() => {
          const eng = LRFApp.state.engine, today = LRFApp.today();
          const p = LRFApp.state.plan.plantings.find(x => !x.established && x.date && x.date < '2027-06-01' && LRFSeedLib.sowing(eng, x));
          const drop = p && LRFApp.state.plan.plantings.find(x => x.id !== p.id);
          if (!p || !drop) return null;
          LRFApp.removePlantings([drop.id]);
          const s = LRFSeedLib.sowing(LRFApp.state.engine, p);
          const done = LRFApp.recordWork([{ id: p.id, kind: s.kind }], { date: today });
          return done ? { id: p.id, por: !!done.planOfRecord } : null;
        })()""")
        B.wait_for_function("async () => (await LRFApp.snapshots()).rows.some(r => /^Plan of record /.test(r.name) && r.plantings === %d && r.cloud)" % (n0 - 10), timeout=20000)
        B.wait_for_function("LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.syncInfo().cloud.meta.plantings === %d" % (n0 - 10), timeout=40000)
        snA = snaps(A); snB = snaps(B)
        porA = [s for s in snA if s['name'].startswith('Plan of record ')]
        porB = [s for s in snB if s['name'].startswith('Plan of record ')]
        oldA = [s for s in snA if s['name'].startswith('Earlier plan of record ')]
        oldB = [s for s in snB if s['name'].startswith('Earlier plan of record ')]
        check('#485: across two synced devices, the newer Plan of record stands on both and the earlier one is kept under another name',
              bool(rA) and rA['por'] and bool(rB) and rB['por']
              and len(porA) == 1 and porA[0]['n'] == n0 - 10 and len(porB) == 1 and porB[0]['n'] == n0 - 10
              and any(s['n'] == n0 - 9 for s in oldA) and any(s['n'] == n0 - 9 for s in oldB),
              {'n0': n0, 'rA': rA, 'rB': rB, 'porA': porA, 'porB': porB, 'oldA': oldA, 'oldB': oldB})
        # put B and A back in step at n0 - 9 for the rest of the check
        B.evaluate("LRFApp.undo(); LRFApp.undo()")
        B.wait_for_function("LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.syncInfo().cloud.meta.plantings === %d" % (n0 - 9), timeout=40000)
        A.evaluate("LRFApp.sync().run('focus')"); settled(A, 'in-step')
        # a backup file loaded over the plan
        change(A, 2); A.wait_for_function("LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.syncInfo().cloud.meta.plantings === %d" % (n0 - 11), timeout=40000)
        autos_before = len([k for k in dev()['keys'] if k.startswith('snap/auto-')])
        A.set_input_files('#importFile', path)
        answer(A, True)
        appears(A, "LRFApp.state.plan.plantings.length === %d" % (n0 - 9), 20000)
        settle(A)
        check('loading a backup file over the plan keeps the plan that was open as a snapshot first', any(s['auto'] and s['n'] == n0 - 11 and s['name'].startswith('Before loading ') for s in snaps(A)), snaps(A))
        A.wait_for_function("LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.syncInfo().cloud.meta.plantings === %d" % (n0 - 9), timeout=40000)
        check('and the cloud keeps the plan it held before the loaded one was sent', len([k for k in dev()['keys'] if k.startswith('snap/auto-')]) == autos_before + 1, dev()['keys'])
        many = A.evaluate("(async () => { for (let i = 0; i < 24; i++) { LRFApp.removePlantings([LRFApp.state.plan.plantings[0].id]); await LRFApp.snapshot('auto ' + i, { auto: true }); } const s = (await LRFSnaps.list()).filter(r => !r.join); return { autos: s.filter(r => r.auto).length, named: s.filter(r => !r.auto).length }; })()")
        check('the newest 20 automatic snapshots are kept', many['autos'] == 20, many)
        for _ in range(24):
            A.evaluate("LRFApp.undo()")
        A.wait_for_function("!LRFApp.syncInfo().busy", timeout=40000)
        A.evaluate("() => LRFApp.sync().run('change')")
        settled(A, 'in-step', 60000)

        # ── 10. the passphrase is changed ──
        dev(key='another phrase entirely'); CURRENT[0] = 'another phrase entirely'; TOKEN[0] = None
        change(A, 1)
        asg = settled(A, 'signin')
        plan_store.wait_for(A, "t => !!t && JSON.parse(t).plantings.length === LRFApp.state.plan.plantings.length", timeout=8.0)
        settle(A)
        sg = A.evaluate("({ save: document.getElementById('saveState').textContent, n: LRFApp.state.plan.plantings.length, note: LRFApp.syncInfo().error })")
        sg['stored'] = stored_len(A)
        check('when the passphrase is changed, the browser says it needs it again, and the work is kept here', asg['status'] == 'signin' and sg['save'] == 'Cloud needs the passphrase · click' and sg['stored'] == sg['n'] and 'passphrase' in sg['note'], sg)
        A.click('#saveState')
        appears(A, "!!document.querySelector('#syncDlg[open]')")
        settle(A)
        again = A.evaluate("({ url: document.getElementById('syncUrl').value, btn: document.getElementById('syncConnect').textContent, lead: document.querySelector('#syncDlg p').textContent, label: document.getElementById('syncLabel').value, fit: %s })" % FIT)
        check('a click opens the window with the address already there, asking for the passphrase only', again['url'] == SYNC and again['btn'] == 'Sign in' and 'passphrase once more' in again['lead'] and again['label'] == 'Work laptop' and again['fit'] == [], again)
        A.fill('#syncKey', 'another phrase entirely'); A.click('#syncConnect'); settled(A, 'in-step')
        check('signed in again, the waiting change is sent with no question', state()['plan']['meta']['plantings'] == sg['n'] and state()['plan']['meta']['label'] == 'Work laptop', state()['plan']['meta'])
        A.evaluate("document.querySelector('#syncDlg') && document.getElementById('syncClose').click()")

        # ── 11. too many wrong passphrases ──
        C = device(1280, sample=True)
        C.goto(url)
        ready(C)
        C.click('#firstCloud')
        appears(C, "!!document.querySelector('#syncDlg[open]')")
        settle(C)
        C.fill('#syncUrl', SYNC)
        for i in range(6):
            C.fill('#syncKey', 'guess %d' % i); C.click('#syncConnect'); C.wait_for_function("!document.getElementById('syncConnect').disabled", timeout=20000)
        lock = C.evaluate("document.getElementById('syncSay').textContent")
        check('after five wrong tries the service shuts, and the window says until when', 'Too many wrong passphrases' in lock and 'until' in lock, lock)
        C.fill('#syncKey', 'another phrase entirely'); C.click('#syncConnect'); C.wait_for_function("!document.getElementById('syncConnect').disabled", timeout=20000)
        check('the right one is refused too while it is shut, and nothing is opened', 'Too many wrong passphrases' in C.evaluate("document.getElementById('syncSay').textContent") and C.evaluate("LRFApp.isSample()"))
        A.evaluate("LRFApp.sync().run('poll')"); settled(A, 'in-step')
        check('a browser already signed in carries on meanwhile', A.evaluate("LRFApp.syncInfo().status") == 'in-step')
        dev(add=901)
        C.click('#syncConnect'); settled(C, 'in-step', 60000)
        check('a quarter of an hour later the right one works, and the plan opens there', not C.evaluate("LRFApp.isSample()") and C.evaluate(PLANTS) == A.evaluate(PLANTS), [C.evaluate(PLANTS), A.evaluate(PLANTS)])
        C.context.close()

        # ── 12. a plan in each ──
        D = device(1480); D.goto(url); ready(D)
        if PLAN_FILE:
            D.set_input_files('#importFile', PLAN_FILE)
            D.wait_for_function("!LRFApp.isSample() && document.getElementById('saveState').dataset.state === 'saved'", timeout=180000)
            settle(D)
        change(D, 30)
        D.evaluate("LRFBackupUI.openSync()"); D.fill('#syncUrl', SYNC); D.fill('#syncKey', 'another phrase entirely'); D.fill('#syncLabel', 'Third'); D.click('#syncConnect'); dc = settled(D, 'conflict', 60000)
        both = D.evaluate("({ strip: document.getElementById('syncStripText').innerText.replace(/\\s+/g, ' '), note: document.getElementById('syncNote2').innerText, n: LRFApp.state.plan.plantings.length, fit: %s })" % FIT)
        check('a browser that has its own plan, signing in to a cloud that holds another, is asked which is the plan and sends nothing', dc['status'] == 'conflict' and dc['first'] and 'already holds a plan, and so does this browser' in both['strip'] and 'Both hold a plan' in both['note'] and both['n'] == n0 - 30 and state()['plan']['meta']['label'] == 'Work laptop' and both['fit'] == [], [dc['status'], both])
        D.screenshot(path=os.path.join(shots, 'both-hold-a-plan.png'))
        D.click('#syncLeave')
        answer(D, True)
        appears(D, "LRFApp.syncInfo().status === 'off' && !!document.getElementById('syncUrl')")
        settle(D)
        left = D.evaluate("({ stored: localStorage.getItem('lrf-next:sync'), status: LRFApp.syncInfo().status, strip: document.getElementById('syncStrip').hidden, n: LRFApp.state.plan.plantings.length, save: document.getElementById('saveState').textContent, form: !!document.getElementById('syncUrl') })")
        check('"Disconnect" forgets the address and the sign-in there, and leaves both plans alone', left['stored'] is None and left['status'] == 'off' and left['strip'] and left['n'] == n0 - 30 and 'loud' not in left['save'] and left['form'] and state()['plan']['meta']['label'] == 'Work laptop', left)
        D.context.close()

        # ── 13. a stored plan that will not open ──
        appears(A, "document.getElementById('saveState').dataset.state === 'saved'")
        plan_store.write_text(A, (plan_store.read_text(A) or '')[:5000])
        e9 = state()['plan']['etag']
        A.reload()
        ready(A)
        appears(A, "!LRFApp.syncInfo().busy && LRFApp.syncInfo().status !== 'checking'", 15000)
        A.wait_for_timeout(1000)   # proves an unreadable stored plan sends and opens nothing at start-up
        heldA = A.evaluate(f"async () => ({{ unreadable: !!LRFApp.state.unreadable, status: LRFApp.syncInfo().status, stored: (await {plan_store.READ_TEXT_JS}()).length }})")
        check('with a stored plan that will not open, nothing is sent and nothing is opened by itself', heldA['unreadable'] and heldA['status'] == 'held' and heldA['stored'] == 5000 and state()['plan']['etag'] == e9, heldA)
        A.evaluate("LRFBackupUI.openSync()")
        appears(A, "!!document.querySelector('#syncDlg[open]')")
        settle(A)
        A.evaluate("() => LRFApp.sync() && LRFApp.sync().run('poll')")
        settle(A)
        A.evaluate("void LRFBackupUI.openCloud()"); asked = answer(A, True); settled(A, 'in-step', 60000)
        check('the cloud’s plan can be asked for from there; it asks before replacing what is stored', asked and 'could not be opened' in asked and not A.evaluate("!!LRFApp.state.unreadable") and A.evaluate("LRFApp.state.plan.plantings.length") == state()['plan']['meta']['plantings'] and A.evaluate("document.getElementById('firstRun').hidden"), asked)
        A.evaluate("document.querySelector('#syncDlg') && document.getElementById('syncClose').click()")

        # ── 14. with a plan folder as well ──
        A.evaluate("(async () => { const root = await navigator.storage.getDirectory(); const dir = await root.getDirectoryHandle('plan-folder', { create: true }); await LRFFolder.use(dir, { keep: false }); await LRFApp.saveToFolder(); })()")
        appears(A, "document.getElementById('saveState').textContent.startsWith('Saved · folder + cloud ')")
        settle(A)
        fold = A.evaluate("({ save: document.getElementById('saveState').textContent, title: document.getElementById('saveState').title, note: document.getElementById('saveNowNote').textContent, fit: %s })" % FIT)
        check('with a folder and a cloud, the indicator answers for both and still fits', fold['save'].startswith('Saved · folder + cloud ') and 'plan-folder' in fold['title'] and 'sent to the cloud' in fold['title'] and 'and sends it to the cloud' in fold['note'] and fold['fit'] == [], fold)
        A.set_viewport_size({'width': 1280, 'height': 800})
        settle(A)
        check('at 1280 as well', A.evaluate(FIT) == [], [save_text(A), A.evaluate(FIT)])
        A.screenshot(path=os.path.join(shots, 'folder-and-cloud-1280.png'))

        # ── 15. chef links & inbox gate without CHEF_ORIGIN and on a friend farm (#908) ──
        wholesale_js = """(() => {
          const buyers = LRFForecast.buyers(LRFApp.state.plan);
          const idx = buyers.findIndex(c => c && c.active !== false && c.kind !== 'retail' && !c.retail && !/^(retail|farm stand|farmstand)\\b/i.test((c.name || '').trim()));
          return idx >= 0 ? String(idx) : '';
        })()"""
        forecast_chef_js = """(() => ({
          friend: LRFApp.friendsFarm(),
          origin: LRFApp.sync()?.chefOrigin?.() || '',
          links: document.querySelectorAll('[data-hook="fc-chef-links"]').length,
          inbox: document.querySelectorAll('[data-hook="fc-inbox"]').length,
          recorded: document.querySelectorAll('[data-hook="fc-recorded"]').length,
          buyers: document.querySelectorAll('[data-hook="fc-buyers"]').length,
          share: !!document.getElementById('hvShareBtn'),
        }))()"""
        def share_chef_count(pg, buyer_val):
            pg.click('#hvShareBtn')
            appears(pg, "!!document.querySelector('dialog#hvShare[open]')")
            pg.select_option('#hvShareFor', buyer_val)
            settle(pg)
            n = pg.evaluate("document.querySelectorAll('#hvShare [data-hook=\"fc-share-chef\"]').length")
            pg.keyboard.press('Escape')
            appears(pg, "!document.querySelector('dialog#hvShare')")
            settle(pg)
            return n
        A.set_viewport_size({'width': 1480, 'height': 900})
        A.evaluate("LRFApp.setView('harvest')")
        appears(A, "!!document.getElementById('hvShareBtn')")
        settle(A)
        buyer_idx = A.evaluate(wholesale_js)
        no_origin_fc = A.evaluate(forecast_chef_js)
        no_origin_share = share_chef_count(A, buyer_idx) if buyer_idx else -1
        check('without CHEF_ORIGIN, Forecast hides Chef links, Chef inbox and A list to send Chef link',
              bool(buyer_idx) and not no_origin_fc['friend'] and no_origin_fc['origin'] == '' and
              no_origin_fc['links'] == 0 and no_origin_fc['inbox'] == 0 and no_origin_share == 0 and
              no_origin_fc['recorded'] == 1 and no_origin_fc['buyers'] == 1 and no_origin_fc['share'],
              {'fc': no_origin_fc, 'share': no_origin_share, 'buyer': buyer_idx})

        dev(chefOrigin='https://chef.example')
        A.evaluate("LRFApp.sync().run('poll')")
        appeared = appears(A, "LRFApp.sync()?.chefOrigin?.() === 'https://chef.example' && document.querySelectorAll('[data-hook=\"fc-chef-links\"]').length === 1 && document.querySelectorAll('[data-hook=\"fc-inbox\"]').length === 1", 15000)
        settle(A)
        with_origin_fc = A.evaluate(forecast_chef_js)
        with_origin_share = share_chef_count(A, buyer_idx) if buyer_idx else -1
        check('with CHEF_ORIGIN set on owner root, Forecast updates on sync and shows Chef links, Chef inbox and Chef link in A list to send',
              appeared and with_origin_fc['origin'] == 'https://chef.example' and
              with_origin_fc['links'] == 1 and with_origin_fc['inbox'] == 1 and with_origin_share == 1,
              {'appeared': appeared, 'fc': with_origin_fc, 'share': with_origin_share})

        A2_errors = []
        A2 = A.context.new_page()
        A2.set_default_timeout(25000)
        A2.on('pageerror', lambda e: A2_errors.append(str(e)[:300]))
        try:
            A2.goto(url); ready(A2)
            appears(A2, "LRFApp.windowState() === 'window' && LRFApp.syncInfo().status === 'held'", 20000)
            A2.evaluate("LRFApp.setView('harvest')")
            appears(A2, "!!document.getElementById('hvShareBtn')")
            settle(A2)
            a2_fc = A2.evaluate(forecast_chef_js)
            a2_share = share_chef_count(A2, buyer_idx) if buyer_idx else -1
            a2_links_msg = ''
            if a2_fc['links'] == 1:
                shown(A2, '[data-hook="fc-chef-links"]')
                if appears(A2, "!!document.querySelector('dialog[open][aria-label=\"Chef links\"] [role=\"status\"]')?.textContent?.trim()", 10000):
                    a2_links_msg = A2.evaluate("document.querySelector('dialog[open][aria-label=\"Chef links\"] [role=\"status\"]')?.textContent?.trim() || ''")
                A2.keyboard.press('Escape')
                appears(A2, "!document.querySelector('dialog[open][aria-label=\"Chef links\"]')")
            a2_inbox_msg = ''
            if a2_fc['inbox'] == 1:
                shown(A2, '[data-hook="fc-inbox"]')
                if appears(A2, "!!document.querySelector('dialog[open][aria-label=\"Chef inbox\"] [role=\"status\"]')?.textContent?.trim()", 10000):
                    a2_inbox_msg = A2.evaluate("document.querySelector('dialog[open][aria-label=\"Chef inbox\"] [role=\"status\"]')?.textContent?.trim() || ''")
                A2.keyboard.press('Escape')
                appears(A2, "!document.querySelector('dialog[open][aria-label=\"Chef inbox\"]')")
            check('in a second window of the owner’s farm, Forecast keeps Chef links and Chef inbox so the second-window message can be read',
                  not a2_fc['friend'] and a2_fc['origin'] == '' and a2_fc['links'] == 1 and a2_fc['inbox'] == 1 and a2_share == 0 and
                  'another window' in a2_links_msg and 'Use this window instead' in a2_links_msg and
                  'another window' in a2_inbox_msg and 'Use this window instead' in a2_inbox_msg,
                  {'fc': a2_fc, 'share': a2_share, 'links_msg': a2_links_msg, 'inbox_msg': a2_inbox_msg})
        finally:
            A2.close()

        MEADOW_KEY = 'meadow friend farm pass'
        dev(farms={'meadow': MEADOW_KEY})
        F_errors = []
        F_pg = device(1480)
        try:
            F_pg.goto(url); ready(F_pg)
            if PLAN_FILE:
                F_pg.set_input_files('#importFile', PLAN_FILE)
                F_pg.wait_for_function("!LRFApp.isSample() && document.getElementById('saveState').dataset.state === 'saved'", timeout=180000)
                settle(F_pg)
            F_pg.evaluate("LRFBackupUI.openSync()")
            appears(F_pg, "!!document.querySelector('#syncDlg[open]')")
            F_pg.fill('#syncUrl', SYNC + '/f/meadow'); F_pg.fill('#syncKey', MEADOW_KEY); F_pg.fill('#syncLabel', 'Friend laptop'); F_pg.click('#syncConnect')
            settled(F_pg, 'in-step', 60000)
            F_pg.click('#syncClose')
            appears(F_pg, "!document.querySelector('#syncDlg')")
            F_pg.evaluate("LRFApp.setView('harvest')")
            appears(F_pg, "!!document.getElementById('hvShareBtn')")
            settle(F_pg)
            f_buyer_idx = F_pg.evaluate(wholesale_js)
            f_fc = F_pg.evaluate(forecast_chef_js)
            f_share = share_chef_count(F_pg, f_buyer_idx) if f_buyer_idx else -1
            f_tok = cloud('/f/meadow/login', 'POST', body=json.dumps({'key': MEADOW_KEY}).encode(), headers={'content-type': 'application/json'})[1]['token']
            f_st_status, f_st_body, _ = cloud('/f/meadow/state', token=f_tok)
            f_links_status = cloud('/f/meadow/chef/links', token=f_tok)[0]
            f_reqs_status = cloud('/f/meadow/chef/requests', token=f_tok)[0]
            F_pg.set_viewport_size({'width': 390, 'height': 844})
            settle(F_pg)
            f_phone_fc = F_pg.evaluate(forecast_chef_js)
            check('on a /f/<slug> friend farm even with CHEF_ORIGIN set, Forecast hides all chef controls and Worker omits chefOrigin and 404s chef endpoints',
                  bool(f_buyer_idx) and f_fc['friend'] and f_fc['origin'] == '' and
                  f_fc['links'] == 0 and f_fc['inbox'] == 0 and f_share == 0 and
                  f_fc['recorded'] == 1 and f_fc['buyers'] == 1 and f_fc['share'] and
                  f_phone_fc['links'] == 0 and f_phone_fc['inbox'] == 0 and
                  f_st_status == 200 and 'chefOrigin' not in f_st_body and f_links_status == 404 and f_reqs_status == 404,
                  {'fc': f_fc, 'phone': f_phone_fc, 'share': f_share, 'worker': [f_st_status, 'chefOrigin' in f_st_body, f_links_status, f_reqs_status]})
            F2_errors = []
            F2 = F_pg.context.new_page()
            F2.set_default_timeout(25000)
            F2.on('pageerror', lambda e: F2_errors.append(str(e)[:300]))
            try:
                F2.goto(url); ready(F2)
                appears(F2, "LRFApp.windowState() === 'window' && LRFApp.syncInfo().status === 'held'", 20000)
                F2.evaluate("LRFApp.setView('harvest')")
                appears(F2, "!!document.getElementById('hvShareBtn')")
                settle(F2)
                f2_fc = F2.evaluate(forecast_chef_js)
                f2_share = share_chef_count(F2, f_buyer_idx) if f_buyer_idx else -1
                check('in a second window of a /f/<slug> friend farm, Forecast still hides all chef controls',
                      f2_fc['friend'] and f2_fc['origin'] == '' and f2_fc['links'] == 0 and f2_fc['inbox'] == 0 and f2_share == 0,
                      {'fc': f2_fc, 'share': f2_share})
            finally:
                F2.close()
            F_errors = list(F_pg.errors) + F2_errors
        finally:
            dev(chefOrigin=None)
            F_pg.context.close()

        check('no page errors on any of the browsers', A.errors == [] and B.errors == [] and A2_errors == [] and F_errors == [], [A.errors, B.errors, A2_errors, F_errors])
    except Exception as e:
        where = []
        for pg in (A, B):
            try:
                where.append(pg.evaluate("({ sync: LRFApp.syncInfo(), n: LRFApp.state.plan.plantings.length, toast: document.getElementById('toast').textContent, save: document.getElementById('saveState').textContent })"))
            except Exception as e2:
                where.append(repr(e2)[:100])
        try:
            A.screenshot(path=os.path.join(shots, 'where-it-stopped-A.png')); B.screenshot(path=os.path.join(shots, 'where-it-stopped-B.png'))
        except Exception:
            pass
        check('the check ran to its end', False, [repr(e)[:300], where])
    finally:
        try:
            browser.close()
        except Exception:
            pass
        service.terminate()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
