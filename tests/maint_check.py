"""The maintenance pass (0.20) in a real browser: what a browser with no plan says and offers, and the small repairs.

usage: python3 -I maint_check.py <app-dir> <shots-dir>

The rules under test:
  - a browser that holds no plan says so across the page in every view, never calls the sample "saved", and offers the two
    ways to bring a plan in: a backup file, or the folder the plan is kept in;
  - "Open my plan folder" opens the plan a folder holds, photos and all, and carries on saving there; a folder with no plan
    in it is let go again and nothing is written to it; with a plan already open it does nothing;
  - the Successions page (0.84) opens on a run to look at for every crop it plans, also one grown nowhere yet, and never opens on
    some other crop than the one asked for;
  - a plan stored in the browser that will not open (cut short, or not a plan at all) is kept exactly as it is: nothing done
    on the page is saved over it until he brings a plan in or says to carry on, and it can be downloaded as it stands;
  - with a plan open, none of this shows.
"""
import re
import http.server, json, os, socketserver, sys, threading, functools
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import plan_store
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175

target, shots = sys.argv[1], sys.argv[2]
backup = sys.argv[3] if len(sys.argv) > 3 else None   # a plan file to load, for the one check that needs one
os.makedirs(shots, exist_ok=True)
results, failed = [], []

def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:700]))
    if not ok:
        failed.append(name)
    if os.environ.get('LIVE'):
        print(results[-1][:900], file=sys.stderr, flush=True)
    if not ok and os.environ.get('STOP_AT_FAIL'):
        print('\n'.join(results)); print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed, 'stopped': True}), flush=True); os._exit(1)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = 'http://127.0.0.1:%d/index.html' % server.server_address[1]

VIEWS = ['map', 'timeline', 'sow', 'trays', 'harvest', 'assume', 'seeds']
# every crop the Successions page plans, opened in turn: what the page says first (0.84: where the series tool's form was)
SERIES = """async () => { const A = LRFApp, eng = A.state.engine, S = LRFSuccession, SU = LRFSuccessions, D = SU.state.D, out = { crops: 0, complaints: [], wrong: [], fresh: [], grown: [] };
  for (const c of eng.crops()) {
    if (!SU.plans(eng, c)) continue;
    A.openAhead({ mode: 'succession', cropId: c.id }); out.crops++;
    if (D.cropId !== c.id || A.state.view !== 'succession') { out.wrong.push(c.name); continue; }
    const err = document.querySelector('[data-hook="succ-error"]'), gardens = S.runGardens(eng, c).filter(g => c.material !== 'bulb' || g.kind === 'containers'), planted = gardens.filter(g => g.planted);
    const selected = g => D.gardenId === g.garden.id && D.kind === g.kind;
    if (err) out.complaints.push([c.name, err.textContent]);
    if (!planted.length && gardens.length) out.fresh.push([c.name, selected(gardens[0]), !!document.querySelector('[data-hook="succ-totals"]') || !!err]);
    if (planted.length) out.grown.push([c.name, planted.some(selected)]);
  }
  A.setView('map'); A.select(null); return out; }"""
