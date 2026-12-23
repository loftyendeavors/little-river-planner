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
            wording = page.locator('#wfWrap').evaluate('''pane => [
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
            # the page's ways in, wherever they stand: its tab, its lists on Tasks and on Supplies
            page.evaluate("LRFApp.setView('sow')")
            tasks = page.locator('[data-hook=wf-tasks]').count()
            page.evaluate("LRFApp.setView('trays'); LRFTraysView.setTab('supplies')")
            supplies = page.locator('#wfSuppliesHeading').count()
            return {'tab': shown('[data-view-btn=water]'), 'tasks': tasks, 'supplies': supplies}
        def switch(key, word):
            # the farm's switch (#342): the plan's menu, Features…, the part's row, On or Off, Done
            page.locator('#dataBtn').click()
            page.locator('#featuresBtn').click()
            page.locator(f'[data-hook=feature-row][data-feature={key}] [data-hook=feature-{word}]').click()
            page.locator('[data-hook=features-done]').click()
        # a plan that holds no switch (every plan made before #342): Water and feed is on, and its tab is there
        check('On a plan that holds no switch, Water and feed is on: its tab is there, and its row in Features says so',
              shown('[data-view-btn=water]') and page.evaluate("LRFApp.feature('water')") is True
              and page.evaluate("[...document.querySelectorAll('.views [data-view-btn]')].filter(b => !b.hidden).length") == 10)
        switch('water', 'off')
        check('Switched off in Features, for the farm: no tab, nothing on Tasks or Supplies, and the plan says off',
              water_parts() == {'tab': False, 'tasks': 0, 'supplies': 0} and page.evaluate("LRFApp.state.plan.settings.features.water") is False)
        switch('water', 'on')
        check('Switched on again, it brings the page back', shown('[data-view-btn=water]') and page.evaluate("LRFApp.state.plan.settings.features.water") is True)
        press('Water')
        check_current_words('Dosatrons')
        press('Fertility')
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
        press('Water')
        press('Fertility')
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
        press('Irrigation')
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
        press('Irrigation and soil readings')
        check('Phone irrigation preserves its viewport and returns to field Tasks',
              page.get_by_role('button',name='Back to Tasks').is_visible()
              and page.evaluate('document.documentElement.scrollWidth===document.documentElement.clientWidth'))
        press('Back to Tasks')
        page.set_viewport_size({'width': 1480, 'height': 900})
        press('Water')
        press('Fertility')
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
            page.evaluate("() => { const e = LRFApp.state.engine; LRFApp.setView('map'); LRFApp.select({ type: 'bed', id: LRFApp.state.plan.beds.find(b => e.isTower(b)).id }); }")
            button = page.get_by_role('button', name='Water and feed history…', exact=True).count()
            page.evaluate("LRFApp.select(null); LRFApp.setView('sow')")
            said = page.locator('#tkRange').inner_text()   # since 0.98 the head counts today's own work, and says "nothing to do" when there is none
            got = re.search(r'([\d,]+) to do', said); todo = int(got.group(1).replace(',', '')) if got else 0
            page.evaluate("LRFApp.setView('map')")
            return button, todo
        way_on, todo_on = ways_in()
        key_on = page.evaluate('LRFApp.contentKey()')
        book_on = page.evaluate("JSON.stringify(LRFApp.state.plan.lrfNext.waterFeed)")
        page.evaluate("LRFApp.setView('map')")
        switch('water', 'off')
        way_off, todo_off = ways_in()
        check('Switched off, a bed’s panel has no way in to the garden’s records, and the empty tank is not counted in the work to do',
              (way_on, way_off) == (1, 0) and todo_on - todo_off == 1, [way_on, way_off, todo_on, todo_off])
        check('Switched off, the page and its lists go, and every record stays in the plan',
              water_parts() == {'tab': False, 'tasks': 0, 'supplies': 0} and page.evaluate("JSON.stringify(LRFApp.state.plan.lrfNext.waterFeed)") == book_on
              and page.evaluate("Object.keys(LRFApp.state.plan.lrfNext.waterFeed.reports).length") >= 4)
        # drip lines are core (#342): a soil bed's tape lines stand on its panel and are changed there with Water and feed off
        lines = page.evaluate("""() => { LRFApp.setDate(new Date(LRFApp.planYear(), 5, 15)); const e = LRFApp.state.engine, W = LRFWaterFeed, d = LRFApp.state.date;
          const bed = LRFApp.state.plan.beds.find(b => e.isSoilBed(b) && !e.isPool(b) && W.bedLinesOn(e, b, d).plantings.length);
          LRFApp.setView('map'); LRFApp.select({ type: 'bed', id: bed.id }); const p = W.bedLinesOn(e, bed, d).plantings[0];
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
        page.evaluate("LRFApp.setView('map')")
        def tabs_fit(width):
            page.set_viewport_size({'width': width, 'height': 840})
            # the tabs are measured in their own typeface: before it has loaded, a narrower one stands in and the row fits whatever the style sheet says
            page.evaluate("async () => { await Promise.all([...document.fonts].map(f => f.load().catch(() => null))); await document.fonts.ready; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }")
            return page.evaluate("""() => { const nav = document.querySelector('.views'), box = nav.getBoundingClientRect(), chip = document.getElementById('buildChip').getBoundingClientRect();
                const tabs = [...nav.querySelectorAll('[data-view-btn]')].filter(b => !b.hidden), last = tabs.at(-1).getBoundingClientRect();
                return { fit: tabs.length === 10 && nav.scrollWidth <= nav.clientWidth && last.right <= box.right + 1 && chip.right <= box.left,
                         long: getComputedStyle(document.querySelector('.brand-sub')).fontSize !== '0px' }; }""")
        # the header at its fullest: Loose ends counted and the save line at its longest, as a grower's page stands a moment after it opens
        page.wait_for_function("!document.getElementById('settleBadge').hidden && /^Saved/.test(document.getElementById('saveState').textContent.trim())")
        # a width just past each place the style sheet changes the header (1540, 1760), with the laptops' own widths and either side of where the brand's form changes
        fits = {width: tabs_fit(width) for width in (1280, 1366, 1401, 1440, 1441, 1536, 1541, 1600, 1681, 1707, 1740, 1761)}
        page.set_viewport_size({'width': 1280, 'height': 840})
        own = page.evaluate("""() => { const tab = document.querySelector('.views [data-view-btn]'), name = document.querySelector('.brand-name');
            return { faces: [...document.fonts].map(f => f.family.replace(/"/g, '') + ' ' + f.status).sort(),
                     tab: document.fonts.check(getComputedStyle(tab).font) && /^"?Instrument Sans/.test(getComputedStyle(tab).fontFamily),
                     brand: /^"?Instrument Sans/.test(getComputedStyle(name).fontFamily) }; }""")
        # one typeface on screen (DESIGN.md, the look of Dec 11): the other two are declared for the printed sheets and load only there
        check('The header is measured in the planner’s own typeface, not in whatever stands in for it',
              own['tab'] and own['brand'] and 'Instrument Sans loaded' in own['faces'], own)
        check('With Water on the row of ten views fits from a small laptop up: its last tab in sight, the build’s number not covered', all(f['fit'] for f in fits.values()), fits)
        # the room the tabs have depends on the brand's form, which the header chooses by measuring (0.99): asserted outright at both
        # ends, so that a row a few pixels short of room is not left to how one machine draws the faces (#127)
        check('The brand steps down only where the room asks: in full on a wide window, shorter on a small laptop', fits[1761]['long'] and not fits[1280]['long'], {w: f['long'] for w, f in fits.items()})
        press('Water')
        selected = page.evaluate('''() => { const W = LRFWaterFeed; LRFApp.saveWaterFeed(W.put({}, 'products', W.product('sample', { name: 'Sample soluble fertilizer', bag: 25, n: 10 })), 'Product saved');
            return LRFApp.state.plan.gardens.filter(g => g.active !== false && LRFApp.state.plan.beds.some(b => b.gardenId === g.id))[0].id; }''')
        first_id = dosatron('Dosatron', selected, 1, 5, 100)
        press('Fertility')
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
        press('Fertility')
        check('Season records the watering estimate separately from dry product and tank mixing',
              '0.02 lb' in page.get_by_role('row',name='Logged waterings (estimate)').inner_text()
              and page.get_by_role('row',name='Field applied').count()==0 and page.get_by_role('row',name='Mixed into tanks').count()==0)
        fed = page.locator('[data-hook=wf-nitrogen]').first.inner_text()
        floor = page.evaluate("(id) => { const s = LRFApp.state.plan.gardens.find(g => g.id === id).measuredSize; return s.widthFt * s.lengthFt; }", selected)
        check('With no tank mix recorded, the logged watering stands as the feed and is marked an estimate',
              'Nitrogen applied · 1 logged watering (estimate)' in fed and ('%.1f lb/acre' % (0.02 * 43560 / floor)) in fed, fed)
        page.set_viewport_size({'width':390,'height':844})
        page.get_by_role('button',name='Irrigation and soil readings').wait_for()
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
        press('Water')
        press('Fertility')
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
        press('Water')
        press('Fertility')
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
        press('Fertility')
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
        press('Irrigation')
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
        press('Fertility')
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
        press('Water')
        press('Fertility')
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
        page.locator('[data-hook=wf-phone-soil]').click()
        press('Fertility')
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
        press('Water')
        marker = page.locator('[data-hook="wf-leak-marker"]')
        marker.hover()
        check('A likely leak pulses at the identified bed and points to the walk',
              marker.get_attribute('data-bed') == 'house-a-3'
              and marker.evaluate("b => getComputedStyle(b,'::before').animationDuration") == '2s'
              and shown('[data-hook="wf-leak-corner"]')
              and shown('[data-hook="wf-check-leak"]'))
        page.emulate_media(reduced_motion='reduce')
        page.set_viewport_size({'width': 390, 'height': 844})
        page.locator('[data-hook=wf-phone-soil]').click()
        marker.click()
        corner_shown = shown('[data-hook="wf-leak-corner"]')
        page.locator('[data-hook="wf-leak-why"]').click()
        signs = page.locator('[data-hook="wf-leak-signs"]')
        check('On a phone the still marker opens the card and Why gives the four checks and the bed meter',
              corner_shown and marker.evaluate("b => getComputedStyle(b,'::before').animationName") == 'none'
              and signs.is_visible() and signs.get_by_role('listitem').count() == 4
              and signs.get_by_role('img').is_visible()
              and page.locator('[data-hook="wf-needs"]').evaluate('el => el.scrollWidth <= el.clientWidth + 1'))
        # A clear check on the walk leaves the inference for the next fill.
        walk = page.locator('[data-hook="walk"]')
        next_key = walk.locator('[data-hook="walk-next"]')
        def walk_press(label):
            walk.get_by_role('button', name=re.compile('^' + re.escape(label))).first.click()
        def walk_btn_rects():
            return walk.evaluate("""d => [...d.querySelectorAll('.w-pg button')].map(b => {
                const r = b.getBoundingClientRect();
                return [Math.round(r.left * 10), Math.round(r.top * 10), Math.round(r.width * 10), Math.round(r.height * 10)];
            })""")
        def walk_same_rects(a, b):
            return len(a) == len(b) and all(abs(x - y) <= 5 for ra, rb in zip(a, b) for x, y in zip(ra, rb))
        def walk_fit():
            return walk.evaluate("""d => {
                const keys = [...d.querySelectorAll('.w-ft button')];
                const rects = keys.map(k => k.getBoundingClientRect());
                const k = d.querySelector('[data-hook="walk-next"]');
                return {
                    noX: d.scrollWidth <= d.clientWidth + 1,
                    noY: d.scrollHeight <= d.clientHeight + 1,
                    keysInView: rects.length === 2 && rects.every(r => r.top >= 0 && r.bottom <= window.innerHeight + 1
                        && r.left >= 0 && r.right <= window.innerWidth + 1),
                    label: k?.textContent.trim(),
                    disabled: Boolean(k?.disabled)
                };
            }""")
        page.locator('[data-hook="wf-leak-walk"]').click()
        leak_init_disabled = walk.locator('[data-page^="leaks:"]').is_visible() and next_key.is_disabled() and next_key.inner_text().strip() == 'Choose one'
        # Finding a leak from Water's card (lrf:leak-walk) marks the risen meter dot and gives one To do.
        leak_before = walk_btn_rects()
        walk.locator('[data-leak-answer="found"]').click()
        leak_still = walk_same_rects(leak_before, walk_btn_rects())
        page.wait_for_timeout(320)
        next_key.click()
        lwhere_dot = walk.locator('[data-page="lwhere"] [data-bed="house-a-3"][data-spot="middle"].w-dot').is_visible()
        lwhere_disabled = next_key.is_disabled() and next_key.inner_text().strip() == 'Press a spot'
        lwhere_before = walk_btn_rects()
        walk.locator('[data-bed="house-a-3"][data-spot="middle"]').click()
        walk.locator('[data-bed="house-a-2"][data-spot="door"]').click()
        lwhere_single = (walk.locator('[data-page="lwhere"] .w-grid button[aria-pressed="true"]').count() == 1
                         and walk.locator('[data-bed="house-a-2"][data-spot="door"]').get_attribute('aria-pressed') == 'true')
        lwhere_still = walk_same_rects(lwhere_before, walk_btn_rects())
        page.wait_for_timeout(320)
        next_key.click()
        lkind_disabled = walk.locator('[data-page="lkind"]').is_visible() and next_key.is_disabled() and next_key.inner_text().strip() == 'Choose one'
        lkind_before = walk_btn_rects()
        walk.locator('[data-kind="fitting"]').click()
        lkind_still = walk_same_rects(lkind_before, walk_btn_rects())
        page.wait_for_timeout(320)
        next_key.click()
        water_leak_ok = (walk.get_by_role('button', name='Mark fixed', exact=True).is_visible()
                         and page.evaluate("""() => {
                             const b = LRFApp.state.plan.lrfNext.waterFeed;
                             const tasks = LRFWalkLog.tasks(b);
                             const leak = LRFWalkLog.walks(b)[0]?.leaks?.[tasks[0]?.id];
                             return tasks.length === 1 && leak?.bedId === 'house-a-2' && leak.spot === 'door' && leak.kind === 'fitting';
                         }"""))
        walk_press('Undo')
        check('Finding a leak from Water uses the round 7 pages with a single-press grid, meter dot, no movement, and creates one To do',
              leak_init_disabled and leak_still and lwhere_dot and lwhere_disabled and lwhere_single and lwhere_still
              and lkind_disabled and lkind_still and water_leak_ok and not errors,
              {'init': leak_init_disabled, 'still': [leak_still, lwhere_still, lkind_still],
               'dot': lwhere_dot, 'single': lwhere_single, 'water_leak_ok': water_leak_ok, 'errors': errors})
        page.locator('[data-hook="wf-leak-walk"]').click()
        walk.locator('[data-leak-answer="none"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        walk_press('Done')
        check('A clear walk reading keeps the suspected leak on the map',
              marker.count() == 1 and page.evaluate("""() => {
                  const b = LRFApp.state.plan.lrfNext.waterFeed;
                  return LRFWalkLog.walks(b).some(w => w.leaks?.['none|east']?.result === 'none');
              }"""))
        page.locator('[data-hook="wf-leak-dismiss"]').click()
        check('A dismissal takes the suspected leak off the map and stays in the record',
              marker.count() == 0 and page.evaluate('LRFAdviceLog.leakAnswers(LRFApp.state.plan.lrfNext.waterFeed).length') == 1)
        page.emulate_media(reduced_motion='no-preference')
        # #876 / #1180 / #1102 With no suspicion, find a leak from Anything new and attach
        # the grower's own picture. The task and the leak share its reference.
        page.set_viewport_size({'width': 360, 'height': 640})
        page.locator('[data-hook="wf-walk"]').click()
        stop = walk.locator('[data-garden="g-house-a"]')
        stop.get_by_role('button', name=re.compile('^Anything')).click()
        walk.locator('[data-group="water"]').click()
        walk.locator('[data-code="leak"]').click()
        walk.locator('[data-bed="house-a-2"][data-spot=middle]').click()
        fit_lwhere_360 = walk_fit()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-kind=tape]').click()
        walk.locator('input[type=file]').set_input_files(Path(sys.argv[1]) / 'pictures/r23-leak-tape.webp')
        walk.locator('[data-hook="walk-photo"][aria-pressed="true"]').wait_for()
        fit_lkind_360 = walk_fit()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-page="new"]').wait_for()
        walk.locator('[data-hook="walk-close"]').click()
        page.set_viewport_size({'width': 390, 'height': 844})
        check('The bed, spot, kind and photo go on the walk with a single repair task and fit at 360x640',
              fit_lwhere_360['noX'] and fit_lwhere_360['noY'] and fit_lwhere_360['keysInView']
              and fit_lkind_360['noX'] and fit_lkind_360['noY'] and fit_lkind_360['keysInView']
              and page.evaluate("""() => {
                  const b = LRFApp.state.plan.lrfNext.waterFeed;
                  const [task] = LRFWalkLog.tasks(b);
                  const leak = LRFWalkLog.walks(b)[0].leaks[task?.id];
                  return leak?.bedId === 'house-a-2' && leak.spot === 'middle' && leak.kind === 'tape'
                      && leak.photo === task.photo && !!LRFThumbs.get(task.photo);
              }"""), {'lwhere': fit_lwhere_360, 'lkind': fit_lkind_360})
        check('A confirmed leak stays still and cannot be dismissed as a false alarm',
              marker.evaluate("""b => getComputedStyle(b,'::before').animationName === 'none'
                  && parseFloat(getComputedStyle(b).borderTopLeftRadius) < b.offsetWidth / 2""")
              and not page.locator('[data-hook="wf-leak-dismiss"]').count() and not errors, errors)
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
        page.locator('[data-hook="wf-walk"]').click()
        stop.get_by_role('button', name=re.compile('^How do they hold up')).click()
        mid_init_disabled = walk.locator('[data-page="mid:tomato"]').is_visible() and next_key.is_disabled() and next_key.inner_text().strip() == 'Choose one'
        mid_before = walk_btn_rects()
        walk.locator('[data-answer=limp]').click()
        mid_still = walk_same_rects(mid_before, walk_btn_rects())
        fit_mid_360 = walk_fit()
        walk.locator('[data-hook="walk-roots-todo"]').click()
        mid_after_todo_still = walk_same_rects(mid_before, walk_btn_rects())
        state_may13 = water_state('2027-05-13')
        check('Three wet evenings on bed 3 count as a reading without skipping a run on the leaking valve',
              mid_init_disabled and mid_still and mid_after_todo_still
              and fit_mid_360['noX'] and fit_mid_360['noY'] and fit_mid_360['keysInView']
              and state_may13['status'] == 'as-approved' and state_may13['call'] is None
              and state_may13['reading'] and state_may13['reading']['roots'] is True
              and state_may13['reading']['reading'] == 'less',
              {'init': mid_init_disabled, 'still': [mid_still, mid_after_todo_still], 'fit': fit_mid_360, 'state': state_may13})
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-page="new"]').wait_for()
        check('A limp crop over wet ground gives the grower a separate root check on that bed',
              walk.evaluate('d => d.scrollWidth <= d.clientWidth + 1') and page.evaluate("""() => {
                  const b = LRFApp.state.plan.lrfNext.waterFeed;
                  const answer = LRFWalkLog.walks(b)[0].turgor.tomato;
                  const tasks = LRFWalkLog.tasks(b);
                  return answer.answer === 'limp' && answer.meters[0].wetEvenings === 3
                      && tasks.length === 2 && tasks.every(t => !t.done)
                      && tasks.find(t => t.photo)?.bedId === 'house-a-2'
                      && tasks.find(t => !t.photo)?.bedId === 'house-a-3';
              }"""))
        walk.locator('[data-hook="walk-close"]').click()
        page.set_viewport_size({'width': 390, 'height': 844})
        def open_repair():
            return marker.is_visible() and page.evaluate("""() => {
                const b = LRFApp.state.plan.lrfNext.waterFeed;
                const job = LRFWalkLog.tasks(b).find(t => t.photo);
                const leak = LRFWalkLog.walks(b)[0].leaks[job.id];
                return !job.done && !leak.fixedAt;
            }""")
        check('The split still needs repair when the grower leaves the walk', open_repair())
        marker.click()
        page.locator('[data-hook="wf-leak-corner"]').get_by_role('button', name=re.compile('To do')).click()
        repair = walk.get_by_role('button', name='Mark fixed', exact=True)
        check('Opening the map repair shows the photo and leaves the split open',
              repair.is_visible() and walk.get_by_role('img').is_visible() and open_repair(), walk.inner_text())
        walk_press('Done')
        page.locator('[data-hook="wf-check-leak"]').click()
        check('Opening the same repair from Water still waits for the grower',
              repair.is_visible() and open_repair(), walk.inner_text())
        repair.click()
        check('Mark fixed closes only the repair and leaves the root inspection open',
              not marker.count() and page.evaluate("""() => {
                  const b = LRFApp.state.plan.lrfNext.waterFeed;
                  const jobs = LRFWalkLog.tasks(b);
                  const job = jobs.find(t => t.photo);
                  return job.done && !jobs.find(t => !t.photo).done && !!LRFWalkLog.walks(b)[0].leaks[job.id].fixedAt;
              }"""))
        walk_press('Undo')
        check('Undo of the repair restores the leak card', open_repair() and not errors, errors)
        # The inspection is still owed tomorrow even if no midday check is due.
        page.locator('[data-hook="wf-leak-walk"]').click()
        repair.click()
        walk_press('Done')
        tomorrow = '2027-05-14'
        page.clock.set_fixed_time(tomorrow + 'T14:00:00Z')
        page.locator('[data-hook="wf-walk"]').click()
        job = page.evaluate('LRFWalkLog.tasks(LRFApp.state.plan.lrfNext.waterFeed).find(t => !t.done)')
        inspection = stop.locator('[data-task="' + job['id'] + '"]')
        check('The next walk still lists the inspection at the house without a new midday question',
              inspection.is_visible() and job['text'] in inspection.inner_text()
              and not stop.get_by_role('button', name=re.compile('^How do they hold up')).count())
        inspection.get_by_role('button').click()
        recorded = page.evaluate('id => LRFApp.state.plan.lrfNext.waterFeed.tasks[id].tick.on', job['id'])
        check('Finishing the inspection records its own day and takes it off the walk',
              recorded == tomorrow and inspection.count() == 0)
        walk_press('Undo')
        page.locator('[data-hook="wf-walk"]').click()
        check('One Undo restores the inspection without reopening the leak',
              inspection.is_visible() and not marker.count() and not errors, errors)
        walk_press('Done')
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
        dry_check(tomorrow)
        for answer in ('firm', 'flagged', 'limp'):
            page.locator('[data-hook="wf-walk"]').click()
            stop.get_by_role('button', name=re.compile('^How do they hold up.*Full size')).click()
            walk.locator(f'[data-answer={answer}]').click()
            page.wait_for_timeout(320)
            next_key.click()
            st = water_state(tomorrow)
            check(f'A {answer} answer does not change a run while the repaired valve is held',
                  st['status'] == 'as-approved' and st['call'] is None, st)
            walk.locator('[data-hook="walk-close"]').click()
        dry_check('2027-05-17')
        page.locator('[data-hook="wf-walk"]').click()
        stop.get_by_role('button', name=re.compile('^How do they hold up.*Full size')).click()
        walk.locator('[data-answer=limp]').click()
        page.wait_for_timeout(320)
        next_key.click()
        # Multiple crops with a midday question get one page each: Cherry follows Full size.
        second_crop_page = walk.locator('[data-page="mid:cherry"]').is_visible()
        st_free = water_state('2027-05-17')
        check('Once the valve is free, limp plants and dry soil call for water today, and a second crop gets its own midday page',
              second_crop_page
              and st_free['call'] and st_free['call']['action'] == 'Water today'
              and st_free['reading'] and st_free['reading']['meter']['band'] == 'Too dry'
              and not errors, [second_crop_page, st_free, errors])
        walk.locator('[data-hook="walk-close"]').click()
        # #1179: House A plant walk (one question a page: Lush, two signs, three stems,
        # cherry balanced) at 360x640, close and reopen with answers kept, no movement after press, and one Undo a page.
        page.set_viewport_size({'width': 360, 'height': 640})
        page.clock.set_fixed_time('2027-06-28T13:00:00Z')
        page.evaluate("""() => {
            LRFClimateView.walkDays = () => null;
            LRFApp.saveWaterFeed({}, 'Clear walk for plant reading check');
        }""")
        page.locator('[data-hook="wf-walk"]').click()
        plants_btn = stop.locator('[data-hook="walk-plants"]')
        first_row_ok = (plants_btn.is_visible()
                        and 'How do the plants look?' in plants_btn.inner_text()
                        and 'Full size, cherry' in plants_btn.inner_text())
        def btn_rects():
            return walk.evaluate("""d => [...d.querySelectorAll('.w-pg button')].map(b => {
                const r = b.getBoundingClientRect();
                return [Math.round(r.left * 10), Math.round(r.top * 10), Math.round(r.width * 10), Math.round(r.height * 10)];
            })""")
        def same_rects(a, b):
            return len(a) == len(b) and all(abs(x - y) <= 5 for ra, rb in zip(a, b) for x, y in zip(ra, rb))
        def fit_360_check():
            return walk.evaluate("""d => {
                const keys = [...d.querySelectorAll('.w-ft button')];
                const rects = keys.map(k => k.getBoundingClientRect());
                const k = d.querySelector('[data-hook="walk-next"]');
                return {
                    noX: d.scrollWidth <= d.clientWidth + 1,
                    noY: d.scrollHeight <= d.clientHeight + 1,
                    keysInView: rects.length === 2 && rects.every(r => r.top >= 0 && r.bottom <= window.innerHeight + 1
                        && r.left >= 0 && r.right <= window.innerWidth + 1),
                    label: k?.textContent.trim(),
                    disabled: Boolean(k?.disabled)
                };
            }""")
        plants_btn.click()
        next_key = walk.locator('[data-hook="walk-next"]')
        # 0.3 s guard: an immediate press right after page render is ignored.
        next_key.click()
        guard_ok = walk.locator('[data-page="look:tomato"]').is_visible()
        untouched_ok = (next_key.inner_text().strip() == 'Looks balanced'
                        and walk.locator('input[type="range"]').count() == 0
                        and walk.locator('[data-word]').count() == 5)
        look_before = btn_rects()
        walk.locator('[data-word="1"]').click()
        look_still = same_rects(look_before, btn_rects())
        fit_look = fit_360_check()
        page.wait_for_timeout(320)
        next_key.click()
        signs_open = walk.locator('[data-page="signs:tomato"]').is_visible() and next_key.inner_text().strip() == 'None of these'
        signs_before = btn_rects()
        walk.locator('[data-sign="curl"]').click()
        walk.locator('[data-sign="pale"]').click()
        signs_still = same_rects(signs_before, btn_rects())
        fit_signs = fit_360_check()
        page.wait_for_timeout(320)
        next_key.click()
        stem0_open = (walk.locator('[data-page="stem:0"]').is_visible()
                      and next_key.inner_text().strip() == 'Skip the stems'
                      and not next_key.is_disabled())
        stem_before = btn_rects()
        walk.locator('[data-mm="12"]').click()
        stem_still = same_rects(stem_before, btn_rects())
        # Second press on the chosen size clears it and restores Skip the stems.
        walk.locator('[data-mm="12"]').click()
        stem0_cleared = (walk.locator('[data-mm="12"]').get_attribute('aria-pressed') == 'false'
                         and next_key.inner_text().strip() == 'Skip the stems'
                         and not next_key.is_disabled())
        walk.locator('[data-mm="12"]').click()
        fit_stem = fit_360_check()
        page.wait_for_timeout(320)
        next_key.click()
        stem1_skip = (walk.locator('[data-page="stem:1"]').is_visible()
                      and not next_key.is_disabled()
                      and next_key.inner_text().strip() == 'Skip the stems')
        walk.locator('[data-mm="13"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        stem2_skip = (walk.locator('[data-page="stem:2"]').is_visible()
                      and not next_key.is_disabled()
                      and next_key.inner_text().strip() == 'Skip the stems')
        walk.locator('[data-mm="15"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        cherry_untouched = (walk.locator('[data-crop="cherry"]').is_visible()
                            and next_key.inner_text().strip() == 'Looks balanced')
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-page="new"]').wait_for()
        plant_saved = page.evaluate("""() => {
            const eng = LRFApp.state.engine;
            const b = LRFApp.state.plan.lrfNext.waterFeed;
            const w = b.walks?.['g-house-a|2027-06-28'];
            const p = w?.plants || {};
            const occs = LRFCore.units(eng, 'g-house-a', '2027-06-28').climate.occupants;
            const full = occs.filter(o => LRFCore.moveCropOf(eng, o) === 'tomato');
            const cherry = occs.filter(o => LRFCore.moveCropOf(eng, o) === 'cherry');
            const fullP1 = full.every(o => {
                const r = p[o.plantingId + '|1'];
                return r && r.plant === 1 && r.headScale === 1
                    && Array.isArray(r.signs) && r.signs.length === 2
                    && r.signs.includes('curl') && r.signs.includes('pale');
            });
            const stems = full.map(o => p[o.plantingId + '|2']).filter(Boolean);
            const stemOk = stems.length === 1 && stems[0].plant === 2
                && stems[0].headMm === 13 && stems[0].headScale === undefined;
            const cherryOk = cherry.length > 0 && cherry.every(o => {
                const r = p[o.plantingId + '|1'];
                return r && r.plant === 1 && r.headScale === 0 && !r.signs && !p[o.plantingId + '|2'];
            });
            const fw = LRFFarmWeek.farmWeek(eng, '2027-06-28').weeks['g-house-a'];
            return { fullCount: full.length, fullP1, stemOk, stemPlanting: stems[0]?.plantingId,
                cherryOk, moveKind: fw?.move?.kind, moveFirst: fw?.move?.first?.label };
        }""")
        # Close from Anything new? without saving so Undo stays on Cherry -> Stems, then reopen.
        walk.locator('[data-hook="walk-close"]').click()
        page.locator('[data-hook="wf-walk"]').click()
        row_after_text = stop.locator('[data-hook="walk-plants"]').inner_text()
        # Close and open again: look and signs stay selected; stem shows Saved middle: 13 mm without prefilling 3 plants.
        walk_press('Done')
        page.locator('[data-hook="wf-walk"]').click()
        reopen_row_text = stop.locator('[data-hook="walk-plants"]').inner_text()
        stop.locator('[data-hook="walk-plants"]').click()
        reopen_look_ok = (walk.locator('[data-word="1"]').get_attribute('aria-pressed') == 'true'
                          and next_key.inner_text().strip() == 'Next')
        page.wait_for_timeout(320)
        next_key.click()
        reopen_signs_ok = (walk.locator('[data-sign="curl"]').get_attribute('aria-pressed') == 'true'
                           and walk.locator('[data-sign="pale"]').get_attribute('aria-pressed') == 'true'
                           and next_key.inner_text().strip() == 'Next')
        page.wait_for_timeout(320)
        next_key.click()
        reopen_stem_ok = (walk.locator('[data-mm][aria-pressed="true"]').count() == 0
                          and 'Saved middle: 13 mm' in walk.locator('.w-cap').inner_text()
                          and next_key.inner_text().strip() == 'Keep 13 mm'
                          and not next_key.is_disabled())
        # Starting a re-measure then skipping on plant 2 drops unsaved size, keeps 13 mm, and moves to cherry.
        walk.locator('[data-mm="11"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        page.wait_for_timeout(320)
        next_key.click()
        skip_p2_ok = (walk.locator('[data-crop="cherry"]').is_visible()
                      and page.evaluate("""pid => LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28']?.plants?.[pid + '|2']?.headMm""", plant_saved['stemPlanting']) == 13)
        # Back from cherry returns to plant 1 of 3; fresh 3-plant re-measure (12, 10, 15) saves the true middle 12 mm.
        page.wait_for_timeout(320)
        walk.locator('[data-hook="walk-back"]').click()
        back_to_stem0 = walk.locator('[data-page="stem:0"]').is_visible()
        walk.locator('[data-mm="12"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-mm="10"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-mm="15"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        remeasure_mm = page.evaluate("""pid => LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28']?.plants?.[pid + '|2']?.headMm""", plant_saved['stemPlanting'])
        walk.locator('[data-hook="walk-close"]').click()
        # One Undo reverts the re-measure to 13 mm; next Undo takes back Cherry; next Undo takes back all 3 stems as one save.
        after_undo = page.evaluate("""() => {
            LRFApp.undo();
            const eng = LRFApp.state.engine;
            const occs = LRFCore.units(eng, 'g-house-a', '2027-06-28').climate.occupants;
            const full = occs.filter(o => LRFCore.moveCropOf(eng, o) === 'tomato');
            const cherry = occs.filter(o => LRFCore.moveCropOf(eng, o) === 'cherry');
            const p0 = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28']?.plants || {};
            const step0 = {
                remeasureReverted: full.some(o => p0[o.plantingId + '|2']?.headMm === 13)
            };
            LRFApp.undo();
            const p1 = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28']?.plants || {};
            const step1 = {
                cherryGone: cherry.every(o => !p1[o.plantingId + '|1']),
                fullKept: full.every(o => p1[o.plantingId + '|1']?.headScale === 1),
                stemKept: full.some(o => p1[o.plantingId + '|2']?.headMm === 13)
            };
            LRFApp.undo();
            const p2 = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28']?.plants || {};
            const step2 = {
                stemGone: full.every(o => !p2[o.plantingId + '|2']),
                signsKept: full.every(o => p2[o.plantingId + '|1']?.signs?.length === 2)
            };
            return { ...step0, ...step1, ...step2 };
        }""")
        # Skipping on plant 2 with no saved stem drops unsaved plant 1 size, saves nothing, and reaches cherry.
        page.locator('[data-hook="wf-walk"]').click()
        stop.locator('[data-hook="walk-plants"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-mm="11"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        page.wait_for_timeout(320)
        next_key.click()
        skip_fresh_ok = (walk.locator('[data-crop="cherry"]').is_visible()
                         and page.evaluate("""pid => !LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28']?.plants?.[pid + '|2']""", plant_saved['stemPlanting']))
        walk.locator('[data-hook="walk-close"]').click()
        page.set_viewport_size({'width': 390, 'height': 844})
        check('House A plant walk runs one question a page at 360x640 with no movement after a press, keeps answers across reopen, skips or re-measures stems cleanly, and undoes one page at a time',
              first_row_ok and guard_ok and untouched_ok and look_still and signs_open and signs_still
              and stem0_open and stem_still and stem0_cleared and stem1_skip and stem2_skip
              and all(f['noX'] and f['noY'] and f['keysInView'] and not f['disabled'] and f['label'] == 'Next'
                      for f in (fit_look, fit_signs, fit_stem))
              and cherry_untouched and plant_saved['fullCount'] > 0 and plant_saved['fullP1']
              and plant_saved['stemOk'] and plant_saved['cherryOk']
              and plant_saved['moveKind'] == 'move' and plant_saved['moveFirst'] == 'Warmer days'
              and all(w in row_after_text and w in reopen_row_text for w in ('Lush', 'Balanced', '13 mm'))
              and reopen_look_ok and reopen_signs_ok and reopen_stem_ok
              and skip_p2_ok and back_to_stem0 and remeasure_mm == 12 and skip_fresh_ok
              and after_undo['remeasureReverted'] and after_undo['cherryGone']
              and after_undo['fullKept'] and after_undo['stemKept']
              and after_undo['stemGone'] and after_undo['signsKept']
              and not errors,
              {'first_row_ok': first_row_ok, 'guard_ok': guard_ok, 'untouched_ok': untouched_ok,
               'still': [look_still, signs_still, stem_still], 'fits': [fit_look, fit_signs, fit_stem],
               'signs_open': signs_open, 'stem_flags': [stem0_open, stem0_cleared, stem1_skip, stem2_skip],
               'cherry_untouched': cherry_untouched, 'plant_saved': plant_saved,
               'reopen': [reopen_look_ok, reopen_signs_ok, reopen_stem_ok, skip_p2_ok, back_to_stem0, remeasure_mm, skip_fresh_ok],
               'row_after': row_after_text, 'after_undo': after_undo, 'errors': errors})
        # #1102: Anything new? pages at 360x640 — Septoria (patches, 1 spot), Thrips (two places + photo),
        # reopen/edit keeping same id & photo, Take it out + Undo, Feeding leaves feed row unchanged,
        # every tile code in F.PROBLEMS, House B omits tomato-only problems & keeps dual yellowLower, Nothing new saves step.
        page.set_viewport_size({'width': 360, 'height': 640})
        page.clock.set_fixed_time('2027-06-28T13:00:00Z')
        feed_before_1102 = page.evaluate("""() => {
            LRFApp.saveWaterFeed({}, 'Clear walk for problem pages check');
            const fw = LRFFarmWeek.farmWeek(LRFApp.state.engine, '2027-06-28').weeks['g-house-a'];
            return JSON.stringify(fw?.rows?.feed || null);
        }""")
        page.locator('[data-hook="wf-walk"]').click()
        stop.get_by_role('button', name=re.compile('^Anything')).click()
        fit_new_360 = fit_360_check()
        new_clean_ok = (walk.locator('[data-page="new"]').is_visible()
                        and fit_new_360['noX'] and fit_new_360['noY'] and fit_new_360['keysInView']
                        and fit_new_360['label'] == 'Nothing new' and not fit_new_360['disabled']
                        and 'Not sure' not in walk.inner_text())
        # Collect every tile & "Something else" code across House A groups, and check all images loaded.
        def press_back():
            page.wait_for_timeout(320)
            walk.locator('[data-hook="walk-back"]').click()
        def audit_house_groups():
            codes = []
            broken_imgs = []
            water_codes = []
            feed0_yellow = []
            img_check_js = """async () => {
                const imgs = [...document.querySelectorAll('.w-pg img')];
                await Promise.all(imgs.map(i => i.complete ? null : new Promise(r => { i.addEventListener('load', r, { once: true }); i.addEventListener('error', r, { once: true }); })));
                return {
                    codes: [...document.querySelectorAll('.w-pg [data-code]')].map(b => b.dataset.code),
                    yellows: [...document.querySelectorAll('.w-pg [data-code="yellowLower"]')].map(b => b.innerText.trim()),
                    broken: imgs.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src)
                };
            }"""
            for grp in ('pests', 'leaves', 'fruit', 'stems', 'water'):
                walk.locator(f'[data-group="{grp}"]').click()
                res = walk.evaluate(img_check_js)
                if grp == 'water':
                    water_codes = res['codes']
                else:
                    codes.extend(res['codes'])
                broken_imgs.extend(res['broken'])
                more_btn = walk.locator('[data-hook="walk-more"]')
                if more_btn.count():
                    more_btn.click()
                    codes.extend(walk.evaluate("""() => [...document.querySelectorAll('.w-pg [data-code]')].map(b => b.dataset.code)"""))
                    press_back()
                press_back()
            walk.locator('[data-group="feed"]').click()
            broken_imgs.extend(walk.evaluate(img_check_js)['broken'])
            for side in ('0', '1'):
                walk.locator(f'[data-feed-side="{side}"]').click()
                res = walk.evaluate(img_check_js)
                codes.extend(res['codes'])
                broken_imgs.extend(res['broken'])
                if side == '0':
                    feed0_yellow = res['yellows']
                    more_btn = walk.locator('[data-hook="walk-more"]')
                    if more_btn.count():
                        more_btn.click()
                        codes.extend(walk.evaluate("""() => [...document.querySelectorAll('.w-pg [data-code]')].map(b => b.dataset.code)"""))
                        press_back()
                press_back()
            press_back()
            return {'codes': codes, 'water': water_codes, 'broken': broken_imgs, 'feed0_yellow': feed0_yellow}
        audit_a = audit_house_groups()
        # Add Septoria: patches, back of bed 2.
        walk.locator('[data-group="leaves"]').click()
        walk.locator('[data-code="septoria"]').click()
        find_sept_init = (walk.locator('[data-page="find"]').is_visible()
                          and 'Check' in walk.inner_text()
                          and next_key.inner_text().strip() == 'A few plants'
                          and not next_key.is_disabled())
        find_before = btn_rects()
        walk.locator('[data-severity="patches"]').click()
        find_still = same_rects(find_before, btn_rects())
        fit_find_360 = fit_360_check()
        page.wait_for_timeout(320)
        next_key.click()
        where_init_disabled = (walk.locator('[data-page="where"]').is_visible()
                               and next_key.is_disabled()
                               and next_key.inner_text().strip() == 'Press a spot')
        where_before = btn_rects()
        walk.locator('[data-bed="house-a-2"][data-spot="back"]').click()
        where_still = same_rects(where_before, btn_rects())
        fit_where_360 = fit_360_check()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-page="new"]').wait_for()
        # Add Thrips: ordinary "A few plants" default, two places + photo via App.keepThumb.
        walk.locator('[data-group="pests"]').click()
        walk.locator('[data-code="thrips"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-bed="house-a-2"][data-spot="back"]').click()
        walk.locator('[data-bed="house-a-3"][data-spot="door"]').click()
        walk.locator('input[type="file"]').set_input_files(Path(sys.argv[1]) / 'pictures/find-t-thrips.webp')
        walk.locator('[data-hook="walk-photo"][aria-pressed="true"]').wait_for()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-page="new"]').wait_for()
        saved_1102 = page.evaluate("""() => {
            const w = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28'];
            const rows = Object.values(w?.problems || {});
            const sept = rows.find(r => r.code === 'septoria');
            const thrips = rows.find(r => r.code === 'thrips');
            return {
                count: rows.length,
                septOk: sept?.severity === 'patches'
                    && JSON.stringify(LRFWalkLog.placesOf(sept)) === JSON.stringify([{ bedId: 'house-a-2', spot: 'back' }]),
                thripsId: thrips?.id || null,
                thripsPhoto: thrips?.photo || null,
                thripsThumbOk: Boolean(thrips?.photo && LRFThumbs.get(thrips.photo)),
                thripsSev: thrips?.severity,
                thripsPlaces: LRFWalkLog.placesOf(thrips)
            };
        }""")
        # Reopen Thrips, change to Patches + add a third spot, keep same id & photo; then Take it out & Undo.
        walk.locator('[data-group="pests"]').click()
        thrips_tile_pressed = walk.locator('[data-code="thrips"]').get_attribute('aria-pressed') == 'true'
        walk.locator('[data-code="thrips"]').click()
        walk.locator('[data-severity="patches"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        photo_kept_btn = walk.locator('[data-hook="walk-photo"]').get_attribute('aria-pressed') == 'true'
        walk.locator('[data-bed="house-a-4"][data-spot="middle"]').click()
        save_label_ok = next_key.inner_text().strip() == 'Save'
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-page="new"]').wait_for()
        edited_1102 = page.evaluate("""prev => {
            const w = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28'];
            const thrips = Object.values(w?.problems || {}).find(r => r.code === 'thrips');
            return {
                sameId: thrips?.id === prev.thripsId,
                samePhoto: thrips?.photo === prev.thripsPhoto,
                sev: thrips?.severity,
                placesLen: LRFWalkLog.placesOf(thrips).length
            };
        }""", saved_1102)
        walk.locator('[data-group="pests"]').click()
        walk.locator('[data-code="thrips"]').click()
        walk.locator('[data-hook="walk-remove"]').click()
        walk.locator('[data-page="new"]').wait_for()
        removed_and_undone = page.evaluate("""prevId => {
            const w1 = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28'];
            const gone = !Object.values(w1?.problems || {}).some(r => r.code === 'thrips');
            LRFApp.undo();
            const w2 = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28'];
            const back = Object.values(w2?.problems || {}).find(r => r.code === 'thrips');
            return { gone, restored: back?.id === prevId && LRFWalkLog.placesOf(back).length === 3 };
        }""", saved_1102['thripsId'])
        # LRFApp.undo() closes the active walk modal; reopen Anything new? for the Feeding and Something else checks.
        page.locator('[data-hook="wf-walk"]').click()
        stop.get_by_role('button', name=re.compile('^Anything')).click()
        # Feeding find leaves farmWeek feed row unchanged; "Something else" word opens without a picture (.w-nop).
        walk.locator('[data-group="feed"]').click()
        walk.locator('[data-feed-side="0"]').click()
        walk.locator('[data-code="kDef"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-bed="house-a-2"][data-spot="door"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-page="new"]').wait_for()
        feed_after_1102 = page.evaluate("""() => {
            const fw = LRFFarmWeek.farmWeek(LRFApp.state.engine, '2027-06-28').weeks['g-house-a'];
            return JSON.stringify(fw?.rows?.feed || null);
        }""")
        walk.locator('[data-group="leaves"]').click()
        walk.locator('[data-hook="walk-more"]').click()
        walk.locator('[data-code="earlyBlight"]').click()
        nop_ok = walk.locator('.w-nop').is_visible() and walk.locator('.w-stage img').count() == 0
        walk.locator('[data-hook="walk-close"]').click()
        # House B (cucumbers + peppers): no tomato-only codes, dual yellowLower tiles, Nothing new saves K.step('look').
        page.locator('[data-hook="wf-walk"]').click()
        stop_b = walk.locator('[data-garden="g-house-b"]')
        stop_b.get_by_role('button', name=re.compile('^Anything')).click()
        audit_b = audit_house_groups()
        page.wait_for_timeout(320)
        next_key.click()
        step_b_saved = page.evaluate("""() => {
            const w = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-b|2027-06-28'];
            return Boolean(w?.steps?.look?.n >= 1);
        }""")
        walk_press('Done')
        codes_check = page.evaluate("""([aCodes, bCodes]) => {
            const P = LRFCore.PROBLEMS;
            const badA = aCodes.filter(c => !P[c]);
            const badB = bCodes.filter(c => !P[c]);
            const tomatoOnlyInB = bCodes.filter(c => {
                const crops = P[c]?.crops;
                return Array.isArray(crops) && crops.length > 0 && !crops.includes('cucumber') && !crops.includes('pepper');
            });
            return { badA, badB, tomatoOnlyInB };
        }""", [audit_a['codes'], audit_b['codes']])
        page.set_viewport_size({'width': 390, 'height': 844})
        check('Anything new? pages record multi-place finds with photos, edit/undo cleanly, keep feed unchanged, fit at 360x640, and filter House B by its crops',
              new_clean_ok and find_sept_init and find_still and where_init_disabled and where_still
              and fit_find_360['noX'] and fit_find_360['noY'] and fit_find_360['keysInView']
              and fit_where_360['noX'] and fit_where_360['noY'] and fit_where_360['keysInView']
              and saved_1102['count'] == 2 and saved_1102['septOk'] and saved_1102['thripsThumbOk']
              and saved_1102['thripsSev'] == 'few'
              and saved_1102['thripsPlaces'] == [{'bedId': 'house-a-2', 'spot': 'back'}, {'bedId': 'house-a-3', 'spot': 'door'}]
              and thrips_tile_pressed and photo_kept_btn and save_label_ok
              and edited_1102['sameId'] and edited_1102['samePhoto'] and edited_1102['sev'] == 'patches' and edited_1102['placesLen'] == 3
              and removed_and_undone['gone'] and removed_and_undone['restored']
              and feed_before_1102 == feed_after_1102 and nop_ok and step_b_saved
              and audit_a['water'] == ['leak', 'drySpot', 'puddle'] and audit_b['water'] == ['leak', 'drySpot', 'puddle']
              and len(audit_b['feed0_yellow']) == 2
              and not audit_a['broken'] and not audit_b['broken']
              and not codes_check['badA'] and not codes_check['badB'] and not codes_check['tomatoOnlyInB']
              and not errors,
              {'new_clean_ok': new_clean_ok, 'find_sept_init': find_sept_init, 'still': [find_still, where_still],
               'fits': [fit_new_360, fit_find_360, fit_where_360], 'saved': saved_1102, 'edited': edited_1102,
               'removed_and_undone': removed_and_undone, 'feed_same': feed_before_1102 == feed_after_1102,
               'nop_ok': nop_ok, 'step_b_saved': step_b_saved, 'water': [audit_a['water'], audit_b['water']],
               'feed0_yellow': audit_b['feed0_yellow'], 'broken': [audit_a['broken'], audit_b['broken']],
               'codes_check': codes_check, 'errors': errors})
        # #1103: Open finds across 3 Mondays at 360x640 (Leaf mold June 21 -> June 28 Better -> July 5 Gone -> July 12 not asked;
        # Thrips with grower photo stays open when Same; Back shows saved answer pressed; Undo takes back one answer).
        page.set_viewport_size({'width': 360, 'height': 640})
        page.clock.set_fixed_time('2027-06-28T13:00:00Z')
        tiny_png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg=='
        page.evaluate("""uri => {
            const K = LRFWalkLog;
            LRFThumbs.put('walk-thrips-june21', uri);
            let b = {};
            b = K.problem(b, 'g-house-a', '2027-06-21', {
                id: 'mold-june21',
                code: 'leafMold',
                severity: 'few',
                places: [{ bedId: 'house-a-3', spot: 'middle' }],
                at: '2027-06-21T13:00:00Z'
            });
            b = K.problem(b, 'g-house-a', '2027-06-21', {
                id: 'thrips-june21',
                code: 'thrips',
                severity: 'few',
                places: [{ bedId: 'house-a-2', spot: 'back' }, { bedId: 'house-a-3', spot: 'door' }],
                photo: 'walk-thrips-june21',
                at: '2027-06-21T13:05:00Z'
            });
            LRFApp.saveWaterFeed(b, 'Seed June 21 finds for #1103');
        }""", tiny_png)
        def walk_to_problems():
            page.locator('[data-hook="wf-walk"]').click()
            stop.locator('[data-hook="walk-plants"]').click()
            for _ in range(8):
                pg_id = walk.locator('[data-page]').get_attribute('data-page') or ''
                if pg_id.startswith('open:') or pg_id == 'new':
                    break
                page.wait_for_timeout(320)
                next_key.click()
        walk_to_problems()
        open1_pg = walk.locator('[data-page^="open:"]')
        open1_pg.wait_for()
        mold_note = walk.locator('.w-q p').inner_text().strip()
        mold_init_ok = (walk.locator('.w-q h1').inner_text().strip() == 'Leaf mold'
                        and mold_note == 'Is it better? Bed 3, in the middle, June 21.'
                        and next_key.is_disabled() and next_key.inner_text().strip() == 'Choose one'
                        and 'lab result is back' not in walk.inner_text().lower())
        mold_before = btn_rects()
        walk.locator('[data-answer="better"]').click()
        mold_still = same_rects(mold_before, btn_rects())
        fit_open_360 = fit_360_check()
        page.wait_for_timeout(320)
        next_key.click()
        # Second open find: Thrips with grower's own photo.
        walk.locator('[data-page^="open:"]').wait_for()
        thrips_open_ok = (walk.locator('.w-q h1').inner_text().strip() == 'Thrips'
                          and walk.locator('.w-stage img').get_attribute('src') == tiny_png
                          and 'Bed 2, at the back; bed 3, by the door, June 21.' in walk.locator('.w-q p').inner_text())
        walk.locator('[data-answer="same"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        june28_reached_new = walk.locator('[data-page="new"]').is_visible()
        # Pressing Back returns to Thrips with Same still pressed and Next enabled.
        press_back()
        back_pressed_ok = (walk.locator('[data-answer="same"]').get_attribute('aria-pressed') == 'true'
                           and next_key.inner_text().strip() == 'Next' and not next_key.is_disabled())
        walk.locator('[data-hook="walk-close"]').click()
        # Monday July 5: Leaf mold comes back; answer Gone, test Undo, re-answer Gone; Thrips Same.
        page.clock.set_fixed_time('2027-07-05T13:00:00Z')
        walk_to_problems()
        walk.locator('[data-page^="open:"]').wait_for()
        july5_mold_back = walk.locator('.w-q h1').inner_text().strip() == 'Leaf mold'
        walk.locator('[data-answer="gone"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        july5_undo_ok = page.evaluate("""() => {
            const w1 = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-07-05'];
            const hadGone = Object.values(w1?.answers || {}).some(a => a.find === 'mold-june21' && a.answer === 'gone');
            LRFApp.undo();
            const w2 = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-07-05'];
            const cleared = !Object.values(w2?.answers || {}).some(a => a.find === 'mold-june21');
            return hadGone && cleared;
        }""")
        walk_to_problems()
        walk.locator('[data-page^="open:"]').wait_for()
        walk.locator('[data-answer="gone"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        walk.locator('[data-page^="open:"]').wait_for()
        walk.locator('[data-answer="same"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        july5_reached_new = walk.locator('[data-page="new"]').is_visible()
        walk.locator('[data-hook="walk-close"]').click()
        # Monday July 12: Leaf mold is closed (not asked); only Thrips appears before Anything new? (1 open page).
        page.clock.set_fixed_time('2027-07-12T13:00:00Z')
        walk_to_problems()
        walk.locator('[data-page^="open:"]').wait_for()
        july12_only_thrips = walk.locator('.w-q h1').inner_text().strip() == 'Thrips'
        walk.locator('[data-answer="gone"]').click()
        page.wait_for_timeout(320)
        next_key.click()
        july12_reached_new = walk.locator('[data-page="new"]').is_visible()
        walk.locator('[data-hook="walk-close"]').click()
        # Sample tick on wherePage (runs once #1091 K.sample is merged).
        has_samples_api = page.evaluate("typeof LRFWalkLog.sample === 'function' && typeof LRFWalkLog.openSamples === 'function'")
        sample_ok = True
        if has_samples_api:
            page.clock.set_fixed_time('2027-06-28T13:00:00Z')
            page.evaluate("LRFApp.saveWaterFeed({}, 'Clear walk for sample tick check')")
            page.locator('[data-hook="wf-walk"]').click()
            stop.get_by_role('button', name=re.compile('^Anything')).click()
            walk.locator('[data-group="feed"]').click()
            walk.locator('[data-feed-side="0"]').click()
            walk.locator('[data-code="kDef"]').click()
            page.wait_for_timeout(320)
            next_key.click()
            walk.locator('[data-bed="house-a-2"][data-spot="door"]').click()
            sample_btn = walk.locator('[data-hook="walk-sample"]')
            sample_btn_ok = sample_btn.is_visible() and sample_btn.inner_text().strip() == 'Tissue sample taken'
            s_before = btn_rects()
            sample_btn.click()
            sample_still = same_rects(s_before, btn_rects())
            page.wait_for_timeout(320)
            next_key.click()
            walk.locator('[data-page="new"]').wait_for()
            sample_saved = page.evaluate("""() => {
                const w = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28'];
                const prob = Object.values(w?.problems || {}).find(r => r.code === 'kDef');
                const samp = prob ? w?.samples?.[prob.id] : null;
                return Boolean(prob && samp && samp.kind === 'tissue' && samp.takenOn === '2027-06-28');
            }""")
            sample_undo = page.evaluate("""() => {
                LRFApp.undo();
                const w = LRFApp.state.plan.lrfNext.waterFeed.walks?.['g-house-a|2027-06-28'];
                return !Object.keys(w?.problems || {}).length && !Object.keys(w?.samples || {}).length;
            }""")
            # Re-add with sample, jump to July 5 and check "7 days at the lab".
            page.locator('[data-hook="wf-walk"]').click()
            stop.get_by_role('button', name=re.compile('^Anything')).click()
            walk.locator('[data-group="feed"]').click()
            walk.locator('[data-feed-side="0"]').click()
            walk.locator('[data-code="kDef"]').click()
            page.wait_for_timeout(320)
            next_key.click()
            walk.locator('[data-bed="house-a-2"][data-spot="door"]').click()
            walk.locator('[data-hook="walk-sample"]').click()
            page.wait_for_timeout(320)
            next_key.click()
            walk.locator('[data-hook="walk-close"]').click()
            page.clock.set_fixed_time('2027-07-05T13:00:00Z')
            walk_to_problems()
            walk.locator('[data-page^="open:"]').wait_for()
            lab_days_ok = ('7 days at the lab.' in walk.locator('.w-q p').inner_text()
                           and 'lab result is back' not in walk.inner_text().lower())
            walk.locator('[data-hook="walk-close"]').click()
            sample_ok = sample_btn_ok and sample_still and sample_saved and sample_undo and lab_days_ok
        page.set_viewport_size({'width': 390, 'height': 844})
        check('Open finds come back before Anything new? across three Mondays with user photo, Back state, Undo, 0px drift, and 360x640 fit',
              mold_init_ok and mold_still and fit_open_360['noX'] and fit_open_360['noY'] and fit_open_360['keysInView']
              and thrips_open_ok and june28_reached_new and back_pressed_ok
              and july5_mold_back and july5_undo_ok and july5_reached_new
              and july12_only_thrips and july12_reached_new and sample_ok and not errors,
              {'mold_init_ok': mold_init_ok, 'mold_note': mold_note, 'mold_still': mold_still,
               'fit': fit_open_360, 'thrips_open_ok': thrips_open_ok, 'june28_new': june28_reached_new,
               'back_pressed_ok': back_pressed_ok, 'july5': [july5_mold_back, july5_undo_ok, july5_reached_new],
               'july12': [july12_only_thrips, july12_reached_new], 'has_samples_api': has_samples_api,
               'sample_ok': sample_ok, 'errors': errors})
        page.evaluate("""() => {
            const at = (day, hour) => new Date(Date.UTC(2027, 4, day, hour)).toISOString();
            const gardenId = 'g-house-a';
            const bedId = 'house-a-3';
            const east = { id: 'east', name: 'Full size', gardenId, beds: [bedId], rate: 1 };
            const p = { id: 'p', gardenId, bedId, spot: 'middle', gateway: 'Barn', channel: 'soil_ch1', startAt: at(1, 6) };
            LRFApp.saveWaterFeed({ zones: { east }, probePlacements: { p },
                soil: { r1: { ...p, id: 'r1', at: at(8, 12), kind: 'soilmoisture', value: 21 } } }, 'Unmarked soil meter');
        }""")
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
                p904.locator('[data-hook=wf-phone-soil]').click()
            else:
                p904.evaluate("LRFApp.setView('water')")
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
            climateCard: document.querySelectorAll('#swWrap [data-hook="climate-phone"]').length,
        })"""
        before_join = phone_join.evaluate(phone_cards)
        join_btn.click()
        phone_join.wait_for_function("LRFApp.friendsFarm() && LRFApp.syncInfo().status === 'empty'")
        after_join_before_cancel = phone_join.evaluate(phone_cards)
        start_cancel = phone_join.locator('[data-hook="start-dialog"] button:has-text("Cancel")')
        if start_cancel.is_visible():
            start_cancel.click()
        after_cancel = phone_join.evaluate(phone_cards)
        phone_join.evaluate("() => { const h2 = document.querySelector('#swWrap h2'); if (h2) h2._keep910 = true; }")
        phone_join.evaluate("() => LRFApp.sync().run('poll')")
        same_heading = phone_join.evaluate("() => Boolean(document.querySelector('#swWrap h2')?._keep910)")
        phone_join.evaluate("() => LRFApp.sync().disconnect()")
        after_disconnect = phone_join.evaluate(phone_cards)
        check('On a 390 px phone, joining a friend’s farm removes owner-only Water and feed and Greenhouses cards from Tasks at once without redrawing on routine sync polls',
              before_join == {'view': 'sow', 'phone': True, 'friend': False, 'water': True, 'climate': True, 'wf': 1, 'climateCard': 1}
              and after_join_before_cancel == {'view': 'sow', 'phone': True, 'friend': True, 'water': False, 'climate': False, 'wf': 0, 'climateCard': 0}
              and after_cancel == {'view': 'sow', 'phone': True, 'friend': True, 'water': False, 'climate': False, 'wf': 0, 'climateCard': 0}
              and same_heading is True
              and after_disconnect == {'view': 'sow', 'phone': True, 'friend': False, 'water': True, 'climate': True, 'wf': 1, 'climateCard': 1}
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
        browser.close()
except Exception as exc:
    failed.append(str(exc))
finally:
    server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed)+len(failed), 'failed':failed}))
sys.exit(bool(failed))
