"""The Map of a new grower with one field of 120 beds (js/mapfold.js, #1414): python3 -I new_farm_check.py <app-dir> <plan.json>
The field is made of the made-up farm's own crops (tests/farm/new_farms.cjs). On a laptop and on a phone, each on a page of its own:
  1. opening the Map and changing the window's size write nothing in the plan
  2. on the laptop a press on a bed opens the ten it stands in, every ten once, and the next ten is one step away; on the phone the field opens whole
  3. a crop goes into an open bed, and one Undo takes it out
And on the laptop, a window that changes its size under an open garden, a planting carried from one row to another, and the field set down by hand: it goes as one garden, and one Undo brings it back.
How many rows there are, and what is kept when a garden is moved, is mapfold_test.cjs. No picture is compared and no wording is checked.
"""
import asyncio, functools, http.server, json, subprocess, sys, threading, traceback
from pathlib import Path
from playwright.async_api import async_playwright, TimeoutError as PlaywrightTimeoutError
APP, PLAN = sys.argv[1:3]
FIELD = subprocess.run(['node', str(Path(__file__).parent / 'farm/new_farms.cjs'), APP, PLAN, 'field'], capture_output=True, text=True, check=True).stdout
results = []
def check(name, ok, detail=None): results.append({'name': name, 'ok': bool(ok), 'detail': None if ok else detail})
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=APP)); threading.Thread(target=server.serve_forever, daemon=True).start()
KEPT = 'JSON.stringify([LRFApp.state.plan.gardens, LRFApp.state.plan.beds, LRFApp.state.plan.plantings, LRFApp.state.undo.length])'
AT = "id => { const v = LRFMapPage.view(), m = v.host.getBoundingClientRect(), q = v.place(id); return [m.x + q[0] + q[2] / 2, m.y + q[1] + q[3] / 2]; }"
# the farm and an open garden have come to rest: nothing of them has moved in ten pictures of the screen
RESTS = """async () => { let was = '', same = 0; const v = LRFMapPage.view(), frame = () => new Promise(r => requestAnimationFrame(r));
  while (same < 10) { await frame(); const now = LRFMapPage.acts().garden.now, at = JSON.stringify([v.s, v.cam, LRFMapPage.studio().idle(), now && now.ok, [...document.querySelectorAll('.np-fm, .np-fm > *, .np-window')].map(e => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, getComputedStyle(e).opacity, getComputedStyle(e).visibility]; })]); same = at === was ? same + 1 : 0; was = at; } }"""
OPEN = "(() => { const now = LRFMapPage.acts().garden.now; return now && now.ok ? now.garden.beds.map(b => +b.number) : null; })()"
ROWS = "[...new Set(LRFMapPage.lay().gardens[0].beds.map(b => b.q[1]))].length"

