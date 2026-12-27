"""Making a garden, and changing one (#1413: js/gardenmaker.js, js/mapedit.js, js/layoutpanel.js), on a computer, on a phone and on two
devices at once: python3 -I gardenmaker_check.py <app-dir> <plan.json> <repo-dir>
What the page says and saves is held to figures counted here from the beds themselves; the arithmetic is gardenmaker_test.cjs, and the grips,
the keys and everything else of Edit layout is tools/map_check.py.
  1. "Twelve beds, 30 inches by 50 feet, 18 inch paths" is a block 46 ft 6 in by 50 ft with 1,500 sq ft of beds; kept, it is one step with one Undo
  2. changes gather: each has a line with its own Undo, the plan is untouched, Cancel leaves it exactly as it was, one Save is one step with one Undo,
     and no other garden's place on the Map moves
  3. beds taken out: nothing in them, they go; plantings not sown yet, the grower is asked and they move only on that word; sown and still picked,
     the beds stay, the page says until which day, no row moves, and the rest of the change is saved
  4. two devices change the same garden: what the other one saved is kept, and so is what waits here; a garden taken out there is said here
  5. another page with changes waiting: asked once, and nothing is lost by staying
  6. on a phone a garden is made with four numbers and laid with a press; the laptop has it in the same place
"""
import asyncio, functools, http.server, json, math, os, socket, subprocess, sys, threading, time, urllib.request
from playwright.async_api import async_playwright
APP, PLAN, REPO = sys.argv[1:4]
results = []
def check(name, ok, detail=None): results.append({'name': name, 'ok': bool(ok), 'detail': None if ok else detail})
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
# a day on which the carrots below are being picked
CLOCK = "(() => { const D = Date, at = +new D('2027-07-23T12:00:00'), t0 = performance.now(); globalThis.Date = class extends D { constructor(...a) { a.length ? super(...a) : super(at + performance.now() - t0); } static now() { return at + performance.now() - t0; } }; })()"
FIELD, OTHER = 'g-south-field', 'g-long-rows'
WORDS = 'Twelve beds, 30 inches by 50 feet, 18 inch paths'
KEY = 'two words twice two words twice'
STANDS = """id => { const A = LRFApp, S = A.state, e = S.engine, L = LRFMapEdit, beds = S.plan.beds.filter(b => b.gardenId === id && b.active !== false);
  return { key: A.contentKey(), undo: S.undo.length, on: L.on(), beds: beds.length, widths: [...new Set(beds.map(b => b.w))], lengths: [...new Set(beds.map(b => b.l))], gardens: S.plan.gardens.length, all: S.plan.beds.length,
    onMap: JSON.stringify(S.plan.gardens.filter(g => g.onMap).map(g => [g.id, g.onMap])), lines: [...document.querySelectorAll('#leChanges [data-change]')].map(x => x.innerText.replace(/\\s+/g, ' ')),
    save: (document.getElementById('leSave') || {}).textContent || '', shut: !!(document.getElementById('leSave') || {}).disabled, twice: LRFPanels.settleCount(),
    rows: JSON.stringify(S.plan.plantings.map(p => { const r = e.calc(p); return [p.id, p.bedId, p.date, r && +r.first, r && +r.last, r && r.start, r && r.len]; }).sort()) }; }"""
SAID = "() => [...document.querySelectorAll('[data-hook=layout-held], [data-hook=layout-ask]')].map(x => ({ hook: x.dataset.hook, text: x.innerText.replace(/\\s+/g, ' '), keys: [...x.querySelectorAll('button')].map(b => b.dataset.hook) }))"


def block(beds, per):
    """A garden's beds as one block, from where each lies: how wide and how long it is, in feet, and the paths between its beds."""
    rot = math.radians(beds[0]['px']['rot']); c, s = math.cos(rot), math.sin(rot)
    at = sorted((((b['px']['x'] * c + b['px']['y'] * s) * per, (b['px']['y'] * c - b['px']['x'] * s) * per, b['w'], b['l']) for b in beds))
    paths = [round(q[0] - q[2] / 2 - p[0] - p[2] / 2, 1) for p, q in zip(at, at[1:])]
    return {'wide': round(at[-1][0] + at[-1][2] / 2 - at[0][0] + at[0][2] / 2, 1), 'long': round(max(a[1] + a[3] / 2 for a in at) - min(a[1] - a[3] / 2 for a in at), 1), 'paths': sorted(set(paths)), 'sqft': sum(b['w'] * b['l'] for b in beds)}


