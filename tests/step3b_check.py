"""The review of yield, harvest days, turnover and old copies kept on plantings, the Harvest view's two ways of counting a
crop that keeps, and the seed order sheet, in a real browser.

usage: python3 -I step3b_check.py <app-dir-or-built-site-dir> <shots-dir> [backup.zip]
       WIDTH=1480 for the wider window (default 1280); LIVE=1 prints as it goes; STOP_AT_FAIL=1.
       The app folder opens the plan it ships with. A built site ships none: give it a backup to load.

Everything expected is worked out in the page from the plan that is open, so the check holds for whatever plan ships.
The rules under test:
  - the review window lists yield, harvest days, turnover and copies; its suggested step changes nothing; using the crop's
    figure instead says what it does first; Apply is one step with a snapshot kept before it;
  - a crop that keeps brings "To sell" and "Picked" to the Harvest view;
  - the order sheet opens in place, closes without doing anything, follows amounts typed, and marking a supplier's lines
    as ordered is one step.
"""
import functools, http.server, json, os, socketserver, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import shown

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
    if not ok and os.environ.get('STOP_AT_FAIL') == '1':
        print('\n'.join(results)); print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}), flush=True)
        os._exit(0)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = 'http://127.0.0.1:%d/index.html' % server.server_address[1]

# Every planting's dates, ground and yield, to compare before and after a step.
FIGS = "(() => { const e = LRFApp.state.engine; return Object.fromEntries(LRFApp.state.plan.plantings.map(p => { const f = LRFAudit.figure(e, p); return [p.id, f ? [f.first, f.last, f.sow, f.through, Math.round(f.units * 1e6) / 1e6, f.unit, f.price].join('/') : '']; })); })()"
WORTH = "LRFForecast.build(LRFApp.state.engine).rows.reduce((n, r) => n + r.worth, 0)"
# A planting in a soil bed with no figures of its own, picked over a set number of days, with a variety (see the Node test).
SUBJECT = """(() => { const e = LRFApp.state.engine, has = (p, k) => p[k] != null && p[k] !== '';
  for (const p of LRFApp.state.plan.plantings) { if (p.liveTray || p.done || has(p, 'yield') || has(p, 'hw') || has(p, 'price') || has(p, 'turnover') || p.harvestMode || p.harvestEnd || p.established || !p.varietyId) continue;
    const r = e.calc(p), b = e.bedOf(p.bedId); if (!r || !b || !e.isSoilBed(b) || e.isStandingCrop(p, r) || r.harvestMode !== 'window' || r.harvestDays < 10 || r.harvestDays !== r.expectedHarvestDays) continue;
    const y = e.yieldOf(p, r); if (!y || !(y.units > 0)) continue; const h = e.harvestFor(p.cropId);
    return { id: p.id, cropId: p.cropId, crop: e.crop(p.cropId).name, varietyId: p.varietyId, variety: e.variety(p.varietyId).name, env: e.envOf(b), per: y.per, price: y.price, unit: y.unit, days: r.harvestDays, nominal: h.nominal, turnover: e.turnoverFor(p),
      followers: LRFApp.state.plan.plantings.filter(q => q.cropId === p.cropId && !q.liveTray && !has(q, 'yield') && e.envOf(e.bedOf(q.bedId)) === e.envOf(b)).map(q => q.id), priced: LRFApp.state.plan.plantings.filter(q => q.cropId === p.cropId && !has(q, 'price')).map(q => q.id) }; }
  return null; })()"""
