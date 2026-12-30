"""Greenhouses, Towers, Crates and pots, and Nursery left out on the farm's page (#355, #1382), on the made-up farm in a real browser.

Off, no screen speaks of a tower, a crate, a container or rockwool, nor names a garden or container type that only they hold, and
with Greenhouses off none names a house or a tunnel, and with Nursery off none names the nursery or a bench. Nothing is deleted or changed, an edit made while they are hidden does not
reach them, and switched on again every record is back. On a plan that holds no switch all read on. A switch says the dollars that
go before it is pressed, nothing is in the plan until the key that names it, and the pages then say what the switch said.
usage: python3 -I features_check.py <app-dir>
"""
import functools
import http.server
import json
import re
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed, farm_page, feature, on_timeline


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed = [], []
WORDS = r'\b(towers?|crates?|containers?|rockwool)\b'
# the records the switch must never touch: the farm's ground, its plantings, its container types, its seed and its benches
RECORDS = "JSON.stringify(['gardens', 'beds', 'plantings', 'containers', 'seedInventory', 'nursery', 'liveTrayPlans', 'varieties'].map(k => LRFApp.state.plan[k] ?? null))"
# the spaces and plantings the two switches hide, as records, by the engine's own tests
HIDDEN = """(() => { const e = LRFApp.state.engine, p = LRFApp.state.plan, hid = b => !!b && (e.isTower(b) || e.isCt(b));
  const beds = p.beds.filter(hid), ids = new Set(beds.map(b => b.id));
  return JSON.stringify({ beds, plantings: p.plantings.filter(x => ids.has(x.bedId)), containers: p.containers || [] }); })()"""
# the same of what Edit layout holds before it is saved
WAITING = lambda js: js.replace('LRFApp.state', 'LRFMapEdit.now()')


def check(label, result, detail=None):
    (passed if result else failed).append(label)
    if not result and detail is not None:
        print('   ', label, '::', str(detail)[:900], file=sys.stderr)


