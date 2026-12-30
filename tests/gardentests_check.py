"""A garden's tests in a real browser, on the made-up farm: what is low against the lab's own range, the feeding put on Today, a report and a
reading typed in, put right and taken out, and a crop's EC range, on a laptop and on a phone. The sums behind it: gardentests_test.cjs.
usage: python3 -I gardentests_check.py <app-dir>
"""
import functools
import http.server
import json
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed, TestsPage


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors, details = [], [], [], []
G = 'g-north-field'
# a field with 150 lb of potash an acre for a goal and 84 of it on, a 4-18-38 on the shelf, and a report from July that finds potassium low
FARM = '''() => { const W = LRFWaterFeed, LT = LRFLabTests, plan = LRFApp.state.plan, eng = LRFApp.state.engine, G = 'g-north-field';
    let b = { ...plan.lrfNext?.waterFeed, reports: {}, products: {}, labTests: [], targets: {} };
    const product = W.product('p4', { name: '4-18-38', bag: 25, n: 4, p: 18, k: 38 }), area = plan.beds.filter(x => x.gardenId === G && x.active !== false && eng.isSoilBed(x)).reduce((sum, x) => sum + x.w * x.l, 0);
    b = W.put(b, 'products', product);
    b = W.put(b, 'reports', W.stockEntry(product, 'count', { bags: 4, loose: 0, at: '2027-04-01T12:00:00.000Z', entered: '2027-04-01T12:00:00.000Z', id: 'count' }));
    b = W.put(b, 'targets', { id: JSON.stringify([G, 2027]), gardenId: G, year: 2027, n: 0, p: 60, k: 150, basis: 'beds' });
    b = W.put(b, 'reports', LRFFertShelf.spreadRow(b, product, { gardenId: G, beds: [], lb: 84 * area / 43560 / 0.38 }, { id: 'spread', at: '2027-05-02T12:00:00.000Z', now: '2027-05-02T12:00:00.000Z' }));
    const row = (analyte, value, unit, low, high) => ({ analyte, value: String(value), unit, method: 'Modified Morgan', range: [low, high] });
    b = LT.save(b, 'july', { kind: 'soil', date: '2027-07-14', gardenId: G, readings: [row('pH', 6.4, '', 6, 7), row('Potassium', 82, 'ppm', 100, 160), row('Calcium', 1640, 'ppm', 1000, 1500)] }, plan);
    b = LT.save(b, 'october', { kind: 'soil', date: '2026-10-09', gardenId: G, readings: [row('Potassium', 66, 'ppm', 100, 160)] }, plan);
    LRFApp.saveWaterFeed(b, 'Tests');
    return area / 43560 * 66 / 0.38; }'''
BOOK = 'LRFApp.state.plan.lrfNext.waterFeed'


def check(name, ok, detail=None):
    (passed if ok else failed).append(name)
    if not ok:
        details.append([name, str(detail)[:900]])


def part(name, fn):
    """One job of the grower. What stops it half way fails it by its own name."""
    try:
        fn()
    except Exception as error:
        check(name, False, error)


def start(browser, width):
    page = browser.new_page(viewport={'width': width, 'height': 842}, timezone_id='America/New_York')
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(8000)
    page.clock.install(time='2027-07-22T14:00:00Z')
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_function('window.LRFApp?.state.ready')
    return page, page.evaluate(FARM)


