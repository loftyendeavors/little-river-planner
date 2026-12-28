"""Crops: the page moves nothing by being looked at; every figure on it saves, answers once and is taken back whole.

    python3 -I cropdata_check.py <app folder or built site> <pictures folder> [backup.zip]
"""
import functools, http.server, json, os, shutil, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go, save_crops

app, shots = Path(sys.argv[1]), Path(sys.argv[2])
backup = sys.argv[3] if len(sys.argv) > 3 else None
shots.mkdir(parents=True, exist_ok=True)
WIDTH = int(os.environ.get('WIDTH', '1280'))
results = []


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


# what a look must not change: every date, every yield and the plan itself
STATE = """() => { const e = LRFApp.state.engine; return { key: LRFApp.contentKey(), undo: LRFApp.state.undo.length,
  dates: e.plan.plantings.map(p => { const r = e.calc(p); return r ? [+r.field, +r.first, +r.last, +(r.sow || 0)].join() : ''; }).join('|') }; }"""
CROP = "name => { const c = LRFApp.state.engine.crops().find(c => c.name === name); return c && c.id; }"
QUIET = "() => new Promise(done => requestAnimationFrame(() => setTimeout(() => requestAnimationFrame(() => done()), 30)))"


def main():
    with sync_playwright() as pw:
        chrome = '/usr/bin/google-chrome'
        browser = pw.chromium.launch(executable_path=chrome if os.path.exists(chrome) else shutil.which('chromium'), args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': WIDTH, 'height': 900})
        page.set_default_timeout(8000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(serve(app))
        page.wait_for_function('window.LRFApp?.state.ready', timeout=60000)
        if backup:
            page.set_input_files('#importFile', backup)
            page.wait_for_function('!LRFApp.isSample() && LRFApp.state.plan.plantings.length > 100', timeout=60000)
            page.evaluate("() => { LRFApp.state.undo.length = 0; LRFApp.state.redo.length = 0; }")

        def settle():
            page.evaluate(QUIET)

        def open_crop(name):
            page.evaluate("id => LRFCropView.open(id)", page.evaluate(CROP, name))
            settle()

        def said():
            el = page.query_selector('[data-hook="cd-said"] p')
            return el.inner_text() if el else ''

        def toast():
            return page.evaluate("() => { const t = document.getElementById('toast'); return t.classList.contains('show') ? t.textContent : ''; }")

        def agree():
            return save_crops(page)

        def show(what):
            """The key that shows only what wants a look, or only the prices to confirm: in the head, or under the three dots on a small screen.
            On the widest screens those prices stand beside the list, and there is no key."""
            if what == 'ask' and page.locator('#cdAsk .np-cr-r').count() and page.locator('#cdAsk').is_visible():
                return
            if not page.query_selector(f'#cdHead [data-show="{what}"]'):
                page.click('[data-hook="cd-more"]')
                settle()
            page.click(f'#cdHead [data-show="{what}"]')
            settle()
            if page.evaluate('() => LRFCropView.state.menu'):
                page.click('[data-hook="cd-more"]')
                settle()

        def undo():
            page.click('[data-hook="cd-undo"]')
            settle()

        # ── looking moves nothing ──
        before = page.evaluate(STATE)
        go(page, 'assume')
        settle()
        ids = page.evaluate("() => LRFCropView.crops().list.map(m => m.id)")
        wide = []
        for cid in ids + ['farm']:
            page.evaluate('id => LRFCropView.open(id)', cid)
            over = page.evaluate("""() => { const out = []; const box = document.getElementById('cdWrap').getBoundingClientRect();
              for (const el of document.querySelectorAll('#cdHead, #cdSheet .np-cr-in, #cdList .np-cr-scroll')) if (el.scrollWidth > el.clientWidth + 1) out.push(el.className);
              for (const el of document.querySelectorAll('#cdSheet .np-cr-l, #cdSheet .np-cr-strip, #cdSheet .np-cr-head, #cdSheet .np-cr-keys > *')) { const r = el.getBoundingClientRect(); if (r.right > box.right + 1) out.push(el.className); }
              for (const el of document.querySelectorAll('#cdSheet .np-cr-l > :last-child')) if (el.previousElementSibling && el.previousElementSibling.getBoundingClientRect().right > el.getBoundingClientRect().left + 1) out.push('over ' + el.textContent);
              for (const el of document.querySelectorAll('#cdSheet input.np-cr-f')) if (el.value && el.scrollWidth > el.clientWidth + 1) out.push('cut short ' + el.dataset.key);
              for (const el of document.querySelectorAll('#cdSheet .np-cr-strip')) { const [before, picked] = el.children; if (before && picked && before.getBoundingClientRect().right > picked.getBoundingClientRect().left + 1) out.push('stages ' + el.dataset.place); }
              return out; }""")
            if over:
                wide.append((cid, over[:3]))
        check(f'no crop’s sheet spills or runs one thing over another at {WIDTH}', not wide, wide[:4])
        # one figure of every crop: a crop grown in more than one place says which place its line is of
        page.click('[data-hook="cd-table"]')
        settle()
        figures = page.evaluate("() => [...document.querySelectorAll('[data-hook=\"cd-figure\"]')].map(b => b.dataset.figure)")
        empty = []
        for figure in figures:
            page.click(f'[data-hook="cd-figure"][data-figure="{figure}"]')
            settle()
            if not page.locator('#cdList :is(input, select).np-cr-f').count() or page.evaluate("() => { const b = document.querySelector('#cdList .np-cr-scroll'); return b.scrollWidth > b.clientWidth + 1; }"):
                empty.append(figure)
        check('One figure has fields to type in for every figure it offers, and none spills', len(figures) >= 6 and not empty, [figures, empty])
        page.click('[data-hook="cd-figure"][data-figure="yield"]')
        settle()
        mixed = page.evaluate("""() => LRFCropView.crops().list.filter(m => m.places.filter(p => p.n).length > 1 && m.n).map(m => [m.c.name, m.main.n, m.n, (document.querySelector(`#cdList [data-crop="${CSS.escape(m.id)}"] .np-cr-who small`) || {}).textContent || ''])""")
        check('in One figure a crop grown in more than one place says which place, and how many of its plantings, its line is of', len(mixed) > 0 and all(f'{n} of {of} planting' in said_ for _, n, of, said_ in mixed), mixed[:4])
        page.click('[data-hook="cd-table-close"]')
        settle()
        for what in ('ask', 'check', 'check'):
            show(what)
        after = page.evaluate(STATE)
        check('opening the page, every crop and every list leaves the plan exactly as it was', before == after, {k: before[k] == after[k] for k in before})

        # ── days counted from: the figure typed is the days in the bed, and the start is never touched ──
        moved = []
        for start in ('transplant', 'seed', 'direct'):
            cid = page.evaluate(CROP, 'Kale')
            page.evaluate("async ([id, from]) => { if (from !== 'transplant') await LRFApp.setStart(id, { from }, 'set up'); }", [cid, start])
            open_crop('Kale')
            row = page.query_selector('#cdSheet .np-cr-v.def input.np-cr-f') or page.query_selector('#cdSheet .s2 input.np-cr-f')
            place = row.get_attribute('data-key').split('|')[2]
            rule = page.evaluate('id => JSON.stringify(LRFApp.state.engine.startRule(id))', cid)
            row.click()
            row.fill('44')
            row.press('Enter')
            agree()
            got = page.evaluate('([id, env]) => LRFApp.state.engine.timingFor(id, null, env).bed', [cid, place])
            if got != 44 or page.evaluate('id => JSON.stringify(LRFApp.state.engine.startRule(id))', cid) != rule:
                moved.append((start, got))
            page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        check('44 typed is 44 days in the bed whether a crop counts from transplanting, seeding in trays or direct seeding, and its start stays as it was', not moved, moved)
        check('and the plan is back as it was', page.evaluate(STATE)['key'] == before['key'])

        # ── the start can be set, said again and left unset; a variety and a place not planted yet can be given figures ──
        def back_to(steps):
            page.evaluate("n => { while (LRFApp.state.undo.length > n) LRFApp.undo(); }", steps)
            settle()

        steps, kale = page.evaluate(STATE)['undo'], page.evaluate(CROP, 'Kale')
        rule = "id => { const r = LRFApp.state.engine.startRule(id); return [r.from, r.set]; }"
        open_crop('Kale')
        start, starts = f'[data-key="from|{kale}"]', []
        for choice in ('transplant', 'seed', 'transplant', ''):
            page.select_option(start, choice)
            agree()
            starts.append(page.evaluate(rule, kale))
        check('days counted from transplanting is saved when it is picked, and can be left not set', starts == [['transplant', True], ['seed', True], ['transplant', True], ['transplant', False]], starts)
        back_to(steps)

        # a variety with a yield of its own in two places: each is typed apart
        two = page.evaluate("""async () => { const A = LRFApp, m = LRFCropView.crops().list.find(m => !m.hc.micro && !m.cover && m.used.size && m.c.method === 'TP' && m.hc.pattern.value !== 'once'), v = [...m.used.keys()][0];
          await A.setYield('varieties', v, 'field', 0.9, 'set up'); await A.setYield('varieties', v, 'heated', 0.3, 'set up'); return { name: m.c.name, crop: m.id, v }; }""")
        own = "([v, key]) => ['field', 'heated'].map(env => (((LRFApp.state.plan.assumptions.varieties || {})[v] || {})[env] || {})[key] ?? null)"
        open_crop(two['name'])
        page.evaluate("() => { const b = document.querySelector('[data-key=more]'); if (b) b.click(); }")
        settle()
        page.click(f'[data-key="open|{two["v"]}"]')
        settle()
        page.fill(f'[data-key="v|{two["v"]}|yield|field"]', '0.8')
        page.keyboard.press('Enter')
        agree()
        check('a variety’s yield typed for one place is that place’s alone', page.evaluate(own, [two['v'], 'yield']) == [0.8, 0.3] and 'in the field' in said(), [page.evaluate(own, [two['v'], 'yield']), said()])
        back_to(steps)

        # a head cut once is a percent to sell; its variety sold by weight is a weight
        by_weight = page.evaluate("""async () => { const A = LRFApp, m = LRFCropView.crops().list.find(m => m.used.size && m.places.some(p => p.env === 'field') && m.hc.basis === 'plant' && m.hc.unit.value === 'head');
          if (!m) return null; const v = [...m.used.keys()][0]; await A.setSell(m.id, { pattern: 'once' }, 'set up'); await A.setSellV(v, { unit: 'lb' }, 'set up'); return { name: m.c.name, v, percent: LRFCropView.crops().get(m.id).main.sellable }; }""")
        if by_weight:
            open_crop(by_weight['name'])
            page.evaluate("() => { const b = document.querySelector('[data-key=more]'); if (b) b.click(); }")
            settle()
            if not page.query_selector(f'[data-variety="{by_weight["v"]}"].open'):
                page.click(f'[data-key="open|{by_weight["v"]}"]')
                settle()
            page.locator(f'[data-key^="v|{by_weight["v"]}|yield"]').first.fill('0.75')
            page.keyboard.press('Enter')
            agree()
        kept = page.evaluate("v => Object.values(LRFApp.state.plan.assumptions.varieties[v] || {}).map(x => x.yield).filter(x => x != null)", by_weight['v']) if by_weight else []
        check('a variety sold by weight, of a crop sold by the head, takes its yield as a weight', by_weight and by_weight['percent'] and kept and set(kept) == {0.75} and '%' not in said(), [by_weight, kept, said()])
        back_to(steps)

        # a crop with no variety whose planting carries its own days still has a box for the crop's
        bare = page.evaluate("""() => { const A = LRFApp, E = A.state.engine, c = E.crops().find(c => !c.micro && c.method === 'TP' && !E.varietiesOf(c.id).length && LRFCropView.crops().get(c.id).n === 0 && !LRFCropView.crops().get(c.id).cover);
          const before = E.plan.plantings.find(p => p.cropId === 'kohlrabi') || E.plan.plantings.find(p => E.bedOf(p.bedId) && E.envOf(E.bedOf(p.bedId)) === 'field'), after = { ...before, cropId: c.id, dtm: LRFCropView.crops().get(c.id).main.bed + 9 }; delete after.varietyId;
          A.commit('set up', [{ kind: 'planting', before, after }], { unchecked: true }); const now = LRFCropView.crops().get(c.id); return { name: c.name, varies: now.main.varies, env: now.main.env, id: c.id }; }""")
        if bare:
            open_crop(bare['name'])
        check('a crop with no variety, whose plantings carry days of their own, still has a box for the crop’s days', bare and bare['varies'] and page.query_selector(f'[data-key="none|{bare["id"]}|{bare["env"]}|growing"]') is not None, bare)
        back_to(steps)

        # a place, and a variety, with nothing planted yet
        open_crop('Kale')
        page.select_option(f'[data-key="place|{kale}"]', 'heated')
        settle()
        asked = page.evaluate(STATE)
        page.fill(f'[data-key="strip|{kale}|heated|growing"]', '41')
        page.keyboard.press('Enter')
        agree()
        check('a crop can be given a line for a place it is not planted in: asking writes nothing, and its days are kept for that place', asked['key'] == before['key'] and asked['undo'] == steps
              and page.evaluate("id => [LRFApp.state.engine.timingFor(id, null, 'heated').mine, LRFApp.state.engine.timingFor(id, null, 'field').mine]", kale) == [41, None], said())
        back_to(steps)
        page.evaluate("() => { const b = document.querySelector('[data-key=more]'); if (b) b.click(); }")
        settle()
        check('and a variety planted elsewhere has a box for that place too', page.locator('#cdSheet [data-key^="variety|"][data-key$="|heated"]').count() > 0)
        nowhere = page.evaluate("() => { const all = LRFCropView.crops(), m = LRFApp.state.engine.crops().map(c => all.get(c.id)).find(m => !m.hc.micro && !m.cover && !m.n && m.places.length === 1 && m.more.length); return m && [m.id, m.places[0].env, m.more[0]]; }")
        page.evaluate("id => LRFCropView.open(id)", nowhere[0])
        settle()
        page.select_option(f'[data-key="place|{nowhere[0]}"]', nowhere[2])
        settle()
        check('a crop planted nowhere keeps the line it had when another place is asked for', page.evaluate("id => LRFCropView.crops().get(id).places.map(p => p.env)", nowhere[0]) == [nowhere[1], nowhere[2]], nowhere)
        open_crop('Kale')
        back_to(steps)
        spare = page.evaluate("""() => { const E = LRFApp.state.engine; for (const m of LRFCropView.crops().list) { if (m.hc.micro || m.cover) continue; const v = E.varietiesOf(m.id).find(v => !m.used.get(v.id)); if (v) return { name: m.c.name, v: v.id }; } return null; }""")
        if spare:
            open_crop(spare['name'])
            page.evaluate("() => { const b = document.querySelector('[data-key=more]'); if (b) b.click(); }")
            settle()
            page.locator(f'[data-key^="variety|{spare["v"]}|"]').first.fill('61')
            page.keyboard.press('Enter')
            agree()
        check('a variety that is not planted yet can be given its days', spare and any(x.get('dtm') for x in page.evaluate("v => Object.values((LRFApp.state.plan.assumptions?.varieties || {})[v] || {})", spare['v'])), spare)
        back_to(steps)

        # nursery days that take the sowings away, and a press on the tick of a price the grower typed, are said as they are
        open_crop('Kale')
        page.fill(f'[data-key="strip|{kale}|{page.evaluate("id => LRFCropView.crops().get(id).main.env", kale)}|nursery"]', '0')
        page.keyboard.press('Enter')
        agree()
        check('nursery days that leave plantings with no sowing date say so', 'sowing date' in said(), said())
        back_to(steps)
        page.evaluate("() => { LRFCropView.open('farm'); }")
        settle()
        page.fill('[data-key="farm|harden"]', '9')
        page.keyboard.press('Enter')
        agree()
        check('two more days of hardening off are said as the jobs they move', 'hardening off on another day' in said(), said())
        back_to(steps)
        check('and the plan is as it was after each', page.evaluate(STATE)['key'] == before['key'])

        # Explicitly choosing the current default must still pin it to the crop.
        open_crop('Kale')
        harden, bench = f'[data-key="harden|{kale}"]', f'[data-key="bench|{kale}"]'

        def set_days(value):
            page.fill(harden, value)
            page.press(harden, 'Enter')
            agree()

        check('the inherited days are visible without setting a crop value', page.get_attribute(harden, 'placeholder') == '7' and page.input_value(harden) == '')
        set_days('7')
        page.evaluate("() => LRFCropView.open('farm')")
        settle()
        page.fill('[data-key="farm|harden"]', '5')
        page.keyboard.press('Enter')
        agree()
        open_crop('Kale')
        check('a crop set to seven days keeps seven when the farm changes to five', page.input_value(harden) == '7')
        page.check(bench)
        agree()
        check('outdoor seedlings need no choice of hardening days', not page.query_selector(harden))
        page.uncheck(bench)
        agree()
        check('returning under cover restores the crop’s own days', page.input_value(harden) == '7')
        for invalid in ('22', '1.5'):
            set_days(invalid)
            check(f'{invalid} days leaves the previous hardening choice intact', page.input_value(harden) == '7')
        set_days('0')
        check('zero skips hardening for this crop', page.evaluate("id => LRFApp.state.engine.crop(id).hardenDays", kale) == 0)
        set_days('')
        check('the crop can follow the new farm default again', page.evaluate("id => { const e = LRFApp.state.engine; return e.hardenDays(e.crop(id)); }", kale) == 5)
        back_to(steps)
        check('undoing the bench and days choices restores the whole plan', page.evaluate(STATE)['key'] == before['key'])

        # ── days fresh after picking ──
        open_crop('Kale')
        fresh, dates = f'[data-key="fresh|{kale}"]', page.evaluate(STATE)['dates']
        kept = "id => { const e = LRFApp.state.engine; return [e.crop(id).freshDays ?? null, LRFKeeping.daysOf(e, id)]; }"

        def set_fresh(value):
            page.fill(fresh, value)
            page.press(fresh, 'Enter')
            agree()

        check('the suggested days fresh show without being saved', page.get_attribute(fresh, 'placeholder') == '14' and page.input_value(fresh) == '' and page.evaluate(kept, kale) == [None, 14])
        set_fresh('5')
        check('typed days are the crop’s own and move no planting', page.evaluate(kept, kale) == [5, 5] and page.evaluate(STATE)['dates'] == dates)
        set_fresh('0')
        check('no days at all is refused and the last ones stay', page.evaluate(kept, kale) == [5, 5])
        set_fresh('')
        check('an emptied box goes back to the suggestion', page.evaluate(kept, kale) == [None, 14])
        back_to(steps)

        # ── a price ──
        open_crop('Tomato')
        dates = page.evaluate(STATE)['dates']
        page.click('[data-hook="cd-confirm"]')
        settle()
        tomato = page.evaluate(CROP, 'Tomato')
        looked = "id => (((LRFApp.state.plan.assumptions || {}).sell || {})[id] || {}).looked"
        check('Confirm price marks it for the plan’s year and moves no planting', page.evaluate(looked, tomato) == page.evaluate('LRFApp.planYear()') and page.evaluate(STATE)['dates'] == dates)
        undo()
        sheet = page.query_selector(f'[data-key="sheet|{tomato}|price"]')
        sheet.click()
        sheet.fill('33-35')
        sheet.press('Enter')
        settle()
        check('a range typed for a price is refused in words, and nothing is saved', 'not taken' in said() and page.evaluate(STATE)['key'] == before['key'], said())
        sheet = page.query_selector(f'[data-key="sheet|{tomato}|price"]')
        sheet.click()
        sheet.fill('4.10')
        page.click(f'#cdList [data-crop="{page.evaluate(CROP, "Kale")}"] .np-cr-name')   # the press that leaves the box also lands
        page.click('[data-hook="cd-leave-save"]')
        page.wait_for_function("id => LRFCropView.state.cur === id", arg=page.evaluate(CROP, 'Kale'))
        check('a price typed and then a press on another crop, answered with Save: the price is saved and confirmed, and the crop opens',
              page.evaluate('id => LRFApp.state.engine.harvestFor(id).price.mine', tomato) == 4.1 and page.evaluate(looked, tomato) and page.evaluate('LRFCropView.state.cur') == page.evaluate(CROP, 'Kale'))
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")

        # ── the day picking ends ──
        open_crop('Tomato')
        end = f'#cdSheet [data-key="strip|{tomato}|heated|end"]'
        page.click(end)
        page.keyboard.press('ArrowDown')
        page.keyboard.press('ArrowDown')
        page.keyboard.press('Enter')
        agree()
        page.wait_for_function("id => Boolean((LRFApp.state.engine.harvestFor(id).until || {}).heated)", arg=tomato)
        settle()
        page.wait_for_timeout(60)   # wait proves the menu does not reopen on a following frame
        until = page.evaluate('id => (LRFApp.state.engine.harvestFor(id).until || {}).heated', tomato)
        kbd_closed = not page.query_selector('#cdEnds')
        page.click(end)
        settle()
        kbd_reopened = bool(page.query_selector('#cdEnds'))
        check('the menu of days is worked by the keys, closes and stays closed, and opens again on a press', bool(until) and kbd_closed and kbd_reopened, [until, kbd_closed, kbd_reopened])
        page.keyboard.press('Escape')
        settle()
        offer = page.query_selector('[data-hook="cd-offer"]')
        check('and the same day is offered for every heated crop', bool(offer) and 'every heated crop' in offer.text_content())
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        settle()
        # pointer pick on a crop's own last picking, and typing a day
        page.click(end)
        settle()
        page.click('#cdEnds [role="option"]:nth-of-type(2)')
        agree()
        page.wait_for_function("id => Boolean((LRFApp.state.engine.harvestFor(id).until || {}).heated)", arg=tomato)
        settle()
        page.wait_for_timeout(60)
        ptr_crop_closed = not page.query_selector('#cdEnds')
        page.click(end)
        settle()
        ptr_crop_reopened = bool(page.query_selector('#cdEnds'))
        page.fill(end, 'Oct 15')
        page.press(end, 'Enter')
        agree()
        page.wait_for_function("id => (LRFApp.state.engine.harvestFor(id).until || {}).heated === '10-15'", arg=tomato)
        settle()
        page.wait_for_timeout(60)
        typed_closed = not page.query_selector('#cdEnds')
        page.click(end)
        settle()
        typed_reopened = bool(page.query_selector('#cdEnds'))
        page.keyboard.press('Escape')
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        settle()
        # pointer pick on Every crop -> Last picking, heated greenhouse
        page.evaluate("() => LRFCropView.open('farm')")
        settle()
        farm_end = '#cdSheet [data-key="farm|end"]'
        page.click(farm_end)
        settle()
        page.click('#cdEnds [role="option"]')
        agree()
        page.wait_for_function("() => Boolean(LRFApp.lastPicking('heated'))")
        settle()
        page.wait_for_timeout(60)
        ptr_farm_closed = not page.query_selector('#cdEnds')
        page.click(farm_end)
        settle()
        ptr_farm_reopened = bool(page.query_selector('#cdEnds'))
        page.keyboard.press('Escape')
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        settle()
        check('picking a last picking day by pointer or typing it closes the menu on Every crop and on a crop, and pressing the field again opens it',
              ptr_crop_closed and ptr_crop_reopened and typed_closed and typed_reopened and ptr_farm_closed and ptr_farm_reopened,
              [ptr_crop_closed, ptr_crop_reopened, typed_closed, typed_reopened, ptr_farm_closed, ptr_farm_reopened])
        page.evaluate("() => LRFCropView.check()")
        settle()
        page.click('[data-hook="cd-end-all"]')
        page.wait_for_timeout(150)
        if page.query_selector('dialog[open] .btn.primary'):
            page.click('dialog[open] .btn.primary')
            page.wait_for_timeout(100)
        lasts = page.evaluate("""() => { const e = LRFApp.state.engine; return LRFCropView.crops().list.filter(m => m.places.some(p => p.env === 'heated' && p.n && p.season && !p.once)).map(m => LRFEngine.d2s(m.places.find(p => p.env === 'heated').end.date).slice(5)); }""")
        check('one press sets the heated greenhouse’s last picking for every season crop', len(lasts) > 1 and len(set(lasts)) == 1 and lasts[0] == '11-25', lasts)
        page.evaluate('() => LRFApp.undo({ quiet: true })')
        check('and one Undo takes it back', page.evaluate(STATE)['key'] == before['key'])
        show('check')

        # ── a planting's card opens its crop, and the page goes back to the card ──
        pid = page.evaluate("id => LRFApp.state.plan.plantings.find(p => p.cropId === id && LRFApp.state.engine.envOf(LRFApp.state.engine.bedOf(p.bedId)) === 'heated').id", tomato)
        page.evaluate("id => { LRFApp.setView('timeline'); LRFApp.select({ type: 'planting', id }); LRFTimelineCard.more(); }", pid)
        page.click('[data-hook="card-more"]')
        page.click('[data-hook="card-menu-item"][data-act="data"]')
        settle()
        here = page.evaluate("() => [LRFApp.state.view, LRFCropView.state.cur, (document.querySelector('#cdSheet .here') || { dataset: {} }).dataset.place]")
        check('a planting’s card opens its crop, at the place it grows in', here == ['assume', tomato, 'heated'], here)
        page.click('[data-hook="cd-back-card"]')
        settle()
        check('and the way back is the card, with the planting still picked', page.evaluate("() => [LRFApp.state.view, LRFApp.state.sel && LRFApp.state.sel.id]") == ['timeline', pid])

        # ── the figures of the page are the Forecast's ──
        sums = page.evaluate("""() => { const F = LRFForecast.build(LRFApp.seenEngine()), by = new Map(); for (const r of F.rows) by.set(r.cropId, (by.get(r.cropId) || 0) + r.worth);
          return LRFCropView.crops().list.filter(m => Math.abs(m.worth - (by.get(m.id) || 0)) > 0.005).map(m => m.c.name); }""")
        check('a crop’s revenue is the Forecast’s', not sums, sums)
        # ── another product ──
        worth = "() => LRFForecast.build(LRFApp.seenEngine()).rows.reduce((n, r) => n + r.worth, 0)"
        # a crop with a planting that follows the page's yield, in a bed
        sells = page.evaluate("""() => { const e = LRFApp.state.engine; for (const m of LRFCropView.crops().list) { if (m.hc.micro || m.cover || !m.worth) continue;
          const p = LRFApp.state.plan.plantings.find(p => { if (p.cropId !== m.id) return false; const r = e.calc(p), y = r && e.yieldOf(p, r), v = e.variety(p.varietyId); return y && !y.own && e.isSoilBed(r.b) && !(v && e.sellVRule(v.id).unit) && r.harvestDays > 0; });
          if (p) return { id: m.id, pid: p.id }; } return null; }""")
        tomato, pid = sells['id'], sells['pid']
        page.evaluate("id => LRFCropView.open(id)", tomato)
        settle()
        was = page.evaluate(worth)
        page.click('[data-hook="cd-add-product"]')
        page.fill('#thName', 'Bouquets')
        page.check('input[name="thFrom"][value="bed"]')
        page.click('#thGo')
        settle()
        tid = page.evaluate("id => LRFApp.state.engine.thingsOf(id)[0].id", tomato)
        check('a product added is on the sheet, says what it waits on, and moves no revenue', 'Not in the forecast yet' in page.inner_text(f'[data-thing="{tid}"]') and abs(page.evaluate(worth) - was) < 0.005)
        for what, value in (('share', '30'), ('yield', '2'), ('price', '9')):
            page.fill(f'[data-key="thing|{tid}|{what}"]', value)
            page.press(f'[data-key="thing|{tid}|{what}"]', 'Enter')
            agree()
        counted = page.evaluate("([id, t]) => { const r = LRFForecast.build(LRFApp.seenEngine()).rows.filter(r => r.cropId === id && r.thing === t); return { rows: r.length, worth: r.reduce((n, x) => n + x.worth, 0), counts: LRFApp.state.engine.thingsOf(id)[0].counts }; }", [tomato, tid])
        check('with its share, yield and price in, it has a row and revenue of its own in the Forecast', counted['counts'] and counted['rows'] > 0 and counted['worth'] > 0, counted)
        # changing a second product's unit also asks for a typed crop price again
        crop_price_val = page.evaluate("id => Math.abs((LRFApp.state.engine.harvestFor(id).price.value || 0) - 4.1) < 0.005 ? '4.25' : '4.10'", tomato)
        crop_price = page.locator(f'#cdSheet [data-key="sheet|{tomato}|price"]')
        crop_price.click()
        crop_price.fill(crop_price_val)
        crop_price.press('Enter')
        agree()
        was_confirmed_th = page.evaluate("id => LRFCropData.priceConfirmed(LRFApp.state.engine.harvestFor(id), LRFApp.planYear())", tomato)
        other_unit = page.evaluate("id => LRFApp.state.engine.thingsOf(id)[0].unit === 'bunch' ? 'lb' : 'bunch'", tomato)
        page.select_option(f'[data-key="thing|{tid}|unit"]', other_unit)
        agree()
        th_unconfirmed = page.evaluate("id => !LRFCropData.priceConfirmed(LRFApp.state.engine.harvestFor(id), LRFApp.planYear())", tomato) and bool(page.query_selector('[data-hook="cd-confirm"]'))
        undo()
        th_undone = page.evaluate("id => LRFCropData.priceConfirmed(LRFApp.state.engine.harvestFor(id), LRFApp.planYear())", tomato)
        check('changing a second product’s unit asks for a typed crop price again, and Undo brings back confirmed', was_confirmed_th and th_unconfirmed and th_undone, [was_confirmed_th, th_unconfirmed, th_undone])
        page.evaluate("id => { LRFApp.setView('timeline'); LRFApp.select({ type: 'planting', id }); LRFTimelineCard.more(); }", pid)
        page.wait_for_timeout(300)
        page.evaluate("([pid, t]) => LRFApp.setGives(pid, t)", [pid, tid])
        gives = page.evaluate("id => { const e = LRFApp.state.engine, p = e.planting(id); return (e.soldOf(p, e.calc(p)) || []).filter(y => y.units > 0).map(y => y.thing || ''); }", pid)
        check('a planting grown for the product alone gives the product alone', gives == [tid], gives)
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        check('and every step of it is taken back', page.evaluate(STATE)['key'] == before['key'])

        # ── one harvest, sold by two units (#599) ──
        one = page.evaluate("""() => { const e = LRFApp.state.engine; const m = LRFCropView.crops().list.find(m => !m.hc.micro && !m.cover && m.worth > 0 && m.hc.unit.value === 'bunch' && LRFApp.state.plan.plantings.some(p => { const y = p.cropId === m.id && e.yieldOf(p); return y && y.own; }));
          return m && { id: m.id, worth: m.worth, price: m.hc.price.value, total: m.units[0].total }; }""")
        crop = one['id']
        page.evaluate("id => LRFCropView.open(id)", crop)
        settle()
        page.select_option(f'#cdSheet [data-key="unit|{crop}"]', '+lb')
        page.wait_for_timeout(150)
        lb = page.evaluate("id => LRFApp.state.engine.thingsOf(id)[0].id", crop)
        check('a second unit is added from the unit’s menu with no price of its own yet, and the keyboard is on it', page.evaluate("id => LRFApp.state.engine.thingsOf(id)[0].price", crop) is None and page.evaluate("document.activeElement.dataset.key").endswith(f'{crop}|{lb}|price'))
        page.keyboard.type('5')
        page.keyboard.press('Enter')
        agree()
        held = page.evaluate("([id, t]) => { const x = LRFApp.state.engine.thingsOf(id)[0]; return [x.price, x.counts, LRFCropView.crops().get(id).worth]; }", [crop, lb])
        check('its price alone is kept and not counted, and the page asks what it waits on', held[:2] == [5, False] and abs(held[2] - one['worth']) < 0.005 and page.locator('[data-hook="cd-sold"] [data-issue="product"]').count() == 2, held)
        page.locator('#cdSheet [data-issue="product"] button', has_text='25%').click()
        agree()
        quarter = page.evaluate("id => LRFApp.state.engine.thingsOf(id)[0].share", crop)
        page.fill(f'[data-key="sold|{crop}|{lb}|helper"]', '0.5')
        page.press(f'[data-key="sold|{crop}|{lb}|helper"]', 'Enter')
        agree()
        page.fill(f'[data-key="sold|{crop}|first|share"]', '60')
        page.press(f'[data-key="sold|{crop}|first|share"]', 'Enter')
        agree()
        after = page.evaluate("([id, t]) => { const x = LRFApp.state.engine.thingsOf(id)[0], m = LRFCropView.crops().get(id); return { share: x.share, worth: m.worth, said: document.querySelector('[data-hook=\"cd-sold\"]').innerText }; }", [crop, lb])
        want = one['worth'] * 0.6 + one['worth'] / one['price'] * 0.4 * 0.5 * 5
        check('a share pressed is saved; 60% typed for the first unit leaves 40 for the second; and the crop brings both at their own prices, in every planting',
              quarter == 25 and after['share'] == 40 and abs(after['worth'] - want) < 0.01 and '$2.50 a bunch' in after['said'] and not page.query_selector('dialog[open]'), (quarter, after, want))
        page.select_option(f'[data-key="sold|{crop}|{lb}|unit"]', 'remove')
        page.wait_for_timeout(150)
        page.click('dialog[open] .btn.primary, dialog[open] .btn.danger')
        page.wait_for_timeout(150)
        check('taken away, the crop is sold as it was', page.evaluate("id => LRFApp.state.engine.thingsOf(id).length", crop) == 0 and abs(page.evaluate("id => LRFCropView.crops().get(id).worth", crop) - one['worth']) < 0.005)
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        check('and every step is taken back', page.evaluate(STATE)['key'] == before['key'])

        # ── the same price, typed down the column of One figure ──
        tomato = page.evaluate(CROP, 'Tomato')
        page.click('[data-hook="cd-table"]')
        settle()
        page.click('[data-hook="cd-figure"][data-figure="price"]')
        settle()
        row = page.query_selector(f'#cdList [data-key="row|{tomato}|price"]')
        row.click()
        row.fill('4.25')
        row.press('Enter')
        page.wait_for_function("!document.querySelector('#cdWrap[aria-busy]')")
        settle()
        under = page.evaluate("id => { const k = document.activeElement.dataset.key || ''; return /^row[|].+[|]price$/.test(k) && k !== `row|${id}|price`; }", tomato)
        agree()
        check('a price typed in One figure is that crop’s, confirmed and answered by name, and Enter goes to the price under it',
              under and page.evaluate('id => LRFApp.state.engine.harvestFor(id).price.mine', tomato) == 4.25 and page.evaluate(looked, tomato) and said().startswith('Tomato'), [under, said()])
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        page.click('[data-hook="cd-table-close"]')
        settle()

        # ── sold by another unit, picked another way ──
        tomato = page.evaluate(CROP, 'Tomato')
        open_crop('Tomato')
        open0 = page.evaluate("() => LRFCropView.crops().open.length")
        orig_unit = page.evaluate("id => LRFApp.state.engine.harvestFor(id).unit.value", tomato)
        page.click('[data-hook="cd-confirm"]')
        settle()
        page.select_option(f'[data-key="unit|{tomato}"]', 'pint')
        agree()
        check('another unit turns no figure into another, and asks for the price to be confirmed again', page.evaluate("id => LRFApp.state.engine.harvestFor(id).unit.value", tomato) == 'pint' and not page.evaluate(looked, tomato) and bool(page.query_selector('[data-hook="cd-confirm"]')))
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        settle()
        # a typed price whose unit changes stands under Confirm on Crops and in Forecast until ticked, re-typed, or undone
        # existing plans with a typed price and no `looked` stay confirmed when no unit has changed
        old_typed = page.evaluate("id => { const hc = { ...LRFApp.state.engine.harvestFor(id), price: { mine: 4.1, fallback: 4.5, value: 4.1 }, looked: null }; return LRFCropData.priceConfirmed(hc, LRFApp.planYear()); }", tomato)
        price_el = page.locator(f'#cdSheet [data-key="sheet|{tomato}|price"]')
        price_el.click()
        price_el.fill('4.10')
        price_el.press('Enter')
        agree()
        after_typed = page.evaluate("id => ({ mine: LRFApp.state.engine.harvestFor(id).price.mine, confirmed: LRFCropData.priceConfirmed(LRFApp.state.engine.harvestFor(id), LRFApp.planYear()), open: LRFCropView.crops().open.length })", tomato)
        page.select_option(f'[data-key="unit|{tomato}"]', 'pint')
        agree()
        after_unit = page.evaluate("id => ({ unit: LRFApp.state.engine.harvestFor(id).unit.value, mine: LRFApp.state.engine.harvestFor(id).price.mine, confirmed: LRFCropData.priceConfirmed(LRFApp.state.engine.harvestFor(id), LRFApp.planYear()), open: LRFCropView.crops().open.length, inOpen: LRFCropView.crops().open.some(m => m.id === id), btn: Boolean(document.querySelector('[data-hook=\"cd-confirm\"]')) })", tomato)
        go(page, 'harvest')
        settle()
        fc_note = page.evaluate("() => (document.querySelector('[data-hook=\"fc-doubt\"][data-doubt=\"prices\"]') || {}).textContent || ''")
        go(page, 'assume')
        open_crop('Tomato')
        page.evaluate("() => LRFApp.undo({ quiet: true })")
        settle()
        after_undo = page.evaluate("id => ({ unit: LRFApp.state.engine.harvestFor(id).unit.value, mine: LRFApp.state.engine.harvestFor(id).price.mine, confirmed: LRFCropData.priceConfirmed(LRFApp.state.engine.harvestFor(id), LRFApp.planYear()), open: LRFCropView.crops().open.length, btn: Boolean(document.querySelector('[data-hook=\"cd-confirm\"]')) })", tomato)
        page.select_option(f'[data-key="unit|{tomato}"]', 'pint')
        agree()
        page.click('[data-hook="cd-confirm"]')
        settle()
        after_tick = page.evaluate("id => ({ confirmed: LRFCropData.priceConfirmed(LRFApp.state.engine.harvestFor(id), LRFApp.planYear()), open: LRFCropView.crops().open.length })", tomato)
        undo()
        after_tick_undo = page.evaluate("id => ({ confirmed: LRFCropData.priceConfirmed(LRFApp.state.engine.harvestFor(id), LRFApp.planYear()), open: LRFCropView.crops().open.length })", tomato)
        price_el = page.locator(f'#cdSheet [data-key="sheet|{tomato}|price"]')
        price_el.click()
        price_el.fill('5.25')
        price_el.press('Enter')
        agree()
        after_retype = page.evaluate("id => ({ mine: LRFApp.state.engine.harvestFor(id).price.mine, confirmed: LRFCropData.priceConfirmed(LRFApp.state.engine.harvestFor(id), LRFApp.planYear()), open: LRFCropView.crops().open.length })", tomato)
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        settle()
        check('a typed price whose unit changes stands under Confirm on Crops and in the Forecast until ticked, re-typed, or undone',
              old_typed
              and after_typed == {'mine': 4.1, 'confirmed': True, 'open': open0 - 1}
              and after_unit == {'unit': 'pint', 'mine': 4.1, 'confirmed': False, 'open': open0, 'inOpen': True, 'btn': True}
              and f'{open0} price' in fc_note
              and after_undo == {'unit': orig_unit, 'mine': 4.1, 'confirmed': True, 'open': open0 - 1, 'btn': False}
              and after_tick == {'confirmed': True, 'open': open0 - 1}
              and after_tick_undo == {'confirmed': False, 'open': open0}
              and after_retype == {'mine': 5.25, 'confirmed': True, 'open': open0 - 1}
              and page.evaluate("() => LRFCropView.crops().open.length") == open0,
              [old_typed, after_typed, after_unit, fc_note, after_undo, after_tick, after_tick_undo, after_retype])
        open_crop('Basil')   # picked for a set number of days, so the length it is read over is the length it is picked
        basil = page.evaluate(CROP, 'Basil')
        units = "id => LRFForecast.build(LRFApp.seenEngine()).rows.filter(r => r.cropId === id).reduce((n, r) => n + r.total, 0)"
        total = page.evaluate(units, basil)
        page.select_option(f'[data-key="picked|{basil}"]', 'weekly')
        agree()
        check('turned to a yield a week, a crop picked for a set number of days is forecast to give what it gave, and the answer says so',
              total > 0 and abs(page.evaluate(units, basil) / total - 1) < 1e-6 and ' a week' in said() and 'in the season' in said(), [total, page.evaluate(units, basil), said()])
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        open_crop('Cherry tomato')   # picked to the season's end, for longer in the heated house than in the field (#587)
        cherry = page.evaluate(CROP, 'Cherry tomato')
        stood = page.evaluate("id => [LRFApp.state.engine.harvestFor(id).cells.field.value, JSON.stringify(LRFApp.state.plan.assumptions || null)]", cherry)
        total = page.evaluate(units, cherry)
        about = page.evaluate("() => [...document.querySelectorAll('#cdSheet .np-cr-g p')].map(p => p.textContent).find(t => t.startsWith('About ')) || ''")
        page.select_option(f'[data-key="picked|{cherry}"]', 'weekly')
        agree()
        shown = page.evaluate("id => ['field', 'heated'].map(env => +[...document.querySelectorAll('#cdSheet input')].find(x => x.dataset.key && x.dataset.key.endsWith(`|${id}|${env}|yield`)).value)", cherry)
        check('a crop picked to the season’s end, turned to a yield a week, gives what it gave; each place’s box and the sheet’s line before the press say its own week',
              total > 0 and abs(page.evaluate(units, cherry) / total - 1) < 1e-6 and 0 < shown[1] < shown[0] < stood[0] and all(str(x) in about for x in shown), [total, page.evaluate(units, cherry), shown, about, said()])
        page.evaluate("() => { LRFApp.state.undo.length = 0; }")   # as on another day
        page.select_option(f'[data-key="picked|{cherry}"]', 'spread')
        agree()
        check('and turned back on another day it reads as it did before', page.evaluate("id => [LRFApp.state.engine.harvestFor(id).cells.field.value, JSON.stringify(LRFApp.state.plan.assumptions || null)]", cherry) == stood, said())
        page.evaluate("() => { LRFApp.state.undo.length = 0; }")
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")

        # ── every figure saves, answers once, and is taken back whole ──
        names = [n for n in ('Tomato', 'Lettuce', 'Basil', 'Carrots', 'Raspberry', 'Mizuna', 'Dahlia', 'Cherry tomato') if page.evaluate(CROP, n)]
        check('the crops to try are on the farm', len(names) >= 6, names)
        tried, bad = 0, []
        for name in names + ['farm']:
            if name == 'farm':
                page.evaluate("() => LRFCropView.open('farm')")
                settle()
            else:
                open_crop(name)
                if name == 'Basil':
                    page.click('#cdSheet .np-cr-vn')
                    settle()
            keys = page.evaluate("() => [...document.querySelectorAll('#cdSheet :is(input, select).np-cr-f')].map(el => el.dataset.key).filter(key => !/^place\\|/.test(key))")   # a line asked for a place writes nothing
            for key in keys:
                at = f'#cdSheet [data-key="{key}"]'
                start = page.evaluate('() => LRFApp.contentKey()')
                el = page.query_selector(at)
                if not el:
                    bad.append((name, key, 'gone'))
                    continue
                if el.evaluate("e => e.tagName") == 'SELECT':
                    value = el.evaluate("e => { const o = [...e.options].find(o => o.value !== e.value); return o ? o.value : null; }")
                    if value is None:
                        continue
                    el.select_option(value)
                elif key.endswith('|end'):
                    el.click()
                    el.fill('Oct 2')
                    el.press('Enter')
                else:
                    shown = el.input_value().replace('$', '')
                    number = float(shown) if shown else 0
                    el.click()
                    el.fill(str(int(number) - 1 if number >= 20 else int(number) + 1))
                    el.press('Enter')
                page.wait_for_function("!document.querySelector('#cdWrap[aria-busy]')")
                if not key.startswith('unit+|') and page.evaluate('() => LRFApp.contentKey()') != start:   # one more unit is a line added, at once
                    bad.append((name, key, 'written before Save'))
                agree()
                tried += 1
                now = page.evaluate('() => LRFApp.contentKey()')
                if now == start:
                    bad.append((name, key, 'not saved', said()))
                    continue
                if not said() or toast():
                    bad.append((name, key, 'answered', said(), toast()))
                page.keyboard.press('Escape')
                if not page.query_selector('[data-hook="cd-undo"]'):
                    bad.append((name, key, 'no undo', said()))
                    page.evaluate('() => LRFApp.undo({ quiet: true })')
                else:
                    undo()
                if page.evaluate('() => LRFApp.contentKey()') != start:
                    bad.append((name, key, 'not taken back'))
                page.evaluate("n => { if (n) LRFCropView.open(n); }", 'farm' if name == 'farm' else page.evaluate(CROP, name))
        check('every figure and menu on the sheets waits for Save, is answered on the page alone, and one Undo takes it back whole', not bad and tried > 100, (tried, bad[:8]))

        check('nothing on any page says Assumptions', not page.evaluate("() => /assumption/i.test(document.body.innerHTML)"))
        # #647: Crops open and price edit reuse LRFForecast.kept and prebuilt engine (no uncached F.build storms)
        cd_perf = page.evaluate("""async () => {
          const origBuild = LRFForecast.build;
          let builds = 0;
          LRFForecast.build = function(...a) { builds++; return origBuild.apply(this, a); };
          try {
            LRFApp.setView('map');
            LRFApp.setView('assume');
            const openBuilds = builds;
            const openKept = LRFForecast.isKept(LRFApp.state.engine);
            const eng0 = LRFApp.state.engine;
            const cid = [...new Set(eng0.plan.plantings.map(p => p.cropId))].find(id => {
              const c = eng0.crop(id);
              return c && !c.micro && !eng0.isCoverCrop(c) && !eng0.thingsOf(id).length;
            });
            if (!cid) return { ok: false, cid: null };
            const curPrice = eng0.harvestFor(cid).price.value || 1;
            const nextPrice = +(curPrice + 0.37).toFixed(2);
            builds = 0;
            const ok = await LRFApp.setSell(cid, { price: nextPrice, looked: true }, 'speed check price', { still: true });
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            const editBuilds = builds;
            const editKept = LRFForecast.isKept(LRFApp.state.engine);
            if (ok) LRFApp.undo({ quiet: true });
            return { ok, cid, openBuilds, openKept, editBuilds, editKept };
          } finally {
            LRFForecast.build = origBuild;
          }
        }""")
        check('Crops open and price edit reuse cached forecast without uncached F.build calls (#647)', bool(cd_perf) and cd_perf['ok'] and cd_perf['openBuilds'] == 0 and cd_perf['openKept'] and cd_perf['editBuilds'] == 0 and cd_perf['editKept'], cd_perf)
        # the kinds of crop: each side shows its own, and All shows every crop again
        page.evaluate("() => { LRFApp.setView('assume'); LRFCropView.state.cur = null; LRFCropView.focusNext(null); }")
        settle()

        def kind(which):
            if not page.query_selector('#cdHead [data-hook="cd-kind"]'):
                page.click('[data-hook="cd-more"]')
                settle()
            page.click(f'#cdHead [data-hook="cd-kind"][data-kind="{which}"]')
            settle()
            return page.locator('#cdList [data-crop]').count()

        all_rows = page.locator('#cdList [data-crop]').count()
        by_kind = {k: kind(k) for k in ('produce', 'micro', 'flower')}
        back_rows = kind('')
        if page.evaluate('() => LRFCropView.state.menu'):
            page.click('[data-hook="cd-more"]')
            settle()
        check('each kind of crop shows its own, together they are all of them, and All shows every crop again', all(by_kind.values()) and sum(by_kind.values()) == all_rows == back_rows, [all_rows, by_kind, back_rows])
        # #1236: returning to Crops keeps scroll and picked crop, clears the answer banner on leave,
        # and editing the plan on another page updates Crops immediately (never a stale figure)
        keep_pick = page.evaluate("""() => {
          LRFApp.setView('assume');
          const m = LRFCropView.crops().list.find(x => x.worth > 0 && !x.hc.micro && !x.cover && !x.lines.length);
          if (!m) return null;
          LRFCropView.open(m.id);
          return { id: m.id, price: LRFApp.state.engine.harvestFor(m.id).price.value || 1 };
        }""")
        keep_res = None
        if keep_pick:
            settle()
            price_box = page.query_selector(f'#cdSheet [data-key="sheet|{keep_pick["id"]}|price"]')
            if price_box:
                price_box.click()
                price_box.fill(f'{keep_pick["price"] + 0.41:.2f}')
                price_box.press('Enter')
                agree()
            keep_res = page.evaluate("""async (id) => {
              const hadBanner = !!document.querySelector('[data-hook="cd-said"]');
              const ls = document.querySelector('#cdList .np-cr-scroll'), si = document.querySelector('#cdSheet .np-cr-in');
              const wantList = ls ? Math.min(220, Math.max(0, ls.scrollHeight - ls.clientHeight)) : 0;
              const wantSheet = si ? Math.min(180, Math.max(0, si.scrollHeight - si.clientHeight)) : 0;
              if (ls) ls.scrollTop = wantList;
              if (si) si.scrollTop = wantSheet;
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              const listBefore = ls ? ls.scrollTop : 0, sheetBefore = si ? si.scrollTop : 0;
              LRFApp.setView('sow');
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              LRFApp.setView('assume');
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              const ls2 = document.querySelector('#cdList .np-cr-scroll'), si2 = document.querySelector('#cdSheet .np-cr-in');
              const sheetMaxAfter = si2 ? Math.max(0, si2.scrollHeight - si2.clientHeight) : 0;
              const bannerAfter = !!document.querySelector('[data-hook="cd-said"]');
              const listAfter = ls2 ? ls2.scrollTop : -1;
              const sheetAfter = si2 ? si2.scrollTop : -1;
              // Second clean return with no banner: sheet scroll stays exact without clamping
              const sheetBefore2 = si2 ? si2.scrollTop : 0;
              LRFApp.setView('sow');
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              LRFApp.setView('assume');
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              const si3 = document.querySelector('#cdSheet .np-cr-in');
              const sheetAfter2 = si3 ? si3.scrollTop : -1;
              const out = {
                id, cur: LRFCropView.state.cur,
                lit: !!document.querySelector(`#cdList [data-crop="${CSS.escape(id)}"].on`),
                hadBanner, bannerAfter,
                listBefore, listAfter,
                sheetBefore, sheetMaxAfter, sheetAfter,
                sheetBefore2, sheetAfter2
              };
              LRFApp.undo({ quiet: true });
              await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
              return out;
            }""", keep_pick['id'])
        check('returning to Crops keeps scroll place and picked crop, and clears the answer banner (#1236)',
              bool(keep_res) and keep_res['cur'] == keep_res['id'] and keep_res['lit']
              and keep_res['hadBanner'] and not keep_res['bannerAfter']
              and keep_res['listBefore'] > 40 and abs(keep_res['listAfter'] - keep_res['listBefore']) <= 2
              and (keep_res['sheetBefore'] == 0 or abs(keep_res['sheetAfter'] - min(keep_res['sheetBefore'], keep_res['sheetMaxAfter'])) <= 2)
              and (keep_res['sheetBefore2'] == 0 or abs(keep_res['sheetAfter2'] - keep_res['sheetBefore2']) <= 2),
              keep_res)

        fresh_res = page.evaluate("""async () => {
          LRFApp.setView('assume');
          const eng0 = LRFApp.state.engine;
          const m0 = LRFCropView.crops().list.find(m => m.worth > 0 && !m.hc.micro && !m.cover && !m.lines.length);
          if (!m0) return null;
          LRFCropView.open(m0.id);
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const readShown = id => {
            const row = document.querySelector(`#cdList [data-crop="${CSS.escape(id)}"]`);
            const rev = row && row.querySelector('.c-rev');
            const sheetPrice = document.querySelector(`#cdSheet [data-key="sheet|${CSS.escape(id)}|price"]`);
            const sheetRev = document.querySelector('#cdSheet .np-cr-sums b');
            return {
              sheetPrice: sheetPrice ? sheetPrice.value : null,
              rev: rev ? rev.textContent.trim() : null,
              sheetRev: sheetRev ? sheetRev.textContent.trim() : null
            };
          };
          const before = readShown(m0.id);
          const curPrice = eng0.harvestFor(m0.id).price.value || 1;
          const nextPrice = +(curPrice + 1.25).toFixed(2);
          // Edit the plan while on another page (Map), then open Crops
          LRFApp.setView('map');
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const ok = await LRFApp.setSell(m0.id, { price: nextPrice, looked: true }, 'freshness price', { still: true });
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          LRFApp.setView('assume');
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const after = readShown(m0.id);
          const expectedRev = LRFUI.dollars(LRFCropView.crops().get(m0.id).worth);
          const expectedPrice = `$${nextPrice.toFixed(2)}`;
          // Undo while on Map, then open Crops again
          LRFApp.setView('map');
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          if (ok) LRFApp.undo({ quiet: true });
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          LRFApp.setView('assume');
          await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
          const back = readShown(m0.id);
          return { ok, before, after, back, expectedPrice, expectedRev };
        }""")
        check('editing a crop figure on another page updates Crops when opened, and Undo on another page restores it (#1236)',
              bool(fresh_res) and fresh_res['ok']
              and fresh_res['after']['sheetPrice'] == fresh_res['expectedPrice']
              and fresh_res['after']['rev'] == fresh_res['expectedRev']
              and fresh_res['after']['sheetRev'] == fresh_res['expectedRev']
              and fresh_res['after']['rev'] != fresh_res['before']['rev']
              and fresh_res['back'] == fresh_res['before'],
              fresh_res)

        # the list by itself, on a day the plan has nothing ready and on one it has: each heading stands over its own column
        HEADS = """() => { const mid = el => { const r = el.getBoundingClientRect(); return [r.left, r.right]; }, [head, first] = document.querySelectorAll('#cdList [role="row"]'), a = [...head.children], b = [...first.children];
          const S = b.find(el => el.matches('.np-cr-season')).getBoundingClientRect(), off = a.filter((el, i) => !b[i] || Math.abs(mid(el)[0] - mid(b[i])[0]) > 1 || Math.abs(mid(el)[1] - mid(b[i])[1]) > 1);
          return { n: [a.length, b.length], off: off.map(el => el.textContent), season: Math.round(S.width) }; }"""
        heads = []
        for day in (None, f"{page.evaluate('LRFApp.planYear()')}-07-08T12:00:00"):
            if day:
                page.clock.set_fixed_time(day)
            page.evaluate("() => { LRFCropView.state.cur = null; LRFCropView.focusNext(null); }")
            page.wait_for_timeout(200)
            heads.append(page.evaluate(HEADS))
        check('in the list each heading stands over its own column and the season has room, with crops ready this week and with none', all(h['n'][0] == h['n'][1] and not h['off'] and h['season'] > 300 for h in heads) and heads[0]['n'] != heads[1]['n'], heads)

        # a phone: beside two or three boxes the name still says whose they are, and a crop's own sums open the phone's pages
        page.set_viewport_size({'width': 390, 'height': 844})
        page.wait_for_timeout(300)
        page.evaluate("() => LRFSowView.openPage('assume')")
        unread = {}
        for figure in ('price', 'yield', 'days', 'spacing', 'trays', 'seed'):
            page.evaluate("f => { Object.assign(LRFCropView.state, { table: true, figure: f, cur: null }); LRFCropView.focusNext(null); }", figure)
            page.wait_for_timeout(120)
            unread[figure] = page.evaluate("() => { const L = [...document.querySelectorAll('.np-cr-table .np-cr-name')]; return L.length ? L.filter(e => e.scrollWidth > e.clientWidth + 1).length : 'no list'; }")
        check('on a phone every crop’s name is read beside its boxes, for each figure', not any(unread.values()), unread)
        open_crop('Tomato')
        page.click('.np-cr-phone-sums .np-cr-sums button')
        settle()
        check('on a phone a crop’s revenue opens the phone’s Forecast', page.evaluate("() => LRFApp.state.view === 'harvest' && document.body.classList.contains('phone')"))
        page.set_viewport_size({'width': WIDTH, 'height': 900})
        page.wait_for_timeout(200)
        page.evaluate("() => LRFApp.setView('assume')")

        check('no script stopped', not errors, errors[:3])
        open_crop('Tomato')
        page.screenshot(path=str(shots / f'cropdata-{WIDTH}.png'))
        browser.close()


try:
    main()
except SystemExit:
    pass
finally:
    failed = [n for n, ok in results if not ok]
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': failed}, ensure_ascii=False))
