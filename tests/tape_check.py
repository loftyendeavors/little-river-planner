"""H0, water and feed set-up (issue #136), in a real browser on the made-up farm with a made-up tunnel added to it.

  python3 -I tape_check.py <app folder>

The lines of tape on a planting's panel and card and on a bed's (hook card-lines on the panel, the card's "Drip lines" figure): one press writes the planting pressed, its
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
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed, save_crops, water, Watering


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
        browser = as_typed(pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']))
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
        js("LRFCard.turn(false); LRFApp.setView('timeline'); LRFApp.select({ type: 'planting', id: 'h0-b' })")
        box = page.locator('[data-hook=card-lines]')
        check('A planting with no count of its own shows its bed-mate\'s in its panel: a key for each count a bed takes, 2 pressed, said as the bed\'s',
              box.count() == 1 and box.is_visible() and box.locator('button').count() == 4 and box.locator('button[aria-pressed=true]').inner_text() == '2'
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
        js("LRFCard.turn(true); LRFApp.setView('timeline'); LRFApp.select({ type: 'planting', id: 'h0-a' }); LRFTimelineCard.more()")
        page.wait_for_timeout(200)
        cell = page.locator('[data-hook=card] [data-cell=drip]')
        shown = lambda: cell.locator('b').inner_text() if cell.count() == 1 and cell.is_visible() else None
        check('On a planting\'s card its drip lines stand with nothing pressed', shown() == '2', shown())
        cell.click()
        typing = page.locator('[data-hook=card] .gc-cell.typing input')
        typing.fill('4')
        typing.press('Enter')
        page.wait_for_timeout(150)
        check('The count typed on the card changes what its bed-mate shows, and writes only the planting pressed', field('h0-a') == 4 and field('h0-b') is None and resolved('h0-b') == 4)
        js('LRFApp.undo()')
        js(f"LRFApp.setDate(new Date({year}, 6, 15)); LRFApp.select({{ type: 'bed', id: 'h0-bed-1' }})")
        page.wait_for_timeout(200)
        check('A pressed bed\'s card at a desk\'s width has the lines of the planting in the ground on the map\'s day', shown() == '4', shown())
        page.set_viewport_size({'width': 600, 'height': 900})
        js("LRFSowView.leavePhone(); LRFApp.setView('timeline'); LRFApp.select(null); LRFApp.select({ type: 'bed', id: 'h0-bed-1' })")   # "Full planner" in a narrow window
        page.wait_for_timeout(300)
        check('A pressed bed\'s card in a narrow window (Full planner) has them too', shown() == '4', shown())
        page.set_viewport_size({'width': 1480, 'height': 900})
        unset_p = js("""(() => { const e = LRFApp.state.engine, W = LRFWaterFeed;
          for (const p of LRFApp.state.plan.plantings) { const r = e.calc(p); if (!r || !e.isSoilBed(r.b) || e.isPool(r.b)) continue;
            if (!W.linesOf(e, p, r.first || r.field).from) return p.id; } return null; })()""")
        water_off = None
        if unset_p:
            title = lambda: cell.get_attribute('title') if cell.count() == 1 else ''
            js(f"LRFApp.setFeature('water', false); LRFApp.select({{ type: 'planting', id: {json.dumps(unset_p)} }}); LRFTimelineCard.more()")
            page.wait_for_timeout(150)
            off_note = title()
            js("LRFApp.undo()")
            page.wait_for_timeout(150)
            water_off = {'off': off_note, 'on': title()}
        check('With Water off, unset drip lines on a planting\'s card do not speak of the bed\'s water',
              bool(water_off) and 'Not set' in water_off['off'] and 'water' not in water_off['off'].lower() and 'water' in water_off['on'].lower(), water_off)
        js('LRFApp.select(null)')

        # ── the crop's usual count on Crop data ──
        js("LRFCropView.open('radish')")
        page.wait_for_timeout(200)
        crop = page.locator('[data-key="rec|radish|tapeLines"]')
        saved = None
        if crop.count():
            crop.fill('4')
            crop.press('Enter')
            save_crops(page)
            saved = js("((LRFApp.state.plan.crops || []).find(c => c.id === 'radish') || {}).tapeLines ?? null")
        check('The crop\'s usual count is set on Crop data', saved == 4, saved)
        if saved == 4:
            js('LRFApp.undo()')

        # ── the Water page ──
        js(f"""(() => {{ const b = LRFApp.state.plan.lrfNext?.waterFeed || {{}};
          const zone = {{ id: 'h0-zone', gardenId: 'g-h0-tunnel', name: 'T1 and T4', beds: ['h0-bed-1', 'h0-bed-4'], rate: null, tapeRate: 0.4, lines: 2 }};
          const run = (id, at, extra) => ({{ id, job: JSON.stringify(['h0-zone', at]), kind: 'run', gardenId: 'g-h0-tunnel', zoneId: 'h0-zone', beds: zone.beds, label: zone.name,
            at, entered: '{year}-07-15T13:00:00.000Z', status: 'Completed', elapsed: 60, planned: null, meter: null, rate: 0.64, source: 'Grower observation', ...extra }});
          const r1 = run('h0-run', '{year}-07-15T12:00:00.000Z'), r2 = run('h0-run-metered', '{year}-07-14T12:00:00.000Z', {{ meter: 50 }});
          const r3 = run('h0-run-prev', '{year - 1}-07-15T12:00:00.000Z');   // #142: last year's run, on a day the plan holds nothing in the ground for
          return LRFApp.saveWaterFeed({{ ...b, zones: {{ ...b.zones, [zone.id]: zone }}, reports: {{ ...b.reports, [r1.id]: r1, [r2.id]: r2, [r3.id]: r3 }} }}, 'A zone and three runs');
        }})()""")
        zone = page.locator('#waterWeek [aria-label="The zone"]')
        hook = lambda name: page.locator(f'#waterWeek [data-hook={name}]')
        def set_up(garden):
            """The garden's zone, on Set up a zone, from the garden's own page."""
            js(f"document.querySelectorAll('dialog[open]').forEach(d => d.close()); LRFApp.setView('water'); LRFWaterView.openGarden('{garden}')")
            hook('gw-setup').click()
            press(hook('zn-valve').filter(has_text='T1 and T4').first)   # beds with no valve yet are offered first
        def past_of(garden):
            """What Set up a zone says of the garden's past waterings, under More about it; '' where it says nothing."""
            set_up(garden)
            hook('zn-more').click()
            return zone.locator('.np-w-past').inner_text() if zone.locator('.np-w-past').count() else ''
        def fix_past():
            press(hook('zn-past'))
            press(hook('zn-past-fix'))
        def ledger():
            # the garden's water and feed by bed and week, on the Fertility lens's Season board
            js("document.querySelectorAll('dialog[open]').forEach(d => d.close()); LRFApp.setView('map'); LRFApp.setView('water')")
            water(page, 'Fertility')
            page.locator('#wfWrap').get_by_role('button', name='Season', exact=True).click()
            page.locator('#wfWrap').get_by_label('Garden', exact=True).select_option('g-h0-tunnel')
            js("document.querySelectorAll('#wfWrap details').forEach(d => { d.open = true; })")
            return page.locator('#wfWrap [data-hook=wf-ledger]')
        ledger_rows = lambda: [r.inner_text() for r in ledger().locator('[data-hook=wf-ledger-row]').all()]
        gallons_of = lambda rid: js(f"LRFWaterFeed.water(LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed, 'run').find(g => g.reports.some(r => r.id === '{rid}'))).gallons")
        set_up('g-h0-tunnel')
        text = zone.inner_text()
        check('Before a tape is chosen the garden says so, its zone keeps its typed flow and its run its gallons',
              'Typed flow' in text and '0.6 gal' in text and abs(gallons_of('h0-run') - 38.4) < 1e-9, text)
        hook('zn-tape').click()
        page.locator('[data-hook=zn-tape-row][data-tape=fc-12-022]').click()
        untouched = js("!LRFApp.state.plan.lrfNext.waterFeed.setups")
        steps = js('LRFApp.state.undo.length')
        hook('zn-use').click()
        asked = zone.inner_text()
        flow_was = js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow || null")
        check('Taking a tape asks once about the garden\'s past waterings, with their gallons before and after (two of them, the metered one keeping its 50 gal: 88 → 71), and has changed none',
              untouched and all(x in asked for x in ('2 past waterings', '88 gal', '71 gal')) and flow_was is None and abs(gallons_of('h0-run') - 38.4) < 1e-9, asked)
        check('…and says how many it can\'t work out again: last year\'s, when nothing was planted there (#142)', '1 other' in asked, asked)
        press(hook('zn-past-leave'))
        left = gallons_of('h0-run')
        setup = js("LRFApp.state.plan.lrfNext.waterFeed.setups?.['g-h0-tunnel'] || null")
        check('No answer changes nothing: the garden holds its tape and its past waterings their gallons', bool(setup) and setup['tape'] == 'fc-12-022' and left == gallons_of('h0-run') and abs(left - 38.4) < 1e-9
              and js('LRFApp.state.undo.length') == steps + 1, [setup, left])
        again = past_of('g-h0-tunnel')
        fix_past()
        stored = js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow || null")
        check('They can be fixed later, in one step: its past run stores its flow from the bed planted that day (0.352 gal a minute, 21.12 gal)',
              '2 past waterings' in again and abs(gallons_of('h0-run') - 21.12) < 1e-9
              and bool(stored) and abs(stored['gpm'] - 0.352) < 1e-9 and stored.get('tape') == 'fc-12-022' and stored.get('rated') == 0.22 and stored.get('factor') == 1
              and js('LRFApp.state.undo.length') == steps + 2, [again, stored])
        set_up('g-h0-tunnel')
        text = zone.inner_text()
        check('The zone\'s own figure is what the valve gives with every bed on, the open one with its neighbor\'s lines (0.7 gal a minute), and it says so',
              '0.7 gal' in text and '1 open bed' in text and 'null' not in text and 'undefined' not in text and 'NaN' not in text, text)
        prev = js("""(() => { const W = LRFWaterFeed, b = LRFApp.state.plan.lrfNext.waterFeed, g = W.groups(b, 'run').find(x => x.chosen.id === 'h0-run-prev');
          return { flow: !!b.reports['h0-run-prev'].flow, ...W.water(g) }; })()""")
        check('Last year\'s run keeps its typed rate\'s 38.4 gal estimated, with no flow put on it (#142)',
              prev['flow'] is False and prev['basis'] == 'Estimated' and abs(prev['gallons'] - 38.4) < 1e-9, prev)
        metered = js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run-metered'].flow || null")
        check('A metered run gets its shares by bed when the tape is taken, and keeps its meter\'s gallons',
              bool(metered) and abs(metered['beds']['h0-bed-1'] - 0.352) < 1e-9 and gallons_of('h0-run-metered') == 50, metered)
        rows = ledger_rows()
        check('The ledger by bed: bed T1 had 0.55 in over its share of the floor (21.12 gal estimated and 50 gal metered over a sixth of 1,248 sq ft); the garden\'s row 0.09 in over the floor',
              any(r.startswith('Bed T1') and '0.55' in r for r in rows) and any(r.startswith('Garden') and '0.09' in r for r in rows), rows)
        # a change to the plan leaves the stored run; only the grower's yes works it out again, shown first
        js("LRFApp.updatePlanting('h0-pepper', { tapeLines: 2, tapeLinesAt: LRFApp.planYear() + '-07-01T10:00:00.000Z' }, 'Lines')")
        js(f"""(() => {{ const b = LRFApp.state.plan.lrfNext.waterFeed, r = b.reports['h0-run'];
          const odd = {{ ...r, id: 'h0-run-old', job: JSON.stringify(['h0-zone', '{year}-07-13T12:00:00.000Z']), at: '{year}-07-13T12:00:00.000Z', flow: {{ ...r.flow, tape: 'fc-12-045', rated: 0.45 }} }};
          return LRFApp.saveWaterFeed({{ ...b, reports: {{ ...b.reports, [odd.id]: odd }} }}, 'A run recorded on another device on the old tape'); }})()""")
        ledger_said = ledger().locator('[data-hook=wf-flow-status]')
        check('The ledger\'s note says it too, and that it counts runs of all years', ledger_said.count() == 1 and '1 past run worked with a tape or pressure that is not this garden’s now' in ledger_said.inner_text()
              and 'In all years' in ledger_said.inner_text(), ledger_said.count() and ledger_said.inner_text())
        check('Changing a planting\'s lines later leaves the stored run as it was',
              abs(js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow.gpm") - 0.352) < 1e-9)
        again = past_of('g-h0-tunnel')
        check('More about it shows what working them out again would do, and changes nothing until it is asked for',
              '3 past waterings' in again and '92 gal' in again and '71 gal' in again
              and abs(js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow.gpm") - 0.352) < 1e-9, again)
        fix_past()
        check('Fixed, the runs are worked again from the plantings as they now stand, with the garden\'s tape: nothing is left to say',
              abs(js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow.gpm") - 0.176) < 1e-9 and js("LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run-old'].flow.tape") == 'fc-12-022'
              and ledger().locator('[data-hook=wf-flow-status]').count() == 0 and past_of('g-h0-tunnel') == '')
        # #142: two reports of one watering that carry different flows: held for the grower to pick, never the first entered
        js(f"""(() => {{ const b = LRFApp.state.plan.lrfNext.waterFeed, r = b.reports['h0-run-metered'];
          const other = {{ ...r, id: 'h0-run-metered-b', entered: '{year}-07-15T13:30:00.000Z', flow: {{ ...r.flow, gpm: 0.5, beds: {{ 'h0-bed-1': 0.5, 'h0-bed-4': 0 }} }} }};
          return LRFApp.saveWaterFeed({{ ...b, reports: {{ ...b.reports, [other.id]: other }} }}, 'The metered run, reported on another device with another flow'); }})()""")
        group = "LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed, 'run').find(g => g.reports.some(r => r.id === '{}'))"
        rows = ledger_rows()
        held = js(f"(g => ({{ gallons: LRFWaterFeed.water(g).gallons, review: g.unsettled.length }}))({group.format('h0-run-metered-b')})")
        check('A metered watering whose two reports carry different flows keeps its 50 gal and is listed for review; bed T1\'s share reads Unknown until picked, the garden\'s row stands',
              held == {'gallons': 50, 'review': 1} and any(r.startswith('Bed T1') and r.split('\t')[1] == 'Unknown' for r in rows)
              and any(r.startswith('Garden') and r.split('\t')[1] != 'Unknown' for r in rows), [held, rows])
        def pick(words):
            js("LRFApp.setView('water'); LRFWaterView.openGarden('g-h0-tunnel')")
            row = page.locator('[data-hook=gw-entry]').filter(has_text='disagree')
            if page.locator('.np-w-entry[data-open=true]').count() == 0:
                row.first.click()
            offered = page.locator('[data-hook=gw-accept]').all_inner_texts()
            page.locator('[data-hook=gw-accept]').nth(next((i for i, x in enumerate(offered) if words in x), 0)).click()   # what each says is checked by the caller
            return offered
        offered = pick('0.176')
        check('Its entry shows each report\'s tape flow, for the grower to pick', len(offered) == 2 and '0.176 gal/min' in offered[0] and '0.5 gal/min' in offered[1], offered)
        picked = js(f"(g => ({{ review: g.unsettled.length, bed: LRFWaterFeed.runBeds ? LRFWaterFeed.runBeds(g)[0].gpm : null }}))({group.format('h0-run-metered-b')})")
        check('Picked, it is settled and its beds are shared by the report picked', picked['review'] == 0 and picked['bed'] is not None and abs(picked['bed'] - 0.176) < 1e-9, picked)
        js(f"""(() => {{ const b = LRFApp.state.plan.lrfNext.waterFeed, r = b.reports['h0-run'];
          const other = {{ ...r, id: 'h0-run-b', entered: '{year}-07-15T13:30:00.000Z', flow: {{ ...r.flow, gpm: 0.352, beds: {{ 'h0-bed-1': 0.352, 'h0-bed-4': 0 }} }} }};
          return LRFApp.saveWaterFeed({{ ...b, reports: {{ ...b.reports, [other.id]: other }} }}, 'The run, reported on another device with another flow'); }})()""")
        held = js(f"(g => ({{ ...LRFWaterFeed.water(g), listed: LRFWaterFeed.runSummary([g]).reviews.length }}))({group.format('h0-run-b')})")
        check('Two reports of one unmetered watering with different tape flows are held: its gallons are not counted, and it is listed for review',
              held == {'gallons': None, 'basis': 'Conflicting tape flow', 'listed': 1}, held)
        pick('21')
        page.wait_for_timeout(100)
        picked = js(f"LRFWaterFeed.water({group.format('h0-run-b')})")
        check('Picked in review, it counts on the report picked (0.352 gal/min: 21.12 gal)', picked['basis'] == 'Estimated' and picked['gallons'] is not None and abs(picked['gallons'] - 21.12) < 1e-9, picked)
        page.keyboard.press('Escape')
        # recording a watering: the flow on the run's own day, stored on it
        page.locator('[data-hook=gw-close]').click()
        water(page, 'Irrigation')
        page.locator('#wfWrap').get_by_label('Garden', exact=True).select_option('g-h0-tunnel')
        card = Watering(page, opener='[data-hook=wf-run]')
        card.minutes(60)
        card.started(f'{year}-04-20T08:00')
        gal = card.text().split(' gal\n')[0].split('\n')[-1]
        check('The card works the gallons out from the flow on the run\'s own day (April: three-line radishes, 0.264 gpm on the 0.22 tape), not today\'s (0.176)', gal == '16', card.text())
        card.started(f'{year}-01-10T08:00')
        check('On a day with nothing in the ground it works out no gallons, never 0, and says so', 'not known' in card.text() and 'Nothing was planted' in card.text(), card.text())
        card.minutes(30)
        card.save()
        card.close()
        kept = js("Object.values(LRFApp.state.plan.lrfNext.waterFeed.reports).find(r => r.at && r.at.startsWith(LRFApp.planYear() + '-01-10')) || null")
        check('Saved, that run keeps its typed rate and stores its flow as unknown, with the reason: its gallons are unknown',
              bool(kept) and kept.get('rate') == 0.64 and bool(kept.get('flow')) and kept['flow']['gpm'] is None and 'Nothing was planted' in kept['flow'].get('why', ''), kept)
        # a metered watering stores its flow too, for its shares by bed
        card = Watering(page, opener='[data-hook=wf-run]')
        card.gallons(40)
        card.started(f'{year}-07-15T06:00')
        card.more()
        card.fill('gw-ran', 45)
        card.save()
        card.close()
        met = js("Object.values(LRFApp.state.plan.lrfNext.waterFeed.reports).find(r => r.meter === 40) || null")
        check('A metered watering recorded on the form stores its flow for its shares by bed, and its gallons stay the meter\'s',
              bool(met) and bool(met.get('flow')) and abs(met['flow']['beds']['h0-bed-1'] - 0.176) < 1e-9 and not met.get('estimated'), met)
        page.keyboard.press('Escape')
        # a garden with no zones yet, and no soil bed for a tape to lie on
        set_up('g-h0-bench')
        bare = zone.inner_text()
        check('A garden with no zones opens on a new one, with no stray word', 'No bed yet' in bare and not any(x in bare for x in ('null', 'undefined', 'NaN')), bare)
        check('The Fertility lens\'s Season board shows the garden\'s water and feed by bed and week', ledger().count() == 1)
        # another maker's tape is typed once, then it is the one chosen
        set_up('g-h0-tunnel')
        hook('zn-tape').click()
        makers = hook('zn-tape-row').count()
        hook('zn-another').click()
        for name, value in [('zn-part-name', 'Own tape'), ('zn-part-spacing', '8'), ('zn-part-gpm', '0.5'), ('zn-part-psi', '8'), ('zn-part-exponent', '0.5'), ('zn-part-minPsi', '4'), ('zn-part-maxPsi', '12')]:
            hook(name).fill(value)
        hook('zn-part-add').click()
        own = js("Object.values(LRFApp.state.plan.lrfNext.waterFeed.tapes || {}).find(t => t.name === 'Own tape')?.id || null")
        chosen = page.locator('[data-hook=zn-tape-row][aria-pressed=true]')
        check('Another maker\'s tape joins the list and is the one chosen', bool(own) and hook('zn-tape-row').count() == makers + 1 and chosen.count() == 1 and chosen.get_attribute('data-tape') == own, [own, makers])
        other = js("JSON.stringify(LRFApp.state.plan.lrfNext.waterFeed.reports)")
        press(hook('zn-use-farm'))
        press(hook('zn-past-leave'))
        farm = js("(b => [b.standard?.tapes, b.setups['g-h0-tunnel'].tape, JSON.stringify(b.reports)])(LRFApp.state.plan.lrfNext.waterFeed)")
        check('Used for the whole farm, it is this garden\'s and the usual one from now on; past waterings stand', farm == [own, own, other], farm[:2])
        js("(b => LRFApp.saveWaterFeed({ ...b, standard: { ...b.standard, tapes: 'fc-12-034' }, setups: { ...b.setups, 'g-h0-tunnel': { ...b.setups['g-h0-tunnel'], tape: 'fc-12-022' } } }, 'Back to the makers\\' tape'))(LRFApp.state.plan.lrfNext.waterFeed)")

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
        unplanted = ledger().locator('[data-hook=wf-ledger-unplanted]')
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
        rows = ledger_rows()
        check('After a recorded bed is deleted, its share stands as "A bed since removed" and the remaining bed is not Unknown (#142 item 3)',
              any(r.startswith('Bed T1') and r.split('\t')[1] != 'Unknown' for r in rows)
              and any(r.startswith('A bed since removed') and 'gal' in r for r in rows)
              and not any('h0-bed-3' in r for r in rows), rows)
        past_of('g-h0-tunnel')
        fix_past()
        rows_after = ledger_rows()
        check('Working past waterings again after a bed is deleted keeps the removed bed\'s share and the remaining bed standing (#142 item 3)',
              any(r.startswith('Bed T1') and r.split('\t')[1] != 'Unknown' for r in rows_after)
              and any(r.startswith('A bed since removed') and 'gal' in r for r in rows_after), rows_after)
        page.keyboard.press('Escape')

        # item 4: a garden setup naming a tape no longer on the list
        js("""(() => {
          const b = LRFApp.state.plan.lrfNext.waterFeed;
          return LRFApp.saveWaterFeed({ ...b, setups: { ...b.setups, 'g-h0-tunnel': { gardenId: 'g-h0-tunnel', tape: 'missing-tape-id' } } }, 'Setup with missing tape');
        })()""")
        ledger_miss = ledger().locator('[data-hook=wf-flow-status]').all_inner_texts()
        set_up('g-h0-tunnel')
        missing = zone.inner_text()
        check('A setup naming a missing tape says so on Set up a zone and in the ledger instead of "worked with another tape" (#142 item 4)',
              'isn’t on the list any more' in missing and len(ledger_miss) == 1 and 'missing from the list' in ledger_miss[0]
              and 'not this garden’s now' not in ledger_miss[0], [missing, ledger_miss])
        hook('zn-tape').click()
        check('Its list then opens on the farm\'s usual tape (#142 item 4)', page.locator('[data-hook=zn-tape-row][aria-pressed=true]').get_attribute('data-tape') == 'fc-12-034')

        # item 1: a garden with no tape whose runs still carry an earlier tape's flow
        js("""(() => {
          const b = LRFApp.state.plan.lrfNext.waterFeed;
          const setups = { ...b.setups };
          delete setups['g-h0-tunnel'];
          return LRFApp.saveWaterFeed({ ...b, setups }, 'Tape cleared on another device');
        })()""")
        ledger_none = ledger().locator('[data-hook=wf-flow-status]').all_inner_texts()
        again = past_of('g-h0-tunnel')
        check('With no tape chosen, Set up a zone and the ledger still say which past waterings are on an earlier tape (#142 item 1)',
              'past watering' in again and len(ledger_none) == 1 and 'earlier tape' in ledger_none[0], [again, ledger_none])
        steps = js('LRFApp.state.undo.length')
        fix_past()
        check('Fixed, they go back to their typed flow in one step, and nothing is left to say (#142 item 1)',
              js('LRFApp.state.undo.length') == steps + 1 and past_of('g-h0-tunnel') == '' and ledger().locator('[data-hook=wf-flow-status]').count() == 0
              and js("!LRFApp.state.plan.lrfNext.waterFeed.reports['h0-run'].flow"))

        check('No script error on the way', not errors, errors)
        browser.close()
finally:
    server.shutdown()
    print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed}), flush=True)
