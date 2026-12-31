"""Weekly overplanting on the example farm, including a write by the 0.112 planner."""
import functools, http.server, json, os, shutil, sys, threading
from pathlib import Path
from playwright.sync_api import expect, sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import save_crops

app, old = map(Path, sys.argv[1:3])
checks = {}

def check(name, ok):
    checks[name] = bool(ok)

servers = []

def serve(directory):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass

    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(directory)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    servers.append(server)
    return f"http://127.0.0.1:{server.server_address[1]}/index.html"

def open_plan(page, url, settle=False):
    page.goto(url)
    page.wait_for_function("window.LRFApp?.state.ready", timeout=60000)
    if settle:
        # Bundled thumbnails, packs and seed stock finish after state.ready and emit 'plan',
        # which re-renders Crop data and can detach an input mid-bounding_box().
        page.wait_for_function("""() => {
            const s = window.LRFApp?.state;
            if (!s || !s.ready) return false;
            if (s.plan?.lrfNext?.source !== 'bundled') return true;
            const thumbs = !s.bundled?.thumbs || (window.LRFThumbs && LRFThumbs.count() > 0);
            const packs = !s.bundled?.packs || Object.keys(s.packsBase || {}).length > 0;
            const stock = !!s.plan.seedInventory || s.inventoryRead === 'ready' || s.inventoryRead === 'failed';
            return thumbs && packs && stock;
        }""", timeout=30000)

def import_text(page, text):
    return page.evaluate("""text => LRFApp.importBackup(new File([text], 'Test backup.json', { type: 'application/json' }),
        { exact: true, asked: true, quiet: true })""", text)

def set_field(field, value):
    field.fill(value)
    field.press('Tab')

def set_over(page, field, value):
    """The farm's own percentage, typed on Crops and saved."""
    set_field(field, value)
    save_crops(page)

CAPTURE_SYNC_HOST = """Object.defineProperty(window, 'LRFSync', {
    configurable: true,
    set(api) {
      const create = api.create;
      api.create = host => { window.testSyncHost = host; return create(host); };
      Object.defineProperty(window, 'LRFSync', { value: api });
    }
});"""

SUBJECT = """() => {
    const A = LRFApp, eng = A.state.engine, year = A.planYear();
    for (const crop of LRFSuccession.candidates(eng, true)) {
      if (eng.unitOf(crop) !== 'head') continue;
      for (const g of LRFSuccession.gardensFor(eng, crop)) {
        if (g.kind !== 'bed' || g.garden.type !== 'field') continue;
        const focus = { cropId: crop.id, gardenId: g.garden.id, from: year + '-08-01', to: year + '-09-30', by: 'amount' };
        const result = LRFSuccession.planRun(eng, { ...focus, gardenIds: [g.garden.id], by: 'amount', datesFor: 'picking', want: 100, margin: 10 });
        if (result.sowings?.length) return focus;
      }
    }
    return null;
}"""

RUN = """id => {
    const plan = LRFApp.state.plan, run = LRFApp.runs().find(r => r.id === id);
    if (!run) return null;
    return { run, plantings: LRFSuccession.runPlantings(plan, id) };
}"""

