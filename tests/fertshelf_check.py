"""The fertilizer shelf in a real browser, on the made-up farm: what each kind says, what is bought, counted and spread, and what is taken back,
on a laptop and on a phone. The sums behind it: fertshelf_test.cjs.
usage: python3 -I fertshelf_check.py <app-dir>
"""
import functools
import http.server
import json
import sys
import threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import ShelfPage


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors, details = [], [], [], []
G = 'g-north-field'
# one Dosatron on the field whose fills last 13 days and take 19.6 lb, and one kind that is only spread
FARM = '''lb => { const W = LRFWaterFeed, D = LRFDosatrons, plan = LRFApp.state.plan; let b = { ...plan.lrfNext?.waterFeed }, n = 0; const id = () => 'seed' + n++;
    for (const p of [W.product('p17', { name: '17-5-17', bag: 25, n: 17, p: 5, k: 17 }), W.product('fea', { name: 'Feather meal', bag: 50, n: 13, p: 0, k: 0 })]) b = W.put(b, 'products', p);
    b = D.save(b, 'd1', { name: 'Front fields', ratio: 200, tanks: { a: { gallons: 20 } }, productId: 'p17', ppm: 19.6 / W.stockWeight(1, 17, 20, 200) });
    b = D.feedPlace(b, 'garden', 'g-north-field', 'd1');
    for (const at of ['2027-06-24T12:00:00.000Z', '2027-07-08T12:00:00.000Z', '2027-07-20T12:00:00.000Z']) b = D.refill(b, 'd1', { at, entered: at, id, plan, left: { a: 0 } });
    const at = '2027-07-21T15:00:00.000Z';
    b = W.put(b, 'reports', LRFFertShelf.stockRow(b, b.products.p17, 'count', { bags: Math.floor(lb / 25), loose: lb % 25 }, { id: id(), at, now: at }));
    LRFApp.saveWaterFeed(b, 'The shelf'); }'''
KIND = '''id => { const s = LRFFertShelf.shelf(LRFApp.state.engine, LRFApp.state.plan.lrfNext.waterFeed, '2027-07-22', 2027), k = s.kinds.find(x => x.id === id);
    return { lb: k.lb, buy: k.buy, says: k.says, out: k.out }; }'''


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


def start(browser, width, lb=62):
    page = browser.new_page(viewport={'width': width, 'height': 842}, timezone_id='America/New_York')
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.set_default_timeout(8000)
    page.clock.install(time='2027-07-22T14:00:00Z')
    page.goto(f'http://127.0.0.1:{server.server_port}/')
    page.wait_for_function('window.LRFApp?.state.ready')
    if lb is not None:
        page.evaluate(FARM, lb)
    page.evaluate('LRFWaterView.openShelf()')
    return page, ShelfPage(page), lambda id='p17': page.evaluate(KIND, id)