def subject():
    """The made-up farm with every garden set on the Map by hand, a garden of 15 beds, and nothing in its last three."""
    plan = json.load(open(PLAN)); last = [b for b in plan['beds'] if b['gardenId'] == FIELD and b['bed'] in ('13', '14', '15', '16')]
    gone = {b['id'] for b in last}; plan['beds'] = [b for b in plan['beds'] if not (b['id'] in gone and b['bed'] == '16')]; plan['plantings'] = [p for p in plan['plantings'] if p['bedId'] not in gone]
    for i, g in enumerate(plan['gardens']): g['onMap'] = {'x': 100 + 230 * (i % 6), 'y': 100 + 230 * (i // 6)}
    ids = [b['id'] for b in sorted(last, key=lambda b: int(b['bed'])) if b['bed'] != '16']
    carrot = {k: v for k, v in next(p for p in plan['plantings'] if p['cropId'] == 'carrot' and p.get('hw') and p['date'] < '2027-05-01').items() if k not in ('id', 'bedId', 'ft', 'startFt')}
    return plan, ids, carrot


async def main():
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=APP)); threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}/'; plan, LAST, carrot = subject()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def page(w, h, phone=False, holds=plan):   # holds: the plan the device has
            c = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=phone, has_touch=phone, service_workers='block'); await c.add_init_script(CLOCK)
            g = await c.new_page(); g.set_default_timeout(12000); g.errors = []; g.on('pageerror', lambda e: g.errors.append(str(e)))
            await g.goto(base); await g.wait_for_function('window.LRFApp && LRFApp.state.ready')
            await g.evaluate("t => LRFApp.importBackup(new File([t], 'plan.json'), { exact: true, asked: true })", json.dumps(holds)); await g.wait_for_function("n => LRFApp.state.plan.beds.length === n", arg=len(holds['beds']))
            await g.evaluate("() => { LRFApp.state.undo.length = 0; LRFApp.emit('plan'); }")
            return g
        async def stands(g, id=FIELD): await g.wait_for_timeout(250); return await g.evaluate(STANDS, id)
        async def beds(g, id): return await g.evaluate("id => LRFApp.state.plan.beds.filter(b => b.gardenId === id && b.active !== false)", id)
        async def typed(g, id, value): await g.locator(f'#{id}').fill(str(value)); await g.locator(f'#{id}').press('Tab'); await g.wait_for_timeout(200)
        async def pick(g, id): await g.evaluate("id => { LRFMapEdit.pickGarden(id); }", id); await g.wait_for_timeout(150)
        g = await page(1707, 842); per = plan['map']['ftPerPx']

        # 1. the example, made by its words
        await g.evaluate("LRFMapEdit.open({})"); was = await stands(g); await g.locator('#leNew').click(); await g.wait_for_timeout(500)
        await g.locator('#gmSay').fill(WORDS); await g.locator('#gmSay').press('Enter'); await g.wait_for_timeout(500); said = await g.evaluate("() => ({ sum: document.getElementById('gmSum').innerText.replace(/\\s+/g, ' '), four: ['gmBeds', 'gmWidth', 'gmLength', 'gmPath'].map(id => +document.getElementById(id).value), on: document.querySelectorAll('#mapOver .le-new').length, red: document.querySelectorAll('#mapOver .le-new.bad').length })")
        check('the words are the four numbers, and the page says 46 ft 6 in by 50 ft and 1,500 sq ft of beds', said['four'] == [12, 30, 50, 18] and '46 ft 6 in by 50 ft' in said['sum'] and '1,500 sq ft' in said['sum'], said)
        check('the block lies on the ground bed by bed, on nothing else, and the plan has none of it', said['on'] == 12 and said['red'] == 0 and (await stands(g))['key'] == was['key'], said)
        await g.locator('#gmSay').fill('some beds near the barn'); await g.locator('#gmSay').press('Enter'); await g.wait_for_timeout(200); a = await g.evaluate("() => [document.querySelector('[data-hook=maker-why]')?.textContent || '', +document.getElementById('gmBeds').value]"); check('words that hold no numbers are said not to be understood, and change nothing', len(a[0]) > 10 and a[1] == 12, a)
        await typed(g, 'gmName', 'Test Field'); await g.locator('#gmKeep').click(); now = await stands(g); made = await g.evaluate("() => LRFApp.state.plan.gardens.find(g => g.name === 'Test Field')"); all12 = await beds(g, made['id']) if made else []; lies = block(all12, per) if all12 else None
        check('kept, the garden is in the plan with its 12 beds, in one step', made and made['type'] == 'field' and now['undo'] == was['undo'] + 1 and now['gardens'] == was['gardens'] + 1 and sorted(int(x['bed']) for x in all12) == list(range(1, 13)), [now['undo'], now['gardens'], len(all12)])
        check('on the ground it is 46.5 ft by 50 ft, 1.5 ft between every two beds, 1,500 sq ft', lies and lies['wide'] == 46.5 and lies['long'] == 50 and lies['paths'] == [1.5] and lies['sqft'] == 1500, lies)
        check('no crop and no other garden’s place on the Map moved', now['rows'] == was['rows'] and now['onMap'] == was['onMap'])
        await g.evaluate('LRFApp.undo()'); a = await stands(g); check('one Undo takes the garden and its beds out again', a['key'] == was['key'] and a['all'] == was['all'], [a['undo'], a['all'], was['all']])

        # 2. changes gather
        await pick(g, FIELD); await typed(g, 'fLayW', 36); await pick(g, OTHER); await typed(g, 'leRowPath', 30); await pick(g, FIELD); await typed(g, 'leCount', 14); a = await stands(g)
        check('three changes to two gardens are two lines with an Undo each, waiting: the plan is as it was', len(a['lines']) == 2 and a['key'] == was['key'] and a['undo'] == was['undo'] and a['save'] == 'Save 2 changes' and all('Undo' in x for x in a['lines']), [a['lines'], a['save']])
        await g.locator('#leCancel').click(); a = await stands(g); check('Cancel: nothing waits, and the plan is exactly as it was', not a['lines'] and a['key'] == was['key'] and a['undo'] == was['undo'] and a['on'], a['lines'])
        await pick(g, FIELD); await typed(g, 'fLayL', 200); a = await stands(g); q = await g.evaluate("() => document.getElementById('toast').innerText"); check('beds typed so long that they would lie on another garden are refused, with its name, and nothing waits', not a['lines'] and 'would lie on' in q, [a['lines'], q])
        await pick(g, FIELD); await typed(g, 'fLayW', 36); await pick(g, OTHER); await typed(g, 'leRowPath', 30); own = {i: block(await beds(g, i), per) for i in (FIELD, OTHER)}; await g.locator(f'#leChanges [data-change^="{OTHER}"] button').click(); a = await stands(g)
        check('a line’s own Undo takes that one change back and leaves the other waiting', len(a['lines']) == 1 and a['save'] == 'Save 1 change', a['lines'])
        await typed(g, 'leRowPath', 30); await g.locator('#leSave').click(); a = await stands(g); then = {i: block(await beds(g, i), per) for i in (FIELD, OTHER)}
        check('one Save writes both gardens as one step', a['undo'] == was['undo'] + 1 and not a['lines'] and a['widths'] == [3] and then[FIELD]['paths'] == own[FIELD]['paths'] and then[OTHER]['paths'] == [2.5] and own[OTHER]['paths'] != [2.5], [a['undo'], a['widths'], own, then])
        check('no crop changed its bed or its days, and no garden’s place on the Map moved', a['rows'] == was['rows'] and a['onMap'] == was['onMap'])
        await g.locator('[data-hook=toast-action]').click(); a = await stands(g); check('and its one Undo gives the plan back', a['key'] == was['key'], a['undo'])

        # 3. beds taken out: 15 to 12
        async def holds(done, date):   # the last three beds planted with carrots, by a step of the plan that is no part of the count below
            await g.evaluate("([ids, p, done, date]) => { LRFApp.commit('Carrots', ids.map(bedId => ({ before: null, after: { ...p, ...(done ? { done } : {}), date, id: 'check-' + bedId, bedId } })), { unchecked: true }); LRFApp.state.undo.length = 0; }", [LAST, carrot, done, date])
        async def clear(): await g.evaluate("() => { LRFMapEdit.drop(); LRFApp.commit('Clear', LRFApp.state.plan.plantings.filter(p => p.id.startsWith('check-')).map(before => ({ before, after: null })), { unchecked: true }); LRFApp.state.undo.length = 0; }")
        await pick(g, FIELD); await typed(g, 'leCount', 12); a = await stands(g); q = await g.evaluate(SAID); check('three beds with nothing in them: no question', len(a['lines']) == 1 and not q and a['beds'] == 15, [a['lines'], q])
        await g.locator('#leSave').click(); a = await stands(g); left = sorted(int(x['bed']) for x in await beds(g, FIELD)); await g.evaluate('LRFApp.undo()'); back = await stands(g); check('saved, the last three go, and one Undo brings them back', left == list(range(1, 13)) and a['undo'] == 1 and back['beds'] == 15 and back['key'] == was['key'], [left, back['beds']])
        await holds({'sow': carrot['date']}, carrot['date']); held = await stands(g); day = await g.evaluate("id => { const e = LRFApp.state.engine, p = e.planting('check-' + id), d = e.calc(p).last; return [LRFUI.day(d), LRFEngine.d2s(d), LRFEngine.d2s(e.calc(p).first)]; }", LAST[2])
        await pick(g, FIELD); await typed(g, 'leCount', 12); q = await g.evaluate(SAID); a = await stands(g); edge = await g.evaluate("() => { const x = document.querySelector('#mapEdit .le-held'); return x && getComputedStyle(x).stroke; }")
        check('sown carrots that are being picked: “Keep the beds” is the only key, the page says until which day, and there is nothing to save', len(q) == 1 and q[0]['keys'] == ['keep-beds'] and day[0] in q[0]['text'] and day[2] <= '2027-07-23' <= day[1] and a['shut'], [q, day, a['save']])
        red, green, blue = [int(x) for x in edge[4:-1].split(',')[:3]] if edge and edge.startswith('rgb(') else (0, 0, 0); check('the beds that stay have an orange edge on the ground', red > 180 and 60 < green < 170 and blue < 90, edge)
        await typed(g, 'fLayL', 34); a = await stands(g); await g.locator('#leSave').click(); now = await stands(g); same = lambda x: [r[:3] for r in json.loads(x) if r[0].startswith('check-')]
        check('the rest of the change is saved: 15 beds stay, 34 ft long, and no carrot row moved', now['beds'] == 15 and now['lengths'] == [34] and now['undo'] == 1 and same(now['rows']) == same(held['rows']) and len(same(now['rows'])) == 3, [now['beds'], now['lengths'], now['undo']])
        await g.evaluate('LRFApp.undo()'); a = await stands(g); check('one Undo takes back what else changed', a['key'] == held['key'], a['lengths']); await clear()
        await holds(None, '2027-09-01'); held = await stands(g); await pick(g, FIELD); await typed(g, 'leCount', 12); q = await g.evaluate(SAID); a = await stands(g)
        check('carrots not sown yet: the grower is asked, both keys are there, and nothing moves before the answer', len(q) == 1 and q[0]['keys'] == ['move-there', 'keep-beds'] and a['shut'] and a['key'] == held['key'], q)
        await g.locator('[data-hook=keep-beds]').click(); a = await stands(g); check('“Keep the beds”: nothing waits any more', not a['lines'] and a['key'] == held['key'], a['lines'])
        await typed(g, 'leCount', 12); await g.locator('[data-hook=move-there]').click(); a = await stands(g); goes = await g.evaluate("() => document.querySelector('[data-hook=layout-goes]')?.innerText || ''"); await g.locator('#leSave').click(); now = await stands(g)
        moved = await g.evaluate("ids => ids.map(id => { const e = LRFApp.state.engine, p = e.planting('check-' + id), r = e.calc(p); return { to: p.bedId, bed: String(r.b.bed), date: p.date, over: !!e.overflow(p, r) }; })", LAST)
        check('“Move them there”: saved, the three beds go and each planting stands in a bed that has room, on the same day, as the page said', now['beds'] == 12 and now['undo'] == 1 and all(m['to'] not in LAST and m['date'] == '2027-09-01' and not m['over'] and m['bed'] in goes for m in moved) and now['twice'] <= held['twice'], [now['beds'], moved, goes, held['twice'], now['twice']])
        await g.evaluate('LRFApp.undo()'); a = await stands(g); check('and one Undo brings back the beds and what was in them', a['key'] == held['key'], a['beds']); await clear()
        await holds(None, '2027-03-10'); over = await g.evaluate("id => { const e = LRFApp.state.engine; return LRFEngine.d2s(e.calc(e.planting('check-' + id)).last); }", LAST[2]); await pick(g, FIELD); await typed(g, 'leCount', 12); a = await stands(g)
        said = await g.evaluate("() => ['layout-never', 'layout-worth'].map(h => document.querySelector(`[data-hook=${h}]`)?.innerText || '')"); check('carrots that are over and were never ticked as sown: the beds can go, and the page says that they leave the season’s figures', over < '2027-07-23' and not a['shut'] and 'carrots' in said[0] and 'revenue' in said[1], [over, a['shut'], said]); await clear()
        await pick(g, FIELD); was = await stands(g); await typed(g, 'leCount', 0); a = await stands(g); shown = await g.locator('#leCount').input_value(); check('no beds at all is no figure for a garden: nothing is changed and its own figure stands again', not a['lines'] and shown == '15', [a['lines'], shown])

        # 5. leaving
        await g.evaluate("LRFMapEdit.open({})"); was = await stands(g); await pick(g, FIELD); await typed(g, 'fLayW', 36); ask = g.locator('#leLeave'); go = "() => LRFApp.setView('seeds')"
        await g.evaluate(go); await g.evaluate(go); await g.wait_for_timeout(200); n = await ask.count(); view = await g.evaluate('LRFApp.state.view'); check('another page pressed twice with a change waiting: asked once, before anything goes', n == 1 and view == 'map', [n, view])
        await g.locator('[data-hook=leave-stay]').click(); a = await stands(g); check('by staying nothing is lost', a['on'] and len(a['lines']) == 1 and await g.evaluate('LRFApp.state.view') == 'map', a['lines'])
        await g.evaluate(go); await g.locator('[data-hook=leave-drop]').click(); a = await stands(g); c = await g.evaluate('LRFApp.state.view'); check('left without saving: the other page, and the plan as it was', c == 'seeds' and not a['on'] and a['key'] == was['key'], [c, a['on']])
        await g.evaluate("LRFMapEdit.open({})"); await pick(g, FIELD); await typed(g, 'fLayW', 36); await g.evaluate(go); await g.locator('[data-hook=leave-save]').click(); a = await stands(g); c = await g.evaluate('LRFApp.state.view'); check('or saved on the way: one step, and the other page', c == 'seeds' and a['widths'] == [3] and a['undo'] == was['undo'] + 1, [c, a['widths'], a['undo']])
        await holds(None, '2027-09-01'); await g.evaluate("([id]) => { const p = LRFApp.state.engine.planting('check-' + id); LRFApp.commit('A note', [{ before: p, after: { ...p, note: 'x' } }], { unchecked: true }); LRFMapEdit.open({}); }", LAST); was = await stands(g); await pick(g, OTHER); await g.evaluate("document.activeElement.blur()")
        await g.keyboard.press('Alt+ArrowUp'); await g.keyboard.press('Control+z'); a = await stands(g); check('Undo right after an arrow takes the arrow back, and not the plan’s last step', a['key'] == was['key'] and a['undo'] == was['undo'] == 1 and not a['lines'], [a['undo'], was['undo'], a['lines']])
        await g.keyboard.press('Alt+ArrowUp'); await g.evaluate(go); n = await ask.count(); check('and a page pressed right after one asks first', n == 1, n); await g.locator('[data-hook=leave-drop]').click(); await g.evaluate("LRFMapEdit.open({})"); await clear()
        await g.evaluate("LRFMapEdit.open({})"); await g.evaluate(go); a = await stands(g); check('with nothing waiting it asks nothing', not await ask.count() and not a['on']); check('no error on the computer', not g.errors, g.errors[:3]); await g.context.close()

        # 6. a phone, then the laptop
        g = await page(390, 844, True); was = await stands(g); await g.evaluate("LRFSowView.openPage('farm')"); door = g.locator('#farmGardens'); await door.scroll_into_view_if_needed(); await door.tap(); await g.wait_for_selector('#gardenMaker[data-step=size]')
        for id, v in (('gmBeds', 8), ('gmWidth', 30), ('gmLength', 40), ('gmPath', 18)): await typed(g, id, v)
        await g.locator('[data-hook=maker-go]').tap(); await g.wait_for_selector('#gardenMaker[data-step=lie]'); await g.wait_for_timeout(500)
        spot = await g.evaluate("""() => { const M = LRFMap, G = LRFMapGeo, k = 1 / M.feetPerPx(), r = document.getElementById('map').getBoundingClientRect(), still = M.spaces().map(id => M.shapeOf(id)), { at, wide, long } = LRFGardenMaker.now();
          for (let y = r.top + 40; y < r.bottom - 40; y += 7) for (let x = r.left + 40; x < r.right - 40; x += 7) { const [wx, wy] = M.toWorld(x, y); if (!still.some(s => G.overlaps({ x: wx, y: wy, rot: at.rot, W: (wide + 12) * k, L: (long + 12) * k }, s))) return { x, y, wx, wy }; } return null; }""")
        await g.touchscreen.tap(spot['x'], spot['y']); await g.wait_for_timeout(500); at = await g.evaluate('LRFGardenMaker.now()'); off = math.hypot(at['at']['x'] - spot['wx'], at['at']['y'] - spot['wy']) * per
        check('on the phone the garden lies where the picture was pressed', off < 3 and at['laid'], [off, spot, at['at']]); arrow = g.locator('.np-maker-arrows button'); await arrow.nth(0).tap(); await g.wait_for_timeout(200); one = await g.evaluate('LRFGardenMaker.now().at')
        check('an arrow moves it a little', 0 < math.hypot(one['x'] - at['at']['x'], one['y'] - at['at']['y']) * per <= 5.01, [at['at'], one]); go = g.locator('[data-hook=maker-go]'); free = await go.is_enabled()
        if not free: await arrow.nth(3).tap(); await g.wait_for_timeout(200)
        await go.tap(); await g.wait_for_timeout(600); now = await stands(g); made = await g.evaluate("n => LRFApp.state.plan.gardens.slice(n)", was['gardens']); eight = await beds(g, made[0]['id']) if made else []; lies = block(eight, per) if eight else None
        check('“It lies here”: 8 beds of 30 in by 40 ft with 18 in paths, in the plan as one step, and nothing else changed', len(made) == 1 and now['undo'] == was['undo'] + 1 and len(eight) == 8 and lies == {'wide': 30.5, 'long': 40, 'paths': [1.5], 'sqft': 800} and now['rows'] == was['rows'] and now['onMap'] == was['onMap'], [now['undo'], lies])
        sent = await g.evaluate('LRFApp.state.plan'); check('no error on the phone', not g.errors, g.errors[:3]); await g.context.close()
        g = await page(1707, 842, holds=sent); await g.evaluate("LRFMapEdit.open({})"); await g.wait_for_timeout(500)
        here = await g.evaluate("id => { const M = LRFMap, i = document.getElementById('mapPhoto').getBoundingClientRect(), all = LRFApp.state.plan.beds.filter(b => b.gardenId === id).map(b => M.element(b.id).getBoundingClientRect()), l = Math.min(...all.map(r => r.left)), r = Math.max(...all.map(r => r.right)), t = Math.min(...all.map(r => r.top)), u = Math.max(...all.map(r => r.bottom)), px = LRFApp.state.plan.map.imgW / i.width; return [((l + r) / 2 - i.left) * px, ((t + u) / 2 - i.top) * px]; }", made[0]['id'])
        there = [sum(x['px'][k] for x in eight) / 8 for k in ('x', 'y')]; check('on the laptop it stands in the same place of the picture', math.hypot(here[0] - there[0], here[1] - there[1]) * per < 2, [here, there]); await g.context.close()

        # 4. two devices, joined record by record, against the sync service's own code
        with socket.socket() as sock: sock.bind(('127.0.0.1', 0)); port = sock.getsockname()[1]
        service = subprocess.Popen(['node', os.path.join(REPO, 'tools', 'sync_dev_server.mjs'), str(port), KEY], env={**os.environ, 'LRF_SYNC_DEV': '1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            for _ in range(200):
                try: urllib.request.urlopen(urllib.request.Request(f'http://127.0.0.1:{port}/__dev', method='POST', data=b'{}'), timeout=5).read(); break
                except OSError: time.sleep(0.05)
            async def step(g):
                await g.evaluate("() => LRFApp.sync().run('poll')"); await g.wait_for_function("() => { const c = LRFApp.syncInfo(); return !c.busy && c.status === 'in-step' && !document.querySelector('dialog[open]'); }", timeout=40000); await g.wait_for_timeout(300)
            async def join(g, name, takes=False):
                await g.evaluate("LRFSync.timing.push = 250; LRFSync.timing.idle = 300"); await g.evaluate("([u, k, n]) => LRFApp.sync().connect(u, k, n)", [f'http://127.0.0.1:{port}', KEY, name])
                if takes: await g.wait_for_function("LRFApp.syncInfo().status === 'conflict'", timeout=40000); await g.evaluate('LRFApp.sync().openCloud()')   # it holds a plan of its own, and opens the one that is kept
                await g.wait_for_function("LRFApp.syncInfo().status === 'in-step'", timeout=40000); await g.evaluate("() => LRFApp.sync().setJoin(true)")
            A = await page(1480, 900); await join(A, 'Laptop'); B = await page(1280, 800); await join(B, 'Desk', True)
            await A.evaluate("LRFMapEdit.open({})"); await pick(A, FIELD); await typed(A, 'fLayW', 36); await pick(A, OTHER); await typed(A, 'leRowPath', 30); a = await stands(A); bed1 = next(x for x in plan['beds'] if x['gardenId'] == FIELD)['id']
            await B.evaluate("([bed, garden]) => { const A = LRFApp, b = A.state.engine.bedOf(bed), g = A.state.plan.gardens.find(x => x.id === garden); A.commit('Elsewhere', [{ kind: 'bed', before: b, after: { ...b, topIn: 26 } }, { kind: 'garden', before: g, after: { ...g, frostOffset: 9 } }], { unchecked: true }); }", [bed1, FIELD]); await step(B); await step(A); c = await stands(A)
            check('the other device’s change to the same garden comes in while ours waits: both lines still wait', len(a['lines']) == 2 and c['lines'] == a['lines'] and c['key'] != a['key'], [a['lines'], c['lines']])
            await A.locator('#leSave').click(); await step(A); await step(B); both = [await x.evaluate("([bed, garden, other]) => { const s = LRFApp.state, b = s.engine.bedOf(bed); return [b.w, b.topIn, s.plan.gardens.find(g => g.id === garden).frostOffset, new Set(s.plan.beds.filter(x => x.gardenId === garden).map(x => x.w)).size]; }", [bed1, FIELD, OTHER]) for x in (A, B)]
            check('saved here, both devices have both: the beds 36 in wide, the top and the days of frost set on the other', both == [[3, 26, 9, 1]] * 2, both)
            await pick(A, OTHER); await typed(A, 'fLayW', 42); await pick(A, FIELD); await typed(A, 'leRowPath', 24); a = await stands(A)
            await B.evaluate("id => { const s = LRFApp.state, ids = new Set(s.plan.beds.filter(b => b.gardenId === id).map(b => b.id)); LRFApp.commit('Out', [...s.plan.plantings.filter(p => ids.has(p.bedId)).map(before => ({ before, after: null })), ...s.plan.beds.filter(b => ids.has(b.id)).map(before => ({ kind: 'bed', before, after: null })), { kind: 'garden', before: s.plan.gardens.find(g => g.id === id), after: null }], { unchecked: true }); }", OTHER)
            await step(B); await step(A); c = await stands(A); left = await A.evaluate("() => [...document.querySelectorAll('[data-hook=layout-left]')].map(x => x.innerText).join(' ')")
            check('a garden the other device took out: our change to it is left out and that is said; the other one still waits', len(a['lines']) == 2 and len(c['lines']) == 1 and 'Long Rows' in left, [c['lines'], left])
            await A.locator('#leSave').click(); a = await stands(A, OTHER); f = block(await beds(A, FIELD), per); check('saved, the garden taken out does not come back', a['beds'] == 0 and f['paths'] == [2], [a['beds'], f]); check('no error on either device', not A.errors and not B.errors, [A.errors[:2], B.errors[:2]])
        finally: service.terminate()
        await b.close()
try:
    asyncio.run(main())
except Exception as e:
    check('the check ran to its end', False, repr(e)[:900])
failed = [r for r in results if not r['ok']]
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [r['name'] for r in failed], 'details': failed}, ensure_ascii=False))
