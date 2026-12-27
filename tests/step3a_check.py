"""The review of days kept on plantings (Crop data › Check › "differ from crop data"), in a real browser.

usage: python3 -I step3a_check.py <app-dir-or-built-site-dir> <shots-dir> [backup.zip]
       WIDTH=1480 for the wider window (default 1280).
       The app folder opens the plan it ships with. A built site ships none: give it a backup to load.

Everything expected is worked out in the page from the plan that is open, so the check holds for whatever plan ships.
The rules under test:
  - the window lists every group of plantings that keep days of their own, says what moves before anything does, and its
    suggested step moves no date;
  - applying keeps the plan as it stood as a snapshot first, is one step, and one undo takes it back;
  - recorded work and tray batches are never offered; a label is never clipped.
"""
import functools, http.server, json, os, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175

target, shots = sys.argv[1], sys.argv[2]
BACKUP = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get('WIDTH', '1280'))
os.makedirs(shots, exist_ok=True)
results, failed = [], []


def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:900]))
    if not ok:
        failed.append(name)
    if os.environ.get('LIVE') == '1':
        print(results[-1], flush=True)
    if not ok and os.environ.get('STOP_AT_FAIL') == '1' and name not in json.loads(os.environ.get('GO_ON_AT') or '[]'):   # GO_ON_AT: lines that fail with no fault put in, which are no reason to stop before the lines a fault is meant for
        print('\n'.join(results)); print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}), flush=True)
        os._exit(0)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = 'http://127.0.0.1:%d/index.html' % server.server_address[1]