def tests(browser, width):
    page, lb = start(browser, width)
    on = TestsPage(page, G)
    at = f' at {width} px'
    tones = {name: on.read(name).get_attribute('data-tone') for name in ('pH', 'Potassium', 'Calcium')}
    lead = on.hook('ts-lead').inner_text()
    check('What the report finds low is said first, and each number is low, good or high by the report’s own range' + at,
          'Potassium is low' in lead and tones == {'pH': 'good', 'Potassium': 'hot', 'Calcium': 'amber'} and on.hook('ts-read').first.get_attribute('data-name') == 'Potassium', [lead, tones])
    advice = on.hook('ts-advice').inner_text()
    check('It says the pounds of the feed on the shelf that cover what is to go of the year’s goal' + at, f'{round(lb, 1):g} lb of 4-18-38' in advice and '66 lb an acre' in advice, [lb, advice])

    before = page.evaluate(f"JSON.stringify([{BOOK}.reports, {BOOK}.dosatrons || null])")
    on.tap('ts-plan')
    tasks = page.evaluate(f"LRFWalkLog.tasks({BOOK}).filter(t => t.gardenId === 'g-north-field').map(t => [t.text, t.done, t.created])")
    after = page.evaluate(f"JSON.stringify([{BOOK}.reports, {BOOK}.dosatrons || null])")
    check('Plan it puts the feeding on Today once, and changes no recipe and no pounds written down' + at,
          len(tasks) == 1 and f'{round(lb, 1):g} lb of 4-18-38' in tasks[0][0] and not tasks[0][1] and before == after and not on.hook('ts-plan').count(), [tasks, before == after])

    page.clock.fast_forward(20000)   # on a phone what was just said lies over the foot keys until it goes
    on.read('Calcium').click()
    check('A number pressed is the one the page speaks of, and one no label gives asks for no feed' + at, 'Calcium is high' in on.hook('ts-lead').inner_text() and not on.hook('ts-advice').count(), on.text())

    on.tap('ts-add')
    on.about(day='2027-07-20', lab='UMass', report='L-9', note='After the rain')
    on.rows([('pH', '6.5', '', '1:1', '6', '7'), ('Boron', '0.2', 'ppm', 'Hot water', '0.5', '1.2'), ('Iron', '4', 'ppm', '')])
    on.save()
    kept = page.evaluate(f"{BOOK}.labTests.find(t => t.reportId === 'L-9')")
    ranges = {r['analyte']: r.get('range') for r in kept['readings']} if kept else None
    check('A report typed in is kept with its low and high, and opens' + at,
          ranges == {'pH': [6, 7], 'Boron': [0.5, 1.2], 'Iron': None} and kept['note'] == 'After the rain' and 'Boron is low' in on.hook('ts-lead').inner_text() and not on.read('Iron').get_attribute('data-tone'), [kept, on.text()])

    on.tap('ts-edit')
    on.set('Boron', '0.7')
    on.save()
    mended = page.evaluate(f"{BOOK}.labTests.find(t => t.reportId === 'L-9').readings.map(r => [r.analyte, r.value, r.range || null])")
    check('A number put right keeps the ranges of the others' + at, mended == [['pH', '6.5', [6, 7]], ['Boron', '0.7', [0.5, 1.2]], ['Iron', '4', None]], mended)

    on.tap('ts-edit')
    on.tap('ts-remove')
    gone = page.evaluate(f"{BOOK}.labTests.some(t => t.reportId === 'L-9')")
    page.evaluate('LRFApp.undo()')
    check('A test taken out comes back with Undo' + at, not gone and page.evaluate(f"{BOOK}.labTests.some(t => t.reportId === 'L-9')"), gone)

    on.tap('ts-add')
    on.pick('ts-way', 'My own meter')
    bed = on.hook('ts-bed').first.get_attribute('data-bed')
    on.bed(bed)
    on.fill('ts-value', '6.2')
    on.save()
    own = page.evaluate(f"{BOOK}.labTests.at(-1)")
    check('A pH of the grower’s own is kept with its bed, and gets no low, good or high' + at,
          own['bedIds'] == [bed] and own['readings'][0]['value'] == '6.2' and not on.read('pH').get_attribute('data-tone') and 'pH 6.2' in on.hook('ts-lead').inner_text(), [own, on.text()])
    check('Nothing runs off the side of the page' + at, page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'))
    page.close()


def drained(browser, width):
    """EC of drained water, judged by the crop's own range, which is changed from the same page."""
    page, _ = start(browser, width)
    at = f' at {width} px'
    crop = page.evaluate("""() => { const plan = LRFApp.state.plan, W = LRFWaterFeed, p = plan.plantings.find(p => p.cropId === 'cucumber' && W.cropTargetFor({}, p, plan)), t = W.cropTargetFor({}, p, plan);
        return { id: p.id, bed: p.bedId, garden: plan.beds.find(b => b.id === p.bedId).gardenId, high: t.rootMax, key: t.id }; }""")
    on = TestsPage(page, crop['garden'], add='own', planting=crop['id'], method='drain')
    on.fill('ts-value', round(crop['high'] + 0.4, 2))
    on.save()
    kept = page.evaluate(f"{BOOK}.fertilityChecks.at(-1)")
    high = on.read('EC').get_attribute('data-tone')
    on.tap('ts-range')
    on.fill('ts-root-to', round(crop['high'] + 1, 2))
    on.tap('ts-range-save')
    check('EC of drained water is kept for its planting, reads high by the crop’s range, and good once that range is changed' + at,
          kept['plantingId'] == crop['id'] and kept['bedId'] == crop['bed'] and kept['method'] == 'drain' and high == 'amber' and on.read('EC').get_attribute('data-tone') == 'good', [kept, high, on.text()])
    page.close()


def left_open(browser):
    """The page stays open while other devices change the plan under it."""
    page, _ = start(browser, 1707)
    on = TestsPage(page, G)
    elsewhere = lambda js: page.evaluate("() => { const plan = LRFApp.state.plan, W = LRFWaterFeed, LT = LRFLabTests, b = plan.lrfNext.waterFeed; LRFApp.saveWaterFeed(" + js + ", 'Elsewhere'); LRFWaterView.render(); }")
    undo = lambda: page.evaluate('LRFApp.undo()')

    def changed():
        on.tap('ts-edit')
        elsewhere("LT.save(b, 'july', { ...LT.one(b, 'july'), readings: LT.one(b, 'july').readings.map(r => r.analyte === 'Potassium' ? { ...r, value: '120' } : r) }, plan)")
        on.about(note='After the rain')
        on.save()
        kept = page.evaluate(f"{BOOK}.labTests.find(t => t.id === 'july')")
        check('A test put right on another device is not written over by a page that was open',
              [r['value'] for r in kept['readings'] if r['analyte'] == 'Potassium'] == ['120'] and not kept['note'] and 'another device' in on.text(), [kept, on.text()])
        undo()
        on.tap('ts-back')
    part('A test put right on another device', changed)

    def ranged():
        key = page.evaluate("() => { const plan = LRFApp.state.plan, t = LRFWaterFeed.cropTargetFor({}, plan.plantings.find(p => p.cropId === 'cucumber' && LRFWaterFeed.cropTargetFor({}, p, plan)), plan); LRFWaterView.openTests('g-north-field', { range: { key: t.id, cropId: 'cucumber' } }); return t.id; }")
        elsewhere(f"W.saveCropTarget(b, '{key}', {{ ...W.cropTargetsMap(b)['{key}'], rootMin: 2.5, rootMax: 3.5 }})")
        on.fill('ts-label', 'Cucumbers')
        on.tap('ts-range-save')
        kept = page.evaluate(f"{BOOK}.cropTargets['{key}']")
        check('An EC range changed on another device is not written over by a page that was open', kept['rootMax'] == 3.5 and 'another device' in on.text(), [kept, on.text()])
        undo()
        on.tap('ts-back')
    part('An EC range changed on another device', ranged)

    def pasted():
        on.tap('ts-add')
        on.about(day='2027-07-20', report='L-10')
        on.rows([('pH', '6.5', '', '', '', '')])
        on.tap('ts-paste-open')
        on.fill('ts-paste', 'Boron\t0.4\tppm\tHot water\t0.5\t1.2')
        on.save()
        kept = page.evaluate(f"{BOOK}.labTests.find(t => t.reportId === 'L-10')?.readings.map(r => [r.analyte, r.value])")
        check('Rows pasted and not added yet are saved with the rest', kept == [['pH', '6.5'], ['Boron', '0.4']], [kept, on.text()])
        undo()
    part('Rows pasted and not added', pasted)

    def fed():
        page.evaluate("LRFWaterView.openTests('g-north-field', { test: 'july' })")
        on.tap('ts-plan')
        elsewhere("LRFWalkLog.tick(b, LRFWalkLog.tasks(b).find(t => t.id.startsWith('test|july')).id, '2027-07-22', new Date().toISOString())")
        ticked = on.hook('ts-advice').inner_text()
        nitrogen = "{ id: 'urea', name: 'Urea', bag: 50, n: 46, p: 0, k: 0 }"
        elsewhere(f"W.put(b, 'reports', LRFFertShelf.spreadRow(b, {nitrogen}, {{ gardenId: 'g-north-field', beds: [], lb: 2 }}, {{ id: 'urea', at: new Date().toISOString(), now: new Date().toISOString() }}))")
        other = on.hook('ts-advice').inner_text()
        page.evaluate("""() => { const plan = LRFApp.state.plan, W = LRFWaterFeed, b = plan.lrfNext.waterFeed, G = 'g-north-field', eng = LRFApp.state.engine;
            const area = plan.beds.filter(x => x.gardenId === G && x.active !== false && eng.isSoilBed(x)).reduce((sum, x) => sum + x.w * x.l, 0), at = new Date().toISOString();
            LRFApp.saveWaterFeed(W.put(b, 'reports', LRFFertShelf.spreadRow(b, b.products.p4, { gardenId: G, beds: [], lb: Math.round(66 * area / 43560 / 0.38 * 10) / 10 }, { id: 'more', at: new Date(Date.now() - 864e5).toISOString(), now: at })), 'Spread'); LRFWaterView.render(); }""")
        after = on.hook('ts-advice').inner_text()
        check('A feeding ticked on Today is not asked for again: first it is to be written down, then the goal is met', 'not written down' in ticked and 'not written down' in other and 'goal is met' in after, [ticked, other, after])
        for _ in range(4):
            undo()
    part('A feeding ticked on Today', fed)

    def removed():
        page.evaluate("""() => { const plan = LRFApp.state.plan, W = LRFWaterFeed, b = plan.lrfNext.waterFeed, p = plan.plantings.find(p => p.cropId === 'cucumber' && W.cropTargetFor({}, p, plan)), garden = plan.beds.find(x => x.id === p.bedId).gardenId;
            LRFApp.saveWaterFeed(W.saveFertilityCheck(b, { id: 'pour', plantingId: p.id, date: '2027-07-20', method: 'pour', ec: 2.4 }, plan), 'Checked');
            const kept = LRFApp.state.plan;   // a save puts a new plan in place of the one before
            kept.plantings = kept.plantings.filter(x => x.id !== p.id);
            LRFApp.state.engine = LRFEngine.create(kept, LRFLibrary);
            LRFWaterView.openTests(garden, { test: 'pour' }); }""")
        said = on.text()
        on.tap('ts-edit')
        on.fill('ts-value', '2.1')
        on.save()
        kept = page.evaluate(f"{BOOK}.fertilityChecks.find(c => c.id === 'pour')")
        check('An EC check whose planting was removed opens, and put right it keeps its crop', 'ucumber' in said and kept['ec'] == 2.1 and kept['cropId'] == 'cucumber' and bool(kept['plantingId']), [said, kept, on.text()])
    part('An EC check whose planting was removed', removed)
    page.close()


try:
    with sync_playwright() as pw:
        browser = as_typed(pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox']))
        for width in (1707, 390):
            part(f'The tests at {width} px', lambda: tests(browser, width))
            part(f'Drained water at {width} px', lambda: drained(browser, width))
        part('A page left open', lambda: left_open(browser))
        check('No page threw an error', not errors, errors)
        browser.close()
finally:
    server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed, 'details': details}, ensure_ascii=False))
sys.exit(1 if failed else 0)
