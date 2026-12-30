"""A farm that saves itself, in two real browsers against the sync service's own code served on this computer: a laptop and a phone sign in at
a farm's own address, turn nothing on, and are never asked which plan to keep.

usage: python3 -I itself_check.py <app-dir> <shots-dir> <repo-dir>

  - with no signal the phone waits; back in signal both devices hold what each did, once, with the seed drawn once;
  - the plan a device had before its first join is kept by name;
  - what both changed waits in Loose ends with both values, over a reload, until it is settled, changed again or taken off the list;
  - a version opened with no signal is known for a whole plan after the page is closed and opened: what it lacks is not taken out of the farm;
  - a farm photo changed on both stays as each has it until one is added again, be it the same;
  - two plans that can't be joined: the farm's is open, this device's is an earlier version, and Loose ends says so;
  - the farm at the root address is asked as before until its setting says otherwise (tools/sync_client_test.mjs; here, that its choice is still shown).
"""
import functools, http.server, json, os, socket, socketserver, subprocess, sys, threading, time, urllib.request
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from pages import as_typed
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175

target, shots, repo = sys.argv[1:4]
os.makedirs(shots, exist_ok=True)
results, failed = [], []
KEY, FARM_KEY = 'two words twice two words twice', 'a farm of its own, a farm of its own'

