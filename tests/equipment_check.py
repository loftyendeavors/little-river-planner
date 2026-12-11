"""Exercise soil snapshots, archived days and Hunter run volumes on the synthetic farm."""
import functools
import http.server
import json
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
sample = json.loads((Path(__file__).resolve().parents[1] / 'tools/equipment/Sample-WH52.json').read_text())
try:
    with sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        page = browser.new_page(viewport={'width':390,'height':844}, timezone_id='America/New_York')
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        btn = lambda text: page.get_by_role('button', name=text, exact=True)
        btn('Irrigation and soil readings').click()
        page.get_by_label('Garden',exact=True).select_option(index=1)
        assert page.get_by_role('link',name='Open Hydrawise').get_attribute('href') == 'https://app.hydrawise.com/'
        def upload(payload):
            btn('Read soil probes').click()
            page.get_by_label('Ecowitt snapshot JSON').set_input_files({
                'name':'example.json','mimeType':'application/json','buffer':json.dumps(payload).encode()})
            page.get_by_label('Probe channel').select_option('soil_moisture_ec_ch1')
        upload(sample)
        dialog = page.get_by_role('dialog')
        assert '1.45 mS/cm' in dialog.inner_text() and 'Over 15 minutes old' in dialog.inner_text()
        btn('Save channel to garden').click()
        upload(sample)
        btn('Save channel to garden').click()
        assert 'already saved' in dialog.get_by_role('alert').inner_text()
        btn('Cancel').click()
        archive = {'format':'ecowitt-soil-day-v1','date':'2026-05-15','timeZone':'America/New_York','gateway':'Demo gateway','snapshots':[sample,sample]}
        upload(archive)
        btn('Save daily summary').click()
        assert page.get_by_text('Daily soil summaries · 1',exact=True).is_visible()
        page.get_by_text('Daily soil summaries · 1',exact=True).click()
        assert page.get_by_text('2026-05-15 · America/New_York · Demo gateway · WH52 · channel 1',exact=True).is_visible()
        assert page.evaluate('Object.keys(LRFApp.state.plan.lrfNext.waterFeed.soil).length') == 3
        btn('Add zone').click()
        page.get_by_label('Zone name').fill('Test station')
        page.get_by_text('Hunter controller and station',exact=True).click()
        page.get_by_label('Hydrawise controller name').fill('Trial clock')
        page.get_by_label('Hunter station number').fill('2')
        btn('Save equipment').click()
        btn('Record run').first.click()
        page.get_by_text('Use actual minutes',exact=True).click()
        page.get_by_label('Actual minutes').fill('8')
        dialog.get_by_role('button',name='Save watering',exact=True).click()
        page.get_by_text('Irrigation history · 1',exact=True).click()
        page.locator('details.wf-history > summary').filter(has_text='Test station').click()
        btn('Attach Hunter meter reading').click()
        page.get_by_label('Measured run volume').fill('37.85411784')
        page.get_by_label('Volume unit').select_option('L')
        page.get_by_label('I matched this zone', exact=False).check()
        btn('Attach reading').click()
        assert '10 gal metered' in page.locator('#wfWrap').inner_text()
        assert page.evaluate("LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed,'run').length") == 1
        # #306: legacy garden-only readings, dated placement, move at noon (08:00 EDT = 12:00 UTC), and Undo
        page.get_by_text('Soil readings · 3', exact=True).click()
        btn('Reading history').click()
        assert 'Garden-level reading' in dialog.inner_text()
        btn('Done').click()
        garden_id = page.get_by_label('Garden', exact=True).input_value()
        beds = page.evaluate("""gid => {
            const seen = new Set();
            return LRFApp.state.plan.beds
                .filter(b => b.gardenId === gid && b.active !== false)
                .filter(b => { const k = String(b.bed || b.id); if (seen.has(k)) return false; seen.add(k); return true; })
                .slice(0, 2)
                .map(b => ({ id: b.id, label: String(b.bed || b.id) }));
        }""", garden_id)
        assert len(beds) == 2, beds
        bed_a, bed_b = beds[0], beds[1]
        btn('Add zone').click()
        dialog.get_by_label('Zone name').fill('Bed 1 drip')
        dialog.get_by_text('Served beds', exact=True).click()
        dialog.get_by_label(bed_a['label'], exact=True).check()
        btn('Save equipment').click()
        btn('Place probe').click()
        dialog.get_by_label('Gateway name').fill('Demo gateway')
        dialog.get_by_label('Probe channel').select_option('soil_moisture_ec_ch1')
        dialog.get_by_label('Bed', exact=True).select_option(bed_a['id'])
        zone_value = dialog.get_by_label('Irrigation zone').input_value()
        assert zone_value, 'Expected serving zone auto-selection'
        dialog.get_by_label('Depth (in, optional)').fill('4')
        dialog.get_by_label('Distance from drip tape (in, optional)').fill('6')
        dialog.get_by_label('Placed at').fill('2026-05-15T07:00')
        btn('Save placement').click()
        assert page.get_by_text('Probe placements · 1', exact=True).is_visible()
        wrap_text = page.locator('#wfWrap').inner_text()
        assert bed_a['label'] in wrap_text and '4 in deep · 6 in from drip tape' in wrap_text
        btn('Move probe').click()
        dialog.get_by_label('Destination bed').select_option(bed_b['id'])
        dialog.get_by_label('Depth (in, optional)').fill('8')
        dialog.get_by_label('Distance from drip tape (in, optional)').fill('3')
        dialog.get_by_label('Moved at').fill('2026-05-15T08:00')
        btn('Save move').click()
        assert page.get_by_text('Probe placements · 2', exact=True).is_visible()
        page.get_by_text('Soil readings · 3', exact=True).click()
        btn('Reading history').click()
        hist_rows = [row.inner_text() for row in dialog.locator('section.wf-task').all()]
        ec_rows = [t for t in hist_rows if '1.45 mS/cm' in t]
        moist_rows = [t for t in hist_rows if 'Soil moisture 27 %' in t]
        assert ec_rows and bed_a['label'] in ec_rows[0] and '4 in deep · 6 in from drip tape' in ec_rows[0], ec_rows
        assert moist_rows and bed_b['label'] in moist_rows[0] and '8 in deep · 3 in from drip tape' in moist_rows[0], moist_rows
        btn('Done').click()
        page.evaluate('LRFApp.undo()')
        assert page.get_by_text('Probe placements · 1', exact=True).is_visible()
        after_undo = page.evaluate("""() => {
            const wf = LRFApp.state.plan.lrfNext.waterFeed;
            const active = LRFEquipment.activePlacements(wf);
            return { activeLen: active.length, bedId: active[0]?.bedId, endAt: active[0]?.endAt, voids: Object.keys(wf.voids || {}).length };
        }""")
        assert after_undo['activeLen'] == 1 and after_undo['bedId'] == bed_a['id'] and after_undo['endAt'] is None and after_undo['voids'] >= 1, after_undo
        # #307: browser running in Pacific time keeps farm-day (America/New_York) boundaries and legacy UTC entries separate
        west_page = browser.new_page(viewport={'width': 390, 'height': 844}, timezone_id='America/Los_Angeles')
        west_page.on('pageerror', lambda e: errors.append(str(e)))
        west_page.goto(f'http://127.0.0.1:{server.server_port}/')
        west_page.wait_for_function('window.LRFApp?.state.ready')
        west_btn = lambda text: west_page.get_by_role('button', name=text, exact=True)
        west_btn('Irrigation and soil readings').click()
        west_page.get_by_label('Garden', exact=True).select_option(index=1)
        west_gid = west_page.get_by_label('Garden', exact=True).input_value()
        west_page.evaluate("""gid => {
            const b = LRFApp.state.plan.lrfNext?.waterFeed || {};
            const farmArch = {
                format: 'ecowitt-soil-day-v1',
                gateway: 'Demo gateway',
                date: '2026-01-01',
                timeZone: 'America/New_York',
                snapshots: [{ code: 0, data: { soil_ch1: { soilmoisture: { value: 42, unit: '%', time: Date.parse('2026-01-02T00:30:00Z') / 1000 } } } }]
            };
            const parsed = LRFEquipment.readFile(farmArch, Date.parse('2026-01-05T12:00:00Z'));
            const farmRow = LRFEquipment.dayRecord([], 'Demo gateway', parsed[0], gid);
            const legacyRow = {
                id: 'legacy-utc-2026-01-01',
                gardenId: gid,
                gateway: 'Demo gateway',
                channel: 'soil_ch1',
                date: '2026-01-01',
                summary: { soilmoisture: [38, 49, 45, Date.parse('2026-01-01T18:00:00Z') / 1000, 5] }
            };
            LRFApp.saveWaterFeed({
                ...b,
                soilDays: { ...(b.soilDays || {}), [farmRow.id]: farmRow, [legacyRow.id]: legacyRow }
            }, 'Seed farm-day and legacy summaries');
        }""", west_gid)
        assert west_page.get_by_text('Daily soil summaries · 2', exact=True).is_visible()
        west_page.get_by_text('Daily soil summaries · 2', exact=True).click()
        farm_hist = west_page.locator('details.wf-history').filter(has_text='2026-01-01 · America/New_York · Demo gateway · Moisture probe · channel 1')
        legacy_hist = west_page.locator('details.wf-history').filter(has_text='2026-01-01 UTC (legacy) · Demo gateway · Moisture probe · channel 1')
        farm_hist.locator('summary').click()
        legacy_hist.locator('summary').click()
        farm_text = farm_hist.inner_text()
        legacy_text = legacy_hist.inner_text()
        assert '1 readings' in farm_text and '7:30 PM EST' in farm_text and 'Conflicting day summaries' not in farm_text, farm_text
        assert '5 readings' in legacy_text and 'UTC' in legacy_text and 'Legacy UTC summary' in legacy_text and 'Conflicting day summaries' not in legacy_text, legacy_text
        # Import farm-day archive under America/Los_Angeles browser TZ and verify America/New_York bucketing holds
        west_btn('Read soil probes').click()
        west_page.get_by_label('Ecowitt snapshot JSON').set_input_files({
            'name': 'jan-crossing.json',
            'mimeType': 'application/json',
            'buffer': json.dumps({
                'format': 'ecowitt-soil-day-v1',
                'gateway': 'Demo gateway',
                'date': '2026-01-01',
                'timeZone': 'America/New_York',
                'snapshots': [{'code': 0, 'data': {'soil_ch2': {'soilmoisture': {'value': 44, 'unit': '%', 'time': 1767313800}}}}]
            }).encode()
        })
        west_page.get_by_label('Probe channel').select_option('soil_ch2')
        west_dialog_text = west_page.get_by_role('dialog').inner_text()
        assert 'Daily range · 2026-01-01 · America/New_York' in west_dialog_text and '7:30 PM EST' in west_dialog_text and '1 readings' in west_dialog_text, west_dialog_text
        west_btn('Save daily summary').click()
        assert west_page.get_by_text('Daily soil summaries · 3', exact=True).is_visible()
        # Import a legacy no-timeZone archive and verify it stays labeled UTC (legacy)
        west_btn('Read soil probes').click()
        west_page.get_by_label('Ecowitt snapshot JSON').set_input_files({
            'name': 'legacy-utc.json',
            'mimeType': 'application/json',
            'buffer': json.dumps({
                'format': 'ecowitt-soil-day-v1',
                'gateway': 'Demo gateway',
                'date': '2025-12-31',
                'snapshots': [{'code': 0, 'data': {'soil_ch3': {'soilmoisture': {'value': 39, 'unit': '%', 'time': 1767211200}}}}]
            }).encode()
        })
        west_page.get_by_label('Probe channel').select_option('soil_ch3')
        legacy_dialog_text = west_page.get_by_role('dialog').inner_text()
        assert 'Daily range · 2025-12-31 UTC (legacy)' in legacy_dialog_text, legacy_dialog_text
        west_btn('Cancel').click()
        west_page.close()
        assert not errors, errors
        browser.close()
    print(json.dumps({'passed':1,'of':1,'failed':[]}))
finally:
    server.shutdown()
