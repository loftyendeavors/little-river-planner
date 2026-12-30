"""Two windows of the planner in one browser: no change a window took is lost, here or in the cloud.

usage: python3 -I two_windows_check.py <app-or-site-dir> <shots-dir> <repo-dir>

The fault this is for. The plan is one text in the browser's storage, written whole by whichever window saved last, and
each window writes the plan as it knows it. So with two windows open on one plan:
  - a change taken in the first window is gone from the stored plan as soon as the second window saves a change of its own;
  - and with cloud sync on it goes further. The first window's change reaches the cloud. The second window's save then puts
    an older plan in the browser's storage, beside the first window's note that this browser is in step with the cloud. At
    the next start the page reads that older plan as "changed here" and sends it over the cloud's newer one, asking nothing.
The lines below are written as what must hold, not as how it is mended: every change a window says it took is in the stored
plan once the windows have saved, and the cloud never loses a change that was sent to it unless the page has asked.
The sync service is the Worker's own code, served on this computer (tools/sync_dev_server.mjs), as in sync_check.py.

How it is mended, and the lines that hold each part of it. One window holds the plan and any other only shows it: the second
window says so, takes no change and leaves what is stored byte for byte; "Use this window instead" hands the plan over, and
the window that had it says so and writes nothing after. A change made just before the page is hidden is saved. A stored plan
that is behind what this browser last noted of the cloud (here: an older text put back under a lower count) is not sent by
itself. The pages of one browser context share storage and locks, as the windows of one browser do.
"""
import functools, gzip, http.server, json, os, shutil, signal, socket, socketserver, subprocess, sys, tempfile, threading, time, urllib.request
from playwright.sync_api import sync_playwright

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan_store

target, shots, repo = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(shots, exist_ok=True)
results, failed = [], []
KEY = 'two words twice two words twice'

def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:1500]))
    if not ok:
        failed.append(name)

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
for _ in range(60):
    try:
        with urllib.request.urlopen(urllib.request.Request(SYNC + '/__dev', method='POST', data=b'{}'), timeout=20) as r:
            r.read()
        break
    except Exception:
        time.sleep(0.25)
TOKEN = [None]
def cloud(path, method='GET', body=None, headers=None, raw=False):
    if not TOKEN[0] and path != '/login':
        TOKEN[0] = cloud('/login', 'POST', body=json.dumps({'key': KEY}).encode(), headers={'content-type': 'application/json'})['token']
    req = urllib.request.Request(SYNC + path, method=method, data=body, headers={'origin': ORIGIN, **({'authorization': 'Bearer ' + TOKEN[0]} if TOKEN[0] else {}), **(headers or {})})
    with urllib.request.urlopen(req, timeout=20) as r:
        data = r.read()
        return data if raw else json.loads(data or b'{}')
def cloud_plan():
    """The plan the cloud holds, as text."""
    data = cloud('/plan', raw=True)
    return (gzip.decompress(data) if data[:2] == b'\x1f\x8b' else data).decode('utf-8')

# A change that moves no date and no ground: a word in a planting's note. It says whether the window took it.
CHANGE = "([i, word]) => { const p = LRFApp.state.plan.plantings[i]; return { id: p.id, took: LRFApp.updatePlanting(p.id, { note: word }, 'A note') === true }; }"
STORED = f"async (word) => ((await {plan_store.READ_TEXT_JS}()) || '').includes(word)"
SHOWN = "(id) => (LRFApp.state.engine.planting(id) || {}).note || null"
# What this browser stores of the plan and of the cloud, exactly: the plan's text, the count beside it, the note of being in step.
KEPT = f"async () => [await {plan_store.READ_TEXT_JS}(), await {plan_store.READ_COUNT_JS}(), localStorage.getItem('lrf-next:sync')]"
# The strip of a window that only shows the plan, and what the window says of itself.
STRIP = """() => { const s = document.getElementById('windowStrip'), t = document.getElementById('windowStripText'), l = LRFApp.state.last;
  return { state: LRFApp.windowState(), shown: !!s && !s.hidden && s.getBoundingClientRect().height > 20, text: t ? t.innerText.replace(/\\s+/g, ' ').trim() : '', buttons: s ? [...s.querySelectorAll('button')].map(b => b.textContent.trim()) : [],
    refused: l && l.kind === 'refused' ? l.text : null, save: document.getElementById('saveState').textContent }; }"""
