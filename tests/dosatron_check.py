"""The Dosatrons' two screens (#416) in a real browser, on the made-up farm: setting one up on the farm's map, splitting a house
between two, the pH tank, marking tanks empty and refilled on a computer and on a phone.
usage: python3 -I dosatron_check.py <app-dir>
"""
import functools
import http.server
import json
import sys
import threading
from playwright.sync_api import sync_playwright


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors, details = [], [], [], []
HOUSE, OTHER, FIELD = 'g-house-b', 'g-house-a', 'g-north-field'


def check(name, ok, detail=None):
    (passed if ok else failed).append(name)
    if not ok:
        details.append([name, str(detail)[:1200]])
        print('   ', name, '::', str(detail)[:700], file=sys.stderr)


BOOK = "LRFApp.state.plan.lrfNext.waterFeed"
# two Dosatrons whose last fills lasted 10 and 21 days, filled 8 and 2 days ago
SEED = """([house, field]) => { const D = LRFDosatrons, W = LRFWaterFeed, plan = LRFApp.state.plan; let n = 0;
  let b = W.put(plan.lrfNext?.waterFeed || {}, 'products', W.product('cm', { name: '17-5-17', bag: 25, n: 17, p: 5, k: 17 }));
  b = D.save(b, 'd1', { name: 'House B', formula: 'tomato', tanks: { a: { gallons: 5 }, b: { gallons: 5 } } });
  b = D.save(b, 'd2', { name: 'Front fields', productId: 'cm', ppm: 50, tanks: { a: { gallons: 20 } } });
  b = D.feedPlace(D.feedPlace(b, 'garden', house, 'd1'), 'garden', field, 'd2');
  const ago = days => new Date(Date.now() - days * 864e5).toISOString(), mark = days => ({ id: () => 's' + (++n), at: ago(days), entered: ago(days), plan });
  for (const [id, first, last] of [['d1', 18, 8], ['d2', 23, 2]]) {
    b = D.refill(b, id, mark(first));
    for (const t of D.tanksOf(D.one(b, id))) b = D.empty(b, id, t.slot, { ...mark(last + 0.01), id: 's' + (++n) });
    b = D.refill(b, id, mark(last));
  }
  LRFApp.saveWaterFeed(b, 'Seed'); }"""