def run(browser):
        page = browser.new_page(viewport={'width': 720, 'height': 900}, accept_downloads=True)
        def hook(name):
            return page.get_by_test_id(name)

        page.set_default_timeout(5000)
        page.add_init_script(CAPTURE_SYNC_HOST)
        open_plan(page, serve(app), settle=True)
        page.evaluate("LRFCropView.open('farm')")
        field = page.locator('[data-key="farm|over"]')
        page.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
        shown = field.count() == 1 and field.is_visible()
        box = field.bounding_box() if shown else None
        check("one usable setting under Every crop on a narrow screen", box and box['x'] >= 0 and box['x'] + box['width'] <= 720 and box['height'] >= 32)
        check("a plan with none set reads 0%", shown and field.input_value() == '0')
        page.set_viewport_size({'width': 1480, 'height': 1000})
        focus = page.evaluate(SUBJECT)
        check("the example farm has room for a succession counted in heads", focus is not None)
        if not shown or not focus:
            return

        page.evaluate("""() => {
          const add = LRFSnaps.add;
          LRFSnaps.add = (record, text) => {
            if (record.name !== 'Before setting weekly overplanting') return add(record, text);
            if (window.failSnapshot) throw new Error('Browser refused the snapshot');
            if (window.delaySnapshot) return new Promise(resolve => { window.releaseSnapshot = () => resolve(add(record, text)); });
            return add(record, text);
          };
          window.failSnapshot = true;
        }""")
        key = page.evaluate("LRFApp.contentKey()")
        set_field(field, '10')
        hook('cd-save').click()
        expect(hook('cd-said')).to_contain_text('could not be kept')
        check("failed snapshot leaves the plan unchanged, with the figure still waiting",
              field.input_value() == '10' and hook('cd-save').is_visible() and page.evaluate("LRFApp.contentKey()") == key)
        page.evaluate("window.failSnapshot = false; window.delaySnapshot = true")
        hook('cd-save').click()
        page.wait_for_function("!!window.releaseSnapshot")
        race = page.evaluate("""async () => {
          const A = LRFApp, before = A.state.plan.settings, after = { ...before, houseKeeps: false };
          A.commit('Concurrent setting', [{ kind: 'settings', before, after }], { unchecked: true });
          window.delaySnapshot = false;
          await window.releaseSnapshot();
          return A.state.plan.settings.houseKeeps === false;
        }""")
        page.wait_for_function("LRFApp.weeklyOverplanting() === 10")
        check("a concurrent edit during the snapshot is kept, and the percentage is saved on top of it",
              race and page.evaluate("LRFApp.state.plan.settings.houseKeeps") is False)
        page.evaluate("LRFApp.undo(); LRFApp.undo()")
        page.evaluate("async () => { for (const r of await LRFSnaps.list()) if (r.name === 'Before setting weekly overplanting') await LRFSnaps.remove(r.id); }")
        before = page.evaluate("""() => {
          const A = LRFApp, p = A.state.plan.plantings.find(p => A.sowingOf(p)?.estimate > 0);
          return p && { p, sowing: A.sowingOf(p).estimate, count: A.state.plan.plantings.length };
        }""")
        set_over(page, field, '10')
        page.wait_for_function("LRFApp.weeklyOverplanting() !== null")
        snapshot = page.evaluate("""async () => {
          const row = (await LRFSnaps.list()).find(r => r.name === 'Before setting weekly overplanting');
          return row ? JSON.parse(await LRFSnaps.text(row.id)) : null;
        }""")
        check("first opt-in keeps a recoverable plan from before the setting",
              snapshot and before and 'weeklyOverplanting' not in snapshot['settings'] and len(snapshot['plantings']) == before['count'])
        check("the versioned setting stores 10% in settings",
              page.evaluate("LRFApp.state.plan.settings.weeklyOverplanting") == {'v': 1, 'pct': 10})
        check("the existing nursery sowing estimate stays the same",
              before and page.evaluate("p => LRFApp.sowingOf(p).estimate", before['p']) == before['sowing'])

        def draft():
            page.evaluate("focus => LRFSuccessions.page(focus)", focus)
            set_field(hook('succ-want'), '100')

        draft()
        target = hook('succ-weekly-target')
        check("100 heads use a 110-head target and a read-only percentage",
              target.count() == 1 and '10% weekly overplanting · target 110 heads a week' in target.inner_text()
              and page.get_by_label('Margin %', exact=True).count() == 0)
        amount = page.evaluate("LRFSuccessions.current()?.average?.wanted")
        check("the solver targets 110 heads", amount is not None and abs(amount - 110) < 1e-8)

        page.evaluate("LRFCropView.open('farm')")
        set_over(page, field, '20')
        page.wait_for_function("LRFApp.weeklyOverplanting() !== 10")
        page.evaluate("LRFApp.setView('succession')")
        check("the current draft still uses the percentage it started with",
              target.count() == 1 and 'target 110 heads' in target.inner_text())
        add = hook('succ-add')
        if add.count() != 1 or not add.is_enabled():
            check("a saved succession records 10% and its plantings", False)
            return
        add.click()
        run_id = page.evaluate("LRFApp.runs().at(-1)?.id")
        saved = page.evaluate(RUN, run_id)
        check("a saved succession records 10% and its plantings", saved and saved['run']['margin'] == 10 and saved['plantings'])
        draft()
        amount = page.evaluate("LRFSuccessions.current()?.average?.wanted")
        check("a new draft at 20% targets 120 heads", target.count() == 1 and 'target 120 heads' in target.inner_text()
              and amount is not None and abs(amount - 120) < 1e-8)
        page.locator(f'[data-hook="succ-run"][data-run="{run_id}"]').click()
        check("reopening the saved succession shows 110 and its original planting records",
              target.count() == 1 and 'target 110 heads' in target.inner_text() and page.evaluate(RUN, run_id) == saved)

        page.evaluate("LRFCropView.open('farm')")
        set_over(page, field, '')
        page.wait_for_function("LRFApp.weeklyOverplanting() === null")
        draft()
        check("clearing the setting gives new drafts a 0% target", target.count() == 1 and 'target 100 heads' in target.inner_text())
        page.evaluate("LRFApp.undo()")
        check("Undo restores the setting without changing the succession",
              page.evaluate("LRFApp.weeklyOverplanting()") == 20 and page.evaluate(RUN, run_id) == saved)

        page.evaluate("LRFApp.setWeeklyOverplanting(10)")
        draft()
        page.evaluate("LRFCropView.open('farm')")
        set_over(page, field, '20')
        page.wait_for_function("LRFApp.weeklyOverplanting() === 20")
        page.evaluate("LRFApp.setView('succession')")
        crop = hook('succ-crop')
        other = crop.evaluate("select => [...select.options].find(option => option.value && option.value !== select.value)?.value")
        if other:
            crop.select_option(other)
            set_field(hook('succ-want'), '100')
        check("switching crops in an open draft keeps its original 10%",
              other and crop.input_value() == other and target.count() == 1
              and '10% weekly overplanting · target 110 ' in target.inner_text())

        page.evaluate("LRFApp.setWeeklyOverplanting(10)")
        page.evaluate("LRFSuccessions.page()")
        page.evaluate("LRFCropView.open('farm')")
        set_over(page, field, '20')
        page.wait_for_function("LRFApp.weeklyOverplanting() === 20")
        page.evaluate("LRFApp.setView('succession')")
        crop.select_option(focus['cropId'])
        set_field(hook('succ-want'), '100')
        check("a draft already open at Choose a crop keeps its starting 10%",
              target.count() == 1 and '10% weekly overplanting · target 110 heads a week' in target.inner_text())

        with page.expect_download() as download:
            page.evaluate("LRFApp.exportBackup()")
        backup = download.value.path().read_text()
        fresh = browser.new_page()
        open_plan(fresh, page.url, settle=True)
        opened = import_text(fresh, backup)
        check("a downloaded backup restores the percentage and saved run",
              opened and fresh.evaluate("LRFApp.weeklyOverplanting()") == 20 and fresh.evaluate(RUN, run_id) == saved)
        fresh.close()

        start = json.loads(backup)
        start['assumptions'] = {'v': 1, 'crops': {focus['cropId']: {'field': {'dtm': 55}}}, 'varieties': {}}
        start_text = json.dumps(start)
        prior = browser.new_page()
        prior.add_init_script(CAPTURE_SYNC_HOST)
        open_plan(prior, serve(old))
        loaded = import_text(prior, start_text)
        old_text = prior.evaluate("""async crop => {
          await LRFApp.setAssumption('crops', crop, 'field', null, 'Clear the last crop assumption');
          return (await testSyncHost.payload()).text;
        }""", focus['cropId'])
        old_plan = json.loads(old_text)
        check("the 0.112 writer removes assumptions and keeps weekly overplanting",
              loaded and prior.evaluate("LRFBuilt.label") == '0.112' and 'assumptions' not in old_plan
              and old_plan['settings'].get('weeklyOverplanting') == {'v': 1, 'pct': 20})
        prior.close()

        imported = import_text(page, start_text)
        was = page.evaluate("LRFApp.setWeeklyOverplanting(30)")
        page.wait_for_function("testSyncHost.idle()")
        joined = page.evaluate("([start, theirs]) => testSyncHost.join(start, theirs, { from: 'the older planner' })",
                               [start_text, old_text])
        current = page.evaluate("async () => JSON.parse((await testSyncHost.payload()).text)")
        check("sync keeps the concurrent default edit and the older assumption removal",
              imported and was and joined['ok'] and 'assumptions' not in current
              and current['settings'].get('weeklyOverplanting') == {'v': 1, 'pct': 30})
        page.evaluate("LRFApp.undo()")
        check("Undo after sync keeps the other device's removal and saved run",
              page.evaluate("LRFApp.weeklyOverplanting() === 20 && !LRFApp.state.plan.assumptions")
              and page.evaluate(RUN, run_id) == saved)
        conflict = page.evaluate("""() => LRFMerge.joinOne('settings.weeklyOverplanting',
           { v: 1, pct: 20 }, { v: 1, pct: null }, { v: 2, pct: 20 })""")
        check("sync takes a conflicting percentage and its version together",
              conflict['value'] == {'v': 2, 'pct': 20} and len(conflict['items']) == 1)

        sample = browser.new_page()
        sample.route('**/data/**', lambda route: route.abort())
        open_plan(sample, page.url)
        sample.click('[data-hook="setup-had"]')   # the setup of a new farm stands over the sample
        sample.evaluate("LRFCropView.open('farm')")
        sample_field = sample.locator('[data-key="farm|over"]')
        if sample_field.count() == 1 and sample_field.is_visible():
            sample_before = sample_field.input_value()
            set_over(sample, sample_field, '10')
            expect(sample_field).to_be_enabled()
            sample_after = sample_field.input_value()
        else:
            sample_before, sample_after = None, None
        check("the temporary sample can set overplanting from 0 to 10% without a snapshot",
              sample_before == '0' and sample_after == '10' and sample.evaluate("""async () =>
                  LRFApp.isSample() && LRFApp.weeklyOverplanting() === 10 && (await LRFSnaps.list()).length === 0"""))
        sample.close()

try:
    with sync_playwright() as pw:
        pw.selectors.set_test_id_attribute("data-hook")
        chrome = '/usr/bin/google-chrome'
        browser = pw.chromium.launch(executable_path=chrome if os.path.exists(chrome) else shutil.which('chromium'),
                                     args=['--no-sandbox'])
        try:
            run(browser)
        finally:
            browser.close()
except Exception as error:
    check('the check finished', False)
    print(str(error), file=sys.stderr)
finally:
    for server in servers:
        server.shutdown()
        server.server_close()

failed = [name for name, ok in checks.items() if not ok]
print(json.dumps({'passed': len(checks) - len(failed), 'of': len(checks), 'failed': failed}))
sys.exit(bool(failed))
