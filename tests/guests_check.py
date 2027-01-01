"""What a guest's own planner tells of how they get on, and "Something's Confusing" (#1927), in a real browser against the sync Worker's own code.

usage: python3 -I guests_check.py <app-dir> <repo-dir> [shots-dir]

The rules under test:
  - a guest's planner sends the setup step and its time, the pages opened and the errors, and nothing of the plan;
  - what they write goes with the page they are on, and is kept in its box while it can't be sent;
  - the strip has room of its own: nothing of the planner lies under it, on a laptop or a phone;
  - the owner's own planner sends nothing and has no strip.
"""
import json, mimetypes, os, re, socket, subprocess, sys, time, urllib.error, urllib.request
from urllib.parse import urlsplit
from playwright.sync_api import sync_playwright

app, repo = sys.argv[1], sys.argv[2]
shots = sys.argv[3] if len(sys.argv) > 3 else None
if shots:
    os.makedirs(shots, exist_ok=True)
KEY = 'two words twice two words twice'
HOME, AT = 'https://planner.farmerjosh.com', 'https://lrf-plan-sync.thelittleriverfarmcapecod.workers.dev'
PHONE = {'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True}
LAPTOP = {'viewport': {'width': 1440, 'height': 900}}
results, failed, errors = [], [], []


def check(name, ok, detail=None):
    results.append(name)
    if not ok:
        failed.append({'name': name, 'detail': detail})
    if os.environ.get('LIVE'):
        print('ok  ' if ok else 'FAIL', name, '' if ok else json.dumps(detail, default=str)[:900], file=sys.stderr, flush=True)


with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    PORT = sock.getsockname()[1]
SYNC = f'http://127.0.0.1:{PORT}'
service = subprocess.Popen(['node', os.path.join(repo, 'tools', 'sync_dev_server.mjs'), str(PORT), KEY], env={**os.environ, 'LRF_SYNC_DEV': '1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def ask(url, method='GET', body=None, headers=None):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, method=method, data=body, headers=headers or {}), timeout=20) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def dev(**what):
    return json.loads(ask(SYNC + '/__dev', 'POST', json.dumps(what).encode())[2])


offline = {'on': False}
lost = {'on': False}   # the service takes what is sent, and its answer never arrives
sick = {'on': False}   # the service answers that it can't just now
sent = []   # what went to /guest: the address, and what was said without the batch's own id, whose letters are chance


def serve(route):
    path = urlsplit(route.request.url).path.lstrip('/') or 'index.html'
    file = os.path.join(repo if path.startswith('icons/') else app, path)
    if path.startswith('data/') or not os.path.isfile(file):
        route.fulfill(status=404, body='')
        return
    with open(file, 'rb') as f:
        route.fulfill(status=200, body=f.read(), content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')


def pass_on(route):
    r = route.request
    if offline['on']:
        route.abort()
        return
    if sick['on'] and r.url.endswith('/guest'):
        route.fulfill(status=503, body='{"error":"Try again."}', content_type='application/json')
        return
    if r.url.endswith('/place'):   # the service would ask the Census Bureau itself, and what it finds there is not this check's to say
        route.fulfill(status=502, body='{"error":"The address service could not be reached."}', content_type='application/json')
        return
    if r.method == 'POST' and r.url.endswith('/guest'):
        sent.append((r.url, json.dumps(json.loads(r.post_data)['events'], ensure_ascii=False)))
    status, headers, body = ask(SYNC + r.url[len(AT):], r.method, r.post_data_buffer, {k: v for k, v in r.headers.items() if k not in ('host', 'content-length')} | {'origin': HOME})
    if lost['on']:
        route.abort()
        return
    route.fulfill(status=status, body=body, headers={k: v for k, v in headers.items() if k.lower() not in ('content-length', 'transfer-encoding', 'connection')})


# a guest's farm, made and opened without the sign-in page, which has a check of its own
ENTER = """async ([at, email, code]) => { const S = LRFApp.sync(); const asked = window.asked; const way = await S.byCode.check(at, asked.ticket, code, 'Guest'); const farms = way.farms.length ? way.farms : await S.startFarm(at, way.start, 'Ruth', '1', 'Guest'); await S.byCode.enter(at, farms[0], 'Guest'); }"""
# nothing may lie under the strip: what the page draws ends where the strip begins
ROOM = """() => { const strip = document.querySelector('.np-guest-strip').getBoundingClientRect(), b = document.body.getBoundingClientRect();
  const seen = (x, y) => document.elementFromPoint(x, y)?.className || '';
  const last = [...document.querySelectorAll('#phoneBar, .np-setup, .work, .np-maker')].filter(el => el.checkVisibility()).map(el => [el.id || el.className, Math.round(el.getBoundingClientRect().bottom)]);
  return { high: Math.round(strip.height), ends: Math.round(strip.bottom), screen: innerHeight, body: Math.round(b.bottom), top: Math.round(strip.top), last, across: [8, innerWidth / 2, innerWidth - 8].map(x => String(seen(x, strip.top + 20))), scrolls: document.documentElement.scrollHeight > innerHeight }; }"""


def roomy(got):
    return got['high'] >= 48 and got['ends'] == got['screen'] and got['body'] == got['top'] and got['last'] and all(b <= got['top'] for _, b in got['last']) and all('np-guest-strip' in x for x in got['across']) and not got['scrolls']


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])

    def device(size):
        ctx = browser.new_context(service_workers='block', reduced_motion='reduce', **size)
        ctx.route(re.compile('.*'), lambda route: route.abort())
        ctx.route(HOME + '/**', serve)
        ctx.route(AT + '/**', pass_on)
        page = ctx.new_page()
        page.set_default_timeout(8000)
        page.on('pageerror', lambda e: None if 'made up' in str(e) else errors.append(str(e)[:400]))
        page.clock.install()
        page.goto(HOME + '/?passphrase')
        page.wait_for_function('window.LRFApp && LRFApp.state.ready')
        return page

    def shot(page, name):
        if shots:
            page.screenshot(path=os.path.join(shots, name + '.png'))

    def pass_time(page, seconds):
        for _ in range(seconds // 10):   # in short steps, so that what is asked of the service is answered before its time is up
            page.clock.run_for(10000)
            page.wait_for_timeout(40)

    def enter(page, email):
        page.evaluate("async ([at, email]) => { window.asked = await LRFApp.sync().byCode.send(at, email); }", [AT, email])
        code = re.search(r'\b(\d{3}) (\d{3})\b', json.dumps(dev()['mail'])).expand(r'\1\2')
        page.evaluate(ENTER, [AT, email, code])

    try:
        for _ in range(300):
            try:
                dev(mail=True)
                break
            except (urllib.error.URLError, ConnectionError):
                time.sleep(0.05)
        owner = device(LAPTOP)
        owner.evaluate("([at, key]) => LRFApp.sync().connect(at, key, 'Laptop')", [AT, KEY])
        ticket = owner.evaluate("LRFApp.sync().me.address('owner@example.com')")['ticket']
        code = re.search(r'\b(\d{3}) (\d{3})\b', json.dumps(dev()['mail'])).expand(r'\1\2')
        owner.evaluate("([t, c]) => LRFApp.sync().me.confirm('owner@example.com', t, c, 'Joshua')", [ticket, code])
        owner.evaluate("LRFApp.sync().growers.add('ruth@example.com')")
        log = lambda: owner.evaluate("LRFApp.sync().growers.look().then(x => x.growers[0].log)")

        ruth = device(LAPTOP)
        ruth.wait_for_selector('.np-setup')
        check('before a farm is opened there is no strip', ruth.locator('.np-guest-strip').count() == 0)
        enter(ruth, 'ruth@example.com')
        strip = ruth.locator('[data-hook="guest-strip"]')
        strip.wait_for()
        ruth.evaluate("document.querySelector('.np-setup') || LRFFarmSetup.open()")   # the sign-in page opens it at this point
        room = ruth.evaluate(ROOM)
        check('a guest has the strip under the setup, with room of its own', roomy(room), room)
        shot(ruth, 'setup-laptop')

        # ── a step, its time, and an error ──
        ruth.locator('[data-hook="setup-box"]').fill('12 Nowhere')
        ruth.locator('[data-hook="setup-find"]').click()
        ruth.wait_for_function("/Add your town|could not/.test(document.querySelector('.np-setup-said').textContent)")
        pass_time(ruth, 40)
        ruth.wait_for_timeout(300)
        got = log()
        check('the owner reads the step, the time on it and the trouble met there', got and got['step'] == 'farm' and 30 <= got['secs']['farm'] <= 45 and got['errors'] and got['errors'][0]['page'] == 'farm' and got['stopped'], got)
        pass_time(ruth, 300)
        ruth.wait_for_timeout(300)
        idle = log()['secs']['farm']
        check('a page left open with nobody at it is not time spent', idle <= 150, idle)

        check('the owner reads what it was opened on, and the day by the guest’s own clock', got['opens'] == {'computer': 1} and got['days'] == [ruth.evaluate('LRFEngine.d2s(new Date())')], [got['opens'], got['days']])

        # ── what they write ──
        strip.click()
        sheet = ruth.locator('[data-hook="guest-sheet"]')
        check('the sheet says who reads it, and from which page', 'Goes to Joshua' in sheet.inner_text() and 'Farm' in sheet.inner_text(), sheet.inner_text())
        ruth.locator('[data-hook="guest-words"]').fill('Is my road an address?')
        shot(ruth, 'ask-laptop')
        lost['on'] = True
        ruth.locator('[data-hook="guest-send"]').click()
        ruth.wait_for_function("/no connection/.test(document.querySelector('[data-hook=guest-sheet]').textContent)")
        sheet.get_by_role('button', name='Close').click()
        strip.click()
        check('words that could not be sent are still in the box', ruth.locator('[data-hook="guest-words"]').input_value() == 'Is my road an address?')
        lost['on'] = False
        ruth.locator('[data-hook="guest-send"]').click()
        sheet.wait_for(state='detached')
        got = log()
        check('what they write arrives once, with its page, though the first answer was lost', [(a['text'], a['page']) for a in got['asks']] == [('Is my road an address?', 'farm')], got['asks'])

        # ── the planner behind the setup ──
        ruth.evaluate("LRFApp.startPlan({ farm: 'Ruth Farm', year: 2027, frostLast: '04-20', frostFirst: '10-20' })")
        ruth.wait_for_function('!LRFApp.isSample()')
        ruth.goto(HOME + '/?passphrase')
        ruth.wait_for_function('window.LRFApp && LRFApp.state.ready && !document.querySelector(".np-setup")')
        strip.wait_for()
        sick['on'] = True
        for view in ('map', 'sow', 'assume'):
            ruth.evaluate('view => LRFApp.setView(view)', view)
            room = ruth.evaluate(ROOM)
            check(f'the strip has room of its own under {view}', roomy(room), room)
            shot(ruth, view + '-laptop')
        # a menu opened at the foot of the page: its last line is on the page and takes the press
        low = ruth.evaluate("""() => { const key = Object.assign(document.createElement('button'), { style: 'position: fixed; bottom: 4px; left: 600px' }); document.body.append(key);
          LRFCard.menu({ title: 'Bed 7', items: [['a', 'One', () => {}], ['b', 'Two', () => {}], ['c', 'Three', () => {}]] }, key);
          const last = [...document.querySelectorAll('[data-hook="card-menu-item"]')].pop(), b = last.getBoundingClientRect(), hit = document.elementFromPoint(b.left + 20, b.bottom - 3);
          key.remove(); return [last.contains(hit), b.bottom, document.querySelector('.np-guest-strip').getBoundingClientRect().top]; }""")
        check('a menu opened low on the page ends above the strip', low[0] and low[1] <= low[2], low)
        ruth.keyboard.press('Escape')
        pass_time(ruth, 40)   # the pages opened are sent while the service can't take them, and again when it can
        sick['on'] = False
        ruth.wait_for_timeout(300)
        pass_time(ruth, 40)
        ruth.wait_for_timeout(300)
        got = log()
        check('the pages opened are counted, though the service could not take them at first', got['pages'].get('map', {}).get('n', 0) >= 1 and 'sow' in got['pages'] and 'assume' in got['pages'], got['pages'])
        # while the farm is paused nothing is taken, and what happened then comes once it is opened again
        again = "what => LRFApp.sync().growers.look().then(x => LRFApp.sync().growers[what](x.growers[0].id)).then(() => 0)"
        pass_time(ruth, 40)
        owner.evaluate(again, 'pause')
        ruth.evaluate("LRFApp.setView('orders')")
        pass_time(ruth, 70)
        shut = 'orders' in log()['pages']
        owner.evaluate(again, 'resume')
        pass_time(ruth, 70)
        ruth.wait_for_timeout(300)
        check('what happened while the farm was paused comes once it is opened again', not shut and 'orders' in log()['pages'], [shut, log()['pages']])
        ruth.evaluate("LRFApp.setView('assume')")
        before = log()['wrong']
        ruth.evaluate("""() => { for (let n = 0; n < 30; n++) Promise.reject(new Error('made up: “Bed 7” is not in the "Ruth Farm" plan, and can\\'t be \\'Bed 8\\'')); }""")
        pass_time(ruth, 40)
        ruth.wait_for_timeout(300)
        got = log()
        check('an error that comes over and over is told once', got['wrong'] == before + 1, [before, got['wrong']])
        check('an error is told without what it quotes', got['errors'][-1]['text'] == "made up: … is not in the … plan, and can't be …" and got['errors'][-1]['page'] == 'assume', got['errors'])
        whole = ' '.join(said for _, said in sent)
        told = [w for w in ('Ruth Farm', 'Bed 7', 'Bed 8', '12 Nowhere', '04-20') if w in whole]
        check('nothing of the plan is sent', not told, [(w, whole[max(0, whole.index(w) - 120):whole.index(w) + 80]) for w in told])

        # ── a phone ──
        phone = device(PHONE)
        enter(phone, 'ruth@example.com')
        phone.locator('[data-hook="guest-strip"]').wait_for()
        phone.wait_for_function("!LRFApp.isSample() && document.body.classList.contains('phone') && !document.querySelector('.np-setup')")
        for view in ('sow', 'map', 'farm'):
            phone.evaluate('view => LRFSowView.openPage(view)', view)
            room = phone.evaluate(ROOM)
            check(f'on a phone the strip has room of its own under {view}', roomy(room), room)
            shot(phone, view + '-phone')
        phone.evaluate('LRFFarmSetup.open()')
        phone.locator('.np-maker').wait_for()
        room = phone.evaluate(ROOM)
        check('and under the setup’s garden', roomy(room), room)
        shot(phone, 'garden-phone')
        phone.locator('[data-hook="guest-strip"]').click()
        foot = phone.evaluate("() => { const b = document.querySelector('[data-hook=guest-send]').getBoundingClientRect(); return [b.height, b.bottom, innerHeight]; }")
        check('its Send is all on the screen and large enough', foot[0] >= 48 and foot[1] <= foot[2], foot)
        shot(phone, 'ask-phone')

        # ── the owner's own ──
        owner.reload()
        owner.wait_for_function("window.LRFApp && LRFApp.state.ready && LRFApp.syncInfo().status !== 'checking'")
        pass_time(owner, 70)
        owner.evaluate("() => { Promise.reject(new Error('made up')); }")
        owner.wait_for_timeout(300)
        check('the owner’s own planner has no strip and sends nothing', owner.locator('.np-guest-strip').count() == 0 and not [u for u, _ in sent if '/f/' not in u], [x for x in sent if '/f/' not in x[0]])
        check('no error on any page', errors == [], errors)
    except Exception as e:
        check('the check came to its end', False, repr(e)[:1500])
        if shots:
            for n, d in enumerate(browser.contexts):
                d.pages[0].screenshot(path=os.path.join(shots, f'end-{n}.png'))
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [f['name'] for f in failed], 'details': failed, 'errors': errors}))
service.terminate()
