"""Exercise first setup, the phone refill card and the irrigation dashboard on the made-up farm."""
import base64
import functools
import http.server
import json
import re
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go, bar, water
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed = [], []
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1480, 'height': 900}, timezone_id='UTC')
        page.add_init_script(SIDE_PANEL)
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        def press(label):
            page.get_by_role('button', name=label, exact=True).first.click()
        def fill(label, value):
            page.get_by_label(label, exact=True).fill(value)
        def check(label, result, detail=None):
            (passed if result else failed).append(label)
            if not result and detail is not None:
                print('   ', label, '::', str(detail)[:600], file=sys.stderr)
        def check_current_words(tab):
            wording = page.locator('#waterView').evaluate('''pane => [
                pane.innerText, ...Array.from(pane.querySelectorAll('[aria-label], [title], [placeholder]'),
                    el => ['aria-label', 'title', 'placeholder'].map(key => el.getAttribute(key) || '').join(' '))
            ].join(' ').toLowerCase()''')
            check(tab + ' uses current planner wording', all(term not in wording for term in ('v7', 'old planner', 'rebuild preview')))
        def dosatron(name, garden_id, pounds, gallons=5, ratio=200, ec=None):
            # one Dosatron on the garden, of the one fertilizer saved so far, whose full tank takes so many pounds (its set-up page: dosatron_check.py)
            return page.evaluate('''([name, gid, pounds, gallons, ratio, ec]) => { const D = LRFDosatrons, W = LRFWaterFeed; let b = LRFApp.state.plan.lrfNext?.waterFeed || {};
                const p = Object.values(b.products)[0], id = 'd-' + name.toLowerCase().replace(/[^a-z]+/g, '-');
                b = D.save(b, id, { name, ratio, ec, tanks: { a: { gallons } }, productId: p.id, ppm: pounds / W.stockWeight(1, p.n, gallons, ratio) });
                LRFApp.saveWaterFeed(D.feedPlace(b, 'garden', gid, id), 'Set up ' + name); return id; }''', [name, garden_id, pounds, gallons, ratio, ec])
        def shown(selector):
            return page.locator(selector).is_visible()
        def water_parts():
            # the page's ways in, wherever they stand: its name in the bar, its lists on Tasks and on Supplies
            page.evaluate("LRFApp.setView('sow')")
            tasks = page.locator('[data-hook=wf-tasks]').count()
            page.evaluate("LRFApp.setView('trays'); LRFTraysView.setTab('supplies')")
            supplies = page.locator('#wfSuppliesHeading').count()
            return {'tab': page.evaluate("!document.querySelector('[data-view-btn=water]').hidden"), 'tasks': tasks, 'supplies': supplies}
        def switch(key, word):
            # the farm's switch (#342): the plan's menu, Features…, the part's row, On or Off, Done
            page.locator('#dataBtn').click()
            page.locator('#featuresBtn').click()
            page.locator(f'[data-hook=feature-row][data-feature={key}] [data-hook=feature-{word}]').click()
            page.locator('[data-hook=features-done]').click()
        # a plan that holds no switch (every plan made before #342): Water and feed is on, and its tab is there
        check('On a plan that holds no switch, Water and feed is on: its tab is there, and its row in Features says so',
              page.evaluate("!document.querySelector('[data-view-btn=water]').hidden && LRFApp.feature('water')") is True and bar(page)['pages'] == 10)
        switch('water', 'off')
        check('Switched off in Features, for the farm: no tab, nothing on Tasks or Supplies, and the plan says off',
              water_parts() == {'tab': False, 'tasks': 0, 'supplies': 0} and page.evaluate("LRFApp.state.plan.settings.features.water") is False)
        switch('water', 'on')
        check('Switched on again, it brings the page back', bar(page)['pages'] == 10 and page.evaluate("LRFApp.state.plan.settings.features.water") is True)
        go(page, 'water')
        check_current_words('This week')
        water(page, 'Fertility')
        check_current_words('Fertility')
        gardens = page.get_by_label('Garden', exact=True)
        check('First use asks for a garden without repeating an empty equipment row per garden',
              gardens.is_visible() and 'Choose a garden' in page.locator('#wfWrap').inner_text())
        gardens.select_option(index=1)
        press('Record field application')
        fill('Product name', 'Test feed')
        fill('Bag weight (lb)', '20')
        fill('N on label (%)', '10')
        press('Save product')
        year = page.evaluate('LRFApp.planYear()')
        page.clock.set_fixed_time(f'{year}-06-12T14:00:00Z')
        fill('Applied at', f'{year}-06-12T08:00')
        fill('Fresh product applied (lb)', '5')
        press('Record application')
        check('First product returns to the dry application and the garden shows the label-basis nutrients',
              '0.5 lb' in page.get_by_role('row', name='Field applied', exact=False).inner_text())
        garden_id = gardens.input_value()
        tank_id = dosatron('Test tank', garden_id, 4)
        check('The garden says which Dosatron feeds it', 'Test tank' in page.locator('#wfWrap .wf-garden').inner_text())
        page.evaluate('''id => LRFApp.saveWaterFeed(LRFDosatrons.empty(LRFApp.state.plan.lrfNext.waterFeed, id, 'a', { id: 'ran-out', at: new Date().toISOString(), entered: new Date().toISOString(), plan: LRFApp.state.plan }), 'Empty')''', tank_id)
        gardens.select_option('')
        page.set_viewport_size({'width': 390, 'height': 844})
        due = page.locator('[data-hook=wf-tasks] [data-hook=dv-tank]')
        due.wait_for()
        check('On the phone, Tasks shows the empty tank and nothing else, with what it costs', due.count() == 1 and all(t in due.inner_text() for t in ('Test tank', 'Empty', 'Plain water until you refill')), due.inner_text())
        due.locator('[data-hook=dv-refilled]').click()
        check('One tap records one refill of 4 lb, with Undo in its place',
              page.locator('[data-hook=wf-tasks] [data-hook=dv-undo]').count() == 1
              and page.evaluate("LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed,'refill').map(g => Object.values(g.chosen.items)[0].lb.toFixed(3)).join()") == '4.000')
        page.locator('[data-hook=wf-phone-tanks]').click()
        page.locator('[data-hook=wf-return-tasks]').click()
        check('Once that is done Tasks says there is no tank to refill', 'No tank to refill' in page.locator('[data-hook=wf-tasks]').inner_text(), page.locator('[data-hook=wf-tasks]').inner_text())
        page.set_viewport_size({'width': 1480, 'height': 900})
        go(page, 'water')
        water(page, 'Fertility')
        gardens.select_option(garden_id)
        check('Applied nutrients and mixed nutrients occupy separate rows',
              '0.4 lb' in page.get_by_role('row', name='Mixed into tanks', exact=False).inner_text()
              and '0.5 lb' in page.get_by_role('row', name='Field applied', exact=False).inner_text())
        floor = page.evaluate("(id) => { const s = LRFApp.state.plan.gardens.find(g => g.id === id).measuredSize; return s.widthFt * s.lengthFt; }", garden_id)
        fed = page.locator('[data-hook=wf-nitrogen]').first.inner_text()
        check('A ticked tank mix counts as fed with no watering logged: the nitrogen figure is the field application and the mix together, over the garden’s floor',
              'Nitrogen applied · 1 tank mix' in fed and ('%.1f lb/acre' % (0.9 * 43560 / floor)) in fed, fed)
        page.evaluate("""() => { const b = LRFApp.state.plan.lrfNext.waterFeed, first = Object.values(b.reports).find(r => r.kind === 'refill'), id = Object.keys(first.items)[0];
            const other = { ...first, id: 'second-phone', entered: new Date().toISOString(), items: { [id]: { ...first.items[id], lb: 9 } } };
            LRFApp.saveWaterFeed({ ...b, reports: { ...b.reports, [other.id]: other } }, 'A second report of the same refill'); }""")
        held = page.locator('[data-hook=wf-nitrogen]').first.inner_text()
        check('A mix whose two reports disagree is not counted until it is reviewed: the figure is the field application alone, and says one mix is under review',
              'Nitrogen applied · 1 tank mix · 1 under review' in held and ('%.1f lb/acre' % (0.5 * 43560 / floor)) in held, held)
        page.evaluate('LRFApp.undo()')
        check('With the second report taken back the mix is counted again',
              ('%.1f lb/acre' % (0.9 * 43560 / floor)) in page.locator('[data-hook=wf-nitrogen]').first.inner_text())
        press('Garden details')
        page.get_by_text('Season plan · '+str(year), exact=True).click()
        press('View full season')
        dialog=page.get_by_role('dialog')
        check('Full season gives the chart and budget room on desktop', dialog.bounding_box()['width'] >= 800
              and dialog.get_by_text('Nitrogen applied by week · '+str(year),exact=True).is_visible()
              and dialog.get_by_role('row',name='Field applied',exact=False).is_visible())
        dialog.get_by_text('Weekly amounts', exact=True).click()
        check('The season’s picture counts the mix with the field application, in the week each went on',
              'Week of Jun 7 · 0.9 lb N' in dialog.inner_text() and 'A tank mix counts as fed when it is recorded.' in dialog.inner_text(), dialog.inner_text()[-400:])
        press('Back to garden')
        check('Garden card brings the grower back to its four sections', all(word in dialog.inner_text()
              for word in ('This week', 'Season plan', 'Lab tests', 'Setup')))
        dialog.get_by_text('Setup · 0 zones', exact=True).click()
        size_was = page.evaluate("(id) => JSON.stringify(LRFApp.state.plan.gardens.find(g => g.id === id).measuredSize)", garden_id)
        press('Edit floor size')
        fill('Floor width (ft)', '')
        fill('Floor length (ft)', '')
        empty = page.get_by_role('status').last.inner_text()
        fill('Floor width (ft)', '30')
        fill('Floor length (ft)', '100')
        said = page.get_by_role('status').last.inner_text()
        key_before = page.evaluate('LRFApp.contentKey()')
        press('Save floor')
        size_now = page.evaluate("(id) => LRFApp.state.plan.gardens.find(g => g.id === id).measuredSize", garden_id)
        check('A garden’s floor is typed on its card: what it comes to is said before it is saved, and the rates are worked out over it',
              'rates use the bed tops' in empty and '3,000 sq ft floor' in said and size_now == {'v': 1, 'widthFt': 30, 'lengthFt': 100}
              and '30 × 100 ft' in dialog.inner_text() and ('%.1f of' % (0.9 * 43560 / 3000) in dialog.inner_text() or '%.1f lb/acre' % (0.9 * 43560 / 3000) in dialog.inner_text())
              and page.evaluate('LRFApp.contentKey()') != key_before, [empty, said, size_now, dialog.inner_text()[:300]])
        page.evaluate('LRFApp.undo()')
        check('Undo puts the floor back as it was',
              page.evaluate("(id) => JSON.stringify(LRFApp.state.plan.gardens.find(g => g.id === id).measuredSize)", garden_id) == size_was
              and page.evaluate('LRFApp.contentKey()') == key_before)
        press('Done')
        press('Fertilizers')
        check('Fertilizers shows each product’s analysis', '10%' in dialog.get_by_role('row',name='Test feed',exact=False).inner_text())
        press('Done')
        press('Lab tests')
        page.locator('[data-hook=wf-lab]').click()
        fill('Lab', 'Sample lab')
        fill('Report number', 'R-10')
        page.get_by_text('Paste readings from a spreadsheet', exact=True).click()
        fill('Readings from spreadsheet', 'Calcium\t12\tppm\tReported extract\nPotassium\t8\tppm\tReported extract')
        page.locator('[data-hook=wf-lab-paste-add]').click()
        def count_lab_tests():
            return page.evaluate("(LRFApp.state.plan.lrfNext.waterFeed.labTests || []).length")
        check('Pasted spreadsheet readings load into the form as printed and leave the plan untouched until saved',
              count_lab_tests() == 0
              and dialog.locator('[data-hook=wf-lab-reading-row]').count() == 2
              and dialog.locator('[data-hook=wf-lab-analyte]').nth(0).input_value() == 'Calcium'
              and dialog.locator('[data-hook=wf-lab-value]').nth(0).input_value() == '12'
              and dialog.locator('[data-hook=wf-lab-method]').nth(0).input_value() == 'Reported extract')
        dialog.locator('[data-hook=wf-lab-row-remove]').nth(1).click()
        check('Removing a reading row in the form drops it before saving',
              dialog.locator('[data-hook=wf-lab-reading-row]').count() == 1
              and dialog.locator('[data-hook=wf-lab-analyte]').nth(0).input_value() == 'Calcium')
        press('Save lab test')
        check('Only kept readings appear in the garden history', count_lab_tests() == 1
              and '12 ppm' in page.locator('[data-hook=wf-lab-history]').inner_text()
              and 'Potassium' not in page.locator('[data-hook=wf-lab-history]').inner_text())
        press('Now')
        water(page, 'Irrigation')
        check_current_words('Irrigation')
        press('Add zone')
        fill('Zone name', 'Test zone')
        press('Save equipment')
        press('Record run')
        page.get_by_text('Use actual minutes',exact=True).click()
        fill('Actual minutes', '8')
        page.get_by_text('Time, status and controller details',exact=True).click()
        fill('Planned minutes (optional)', '20')
        page.get_by_label('Run status', exact=True).select_option('Interrupted')
        page.get_by_role('dialog').get_by_role('button', name='Save watering', exact=True).click()
        dashboard = page.locator('#wfWrap').inner_text()
        check('The dashboard names the interruption and leaves unmeasured gallons unknown',
              'Interrupted · 8 of 20 min' in dashboard and 'gallons unknown' in dashboard)
        press('Record run')
        page.get_by_text('Time, status and controller details',exact=True).click()
        fill('Run started at', f'{year}-06-12T07:15')
        page.get_by_label('Run status', exact=True).select_option('Skipped')
        page.get_by_role('dialog').get_by_role('button', name='Save watering', exact=True).click()
        dashboard = page.locator('#wfWrap').inner_text()
        check('A skipped run can be recorded without typing zero, and adds no start or minutes',
              '1 started · 1 interrupted · 1 skipped · 8 min' in dashboard)
        page.get_by_text('Run list · 2',exact=True).click()
        page.locator('[data-hook=wf-open-run]').filter(has_text='Skipped · 0 min').click()
        check('The run list offers the same evidence as the short skipped timeline mark',
              page.locator('[data-hook=wf-open-run]').count() == 2 and page.get_by_role('dialog').get_by_text('Test zone',exact=True).is_visible())
        press('Done')
        press('Season')
        season = page.locator('#wfWrap').inner_text()
        check('The Season lens says the season’s water and runs, with no null placeholder where the chart is hidden',
              ('Season · ' + str(year)) in season and '1 started · 1 interrupted · 1 skipped · 8 min' in season
              and page.locator('#wfWrap .wf-chart').count() == 0 and 'null' not in season.lower(), season[:300])
        press('Add zone')
        fill('Zone name', 'Second line')
        fill('Rated flow (gal/min, optional)', '2')
        press('Save equipment')
        page.set_viewport_size({'width': 390, 'height': 844})
        page.locator('[data-hook=wf-phone-run]').click()
        page.get_by_label('Garden watered',exact=True).select_option(garden_id)
        picker = page.get_by_label('Irrigation zone', exact=True)
        check('The phone asks for a specific zone when more than one is configured', picker.input_value() == '')
        picker.select_option(label=next(name for name in picker.locator('option').all_text_contents() if 'Second line' in name))
        page.get_by_text('Use actual minutes',exact=True).click()
        fill('Actual minutes', '3')
        page.get_by_label('Use 2 gal/min to estimate unmetered water for this run').uncheck()
        page.get_by_role('dialog').get_by_role('button', name='Save watering', exact=True).click()
        check('A phone run preserves unknown volume when the configured rate did not apply',
              page.evaluate("""() => { const r = LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed,'run')
                .find(g => g.chosen.label === 'Second line'); return r.chosen.elapsed === 3 && LRFWaterFeed.water(r).gallons === null; }"""))
        water(page, 'Irrigation')
        check('Phone irrigation preserves its viewport and returns to field Tasks',
              page.get_by_role('button',name='Back to Tasks').is_visible()
              and page.evaluate('document.documentElement.scrollWidth===document.documentElement.clientWidth'))
        press('Back to Tasks')
        page.set_viewport_size({'width': 1480, 'height': 900})
        go(page, 'water')
        water(page, 'Fertility')
        press('Fertilizer supplies')
        press('Stock history')
        check('Prior work has a linked movement without inventing opening stock',
              'Shelf count needed' in page.get_by_role('dialog').inner_text()
              and 'Tank refill' in page.get_by_role('dialog').inner_text())
        page.clock.set_fixed_time(f'{year}-06-12T15:00:23Z')
        press('Count shelf')
        fill('Full bags','1')
        fill('Loose pounds','3')
        press('Save shelf count')
        check('A count establishes the physical shelf after previous work',
              '23 lb on hand' in page.get_by_role('dialog').inner_text())
        page.clock.set_fixed_time(f'{year}-06-13T09:10:31Z')
        press('Receive delivery')
        fill('Full bags','1')
        fill('Loose pounds','4')
        fill('Delivery or invoice line reference (optional)','Example line 2')
        press('Record delivery')
        check('A delivery adds the bag and loose pounds to the counted shelf',
              '47 lb on hand' in page.get_by_role('dialog').inner_text())
        press('Done')
        before_order=page.evaluate('LRFApp.contentKey()')
        press('Plan fertilizer order')
        page.get_by_label('fills to come',exact=False).fill('9')
        page.get_by_text('Remaining field applications',exact=True).click()
        fill('Test feed (field lb)','24')
        check('Fills to come and field demand share one 10-percent reserve and bag rounding',
              'Test feed · 1 bag × 20 lb' in page.get_by_role('dialog').inner_text()
              and '60 lb planned · 66 lb including spare' in page.get_by_role('dialog').inner_text())
        with page.expect_download() as dl:
            press('Download order list')
        with open(dl.value.path(), encoding='utf-8') as f:
            exported = f.read()
            check('The order list preserves its input quantities, pack size and shelf credit',
                  all(text in exported for text in ('Test tank · 9 × 5 gal · 4 lb Test feed each','Test feed · 24 lb',
                      '1 bag × 20 lb · 60 lb planned · 66 lb with spare · 47 lb on hand')))
        press('Done')
        check('Preparing the order leaves the plan untouched',before_order==page.evaluate('LRFApp.contentKey()'))
        page.evaluate('''id => LRFApp.saveWaterFeed(LRFDosatrons.empty(LRFApp.state.plan.lrfNext.waterFeed, id, 'a', { id: 'ran-out-2', at: new Date().toISOString(), entered: new Date().toISOString(), plan: LRFApp.state.plan }), 'Empty')''', tank_id)
        def ways_in():
            # a tower's panel (a soil bed's shows its season instead), and the work to do that Tasks counts
            page.evaluate("() => { const e = LRFApp.state.engine; LRFApp.setView('timeline'); LRFApp.select({ type: 'bed', id: LRFApp.state.plan.beds.find(b => e.isTower(b)).id }); }")
            button = page.get_by_role('button', name='Water and feed history…', exact=True).count()
            page.evaluate("LRFApp.select(null); LRFApp.setView('sow')")
            todo = page.locator('#swWrap [data-hook="wf-tasks"]').count()
            page.evaluate("LRFApp.setView('map')")
            return button, todo
        way_on, todo_on = ways_in()
        key_on = page.evaluate('LRFApp.contentKey()')
        book_on = page.evaluate("JSON.stringify(LRFApp.state.plan.lrfNext.waterFeed)")
        page.evaluate("LRFApp.setView('map')")
        switch('water', 'off')
        way_off, todo_off = ways_in()
        check('Switched off, a bed’s panel has no way in to the garden’s records, and the empty tank is not on Today',
              (way_on, way_off) == (1, 0) and todo_on - todo_off == 1, [way_on, way_off, todo_on, todo_off])
        check('Switched off, the page and its lists go, and every record stays in the plan',
              water_parts() == {'tab': False, 'tasks': 0, 'supplies': 0} and page.evaluate("JSON.stringify(LRFApp.state.plan.lrfNext.waterFeed)") == book_on
              and page.evaluate("Object.keys(LRFApp.state.plan.lrfNext.waterFeed.reports).length") >= 4)
        # drip lines are core (#342): a soil bed's tape lines stand on its panel and are changed there with Water and feed off
        lines = page.evaluate("""() => { LRFApp.setDate(new Date(LRFApp.planYear(), 5, 15)); const e = LRFApp.state.engine, W = LRFWaterFeed, d = LRFApp.state.date;
          const bed = LRFApp.state.plan.beds.find(b => e.isSoilBed(b) && !e.isPool(b) && W.bedLinesOn(e, b, d).plantings.length);
          LRFApp.setView('timeline'); LRFApp.select({ type: 'bed', id: bed.id }); const p = W.bedLinesOn(e, bed, d).plantings[0];
          return { id: p.id, was: W.linesOf(e, p, d).lines }; }""")
        box = page.locator('[data-hook=card-lines]')
        shown_off = box.count()
        pick = 3 if lines['was'] != 3 else 2
        if shown_off: box.first.locator(f'button[data-lines="{pick}"]').click()
        now = page.evaluate("id => LRFApp.state.plan.plantings.find(p => p.id === id).tapeLines", lines['id'])
        check('Switched off, a bed’s tape lines still stand on its panel, and a press there sets them', shown_off >= 1 and now == pick, [shown_off, lines, now])
        page.evaluate("LRFApp.undo(); LRFApp.select(null)")
        switch('water', 'on')
        check('Switched on again, the page, its button and its lists are back, with every record as it was',
              page.evaluate("JSON.stringify(LRFApp.state.plan.lrfNext.waterFeed)") == book_on and water_parts() == {'tab': True, 'tasks': 1, 'supplies': 1})
        # a friend's farm in the sync service (#279, #329): Water and feed is off whatever the plan says, and Features offers only Towers and Crates and containers
        friend = browser.new_page(viewport={'width': 1480, 'height': 900}, timezone_id='UTC')
        friend.add_init_script("localStorage.setItem('lrf-next:sync', JSON.stringify({ url: 'http://127.0.0.1:9/f/meadow', token: 'a made-up token', label: 'A device' }))")
        friend.route('http://127.0.0.1:9/**', lambda r: r.abort())
        friend.goto(f'http://127.0.0.1:{server.server_port}/')
        friend.wait_for_function('window.LRFApp?.state.ready')
        friend.wait_for_timeout(500)
        seen = friend.evaluate("({ friend: LRFApp.friendsFarm(), on: LRFApp.feature('water'), climate: LRFApp.feature('climate'), tab: !document.querySelector('[data-view-btn=water]').hidden, menu: !document.getElementById('featuresBtn').hidden })")
        check('Signed in to a friend’s farm, Water and feed and Climate are off and Features offers only the parts a friend may switch', seen == {'friend': True, 'on': False, 'climate': False, 'tab': False, 'menu': True}, seen)
        friend.close()
        check('The workflow raised no page errors', not errors)
        # A grower with no Water records can complete setup, then water without creating a zone.
        page=browser.new_page(viewport={'width':1280,'height':840},timezone_id='UTC')
        page.add_init_script(SIDE_PANEL)
        page.on('pageerror',lambda err: errors.append(str(err)))
        # The app folder asks the network for its typefaces. Whether they came decided what this measured: in a stand-in typeface the
        # row is wider or narrower by tens of pixels, and a fault was caught on one machine and missed on another. They are given
        # here from the repository's own files, the ones the built site serves, and a line below says that they were used.
        faces = Path(__file__).resolve().parent.parent
        sheet = (faces / 'css/fonts.css').read_text().replace('url(../fonts/', 'url(https://fonts.gstatic.com/own/')
        page.route('https://fonts.googleapis.com/**', lambda route: route.fulfill(status=200, content_type='text/css', body=sheet))
        page.route('https://fonts.gstatic.com/own/*', lambda route: route.fulfill(status=200, content_type='font/woff2',
                   headers={'access-control-allow-origin': '*'}, body=(faces / 'fonts' / route.request.url.rsplit('/', 1)[1]).read_bytes()))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        page.clock.set_fixed_time(f'{year}-06-12T14:00:00Z')
        page.evaluate("LRFApp.setView('timeline')")   # the word with the most pages beside it: the Map has them in its own head
        def bar_fits(width):
            page.set_viewport_size({'width': width, 'height': 840})
            # the words are measured in their own typeface: before it has loaded, a narrower one stands in and the bar fits whatever the style sheet says
            page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load().catch(() => null))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }")
            return bar(page)
        # the bar at its fullest: Loose ends counted, the word with the most pages open
        page.wait_for_function("!document.getElementById('settleBadge').hidden && /^Saved/.test(document.getElementById('saveState').textContent.trim())")
        fits = {width: bar_fits(width) for width in (1280, 1366, 1401, 1440, 1441, 1536, 1541, 1600, 1681, 1707, 1740, 1761)}
        page.set_viewport_size({'width': 1280, 'height': 840})
        own = page.evaluate("""() => { const key = document.querySelector('[data-hook=word]'), name = document.querySelector('.np-farm-name');
            return { faces: [...document.fonts].map(f => f.family.replace(/"/g, '') + ' ' + f.status).sort(),
                     tab: document.fonts.check(getComputedStyle(key).font) && /^"?Instrument Sans/.test(getComputedStyle(key).fontFamily),
                     brand: /^"?Instrument Sans/.test(getComputedStyle(name).fontFamily) }; }""")
        # one typeface on screen (DESIGN.md, the look of Dec 11): the other two are declared for the printed sheets and load only there
        check('The header is measured in the planner’s own typeface, not in whatever stands in for it',
              own['tab'] and own['brand'] and 'Instrument Sans loaded' in own['faces'], own)
        check('With Water on the bar’s ten pages fit from a small laptop up: every word and the open one’s pages in sight, nothing covered', all(f['whole'] and f['pages'] == 10 for f in fits.values()), fits)
        check('Things leave the bar only where the room asks: none on a wide window, the year first on a small laptop', fits[1761]['gone'] == [] and fits[1280]['gone'][:1] == ['year'] and 'name' not in fits[1280]['gone'], {w: f['gone'] for w, f in fits.items()})
        go(page, 'water')
        selected = page.evaluate('''() => { const W = LRFWaterFeed; LRFApp.saveWaterFeed(W.put({}, 'products', W.product('sample', { name: 'Sample soluble fertilizer', bag: 25, n: 10 })), 'Product saved');
            return LRFApp.state.plan.gardens.filter(g => g.active !== false && LRFApp.state.plan.beds.some(b => b.gardenId === g.id))[0].id; }''')
        first_id = dosatron('Dosatron', selected, 1, 5, 100)
        water(page, 'Fertility')
        page.get_by_label('Garden',exact=True).select_option(selected)
        press('Record watering')
        fill('Metered gallons','200')
        check('The Dosatron that feeds the garden, its scale and ppm are visible without opening a second control',
              'Dosatron · 1:100' in page.get_by_role('dialog').inner_text()
              and not page.get_by_label('Dosatron used').is_visible() and '0.04 lb N estimated' in page.get_by_role('dialog').inner_text())
        page.get_by_text('Change feed for this watering',exact=True).click()
        page.get_by_label('Dosatron used').select_option(index=2)
        page.get_by_label('When was the Dosatron on?').select_option('part')
        fill('Gallons with fertilizer','250')
        press('Save watering')
        check('Too many fertilized gallons are explained before anything is saved',
              'exceed' in page.get_by_role('alert').inner_text() and page.evaluate("!LRFApp.state.plan.lrfNext.waterFeed.reports"))
        fill('Gallons with fertilizer','100')
        check('The grower sees the partial-run nutrient estimate before saving',
              '0.02 lb N estimated' in page.get_by_role('dialog').inner_text() and page.get_by_role('dialog').get_by_role('alert').count()==0)
        press('Save watering')
        check('A gallons-only watering preserves its unknown duration and needs no zone setup',
              '200 gal metered' in page.locator('#wfWrap').inner_text() and 'Duration unknown' in page.locator('#wfWrap').inner_text()
              and page.evaluate("Object.keys(LRFApp.state.plan.lrfNext.waterFeed.zones || {}).length===0"))
        water(page, 'Fertility')
        check('Season records the watering estimate separately from dry product and tank mixing',
              '0.02 lb' in page.get_by_role('row',name='Logged waterings (estimate)').inner_text()
              and page.get_by_role('row',name='Field applied').count()==0 and page.get_by_role('row',name='Mixed into tanks').count()==0)
        fed = page.locator('[data-hook=wf-nitrogen]').first.inner_text()
        floor = page.evaluate("(id) => { const s = LRFApp.state.plan.gardens.find(g => g.id === id).measuredSize; return s.widthFt * s.lengthFt; }", selected)
        check('With no tank mix recorded, the logged watering stands as the feed and is marked an estimate',
              'Nitrogen applied · 1 logged watering (estimate)' in fed and ('%.1f lb/acre' % (0.02 * 43560 / floor)) in fed, fed)
        page.set_viewport_size({'width':390,'height':844})
        page.locator('[data-hook=wf-phone-week]').wait_for()
        page.locator('[data-hook=wf-phone-run]').click()
        page.get_by_label('Garden watered').select_option(selected)
        fill('Metered gallons','40')
        page.get_by_text('Change feed for this watering',exact=True).click()
        page.get_by_label('Dosatron used').select_option('plain')
        check('Phone watering fits the viewport and labels a water-only run',
              'Water only' in page.get_by_role('dialog').get_by_role('status').inner_text()
              and page.evaluate('document.documentElement.scrollWidth===document.documentElement.clientWidth'))
        press('Cancel')
        check('Cancelling on the phone leaves the garden with one physical run',
              page.evaluate("LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed,'run').length===1") and not errors)
        page.clock.set_fixed_time(f'{year}-06-12T15:00:00Z')
        press('Record watering')
        check('The phone remembers the last watered garden and opens with gallons focused',
              page.get_by_label('Garden watered').input_value()==selected
              and page.get_by_label('Metered gallons').evaluate('el=>el===document.activeElement'))
        fill('Metered gallons','100')
        press('Save watering')
        check('A gallons-only save records whole-run dosing and leaves stock debits to physical work',
              page.evaluate("""() => {const b=LRFApp.state.plan.lrfNext.waterFeed;const gs=LRFWaterFeed.groups(b,'run');
              return gs.length===2 && gs.some(g=>g.chosen.feed.mode==='whole' && LRFWaterFeed.feedDelivery(g).stockGallons===1)
                && LRFWaterFeed.stock(b,Object.keys(b.products)[0]).used===0;}"""))
        press('Record watering')
        fill('Metered gallons','20')
        press('Save watering')
        check('A different amount in the same minute opens the time before another report can change totals',
              page.get_by_label('Run started at').is_visible() and page.get_by_label('Add another report to this same watering').is_visible()
              and page.evaluate("LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed,'run').length===2"))
        press('Cancel')
        page.set_viewport_size({'width':1280,'height':840})
        go(page, 'water')
        water(page, 'Fertility')
        page.get_by_label('Garden',exact=True).select_option(selected)
        page.get_by_text('Logged waterings by week and season',exact=True).click()
        check('Weekly and seasonal injector totals name their area basis and distinguish missing label nutrients',
              page.get_by_text('Estimated lb/acre over',exact=False).is_visible()
              and 'Unknown' in page.get_by_role('row',name='Week of',exact=False).inner_text())
        page.evaluate('''id => { const b = LRFApp.state.plan.lrfNext.waterFeed; LRFApp.saveWaterFeed(LRFDosatrons.feedPlace(b, 'garden', id, ''), 'Plain water'); }''', selected)
        press('Record watering')
        check('A garden moved to plain water is offered water only, and the doses already saved stand',
              'Water only' in page.get_by_role('dialog').inner_text()
              and page.evaluate("LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed,'run').every(g=>g.chosen.feed)"))
        press('Cancel')
        page.evaluate('LRFApp.undo()')
        press('Record watering')
        page.get_by_text('Time, status and controller details',exact=True).click()
        fill('Run started at',f'{year}-06-11T15:00')
        check('Backdating asks what ran and keeps a previous day out of the automatic feed',
              page.get_by_label('Dosatron used').input_value()=='' and 'choose what ran' in page.get_by_role('dialog').inner_text())
        press('Cancel')
        second = page.evaluate('''first => LRFApp.state.plan.gardens.filter(g => g.active !== false && g.id !== first && LRFApp.state.plan.beds.some(b => b.gardenId === g.id))[0].id''', selected)
        dosatron('Second', second, page.evaluate("LRFWaterFeed.stockWeight(100, 10, 5, 200)"), 5, 200, 2.7)
        page.reload()
        page.wait_for_function('window.LRFApp?.state.ready')
        go(page, 'water')
        water(page, 'Fertility')
        press('Record watering')
        page.get_by_label('Garden watered').select_option(second)
        check('Reload keeps the second garden’s 100 ppm mix at 1:200 and its own Dosatron',
              'Second · 1:200 · 100 ppm N' in page.get_by_role('dialog').inner_text())
        fill('Metered gallons','20')
        page.get_by_text('Change feed for this watering',exact=True).click()
        fill('Ratio used','1:400')
        press('Save watering')
        page.get_by_text('Run list · 1',exact=True).click()
        page.get_by_role('button',name='Completed · Duration unknown',exact=False).last.click()
        check('A one-off dial change shows its actual ppm and ratio in irrigation history',
              '1:400 · 50 ppm N' in page.get_by_role('dialog').inner_text() and 'at 1:200 at 1:400' not in page.get_by_role('dialog').inner_text())
        press('Done')
        press('Record watering')
        page.get_by_label('Garden watered').select_option(selected)
        check('Changing gardens restores the selected garden’s own dial',
              '1:100' in page.get_by_role('dialog').inner_text() and '1:200' not in page.get_by_role('dialog').inner_text() and not errors)
        press('Cancel')
        water(page, 'Fertility')
        target_info = page.evaluate("""() => {
            const p = LRFApp.state.plan, bedGarden = new Map(p.beds.map(b => [b.id, b.gardenId]));
            const byG = new Map();
            for (const x of p.plantings) {
                const gid = bedGarden.get(x.bedId);
                if (!gid) continue;
                if (!byG.has(gid)) byG.set(gid, []);
                byG.get(gid).push(x.id);
            }
            const g = p.gardens.find(item => (byG.get(item.id) || []).length >= 3);
            return g ? { gid: g.id, pids: byG.get(g.id).slice(0, 3) } : null;
        }""")
        p1, p2, p3 = target_info['pids']
        page.get_by_label('Garden', exact=True).select_option(target_info['gid'])
        bed_of = page.evaluate("id => LRFApp.state.plan.plantings.find(p => p.id === id).bedId", p1)
        feed_of = lambda pid: page.locator(f'[data-hook=wf-fertility-row][data-planting-id="{pid}"] td').first.inner_text()
        def put_bed(to):
            page.evaluate('''([gid, bed, to]) => LRFApp.saveWaterFeed(LRFDosatrons.feedBeds(LRFApp.state.plan.lrfNext.waterFeed, LRFApp.state.plan, gid, [bed], to), 'Feed')''', [target_info['gid'], bed_of, to])
        put_bed('d-second')
        fed_bed = feed_of(p1)
        put_bed('')
        check('A planting’s row says the Dosatron its bed is on and its measured feed, or plain water', 'Second · 2.7 mS/cm' in fed_bed and 'Plain water' in feed_of(p1), [fed_bed, feed_of(p1)])
        page.evaluate('LRFApp.undo(); LRFApp.undo()')
        page.clock.set_fixed_time(f'{year}-07-20T14:00:00Z')
        press('Lab tests')
        def set_readings(rows_spec):
            dlg = page.get_by_role('dialog')
            while dlg.locator('[data-hook=wf-lab-reading-row]').count() < len(rows_spec):
                dlg.locator('[data-hook=wf-lab-add-row]').click()
            for idx, (an, val, unit, method) in enumerate(rows_spec):
                row = dlg.locator('[data-hook=wf-lab-reading-row]').nth(idx)
                row.locator('[data-hook=wf-lab-analyte]').fill(an)
                row.locator('[data-hook=wf-lab-value]').fill(val)
                row.locator('[data-hook=wf-lab-unit]').fill(unit)
                row.locator('[data-hook=wf-lab-method]').fill(method)
        houses = page.evaluate("""() => {
            const gs = LRFApp.state.plan.gardens || [];
            const ha = gs.find(g => g.name === 'House A') || gs[0];
            const hb = gs.find(g => g.name === 'House B') || gs[1];
            return { a: ha.id, aName: ha.name, b: hb.id, bName: hb.name };
        }""")
        page.get_by_label('Garden', exact=True).select_option(houses['a'])
        page.locator('[data-hook=wf-lab-report-add]').click()
        fill('Sample name', 'Tunnel A spring')
        fill('Report number', 'L-101')
        fill('Sample date', f'{year}-03-10')
        page.locator('[data-hook=wf-lab-baseline]').check()
        set_readings([('Soluble salts', '1.1', 'mmhos/cm', 'SME'), ('Nitrate-N', '8', 'ppm', 'SME'), ('pH', '6.4', '', '1:1')])
        press('Save lab test')
        mar_status = page.locator('[data-hook=wf-lab-report-status]').first.inner_text()
        check('March lab result of 1.1 mmhos/cm reads Baseline, not Below target',
              mar_status == 'Baseline' and '1.1' in page.locator('[data-hook=wf-lab-baseline-line]').inner_text(), mar_status)
        page.get_by_label('Garden', exact=True).select_option('')
        page.locator('[data-hook=wf-lab-report-add]').click()
        fill('Sample name', 'Tunnel A spring')
        matched_garden = page.locator('[data-hook=wf-lab-garden]').input_value()
        matched_note = page.locator('[data-hook=wf-lab-matched-area]').inner_text()
        fill('Report number', 'L-204')
        fill('Sample date', f'{year}-07-10')
        set_readings([('Soluble salts', '2.6', 'mmhos/cm', 'SME'), ('Nitrate-N', '140', 'ppm', 'SME')])
        press('Save lab test')
        page.get_by_label('Garden', exact=True).select_option(houses['a'])
        statuses_a = page.locator('[data-hook=wf-lab-report-status]').all_inner_texts()
        check('Second report with the same sample name lands on House A automatically and July 2.6 reads In range',
              matched_garden == houses['a'] and houses['aName'] in matched_note and 'In range' in statuses_a and 'Baseline' in statuses_a,
              {'matched': matched_garden, 'statuses': statuses_a})
        page.get_by_label('Garden', exact=True).select_option(houses['b'])
        page.locator('[data-hook=wf-lab-report-add]').click()
        fill('Sample name', 'House B soil')
        fill('Sample date', f'{year - 1}-03-10')
        page.locator('[data-hook=wf-lab-baseline]').check()
        set_readings([('Soluble salts', '2.6', 'mmhos/cm', 'SME')])
        press('Save lab test')
        status_b = page.locator('[data-hook=wf-lab-report-status]').first.inner_text()
        check('A lab result older than twelve months reads Check due', status_b == 'Check due', status_b)
        page.evaluate('LRFApp.undo()')
        check('Undo removes the last added lab report cleanly',
              page.locator('[data-hook=wf-lab-report-row]').count() == 0 and not errors)
        # An imported unreadable date renders safely as Check date across Now and Lab tests
        page.evaluate("""([gid, y]) => {
            const b = LRFApp.state.plan.lrfNext?.waterFeed || {};
            const list = [...(b.labReports || []), { id: 'bad-d-ui', gardenId: gid, bedIds: [], sampleName: 'Imported Bad Date', labNumber: '', date: y + '-02-30', solubleSalts: 1.5, nitrate: null, ammonium: null, ph: null, organicMatter: null }];
            LRFApp.saveWaterFeed({ ...b, labReports: list }, 'Imported bad date test');
        }""", [houses['b'], year])
        bad_status = page.locator('[data-hook=wf-lab-report-row][data-report-id=bad-d-ui] [data-hook=wf-lab-report-status]').inner_text()
        press('Now')
        now_bad_text = page.locator(f'[data-hook=wf-house-baseline][data-garden-id="{houses["b"]}"]').inner_text()
        press('Lab tests')
        check('Imported lab report with unreadable date renders Check date across Now and Lab tests without crashing',
              bad_status == 'Check date' and 'Check date' in now_bad_text and not errors,
              {'soil': bad_status, 'now': now_bad_text, 'errors': errors})
        page.evaluate('LRFApp.undo()')
        # Editing a bed-scoped test preserves inactive beds even when only other fields change
        beds_a = page.evaluate("""gid => (LRFApp.state.plan.beds || []).filter(b => b.gardenId === gid && b.active !== false).slice(0, 2).map(b => b.id)""", houses['a'])
        page.get_by_label('Garden', exact=True).select_option(houses['a'])
        page.locator('[data-hook=wf-lab-report-add]').click()
        fill('Sample name', 'Tunnel A two-bed')
        fill('Sample date', f'{year}-07-12')
        set_readings([('Soluble salts', '2.4', 'mmhos/cm', 'SME')])
        page.get_by_role('dialog').locator('details.wf-section summary').first.click()
        for bid in beds_a:
            page.locator(f'[data-hook=wf-lab-bed][data-bed-id="{bid}"]').check()
        press('Save lab test')
        page.evaluate("""([gid, b2]) => {
            const bed = (LRFApp.state.plan.beds || []).find(b => b.gardenId === gid && b.id === b2);
            if (bed) bed.active = false;
        }""", [houses['a'], beds_a[1]])
        page.get_by_role('button', name='Edit Tunnel A two-bed', exact=True).first.click()
        fill('Note (optional)', 'Checked after first edit')
        press('Save lab test')
        after_one_inactive = page.evaluate("""() => (LRFApp.state.plan.lrfNext.waterFeed.labTests || []).find(r => r.sampleName === 'Tunnel A two-bed')?.bedIds || []""")
        page.evaluate("""([gid, b1]) => {
            const bed = (LRFApp.state.plan.beds || []).find(b => b.gardenId === gid && b.id === b1);
            if (bed) bed.active = false;
        }""", [houses['a'], beds_a[0]])
        page.get_by_role('button', name='Edit Tunnel A two-bed', exact=True).first.click()
        fill('Note (optional)', 'Checked after second edit')
        press('Save lab test')
        after_all_inactive = page.evaluate("""() => (LRFApp.state.plan.lrfNext.waterFeed.labTests || []).find(r => r.sampleName === 'Tunnel A two-bed')?.bedIds || []""")
        page.evaluate("""([gid, bids]) => {
            for (const bid of bids) {
                const bed = (LRFApp.state.plan.beds || []).find(b => b.gardenId === gid && b.id === bid);
                if (bed) bed.active = true;
            }
        }""", [houses['a'], beds_a])
        check('Editing a bed-scoped lab report preserves untouched inactive beds instead of dropping them or turning into whole house',
              after_one_inactive == beds_a and after_all_inactive == beds_a and not errors,
              {'expected': beds_a, 'oneInactive': after_one_inactive, 'allInactive': after_all_inactive, 'errors': errors})
        # Clearing House or area on a remembered/edited sample refuses to save instead of resetting bedIds to Whole house
        page.get_by_role('button', name='Edit Tunnel A two-bed', exact=True).first.click()
        page.locator('[data-hook=wf-lab-garden]').select_option('')
        press('Save lab test')
        area_err = page.get_by_role('dialog').get_by_role('alert').inner_text()
        after_clear = page.evaluate("""() => {
            const wf = LRFApp.state.plan.lrfNext.waterFeed;
            return {
                reportBeds: (wf.labTests || []).find(r => r.sampleName === 'Tunnel A two-bed')?.bedIds || [],
                sampleBeds: wf.labSamples?.['tunnel a two-bed']?.bedIds || [],
            };
        }""")
        press('Cancel')
        check('Clearing House or area refuses to save and keeps sampled beds and remembered area intact',
              'house or growing area' in area_err.lower() and after_clear['reportBeds'] == beds_a and after_clear['sampleBeds'] == beds_a and not errors,
              {'err': area_err, 'after': after_clear, 'expected': beds_a, 'errors': errors})
        # #314: Fertility view targets, hand checks, faint-until-3-matched probe line, Undo, and target edits re-judging crops
        press('Now')
        page.get_by_label('Garden', exact=True).select_option('')
        page.wait_for_selector('[data-hook=wf-planting-fertility]')
        fert_ids = page.evaluate("""() => {
            const pl = LRFApp.state.plan.plantings || [];
            const crops = Object.fromEntries((LRFApp.state.plan.crops || []).map(c => [c.id, c.name]));
            const pep = pl.find(p => p.cropId === 'pepper' && p.bedId === 'house-b-2') || pl.find(p => p.cropId === 'pepper');
            const cuc = pl.find(p => p.cropId === 'cucumber' && p.bedId === 'house-b-1') || pl.find(p => p.cropId === 'cucumber');
            const cucSnack = pl.find(p => /cucumber \\(snack\\)/i.test(crops[p.cropId] || ''));
            const basil = pl.find(p => p.cropId === 'basil' && p.bedId === 'house-b-3') || pl.find(p => p.cropId === 'basil');
            return { pep: pep?.id || '', cuc: cuc?.id || '', cucSnack: cucSnack?.id || '', cucSnackBed: cucSnack?.bedId || '', basil: basil?.id || '' };
        }""")
        status_of = lambda pid: page.locator(f'[data-hook=wf-planting-status][data-planting-id="{pid}"]').inner_text()
        basil_init = status_of(fert_ids['basil'])
        check('Crop with no fertility target reads No target', basil_init == 'No target', basil_init)
        page.locator(f'[data-hook=wf-add-check][data-planting-id="{fert_ids["pep"]}"]').click()
        fill('Date', f'{year}-05-10')
        fill('Root zone EC (mS/cm)', '3.7')
        press('Save check')
        pep_status = status_of(fert_ids['pep'])
        pep_dots = page.locator(f'[data-hook=wf-check-dot][data-planting-id="{fert_ids["pep"]}"]').count()
        check('Pepper row with drain check 3.7 reads In range',
              pep_status == 'In range' and pep_dots == 1 and not errors,
              {'status': pep_status, 'dots': pep_dots, 'errors': errors})
        page.evaluate('LRFApp.undo()')
        pep_undone = status_of(fert_ids['pep'])
        check('Adding a check and pressing Undo restores the planting status',
              pep_undone == 'Check due' and not errors, pep_undone)
        page.locator(f'[data-hook=wf-add-check][data-planting-id="{fert_ids["cuc"]}"]').click()
        fill('Date', f'{year}-05-10')
        fill('Root zone EC (mS/cm)', '3.3')
        press('Save check')
        cuc_status = status_of(fert_ids['cuc'])
        check('Cucumber row with drain check 3.3 reads Above target',
              cuc_status == 'Above target' and not errors, cuc_status)
        # Stage probe readings on Cucumber (Snack) with 2 matched pour-through checks (no drain check) -> faint line & no probe verdict
        page.evaluate("""([y, pid, bid]) => {
            let b = LRFApp.state.plan.lrfNext?.waterFeed || {};
            const placed = LRFEquipment.placeProbe(b, { gateway: 'Probe GW', channel: 'soil_moisture_ec_ch5', gardenId: 'g-tunnel', bedId: bid, startAt: y + '-04-01T00:00:00Z' }, { plan: LRFApp.state.plan, book: b, uid: () => 'pl-snack-ec' });
            b = placed.book;
            const soil = { ...(b.soil || {}),
                s1: { id: 's-ec-1', gardenId: 'g-tunnel', gateway: 'Probe GW', channel: 'soil_moisture_ec_ch5', kind: 'ec', value: 4.5, unit: 'mS/cm', at: y + '-05-01T15:00:00Z' },
                s2: { id: 's-ec-2', gardenId: 'g-tunnel', gateway: 'Probe GW', channel: 'soil_moisture_ec_ch5', kind: 'ec', value: 4.6, unit: 'mS/cm', at: y + '-05-05T15:00:00Z' },
                s3: { id: 's-ec-3', gardenId: 'g-tunnel', gateway: 'Probe GW', channel: 'soil_moisture_ec_ch5', kind: 'ec', value: 4.7, unit: 'mS/cm', at: y + '-05-08T15:00:00Z' },
            };
            b = { ...b, soil };
            b = LRFWaterFeed.saveFertilityCheck(b, { id: 'mc-1', plantingId: pid, date: y + '-05-01', method: 'pour', ec: 2.3 }, LRFApp.state.plan);
            b = LRFWaterFeed.saveFertilityCheck(b, { id: 'mc-2', plantingId: pid, date: y + '-05-05', method: 'pour', ec: 2.4 }, LRFApp.state.plan);
            LRFApp.saveWaterFeed(b, 'Stage probe calibration checks');
        }""", [year, fert_ids['cucSnack'], fert_ids['cucSnackBed']])
        probe_loc = page.locator(f'[data-hook=wf-probe-line][data-planting-id="{fert_ids["cucSnack"]}"]')
        faint_state = probe_loc.get_attribute('data-state')
        faint_matched = probe_loc.get_attribute('data-matched')
        snack_no_judge = status_of(fert_ids['cucSnack'])
        check('Probe with two matched checks is drawn faint and gives no verdict',
              faint_state == 'faint' and faint_matched == '2' and snack_no_judge == 'Check due' and not errors,
              {'state': faint_state, 'matched': faint_matched, 'status': snack_no_judge, 'errors': errors})
        # Adding a 3rd matched check turns the probe line solid while still never judging by probe alone
        page.locator(f'[data-hook=wf-add-check][data-planting-id="{fert_ids["cucSnack"]}"]').click()
        fill('Date', f'{year}-05-08')
        page.locator('[data-hook=wf-check-method]').select_option('pour')
        fill('Root zone EC (mS/cm)', '2.5')
        press('Save check')
        solid_state = probe_loc.get_attribute('data-state')
        solid_matched = probe_loc.get_attribute('data-matched')
        snack_still_due = status_of(fert_ids['cucSnack'])
        # Add a 3.3 drain check to Cucumber (Snack) then widen the cucumber crop target -> re-judges every cucumber planting
        page.locator(f'[data-hook=wf-add-check][data-planting-id="{fert_ids["cucSnack"]}"]').click()
        fill('Date', f'{year}-05-12')
        fill('Root zone EC (mS/cm)', '3.3')
        press('Save check')
        snack_above = status_of(fert_ids['cucSnack'])
        page.locator('[data-hook=wf-edit-target][data-target-id=cucumber_grow_bags]').click()
        fill('Root zone max (mS/cm)', '3.6')
        press('Save target')
        cuc_after_edit = status_of(fert_ids['cuc'])
        snack_after_edit = status_of(fert_ids['cucSnack'])
        check('Three matched checks draw probe solid without probe-only verdict, and changing a crop target re-judges every planting of that crop',
              solid_state == 'solid' and solid_matched == '3' and snack_still_due == 'Check due'
              and snack_above == 'Above target' and cuc_after_edit == 'In range' and snack_after_edit == 'In range' and not errors,
              {'solid': solid_state, 'matched': solid_matched, 'due': snack_still_due, 'above': snack_above, 'after': [cuc_after_edit, snack_after_edit], 'errors': errors})
        # #535: lab test not overdue a day early at 8pm farm time (browser load order: waterfeed.js before equipment.js)
        page.clock.set_fixed_time('2026-12-17T01:00:00Z')
        lab_evening = page.evaluate("""() => {
            const p = {
                settings: { year: 2026, frostLast: '05-08', frostFirst: '10-18', timeZone: 'America/New_York' },
                gardens: [{ id: 'g-ev', name: 'House A', type: 'greenhouse' }],
                beds: [{ id: 'b-ev', gardenId: 'g-ev', bed: '1', type: 'IG' }],
                plantings: [{ id: 'p-ev', bedId: 'b-ev', cropId: 'tomato', date: '2026-04-10' }],
            };
            const rep = { id: 'l-ev', gardenId: 'g-ev', bedIds: ['b-ev'], date: '2025-12-16', solubleSalts: 2.5 };
            return {
                lab: LRFWaterFeed.labReportStatus(rep, p),
                fert: LRFWaterFeed.plantingFertility({ labReports: [rep] }, p.plantings[0], p).status,
            };
        }""")
        page.clock.set_fixed_time('2026-12-17T05:05:00Z')
        lab_next_day = page.evaluate("""() => {
            const p = {
                settings: { year: 2026, frostLast: '05-08', frostFirst: '10-18', timeZone: 'America/New_York' },
                gardens: [{ id: 'g-ev', name: 'House A', type: 'greenhouse' }],
                beds: [{ id: 'b-ev', gardenId: 'g-ev', bed: '1', type: 'IG' }],
                plantings: [{ id: 'p-ev', bedId: 'b-ev', cropId: 'tomato', date: '2026-04-10' }],
            };
            const rep = { id: 'l-ev', gardenId: 'g-ev', bedIds: ['b-ev'], date: '2025-12-16', solubleSalts: 2.5 };
            return LRFWaterFeed.labReportStatus(rep, p);
        }""")
        check('At 8 pm in the farm timezone a lab test good through today is not overdue, and on the next day it is',
              lab_evening['lab']['overdue'] is False and lab_evening['lab']['status'] == 'In range'
              and lab_evening['fert'] == 'In range' and lab_next_day['overdue'] is True and lab_next_day['status'] == 'Check due' and not errors,
              {'evening': lab_evening, 'nextDay': lab_next_day, 'errors': errors})
        # #535: a watering with no time never stops Irrigation sums (alone or beside timed runs) and Water names it
        page.clock.set_fixed_time(f'{year}-06-12T14:00:00Z')
        water(page, 'Irrigation')
        press('Season')
        untimed_target = page.evaluate("""() => {
            const b = LRFApp.state.plan.lrfNext?.waterFeed || {};
            const hasRuns = new Set(Object.values(b.reports || {}).filter(r => r && r.kind === 'run' && !b.voids?.[r.id]).map(r => r.gardenId));
            const emptyG = (LRFApp.state.plan.gardens || []).find(g => g.active !== false && !hasRuns.has(g.id));
            const timedG = (LRFApp.state.plan.gardens || []).find(g => g.active !== false && hasRuns.has(g.id));
            return { emptyId: emptyG?.id || '', timedId: timedG?.id || '' };
        }""")
        untimed_alone_err = None
        try:
            page.evaluate("""([gid, y]) => {
                const b = LRFApp.state.plan.lrfNext?.waterFeed || {};
                const solo = { id: 'u-solo', job: 'u-solo', kind: 'run', gardenId: gid, zoneId: 'z-u', beds: [], label: 'Untimed zone', entered: y + '-06-12T10:00:00.000Z', status: 'Completed', elapsed: 12, meter: 18, source: 'Observation' };
                LRFApp.saveWaterFeed({ ...b, reports: { ...(b.reports || {}), 'u-solo': solo } }, 'Stage untimed watering alone');
            }""", [untimed_target['emptyId'], year])
            page.get_by_label('Garden', exact=True).select_option(untimed_target['emptyId'])
        except Exception as ex:
            untimed_alone_err = str(ex)
        alone_note = page.locator('[data-hook="wf-untimed-runs"]').inner_text() if page.locator('[data-hook="wf-untimed-runs"]').count() else ''
        page.evaluate('LRFApp.undo()')
        untimed_beside_err = None
        try:
            page.evaluate("""([gid, y]) => {
                const b = LRFApp.state.plan.lrfNext?.waterFeed || {};
                const extra = { id: 'u-beside', job: 'u-beside', kind: 'run', gardenId: gid, zoneId: 'z-u2', beds: [], label: 'Untimed zone', entered: y + '-06-12T10:00:00.000Z', status: 'Completed', elapsed: 9, meter: 14, source: 'Observation' };
                const noId = { id: undefined, job: 'no-id-same-instant', kind: 'run', gardenId: gid, zoneId: 'z-u2', beds: [], label: 'Same-instant zone', at: y + '-06-12T09:00:00.000Z', entered: y + '-06-12T10:00:00.000Z', status: 'Completed', elapsed: 5, meter: 7, source: 'Observation' };
                LRFApp.saveWaterFeed({ ...b, reports: { ...(b.reports || {}), 'u-beside': extra, 'no-id-same-instant': noId } }, 'Stage untimed and id-less watering');
            }""", [untimed_target['timedId'], year])
            page.get_by_label('Garden', exact=True).select_option(untimed_target['timedId'])
        except Exception as ex:
            untimed_beside_err = str(ex)
        beside_note = page.locator('[data-hook="wf-untimed-runs"]').inner_text() if page.locator('[data-hook="wf-untimed-runs"]').count() else ''
        beside_text = page.locator('#wfWrap').inner_text()
        card_text = ''
        if untimed_beside_err is None and not errors:
            press('Garden details')
            card_text = page.get_by_role('dialog').text_content() or ''
            press('Done')
        page.evaluate('LRFApp.undo()')
        check('A watering with no time never stops Irrigation sums and Water names it',
              untimed_alone_err is None and untimed_beside_err is None
              and '1 watering with no time' in alone_note
              and '1 watering with no time' in beside_note
              and 'started' in beside_text and 'No time' in card_text and 'Invalid Date' not in card_text and not errors,
              {'aloneErr': untimed_alone_err, 'besideErr': untimed_beside_err, 'aloneNote': alone_note, 'besideNote': beside_note, 'errors': errors})
        # #636 Done-when #1: Soil test typed once appears in history, baselines board, farm week, and beside paired probe
        page.clock.set_fixed_time(f'{year}-05-13T14:00:00Z')
        water(page, 'Fertility')
        press('Lab tests')
        page.get_by_label('Garden', exact=True).select_option(houses['b'])
        page.evaluate("""([gid, y]) => {
            const b = LRFApp.state.plan.lrfNext?.waterFeed || {};
            const soil = { ...(b.soil || {}), 'pr-apr8': { id: 'pr-apr8', gardenId: gid, gateway: 'House B GW', channel: 'soil_moisture_ec_ch1', kind: 'ec', value: 2.0, unit: 'mS/cm', at: y + '-04-08T15:00:00Z' } };
            LRFApp.saveWaterFeed({ ...b, soil }, 'Stage House B probe for April 8');
        }""", [houses['b'], year])
        page.locator('[data-hook=wf-lab-report-add]').click()
        fill('Sample date', f'{year}-04-08')
        fill('Lab', 'UMass Soil Lab')
        fill('Report number', 'L-408')
        fill('Sample name', 'House B April 8')
        page.locator('[data-hook=wf-lab-baseline]').check()
        set_readings([
            ('pH', '7.2', '', '1:1'),
            ('Soluble salts', '1.4', 'mmhos/cm', 'SME'),
            ('Potassium', '210', 'ppm', 'Modified Morgan'),
        ])
        press('Save lab test')
        baselines_text = page.locator('[data-hook=wf-lab-baselines]').inner_text()
        history_text = page.locator('[data-hook=wf-lab-history]').inner_text()
        series_text = page.locator('[data-hook=wf-lab-series]').inner_text()
        probe_pair_text = page.locator('[data-hook=wf-lab-probe-pair]').first.inner_text()
        fw_check = page.evaluate("""([gid, y]) => {
            const sum = LRFWaterFeed.houseLabSummary(LRFApp.state.plan.lrfNext.waterFeed, gid, LRFApp.state.plan, { asOf: y + '-04-12' });
            const wk = LRFFarmWeek.farmWeek(LRFApp.state.engine, y + '-04-12');
            return {
                dueOn: sum.dueOn,
                salts: sum.latest?.solubleSalts,
                fwHasLab: !wk.notKnown[gid]?.includes('lab'),
                fwRootEc: wk.weeks[gid]?.rows?.root?.ec,
                fwRootSource: wk.weeks[gid]?.rows?.root?.source,
            };
        }""", [houses['b'], year])
        check('A soil test typed once says due again next April 8 and appears in history, baselines board, farm week and probe pairing',
              f'Due again April 8, {year + 1}' in baselines_text
              and 'pH 7.2' in baselines_text and '1.4 mmhos/cm' in baselines_text and '210 ppm' in baselines_text
              and 'House B April 8' in history_text and 'Potassium' in series_text
              and '2 mS/cm' in probe_pair_text
              and fw_check['dueOn'] == f'{year + 1}-04-08'
              and fw_check['salts'] == 1.4
              and fw_check['fwHasLab'] is True
              and fw_check['fwRootEc'] == 1.4
              and fw_check['fwRootSource'] == 'lab'
              and not errors,
              {'baselines': baselines_text[:300], 'probe': probe_pair_text, 'fw': fw_check, 'errors': errors})
        # #636 Done-when #2 & #3: #628 legacy report in both labReports and labs stays untouched on read, moves on save, reverses with Undo, stays 1 on both devices and reload
        before_legacy_snap = page.evaluate("""([gid, y]) => {
            const b = LRFApp.state.plan.lrfNext?.waterFeed || {};
            const next = {
                ...b,
                labReports: [...(b.labReports || []), {
                    id: 'rep-628', gardenId: gid, bedIds: [], sampleName: 'Legacy 628', labNumber: 'UMass #L-409',
                    date: y + '-04-09', solubleSalts: 1.4, nitrate: null, ammonium: null, ph: 7.2, organicMatter: null,
                }],
                labs: {
                    ...(b.labs || {}),
                    'l-628-a': { id: 'l-628-a', gardenId: gid, kind: 'Soil', date: y + '-04-09', source: 'UMass #L-409', method: 'SME', analyte: 'pH', value: '7.2', unit: 'pH', beds: [] },
                    'l-628-b': { id: 'l-628-b', gardenId: gid, kind: 'Soil', date: y + '-04-09', source: 'UMass #L-409', method: 'Modified Morgan', analyte: 'Potassium', value: '210', unit: 'ppm', beds: [] },
                },
            };
            LRFApp.saveWaterFeed(next, 'Stage #628 legacy report in both places');
            return { key: LRFApp.contentKey(), plan: JSON.stringify(LRFApp.state.plan) };
        }""", [houses['b'], year])
        press('Now')
        press('Lab tests')
        key_after_read = page.evaluate('LRFApp.contentKey()')
        legacy_row_count = page.locator('[data-hook=wf-lab-test-row][data-test-id=rep-628]').count()
        legacy_row_text = page.locator('[data-hook=wf-lab-test-row][data-test-id=rep-628]').inner_text()
        check('Legacy report in both old places is not rewritten on opening and shows as one test with three readings',
              key_after_read == before_legacy_snap['key']
              and legacy_row_count == 1
              and '1.4 mmhos/cm' in legacy_row_text and '7.2' in legacy_row_text and '210 ppm' in legacy_row_text
              and page.evaluate("!(LRFApp.state.plan.lrfNext.waterFeed.labTests || []).some(t => t.id === 'rep-628')")
              and not errors,
              {'keySame': key_after_read == before_legacy_snap['key'], 'count': legacy_row_count, 'text': legacy_row_text, 'errors': errors})
        def edit_legacy_ph(new_val):
            page.locator('[data-hook=wf-lab-test-edit][data-test-id=rep-628]').click()
            dlg = page.get_by_role('dialog')
            for idx in range(dlg.locator('[data-hook=wf-lab-reading-row]').count()):
                row = dlg.locator('[data-hook=wf-lab-reading-row]').nth(idx)
                if row.locator('[data-hook=wf-lab-analyte]').input_value().strip().lower() == 'ph':
                    row.locator('[data-hook=wf-lab-value]').fill(new_val)
                    break
            press('Save lab test')
        edit_legacy_ph('7.1')
        moved_state = page.evaluate("""() => {
            const wf = LRFApp.state.plan.lrfNext.waterFeed;
            const t = (wf.labTests || []).find(x => x.id === 'rep-628');
            return {
                hasTest: Boolean(t),
                replaces: t ? t.replaces : [],
                oldRep: (wf.labReports || []).some(r => r.id === 'rep-628'),
                oldLabs: Boolean(wf.labs?.['l-628-a'] || wf.labs?.['l-628-b']),
            };
        }""")
        page.evaluate('LRFApp.undo()')
        undone_state = page.evaluate("""() => {
            const wf = LRFApp.state.plan.lrfNext.waterFeed;
            return {
                hasTest: (wf.labTests || []).some(x => x.id === 'rep-628'),
                oldRep: (wf.labReports || []).some(r => r.id === 'rep-628'),
                oldLabs: Boolean(wf.labs?.['l-628-a'] && wf.labs?.['l-628-b']),
            };
        }""")
        check('Editing a legacy test moves it on save, and Undo takes back the saved test and its move together',
              moved_state['hasTest'] is True
              and moved_state['replaces'] == ['labReports:rep-628', 'labs:l-628-a', 'labs:l-628-b']
              and moved_state['oldRep'] is False and moved_state['oldLabs'] is False
              and undone_state == {'hasTest': False, 'oldRep': True, 'oldLabs': True}
              and not errors,
              {'moved': moved_state, 'undone': undone_state, 'errors': errors})
        edit_legacy_ph('7.1')
        sync_check = page.evaluate("""startJson => {
            const start = JSON.parse(startJson);
            const moved = JSON.parse(JSON.stringify(LRFApp.state.plan));
            const cleanOther = JSON.parse(startJson);
            cleanOther.settings = { ...cleanOther.settings, farm: 'Other device unchanged lab' };
            const cleanRes = LRFMerge.merge(start, moved, cleanOther);
            const cleanWf = cleanRes.ok ? cleanRes.plan.lrfNext.waterFeed : null;
            const clean628 = cleanWf ? LRFLabTests.all(cleanWf).filter(t => t.sampleName === 'Legacy 628' || t.id === 'rep-628') : [];
            const editedOther = JSON.parse(startJson);
            editedOther.lrfNext.waterFeed.labReports.find(r => r.id === 'rep-628').ph = 7.3;
            editedOther.lrfNext.waterFeed.labs['l-628-b'].value = '215';
            const editRes = LRFMerge.merge(start, moved, editedOther);
            const editWf = editRes.ok ? editRes.plan.lrfNext.waterFeed : null;
            const edit628 = editWf ? LRFLabTests.all(editWf).filter(t => t.sampleName === 'Legacy 628' || t.id === 'rep-628') : [];
            const editDisagrees = edit628[0]?.disagrees || [];
            return {
                cleanOk: cleanRes.ok,
                cleanCount: clean628.length,
                cleanReadings: clean628[0]?.readings?.length || 0,
                cleanOldRep: (cleanWf?.labReports || []).some(r => r.id === 'rep-628'),
                cleanOldLabs: Boolean(cleanWf?.labs?.['l-628-a'] || cleanWf?.labs?.['l-628-b']),
                editOk: editRes.ok,
                editCount: edit628.length,
                editReadings: edit628[0]?.readings?.length || 0,
                editHasPhConflict: editDisagrees.some(d => d.here === '7.1' && d.there === '7.3'),
                editHasKConflict: editDisagrees.some(d => d.here === '210' && d.there === '215'),
            };
        }""", before_legacy_snap['plan'])
        page.reload()
        page.wait_for_function('window.LRFApp?.state.ready')
        go(page, 'water')
        water(page, 'Fertility')
        press('Lab tests')
        page.get_by_label('Garden', exact=True).select_option(houses['b'])
        reloaded_count = page.locator('[data-hook=wf-lab-test-row][data-test-id=rep-628]').count()
        reloaded_text = page.locator('[data-hook=wf-lab-test-row][data-test-id=rep-628]').inner_text()
        check('After editing a legacy report it stays one test on both devices and after a reload',
              sync_check == {
                  'cleanOk': True, 'cleanCount': 1, 'cleanReadings': 3, 'cleanOldRep': False, 'cleanOldLabs': False,
                  'editOk': True, 'editCount': 1, 'editReadings': 3, 'editHasPhConflict': True, 'editHasKConflict': True,
              }
              and reloaded_count == 1 and '7.1' in reloaded_text and '1.4 mmhos/cm' in reloaded_text and '210 ppm' in reloaded_text
              and not errors,
              {'sync': sync_check, 'reloadedCount': reloaded_count, 'reloadedText': reloaded_text, 'errors': errors})
        # #636 Done-when #5: Form works cleanly at 390 px wide, including whole-farm Water test with no garden
        page.set_viewport_size({'width': 390, 'height': 844})
        water(page, 'Fertility')
        press('Lab tests')
        page.get_by_label('Garden', exact=True).select_option('')
        page.locator('[data-hook=wf-lab]').click()
        page.locator('[data-hook=wf-lab-kind][data-kind=water]').check()
        fill('Sample date', f'{year}-05-10')
        fill('Lab', 'Well Lab')
        fill('Sample name', 'Main well')
        set_readings([('Alkalinity', '180', 'ppm CaCO3', 'Titration'), ('pH', '7.6', '', '')])
        phone_fit = page.evaluate("""() => {
            const dlg = document.querySelector('dialog[open]');
            const r = dlg ? dlg.getBoundingClientRect() : null;
            return {
                docFit: document.documentElement.scrollWidth <= document.documentElement.clientWidth,
                dlgFit: Boolean(r && r.left >= -1 && r.right <= 391 && dlg.scrollWidth <= dlg.clientWidth + 1),
                doc: [document.documentElement.scrollWidth, document.documentElement.clientWidth],
                dlg: r ? [Math.round(r.left), Math.round(r.right), dlg.scrollWidth, dlg.clientWidth] : null,
            };
        }""")
        press('Save lab test')
        phone_after = page.locator('#wfWrap').inner_text()
        baselines_after = page.locator('[data-hook=wf-lab-baselines]').inner_text()
        check('At 390 px wide the unified lab form fits without horizontal overflow and saves a whole-farm water test outside soil baselines',
              phone_fit['docFit'] and phone_fit['dlgFit']
              and 'Main well' in phone_after and '180 ppm CaCO3' in phone_after
              and 'Main well' not in baselines_after
              and not errors,
              {'fit': phone_fit, 'errors': errors})
        # #636 Done-when #4: With Water and feed switched off, nothing shows anywhere and saved labTests remain intact
        page.set_viewport_size({'width': 1280, 'height': 840})
        saved_lab_count = page.evaluate("(LRFApp.state.plan.lrfNext.waterFeed.labTests || []).length")
        switch('water', 'off')
        off_parts = water_parts()
        off_view = page.evaluate("LRFApp.state.view")
        off_lab_count = page.evaluate("(LRFApp.state.plan.lrfNext.waterFeed.labTests || []).length")
        check('With Water and feed switched off, lab tests show nothing anywhere and saved records stay intact',
              off_parts == {'tab': False, 'tasks': 0, 'supplies': 0}
              and off_view != 'water'
              and saved_lab_count >= 2
              and off_lab_count == saved_lab_count
              and not errors,
              {'parts': off_parts, 'view': off_view, 'before': saved_lab_count, 'after': off_lab_count, 'errors': errors})
        # #875 The tank and the bed meter agree on a leak. Find it from the
        # water page and the phone, then distinguish a walk finding from a suspicion.
        page = browser.new_page(viewport={'width': 1280, 'height': 840}, timezone_id='UTC')
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        page.clock.set_fixed_time('2027-05-13T14:00:00Z')
        page.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const gardenId = 'g-house-a';
            const bedId = 'house-a-3';
            const east = { id: 'east', name: 'Full size', gardenId, beds: [bedId, 'house-a-2'], rate: 1 };
            const p = { id: 'p', gardenId, bedId, spot: 'middle', gateway: 'Barn', channel: 'soil_ch1', startAt: at(1, 6) };
            const reports = {};
            for (let day = 1; day <= 7; day++) {
                const id = 'fill' + day;
                reports[id] = { id, job: id, kind: 'refill', at: at(day, 9), entered: at(day, 9),
                    tankId: 'd', gallons: 20, ratio: 50, remainder: day === 7 ? 18.59 : 19 };
                if (day < 7) reports['r' + day] = LRFWaterFeed.run(east, { id: 'r' + day, status: 'Completed',
                    at: at(day, 12), entered: at(day, 13), elapsed: 50, planned: 50 });
            }
            LRFApp.saveWaterFeed({ zones: { east }, reports, fedBy: { ['garden:' + gardenId]: 'd' },
                dosatrons: { d: { id: 'd', name: 'Tank', ratio: 50, tanks: { a: { gallons: 20 } } } },
                probePlacements: { p }, soil: {
                    a: { ...p, id: 'a', at: at(8, 12), kind: 'soilmoisture', pctUsable: 50 },
                    b: { ...p, id: 'b', at: at(8, 17), kind: 'soilmoisture', pctUsable: 62 },
                    wet1: { ...p, id: 'wet1', at: at(10, 23), kind: 'soilmoisture', pctUsable: 103 },
                    wet2: { ...p, id: 'wet2', at: at(11, 23), kind: 'soilmoisture', pctUsable: 102 },
                    wet: { ...p, id: 'wet', at: at(12, 23), kind: 'soilmoisture', pctUsable: 105 }
                } }, 'Record a fill and bed meter readings');
        }""")
        go(page, 'water')
        page.locator('[data-hook=ww-see-leak]').click()
        marker = page.locator('[data-hook="wf-leak-marker"]')
        marker.hover()
        check('A likely leak pulses at the identified bed and points to the walk',
              marker.get_attribute('data-bed') == 'house-a-3'
              and marker.evaluate("b => getComputedStyle(b,'::before').animationDuration") == '2s'
              and shown('[data-hook="wf-leak-corner"]')
              and shown('[data-hook="wf-check-leak"]'))
        # a second leak, made of the first: the drop pointed at decides whose card stands beside the list
        page.evaluate("""() => {
            const { leakReport } = LRFCore;
            window.oneLeak = leakReport;
            LRFCore.leakReport = (...args) => {
                const report = leakReport(...args), [leak] = report.items;
                return leak ? { ...report, items: [leak, { ...leak, bedId: 'house-a-2', name: 'Second line', zoneIds: ['east-2'] }] } : report;
            };
            LRFApp.setView('map');
            LRFApp.setView('water');
        }""")
        page.locator('[data-hook=ww-see-leak]').first.click()
        leak_card = page.locator('[data-hook="wf-leak-card"]')
        first_leak = leak_card.inner_text().lower()
        page.locator('[data-hook="wf-leak-marker"][data-bed="house-a-2"]').hover()
        check('With two leaks, the drop pointed at on the map brings its own card', 'second line' not in first_leak and 'second line' in leak_card.inner_text().lower()
              and leak_card.count() == 1 and shown('[data-hook="wf-leak-corner"]'), [first_leak, leak_card.inner_text()])
        page.evaluate("() => { LRFCore.leakReport = window.oneLeak; LRFApp.setView('map'); LRFApp.setView('water'); }")
        page.emulate_media(reduced_motion='reduce')
        page.set_viewport_size({'width': 390, 'height': 844})
        water(page, 'This week')
        page.locator('[data-hook=ww-see-leak]').click()
        marker.click()
        corner_shown = shown('[data-hook="wf-leak-corner"]')
        page.locator('[data-hook="wf-leak-why"]').click()
        signs = page.locator('[data-hook="wf-leak-signs"]')
        check('On a phone the still marker opens the card and Why gives the four checks and the bed meter',
              corner_shown and marker.evaluate("b => getComputedStyle(b,'::before').animationName") == 'none'
              and signs.is_visible() and signs.get_by_role('listitem').count() == 4
              and signs.get_by_role('img').is_visible()
              and page.locator('[data-hook="wf-needs"]').evaluate('el => el.scrollWidth <= el.clientWidth + 1'))
        def to_leak():
            if not page.locator('[data-hook="wf-leak-card"]').is_visible():
                water(page, 'This week')
                page.locator('[data-hook=ww-see-leak]').click()
        def to_walk():
            if page.locator('[data-hook=ww-close]').is_visible():
                page.locator('[data-hook=ww-close]').click()
            water(page, 'Irrigation')
            page.locator('[data-hook="wf-walk"]').click()
        # A clear check on the walk leaves the inference for the next fill.
        walk = page.locator('[data-hook="walk"]')
        next_key = walk.locator('[data-hook="walk-next"]')
        house = walk.locator('.np-walk-house[data-garden="g-house-a"]')
        def tap(key):
            page.wait_for_timeout(320)   # a page that has just come takes no press
            key.click()
        def walk_press(label):
            tap(walk.get_by_role('button', name=re.compile('^' + re.escape(label))).first)
        def walk_next():
            tap(next_key)
        def walk_word(word):
            tap(walk.locator(f'[data-word="{word}"]'))
        def walk_at():
            return walk.locator('.np-walk-page').get_attribute('data-page')
        def walk_on(target=None):
            """Goes on by the green key to the page asked for, or to the end of the house. A question that must be answered gets its first word,
            and a problem still open is no better, so that it stays open."""
            for _ in range(16):
                at = walk_at()
                if not at or at == 'end' or (target and at.startswith(target)):
                    break
                if next_key.is_disabled():
                    walk_word('same' if at.startswith('open') else walk.locator('[data-word]').first.get_attribute('data-word'))
                walk_next()
        def key_words():
            return ('- ' if next_key.is_disabled() else '') + next_key.inner_text().strip()
        def walk_keys():
            # what a thumb is over: the answers' bar, the keys at the foot, the top row
            return walk.evaluate("""d => [...d.querySelectorAll('.np-scale, .np-walk-keys > :last-child, .np-walk-top button')].map(b => {
                const r = b.getBoundingClientRect();
                return [r.top, r.right, r.height].map(Math.round);
            })""")
        def walk_fit():
            return walk.evaluate("""d => {
                const rects = [...d.querySelectorAll('.np-walk-keys button, .np-walk-top button')].filter(k => k.offsetWidth).map(k => k.getBoundingClientRect());
                const bar = d.querySelector('.np-scale');
                return d.scrollWidth <= d.clientWidth + 1 && (!bar || bar.scrollWidth <= bar.clientWidth + 1) && rects.length >= 3
                    && rects.every(r => r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth && r.height >= 44);
            }""")
        def bed_part(bed, part):
            tap(walk.locator(f'[data-bed="east|{bed}"][data-spot="{part}"]'))
        to_leak()
        page.locator('[data-hook="wf-leak-walk"]').click()
        leak_first = walk_at().startswith('leaks:') and key_words() == '- Press a word above'
        # Finding a leak from Water's card (lrf:leak-walk) marks the meter that rose and gives one To do.
        before = walk_keys()
        walk_word('found')
        leak_still = before == walk_keys()
        walk_next()
        where_first = (walk_at() == 'lwhere' and key_words() == '- Touch the spot above'
                       and walk.locator('[data-bed="east|house-a-3"][data-spot="middle"][data-blue]').count() == 1)
        bed_part('house-a-3', 'middle')
        bed_part('house-a-2', 'door')
        where_one = (walk.locator('.np-bed-ground [aria-pressed="true"]').count() == 1
                     and walk.locator('[data-bed="east|house-a-2"][data-spot="door"]').get_attribute('aria-pressed') == 'true')
        walk_next()
        kind_first = walk_at() == 'lkind' and key_words() == '- Press a photo'
        tap(walk.locator('[data-kind="fitting"]'))
        walk_next()
        leak_kept = (walk.get_by_role('button', name='Mark fixed', exact=True).is_visible()
                     and page.evaluate("""() => {
                         const b = LRFApp.state.plan.lrfNext.waterFeed;
                         const tasks = LRFWalkLog.tasks(b);
                         const leak = LRFWalkLog.walks(b)[0]?.leaks?.[tasks[0]?.id];
                         return tasks.length === 1 && leak?.bedId === 'house-a-2' && leak.spot === 'door' && leak.kind === 'fitting';
                     }"""))
        walk_press('Undo')
        check('Finding a leak from Water marks the meter that rose, keeps one place, and creates one To do',
              leak_first and leak_still and where_first and where_one and kind_first and leak_kept and not errors,
              [leak_first, leak_still, where_first, where_one, kind_first, leak_kept, errors])
        to_leak()
        page.locator('[data-hook="wf-leak-walk"]').click()
        walk_word('none')
        walk_next()
        walk_press('Close')
        to_leak()
        check('A clear walk reading keeps the suspected leak on the map',
              marker.count() == 1 and page.evaluate("""() => {
                  const b = LRFApp.state.plan.lrfNext.waterFeed;
                  return LRFWalkLog.walks(b).some(w => w.leaks?.['none|east']?.result === 'none');
              }"""))
        page.locator('[data-hook="wf-leak-dismiss"]').click()
        check('A dismissal takes the suspected leak off the map and stays in the record',
              marker.count() == 0 and page.locator('[data-hook=ww-see-leak]').count() == 0 and page.evaluate('LRFAdviceLog.leakAnswers(LRFApp.state.plan.lrfNext.waterFeed).length') == 1)
        # #876 / #1180 With no suspicion, find a leak on "Anything new?" and attach
        # the grower's own picture. The task and the leak share its reference.
        def water_state(day_str):
            return page.evaluate("""day => {
                const eng = LRFApp.state.engine;
                const fw = LRFFarmWeek.farmWeek(eng, day).weeks['g-house-a'];
                const row = fw?.rows?.water?.find(r => r.unitId === 'east');
                const w = LRFWalkLog.walks(LRFApp.state.plan.lrfNext.waterFeed, 'g-house-a').find(x => x.date === day);
                const t = w?.turgor?.tomato;
                const reading = t ? LRFCore.turgorReading(t.answer, t) : null;
                return { status: row?.status, call: row?.call || null, reading };
            }""", day_str)
        page.set_viewport_size({'width': 360, 'height': 640})
        to_walk()
        tap(house.locator('[data-hook="walk-house"]'))
        walk_on('new')
        tap(walk.locator('[data-group="water"]'))
        tap(walk.locator('[data-problem="leak"]'))
        bed_part('house-a-2', 'middle')
        fits = {'where': walk_fit()}
        walk_next()
        tap(walk.locator('[data-kind=tape]'))
        walk.locator('input[type=file]').set_input_files(Path(sys.argv[1]) / 'pictures/r23-leak-tape.webp')
        walk.locator('[data-hook="walk-photo"][aria-pressed="true"]').wait_for()
        fits['kind'] = walk_fit()
        walk_next()
        walk.locator('[data-page="new"]').wait_for()
        walk_press('Close')
        page.set_viewport_size({'width': 390, 'height': 844})
        check('The bed, spot, kind and photo go on the walk with a single repair task and fit at 360x640',
              fits['where'] and fits['kind']
              and page.evaluate("""() => {
                  const b = LRFApp.state.plan.lrfNext.waterFeed;
                  const [task, ...more] = LRFWalkLog.tasks(b).filter(t => t.photo);
                  const leak = LRFWalkLog.walks(b)[0].leaks[task?.id];
                  return !more.length && leak?.bedId === 'house-a-2' && leak.spot === 'middle' && leak.kind === 'tape'
                      && leak.photo === task.photo && !!LRFThumbs.get(task.photo);
              }"""), fits)
        to_leak()
        page.emulate_media(reduced_motion='no-preference')
        check('A confirmed leak stays still and cannot be dismissed as a false alarm',
              marker.evaluate("""b => getComputedStyle(b,'::before').animationName === 'none'
                  && parseFloat(getComputedStyle(b).borderTopLeftRadius) < b.offsetWidth / 2""")
              and not page.locator('[data-hook="wf-leak-dismiss"]').count() and not errors, errors)
        page.emulate_media(reduced_motion='reduce')
        # The open leak on the crop's own valve is a reason to ask how it held up.
        page.set_viewport_size({'width': 360, 'height': 640})
        to_walk()
        tap(house.locator('[data-hook="walk-house"]'))
        walk_on('mid:tomato')
        mid_first = key_words() == '- Press a word above'
        before = walk_keys()
        walk_word('limp')
        mid_still = before == walk_keys()
        fits['mid'] = walk_fit()
        tap(walk.locator('[data-hook="walk-roots-todo"]'))
        roots_said = walk.locator('[data-hook="walk-roots-todo"]').inner_text() == 'On To do' and walk_at() == 'mid:tomato'
        walk_press('Close')
        page.set_viewport_size({'width': 390, 'height': 844})
        state_may13 = water_state('2027-05-13')
        check('Three wet evenings on bed 3 count as a reading without skipping a run on the leaking valve',
              mid_first and mid_still and roots_said and fits['mid']
              and state_may13['status'] == 'as-approved' and state_may13['call'] is None
              and state_may13['reading'] and state_may13['reading']['roots'] is True
              and state_may13['reading']['reading'] == 'less',
              [mid_first, mid_still, roots_said, fits, state_may13])
        check('A limp crop over wet ground gives the grower a separate root check on that bed',
              page.evaluate("""() => {
                  const b = LRFApp.state.plan.lrfNext.waterFeed;
                  const answer = LRFWalkLog.walks(b)[0].turgor.tomato;
                  const tasks = LRFWalkLog.tasks(b);
                  return answer.answer === 'limp' && answer.meters[0].wetEvenings === 3
                      && tasks.length === 2 && tasks.every(t => !t.done)
                      && tasks.find(t => t.photo)?.bedId === 'house-a-2'
                      && tasks.find(t => !t.photo)?.bedId === 'house-a-3';
              }"""))
        def open_repair():
            return page.evaluate("""() => {
                const b = LRFApp.state.plan.lrfNext.waterFeed;
                const job = LRFWalkLog.tasks(b).find(t => t.photo);
                const leak = LRFWalkLog.walks(b)[0].leaks[job.id];
                return !job.done && !leak.fixedAt;
            }""")
        to_leak()
        check('The split still needs repair when the grower leaves the walk', marker.is_visible() and open_repair())
        marker.click()
        page.locator('[data-hook="wf-leak-corner"]').get_by_role('button', name=re.compile('To do')).click()
        repair = walk.get_by_role('button', name='Mark fixed', exact=True)
        check('Opening the map repair shows the photo and leaves the split open',
              repair.is_visible() and walk.get_by_role('img', name='Photo from the walk').is_visible() and open_repair(), walk.inner_text())
        walk_press('Close')
        page.locator('[data-hook="wf-check-leak"]').click()
        check('Opening the same repair from Water still waits for the grower',
              repair.is_visible() and open_repair(), walk.inner_text())
        tap(repair)
        check('Mark fixed closes only the repair and leaves the root inspection open',
              not marker.count() and not page.locator('[data-hook=ww-see-leak]').count() and page.evaluate("""() => {
                  const b = LRFApp.state.plan.lrfNext.waterFeed;
                  const jobs = LRFWalkLog.tasks(b);
                  const job = jobs.find(t => t.photo);
                  return job.done && !jobs.find(t => !t.photo).done && !!LRFWalkLog.walks(b)[0].leaks[job.id].fixedAt;
              }"""))
        walk_press('Undo')
        to_leak()
        check('Undo of the repair restores the leak card', marker.is_visible() and open_repair() and not errors, errors)
        # The inspection is still owed tomorrow even if no midday check is due.
        page.locator('[data-hook="wf-leak-walk"]').click()
        tap(repair)
        walk_press('Close')
        tomorrow = '2027-05-14'
        page.clock.set_fixed_time(tomorrow + 'T14:00:00Z')
        to_walk()
        tap(house.locator('[data-hook="walk-house"]'))
        walk_on('new')
        tap(walk.locator('[data-group="water"]'))
        job = page.evaluate('LRFWalkLog.tasks(LRFApp.state.plan.lrfNext.waterFeed).find(t => !t.done)')
        inspection = walk.locator('[data-task="' + job['id'] + '"]')
        check('The next walk still lists the inspection in the house',
              inspection.is_visible() and job['text'] in inspection.inner_text())
        tap(inspection.get_by_role('button'))
        recorded = page.evaluate('id => LRFApp.state.plan.lrfNext.waterFeed.tasks[id].tick.on', job['id'])
        check('Finishing the inspection records its own day and takes it off the walk',
              recorded == tomorrow and inspection.count() == 0)
        walk_press('Close')
        page.evaluate('LRFApp.undo()')
        check('One Undo restores the inspection without reopening the leak',
              page.evaluate('id => !LRFWalkLog.tasks(LRFApp.state.plan.lrfNext.waterFeed).find(t => t.id === id).done', job['id'])
              and not marker.count() and not errors, errors)
        # A hot day prompts another check after repair, even with a dry meter.
        def dry_check(day):
            page.clock.set_fixed_time(day + 'T14:00:00Z')
            page.evaluate("""day => {
                const id = 'g-house-a';
                LRFClimateView.walkDays = () => ({ houses: { [id]: { id, name: 'House A' } },
                    days: { [id]: [{ date: day, highF: 88 }] } });
                const b = LRFApp.state.plan.lrfNext.waterFeed;
                const dry = { ...b.soil.wet, id: day, at: day + 'T13:00:00Z', pctUsable: 10 };
                LRFApp.saveWaterFeed({ ...b, soil: { ...b.soil, [day]: dry } }, 'Read the dry meter');
            }""", day)
        def midday(answer):
            # Carries on from the last page passed, and once the house is walked it opens at the first page again.
            to_walk()
            tap(house.locator('[data-hook="walk-house"]'))
            walk_on('mid:tomato')
            walk_word(answer)
            walk_next()
        dry_check(tomorrow)
        for answer in ('firm', 'flagged', 'limp'):
            midday(answer)
            walk_on()   # to the end of the house, so the next answer changes this one
            st = water_state(tomorrow)
            check(f'A {answer} answer does not change a run while the repaired valve is held',
                  st['status'] == 'as-approved' and st['call'] is None, st)
            walk_press('Close')
        dry_check('2027-05-17')
        midday('limp')
        # Multiple crops with a midday question get one page each: Cherry follows Full size.
        second_crop_page = walk_at() == 'mid:cherry'
        st_free = water_state('2027-05-17')
        check('Once the valve is free, limp plants and dry soil call for water today, and a second crop gets its own midday page',
              second_crop_page
              and st_free['call'] and st_free['call']['action'] == 'Water today'
              and st_free['reading'] and st_free['reading']['meter']['band'] == 'Too dry'
              and not errors, [second_crop_page, st_free, errors])
        walk_press('Close')
        # #1181: a squeeze of soil by the one meter far from the others. Its answer sets that meter aside, and the walk still goes on.
        def soil_walk(levels):
            page.evaluate("""levels => {
                LRFClimateView.walkDays = () => null;
                const gardenId = 'g-house-a', probePlacements = {}, soil = {};
                levels.forEach((pctUsable, i) => {
                    const p = { id: 'm' + i, gardenId, bedId: 'house-a-' + (i + 1), spot: 'middle', gateway: 'Barn', channel: 'soil_ch' + (i + 1), startAt: '2027-05-01T06:00:00Z' };
                    probePlacements[p.id] = p;
                    soil[p.id] = { ...p, at: '2027-05-17T11:00:00Z', kind: 'soilmoisture', pctUsable };
                });
                LRFApp.saveWaterFeed({ probePlacements, soil }, 'Three meters in House A');
            }""", levels)
            page.locator('[data-hook="wf-walk"]').click()
            tap(house.locator('[data-hook="walk-house"]'))
            walk_on('soil')
            return walk_at()
        def soil_kept():
            return page.evaluate("""() => {
                const b = LRFApp.state.plan.lrfNext.waterFeed;
                const jobs = LRFWalkJobs.jobsOf(b, 'g-house-a', '2027-05-17').map(j => j.text).filter(x => /soil meter|drip line/.test(x));
                return [Object.values(b.walks?.['g-house-a|2027-05-17']?.soil || {}).map(r => [r.bedId, r.spot, r.feel]), jobs, Boolean(b.probePlacements.m2.steppedOut)];
            }""")
        in_line = soil_walk([64, 66, 65])
        walk_press('Close')
        soil_page = [soil_walk([64, 66, 31]), key_words(), '31%' in walk.inner_text() and '65%' in walk.inner_text()]
        walk_word('moist')
        walk_next()
        soil_after = [walk_at(), soil_kept()]
        walk_press('Back')
        walk_word('dry')
        walk_next()
        soil_changed = soil_kept()
        walk_press('Close')
        page.evaluate('LRFApp.undo()')
        check('A squeeze is asked for only by a meter far from the others: moist sets that meter aside with one job, a change to dry brings it back, and one Undo takes the change out',
              not str(in_line).startswith('soil') and soil_page == ['soil:house-a-3', '- Press a word above', True]
              and soil_after == ['new', [[['house-a-3', 'middle', 'moist']], ['Reseat the soil meter'], True]]
              and soil_changed == [[['house-a-3', 'middle', 'dry']], ['Check the drip line'], False]
              and soil_kept() == soil_after[1] and not errors, [in_line, soil_page, soil_after, soil_changed, soil_kept(), errors])
        # #1179, #1185: a whole house at 360x640: Lush, two signs, three stems, cherry balanced. It is stopped after the plants, carried on
        # at the next question after the app was closed, and each page's answer is one Undo.
        page.set_viewport_size({'width': 360, 'height': 640})
        page.clock.set_fixed_time('2027-06-28T13:00:00Z')
        page.evaluate("""() => {
            LRFClimateView.walkDays = () => null;
            LRFApp.saveWaterFeed(LRFWalkLog.problem({}, 'g-house-a', '2027-06-21', { id: 'lm-1', code: 'leafMold', places: [{ bedId: 'house-a-3', spot: 'middle' }], severity: 'few', at: '2027-06-21T12:00:00.000Z' }), 'Leaf mold found last Monday');
        }""")
        def turn_to(mm):
            wheel = walk.locator('.np-wheel')
            wheel.focus()
            for _ in range(12):
                now = int(wheel.get_attribute('aria-valuenow'))
                if now == mm:
                    break
                page.keyboard.press('ArrowRight' if now < mm else 'ArrowLeft')
        def stem_kept():
            return page.evaluate("""() => {
                const eng = LRFApp.state.engine, p = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28']?.plants || {};
                const full = LRFCore.units(eng, 'g-house-a', '2027-06-28').climate.occupants.filter(o => LRFCore.moveCropOf(eng, o) === 'tomato');
                const rows = full.map(o => p[o.plantingId + '|2']).filter(Boolean);
                return rows.length === 1 ? rows[0].headMm : rows.length ? rows : null;
            }""")
        def plants_kept():
            return page.evaluate("""() => {
                const eng = LRFApp.state.engine, p = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28']?.plants || {};
                const occs = LRFCore.units(eng, 'g-house-a', '2027-06-28').climate.occupants;
                const of = key => occs.filter(o => LRFCore.moveCropOf(eng, o) === key).map(o => p[o.plantingId + '|1']);
                const one = rows => JSON.stringify([...new Set(rows.map(r => r ? [r.plant, r.headScale, [...(r.signs || [])].sort()].join() : 'none'))]);
                return [one(of('tomato')), one(of('cherry'))];
            }""")
        to_walk()
        start_ok = house.locator('[data-hook="walk-house"]').inner_text() == 'Walk House A'
        tap(house.locator('[data-hook="walk-house"]'))
        # 0.3 s guard: an immediate press right after a page comes is ignored.
        next_key.click()
        guard_ok = walk_at() == 'look:tomato' and key_words() == 'Looks balanced'
        before, still, fit = walk_keys(), [], []
        walk_word(1)
        still.append(before == walk_keys())
        fit.append(walk_fit())
        walk_next()
        signs_ok = walk_at() == 'signs:tomato' and key_words() == 'None of these'
        before = walk_keys()
        walk_word('curl')
        walk_word('pale')
        still.append(before == walk_keys())
        fit.append(walk_fit())
        walk_next()
        stem_skip = walk_at() == 'stem:tomato' and key_words() == 'Skip the stems'
        fit.append(walk_fit())
        turn_to(12)
        turn_to(11)
        stem_words = [key_words()]
        # Closed with one plant measured: that size is dropped, and the app opens the walk again at the stems with the answers kept.
        walk_press('Close')
        to_walk()
        carry_ok = (house.locator('[data-hook="walk-house"]').inner_text() == 'Carry on' and 'You stopped at stems.' in house.inner_text()
                    and stem_kept() is None and plants_kept()[0] == '["1,1,curl,pale"]')
        tap(house.locator('[data-hook="walk-house"]'))
        carry_ok = carry_ok and walk_at() == 'stem:tomato'
        for mm in (12, 13, 15):
            turn_to(mm)
            walk_next()
            next_key.click()   # a double press answers for one plant only
            stem_words.append(key_words())
        stem_ok = stem_skip and stem_words == ['Next plant', 'Next plant', 'Done', 'Next'] and '13' in walk.locator('.np-wheel').get_attribute('aria-valuetext')
        walk_next()
        cherry_ok = walk_at() == 'look:cherry' and key_words() == 'Looks balanced' and stem_kept() == 13
        walk_next()
        plants_ok = plants_kept() == ['["1,1,curl,pale"]', '["1,0,"]'] and page.evaluate("""() => {
            const move = LRFFarmWeek.farmWeek(LRFApp.state.engine, '2027-06-28').weeks['g-house-a']?.move;
            return move?.kind === 'move' && move.first?.label === 'Warmer days';
        }""")
        # The rest of the house ends on what the walk said: a word a crop, and the find asked again numbered on its own bed.
        walk_on()
        house_sum = walk.locator('[data-hook="walk-sum"]')
        house_end = walk.evaluate("""d => ({
            words: [...d.querySelectorAll('.np-walk-sum dl > div')].map(x => x.innerText.split('\\n').filter(Boolean)),
            beds: [...d.querySelectorAll('.np-walk-beds > div')].map(x => [x.querySelector('b').textContent, [...x.querySelectorAll('em')].map(n => n.textContent)]),
            finds: [...d.querySelectorAll('.np-walk-sum li')].map(x => x.innerText.split('\\n').filter(Boolean)),
        })""") if house_sum.count() else {}
        house_end.update(page=walk_at(), key=key_words(), fit=walk_fit())
        tap(walk.locator('[data-hook="walk-change"]'))
        house_end['change'] = walk_at()
        walk_press('Close')
        page.locator('[data-hook="wf-walk"]').click()
        tap(house.locator('[data-hook="walk-house"]'))
        walk_on()
        walk_next()
        house_end['next'] = [walk_at(), 'House B' in walk.locator('.np-walk-top').inner_text()]
        check('A walked house ends on a word a crop, the move and its find numbered on bed 3, and its keys lead back to its answers or on to House B',
              house_end.get('words') == [['Full size', 'Lush'], ['Cherry', 'Balanced'], ['The move', 'Warmer days']]
              and dict(house_end['beds']) == {'Bed 1': [], 'Bed 2': [], 'Bed 3': ['1'], 'Bed 4': []}
              and house_end['finds'] == [['1', 'Leaf mold', 'Bed 3, middle']]
              and house_end['page'] == 'end' and house_end['key'] == 'Walk House B' and house_end['fit']
              and house_end['change'] == 'look:tomato' and house_end['next'][0] != 'end' and house_end['next'][1] and not errors, [house_end, errors])
        # From the start, the first page again with every answer as it was given.
        walk_press('Close')
        page.locator('[data-hook="wf-walk"]').click()
        walked_ok = 'Walked today.' in house.inner_text() and house.locator('[data-hook="walk-house"]').inner_text() == 'Change an answer'
        tap(house.locator('[data-hook="walk-house"]'))
        again = [walk_at() == 'look:tomato', walk.locator('[data-word="1"]').get_attribute('aria-pressed') == 'true', key_words() == 'Next']
        walk_next()
        again += [walk.locator('[data-word="curl"]').get_attribute('aria-pressed') == 'true', key_words() == 'Next']
        walk_next()
        again += [key_words() == 'Keep 13 mm']
        walk_next()
        again += [walk_at() == 'look:cherry', stem_kept() == 13]
        # Back at the stems, three new sizes save their own middle. A caliper reading that is no size on the wheel can be typed.
        tap(walk.locator('[data-hook="walk-back"]'))
        for mm in (12, 10):
            turn_to(mm)
            walk_next()
        walk_press('Type it')
        walk.locator('.np-walk-field input').fill('11.4')
        walk_next()
        walk_next()
        walk_next()
        again += [stem_kept() == 11.4]
        walk_press('Close')
        undone = []
        for _ in range(7):   # the problem still open and the week's move are each a step of their own
            page.evaluate('LRFApp.undo()')
            undone.append([stem_kept(), *plants_kept()])
        page.set_viewport_size({'width': 390, 'height': 844})
        lush, balanced = '["1,1,curl,pale"]', '["1,0,"]'
        check('House A is walked one question a page at 360x640: nothing moves under a press, stopping keeps the answers and Carry on opens the next question, '
              'the middle of three stems is kept, and one Undo takes back one page',
              start_ok and guard_ok and all(still) and all(fit) and signs_ok and carry_ok and stem_ok and cherry_ok and plants_ok and walked_ok and all(again)
              and undone[0] == [13, lush, balanced] and undone[-1] == [None, lush, '["none"]'] and not errors,
              [start_ok, guard_ok, still, fit, signs_ok, carry_ok, stem_ok, stem_words, cherry_ok, plants_ok, walked_ok, again, undone, errors])
        # Two finds on one walk: septoria in one bed, and thrips in two with a photo. Thrips are
        # opened again, changed, and taken back by Undo. A find never moves the feed.
        def feed_row():
            return page.evaluate("""() => JSON.stringify(LRFFarmWeek.farmWeek(LRFApp.state.engine, '2027-06-28').weeks['g-house-a']?.rows?.feed || null)""")
        def finds_kept():
            return page.evaluate("""() => Object.fromEntries(Object.values(LRFWalkLog.walks(LRFApp.state.plan.lrfNext.waterFeed, 'g-house-a')
                .find(w => w.date === '2027-06-28')?.problems || {}).map(r => [r.code, [r.severity, LRFWalkLog.placesOf(r).map(x => x.bedId + ' ' + x.spot), Boolean(r.photo && LRFThumbs.get(r.photo))]]))""")
        def codes_shown():
            seen = set()
            for group in ('pests', 'leaves', 'feed', 'fruit', 'stems'):
                tap(walk.locator(f'[data-group="{group}"]'))
                seen |= set(walk.locator('[data-problem]').evaluate_all('els => els.map(el => el.dataset.problem)'))
                if next_key.is_enabled():
                    walk_next()
                    seen |= set(walk.locator('[data-problem]').evaluate_all('els => els.map(el => el.dataset.problem)'))
                    tap(walk.locator('[data-hook="walk-back"]'))
                tap(walk.locator('[data-hook="walk-back"]'))
            return sorted(seen)
        def find_open(group, code):
            tap(walk.locator(f'[data-group="{group}"]'))
            tap(walk.locator(f'[data-problem="{code}"]'))
        def spot(bed, part):
            tap(walk.locator(f'[data-bed="{bed}"][data-spot="{part}"]'))
        feed_before = feed_row()
        page.set_viewport_size({'width': 360, 'height': 640})
        page.locator('[data-hook="wf-walk"]').click()
        tap(house.locator('[data-hook="walk-house"]'))
        walk_on('new')
        a_codes = codes_shown()
        find_open('leaves', 'septoria')
        fits = [walk_fit()]
        walk_next()
        before = walk_keys()
        walk_word('patches')
        fits += [walk_fit(), before == walk_keys()]
        walk_next()
        asked_where = key_words() == '- Touch the spot above'
        spot('house-a-2', 'back')
        fits += [walk_fit()]
        # A slide down the bed marks a longer stretch. The leaf sent to a lab is kept in the same save.
        ground = walk.locator('.np-bed-ground:has([data-bed="house-a-3"])').bounding_box()
        page.mouse.move(ground['x'] + ground['width'] / 2, ground['y'] + ground['height'] * 0.5)
        page.mouse.down()
        page.mouse.move(ground['x'] + ground['width'] / 2, ground['y'] + ground['height'] * 0.7)
        page.mouse.move(ground['x'] + ground['width'] / 2, ground['y'] + ground['height'] * 0.9)
        page.mouse.up()
        tap(walk.locator('[data-hook="walk-sample"]'))
        walk_next()
        walk.locator('[data-page="new"]').wait_for()
        sent = page.evaluate("LRFWalkLog.openSamples(LRFApp.state.plan.lrfNext.waterFeed, '2099-01-01').map(x => [x.kind, x.code])")
        find_open('pests', 'thrips')
        walk_next()
        walk_next()
        spot('house-a-2', 'back')
        spot('house-a-3', 'door')
        walk.locator('input[type=file]').set_input_files(Path(sys.argv[1]) / 'pictures/find-t-thrips.webp')
        walk.locator('[data-hook="walk-photo"][aria-pressed="true"]').wait_for()
        walk_next()
        walk.locator('[data-page="new"]').wait_for()
        two_kept = finds_kept()
        thrips = ['few', ['house-a-2 back', 'house-a-3 door'], True]
        find_open('pests', 'thrips')
        walk_next()
        walk_word('patches')
        walk_next()
        spot('house-a-3', 'door')
        walk_next()
        walk.locator('[data-page="new"]').wait_for()
        changed = finds_kept()
        feed_same = feed_row() == feed_before and feed_before != 'null'
        walk_press('Close')
        page.evaluate('LRFApp.undo()')
        change_undone = finds_kept()
        page.evaluate('LRFApp.undo()')
        find_undone = finds_kept()
        page.locator('[data-hook="wf-walk"]').click()
        tap(walk.locator('.np-walk-house[data-garden="g-house-b"] [data-hook="walk-house"]'))
        walk_on('new')
        b_codes = codes_shown()
        walk_press('Close')
        page.set_viewport_size({'width': 390, 'height': 844})
        septoria = {'septoria': ['patches', ['house-a-2 back', 'house-a-3 door', 'house-a-3 middle'], False]}
        codes_ok = page.evaluate("""([a, b]) => {
            const P = LRFCore.PROBLEMS, crops = code => P[code].crops || [];
            return [...a, ...b].every(code => P[code]) && a.length > 20 && b.length > 20
                && b.every(code => !crops(code).length || crops(code).some(c => c !== 'tomato' && c !== 'cherry'));
        }""", [a_codes, b_codes])
        check('Anything new keeps two finds with their beds and a photo, opens one again to change it, Undo takes back one save at a time, '
              'the feed stays as it was, and House B lists nothing only tomatoes get',
              all(fits) and asked_where and sent == [['disease', 'septoria']] and two_kept == {**septoria, 'thrips': thrips}
              and changed == {**septoria, 'thrips': ['patches', ['house-a-2 back'], True]}
              and change_undone == two_kept and find_undone == septoria and feed_same and codes_ok and not errors,
              [fits, asked_where, sent, two_kept, changed, change_undone, find_undone, feed_same, codes_ok, a_codes, b_codes, errors])
        page.evaluate('LRFApp.undo()')
        page.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const gardenId = 'g-house-a';
            const bedId = 'house-a-3';
            const east = { id: 'east', name: 'Full size', gardenId, beds: [bedId], rate: 1 };
            const p = { id: 'p', gardenId, bedId, spot: 'middle', gateway: 'Barn', channel: 'soil_ch1', startAt: at(1, 6) };
            LRFApp.saveWaterFeed({ zones: { east }, probePlacements: { p },
                soil: { r1: { ...p, id: 'r1', at: at(8, 12), kind: 'soilmoisture', value: 21 } } }, 'Unmarked soil meter');
        }""")
        water(page, 'This week')
        unmarked_note = page.locator('[data-hook="wf-meter-rise-off"]')
        shown_unmarked = unmarked_note.is_visible() and 'marked full and refill point' in unmarked_note.inner_text()
        page.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const b = LRFApp.state.plan.lrfNext.waterFeed;
            const p = { ...b.probePlacements.p, marks: { full: { reading: 27, at: at(1, 8) }, refill: { reading: 17, at: at(1, 9) } } };
            LRFApp.saveWaterFeed({ ...b, probePlacements: { ...b.probePlacements, p } }, 'Mark meter full and refill');
        }""")
        check('Water shows a quiet note while a placed soil meter is unmarked and clears it once marked full and refill point',
              shown_unmarked and unmarked_note.count() == 0 and not errors,
              {'shown_unmarked': shown_unmarked, 'after_count': unmarked_note.count(), 'errors': errors})
        # #904: card, map corner, primary chart, and Why follow active signs across normal/low/pre-repair fills, weak meter, true measured/estimated draws, and confirmed splits (1440 and 390 px)
        p904 = browser.new_page(viewport={'width': 1440, 'height': 900}, timezone_id='UTC')
        p904.on('pageerror', lambda err: errors.append(str(err)))
        p904.goto(f'http://127.0.0.1:{server.server_port}/')
        p904.wait_for_function('window.LRFApp?.state.ready')
        p904.clock.set_fixed_time('2027-05-13T14:00:00Z')
        def read_leak_view(width):
            p904.set_viewport_size({'width': width, 'height': 900 if width >= 1000 else 844})
            want_phone = 'true' if width < 700 else 'false'
            p904.wait_for_function(f"document.body.classList.contains('phone') === {want_phone}")
            if width < 700:
                p904.evaluate("LRFApp.setView('sow')")
            water(p904, 'This week')
            p904.locator('[data-hook=ww-see-leak]').click()
            mk = p904.locator('[data-hook="wf-leak-marker"]').first
            mk.wait_for()
            mk.click()
            card_top = p904.locator('[data-hook="wf-leak-card"] > .lk-pair:not(.lk-reasons)')
            card_txt = card_top.locator('> div').first.inner_text()
            corner_txt = p904.locator('[data-hook="wf-leak-corner"]').inner_text()
            chart_loc = card_top.locator('svg[role="img"]')
            chart_aria = chart_loc.first.get_attribute('aria-label') if chart_loc.count() else ''
            red_marks = chart_loc.first.locator('[fill="#d92d20"]').count() if chart_loc.count() else 0
            why_btn = p904.locator('[data-hook="wf-leak-why"]')
            if why_btn.get_attribute('aria-expanded') == 'false':
                why_btn.click()
            signs_el = p904.locator('[data-hook="wf-leak-signs"]')
            hits = [el.inner_text().splitlines()[0] for el in signs_el.locator('li.lk-hit').all()]
            why_txt = signs_el.inner_text()
            needs_txt = p904.locator('[data-hook="wf-needs"]').inner_text()
            fits = p904.evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1')
            return {'card': card_txt, 'corner': corner_txt, 'chart': chart_aria, 'red': red_marks, 'hits': hits, 'why': why_txt, 'needs': needs_txt, 'fits': fits}
        # 1) Normal 100% fill + 12-point rise -> leads with bed meter at 1440 and 390 px
        p904.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const gardenId = 'g-house-a', bedId = 'house-a-3';
            const east = { id: 'east', name: 'Full size', gardenId, beds: [bedId], rate: 1 };
            const p = { id: 'p', gardenId, bedId, spot: 'middle', gateway: 'Barn', channel: 'soil_ch1', startAt: at(1, 6) };
            const reports = {};
            for (let day = 1; day <= 7; day++) {
                reports['f'+day] = { id: 'f'+day, job: 'f'+day, kind: 'refill', at: at(day, 9), entered: at(day, 9), tankId: 'd', gallons: 20, ratio: 50, remainder: 19 };
                if (day < 7) reports['r'+day] = LRFWaterFeed.run(east, { id: 'r'+day, status: 'Completed', at: at(day, 12), entered: at(day, 13), elapsed: 50, planned: 50 });
            }
            LRFApp.saveWaterFeed({ zones: { east }, reports, fedBy: { ['garden:'+gardenId]: 'd' },
                dosatrons: { d: { id: 'd', name: 'Tank', ratio: 50, tanks: { a: { gallons: 20 } } } },
                probePlacements: { p }, soil: {
                    a: { ...p, id: 'a', at: at(8, 12), kind: 'soilmoisture', pctUsable: 50 },
                    b: { ...p, id: 'b', at: at(8, 17), kind: 'soilmoisture', pctUsable: 62 }
                } }, 'Normal 100 fill + meter rise');
        }""")
        n1440, n390 = read_leak_view(1440), read_leak_view(390)
        check('Normal 100% stock draw plus 12-point bed-meter rise leads with the bed meter at 1440 and 390 px',
              all('+12 points' in v['card'] and '+12 points' in v['corner']
                  and '100%' not in v['card'] and '100%' not in v['corner']
                  and 'Bed 3, middle meter' in v['chart'] and 'Stock drawn' not in v['chart']
                  and v['hits'] == ['Rise with no run'] and '100% of what its minutes allow' not in v['why']
                  and v['fits'] for v in (n1440, n390)) and not errors,
              {'n1440': n1440, 'n390': n390, 'errors': errors})
        # 2) Low 60% fill + 12-point rise (single zone hits Why blockage; shared injector keeps blockage task on first zone in Needs you)
        p904.evaluate("""() => {
            const b = LRFApp.state.plan.lrfNext.waterFeed;
            LRFApp.saveWaterFeed({ ...b, reports: { ...b.reports, f7: { ...b.reports.f7, remainder: 19.4 } } }, 'Low 60 fill + meter rise');
        }""")
        low1440, low390 = read_leak_view(1440), read_leak_view(390)
        p904.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const gardenId = 'g-house-a';
            const east = { id: 'east', name: 'Full size', gardenId, beds: ['house-a-2'], rate: 1 };
            const west = { id: 'west', name: 'Cherry line', gardenId, beds: ['house-a-3'], rate: 1 };
            const p = { id: 'p', gardenId, bedId: 'house-a-3', spot: 'middle', gateway: 'Barn', channel: 'soil_ch1', startAt: at(1, 6) };
            const reports = {};
            for (let day = 1; day <= 7; day++) {
                reports['f'+day] = { id: 'f'+day, job: 'f'+day, kind: 'refill', at: at(day, 9), entered: at(day, 9), tankId: 'd', gallons: 20, ratio: 50, remainder: day === 7 ? 19.4 : 19 };
                if (day < 7) reports['r'+day] = LRFWaterFeed.run(east, { id: 'r'+day, status: 'Completed', at: at(day, 12), entered: at(day, 13), elapsed: 50, planned: 50 });
            }
            LRFApp.saveWaterFeed({ zones: { east, west }, reports, fedBy: { ['garden:'+gardenId]: 'd' },
                dosatrons: { d: { id: 'd', name: 'Tank', ratio: 50, tanks: { a: { gallons: 20 } } } },
                probePlacements: { p }, soil: {
                    a: { ...p, id: 'a', at: at(8, 12), kind: 'soilmoisture', pctUsable: 50 },
                    b: { ...p, id: 'b', at: at(8, 17), kind: 'soilmoisture', pctUsable: 62 }
                } }, 'Shared injector low fill + west meter rise');
        }""")
        shared_low = read_leak_view(1440)
        check('Low 60% fill plus meter rise leads with the bed meter, marks Why blockage only for a listed zone, and keeps shared-injector blockage in Needs you',
              all('+12 points' in v['card'] and '+12 points' in v['corner']
                  and '60%' not in v['card'] and '60%' not in v['corner']
                  and 'Bed 3, middle meter' in v['chart']
                  and v['hits'] == ['Rise with no run', 'Less than its minutes allow']
                  and '60% of what its minutes allow' in v['why'] and v['fits'] for v in (low1440, low390))
              and '+12 points' in shared_low['card'] and '60%' not in shared_low['card']
              and shared_low['hits'] == ['Rise with no run']
              and 'Full size · Less than its minutes allow' in shared_low['needs'] and not errors,
              {'low1440': low1440, 'shared_low': shared_low, 'errors': errors})
        # 3) Stale 141% fill before completed repair + new 12-point rise -> leads with bed meter, never highlights or prints stale 141%
        p904.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const gardenId = 'g-house-a', bedId = 'house-a-3';
            const east = { id: 'east', name: 'Full size', gardenId, beds: [bedId], rate: 1 };
            const p = { id: 'p', gardenId, bedId, spot: 'middle', gateway: 'Barn', channel: 'soil_ch1', startAt: at(1, 6) };
            const reports = {};
            for (let day = 1; day <= 7; day++) {
                reports['f'+day] = { id: 'f'+day, job: 'f'+day, kind: 'refill', at: at(day, 9), entered: at(day, 9), tankId: 'd', gallons: 20, ratio: 50, remainder: day === 7 ? 18.59 : 19 };
                if (day < 7) reports['r'+day] = LRFWaterFeed.run(east, { id: 'r'+day, status: 'Completed', at: at(day, 12), entered: at(day, 13), elapsed: 50, planned: 50 });
            }
            const walks = { w1: { id: 'w1', gardenId, date: '2027-05-08', leaks: { l1: { zoneId: 'east', bedId, spot: 'middle', kind: 'tape', result: 'found', foundAt: at(8, 10), fixedAt: at(10, 10) } } } };
            LRFApp.saveWaterFeed({ zones: { east }, reports, walks, fedBy: { ['garden:'+gardenId]: 'd' },
                dosatrons: { d: { id: 'd', name: 'Tank', ratio: 50, tanks: { a: { gallons: 20 } } } },
                probePlacements: { p }, soil: {
                    a: { ...p, id: 'a', at: at(12, 12), kind: 'soilmoisture', pctUsable: 50 },
                    b: { ...p, id: 'b', at: at(12, 17), kind: 'soilmoisture', pctUsable: 62 }
                } }, 'Old 141 fill repaired + new meter rise');
        }""")
        rep1440, rep390 = read_leak_view(1440), read_leak_view(390)
        check('Post-repair 12-point meter rise leads with the bed meter and never shows the old 141% fill as active',
              all('+12 points' in v['card'] and '+12 points' in v['corner']
                  and '141%' not in v['card'] and '141%' not in v['corner']
                  and '141%' not in v['why'] and 'Bed 3, middle meter' in v['chart']
                  and v['hits'] == ['Rise with no run'] and v['fits'] for v in (rep1440, rep390)) and not errors,
              {'rep1440': rep1440, 'rep390': rep390, 'errors': errors})
        # 4) Weak meter response with normal 100% fill -> leads with weak meter sign
        p904.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const gardenId = 'g-house-a', bedId = 'house-a-3';
            const east = { id: 'east', name: 'Full size', gardenId, beds: [bedId], rate: 1 };
            const p = { id: 'p', gardenId, bedId, spot: 'middle', gateway: 'Barn', channel: 'soil_ch1', startAt: at(1, 6) };
            const reports = {};
            const soil = {};
            for (let day = 1; day <= 7; day++) {
                reports['f'+day] = { id: 'f'+day, job: 'f'+day, kind: 'refill', at: at(day, 9), entered: at(day, 9), tankId: 'd', gallons: 20, ratio: 50, remainder: 19 };
                if (day < 7) reports['r'+day] = LRFWaterFeed.run(east, { id: 'r'+day, status: 'Completed', at: at(day, 12), entered: at(day, 13), elapsed: 50, planned: 50 });
                if (day < 7) {
                    const gain = day <= 4 ? 12 : 1;
                    soil['sb'+day] = { ...p, id: 'sb'+day, at: at(day, 11), kind: 'soilmoisture', pctUsable: 60 };
                    soil['sa'+day] = { ...p, id: 'sa'+day, at: at(day, 14), kind: 'soilmoisture', pctUsable: 60 + gain };
                }
            }
            LRFApp.saveWaterFeed({ zones: { east }, reports, fedBy: { ['garden:'+gardenId]: 'd' },
                dosatrons: { d: { id: 'd', name: 'Tank', ratio: 50, tanks: { a: { gallons: 20 } } } },
                probePlacements: { p }, soil }, 'Normal fill + weak meter response');
        }""")
        weak1440, weak390 = read_leak_view(1440), read_leak_view(390)
        check('Weak bed-meter response with a normal fill leads with the bed meter at 1440 and 390 px',
              all('+1 points' in v['card'] and 'Two runs with less than a third of the usual rise' in v['card']
                  and '100%' not in v['card'] and 'Bed 3, middle meter' in v['chart']
                  and v['hits'] == ['Run with no rise'] and v['fits'] for v in (weak1440, weak390)) and not errors,
              {'weak1440': weak1440, 'weak390': weak390, 'errors': errors})
        # 5) True measured flow-meter draw, true estimated stock draw, and confirmed split still lead accurately
        p904.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const gardenId = 'g-house-a', bedId = 'house-a-3';
            const east = { id: 'east', name: 'Full size', gardenId, beds: [bedId], rate: 1 };
            const reports = {};
            for (let day = 1; day <= 6; day++) {
                reports['r'+day] = LRFWaterFeed.run(east, { id: 'r'+day, status: 'Completed', at: at(day, 12), entered: at(day, 13), elapsed: 50, planned: 50, meter: day === 6 ? 70 : 50 });
            }
            LRFApp.saveWaterFeed({ zones: { east }, reports }, 'True measured flow-meter draw');
        }""")
        meas1440 = read_leak_view(1440)
        p904.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const gardenId = 'g-house-a', bedId = 'house-a-3';
            const east = { id: 'east', name: 'Full size', gardenId, beds: [bedId], rate: 1 };
            const reports = {};
            for (let day = 1; day <= 7; day++) {
                reports['f'+day] = { id: 'f'+day, job: 'f'+day, kind: 'refill', at: at(day, 9), entered: at(day, 9), tankId: 'd', gallons: 20, ratio: 50, remainder: day === 7 ? 18.59 : 19 };
                if (day < 7) reports['r'+day] = LRFWaterFeed.run(east, { id: 'r'+day, status: 'Completed', at: at(day, 12), entered: at(day, 13), elapsed: 50, planned: 50 });
            }
            LRFApp.saveWaterFeed({ zones: { east }, reports, fedBy: { ['garden:'+gardenId]: 'd' },
                dosatrons: { d: { id: 'd', name: 'Tank', ratio: 50, tanks: { a: { gallons: 20 } } } } }, 'True estimated stock draw');
        }""")
        est1440 = read_leak_view(1440)
        p904.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const b = LRFApp.state.plan.lrfNext.waterFeed;
            const walks = { w1: { id: 'w1', gardenId: 'g-house-a', date: '2027-05-08', leaks: { l1: { zoneId: 'east', bedId: 'house-a-3', spot: 'middle', kind: 'tape', result: 'found', foundAt: at(8, 10) } } } };
            LRFApp.saveWaterFeed({ ...b, walks }, 'Confirmed split with draw');
        }""")
        split1440 = read_leak_view(1440)
        check('True measured and estimated draws keep their kept charts and labels, and a confirmed split still leads with Not counted',
              '70 gal' in meas1440['card'] and 'Measured' in meas1440['card']
              and 'Measured gallons per run' in meas1440['chart'] and meas1440['red'] == 1
              and meas1440['hits'] == ['More than its minutes allow']
              and '141%' in est1440['card'] and 'estimated' in est1440['card']
              and 'Stock drawn at each fill' in est1440['chart'] and est1440['red'] == 1
              and est1440['hits'] == ['More than its minutes allow']
              and 'Not counted' in split1440['card'] and 'Not counted' in split1440['corner'] and not errors,
              {'meas1440': meas1440, 'est1440': est1440, 'split1440': split1440, 'errors': errors})
        p904.close()
        # #910: on a 390x844 phone, joining an empty friend farm (/f/<slug>) removes owner-only Greenhouses
        # and Water and feed cards from Tasks immediately, without clobbering Tasks on routine sync polls.
        phone_ctx = browser.new_context(viewport={'width': 390, 'height': 844}, timezone_id='UTC')
        phone_join = phone_ctx.new_page()
        phone_join.on('pageerror', lambda err: errors.append(str(err)))
        phone_join.route('**/data/plan-info.json', lambda r: r.fulfill(status=404, body=''))
        def handle_friend_sync(route):
            req = route.request
            cors = {
                'access-control-allow-origin': '*',
                'access-control-allow-methods': 'GET, POST, PUT, DELETE, OPTIONS',
                'access-control-allow-headers': 'content-type, authorization, x-lrf-meta',
            }
            if req.method == 'OPTIONS':
                return route.fulfill(status=204, headers=cors)
            if req.url.endswith('/login'):
                return route.fulfill(status=200, content_type='application/json', headers=cors, body=json.dumps({'token': 'tok-cedar'}))
            if req.url.endswith('/state'):
                return route.fulfill(status=200, content_type='application/json', headers=cors, body=json.dumps({'plan': None, 'files': {}}))
            return route.fulfill(status=404, headers=cors, body='{}')
        phone_join.route('http://127.0.0.1:9/**', handle_friend_sync)
        invite_tok = base64.urlsafe_b64encode(json.dumps({
            'v': 1, 'u': 'http://127.0.0.1:9/f/cedar', 'k': 'cedar-pass', 'n': 'Cedar Farm'
        }).encode('utf-8')).decode('ascii').rstrip('=')
        phone_join.goto(f'http://127.0.0.1:{server.server_port}/#join={invite_tok}')
        phone_join.wait_for_function('window.LRFApp?.state.ready')
        join_btn = phone_join.get_by_role('button', name='Join', exact=True)
        join_btn.wait_for()
        phone_cards = """() => ({
            view: LRFApp.state.view,
            phone: document.body.classList.contains('phone'),
            friend: LRFApp.friendsFarm(),
            water: LRFApp.feature('water'),
            climate: LRFApp.feature('climate'),
            wf: document.querySelectorAll('#swWrap [data-hook="wf-tasks"]').length,
        })"""
        before_join = phone_join.evaluate(phone_cards)
        join_btn.click()
        phone_join.wait_for_function("LRFApp.friendsFarm() && LRFApp.syncInfo().status === 'empty'")
        after_join_before_cancel = phone_join.evaluate(phone_cards)
        start_cancel = phone_join.locator('[data-hook="start-dialog"] button:has-text("Cancel")')
        if start_cancel.is_visible():
            start_cancel.click()
        after_cancel = phone_join.evaluate(phone_cards)
        phone_join.evaluate("() => { const h2 = document.querySelector('#swWrap h1'); if (h2) h2._keep910 = true; }")
        phone_join.evaluate("() => LRFApp.sync().run('poll')")
        same_heading = phone_join.evaluate("() => Boolean(document.querySelector('#swWrap h1')?._keep910)")
        phone_join.evaluate("() => LRFApp.sync().disconnect()")
        after_disconnect = phone_join.evaluate(phone_cards)
        check('On a 390 px phone, joining a friend’s farm removes the owner’s Water and feed from Today at once without redrawing on routine sync polls',
              before_join == {'view': 'sow', 'phone': True, 'friend': False, 'water': True, 'climate': True, 'wf': 1}
              and after_join_before_cancel == {'view': 'sow', 'phone': True, 'friend': True, 'water': False, 'climate': False, 'wf': 0}
              and after_cancel == {'view': 'sow', 'phone': True, 'friend': True, 'water': False, 'climate': False, 'wf': 0}
              and same_heading is True
              and after_disconnect == {'view': 'sow', 'phone': True, 'friend': False, 'water': True, 'climate': True, 'wf': 1}
              and not errors,
              {'before': before_join, 'afterJoin': after_join_before_cancel, 'afterCancel': after_cancel, 'sameHeading': same_heading, 'afterDisconnect': after_disconnect, 'errors': errors})
        phone_ctx.close()
        # #760: visible Run started at, Ended now back-calculation, 11:40 am – noon preview, controller matching, midnight flow/feed, and fall-back DST
        ny_ctx = browser.new_context(viewport={'width': 390, 'height': 844}, timezone_id='America/New_York')
        ny_page = ny_ctx.new_page()
        ny_page.on('pageerror', lambda err: errors.append(str(err)))
        ny_page.clock.set_fixed_time(f'{year}-06-25T16:00:00Z')
        ny_page.goto(f'http://127.0.0.1:{server.server_port}/')
        ny_page.wait_for_function('window.LRFApp?.state.ready')
        setup_760 = ny_page.evaluate("""() => {
            LRFApp.setFeature('water', true);
            const plan = LRFApp.state.plan;
            const g = plan.gardens.find(x => x.active !== false && plan.beds.some(b => b.gardenId === x.id && b.active !== false && !LRFApp.state.engine.isPool(b)));
            const beds = plan.beds.filter(b => b.gardenId === g.id && b.active !== false && !LRFApp.state.engine.isPool(b));
            const b1 = beds[0];
            const W = LRFWaterFeed, D = LRFDosatrons;
            let b = {};
            b = W.put(b, 'zones', { id: 'z760-a', gardenId: g.id, name: 'House zone A', beds: [b1.id], rate: 2 });
            b = W.put(b, 'zones', { id: 'z760-b', gardenId: g.id, name: 'House zone B', beds: [b1.id], rate: 2 });
            b = W.put(b, 'products', W.product('p760', { name: 'Blend 760', bag: 25, n: 10 }));
            b = D.save(b, 'd760', { name: 'Dosatron 760', productId: 'p760', ppm: 100, ratio: 100, tanks: { a: { gallons: 5 } } });
            b = D.feedPlace(b, 'garden', g.id, 'd760');
            // Pre-seed a controller report on zone B for controller-first arrival test
            const hwB = { ...W.run(b.zones['z760-b'], { id: 'hw:760b:1', at: LRFApp.planYear() + '-06-25T15:40:00.000Z', entered: LRFApp.planYear() + '-06-25T16:00:00.000Z', elapsed: 20, status: 'Completed', source: 'Controller record' }), job: JSON.stringify(['z760-b', LRFApp.planYear() + '-06-25T15:40:00.000Z', 'hw']) };
            b = W.put(b, 'reports', hwB);
            LRFApp.saveWaterFeed(b, 'Setup 760');
            return { gardenId: g.id, bedId: b1.id };
        }""")
        ny_page.locator('[data-hook=wf-phone-run]').click()
        ny_dlg = ny_page.get_by_role('dialog')
        ny_dlg.get_by_label('Garden watered').select_option(setup_760['gardenId'])
        ny_dlg.get_by_label('Irrigation zone').select_option('z760-a')
        start_vis_on_open = ny_dlg.get_by_label('Run started at').is_visible()
        start_val_on_open = ny_dlg.get_by_label('Run started at').input_value()
        ended_hidden_initial = not ny_dlg.locator('[data-hook="wf-ended-now"]').is_visible()
        ny_dlg.get_by_label('Metered gallons').fill('40')
        ended_hidden_gallons = not ny_dlg.locator('[data-hook="wf-ended-now"]').is_visible()
        preview_gallons = ny_dlg.locator('[data-hook="wf-run-preview"]').inner_text()
        ny_dlg.get_by_label('Metered gallons').fill('')
        ny_dlg.get_by_text('Use actual minutes', exact=True).click()
        ny_dlg.get_by_label('Actual minutes').fill('20')
        start_unchanged_before_tap = ny_dlg.get_by_label('Run started at').input_value() == f'{year}-06-25T12:00'
        ended_btn = ny_dlg.locator('[data-hook="wf-ended-now"]')
        ended_vis_completed = ended_btn.is_visible()
        ended_height_390 = ended_btn.bounding_box()['height'] if ended_vis_completed else 0
        no_overflow_390 = ny_page.evaluate('document.documentElement.scrollWidth === document.documentElement.clientWidth')
        ny_page.set_viewport_size({'width': 430, 'height': 932})
        no_overflow_430 = ny_page.evaluate('document.documentElement.scrollWidth === document.documentElement.clientWidth')
        ny_page.set_viewport_size({'width': 390, 'height': 844})
        ny_dlg.get_by_text('Time, status and controller details', exact=True).click()
        ny_dlg.get_by_label('Run status', exact=True).select_option('Interrupted')
        ended_hidden_interrupted = not ended_btn.is_visible()
        ny_dlg.get_by_label('Run status', exact=True).select_option('Skipped')
        ended_hidden_skipped = not ended_btn.is_visible()
        ny_dlg.get_by_label('Run status', exact=True).select_option('Completed')
        if ended_btn.is_visible():
            ended_btn.click()
        start_after_tap = ny_dlg.get_by_label('Run started at').input_value()
        preview_after_tap = ny_dlg.locator('[data-hook="wf-run-preview"]').inner_text()
        feed_kept_same_day = 'Dosatron 760' in ny_dlg.inner_text()
        ny_dlg.get_by_role('button', name='Save watering', exact=True).click()
        ny_page.wait_for_function("!document.querySelector('dialog[open]')")
        # Manual-first: add matching controller report for zone A, then reload
        after_manual_first = ny_page.evaluate("""() => {
            const W = LRFWaterFeed, b = LRFApp.state.plan.lrfNext.waterFeed;
            const m = Object.values(b.reports).find(r => r.zoneId === 'z760-a' && !String(r.id).startsWith('hw:'));
            const hwA = { ...W.run(b.zones['z760-a'], { id: 'hw:760a:1', at: LRFApp.planYear() + '-06-25T15:40:00.000Z', entered: LRFApp.planYear() + '-06-25T16:00:00.000Z', elapsed: 20, status: 'Completed', source: 'Controller record' }), job: JSON.stringify(['z760-a', LRFApp.planYear() + '-06-25T15:40:00.000Z', 'hw']) };
            const b2 = W.put(b, 'reports', hwA);
            LRFApp.saveWaterFeed(b2, 'Add hwA');
            const gsA = W.groups(b2, 'run').filter(g => g.chosen.zoneId === 'z760-a');
            const sumA = W.runSummary(gsA);
            return { at: m?.at, entered: m?.entered, started: sumA.started, minutes: sumA.minutes };
        }""")
        ny_page.reload()
        ny_page.wait_for_function('window.LRFApp?.state.ready')
        reloaded_at = ny_page.evaluate("Object.values(LRFApp.state.plan.lrfNext.waterFeed.reports).find(r => r.zoneId === 'z760-a' && !String(r.id).startsWith('hw:'))?.at")
        # Controller-first: zone B already has hw:760b:1 at 15:40Z; record manual at noon with Ended now
        ny_page.locator('[data-hook=wf-phone-run]').click()
        ny_dlg = ny_page.get_by_role('dialog')
        ny_dlg.get_by_label('Garden watered').select_option(setup_760['gardenId'])
        ny_dlg.get_by_label('Irrigation zone').select_option('z760-b')
        ny_dlg.get_by_text('Use actual minutes', exact=True).click()
        ny_dlg.get_by_label('Actual minutes').fill('20')
        if ny_dlg.locator('[data-hook="wf-ended-now"]').is_visible():
            ny_dlg.locator('[data-hook="wf-ended-now"]').click()
        ny_dlg.get_by_role('button', name='Save watering', exact=True).click()
        ny_page.wait_for_function("!document.querySelector('dialog[open]')")
        after_ctrl_first = ny_page.evaluate("""() => {
            const W = LRFWaterFeed, b = LRFApp.state.plan.lrfNext.waterFeed;
            const gsB = W.groups(b, 'run').filter(g => g.chosen.zoneId === 'z760-b');
            const sumB = W.runSummary(gsB);
            return { groups: gsB.length, started: sumB.started, minutes: sumB.minutes, reviews: sumB.reviews.length };
        }""")
        check('Record watering shows editable start, offers Ended now only for Completed runs with duration, previews 11:40 am – noon, keeps entry time distinct, and deduplicates controller runs in both arrival orders',
              start_vis_on_open and start_val_on_open == f'{year}-06-25T12:00'
              and ended_hidden_initial and ended_hidden_gallons and '–' not in preview_gallons
              and start_unchanged_before_tap and ended_vis_completed and ended_height_390 >= 44
              and no_overflow_390 and no_overflow_430
              and ended_hidden_interrupted and ended_hidden_skipped
              and start_after_tap == f'{year}-06-25T11:40'
              and '11:40 am \u2013 noon' in preview_after_tap and feed_kept_same_day
              and after_manual_first == {'at': f'{year}-06-25T15:40:00.000Z', 'entered': f'{year}-06-25T16:00:00.000Z', 'started': 1, 'minutes': 20}
              and reloaded_at == f'{year}-06-25T15:40:00.000Z'
              and after_ctrl_first == {'groups': 1, 'started': 1, 'minutes': 20, 'reviews': 0}
              and not errors,
              {'start_vis_on_open': start_vis_on_open, 'ended_height_390': ended_height_390,
               'start_after_tap': start_after_tap, 'preview_after_tap': preview_after_tap,
               'after_manual_first': after_manual_first, 'reloaded_at': reloaded_at,
               'after_ctrl_first': after_ctrl_first, 'errors': errors})
        # Deliberate retrospective start time preserved, crossing midnight updates date-dependent flow & feed defaults, and fall-back DST preserves exact EST instant
        ny_page.locator('[data-hook=wf-phone-run]').click()
        ny_dlg = ny_page.get_by_role('dialog')
        ny_dlg.get_by_label('Garden watered').select_option(setup_760['gardenId'])
        ny_dlg.get_by_label('Irrigation zone').select_option('z760-a')
        ny_dlg.get_by_label('Run started at').fill(f'{year}-06-24T08:00')
        ny_dlg.get_by_text('Use actual minutes', exact=True).click()
        ny_dlg.get_by_label('Actual minutes').fill('20')
        retro_kept = ny_dlg.get_by_label('Run started at').input_value() == f'{year}-06-24T08:00'
        retro_preview = ny_dlg.locator('[data-hook="wf-run-preview"]').inner_text()
        ny_dlg.get_by_role('button', name='Cancel', exact=True).click()
        # Crossing midnight (00:10 am EDT -> 11:50 pm previous day): date-dependent feed default drops to 'choose what ran'
        ny_page.clock.set_fixed_time(f'{year}-06-26T04:10:00Z')
        ny_page.locator('[data-hook=wf-phone-run]').click()
        ny_dlg = ny_page.get_by_role('dialog')
        ny_dlg.get_by_label('Garden watered').select_option(setup_760['gardenId'])
        ny_dlg.get_by_label('Irrigation zone').select_option('z760-a')
        feed_before_midnight = 'Dosatron 760' in ny_dlg.inner_text()
        ny_dlg.get_by_text('Use actual minutes', exact=True).click()
        ny_dlg.get_by_label('Actual minutes').fill('20')
        ny_dlg.locator('[data-hook="wf-ended-now"]').click()
        midnight_start = ny_dlg.get_by_label('Run started at').input_value()
        midnight_preview = ny_dlg.locator('[data-hook="wf-run-preview"]').inner_text()
        midnight_asks_feed = ny_dlg.get_by_label('Dosatron used').input_value() == '' and 'choose what ran' in ny_dlg.inner_text()
        ny_dlg.get_by_role('button', name='Cancel', exact=True).click()
        # Date-dependent drip-tape flow across midnight: on a bed's first planting day (00:10 am EDT), rate is offered; tapping Ended now (20 min -> 11:50 pm previous day) switches to Nothing was planted
        tape_midnight = ny_page.evaluate("""() => {
            const plan = LRFApp.state.plan, eng = LRFApp.state.engine, W = LRFWaterFeed;
            const y = LRFApp.planYear();
            let picked = null;
            for (const b of plan.beds) {
                if (b.active === false || !eng.isSoilBed(b) || eng.isPool(b)) continue;
                const g = plan.gardens.find(x => x.id === b.gardenId && x.active !== false);
                if (!g) continue;
                const ps = eng.plantingsIn(b.id).map(p => ({ p, r: eng.calc(p), from: +eng.occupancyFrom(p, eng.calc(p)) })).filter(o => o.r && Number.isFinite(o.from)).sort((a, c) => a.from - c.from);
                if (!ps.length) continue;
                const d = new Date(ps[0].from);
                const first = LRFEngine.d2s(d);
                if (first < y + '-04-01' || first > y + '-10-15') continue;
                const beforeDay = W.zoneFlowOn(eng, { beds: [b.id] }, 0.34, new Date(+d - 86400000));
                if (beforeDay.gpm == null) {
                    LRFApp.updatePlanting(ps[0].p.id, { tapeLines: 2, tapeLinesAt: y + '-03-01T10:00:00.000Z' }, 'Set tape lines');
                    const onDay = W.zoneFlowOn(LRFApp.state.engine, { beds: [b.id] }, 0.34, d);
                    if (onDay.gpm != null) {
                        picked = { gardenId: g.id, bedId: b.id, date: first };
                        break;
                    }
                }
            }
            if (!picked) return null;
            let bk = LRFApp.state.plan.lrfNext.waterFeed || {};
            bk = W.put(bk, 'zones', { id: 'z760-tape', gardenId: picked.gardenId, name: 'Tape midnight zone', beds: [picked.bedId], rate: 1 });
            bk = { ...bk, setups: { ...(bk.setups || {}), [picked.gardenId]: { tape: 'fc-12-034' } } };
            LRFApp.saveWaterFeed(bk, 'Setup 760 tape');
            return picked;
        }""")
        tape_flow_switched = False
        if tape_midnight:
            ny_page.clock.set_fixed_time(f"{tape_midnight['date']}T04:10:00Z")
            ny_page.reload()
            ny_page.wait_for_function('window.LRFApp?.state.ready')
            ny_page.locator('[data-hook=wf-phone-run]').click()
            ny_dlg = ny_page.get_by_role('dialog')
            ny_dlg.get_by_label('Garden watered').select_option(tape_midnight['gardenId'])
            ny_dlg.get_by_label('Irrigation zone').select_option('z760-tape')
            ny_dlg.get_by_text('Use actual minutes', exact=True).click()
            rate_on_day = ny_dlg.locator('[data-hook="wf-run-rate"]').is_visible()
            ny_dlg.get_by_label('Actual minutes').fill('20')
            ny_dlg.locator('[data-hook="wf-ended-now"]').click()
            rate_prev_day_hidden = not ny_dlg.locator('[data-hook="wf-run-rate"]').is_visible()
            flow_prev_day_note = ny_dlg.locator('[data-hook="wf-run-flow"]').inner_text()
            tape_flow_switched = rate_on_day and rate_prev_day_hidden and 'Nothing was planted' in flow_prev_day_note
            ny_dlg.get_by_role('button', name='Cancel', exact=True).click()
        # Fall-back DST (Nov 7 01:55 am EST = 06:55Z, 20 min -> 01:35 am EST = 06:35Z, NOT 05:35Z EDT)
        ny_page.clock.set_fixed_time(f'{year}-11-07T06:55:00Z')
        ny_page.reload()
        ny_page.wait_for_function('window.LRFApp?.state.ready')
        ny_page.locator('[data-hook=wf-phone-run]').click()
        ny_dlg = ny_page.get_by_role('dialog')
        ny_dlg.get_by_label('Garden watered').select_option(setup_760['gardenId'])
        ny_dlg.get_by_label('Irrigation zone').select_option('z760-a')
        ny_dlg.get_by_text('Use actual minutes', exact=True).click()
        ny_dlg.get_by_label('Actual minutes').fill('20')
        ny_dlg.locator('[data-hook="wf-ended-now"]').click()
        ny_dlg.get_by_role('button', name='Save watering', exact=True).click()
        ny_page.wait_for_function("!document.querySelector('dialog[open]')")
        dst_saved_at = ny_page.evaluate("""() => {
            const rs = Object.values(LRFApp.state.plan.lrfNext.waterFeed.reports).filter(r => r.at && r.at.includes('-11-07T'));
            return rs.length ? rs[rs.length - 1].at : null;
        }""")
        check('Retrospective starts stay intact, crossing midnight updates date-dependent flow and feed defaults, and fall-back DST keeps the exact EST start',
              retro_kept and '8 am \u2013 8:20 am' in retro_preview
              and feed_before_midnight and midnight_start == f'{year}-06-25T23:50'
              and 'June 25, 11:50 pm \u2013 June 26, 12:10 am' in midnight_preview and midnight_asks_feed
              and bool(tape_midnight) and tape_flow_switched
              and dst_saved_at == f'{year}-11-07T06:35:00.000Z'
              and not errors,
              {'retro_kept': retro_kept, 'retro_preview': retro_preview,
               'midnight_start': midnight_start, 'midnight_preview': midnight_preview,
               'midnight_asks_feed': midnight_asks_feed, 'tape_midnight': tape_midnight,
               'tape_flow_switched': tape_flow_switched, 'dst_saved_at': dst_saved_at, 'errors': errors})
        # Opus review mend (#760): editing Actual minutes after tapping Ended now recomputes start and matches controller; status change or manual start edit unbinds Ended now
        ny_page.clock.set_fixed_time(f'{year}-06-25T16:00:00Z')
        ny_page.reload()
        ny_page.wait_for_function('window.LRFApp?.state.ready')
        ny_page.evaluate("""() => {
            const W = LRFWaterFeed, b = LRFApp.state.plan.lrfNext.waterFeed;
            const gId = b.zones['z760-a'].gardenId, beds = b.zones['z760-a'].beds;
            let next = W.put(b, 'zones', { id: 'z760-c', gardenId: gId, name: 'House zone C', beds, rate: 2 });
            const hwC = { ...W.run(next.zones['z760-c'], { id: 'hw:760c:1', at: LRFApp.planYear() + '-06-25T15:30:00.000Z', entered: LRFApp.planYear() + '-06-25T16:00:00.000Z', elapsed: 30, status: 'Completed', source: 'Controller record' }), job: JSON.stringify(['z760-c', LRFApp.planYear() + '-06-25T15:30:00.000Z', 'hw']) };
            next = W.put(next, 'reports', hwC);
            LRFApp.saveWaterFeed(next, 'Setup 760 zone C');
        }""")
        ny_page.locator('[data-hook=wf-phone-run]').click()
        ny_dlg = ny_page.get_by_role('dialog')
        ny_dlg.get_by_label('Garden watered').select_option(setup_760['gardenId'])
        ny_dlg.get_by_label('Irrigation zone').select_option('z760-c')
        ny_dlg.get_by_text('Use actual minutes', exact=True).click()
        ny_dlg.get_by_label('Actual minutes').fill('20')
        if ny_dlg.locator('[data-hook="wf-ended-now"]').is_visible():
            ny_dlg.locator('[data-hook="wf-ended-now"]').click()
        # Clearing minutes transiently restores pre-tap start; retyping 30 recomputes 11:30 am
        ny_dlg.get_by_label('Actual minutes').fill('')
        cleared_start = ny_dlg.get_by_label('Run started at').input_value()
        ny_dlg.get_by_label('Actual minutes').fill('30')
        edited_start = ny_dlg.get_by_label('Run started at').input_value()
        edited_preview = ny_dlg.locator('[data-hook="wf-run-preview"]').inner_text()
        ny_dlg.get_by_role('button', name='Save watering', exact=True).click()
        ny_page.wait_for_function("!document.querySelector('dialog[open]')")
        edited_saved = ny_page.evaluate("""() => {
            const W = LRFWaterFeed, b = LRFApp.state.plan.lrfNext.waterFeed;
            const m = Object.values(b.reports).find(r => r.zoneId === 'z760-c' && !String(r.id).startsWith('hw:'));
            const gs = W.groups(b, 'run').filter(g => g.chosen.zoneId === 'z760-c');
            const sum = W.runSummary(gs);
            return { at: m?.at, elapsed: m?.elapsed, groups: gs.length, started: sum.started, minutes: sum.minutes };
        }""")
        # Switching status to Interrupted clears Ended-now start; manual start edit unbinds Ended-now
        ny_page.locator('[data-hook=wf-phone-run]').click()
        ny_dlg = ny_page.get_by_role('dialog')
        ny_dlg.get_by_label('Garden watered').select_option(setup_760['gardenId'])
        ny_dlg.get_by_label('Irrigation zone').select_option('z760-c')
        ny_dlg.get_by_text('Use actual minutes', exact=True).click()
        ny_dlg.get_by_label('Actual minutes').fill('20')
        if ny_dlg.locator('[data-hook="wf-ended-now"]').is_visible():
            ny_dlg.locator('[data-hook="wf-ended-now"]').click()
        ny_dlg.get_by_text('Time, status and controller details', exact=True).click()
        ny_dlg.get_by_label('Run status', exact=True).select_option('Interrupted')
        after_status_clear = ny_dlg.get_by_label('Run started at').input_value()
        ny_dlg.get_by_label('Run status', exact=True).select_option('Completed')
        ny_dlg.get_by_label('Actual minutes').fill('40')
        after_status_reedit = ny_dlg.get_by_label('Run started at').input_value()
        if ny_dlg.locator('[data-hook="wf-ended-now"]').is_visible():
            ny_dlg.locator('[data-hook="wf-ended-now"]').click()
        ny_dlg.get_by_label('Run started at').fill(f'{year}-06-25T09:00')
        ny_dlg.get_by_label('Actual minutes').fill('25')
        after_manual_edit = ny_dlg.get_by_label('Run started at').input_value()
        ny_dlg.get_by_role('button', name='Cancel', exact=True).click()
        check('Editing Actual minutes after Ended now recomputes start to match controller, and changing status or start clears Ended now',
              cleared_start == f'{year}-06-25T12:00'
              and edited_start == f'{year}-06-25T11:30'
              and '11:30 am \u2013 noon' in edited_preview
              and edited_saved == {'at': f'{year}-06-25T15:30:00.000Z', 'elapsed': 30, 'groups': 1, 'started': 1, 'minutes': 30}
              and after_status_clear == f'{year}-06-25T12:00'
              and after_status_reedit == f'{year}-06-25T12:00'
              and after_manual_edit == f'{year}-06-25T09:00'
              and not errors,
              {'cleared_start': cleared_start, 'edited_start': edited_start, 'edited_preview': edited_preview,
               'edited_saved': edited_saved, 'after_status_clear': after_status_clear,
               'after_status_reedit': after_status_reedit, 'after_manual_edit': after_manual_edit, 'errors': errors})
        ny_ctx.close()
        # Problems found on June 21 are asked about each Monday until they are gone. Thrips carry the grower's photo, and the feeding sign has a sample out.
        still = browser.new_page(viewport={'width': 360, 'height': 640}, timezone_id='UTC', reduced_motion='reduce')
        still.set_default_timeout(8000)
        still.add_init_script(SIDE_PANEL)
        still.on('pageerror', lambda err: errors.append(str(err)))
        still.goto(f'http://127.0.0.1:{server.server_port}/')
        still.wait_for_function('window.LRFApp?.state.ready && LRFThumbs.count() > 0')   # the farm's own photos load after the plan and replace every photo put in before them
        still.evaluate("""() => {
            LRFClimateView.walkDays = () => null;
            const K = LRFWalkLog, day = '2027-06-21', at = n => day + 'T12:0' + n + ':00.000Z', bed = (n, spot) => ({ bedId: 'house-a-' + n, spot });
            LRFThumbs.put('walk-thrips', 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==');
            let b = K.problem({}, 'g-house-a', day, { id: 'mold', code: 'leafMold', severity: 'few', places: [bed(3, 'middle')], at: at(0) });
            b = K.problem(b, 'g-house-a', day, { id: 'thrips', code: 'thrips', severity: 'few', places: [bed(2, 'back'), bed(3, 'door')], photo: 'walk-thrips', at: at(1) });
            b = K.problem(b, 'g-house-a', day, { id: 'pale', code: 'kDef', severity: 'few', places: [bed(2, 'door')], at: at(2) });
            b = K.sample(b, 'g-house-a', day, { find: 'pale', kind: 'tissue', takenOn: day, at: at(3) });
            LRFApp.saveWaterFeed(b, 'Three problems found');
            LRFApp.setView('water');
        }""")
        still_walk = still.locator('[data-hook="walk"]')
        still_key = still_walk.locator('[data-hook="walk-next"]')
        def still_page():
            return still.evaluate("document.querySelector('.np-walk-page:not([data-gone])')?.dataset.page || ''")
        def still_monday(day, answers):
            """Walks House A on one Monday as far as "Anything new?", with an answer for each problem asked about. Gives back what each page said."""
            still.clock.set_fixed_time(day + 'T13:00:00Z')
            still.evaluate('LRFWalkView.open()')
            still.wait_for_timeout(320)
            still_walk.locator('[data-garden="g-house-a"] [data-hook="walk-house"]').click()
            said = []
            for _ in range(16):
                still.wait_for_timeout(320)
                at = still_page()
                if at == 'new':
                    break
                if at.startswith('open:'):
                    find = at.split('|')[-1]
                    foot = still_walk.locator('.np-walk-keys').bounding_box()
                    asked = [find, still_key.is_disabled(), still_walk.locator('.np-walk-tag').inner_text(), still_walk.locator('.np-walk-words > :first-child').inner_text()]
                    if find in answers:
                        still_walk.locator(f'[data-word="{answers[find]}"]').click()
                    said.append([*asked, still_walk.locator('.np-walk-words > :last-child').inner_text(), foot == still_walk.locator('.np-walk-keys').bounding_box() and foot['y'] + foot['height'] <= 640])
                still_key.click()
            return said
        def still_answers(day):
            return still.evaluate("day => Object.fromEntries(Object.values(LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|' + day]?.answers || {}).map(r => [r.find, r.answer]))", day)
        june = still_monday('2027-06-28', {'mold': 'better', 'thrips': 'same', 'pale': 'same'})
        june_kept = still_answers('2027-06-28')
        still.wait_for_timeout(320)
        for _ in range(2):   # back over the feeding sign to the thrips
            still_walk.locator('[data-hook="walk-back"]').click()
            still.wait_for_timeout(320)
        own_photo = [still_page().split('|')[-1], still_walk.locator('.np-walk-see img').get_attribute('src')[:15], still_walk.locator('[data-word="same"]').get_attribute('aria-pressed'), still_key.inner_text()]
        still_walk.locator('[data-hook="walk-close"]').click()
        july = still_monday('2027-07-05', {'mold': 'gone', 'thrips': 'gone', 'pale': 'worse'})
        july_kept = [still_answers('2027-07-05')]
        still.evaluate('LRFApp.undo()')
        july_kept.append(still_answers('2027-07-05'))
        still.evaluate('LRFApp.redo()')
        if still_walk.is_visible():
            still_walk.locator('[data-hook="walk-close"]').click()
        last = still_monday('2027-07-12', {'pale': 'gone'})
        still.close()
        check('A problem found on a walk is asked about each Monday until it is gone, with its place, the day, the grower\'s photo and the days at the lab',
              [x[:2] for x in june] == [['mold', True], ['thrips', True], ['pale', True]] and all(x[5] for x in june)
              and june[0][2:5] == ['Found June 21', 'Leaf mold in bed 3, middle', 'Asked again next Monday.']
              and june[1][3:5] == ['Thrips in beds 2 and 3', 'It gets a job this week.']
              and june[2][2] == 'Found June 21. 7 days at the lab' and june[2][4] == 'Asked again next Monday.'
              and june_kept == {'mold': 'better', 'thrips': 'same', 'pale': 'same'} and own_photo == ['thrips', 'data:image/png;', 'true', 'Next']
              and [x[0] for x in july] == ['mold', 'thrips', 'pale'] and july[0][4] == 'Asked no more after today.'
              and july_kept == [{'mold': 'gone', 'thrips': 'gone', 'pale': 'worse'}, {'mold': 'gone', 'thrips': 'gone'}]
              and [x[0] for x in last] == ['pale'] and not errors,
              [june, june_kept, own_photo, july, july_kept, last, errors])

        # The walk's job pages over two Mondays on a small phone: the week's list, a job of the grower's own, and what got done.
        jobs = browser.new_page(viewport={'width': 360, 'height': 640}, timezone_id='UTC', reduced_motion='reduce')
        jobs.set_default_timeout(8000)
        jobs.add_init_script(SIDE_PANEL)
        jobs.on('pageerror', lambda err: errors.append(str(err)))
        jobs.goto(f'http://127.0.0.1:{server.server_port}/')
        jobs.wait_for_function('window.LRFApp?.state.ready')
        jobs.clock.set_fixed_time('2027-06-28T13:00:00Z')
        jobs.evaluate("""() => {
            LRFClimateView.walkDays = () => null;
            const K = LRFWalkLog, day = '2027-06-28';
            let b = K.problem({}, 'g-house-a', day, { id: 'th-1', code: 'thrips', places: [{ bedId: 'house-a-3', spot: 'middle' }], severity: 'patches', at: day + 'T12:00:00.000Z' });
            b = K.problem(b, 'g-house-a', day, { id: 'k-1', code: 'kDef', places: [{ bedId: 'house-a-2', spot: 'door' }], severity: 'few', at: day + 'T12:01:00.000Z' });
            LRFApp.saveWaterFeed(b, 'Two problems found');
            LRFApp.setView('water');
        }""")
        jobs_walk = jobs.locator('[data-hook="walk"]')
        jobs_key = jobs_walk.locator('[data-hook="walk-next"]')
        jobs_done, jobs_week = jobs_walk.locator('[data-hook="walk-done-item"]'), jobs_walk.locator('[data-hook="walk-week-item"]')
        def jobs_page():
            return jobs.evaluate("document.querySelector('.np-walk-page:not([data-gone])')?.dataset.page || null")
        def jobs_on():
            jobs.wait_for_timeout(320)   # a page takes no press in its first moment
            if jobs_key.is_disabled():   # an open problem has no ordinary answer
                jobs_walk.locator('[data-word="better"]').click()
            jobs_key.click()
            jobs.wait_for_timeout(60)
        def jobs_to(garden, *stop):
            """Walk a house, pressing on with no answer until one of these pages, or its end; the pages passed are given back."""
            if not jobs_walk.is_visible():
                jobs.evaluate('LRFWalkView.open()')
            if jobs_page() == 'end':
                jobs.wait_for_timeout(320)
                jobs_walk.locator('[data-hook="walk-close"]').click()
                jobs.evaluate('LRFWalkView.open()')
            if jobs_page() is None:
                jobs.wait_for_timeout(320)
                jobs_walk.locator(f'[data-garden="{garden}"] [data-hook="walk-house"]').click()
                jobs.wait_for_timeout(60)
            seen = [jobs_page()]
            while seen[-1] not in (None, 'end', *stop) and len(seen) < 20:
                jobs_on()
                seen.append(jobs_page())
            jobs.wait_for_timeout(320)
            return seen
        def jobs_tasks():
            return jobs.evaluate("() => LRFWalkLog.tasks(LRFApp.state.plan.lrfNext.waterFeed).map(t => ({ id: t.id, text: t.text, key: t.from?.key || '', walk: t.from?.walk || '', due: t.due, created: t.created, done: t.done }))")
        def jobs_fit(width=360, height=640):
            """The words and keys are in sight, nothing goes off the side, and a list that is too long rolls by itself."""
            jobs.set_viewport_size({'width': width, 'height': height})
            jobs.evaluate("() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))")
            fit = jobs_walk.evaluate("""d => {
                const list = d.querySelector('.np-walk-jobs'), at = el => el.getBoundingClientRect();
                const inside = el => at(el).top >= 0 && at(el).bottom <= innerHeight + 1 && at(el).left >= 0 && at(el).right <= innerWidth + 1;
                return { side: document.documentElement.scrollWidth <= innerWidth && list.scrollWidth <= list.clientWidth, over: list.scrollHeight > list.clientHeight + 1,
                         keys: [...d.querySelectorAll('.np-walk-page button:not(.np-walk-jobs *)')].filter(b => b.offsetParent).every(inside),
                         clear: at(list).bottom <= at(d.querySelector('.np-walk-words')).top + 1, key: Math.round(at(d.querySelector('[data-hook="walk-next"]')).top) };
            }""")
            jobs.set_viewport_size({'width': 360, 'height': 640})
            return fit
        def jobs_good(fit):
            return fit['side'] and fit['keys'] and fit['clear']

        # Monday June 28: rampant plants and a shoot past a cluster are answered. No earlier job is due, so nothing is asked about last week.
        jobs_to('g-house-a', 'look:tomato')
        jobs_walk.locator('[data-word="1"]').click()
        june = ['look:tomato'] if jobs_page() == 'look:tomato' else []
        jobs_on()
        june += jobs_to('g-house-a', 'signs:tomato', 'also')
        if jobs_page() == 'signs:tomato':
            jobs_walk.locator('[data-word="shoot"]').click()
            jobs_on()
            june += jobs_to('g-house-a', 'also')
        june_week = {'page': jobs_page(), 'jobs': jobs_week.all_inner_texts(), 'again': jobs_walk.locator('[data-hook="walk-ask-again"]').inner_text(),
                     'key': jobs_key.inner_text(), 'fit': [jobs_fit(), jobs_fit(390, 844)]}
        # A job of the grower's own stands on the list at once, with no day it is due.
        jobs_walk.locator('[data-hook="walk-add-todo"]').click()
        jobs.wait_for_timeout(320)
        own_field = jobs_walk.locator('[data-hook="walk-todo-input"]')
        own_rest = {'page': jobs_page(), 'key': jobs_key.inner_text(), 'fit': jobs_fit()}
        own_field.fill('Fix the door latch')
        own_typed = {'key': jobs_key.inner_text(), 'most': own_field.get_attribute('maxlength'), 'fit': jobs_fit()}
        own_field.press('Enter')
        jobs.wait_for_timeout(320)
        own_kept = {'page': jobs_page(), 'jobs': jobs_week.count(), 'row': [t for t in jobs_tasks() if t['text'] == 'Fix the door latch']}
        # Finish keeps every job in one save: one Undo takes them all back and leaves the grower's own.
        jobs_on()
        june_kept = jobs_tasks()
        jobs.evaluate('LRFApp.undo()')
        june_undone = jobs_tasks()
        jobs_to('g-house-a')
        jobs.evaluate("""() => {
            const K = LRFWalkLog;
            let b = LRFApp.state.plan.lrfNext.waterFeed;
            for (const key of ['work:topPlants:tomato', 'sign:shoot']) {
                const job = K.tasks(b).find(t => t.from?.key === key);
                if (job) b = K.tick(b, job.id, '2027-06-30', '2027-06-30T12:00:00.000Z');
            }
            LRFApp.saveWaterFeed(b, 'Two jobs done on Wednesday');
        }""")
        # Monday July 5: the two left and the grower's own are asked about once. What is not ticked comes back once, under its first day.
        jobs.clock.set_fixed_time('2027-07-05T13:00:00Z')
        july = jobs_to('g-house-a', 'done')
        done_rest = {'jobs': jobs_done.all_inner_texts(), 'key': jobs_key.inner_text(), 'fit': [jobs_fit(), jobs_fit(390, 844)]}
        def jobs_tick(words):
            jobs_done.filter(has_text=words).click()
            return jobs_key.inner_text(), jobs_walk.locator('h1').inner_text(), jobs_fit()['key']
        done_ticks = [jobs_tick('thrips'), jobs_tick('thrips'), jobs_tick('thrips'), jobs_tick('door latch'), jobs_tick('sample'), jobs_tick('sample')]
        jobs_to('g-house-a', 'also')
        july_week = {'page': jobs_page(), 'jobs': jobs_week.all_inner_texts(), 'again': jobs_walk.locator('[data-hook="walk-ask-again"]').inner_text()}
        jobs_on()
        july_kept = jobs_tasks()
        jobs.evaluate('LRFApp.undo(); LRFApp.undo()')
        july_undone = [t['done'] for t in jobs_tasks() if t['text'] == 'Fix the door latch' or t['key'] == 'find:th-1']
        # A problem answered gone is not asked about again.
        jobs.evaluate("""() => LRFApp.saveWaterFeed(LRFWalkLog.answer(LRFApp.state.plan.lrfNext.waterFeed, 'g-house-a', '2027-07-05',
            { walk: 'g-house-a|2027-06-28', find: 'th-1', answer: 'gone', at: '2027-07-05T13:10:00.000Z' }), 'Thrips gone')""")
        jobs_to('g-house-a', 'also')
        july_again = jobs_walk.locator('[data-hook="walk-ask-again"]').inner_text()
        jobs_on()
        # Seven jobs roll inside their list with the words and keys still in sight. A house with no job shows neither page.
        jobs.evaluate("""() => {
            let b = {};
            for (let i = 1; i <= 7; i++) b = LRFWalkLog.task(b, { id: 'own-' + i, text: 'Check vent ' + i, gardenId: 'g-house-b', date: '2027-06-28', at: '2027-06-28T10:0' + i + ':00.000Z' });
            LRFApp.saveWaterFeed(b, 'Seven jobs in House B');
        }""")
        jobs_to('g-house-b', 'done')
        long_lists = [jobs_fit()]
        jobs_to('g-house-b', 'also')
        long_lists.append(jobs_fit())
        jobs_on()
        jobs.evaluate("LRFApp.saveWaterFeed({}, 'No jobs')")
        jobs.evaluate("document.querySelector('[data-hook=\"walk-close\"]')?.click()")
        no_jobs = jobs_to('g-house-b')
        no_jobs_sum = jobs_walk.locator('[data-hook="walk-sum"]').inner_text()
        check('A balanced house with no problem open ends without a move, and says that nothing is asked again',
              'The move' not in no_jobs_sum and 'Nothing to ask again.' in no_jobs_sum, no_jobs_sum)
        check("Two Mondays of walk jobs: the week's list is kept in one save, the grower's own stands on it, and what was not done comes back once",
              june_week['page'] == 'also' and 'done' not in june and june_week['key'] == 'Finish House A'
              and len(june_week['jobs']) == 4 and all(any(w in j for j in june_week['jobs']) for w in ('Top the plants', 'suckers', 'Treat the thrips', 'tissue sample'))
              and 'Thrips, looks like low potassium' in june_week['again']
              and own_rest['page'] == 'todo' and own_rest['key'] == 'Back to the list' and own_typed['key'] == 'Add it' and own_typed['most'] == '90'
              and own_kept['page'] == 'also' and own_kept['jobs'] == 5 and [(t['due'], t['created'], t['key']) for t in own_kept['row']] == [(None, '2027-06-28', '')]
              and len(june_kept) == 5 and sum(t['walk'] == 'g-house-a|2027-06-28' for t in june_kept) == 4 and [t['text'] for t in june_undone] == ['Fix the door latch']
              and july[-1] == 'done' and len(done_rest['jobs']) == 3 and done_rest['key'] == 'None of them yet'
              and any('Yours, added June 28' in j for j in done_rest['jobs'])
              and [t[:2] for t in done_ticks] == [('Next', '1 of 3 done'), ('None of them yet', 'Press what\u2019s done'), ('Next', '1 of 3 done'), ('Next', '2 of 3 done'), ('Next', 'All done'), ('Next', '2 of 3 done')]
              and len({t[2] for t in done_ticks} | {done_rest['fit'][0]['key']}) == 1
              and sum('tissue sample' in j and 'Not done last week' in j for j in july_week['jobs']) == 1
              and not any('thrips' in j or 'door latch' in j for j in july_week['jobs'])
              and [(t['created'], t['done']) for t in july_kept if t['key'] == 'sample:k-1'] == [('2027-06-28', None)]
              and [t['done'] for t in july_kept if t['text'] == 'Fix the door latch' or t['key'] == 'find:th-1'] == ['2027-07-05', '2027-07-05'] and july_undone == [None, None]
              and july_again.endswith('Looks like low potassium')
              and all(jobs_good(f) and not f['over'] for f in june_week['fit'] + done_rest['fit'] + [own_rest['fit'], own_typed['fit']])
              and all(jobs_good(f) and f['over'] for f in long_lists)
              and no_jobs[-1] == 'end' and 'done' not in no_jobs and 'also' not in no_jobs and not errors,
              {'june': june, 'june_week': june_week, 'own': [own_rest, own_typed, own_kept], 'june_kept': june_kept, 'june_undone': june_undone,
               'july': july, 'done_rest': done_rest, 'done_ticks': done_ticks, 'july_week': july_week, 'july_kept': july_kept, 'july_undone': july_undone, 'july_again': july_again,
               'long_lists': long_lists, 'no_jobs': no_jobs, 'errors': errors})
        jobs.close()

        # A tissue report comes back: Low is three presses from the problem's page. It closes the sample, leaves the problem open and the feed as it was.
        lab_page = browser.new_page(viewport={'width': 390, 'height': 844}, timezone_id='UTC', reduced_motion='reduce')
        lab_page.set_default_timeout(8000)
        lab_page.add_init_script(SIDE_PANEL)
        lab_page.on('pageerror', lambda err: errors.append(str(err)))
        lab_page.goto(f'http://127.0.0.1:{server.server_port}/')
        lab_page.wait_for_function('window.LRFApp?.state.ready')
        lab_page.clock.set_fixed_time('2027-06-28T13:00:00Z')
        lab_page.evaluate("""() => {
            LRFClimateView.walkDays = () => null;
            const K = LRFWalkLog, found = { id: 'k-1', code: 'kDef', places: [{ bedId: 'house-a-2', spot: 'door' }], severity: 'few', at: '2027-06-21T12:00:00.000Z' };
            LRFApp.saveWaterFeed(K.sample(K.problem({}, 'g-house-a', '2027-06-21', found), 'g-house-a', '2027-06-21', { find: 'k-1', kind: 'tissue', at: '2027-06-21T12:00:00.000Z' }), 'A tissue sample taken');
            LRFApp.setView('water');
        }""")
        lab_page.evaluate('LRFWalkView.open()')
        lab_walk = lab_page.locator('[data-hook="walk"]')
        lab_key = lab_walk.locator('[data-hook="walk-next"]')
        def lab_at():
            return lab_page.evaluate("document.querySelector('.np-walk-page:not([data-gone])')?.dataset.page || null")
        def lab_press(target):
            lab_page.wait_for_timeout(320)   # a page takes no press in its first moment
            target.click()
            lab_page.wait_for_timeout(60)
        def lab_kept():
            return lab_page.evaluate("""() => {
                const book = LRFApp.state.plan.lrfNext.waterFeed, K = LRFWalkLog;
                return { waiting: K.openSamples(book, '2027-06-28').length, open: K.openFinds(book, 'g-house-a', '2027-06-28').map(x => x.code), tests: (book.labTests || []).map(t => t.readings[0]),
                    feed: JSON.stringify(LRFFarmWeek.farmWeek(LRFApp.state.engine, '2027-06-28').weeks['g-house-a']?.rows?.feed || null) };
            }""")
        lab_before = lab_kept()
        lab_press(lab_walk.locator('[data-garden="g-house-a"] [data-hook="walk-house"]'))
        for _ in range(14):
            if (lab_at() or '').startswith('open:'):
                break
            lab_press(lab_key)
        lab_press(lab_walk.locator('[data-hook="walk-lab"]'))
        lab_rest = [lab_walk.locator('h1').inner_text(), lab_key.is_disabled()]
        lab_press(lab_walk.locator('[data-word="low"]'))
        lab_press(lab_key)
        lab_low, lab_says = lab_kept(), [lab_at(), lab_walk.locator('.np-walk-tag').inner_text(), lab_walk.locator('[data-hook="walk-lab"]').count()]
        lab_page.reload()
        lab_page.wait_for_function('window.LRFApp?.state.ready')
        lab_reloaded = lab_kept()
        # With its report taken away the sample waits again. A figure ten times too big is asked about; three that fit choose the word.
        lab_page.evaluate("LRFApp.saveWaterFeed({ ...LRFApp.state.plan.lrfNext.waterFeed, labTests: [] }, 'The report taken away')")
        lab_page.evaluate('LRFClimateView.walkDays = () => null; LRFApp.setView("water"); LRFWalkView.open()')
        lab_press(lab_walk.locator('[data-garden="g-house-a"] [data-hook="walk-house"]'))
        lab_press(lab_walk.locator('[data-hook="walk-lab"]'))
        lab_press(lab_walk.locator('[data-hook="walk-figures"]'))
        lab_boxes = lab_walk.locator('[data-hook="walk-lab-figures"] input')
        for box, figure in enumerate(('42', '2.5', '4')):
            lab_boxes.nth(box).fill(figure)
        lab_much = [lab_key.is_disabled(), lab_walk.locator('.np-walk-words').inner_text()]
        lab_boxes.nth(0).fill('4.2')
        lab_press(lab_key)
        lab_figures = [lab_walk.locator('[data-word="high"]').get_attribute('aria-pressed')]
        # Potassium is not low, so the page asks what else on the report is; the element pressed gives the problem its name.
        lab_press(lab_key)
        lab_press(lab_walk.locator('[data-problem="yellowLower"]'))
        lab_press(lab_key)
        lab_figures.append(lab_kept()['tests'])
        lab_named = lab_kept()
        # On a day between two walks the samples lead. A disease lab's name is taken only from the green key, and one Undo takes it back whole.
        lab_page.evaluate("LRFWalkView.close?.()")
        lab_page.clock.set_fixed_time('2027-07-02T13:00:00Z')
        lab_page.reload()
        lab_page.wait_for_function('window.LRFApp?.state.ready')
        lab_page.evaluate("""() => {
            const K = LRFWalkLog, at = '2027-06-28T12:00:00.000Z', found = { id: 'c-1', code: 'bacterialCanker', places: [{ bedId: 'house-a-3', spot: 'middle' }], severity: 'few', at };
            LRFClimateView.walkDays = () => null;
            LRFApp.saveWaterFeed(K.sample(K.problem(LRFApp.state.plan.lrfNext.waterFeed, 'g-house-a', '2027-06-28', found), 'g-house-a', '2027-06-28', { find: 'c-1', kind: 'disease', at }), 'A sample for the lab');
            LRFApp.setView('water');
            LRFWalkView.open();
        }""")
        def lab_disease():
            return lab_page.evaluate("""() => {
                const book = LRFApp.state.plan.lrfNext.waterFeed, row = LRFWalkLog.walks(book, 'g-house-a').flatMap(w => Object.values(w.problems)).find(x => x.id === 'c-1');
                return [row.code, row.namedBy || '', LRFWalkLog.openSamples(book, '2027-07-02').length, LRFWalkLog.openFinds(book, 'g-house-a', '2027-07-02').some(x => x.find === 'c-1')];
            }""")
        lab_card = lab_walk.locator('[data-sample$="c-1"]')
        lab_between = [lab_at(), lab_card.locator('h2').inner_text(), lab_walk.locator('[data-hook="walk-now"]').count()]
        lab_press(lab_card.locator('[data-hook="walk-lab"]'))
        lab_press(lab_walk.locator('[data-hook="walk-lab-other"]'))
        lab_press(lab_walk.locator('[data-problem="lateBlight"]'))
        lab_names = [lab_disease()]
        lab_press(lab_key)
        lab_names.append(lab_disease())
        lab_between += [lab_card.locator('h2').inner_text()]
        lab_page.evaluate('LRFApp.undo()')
        lab_names.append(lab_disease())
        check('A tissue report that says low closes its sample and is there after a reload, leaves the problem open and the feed as it was, and three figures choose the word',
              lab_before['waiting'] == 1 and lab_rest == ['Potassium', True] and lab_low['waiting'] == 0 and lab_low['open'] == ['kDef'] and lab_low['feed'] == lab_before['feed']
              and lab_low['tests'][0]['analyte'] == 'Potassium' and lab_low['tests'][0]['word'] == 'low' and lab_low['tests'][0]['value'] == ''
              and lab_says[0].startswith('open:') and 'low' in lab_says[1] and lab_says[2] == 0 and lab_reloaded == lab_low
              and lab_much[0] and '4.2' in lab_much[1] and lab_figures[0] == 'true'
              and [lab_figures[1][0][k] for k in ('value', 'range', 'word')] == ['4.2', [2.5, 4], 'high'] and lab_named['open'] == ['yellowLower'] and lab_named['waiting'] == 0 and not errors,
              {'before': lab_before, 'rest': lab_rest, 'low': lab_low, 'says': lab_says, 'reloaded': lab_reloaded, 'much': lab_much, 'figures': lab_figures, 'named': lab_named, 'errors': errors})
        check('Between two walks the sample at the lab leads the walk, the lab\'s name for a disease is kept once it is saved, the problem stays open, and one Undo takes it back',
              lab_between == [None, 'Canker?', 1, 'Late blight'] and lab_names == [['bacterialCanker', '', 1, True], ['lateBlight', 'lab', 0, True], ['bacterialCanker', '', 1, True]] and not errors,
              {'between': lab_between, 'names': lab_names, 'errors': errors})
        lab_page.close()

        # The week's one move: last week's is answered first, and what the page offers is what the farm week holds. Nothing is sent.
        move_page = browser.new_page(viewport={'width': 390, 'height': 844}, timezone_id='UTC', reduced_motion='reduce')
        move_page.set_default_timeout(8000)
        move_page.add_init_script(SIDE_PANEL)
        move_page.on('pageerror', lambda err: errors.append(str(err)))
        asked_out = []
        move_page.on('request', lambda req: None if req.resource_type in ('font', 'stylesheet') or (req.method == 'GET' and req.url.startswith((f'http://127.0.0.1:{server.server_port}/', 'data:', 'blob:'))) else asked_out.append(req.url))
        move_page.goto(f'http://127.0.0.1:{server.server_port}/')
        move_page.wait_for_function('window.LRFApp?.state.ready')
        move_page.clock.set_fixed_time('2027-06-28T13:00:00Z')
        move_page.evaluate("""() => {
            LRFClimateView.walkDays = () => null;
            const K = LRFWalkLog, F = LRFCore, eng = LRFApp.state.engine, looks = { 'g-house-a': { tomato: 1 }, 'g-house-b': { pepper: 1 } };
            let b = {};
            for (const day of ['2027-06-21', '2027-06-28']) for (const [house, look] of Object.entries(looks)) for (const o of F.units(eng, house, day).climate.occupants) {
                const crop = F.moveCropOf(eng, o);
                if (crop) b = K.plant(b, house, day, { plantingId: o.plantingId, varietyId: o.varietyId, headScale: look[crop] || 0, at: day + 'T12:00:00.000Z' });
            }
            b = LRFAdviceLog.intendWeek(b, 'g-house-a', '2027-06-21', { mode: 'lean', at: '2027-06-21T14:00:00.000Z',
                move: { kind: 'move', first: { id: 'drier', lever: 'water' }, lead: { crop: 'tomato', dir: 1 } } });
            LRFApp.saveWaterFeed(b, 'June 21 and today');
            LRFApp.setView('water');
        }""")
        move_walk = move_page.locator('[data-hook="walk"]')
        move_key = move_walk.locator('[data-hook="walk-next"]')
        move_ways = move_walk.locator('[data-hook="walk-way"]')
        def move_at():
            return move_page.evaluate("document.querySelector('.np-walk-page:not([data-gone])')?.dataset.page || null")
        def move_press(target):
            move_page.wait_for_timeout(320)   # a page takes no press in its first moment
            target.click()
            move_page.wait_for_timeout(60)
        def move_start():
            """From the end of a house back to the start, where its card is."""
            if move_at() == 'end':
                move_press(move_walk.locator('[data-hook="walk-close"]'))
            if not move_walk.is_visible():
                move_page.evaluate('LRFWalkView.open()')
        def move_to(garden, stop):
            move_start()
            if move_at() is None:
                move_press(move_walk.locator(f'[data-garden="{garden}"] [data-hook="walk-house"]'))
            for _ in range(20):
                if move_at() in (stop, 'end', None):
                    break
                move_press(move_key)
            return move_at()
        def move_plan(garden='g-house-a'):
            return move_page.evaluate("""garden => {
                const eng = LRFApp.state.engine, w = LRFFarmWeek.farmWeek(eng, '2027-06-28', LRFFarmWeek.weekOpts(eng, '2027-06-28')).weeks[garden], { walks, tasks, ...rest } = LRFApp.state.plan.lrfNext.waterFeed;
                return { word: w.move.first?.label, how: w.move.first?.how, screens: LRFCore.digest(w).headline, open: w.move.ways.filter(x => !x.ruledOut).map(x => x.label),
                    out: w.move.ways.filter(x => x.ruledOut).map(x => [x.label, x.ruledOut]), picks: LRFWalkLog.picksOf({ walks }, garden, '2027-06-28'), rest: JSON.stringify(rest),
                    finished: LRFWalkLog.passed({ walks }, garden, '2027-06-28').includes('finish'), jobs: LRFWalkLog.tasks({ walks, tasks }).filter(t => t.gardenId === garden && t.from?.key.startsWith('move:')).map(t => t.from.key) };
            }""", garden)
        def move_card(garden='g-house-a'):
            move_start()
            return move_walk.locator(f'[data-garden="{garden}"]').inner_text()
        before = move_plan()
        move_to('g-house-a', 'worked')
        last_week = [move_walk.locator('.np-walk-words').inner_text(), move_walk.locator('[data-word="didnt"]').get_attribute('aria-pressed')]
        move_press(move_key)
        offered, on_page = move_plan(), {'at': move_at(), 'word': move_walk.locator('h1').inner_text(), 'words': move_walk.locator('.np-walk-words').inner_text(), 'key': move_key.inner_text()}
        move_press(move_walk.locator('[data-hook="walk-other-ways"]'))
        ways_out = move_walk.locator('[data-hook="walk-ways-out"]')
        ways_page = {'open': move_ways.locator('b').all_inner_texts(), 'out': ways_out.inner_text(), 'pressed': ways_out.locator('button').count()}
        # A way by hand goes on the week's list, and the house's card names it.
        move_press(move_ways.filter(has_text='More fruit'))
        move_press(move_key)
        by_hand = {'at': move_at(), 'jobs': move_walk.locator('[data-hook="walk-week-item"]').all_inner_texts(), 'plan': move_plan()}
        move_press(move_key)
        hand_done = [move_card(), move_plan()]
        # Not this week takes back the way, its job and its line on the card, and Water and Climate have no move for the house.
        move_to('g-house-a', 'move')
        move_press(move_walk.locator('[data-hook="walk-no-move"]'))
        move_to('g-house-a', None)
        none_kept = [move_card(), move_plan()]
        # The move's page then says so, and a way can still be chosen from it.
        move_to('g-house-a', 'move')
        turned_down = [move_walk.locator('h1').inner_text(), move_walk.locator('.np-walk-words').inner_text(), move_key.inner_text()]
        move_press(move_walk.locator('[data-hook="walk-choose-move"]'))
        turned_down.append(move_ways.locator('b').all_inner_texts())
        move_press(move_ways.filter(has_text='More fruit'))
        move_press(move_key)
        turned_down += [move_walk.locator('[data-hook="walk-week-item"]').all_inner_texts(), move_plan()]
        move_press(move_key)
        # Where no job is left for the week the move is the house's last page: its key still says Use it, and one Undo takes back both.
        last_page = [move_to('g-house-b', 'move'), move_key.inner_text(), move_plan('g-house-b')]
        move_press(move_key)
        last_page += [move_at(), move_card('g-house-b'), move_plan('g-house-b')]
        move_page.evaluate('LRFApp.undo()')
        last_page.append(move_plan('g-house-b'))
        check("This week's move: last week's is answered, the page offers the farm week's own move and ways, the one chosen is the week's on every page, and nothing is sent",
              'Drier beds' in last_week[0] and last_week[1] == 'true' and offered['picks']['worked']['answer'] == 'didnt'
              and on_page['at'] == 'move' and on_page['word'] == offered['word'] == offered['screens'] and offered['how'] in on_page['words'] and on_page['key'] == 'Use it'
              and ways_page['open'] == offered['open'] and offered['out'][0][0] == 'Drier beds' and all(w in ways_page['out'] for row in offered['out'] for w in row) and ways_page['pressed'] == 0
              and by_hand['at'] == 'also' and any('This week\u2019s move' in j for j in by_hand['jobs']) and by_hand['plan']['word'] == by_hand['plan']['screens'] == 'More fruit'
              and 'More fruit' in hand_done[0] and hand_done[1]['jobs'] == ['move:more:tomato'] and hand_done[1]['finished']
              and 'move' not in none_kept[0] and none_kept[1]['picks']['way']['id'] == 'none' and none_kept[1]['jobs'] == [] and none_kept[1]['finished']
              and none_kept[1]['word'] is None and none_kept[1]['screens'] == 'No move this week'
              and turned_down[0] == 'No move' and offered['word'] in turned_down[1] and turned_down[2] == 'Next' and turned_down[3] == offered['open']
              and any('This week\u2019s move' in j for j in turned_down[4]) and turned_down[5]['word'] == turned_down[5]['screens'] == 'More fruit'
              and last_page[0] == 'move' and last_page[1] == 'Use it' and last_page[3] == 'end' and last_page[2]['word'] in last_page[4] and last_page[5]['finished']
              and not last_page[6]['finished'] and last_page[6]['picks']['way'] is None
              and all(p['rest'] == before['rest'] for p in (offered, by_hand['plan'], hand_done[1], none_kept[1])) and asked_out == [] and not errors,
              {'last_week': last_week, 'offered': offered, 'on_page': on_page, 'ways': ways_page, 'by_hand': by_hand, 'hand_done': hand_done, 'none_kept': none_kept, 'turned_down': turned_down,
               'last_page': last_page, 'asked_out': asked_out, 'errors': errors})
        # More fruit would be the move, and the house was hot: the walk asks whether flowers set first, and dropping flowers take that move away.
        move_page.evaluate("""() => {
            const own = LRFFarmWeek.weekOpts;
            LRFFarmWeek.weekOpts = (...args) => ({ ...own(...args), houseAir: { 'g-house-a': { days: Array.from({ length: 7 }, (_, i) => ({ date: '2027-06-' + (22 + i), highF: 92 })) } } });
            LRFApp.saveWaterFeed({ ...LRFApp.state.plan.lrfNext.waterFeed }, 'A hot week');
        }""")
        hot_before = move_plan()
        flowers = [move_to('g-house-a', 'set'), move_walk.locator('.np-walk-words p').first.inner_text(), move_key.is_disabled()]
        move_press(move_walk.locator('[data-word="dropping"]'))
        move_press(move_key)
        flowers += [move_at(), move_walk.locator('h1').inner_text()]
        hot_after = move_plan()
        check('After a hot week the walk asks whether flowers are setting, and where they drop More fruit is no longer the move',
              hot_before['word'] == 'More fruit' and flowers[0] == 'set' and '92 °F' in flowers[1] and flowers[2] and flowers[3] == 'move' and flowers[4] == hot_after['word'] != 'More fruit'
              and any(row[0] == 'More fruit' for row in hot_after['out']) and not errors, {'before': hot_before, 'flowers': flowers, 'after': hot_after, 'errors': errors})
        move_page.close()
        browser.close()
except Exception as exc:
    failed.append(str(exc))
finally:
    server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed)+len(failed), 'failed':failed}))
sys.exit(bool(failed))