def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:900]))
    if not ok:
        failed.append(name)
    if os.environ.get('LIVE'):
        print(results[-1][:1000], file=sys.stderr, flush=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = socketserver.ThreadingTCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
ORIGIN = 'http://127.0.0.1:%d' % server.server_address[1]
url = ORIGIN + '/index.html'
sock = socket.socket(); sock.bind(('127.0.0.1', 0)); PORT = sock.getsockname()[1]; sock.close()
SYNC = 'http://127.0.0.1:%d' % PORT
service = subprocess.Popen(['node', os.path.join(repo, 'tools', 'sync_dev_server.mjs'), str(PORT), KEY], env={**os.environ, 'LRF_SYNC_DEV': '1', 'SYNC_FARMS': json.dumps({'meadow': FARM_KEY})}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
for _ in range(300):
    try:
        urllib.request.urlopen(urllib.request.Request(SYNC + '/__dev', method='POST', data=b'{}'), timeout=20).read()
        break
    except Exception:
        time.sleep(0.05)

# a dialog or a strip that runs off the page, or a button whose words do not fit
FIT = """(() => { const out = []; for (const d of document.querySelectorAll('dialog[open]')) { const r = d.getBoundingClientRect(); if (r.left < 0 || r.top < 0 || r.right > innerWidth + 0.5 || r.bottom > innerHeight + 0.5) out.push(['dialog off screen', Math.round(r.right), Math.round(r.bottom)]); for (const el of d.querySelectorAll('button')) { const e = el.getBoundingClientRect(); if (e.width && (e.right > r.right + 0.5 || el.scrollWidth > el.clientWidth + 1)) out.push(['button', el.id || el.textContent, Math.round(e.right), Math.round(r.right)]); } }
  if (document.documentElement.scrollWidth > innerWidth) out.push(['page scrolls sideways', document.documentElement.scrollWidth]);
  for (const strip of document.querySelectorAll('.first-run:not([hidden])')) { const r = strip.getBoundingClientRect(); for (const el of strip.querySelectorAll('button, p')) { const e = el.getBoundingClientRect(); if (e.right > r.right + 0.5 || el.scrollWidth > el.clientWidth + 1) out.push(['strip', el.id, Math.round(e.right), Math.round(r.right)]); } }
  return out; })()"""
# a planting that can be sown from one counted lot, found on the plan and named nowhere
SUBJECT = """() => { const A = LRFApp, E = A.state.engine, SL = LRFSeedLib, inv = A.inventoryNow();
  for (const p of A.state.plan.plantings) { if (p.liveTray || p.done) continue; const s = A.sowingOf(p); if (!s || s.kind !== 'sow' || s.stockUnit !== 'seeds' || !(s.estimate > 0)) continue;
    const lots = SL.lotsFor(inv, s.key).filter(l => l.unit === 'seeds' && l.life === 'usable' && l.usable === true && Number(l.quantity) >= s.estimate); if (lots.length !== 1) continue;
    const d = s.planned, day = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
    return { id: p.id, day, lot: lots[0].id, held: lots[0].quantity }; } return null; }"""
OTHERS = "(skip) => LRFApp.state.plan.plantings.filter(p => !p.liveTray && !p.done && p.id !== skip && !p.bedLayout).slice(0, 4).map(p => p.id)"
P = "(id) => { const p = LRFApp.state.plan.plantings.find(x => x.id === id); return p ? { note: p.note || '', price: p.price === undefined ? null : p.price, sown: (p.done || {}).sow || null, use: ((p.workflow || {}).seedUse || []).length } : null; }"
LOT = "(id) => (LRFApp.inventoryNow().lots.find(l => l.id === id) || {}).quantity"


with sync_playwright() as pw:
    browser = as_typed(pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']))
    def device(width, sample=False):
        ctx = browser.new_context(viewport={'width': width, 'height': 844}, accept_downloads=True)
        ctx.add_init_script(SIDE_PANEL)
        page = ctx.new_page(); page.set_default_timeout(25000)
        # the page's clock: late in the plan's year, so that the season's work can be recorded (work that has not happened yet is refused)
        page.add_init_script("(() => { const R = Date, off = new R(2027, 11, 20, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();")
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
    def wait_until(page, expr, arg=None, timeout=10000):
        try:
            page.wait_for_function(expr, arg=arg, timeout=timeout)
            return True
        except Exception:
            return False
    def ready(page):
        page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=40000)
        page.evaluate("LRFSync.timing.push = 250; LRFSync.timing.idle = 300")
        wait_until(
            page,
            "(() => { const s = LRFApp.state; return !!s.unreadable || !!s.plan.seedInventory || s.inventoryRead === 'ready' || s.inventoryRead === 'failed'; })()",
            timeout=15000,
        )
        wait_until(
            page,
            "(() => { const s = LRFApp.state; return !!s.unreadable || !(s.plan.lrfNext && s.plan.lrfNext.source === 'bundled' && s.bundled && s.bundled.thumbs) || (window.LRFThumbs && LRFThumbs.count() > 0); })()",
            timeout=15000,
        )
        settle(page)
    def settled(page, status=None, timeout=40000):
        # "in step" is asked for with nothing unsent: the plan open here is the very one this browser noted as the cloud's
        page.wait_for_function("(want) => { const c = LRFApp.syncInfo(); return !c.busy && !['checking', 'sending', 'receiving'].includes(c.status) && (!want || c.status === want) && (want !== 'in-step' || LRFApp.contentKey() === (JSON.parse(localStorage.getItem('lrf-next:sync') || '{}').key)); }", arg=status, timeout=timeout)
        settle(page)
        return page.evaluate("LRFApp.syncInfo()")
    def look(page, status='in-step'):
        """A look at the cloud, and whatever follows from it, until the page is in the state asked for."""
        page.wait_for_function("!LRFApp.syncInfo().busy", timeout=40000)
        page.evaluate("() => LRFApp.sync().run('poll')")
        return settled(page, status)
    snaps = lambda page: page.evaluate("LRFApp.snapshots().then(s => s.rows.map(r => ({ name: r.name, auto: !!r.auto, here: !!r.here, cloud: !!r.cloud })))")
    ENDS = "LRFPanels.settled().then(() => LRFPanels.looseEnds().filter(r => r.key === 'apart').map(r => [r.n, r.items(3).map(x => x.detail).join(' / ')]))"
    ASKED = "!document.getElementById('syncStrip').hidden"
    firsts = lambda page: [s for s in snaps(page) if s['here'] and not s['auto'] and s['name'].startswith('Before joining plans')]
    edit = lambda page, id, change: page.evaluate("([id, change]) => LRFApp.updatePlanting(id, change, 'A change')", [id, change])
    def differed(page, shot):
        page.evaluate("LRFBackupUI.openDiffered()")
        wait_until(page, "!!document.querySelector('#joinDlg[open]')")
        settle(page)
        page.evaluate("Promise.all(document.querySelector('#joinDlg').getAnimations({ subtree: true }).filter(a => a.effect.getComputedTiming().endTime < 5000).map(a => a.finished.catch(() => {})))")
        fits = page.evaluate(FIT)
        page.screenshot(path=os.path.join(shots, shot))
        return fits

    A = device(1280); B = device(390, sample=True)
    where = 'start'
    try:
        A.goto(url); ready(A)
        # seed on hand is the plan's own from the first change made to it, so that both devices count from the same lots
        A.evaluate("""(() => { const A = LRFApp, SL = LRFSeedLib; for (const p of A.state.plan.plantings) { if (p.liveTray || p.done) continue; const s = A.sowingOf(p);
          if (!s || s.kind !== 'sow' || s.stockUnit !== 'seeds' || !(s.estimate > 0) || SL.lotsFor(A.inventoryNow(), s.key).length) continue;
          return A.editStock('Add', (inv, ctx) => SL.addLot(inv, { key: s.key, unit: 'seeds', quantity: Math.ceil(s.estimate * 3), status: 'usable' }, ctx)); } return null; })()""")
        settle(A)
        A.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Laptop')", [SYNC, KEY]); settled(A, 'in-step')
        A.evaluate("LRFBackupUI.openSync()")
        wait_until(A, "!!document.querySelector('#syncDlg[open]')")
        check('the farm at the root address still chooses, on each device, what happens when two change the plan', A.evaluate("[!!document.getElementById('syncJoin'), LRFApp.syncInfo().itself, LRFApp.syncInfo().join]") == [True, False, False])
        A.click('#syncClose')
        A.evaluate("LRFApp.sync().disconnect()")
        A.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Laptop')", [SYNC + '/f/meadow', FARM_KEY]); settled(A, 'in-step')
        B.goto(url); ready(B)
        B.evaluate("([u, k]) => LRFApp.sync().connect(u, k, 'Phone')", [SYNC + '/f/meadow', FARM_KEY]); settled(B, 'in-step')
        B.wait_for_function("!LRFApp.isSample()", timeout=60000)
        sub = A.evaluate(SUBJECT)
        if not sub:
            raise RuntimeError('no subject')
        X1, X2, X3, X4 = A.evaluate(OTHERS, sub['id'])
        B.evaluate("LRFBackupUI.openSync()")
        wait_until(B, "!!document.querySelector('#syncDlg[open]')")
        settle(B)
        check('a farm at an address of its own has nothing to choose under Devices and sync', B.evaluate("[!!document.getElementById('syncJoin'), LRFApp.syncInfo().itself]") == [False, True] and B.evaluate(FIT) == [], B.evaluate(FIT))
        B.click('#syncClose')

        # ── 1. both change the plan, the phone with no signal ──
        where = 'no signal'
        DAY = "([id, n]) => { const p = LRFApp.state.plan.plantings.find(x => x.id === id); return LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(p.date), n)); }"
        later = A.evaluate(DAY, [X2, 7])
        was = firsts(B)
        B.context.set_offline(True)
        B.evaluate("(s) => LRFApp.recordSowing(s.id, { date: s.day })", sub)
        edit(B, X3, {'price': 3})
        waited = settled(B, 'waiting')
        edit(A, X3, {'price': 5}); edit(A, X2, {'date': later}); settled(A, 'in-step')
        B.context.set_offline(False)
        look(B); look(A)
        held = [[page.evaluate(DAY, [X2, 0]), page.evaluate(P, X3)['price'], page.evaluate(P, sub['id'])['use'], page.evaluate(LOT, sub['lot'])] for page in (A, B)]
        check('with no signal the phone waits; back in signal both devices hold its sowing once, with the seed drawn once, and the laptop\'s move', waited['status'] == 'waiting' and held[0] == held[1] and held[1][:3] == [later, 5, 1] and held[1][3] < sub['held'] and A.evaluate("LRFApp.contentKey()") == B.evaluate("LRFApp.contentKey()"), [waited['status'], held])
        check('the plan the phone had before its first join is kept by name', was == [] and len(firsts(B)) == 1 and firsts(B)[0]['cloud'], firsts(B))
        ends = B.evaluate(ENDS)
        check('what both changed is one row in Loose ends with both values, on the device whose value did not stand, and nothing asks about it', len(ends) == 1 and ends[0][0] == 1 and 'now 5, yours was 3' in ends[0][1] and A.evaluate(ENDS) == [] and not B.evaluate(ASKED), [ends, A.evaluate(ENDS)])
        B.reload(); ready(B); settled(B, 'in-step')
        check('and it is still there after the page is opened again', B.evaluate(ENDS) == ends, B.evaluate(ENDS))
        fits = differed(B, 'differed.png')
        check('its window fits a phone', fits == [], fits)
        B.click('[data-hook="join-use"]'); settle(B)
        mine = [B.evaluate(P, X3)['price'], B.evaluate(ENDS), B.inner_text('[data-hook="join-row"]')]
        B.click('#joinClose'); settle(B)
        B.evaluate("LRFApp.undo()"); settle(B)
        check('"Use mine" puts the phone\'s value back and settles the row; its Undo opens the row again', mine[0] == 3 and mine[1] == [] and 'Yours is back' in mine[2] and B.evaluate(P, X3)['price'] == 5 and B.evaluate(ENDS) == ends, [mine, B.evaluate(ENDS)])
        # a second join before the first row is settled: both rows wait
        B.context.set_offline(True)
        edit(B, X1, {'price': 11}); settled(B, 'waiting')
        edit(A, X1, {'price': 12}); settled(A, 'in-step')
        B.context.set_offline(False)
        look(B)
        two = B.evaluate(ENDS)
        check('a second taking-in leaves the first one\'s row waiting beside its own', len(two) == 1 and two[0][0] == 2 and 'yours was 11' in two[0][1] and 'yours was 3' in two[0][1] and len(firsts(B)) == 1, two)
        look(A)
        edit(A, X3, {'price': 6}); edit(A, X1, {'price': 13}); settled(A, 'in-step')
        look(B)
        check('changed again since, neither value is the question any more: the rows are gone', B.evaluate(P, X3)['price'] == 6 and B.evaluate(ENDS) == [], B.evaluate(ENDS))

        # ── 2. two plans that can't be joined ──
        where = 'set aside'
        A.evaluate("LRFApp.snapshot('Checked by hand')"); settle(A)
        edit(A, X2, {'note': 'a mistake'}); settled(A, 'in-step'); look(B)
        B.context.set_offline(True)
        edit(B, X4, {'note': 'only on the phone'}); settled(B, 'waiting')
        A.evaluate("LRFApp.snapshots().then(s => LRFApp.restoreSnapshot(s.rows.find(r => r.name === 'Checked by hand'), { asked: true }))")
        settled(A, 'in-step')
        B.context.set_offline(False)
        look(B)
        aside = [s for s in snaps(B) if 'not joined' in s['name']]
        text = B.evaluate("(name) => LRFSnaps.list().then(l => LRFSnaps.text(l.find(s => s.name === name).id)).then(t => t.includes('only on the phone'))", aside[0]['name']) if aside else None
        check('a whole plan loaded on the laptop is open on the phone with nobody asked, and the phone\'s own is an earlier version with its change in it', B.evaluate(P, X4)['note'] == '' and A.evaluate("LRFApp.contentKey()") == B.evaluate("LRFApp.contentKey()") and len(aside) == 1 and aside[0]['name'].startswith('Phone, not joined') and not aside[0]['auto'] and text is True, [B.evaluate(P, X4), aside, text])
        ends = B.evaluate(ENDS)
        check('and Loose ends says so', len(ends) == 1 and ends[0][0] == 1 and 'earlier version' in ends[0][1] and not B.evaluate(ASKED), ends)
        fits = differed(B, 'aside.png')
        check('that window fits a phone too', fits == [], fits)
        B.click('#joinDone'); settle(B)
        gone = B.evaluate(ENDS)
        B.reload(); ready(B); settled(B, 'in-step')
        check('Done takes it off the list for good, and leaves the version, here and in the cloud', gone == [] and B.evaluate(ENDS) == [] and [s['cloud'] for s in snaps(B) if 'not joined' in s['name']] == [True], [gone, snaps(B)[:3]])
        # ── 3. a version gone back to with no signal, and the page closed before it is back ──
        where = 'a version, and the page opened again'
        B.evaluate("LRFApp.snapshot('Before the laptop went on')"); settle(B)
        edit(A, X2, {'note': 'work since'}); A.evaluate("LRFApp.commit('Another planting', [{ before: null, after: { ...LRFApp.state.plan.plantings[0], id: 'made-since', done: undefined, workflow: undefined } }], { unchecked: true })"); settled(A, 'in-step'); look(B)
        there = "LRFApp.state.plan.plantings.some(p => p.id === 'made-since')"
        had = B.evaluate(there)
        B.route(SYNC + '/**', lambda r: r.abort())
        B.evaluate("LRFApp.snapshots().then(s => LRFApp.restoreSnapshot(s.rows.find(r => r.name === 'Before the laptop went on'), { asked: true }))")
        settled(B, 'waiting')
        gone = not B.evaluate(there)
        B.reload(); ready(B); settled(B, 'waiting')
        edit(A, X1, {'price': 21}); settled(A, 'in-step')
        B.unroute(SYNC + '/**')
        look(B); look(A)
        check('nothing of the farm is taken out by a version opened with no signal, though the page was closed since: the farm\'s plan stands, and the version\'s is kept', had and gone and A.evaluate(there) and B.evaluate(there) and B.evaluate(P, X2)['note'] == 'work since' and len([s for s in snaps(B) if 'not joined' in s['name'] and s['here']]) == 2 and len(B.evaluate(ENDS)) == 1, [had, gone, A.evaluate(there), B.evaluate(there), snaps(B)[:4], B.evaluate(ENDS)])
        # ── 4. the farm photo changed on both, and the one already here added again ──
        where = 'a farm photo on both'
        ADD = """async color => { const c = document.createElement('canvas'), m = LRFApp.state.plan.map || {}; c.width = Math.round((m.imgW || 800) / 4); c.height = Math.round((m.imgH || 600) / 4);
            const g = c.getContext('2d'); g.fillStyle = color; g.fillRect(0, 0, c.width, c.height); const b = await new Promise(done => c.toBlob(done, 'image/png'));
            await LRFApp.addPhotos([new File([b], 'farm.png', { type: 'image/png' })]); return LRFApp.state.plan.lrfNext.mapImage.sha256; }"""
        SHOWN = "LRFApp.state.plan.lrfNext.mapImage.sha256"
        A.evaluate(ADD, '#7a9e6b'); look(A); look(B)
        green = A.evaluate(ADD, '#4f7d5a'); look(A)
        tan = B.evaluate(ADD, '#b59a6a'); said = look(B)['photoNote']; look(A)
        kept = [A.evaluate(SHOWN) == green, B.evaluate(SHOWN) == tan]
        B.evaluate(ADD, '#b59a6a'); after = look(B)['photoNote']; look(A)
        check('a farm photo changed on both stays as each has it and the page says so, and the one already here added again goes to the other', kept == [True, True] and 'two devices' in said and after == '' and A.evaluate(SHOWN) == tan, [kept, said, after, A.evaluate(SHOWN) == tan])
        check('no error on either page', A.errors == [] and B.errors == [], [A.errors[:3], B.errors[:3]])
    except Exception as e:
        check('the check ran to its end', False, [repr(e)[:300], where])
    finally:
        try:
            browser.close()
        except Exception:
            pass
        service.terminate()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