try:
    with sync_playwright() as pw:
        browser = as_typed(pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']))
        page = browser.new_page(viewport={'width': 1480, 'height': 900}, timezone_id='UTC')
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        page.wait_for_timeout(400)
        farm = page.evaluate("""(() => { const e = LRFApp.state.engine, p = e.plan, hid = b => e.isTower(b) || e.isCt(b);
          const gardens = p.gardens.filter(g => { const bs = p.beds.filter(b => b.gardenId === g.id); return bs.length && bs.every(hid); }).map(g => g.name);
          const beds = p.beds.filter(hid), ids = new Set(beds.map(b => b.id));
          return { names: gardens.concat((p.containers || []).map(c => c.name)), hiddenBeds: beds.length, hiddenPlantings: p.plantings.filter(x => ids.has(x.bedId)).length,
            crops: [...new Set(p.plantings.filter(x => ids.has(x.bedId)).map(x => x.cropId))].slice(0, 4),
            varieties: [...new Set(p.plantings.filter(x => ids.has(x.bedId)).map(x => x.varietyId).filter(Boolean))].slice(0, 4) }; })()""")
        said = re.compile(WORDS + '|' + '|'.join(re.escape(n) for n in farm['names']), re.I)

        def words(where, wait=350):
            """Every line of words on the page and every hint a visible control carries that speaks of the hidden parts."""
            page.wait_for_timeout(wait)
            text = page.evaluate("""(() => { const parts = [document.body.innerText];
              for (const el of document.querySelectorAll('[title], [aria-label]')) { if (el.closest('[hidden]') || !el.getClientRects().length) continue; parts.push(el.getAttribute('title') || '', el.getAttribute('aria-label') || ''); }
              return parts.join('\\n'); })()""")
            # the switch's own answer (its toast, Undo's label, the save state) names the part, as it must; Find gives back the word that was typed
            return [where + ': ' + line.strip()[:140] for line in text.split('\n') if said.search(line) and not re.search(r'switched o(n|ff)|Nothing in the plan matches|Ask Scout about “', line)]

        def view(name):
            page.evaluate(f"LRFApp.setView('{name}')")

        def map_spaces():
            view('map')
            page.evaluate("LRFMapPage.whenReady()")
            return page.evaluate("LRFMapPage.lay().gardens.reduce((n, g) => n + g.beds.length + (g.holds || []).length, 0)")

        def switch(key, on):
            feature(page, key, on)
            page.wait_for_timeout(250)

        records, hidden, spaces_on = page.evaluate(RECORDS), page.evaluate(HIDDEN), map_spaces()
        tasks_on = page.evaluate('LRFSowView.tasks().length')
        # a sowing day that holds rockwool sheets, with plug trays beside them where the farm has one
        wool_day = page.evaluate("""(() => { const list = LRFSowView.figures().list, wool = new Set(list.filter(l => l.kind === 'rockwool').map(l => l.date));
          const both = list.filter(l => l.kind === 'plugs' && wool.has(l.date)).map(l => l.date);
          return both[0] || [...wool][0] || null; })()""")
        # the day's printed sheet: the sowings on it, and how many of that day's sowings are only for a hidden space (by the engine's tests)
        SHEET_ROWS = f"""(() => {{ LRFPaper.prepare(host => LRFNurserySheet.draw(host, 'drawn', ['{wool_day}']));
          return new Set([...document.querySelectorAll('#printSheet [data-line]')].map(x => x.dataset.line)).size; }})()"""
        sheet_on = page.evaluate(SHEET_ROWS)
        sheet_hidden = page.evaluate(f"""(() => {{ const e = LRFApp.state.engine;
          const hid = m => {{ const b = m.p.bedId && e.bedOf(m.p.bedId); return !!b && (e.isTower(b) || e.isCt(b)); }};
          return LRFSowView.figures().list.filter(l => l.kind !== 'direct' && !l.skipped && l.date === '{wool_day}' && l.members.every(hid)).length; }})()""")
        check('On a plan that holds no switch, Towers and Crates and containers read on, and the map draws every space',
              page.evaluate("LRFApp.feature('towers') && LRFApp.feature('crates')") is True and spaces_on > 0 and farm['hiddenBeds'] > 0,
              {'spaces': spaces_on, 'farm': farm})
        farm_page(page)
        offered = page.evaluate("[...document.querySelectorAll('[data-hook=feature-row]')].map(r => r.dataset.feature + ':' + r.dataset.on).join()")
        check('The farm’s page offers Towers and Crates and pots, both on', 'towers:true' in offered and 'crates:true' in offered, offered)

        switch('towers', False)
        switch('crates', False)
        check('Switched off in Features, both read off and the plan says so; nothing else in it moved',
              page.evaluate("LRFApp.state.plan.settings.features.towers === false && LRFApp.state.plan.settings.features.crates === false") and page.evaluate(RECORDS) == records)

        # ── every screen, with both off ──
        spaces_off = map_spaces()
        seen = words('map')
        view('map')
        page.evaluate('LRFMapEdit.open({})')
        seen += words('edit layout')
        page.locator('#leNew').click()
        seen += words('new garden')
        check('Off, the map draws none of their spaces and Edit layout offers no pots or crates for a new garden',
              spaces_off == spaces_on - farm['hiddenBeds'] and not seen and page.evaluate("!![...document.querySelectorAll('#gmKind button')].length && !document.getElementById('gmPots')"), {'spaces': [spaces_on, spaces_off], 'words': seen})
        page.locator('#gmCancel').click()

        # an edit made while they are hidden: every space Edit layout can pick, nudged and undone; the hidden ones are never picked
        page.evaluate("LRFMapEdit.open && !LRFMapEdit.on() && LRFMapEdit.open()")
        page.locator('#map').click(position={'x': 5, 'y': 5})
        page.keyboard.press('Control+a')
        picked = page.evaluate("LRFMapEdit.picked().length")
        page.keyboard.press('ArrowRight')
        page.wait_for_timeout(900)
        moved = page.evaluate(WAITING(RECORDS)) != records and page.evaluate(RECORDS) == records
        check('Off, picking every space in Edit layout and moving them leaves every tower and crate where it was',
              picked == spaces_off and moved and page.evaluate(WAITING(HIDDEN)) == hidden, {'picked': picked, 'spaces': spaces_off, 'moved': moved})
        page.evaluate("LRFMapEdit.save()")
        page.wait_for_timeout(300)
        saved = page.evaluate(RECORDS) != records and page.evaluate(HIDDEN) == hidden
        page.evaluate("LRFApp.undo()")
        page.wait_for_timeout(300)
        page.evaluate("LRFMapEdit.on() && LRFMapEdit.close(true)")
        check('Saved, the hidden ones are still where they were; undone, the farm is as it was', saved and page.evaluate(RECORDS) == records)

        # soil bed Grown in options follow Water and feed (Grow bags) and Crates and containers (Containers) (#912)
        soil_bed = page.evaluate("LRFApp.state.plan.beds.find(b => b.active !== false && LRFApp.state.engine.isSoilBed(b))?.id")
        media_undo0 = page.evaluate("LRFApp.state.undo.length")
        page.evaluate("id => { LRFMapEdit.open(); LRFMapEdit.pick([id]); }", soil_bed)
        page.wait_for_timeout(150)
        page.locator('#leMore').click()   # what a bed is grown in is one press away
        crates_off_seen = words('edit layout soil bed (crates off)', 100)
        crates_off_btns = page.evaluate("[...document.querySelectorAll('#leMedia button')].map(b => b.dataset.value)")
        if page.locator('#leMediaBag').count():
            page.locator('#leMediaBag').click()
            page.wait_for_timeout(150)
        bag_before_off = page.evaluate("id => LRFMapEdit.now().engine.bedOf(id)?.media ?? null", soil_bed)
        page.evaluate("LRFApp.setFeature('water', false)")   # as another device would: the farm's page is not over the map
        page.wait_for_timeout(150)
        both_off_seen = words('edit layout soil bed (water and crates off)', 100)
        both_off_panel = page.evaluate("[...document.querySelectorAll('#layoutPanel .np-lay-more')].map(el => el.innerText).join(' ')")   # what can be set; the line of what waits still says what was
        both_off_field = page.locator('#leMedia').count()
        both_off_bag = page.evaluate("id => LRFMapEdit.now().engine.bedOf(id)?.media ?? null", soil_bed)
        set_con_off = page.evaluate("LRFMapEdit.setMedia('container')")
        page.evaluate("LRFApp.setFeature('crates', true)")
        page.wait_for_timeout(150)
        water_off_btns = page.evaluate("[...document.querySelectorAll('#leMedia button')].map(b => b.dataset.value)")
        water_off_pressed = page.evaluate("[...document.querySelectorAll('#leMedia button[aria-pressed=\"true\"]')].map(b => b.dataset.value)")
        water_off_bag = page.evaluate("id => LRFMapEdit.now().engine.bedOf(id)?.media ?? null", soil_bed)
        if page.locator('#leMediaContainer').count():
            page.locator('#leMediaContainer').click()
            page.wait_for_timeout(150)
        page.evaluate("LRFApp.setFeature('crates', false)")
        page.wait_for_timeout(150)
        set_bag_off = page.evaluate("LRFMapEdit.setMedia('bag')")
        con_kept_hidden = page.locator('#leMedia').count() == 0 and page.evaluate("id => LRFMapEdit.now().engine.bedOf(id)?.media ?? null", soil_bed) == 'container'
        page.evaluate("LRFApp.setFeature('crates', true)")
        page.wait_for_timeout(150)
        con_restored = page.evaluate("id => ({ media: LRFMapEdit.now().engine.bedOf(id)?.media ?? null, pressed: (document.querySelector('#leMedia [aria-pressed=\"true\"]') || {}).dataset?.value ?? null })", soil_bed)
        page.evaluate(f"LRFMapEdit.drop(); LRFMapEdit.close(true); while (LRFApp.state.undo.length > {media_undo0}) LRFApp.undo()")
        page.wait_for_timeout(200)
        check('In Edit layout, Grown in gates Grow bags on Water and feed and Containers on Crates and containers, hides when only Soil remains, and keeps saved bed media untouched',
              bool(soil_bed)
              and not crates_off_seen and crates_off_btns == ['soil', 'bag']
              and bag_before_off == 'bag'
              and both_off_panel and not both_off_seen and both_off_field == 0
              and not re.search(r'\b(grow bags?|containers?|grown in)\b', both_off_panel, re.I)
              and both_off_bag == 'bag' and set_bag_off is False and set_con_off is False
              and water_off_btns == ['soil', 'container'] and water_off_pressed == []
              and water_off_bag == 'bag'
              and con_kept_hidden
              and con_restored == {'media': 'container', 'pressed': 'container'}
              and page.evaluate("LRFApp.feature('water') && !LRFApp.feature('crates') && !LRFApp.feature('towers')")
              and page.evaluate(RECORDS) == records,
              {'bed': soil_bed, 'cratesOff': [crates_off_btns, crates_off_seen], 'bothOff': [both_off_field, both_off_bag, both_off_seen, set_bag_off, set_con_off],
               'waterOff': [water_off_btns, water_off_pressed, water_off_bag], 'conKept': con_kept_hidden, 'conRestored': con_restored})

        # temporary mixed garden (soil beds + hidden crate + ground) to verify carriage, shrink refusal, and hidden overlap wording
        mix = page.evaluate("""(() => {
          const A = LRFApp, G = LRFMapGeo, M = LRFMap, e = A.state.engine, g = e.plan.gardens.find(x => x.id === 'g-new-ground');
          const beds = e.plan.beds.filter(b => b.gardenId === g.id && b.active !== false).sort((a, b) => +a.bed - +b.bed);
          const shapes = beds.map(b => M.shapeOf(b.id)), fpp = M.feetPerPx();
          const at = G.nextInRow(shapes, 1.5 / fpp);
          const crate = { id: 'tmp-mixed-crate', bed: 'Temp Crates', gardenId: g.id, type: 'CT', orient: 'EW', w: 0, l: 0, note: '', active: true, ct: 'ct_crate', count: 2, px: { x: Math.round(at.x * 100) / 100, y: Math.round(at.y * 100) / 100, rot: 0 } };
          const box = G.boxAll(shapes, 0), bedHalfW = (box.u1 - box.u0) * fpp / 2, bedL = (box.v1 - box.v0) * fpp;
          const cx = (box.u0 + box.u1) / 2, cy = (box.v0 + box.v1) / 2;
          const halfNeed = Math.abs(crate.px.x - cx) * fpp + 2;
          const ground = { x: Math.round(cx * 100) / 100, y: Math.round(cy * 100) / 100, rot: 0, w: Math.round((Math.max(bedHalfW, halfNeed) * 2 + 2) * 100) / 100, l: Math.round((bedL + 4) * 100) / 100 };
          const undo0 = A.state.undo.length;
          const ok = A.commit('Temp mixed garden', [{ kind: 'bed', before: null, after: crate }, { kind: 'garden', before: g, after: { ...g, ground } }]);
          return { ok, undo0, lastId: beds[beds.length - 1].id, bedCount: A.state.plan.beds.length, shrinkW: Math.round((bedHalfW * 2 + 2) * 100) / 100 };
        })()""")
        page.wait_for_timeout(120)
        crate_hid = page.evaluate("!LRFMap.shapeOf('tmp-mixed-crate')")
        mix_snap = """(() => { const p = LRFMapEdit.now().plan, g = p.gardens.find(x => x.id === 'g-new-ground'), b = p.beds.find(x => x.id === 'new-ground-1'), c = p.beds.find(x => x.id === 'tmp-mixed-crate');
          return { gx: g?.ground?.x ?? null, gw: g?.ground?.w ?? null, bx: b?.px?.x ?? null, cx: c?.px?.x ?? null }; })()"""
        page.evaluate("LRFMapEdit.open()")
        mix0 = page.evaluate(mix_snap)
        moved_together, shrink_gw, shrink_toast, beds_after_add, add_toast = False, None, '', None, ''
        if mix['ok'] and mix0['cx'] is not None and mix0['gx'] is not None:
            page.evaluate("LRFMapEdit.pickGarden('g-new-ground')")
            page.wait_for_timeout(100)
            page.keyboard.press('Shift+ArrowRight')
            page.wait_for_timeout(750)
            mix1 = page.evaluate(mix_snap)
            page.evaluate("LRFMapEdit.undo()")
            page.wait_for_timeout(100)
            mix2 = page.evaluate(mix_snap)
            moved_together = (
                mix1['cx'] is not None and mix1['gx'] is not None and mix2['cx'] is not None and mix2['gx'] is not None
                and mix1['bx'] > mix0['bx'] + 1
                and abs((mix1['gx'] - mix0['gx']) - (mix1['bx'] - mix0['bx'])) < 0.2
                and abs((mix1['cx'] - mix0['cx']) - (mix1['bx'] - mix0['bx'])) < 0.2
                and abs(mix2['gx'] - mix0['gx']) < 0.2
                and abs(mix2['bx'] - mix0['bx']) < 0.2
                and abs(mix2['cx'] - mix0['cx']) < 0.2
            )
            page.evaluate("LRFMapEdit.pickGarden('g-new-ground'); LRFMapEdit.setOdd(true)")
            page.wait_for_timeout(100)
            if page.locator('#leGroundWIn').count():
                page.locator('#leGroundWIn').fill(str(mix['shrinkW']))
                page.locator('#leGroundWIn').dispatch_event('change')
                page.wait_for_timeout(100)
            shrink_gw = page.evaluate("LRFMapEdit.now().plan.gardens.find(x => x.id === 'g-new-ground')?.ground?.w ?? null")
            shrink_toast = page.evaluate("(document.getElementById('toast') || {}).innerText || ''")
            page.evaluate(f"LRFMapEdit.pick(['{mix['lastId']}'])")
            page.wait_for_timeout(100)
            page.evaluate(f"LRFMapEdit.addNext(['{mix['lastId']}'])")
            page.wait_for_timeout(100)
            beds_after_add = page.evaluate("LRFMapEdit.now().plan.beds.length")
            add_toast = page.evaluate("(document.getElementById('toast') || {}).innerText || ''")
        page.evaluate(f"LRFMapEdit.drop(); LRFMapEdit.close(true); while (LRFApp.state.undo.length > {mix['undo0']}) LRFApp.undo()")
        page.wait_for_timeout(120)
        check('In a mixed garden with Crates off, moving carries hidden crates and ground, shrinking past a hidden crate refuses, and add-next overlap avoids crate words',
              mix['ok'] and crate_hid and moved_together and shrink_gw == mix0['gw'] and bool(shrink_toast) and not said.search(shrink_toast)
              and beds_after_add == mix['bedCount'] and bool(add_toast) and not said.search(add_toast)
              and page.evaluate(RECORDS) == records and page.evaluate(HIDDEN) == hidden,
              {'ok': mix['ok'], 'hid': crate_hid, 'moved': moved_together, 'gw': [mix0['gw'], shrink_gw], 'shrinkToast': shrink_toast, 'addToast': add_toast})

        seen = []
        view('timeline')
        seen += words('timeline')
        filters = page.evaluate("[...document.querySelectorAll('[data-hook=tl-filter]')].map(b => b.dataset.tlFilter).join()")
        check('Off, the Timeline has no Towers or Crates group or filter', not seen and 'tower' not in filters and 'crate' not in filters, {'words': seen, 'filters': filters})

        view('sow')
        rows = page.evaluate("LRFSowView.tasks()")
        seen = words('tasks')
        mondays = page.evaluate("[...new Set(LRFSowView.tasks().map(t => LRFTrays.monday(t.due)))].sort()")
        for monday in mondays[::3][:16]:
            page.evaluate(f"LRFSowView.showWeek('{monday}')")
            seen += words('tasks ' + monday)
        kinds = {t['id'] for t in rows}
        check('Off, Tasks lists no tower seedlings, no crates moved out and no hidden place, week after week',
              not seen and 'rockwool' not in kinds and 'move' not in kinds and len(rows) < tasks_on, {'words': seen[:6], 'rows': [tasks_on, len(rows)]})
        sheet_all = page.evaluate("""(() => { const el = LRFPaper.lay(host => LRFWeekSheet.draw(host, 'week', [LRFSowView.where().week])); document.body.append(el);
          const text = el.innerText; el.remove(); return text; })()""")
        sheet_bad = ['tasks sheet: ' + line.strip()[:140] for line in sheet_all.split('\n') if said.search(line)]
        pick_seen, pick_bad = [], []
        if page.locator('[data-hook=task-pick]').count():
            page.evaluate('LRFSowView.harvestForm()')
            pick_seen = words('tasks record harvest', 100)
            pick_bad = [o for o in page.evaluate("[...document.querySelectorAll('dialog[open] select[aria-label=\"Harvest planting\"] option')].map(o => o.textContent)") if said.search(o)]
            page.keyboard.press('Escape')
            page.wait_for_timeout(80)
        check('Off, Tasks Record harvest and printed sheet say nothing of hidden spaces',
              not sheet_bad and not pick_seen and not pick_bad, {'sheet': sheet_bad[:4], 'seen': pick_seen[:4], 'opts': pick_bad[:4]})

        seen = []
        view('trays')
        for tab in ['week', 'benches', 'live', 'supplies', 'setup']:
            page.evaluate(f"LRFTraysView.setTab('{tab}')")
            seen += words('nursery ' + tab)
        check('Off, the Nursery has no tower seedlings, rockwool sheets or crates on its benches or among its supplies', not seen, seen[:6])
        bench_help_seen = []
        for idx in range(page.locator('[data-hook=bench-help]').count()):
            page.locator('[data-hook=bench-help]').nth(idx).click()
            bench_help_seen += words('nursery bench help ' + str(idx), 100)
            page.keyboard.press('Escape')
            page.wait_for_timeout(80)
        check('Off, On the unheated benches help says nothing of towers or crates', not bench_help_seen, bench_help_seen[:6])

        # a week after a day that holds rockwool: the benches drawn on Benches, then the trays of that day and the week's bench sheet
        was = page.evaluate("LRFEngine.d2s(LRFApp.state.date)")
        page.evaluate(f"LRFApp.setDate(LRFEngine.addDays(LRFEngine.s2d('{wool_day}'), 7))")
        page.evaluate("LRFTraysView.setTab('benches')")
        seen = words('nursery room, a week on')
        page.evaluate(f"LRFApp.setDate(LRFEngine.s2d('{was}'))")
        check('Off, the benches drawn hold no tower seedlings or crates in a week they stand there', not seen, seen[:6])
        page.evaluate(f"LRFTraysView.open('week'); LRFSowView.show('{wool_day}')")
        seen = words('nursery sow ' + str(wool_day))
        paper_text = page.evaluate(f"['drawn', 'page'].map(form => {{ LRFPaper.prepare(host => LRFNurserySheet.draw(host, form, ['{wool_day}'])); return [...document.querySelectorAll('#printSheet :is(b, span, small, h2, p)')].map(x => x.textContent).join('\\n'); }}).join('\\n')")
        seen += ['nursery sheet: ' + line.strip()[:140] for line in paper_text.split('\n') if said.search(line)]
        sheet_off = page.evaluate(SHEET_ROWS)
        check('Off, the Nursery’s trays and its printed sheet draw and count no rockwool sheet on a day that holds them',
              wool_day is not None and sheet_hidden > 0 and sheet_off == sheet_on - sheet_hidden and not seen,
              {'day': wool_day, 'sheet rows': [sheet_on, sheet_off, sheet_hidden], 'words': seen[:6]})

        seen = []
        view('assume')
        page.evaluate("LRFCropView.open('farm')")
        seen += words('crop data, every crop')
        for crop in list(dict.fromkeys([*farm['crops'], 'basil'])):
            page.evaluate(f"LRFCropView.open('{crop}')")
            seen += words('crop data ' + crop)
        page.evaluate("LRFCropView.check()")
        seen += words('crop data, check')
        check('Off, Crop data has no Towers place, no tower days, no rockwool and no crates', not seen, seen[:6])

        page.evaluate("LRFCropView.open('basil')")
        page.wait_for_timeout(120)
        th_opts, th_seen = [], []
        if page.locator('[data-hook="cd-add-product"]').count():
            page.locator('[data-hook="cd-add-product"]').click()
            th_seen = words('things add', 100)
            th_opts = page.evaluate("[...document.querySelectorAll('#thPlace option')].map(o => o.textContent)")
            page.keyboard.press('Escape')
            page.wait_for_timeout(80)
        page.evaluate("LRFCropCheck.open()")
        audit_seen = words('what differs', 120)
        page.keyboard.press('Escape')
        page.wait_for_timeout(80)
        view('timeline')
        page.wait_for_timeout(80)
        frost_does, season_seen = '', []
        on_timeline(page, '[data-hook="tl-strip"]', 200)   # the season strip is a choice of the Timeline's menu
        if page.locator('#seasonEdit').count():
            page.locator('#seasonEdit').click()
            season_seen = words('season dates', 120)
            if page.locator('#seasonDlg .fd-row[data-key="frostLast"] .fd-does').count():
                frost_does = page.locator('#seasonDlg .fd-row[data-key="frostLast"] .fd-does').inner_text()
            page.keyboard.press('Escape')
            page.wait_for_timeout(80)
        check('Off, the product window, what differs, and Farm dates say nothing of hidden towers or crates',
              not th_seen and not any('tower' in o.lower() for o in th_opts) and not audit_seen
              and not said.search(frost_does) and not season_seen,
              {'opts': th_opts, 'th': th_seen[:4], 'audit': audit_seen[:4], 'frost': frost_does, 'season': season_seen[:4]})

        seen = []
        for name in ['harvest', 'seeds', 'sowings', 'succession']:
            view(name)
            seen += words(name)
        for crop in farm['crops']:
            page.evaluate(f"LRFApp.setView('succession'); LRFSuccessions.page({{ cropId: '{crop}' }})")
            seen += words('successions ' + crop)
        for variety in farm['varieties']:
            page.evaluate(f"LRFApp.setView('seeds'); LRFSeeds.openVariety(LRFApp.state.engine.variety('{variety}'))")
            for row_key in ['days', 'details']:
                head_btn = page.locator(f'[data-row="{row_key}"] .sc-row-head[aria-expanded="false"]')
                if head_btn.count():
                    head_btn.first.click()
            seen += words('variety ' + variety)
            page.keyboard.press('Escape')
        for query in ['tower', 'crate', 'pot', farm['names'][0]]:
            page.evaluate("LRFApp.setView('map'); LRFFind.open()")
            page.keyboard.type(query)
            seen += words('find ' + query)
            page.keyboard.press('Escape')
        check('Off, the Forecast, Seeds, Successions and search say nothing of them', not seen, seen[:6])

        view('harvest')
        page.wait_for_timeout(120)
        hv = page.evaluate("""(() => { const sum = m => m.rows.reduce((n, r) => n + r.worth, 0), plan = LRFApp.state.plan;
          return { model: sum(LRFHarvestView.model()), kept: sum(LRFForecast.kept(LRFApp.state.engine, { year: LRFApp.planYear() })), full: sum(LRFForecast.build(LRFEngine.create({ ...plan, settings: { ...plan.settings, features: {} } }, LRFLibrary), { year: LRFApp.planYear() })) }; })()""")
        check('Off, the Forecast drops the towers’ and crates’ revenue still to come, and is the one forecast every page reads',
              abs(hv['model'] - hv['kept']) < 0.01 and hv['model'] < hv['full'], hv)

        view('succession')
        page.wait_for_timeout(120)
        su_seen = []
        if page.locator('[data-hook=succ-help]').count():
            page.locator('[data-hook=succ-help]').first.click()
            su_seen += words('successions help', 100)
            page.keyboard.press('Escape')
            page.wait_for_timeout(80)
        if page.locator('[data-hook=succ-new]').count():
            page.locator('[data-hook=succ-new]').first.click()
            su_seen += words('successions new', 100)
        su_undo0 = page.evaluate("LRFApp.state.undo.length")
        page.evaluate("""(() => { const before = (LRFApp.state.plan.lrfNext || {}).runs || [];
          const run = { id: 'tmp-tower-run', kind: 'tower', cropId: 'basil', gardenId: 'g-tower-line-a', by: 'beds', every: 14, from: '2027-05-01', to: '2027-06-15', datesFor: 'planting' };
          LRFApp.commit('Temp hidden run', [{ kind: 'own', key: 'runs', before: before.length ? before : null, after: [...before, run] }]);
          LRFSuccessions.render(); })()""")
        su_seen += words('successions with hidden run', 100)
        hidden_run_shown = page.locator('[data-hook=succ-run][data-run="tmp-tower-run"]').count()
        page.evaluate(f"while (LRFApp.state.undo.length > {su_undo0}) LRFApp.undo()")
        page.wait_for_timeout(100)
        check('Off, Successions help, tiles, and sidebar hide temporary tower runs cleanly',
              not su_seen and hidden_run_shown == 0 and page.evaluate(RECORDS) == records, {'seen': su_seen[:4], 'shown': hidden_run_shown})

        check('Hidden, every tower, crate, container type and their plantings are kept, record for record', page.evaluate(HIDDEN) == hidden and page.evaluate(RECORDS) == records)

        switch('towers', True)
        switch('crates', True)
        view('trays')
        page.evaluate("LRFTraysView.setTab('week')")
        check('Switched on again, every space is drawn, Tasks lists every row and the records are the very ones',
              map_spaces() == spaces_on and page.evaluate('LRFSowView.tasks().length') == tasks_on and page.evaluate(RECORDS) == records,
              {'spaces': [spaces_on, map_spaces()], 'tasks': [tasks_on, page.evaluate('LRFSowView.tasks().length')]})

        # ── Nursery: its page and its words go, what is sown and when stays, and no figure moves ──
        ALL_IN = "Math.round(LRFForecast.kept(LRFApp.state.engine, { year: LRFApp.planYear() }).rows.reduce((n, r) => n + r.worth, 0))"
        day = page.evaluate("LRFSowView.figures().list.find(l => l.kind === 'plugs' && !l.skipped).date")

        def sowings():
            """The rows of a day with trays to sow on Today, and the farm's revenue."""
            page.evaluate(f"LRFApp.setView('sow'); LRFSowView.show('{day}')")
            page.wait_for_timeout(250)
            return [page.evaluate("new Set([...document.querySelectorAll('#swWrap [data-line]')].filter(x => x.getClientRects().length).map(x => x.dataset.line)).size"), page.evaluate(ALL_IN)]

        def doors():
            return page.evaluate("""[...document.querySelectorAll('.np-words .np-word')].filter(w => !w.hidden).map(w => w.dataset.word).includes('nursery')
              || LRFFind.riverRoutes().some(r => /nursery/i.test(JSON.stringify([r.name, r.detail])))""")

        sown, door = sowings(), doors()
        switch('nursery', False)
        after, said_all = sowings(), said
        view('trays')
        page.wait_for_timeout(200)
        check('With Nursery left out its page cannot be opened and the bar and Find have no door to it', door and not doors() and page.evaluate('LRFApp.state.view') != 'trays', [door, doors(), page.evaluate('LRFApp.state.view')])
        check('With Nursery left out Today still lists every sowing of a tray day, and the revenue is the very one', sown[0] > 0 and after == sown, [sown, after])
        said, seen = re.compile(r'\b(nursery|bench(es)?)\b', re.I), []
        for name in ['map', 'sow', 'timeline', 'sowings', 'succession', 'fields', 'water', 'climate', 'harvest', 'pick', 'seeds', 'assume']:
            view(name)
            seen += words(name)
        started = page.evaluate("(() => { const e = LRFApp.state.engine; return e.plan.plantings.find(x => e.calc(x)?.sow && e.spaceKind(e.bedOf(x.bedId)) === 'bed'); })()")
        for name in ['map', 'timeline']:
            page.evaluate(f"LRFApp.setView('{name}'); LRFApp.select({{ type: 'planting', id: '{started['id']}' }})")
            seen += words(name + ', a bed’s card')
        page.evaluate('LRFApp.select(null)')
        page.evaluate(f"LRFCropView.open('{started['cropId']}')")
        for _ in range(page.locator('#cdSheet details:not([open]) > summary:visible').count()):
            page.locator('#cdSheet details:not([open]) > summary:visible').first.click()
        seen += words('a crop’s own page')
        check('With Nursery left out a crop’s page still sets the days of hardening off, which date a job on Today', page.locator('#cdSheet').get_by_label('Hardening off, days').is_visible())
        page.evaluate(f"LRFPaper.prepare(host => LRFWeekSheet.draw(host, 'week', ['{day}']))")
        seen += [f'the week’s sheet: {x}' for x in page.evaluate("document.getElementById('printSheet').textContent.match(/.{0,20}(nursery|bench).{0,20}/ig) || []")]
        check('With Nursery left out no page, crop or printed week speaks of the nursery or its benches', not seen, seen[:6])
        said = said_all
        switch('nursery', True)
        view('trays')
        page.wait_for_timeout(200)
        check('Nursery switched on again, its page opens and its benches, trays and records are the very ones', doors() and page.evaluate('LRFApp.state.view') == 'trays' and page.evaluate(RECORDS) == records)

        # ── the switches: in the middle of the season, so that some is picked and some is to come ──
        page.evaluate("while (LRFApp.state.undo.length) LRFApp.undo()")
        page.wait_for_timeout(600)   # undone, and kept so before the page is opened again on a day in July
        page.clock.set_fixed_time('2027-07-08T14:00:00Z')
        page.reload()
        page.wait_for_function('window.LRFApp?.state.ready')
        page.wait_for_timeout(400)
        farm_page(page)
        tile = lambda key: page.locator(f'[data-hook=feature-row][data-feature={key}]')
        money = lambda text: [int(x.replace(',', '')) for x in re.findall(r'\$([\d,]+)', text)]
        side = tile('greenhouses').locator('[data-hook=feature-switch]')
        before, undo0 = page.evaluate(ALL_IN), page.evaluate('LRFApp.state.undo.length')
        would = page.evaluate("['greenhouses', 'towers', 'crates'].map(k => Math.round(LRFForecast.goes(LRFApp.state.engine, k, LRFApp.today(), { year: LRFApp.planYear() }).worth))")
        said_first = [money(tile(k).inner_text()) for k in ['greenhouses', 'towers', 'crates', 'water', 'nursery']]
        check('Each switch carries the dollars that go before it is pressed, and a part no crop stands in carries none', all(would) and said_first == [[n] for n in would] + [[], []], [would, said_first])
        side.focus()
        page.keyboard.press('Enter')
        page.wait_for_timeout(200)
        goes = page.locator('[data-hook=parts-goes]').inner_text()
        waits = page.evaluate("LRFApp.feature('greenhouses')") and side.get_attribute('aria-checked') == 'false' and page.locator('[data-hook=parts-save]').inner_text() == 'Leave out greenhouses'
        check('Pressed, it only waits: what goes is said, the green key names it, the plan is as it was, and the switch keeps the focus',
              waits and page.evaluate('LRFApp.state.undo.length') == undo0 and money(goes)[0] == before and abs(before - money(goes)[1] - would[0]) <= 1 and side.evaluate('el => el === document.activeElement'), [waits, before, would, goes[:200]])
        page.evaluate("LRFApp.setView('assume')")
        page.locator('[data-hook=parts-stay]').click()
        stayed = page.evaluate('LRFApp.state.view') == 'farm' and side.get_attribute('aria-checked') == 'false'
        page.locator('[data-hook=parts-cancel]').click()
        check('Leaving the page with a switch waiting asks, Stay stays, and Cancel puts the switch back', stayed and side.get_attribute('aria-checked') == 'true' and page.evaluate("document.querySelector('[data-hook=parts-goes]').hidden"), stayed)

        # a house and a field each have a job due today, the house an open find of the farm walk; and some seed is short that only houses would sow
        page.evaluate("""(() => { const A = LRFApp, K = LRFWalkLog, S = A.state, at = '2027-07-05T12:00:00Z', on = '2027-07-05', due = '2027-07-08';
          const house = S.plan.gardens.find(g => g.name === 'House A').id, field = S.plan.gardens.find(g => g.type === 'field').id, code = Object.keys(LRFCore.PROBLEMS).find(c => !K.NOT_ASKED_AGAIN.includes(c));
          let book = K.problem(S.plan.lrfNext?.waterFeed || {}, house, on, { id: 'find-1', code, bedId: S.plan.beds.find(b => b.gardenId === house).id, severity: 'few', spot: K.SPOTS[0], at });
          for (const [id, gardenId, text] of [['job-1', house, 'Tie up the vines'], ['job-2', field, 'Mend the gate']]) book = K.task(book, { id, text, gardenId, due, date: on, at });
          A.saveWaterFeed(book, 'Farm walk'); })()""")
        only = page.evaluate("""(() => { const e = LRFApp.state.engine, house = p => LRFFeatures.partOf(e, e.bedOf(p.bedId)) === 'greenhouses';
          return LRFSeedLib.required(e, { today: LRFApp.today() }).rows.filter(r => r.variety && r.items.length && r.items.every(i => house(i.p))).map(r => r.variety.id); })()""")

        def work():
            page.evaluate("LRFApp.setView('sow'); LRFSowView.show(LRFApp.today())")
            page.wait_for_timeout(250)
            seen = page.locator('#swWrap').inner_text()
            page.locator('.np-today nav button', has_text='Rest of the farm').click()
            page.wait_for_timeout(250)
            seen += page.locator('#swWrap').inner_text()
            view('seeds')
            page.click('#sdWrap [data-filter=short]')
            page.wait_for_timeout(250)
            short = page.evaluate("ids => ids.filter(id => document.querySelector(`.np-sd-r[data-variety=\"${id}\"]`)).length", only)
            return ['Tie up the vines' in seen, 'House A' in seen, 'Mend the gate' in seen, short > 0]

        had = work()
        switch('greenhouses', False)
        kept = work()
        check('With Greenhouses left out, its jobs and finds are off Today and its seed is off the list of what is short; a field job stays', had == [True] * 4 and kept == [False, False, True, False], [had, kept])
        covered = page.evaluate("(() => { const e = LRFApp.state.engine, v = LRFApp.shows(); return e.plan.gardens.filter(g => !v.garden(g)).map(g => g.name); })()")
        left_in = money(goes)[1]
        said = re.compile(r'\b(greenhouses|climate|tunnels?|houses|each house|' + '|'.join(re.escape(n) for n in covered) + r')\b', re.I)   # the nursery's own heated benches are not Greenhouses
        seen = []
        for name in ['map', 'sow', 'timeline', 'sowings', 'succession', 'trays', 'fields', 'water', 'equipment', 'pests', 'harvest', 'pick', 'seeds', 'assume']:
            view(name)
            seen += words(name)
        page.evaluate("LRFCropView.open('farm')")
        seen += words('every crop’s defaults')
        page.evaluate("LRFApp.setView('timeline'); LRFOpenings.open()")
        seen += words('open ground', 700)
        page.keyboard.press('Escape')
        for query in ['tomato', covered[0]]:
            page.evaluate("LRFApp.setView('map'); LRFFind.open()")
            page.keyboard.type(query)
            seen += [line for line in words('find ' + query) if query not in line]
            page.keyboard.press('Escape')
        bar_words = page.evaluate("[...document.querySelectorAll('.np-words .np-word')].filter(w => !w.hidden).map(w => w.dataset.word)")
        check('With Greenhouses left out no page names a house or a tunnel, and the bar closes up over Houses',
              covered and not seen and 'houses' not in bar_words and 'field' in bar_words and page.evaluate(RECORDS) == records, {'seen': seen[:6], 'bar': bar_words})
        view('assume')
        page.evaluate("LRFCropView.open('')")
        page.wait_for_timeout(300)
        crops_say = page.evaluate("document.body.innerText.match(/\\$([\\d,]+)\\s+projected/)?.[1]")
        view('harvest')
        page.wait_for_timeout(300)
        forecast_says = money(page.locator('[data-hook=fc-season-total]').first.inner_text())
        today_says = money(page.evaluate("LRFTodaySeason.list(LRFApp.today()).find(c => c.id === 'revenue').title"))
        said_by = [page.evaluate(ALL_IN), *money('$' + (crops_say or '0')), *forecast_says[:1], *today_says]
        check('Crops, Forecast and Today then say the revenue the switch said would be left, what is picked already with it', len(said_by) == 4 and all(abs(n - left_in) <= 1 for n in said_by), [left_in, said_by])
        # a June week of a crop picked in a house: the figure holds what the house gave, and the list under it names no bed of the house
        june = page.evaluate("""(() => { const m = LRFHarvestView.model(), v = LRFApp.shows(), F = LRFForecast;
          for (const c of F.periods(m, 'week')) for (const r of m.rows) {
            const of = r.plantings.map(x => [v.planting(x.p), F.share(x, c.i0, c.i1)]).filter(([, n]) => n > 0.5);
            if (of.length && of.some(([shown]) => !shown)) { LRFHarvestView.showPeriod({ key: r.key, unit: r.unit, from: c.start, to: c.end, grain: 'week' }); return { crop: r.name, shown: of.filter(([shown]) => shown).length }; }
          } })()""")
        page.wait_for_timeout(200)
        card = page.locator('[data-hook=fc-from]')
        told = {'june': june, 'rows': card.locator('[data-hook=fc-from-row]').count(), 'gone': card.locator('[data-hook=fc-from-gone]').count(), 'names': [x for x in words('a June figure') if x]}
        check('A June figure with picking from a house keeps it, says how much came from what is now left out, and names no house', june and told['rows'] == june['shown'] and told['gone'] == 1 and not told['names'], told)
        page.keyboard.press('Escape')

        farm_page(page)
        for key in ['greenhouses', 'towers']:
            tile(key).locator('[data-hook=feature-switch]').click()
        both = page.locator('[data-hook=parts-save]').inner_text()
        ways = money(page.locator('.np-goes-sum').inner_text())[-2:]
        check('One part going while another comes back: each is said by its own dollars', all(abs(a - b) <= 1 for a, b in zip(ways, [would[1], would[0]])), [ways, would])
        undo1 = page.evaluate('LRFApp.state.undo.length')
        page.click('[data-hook=parts-save]')
        page.wait_for_timeout(200)
        one = page.evaluate("LRFApp.feature('greenhouses') && !LRFApp.feature('towers')") and page.evaluate('LRFApp.state.undo.length') == undo1 + 1
        page.evaluate("while (LRFApp.state.undo.length) LRFApp.undo()")
        page.wait_for_timeout(200)
        check('Two switches are one save and one Undo, and undone the farm is whole again', both == 'Save 2 changes' and one and page.evaluate(ALL_IN) == before and page.evaluate(RECORDS) == records and money(tile('greenhouses').inner_text()) == [would[0]], [both, one])
        # a house and the field share this week's basil, and the house gave some of it before it was left out
        page.evaluate("""(() => { const A = LRFApp, e = A.state.engine, F = LRFForecast, house = p => LRFFeatures.partOf(e, e.bedOf(p.bedId)) === 'greenhouses';
          const p = F.kept(e).rows.find(r => r.name === 'Basil').plantings.map(x => x.p).find(house), { thing, unit } = A.harvestProducts(p)[0];
          A.recordHarvest({ id: 'pick-1', plantingId: p.id, date: '2027-07-06', thing, unit, marketable: 20, culls: 0 }); })()""")
        page.evaluate('LRFApp.setFeatures({ greenhouses: false })')
        page.evaluate("LRFApp.setView('sow'); LRFSowView.show(LRFApp.today())")
        page.wait_for_timeout(250)
        due = page.locator('[data-hook=today-picking] p', has_text='Basil').inner_text()
        view('assume')
        page.locator('#cdSheet').get_by_role('button', name='Close this crop').click()   # beside an open crop the list has no column for this week
        basil = page.evaluate("LRFApp.state.engine.crops().find(c => c.name === 'Basil').id")
        page.wait_for_timeout(250)
        ready = page.locator(f'.np-cr-r[data-crop="{basil}"] .c-week b').first.inner_text()
        left = re.search(r'\b0 of (\d+) lb', due)
        check('This week’s picking is what the beds that are left give, the same on Today and on Crops, with nothing a house gave counted against it', bool(left) and ready == left[1], [due, ready])
        page.clock.set_fixed_time('2027-03-05T14:00:00Z')
        shared = page.evaluate("""(() => { const v = LRFApp.shows(), l = LRFSowView.figures().list.find(l => l.unit === 'seeds' && l.variety && LRFSowView.seen(l) && !l.doneAmount && l.members.some(m => !v.planting(m.p)));
          if (!l) return null;
          LRFApp.setView('seeds'); LRFSeeds.select({ type: 'variety', id: l.variety.id });
          return { date: l.date, amount: l.amount }; })()""")
        page.wait_for_timeout(300)
        asked = page.evaluate("[...document.querySelectorAll('[data-hook=seed-day]')].map(d => d.dataset.need)")
        check('A sowing a house shares with a bed is sown whole, so Seed asks for all of it', shared and f"seeds={shared['amount']}" in asked, [shared, asked])
        check('No error on the page', not errors, errors[:3])
        browser.close()
except Exception as error:   # a check that stops says so in its result
    failed.append('the check stopped: ' + str(error)[:300])
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed}))