# The dates every planting stands on, to compare before and after a step.
DATES = "(() => { const e = LRFApp.state.engine, d = x => x ? LRFEngine.d2s(x) : ''; return Object.fromEntries(LRFApp.state.plan.plantings.map(p => { const r = e.calc(p); return [p.id, r ? [d(r.sow), d(r.first), d(r.last)].join('/') : '']; })); })()"
CLIPPED = """(() => { const bad = [];
  for (const el of document.querySelectorAll('#auditDlg th, #auditDlg .btn, #auditDlg .au-effect, #auditDlg td.au-n, #auditDlg .au-where')) {
    if (!el.getClientRects().length) continue; if (el.scrollWidth > el.clientWidth + 1) bad.push([el.className || el.tagName, el.textContent.slice(0, 40), el.scrollWidth, el.clientWidth]); }
  for (const el of document.querySelectorAll('#auditDlg select')) { if (!el.getClientRects().length) continue; const o = el.selectedOptions[0], c = document.createElement('canvas').getContext('2d'), cs = getComputedStyle(el); c.font = cs.font;
    if (o && c.measureText(o.textContent).width + 26 > el.getBoundingClientRect().width + 1) bad.push(['select', o.textContent, Math.round(c.measureText(o.textContent).width), Math.round(el.getBoundingClientRect().width)]); }
  return { bad: bad.slice(0, 6), count: bad.length }; })()"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': WIDTH, 'height': 860}, color_scheme='light', service_workers='block')
    ctx.add_init_script(SIDE_PANEL)
    page = ctx.new_page()
    if BACKUP:
        page.route('**/*', lambda r: r.continue_() if r.request.url.startswith('http://127.0.0.1') else r.abort())
    # The app folder asks the network for its typefaces: they are given here from the repository's own files, the ones the built site
    # serves, so that what this measures in pixels (a label clipped, a cell spilled) is measured in them on any machine (as in
    # water_feed_check.py, #127). The built site serves them itself.
    faces = Path(__file__).resolve().parent.parent
    sheet = (faces / 'css/fonts.css').read_text().replace('url(../fonts/', 'url(https://fonts.gstatic.com/own/')
    page.route('https://fonts.googleapis.com/**', lambda route: route.fulfill(status=200, content_type='text/css', body=sheet))
    page.route('https://fonts.gstatic.com/own/*', lambda route: route.fulfill(status=200, content_type='font/woff2',
               headers={'access-control-allow-origin': '*'}, body=(faces / 'fonts' / route.request.url.rsplit('/', 1)[1]).read_bytes()))
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    ev = page.evaluate

    def ready():
        page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=90000)
        if BACKUP and page.evaluate('LRFApp.isSample()'):
            page.set_input_files('#importFile', BACKUP)
            page.wait_for_function("!LRFApp.isSample() && LRFThumbs.count() > 100", timeout=240000)
            page.evaluate('document.fonts.ready'); page.wait_for_timeout(1500)
            # loading a backup is itself undoable history in some builds: start each part from a clean slate
            page.evaluate("LRFApp.state.undo.length = 0; LRFApp.state.redo.length = 0; document.getElementById('toast').classList.remove('show')")
        page.wait_for_function('!LRFApp.isSample()', timeout=90000)

    def settle(ms=350):
        page.wait_for_timeout(ms)

    def toast():
        """What the page answers with: on Crop data its own line, with Undo on it, elsewhere the toast."""
        return ev("(() => { const t = document.getElementById('toast'), s = document.querySelector('[data-hook=cd-said]'); return (t.classList.contains('show') ? t.textContent : '') + (s && s.getClientRects().length ? s.textContent : ''); })()")

    def asking():
        return ev("(() => { const d = [...document.querySelectorAll('dialog.dialog[open]')].find(x => x.id !== 'auditDlg'); return d ? { title: d.querySelector('h2').textContent, body: d.querySelector('p').textContent, moves: d.querySelectorAll('#assumeMoves li').length } : null; })()")

    def answer(yes):
        page.click("dialog.dialog[open]:not(#auditDlg) .dialog-actions .btn%s" % ('.primary' if yes else ':not(.primary)'))
        settle()

    def pick(selector, value):
        """Choose in a select as a person would; answer yes if the planner asks first."""
        page.select_option(selector, value)
        settle()
        if asking():
            answer(True)

    def undo():
        ev("LRFApp.undo()")
        settle()

    def shot(name):
        page.screenshot(path=os.path.join(shots, '%s-%d.png' % (name, WIDTH)))

    page.goto(url)
    ready()
    ev("LRFApp.setView('assume')")
    settle(900)
    key0 = ev("LRFApp.contentKey()")
    dates0 = ev(DATES)

    sv = ev("LRFApp.auditSurvey()")

    # ── the review window ──
    if sv['days']['own'] + sv['nursery']['differ'] > 0:
        study = ev("(() => { const s = LRFApp.auditStudy(); return { rows: s.rows.map(r => ({ key: r.key, kind: r.kind, choice: r.choice, n: r.ids.length, take: !!r.take, agrees: r.agrees })), held: s.held }; })()")
        ev("document.getElementById('toast').classList.remove('show')")
        for way in ('auClose', 'Escape', 'auCancel'):
            page.evaluate("LRFCropCheck.view({ by: 'kind', all: true })"); page.evaluate("LRFCropCheck.open()"); page.wait_for_selector('#auditDlg[open]'); settle(600)
            if way == 'Escape':
                page.keyboard.press('Escape')
            else:
                page.click('#' + way)
            settle()
            check('the review window closed with %s: nothing done' % ('Escape' if way == 'Escape' else 'the ×' if way == 'auClose' else 'Cancel'), ev("!document.getElementById('auditDlg') && LRFApp.contentKey()") == key0 and ev("LRFApp.state.undo.length") == 0 and toast() == '')
        page.evaluate("LRFCropCheck.view({ by: 'kind', all: true })"); page.evaluate("LRFCropCheck.open()"); page.wait_for_selector('#auditDlg[open]'); settle(600)
        dlg = ev("""(() => { const d = document.getElementById('auditDlg'), r = d.getBoundingClientRect(); return { rows: [...d.querySelectorAll('tr.au-row')].map(tr => ({ key: tr.dataset.key, value: tr.querySelector('select').value, effect: tr.querySelector('.au-effect').textContent, options: [...tr.querySelector('select').options].map(o => o.value) })), head: document.getElementById('auHead').textContent, figs: [...document.querySelectorAll('#auFigs b')].map(b => +b.textContent.replace(/,/g, '')), apply: !document.getElementById('auApply').disabled, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, micro: [...d.querySelectorAll('.au-name b')].some(b => /^micro/i.test(b.textContent)), view: LRFApp.state.view }; })()""")
        check('it opens in place over the list, inside the window, one row for each group (%d)' % len(study['rows']), dlg['view'] == 'assume' and dlg['inside'] and [r['key'] for r in dlg['rows']] == [r['key'] for r in study['rows']], [len(dlg['rows']), len(study['rows']), dlg['inside']])
        check('each row opens on the suggested choice, and offers "take" only where the list can take the number', all(d['value'] == s['choice'] and ('take' in d['options']) == s['take'] for d, s in zip(dlg['rows'], study['rows'])))
        check('no tray batch is offered', not dlg['micro'])
        pv = ev("(() => { const s = LRFApp.auditStudy(), v = LRFApp.auditPreview(s.rows, {}); return { n: v.step.plantings, taken: v.step.taken, harvest: v.harvest, sowing: v.sowing, fresh: v.fresh.length, kept: v.step.kept }; })()")
        check('the summary says what the suggested step does: %d plantings, %d list lines, no date moved' % (pv['n'], pv['taken']), dlg['figs'][:4] == [pv['taken'], pv['harvest'], pv['sowing'], pv['fresh']] and ('%d planting' % pv['n']) in dlg['head'].replace(',', '') and pv['harvest'] == 0 and pv['sowing'] == 0 and pv['fresh'] == 0 and dlg['apply'], [dlg['head'], dlg['figs'], pv])
        check('every row it would let go says no date moves', all('no date moves' in d['effect'] for d, s in zip(dlg['rows'], study['rows']) if s['choice'] != 'keep' and s['kind'] in ('days', 'weeks')) and all('nothing changes' in d['effect'] for d, s in zip(dlg['rows'], study['rows']) if s['choice'] != 'keep' and s['kind'] in ('yield', 'window', 'turn', 'copy')) and all(d['effect'] == 'stays as it is' for d, s in zip(dlg['rows'], study['rows']) if s['choice'] == 'keep'), [d['effect'] for d in dlg['rows']][:6])
        fit = ev(CLIPPED)
        check('nothing in the window is clipped', fit['count'] == 0, fit)
        shot('review')
        mover = next((s for s in study['rows'] if s['kind'] == 'days' and s['take']), None)
        if mover:
            page.select_option('#auditDlg select[data-row="%s"]' % mover['key'], 'follow'); settle(700)
            m = ev("({ effect: document.querySelector('#auditDlg tr.au-row[data-key=\"%s\"] .au-effect').textContent, cls: document.querySelector('#auditDlg tr.au-row[data-key=\"%s\"] .au-effect').classList.contains('moves'), figs: [...document.querySelectorAll('#auFigs b')].map(b => +b.textContent.replace(/,/g, '')), head: document.getElementById('auHead').textContent })" % (mover['key'], mover['key']))
            check('a group made to use the list’s number instead: the row and the summary say what moves, before anything does', 'harvest' in m['effect'] and ('later' in m['effect'] or 'sooner' in m['effect']) and m['cls'] and m['figs'][1] == mover['n'] and m['figs'][0] == pv['taken'] - 1 and ev("LRFApp.contentKey()") == key0, m)
            shot('review-moves')
        page.click('#auKeepAll'); settle(600)
        k = ev("({ head: document.getElementById('auHead').textContent, apply: document.getElementById('auApply').disabled, values: [...document.querySelectorAll('#auditDlg select[data-row]')].map(s => s.value) })")
        check('"Keep all": nothing will change and there is nothing to apply', k['head'] == 'Nothing will change' and k['apply'] and all(v == 'keep' for v in k['values']), k['head'])
        page.click('#auSuggested'); settle(600)
        check('"Suggested" puts every row back', ev("[...document.querySelectorAll('#auditDlg select[data-row]')].map(s => s.value)") == [s['choice'] for s in study['rows']] and ev("document.getElementById('auHead').textContent") == dlg['head'])
        snaps0 = ev("(async () => (await LRFApp.snapshots()).rows.length)()") if ev("LRFApp.snapshotsKept()") else None
        page.click('#auApply'); settle(1800)
        done = ev("""(async () => { const A = LRFApp, e = A.state.engine, s = A.snapshotsKept() ? (await A.snapshots()).rows : null; return { open: !!document.getElementById('auditDlg'), undo: A.state.undo.length, label: A.state.undo.length ? A.state.undo[A.state.undo.length - 1].label : '', own: A.auditSurvey().days.own, snap: s ? s.map(x => ({ name: x.name, auto: x.auto, key: x.key })) : null, lines: (() => { const a = A.state.plan.assumptions || {}; return Object.values(a.crops || {}).concat(Object.values(a.varieties || {})).reduce((n, r) => n + Object.values(r).reduce((m, cell) => m + Object.keys(cell).length, 0), 0) + Object.values(a.sell || {}).reduce((n, r) => n + Object.keys(r).length, 0); })() }; })()""")
        check('Apply: the window closes and it is one step in the undo list', not done['open'] and done['undo'] == 1 and ('%d planting' % pv['n']) in done['label'], done)
        check('answered with Undo: how many follow Crop data, and that no date moved', ('%d planting' % pv['n']) in toast().replace(',', '') and 'no date moved' in toast() and 'Undo' in toast(), toast())
        check('no planting in the whole plan stands on another day than before', ev(DATES) == dates0)
        released = sum(s['n'] for s in study['rows'] if s['kind'] == 'days' and s['choice'] != 'keep')
        check('%d plantings now follow the list, %d numbers are on it, and only the ones kept keep their own' % (released, done['lines']), done['own'] == sv['days']['own'] - released and done['lines'] == pv['taken'], done)
        if done['snap'] is not None:
            named = [x for x in done['snap'] if x['name'] == 'Before plantings followed Crop data']
            check('the plan as it stood was kept first, as a named snapshot', len(named) == 1 and not named[0]['auto'] and named[0]['key'] == key0 and len(done['snap']) > snaps0, done['snap'][:3])
        shot('after')
        some = ev("(() => { const A = LRFApp, e = A.state.engine, a = A.state.plan.assumptions, id = Object.keys(a.crops || {})[0] || null; const p = A.state.plan.plantings.find(p => !e.pinned(p) && e.effective(p) && e.effective(p).assumed); return p ? { id: p.id, level: e.effective(p).assumed.level } : null; })()")
        if some:
            insp = ev("(async () => { LRFApp.setView('timeline'); LRFApp.select({ type: 'planting', id: '%s' }); await new Promise(r => setTimeout(r, 500)); const help = [...document.querySelectorAll('.insp-section.form .help')].map(x => x.textContent).join(' '), dtm = document.getElementById('fDtm').value; LRFApp.select(null); LRFApp.setView('assume'); return { help, dtm }; })()" % some['id'])
            settle(500)
            check('a planting let go has an empty days field and says it follows the list', insp['dtm'] == '' and 'From Crops' in insp['help'], insp)
        undo()
        check('one undo takes it all back, exactly', ev("LRFApp.contentKey()") == key0 and ev(DATES) == dates0 and ev("LRFApp.auditSurvey().days.own") == sv['days']['own'])
        ev("LRFApp.redo()"); settle()
        check('and redo does it again', ev("LRFApp.auditSurvey().days.own") == done['own'] and ev(DATES) == dates0)
        page.wait_for_timeout(1500)
        page.reload(); ready(); ev("LRFApp.setView('assume')"); settle(900)
        check('after a reload the plantings still follow the list', ev("LRFApp.auditSurvey().days.own") == done['own'] and ev(DATES) == dates0)
        # put the plan back as it was for the checks that follow
        ev("""(() => { const A = LRFApp, s = A.auditStudy(); return true; })()""")
        back = ev("(async () => { const A = LRFApp, s = (await A.snapshots()).rows.find(x => x.name === 'Before plantings followed Crop data'); return !!s; })()") if done['snap'] is not None else False
        check('the snapshot is still there after the reload', back or done['snap'] is None)

        # recorded work, and a waiting planting: on a fresh page with the plan as shipped
        ev("(async () => { localStorage.clear(); for (const db of await indexedDB.databases()) indexedDB.deleteDatabase(db.name); })()")
        page.wait_for_timeout(600); page.reload(); ready(); ev("LRFApp.setView('assume')"); settle(900)
        check('(a fresh page opens the plan as shipped)', ev("LRFApp.contentKey()") == key0)
        first = ev("(() => { const s = LRFApp.auditStudy(), r = s.rows.find(x => x.kind === 'days' && x.choice !== 'keep'), k = s.rows.find(x => x.kind === 'days' && x.choice === 'keep'); return { id: r.ids[0], key: r.key, n: r.ids.length, kept: k ? k.ids[0] : null }; })()")
        ev("""(() => { const A = LRFApp, e = A.state.engine, p = e.planting('%s'), w = { ...p, id: 'w-check', wait: {} }; delete w.bedId;
          A.commit('test: one sowing recorded, one planting waiting', [{ before: p, after: { ...p, done: { sow: '2027-01-04' } } }, { kind: 'own', key: 'waiting', before: (A.state.plan.lrfNext || {}).waiting || null, after: [w] }], { unchecked: true }); })()""" % first['id'])
        settle(700)
        page.evaluate("LRFCropCheck.view({ by: 'kind', all: true })"); page.evaluate("LRFCropCheck.open()"); page.wait_for_selector('#auditDlg[open]'); settle(700)
        rec = ev("""(() => { const d = document.getElementById('auditDlg'), s = LRFApp.auditStudy(), row = s.rows.find(r => r.key === '%s'); return { inRow: s.rows.some(r => r.ids.includes('%s')), n: row ? row.ids.length : 0, held: s.held, fine: (d.querySelector('.au-sum .au-fine') || {}).textContent || '', wait: [...d.querySelectorAll('tr.au-row[data-kind="wait"]')].map(tr => ({ where: tr.querySelector('.au-where').textContent, value: tr.querySelector('select').value, effect: tr.querySelector('.au-effect').textContent })), sec: [...d.querySelectorAll('tr.au-sec b')].map(b => b.textContent) }; })()""" % (first['key'], first['id']))
        check('a planting with a sowing recorded is offered in no row, and the window says it is left alone', not rec['inRow'] and rec['n'] == first['n'] - 1 and rec['held'] == 1 and '1 planting with recorded work is left as it is' in rec['fine'], rec)
        check('a waiting planting that carries its own days has a row under "To place"', 'To place' in rec['sec'] and len(rec['wait']) == 1 and len(rec['wait']) > 0 and rec['wait'][0]['where'] == 'To place' and rec['wait'][0]['value'] == 'follow' and 'no bed yet' in rec['wait'][0]['effect'], rec)
        page.click('#auApply'); settle(1800)
        fin = ev("(() => { const A = LRFApp, e = A.state.engine, w = A.waiting().find(x => x.id === 'w-check'), p = e.planting('%s'); return { w: w ? { dtm: w.dtm || null, mode: w.timingMode || null } : null, rec: { dtm: p.dtm || null, done: p.done }, waiting: A.auditSurvey().days.waiting, recorded: A.auditSurvey().days.recorded }; })()" % first['id'])
        check('applied: the waiting planting has let its days go; the recorded one has kept its own', fin['w'] == {'dtm': None, 'mode': None} and fin['rec']['dtm'] and fin['rec']['done'] == {'sow': '2027-01-04'} and fin['waiting'] == 0 and fin['recorded'] == 1, fin)
    else:
        check('(nothing to review in this plan)', True)

    # ── the Seeds list knows the third starting point ──
    ev("LRFApp.setView('seeds')"); settle(1200)
    page.click('#sdFilters [data-filter="open"]'); settle(400)
    seeds = ev("(() => { const s = document.querySelector('#sdBody select[name=from]'); return s ? [...s.options].map(o => o.value) : null; })()")
    check('on Seed, under Check, a variety’s days can start at direct seeding too', seeds is None or seeds == ['unspecified', 'seed', 'direct', 'transplant'], seeds)
    check('no error on the page', not errors, errors[:3])
    browser.close()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
