"""A garden's settings on the Map (#1415, js/gardencard.js), on a computer and on a phone: python3 -I gardenset_check.py <app-dir> <plan.json>
What the plan is said to do is held to the engine's own days, counted here a second way; the arithmetic itself is gardenset_test.cjs.
  1. the garden's name opens the card, and nothing is written until Save: a name, a kind and days of frost are then one step, and one Undo takes back all
  2. the first fall frost on October 25 and 7 days held off: the last pick is November 1; 14 days: the card says November 8, and how many plantings
  3. the days open are picked from the calendar; a name that can't stand can't be saved, by Save or by Enter
  4. a press beside the card or on a bed leaves what waits; Esc closes the list, then drops the change, then the card, and the garden stays open
  5. the plan changes under the card: what waits and what is being typed stay, but for a garden changed elsewhere; Save never writes over that
  6. two gardens on one card of the Map each have their own settings; the floor is a press away; a window that only reads shows them, with no key
  7. on a phone: from the foot, Close with nothing waiting, both keys in sight on a small one, and the same step and Undo
Subjects are found on the plan given.
"""
import asyncio, functools, http.server, json, sys, threading
from playwright.async_api import async_playwright
APP, PLAN = sys.argv[1:3]
results = []
def check(name, ok, detail=None): results.append({'name': name, 'ok': bool(ok), 'detail': None if ok else detail})
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
# a heated garden whose tender crops are picked to the season's end; two gardens on one card; and a garden's record, with the plan's own last picks in it
FIND = """() => { const A = LRFApp, eng = A.state.engine, lay = LRFMapPage.lay(), tender = g => A.state.plan.plantings.filter(p => { const r = eng.calc(p); return r && r.b.gardenId === g && r.c.frostTender && LRFEngine.d2s(r.last).slice(5) === '12-31'; }).length;
  const one = lay.gardens.filter(g => g.kind === 'beds' && A.state.plan.gardens.find(x => x.id === g.ids[0]).type === 'greenhouse').map(g => [g.ids[0], tender(g.ids[0])]).sort((a, b) => b[1] - a[1])[0], two = lay.gardens.find(g => g.ids.length > 1);
  return { id: one[0], n: one[1], two: two && two.ids, other: lay.gardens.find(g => g.kind === 'beds' && g.ids[0] !== one[0]).ids[0] }; }"""
