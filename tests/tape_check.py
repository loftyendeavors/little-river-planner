"""H0, water and feed set-up (issue #136), in a real browser on the made-up farm with a made-up tunnel added to it.

  python3 -I tape_check.py <app folder>

The lines of tape on a planting's panel and card and on a bed's (hook card-lines), one press, bed-mates changed with it and one
Undo; none on a tower or a bench. On the Water page: the three lists, a garden's tape chosen with each zone's old and new gpm
shown before it is taken, its past run worked again from the plantings on its day, and the ledger by bed.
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


TUNNEL = """(() => {
  const A = LRFApp, y = A.planYear();
  const g = { id: 'g-h0-tunnel', name: 'Test Tunnel', type: 'tunnel', active: true, order: 99, dtmFactor: 1, frost: true, frostOffset: 21, measuredSize: { v: 1, widthFt: 26, lengthFt: 48 } };
  const beds = [1, 2, 3, 4].map(n => ({ id: 'h0-bed-' + n, bed: 'T' + n, gardenId: g.id, type: 'IG', orient: 'NS', w: 4, l: 40, active: true }));
  const P = (id, bedId, cropId, date, extra) => ({ id, bedId, cropId, date: y + '-' + date, ...extra });
  const plantings = [P('h0-radish', 'h0-bed-1', 'radish', '04-01', { tapeLines: 3 }), P('h0-pepper', 'h0-bed-1', 'pepper', '06-01', { tapeLines: 4 }),
    P('h0-a', 'h0-bed-2', 'lettuce_head', '06-20', { ft: 20, tapeLines: 2 }), P('h0-b', 'h0-bed-2', 'lettuce_head', '06-20', { ft: 20, startFt: 20 })];
  return A.commit('A made-up tunnel', [{ kind: 'garden', before: null, after: g }, ...beds.map(b => ({ kind: 'bed', before: null, after: b })), ...plantings.map(p => ({ before: null, after: p }))], { unchecked: true });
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
        planting = lambda pid: js(f"(LRFApp.state.plan.plantings.find(p => p.id === '{pid}') || {{}}).tapeLines ?? null")
        check('The made-up tunnel is added to the farm', js(TUNNEL) is True)

        # ── the side panel ──
        js("LRFApp.setView('map'); LRFApp.select({ type: 'planting', id: 'h0-a' })")
        box = page.locator('[data-hook=card-lines]')
        check('A planting in a soil bed has its lines in its panel: six buttons, its own count pressed',
              box.count() == 1 and box.is_visible() and box.locator('button').count() == 6
              and box.locator('button[aria-pressed=true]').inner_text() == '2', box.count() and box.inner_text())
        check('Its bed-mate takes the count of the planting already in the bed',
              js("LRFWaterFeed.linesOf(LRFApp.state.engine, LRFApp.state.engine.planting('h0-b')).lines") == 2)
        steps = js('LRFApp.state.undo.length')
        box.locator('button[data-lines="3"]').click()
        said = js('LRFApp.lastChange()')
        check('One press gives it and its bed-mate three lines, in one step, and the answer names the bed-mate',
              planting('h0-a') == 3 and planting('h0-b') == 3 and js('LRFApp.state.undo.length') == steps + 1
              and 'in the bed at the same time' in said.get('label', ''), said)
        js('LRFApp.undo()')
        check('One Undo takes both back', planting('h0-a') == 2 and planting('h0-b') is None)
        tower = js("(() => { const e = LRFApp.state.engine; const p = LRFApp.state.plan.plantings.find(q => { const r = e.calc(q); return r && !e.isSoilBed(r.b); }); return p ? p.id : null; })()")
        js(f"LRFApp.select({{ type: 'planting', id: '{tower}' }})")
        page.wait_for_timeout(100)
        check('A tower, a bench or containers have no lines', tower is not None and page.locator('[data-hook=card-lines]').count() == 0, tower)
        js(f"LRFApp.setDate(new Date({year}, 6, 15)); LRFApp.select({{ type: 'bed', id: 'h0-bed-1' }})")
        bed = page.locator('[data-hook=card-lines]')
        check('A bed\'s panel has the lines of the planting in the ground on the map\'s day (the peppers in July: four)',
              bed.count() == 1 and bed.locator('button[aria-pressed=true]').inner_text() == '4')

        # ── the card, ticked on, and the Water page ──
        js("localStorage.setItem('lrf.tryCard', '1'); localStorage.setItem('lrf.water', '1')")
        page.reload()
        page.wait_for_function('window.LRFApp?.state.ready')
        page.clock.set_fixed_time(f'{year}-07-15T14:00:00Z')
        js("LRFApp.setView('map'); LRFApp.select({ type: 'planting', id: 'h0-a' })")
        page.wait_for_timeout(200)
        card = page.locator('[data-hook=card-lines]')
        check('On a planting\'s card its lines stand always shown, outside any folded row',
              card.count() == 1 and card.is_visible() and card.evaluate("el => !el.closest('[data-hook=card-row]')"))
        card.locator('button[data-lines="4"]').click()
        check('The card\'s one press changes the bed-mate too', planting('h0-a') == 4 and planting('h0-b') == 4)
        js('LRFApp.undo(); LRFApp.select(null)')

        js(f"""(() => {{ const b = LRFApp.state.plan.lrfNext?.waterFeed || {{}};
          const zone = {{ id: 'h0-zone', gardenId: 'g-h0-tunnel', name: 'T1 and T4', beds: ['h0-bed-1', 'h0-bed-4'], rate: null, tapeRate: 0.4, lines: 2 }};
          const run = {{ id: 'h0-run', job: JSON.stringify(['h0-zone', '{year}-07-15T12:00:00.000Z']), kind: 'run', gardenId: 'g-h0-tunnel', zoneId: 'h0-zone', beds: zone.beds, label: zone.name,
            at: '{year}-07-15T12:00:00.000Z', entered: '{year}-07-15T13:00:00.000Z', status: 'Completed', elapsed: 60, planned: null, meter: null, rate: 0.64, source: 'Grower observation' }};
          return LRFApp.saveWaterFeed({{ ...b, zones: {{ ...b.zones, [zone.id]: zone }}, reports: {{ ...b.reports, [run.id]: run }} }}, 'A zone and a run');
        }})()""")
        js("LRFApp.setView('water'); LRFWaterView.gardenCard('g-h0-tunnel')")
        sheet = page.locator('dialog[open]')
        opened = "document.querySelectorAll('dialog[open] details').forEach(d => { d.open = true; })"
        js(opened)
        text = sheet.inner_text()
        check('Before a tape is chosen the garden says so, its zone keeps its typed flow and its run its gallons',
              'Not chosen' in text and '0.64 gal/min rated' in text and '38.4 gal' in text, text[:900])
        sheet.locator('[data-hook=wf-setup-tape]').click()
        preview = page.locator('[data-hook=wf-setup-preview]')
        check('Choosing a tape shows each zone\'s old and new gpm before it is taken (0.640 now, 0.544 today from the four-line peppers)',
              'Now 0.64 gpm' in preview.inner_text() and '0.544 gpm' in preview.inner_text()
              and js("!LRFApp.state.plan.lrfNext.waterFeed.setups"), preview.inner_text())
        page.locator('[data-hook=wf-kit-tape]').select_option('fc-12-022')
        check('A zone under the regulator\'s floor is said, and the tape can still be taken',
              page.locator('[data-hook=wf-setup-warning]').count() >= 1 and 'under the regulator' in page.locator('[data-hook=wf-setup-warning]').first.inner_text())
        page.locator('dialog[open] [data-hook=wf-submit]').click()
        page.wait_for_timeout(100)
        js(opened)
        setup = js("LRFApp.state.plan.lrfNext.waterFeed.setups?.['g-h0-tunnel'] || null")
        text = page.locator('dialog[open]').inner_text()
        check('Taken, the garden holds its tape, its zone flows from the planted beds (0.35 gpm) and its run is worked again (0.22 tape: 21.12 gal)',
              setup and setup['tape'] == 'fc-12-022' and '0.35 gal/min today, from the planted beds' in text and '21.12 gal' in text, [setup, text[:900]])
        check('The garden\'s setup says the zone is under the regulator\'s floor', page.locator('dialog[open] [data-hook=wf-setup-warning]').count() == 1)
        ledger = page.locator('dialog[open] [data-hook=wf-ledger]')
        rows = [r.inner_text() for r in ledger.locator('[data-hook=wf-ledger-row]').all()]
        check('The ledger by bed: bed T1 had 0.11 in over its share of the floor; the garden\'s row is its beds\' sum (0.03 in over the floor)',
              any(r.startswith('Bed T1') and '0.11' in r for r in rows) and any(r.startswith('Garden') and '0.03' in r for r in rows), rows)
        js('LRFApp.undo()')
        check('One Undo takes the garden\'s tape back', js("!LRFApp.state.plan.lrfNext.waterFeed.setups?.['g-h0-tunnel']"))
        page.keyboard.press('Escape')
        js("LRFApp.setView('water')")
        page.locator('[data-hook=wf-kit]').first.click()
        check('The three lists stand on the Water page: five tapes, a regulator and an injector, each with a farm standard',
              page.locator('dialog[open] [data-hook=wf-kit-row]').count() == 7 and page.locator('dialog[open] [data-hook=wf-standard]').count() == 3)
        check('No script error on the way', not errors, errors)
        browser.close()
finally:
    server.shutdown()
    print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed}), flush=True)
