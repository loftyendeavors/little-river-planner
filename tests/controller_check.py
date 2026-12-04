"""Prove the inactive controller read path on a running planner, including the first-write snapshot."""
import functools
import http.server
import json
import shutil
from pathlib import Path
import sys
import threading
from playwright.sync_api import sync_playwright

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed = [], []
try:
    with sync_playwright() as pw:
        browser_path = '/tmp/chromium' if Path('/tmp/chromium').exists() else (shutil.which('google-chrome') or shutil.which('chromium'))
        browser = pw.chromium.launch(executable_path=browser_path, args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1280, 'height': 840}, timezone_id='UTC')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        page.evaluate("localStorage.setItem('lrf.water','1'); LRFApp.setView('water'); LRFWaterView.render()")
        page.get_by_role('button', name='Irrigation', exact=True).click()
        page.locator('[data-hook=wf-controller-read]').wait_for()
        before = page.evaluate('LRFApp.snapshots().then(x => x.rows.length)')
        if page.locator('[data-hook=wf-controller-read]').inner_text() == 'No controller read': passed.append('The page says No controller read before the first read')
        else: failed.append('The page says No controller read before the first read')
        payload = {
            'version': 1, 'lastRead': '2026-12-04T21:00:00.000Z', 'from': '2026-11-04T21:00:00.000Z', 'through': '2026-12-04T21:00:00.000Z',
            'zones': [{'controller':'stand-in','controllerName':'Stand-in','providerZoneId':'z9','station':9,'name':'Odd zone'}],
            'runs': [{'providerId':'first','controller':'stand-in','controllerName':'Stand-in','providerZoneId':'z9','station':9,'zoneName':'Odd zone',
                      'startedAt':'2026-12-04T20:00:00.000Z','startMinute':'2026-12-04T20:00:00.000Z','linkKey':'["stand-in",9,"2026-12-04T20:00:00.000Z"]',
                      'durationMinutes':30,'status':'Completed','meteredGallons':None,'reportedWater':None}]
        }
        page.clock.set_fixed_time('2026-12-04T21:05:00.000Z')
        result = page.evaluate('(payload) => LRFApp.importControllerRead(payload)', payload)
        after = page.evaluate('LRFApp.snapshots().then(x => x.rows)')
        plan = page.evaluate("() => { const b=LRFApp.state.plan.lrfNext.waterFeed; return {at:b.controllerSnapshotAt, runs:Object.values(b.reports||{}).filter(r=>r.source==='Controller record').length, reviews:LRFWaterFeed.runSummary(LRFWaterFeed.groups(b,'run')).reviews.length}; }")
        if result.get('ok') and result.get('added') == 1 and len(after) == before + 1 and after[0]['name'] == 'Before the first controller run import' and plan['at'] and plan['runs'] == 1 and plan['reviews'] == 1:
            passed.append('The first controller run is saved only after one named snapshot and appears for review')
        else:
            failed.append('The first controller run is saved only after one named snapshot and appears for review')
        status = page.locator('[data-hook=wf-controller-read]').inner_text()
        if status == 'Last read 0 days ago': passed.append('The page says Last read N days ago after a read')
        else: failed.append('The page says Last read N days ago after a read')
        again = {**payload, 'lastRead':'2026-12-04T21:04:00.000Z', 'through':'2026-12-04T21:04:00.000Z', 'runs':payload['runs'] + [{**payload['runs'][0], 'providerId':'second', 'startedAt':'2026-12-04T20:40:00.000Z', 'startMinute':'2026-12-04T20:40:00.000Z', 'linkKey':'["stand-in",9,"2026-12-04T20:40:00.000Z"]'}]}
        second = page.evaluate('(payload) => LRFApp.importControllerRead(payload)', again)
        final_count = page.evaluate('LRFApp.snapshots().then(x => x.rows.length)')
        if second.get('ok') and second.get('added') == 1 and final_count == len(after): passed.append('Later controller runs do not repeat the first-write snapshot')
        else: failed.append('Later controller runs do not repeat the first-write snapshot')
        if not errors: passed.append('The controller page path raises no browser error')
        else: failed.append('The controller page path raises no browser error: ' + '; '.join(errors))
        browser.close()
except Exception as error:
    failed.append(str(error))
finally:
    server.shutdown()
print(json.dumps({'passed':len(passed),'of':len(passed)+len(failed),'failed':failed}))
sys.exit(bool(failed))