LAYOUT = "(() => { const w = document.querySelector('main.work').getBoundingClientRect(), f = document.getElementById('firstRun'), fr = f.getBoundingClientRect(), top = document.querySelector('header.np-bar').getBoundingClientRect(); return { shown: !f.hidden && fr.height > 0, under: fr.top > top.bottom - 1.5 && fr.top - top.bottom < parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--gap-plate') || 0) + 1.5, above: Math.abs(w.top - (f.hidden ? top.bottom : fr.bottom)) < 1.5, fills: Math.abs(w.bottom - innerHeight) < 1.5, sideways: document.documentElement.scrollWidth > innerWidth + 1, tall: document.documentElement.scrollHeight > innerHeight + 1, across: Math.abs(fr.left - top.left) < 1.5 && Math.abs(fr.right - top.right) < 1.5 }; })()"

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': 1480, 'height': 900})
    ctx.add_init_script(SIDE_PANEL)
    page = ctx.new_page(); page.set_default_timeout(20000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)[:300]))
    ev = page.evaluate
    def ready():
        page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000); page.wait_for_timeout(500)
    def toast():
        return ev("document.getElementById('toast').textContent")

    try:
        # ── 1. with the plan open, nothing of the no-plan state shows; a folder is filled for later ──
        page.goto(url); ready()
        full = ev("({ n: LRFApp.state.plan.plantings.length, sample: LRFApp.isSample(), strip: document.getElementById('firstRun').hidden, welcome: !!document.querySelector('.welcome'), status: document.getElementById('saveState').textContent })")
        check('with a plan open: no strip, no "load your plan" notice', full['n'] > 500 and not full['sample'] and full['strip'] and not full['welcome'], full)
        lay = ev(LAYOUT)
        check('with a plan open the page is laid out as before: the work area starts under the header and fills the window', lay['above'] and lay['fills'] and not lay['sideways'] and not lay['tall'] and not lay['shown'], lay)
        ev("window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Kept plan', { create: true })")
        refused = ev("LRFApp.openMyFolder()"); page.wait_for_timeout(200)
        check('"Open my plan folder" does nothing while a plan is open, and says why', refused is False and 'already open' in toast() and not ev("LRFFolder.info().connected"), toast())
        series_full = ev(SERIES)
        check('the Successions page opens on the crop asked for, for every crop it plans (%d)' % series_full['crops'], series_full['crops'] > 40 and not series_full['wrong'], series_full['wrong'])
        check('and never opens on a complaint', not series_full['complaints'], series_full['complaints'][:4])
        check('a crop grown nowhere yet starts with the first garden it can go in (%d crops)' % len(series_full['fresh']), len(series_full['fresh']) > 10 and all(f[1] and f[2] for f in series_full['fresh']), [f for f in series_full['fresh'] if not (f[1] and f[2])][:4])
        check('a crop already grown starts in a garden it is grown in (%d crops)' % len(series_full['grown']), len(series_full['grown']) > 10 and all(g[1] for g in series_full['grown']), [g for g in series_full['grown'] if not g[1]][:4])
        # a crop the page does not plan: said, not swapped
        swap = ev("""() => { const A = LRFApp, eng = A.state.engine, D = LRFSuccessions.state.D, out = [];
          for (const c of eng.crops().filter(c => c.micro || eng.isCoverCrop(c)).slice(0, 60)) { A.select(null); A.setView('map'); const before = D.cropId; A.openAhead({ mode: 'succession', cropId: c.id }); out.push([c.name, A.state.view === 'map', D.cropId === before, document.getElementById('toast').textContent]); }
          return out; }""")
        check('asked for a crop it does not plan (live trays, cover crops), the Successions page says so and does not open (%d crops)' % len(swap), len(swap) >= 3 and all(s[1] and s[2] and ('Live trays in the Nursery view' in s[3] or 'no harvest' in s[3]) for s in swap), [s for s in swap if not (s[1] and s[2])][:4])
        link = ev("""() => { const A = LRFApp, eng = A.state.engine, out = {};
          const first = test => A.state.plan.plantings.find(p => { const c = eng.crop(p.cropId), r = eng.calc(p); return c && !p.liveTray && r && test(c, r); });
          let cover = first(c => eng.isCoverCrop(c)); const plain = first((c, r) => LRFSuccessions.plans(eng, c) && eng.spaceKind(r.b) === 'bed');
          if (!cover) {   // the plan has none: one is planted for the look, and taken out again
            const crop = eng.crops().find(c => eng.isCoverCrop(c)), date = new Date(A.planYear(), 8, 1);
            for (const bed of A.state.plan.beds) { if (!crop || !eng.isSoilBed(bed) || A.preview({ cropId: crop.id }, { bedId: bed.id, date }).state !== 'ok') continue; const p = A.place({ cropId: crop.id }, bed.id, date); if (p) { cover = A.state.plan.plantings.find(q => q.cropId === crop.id); out.made = true; } break; }
          }
          if (cover) { A.select({ type: 'planting', id: cover.id }); out.cover = { link: !!document.getElementById('fSeriesLink'), quick: !!document.getElementById('fRepeatCount') }; }
          if (out.made) A.undo();
          A.select({ type: 'planting', id: plain.id }); out.plain = { link: !!document.getElementById('fSeriesLink'), quick: !!document.getElementById('fRepeatCount') };
          A.select(null); return out; }""")
        check('a planting in a bed offers a succession of it, and the quick “more, every so many days” is gone (0.84: one place for successions)', link['plain']['link'] and not link['plain']['quick'], link)
        check('a cover crop planting offers no succession it cannot have', 'cover' in link and not link['cover']['link'] and not link['cover']['quick'], link)
        check('(the cover crop planted for that look is out of the plan again)', ev("LRFApp.state.plan.plantings.length") == full['n'], ev("LRFApp.state.plan.plantings.length"))
        # records beside the plan that cannot be read (#222): a snapshot still keeps the plan, marked partial, and going back to it
        # leaves the records stored here where they are, never replaced by the snapshot's empty ones
        partial = ev("""async () => { const A = LRFApp, was = { attic: A.state.attic, own: A.state.plan.lrfNext };
          A.state.attic = null; A.state.plan = { ...A.state.plan, lrfNext: { ...(A.state.plan.lrfNext || {}), attic: 'session' } };
          const name = 'with the records out of reach ' + Date.now(), why = 'check:' + Date.now(), made = await A.snapshot(name, { quiet: true, why });
          const text = made ? await LRFSnaps.text(made.id) : '', marked = !!text && JSON.parse(text).lrfNextKeep.partial === true && made.key.startsWith('partial:');
          const again = await A.snapshot(name + ' again', { quiet: true, why }), once = !!again && !!made && again.id === made.id;
          // the records can be read again (held for this session only): going back to the partial snapshot keeps them
          const held = { v: 1, rest: { checkMark: { n: 1 } }, varieties: {} }; A.state.attic = held;
          const back = made ? await A.restoreSnapshot({ ...made, kind: 'snap', here: true }, { asked: true }) : false;
          const after = { source: (A.state.plan.lrfNext || {}).attic, kept: A.state.attic === held && !!A.state.attic.rest.checkMark };
          // and a whole snapshot asked for now is a new one, never answered by the partial one
          const whole = await A.snapshot('whole again ' + Date.now(), { quiet: true, why });
          A.state.attic = was.attic; A.state.plan = { ...A.state.plan, lrfNext: was.own };
          return { made: !!made, marked, once, back, source: after.source, kept: after.kept, whole: !!whole && !String(whole.key).startsWith('partial:') && whole.id !== (made && made.id) }; }""")
        check('records beside the plan that cannot be read: the snapshot still keeps the plan, marked partial', partial['made'] and partial['marked'], partial)
        check('and asked again while the records stay out of reach, that partial snapshot answers: none is repeated', partial['once'], partial)
        check('and going back to it, with the records readable again, leaves them as they were', partial['back'] and partial['source'] == 'session' and partial['kept'], partial)
        check('and a whole snapshot is never answered by the partial one', partial['whole'], partial)
        ev("(() => { LRFApp.select(null); LRFApp.setView('map'); })()"); page.wait_for_timeout(500)
        page.click('#mapHelp'); page.wait_for_timeout(300)
        how = ev("(() => { const a = document.getElementById('ovSuccession'), dd = a && a.closest('dd'), dl = dd && dd.parentElement; if (!dd) return null; const dt = dd.previousElementSibling; return { inCell: a.parentElement === dd, whole: dd.childNodes.length === 2 && a.classList.length > 0, name: dt.textContent, pairs: dl.querySelectorAll('dt').length === dl.querySelectorAll('dd').length, oneBlock: a.getBoundingClientRect().left > dt.getBoundingClientRect().right, side: !!document.querySelector('#inspectorBody .howto') }; })()")
        page.keyboard.press('Escape'); page.wait_for_timeout(200)
        check('behind the Map\'s "?", the line on successions reads as one sentence beside its name, with its button after it (L3); the side panel no longer lists what the map does', bool(how) and how['inCell'] and how['whole'] and how['pairs'] and how['oneBlock'] and how['name'] == 'Plan a succession' and not how['side'], how)
        # the plan goes into a folder, the way he keeps it; then this browser forgets everything but the folder's files
        kept = ev("""async () => { const A = LRFApp, F = LRFFolder, dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Kept plan', { create: true });
          // with a farm photo of its own, as a plan loaded from a backup has
          const canvas = Object.assign(document.createElement('canvas'), { width: 320, height: 200 }), g = canvas.getContext('2d'); g.fillStyle = '#4a7'; g.fillRect(0, 0, 320, 200); g.fillStyle = '#fff'; g.fillRect(40, 40, 60, 30);
          const png = await new Promise(res => canvas.toBlob(res, 'image/png')); await A.addPhotos([new File([png], 'farm.png', { type: 'image/png' })]);
          await F.restore(dir); const done = await A.saveToFolder(); const names = []; for await (const [n] of dir.entries()) names.push(n);
          const file = await (await dir.getFileHandle(F.PLAN)).getFile();
          await F.forget(); return { saved: !!done.saved, names: names.sort(), modified: file.lastModified, size: file.size, n: A.state.plan.plantings.length, map: png.size, photo: names.some(n => /[.](png|jpe?g|webp)$/i.test(n)) }; }""")
        check('(setting up) the plan is kept in a folder, with its farm photo', kept['saved'] and kept['size'] > 10000 and kept['photo'], kept)
        # and with the records beside the plan out of reach, the folder's plan file is left as it was, and the trouble is said (#222)
        unread = ev("""async () => { const A = LRFApp, F = LRFFolder, dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Kept plan');
          const text = async () => (await (await dir.getFileHandle(F.PLAN)).getFile()).text(), was = { attic: A.state.attic, own: A.state.plan.lrfNext }, before = await text();
          await F.restore(dir); A.state.attic = null; A.state.plan = { ...A.state.plan, lrfNext: { ...(A.state.plan.lrfNext || {}), attic: 'session' } };
          const done = await A.saveToFolder({ force: true }), after = await text();
          A.state.attic = was.attic; A.state.plan = { ...A.state.plan, lrfNext: was.own }; await F.forget();
          return { saved: !!done.saved, error: done.error || '', same: before === after }; }""")
        check('records beside the plan that cannot be read: the folder file is left as it was, and the folder says why', not unread['saved'] and 'could not be read' in unread['error'] and unread['same'], unread)
        ev("""async () => { localStorage.clear(); const names = (await indexedDB.databases()).map(d => d.name); await Promise.all(names.map(n => new Promise(res => { const r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = () => res(); }))); }""")

        # ── 2. a browser that holds no plan ──
        page.route('**/data/**', lambda r: r.abort())
        page.goto('about:blank'); page.goto(url); ready()
        first = ev("({ sample: LRFApp.isSample(), n: LRFApp.state.plan.plantings.length, text: document.getElementById('firstRun').textContent.replace(/\\s+/g, ' ').trim(), status: document.getElementById('saveState').textContent, load: !!document.getElementById('firstLoad').offsetParent, folder: !!document.getElementById('firstFolder').offsetParent, welcome: (document.querySelector('.welcome') || {}).textContent, welcomeFolder: !!document.getElementById('welcomeFolder') })")
        check('a browser with nothing stored opens on the sample', first['sample'] and first['n'] < 50, first)
        check('and says so across the page: no plan of yours is in this browser, and a plan does not follow you between browsers', 'No plan of yours is in this browser' in first['text'] and 'does not follow you' in first['text'] and 'still there' in first['text'], first['text'])
        check('with both ways to bring one in: a backup file, the plan folder', first['load'] and first['folder'], first)
        check('the notice in the details panel says the same, says which files load and names no other planner', 'No plan in this browser' in (first['welcome'] or '') and '.zip or .json' in first['welcome'] and not re.search(r'\bv\d', first['welcome']) and first['welcomeFolder'], first['welcome'])
        check('the indicator reads "Sample plan"', first['status'] == 'Sample plan', first['status'])
        seen = {}
        for view in VIEWS:
            ev("LRFApp.setView('%s')" % view); page.wait_for_timeout(350); seen[view] = ev(LAYOUT)
        bad = {v: s for v, s in seen.items() if not (s['shown'] and s['under'] and s['above'] and s['fills'] and s['across'] and not s['sideways'] and not s['tall'])}
        check('the strip shows in every view, under the header, and the view below it still fills the window', not bad, bad)
        ev("LRFApp.setView('map')"); page.wait_for_timeout(300)
        page.screenshot(path=os.path.join(shots, 'maint-no-plan.png'))
        for width, height in [(3440, 1300), (1024, 700), (390, 800)]:
            page.set_viewport_size({'width': width, 'height': height}); page.wait_for_timeout(350)
            at = ev("(() => { const f = document.getElementById('firstRun').getBoundingClientRect(), b = document.getElementById('firstLoad').getBoundingClientRect(); return { top: f.top, bottom: f.bottom, button: b.left >= 0 && b.right <= innerWidth + 0.5 && b.bottom <= innerHeight, width: f.width }; })()")
            check('at %d wide the strip and its first button are on the first screen' % width, at['bottom'] > at['top'] and at['bottom'] < height * 0.5 and at['button'], at)
            if width == 3440: page.screenshot(path=os.path.join(shots, 'maint-no-plan-wide.png'))
        page.set_viewport_size({'width': 1480, 'height': 900}); page.wait_for_timeout(300)
        # a change to the sample is kept, and still not called a saved plan
        changed = ev("""async () => { const A = LRFApp, eng = A.state.engine, S = LRFSuccession, c = eng.crops().find(c => !c.micro && !eng.isCoverCrop(c) && +c.dtm > 0);
          A.commit('a try', [{ kind: 'own', key: 'waiting', before: (A.state.plan.lrfNext || {}).waiting || null, after: [{ id: 'a-try', cropId: c.id, date: A.planYear() + '-06-01', wait: { s: 'a-try', k: 1, of: 1, every: 14 } }] }]);
          await new Promise(res => setTimeout(res, 1500)); return { w: A.waiting().length, sample: A.isSample(), status: document.getElementById('saveState').textContent, state: document.getElementById('saveState').dataset.state, strip: !document.getElementById('firstRun').hidden }; }""")
        check('after a change to the sample the indicator still reads "Sample plan", not "Saved"', changed['w'] == 1 and changed['sample'] and changed['status'] == 'Sample plan' and changed['state'] == 'sample' and changed['strip'], changed)
        ev("LRFApp.undo()")
        series_sample = ev(SERIES)
        check('on the sample too the Successions page never opens on a complaint (%d crops)' % series_sample['crops'], series_sample['crops'] > 30 and not series_sample['complaints'] and not series_sample['wrong'], [series_sample['complaints'][:3], series_sample['wrong'][:3]])

        # ── 3. "Open my plan folder" ──
        # a folder with no plan in it
        ev("window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Holiday photos', { create: true })")
        page.click('#firstFolder'); page.wait_for_timeout(700)
        empty = ev("""async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Holiday photos'); const names = []; for await (const [n] of dir.entries()) names.push(n); return { names, info: LRFFolder.info(), sample: LRFApp.isSample(), toast: document.getElementById('toast').textContent }; }""")
        check('a folder with no plan in it: said so, nothing written there, and the folder is let go', empty['names'] == [] and not empty['info']['connected'] and empty['sample'] and 'holds no plan' in empty['toast'], empty)
        page.reload(); ready()
        after = ev("({ info: LRFFolder.info(), sample: LRFApp.isSample() })")
        check('and it is not remembered after a reload', not after['info']['connected'] and not after['info']['needsPermission'] and after['sample'], after)
        # a folder whose plan file cannot be read
        ev("""async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Broken', { create: true }), h = await dir.getFileHandle(LRFFolder.PLAN, { create: true }), w = await h.createWritable(); await w.write('{ not a plan'); await w.close();
          window.showDirectoryPicker = async () => dir; }""")
        page.click('#firstFolder'); page.wait_for_timeout(700)
        broken = ev("""async () => { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Broken'); const text = await (await (await dir.getFileHandle(LRFFolder.PLAN)).getFile()).text(); return { text, info: LRFFolder.info(), sample: LRFApp.isSample(), toast: document.getElementById('toast').textContent }; }""")
        check('a folder whose plan file cannot be read: said so, the file left as it is, the sample still open', broken['text'] == '{ not a plan' and not broken['info']['connected'] and broken['sample'] and 'cannot be read' in broken['toast'], broken)
        # the folder window closed without choosing
        ev("window.showDirectoryPicker = async () => { const e = new Error('closed'); e.name = 'AbortError'; throw e; }; document.getElementById('toast').textContent = ''")
        page.click('#firstFolder'); page.wait_for_timeout(400)
        check('the folder window closed without choosing: nothing happens, nothing is said', ev("LRFApp.isSample() && !LRFFolder.info().connected && !document.getElementById('toast').classList.contains('show')") or toast() == '', toast())
        # the folder the plan is kept in
        ev("window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Kept plan')")
        page.click('#firstFolder')
        page.wait_for_function('!LRFApp.isSample()', timeout=30000); page.wait_for_timeout(1200)
        opened = ev("""async () => { const A = LRFApp, F = LRFFolder, dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Kept plan'), file = await (await dir.getFileHandle(F.PLAN)).getFile();
          let wantSha = null; for (const n of ['map-photo.jpg', 'map-photo.png', 'map-photo.webp']) { try { const buf = await (await (await dir.getFileHandle(n)).getFile()).arrayBuffer(); wantSha = [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map(x => x.toString(16).padStart(2, '0')).join(''); break; } catch (_) {} }
          return { n: A.state.plan.plantings.length, sample: A.isSample(), info: F.info(), strip: document.getElementById('firstRun').hidden, welcome: !!document.querySelector('.welcome'), status: document.getElementById('saveState').textContent, modified: file.lastModified, map: String(A.state.mapImageUrl || '').startsWith('blob:') ? (await (await fetch(A.state.mapImageUrl)).blob()).size : 0, mapSha: ((A.state.plan.lrfNext || {}).mapImage || {}).sha256 || null, wantSha, undo: A.state.undo.length, w: A.waiting().length }; }""")
        check('the folder the plan is kept in: its plan opens, every planting of it', opened['n'] == kept['n'] and not opened['sample'], [opened['n'], kept['n']])
        check('with its farm photo, byte for byte the size the folder held', opened['map'] == kept['map'] and kept['map'] > 100, [opened['map'], kept['map']])
        check('with its farm photo fingerprint kept on the plan', opened['mapSha'] == opened['wantSha'] and len(opened['wantSha'] or '') == 64, [opened['mapSha'], opened['wantSha']])
        check('the strip and the notice go', opened['strip'] and not opened['welcome'], opened)
        check('saving carries on in that folder, with nothing to settle between the two', opened['info']['connected'] and not opened['info']['conflict'] and opened['info']['name'] == 'Kept plan', opened['info'])
        check('opening wrote nothing over the plan file', opened['modified'] == kept['modified'], [opened['modified'], kept['modified']])
        lay = ev(LAYOUT)
        check('and the page is laid out as with any open plan', lay['above'] and lay['fills'] and not lay['shown'] and not lay['sideways'], lay)
        wrote = ev("""async () => { const A = LRFApp, eng = A.state.engine, S = LRFSuccession, c = eng.crops().find(c => !c.micro && !eng.isCoverCrop(c) && +c.dtm > 0);
          A.commit('a try', [{ kind: 'own', key: 'waiting', before: (A.state.plan.lrfNext || {}).waiting || null, after: [{ id: 'a-try', cropId: c.id, date: A.planYear() + '-06-01', wait: { s: 'a-try', k: 1, of: 1, every: 14 } }] }]);
          const done = await A.saveToFolder(); const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Kept plan'), text = await (await (await dir.getFileHandle(LRFFolder.PLAN)).getFile()).text(), plan = JSON.parse(text);
          const out = { saved: !!done.saved, skipped: done.skipped || null, waitingInFile: (((plan.lrfNextKeep || {}).keep || {}).waiting || []).length, status: document.getElementById('saveState').textContent }; A.undo(); await A.saveToFolder(); return out; }""")
        check('a change made after that is written to the folder', wrote['saved'] and wrote['waitingInFile'] == 1, wrote)
        # The folder is remembered for the next visit. This test browser dies when it reads back a remembered folder of the private
        # file system it has to use here (Chrome itself, with no planner code involved), so the note is checked and then taken out.
        UNREMEMBER = """() => new Promise(res => { const o = indexedDB.open('lrf-next-folder', 1); o.onupgradeneeded = () => o.result.createObjectStore('handles'); o.onerror = () => res(null);
          o.onsuccess = () => { const tx = o.result.transaction('handles', 'readwrite'), st = tx.objectStore('handles'), q = st.count('folder'); let had = null; q.onsuccess = () => { had = q.result; st.delete('folder'); }; tx.oncomplete = () => { o.result.close(); res(had); }; }; })"""
        remembered = ev(UNREMEMBER)
        check('the folder is remembered for the next visit', remembered == 1 and ev("LRFFolder.info().name") == 'Kept plan', remembered)
        page.reload(); ready(); page.wait_for_timeout(600)
        again = ev("({ n: LRFApp.state.plan.plantings.length, sample: LRFApp.isSample(), strip: document.getElementById('firstRun').hidden })")
        check('after a reload the plan is here, with no strip', again['n'] == kept['n'] and not again['sample'] and again['strip'], again)

        # ── 4. a stored plan that will not open ──
        STORED = f"({plan_store.READ_TEXT_JS})()"
        CHANGE = """async () => { const A = LRFApp, eng = A.state.engine, S = LRFSuccession, c = eng.crops().find(c => !c.micro && !eng.isCoverCrop(c) && +c.dtm > 0);
          A.commit('a try', [{ kind: 'own', key: 'waiting', before: (A.state.plan.lrfNext || {}).waiting || null, after: [{ id: 'a-try', cropId: c.id, date: A.planYear() + '-06-01', wait: { s: 'a-try', k: 1, of: 1, every: 14 } }] }]);
          await new Promise(res => setTimeout(res, 2200)); return A.waiting().length; }"""
        LOOK = "({ ready: LRFApp.state.ready, sample: LRFApp.isSample(), bad: !!LRFApp.state.unreadable, strip: !document.getElementById('firstRun').hidden, text: document.getElementById('firstRun').innerText.replace(/\\s+/g, ' '), status: document.getElementById('saveState').textContent, state: document.getElementById('saveState').dataset.state, stored: !document.getElementById('firstStored').hidden, use: !document.getElementById('firstUse').hidden, welcome: !!document.querySelector('.welcome') })"
        whole = plan_store.read_text(page)
        check('(setting up) the plan is stored in this browser', bool(whole) and len(whole) > 50000, len(whole or ''))
        cut = whole[:len(whole) // 2]
        plan_store.write_text(page, cut)
        page.reload(); ready()
        look = ev(LOOK)
        check('a stored plan cut short: the page opens, and says the stored plan could not be opened and is kept as it is', look['ready'] and look['bad'] and look['strip'] and 'could not be opened' in look['text'] and 'kept exactly as it is' in look['text'], look)
        check('the indicator says it is not saving, and why', 'Not saving' in look['status'] and look['state'] == 'error', look['status'])
        check('it offers what is stored as a file, and carrying on from the plan shown', look['stored'] and look['use'] and not look['welcome'], look)
        made = ev(CHANGE)
        check('a change made on the page is not saved over what is stored', made == 1 and ev(STORED) == cut, [made, len(ev(STORED) or ''), len(cut)])
        check('and the indicator still says it is not saving (not "Saving…", not "Saved")', 'Not saving' in ev("document.getElementById('saveState').textContent"), ev("document.getElementById('saveState').textContent"))
        saved_now = ev("LRFApp.saveNow()"); page.wait_for_timeout(400)
        check('nor does "Save now"', saved_now is None and ev(STORED) == cut and 'could not be opened' in toast(), toast())
        page.reload(); ready()
        check('after a reload it is still there, untouched, and still said', ev(STORED) == cut and ev(LOOK)['bad'], ev(LOOK))
        with page.expect_download() as got:
            page.click('#firstStored')
        text = open(got.value.path(), encoding='utf-8').read()
        check('"Download what is stored" gives exactly what is stored', text == cut and 'unreadable' in got.value.suggested_filename, [len(text), len(cut), got.value.suggested_filename])
        if backup:
            page.set_input_files('#importFile', backup)
            try: page.wait_for_selector('dialog.dialog', timeout=12000)
            except Exception: check('loading a backup over it asks first, and cancelling leaves it untouched', False, 'nothing was asked')
            asked = ev("document.querySelector('dialog.dialog').innerText")
            page.locator('dialog.dialog .btn:not(.danger)').first.click(); page.wait_for_timeout(600)
            check('loading a backup over it asks first, and cancelling leaves it untouched', 'could not be opened' in asked and 'gone for good' in asked and ev(STORED) == cut and ev(LOOK)['bad'], asked[:200])
        # back from the folder, which still holds the plan this browser wrote there
        ev("window.showDirectoryPicker = async () => (await navigator.storage.getDirectory()).getDirectoryHandle('Kept plan')")
        page.click('#firstFolder')
        try: page.wait_for_selector('dialog.dialog', timeout=12000)
        except Exception: check('"Open my plan folder" brings the plan back from the folder (asked first), also when the folder’s copy is one this browser wrote', False, toast())
        page.locator('dialog.dialog .btn.danger').click()
        page.wait_for_function('!LRFApp.state.unreadable', timeout=30000); page.wait_for_timeout(1500)
        back = ev("async () => ({ n: LRFApp.state.plan.plantings.length, look: " + LOOK + ", info: LRFFolder.info(), stored: await (async () => { try { return JSON.parse(await " + plan_store.READ_TEXT_JS + "()).plantings.length; } catch (e) { return String(e); } })() })")
        check('"Open my plan folder" brings the plan back from the folder (asked first), also when the folder’s copy is one this browser wrote', back['n'] == kept['n'] and not back['look']['bad'] and not back['look']['strip'] and back['info']['connected'] and not back['info']['conflict'], back)
        check('and saving is on again: the plan stored in the browser is whole', back['stored'] == kept['n'] and 'Not saving' not in back['look']['status'], [back['stored'], back['look']['status']])
        # the plan guard at start-up (js/planshape.js): the plan with one planting's id twice is held as today's unreadable plan, and
        # nothing is saved over it; the plan with a planting in a bed that is not there opens, and the note is counted (it holds nothing)
        good = json.loads(ev(STORED)); GUARD = "(LRFPlanShape.counts()['start-up'] || null)"
        dup = json.loads(json.dumps(good)); dup['plantings'][1]['id'] = dup['plantings'][0]['id']; dup = json.dumps(dup)
        ev("async () => { await LRFFolder.forget(); }"); ev(UNREMEMBER)
        plan_store.write_text(page, dup)
        page.reload(); ready(); look = ev(LOOK); why = ev("(LRFApp.state.unreadable || {}).why || ''"); seen = ev(GUARD)
        check('stored with a planting’s id twice: held at start-up as a plan that could not be opened, in the words the join uses', look['ready'] and look['bad'] and look['sample'] and look['strip'] and 'could not be opened' in look['text'] and 'Not saving' in look['status'] and why == 'what is stored has plantings that are not records with ids, each id once' and seen and seen['holds'] == 1, [look, why, seen])
        made = ev(CHANGE)
        check('and a change made on the page is not saved over it', ev(STORED) == dup, [made, len(ev(STORED) or ''), len(dup)])
        # with js/planshape.js kept from loading, the stored plan cannot be checked: it is held, and nothing is saved over it
        whole_good = json.dumps(good)
        plan_store.write_text(page, whole_good)
        page.route('**/js/planshape.js', lambda r: r.abort())
        page.reload(); ready(); look = ev(LOOK); why = ev("(LRFApp.state.unreadable || {}).why || ''"); gone = ev("typeof LRFPlanShape === 'undefined'"); made = ev(CHANGE)
        page.unroute('**/js/planshape.js')
        check('with js/planshape.js not loaded: the stored plan is held at start-up as one that could not be checked, and a change is not saved over it', gone and look['ready'] and look['bad'] and look['sample'] and 'could not be opened' in look['text'] and 'Not saving' in look['status'] and 'could not be checked' in why and ev(STORED) == whole_good, [gone, look, why, made, ev(STORED) == whole_good])
        odd = json.loads(json.dumps(good)); odd['plantings'][0]['bedId'] = 'no-such-bed'; odd = json.dumps(odd)
        plan_store.write_text(page, odd)
        page.reload(); ready(); look = ev(LOOK); seen = ev(GUARD)
        check('stored with a planting in a bed that is not there: it opens as the plan, and the note is counted and holds nothing', look['ready'] and not look['bad'] and not look['sample'] and not look['strip'] and ev("LRFApp.state.plan.plantings.length") == len(good['plantings']) and seen and seen['holds'] == 0 and seen['notes'] == 1, [look, seen])
        # something stored that is not a plan at all, in a browser with nothing else
        for name, stored in [('an empty object', '{}'), ('the wrong shape', '{"plantings":"x","beds":3}'), ('a list', '[1,2,3]')]:
            ev("async () => { await LRFFolder.forget(); }"); ev(UNREMEMBER)
            plan_store.write_text(page, stored)
            try: page.reload(); ready(); look = ev(LOOK); ev(CHANGE)
            except Exception as e: check('stored but not a plan (%s): the page opens on the sample, says so, and leaves it as it is' % name, False, str(e)[:160]); continue
            check('stored but not a plan (%s): the page opens on the sample, says so, and leaves it as it is' % name, look['ready'] and look['bad'] and look['sample'] and look['strip'] and 'could not be opened' in look['text'] and ev(STORED) == stored, look)
        page.click('#firstUse'); page.wait_for_selector('dialog.dialog')
        asked = ev("document.querySelector('dialog.dialog').innerText")
        page.locator('dialog.dialog .btn:not(.danger)').first.click(); page.wait_for_timeout(500)
        check('"Carry on from the plan shown" asks first; cancelled, nothing changes', 'gone for good' in asked and ev(STORED) == '[1,2,3]' and ev(LOOK)['bad'], asked[:160])
        page.click('#firstUse'); page.wait_for_selector('dialog.dialog'); page.locator('dialog.dialog .btn.danger').click(); page.wait_for_timeout(1800)
        on = ev("async () => ({ look: " + LOOK + ", stored: await (async () => { try { return Array.isArray(JSON.parse(await " + plan_store.READ_TEXT_JS + "()).plantings); } catch (e) { return String(e); } })() })")
        check('agreed to, saving starts again from the plan shown, and the strip goes back to "no plan of yours"', on['stored'] is True and not on['look']['bad'] and on['look']['strip'] and 'No plan of yours' in on['look']['text'] and on['look']['status'] == 'Sample plan', on)

        # ── 5. the plan guard at every other way a whole plan comes in (#187 part B) ──
        # Each way in is given the same plans: cut short, with no beds, with a planting's id twice, with a garden's name that is
        # an object (which the page would take for settings of what it draws: nothing may run), then three that open with one
        # note each (a bed that is not there, a number too large to be one, a day not on the calendar), then the good plan.
        # A plan that is not opened leaves the plan here and what is stored exactly as they were.
        ctx.add_init_script("""(() => { let real; Object.defineProperty(window, 'LRFSync', { configurable: true, get: () => real,
          set: v => { real = v && typeof v.create === 'function' ? { ...v, create: host => { window.__lrfHost = host; return v.create(host); } } : v; } }); })()""")
        page.reload(); ready()
        base = json.loads(json.dumps(good)); base.pop('lrfNext', None)
        def variant(kind):
            p = json.loads(json.dumps(base))
            if kind == 'no beds': del p['beds']
            if kind == 'id twice': p['plantings'][1]['id'] = p['plantings'][0]['id']
            if kind == 'object name': p['gardens'][0]['name'] = {'innerHTML': '<img src="x" onerror="window.__ran = 1">'}
            if kind == 'bed not there': p['plantings'][0]['bedId'] = 'no-such-bed'
            if kind == 'too large': p['guardCheckFigure'] = '__TOO_LARGE__'   # a record the planner does not read, so nothing else trips on it
            if kind == 'bad day': p['plantings'][0]['date'] = '%s-02-30' % p['plantings'][0]['date'][:4]
            if kind == 'crossed ground': p['gardens'][0]['ground'] = { **(p['gardens'][0].get('ground') or {}), 'outline': [[0, 0], [10, 10], [10, 0], [0, 10]] }   # noted only where the page's map geometry is loaded
            text = json.dumps(p).replace('"__TOO_LARGE__"', '1e999')
            return text[:len(text) // 2] if kind == 'cut short' else text
        ENTER = ("""async ([how, text]) => {
          const A = LRFApp, UI = LRFUI, T = document.getElementById('toast'), stored = __READ_PLAN__;
          const was = { key: A.contentKey(), stored: await stored(), counts: LRFPlanShape.counts()[how] || { checks: 0, holds: 0, notes: 0 } };
          const ask = UI.confirm; UI.confirm = async () => true; T.textContent = ''; window.__ran = 0;
          let ok = false, folderKept = null;
          try {
            if (how === 'import') ok = await A.importBackup(new File([text], 'plan-to-check.json', { type: 'application/json' }));
            else if (how === 'folder') { const dir = await (await navigator.storage.getDirectory()).getDirectoryHandle('Guard ' + Math.random().toString(36).slice(2), { create: true }), h = await dir.getFileHandle(LRFFolder.PLAN, { create: true }), w = await h.createWritable(); await w.write(text); await w.close(); await LRFFolder.use(dir, { keep: false }); ok = await A.openFolderPlan(); if (!ok) { A.saveToFolder && await A.saveToFolder(); folderKept = (await (await h.getFile()).text()) === text && !!LRFFolder.info().conflict; } await LRFFolder.forget(); }
            else if (how === 'snapshot') { const row = await LRFSnaps.add({ name: 'guard check', plantings: 1 }, text); ok = await A.restoreSnapshot({ ...row, kind: 'snap', here: true }, { asked: true }); await LRFSnaps.remove(row.id); }
            else if (how === 'cloud') ok = await window.__lrfHost.open(text, { from: 'the cloud', why: 'guard check' });
          } finally { UI.confirm = ask; }
          await new Promise(res => setTimeout(res, 300));
          const now = LRFPlanShape.counts()[how] || { checks: 0, holds: 0, notes: 0 };
          return { ok: !!ok, n: A.state.plan.plantings.length, toast: T.textContent, same: A.contentKey() === was.key, storedSame: (await stored()) === was.stored, ran: !!window.__ran,
            checks: now.checks - was.counts.checks, holds: now.holds - was.counts.holds, notes: now.notes - was.counts.notes, folderKept }; }""").replace("__READ_PLAN__", plan_store.READ_TEXT_JS)
        whole_n = len(base['plantings'])
        for how in ['import', 'folder', 'snapshot', 'cloud']:
            got = {}
            for kind in ['cut short', 'no beds', 'id twice', 'object name', 'bed not there', 'too large', 'bad day', 'crossed ground', 'good']:
                try: got[kind] = ev(ENTER, [how, variant(kind)])
                except Exception as e: got[kind] = {'error': str(e)[:200]}
            g = got['cut short']
            check('%s: a plan cut short is not opened, and the plan here and what is stored are as they were' % how, not g.get('ok') and g.get('same') and g.get('storedSame') and g.get('checks') == 0, g)
            g = got['no beds']
            check('%s: a plan with no beds is not opened, and nothing here changes' % how, not g.get('ok') and g.get('same') and g.get('storedSame') and '"beds" is missing' in g.get('toast', ''), g)
            g = got['id twice']
            check('%s: a plan with a planting’s id twice is held by the plan guard, said, and nothing here changes' % how, not g.get('ok') and g.get('same') and g.get('storedSame') and g.get('holds') == 1 and 'Not opened' in g.get('toast', '') and 'each id once' in g.get('toast', ''), g)
            g = got['object name']
            check('%s: a plan with a garden’s name that is an object is held, nothing in it runs, and nothing here changes' % how, not g.get('ok') and g.get('same') and g.get('storedSame') and g.get('holds') == 1 and not g.get('ran') and 'not text' in g.get('toast', ''), g)
            for kind, words in [('bed not there', 'a planting in a bed that is not there'), ('too large', 'a number too large to be one'), ('bad day', 'a day not on the calendar'), ('crossed ground', 'a garden’s traced ground whose sides cross')]:
                g = got[kind]
                check('%s: a plan with %s opens, every planting of it, with one note counted and nothing held' % (how, words), g.get('ok') and g.get('n') == whole_n and g.get('checks') == 1 and g.get('notes') == 1 and g.get('holds') == 0, g)
            if how == 'folder':
                # a plan the folder holds and the guard refuses is never written over by the plan here: the folder stays in question, and a save comes to nothing
                bad = {k: got[k].get('folderKept') for k in ['cut short', 'no beds', 'id twice', 'object name']}
                check('folder: a plan there that is not opened is left byte for byte as it was when the plan here is saved, and the folder stays in question', all(v is True for v in bad.values()), bad)
            g = got['good']
            check('%s: the good plan opens, every planting of it, checked once with nothing held or noted' % how, g.get('ok') and g.get('n') == whole_n and g.get('checks') == 1 and g.get('notes') == 0 and g.get('holds') == 0, g)
        # a variety's page address that is not a web page: the plan opens (a note), and neither the Seeds table nor the seed card links it
        links = json.loads(json.dumps(base)); bad_v, good_v = links['varieties'][0]['id'], links['varieties'][1]['id']
        links['varieties'][0]['url'] = 'javascript://example.com/%0awindow.__ran=1'; links['varieties'][1]['url'] = 'https://example.com/a-variety'
        page.set_viewport_size({'width': 1920, 'height': 900}); page.wait_for_timeout(300)   # wide enough that the Seeds list keeps its Supplier column
        seen_links = ev("""async ([text, bad, good]) => { const A = LRFApp, ask = LRFUI.confirm; LRFUI.confirm = async () => true; const frame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 60)));
          let ok = false; try { ok = await A.importBackup(new File([text], 'links.json', { type: 'application/json' })); } finally { LRFUI.confirm = ask; }
          A.setView('seeds'); await frame(); if (LRFSeeds.render) LRFSeeds.render(); for (let i = 0; i < 40 && !document.querySelector('[data-hook="seeds-supplier-page"]'); i++) await frame();
          const bads = () => [...document.querySelectorAll('a[href]')].filter(a => !/^(https?:|#|blob:|data:|mailto:)/i.test(a.getAttribute('href')) && /^[a-z][a-z0-9+.-]*:/i.test(a.getAttribute('href'))).map(a => a.getAttribute('href').slice(0, 40));
          const sups = document.querySelectorAll('[data-hook="seeds-supplier-page"]').length, tableGood = !!document.querySelector('[data-hook="seeds-supplier-page"][href="https://example.com/a-variety"]'), table = bads(), card = id => { LRFSeeds.select({ type: 'variety', id }); return new Promise(r => setTimeout(() => { const l = document.querySelector('[data-hook="seed-card-page"]'); r(l ? l.getAttribute('href') : null); }, 300)); };
          const badCard = await card(bad), badAll = bads(), goodCard = await card(good); LRFSeeds.select(null); A.setView('map');
          return { ok: !!ok, sups, tableGood, table, badCard, badAll, goodCard }; }""", [json.dumps(links), bad_v, good_v])
        page.set_viewport_size({'width': 1480, 'height': 900}); page.wait_for_timeout(300)
        check('a variety’s page address that is javascript: opens as a note, and the Seeds table and its seed card link it nowhere (a web page address still is)', seen_links['ok'] and seen_links['tableGood'] and not seen_links['table'] and seen_links['badCard'] is None and not seen_links['badAll'] and seen_links['goodCard'] == 'https://example.com/a-variety', seen_links)
        # a new plan: started from an empty browser, checked once, nothing held or noted
        ev("""async () => { localStorage.clear(); const names = (await indexedDB.databases()).map(d => d.name); await Promise.all(names.map(n => new Promise(res => { const r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = () => res(); }))); }""")
        page.goto('about:blank'); page.goto(url); ready()
        fresh = ev("""async () => { const A = LRFApp, y = A.planYear(), ok = await A.startPlan({ farm: 'A farm', year: y, frostLast: '04-20', frostFirst: '10-15' });
          return { ok: !!ok, sample: A.isSample(), seen: LRFPlanShape.counts()['new plan'] || null, sampleSeen: LRFPlanShape.counts().sample || null, toast: document.getElementById('toast').textContent }; }""")
        check('a new plan is checked by the plan guard as it opens: once, nothing held or noted (and the sample before it the same)', fresh['ok'] and not fresh['sample'] and fresh['seen'] and fresh['seen']['checks'] == 1 and fresh['seen']['holds'] == 0 and fresh['seen']['notes'] == 0 and fresh['sampleSeen'] and fresh['sampleSeen']['holds'] == 0, fresh)
        # the plan the page ships, in a browser with nothing stored: with a garden's id twice it is not opened; the sample shows, and it is said
        ev("""async () => { localStorage.clear(); const names = (await indexedDB.databases()).map(d => d.name); await Promise.all(names.map(n => new Promise(res => { const r = indexedDB.deleteDatabase(n); r.onsuccess = r.onerror = r.onblocked = () => res(); }))); }""")
        page.unroute('**/data/**')
        shipped = json.loads(open(os.path.join(target, 'data', 'plan.json'), encoding='utf-8').read())
        bad_ship = json.loads(json.dumps(shipped))
        bad_ship['gardens'][1]['id'] = bad_ship['gardens'][0]['id']   # the compact plan writes plantings as rows, given ids as it opens: a garden's id twice instead
        page.route('**/data/plan.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(bad_ship)))
        page.goto('about:blank'); page.goto(url); ready(); page.wait_for_timeout(400)
        ship = ev(f"async () => ({{ sample: LRFApp.isSample(), seen: LRFPlanShape.counts().bundled || null, toast: document.getElementById('toast').textContent, stored: await {plan_store.READ_TEXT_JS}() }})")
        check('the plan this copy of the page ships, with a garden’s id twice: not opened, the sample shows, it is said, and nothing of it is saved', ship['sample'] and ship['seen'] and ship['seen']['holds'] == 1 and 'came with could not be opened' in ship['toast'] and 'each id once' in ship['toast'] and not ship['stored'], ship)
        page.unroute('**/data/plan.json')
        # the newer plan the page ships, taken up over a plan stored here: held, it is not saved over it
        page.goto('about:blank'); page.goto(url); ready(); page.wait_for_timeout(400)
        page.route('**/data/plan.json', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps(bad_ship)))
        # set going, not awaited: taken up, the page saves it and reloads, and what is read after is then a page that has forgotten the check
        held_before = ev(f"async () => ({{ stored: await {plan_store.READ_TEXT_JS}(), n: LRFApp.state.plan.plantings.length }})")
        ev("() => { window.__lrfStay = true; LRFApp.useBundled(); }")
        page.wait_for_timeout(1500)
        try: page.wait_for_function("() => window.LRFApp && window.LRFApp.state && window.LRFApp.state.plan", timeout=15000)
        except Exception: pass
        newer = ev("""async ([wantStored, wantN]) => ({ stayed: window.__lrfStay === true, same: (await __READ_PLAN__()) === wantStored, n: LRFApp.state.plan.plantings.length === wantN, seen: LRFPlanShape.counts().newer || null, toast: document.getElementById('toast').textContent })""".replace("__READ_PLAN__", plan_store.READ_TEXT_JS), [held_before['stored'], held_before['n']])
        page.unroute('**/data/plan.json')
        check('the newer plan the page ships, with a garden’s id twice: not taken up, said, and the plan here and what is stored are as they were', newer['stayed'] and newer['same'] and newer['n'] and newer['seen'] and newer['seen']['holds'] == 1 and 'newer plan was not opened' in newer['toast'], newer)
    except Exception as e:   # a step that cannot be reached is a failure with a name, not a hang
        check('the check ran to its end', False, str(e)[:500])
    check('no error was thrown on the page', not errors, errors[:5])
    browser.close()
server.shutdown()
print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
sys.exit(1 if failed else 0)