READY = 'window.LRFApp && LRFApp.state.ready'

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def window(ctx):
        page = ctx.new_page(); page.set_default_timeout(25000)
        page.errors = []
        page.on('pageerror', lambda e: page.errors.append(str(e)[:300]))
        page.goto(url)
        page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=40000)
        page.evaluate("LRFSync.timing.push = 250")
        page.wait_for_timeout(900)
        return page
    def settled(page, timeout=60000):
        page.wait_for_function("() => { const c = LRFApp.syncInfo(); return !c.busy && !['checking', 'sending', 'receiving'].includes(c.status); }", timeout=timeout)
        page.wait_for_timeout(400)
        return page.evaluate("LRFApp.syncInfo().status")

    # ── 1. two windows, no cloud ──
    ctx = browser.new_context(viewport={'width': 1480, 'height': 900})
    A = window(ctx); B = window(ctx)
    same = [A.evaluate("LRFApp.state.plan.plantings.length"), B.evaluate("LRFApp.state.plan.plantings.length")]
    check("two windows of one browser open the same plan", same[0] == same[1] and same[0] > 10, same)
    # before anything is changed anywhere: the second window already says it only shows the plan, and a change tried in it is turned down in words
    tried = B.evaluate(CHANGE, [4, 'word-never-taken']); second = B.evaluate(STRIP); first_w = A.evaluate(STRIP)
    check("a second window says why it takes no change", second['state'] == 'window' and second['shown'] and 'open in another window of this browser' in second['text'] and second['buttons'] == ['Use this window instead']
          and tried['took'] is False and 'another window' in (second['refused'] or '') and first_w['state'] == '' and not first_w['shown'], [tried, second, first_w])
    a = A.evaluate(CHANGE, [0, 'word-from-window-one']); A.wait_for_timeout(1300)
    b = B.evaluate(CHANGE, [1, 'word-from-window-two']); B.wait_for_timeout(1300)
    kept = {'one took': a['took'], 'one stored': A.evaluate(STORED, 'word-from-window-one'), 'two took': b['took'], 'two stored': A.evaluate(STORED, 'word-from-window-two')}
    check("every change a window took is in the stored plan once both windows have saved", a['took'] and kept['one stored'] and (kept['two stored'] or not b['took']), kept)
    ls_text = plan_store.read_text(A)
    ls_count = plan_store.read_count(A)
    copy_before_reload = plan_store.wait_for_copy(A, expected_n=ls_count, timeout=5.0)
    A.reload(); A.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=40000); A.wait_for_timeout(600)
    copy_after_reload = plan_store.read_copy(A)
    rec_before = copy_before_reload.get('record') or {}
    rec_after = copy_after_reload.get('record') or {}
    check("after an edit, the second copy in lrf-next-plan equals the stored plan, count and text, and still does after a reload",
          copy_before_reload.get('exists') is True
          and ls_count is not None
          and rec_before.get('n') == int(ls_count)
          and rec_before.get('text') == ls_text
          and isinstance(rec_before.get('savedAt'), str)
          and rec_after.get('n') == int(ls_count)
          and rec_after.get('text') == ls_text,
          {'count': ls_count, 'before_n': rec_before.get('n'), 'before_same': rec_before.get('text') == ls_text, 'after_n': rec_after.get('n'), 'after_same': rec_after.get('text') == ls_text})
    again = {'one': A.evaluate(SHOWN, a['id']), 'two': A.evaluate(SHOWN, b['id'])}
    check("and the first window, opened again, shows them", again['one'] == 'word-from-window-one' and (again['two'] == 'word-from-window-two' or not b['took']), again)
    if not b['took']:
        said = B.evaluate("document.body.innerText.includes('another')")
        check("a window that takes no changes says why", said)
    # everything a window that only shows the plan can be asked to do: opening on a saved plan, a change, undo, the manual save, a whole plan loaded over it, going
    # back to a snapshot, the page hidden, the store's own timer. What the browser stores is the same text after it, to the byte.
    before = B.evaluate(KEPT)
    copy_before_reader = plan_store.read_copy(A)
    B.reload(); B.wait_for_function(READY, timeout=40000); B.wait_for_timeout(400)
    asked = B.evaluate("""async () => { const A = LRFApp, p = A.state.plan.plantings[7], out = {};
      out.change = A.updatePlanting(p.id, { note: 'word-never-stored' }, 'A note') === true;
      A.undo(); A.redo(); out.saved = await A.saveNow();
      out.loaded = await A.importBackup(new File([JSON.stringify({ ...A.state.plan, plantings: A.state.plan.plantings.slice(0, 5) })], 'five.json', { type: 'application/json' }), { asked: true, exact: true, quiet: true });
      const snaps = (await A.snapshots()).rows; out.back = snaps.length ? await A.restoreSnapshot(snaps[0], { asked: true }) : 'no snapshot to go back to';
      out.folder = await A.saveToFolder();
      window.dispatchEvent(new Event('pagehide'));
      await new Promise(res => setTimeout(res, 1300));
      return { ...out, n: A.state.plan.plantings.length, snaps: (await A.snapshots()).rows.length === snaps.length }; }""")
    after = B.evaluate(KEPT)
    copy_after_reader = plan_store.read_copy(A)
    check("a reading window leaves the stored text byte for byte", before == after and before[0] is not None and len(before[0]) > 1000 and asked['change'] is False and not asked['saved'] and asked['loaded'] is False and asked['back'] in (False, 'no snapshot to go back to')
          and asked['n'] == same[0] and asked['snaps'], [asked, [len(x or '') for x in before], [len(x or '') for x in after]])
    check("a reading window writes nothing to the second copy",
          copy_before_reader.get('exists') is True and copy_before_reader.get('record') is not None and copy_after_reader == copy_before_reader,
          {'before': (copy_before_reader.get('record') or {}).get('n'), 'beforeAt': (copy_before_reader.get('record') or {}).get('savedAt'),
           'after': (copy_after_reader.get('record') or {}).get('n'), 'afterAt': (copy_after_reader.get('record') or {}).get('savedAt')})
    A.screenshot(path=os.path.join(shots, 'two-windows.png')); B.screenshot(path=os.path.join(shots, 'two-windows-second.png'))
    # the plan is handed to the second window. The first has a change still waiting to be saved: it saves it at once, lets go, and says so.
    last = A.evaluate(CHANGE, [5, 'word-just-before-handing-over'])
    moved = {'asked': False}
    if B.query_selector('#windowUse'):
        with B.expect_navigation(timeout=30000):
            B.click('#windowUse')
        B.wait_for_function(READY, timeout=40000); B.wait_for_timeout(600)
        now_b, now_a = B.evaluate(STRIP), A.evaluate(STRIP)
        took_b = B.evaluate(CHANGE, [6, 'word-from-the-window-that-took-over']); B.wait_for_timeout(1300)
        count = plan_store.read_count(B)
        late = A.evaluate("""async ([i, word]) => { const p = LRFApp.state.plan.plantings[i], took = LRFApp.updatePlanting(p.id, { note: word }, 'A note') === true;
          window.dispatchEvent(new Event('pagehide')); await new Promise(res => setTimeout(res, 1300)); return took; }""", [8, 'word-from-the-window-that-let-go'])
        moved = {'asked': True, 'here': now_b, 'there': now_a, 'the change that was waiting': B.evaluate(SHOWN, last['id']), 'took here': took_b['took'], 'stored': B.evaluate(STORED, 'word-from-the-window-that-took-over'),
                 'the first took after': late, 'and wrote': B.evaluate(STORED, 'word-from-the-window-that-let-go') or plan_store.read_count(B) != count}
    check("Use this window instead moves the plan to that window and the first says so", moved['asked'] and moved['here']['state'] == '' and not moved['here']['shown'] and moved['the change that was waiting'] == 'word-just-before-handing-over'
          and moved['took here'] and moved['stored'] and moved['there']['state'] == 'moved' and moved['there']['shown'] and 'now being worked on in another window' in moved['there']['text'] and moved['there']['buttons'] == ['Reload']
          and moved['the first took after'] is False and not moved['and wrote'], moved)
    A.screenshot(path=os.path.join(shots, 'two-windows-let-go.png'))
    # a change, and the page hidden straight after it: the save does not wait for its timer. Hidden as a phone hides a page (it says so), and as a reload puts one away.
    H = next((w for w in (B, A) if w.evaluate("LRFApp.windowState()") == ''), None)
    hid = {'window': H is not None}
    if H:
        hid['at once'] = H.evaluate(f"""async ([i, word]) => {{ const p = LRFApp.state.plan.plantings[i]; LRFApp.updatePlanting(p.id, {{ note: word }}, 'A note');
          Object.defineProperty(document, 'visibilityState', {{ configurable: true, get: () => 'hidden' }}); document.dispatchEvent(new Event('visibilitychange')); delete document.visibilityState;
          return ((await {plan_store.READ_TEXT_JS}()) || '').includes(word); }}""", [9, 'word-just-before-hiding'])
        g = H.evaluate(CHANGE, [10, 'word-just-before-putting-away']); H.reload(); H.wait_for_function(READY, timeout=40000); H.wait_for_timeout(400)
        hid.update({'took': g['took'], 'again': H.evaluate(SHOWN, g['id']), 'holds the plan again': H.evaluate("LRFApp.windowState()") == ''})
        if not hid['holds the plan again']:   # what a failing line found: who holds the lock, and how this page came to be
            LOOK = "async () => { const q = await navigator.locks.query(), n = performance.getEntriesByType('navigation')[0]; return { held: q.held.map(l => l.name + ' ' + l.clientId.slice(0, 6)), pending: q.pending.length, state: LRFApp.windowState(), nav: n && n.type, visible: document.visibilityState }; }"
            O = A if H is B else B
            hid['this window'] = H.evaluate(LOOK); hid['the other'] = O.evaluate(LOOK); H.wait_for_timeout(3000); hid['3 s later'] = H.evaluate(LOOK)
    check("a change made within 0.2 s of the page being hidden is there when it is opened again", hid['window'] and hid.get('at once') and hid.get('took') and hid.get('again') == 'word-just-before-putting-away' and hid.get('holds the plan again'), hid)
    check("no error on either page", not A.errors and not B.errors, [A.errors, B.errors])
    ctx.close()

    # ── a farm that saves itself, with a plan the small store has no room for: the second window, and the plan handed over as the database still writes ──
    ctx = browser.new_context(viewport={'width': 1480, 'height': 900})
    ctx.add_init_script("if (!localStorage.getItem('lrf-next:sync')) localStorage.setItem('lrf-next:sync', JSON.stringify({ itself: 1 }));")
    A = window(ctx)
    A.evaluate("() => { LRFApp.state.plan.settings.padding = 'x'.repeat(6000000); }")
    a = A.evaluate(CHANGE, [0, 'word-the-database-keeps']); A.wait_for_function("!LRFApp.pending()")
    B = window(ctx)
    first = [B.evaluate(SHOWN, a['id']), B.evaluate(STRIP)['state'], B.evaluate("document.getElementById('saveState').hidden"), len(plan_store.read_text(A)) < 500]
    last = A.evaluate(CHANGE, [5, 'word-as-the-plan-is-handed-over'])
    with B.expect_navigation(timeout=30000):
        B.click('#windowUse')
    B.wait_for_function(READY, timeout=40000); B.wait_for_timeout(600)
    then = [B.evaluate(SHOWN, last['id']), B.evaluate(STRIP)['state'], A.evaluate(STRIP)['state']]
    mine = B.evaluate(CHANGE, [6, 'word-from-the-new-window']); B.wait_for_function("!LRFApp.pending()")
    B.reload(); B.wait_for_function(READY, timeout=40000); B.wait_for_timeout(400)
    again = [B.evaluate(SHOWN, x['id']) for x in (a, last, mine)]
    check("a plan too large for the browser's small store opens in a second window, is handed over with the last change in it, and is there after a reload",
          first == ['word-the-database-keeps', 'window', True, True] and then == ['word-as-the-plan-is-handed-over', '', 'moved'] and again == ['word-the-database-keeps', 'word-as-the-plan-is-handed-over', 'word-from-the-new-window'], [first, then, again])
    check("no error on either page of it", not A.errors and not B.errors, [A.errors, B.errors])
    ctx.close()

    # ── 2. two windows, with cloud sync on ──
    ctx = browser.new_context(viewport={'width': 1480, 'height': 900})
    A = window(ctx)
    A.evaluate("void LRFBackupUI.openSync()"); A.wait_for_selector('#syncUrl')
    A.fill('#syncUrl', SYNC); A.fill('#syncKey', KEY); A.fill('#syncLabel', 'Desk'); A.click('#syncConnect')
    A.wait_for_function("LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy", timeout=60000)
    if A.query_selector('#syncClose'):
        A.click('#syncClose')
    B = window(ctx)
    first = [settled(A), settled(B)]
    # the second window only shows the plan, so it sends and opens nothing by itself ("held"): it is in step when the plan it shows is the one this browser noted
    noted = B.evaluate("LRFApp.contentKey() === (JSON.parse(localStorage.getItem('lrf-next:sync') || '{}').key || null)")
    check("with cloud sync on, both windows start in step", first[0] == 'in-step' and (first[1] == 'in-step' or (first[1] == 'held' and noted)), first + [noted])
    old = A.evaluate(KEPT)   # the plan as it is stored before anything is changed, and its count: put back further down, as a plan that is behind
    a = A.evaluate(CHANGE, [2, 'cloud-word-from-window-one'])
    A.wait_for_function("LRFApp.syncInfo().status === 'in-step' && !LRFApp.syncInfo().busy && LRFApp.contentKey() === JSON.parse(localStorage.getItem('lrf-next:sync')).key", timeout=60000)
    A.wait_for_timeout(600)
    sent = 'cloud-word-from-window-one' in cloud_plan()
    check("the first window's change reaches the cloud", a['took'] and sent, {'took': a['took'], 'in the cloud': sent})
    A.wait_for_timeout(900)
    note = A.evaluate(f"async () => ({{ ...JSON.parse(localStorage.getItem('lrf-next:sync') || '{{}}'), token: undefined, count: Number(await {plan_store.READ_COUNT_JS}()), stored: undefined, plan: JSON.parse(localStorage.getItem('lrf-next:sync') || '{{}}').stored }})")
    check("the browser notes the count of the stored plan it is in step with, and that this plan is the one stored", note.get('n') == note['count'] and note['count'] > 0 and note.get('plan') is True and note.get('key') == A.evaluate("LRFApp.contentKey()"), note)
    kept = B.evaluate(KEPT)
    quiet = B.evaluate("async () => { const s = LRFApp.sync(); s.rename('The other window'); const now = await s.run('poll'); return { status: now.status, sent: await LRFApp.saveNow() }; }")
    check("the window that only shows the plan sends nothing, and leaves this browser's note of the cloud as it was", quiet['status'] == 'held' and not quiet['sent'] and B.evaluate(KEPT) == kept and 'cloud-word-from-window-one' in cloud_plan(), quiet)
    b = B.evaluate(CHANGE, [3, 'cloud-word-from-window-two']); B.wait_for_timeout(1500)
    after_b = settled(B)
    A.close(); B.close()
    C = window(ctx)
    status = settled(C)
    C.wait_for_timeout(1200); status = settled(C)
    text = cloud_plan()
    held = {'window two took': b['took'], 'window two then': after_b, 'at the next start': status, 'one in the cloud': 'cloud-word-from-window-one' in text, 'two in the cloud': 'cloud-word-from-window-two' in text,
            'one here': C.evaluate(SHOWN, a['id']), 'two here': C.evaluate(SHOWN, b['id'])}
    asking = status in ('conflict', 'newer')
    check("at the next start the cloud has lost nothing that was sent to it, unless the page is asking which plan to keep", held['one in the cloud'] or asking, held)
    check("and nothing was sent over the cloud's plan without a question", held['one in the cloud'], held)
    C.screenshot(path=os.path.join(shots, 'two-windows-cloud.png'))
    # A stored plan that is behind. The older text is put back under its older count, by a page of this site that is not the planner,
    # as a window that wrote without looking would leave it. At the next start nothing is sent: the page asks which plan to keep.
    newest = C.evaluate(KEPT)
    C.close()
    P = ctx.new_page(); P.goto(ORIGIN + '/css/app.css')
    plan_store.write_plan_and_count(P, old[0], old[1]); P.close()
    D = window(ctx)
    status = settled(D); D.wait_for_timeout(1200); status = settled(D)
    text = cloud_plan()
    asks = D.evaluate("({ strip: !document.getElementById('syncStrip').hidden, text: (document.getElementById('syncStripText') || { innerText: '' }).innerText.replace(/\\s+/g, ' '), save: document.getElementById('saveState').textContent })")
    behind = {'count stored': old[1], 'count noted': json.loads(newest[2] or '{}').get('n'), 'status': status, 'one in the cloud': 'cloud-word-from-window-one' in text, 'one here': D.evaluate(SHOWN, a['id']), 'asks': asks}
    check("a stored plan that is behind what was last sent is not sent by itself: the page asks which plan to keep", int(old[1] or 0) < (behind['count noted'] or 0) and status == 'conflict' and behind['one in the cloud'] and behind['one here'] is None
          and asks['strip'] and 'different plans' in asks['text'], behind)
    D.screenshot(path=os.path.join(shots, 'two-windows-behind.png'))
    check("no error on the page", not C.errors and not D.errors, [C.errors, D.errors])
    ctx.close()

    # ── 3. #646: recover what localStorage lost or fell behind on, never open older over newer, keep both and ask when unsure ──
    CLOCK_2027 = """(() => {
      const R = Date;
      const base = R.parse('2027-12-20T15:00:00.000Z');
      const start = R.now();
      class D extends R {
        constructor(...a) { if (a.length) super(...a); else super(base + (R.now() - start)); }
        static now() { return base + (R.now() - start); }
      }
      window.Date = D;
    })();"""
    WORK_646 = """async (marker) => {
      const A = window.LRFApp, W = window.LRFWaterFeed, L = window.LRFLabTests, SL = window.LRFSeedLib;
      if (A.loadInventory) await A.loadInventory();
      const seedTotal = () => ((A.inventoryNow() || {}).lots || []).filter(l => l && !l.deleted && l.unit === 'seeds').reduce((s, l) => s + (Number(l.quantity) || 0), 0);
      const seedsBefore = Math.round(seedTotal() * 1000) / 1000;
      const p = A.state.plan.plantings[0];
      A.updatePlanting(p.id, { note: marker }, 'Kill test note');
      let sowId = null, sowEst = 0;
      for (const q of A.state.plan.plantings) {
        if (q.liveTray || q.done) continue;
        const s = A.sowingOf(q);
        if (!s || s.kind !== 'sow' || s.stockUnit !== 'seeds' || !(s.estimate > 0)) continue;
        const d = s.planned;
        const day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        const lots = SL.lotsFor(A.inventoryNow(), s.key).filter(l => l.unit === 'seeds' && l.life === 'usable' && l.usable === true && Number(l.quantity) >= s.estimate * 2);
        if (lots.length >= 1) {
          if (A.recordSowing(q.id, { date: day })) { sowId = q.id; sowEst = s.estimate; break; }
        }
      }
      const g = A.state.plan.gardens.find(x => x.active !== false);
      const beds = A.state.plan.beds.filter(b => b.gardenId === g.id && b.active !== false).slice(0, 2);
      let book = (A.state.plan.lrfNext && A.state.plan.lrfNext.waterFeed) || {};
      const zone = { id: 'z-646', gardenId: g.id, name: 'Zone 646', beds: beds.map(b => b.id), rate: 1.5 };
      book = W.put(book, 'zones', zone);
      book = W.put(book, 'reports', W.run(zone, { id: 'run-' + marker, at: '2027-06-05T08:00:00.000Z', entered: '2027-06-05T08:30:00.000Z', status: 'Completed', elapsed: 20, planned: 20, meter: 30, source: 'Observation' }));
      book = L.save(book, 'lab-' + marker, { kind: 'soil', date: '2027-06-05', lab: 'Example Lab', reportId: 'R-' + marker, sampleName: 'North Soil', gardenId: g.id, bedIds: beds.map(b => b.id), readings: [{ analyte: 'pH', value: '6.5', unit: '', method: '1:1 water' }] }, A.state.plan);
      A.saveWaterFeed(book, 'Kill test water and test');
      return { pid: p.id, sowId, sowEst, seedsBefore, seedsAfter: Math.round(seedTotal() * 1000) / 1000, plantings: A.state.plan.plantings.length };
    }"""
    READ_WORK_646 = """async ([pid, sowId, marker]) => {
      const A = window.LRFApp;
      if (A.loadInventory) await A.loadInventory();
      const seedTotal = () => ((A.inventoryNow() || {}).lots || []).filter(l => l && !l.deleted && l.unit === 'seeds').reduce((s, l) => s + (Number(l.quantity) || 0), 0);
      const p = A.state.plan.plantings.find(x => x.id === pid);
      const q = sowId ? A.state.plan.plantings.find(x => x.id === sowId) : null;
      const wf = (A.state.plan.lrfNext && A.state.plan.lrfNext.waterFeed) || {};
      return {
        plantings: A.state.plan.plantings.length,
        note: p ? p.note || null : null,
        sown: !!(q && q.done && q.done.sow),
        seedsNow: Math.round(seedTotal() * 1000) / 1000,
        hasRun: !!(wf.reports && wf.reports['run-' + marker]),
        hasLab: !!(wf.labTests && wf.labTests.some(t => t.id === 'lab-' + marker)),
        unreadable: !!A.state.unreadable,
        toast: (document.getElementById('toast') || {}).textContent || '',
      };
    }"""

    def kill_profile_chrome(prof_dir):
        for entry in os.listdir('/proc'):
            if not entry.isdigit():
                continue
            try:
                cmd = open('/proc/%s/cmdline' % entry, 'rb').read().decode('utf-8', 'replace')
            except OSError:
                continue
            if prof_dir in cmd and ('chrome' in cmd or 'chromium' in cmd):
                try:
                    os.kill(int(entry), signal.SIGKILL)
                except OSError:
                    pass

    # 3a. Whole-browser SIGKILL 200 ms after "Saved on this device" (fresh persistent profile)
    prof = tempfile.mkdtemp(prefix='lrf-kill-646-')
    name_3a = "a browser killed 200 ms after Saved recovers the planting edit, sowing tick (seed drawn once), watering and soil test from lrf-next-plan"
    try:
        kctx1 = pw.chromium.launch_persistent_context(prof, executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], viewport={'width': 1280, 'height': 900})
        kctx1.add_init_script(CLOCK_2027)
        kp1 = kctx1.pages[0] if kctx1.pages else kctx1.new_page()
        kp1.goto(url); kp1.wait_for_function(READY, timeout=40000)
        kp1.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=15000)
        work = kp1.evaluate(WORK_646, 'sigkill-646')
        kp1.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=15000)
        pre_n = plan_store.read_count(kp1)
        plan_store.wait_for_copy(kp1, expected_n=pre_n, timeout=5.0)
        time.sleep(0.2)
        kill_profile_chrome(prof)
        time.sleep(0.35)
        try:
            kctx1.close()
        except Exception:
            pass

        kctx2 = pw.chromium.launch_persistent_context(prof, executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], viewport={'width': 1280, 'height': 900})
        kctx2.add_init_script(CLOCK_2027)
        kp2 = kctx2.pages[0] if kctx2.pages else kctx2.new_page()
        kp2.errors = []
        kp2.on('pageerror', lambda e: kp2.errors.append(str(e)[:300]))
        kp2.goto(ORIGIN + '/css/app.css')
        raw_ls_missing = 'sigkill-646' not in (plan_store.read_text(kp2) or '')
        raw_idb = plan_store.read_copy(kp2).get('record') or {}
        kp2.goto(url); kp2.wait_for_function(READY, timeout=40000); kp2.wait_for_timeout(400)
        reopened = kp2.evaluate(READ_WORK_646, [work['pid'], work['sowId'], 'sigkill-646'])
        after_n = plan_store.read_count(kp2)
        kp2.evaluate(CHANGE, [1, 'saved-after-sigkill-recovery'])
        plan_store.wait_for(kp2, "(t, w) => !!t && t.includes(w)", 'saved-after-sigkill-recovery', timeout=10.0)
        next_n = plan_store.read_count(kp2)
        next_copy = plan_store.wait_for_copy(kp2, expected_n=next_n, timeout=5.0).get('record') or {}
        kctx2.close()
        check(name_3a,
              work['sowId'] is not None
              and raw_idb.get('n') == int(pre_n)
              and 'sigkill-646' in (raw_idb.get('text') or '')
              and not reopened['unreadable']
              and reopened['plantings'] == work['plantings']
              and reopened['note'] == 'sigkill-646'
              and reopened['sown'] is True
              and reopened['seedsNow'] == work['seedsAfter'] == round(work['seedsBefore'] - work['sowEst'], 3)
              and reopened['hasRun'] is True
              and reopened['hasLab'] is True
              and (not raw_ls_missing or 'Recovered' in reopened['toast'])
              and after_n == pre_n
              and int(next_n or 0) == int(pre_n) + 1
              and next_copy.get('n') == int(next_n)
              and not kp2.errors,
              {'pre_n': pre_n, 'raw_ls_missing': raw_ls_missing, 'raw_idb_n': raw_idb.get('n'), 'reopened': reopened, 'after_n': after_n, 'next_n': next_n, 'errors': kp2.errors})
    except Exception as exc:
        check(name_3a, False, str(exc)[:300])
    finally:
        shutil.rmtree(prof, ignore_errors=True)

    # 3b. Deterministic recovery when localStorage is lost or behind, and never opening an older copy over a newer small store
    ctx = browser.new_context(viewport={'width': 1480, 'height': 900})
    E = window(ctx)
    ed1 = E.evaluate(CHANGE, [0, 'save-one-older'])
    plan_store.wait_for(E, "(t, w) => !!t && t.includes(w)", 'save-one-older', timeout=10.0)
    E.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=10000)
    snap1_text, snap1_n = plan_store.read_text(E), plan_store.read_count(E)
    ed2 = E.evaluate(CHANGE, [0, 'save-two-newer'])
    plan_store.wait_for(E, "(t, w) => !!t && t.includes(w)", 'save-two-newer', timeout=10.0)
    E.wait_for_function("document.getElementById('saveState').dataset.state === 'saved'", timeout=10000)
    snap2_text, snap2_n = plan_store.read_text(E), plan_store.read_count(E)
    snap2_copy = plan_store.wait_for_copy(E, expected_n=snap2_n, timeout=5.0)
    snap2_at = (snap2_copy.get('record') or {}).get('savedAt') or '2099-01-01T00:00:00.000Z'

    # Simulate localStorage rolled back to save #1 while lrf-next-plan holds save #2
    name_3b_rec = "when localStorage is behind by count, reload recovers the newer plan from lrf-next-plan and says so"
    try:
        plan_store.write_plan_and_count(E, snap1_text, snap1_n, keep_copy=True)
        E.reload(); E.wait_for_function(READY, timeout=20000); E.wait_for_timeout(400)
        rec_behind = {
            'shown': E.evaluate(SHOWN, ed2['id']),
            'lsN': plan_store.read_count(E),
            'toast': E.evaluate("(document.getElementById('toast') || {}).textContent || ''"),
        }
        check(name_3b_rec,
              rec_behind['shown'] == 'save-two-newer'
              and rec_behind['lsN'] == snap2_n
              and 'Recovered a newer plan' in rec_behind['toast']
              and f'save #{snap2_n}' in rec_behind['toast']
              and not E.errors,
              rec_behind)
    except Exception as exc:
        check(name_3b_rec, False, str(exc)[:300])

    # Put an older plan (n = snap2_n - 1) in lrf-next-plan while localStorage holds snap2_n -> must NEVER open the older copy
    name_3b_old = "an older copy in lrf-next-plan is never opened over a newer plan in localStorage"
    try:
        plan_store.write_plan_and_count(E, snap2_text, snap2_n, keep_copy=True)
        plan_store.write_copy(E, {'n': int(snap2_n) - 1, 'text': snap1_text, 'savedAt': snap2_at})
        E.reload(); E.wait_for_function(READY, timeout=20000); E.wait_for_timeout(400)
        older_ignored = {
            'shown': E.evaluate(SHOWN, ed2['id']),
            'lsN': plan_store.read_count(E),
            'dialog': E.evaluate("!!document.querySelector('[data-hook=\"recover-dialog\"]')"),
            'toast': E.evaluate("(document.getElementById('toast') || {}).textContent || ''"),
        }
        check(name_3b_old,
              older_ignored['shown'] == 'save-two-newer'
              and older_ignored['lsN'] == snap2_n
              and not older_ignored['dialog']
              and 'Recovered' not in older_ignored['toast']
              and not E.errors,
              older_ignored)
    except Exception as exc:
        check(name_3b_old, False, str(exc)[:300])

    # 3c. Unsure (uncounted localStorage vs different backup copy in lrf-next-plan): keep both and ask, at desktop & phone widths
    name_3c = "when unsure which copy is newer, the page keeps both untouched and asks (hold, smaller copy, backup copy)"
    try:
        plan_store.write_copy(E, {'n': 5, 'text': snap2_text, 'savedAt': snap2_at})
        plan_store.write_plan_and_count(E, snap1_text, None, keep_copy=True)
        E.set_viewport_size({'width': 390, 'height': 844})
        E.reload()
        E.wait_for_selector('[data-hook="recover-dialog"][open]', timeout=10000)
        dlg_info = E.evaluate("""() => {
          const d = document.querySelector('[data-hook="recover-dialog"]');
          const btns = ['recover-hold', 'recover-small', 'recover-copy'].map(k => {
            const b = d.querySelector(`[data-hook="${k}"]`);
            const r = b ? b.getBoundingClientRect() : null;
            return { hook: k, visible: !!r && r.width > 0 && r.height > 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 };
          });
          return { text: d.innerText, btns, lsText: localStorage.getItem('lrf-next:plan'), lsCount: localStorage.getItem('lrf-next:plan-n') };
        }""")
        # Click 'Keep both untouched': page holds saving, neither copy is touched
        E.click('[data-hook="recover-hold"]')
        E.wait_for_function(READY, timeout=20000); E.wait_for_timeout(300)
        held_both = {
            'unreadable': E.evaluate("!!LRFApp.state.unreadable"),
            'lsSame': plan_store.read_text(E) == snap1_text and plan_store.read_count(E) is None,
            'copySame': (plan_store.read_copy(E).get('record') or {}).get('text') == snap2_text,
        }
        # Reload and choose 'Open smaller copy': opens save-one-older, keeps backup copy, advances count past 5 so next reload does not ask again
        E.set_viewport_size({'width': 1480, 'height': 900})
        E.reload()
        E.wait_for_selector('[data-hook="recover-dialog"][open]', timeout=10000)
        E.click('[data-hook="recover-small"]')
        E.wait_for_function(READY, timeout=20000); E.wait_for_timeout(300)
        picked_small = {
            'shown': E.evaluate(SHOWN, ed1['id']),
            'lsN': plan_store.read_count(E),
            'copyKept': (plan_store.read_copy(E).get('record') or {}).get('text') == snap2_text,
        }
        E.reload(); E.wait_for_function(READY, timeout=20000); E.wait_for_timeout(300)
        reloaded_small = E.evaluate(SHOWN, ed1['id'])

        # Same-count different text: asks and clicking 'Open backup copy' restores it and says so
        plan_store.write_copy(E, {'n': 6, 'text': snap2_text, 'savedAt': snap2_at})
        plan_store.write_plan_and_count(E, snap1_text, '6', keep_copy=True)
        E.reload()
        E.wait_for_selector('[data-hook="recover-dialog"][open]', timeout=10000)
        E.click('[data-hook="recover-copy"]')
        E.wait_for_function(READY, timeout=20000); E.wait_for_timeout(400)
        picked_copy = {
            'shown': E.evaluate(SHOWN, ed2['id']),
            'lsN': plan_store.read_count(E),
            'toast': E.evaluate("(document.getElementById('toast') || {}).textContent || ''"),
        }
        check(name_3c,
              all(b['visible'] for b in dlg_info['btns'])
              and 'no save count' in dlg_info['text']
              and dlg_info['lsText'] == snap1_text and dlg_info['lsCount'] is None
              and held_both['unreadable'] and held_both['lsSame'] and held_both['copySame']
              and picked_small['shown'] == 'save-one-older' and picked_small['lsN'] == '6' and picked_small['copyKept']
              and reloaded_small == 'save-one-older'
              and picked_copy['shown'] == 'save-two-newer' and picked_copy['lsN'] == '6' and 'backup copy (save #6)' in picked_copy['toast']
              and not E.errors,
              {'dlgBtns': dlg_info['btns'], 'dlgText': dlg_info['text'][:200], 'held_both': held_both, 'picked_small': picked_small, 'reloaded_small': reloaded_small, 'picked_copy': picked_copy, 'errors': E.errors})
    except Exception as exc:
        check(name_3c, False, str(exc)[:300])
    ctx.close()

    fault_seen = {}
    for mode in ('missing', 'refuse', 'blocked', 'hang'):
        fctx = browser.new_context(viewport={'width': 1480, 'height': 900})
        fctx.add_init_script(plan_store.fault_copy_db_init_js(mode))
        fp = window(fctx)
        word = 'saved-despite-' + mode
        changed = fp.evaluate(CHANGE, [0, word])
        plan_store.wait_for(fp, "(t, w) => !!t && t.includes(w)", word, timeout=10.0)
        fp.wait_for_timeout(300)
        st = fp.evaluate("({ state: document.getElementById('saveState').dataset.state, text: document.getElementById('saveState').textContent, toast: (document.getElementById('toast') || {}).textContent || '' })")
        stored_ok = word in (plan_store.read_text(fp) or '')
        cnt_ok = int(plan_store.read_count(fp) or 0) >= 1
        fp.reload(); fp.wait_for_function(READY, timeout=40000); fp.wait_for_timeout(400)
        reloaded_word = fp.evaluate(SHOWN, changed['id'])
        fault_seen[mode] = {'took': changed['took'], 'state': st['state'], 'stored': stored_ok, 'count': cnt_ok, 'reloaded': reloaded_word == word, 'errors': fp.errors}
        fctx.close()
    check("with lrf-next-plan missing, refusing, blocked or never answering, start-up and saving behave as today",
          all(v['took'] and v['state'] == 'saved' and v['stored'] and v['count'] and v['reloaded'] and not v['errors'] for v in fault_seen.values()),
          fault_seen)
    browser.close()

service.terminate(); server.shutdown()
for line in results:
    print(line)
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed, 'details': [r for r in results if r.startswith('FAIL')]}))
sys.exit(0)
