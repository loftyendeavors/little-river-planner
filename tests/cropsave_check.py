"""Crops: what is typed or chosen waits for Save, and Save is one step in the plan.

    python3 -I cropsave_check.py <app folder or built site> <pictures folder> [backup.zip]
"""
import functools, http.server, json, os, shutil, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import save_crops

app = Path(sys.argv[1])
backup = sys.argv[3] if len(sys.argv) > 3 else None
results = []
NURSERY = '.np-word:has([data-view-btn="trays"]) > [data-word-btn]'   # another word of the bar: its first page opens at once, unless something waits here


def check(name, ok, detail=''):
    results.append((name, bool(ok)))
    print(('ok   ' if ok else 'FAIL ') + name + ('' if ok or detail == '' else f'  [{detail}]'), flush=True)
    if not ok and os.environ.get('STOP_AT_FAIL') == '1':
        raise SystemExit


def serve(directory):
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(directory)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f'http://127.0.0.1:{server.server_address[1]}/index.html'


KEY = "() => LRFApp.contentKey()"
STEPS = "() => LRFApp.state.undo.length"
CROP = "name => LRFApp.state.engine.crops().find(c => c.name === name).id"
PRICE = "id => LRFApp.state.engine.harvestFor(id).price.value"
YIELD = "id => LRFApp.state.engine.harvestFor(id).cells.field.value"
BACK = "() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }"
WAITS = "() => [...document.querySelectorAll('#cdWrap :is(input, select).on')].map(el => el.dataset.key)"


class Crops:
    def __init__(self, browser, url, width, height, phone=False):
        self.page = page = browser.new_context(viewport={'width': width, 'height': height}, has_touch=phone, is_mobile=phone).new_page()
        page.set_default_timeout(8000)
        self.errors = []
        page.on('pageerror', lambda e: self.errors.append(str(e)))
        page.goto(url)
        self.ready()
        if backup:
            page.set_input_files('#importFile', backup)
            page.wait_for_function('!LRFApp.isSample() && LRFApp.state.plan.plantings.length > 100', timeout=60000)
            page.evaluate("() => { LRFApp.state.undo.length = 0; LRFApp.state.redo.length = 0; }")
        self.kale, self.lettuce = page.evaluate(CROP, 'Kale'), page.evaluate(CROP, 'Lettuce')

    def ready(self):
        self.page.wait_for_function('window.LRFApp?.state.ready', timeout=60000)

    def settle(self):
        self.page.wait_for_function("!document.querySelector('#cdWrap[aria-busy]')")
        self.page.evaluate("new Promise(done => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => done()), 30)))")

    def open(self, crop):
        self.page.evaluate("id => { LRFApp.setView('assume'); LRFCropView.open(id); }", crop)
        self.settle()

    def at(self, key):
        return f'#cdWrap [data-key="{key}"]'

    def type(self, key, value):
        self.page.fill(self.at(key), value)
        self.page.press(self.at(key), 'Enter')
        self.settle()

    def choose(self, key, value):
        self.page.select_option(self.at(key), value)
        self.settle()

    def press(self, hook):
        self.page.click(f'[data-hook="{hook}"]')
        self.settle()

    def there(self, sel):
        return self.page.locator(sel).count() > 0

    def js(self, code, arg=None):
        return self.page.evaluate(code, arg)