CLIPPED = """(() => { const bad = [];
  for (const el of document.querySelectorAll('#auditDlg th, #auditDlg .au-n, #auFigs b, #auFigs i, #orderDlg .od-head b, #orderDlg .od-head .btn, #orderDlg .od-n, #orderDlg .od-size, #odTotal, #sdOrder')) {
    if (!el.getClientRects().length) continue; if (el.scrollWidth > el.clientWidth + 1) bad.push([el.className || el.tagName, el.textContent.slice(0, 40), el.scrollWidth, el.clientWidth]); }
  for (const el of document.querySelectorAll('#auditDlg select')) { if (!el.getClientRects().length) continue; const o = el.selectedOptions[0], c = document.createElement('canvas').getContext('2d'), cs = getComputedStyle(el); c.font = `${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    if (o && c.measureText(o.textContent).width + 26 > el.getBoundingClientRect().width + 1) bad.push(['select', o.textContent, Math.round(c.measureText(o.textContent).width), Math.round(el.getBoundingClientRect().width)]); }
  // nothing may spill out of its own cell into the next column
  for (const el of document.querySelectorAll('#orderDlg .od-amt input, #orderDlg td b')) { if (!el.getClientRects().length) continue; const td = el.closest('td').getBoundingClientRect(), r = el.getBoundingClientRect();
    if (r.right > td.right + 0.6 || r.left < td.left - 0.6) bad.push(['spills', (el.textContent || el.value || el.placeholder || el.className).slice(0, 40), Math.round(r.right), Math.round(td.right)]); }
  return { bad: bad.slice(0, 6), count: bad.length }; })()"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': WIDTH, 'height': 860}, color_scheme='light', service_workers='block')
    ctx.grant_permissions(['clipboard-read', 'clipboard-write'])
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
            page.evaluate("LRFApp.state.undo.length = 0; LRFApp.state.redo.length = 0; document.getElementById('toast').classList.remove('show')")
        page.wait_for_function('!LRFApp.isSample()', timeout=90000)

    def settle(ms=350):
        page.wait_for_timeout(ms)
    def toast():
        """What the page answers with: on Crop data its own line, with Undo on it, elsewhere the toast."""
        return ev("(() => { const t = document.getElementById('toast'), s = document.querySelector('[data-hook=cd-said]'); return (t.classList.contains('show') ? t.textContent : '') + (s && s.getClientRects().length ? s.textContent : ''); })()")

    def asking():
        return ev("(() => { const d = [...document.querySelectorAll('dialog.dialog[open]')].find(x => x.id !== 'auditDlg' && x.id !== 'orderDlg'); return d ? { title: d.querySelector('h2').textContent, body: d.querySelector('p').textContent } : null; })()")

    def answer(yes):
        page.click("dialog.dialog[open]:not(#auditDlg):not(#orderDlg) .dialog-actions .btn%s" % ('.primary' if yes else ':not(.primary)'))
        settle()

    def appears(selector, ms=4000):
        try:
            page.wait_for_selector(selector, timeout=ms); return True
        except Exception:
            return False

    def undo():
        ev("LRFApp.undo()"); settle()

    def shot(name):
        page.screenshot(path=os.path.join(shots, '%s-%d.png' % (name, WIDTH)))

    page.goto(url); ready()
    key0, figs0, worth0, steps0 = ev("LRFApp.contentKey()"), ev(FIGS), ev(WORTH), ev("LRFApp.state.undo.length")
    S = ev(SUBJECT)
    check('(the plan has a bed planting with no figures of its own to test with)', bool(S), S)
    cid, env = S['cropId'], S['env']

    # ── a crop that keeps: To sell and Picked in the Harvest view ──
    ev("LRFApp.setView('harvest')"); settle(1200)
    check('with nothing keeping, the Harvest view has one way of counting', ev("!document.querySelector('[data-hv-series]')"))
    ev("(async id => { await LRFApp.setSell(id, { pattern: 'once' }, 'cleared in one cut'); await LRFApp.setSell(id, { keep: 4 }, 'keeps 4 weeks'); })('%s')" % cid); settle(450)
    if asking(): answer(True)
    ev("LRFApp.setView('harvest')"); settle(1400)
    hv = ev("""(() => { const m = LRFHarvestView.model(), row = m.rows.find(r => r.cropId === '%s'), seg = (document.querySelector('[data-hv-series]') || {}).parentElement, tr = document.querySelector('#hvTable tr.np-fc-row[data-crop="%s"]');
      return { seg: seg ? [...seg.querySelectorAll('button')].map(b => b.textContent + ':' + b.getAttribute('aria-pressed')) : null, keeps: m.keeps, rowKeeps: row.keeps, differ: Array.from(row.days).some((v, i) => Math.abs(v - row.picked[i]) > 1e-9), cells: tr ? [...tr.querySelectorAll('td.np-fc-c')].map(c => c.textContent).join('|') : '' }; })()""" % (cid, cid))
    check('a crop that keeps brings “To sell” and “As picked” to the Harvest view, opening on what there is to sell', hv['seg'] == ['To sell:true', 'As picked:false'] and hv['keeps'] and hv['rowKeeps'] == 4 and hv['differ'], hv)
    shown(page, '[data-hv-series="picked"]', 700)
    hv2 = ev("(() => { const tr = document.querySelector('#hvTable tr.np-fc-row[data-crop=\"%s\"]'); return { cells: tr ? [...tr.querySelectorAll('td.np-fc-c')].map(c => c.textContent).join('|') : '', series: LRFHarvestView.series() }; })()" % cid)
    check('“As picked” shows what comes out of the ground: a different row of figures for that crop', hv2['series'] == 'picked' and hv2['cells'] != hv['cells'], {'sell': hv['cells'][:120], 'picked': hv2['cells'][:120]})
    check('the Harvest view’s buttons are not clipped', ev(CLIPPED)['count'] == 0, ev(CLIPPED))
    shot('3b-harvest')
    shown(page, '[data-hv-series="days"]', 300)
    undo(); undo()
    check('two undos take the pattern and the keeping back', ev("LRFApp.contentKey()") == key0)

    # ── the review window: yield, harvest days, turnover, copies ──
    ev("LRFApp.setView('assume')"); settle(900)
    study = ev("(() => { const s = LRFApp.auditStudy(), later = s.rows.filter(r => ['yield', 'window', 'turn', 'copy'].includes(r.kind)); return { kinds: Object.fromEntries(['yield', 'window', 'turn', 'copy'].map(k => [k, later.filter(r => r.kind === k).length])), differ: (later.find(r => r.kind === 'yield' && !r.agrees && r.take) || {}).key || '', n: later.length, all: s.rows.length }; })()")
    if study['n']:
        page.evaluate("LRFCropCheck.view({ by: 'kind', all: true })"); page.evaluate("LRFCropCheck.open()"); check('the review window opens', appears('#auditDlg[open]')); settle(900)
        dlg = ev("""(() => { const d = document.getElementById('auditDlg'), secs = [...d.querySelectorAll('tr.au-sec b')].map(b => b.textContent), rows = [...d.querySelectorAll('tr.au-row')];
          const later = rows.filter(r => ['yield', 'window', 'turn', 'copy'].includes(r.dataset.kind));
          return { secs, rows: rows.length, later: later.length, effects: [...new Set(later.map(r => r.querySelector('.au-effect').textContent.replace(/ · .*/, '')))], figs: Object.fromEntries([...d.querySelectorAll('#auFigs span')].map(x => [x.querySelector('i').textContent, x.querySelector('b').textContent])), worth: document.getElementById('auWorth').textContent, wlabel: [document.querySelector('#auWorth i').textContent, document.getElementById('auWorth').title], moving: later.filter(r => r.querySelector('.au-effect').classList.contains('moves')).length, crops: !!document.getElementById('auCrops') }; })()""")
        want = [name for kind, name in [('yield', 'Yield'), ('window', 'Harvest days'), ('turn', 'Turnover days'), ('copy', 'Copied crop values')] if study['kinds'][kind]]
        check('it has a section for each kind of figure the plan keeps on plantings, a row for each group', all(w in dlg['secs'] for w in want) and dlg['rows'] == study['all'] and dlg['later'] == study['n'], {'secs': dlg['secs'], 'want': want, 'rows': dlg['rows'], 'all': study['all']})
        check('as suggested, nothing changes: no date, no yield, no worth, no double booking', dlg['figs'].get('harvest dates moved') == '0' and dlg['figs'].get('new double bookings') == '0' and '→' not in dlg['worth'] and dlg['moving'] == 0 and not dlg['crops'] and set(dlg['effects']) <= {'nothing changes', 'stays as it is'}
              # the season's figure, in Forecast's words (projected revenue everywhere)
              and dlg['wlabel'][0] == 'projected revenue' and dlg['wlabel'][1].startswith('Projected revenue: '), dlg)
        clip = ev(CLIPPED)
        check('nothing in the window is clipped', clip['count'] == 0, clip)
        ev("document.querySelector('#auditDlg tr.au-row[data-kind=\"yield\"], #auditDlg tr.au-row[data-kind=\"window\"]').scrollIntoView({ block: 'start' })"); settle(300)
        shot('3b-review')
        if study['differ']:
            sel = '#auditDlg select[data-row="%s"]' % study['differ'].replace('"', '\\"')
            page.select_option(sel, 'follow'); settle(700)
            alt = ev("(() => { const d = document.getElementById('auditDlg'), tr = d.querySelector('tr.au-row[data-key=\"%s\"]'); return { effect: tr.querySelector('.au-effect').textContent, moves: tr.querySelector('.au-effect').classList.contains('moves'), worth: document.getElementById('auWorth').textContent, crops: (document.getElementById('auCrops') || {}).textContent || '', bad: document.getElementById('auWorth').classList.contains('bad') }; })()" % study['differ'].replace('"', '\\"'))
            check('using the list’s yield instead says, before anything changes, what it does to the yield and to the season’s worth', 'yield' in alt['effect'] and '→' in alt['effect'] and 'worth' not in alt['effect'] and ('revenue $' in alt['effect'] or '→' not in alt['worth']) and alt['moves'] and ('→' in alt['worth']) == alt['bad'] and alt['crops'] != '', alt)
            check('still nothing has changed', ev("LRFApp.contentKey()") == key0)
            page.click('#auSuggested'); settle(600)
            check('“Suggested” puts the choices back', ev("document.querySelector('#auditDlg select[data-row=\"%s\"]').value" % study['differ'].replace('"', '\\"')) == 'take' and '→' not in ev("document.getElementById('auWorth').textContent"))
        page.click('#auClose'); settle(300)
        check('× closes the window and changes nothing', ev("!document.getElementById('auditDlg')") and ev("LRFApp.contentKey()") == key0)
        page.evaluate("LRFCropCheck.view({ by: 'kind', all: true })"); page.evaluate("LRFCropCheck.open()"); appears('#auditDlg[open]'); settle(500); page.keyboard.press('Escape'); settle(300)
        check('Escape does the same', ev("!document.getElementById('auditDlg')") and ev("LRFApp.contentKey()") == key0)
        # apply only the new kinds, as suggested: the days rows are kept, so this part stands apart from step 3a's
        page.evaluate("LRFCropCheck.view({ by: 'kind', all: true })"); page.evaluate("LRFCropCheck.open()"); appears('#auditDlg[open]'); settle(600)
        ev("(() => { for (const s of document.querySelectorAll('#auditDlg tr.au-row')) { if (['days', 'weeks', 'wait'].includes(s.dataset.kind)) { const sel = s.querySelector('select'); sel.value = 'keep'; sel.dispatchEvent(new Event('change', { bubbles: true })); } } })()"); settle(900)
        head = ev("document.getElementById('auHead').textContent")
        snaps0 = ev("(async () => (await LRFApp.snapshots()).rows.filter(x => x.name === 'Before plantings followed Crop data').length)()")
        stepsA = ev("LRFApp.state.undo.length")
        page.click('#auApply'); settle(2500)
        done = ev("(async () => { const A = LRFApp, s = A.auditSurvey().harvest, st = A.auditStudy().rows.filter(r => ['yield', 'window', 'turn'].includes(r.kind)); return { open: !!document.getElementById('auditDlg'), steps: A.state.undo.length, label: A.state.undo[A.state.undo.length - 1].label, snaps: (await A.snapshots()).rows.filter(x => x.name === 'Before plantings followed Crop data').length, left: st.length, keepOnly: st.every(r => r.choice === 'keep'), yield: s.yield }; })()")
        t = toast()
        figs3 = ev(FIGS)
        check('Apply is one step, with the plan as it stood kept as a snapshot first', not done['open'] and done['steps'] == stepsA + 1 and done['snaps'] == snaps0 + 1 and 'follow' in done['label'] and done['label'].split(' ')[0] == head.split(' ')[0], {'done': done, 'head': head})
        check('nothing moved and nothing is forecast differently: every planting has the dates, the ground and the yield it had', figs3 == figs0 and abs(ev(WORTH) - worth0) < 1e-6 and 'no date moved' in t and 'worth' not in t, {'toast': t, 'changed': len([k for k in figs0 if figs0[k] != figs3[k]])})
        check('only the rows that were to be kept are left to review', done['keepOnly'], done)
        shot('3b-after')
        undo()
        check('one undo takes the whole step back', ev("LRFApp.contentKey()") == key0)
    else:
        check('(this plan keeps no yield, harvest days or turnover on plantings)', True)

    # ── the seed order sheet ──
    ev("LRFApp.setView('seeds')"); settle(1500)
    check('the Seeds view offers the order sheet, and its button is not clipped', ev("(() => { const b = document.getElementById('sdOrder'); return !!b && b.getClientRects().length > 0 && b.scrollWidth <= b.clientWidth + 1 && b.getBoundingClientRect().right <= b.parentElement.getBoundingClientRect().right + 1; })()"))
    stepsO = ev("LRFApp.state.undo.length")
    page.click('#sdOrder'); check('the order sheet opens in place', appears('#orderDlg[open]')); settle(900)
    sheet = ev("""(() => { const o = LRFSeeds.order(), s = o.sheet(), d = document.getElementById('orderDlg');
      return { lines: s.lines, groups: s.groups.length, cost: s.cost, unpriced: s.unpriced, rows: d.querySelectorAll('tr[data-line]').length, heads: d.querySelectorAll('.od-group[data-supplier]:not([data-supplier="loose"])').length, total: document.getElementById('odTotal').textContent, notes: document.getElementById('odNotes').textContent,
        first: (s.groups.flatMap(g => g.lines).find(l => l.sized && l.cost != null) || {}).key || '', firstCost: (s.groups.flatMap(g => g.lines).find(l => l.sized && l.cost != null) || {}).cost || 0, group: s.groups[0] ? { key: s.groups[0].key || '-', n: s.groups[0].lines.length, keys: s.groups[0].lines.map(l => [l.row.stockKey + '|' + l.row.stockUnit, l.buy]) } : null,
        pairs: LRFAudit.pairs(LRFApp.state.engine).size, spare: ([...document.querySelectorAll('#odAdd option')].find(x => x.value) || {}).value || '' }; })()""")
    check('a line for every variety that is short, under its supplier, with the total', sheet['rows'] == sheet['lines'] and sheet['heads'] == sheet['groups'] and (sheet['lines'] == 0 or ('$' in sheet['total'] and str(sheet['lines']) in sheet['total'])), sheet)
    check('it says as of when, and that seed is counted twice where ground is booked twice', 'As of' in sheet['notes'] and (sheet['pairs'] == 0 or 'booked twice' in sheet['notes']), sheet['notes'])
    clip = ev(CLIPPED)
    check('nothing on the sheet is clipped', clip['count'] == 0, clip)
    shot('3b-order')
    if sheet['first']:
        sel = '#orderDlg [data-amount="%s"]' % sheet['first'].replace('"', '\\"')
        base = ev("document.querySelector('#orderDlg tr[data-line=\"%s\"] .od-cost').textContent" % sheet['first'].replace('"', '\\"'))
        page.fill(sel, '99999'); page.press(sel, 'Tab'); settle(600)
        more = ev("(() => ({ cost: document.querySelector('#orderDlg tr[data-line=\"%s\"] .od-cost').textContent, total: document.getElementById('odTotal').textContent }))()" % sheet['first'].replace('"', '\\"'))
        check('an amount typed on a line is what the line covers: its sizes, its cost and the total follow', more['cost'] != base and more['total'] != sheet['total'], more)
        page.fill(sel, ''); page.press(sel, 'Tab'); settle(600)
        check('clearing it goes back to the shortfall', ev("document.getElementById('odTotal').textContent") == sheet['total'])
    if sheet['spare']:
        page.select_option('#odAdd', sheet['spare']); page.fill('#odAddQty', '25'); page.click('#odAddBtn'); settle(700)
        check('a variety that is not short can be added, for a top-up', ev("LRFSeeds.order().sheet().lines") == sheet['lines'] + 1 and ev("document.querySelectorAll('#orderDlg tr[data-line]').length") == sheet['lines'] + 1)
        ev("(() => { const o = LRFSeeds.order(); for (const k of Object.keys(o.amounts)) delete o.amounts[k]; o.draw(); })()"); settle(400)
    text = ev("LRFSeeds.order().text()")
    check('the sheet as text has every supplier, the total and the date', 'seed to order' in text and ('Total:' in text or 'Nothing is short.' in text) and 'As of' not in text.split('\n')[0], text[:200])
    check('opening the sheet and typing on it has changed nothing in the plan', ev("LRFApp.contentKey()") == key0 and ev("LRFApp.state.undo.length") == stepsO)
    if sheet['group']:
        g = sheet['group']
        page.click('#orderDlg [data-ordered="%s"]' % g['key']); settle(1200)
        t = toast()
        after = ev("(() => { const st = LRFApp.stockNow(), s = LRFSeeds.order().sheet(); return { onOrder: %s.map(([k, n]) => [(st[k] || {}).onOrder || 0, n]), lines: s.lines, groups: s.groups.map(g => g.key || '-'), steps: LRFApp.state.undo.length, open: !!document.getElementById('orderDlg') }; })()" % json.dumps(g['keys']))
        check('“Mark as ordered” puts a supplier’s lines on order in the amounts shown, as one step, and they stop counting as short', after['steps'] == stepsO + 1 and after['open'] and all(a >= n - 1e-9 for a, n in after['onOrder']) and after['lines'] == sheet['lines'] - g['n'] and g['key'] not in after['groups'] and 'on order' in t, {'after': after, 'toast': t})
        undo(); settle(500)
        check('one undo takes the order back, and the sheet shows it short again', ev("LRFApp.contentKey()") == key0 and ev("LRFSeeds.order().sheet().lines") == sheet['lines'])
    page.keyboard.press('Escape'); settle(300)
    check('Escape closes the sheet', ev("!document.getElementById('orderDlg')"))
    page.click('#sdOrder'); appears('#orderDlg[open]'); settle(400); page.click('#odClose'); settle(300)
    check('× closes it too, and nothing has changed', ev("!document.getElementById('orderDlg')") and ev("LRFApp.contentKey()") == key0)

    # ── back where it started ──
    check('at the end the plan is the plan it began as', ev("LRFApp.contentKey()") == key0 and ev(FIGS) == figs0)
    check('no error on the page', not errors, errors[:3])
    browser.close()

print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
