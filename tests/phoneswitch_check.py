"""The switch for the jobs on the grower's own iPhone (js/phonejobs.js, js/farmday.js, js/sync.js) in a real browser, against the sync Worker's own code
served on this computer, with the made-up farm on a Friday in June.

usage: python3 -I phoneswitch_check.py <app-dir> <repo-dir> [shots-dir]

The rules under test:
  - it is off until the grower turns it on, and stands nowhere on a farm that keeps no plan in the cloud;
  - turned on, the page of jobs goes at once, and the address and the key are shown once and kept nowhere;
  - after a job is done and saved, the page says so, as Today does;
  - trouble with sending is said on the farm's page and holds up no saving;
  - a new key ends the old one, and turned off the page is gone.
"""
import datetime, functools, http.server, json, os, socket, subprocess, sys, threading, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright

app, repo = sys.argv[1], sys.argv[2]
shots = sys.argv[3] if len(sys.argv) > 3 else None
NOW, KEY = datetime.datetime(2027, 6, 25, 13, tzinfo=datetime.timezone.utc), 'two words twice two words twice'
results, failed, errors = [], [], []

def check(name, ok, detail=None):
    results.append(name)
    if not ok:
        failed.append({'name': name, 'detail': detail})

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=app))
threading.Thread(target=server.serve_forever, daemon=True).start()
ORIGIN = 'http://127.0.0.1:%d' % server.server_address[1]
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    PORT = sock.getsockname()[1]
SYNC = 'http://127.0.0.1:%d' % PORT
service = subprocess.Popen(['node', os.path.join(repo, 'tools', 'sync_dev_server.mjs'), str(PORT), KEY], env={**os.environ, 'LRF_SYNC_DEV': '1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def call(path, method='GET', body=None, token=None, origin=ORIGIN):
    headers = {'content-type': 'application/json', 'accept': 'application/json, text/event-stream', **({'origin': origin} if origin else {}), **({'authorization': 'Bearer ' + token} if token else {})}
    with urllib.request.urlopen(urllib.request.Request(SYNC + path, method=method, data=None if body is None else json.dumps(body).encode(), headers=headers), timeout=20) as r:
        return json.loads(r.read() or b'{}')
def dev(**ask):
    return call('/__dev', 'POST', ask)
def claude(key):
    """What Claude is given with that key: the page, or the number it is refused with."""
    try:
        return call('/farmday/mcp', 'POST', {'jsonrpc': '2.0', 'id': 1, 'method': 'tools/call', 'params': {'name': 'farm_day', 'arguments': {}}}, key, None)['result'].get('structuredContent')
    except urllib.error.HTTPError as error:
        return error.code
for _ in range(300):
    try:
        dev()
        break
    except (urllib.error.URLError, ConnectionError):
        time.sleep(0.05)
dev(add=(NOW - datetime.datetime.now(datetime.timezone.utc)).total_seconds())

WORD = "() => { const b = document.querySelector('[data-hook=\"phone-jobs-open\"]'); return b && b.checkVisibility() ? b.querySelector('small').textContent : null; }"
SHEET = '[data-hook="phone-jobs-sheet"]'
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = browser.new_context(viewport={'width': 1440, 'height': 1000}, timezone_id='America/New_York', reduced_motion='reduce')
    page, signal = ctx.new_page(), {'jobs': True}
    page.set_default_timeout(20000)
    page.on('pageerror', lambda e: errors.append(str(e)[:300]))
    page.clock.install(time=NOW)
    ctx.route(lambda url: not url.startswith('http://127.0.0.1'), lambda r: r.abort())
    ctx.route(lambda url: url.endswith('/farmday/record'), lambda r: r.continue_() if signal['jobs'] else r.fulfill(status=500, content_type='application/json', headers={'access-control-allow-origin': ORIGIN}, body='{"error":"The page of jobs could not be kept."}'))
    ctx.route(lambda url: url.startswith(SYNC) and signal.get('down'), lambda r: r.abort())
    js = page.evaluate
    def until(fn, arg=None):
        try:
            page.wait_for_function(fn, arg=arg, timeout=10000)
            return True
        except Exception:
            return False
    def shot(name):
        if shots:
            os.makedirs(shots, exist_ok=True)
            page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(shots, name + '.png'))
    def close():
        page.click(f'{SHEET} [aria-label="Close"]')
        page.wait_for_selector(SHEET, state='detached')
    def told():
        """The two things Claude has to be given, as they stand in the window."""
        page.wait_for_selector('[data-hook="phone-jobs-key"]')
        return page.input_value('[data-hook="phone-jobs-url"]'), page.input_value('[data-hook="phone-jobs-key"]')
    today = "() => LRFSowView.tasks().filter(t => t.due === LRFApp.today() && t.state === 'open').length"

    page.goto(ORIGIN + '/index.html')
    page.wait_for_function("LRFApp.state.ready && (LRFApp.state.plan.seedInventory || ['ready', 'failed'].includes(LRFApp.state.inventoryRead))")
    js("LRFSowView.openPage('farm')")
    check('a farm that keeps no plan in the cloud has no such line', js(WORD) is None, js(WORD))
    js("([url, key]) => LRFApp.sync().connect(url, key, 'Laptop')", [SYNC, KEY])
    check('it is off until it is turned on', until(f"() => ({WORD})() === 'Off'") and not [k for k in dev()['keys'] if k.startswith('farmday')], js(WORD))
    shot('farm-off')
    page.click('[data-hook="phone-jobs-open"]')
    shot('off')
    page.click('[data-hook="phone-jobs-on"]')
    url, key = told()
    shot('key')
    check('turned on, the address is the service’s and the key opens the page of jobs, which is there', url == SYNC + '/farmday/mcp' and isinstance(claude(key), dict) and claude(key)['days'][0]['day'] == '2027-06-25', [url, claude(key)])
    close()
    held = js("async () => { let t = JSON.stringify({ ...localStorage }) + JSON.stringify(LRFApp.state.plan) + document.documentElement.outerHTML; return t + [...document.querySelectorAll('input')].map(i => i.value).join(' '); }")
    check('once the window is closed the key is nowhere', key[3:] not in held)
    check('the farm’s page says it is on', js(WORD) == 'On', js(WORD))
    page.click('[data-hook="phone-jobs-open"]')
    check('and its window when the jobs were last sent', until("() => /^Jobs last sent \\d+:\\d\\d AM$/.test(document.querySelector('[data-hook=\"phone-jobs-sent\"]').textContent)"), page.inner_text(SHEET))
    shot('on')
    close()

    took = js("() => { const at = performance.now(); for (let i = 0; i < 3; i++) LRFFarmDay.page(); return Math.round((performance.now() - at) / 3); }")
    if os.environ.get('LIVE'):
        print('a page is made in', took, 'ms', file=sys.stderr)

    # opened with no connection, it can't know, and a press on Turn on would end a key that works
    def again():
        page.reload()
        page.wait_for_function("LRFApp.state.ready && ['ready', 'failed'].includes(LRFApp.state.inventoryRead)")
        js("LRFSowView.openPage('farm')")
    signal['down'] = True
    again()
    check('with no connection it has no line, and does not say that it is off', until("() => LRFApp.syncInfo().status !== 'checking' && !LRFApp.syncInfo().busy") and js(WORD) is None, [js(WORD), js("() => LRFApp.syncInfo().status")])
    signal['down'] = False
    again()
    check('and with one it is on as before', until(f"() => ({WORD})() === 'On'"), js(WORD))

    # a job done here, and saved
    jobs = lambda p: p['days'][0]['jobs'] if isinstance(p, dict) else []
    done = lambda p: sum(j['state'] == 'done' for j in jobs(p))
    before = claude(key)
    name = js("() => { const t = LRFSowView.tasks().find(t => t.due === LRFApp.today() && t.state === 'open' && !t.hold); LRFApp.recordWork(t.items(), { date: LRFApp.today() }); return LRFToday.nameOf(t); }")
    for _ in range(12):
        page.clock.fast_forward(20000)
        page.wait_for_timeout(400)
        if done(claude(key)) > done(before):
            break
    after = claude(key)
    check('a job done and saved is done on the page Claude reads', done(after) == done(before) + 1 and any(j['name'] == name and j['state'] == 'done' for j in jobs(after)), [name, done(before), done(after)])
    check('which is what the planner itself would say of that plan', js("() => LRFFarmDay.read().days") == (after or {}).get('days'))

    # its page can't be kept
    signal['jobs'] = False
    js("() => { const t = LRFSowView.tasks().find(t => t.due === LRFApp.today() && t.state === 'open' && !t.hold); LRFApp.recordWork(t.items(), { date: LRFApp.today() }); }")
    for _ in range(12):
        page.clock.fast_forward(20000)
        page.wait_for_timeout(400)
        if js(WORD) == 'Not sent':
            break
    check('trouble with it is said on the farm’s page, and the plan is saved all the same', js(WORD) == 'Not sent' and js("() => LRFApp.syncInfo().status") == 'in-step', [js(WORD), js("() => LRFApp.syncInfo().status")])
    page.click('[data-hook="phone-jobs-open"]')
    check('and in its window, in words', 'The page of jobs could not be kept.' in page.inner_text(SHEET), page.inner_text(SHEET))
    signal['jobs'] = True
    page.click('[data-hook="phone-jobs-new"]')
    _, second = told()
    check('a new key ends the old one, and the page goes again', second != key and claude(key) == 401 and done(claude(second)) == done(after) + 1 and js(WORD) == 'On', [claude(key), js(WORD)])
    close()
    page.set_viewport_size({'width': 390, 'height': 844})
    page.wait_for_timeout(300)
    js("LRFSowView.openPage('farm')")
    page.click('[data-hook="phone-jobs-open"]')
    fits = js(f"() => {{ const r = document.querySelector('{SHEET}').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && document.documentElement.scrollWidth <= innerWidth; }}")
    check('its window fits a phone', fits)
    shot('phone')
    page.click('[data-hook="phone-jobs-off"]')
    check('turned off, the page and the key are gone, and the farm’s page says so', until(f"() => ({WORD})() === 'Off'") and claude(second) == 401 and not [k for k in dev()['keys'] if k.startswith('farmday')], [js(WORD), dev()['keys']])
    page.click('[data-hook="phone-jobs-open"]')
    page.click('[data-hook="phone-jobs-on"]')
    told()
    shot('phone-key')
    check('nor does the page throw', not errors, errors)
    browser.close()
service.terminate()
print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [f['name'] for f in failed], 'details': failed}, ensure_ascii=False, default=str))
sys.stdout.flush()
os._exit(1 if failed else 0)
