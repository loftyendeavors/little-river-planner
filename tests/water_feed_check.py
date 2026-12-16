"""Exercise first setup, the phone refill card and the irrigation dashboard on the made-up farm."""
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
        def shown(selector):
            return page.locator(selector).is_visible()
        def water_parts():
            # the page's ways in, wherever they stand: its tab, Assumptions' button, its lists on Tasks and on Supplies
            page.evaluate("LRFApp.setView('sow')")
            tasks = page.locator('[data-hook=wf-tasks]').count()
            page.evaluate("LRFApp.setView('trays'); LRFTraysView.setTab('supplies')")
            supplies = page.locator('#wfSuppliesHeading').count()
            page.evaluate("LRFApp.setView('assume')")
            button = shown('[data-hook=wf-assumptions]')
            page.evaluate("LRFApp.setView('map')")
            return {'tab': shown('[data-view-btn=water]'), 'assumptions': button, 'tasks': tasks, 'supplies': supplies}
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
        check('Switched off in Features, for the farm: no tab, no button on Assumptions, nothing on Tasks or Supplies, and the plan says off',
              water_parts() == {'tab': False, 'assumptions': False, 'tasks': 0, 'supplies': 0} and page.evaluate("LRFApp.state.plan.settings.features.water") is False)
        switch('water', 'on')
        check('Switched on again, it brings the page back', shown('[data-view-btn=water]') and page.evaluate("LRFApp.state.plan.settings.features.water") is True)
        press('Water')
        check_current_words('Fertility')
        gardens = page.get_by_label('Garden', exact=True)
        check('First use asks for a garden without repeating an empty equipment row per garden',
              gardens.is_visible() and page.get_by_role('button', name='Add tank', exact=True).count() == 0
              and 'Choose a garden' in page.locator('#wfWrap').inner_text())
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
        press('Add tank')
        fill('Recipe name', 'Test stock')
        fill('Final stock volume (gal)', '5')
        fill('Test feed (lb per batch)', '4')
        press('Save recipe')
        fill('Tank name', 'Test tank')
        fill('Tank batch size (gal)', '5')
        press('Save equipment')
        check('The garden kept its equipment through first product and recipe setup',
              page.get_by_text('Test tank', exact=True).first.is_visible())
        press('Request refill')
        press('Add reminder')
        garden_id = gardens.input_value()
        gardens.select_option('')
        check('Fertility opens with the requested job, its reason, and a separate group for unconfigured gardens',
              page.get_by_role('heading', name='Needs attention', exact=True).is_visible()
              and page.get_by_text('Confirmed empty tank', exact=True).is_visible()
              and page.get_by_role('heading', name='Your gardens', exact=True).is_visible())
        page.get_by_role('button',name='Refill Test tank',exact=False).click()
        check('Opening a refill focuses the named card', page.evaluate(
            "document.activeElement.contains(document.querySelector('[data-hook=wf-complete]'))"))
        page.set_viewport_size({'width': 390, 'height': 844})
        page.get_by_role('button', name='Refilled as shown', exact=True).wait_for()
        check('The phone names tank, prepared recipe and batch size before completion',
              all(t in page.locator('#swWrap').inner_text() for t in ('Test tank', '4 lb Test feed', '5 gal batch')))
        press('Refilled as shown')
        check('One tap records one refill and shows nothing due',
              page.get_by_text('Nothing due', exact=True).is_visible()
              and page.evaluate("LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed,'refill').length") == 1)
        page.set_viewport_size({'width': 1480, 'height': 900})
        press('Water')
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
              for word in ('This week', 'Season plan', 'Soil and tissue tests', 'Setup')))
        dialog.get_by_text('Setup · 1 tank, 0 zones', exact=True).click()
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
        press('Products and recipes')
        check('Assumptions shows product analysis and the recipe per gallon',
              dialog.get_by_role('row',name='Test feed',exact=False).is_visible() and '0.8 lb Test feed per gallon' in dialog.inner_text())
        press('Done')
        press('Soil tests')
        press('Review lab result')
        fill('Lab and report ID','Sample report')
        fill('Extraction method or tissue stage','Reported extract')
        page.get_by_text('Paste readings from a spreadsheet',exact=True).click()
        fill('Readings from spreadsheet','Calcium\t12\tppm\nPotassium\t8\tppm')
        press('Review reading')
        def count_labs():
            return page.evaluate("Object.keys(LRFApp.state.plan.lrfNext.waterFeed.labs || {}).length")
        check('Review shows the original values and leaves the plan untouched',
              count_labs()==0 and dialog.get_by_role('row',name='Calcium',exact=False).get_by_text('12 ppm').is_visible())
        page.get_by_label('Include Potassium',exact=True).uncheck()
        press('Add reading')
        press('Back to report')
        check('Returning to the report keeps the full draft and its selections',
              page.get_by_label('Include Calcium',exact=True).is_checked() and not page.get_by_label('Include Potassium',exact=True).is_checked())
        press('Import selected readings')
        check('Only selected readings appear in the garden history', count_labs()==1
              and page.get_by_role('row',name='Calcium',exact=False).get_by_text('12 ppm').is_visible()
              and page.get_by_role('row',name='Potassium',exact=False).count()==0)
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
        page.get_by_label('remaining full batches',exact=False).fill('9')
        page.get_by_text('Remaining field applications',exact=True).click()
        fill('Test feed (field lb)','24')
        check('Remaining batches and field demand share one 10-percent reserve and bag rounding',
              'Test feed · 1 bag × 20 lb' in page.get_by_role('dialog').inner_text()
              and '60 lb planned · 66 lb including spare' in page.get_by_role('dialog').inner_text())
        with page.expect_download() as dl:
            press('Download order list')
        with open(dl.value.path(), encoding='utf-8') as f:
            exported = f.read()
            check('The order list preserves its input quantities, pack size and shelf credit',
                  all(text in exported for text in ('Test tank · 9 batch(es) × 5 gal','Test feed · 24 lb',
                      '1 bag × 20 lb · 60 lb planned · 66 lb with spare · 47 lb on hand')))
        press('Done')
        check('Preparing the order leaves the plan untouched',before_order==page.evaluate('LRFApp.contentKey()'))
        page.evaluate("""() => { const W = LRFWaterFeed, b = LRFApp.state.plan.lrfNext.waterFeed, tank = Object.values(b.tanks)[0];
            LRFApp.saveWaterFeed(W.put(b, 'requests', { id: 'asked', tankId: tank.id, cycle: W.cycle(b, tank.id), reason: 'Confirmed empty tank', at: new Date().toISOString() }), 'A refill asked for'); }""")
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
        check('Switched off, a bed’s panel has no way in to the garden’s records, and the refill that is due is not counted in the work to do',
              (way_on, way_off) == (1, 0) and todo_on - todo_off == 1, [way_on, way_off, todo_on, todo_off])
        check('Switched off, the page and its lists go, and every record stays in the plan',
              water_parts() == {'tab': False, 'assumptions': False, 'tasks': 0, 'supplies': 0} and page.evaluate("JSON.stringify(LRFApp.state.plan.lrfNext.waterFeed)") == book_on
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
              page.evaluate("JSON.stringify(LRFApp.state.plan.lrfNext.waterFeed)") == book_on and water_parts() == {'tab': True, 'assumptions': True, 'tasks': 1, 'supplies': 1})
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
        before=page.evaluate('LRFApp.contentKey()')
        press('Add Dosatron')
        garden=page.get_by_label('Garden for this injector')
        garden.select_option(index=1)
        selected=garden.input_value()
        page.get_by_label('Fertilizer setup').select_option('weight')
        fill('Fertilizer name','Sample soluble fertilizer')
        page.get_by_text('Other label nutrients and bag size').click()
        fill('Bag weight (lb)','25')
        fill('N on label (%)','10')
        fill('Fertilizer in this batch (lb)','1')
        fill('Final stock volume (gal)','5')
        fill('Injection ratio','1:100')
        check('One setup sheet shows the mix weight and constant feed before making any changes',
              '1 lb Sample soluble fertilizer' in page.get_by_role('status').last.inner_text()
              and page.get_by_label('Use constant feed for this garden').is_checked() and page.evaluate('LRFApp.contentKey()')==before)
        press('Save Dosatron')
        check('One save creates one product, stock recipe and named garden injector',
              page.evaluate("['products','recipes','tanks'].every(k=>Object.keys(LRFApp.state.plan.lrfNext.waterFeed[k]).length===1)")
              and page.get_by_label('Garden',exact=True).input_value()==selected)
        press('Record watering')
        fill('Metered gallons','200')
        check('The usual injector, dial and ppm are visible without opening a second control',
              'Constant feed · Sample soluble fertilizer · 1:100' in page.get_by_role('dialog').inner_text()
              and not page.get_by_label('Fertilizer used').is_visible() and '0.04 lb N estimated' in page.get_by_role('dialog').inner_text())
        page.get_by_text('Change feed for this watering',exact=True).click()
        page.get_by_label('Fertilizer used').select_option(index=2)
        page.get_by_label('When was the injector on?').select_option('part')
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
        check('Season records the injector estimate separately from dry product and tank mixing',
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
        page.get_by_label('Fertilizer used').select_option('plain')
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
        press('Edit injector')
        page.get_by_label('Use constant feed for this garden').uncheck()
        press('Save equipment')
        press('Record watering')
        check('Turning off the garden default removes the prefill and preserves the saved doses',
              'Constant feed ·' not in page.get_by_role('dialog').inner_text()
              and page.evaluate("LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed,'run').every(g=>g.chosen.feed)"))
        press('Cancel')
        press('Use constant feed')
        page.get_by_role('dialog').get_by_role('button',name='Use constant feed').click()
        press('Record watering')
        page.get_by_text('Time, status and controller details',exact=True).click()
        fill('Run started at',f'{year}-06-11T15:00')
        check('Backdating asks what ran and keeps a previous day out of the automatic feed',
              page.get_by_label('Fertilizer used').input_value()=='' and 'choose what ran' in page.get_by_role('dialog').inner_text())
        press('Cancel')
        press('Add Dosatron')
        page.get_by_label('Garden for this injector').select_option(index=2)
        second=page.get_by_label('Garden for this injector').input_value()
        page.get_by_label('Fertilizer',exact=True).select_option(index=1)
        fill('Target ppm N','100')
        fill('Injection ratio','1:200')
        check('A target ppm and dial calculate the five-gallon stock recipe before saving',
              '8.345' in page.get_by_role('dialog').inner_text() and '100 ppm N at the emitter' in page.get_by_role('dialog').inner_text())
        press('Save Dosatron')
        page.reload()
        page.wait_for_function('window.LRFApp?.state.ready')
        press('Water')
        press('Record watering')
        page.get_by_label('Garden watered').select_option(second)
        check('Reload keeps the second garden’s 100 ppm mix at 1:200 and its own injector',
              '1:200 · 100 ppm N' in page.get_by_role('dialog').inner_text()
              and page.evaluate("Object.values(LRFApp.state.plan.lrfNext.waterFeed.constantFeed).filter(x=>x.tankId).length===2"))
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
        feed_of = lambda pid: page.locator(f'[data-hook=wf-planting-feed-source][data-planting-id="{pid}"]').inner_text()
        check('Unticked plantings read Plain water before any fertilizer injector is set up',
              all(feed_of(pid) == 'Plain water' for pid in (p1, p2, p3)))
        page.locator('[data-hook=wf-feed-injector-add]').click()
        fill('Injector name', 'Injector 2')
        fill('Feed strength (mS/cm)', '10.5')
        press('Save injector')
        high_err = page.get_by_role('dialog').get_by_role('alert').inner_text()
        fill('Feed strength (mS/cm)', '-1')
        press('Save injector')
        low_err = page.get_by_role('dialog').get_by_role('alert').inner_text()
        check('Feed strengths outside 0 to 10 mS/cm are refused without saving',
              '0 to 10' in high_err and '0 to 10' in low_err
              and page.evaluate("!(LRFApp.state.plan.lrfNext.waterFeed.feedInjectors || []).length"))
        fill('Feed strength (mS/cm)', '2.7')
        page.locator(f'[data-hook=wf-inj-planting][data-planting-id="{p1}"]').check()
        page.locator(f'[data-hook=wf-inj-planting][data-planting-id="{p2}"]').check()
        press('Save injector')
        check('Ticking two plantings on Injector 2 shows its name and strength while unticked stays Plain water',
              feed_of(p1) == 'Injector 2 · 2.7 mS/cm' and feed_of(p2) == 'Injector 2 · 2.7 mS/cm' and feed_of(p3) == 'Plain water')
        page.locator('[data-hook=wf-feed-injector-add]').click()
        fill('Injector name', 'Injector 3')
        fill('Feed strength (mS/cm)', '1.8')
        press('Save injector')
        page.get_by_role('button', name='Edit Injector 3', exact=True).click()
        page.locator(f'[data-hook=wf-inj-planting][data-planting-id="{p1}"]').check()
        press('Save injector')
        moved_state = page.evaluate("""([a, b]) => {
            const list = LRFApp.state.plan.lrfNext.waterFeed.feedInjectors || [];
            const i2 = list.find(x => x.name === 'Injector 2'), i3 = list.find(x => x.name === 'Injector 3');
            return { i2: i2?.plantingIds || [], i3: i3?.plantingIds || [], hasA: (i2?.plantingIds || []).includes(a), hasB: (i2?.plantingIds || []).includes(b) };
        }""", [p1, p2])
        check('Ticking a planting under a second injector removes it from the first',
              feed_of(p1) == 'Injector 3 · 1.8 mS/cm' and feed_of(p2) == 'Injector 2 · 2.7 mS/cm' and feed_of(p3) == 'Plain water'
              and not moved_state['hasA'] and moved_state['hasB'] and moved_state['i3'] == [p1], moved_state)
        page.evaluate('LRFApp.undo()')
        restored_state = page.evaluate("""() => {
            const list = LRFApp.state.plan.lrfNext.waterFeed.feedInjectors || [];
            return { i2: list.find(x => x.name === 'Injector 2')?.plantingIds || [], i3: list.find(x => x.name === 'Injector 3')?.plantingIds || [] };
        }""")
        check('Undo restores both injectors to their prior plantings',
              feed_of(p1) == 'Injector 2 · 2.7 mS/cm' and feed_of(p2) == 'Injector 2 · 2.7 mS/cm'
              and sorted(restored_state['i2']) == sorted([p1, p2]) and restored_state['i3'] == [], restored_state)
        page.locator('[data-hook=wf-feed-injector-add]').click()
        fill('Injector name', 'Injector 1')
        fill('Feed strength (mS/cm)', '1.5')
        press('Save injector')
        check('At most three fertilizer injectors can be added',
              page.locator('[data-hook=wf-feed-injector-row]').count() == 3
              and page.locator('[data-hook=wf-feed-injector-add]').count() == 0
              and 'Up to three fertilizer injectors' in page.locator('[data-hook=wf-feed-injectors]').inner_text()
              and not errors)
        page.clock.set_fixed_time(f'{year}-07-20T14:00:00Z')
        press('Soil tests')
        houses = page.evaluate("""() => {
            const gs = LRFApp.state.plan.gardens || [];
            const ha = gs.find(g => g.name === 'House A') || gs[0];
            const hb = gs.find(g => g.name === 'House B') || gs[1];
            return { a: ha.id, aName: ha.name, b: hb.id, bName: hb.name };
        }""")
        page.get_by_label('Garden', exact=True).select_option(houses['a'])
        page.locator('[data-hook=wf-lab-report-add]').click()
        fill('Sample name', 'Tunnel A spring')
        fill('Lab number', 'L-101')
        fill('Sample date', f'{year}-03-10')
        fill('Soluble salts (mmhos/cm)', '1.1')
        fill('Nitrate-N (ppm)', '8')
        fill('pH', '6.4')
        press('Save lab report')
        mar_status = page.locator('[data-hook=wf-lab-report-status]').first.inner_text()
        check('March lab result of 1.1 mmhos/cm reads Baseline, not Below target',
              mar_status == 'Baseline' and '1.1' in page.locator('[data-hook=wf-lab-baseline-line]').inner_text(), mar_status)
        page.get_by_label('Garden', exact=True).select_option('')
        page.locator('[data-hook=wf-lab-report-add]').click()
        fill('Sample name', 'Tunnel A spring')
        matched_garden = page.locator('[data-hook=wf-lab-garden]').input_value()
        matched_note = page.locator('[data-hook=wf-lab-matched-area]').inner_text()
        fill('Lab number', 'L-204')
        fill('Sample date', f'{year}-07-10')
        fill('Soluble salts (mmhos/cm)', '2.6')
        fill('Nitrate-N (ppm)', '140')
        press('Save lab report')
        page.get_by_label('Garden', exact=True).select_option(houses['a'])
        statuses_a = page.locator('[data-hook=wf-lab-report-status]').all_inner_texts()
        check('Second report with the same sample name lands on House A automatically and July 2.6 reads In range',
              matched_garden == houses['a'] and houses['aName'] in matched_note and 'In range' in statuses_a and 'Baseline' in statuses_a,
              {'matched': matched_garden, 'statuses': statuses_a})
        page.get_by_label('Garden', exact=True).select_option(houses['b'])
        page.locator('[data-hook=wf-lab-report-add]').click()
        fill('Sample name', 'House B soil')
        fill('Sample date', f'{year - 1}-03-10')
        fill('Soluble salts (mmhos/cm)', '2.6')
        press('Save lab report')
        status_b = page.locator('[data-hook=wf-lab-report-status]').first.inner_text()
        check('A lab result older than twelve months reads Check due', status_b == 'Check due', status_b)
        page.evaluate('LRFApp.undo()')
        check('Undo removes the last added lab report cleanly',
              page.locator('[data-hook=wf-lab-report-row]').count() == 0 and not errors)
        # An imported unreadable date renders safely as Check date across Now and Soil tests
        page.evaluate("""([gid, y]) => {
            const b = LRFApp.state.plan.lrfNext?.waterFeed || {};
            const list = [...(b.labReports || []), { id: 'bad-d-ui', gardenId: gid, bedIds: [], sampleName: 'Imported Bad Date', labNumber: '', date: y + '-02-30', solubleSalts: 1.5, nitrate: null, ammonium: null, ph: null, organicMatter: null }];
            LRFApp.saveWaterFeed({ ...b, labReports: list }, 'Imported bad date test');
        }""", [houses['b'], year])
        bad_status = page.locator('[data-hook=wf-lab-report-row][data-report-id=bad-d-ui] [data-hook=wf-lab-report-status]').inner_text()
        press('Now')
        now_bad_text = page.locator(f'[data-hook=wf-house-baseline][data-garden-id="{houses["b"]}"]').inner_text()
        press('Soil tests')
        check('Imported lab report with unreadable date renders Check date across Now and Soil tests without crashing',
              bad_status == 'Check date' and 'Check date' in now_bad_text and not errors,
              {'soil': bad_status, 'now': now_bad_text, 'errors': errors})
        page.evaluate('LRFApp.undo()')
        # Editing a bed-scoped report preserves inactive beds even when only other fields change
        beds_a = page.evaluate("""gid => (LRFApp.state.plan.beds || []).filter(b => b.gardenId === gid && b.active !== false).slice(0, 2).map(b => b.id)""", houses['a'])
        page.get_by_label('Garden', exact=True).select_option(houses['a'])
        page.locator('[data-hook=wf-lab-report-add]').click()
        fill('Sample name', 'Tunnel A two-bed')
        fill('Sample date', f'{year}-07-12')
        fill('Soluble salts (mmhos/cm)', '2.4')
        page.locator('details.wf-section summary').click()
        for bid in beds_a:
            page.locator(f'[data-hook=wf-lab-bed][data-bed-id="{bid}"]').check()
        press('Save lab report')
        page.evaluate("""([gid, b2]) => {
            const bed = (LRFApp.state.plan.beds || []).find(b => b.gardenId === gid && b.id === b2);
            if (bed) bed.active = false;
        }""", [houses['a'], beds_a[1]])
        page.get_by_role('button', name='Edit Tunnel A two-bed', exact=True).click()
        fill('pH', '6.3')
        press('Save lab report')
        after_one_inactive = page.evaluate("""() => (LRFApp.state.plan.lrfNext.waterFeed.labReports || []).find(r => r.sampleName === 'Tunnel A two-bed')?.bedIds || []""")
        page.evaluate("""([gid, b1]) => {
            const bed = (LRFApp.state.plan.beds || []).find(b => b.gardenId === gid && b.id === b1);
            if (bed) bed.active = false;
        }""", [houses['a'], beds_a[0]])
        page.get_by_role('button', name='Edit Tunnel A two-bed', exact=True).click()
        fill('pH', '6.5')
        press('Save lab report')
        after_all_inactive = page.evaluate("""() => (LRFApp.state.plan.lrfNext.waterFeed.labReports || []).find(r => r.sampleName === 'Tunnel A two-bed')?.bedIds || []""")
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
        page.get_by_role('button', name='Edit Tunnel A two-bed', exact=True).click()
        page.locator('[data-hook=wf-lab-garden]').select_option('')
        press('Save lab report')
        area_err = page.get_by_role('dialog').get_by_role('alert').inner_text()
        after_clear = page.evaluate("""() => {
            const wf = LRFApp.state.plan.lrfNext.waterFeed;
            return {
                reportBeds: (wf.labReports || []).find(r => r.sampleName === 'Tunnel A two-bed')?.bedIds || [],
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
        browser.close()
except Exception as exc:
    failed.append(str(exc))
finally:
    server.shutdown()
print(json.dumps({'passed': len(passed), 'of': len(passed)+len(failed), 'failed':failed}))
sys.exit(bool(failed))