def main():
    with sync_playwright() as pw:
        chrome = '/usr/bin/google-chrome'
        browser = pw.chromium.launch(executable_path=chrome if os.path.exists(chrome) else shutil.which('chromium'), args=['--no-sandbox'])
        url = serve(app)
        c = Crops(browser, url, 1280, 900)
        page, kale, lettuce = c.page, c.kale, c.lettuce
        price, gives, storage = f'sheet|{kale}|price', f'strip|{kale}|field|yield', f'home|{kale}'
        before = c.js(KEY)

        # ── several figures, one step ──
        c.js("id => LRFApp.setSell(id, { price: 9 }, 'an earlier step')", lettuce)
        c.open(kale)
        c.type(price, '4.40')
        c.type(gives, '1.3')
        page.keyboard.press('Control+z')
        c.settle()
        check('the undo key takes back the last figure that waits, and not the plan’s own last step', c.js(WAITS) == [price] and c.js(PRICE, lettuce) == 9, c.js(WAITS))
        c.press('cd-cancel')
        c.js(BACK)
        c.settle()
        for key, value in ((price, '4.40'), (gives, '1.3'), (storage, '12')):
            c.type(key, value)
        waiting = c.js(WAITS)
        check('three figures typed wait, each marked, and the plan is as it was', c.js(KEY) == before and c.js(STEPS) == 0 and sorted(waiting) == sorted([price, gives, storage]), waiting)
        c.press('cd-cancel')
        check('Cancel writes nothing and every box reads as the plan does', c.js(KEY) == before and not c.js(WAITS) and page.input_value(c.at(price)) == f'${c.js(PRICE, kale):.2f}' and not c.there('[data-hook="cd-save"]'))
        for key, value in ((price, '4.40'), (gives, '1.3'), (storage, '12')):
            c.type(key, value)
        save_crops(page)
        after = c.js(KEY)
        read = "id => { const h = LRFApp.state.engine.harvestFor(id); return [h.price.value, h.cells.field.value, h.share.value]; }"
        check('Save writes the three as one step', c.js(STEPS) == 1 and c.js(read, kale) == [4.4, 1.3, 88], [c.js(STEPS), c.js(read, kale)])
        c.js("() => LRFApp.undo()")
        check('one Undo takes all three back', c.js(KEY) == before)
        c.js("() => LRFApp.redo()")
        page.wait_for_function('!LRFApp.pending()')
        page.wait_for_timeout(600)
        page.reload()
        c.ready()
        check('and they are there after a reload', c.js(KEY) == after and c.js(read, kale) == [4.4, 1.3, 88], c.js(read, kale))
        c.js("async () => { const id = LRFApp.state.engine.crops().find(c => c.name === 'Kale').id; await LRFApp.setSell(id, { price: null, share: null, looked: false }, 'back'); await LRFApp.setYield('crops', id, 'field', null, 'back'); LRFApp.state.undo.length = 0; }")
        base = c.js(KEY)

        # ── two changes to one record ──
        c.open(kale)
        c.choose(f'picked|{kale}', 'weekly')
        save_crops(page)
        c.type(gives, '0.7')
        save_crops(page)
        apart = c.js(KEY)
        c.js(BACK)
        c.settle()
        c.choose(f'picked|{kale}', 'weekly')
        c.type(gives, '0.7')
        save_crops(page)
        check('a crop turned to a yield a week and its yield typed on top are saved as they are when saved one after the other', c.js(KEY) == apart != base and c.js(STEPS) == 1, c.js(STEPS))
        c.js(BACK)
        c.settle()

        # ── a figure typed again counts from when it was typed last ──
        c.type(gives, '5')
        c.choose(f'picked|{kale}', 'weekly')
        c.type(gives, '0.7')
        save_crops(page)
        check('a yield typed over again after its crop was turned to a yield a week is saved as typed', c.js(KEY) == apart, c.js(YIELD, kale))
        c.js(BACK)
        c.settle()
        # the picking turned, a yield typed under it, and the picking turned back: the yield is turned with it, as when each is saved
        turns = [(f'picked|{kale}', to) for to in ('weekly', c.js("id => LRFApp.state.engine.harvestFor(id).pattern.value", kale))]
        for each in (True, False):
            c.choose(*turns[0])
            if each:
                save_crops(page)
            c.type(gives, '0.7')
            if each:
                save_crops(page)
            c.choose(*turns[1])
            save_crops(page)
            if each:
                turned = c.js(KEY), c.js(YIELD, kale)
                c.js(BACK)
                c.settle()
        check('a yield a week typed before the picking is turned back is turned with it', c.js(KEY) == turned[0] and turned[1] > 5, [c.js(YIELD, kale), turned[1]])
        c.js(BACK)
        c.settle()
        for key, value in ((price, '4.40'), (gives, '1.3'), (price, '4.60')):
            c.type(key, value)
        page.keyboard.press('Control+z')
        c.settle()
        check('and is the one the undo key takes back', c.js(WAITS) == [gives], c.js(WAITS))
        c.press('cd-cancel')
        # days and yield are kept in one record: the order they were first typed in is no difference
        growing = f'none|{kale}|field|growing'
        for key, value in ((growing, '70'), (gives, '1.3'), (growing, '72')):
            c.type(key, value)
        page.keyboard.press('Control+z')
        c.settle()
        check('days typed twice, with a yield between, wait once', c.js(WAITS) == [gives], c.js(WAITS))
        c.press('cd-cancel')
        # a last picking on no day of the year is turned down
        c.open('farm')
        c.js("() => LRFCropView.hold('farm|end', '11-20')")
        c.settle()
        first = c.js(WAITS), c.js("() => document.querySelector('[data-hook=cd-save]')?.textContent")
        c.js("() => LRFCropView.hold('farm|end', '99-99')")
        c.settle()
        check('a figure turned down leaves the one that waited before it', first[1] is not None and (c.js(WAITS), c.js("() => document.querySelector('[data-hook=cd-save]')?.textContent")) == first and c.there('[data-hook="cd-said"]'), first)
        c.press('cd-cancel')
        c.open(kale)

        # ── a crop's only figure cleared in the same Save that changes another crop ──
        note = "id => !!(((LRFApp.state.plan.lrfNext || {}).facts || {}).crops || {})[id]"
        page.click('[data-hook="cd-table"]')
        c.settle()
        page.click('[data-hook="cd-figure"][data-figure="seed"]')
        c.settle()
        one, two = c.js("() => { const A = LRFApp, own = new Set(A.state.plan.crops.map(c => c.id)); return [...document.querySelectorAll('#cdWrap input[data-key^=\"rec|\"][data-key$=\"|germ\"]')].map(el => el.dataset.key.split('|')[1]).filter(id => !own.has(id)).slice(0, 2); }")
        c.type(f'rec|{one}|germ', '70')
        save_crops(page)
        noted = c.js(note, one)
        c.type(f'rec|{one}|germ', '')
        c.type(f'rec|{two}|germ', '71')
        save_crops(page)
        check('a crop whose only figure is cleared keeps no note of it, whatever else is saved with it', noted and not c.js(note, one) and c.js(note, two), [noted, c.js(note, one), c.js(note, two)])
        c.js(BACK)
        c.settle()
        page.click('[data-hook="cd-figure"][data-figure="trays"]')
        c.settle()
        c.type(f'rec|{one}|spc', '3')
        save_crops(page)
        page.click('[data-hook="cd-figure"][data-figure="seed"]')
        c.settle()
        c.open(one)
        whole = "id => { const n = (((LRFApp.state.plan.lrfNext || {}).facts || {}).crops || {})[id]; return !!(n && n.create) && Object.keys(n.create).sort().join(); }"
        first = c.js(whole, one)
        held = c.js(KEY)
        for value in ('', '3'):
            c.type(f'rec|{one}|spc', value)
        check('its only figure cleared and typed back waits no more, and the plan and its note are as they were', not c.js(WAITS) and not c.there('[data-hook="cd-save"]') and c.js(KEY) == held, c.js(WAITS))
        if c.there('[data-hook="cd-cancel"]'):
            c.press('cd-cancel')
        c.open(two)
        for value in ('71', ''):
            c.type(f'rec|{two}|germ', value)
        check('a figure typed on a crop with none of its own, and emptied again, waits no more', not c.js(WAITS) and not c.there('[data-hook="cd-save"]'), c.js(WAITS))
        if c.there('[data-hook="cd-cancel"]'):
            c.press('cd-cancel')
        c.open(one)
        c.type(f'rec|{one}|spc', '')
        c.type(f'rec|{one}|germ', '71')
        save_crops(page)
        check('a crop whose only figure is cleared and another typed keeps its note whole, so a backup cannot lose the new one', first == 'id,spc' and c.js(whole, one) == 'germ,id', [first, c.js(whole, one)])
        c.js(BACK)
        c.settle()

        # ── a figure saved, and put back by a later Save ──
        page.click('[data-hook="cd-table"]')
        c.settle()
        kept = c.js("() => LRFApp.state.plan.crops.map(r => r.id).find(id => document.querySelector(`#cdWrap [data-key=\"rec|${id}|germ\"]`))")
        c.type(f'rec|{kept}|germ', '61')
        save_crops(page)
        noted = c.js(note, kept)
        c.type(f'rec|{kept}|germ', '')
        save_crops(page)
        check('a figure put back by a later Save keeps no note, so a newer backup is not written over', noted and not c.js(note, kept), [kept, noted, c.js("() => (LRFApp.state.plan.lrfNext || {}).facts")])
        c.js(BACK)
        c.settle()

        # ── a figure emptied that the library has: none is not the library's ──
        tray = c.js("""() => { const A = LRFApp, c = LRFLibrary.crops.find(c => c.micro && c.seedG > 0 && !A.state.plan.crops.some(r => r.id === c.id)) || LRFLibrary.crops.find(c => c.micro && c.seedG > 0);
          const had = A.state.plan.crops.find(r => r.id === c.id) || null, after = { ...(had || { id: c.id }), liveSow: { how: 'open' } }; delete after.seedG;
          A.commit('Sown in an open tray', [{ kind: 'crop', before: had, after }], { unchecked: true }); return c.id; }""")
        c.open(tray)
        c.type(f'live|{tray}|grams', '')
        waited = c.js(WAITS)
        save_crops(page)
        check('emptying a seed weight that comes from the library is saved as none', waited == [f'live|{tray}|grams'] and c.js("id => LRFApp.state.engine.crop(id).seedG", tray) is None, [waited, c.js("id => LRFApp.state.engine.crop(id).seedG", tray)])
        c.js(BACK)
        c.settle()
        c.open(kale)

        # ── a price confirmed with a unit that waits, and the tick taken off again ──
        c.js("async id => { await LRFApp.setLooked(id, true); LRFApp.state.undo.length = 0; }", kale)
        ticked = c.js(KEY)
        units = c.js("k => [...document.querySelector(`#cdWrap [data-key=\"${k}\"]`).options].map(o => o.value)", f'unit|{kale}')
        c.choose(f'unit|{kale}', next(u for u in units if u and u[0] != '+' and u != c.js("id => LRFApp.state.engine.harvestFor(id).unit.value", kale)))
        shows = "() => !!document.querySelector('#cdSheet [data-hook=\"cd-tick\"][aria-pressed=\"true\"]')"
        pressed = []
        for sel in ('[data-hook="cd-confirm"]', '#cdSheet [data-hook="cd-tick"]'):
            page.click(sel)
            c.settle()
            pressed.append(c.js(shows))
        c.press('cd-cancel')
        check('a price confirmed while its unit waits can be unticked again, and Cancel leaves the plan as it was', pressed == [True, False] and c.js(KEY) == ticked, [pressed, c.js(KEY) == ticked])
        c.js("async id => { await LRFApp.setLooked(id, false); LRFApp.state.undo.length = 0; }", kale)

        # ── what is typed while a Save is still at work ──
        c.js("""() => { const A = LRFApp, real = A.saveDraft; A.saveDraft = async (d, ...rest) => { A.saveDraft = real; const then = { ...d, steps: d.steps.slice() }; await new Promise(done => setTimeout(done, 500)); return real(then, ...rest); }; }""")
        c.type(price, '4.40')
        page.click('[data-hook="cd-save"]')
        page.fill(c.at(gives), '1.3')
        page.press(c.at(gives), 'Enter')
        page.wait_for_function("LRFApp.state.undo.length === 1")
        c.settle()
        check('a figure typed while Save is at work waits for the next one', c.js(PRICE, kale) == 4.4 and c.js(YIELD, kale) != 1.3 and c.js(WAITS) == [gives] and page.input_value(c.at(gives)) == '1.3', [c.js(PRICE, kale), c.js(YIELD, kale), c.js(WAITS)])
        c.press('cd-cancel')
        c.js(BACK)
        c.settle()

        # ── a change from elsewhere while something waits ──
        elsewhere = "([id, change]) => LRFApp.setSell(id, change, 'from elsewhere')"
        c.type(gives, '1.3')
        c.js(elsewhere, [lettuce, {'price': 9}])
        c.js(elsewhere, [kale, {'price': 8}])
        c.settle()
        check('a change that arrives while a yield waits is in the plan, and the yield goes on waiting', c.js(PRICE, kale) == 8 and c.js(WAITS) == [gives] and page.input_value(c.at(gives)) == '1.3' and c.js(YIELD, kale) != 1.3)
        save_crops(page)
        check('Save then keeps what arrived and what was typed', [c.js(PRICE, lettuce), c.js(PRICE, kale), c.js(YIELD, kale)] == [9, 8, 1.3])
        c.js("() => LRFApp.undo()")
        check('and its Undo takes back only what was typed', [c.js(PRICE, lettuce), c.js(PRICE, kale)] == [9, 8] and c.js(YIELD, kale) != 1.3)
        c.js(BACK)
        c.settle()
        c.type(price, '4.40')
        c.js(elsewhere, [kale, {'price': 8}])
        c.settle()
        said = page.locator('[data-hook="cd-said"]').inner_text() if c.there('[data-hook="cd-said"]') else ''
        check('where the very figure that waits is changed elsewhere the page says what it is now, and the typed one still waits', '8.00' in said and c.js(PRICE, kale) == 8 and page.input_value(c.at(price)) == '$4.40', said)
        c.press('cd-cancel')
        check('Cancel then shows what arrived', page.input_value(c.at(price)) == '$8.00')
        c.js(BACK)
        c.settle()

        # ── what a figure asks before it is written is asked once, and a change that arrives under the window is kept ──
        days = c.js("""() => { const A = LRFApp, e = A.state.engine; for (const m of LRFCropView.crops().list) { const p = m.places.find(p => p.env === 'field' && p.n); if (!p || m.hc.micro || m.cover) continue;
          const d = A.draft(); d.app.setAssumption('crops', m.id, 'field', 160, 'x'); if (d.steps.length && A.impact(e, d.app.state.engine).overlaps) return { id: m.id, key: `|${m.id}|field|growing` }; } return null; }""")
        c.open(days['id'])
        growing = c.js("end => [...document.querySelectorAll('#cdSheet input')].map(el => el.dataset.key || '').find(k => k.endsWith(end))", days['key'])
        c.type(growing, '160')
        c.type(f'sheet|{days["id"]}|price', '7.70')
        held = c.js(KEY)
        page.click('[data-hook="cd-save"]')
        page.wait_for_selector('dialog[open]')
        windows = page.locator('dialog[open]').count()
        page.click('dialog[open] .dialog-actions .btn:not(.primary)')
        c.settle()
        check('ground that Save would book twice is asked about once for all of it, and Cancel there leaves it all waiting', windows == 1 and c.js(KEY) == held and len(c.js(WAITS)) == 2, [windows, c.js(WAITS)])
        page.click('[data-hook="cd-save"]')
        page.wait_for_selector('dialog[open]')
        other = kale if days['id'] != kale else lettuce
        c.js(elsewhere, [other, {'price': 6.6}])
        for _ in range(3):   # the window asks again about the plan as it now stands
            page.click('dialog[open] .btn.primary')
            page.wait_for_function("document.querySelector('dialog[open]') || !document.querySelector('[data-hook=cd-save]')")
            if not c.there('dialog[open]'):
                break
        c.settle()
        check('a change that arrives while that window is open is kept, beside what was saved', [c.js(PRICE, other), c.js(PRICE, days['id'])] == [6.6, 7.7], [c.js(PRICE, other), c.js(PRICE, days['id'])])
        c.js(BACK)
        c.settle()
        check('and the plan is as it was', c.js(KEY) == base)

        # ── leaving with something waiting ──
        c.open(kale)
        c.type(price, '4.40')
        page.click(f'#cdList [data-crop="{lettuce}"] .np-cr-name')
        c.press('cd-leave-stay')
        check('another crop pressed asks first, and Stay stays with the figure waiting', c.js("() => LRFCropView.state.cur") == kale and c.js(WAITS) == [price])
        page.click(NURSERY)
        c.press('cd-leave-stay')
        check('so does another page', c.js("() => LRFApp.state.view") == 'assume' and c.js(WAITS) == [price])
        check('and closing the window', c.js("() => !window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"))
        page.click(NURSERY)
        page.click('[data-hook="cd-leave-go"]')
        page.wait_for_function("LRFApp.state.view !== 'assume'")
        c.open(kale)
        check('Leave without saving goes there with the plan as it was, and nothing waits after', c.js(KEY) == base and not c.js(WAITS) and c.js("() => window.dispatchEvent(new Event('beforeunload', { cancelable: true }))"))

        # ── One figure ──
        page.click('[data-hook="cd-table"]')
        c.settle()
        page.click('[data-hook="cd-figure"][data-figure="price"]')
        c.settle()
        for crop, value in ((kale, '4.40'), (lettuce, '3.10')):
            c.type(f'row|{crop}|price', value)
        c.press('cd-confirm-rest')
        check('in One figure two prices and every other price confirmed wait together', c.js(KEY) == base)
        save_crops(page)
        done = c.js("() => { const A = LRFApp, y = A.planYear(), all = LRFCropView.crops(); return { open: all.open.length, one: A.state.undo.length, mark: [...new Set(all.list.map(m => ((A.state.plan.assumptions.sell || {})[m.id] || {}).looked).filter(x => x != null))], y }; }")
        check('one Save writes the prices and confirms the rest with the mark one tick makes', [c.js(PRICE, kale), c.js(PRICE, lettuce)] == [4.4, 3.1] and done['open'] == 0 and done['one'] == 1 and done['mark'] == [done['y']], done)
        c.js("() => LRFApp.undo()")
        check('and one Undo takes it all back', c.js(KEY) == base)
        check('no script stopped', not c.errors, c.errors[:3])

        # ── on a phone ──
        c = Crops(browser, url, 390, 844, phone=True)
        page, base = c.page, c.js(KEY)
        c.js("() => LRFSowView.openPage('assume')")
        c.open(c.kale)
        was = c.js(YIELD, c.kale)
        c.type(gives, '1.3')
        keys = c.js("() => ['cd-cancel', 'cd-save'].map(k => { const r = document.querySelector(`[data-hook=\"${k}\"]`).getBoundingClientRect(); return [Math.round(r.top), Math.round(r.height), r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight]; })")
        check('on a phone Cancel and Save stand side by side, in sight and high enough for a thumb', keys[0][0] == keys[1][0] and all(k[1] >= 44 and k[2] for k in keys), keys)
        page.click('#phoneBar [data-place="today"]')
        c.press('cd-leave-stay')
        check('another page asks first there too, and Stay keeps the page up', page.locator('[data-hook="cd-save"]').is_visible() and c.js(WAITS) == [gives])
        page.click('#phoneBar [data-place="today"]')
        page.click('[data-hook="cd-leave-save"]')
        page.wait_for_function("LRFApp.state.view !== 'assume' || !document.querySelector('#cdWrap').getClientRects().length")
        check('and Save there saves and goes on', c.js(YIELD, c.kale) == 1.3 != was and c.js(KEY) != base)
        c.js("() => LRFSowView.openPage('assume')")
        c.open(c.kale)
        c.type(gives, '1.4')
        c.js("() => LRFSowView.openPage('trays')")
        page.click('[data-hook="cd-leave-save"]')
        page.wait_for_function("LRFApp.state.view !== 'assume'")
        page.wait_for_timeout(300)
        check('and goes on to the page that was pressed', c.js("() => LRFApp.state.view") == 'trays' and c.js(YIELD, c.kale) == 1.4, c.js("() => LRFApp.state.view"))
        check('no script stopped on a phone', not c.errors, c.errors[:3])
        browser.close()


try:
    main()
except SystemExit:
    pass
except Exception as error:   # a window that never came, say: the lines before it do not stand for the whole
    results.append(('the check finished', False))
    print(str(error)[:600], file=sys.stderr)
finally:
    failed = [n for n, ok in results if not ok]
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}, ensure_ascii=False))