async def tried(browser, where, size, rows, hand):
    c = await browser.new_context(viewport=size, has_touch=hand, is_mobile=hand, service_workers='block'); g = await c.new_page(); g.set_default_timeout(15000); errors = []; E = g.evaluate
    g.on('pageerror', lambda e: errors.append(str(e))); await c.route(lambda u: not u.startswith('http://127.0.0.1'), lambda r: r.abort())
    async def still(): await E(RESTS)
    async def press(id): await g.mouse.click(*await E(AT, id)); await g.wait_for_function(f'!!{OPEN}'); await still()
    async def comes(what, to):                                # the plan is written a moment after the press
        try: await g.wait_for_function(f'to => {what} === to', arg=to); return True
        except PlaywrightTimeoutError: return await E(what) == to
    async def whole(): await E('LRFMapPage.acts().whole()'); await g.wait_for_function("!LRFMapPage.acts().garden.now"); await still()
    async def plants():                                       # the crops that can go in stand open: the first of them, and Undo
        if await E("LRFMapPage.acts().mode() === 'succession'"):   # what fits the bed comes first; any other crop is behind it
            await g.locator('[data-hook="su-all"]:visible, [data-hook="su-another"]:visible').first.click()
            if await E("LRFMapPage.acts().mode() === 'succession'"): await g.locator('[data-hook="su-another"]:visible').click()
            await still()
        crop = g.locator('.np-map-row[data-crop]:visible').first; several = await crop.get_attribute('aria-expanded') is not None; await crop.click(); await still()
        if several: await g.locator('.np-map-row[data-kind]:visible').first.click(); await still()
        stands = "LRFApp.state.engine.plantingsIn('big-field-89').length"; await g.locator('.np-doing .np-key[data-look=go]').click(); there = await comes(stands, 1); await still(); await g.locator('#toast button', has_text='Undo').click()
        check(f'{where}: a crop goes into an open bed, and one Undo takes it out', there and await comes(stands, 0), there)
    await g.goto(f'http://127.0.0.1:{server.server_port}/#map'); await g.wait_for_function('window.LRFMapPage && LRFApp.state.ready')
    await E("t => LRFApp.importBackup(new File([t], 'plan.json'), { exact: true, asked: true })", FIELD); await g.wait_for_function('LRFApp.state.plan.beds.length === 120')
    before = await E(KEPT); await E("LRFApp.setView('map')"); await g.wait_for_selector('#mapPage[data-ready]'); await E('LRFMapPage.whenReady()'); await still()
    narrow = size['width'] - 30 if hand else 1280
    if hand:
        await g.set_viewport_size({**size, 'width': narrow}); await still(); await g.set_viewport_size(size); await still(); tiles = g.locator('.np-fm-tile'); n = await tiles.count(); await tiles.first.tap(); await still()
        beds = await E("() => [...document.querySelectorAll('.np-fm-plot > [data-bed]')].map(b => { const r = b.getBoundingClientRect(); return [LRFMapPage.lay().bed(b.dataset.bed).number, r.left >= 0 && r.right <= innerWidth && r.width >= 17]; })")
        check(f'{where}: the field is one tile, which opens all its beds in their order, and showing it writes nothing', n == 1 and [int(b[0]) for b in beds] == list(range(1, 121)) and all(b[1] for b in beds) and await E(KEPT) == before, [n, beds[:3], len(beds)])
        await g.locator('.np-fm-plot [data-bed="big-field-89"]').tap(); await still(); await plants(); await still(); check(f'{where}: the field is still open after it', len(await E(OPEN)) == 120)
        check(f'{where}: no error', not errors, errors[:3]); await c.close(); return
    drawn = await E(ROWS); await g.set_viewport_size({**size, 'width': narrow}); await still(); await g.set_viewport_size(size); await still()
    check(f'{where}: the field is one garden, its beds in {rows} rows, and showing it writes nothing', drawn == rows == await E(ROWS) and await E('LRFMapPage.lay().gardens.length') == 1 and await E(KEPT) == before, [drawn, await E(ROWS)])

    wrong = []
    for ten in range(12):
        bed = ten * 10 + ten % 10 + 1; await press(f'big-field-{bed}'); got = await E(OPEN); await whole()
        if got != list(range(ten * 10 + 1, ten * 10 + 11)): wrong.append([bed, got])
    check(f'{where}: a bed pressed opens its own ten, in each of the twelve', not wrong, wrong)
    await press('big-field-83'); await E('LRFMapPage.acts().next(1)'); await still(); await g.wait_for_function(f'!!{OPEN}'); got = await E(OPEN); check(f'{where}: the next ten after it', got == list(range(91, 101)), got); await whole()

    await press('big-field-89'); await g.locator('#mapPage [data-bed="big-field-89"]').click(); await still(); await plants(); await still(); await E('LRFMapPage.acts().esc()'); await whole()
    waits = 'LRFMapPage.acts().waits()'; await press('big-field-23'); await E('LRFMapPage.acts().settings()'); await g.locator('[data-hook=garden-kind]').click(); await g.locator('.np-set-choice .np-pop button').last.click(); await still(); held = await E(waits); seen = []
    for wide in (3300, size['width']): await g.set_viewport_size({**size, 'width': wide}); await g.wait_for_function(f'n => {ROWS} === n', arg=1 if wide == 3300 else rows); await still(); await g.wait_for_function(f'!!{OPEN}'); seen.append([len(await E(OPEN)), await E(waits)])
    check(f'{where}: the window made so wide that the field stands in one row, and back: the garden stays open and its settings still wait for Save', held and seen == [[120, True], [10, True]], [held, seen]); await E('LRFMapPage.acts().esc()'); await whole()
    first = "(LRFApp.state.plan.plantings.find(p => p.id === 'n1') || {}).bedId"; a, b = await E(AT, 'big-field-1'), await E(AT, 'big-field-89')
    async def carry(a, b, over): await g.mouse.move(*a); await g.mouse.down(); await g.mouse.move(a[0] + 18, a[1] + 12, steps=4); await g.wait_for_selector('[data-hold]'); await g.mouse.move(*b, steps=10); await g.wait_for_selector(over); await g.mouse.up()
    await carry(a, b, '.np-target:not([hidden])'); there = await comes(first, 'big-field-89'); await still(); await g.locator('#toast button', has_text='Undo').click(); check(f'{where}: a planting carried from the first row to an open bed in the third stands there, and one Undo brings it back', there and await comes(first, 'big-field-1'), [there, await E(first)]); await still()
    sheet, beds = 'LRFMapPage.lay().gardens[0].sheet', 'LRFMapPage.lay().gardens[0].beds.map(b => b.q)'; was, stood = await E(sheet), await E(beds); await g.get_by_role('button', name='Arrange').click(); await still()
    top = await E("(() => { const v = LRFMapPage.view(), m = v.host.getBoundingClientRect(), r = v.screen(v.lay.gardens[0].sheet); return [m.x + r[0] + r[2] / 2, m.y + r[1] + 4]; })()"); await carry(top, [top[0] - 90, top[1] + 60], '[data-hold]'); await g.wait_for_function(f'was => {sheet}[0] !== was', arg=was[0]); await still()
    now, moved = await E(sheet), await E(beds); by = [now[0] - was[0], now[1] - was[1]]; one = await E('LRFApp.state.plan.gardens.map(g => g.onMap)')
    check(f'{where}: arranged by hand, the field goes as one garden with all its rows', now[2:] == was[2:] and all(abs(q[0] - p[0] - by[0]) < 0.01 and abs(q[1] - p[1] - by[1]) < 0.01 for p, q in zip(stood, moved)) and len(one) == 1 and one[0]['x'] == now[0], [was, now, one])
    await g.locator('.np-doing').get_by_role('button', name='Undo').click(); await g.wait_for_function(f'was => {sheet}[0] === was', arg=was[0]); await still(); check(f'{where}: one Undo sets it back, and nothing stays in the plan', json.loads(await E(KEPT))[:3] == json.loads(before)[:3])
    check(f'{where}: no error', not errors, errors[:3]); await c.close()

async def main():
    async with async_playwright() as p:
        import os
        b = await p.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])
        for name, r in zip(('laptop', 'phone'), await asyncio.gather(tried(b, 'laptop', {'width': 1707, 'height': 842}, 3, False), tried(b, 'phone', {'width': 390, 'height': 844}, 0, True), return_exceptions=True)):
            if isinstance(r, Exception): check(f'{name}: went through to the end', False, [str(r)[:200]] + [f'{x.lineno}:{x.colno}' for x in traceback.extract_tb(r.__traceback__) if x.filename == __file__])
        await b.close()
    failed = [r for r in results if not r['ok']]; print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [r['name'] for r in failed], 'details': failed}, ensure_ascii=False, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
asyncio.run(main())