STANDS = "id => { const A = LRFApp, g = A.state.plan.gardens.find(x => x.id === id), says = document.querySelector('.np-set-says'), go = document.querySelector('.np-garden-set [data-look=go]'); return { name: g.name, type: g.type, days: g.frostOffset, open: g.open || '', close: g.close || '', undo: A.state.undo.length, waits: !!says, says: says ? says.innerText : '', saves: !!go && !go.disabled, card: !!document.querySelector('.np-drawer:not([inert]) .np-garden-set'), garden: (LRFMapPage.acts().garden.now || { garden: {} }).garden.id || '', rests: document.querySelector('.np-map .np-head > .np-keys').inert }; }"
# the plantings of a garden that would pick on other days, and their last day of all, from an engine made here
COUNTED = "([id, days]) => { const A = LRFApp, E = LRFEngine, a = A.state.engine, b = E.create({ ...A.state.plan, gardens: A.state.plan.gardens.map(g => g.id === id ? { ...g, frostOffset: days } : g) }, LRFLibrary); let n = 0, last = ''; for (const p of A.state.plan.plantings) { const x = a.calc(p), y = b.calc(p); if (!x || !y || !(x.harvestDays > 0 || y.harvestDays > 0) || (+x.first === +y.first && +x.last === +y.last)) continue; n++; last = [last, E.d2s(y.last)].sort()[1]; } return [n, last]; }"
LASTS = "id => { const A = LRFApp, e = A.state.engine; return [...new Set(A.state.plan.plantings.map(p => e.calc(p)).filter(r => r && r.b.gardenId === id && r.c.frostTender && r.harvestDays > 0).map(r => LRFEngine.d2s(r.last).slice(5)))].sort().at(-1); }"
SETTLED = "() => { const l = LRFMapPage.lay(); return LRFMapPage.acts() && l && LRFMapPage.say() && LRFMapPage.studio().idle(); }"
async def main():
    server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=APP)); threading.Thread(target=server.serve_forever, daemon=True).start()
    base, plan = f'http://127.0.0.1:{server.server_port}/', json.load(open(PLAN)); plan['settings']['frostFirst'] = '10-25'
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        async def page(w, h, phone=False):
            c = await b.new_context(viewport={'width': w, 'height': h}, is_mobile=phone, has_touch=phone, service_workers='block'); g = await c.new_page(); g.set_default_timeout(10000); g.errors = []; g.on('pageerror', lambda e: g.errors.append(str(e)))
            await g.goto(base); await g.wait_for_function('window.LRFApp && LRFApp.state.ready'); await g.evaluate("t => LRFApp.importBackup(new File([t], 'plan.json'), { exact: true, asked: true })", json.dumps(plan))
            await g.evaluate("LRFApp.setView('map')"); await g.wait_for_function("n => LRFApp.state.plan.beds.length === n && document.querySelector('#mapPage').hasAttribute('data-ready')", arg=len(plan['beds'])); await g.wait_for_function(SETTLED); return g
        async def into(g, id):
            await g.evaluate("id => { LRFMapPage.acts().whole(); LRFMapPage.acts().goGarden(id); }", id); await g.wait_for_function("id => { const n = LRFMapPage.acts().garden.now; return n && n.ok && n.garden.ids.includes(id); }", arg=id)
            await g.locator('[data-hook=map-garden]').click(); await g.wait_for_selector('.np-drawer:not([inert]) .np-garden-set')
        # another device's or another page's change: a step of the plan that is not the card's
        async def elsewhere(g, id, change, saves=False):
            await g.evaluate("([id, change, saves]) => { const A = LRFApp, before = A.state.plan.gardens.find(g => g.id === id); A.commit('Elsewhere', [{ kind: 'garden', before, after: { ...before, ...change } }], { unchecked: true }); if (saves) document.querySelector('.np-garden-set [data-look=go]').click(); }", [id, change, saves])
            await g.wait_for_function("() => LRFMapPage.say() && LRFMapPage.say().engine !== null"); await g.wait_for_timeout(700)
        async def works(g, phone):
            at = '' if not phone else ', on a phone'; x = await g.evaluate(FIND); id = x['id']; await into(g, id)
            S = lambda i=id: g.evaluate(STANDS, i); more = g.locator('.np-garden-set .np-step button').nth(1); save = g.locator('.np-garden-set [data-look=go]'); name = g.locator('.np-garden-set input'); was = await S()
            check(f'the name opens the card, and nothing waits{at}', was['card'] and not was['waits'] and not was['rests'] and x['n'] > 1, [was, x])
            async def kind(n): await g.locator('[data-hook=garden-kind]').click(); await g.locator('.np-set-choice .np-pop button').nth(n).click()
            async def days(n):
                for _ in range(n): await more.click()
            await kind(0); await days(7); await name.fill('Low Field'); mid = await S()
            check(f'three changes wait and none is written{at}', mid['waits'] and mid['saves'] and mid['rests'] and [mid[k] for k in ('name', 'type', 'days', 'undo')] == [was[k] for k in ('name', 'type', 'days', 'undo')], mid)
            await save.click(); await g.wait_for_timeout(700); now = await S(); key = await g.locator('[data-hook=map-garden] b').inner_text()
            check(f'Save writes the three as one step, and the garden has its name{at}', [now['name'], now['type'], now['days'], now['undo']] == ['Low Field', 'field', 7, was['undo'] + 1] and not now['waits'] and now['card'] and key == 'Low Field' and await g.evaluate(LASTS, id) == '11-01', [now, key])
            await days(7); n, last = await g.evaluate(COUNTED, [id, 14]); says = await S()
            check(f'14 days: the last pick is said to be November 8, not November 1, and for how many plantings{at}', says['says'].startswith(f'{n} plantings pick 7 days longer') and 'Nov 8, not Nov 1' in says['says'] and last.endswith('11-08') and n >= x['n'], [n, last, says['says']])
            await save.click(); a = await g.evaluate(LASTS, id); await g.evaluate('LRFApp.undo()'); c = await g.evaluate(LASTS, id); check(f'saved, the plan picks to November 8; one Undo, and it is November 1{at}', [a, c] == ['11-08', '11-01'], [a, c])
            await g.evaluate('LRFApp.undo()'); await g.wait_for_timeout(700); gone = await S(); check(f'one Undo more takes the name, the kind and the days back{at}', {**gone, 'garden': ''} == {**was, 'garden': ''}, [gone, was])
            return x, id, S, save, name, days, kind
        g = await page(1707, 842); x, id, S, save, name, days, kind = await works(g, False); was = await S()
        async def day(which, months, md):
            await g.locator('[data-hook=garden-days]').click(); await g.locator('.np-set-choice .np-pop button').nth(which).click(); await g.wait_for_selector('.card-cal')
            for _ in range(months): await g.locator('.card-cal-month button').nth(1 if which == 1 else 0).click()
            await g.locator(f'.card-cal [data-day$="{md}"]').click()
        await day(1, 3, '04-10'); await day(2, 1, '11-20'); await save.click(); now = await S(); check('the days open come from the calendar', [now['open'], now['close']] == ['04-10', '11-20'], now)
        await g.locator('[data-hook=garden-days]').click(); await g.locator('.np-set-choice .np-pop button').nth(0).click(); await save.click(); now = await S(); check('and all year takes them away again', [now['open'], now['close']] == ['', ''], now)
        other = await g.evaluate("id => LRFApp.state.plan.gardens.find(g => g.id === id).name", x['other']); await name.fill(other); a = await S(); await name.press('Enter'); await name.fill('  '); c = await S(); check('another garden’s name, or none, can’t be saved', a['waits'] and not a['saves'] and not c['saves'] and (await S())['undo'] == now['undo'], [a, c])
        await name.fill('Low Field'); await name.press('Enter'); check('Enter saves a name', (await S())['name'] == 'Low Field'); await g.evaluate('LRFApp.undo()'); await g.wait_for_timeout(700)
        # beside it, and Esc
        await name.fill('Half typed'); m = await g.evaluate("() => { const r = LRFMapPage.view().host.getBoundingClientRect(); return [r.x + 12, r.y + r.height / 2]; }"); await g.mouse.click(*m); await g.locator('.np-map-beds button').first.click(); a = await S(); held = await name.input_value()
        check('a press beside the card or on a bed leaves what waits', a['waits'] and held == 'Half typed', [a, held])
        await g.locator('[data-hook=garden-kind]').click(); steps = []
        for _ in range(3): await g.keyboard.press('Escape'); await g.wait_for_timeout(120); q = await S(); steps.append([await g.locator('.np-set-choice .np-pop').count(), q['waits'], q['card'], bool(q['garden'])])
        check('Esc: the list, then what waits, then the card; the garden stays open', steps == [[0, True, True, True], [0, False, True, True], [0, False, False, True]], steps)
        # the plan changes under it
        await into(g, id); await name.fill('Half typed'); await elsewhere(g, x['other'], {'frostOffset': 5}); a = await S(); t = await g.evaluate("[document.activeElement.value, document.activeElement.selectionStart]"); check('a change elsewhere in the plan leaves what is being typed under the hand', a['waits'] and t == ['Half typed', 10], [a, t])
        await elsewhere(g, id, {'frostOffset': 9}); a = await S(); check('a garden changed elsewhere is shown as it is now, and nothing old waits', not a['waits'] and a['days'] == 9 and await name.input_value() == a['name'], a)
        await name.fill('Too late'); await elsewhere(g, id, {'frostOffset': 11}, True); a = await S(); check('Save a moment after such a change writes nothing over it', a['days'] == 11 and a['name'] != 'Too late' and not a['waits'], a)
        # two on one card, the floor, a window that only reads
        one, two = x['two'][:2]; names = await g.evaluate("ids => ids.map(id => LRFApp.state.plan.gardens.find(g => g.id === id).name)", x['two'][:2]); await into(g, one); await g.locator('[data-hook=garden-garden]').click(); await g.locator('.np-set-choice .np-pop button').nth(1).click(); shown = await name.input_value(); await name.fill('Second line'); await save.click(); a, c = await S(one), await S(two)
        check('of two gardens on one card, the one chosen is the one that is changed', shown == names[1] and a['name'] == names[0] and c['name'] == 'Second line', [shown, a['name'], c['name']])
        await into(g, id); await g.locator('[data-hook=garden-soil]').click(); await g.locator('dialog [data-hook=wf-floor]').click(); box = g.locator('dialog input'); await box.nth(0).fill('40'); await box.nth(1).fill('50'); await g.locator('dialog [data-hook=wf-submit]').click(); await g.locator('dialog [data-hook=wf-floor]').wait_for(); await g.locator('dialog [data-hook=wf-submit]').click(); await g.wait_for_timeout(700)
        check('the floor is a press away, and the card is still there after it', (await S())['card'] and await g.evaluate("id => JSON.stringify(LRFApp.state.plan.gardens.find(g => g.id === id).measuredSize)", id) == '{"v":1,"widthFt":40,"lengthFt":50}')
        await g.evaluate("LRFApp.windowState = () => 'Another window'"); await into(g, id); check('a window that only reads shows them and has no key for them', await g.evaluate("() => { const c = document.querySelector('.np-garden-set'); return c.querySelector('input').readOnly && !c.querySelector('.np-set-choice, .np-step') && c.innerText.length > 60; }"))
        check('no error', not g.errors, g.errors[:3]); await g.context.close()
        # a phone
        g = await page(390, 844, True); x, id, S, save, name, days, kind = await works(g, True); close = g.locator('.np-garden-set .np-card-keys .np-key').first
        await kind(0); await g.touchscreen.tap(195, 30); a = await S(); check('a touch above the card leaves what waits', a['waits'] and a['card'], a)
        await close.click(); a = await S(); await g.set_viewport_size({'width': 360, 'height': 640}); await g.wait_for_timeout(500)
        if not (await S())['card']: await into(g, id)
        await kind(0); await g.wait_for_timeout(200); r = await save.bounding_box(); check('Cancel drops it and the card stays; on a small phone Save is in sight', a['card'] and not a['waits'] and r and r['y'] >= 0 and r['y'] + r['height'] <= 640, [a, r])
        await close.click(); await close.click(); await g.wait_for_timeout(500); a = await S(); check('Close puts the card away and the garden stays', not a['card'] and a['garden'], a); check('no error on a phone', not g.errors, g.errors[:3]); await b.close()
try:
    asyncio.run(main())
except Exception as e:
    check('the check ran to its end', False, repr(e)[:600])
failed = [r for r in results if not r['ok']]
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [r['name'] for r in failed], 'details': failed}, ensure_ascii=False))
