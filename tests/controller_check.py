"""Check controller status, background imports, and take-back on a running planner."""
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

def check(name, condition):
    (passed if condition else failed).append(name)

try:
    with sync_playwright() as pw:
        browser_path = '/tmp/chromium' if Path('/tmp/chromium').exists() else (shutil.which('google-chrome') or shutil.which('chromium'))
        browser = pw.chromium.launch(executable_path=browser_path, args=['--no-sandbox'])
        page = browser.new_page(viewport={'width': 1707, 'height': 960}, timezone_id='UTC')
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(f'http://127.0.0.1:{server.server_port}/')
        page.wait_for_function('window.LRFApp?.state.ready')
        page.evaluate("localStorage.setItem('lrf.water','1'); LRFApp.setView('water')")
        check('The default Fertility screen has no Irrigation status', page.locator('[data-hook=wf-controller-read]').count() == 0)
        page.get_by_role('button', name='Irrigation', exact=True).click()
        status = page.locator('[data-hook=wf-controller-read]')
        for width, height in [(1707, 960), (3440, 1300)]:
            page.set_viewport_size({'width': width, 'height': height})
            box = status.bounding_box()
            check(f'Irrigation says No controller read in the viewport at {width} px',
                  box and 0 <= box['y'] < height and status.inner_text() == 'No controller read')
        before = page.evaluate("LRFApp.snapshots().then(x => x.rows.filter(s => s.why === 'controller-runs').length)")
        payload = {
            'version': 1, 'lastRead': '2026-12-04T21:00:00.000Z', 'through': '2026-12-04T21:00:00.000Z',
            'zones': [{'controller':'stand-in','controllerName':'Stand-in','providerZoneId':'z9','station':9,'name':'Odd zone'}],
            'runs': [{'providerId':'first','controller':'stand-in','controllerName':'Stand-in','providerZoneId':'z9','station':9,
                      'zoneName':'Odd zone','startedAt':'2026-12-04T20:00:00.000Z','durationMinutes':30,'status':'Completed','meteredGallons':None}]
        }
        page.clock.set_fixed_time('2026-12-04T21:05:00.000Z')
        page.evaluate('''() => {
          const book = LRFApp.state.plan.lrfNext?.waterFeed || {};
          LRFApp.saveWaterFeed({...book, zones:{...book.zones, typed:{id:'typed', gardenId:LRFApp.state.plan.gardens[0].id,
            name:'Typed zone', beds:[]}}}, 'Set up a zone');
        }''')
        # Use the real browser reader with a stand-in HTTP answer, including its cursor on replay.
        page.evaluate("LRFController.configure(location.origin, 'k'.repeat(24))")
        requested = []
        def serve_read(route):
            requested.append(route.request.url)
            route.fulfill(json=payload)
        page.route('**/v1/read*', serve_read)
        result = page.evaluate('LRFController.daily()')
        after = page.evaluate("LRFApp.snapshots().then(x => x.rows.filter(s => s.why === 'controller-runs'))")
        plan = page.evaluate('''() => { const b=LRFApp.state.plan.lrfNext.waterFeed;
          return {at:b.controllerSnapshotAt, runs:Object.values(b.reports||{}).filter(r=>r.source==='Controller record').length,
          reviews:LRFWaterFeed.runSummary(LRFWaterFeed.groups(b,'run')).reviews.length}; }''')
        check('The first run is saved only after one named snapshot and appears for review',
              result.get('ok') and result.get('added') == 1 and len(after) == before + 1
              and after[0]['name'] == 'Before the first controller run import' and plan['at'] and plan['runs'] == plan['reviews'] == 1)
        check('Irrigation says Last read today after a successful read', status.inner_text() == 'Last read today')
        page.evaluate('LRFApp.undo()')
        check('Undo removes the grower’s edit and keeps the automatic import',
              page.evaluate("""() => { const b = LRFApp.state.plan.lrfNext.waterFeed;
                return !b.zones?.typed && b.reports['controller:stand-in:first'] && LRFApp.state.redo.length === 1; }"""))
        page.get_by_role('button', name='Review run evidence (1)', exact=True).click()
        page.get_by_role('button', name='Take back this run', exact=True).click()
        page.get_by_role('button', name='Take back', exact=True).click()
        page.clock.set_fixed_time('2026-12-05T21:05:00.000Z')
        page.evaluate('LRFWaterView.render()')
        current = page.evaluate('LRFApp.contentKey()')
        replay = page.evaluate('LRFController.daily()')
        check('Taking back keeps the provider identity void and replay leaves the plan unchanged',
              replay.get('unchanged') and page.evaluate('LRFApp.contentKey()') == current
              and page.evaluate("""() => { const b = LRFApp.state.plan.lrfNext.waterFeed,
                id = 'controller:stand-in:first'; return b.reports[id] && b.voids[id] && LRFWaterFeed.groups(b,'run').length === 0; }"""))
        check('Replay asks for overlap from the latest run in the plan, including a voided run',
              len(requested) == 2 and 'since=2026-12-04T20%3A00%3A00.000Z' in requested[1])
        check('Irrigation says Last read 1 day ago', status.inner_text() == 'Last read 1 day ago')
        payload.update(lastRead='2026-12-05T21:04:00.000Z', through='2026-12-05T21:04:00.000Z')
        no_new = page.evaluate('LRFController.pull()')
        check('A newer read with no new records updates status without a plan edit',
              no_new.get('unchanged') and status.inner_text() == 'Last read today' and page.evaluate('LRFApp.contentKey()') == current)
        # Undo the explicit take-back, import a second event, then redo the take-back.
        page.evaluate('LRFApp.undo()')
        payload['runs'].append({**payload['runs'][0], 'providerId':'second', 'startedAt':'2026-12-05T20:40:00.000Z'})
        second = page.evaluate('LRFController.pull()')
        final_count = page.evaluate("LRFApp.snapshots().then(x => x.rows.filter(s => s.why === 'controller-runs').length)")
        check('Later controller runs do not repeat the first-write snapshot',
              second.get('ok') and second.get('added') == 1 and final_count == len(after))
        page.evaluate('LRFApp.redo()')
        check('Redo restores the grower’s take-back and keeps the second automatic import',
              page.evaluate("""() => { const b = LRFApp.state.plan.lrfNext.waterFeed;
                return b.voids['controller:stand-in:first'] && !b.voids['controller:stand-in:second'] &&
                  LRFWaterFeed.groups(b,'run').some(g => g.id === 'controller:stand-in:second'); }"""))
        check('The controller path raises no browser error', not errors)
        browser.close()
except Exception as error:
    failed.append(str(error))
finally:
    server.shutdown()
print(json.dumps({'passed':len(passed),'of':len(passed)+len(failed),'failed':failed}))
sys.exit(bool(failed))
