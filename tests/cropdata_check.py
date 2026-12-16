"""Crop data: the page moves nothing by being looked at; every figure on it saves, answers once and is taken back whole.

    python3 -I cropdata_check.py <app folder or built site> <pictures folder> [backup.zip]
"""
import functools, http.server, json, os, shutil, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright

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

        def undo():
            page.click('[data-hook="cd-undo"]')
            settle()

        # ── looking moves nothing ──
        before = page.evaluate(STATE)
        page.click('[data-view-btn="assume"]')
        settle()
        ids = page.evaluate("() => LRFCropView.crops().list.map(m => m.id)")
        wide = []
        for cid in ids + ['farm']:
            page.evaluate('id => LRFCropView.open(id)', cid)
            over = page.evaluate("""() => { const out = []; const box = document.getElementById('cdWrap').getBoundingClientRect();
              for (const el of document.querySelectorAll('#cdSheet .cd-in, #cdList .cd-scroll')) if (el.scrollWidth > el.clientWidth + 1) out.push(el.className);
              for (const el of document.querySelectorAll('#cdSheet .cd-l, #cdSheet .cd-pl, #cdSheet .cd-head')) { const r = el.getBoundingClientRect(); if (r.right > box.right + 1) out.push(el.className); }
              for (const el of document.querySelectorAll('#cdSheet .cd-l > .cd-f, #cdSheet .cd-l > .cd-t')) if (el.previousElementSibling && el.previousElementSibling.getBoundingClientRect().right > el.getBoundingClientRect().left + 1) out.push('over ' + el.dataset.key);
              for (const el of document.querySelectorAll('#cdSheet .cd-pn b')) if (el.scrollWidth > el.parentElement.clientWidth + 1) out.push('place ' + el.textContent);
              return out; }""")
            if over:
                wide.append((cid, over[:3]))
        check(f'no crop’s sheet spills or runs one thing over another at {WIDTH}', not wide, wide[:4])
        if WIDTH < 2200 and page.query_selector('[data-hook="cd-table"]'):
            page.click('[data-hook="cd-table"]')
            settle()
            page.click('[data-hook="cd-table-close"]')
            settle()
        # the wide list: a crop grown in more than one place says which place its line is of
        mixed = page.evaluate("""() => { LRFCropView.open('farm'); const b = document.querySelector('[data-hook="cd-table"]'); if (b) b.click(); return new Promise(done => setTimeout(() => {
          const out = LRFCropView.crops().list.filter(m => m.places.filter(p => p.n).length > 1 && m.n).map(m => [m.c.name, m.main.n, m.n, (document.querySelector(`#cdList [data-crop="${CSS.escape(m.id)}"] .cd-name small`) || {}).textContent || '']);
          const back = document.querySelector('[data-hook="cd-table-close"]'); if (back) back.click(); done(out); }, 200)); }""")
        check('in All figures a crop grown in more than one place says which place, and how many of its plantings, its line is of', len(mixed) > 0 and all(f'{n} of {of} planting' in said_ for _, n, of, said_ in mixed), mixed[:4])
        for show in ('ask', 'check', 'all'):
            page.click(f'[data-show="{show}"]')
            settle()
        after = page.evaluate(STATE)
        check('opening the page, every crop and every list leaves the plan exactly as it was', before == after, {k: before[k] == after[k] for k in before})

        # ── days counted from: the figure typed is the days in the bed, and the start is never touched ──
        moved = []
        for start in ('transplant', 'seed', 'direct'):
            cid = page.evaluate(CROP, 'Kale')
            page.evaluate("async ([id, from]) => { if (from !== 'transplant') await LRFApp.setStart(id, { from }, 'set up'); }", [cid, start])
            open_crop('Kale')
            row = page.query_selector('#cdSheet .cd-v.def input.cd-f') or page.query_selector('#cdSheet .s2 input.cd-f')
            place = row.get_attribute('data-key').split('|')[2]
            rule = page.evaluate('id => JSON.stringify(LRFApp.state.engine.startRule(id))', cid)
            row.click()
            row.fill('44')
            row.press('Enter')
            settle()
            if page.query_selector('dialog[open] .btn.primary'):
                page.click('dialog[open] .btn.primary')
                settle()
            got = page.evaluate('([id, env]) => LRFApp.state.engine.timingFor(id, null, env).bed', [cid, place])
            if got != 44 or page.evaluate('id => JSON.stringify(LRFApp.state.engine.startRule(id))', cid) != rule:
                moved.append((start, got))
            page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        check('44 typed is 44 days in the bed whether a crop counts from transplanting, seeding in trays or direct seeding, and its start stays as it was', not moved, moved)
        check('and the plan is back as it was', page.evaluate(STATE)['key'] == before['key'])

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
        page.click(f'#cdList [data-crop="{page.evaluate(CROP, "Kale")}"] .cd-name')   # the press that leaves the box also lands
        page.wait_for_timeout(120)
        check('a price typed and then a press on another crop: the price is saved and confirmed, and the crop opens',
              page.evaluate('id => LRFApp.state.engine.harvestFor(id).price.mine', tomato) == 4.1 and page.evaluate(looked, tomato) and page.evaluate('LRFCropView.state.cur') == page.evaluate(CROP, 'Kale'))
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")

        # ── the day picking ends ──
        open_crop('Tomato')
        end = f'#cdSheet [data-key="strip|{tomato}|heated|end"]'
        page.click(end)
        page.keyboard.press('ArrowDown')
        page.keyboard.press('ArrowDown')
        page.keyboard.press('Enter')
        settle()
        page.wait_for_timeout(50)
        until = page.evaluate('id => (LRFApp.state.engine.harvestFor(id).until || {}).heated', tomato)
        check('the menu of days is worked by the keys', bool(until), until)
        offer = page.query_selector('[data-hook="cd-offer"]')
        check('and the same day is offered for every heated crop', bool(offer) and 'every heated crop' in offer.inner_text())
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        page.click('[data-show="check"]')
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
        page.click('[data-show="all"]')

        # ── a planting's card opens its crop, and the page goes back to the card ──
        pid = page.evaluate("id => LRFApp.state.plan.plantings.find(p => p.cropId === id && LRFApp.state.engine.envOf(LRFApp.state.engine.bedOf(p.bedId)) === 'heated').id", tomato)
        page.evaluate("id => { LRFApp.setView('map'); LRFApp.select({ type: 'planting', id }); }", pid)
        page.wait_for_selector('[data-hook="card-crop-data"]')
        page.click('[data-hook="card-crop-data"]')
        settle()
        here = page.evaluate("() => [LRFApp.state.view, LRFCropView.state.cur, (document.querySelector('#cdSheet .here') || { dataset: {} }).dataset.place]")
        check('a planting’s card opens its crop, at the place it grows in', here == ['assume', tomato, 'heated'], here)
        page.click('[data-hook="cd-back-card"]')
        settle()
        check('and the way back is the card, with the planting still picked', page.evaluate("() => [LRFApp.state.view, LRFApp.state.sel && LRFApp.state.sel.id]") == ['map', pid])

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
            page.wait_for_timeout(120)
            if page.query_selector('dialog[open] .btn.primary'):
                page.click('dialog[open] .btn.primary')
                page.wait_for_timeout(120)
        counted = page.evaluate("([id, t]) => { const r = LRFForecast.build(LRFApp.seenEngine()).rows.filter(r => r.cropId === id && r.thing === t); return { rows: r.length, worth: r.reduce((n, x) => n + x.worth, 0), counts: LRFApp.state.engine.thingsOf(id)[0].counts }; }", [tomato, tid])
        check('with its share, yield and price in, it has a row and revenue of its own in the Forecast', counted['counts'] and counted['rows'] > 0 and counted['worth'] > 0, counted)
        page.evaluate("id => { LRFApp.setView('map'); LRFApp.select({ type: 'planting', id }); }", pid)
        page.wait_for_timeout(300)
        page.evaluate("([pid, t]) => LRFApp.setGives(pid, t)", [pid, tid])
        gives = page.evaluate("id => { const e = LRFApp.state.engine, p = e.planting(id); return (e.soldOf(p, e.calc(p)) || []).filter(y => y.units > 0).map(y => y.thing || ''); }", pid)
        check('a planting grown for the product alone gives the product alone', gives == [tid], gives)
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        check('and every step of it is taken back', page.evaluate(STATE)['key'] == before['key'])

        # ── sold by another unit, picked another way ──
        tomato = page.evaluate(CROP, 'Tomato')
        open_crop('Tomato')
        page.click('[data-hook="cd-confirm"]')
        settle()
        page.select_option(f'[data-key="unit|{tomato}"]', 'pint')
        page.wait_for_timeout(120)
        if page.query_selector('dialog[open] .btn.primary'):
            page.click('dialog[open] .btn.primary')
            page.wait_for_timeout(120)
        check('another unit turns no figure into another, and asks for the price to be confirmed again', page.evaluate("id => LRFApp.state.engine.harvestFor(id).unit.value", tomato) == 'pint' and not page.evaluate(looked, tomato) and bool(page.query_selector('[data-hook="cd-confirm"]')))
        page.evaluate("() => { while (LRFApp.state.undo.length) LRFApp.undo({ quiet: true }); }")
        open_crop('Basil')   # picked for a set number of days, so the length it is read over is the length it is picked
        basil = page.evaluate(CROP, 'Basil')
        units = "id => LRFForecast.build(LRFApp.seenEngine()).rows.filter(r => r.cropId === id).reduce((n, r) => n + r.total, 0)"
        total = page.evaluate(units, basil)
        page.select_option(f'[data-key="picked|{basil}"]', 'weekly')
        page.wait_for_timeout(120)
        check('turned to a yield a week, a crop picked for a set number of days is forecast to give what it gave, and the answer says the sum',
              total > 0 and abs(page.evaluate(units, basil) / total - 1) < 0.02 and ' in all over ' in said() and ' a week' in said(), [total, page.evaluate(units, basil), said()])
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
                    page.click('#cdSheet .cd-vn')
                    settle()
            keys = page.evaluate("() => [...document.querySelectorAll('#cdSheet :is(input, select).cd-f')].map(el => el.dataset.key)")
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
                settle()
                dialog = page.query_selector('dialog[open] .btn.primary')
                if dialog:
                    dialog.click()
                    settle()
                page.wait_for_timeout(20)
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
        check('every figure and menu on the sheets saves, is answered on the page alone, and one Undo takes it back whole', not bad and tried > 100, (tried, bad[:8]))

        check('nothing on any page says Assumptions', not page.evaluate("() => /assumption/i.test(document.body.innerHTML)"))
        check('no script stopped', not errors, errors[:3])
        page.click('[data-view-btn="assume"]') if page.is_visible('[data-view-btn="assume"]') else page.evaluate("() => LRFApp.setView('assume')")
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
