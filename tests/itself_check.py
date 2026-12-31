"""A farm that saves itself, in two real browsers against the sync service's own code served on this computer: a laptop and a phone sign in at
a farm's own address, turn nothing on, and are never asked which plan to keep.

usage: python3 -I itself_check.py <app-dir> <shots-dir> <repo-dir>

  - with no signal the phone waits; back in signal both devices hold what each did, once, with the seed drawn once;
  - the plan a device had before its first join is kept by name;
  - what both changed waits in Loose ends with both values, over a reload, until it is settled, changed again or taken off the list;
  - a whole plan loaded with no signal is still known for one after the page is closed and opened: what it lacks is not taken out of the farm;
  - going back to a version is one step: the other device follows and keeps what it did meanwhile, and Undo and Redo leave that as it is;
  - a farm photo changed on both stays as each has it until one is added again, be it the same;
  - a plan the browser's small store has no room for is there after a reload and reaches the other device; with no room in the database either, a
    change still reaches the account, and what opens after a reload is the account's plan;
  - no signal, a service that has failed for a day, a sign-in that has ended and a full browser each say one line, and all else says nothing;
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
results, failed, details = [], [], []
KEY, FARM_KEY = 'two words twice two words twice', 'a farm of its own, a farm of its own'
KEYS = [KEY, FARM_KEY]   # and each helper's, once made: what opens anything is never printed

def check(name, ok, detail=None):
    seen = '' if ok or detail is None else json.dumps(detail, default=str)
    for key in KEYS:
        seen = seen.replace(key, '(key)')
    results.append(('ok   ' if ok else 'FAIL ') + name + (' ' + seen[:900] if seen else ''))
    if not ok:
        failed.append(name)
        details.append({'name': name, 'saw': seen[:900]})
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
WHOLE = """(name) => LRFSnaps.list().then(l => LRFSnaps.text(l.find(s => s.name === name).id)).then(t => LRFApp.importBackup(new File([t], 'whole.json', { type: 'application/json' }), { asked: true, exact: true, quiet: true }))"""   # a whole plan loaded, as from a backup file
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
        A.evaluate(WHOLE, 'Checked by hand')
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
        # ── 3. a whole plan loaded with no signal, and the page closed before it is back ──
        where = 'a whole plan, and the page opened again'
        B.evaluate("LRFApp.snapshot('Before the laptop went on')"); settle(B)
        edit(A, X2, {'note': 'work since'}); A.evaluate("LRFApp.commit('Another planting', [{ before: null, after: { ...LRFApp.state.plan.plantings[0], id: 'made-since', done: undefined, workflow: undefined } }], { unchecked: true })"); settled(A, 'in-step'); look(B)
        there = "LRFApp.state.plan.plantings.some(p => p.id === 'made-since')"
        had = B.evaluate(there)
        B.route(SYNC + '/**', lambda r: r.abort())
        B.evaluate(WHOLE, 'Before the laptop went on')
        settled(B, 'waiting')
        gone = not B.evaluate(there)
        B.reload(); ready(B); settled(B, 'waiting')
        edit(A, X1, {'price': 21}); settled(A, 'in-step')
        B.unroute(SYNC + '/**')
        look(B); look(A)
        check('nothing of the farm is taken out by a whole plan loaded with no signal, though the page was closed since: the farm\'s plan stands, and the one loaded is kept', had and gone and A.evaluate(there) and B.evaluate(there) and B.evaluate(P, X2)['note'] == 'work since' and len([s for s in snaps(B) if 'not joined' in s['name'] and s['here']]) == 2 and len(B.evaluate(ENDS)) == 1, [had, gone, A.evaluate(there), B.evaluate(there), snaps(B)[:4], B.evaluate(ENDS)])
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
        # ── 4c. #745: one harvest recorded alike on both before either saw the other: one counts, and Loose ends asks on both, once ──
        where = 'a harvest recorded on two devices'
        TWICE = """(() => { const A = LRFApp; for (const p of A.state.plan.plantings) { if (p.liveTray) continue; const x = A.harvestProducts(p)[0]; if (x) return { id: p.id, thing: x.thing, unit: x.unit }; } return null; })()"""
        ONCE = "([s, date]) => LRFApp.recordHarvest({ id: LRFApp.uid(), plantingId: s.id, date, thing: s.thing, unit: s.unit, marketable: 5, culls: 0 })"
        GOT = "(s) => LRFApp.harvestEntries().filter(x => x.plantingId === s.id).map(x => x.marketable)"
        QUESTION = "() => (LRFPanels.looseEnds(false).find(r => r.key === 'picked') || { n: 0 }).n"
        s = A.evaluate(TWICE)
        def twice(date):
            B.context.set_offline(True)
            B.evaluate(ONCE, [s, date]); settled(B, 'waiting')
            A.evaluate(ONCE, [s, date]); settled(A, 'in-step')
            B.context.set_offline(False)
            look(B); look(A)
            return [A.evaluate(GOT, s), B.evaluate(GOT, s), A.evaluate(QUESTION), B.evaluate(QUESTION)]
        def asks(page, name):
            page.evaluate("LRFPanels.openLoose()")
            wait_until(page, "!!document.querySelector('#looseList [data-loose=\"picked\"]')")
            page.evaluate("Promise.all(document.querySelector('dialog[open]').getAnimations({ subtree: true }).filter(a => a.effect.getComputedTiming().endTime < 5000).map(a => a.finished.catch(() => {})))")
            settle(page)
            page.screenshot(path=os.path.join(shots, name))
            return page.evaluate("(() => { const k = [...document.querySelectorAll('#looseList button[data-loose=\"picked\"]')]; return { words: k[0].closest('.np-end').querySelector('.np-end-words').innerText, keys: k.map(x => x.textContent) }; })()")
        first = twice('2027-09-01'); card = asks(B, 'harvest-twice.png')
        check('a harvest recorded alike on two devices counts once on both, and each asks about it once, with both answers in amounts', first == [[5], [5], 1, 1] and len(card['keys']) == 2 and '5' in card['keys'][0] and '10' in card['keys'][1], [first, card])
        B.reload(); ready(B)
        check('the question is still there after the page is opened again', B.evaluate(QUESTION) == 1 and B.evaluate(GOT, s) == [5], B.evaluate(GOT, s))
        asks(B, 'harvest-twice-again.png'); B.locator('#looseList button[data-loose="picked"]').nth(1).click(); wait_until(B, "!!document.querySelector('[data-hook=\"loose-given\"]')"); B.screenshot(path=os.path.join(shots, 'harvest-twice-both.png'))
        both = B.evaluate(GOT, s); B.locator('[data-hook="loose-given"] button', has_text='Undo').click(); settle(B); back = [B.evaluate(GOT, s), B.evaluate(QUESTION)]
        B.evaluate("document.querySelectorAll('dialog[open]').forEach(d => d.close())")   # an open dialog holds off taking in what the other device saved
        B.evaluate("LRFApp.answerTwice(LRFApp.askedTwice()[0].id, 'both')"); settled(B, 'in-step'); look(A)
        check('kept both, the two count on both devices and nothing is asked any more; Undo asks again', both == [5, 5] and back == [[5], 1] and A.evaluate(GOT, s) == [5, 5] and A.evaluate(QUESTION) == B.evaluate(QUESTION) == 0, [both, back, A.evaluate(GOT, s)])
        twice('2027-09-02'); A.evaluate("LRFApp.answerTwice(LRFApp.askedTwice()[0].id, 'one')"); settled(A, 'in-step'); look(B); look(A)
        check('kept one, one counts on both devices and nothing is asked any more', A.evaluate(GOT, s) == B.evaluate(GOT, s) == [5, 5, 5] and A.evaluate(QUESTION) == B.evaluate(QUESTION) == 0, [A.evaluate(GOT, s), B.evaluate(GOT, s)])
        twice('2027-09-03'); B.evaluate("LRFApp.undo()"); settled(B, 'in-step'); look(A)
        check('the record a device made is undone there: one stands, and nothing is asked', A.evaluate(GOT, s) == B.evaluate(GOT, s) == [5, 5, 5, 5] and A.evaluate(QUESTION) == B.evaluate(QUESTION) == 0, [A.evaluate(GOT, s), B.evaluate(GOT, s)])
        twice('2027-09-04'); A.evaluate("LRFApp.undo()"); settled(A, 'in-step'); look(B)
        check('and undone on the device whose record counted, the other device\'s counts in its place', A.evaluate(GOT, s) == B.evaluate(GOT, s) == [5, 5, 5, 5, 5] and A.evaluate(QUESTION) == B.evaluate(QUESTION) == 0, [A.evaluate(GOT, s), B.evaluate(GOT, s)])
        A.evaluate("LRFApp.redo()"); again = [A.evaluate(GOT, s), A.evaluate(QUESTION)]; A.evaluate("LRFApp.undo()"); settled(A, 'in-step'); look(B)
        check('Redo puts it back in that place, with the question, and not beside it', again == [[5, 5, 5, 5, 5], 1] and A.evaluate(GOT, s) == B.evaluate(GOT, s) == [5, 5, 5, 5, 5], [again, A.evaluate(GOT, s)])
        A.evaluate("LRFApp.takeBackHarvest(...LRFApp.harvestEntries().map(x => x.id))"); settled(A, 'in-step'); look(B)
        check('all of them taken back, none comes back', A.evaluate(GOT, s) == B.evaluate(GOT, s) == [], [A.evaluate(GOT, s), B.evaluate(GOT, s)])
        twice('2027-09-05'); IDS = "() => [LRFApp.harvestEntries().map(x => x.id), LRFApp.askedTwice().map(x => x.id)]"; before = A.evaluate(IDS)
        A.evaluate("LRFApp.takeBackHarvest(LRFApp.harvestEntries()[0].id)"); less = A.evaluate(IDS); A.evaluate("LRFApp.undo()"); undone = A.evaluate(IDS); A.evaluate("LRFApp.redo()"); redone = A.evaluate(IDS); A.evaluate("LRFApp.undo()"); settled(A, 'in-step'); look(B)
        check('the only harvest taken back: the other record counts; Undo brings it back with its question, Redo takes it back again', len(before[0]) == len(before[1]) == 1 and less == redone == [before[1], []] and undone == before and B.evaluate(IDS) == before, [before, less, undone, redone, B.evaluate(IDS)])
        A.evaluate("LRFApp.answerTwice(LRFApp.askedTwice()[0].id, 'one')"); A.evaluate("LRFApp.takeBackHarvest(LRFApp.harvestEntries()[0].id)"); settled(A, 'in-step'); look(B)
        check('one harvest by the grower\'s word, taken back, is gone on both devices', A.evaluate(IDS) == B.evaluate(IDS) == [[], []], [A.evaluate(IDS), B.evaluate(IDS)])
        # ── 5. going back to a version: one step, that the other device follows, with what it did meanwhile kept ──
        where = 'going back'
        BACK = "(name) => LRFApp.snapshots().then(s => LRFApp.restoreSnapshot(s.rows.find(r => r.name === name), { asked: true }))"
        PICKED = """(() => { const A = LRFApp; for (const p of A.state.plan.plantings) { if (p.liveTray) continue; const items = A.harvestProducts(p).filter(x => !LRFForecast.counted(x.unit)); if (items.length) return { id: p.id, thing: items[0].thing, unit: items[0].unit }; } return null; })()"""
        PICK = "([s, marketable]) => LRFApp.recordHarvest({ id: LRFApp.uid(), plantingId: s.id, date: '2027-09-07', thing: s.thing, unit: s.unit, marketable, culls: 0 })"
        PICKS = "(s) => LRFApp.harvestEntries().filter(x => x.plantingId === s.id).map(x => x.marketable)"
        sow = A.evaluate(SUBJECT)
        pick = A.evaluate(PICKED)
        used = [sow and sow['id'], pick and pick['id']]
        moved, out = [x for x in A.evaluate("(skip) => LRFApp.state.plan.plantings.filter(p => !p.liveTray && !p.done && !skip.includes(p.id) && !p.bedLayout).slice(0, 8).map(p => p.id)", used)][-2:]
        def stands(page):
            return [page.evaluate(DAY, [moved, 0]), page.evaluate(P, sow['id'])['sown'], page.evaluate(LOT, sow['lot']), page.evaluate(P, out) is not None]
        alike = lambda: A.evaluate("LRFApp.contentKey()") == B.evaluate("LRFApp.contentKey()")
        A.evaluate("LRFApp.snapshot('At nine')"); settle(A)
        nine, kept_aside, rows = stands(A), len([s for s in snaps(B) if 'not joined' in s['name']]), B.evaluate(ENDS)
        A.evaluate("(s) => LRFApp.recordSowing(s.id, { date: s.day })", sow); edit(A, moved, {'date': A.evaluate(DAY, [moved, 14])}); A.evaluate("(id) => LRFApp.removePlantings([id])", out)
        settled(A, 'in-step'); look(B)
        ten = stands(A)
        B.context.set_offline(True)
        B.evaluate(PICK, [pick, 12.5]); settled(B, 'waiting')
        A.evaluate(BACK, 'At nine'); settled(A, 'in-step')
        B.context.set_offline(False)
        look(B); look(A)
        check('going back on the laptop: every date, sowing, seed count and planting is as it was then on both devices, and what the phone recorded with no signal stays',
              ten != nine and ten[2] < nine[2] and stands(A) == nine and stands(B) == nine and A.evaluate(PICKS, pick) == B.evaluate(PICKS, pick) == [12.5] and alike(), [nine, ten, stands(A), stands(B), A.evaluate(PICKS, pick), B.evaluate(PICKS, pick)])
        check('nobody was asked, nothing was set aside for it, and the plan from before it is kept in the account too', not B.evaluate(ASKED) and not A.evaluate(ASKED) and len([s for s in snaps(B) if 'not joined' in s['name']]) == kept_aside and B.evaluate(ENDS) == rows
              and [s['cloud'] for s in snaps(A) if s['name'].startswith('Before going back to “At nine”')] == [True], [snaps(A)[:4], B.evaluate(ENDS), rows])
        A.evaluate("LRFApp.undo()"); settled(A, 'in-step'); look(B)
        undone = [stands(A) == ten, stands(B) == ten, A.evaluate(PICKS, pick), alike()]
        A.evaluate("LRFApp.redo()"); settled(A, 'in-step'); look(B)
        redone = [stands(A) == nine, stands(B) == nine, B.evaluate(PICKS, pick), alike()]
        check('Undo puts all of it back on both devices, Redo goes back again, and the phone\'s record stays through both', undone == redone == [True, True, [12.5], True], [undone, redone, stands(A), stands(B)])
        # gone back to on the phone with no signal, and the page closed, while the laptop goes on
        A.evaluate("LRFApp.undo()"); settled(A, 'in-step'); look(B)
        B.evaluate("LRFApp.snapshots()"); B.route(SYNC + '/**', lambda r: r.abort())
        B.evaluate("LRFApp.snapshot('At ten')"); edit(B, moved, {'note': 'after ten'}); B.evaluate(BACK, 'At ten'); settled(B, 'waiting') if B.evaluate("LRFApp.contentKey() !== JSON.parse(localStorage.getItem('lrf-next:sync')).key") else None
        gone = B.evaluate(P, moved)['note'] == ''
        B.reload(); ready(B)
        edit(A, X1, {'price': 31}); settled(A, 'in-step')
        B.unroute(SYNC + '/**')
        look(B); look(A)
        check('gone back to with no signal and the page closed since, it is still a change like any other', gone and alike() and B.evaluate(P, X1)['price'] == 31 and B.evaluate(P, moved)['note'] == '' and stands(B) == ten and len([s for s in snaps(B) if 'not joined' in s['name']]) == kept_aside, [gone, stands(B), snaps(B)[:4]])
        # ── 6. what was recorded since the version, on the plan both devices already hold, and by a helper ──
        where = 'going back, and what was recorded since'
        def call(path, method='GET', body=None, token=None):
            head = {'origin': ORIGIN, 'content-type': 'application/json', **({'authorization': 'Bearer ' + token} if token else {})}
            with urllib.request.urlopen(urllib.request.Request(SYNC + '/f/meadow' + path, method=method, data=None if body is None else json.dumps(body).encode(), headers=head), timeout=20) as r:
                return json.loads(r.read() or b'{}')
        maya = call('/crew', 'POST', {'name': 'Maya', 'kind': 'jobs'}, call('/login', 'POST', {'key': FARM_KEY})['token'])
        KEYS.append(maya['key'])
        UPTO = "() => ((LRFApp.state.plan.lrfNext || {}).crew || {}).upTo || 0"
        def send(n, record):
            call('/crew/my/records', 'POST', {'records': [{'id': 'maya-record-%04d' % n, **record}]}, 'c1.%s.%s' % (maya['id'], maya['key']))
        def until(page, done, what):
            """Look at the cloud until that is so. A page in use takes nothing in for a moment, so it is no matter of how many looks."""
            end = time.monotonic() + 60
            while not done():
                if time.monotonic() > end:
                    raise RuntimeError('waited in vain: ' + what)
                look(page, None); settle(page, 6)
        def taken_in(page, n, status='in-step'):
            """The helper's records up to the number n are in the plan open on this device."""
            until(page, lambda: page.evaluate(UPTO) >= n, 'record %d taken in' % n)
            settled(page, status)
        def level():
            """Both devices are in step, on the same plan."""
            until(B, alike, 'the phone level with the laptop')
            for page in (A, B):
                look(page)
            until(A, alike, 'the laptop level with the phone')
        def helper(n, record):
            """One record of the helper's, sent from their phone and taken into the plan by the laptop, and on both devices."""
            send(n, record); taken_in(A, n); taken_in(B, n); level()
        helper(1, {'kind': 'job', 'day': '2027-03-01', 'data': {'text': 'Sweep the barn'}})
        A.evaluate("LRFApp.snapshot('At noon')"); settle(A)
        HELPED = "() => [((LRFApp.state.plan.lrfNext || {}).crew || {}).upTo || 0, LRFApp.state.plan.plantings.filter(p => ((p.workflow || {}).history || []).some(h => h.who === 'Maya')).length]"
        KEPT = """() => { const n = LRFApp.state.plan.lrfNext, w = n.waterFeed || {}; return { picks: (n.harvestEntries || []).map(x => x.plantingId + ' ' + x.marketable).sort(), sale: (n.sales || []).map(x => x.id), soil: Object.keys(((w.walks || {})['g|2027-09-08'] || {}).soil || {}),
            run: Object.keys(w.reports || {}).filter(id => id === 'r-noon'), task: Object.keys(w.tasks || {}).filter(id => id === 't-noon'), spray: Object.keys((w.pests || {}).log || {}) }; }"""
        # a planting made since with a harvest on it, a reading and a job of a walk, a spray, a watering of a zone made since, and a sale; all of it on both devices before anything is gone back to
        A.evaluate("([s]) => LRFApp.commit('A planting since', [{ before: null, after: { ...LRFApp.state.plan.plantings.find(p => p.id === s.id), id: 'made-noon' } }], { unchecked: true })", [pick])
        A.evaluate(PICK, [pick, 3.5]); A.evaluate(PICK, [{**pick, 'id': 'made-noon'}, 7.25])
        A.evaluate("""() => { const n = LRFApp.state.plan.lrfNext, w = n.waterFeed || {}, at = '2027-09-08T13:00:00.000Z', bed = LRFApp.state.plan.beds[0].id;
          LRFApp.commit('The day', [{ kind: 'own', key: 'waterFeed', before: n.waterFeed, after: { ...w, zones: { ...w.zones, 'z-noon': { id: 'z-noon', name: 'North', beds: [bed] } },
            reports: { ...w.reports, 'r-noon': { id: 'r-noon', job: 'j-noon', kind: 'run', zoneId: 'z-noon', status: 'Ran', elapsed: 20, at, entered: at } },
            walks: { ...w.walks, 'g|2027-09-08': { gardenId: 'g', date: '2027-09-08', soil: { [bed]: { bedId: bed, vwc: 31, at } } } }, tasks: { ...w.tasks, 't-noon': { id: 't-noon', text: 'Mend the door', at } },
            pests: { ...w.pests, log: { ...(w.pests || {}).log, 's-noon': { id: 's-noon', kind: 'spray', at, date: '2027-09-08', beds: [bed] } } } } },
            { kind: 'own', key: 'sales', before: n.sales, after: [...(n.sales || []), { id: 'sale-noon', invoiceId: 'i', syncToken: '1', date: '2027-09-08', name: 'Beets', quantity: 3, amount: 12 }] }], { unchecked: true }); }""")
        edit(A, moved, {'note': 'after noon'}); settled(A, 'in-step')
        # a helper's sowing, taken in by the laptop
        theirs = A.evaluate(SUBJECT)
        helper(2, {'kind': 'done', 'day': theirs['day'], 'job': 'sow|' + theirs['id'], 'data': {'name': 'Sow', 'items': [{'id': theirs['id'], 'kind': 'sow'}]}})
        helped, noon, before = A.evaluate(HELPED), A.evaluate(KEPT), A.evaluate("LRFApp.contentKey()")
        held = noon == B.evaluate(KEPT) and len(noon['picks']) == 3 and all(noon.values()) and helped[1] == 1
        A.evaluate(BACK, 'At noon'); settled(A, 'in-step'); look(B); look(A); look(B); settled(A, 'in-step')
        gone = [page.evaluate("(ids) => [ids.map(id => LRFApp.state.plan.plantings.some(p => p.id === id)), !!((LRFApp.state.plan.lrfNext.waterFeed || {}).zones || {})['z-noon']]", ['made-noon', theirs['id']]) for page in (A, B)]
        check('going back leaves every harvest, sale, reading, watering, spray and job recorded since on both devices, though the planting and the zone they were on are gone with the plan', held and [A.evaluate(KEPT), B.evaluate(KEPT)] == [noon, noon] and gone == [[[False, True], False]] * 2 and A.evaluate(P, moved)['note'] == '' and alike(),
              [held, noon, A.evaluate(KEPT), gone])
        check('a helper\'s sowing goes back with the plan and doesn\'t come by itself again', helped[0] == 2 and [A.evaluate(HELPED), B.evaluate(HELPED)] == [[helped[0], 0]] * 2 and A.evaluate(P, theirs['id'])['sown'] is None, [helped, A.evaluate(HELPED), B.evaluate(HELPED)])
        # each page is opened on what has lost its planting
        for page in (A, B):
            page.evaluate("async () => { for (const b of document.querySelectorAll('[data-view-btn]')) { LRFApp.setView(b.dataset.viewBtn); await new Promise(r => setTimeout(r, 0)); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); } LRFApp.setView('map'); }")
            settle(page)
        check('every page still opens', A.errors == [] and B.errors == [], [A.errors[:3], B.errors[:3]])
        listed = len([s for s in snaps(A) if s['name'].startswith('Before going back')])
        A.evaluate(BACK, 'At noon'); settle(A)
        check('gone back to again with nothing but such records since, the plan is already as it was', len([s for s in snaps(A) if s['name'].startswith('Before going back')]) == listed and A.evaluate(KEPT) == noon, [listed, snaps(A)[:3]])
        A.evaluate("LRFApp.undo()"); settled(A, 'in-step'); look(B)
        check('Undo gives the plan from before to the letter, the helper\'s sowing with it', A.evaluate("LRFApp.contentKey()") == before and alike() and B.evaluate(HELPED) == helped, [before, A.evaluate("LRFApp.contentKey()"), B.evaluate(HELPED)])
        A.evaluate("LRFApp.redo()"); settled(A, 'in-step')
        # the page is opened again, so there is no Undo left: more is picked, and the version from before it is gone back to
        A.reload(); ready(A); settled(A, 'in-step')
        A.evaluate(PICK, [pick, 1.25]); settled(A, 'in-step')
        A.evaluate("(name) => { window.went = LRFApp.snapshots().then(s => LRFApp.restoreSnapshot(s.rows.find(r => r.name === name))); return 0; }", 'Before going back to “At noon”')
        wait_until(A, "!!document.querySelector('dialog[open] .btn.primary')"); settle(A)
        asked, fits = A.inner_text('dialog[open]').lower(), A.evaluate(FIT)
        A.click('dialog[open] .btn.primary'); A.evaluate("window.went"); settled(A, 'in-step'); look(B); look(A)
        check('the question before going back says that harvests, sales and readings are not gone back on, and fits', all(w in asked for w in ('harvests', 'sales', 'readings')) and fits == [], [asked, fits])
        more = {**noon, 'picks': sorted(noon['picks'] + [pick['id'] + ' 1.25'])}
        check('with the page opened again since, the version from before going back brings the plan back, and what was picked in between stays', [A.evaluate(KEPT), B.evaluate(KEPT)] == [more, more] and A.evaluate(HELPED) == helped and A.evaluate(P, 'made-noon') is not None and A.evaluate(P, moved)['note'] == 'after noon' and alike(), [more, A.evaluate(KEPT), A.evaluate(HELPED)])
        # an edit can leave a field that is there and says nothing, which no file holds: it is no difference
        A.evaluate("() => { const p = LRFApp.state.plan.plantings.find(x => !x.note && !x.liveTray && !x.done); return LRFApp.commit('Nothing', [{ before: p, after: { ...p, note: undefined } }], { unchecked: true }); }")
        A.evaluate("LRFApp.snapshot('As it stands')"); settle(A)
        A.evaluate(BACK, 'As it stands'); settle(A)
        check('gone back to at once, a version is the plan as it is, and nothing is kept or changed for it', not [s for s in snaps(A) if 'As it stands' in s['name'] and s['name'] != 'As it stands'], snaps(A)[:3])
        # both devices take the helper's sowing in by themselves, the phone with its send held back, so that it joins from the plan before the sowing
        where = 'going back, and the phone that took the sowing in too'
        look(B); look(A); settled(A, 'in-step')
        sown = A.evaluate(SUBJECT)
        STOOD = "([id, lot]) => { const p = LRFApp.state.plan.plantings.find(x => x.id === id); return [p.date, (p.done || {}).sow || null, ((p.workflow || {}).history || []).length, ((p.workflow || {}).seedUse || []).length, (LRFApp.inventoryNow().lots.find(l => l.id === lot) || {}).quantity]; }"
        stood = lambda page: page.evaluate(STOOD, [sown['id'], sown['lot']])
        A.evaluate("LRFApp.snapshot('At one')"); settled(A, 'in-step'); look(B)
        one, upto = [stood(A), stood(B)], A.evaluate(UPTO)
        held_back = []
        B.route(SYNC + '/**', lambda r: (held_back.append(1), r.abort()) if r.request.method == 'PUT' else r.continue_())
        send(upto + 1, {'kind': 'done', 'day': sown['day'], 'job': 'sow|' + sown['id'], 'data': {'name': 'Sow', 'items': [{'id': sown['id'], 'kind': 'sow'}]}})
        taken_in(B, upto + 1, 'waiting'); taken_in(A, upto + 1)
        took = [stood(A), stood(B)]
        A.evaluate(BACK, 'At one'); settled(A, 'in-step')
        still = [stood(B), len(held_back) > 0]
        B.unroute(SYNC + '/**')
        look(B); look(A)
        check('a helper\'s sowing that both devices took in stays gone on both once the laptop goes back to before it, and its seed is in the packet again',
              one[0] == one[1] and took[0] == took[1] == still[0] and still[1] and took[0][1] == sown['day'] and took[0][4] < one[0][4] and [stood(A), stood(B)] == one and [A.evaluate(UPTO), B.evaluate(UPTO)] == [upto + 1] * 2 and alike() and not B.evaluate(ASKED),
              {'before': one, 'taken in': took, 'held back': still, 'laptop': stood(A), 'phone': stood(B), 'read to': [upto, A.evaluate(UPTO), B.evaluate(UPTO)], 'alike': alike()})
        A.evaluate("LRFApp.undo()"); settled(A, 'in-step'); look(B)
        undone = [stood(A), stood(B), alike()]
        A.evaluate("LRFApp.redo()"); settled(A, 'in-step'); look(B)
        check('Undo of that puts the sowing on both again, though the phone had heard it was gone, and Redo takes it off both', undone == [*took, True] and [stood(A), stood(B), alike()] == [*one, True], [undone, stood(A), stood(B), took, one])
        # and the other way about: it is the laptop's own send of the sowing that hasn't got through when it goes back, and the phone has sent it first
        where = 'going back before this device had sent what it took in'
        level()
        sown = A.evaluate(SUBJECT)
        A.evaluate("LRFApp.snapshot('At two')"); settled(A, 'in-step'); level()
        two, upto, held_back, let_go = [stood(A), stood(B)], A.evaluate(UPTO), [], []
        A.route(SYNC + '/f/meadow/plan', lambda r: held_back.append(r) if r.request.method == 'PUT' and not let_go else r.continue_())
        send(upto + 1, {'kind': 'done', 'day': sown['day'], 'job': 'sow|' + sown['id'], 'data': {'name': 'Sow', 'items': [{'id': sown['id'], 'kind': 'sow'}]}})
        end = time.monotonic() + 60
        while not held_back and time.monotonic() < end:   # its send is under way from then on, so it can't be looked at as one that has settled
            A.evaluate("() => { if (!LRFApp.syncInfo().busy) LRFApp.sync().run('poll'); }"); settle(A, 6)
        taken_in(B, upto + 1)
        took = [stood(A), stood(B), A.evaluate("LRFApp.syncInfo().status"), B.evaluate("LRFApp.syncInfo().status"), len(held_back)]
        A.evaluate(BACK, 'At two')
        left = stood(A)
        let_go.append(True)
        for r in held_back:
            r.continue_()
        settled(A, 'in-step'); level()
        A.unroute(SYNC + '/f/meadow/plan')
        check('gone back to before a sowing that the phone has sent and the laptop has only taken in: it stays gone on both, and its seed is in the packet again',
              two[0] == two[1] and took[0] == took[1] and took[2:] == ['sending', 'in-step', 1] and took[0][1] == sown['day'] and took[0][4] < two[0][4] and left == two[0] and [stood(A), stood(B)] == two and [A.evaluate(UPTO), B.evaluate(UPTO)] == [upto + 1] * 2 and not A.evaluate(ASKED) and not B.evaluate(ASKED),
              {'before': two, 'taken in': took, 'gone back': left, 'laptop': stood(A), 'phone': stood(B), 'read to': [upto, A.evaluate(UPTO), B.evaluate(UPTO)], 'alike': alike()})
        # ── 7. the hours ──
        # an hour later: the plan as it stood is kept once, before the first change of the hour
        where = 'the next hour'
        A.evaluate("(() => { const D = Date; class L extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + 3600000); } static now() { return D.now() + 3600000; } } window.Date = L; })()")
        hours = lambda: [s for s in snaps(A) if s['here'] and s['name'] == 'Start of the hour']
        had = len(hours()); edit(A, X1, {'price': 41}); settled(A, 'in-step'); edit(A, X1, {'price': 42}); settled(A, 'in-step')
        A.wait_for_timeout(300)
        text = A.evaluate("([id]) => LRFSnaps.list().then(l => LRFSnaps.text((l.find(s => s.name === 'Start of the hour') || { id: '' }).id)).then(t => t && JSON.parse(t).plantings.find(p => p.id === id).price)", [X1])
        check('on a farm that saves itself the plan is kept as it stood at the start of each hour with a change', [len(hours()) - had, text] == [1, 31], [had, len(hours()), text])
        # the page opened again later the same day: its first change keeps the hour, and the day's is the one already kept
        where = 'the same day, opened again'
        LATER = "(h) => { const D = Date; class L extends D { constructor(...a) { if (a.length) super(...a); else super(D.now() + h * 3600000); } static now() { return D.now() + h * 3600000; } } window.Date = L; }"
        HERE = "LRFSnaps.list().then(l => l.filter(s => /^(day|hour):/.test(s.why)).map(s => [s.why.split(':')[0], s.key]))"
        A.reload(); ready(A); settled(A, 'in-step'); A.evaluate(LATER, 3)
        stood, was = A.evaluate("LRFApp.contentKey()"), A.evaluate(HERE)
        edit(A, X1, {'price': 43}); settled(A, 'in-step'); edit(A, X1, {'price': 44}); settled(A, 'in-step')
        wait_until(A, "([n]) => LRFSnaps.list().then(l => l.filter(s => /^hour:/.test(s.why)).length > n)", [len([x for x in was if x[0] == 'hour'])])
        now = A.evaluate(HERE)
        check('a page opened later in the day keeps the plan as it stood at its first change too', len(now) == len(was) + 1 and [x for x in now if x not in was] == [['hour', stood]], [was, now, stood])
        A.reload(); ready(A); settled(A, 'in-step'); A.evaluate(LATER, 27)
        stood, was = A.evaluate("LRFApp.contentKey()"), A.evaluate(HERE)
        edit(A, X1, {'price': 45}); settled(A, 'in-step'); A.wait_for_timeout(300)
        now = A.evaluate(HERE)
        check('and at the first change of a day the same plan is kept once, as the start of the day', len(now) == len(was) + 1 and [x for x in now if x not in was] == [['day', stood]], [was, now, stood])
        where = 'no room for a season of versions'
        room = A.evaluate("""async () => { const S = LRFSnaps, day = n => ({ name: 'Start of day ' + n, auto: true, why: 'day:x' + n, at: new Date(Date.now() - n * 86400000).toISOString(), season: true });
          for (let n = 30; n > 0; n--) await S.add(day(n), '{"a":1}');
          const count = async () => (await S.list()).filter(s => s.auto && !s.join).length, had = await count(), put = IDBObjectStore.prototype.put; let full = true;
          IDBObjectStore.prototype.put = function (...a) { if (full) { full = false; throw new DOMException('no room', 'QuotaExceededError'); } return put.apply(this, a); };
          try { await S.add({ ...day(0), name: 'The last one' }, '{"a":2}'); } catch (_) { /* counted below */ } finally { IDBObjectStore.prototype.put = put; }
          return [had, await count(), (await S.list()).some(s => s.name === 'The last one'), S.KEEP_AUTO]; }""")
        check('a browser with no room for the season drops back to the newest 20, and the new version is kept', room[0] >= 30 and room[1] == room[3] + 1 and room[2], room)
        # signed out, the browser goes on keeping versions as any other does
        out = A.evaluate("""async () => { const S = LRFSnaps, day = (n, more) => ({ name: 'Day ' + n, auto: true, why: 'day:y' + n, at: new Date(Date.now() - n * 86400000).toISOString(), ...more });
          for (let n = 60; n > 30; n--) await S.add(day(n, { season: true }), '{"a":1}');
          for (let n = 25; n > 0; n--) await S.add({ ...day(n), why: 'day:z' + n }, '{"a":3}');
          const l = await S.list(), body = id => new Promise(done => { const r = indexedDB.open('lrf-next-snaps'); r.onsuccess = () => { const q = r.result.transaction('text').objectStore('text').get(id); q.onsuccess = () => { r.result.close(); done(typeof q.result); }; }; });
          const mine = l.filter(s => /^day:z/.test(s.why)); return [l.filter(s => /^day:y/.test(s.why)).length, mine.length <= S.KEEP_AUTO && mine.length > 0, mine.some(s => s.season), await body(mine[0].id), (l.find(s => /^day:y/.test(s.why)) || {}).season]; }""")
        check('the season\'s versions stay when the browser signs out of the farm, and those kept there are neither marked nor packed', out == [30, True, False, 'string', True], out)

        # ── 6. a plan the browser's small store has no room for ──
        where = 'a large plan'
        BAR = "(() => { const s = document.getElementById('saveState'), k = s.querySelector('.np-said-key'), r = s.getBoundingClientRect(); return { shown: !s.hidden && r.height > 0, state: s.dataset.state, text: s.textContent, key: k ? k.textContent : '', fits: r.left >= 0 && r.right <= innerWidth && s.scrollWidth <= s.clientWidth + 1 }; })()"
        stored = lambda page: page.wait_for_function("!LRFApp.pending()")
        look(A); look(B)
        calm = [A.evaluate(BAR)['shown'], B.evaluate(BAR)['shown']]
        B.route(SYNC + '/**', lambda r: r.abort())
        B.evaluate("() => { LRFApp.state.plan.settings.padding = 'x'.repeat(6000000); }")
        edit(B, X1, {'price': 51}); settled(B, 'waiting'); stored(B); settle(B)
        line = B.evaluate(BAR)
        B.screenshot(path=os.path.join(shots, 'no-signal.png'))
        check('no signal: one calm line that says the change is kept on this device, with nothing to press', line['shown'] and line['state'] == 'waiting' and line['key'] == '' and 'No signal' in line['text'] and 'kept on this device' in line['text'] and line['fits'] and calm == [False, False], [calm, line])
        B.reload(); ready(B)
        again = [B.evaluate(P, X1)['price'], B.evaluate("(LRFApp.state.plan.settings.padding || '').length"), B.evaluate("localStorage.getItem('lrf-next:plan').length < 500")]
        B.unroute(SYNC + '/**')
        look(B); look(A)
        check('a plan of over 6 million characters changed with no signal is there after a reload, and back in signal the laptop has it', again == [51, 6000000, True] and A.evaluate(P, X1)['price'] == 51 and A.evaluate("(LRFApp.state.plan.settings.padding || '').length") == 6000000 and not B.evaluate(BAR)['shown'], [again, A.evaluate(P, X1), B.evaluate(BAR)])

        where = 'no room in either store'
        NO_ROOM = "() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (['plan', 'snaps', 'text'].includes(this.name)) throw new DOMException('no room', 'QuotaExceededError'); return put.apply(this, a); }; }"
        B.evaluate(NO_ROOM)
        edit(B, X1, {'price': 52}); settled(B, 'in-step'); settle(B)
        line = B.evaluate(BAR); look(A)
        B.screenshot(path=os.path.join(shots, 'not-stored.png'))
        check('with no room in either store the change still reaches the account, and the bar has one line with one key', A.evaluate(P, X1)['price'] == 52 and line['shown'] and line['state'] == 'error' and line['key'] != '' and 'kept on this device' not in line['text'] and line['fits'], [A.evaluate(P, X1), line])
        B.route(SYNC + '/**', lambda r: r.abort())
        B.reload(); ready(B); B.evaluate(NO_ROOM)
        older = B.evaluate(P, X1)['price']
        B.unroute(SYNC + '/**')
        look(B, None)
        check('opened again, this device takes the account\'s plan over its own older one, with no room to keep that one, and nobody is asked', older == 51 and B.evaluate(P, X1)['price'] == 52 and not B.evaluate(ASKED) and not B.evaluate("!!document.querySelector('dialog[open]')") and B.evaluate(ENDS) == rows, [older, B.evaluate(P, X1), B.evaluate(ENDS)])
        B.reload(); ready(B); look(B); stored(B)
        check('with room again it is kept here as before, and the bar says nothing', B.evaluate(P, X1)['price'] == 52 and not B.evaluate(BAR)['shown'], B.evaluate(BAR))

        where = 'no room for the joined plan'
        B.route(SYNC + '/**', lambda r: r.abort())
        edit(B, X1, {'price': 60}); settled(B, 'waiting'); stored(B)
        edit(A, X3, {'note': 'too much for the phone'}); settled(A, 'in-step')
        B.evaluate("() => { const put = IDBObjectStore.prototype.put; IDBObjectStore.prototype.put = function (...a) { if (this.name === 'plan' && a[0] && /too much for the phone/.test(a[0].text || '')) throw new DOMException('no room', 'QuotaExceededError'); return put.apply(this, a); }; }")
        B.unroute(SYNC + '/**')
        look(B, 'error'); stored(B); settle(B)
        line = B.evaluate(BAR)
        B.screenshot(path=os.path.join(shots, 'not-joined.png'))
        check('another device\'s changes that this one has no room for: one line with one key, not a word of the signal', line['shown'] and line['state'] == 'error' and line['key'] != '' and 'signal' not in line['text'].lower() and line['fits'] and B.evaluate(P, X1)['price'] == 60, line)
        B.reload(); ready(B); look(B); look(A)
        check('with room again both changes are on both devices, and the bar says nothing', [[page.evaluate(P, X1)['price'], page.evaluate(P, X3)['note']] for page in (A, B)] == [[60, 'too much for the phone']] * 2 and not B.evaluate(BAR)['shown'], [B.evaluate(P, X1), B.evaluate(P, X3), B.evaluate(BAR)])

        where = 'the lines that need the grower'
        B.route(SYNC + '/**', lambda r: r.abort())
        edit(B, X1, {'price': 53}); settled(B, 'waiting')
        B.evaluate("() => { const n = JSON.parse(localStorage.getItem('lrf-next:sync')); n.failedAt = new Date(Date.now() - 25 * 3600000).toISOString(); localStorage.setItem('lrf-next:sync', JSON.stringify(n)); }")
        B.reload(); ready(B); settled(B, 'waiting'); settle(B)
        line = B.evaluate(BAR)
        B.unroute(SYNC + '/**')
        B.click('#saveState'); settled(B, 'in-step'); look(A); settle(B)
        check('a service that has not answered for a day: one line with one key, which sends what waits', line['shown'] and line['state'] == 'error' and line['key'] != '' and line['fits'] and A.evaluate(P, X1)['price'] == 53 and not B.evaluate(BAR)['shown'], [line, A.evaluate(P, X1), B.evaluate(BAR)])
        B.route(SYNC + '/**', lambda r: r.fulfill(status=401, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}, content_type='application/json', body='{"error":"Sign in"}'))
        B.evaluate("() => LRFApp.sync().run('poll')"); settled(B, 'signin'); settle(B)
        line = B.evaluate(BAR)
        B.screenshot(path=os.path.join(shots, 'signed-out.png'))
        if line['shown']:
            B.click('#saveState'); wait_until(B, "!!document.querySelector('#syncDlg[open]')")
        asks = B.evaluate("!!document.querySelector('#syncDlg[open] #syncKey')")
        B.unroute(SYNC + '/**')
        check('a sign-in that has ended: one line with one key, which opens the sign-in', line['shown'] and line['state'] == 'error' and line['key'] != '' and line['fits'] and asks, [line, asks])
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
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed, 'details': details[:12]}))