try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])

        def opened(width, height, seed=False, **more):
            page = browser.new_page(viewport={'width': width, 'height': height}, timezone_id='America/New_York', **more)
            page.on('pageerror', lambda err: errors.append(str(err)))
            page.set_default_timeout(8000)
            page.goto(f'http://127.0.0.1:{server.server_port}/')
            page.wait_for_function('window.LRFApp?.state.ready')
            if seed:
                page.evaluate(SEED, [HOUSE, FIELD])
            return page

        # ── the first Dosatron, set up on the map ──
        page = opened(1440, 900)
        hook = lambda name, more='': page.locator(f'#wfWrap [data-hook={name}]{more}')
        garden = lambda gid: hook('dv-garden', f'[data-garden={gid}]')
        named = lambda name: page.evaluate(f"name => Object.values({BOOK}.dosatrons).find(d => d.name === name) || null", name)
        press = lambda name: page.locator('#wfWrap').get_by_role('button', name=name, exact=True).first.click()
        page.evaluate("LRFApp.setView('water')")
        check('The Water page opens on the Dosatrons, and with none set up it offers the first', hook('dv-first').is_visible())
        hook('dv-first').click()
        hook('dv-name').fill('House B')
        garden(HOUSE).click()   # straight from the name: leaving the box saves it, and the press still counts
        first = named('House B')
        check('A name typed and a garden pressed at once are both kept', bool(first) and page.evaluate(f"{BOOK}.fedBy") == {f'garden:{HOUSE}': first['id']}, page.evaluate(BOOK))
        press('Two in line')
        hook('dv-formula').select_option('tomato')
        card = lambda: hook('dv-card').inner_text()
        check('A new Dosatron starts at 20 gallons; two in line with 4-18-38: 20 lb of each and 12 lb 8 oz of Epsom salt, 117 ppm nitrogen', all(x in card() for x in ('Full tank\n20 lb', 'Masterblend 4-18-38\n20 lb', 'Epsom salt\n12 lb 8 oz', '117 ppm')), card())
        press('1:100')
        check('At 1:100 the pounds halve, and the button pressed keeps the keyboard', 'Full tank\n10 lb' in card() and page.evaluate("document.activeElement.textContent") == '1:100', card())
        press('1:200')

        # ── a house on two ──
        hook('dv-add').click()
        hook('dv-name').fill('Plugs')
        page.keyboard.press('Enter')
        garden(HOUSE).click()
        asked = page.locator('.dv-said').inner_text()
        check('Pressing a garden another Dosatron feeds changes nothing and says whose it is', 'House B is on House B' in asked and page.evaluate(f"{BOOK}.fedBy") == {f'garden:{HOUSE}': first['id']}, asked)
        hook('dv-bed').nth(2).click()
        second = named('Plugs')
        fed = page.evaluate(f"""gid => LRFApp.state.plan.beds.filter(b => b.gardenId === gid).map(b => LRFDosatrons.sourceOf({BOOK}, b)?.dosatron?.name)""", HOUSE)
        check('One bed pressed moves to this Dosatron and the rest of the house stays', sorted(fed) == ['House B', 'House B', 'Plugs'] and garden(HOUSE).get_attribute('aria-pressed') == 'mixed' and 'House B, bed' in card(), [fed, card()])
        hook('dv-place-undo').click()
        check('Undo beside it puts the bed back', set(page.evaluate(f"Object.values({BOOK}.fedBy)")) == {first['id']})
        hook('dv-all').click()
        check('All of it moves with one press', page.evaluate(f"{BOOK}.fedBy") == {f'garden:{HOUSE}': second['id']}, page.evaluate(f"{BOOK}.fedBy"))
        garden(OTHER).click()
        check('Two gardens can share one Dosatron', all(x in card() for x in ('House A', 'House B')) and len(page.evaluate(f"Object.keys({BOOK}.fedBy)")) == 2)
        garden(OTHER).click()
        check('Pressing a garden again puts it on plain water, which is said', page.evaluate(f"{BOOK}.fedBy['garden:{OTHER}']") == '' and 'Plain water: House A.' in page.locator('.dv-farm').inner_text())

        page.evaluate(f"([gid, id]) => LRFApp.saveWaterFeed(LRFDosatrons.feedBeds({{ ...{BOOK}, fedBy: {{}} }}, LRFApp.state.plan, gid, [LRFApp.state.plan.beds.find(b => b.gardenId === gid).id], id), 'One bed')", [OTHER, second['id']])
        one = page.evaluate(f"Object.keys({BOOK}.fedBy)")
        garden(OTHER).click()
        check('Pressing a garden with one bed on this Dosatron and nothing said of the rest puts all of it on', len(one) == 1 and one[0].startswith('bed:') and page.evaluate(f"{BOOK}.fedBy") == {f'garden:{OTHER}': second['id']}, [one, page.evaluate(f"{BOOK}.fedBy")])
        page.evaluate(f"([gid, id]) => LRFApp.saveWaterFeed(LRFDosatrons.feedPlace({BOOK}, 'garden', gid, id), 'Back')", [HOUSE, second['id']])

        # ── the pH tank ──
        ph = hook('dv-ph')
        ph.get_by_role('button', name='Lowers the pH, with acid').click()
        nothing = ph.inner_text()
        ph.get_by_role('button', name='Well water').click()
        untested = ph.inner_text()
        hook('dv-alkalinity').fill('200')
        page.keyboard.press('Enter')
        check('The pH tank has no dose until its water is said and tested: 200 ppm then gives 55 fl oz at 1:500', 'fl oz' not in nothing + untested and 'which water' in nothing and 'tested' in untested and '55 fl oz' in ph.inner_text(), [nothing, untested, ph.inner_text()])
        hook('dv-alkalinity').fill('400')
        page.keyboard.press('Enter')
        strong = ph.inner_text()
        ph.get_by_role('button', name='Town water').click()
        check('Too much acid for a Dosatron is said, and town water keeps a test of its own', 'Too strong' in strong and 'fl oz' not in ph.inner_text() and page.evaluate(f"{BOOK}.waters") == {'well': {'alkalinity': 400}}, [strong, ph.inner_text()])
        hook('dv-name').fill('House B')
        page.keyboard.press('Enter')
        check('A name already used is refused and the card keeps the one it had', hook('dv-name').input_value() == 'Plugs' and bool(named('Plugs')))
        hook('dv-remove').click()
        check('A Dosatron taken away leaves its house unsaid, with Undo', not named('Plugs') and f'garden:{HOUSE}' not in page.evaluate(f"{BOOK}.fedBy") and page.locator('.dv-said button').count() == 1, page.evaluate(BOOK))
        press('House B')
        for width in (900, 1280, 1707, 3440):
            page.set_viewport_size({'width': width, 'height': 900})
            page.evaluate("LRFApp.setView('map'); LRFApp.setView('water')")
            page.wait_for_timeout(250)
            seen = page.evaluate("""() => { const map = document.querySelector('.dv-map').getBoundingClientRect(), tags = [...document.querySelectorAll('.dv-garden')];
              const shown = tags.filter(t => t.dataset.unnamed !== '1').map(t => t.lastElementChild.getBoundingClientRect());
              const over = shown.some((a, i) => shown.some((b, j) => j > i && a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1));
              return { gardens: tags.length, shown: shown.length, over, out: shown.some(r => r.left < map.left - 1 || r.right > map.right + 1 || r.top < map.top - 1 || r.bottom > map.bottom + 1), wide: document.documentElement.scrollWidth > innerWidth }; }""")
            check(f'At {width} wide the gardens’ names stand clear of one another inside the map', seen['gardens'] >= 14 and seen['shown'] >= seen['gardens'] - 1 and not (seen['over'] or seen['out'] or seen['wide']), seen)
        page.close()

        # ── every tank ──
        page = opened(1440, 900, True)
        page.evaluate("LRFApp.setView('water')")
        row = lambda key: page.locator(f'#wfWrap [data-hook=dv-tank][data-dosatron="{key}|feed"]')
        fills = lambda: page.evaluate(f"LRFWaterFeed.groups({BOOK}, 'refill').length")
        order = page.locator('#wfWrap .dv-tank strong').all_inner_texts()
        check('The tank nearest its usual end stands first, and each says its day', order == ['House B', 'Front fields'] and 'Day 8 of about 10' in row('d1').inner_text() and 'Day 2 of about 21' in row('d2').inner_text(), [order, row('d1').inner_text(), row('d2').inner_text()])
        was = fills()
        row('d1').locator('[data-hook=dv-empty]').click()
        asked = row('d1').locator('[data-hook=dv-which]').all_inner_texts()
        check('Empty on a pair asks which', asked == ['Calcium', 'The rest', 'Both'], asked)
        row('d1').locator('[data-hook=dv-which]').first.click()
        check('With the calcium gone the row says what the crop is missing', 'Calcium is empty' in row('d1').inner_text() and 'No calcium, and only 21% of the nitrogen' in row('d1').inner_text(), row('d1').inner_text())
        row('d1').locator('[data-hook=dv-undo]').click()
        check('Undo in the row takes the mark back', 'Day 8 of about 10' in row('d1').inner_text() and page.evaluate(f"LRFDosatrons.level({BOOK}, LRFDosatrons.tankOf({BOOK}, 'd1')).state") == 'full', row('d1').inner_text())
        row('d1').locator('[data-hook=dv-empty]').click()
        row('d1').locator('[data-hook=dv-which]').nth(2).click()
        row('d1').locator('[data-hook=dv-refilled]').click()
        full = page.evaluate(f"LRFDosatrons.tanksOf(LRFDosatrons.one({BOOK}, 'd1')).map(t => LRFWaterFeed.lastMix({BOOK}, t.id).chosen.remainder)")
        check('Both empty, then Refilled once: two tanks filled, nothing left in either, and the row stays where it was', fills() == was + 2 and full == [0, 0] and 'Full, ' in row('d1').inner_text() and page.locator('#wfWrap .dv-tank strong').first.inner_text() == 'House B', [full, row('d1').inner_text()])
        row('d2').locator('[data-hook=dv-refilled]').click()
        row('d2').get_by_role('button', name='¼ of a tank was left').click()
        topped = page.evaluate(f"(() => {{ const r = LRFWaterFeed.lastMix({BOOK}, 'd2').chosen; return [r.remainder, Object.values(r.items)[0].lb]; }})()")
        check('Refilled on a tank not marked empty asks what was left: ¼ of 20 gallons weighs in three quarters', topped[0] == 5 and abs(topped[1] - 7.36) < 0.02, topped)
        row('d2').locator('[data-hook=dv-open]').click()
        sheet = page.get_by_role('dialog')
        before = sheet.inner_text()
        sheet.get_by_role('button', name='½ of the tank').click()
        check('Its weights: 9 lb 13 oz for a full tank, half that with half left', '9 lb 13 oz' in before and '4 lb 15 oz' in sheet.inner_text() and 'null' not in before, before)
        sheet.get_by_role('button', name='Close').click()
        page.evaluate(f"LRFApp.saveWaterFeed(LRFDosatrons.save({BOOK}, 'd1', {{ ...LRFDosatrons.one({BOOK}, 'd1'), ratio: 100 }}), 'Scale')")
        row('d1').locator('[data-hook=dv-open]').click()
        check('After a scale is changed the sheet says to turn both at the refill, and what the tanks were mixed for', 'Turn both scales to 1:100 as you refill' in sheet.inner_text() and 'mixed for 1:200' in sheet.inner_text(), sheet.inner_text())
        check('and old stock is to be used up, not topped up with the new mix', 'Use it up or tip it out first' in sheet.inner_text() and sheet.get_by_role('button', name='½ of the tank').count() == 0 and sheet.get_by_role('button', name='Nothing left').count() == 2)
        page.keyboard.press('Escape')
        page.evaluate(f"LRFApp.saveWaterFeed(LRFDosatrons.save({BOOK}, 'd2', {{ ...LRFDosatrons.one({BOOK}, 'd2'), ppm: 100 }}), 'Stronger')")
        page.locator('#wfWrap').get_by_role('button', name='Fertility', exact=True).click()
        page.locator('[data-hook=wf-log-watering]').click()
        page.get_by_label('Garden watered').select_option(FIELD)
        check('A watering is written down at the 50 ppm that stands in the tank, not the 100 the set-up now mixes', 'Front fields · 1:200 · 50 ppm N' in sheet.inner_text(), sheet.inner_text())
        page.keyboard.press('Escape')
        page.locator('#wfWrap').get_by_role('button', name='Dosatrons', exact=True).click()
        row('d1').locator('[data-hook=dv-empty]').click()
        row('d1').locator('[data-hook=dv-which]').first.click()
        was = fills()
        row('d1').locator('[data-hook=dv-refilled]').click()
        check('Refilled both, with the old mix still in the second tank, asks before it is taken as new', fills() == was and 'It holds the old mix' in row('d1').inner_text() and row('d1').locator('[data-hook=dv-left]').all_inner_texts() == ['None'], row('d1').inner_text())
        page.locator('#wfWrap').get_by_role('button', name='Fertility', exact=True).click()
        page.locator('[data-hook=wf-log-watering]').click()
        page.get_by_label('Garden watered').select_option(HOUSE)
        offered = sheet.inner_text()
        page.get_by_text('Change feed for this watering', exact=True).click()
        page.get_by_label('Dosatron used').select_option('plain')
        page.get_by_label('Dosatron used').select_option('d1')
        chosen = sheet.inner_text()
        page.get_by_text('Time, status and controller details', exact=True).click()
        ago = lambda days: page.evaluate("days => new Date(Date.now() - days * 864e5 - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16)", days)
        page.get_by_label('Run started at').fill(ago(1))
        yesterday = sheet.inner_text()
        check('With the calcium out a watering now is 24 ppm, offered or chosen by hand; one that started yesterday is 117', '1:200 · 24 ppm N' in offered and '1:200 · 24 ppm N' in chosen and '1:200 · 116.8 ppm N' in yesterday, [offered[-400:], chosen[:500], yesterday[:500]])
        page.get_by_label('Ratio used').fill('1:400')
        page.get_by_label('Run started at').fill(ago(2))
        page.get_by_label('Run started at').fill(ago(3))
        check('A scale typed in stands while the time is put right, change after change', page.get_by_label('Ratio used').input_value() == '1:400' and '1:400 · 58.4 ppm N' in sheet.inner_text(), sheet.inner_text()[:500])
        page.keyboard.press('Escape')
        page.close()

        # ── a pair in the season's figures, in the plan's own year ──
        page = browser.new_page(viewport={'width': 1440, 'height': 900}, timezone_id='America/New_York')
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        page.clock.set_fixed_time(f"{page.evaluate('LRFApp.planYear()')}-07-19T14:00:00Z")
        page.evaluate(SEED, [HOUSE, FIELD])
        page.evaluate(f'''gid => {{ const D = LRFDosatrons, W = LRFWaterFeed, plan = LRFApp.state.plan, at = new Date().toISOString(); let b = {BOOK}; const d = D.one(b, 'd1');
          const run = W.run({{ id: 'z', gardenId: gid, name: 'Garden watering', beds: [] }}, {{ id: 'ran', at, elapsed: '', meter: 1800, planned: '', status: 'Completed', source: 'Grower observation' }});
          b = W.put(b, 'reports', {{ ...run, entered: at, feed: D.fed(b, d, 'whole', 200) }});
          b = D.saveWater(D.save(b, 'd1', {{ ...d, water: 'well', ph: {{ way: 'down', ratio: 500, gallons: 5 }} }}), 'well', 200);
          LRFApp.saveWaterFeed(D.refill(b, 'd1', {{ id: () => 'acid', at, entered: at, slots: ['ph'], plan }}), 'A season'); }}''', HOUSE)
        page.evaluate("LRFApp.setView('water')")
        page.locator('#wfWrap').get_by_role('button', name='Fertility', exact=True).click()
        page.get_by_label('Garden', exact=True).select_option(HOUSE)
        table, said = page.locator('.wf-garden .wf-nutrients').first.inner_text(), page.locator('[data-hook=wf-nitrogen]').first.inner_text()
        row_of = lambda name: next((line for line in table.split('\n') if line.startswith(name)), '')
        check('A pair filled twice and 1,800 gallons through it: the 1.95 lb mixed is counted once, and the acid is no feed', '1.95 lb' in row_of('Counted as fed') and '1.755 lb' in row_of('Logged waterings') and '4 tank mixes' in said, [table, said])
        page.close()

        # ── by touch, on a tablet ──
        page = opened(1180, 820, has_touch=True)
        page.evaluate("LRFApp.setView('water')")
        page.locator('[data-hook=dv-first]').tap()
        page.locator('[data-hook=dv-name]').tap()
        page.locator('[data-hook=dv-name]').fill('By touch')
        page.locator(f'[data-hook=dv-garden][data-garden={OTHER}]').tap()
        page.wait_for_timeout(700)
        touched = page.evaluate(BOOK)
        check('By touch too, a name typed and a garden pressed at once are both kept', [d['name'] for d in touched['dosatrons'].values()] == ['By touch'] and f'garden:{OTHER}' in (touched.get('fedBy') or {}), touched)
        page.close()

        # ── on a phone ──
        page = opened(390, 844, True)
        page.locator('[data-hook=wf-phone-tanks]').click()
        page.wait_for_timeout(200)
        small = page.evaluate("""() => { const at = [...document.querySelectorAll('#wfWrap .dv-tank button')].map(b => b.getBoundingClientRect());
          return { n: at.length, low: at.filter(r => r.height < 43.5).length, out: at.some(r => r.right > innerWidth), wide: document.documentElement.scrollWidth > innerWidth, setup: document.querySelectorAll('[data-hook=dv-page-setup]').length }; }""")
        check('The phone shows every tank, with room for a thumb, and no set-up', small == {'n': 6, 'low': 0, 'out': False, 'wide': False, 'setup': 0}, small)
        page.locator('#wfWrap [data-hook=dv-open]').first.click()
        page.wait_for_timeout(500)   # it has finished opening
        box = page.get_by_role('dialog').bounding_box()
        check('Its weights stand at the foot of the phone and reach no further than its edges', abs(box['y'] + box['height'] - 844) <= 1 and box['x'] >= 0 and box['x'] + box['width'] <= 390.5, box)
        page.keyboard.press('Escape')
        page.locator('[data-hook=wf-return-tasks]').click()
        check('Back to Tasks leads back, with the tank that is nearly due', page.evaluate("LRFApp.state.view") == 'sow' and page.locator('[data-hook=wf-tasks] [data-hook=dv-tank]').count() == 1)
        check('Nothing raised an error', not errors, errors)
        browser.close()
except Exception as ex:   # a press that finds nothing stops the walk: what was read before it is still said
    failed.append('(the check stopped before its end)')
    details.append(['stopped', str(ex)[:700]])
    print(str(ex)[:700], file=sys.stderr)
finally:
    server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed) + len(failed), 'failed': failed, 'details': details}, ensure_ascii=False))
sys.exit(1 if failed else 0)
