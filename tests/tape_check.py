"""H0, water and feed set-up (issue #136), in a real browser on the made-up farm with a made-up tunnel added to it.

  python3 -I tape_check.py <app folder>

The lines of tape on a planting's panel and card and on a bed's (hook card-lines): one press writes the planting pressed, its
bed-mates show the bed's one count, one Undo; none on a tower, a bench, containers or a live tray. A planting moved into an
occupied bed follows that bed's count. The crop's usual count on Seeds. On the Water page: the three lists; a garden's tape
chosen with each zone's flow now and with the tape, and its past runs' gallons before and after, shown first; a watering's flow
worked on its own day and stored; "Work past waterings again"; the ledger by bed on the garden and on the Fertility Season board.
"""
import functools
import http.server
import json
import sys
import threading
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed = [], []


def check(label, result, detail=None):
    (passed if result else failed).append(label)
    print(('ok ' if result else 'FAIL ') + label, '' if result or detail is None else ':: ' + str(detail)[:600], flush=True)


def press(locator, count=1):
    """Clicks the one thing found (the last of count); where it is not there, the lines after it fail by name instead of the check stopping."""
    if locator.count() != count:
        return False
    locator.nth(count - 1).click()
    return True


TUNNEL = """(() => {
  const A = LRFApp, y = A.planYear(), T1 = y + '-03-01T10:00:00.000Z';
  const g = { id: 'g-h0-tunnel', name: 'Test Tunnel', type: 'tunnel', active: true, order: 99, dtmFactor: 1, frost: true, frostOffset: 21, measuredSize: { v: 1, widthFt: 26, lengthFt: 48 } };
  const gb = { id: 'g-h0-bench', name: 'Test Bench Room', type: 'greenhouse', active: true, order: 100 };
  const beds = [1, 2, 3, 4, 5, 6].map(n => ({ id: 'h0-bed-' + n, bed: 'T' + n, gardenId: g.id, type: 'IG', orient: 'NS', w: 4, l: 40, active: true }));
  beds.push({ id: 'h0-bench', bed: 'B1', gardenId: gb.id, type: 'bench', w: 3, l: 8, active: true });
  const P = (id, bedId, cropId, date, extra) => ({ id, bedId, cropId, date: y + '-' + date, ...extra });
  const plantings = [P('h0-radish', 'h0-bed-1', 'radish', '04-01', { tapeLines: 3, tapeLinesAt: T1 }), P('h0-pepper', 'h0-bed-1', 'pepper', '06-01', { tapeLines: 4, tapeLinesAt: T1 }),
    P('h0-a', 'h0-bed-2', 'lettuce_head', '06-20', { ft: 20, tapeLines: 2, tapeLinesAt: T1 }), P('h0-b', 'h0-bed-2', 'lettuce_head', '06-20', { ft: 20, startFt: 20 }),
    P('h0-c', 'h0-bed-3', 'lettuce_head', '06-20', { ft: 20, tapeLines: 5, tapeLinesAt: T1 }), P('h0-micro', 'h0-bench', 'mg_radish', '05-01', {}),
    P('h0-e', 'h0-bed-5', 'lettuce_head', '06-20', { tapeLines: 6, tapeLinesAt: T1 }), P('h0-f', 'h0-bed-6', 'radish', '04-01', { tapeLines: 4, tapeLinesAt: T1 })];
  return A.commit('A made-up tunnel', [{ kind: 'garden', before: null, after: g }, { kind: 'garden', before: null, after: gb }, ...beds.map(b => ({ kind: 'bed', before: null, after: b })), ...plantings.map(p => ({ before: null, after: p }))], { unchecked: true });
})()"""

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1480, 'height': 900}, timezone_id='America/New_York')
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        year = page.evaluate('LRFApp.planYear()')
        page.clock.set_fixed_time(f'{year}-07-15T14:00:00Z')
        js = lambda text: page.evaluate(text)
        field = lambda pid, key='tapeLines': js(f"(LRFApp.state.plan.plantings.find(p => p.id === '{pid}') || {{}}).{key} ?? null")
        resolved = lambda pid: js(f"LRFWaterFeed.linesOf(LRFApp.state.engine, LRFApp.state.engine.planting('{pid}')).lines")
        check('The made-up tunnel is added to the farm', js(TUNNEL) is True)

        # ── the side panel ──
        js("LRFApp.setView('map'); LRFApp.select({ type: 'planting', id: 'h0-b' })")
        box = page.locator('[data-hook=card-lines]')
        check('A planting with no count of its own shows its bed-mate\'s in its panel: six buttons, 2 pressed, said as the bed\'s',
              box.count() == 1 and box.is_visible() and box.locator('button').count() == 6 and box.locator('button[aria-pressed=true]').inner_text() == '2'
              and box.get_attribute('data-from') == 'bed', box.count() and box.inner_text())
        steps = js('LRFApp.state.undo.length')
        box.locator('button[data-lines="3"]').click()
        said = js('LRFApp.lastChange()')
        check('One press writes the planting pressed alone, with when it was set; its bed-mate shows the bed\'s new count; one step',
              field('h0-b') == 3 and field('h0-b', 'tapeLinesAt') and field('h0-a') == 2 and resolved('h0-a') == 3 and resolved('h0-b') == 3
              and js('LRFApp.state.undo.length') == steps + 1 and 'the bed holds 3' in said.get('label', ''), said)
        js('LRFApp.undo()')
        check('One Undo restores that planting\'s count and its time', field('h0-b') is None and field('h0-b', 'tapeLinesAt') is None and resolved('h0-b') == 2)
        kinds = js("""(() => { const e = LRFApp.state.engine, out = {};
          for (const p of LRFApp.state.plan.plantings) { const r = e.calc(p); if (!r) continue; const b = r.b;
            const k = e.isPool(b) ? 'live tray' : e.isTower(b) ? 'tower' : e.isCt(b) ? 'containers' : e.isRack(b) ? 'bench' : null; if (k && !out[k]) out[k] = p.id; }
          return out; })()""")
        for kind in ['tower', 'bench', 'containers', 'live tray']:
            pid = kinds.get(kind)
            js(f"LRFApp.select(null); LRFApp.select({{ type: 'planting', id: '{pid}' }})")
            page.wait_for_timeout(100)
            check(f'A planting on a {kind} has no lines in its panel', pid is not None and page.locator('[data-hook=card-lines]').count() == 0, [kind, pid])
        js(f"LRFApp.setDate(new Date({year}, 6, 15)); LRFApp.select({{ type: 'bed', id: 'h0-bed-1' }})")
        bed = page.locator('[data-hook=card-lines]')
        check('A bed\'s panel has the lines of the planting in the ground on the map\'s day (the peppers in July: four)',
              bed.count() == 1 and bed.locator('button[aria-pressed=true]').inner_text() == '4')
        moved = js("LRFApp.updatePlanting('h0-b', { bedId: 'h0-bed-3', startFt: 20, tapeLines: 6, tapeLinesAt: LRFApp.planYear() + '-03-05T10:00:00.000Z' }, 'Move')")
        check('A planting moved into a bed that is occupied then loses its own count in the same step and follows that bed',
              moved is True and field('h0-b') is None and field('h0-b', 'tapeLinesAt') is None and resolved('h0-b') == 5, [moved, field('h0-b')])
        js('LRFApp.undo()')
        traded = js(f"!!LRFApp.place({{ plantingId: 'h0-e' }}, 'h0-bed-2', new Date({year}, 5, 20))")
        check('A trade: the pair that shared a bed moves together into the empty one and keeps its count; the one it traded with keeps its own',
              traded and js("LRFApp.lastChange().label").startswith('Trade') and field('h0-a') == 2 and field('h0-a', 'tapeLinesAt') and js("LRFApp.state.plan.plantings.find(p => p.id === 'h0-a').bedId") == 'h0-bed-5'
              and field('h0-e') == 6 and resolved('h0-b') == 2, [traded, js("LRFApp.lastChange()"), field('h0-a'), field('h0-e')])
        js('LRFApp.undo()')
        cross_bed = js("""(() => {
          const pa = LRFApp.state.plan.plantings.find(p => p.id === 'h0-a');
          const pc = LRFApp.state.plan.plantings.find(p => p.id === 'h0-c');
          return LRFApp.commit('Move from two beds into one', [
            { before: pa, after: { ...pa, bedId: 'h0-bed-4', startFt: 0 } },
            { before: pc, after: { ...pc, bedId: 'h0-bed-4', startFt: 20 } },
          ]);
        })()""")
        check('Two plantings moved from different beds into one bed in the same step both drop their own counts (#142 item 7)',
              cross_bed is True and field('h0-a') is None and field('h0-a', 'tapeLinesAt') is None
              and field('h0-c') is None and field('h0-c', 'tapeLinesAt') is None,
              [cross_bed, field('h0-a'), field('h0-c')])
        js('LRFApp.undo()')
        sent = js("LRFApp.sendToWait('h0-c')")
        waiting = js("((LRFApp.state.plan.lrfNext || {}).waiting || []).find(w => w.id === 'h0-c') || null")
        check('A planting sent to wait drops its count and when it was set', bool(sent) and bool(waiting) and 'tapeLines' not in waiting and 'tapeLinesAt' not in waiting, waiting)
        js('LRFApp.undo()')
        replaced = js(f"""(() => {{ const A = LRFApp, sh = LRFRails.share(A.state.engine, {{ cropId: 'lettuce_head' }}, {{ bedId: 'h0-bed-5', date: new Date({year}, 5, 20) }});
          if (!sh || !sh.replace) return null; return !!A.applyShare({{ cropId: 'lettuce_head' }}, sh, 'replace'); }})()""")
        waiting = js("((LRFApp.state.plan.lrfNext || {}).waiting || []).find(w => w.id === 'h0-e') || null")
        check('A planting replaced by another crop goes to wait without its count and when it was set', replaced is True and bool(waiting) and 'tapeLines' not in waiting and 'tapeLinesAt' not in waiting, [replaced, waiting])
        if replaced:
            js('LRFApp.undo()')
        other_days = js("LRFApp.updatePlanting('h0-a', { bedId: 'h0-bed-6' }, 'Move')")
        check('Moved into a bed held only on other days (radishes in April) it keeps its own count', other_days is True and field('h0-a') == 2 and resolved('h0-a') == 2, [other_days, field('h0-a')])
        js('LRFApp.undo()')
        alone = js("LRFApp.updatePlanting('h0-a', { bedId: 'h0-bed-4' }, 'Move')")
        check('Moved into an empty bed it keeps its own count', alone is True and field('h0-a') == 2 and resolved('h0-a') == 2)
        js('LRFApp.undo()')

        # ── the card, ticked on, at a desk's width and a phone's ──
        js("localStorage.setItem('lrf.tryCard', '1')")
        page.reload()
        page.wait_for_function('window.LRFApp?.state.ready')
        page.clock.set_fixed_time(f'{year}-07-15T14:00:00Z')
        js("LRFApp.setView('map'); LRFApp.select({ type: 'planting', id: 'h0-a' })")
        page.wait_for_timeout(200)
        card = page.locator('[data-hook=card] [data-hook=card-lines]')
        check('On a planting\'s card its lines stand always shown, outside any folded row',
              card.count() == 1 and card.is_visible() and card.evaluate("el => !el.closest('[data-hook=card-row]')"))
        card.locator('button[data-lines="4"]').click()
        check('The card\'s one press changes what its bed-mate shows, and writes only the planting pressed', field('h0-a') == 4 and field('h0-b') is None and resolved('h0-b') == 4)
        js('LRFApp.undo()')
        js(f"LRFApp.setDate(new Date({year}, 6, 15)); LRFApp.select({{ type: 'bed', id: 'h0-bed-1' }})")
        page.wait_for_timeout(200)
        wide = page.locator('[data-hook=card] [data-hook=card-lines]')
        check('A bed\'s card at a desk\'s width (its season) has the lines of the planting in the ground then',
              wide.count() == 1 and wide.locator('button[aria-pressed=true]').inner_text() == '4', wide.count())
        page.set_viewport_size({'width': 600, 'height': 900})
        js("LRFSowView.leavePhone(); LRFApp.setView('map'); LRFApp.select(null); LRFApp.select({ type: 'bed', id: 'h0-bed-1' })")   # "Full planner" in a narrow window
        page.wait_for_timeout(300)
        narrow = page.locator('[data-hook=card] [data-hook=card-lines]')
        check('A bed\'s card in a narrow window (Full planner) has them too', narrow.count() == 1 and narrow.locator('button[aria-pressed=true]').inner_text() == '4', narrow.count())
        page.set_viewport_size({'width': 1480, 'height': 900})
        unset_p = js("""(() => { const e = LRFApp.state.engine, W = LRFWaterFeed;
          for (const p of LRFApp.state.plan.plantings) { const r = e.calc(p); if (!r || !e.isSoilBed(r.b) || e.isPool(r.b)) continue;
            if (!W.linesOf(e, p, r.field).from) return { pid: p.id, bedId: r.b.id, date: LRFEngine.d2s(r.field) }; } return null; })()""")
        water_off = None
        if unset_p:
            js(f"LRFApp.setFeature('water', false); LRFApp.setDate(LRFEngine.s2d({json.dumps(unset_p['date'])})); LRFApp.select({{ type: 'planting', id: {json.dumps(unset_p['pid'])} }})")
            page.wait_for_timeout(150)
            p_note = page.locator('[data-hook=card] [data-hook=card-lines]').inner_text()
            js(f"LRFApp.select({{ type: 'bed', id: {json.dumps(unset_p['bedId'])} }})")
            page.wait_for_timeout(150)
            b_note = page.locator('[data-hook=card] [data-hook=card-lines]').inner_text()
            js("LRFApp.undo()")
            page.wait_for_timeout(150)
            on_note = page.locator('[data-hook=card] [data-hook=card-lines]').inner_text()
            water_off = {'planting': p_note, 'bed': b_note, 'on': on_note}
        check('With Water off, unset tape lines on a planting or bed card do not speak of the bed\'s water',
              bool(water_off) and 'water' not in water_off['planting'].lower() and 'water' not in water_off['bed'].lower() and 'water' in water_off['on'].lower(), water_off)
        js('LRFApp.select(null)')

        # ── the crop's usual count on Seeds ──
        js("LRFApp.setView('seeds'); LRFSeeds.openCrop(LRFApp.state.engine.crop('radish'))")
        page.wait_for_timeout(200)
        crop = page.locator('[data-hook=seeds-crop-lines]')
        hint, saved = '', None
        if crop.count():
            hint = crop.evaluate("el => el.closest('label').innerText")
            crop.fill('5')
            crop.evaluate("el => el.form.requestSubmit()")
            page.wait_for_timeout(500)
            saved = js("((LRFApp.state.plan.crops || []).find(c => c.id === 'radish') || {}).tapeLines ?? null")
        check('The crop\'s usual count is set on Seeds, and its hint says which plantings follow it', saved == 5 and 'no planting in the bed has lines set' in hint, [saved, hint])
        if saved == 5:
            js('LRFApp.undo()')
        page.keyboard.press('Escape')

        # ── the Water page ──
        js(f"""(() => {{ const b = LRFApp.state.plan.lrfNext?.waterFeed || {{}};
          const zone = {{ id: 'h0-zone', gardenId: 'g-h0-tunnel', name: 'T1 and T4', beds: ['h0-bed-1', 'h0-bed-4'], rate: null, tapeRate: 0.4, lines: 2 }};
          const run = (id, at, extra) => ({{ id, job: JSON.stringify(['h0-zone', at]), kind: 'run', gardenId: 'g-h0-tunnel', zoneId: 'h0-zone', beds: zone.beds, label: zone.name,
            at, entered: '{year}-07-15T13:00:00.000Z', status: 'Completed', elapsed: 60, planned: null, meter: null, rate: 0.64, source: 'Grower observation', ...extra }});
          const r1 = run('h0-run', '{year}-07-15T12:00:00.000Z'), r2 = run('h0-run-metered', '{year}-07-14T12:00:00.000Z', {{ meter: 50 }});
          const r3 = run('h0-run-prev', '{year - 1}-07-15T12:00:00.000Z');   // #142: last year's run, on a day the plan holds nothing in the ground for
          return LRFApp.saveWaterFeed({{ ...b, zones: {{ ...b.zones, [zone.id]: zone }}, reports: {{ ...b.reports, [r1.id]: r1, [r2.id]: r2, [r3.id]: r3 }} }}, 'A zone and three runs');
        }})()""")
        opened = "document.querySelectorAll('dialog[open] details').forEach(d => { d.open = true; })"
        js("LRFApp.setView('water'); LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        sheet = page.locator('dialog[open]')
        text = sheet.inner_text()
        check('Before a tape is chosen the garden says so, its zone keeps its typed flow and its run its gallons',
              'Not chosen' in text and '0.64 gal/min rated' in text and '38.4 gal' in text, text[:900])
        sheet.locator('[data-hook=wf-setup-tape]').click()
        preview = page.locator('[data-hook=wf-setup-preview]')
        past = [x.inner_text() for x in page.locator('dialog[open] [data-hook=wf-setup-preview] [data-hook=wf-reflow]').all()]
        check('Choosing a tape first shows each zone\'s flow in use now (0.640) and with the tape today (0.544), with no stray word',
              'Now 0.64 gpm' in preview.inner_text() and '0.544 gpm' in preview.inner_text() and js("!LRFApp.state.plan.lrfNext.waterFeed.setups")
              and 'null' not in preview.inner_text() and 'undefined' not in preview.inner_text(), preview.inner_text())
        check('…and its past runs\' gallons before and after (two runs, the metered one keeping its 50 gal: 88.4 → 82.64 gal)',
              len(past) == 1 and '2 past runs' in past[0] and '88.4 gal' in past[0] and '82.64 gal' in past[0], past)
        left = page.locator('dialog[open] [data-hook=wf-setup-preview] [data-hook=wf-reflow-left]')
        check('…and names the run of last year it leaves as recorded, with the reason (#142)',
              left.count() == 1 and left.inner_text() == 'T1 and T4 · 1 past run left as recorded · Nothing was planted in this zone that day', left.count() and left.inner_text())
        page.locator('[data-hook=wf-kit-tape]').select_option('fc-12-022')
        check('A zone under the regulator\'s floor is said, and the tape can still be taken',
              page.locator('[data-hook=wf-setup-warning]').count() >= 1 and 'under the regulator' in page.locator('[data-hook=wf-setup-warning]').first.inner_text())
        steps = js('LRFApp.state.undo.length')
        page.locator('dialog[open] [data-hook=wf-submit]').click()
        page.wait_for_timeout(100)
        js(opened)
        setup = js("LRFApp.state.plan.lrfNext.waterFeed.setups?.['g-h0-tunnel'] || null")
        stored = js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow || null")
        text = page.locator('dialog[open]').inner_text()
        check('Taken in one step, the garden holds its tape, its zone flows from the planted beds (0.35 gpm) and its past run stores its flow (21.12 gal)',
              bool(setup) and setup['tape'] == 'fc-12-022' and '0.35 gal/min today, from the planted beds' in text and '21.12 gal' in text
              and bool(stored) and abs(stored['gpm'] - 0.352) < 1e-9 and stored.get('tape') == 'fc-12-022' and stored.get('rated') == 0.22 and stored.get('factor') == 1
              and js('LRFApp.state.undo.length') == steps + 1, [setup, stored, text[:600]])
        prev = js("""(() => { const W = LRFWaterFeed, b = LRFApp.state.plan.lrfNext.waterFeed, g = W.groups(b, 'run').find(x => x.chosen.id === 'h0-run-prev');
          return { flow: !!b.reports['h0-run-prev'].flow, ...W.water(g) }; })()""")
        check('Last year\'s run keeps its typed rate\'s 38.4 gal estimated, with no flow put on it (#142)',
              prev['flow'] is False and prev['basis'] == 'Estimated' and abs(prev['gallons'] - 38.4) < 1e-9, prev)
        check('The garden\'s setup says the zone is under the regulator\'s floor', page.locator('dialog[open] [data-hook=wf-setup-warning]').count() == 1)
        metered = js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run-metered'].flow || null")
        check('A metered run gets its shares by bed when the tape is taken, and keeps its meter\'s gallons',
              bool(metered) and abs(metered['beds']['h0-bed-1'] - 0.352) < 1e-9 and '50 gal' in text, metered)
        rows = [r.inner_text() for r in page.locator('dialog[open] [data-hook=wf-ledger] [data-hook=wf-ledger-row]').all()]
        check('The ledger by bed: bed T1 had 0.55 in over its share of the floor (21.12 gal estimated and 50 gal metered over a sixth of 1,248 sq ft); the garden\'s row 0.09 in over the floor',
              any(r.startswith('Bed T1') and '0.55' in r for r in rows) and any(r.startswith('Garden') and '0.09' in r for r in rows), rows)
        # a change to the plan leaves the stored run; the garden's own action works it again, shown first
        js("LRFApp.updatePlanting('h0-pepper', { tapeLines: 2, tapeLinesAt: LRFApp.planYear() + '-07-01T10:00:00.000Z' }, 'Lines')")
        js(f"""(() => {{ const b = LRFApp.state.plan.lrfNext.waterFeed, r = b.reports['h0-run'];
          const odd = {{ ...r, id: 'h0-run-old', job: JSON.stringify(['h0-zone', '{year}-07-13T12:00:00.000Z']), at: '{year}-07-13T12:00:00.000Z', flow: {{ ...r.flow, tape: 'fc-12-045', rated: 0.45 }} }};
          return LRFApp.saveWaterFeed({{ ...b, reports: {{ ...b.reports, [odd.id]: odd }} }}, 'A run recorded on another device on the old tape'); }})()""")
        js("LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        said = page.locator('dialog[open] [data-hook=wf-setup-flow-status]')
        check('The garden\'s Setup says how many past runs were worked with a tape or pressure that is not its own now, and changes nothing',
              said.count() >= 1 and '1 past run worked with a tape or pressure that is not this garden’s now' in said.first.inner_text()
              and js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run-old'].flow.tape") == 'fc-12-045', said.count() and said.first.inner_text())
        ledger_said = page.locator('dialog[open] [data-hook=wf-ledger] [data-hook=wf-flow-status]')
        check('The ledger\'s note says it too, and that it counts runs of all years', ledger_said.count() == 1 and '1 past run worked with a tape or pressure that is not this garden’s now' in ledger_said.inner_text()
              and 'In all years' in ledger_said.inner_text(), ledger_said.count() and ledger_said.inner_text())
        check('Changing a planting\'s lines later leaves the stored run as it was',
              abs(js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow.gpm") - 0.352) < 1e-9)
        js("LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        page.locator('dialog[open] [data-hook=wf-reflow-open]').click()
        again = [x.inner_text() for x in page.locator('dialog[open] [data-hook=wf-reflow]').all()]
        check('"Work past waterings again" shows before and after and changes nothing until it is confirmed',
              len(again) == 1 and '3 past runs' in again[0] and '92.24 gal' in again[0] and '71.12 gal' in again[0]
              and abs(js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow.gpm") - 0.352) < 1e-9, again)
        page.locator('dialog[open] [data-hook=wf-submit]').click()
        page.wait_for_timeout(100)
        check('Confirmed, the runs are worked again from the plantings as they now stand, with the garden\'s tape: nothing is left to say',
              abs(js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow.gpm") - 0.176) < 1e-9 and js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run-old'].flow.tape") == 'fc-12-022'
              and page.locator('dialog[open] [data-hook=wf-setup-flow-status]').count() == 0 and page.locator('dialog[open] [data-hook=wf-flow-status]').count() == 0)
        js(opened)
        page.locator('dialog[open] [data-hook=wf-reflow-open]').click()
        nothing = [x.inner_text() for x in page.locator('dialog[open] [data-hook=wf-reflow]').all()]
        left = [x.inner_text() for x in page.locator('dialog[open] [data-hook=wf-reflow-left]').all()]
        steps = js('LRFApp.state.undo.length')
        page.locator('dialog[open] [data-hook=wf-submit]').click()
        page.wait_for_timeout(100)
        check('With only a run left as recorded, "Work past waterings again" says so, names it, and saves no step (#142)',
              nothing == ['No past run changes.'] and len(left) == 1 and '1 past run left as recorded' in left[0] and js('LRFApp.state.undo.length') == steps, [nothing, left])
        # #142: two reports of one watering that carry different flows: held for the grower to pick, never the first entered
        js(f"""(() => {{ const b = LRFApp.state.plan.lrfNext.waterFeed, r = b.reports['h0-run-metered'];
          const other = {{ ...r, id: 'h0-run-metered-b', entered: '{year}-07-15T13:30:00.000Z', flow: {{ ...r.flow, gpm: 0.5, beds: {{ 'h0-bed-1': 0.5, 'h0-bed-4': 0 }} }} }};
          return LRFApp.saveWaterFeed({{ ...b, reports: {{ ...b.reports, [other.id]: other }} }}, 'The metered run, reported on another device with another flow'); }})()""")
        group = "LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed, 'run').find(g => g.reports.some(r => r.id === '{}'))"
        js("LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        rows = [r.inner_text() for r in page.locator('dialog[open] [data-hook=wf-ledger] [data-hook=wf-ledger-row]').all()]
        held = js(f"(g => ({{ gallons: LRFWaterFeed.water(g).gallons, review: g.unsettled.length }}))({group.format('h0-run-metered-b')})")
        check('A metered watering whose two reports carry different flows keeps its 50 gal and is listed for review; bed T1\'s share reads Unknown until picked, the garden\'s row stands',
              held == {'gallons': 50, 'review': 1} and any(r.startswith('Bed T1') and r.split('\t')[1] == 'Unknown' for r in rows)
              and any(r.startswith('Garden') and r.split('\t')[1] != 'Unknown' for r in rows), [held, rows])
        press(page.locator('dialog[open] [data-hook=wf-review]'))
        review = page.locator('dialog[open]').inner_text()
        check('Its review shows each report\'s tape flow, for the grower to pick',
              '0.176 gal/min from the beds planted that day' in review and '0.5 gal/min from the beds planted that day' in review, review[:900])
        press(page.locator('dialog[open] [data-hook=wf-use-report]').first)
        page.wait_for_timeout(100)
        picked = js(f"(g => ({{ review: g.unsettled.length, bed: LRFWaterFeed.runBeds ? LRFWaterFeed.runBeds(g)[0].gpm : null }}))({group.format('h0-run-metered-b')})")
        check('Picked, it is settled and its beds are shared by the report picked', picked['review'] == 0 and picked['bed'] is not None and abs(picked['bed'] - 0.176) < 1e-9, picked)
        js(f"""(() => {{ const b = LRFApp.state.plan.lrfNext.waterFeed, r = b.reports['h0-run'];
          const other = {{ ...r, id: 'h0-run-b', entered: '{year}-07-15T13:30:00.000Z', flow: {{ ...r.flow, gpm: 0.352, beds: {{ 'h0-bed-1': 0.352, 'h0-bed-4': 0 }} }} }};
          return LRFApp.saveWaterFeed({{ ...b, reports: {{ ...b.reports, [other.id]: other }} }}, 'The run, reported on another device with another flow'); }})()""")
        js("LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        held = js(f"(g => ({{ ...LRFWaterFeed.water(g), listed: LRFWaterFeed.runSummary([g]).reviews.length }}))({group.format('h0-run-b')})")
        check('Two reports of one unmetered watering with different tape flows are held: its gallons are not counted, it says why and is listed for review',
              held == {'gallons': None, 'basis': 'Conflicting tape flow', 'listed': 1} and 'Conflicting tape flow' in page.locator('dialog[open]').inner_text(), held)
        if press(page.locator('dialog[open] details', has_text='Conflicting tape flow').last.locator('[data-hook=wf-review]')):
            press(page.locator('dialog[open] [data-hook=wf-use-report]'), 2)
        page.wait_for_timeout(100)
        picked = js(f"LRFWaterFeed.water({group.format('h0-run-b')})")
        check('Picked in review, it counts on the report picked (0.352 gal/min: 21.12 gal)', picked['basis'] == 'Estimated' and picked['gallons'] is not None and abs(picked['gallons'] - 21.12) < 1e-9, picked)
        page.keyboard.press('Escape')
        # recording a watering: the flow on the run's own day, stored on it
        js("LRFApp.setView('water'); LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        page.locator('dialog[open] [data-hook=wf-run]').first.click()
        page.get_by_text('Use actual minutes', exact=True).click()
        page.get_by_text('Time, status and controller details', exact=True).click()
        page.get_by_label('Run started at').fill(f'{year}-04-20T08:00')
        rate = page.locator('[data-hook=wf-run-rate]')
        check('The record form offers the flow on the run\'s own day (April: three-line radishes, 0.264 gpm on the 0.22 tape), not today\'s (0.176)',
              rate.is_visible() and '0.264 gal/min' in rate.inner_text(), rate.inner_text())
        page.get_by_label('Run started at').fill(f'{year}-01-10T08:00')
        flow_note = page.locator('[data-hook=wf-run-flow]')
        check('On a day with nothing in the ground it offers no rate, never 0 gal/min, and says why',
              not rate.is_visible() and flow_note.is_visible() and 'Nothing was planted' in flow_note.inner_text())
        page.get_by_label('Actual minutes').fill('30')
        page.locator('dialog[open] [data-hook=wf-submit]').click()
        page.wait_for_timeout(100)
        kept = js("Object.values(LRFApp.state.plan.lrfNext.waterFeed.reports).find(r => r.at && r.at.startsWith(LRFApp.planYear() + '-01-10')) || null")
        check('Saved, that run keeps its typed rate and stores its flow as unknown, with the reason: its gallons are unknown',
              bool(kept) and kept.get('rate') == 0.64 and bool(kept.get('flow')) and kept['flow']['gpm'] is None and 'Nothing was planted' in kept['flow'].get('why', ''), kept)
        page.keyboard.press('Escape')
        # a metered watering recorded on the form stores its flow too, for its shares by bed
        js("LRFApp.setView('water'); LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        page.locator('dialog[open] [data-hook=wf-run]').first.click()
        page.get_by_text('Time, status and controller details', exact=True).click()
        page.get_by_label('Run started at').fill(f'{year}-07-15T06:00')
        page.get_by_label('Metered gallons').fill('40')
        page.get_by_text('Use actual minutes', exact=True).click()
        page.locator('[data-hook=wf-run-rate] input').uncheck()   # metered, with no estimate asked for: its flow is still kept, for its shares
        page.locator('dialog[open] [data-hook=wf-submit]').click()
        page.wait_for_timeout(100)
        met = js("Object.values(LRFApp.state.plan.lrfNext.waterFeed.reports).find(r => r.meter === 40) || null")
        check('A metered watering recorded on the form stores its flow for its shares by bed, and its gallons stay the meter\'s',
              bool(met) and bool(met.get('flow')) and abs(met['flow']['beds']['h0-bed-1'] - 0.176) < 1e-9 and not met.get('estimated'), met)
        page.keyboard.press('Escape')
        # a garden with no zones: the tape sheet says so, and prints nothing else in its place
        js("LRFApp.setView('water'); LRFWaterView.gardenCard('g-h0-bench')")
        js(opened)
        page.locator('dialog[open] [data-hook=wf-setup-tape]').click()
        bare = page.locator('[data-hook=wf-setup-preview]').inner_text()
        check('The tape sheet of a garden with no zones says so, with no stray word, and says a metered run keeps its gallons',
              'No zones yet' in bare and 'null' not in bare and 'undefined' not in bare and 'A metered run keeps its metered gallons' in bare, bare)
        page.keyboard.press('Escape')
        # the Fertility lens's Season board carries the ledger beside the garden's figures
        js("LRFApp.setView('water')")
        page.locator('#wfWrap').get_by_role('button', name='Fertility', exact=True).click()
        page.locator('#wfWrap').get_by_role('button', name='Season', exact=True).click()
        page.locator('#wfWrap').get_by_label('Garden', exact=True).select_option('g-h0-tunnel')
        check('The Fertility lens\'s Season board shows the garden\'s water and feed by bed and week', page.locator('#wfWrap [data-hook=wf-ledger]').count() == 1)
        # a tape typed in with "Other…" is the one chosen when the sheet opens again
        js("LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        page.locator('dialog[open] [data-hook=wf-setup-tape]').click()
        page.locator('[data-hook=wf-kit-tape]').select_option('other')
        for label, value in [('Name', 'Own tape'), ('Emitter spacing (in)', '8'), ('Rated flow (gpm per 100 ft)', '0.5'), ('Rated at (psi)', '8'), ('Emitter exponent', '0.5'), ('Lowest pressure (psi)', '4'), ('Highest pressure (psi)', '12')]:
            page.get_by_label(label, exact=True).fill(value)
        page.locator('dialog[open] [data-hook=wf-submit]').click()
        page.wait_for_timeout(100)
        chosen = page.locator('[data-hook=wf-kit-tape]')
        own = js("Object.values(LRFApp.state.plan.lrfNext.waterFeed.tapes || {}).find(t => t.name === 'Own tape')?.id || null")
        check('A tape typed in with "Other…" is the one chosen as the garden\'s sheet opens again', bool(own) and chosen.input_value() == own, [own, chosen.count() and chosen.input_value()])
        page.keyboard.press('Escape')
        js("LRFApp.setView('water')")
        page.locator('[data-hook=wf-kit]').first.click()
        check('The three lists stand on the Water page: the makers\' tapes and the grower\'s own, a regulator and an injector, each with a farm standard',
              page.locator('dialog[open] [data-hook=wf-kit-row]').count() == 8 and page.locator('dialog[open] [data-hook=wf-standard]').count() == 3)
        page.keyboard.press('Escape')

        # ── #142 items 1 to 4: what H0 left for later ──
        # item 2: metered run on a day with nothing planted notes its gallons in the ledger
        js(f"""(() => {{
          const W = LRFWaterFeed, E = LRFApp.state.engine, b = LRFApp.state.plan.lrfNext.waterFeed;
          const kit = W.gardenKit(b, 'g-h0-tunnel'), per = W.zoneFactor(kit.tape, kit.setup).gpm;
          const onEmpty = W.zoneFlowOn(E, {{ beds: ['h0-bed-1', 'h0-bed-4'] }}, per, LRFEngine.s2d('{year}-01-11'));
          const rWet = {{ id: 'h0-wet-metered', job: JSON.stringify(['h0-zone', '{year}-01-11T12:00:00.000Z']), kind: 'run', gardenId: 'g-h0-tunnel', zoneId: 'h0-zone',
            beds: ['h0-bed-1', 'h0-bed-4'], label: 'T1 and T4', at: '{year}-01-11T12:00:00.000Z', entered: '{year}-01-11T13:00:00.000Z',
            status: 'Completed', elapsed: 60, planned: null, meter: 50, rate: 0.64, source: 'Grower observation', flow: W.storedFlow(onEmpty, W.flowBasis(kit)) }};
          return LRFApp.saveWaterFeed({{ ...b, reports: {{ ...b.reports, [rWet.id]: rWet }} }}, 'Metered pre-planting wetting');
        }})()""")
        js("LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        unplanted = page.locator('dialog[open] [data-hook=wf-ledger-unplanted]')
        check('A metered run on a day with nothing planted says how many gallons went on with nothing planted (#142 item 2)',
              unplanted.count() == 1 and '50 gal went on with nothing planted' in unplanted.inner_text(), unplanted.count() and unplanted.inner_text())

        # item 3: deleted bed keeps its share as "A bed since removed" so the remaining bed stands, even after reflow
        js(f"""(() => {{
          const W = LRFWaterFeed, E = LRFApp.state.engine, b = LRFApp.state.plan.lrfNext.waterFeed;
          const kit = W.gardenKit(b, 'g-h0-tunnel'), per = W.zoneFactor(kit.tape, kit.setup).gpm;
          const z2 = {{ id: 'h0-zone-del', gardenId: 'g-h0-tunnel', name: 'T1 and T3', beds: ['h0-bed-1', 'h0-bed-3'], rate: null, tapeRate: 0.4, lines: 2 }};
          const on = W.zoneFlowOn(E, {{ beds: z2.beds }}, per, LRFEngine.s2d('{year}-07-12'));
          const rDel = {{ id: 'h0-run-del', job: JSON.stringify([z2.id, '{year}-07-12T12:00:00.000Z']), kind: 'run', gardenId: 'g-h0-tunnel', zoneId: z2.id,
            beds: z2.beds, label: z2.name, at: '{year}-07-12T12:00:00.000Z', entered: '{year}-07-12T13:00:00.000Z',
            status: 'Completed', elapsed: 60, planned: null, meter: null, rate: 0.64, source: 'Grower observation', flow: W.storedFlow(on, W.flowBasis(kit)) }};
          LRFApp.saveWaterFeed({{ ...b, zones: {{ ...b.zones, [z2.id]: z2 }}, reports: {{ ...b.reports, [rDel.id]: rDel }} }}, 'Run across T1 and T3');
          const p3 = LRFApp.state.plan.plantings.find(p => p.id === 'h0-c'), b3 = LRFApp.state.plan.beds.find(x => x.id === 'h0-bed-3');
          return LRFApp.commit('Remove bed T3', [{{ before: p3, after: null }}, {{ kind: 'bed', before: b3, after: null }}], {{ unchecked: true }});
        }})()""")
        js("LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        rows = [r.inner_text() for r in page.locator('dialog[open] [data-hook=wf-ledger] [data-hook=wf-ledger-row]').all()]
        check('After a recorded bed is deleted, its share stands as "A bed since removed" and the remaining bed is not Unknown (#142 item 3)',
              any(r.startswith('Bed T1') and r.split('\t')[1] != 'Unknown' for r in rows)
              and any(r.startswith('A bed since removed') and 'gal' in r for r in rows)
              and not any('h0-bed-3' in r for r in rows), rows)
        page.locator('dialog[open] [data-hook=wf-reflow-open]').click()
        page.locator('dialog[open] [data-hook=wf-submit]').click()
        page.wait_for_timeout(100)
        js(opened)
        rows_after = [r.inner_text() for r in page.locator('dialog[open] [data-hook=wf-ledger] [data-hook=wf-ledger-row]').all()]
        check('Working past waterings again after a bed is deleted keeps the removed bed\'s share and the remaining bed standing (#142 item 3)',
              any(r.startswith('Bed T1') and r.split('\t')[1] != 'Unknown' for r in rows_after)
              and any(r.startswith('A bed since removed') and 'gal' in r for r in rows_after), rows_after)
        page.keyboard.press('Escape')

        # item 4: a garden setup naming a tape no longer on the list
        js("""(() => {
          const b = LRFApp.state.plan.lrfNext.waterFeed;
          return LRFApp.saveWaterFeed({ ...b, setups: { ...b.setups, 'g-h0-tunnel': { gardenId: 'g-h0-tunnel', tape: 'missing-tape-id' } } }, 'Setup with missing tape');
        })()""")
        js("LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        setup_miss = page.locator('dialog[open] [data-hook=wf-setup-flow-status]')
        ledger_miss = page.locator('dialog[open] [data-hook=wf-ledger] [data-hook=wf-flow-status]')
        check('A setup naming a missing tape says so in Setup and the ledger instead of "worked with another tape" (#142 item 4)',
              setup_miss.count() == 1 and 'missing from the list' in setup_miss.inner_text()
              and ledger_miss.count() == 1 and 'missing from the list' in ledger_miss.inner_text()
              and 'not this garden’s now' not in ledger_miss.inner_text(), [setup_miss.count() and setup_miss.inner_text(), ledger_miss.count() and ledger_miss.inner_text()])
        page.locator('dialog[open] [data-hook=wf-setup-tape]').click()
        check('Opening Choose tape with a missing saved tape warns and selects the farm standard instead of failing (#142 item 4)',
              page.locator('dialog[open] [data-hook=wf-missing-tape]').count() == 1
              and page.locator('[data-hook=wf-kit-tape]').input_value() == 'fc-12-034'
              and 'Choose a tape.' not in page.locator('[data-hook=wf-setup-preview]').inner_text())
        page.keyboard.press('Escape')

        # item 1: a garden with no tape whose runs still carry an earlier tape's flow
        js("""(() => {
          const b = LRFApp.state.plan.lrfNext.waterFeed;
          const setups = { ...b.setups };
          delete setups['g-h0-tunnel'];
          return LRFApp.saveWaterFeed({ ...b, setups }, 'Tape cleared on another device');
        })()""")
        js("LRFWaterView.gardenCard('g-h0-tunnel')")
        js(opened)
        setup_none = page.locator('dialog[open] [data-hook=wf-setup-flow-status]')
        ledger_none = page.locator('dialog[open] [data-hook=wf-ledger] [data-hook=wf-flow-status]')
        clear_btn = page.locator('dialog[open] [data-hook=wf-clear-flows]')
        check('With no tape chosen, Setup and the ledger still report runs left on an earlier tape and offer "Use the typed flow again" (#142 item 1)',
              setup_none.count() == 1 and 'earlier tape' in setup_none.inner_text()
              and ledger_none.count() == 1 and 'earlier tape' in ledger_none.inner_text()
              and clear_btn.count() == 1, [setup_none.count() and setup_none.inner_text(), clear_btn.count()])
        steps = js('LRFApp.state.undo.length')
        clear_btn.click()
        preview_clear = page.locator('dialog[open] [data-hook=wf-reflow]').first.inner_text()
        page.locator('dialog[open] [data-hook=wf-submit]').click()
        page.wait_for_timeout(100)
        js(opened)
        check('Confirming "Use the typed flow again" clears the leftover tape flows in one step and clears the status (#142 item 1)',
              'past run' in preview_clear
              and js('LRFApp.state.undo.length') == steps + 1
              and page.locator('dialog[open] [data-hook=wf-setup-flow-status]').count() == 0
              and page.locator('dialog[open] [data-hook=wf-clear-flows]').count() == 0
              and js("!LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow"), preview_clear)

        check('No script error on the way', not errors, errors)
        browser.close()
finally:
    server.shutdown()
    print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed}), flush=True)