def shelf(browser, width):
    page, on, kind = start(browser, width)
    at = f' at {width} px'
    begun = kind()
    card = on.kind('p17')
    bags = card.locator('.np-w-bag').evaluate_all('els => els.map(el => el.dataset.open)')
    check('62 lb of a 25 lb feed stands there as two full bags and one started, and says how many to buy by which day' + at,
          bags == ['false', 'false', 'true'] and '62' in card.inner_text() and f"Buy {begun['buy']} bag" in on.text(), [bags, on.text(), begun])
    check('A kind nobody counted gives no pounds' + at, '–' in on.kind('fea').inner_text(), on.kind('fea').inner_text())

    on.more()
    got = on.hook('fs-bags').input_value()
    on.save()
    after = kind()
    check('One press of + gives the bags it says to buy, and once they are written down the season is covered' + at,
          got == str(begun['buy']) and after['lb'] == 62 + 25 * begun['buy'] and after['says'] == 'enough', [got, begun, after])
    page.evaluate('LRFApp.undo()')
    check('Undo takes a delivery back off the shelf' + at, kind()['lb'] == 62, kind())

    on.mode('Counted')
    on.fill('fs-bags', 1)
    on.fill('fs-loose', 7.5)
    seen = on.hook('fs-figures').inner_text()
    on.save()
    check('A count says how far it is from the pounds worked out, and then stands' + at, '29.5' in seen or '30 lb' in seen and kind()['lb'] == 32.5, [seen, kind()])
    on.tap('fs-line')
    on.tap('fs-take-back')
    check('A count taken back leaves the pounds as they were worked out before it' + at, kind()['lb'] == 62, kind())
    if on.hook('fs-back').count():
        on.tap('fs-back')

    on.kind('fea').click()
    on.mode('Spread')
    on.hook('fs-garden').select_option(G)
    on.tap('fs-beds')
    beds = on.hook('fs-bed').evaluate_all('els => els.map(el => el.dataset.bed)')
    on.hook('fs-bed').nth(0).click()
    on.fill('fs-lb', 12)
    on.save()
    row = page.evaluate("Object.values(LRFApp.state.plan.lrfNext.waterFeed.reports).find(r => r.kind === 'spread')")
    check('Pounds spread are kept with their garden, and with the beds where some were left out' + at,
          row and row['gardenId'] == G and row['items']['fea']['lb'] == 12 and sorted(row['beds']) == sorted(beds[1:]), row)

    on.kind('p17').click()
    on.tap('fs-edit')
    on.about(bag=50)
    check('A bag weight put right changes the bags drawn, not the pounds' + at,
          kind()['lb'] == 62 and on.kind('p17').locator('.np-w-bag').count() == 2, [kind(), on.kind('p17').locator('.np-w-bag').count()])
    check('Nothing runs off the side of the page' + at, page.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth'))
    page.close()


def two_reports(browser):
    page, on, kind = start(browser, 1707)
    page.evaluate('''() => { const W = LRFWaterFeed, S = LRFFertShelf; let b = LRFApp.state.plan.lrfNext.waterFeed;
        const row = (id, bags) => S.stockRow(b, b.products.p17, 'delivery', { bags, loose: '', reference: 'A 12' }, { id, at: '2027-07-22T12:00:00.000Z', now: '2027-07-22T13:00:00.000Z' }), two = [row('one', 3), row('two', 4)];
        for (const r of two) b = W.put(b, 'reports', r); LRFApp.saveWaterFeed(b, 'Two reports'); }''')
    on.hook('fs-line').filter(has_text='Which is right').click()
    asks = on.hook('fs-accept').count()
    on.hook('fs-accept').filter(has_text='4 bags').click()
    check('Two reports of one delivery that disagree are shown together, and the one kept is the one that counts', asks == 2 and kind()['lb'] == 162, [asks, kind()])
    page.close()


def left_open(browser):
    """The page stays open for hours, and other devices change what it shows."""
    page, on, kind = start(browser, 1707)
    save = lambda js: page.evaluate("() => { const W = LRFWaterFeed, b = LRFApp.state.plan.lrfNext.waterFeed; LRFApp.saveWaterFeed(" + js + ", 'Elsewhere'); LRFWaterView.render(); }")

    def later():
        for _ in range(2):
            on.fill('fs-bags', 2)
            on.save()
            page.clock.fast_forward(6 * 3600 * 1000)
        on.mode('Counted')
        on.fill('fs-bags', 6)
        page.clock.fast_forward(600 * 1000)
        on.save()
        times = page.evaluate("Object.values(LRFApp.state.plan.lrfNext.waterFeed.reports).filter(r => ['delivery', 'count'].includes(r.kind)).map(r => r.at).sort()")
        now = page.evaluate('new Date().toISOString()')
        check('Entries on a page left open each have the time they were saved', kind()['lb'] == 150 and len(set(times)) == 4 and times[-1][:16] == now[:16], [kind(), times, now])
        for _ in range(3):
            page.evaluate('LRFApp.undo()')
    part('Entries on a page left open', later)

    def order():
        on.tap('fs-order')
        fills = lambda: int(on.hook('fs-fills').first.input_value())
        was = fills()
        page.evaluate("() => { const b = LRFApp.state.plan.lrfNext.waterFeed, at = new Date().toISOString(); let n = 0; LRFApp.saveWaterFeed(LRFDosatrons.refill(b, 'd1', { at, entered: at, id: () => 'later' + n++, plan: LRFApp.state.plan, left: { a: 0 } }), 'Filled elsewhere'); LRFWaterView.render(); }")
        planned = page.evaluate("LRFFertShelf.shelf(LRFApp.state.engine, LRFApp.state.plan.lrfNext.waterFeed, LRFEquipment.farmDayOf(Date.now(), 'America/New_York'), 2027).tanks[0].fills.length")
        now = fills()
        page.evaluate('LRFApp.undo()')
        on.tap('fs-back')
        check('The order follows the fills still to come', planned != was and now == planned, [was, now, planned])
    part('The order follows', order)

    def edited():
        on.tap('fs-edit')
        on.fill('fs-name', 'Bloom feed')
        save("W.put(b, 'products', { ...b.products.p17, bag: 50 })")
        on.tap('fs-product-save')
        kept = page.evaluate("LRFApp.state.plan.lrfNext.waterFeed.products.p17")
        check('Figures put right on another device are not written over by a page that was open', kept['bag'] == 50 and kept['name'] == '17-5-17' and 'another device' in on.panel(), [kept, on.panel()])
        page.evaluate('LRFApp.undo()')
        on.tap('fs-back')
    part('Figures put right on another device', edited)

    def weighed():
        on.mode('Bought')
        on.fill('fs-bags', 3)
        save("W.put(b, 'products', { ...b.products.p17, bag: 50 })")
        check('Bags typed before their weight changed elsewhere are asked for again', on.hook('fs-bags').input_value() == '' and '50 lb now' in on.panel(), on.panel())
        page.evaluate('LRFApp.undo()')
    part('Bags typed before their weight', weighed)

    def gone():
        on.kind('fea').click()
        on.fill('fs-bags', 12)
        save("{ ...b, products: { p17: b.products.p17 } }")
        check('Bags typed for a kind that is gone are not written down for another', on.hook('fs-bags').input_value() == '' and 'no longer on the shelf' in on.panel(), on.panel())
        page.evaluate('LRFApp.undo()')
    part('Bags typed for a kind that is gone', gone)

    def undosed():
        save("LRFDosatrons.save(b, 'd1', { ...LRFDosatrons.one(b, 'd1'), water: '', ph: { way: 'down', ratio: 500, gallons: 5 } })")
        save("W.put(b, 'reports', LRFFertShelf.stockRow(b, b.products[LRFDosatrons.ACID], 'count', { bags: '', loose: 40 }, { id: 'acid', at: new Date().toISOString(), now: new Date().toISOString() }))")
        said = on.text()
        check('Acid that waits for a water test is not called spread by hand or enough', 'No dose yet' in said and 'The season is covered' not in said, said)
        for _ in range(2):
            page.evaluate('LRFApp.undo()')
    part('Acid that waits for a water test', undosed)

    def bare():
        page.evaluate("() => { const p = LRFApp.state.plan; LRFWaterView.openShelf({ mode: 'spread' }); p.gardens.forEach(g => (g.active = false)); LRFWaterView.render(); }")
        on.mode('Spread')
        check('With no garden on the farm Spread says so', 'no garden' in on.panel(), on.panel())
    part('With no garden on the farm', bare)
    page.close()


def first_time(browser):
    page, on, _ = start(browser, 1707, None)
    on.about(name='Test feed', bag=20, n=10)
    named = on.hook('fs-kind').count() == 1 and 'Test feed' in on.text()
    on.close()
    page.evaluate("LRFApp.setView('trays'); LRFTraysView.setTab('supplies')")
    page.locator('[data-hook=fs-door]').click()
    check('An empty shelf asks for its first fertilizer, and Nursery’s Supplies opens the same shelf', named and 'Test feed' in ShelfPage(page).text(), named)
    page.close()


try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        for width in (1707, 390):
            part(f'The shelf at {width} px', lambda: shelf(browser, width))
        part('Two reports of one delivery', lambda: two_reports(browser))
        part('A page left open', lambda: left_open(browser))
        part('A first fertilizer', lambda: first_time(browser))
        check('No page threw an error', not errors, errors)
        browser.close()
finally:
    server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed, 'details': details}, ensure_ascii=False))
sys.exit(1 if failed else 0)
