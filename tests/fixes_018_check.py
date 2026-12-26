"""Preview 0.18 in a real browser: a seed lot added under its variety's own row.

usage: python3 -I fixes_018_check.py <app-dir-or-offline.html> <shots-dir>
"""
import functools, http.server, json, os, pathlib, socketserver, sys, threading
from playwright.sync_api import sync_playwright
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175

target, shots = sys.argv[1], sys.argv[2]
os.makedirs(shots, exist_ok=True)
results, failed = [], []


def check(name, ok, detail=None):
    results.append(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail is None else ' ' + json.dumps(detail, default=str)[:900]))
    if not ok:
        failed.append(name)


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = None
if os.path.isdir(target):
    server = socketserver.TCPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=target))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = 'http://127.0.0.1:%d/index.html' % server.server_address[1]
else:
    url = pathlib.Path(target).resolve().as_uri()

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': 1480, 'height': 900})
    ctx.add_init_script(SIDE_PANEL)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' and 'fonts.g' not in m.text and 'ERR_' not in m.text and '404' not in m.text else None)
    page.goto(url)
    page.wait_for_function('window.LRFApp && LRFApp.state.ready', timeout=30000)
    page.wait_for_timeout(700)
    js = page.evaluate
    n0 = js("LRFApp.state.plan.plantings.length")
    js("LRFApp.setDate(new Date(LRFApp.planYear(), 5, 15))")
    page.wait_for_timeout(200)

    # ═══ a seed lot added under the variety's own row ═══
    go(page, 'seeds')
    page.wait_for_selector('#sdBody .sd-var')
    page.wait_for_timeout(300)
    pick = """(() => { const eng = LRFApp.state.engine, rows = [...document.querySelectorAll('#sdBody .sd-var[data-variety]')].map(r => eng.variety(r.dataset.variety)).filter(v => v && v.supplier && !eng.crop(v.cropId).micro && eng.crop(v.cropId).plantingMaterial !== 'plant');
      const v = rows[%d]; document.querySelector('.sd-var[data-variety="' + v.id + '"]').scrollIntoView({ block: 'center' }); return { id: v.id, name: v.name, supplier: v.supplier, lots: LRFApp.inventoryNow().lots.filter(l => !l.deleted).length }; })()"""
    row = js(pick % 3)
    page.wait_for_timeout(150)

    def open_lot(r):
        page.hover('.sd-var[data-variety="%s"]' % r['id'])
        page.wait_for_timeout(120)
        page.click('.sd-var[data-variety="%s"] .sd-addlot' % r['id'])
        page.wait_for_selector('.sd-lotrow')
        page.wait_for_timeout(150)

    state = """(() => { const line = document.querySelector('.sd-lotrow'), lots = LRFApp.inventoryNow().lots.filter(l => !l.deleted); if (!line) return { open: false, lots: lots.length, focus: document.activeElement.id || document.activeElement.className };
      const row = line.previousElementSibling, f = line.querySelector('form').getBoundingClientRect(), thumb = row.querySelector('.thumb').getBoundingClientRect(), scroll = document.getElementById('sdScroll').getBoundingClientRect();
      return { open: true, under: row.dataset.variety, lines: document.querySelectorAll('.sd-lotrow').length, vendor: document.getElementById('lrVendor').value, year: document.getElementById('lrYear').value, amount: document.getElementById('lrAmount').value, focus: document.activeElement.id,
        indent: f.left - thumb.left, inside: f.right <= scroll.right + 1, oneLine: new Set([...line.querySelectorAll('form > input, form > label, form > div, form > button')].map(e => Math.round((e.getBoundingClientRect().top + e.getBoundingClientRect().height / 2) / 8))).size,
        close: !!document.getElementById('lrClose'), top: document.getElementById('qlVariety').value, lots: lots.length, said: document.getElementById('lrSay').textContent, pressed: row.querySelector('.sd-addlot').getAttribute('aria-expanded') }; })()"""
    open_lot(row)
    st = js(state)
    check('“+ lot” on a variety’s row opens a line in the list directly under that row, with its vendor filled in and the cursor on the amount', st['open'] and st['under'] == row['id'] and st['lines'] == 1 and st['vendor'] == row['supplier'] and st['year'] == str(js("new Date().getFullYear()")) and st['focus'] == 'lrAmount' and st['pressed'] == 'true', st)
    check('the line sits under the variety, not to its left, inside the list, on one line, and the line at the top of the page is left alone', st['indent'] >= 0 and st['inside'] and st['oneLine'] == 1 and st['top'] == '', st)
    page.screenshot(path=os.path.join(shots, 'seeds-lot-under-row.png'))
    check('it has an × to leave without adding', st['close'])
    page.click('#lrClose')
    page.wait_for_timeout(200)
    shut = js(state)
    check('× closes it and nothing is added', not shut['open'] and shut['lots'] == row['lots'], shut)
    open_lot(row)
    page.keyboard.type('75')
    page.keyboard.press('Escape')
    page.wait_for_timeout(200)
    shut = js(state)
    check('Escape closes it too, with an amount typed and nothing added', not shut['open'] and shut['lots'] == row['lots'], shut)
    js("(() => { const x = document.getElementById('lrClose'); if (x) x.click(); })()")   # so a failure above is reported, and the rest still runs
    page.wait_for_timeout(150)
    # what is typed survives the list being drawn again (a photo arriving, a change elsewhere)
    open_lot(row)
    page.keyboard.type('12')
    page.keyboard.press('ArrowLeft')   # the cursor between the 1 and the 2
    js("LRFSeeds.select(null)")
    page.wait_for_timeout(250)
    page.keyboard.type('5')
    kept = js(state)
    check('if the list is drawn again while typing, the line keeps what was typed and the cursor stays where it was', kept['open'] and kept['amount'] == '152' and kept['focus'] == 'lrAmount', kept)
    # an amount is needed
    js("document.getElementById('lrAmount').value = ''; document.getElementById('lrAmount').dispatchEvent(new Event('input', { bubbles: true }))")
    page.keyboard.press('Enter')
    page.wait_for_timeout(200)
    empty = js(state)
    check('Enter with no amount says what is missing and adds nothing', empty['open'] and len(empty['said']) > 5 and empty['lots'] == row['lots'], empty)
    # another row: the line moves there
    other = js(pick % 6)
    open_lot(other)
    moved = js(state)
    check('“+ lot” on another row moves the line under that one', moved['open'] and moved['under'] == other['id'] and moved['lines'] == 1 and moved['vendor'] == other['supplier'] and moved['amount'] == '', moved)
    page.keyboard.type('250')
    page.click('.sd-lotrow [data-where="ordered"]')
    page.keyboard.press('Tab') if False else None
    page.click('#lrAdd')
    page.wait_for_timeout(400)
    done = js("(() => { const lots = LRFApp.inventoryNow().lots.filter(l => !l.deleted), lot = lots[lots.length - 1]; return { n: lots.length, key: lot.key, q: lot.quantity, status: lot.status, supplier: lot.supplier, open: !!document.querySelector('.sd-lotrow'), toast: document.getElementById('toast').textContent, sel: document.querySelector('#sdPanel h2') && document.querySelector('#sdPanel h2').textContent, undo: LRFApp.state.undo.length }; })()")
    check('Add records the lot for that variety, as ordered, closes the line and shows the variety', done['n'] == other['lots'] + 1 and done['key'] == 'v:' + other['id'] and done['q'] == 250 and done['status'] == 'ordered' and done['supplier'] == other['supplier'] and not done['open'] and other['name'] in done['toast'] and done['sel'] == other['name'], done)
    js("LRFApp.undo()")
    page.wait_for_timeout(300)
    check('one undo takes the lot back', js("LRFApp.inventoryNow().lots.filter(l => !l.deleted).length") == other['lots'])
    # the line at the top still adds a lot by typing a variety's name
    page.fill('#qlVariety', row['name'][:5])
    page.wait_for_timeout(200)
    check('the line at the top of the page still finds a variety as it is typed', js("!document.getElementById('qlList').hidden && document.querySelectorAll('#qlList li').length >= 1"))
    page.fill('#qlVariety', '')
    page.set_viewport_size({'width': 1280, 'height': 720})
    page.wait_for_timeout(250)
    js("document.querySelector('.sd-var[data-variety=\"%s\"]').scrollIntoView({ block: 'center' })" % row['id'])
    open_lot(row)
    narrow = js(state)
    check('at 1280 wide the line still fits inside the list, under its variety', narrow['open'] and narrow['inside'] and narrow['indent'] >= 0 and narrow['oneLine'] <= 2, narrow)
    page.screenshot(path=os.path.join(shots, 'seeds-lot-1280.png'))
    page.click('#lrClose')
    check('no script errors', not errors, errors[:4])
    browser.close()
if server:
    server.shutdown()
print('\n'.join(results))
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}))
sys.exit(1 if failed else 0)
