"""The sign-in page and People and Devices in a real browser (#1796), at the planner's own address, against the sync Worker's own code served on this computer.

usage: python3 -I signin_check.py <app-dir> <repo-dir> [shots-dir]

The planner's address and its service's are answered from here: the pages from the app folder, the service from tools/sync_dev_server.mjs, with the
mail and Google standing in. The browser's own virtual device stands in for Face ID.

The rules under test:
  - while signing in is not open the planner starts as it did, and somewhere other than its own address it never asks;
  - a farm opens by the six numbers, by the button in the mail (only once pressed), by Google and by what the device knows its owner by;
  - an answer of Google's that was asked for in another browser opens nothing;
  - the farm's owner is whoever named an address first, and is never somebody invited;
  - an invitation opens the whole farm, or a helper's own page, once;
  - a device signed out from another shows no plan, keeps it, and opens again; another farm's never mixes with it;
  - a new grower starts one farm of their own, once there are terms to agree to, by a link that works once;
  - a farm that is paused says who paused it, and goes on when it is resumed.
"""
import json, mimetypes, os, re, socket, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from urllib.parse import urlsplit, parse_qs
from playwright.sync_api import sync_playwright

app, repo = sys.argv[1], sys.argv[2]
shots = sys.argv[3] if len(sys.argv) > 3 else None
if shots:
    os.makedirs(shots, exist_ok=True)
KEY = 'two words twice two words twice'
OLD = 'https://loftyendeavors.github.io'
HOME, AT = 'https://planner.farmerjosh.com', 'https://lrf-plan-sync.thelittleriverfarmcapecod.workers.dev'
PHONE = {'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True, 'user_agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1'}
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
SYNC = 'http://127.0.0.1:%d' % PORT
service = subprocess.Popen(['node', os.path.join(repo, 'tools', 'sync_dev_server.mjs'), str(PORT), KEY], env={**os.environ, 'LRF_SYNC_DEV': '1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def ask(url, method='GET', body=None, headers=None):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, method=method, data=body, headers=headers or {}), timeout=20) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()
def dev(**what):
    return json.loads(ask(SYNC + '/__dev', 'POST', json.dumps(what).encode())[2])
def code_in(mail):
    return re.search(r'\b(\d{3}) (\d{3})\b', json.dumps(mail)).expand(r'\1\2')

terms = {'on': False}
offline = {'on': False}
ships = {'on': False}   # the made-up farm comes with the page, for the device that puts it in the cloud
def serve(route):
    url = urlsplit(route.request.url)
    path = url.path.lstrip('/') or 'index.html'
    file = os.path.join(repo if path.startswith('icons/') else app, path)
    if (path.startswith('data/') and not ships['on']) or not os.path.isfile(file):
        route.fulfill(status=404, body='')
        return
    with open(file, 'rb') as f:
        body = f.read()
    if path == 'js/signin.js' and not terms['on']:
        body, n = re.subn(rb"const TERMS = \{ version: '[^']+', page: '[^']+' \};", b"const TERMS = { version: '', page: '' };", body)
        assert n == 1
    route.fulfill(status=200, body=body, content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
def pass_on(route):
    r = route.request
    if offline['on']:
        route.abort()
        return
    status, headers, body = ask(SYNC + r.url[len(AT):], r.method, r.post_data_buffer, {k: v for k, v in r.headers.items() if k not in ('host', 'content-length')} | {'origin': r.headers.get('origin', HOME)})
    route.fulfill(status=status, body=body, headers={k: v for k, v in headers.items() if k.lower() not in ('content-length', 'transfer-encoding', 'connection')})

STARTED = "window.LRFApp && LRFApp.state.ready"
TITLE = "document.querySelector('.np-si:not([data-leaving]) :is(.np-si-say, .np-pp) h1')?.textContent || ''"

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])

    class Device:
        def __init__(self, size):
            self.ctx = browser.new_context(service_workers='block', reduced_motion='reduce', permissions=['clipboard-read', 'clipboard-write', 'geolocation'], geolocation={'latitude': 41.70, 'longitude': -70.30}, **size)
            self.ctx.route(re.compile('.*'), lambda route: route.abort())
            self.ctx.route(HOME + '/**', serve)
            self.ctx.route(OLD + '/**', serve)
            self.ctx.route(AT + '/**', pass_on)
            self.google = None
            self.ctx.route('https://accounts.google.com/**', self.asked)
            self.page = self.ctx.new_page()
            self.page.set_default_timeout(20000)
            self.page.on('pageerror', lambda e: errors.append(str(e)[:400]))
        def asked(self, route):
            self.google = {k: v[0] for k, v in parse_qs(urlsplit(route.request.url).query).items()}
            route.fulfill(status=200, content_type='text/html', body='<title>Google</title>')
        def open(self, path='/'):
            self.page.goto('about:blank')
            self.page.goto(HOME + path)
            self.page.wait_for_function(STARTED)
            return self
        def title(self, want):
            try:
                self.page.wait_for_function(f"want => ({TITLE}) === want", arg=want)
                return True
            except Exception:
                return False
        def say(self):
            return self.page.evaluate(f"({TITLE}) + ' | ' + (document.querySelector('[data-hook=signin-line]')?.textContent || '')")
        def hook(self, name):
            return self.page.locator(f'[data-hook="{name}"]')
        def inside(self):
            """The sign-in page has gone and the farm's plantings are here."""
            try:
                self.page.wait_for_function("!document.querySelector('.np-si') && !LRFApp.isSample() && LRFApp.state.plan.plantings.length > 0")
                return True
            except Exception:
                return False
        def mail_in(self, address):
            self.hook('signin-email').click()
            self.hook('signin-address').fill(address)
            self.page.keyboard.press('Enter')
            self.title('Check Your Email')
            return dev()['mail']
        def by_code(self, address):
            self.hook('signin-code').fill(code_in(self.mail_in(address)))
        def people(self):
            self.page.evaluate('LRFPeoplePage.open()')
            self.page.locator('.np-pp-devices').wait_for()
        def shot(self, name):
            if shots:
                self.page.wait_for_function("!document.querySelector('canvas.np-si-field') || document.querySelector('.np-si-field[data-on]')")
                self.page.screenshot(path=os.path.join(shots, name + '.png'))
        def end(self):
            self.ctx.close()

    try:
        for _ in range(300):
            try:
                dev()
                break
            except (urllib.error.URLError, ConnectionError):
                time.sleep(0.05)

        # ── not open ──
        shut = Device(LAPTOP).open()
        check('while signing in is not open, nobody is asked to', shut.page.wait_for_function("document.querySelector('.np-setup')") and shut.page.locator('.np-si').count() == 0)
        shut.end()
        dev(mail=True)

        # ── the owner's laptop, in by the passphrase as before ──
        old = Device(LAPTOP).open('/?passphrase')
        old.page.wait_for_function("document.querySelector('.np-setup, .np-si')")
        check('the passphrase still has its way in', old.page.locator('.np-si').count() == 0)
        old.end()
        ships['on'] = True
        mine = Device(LAPTOP).open()
        ships['on'] = False
        mine.page.evaluate("([at, key]) => LRFApp.sync().connect(at, key, 'Laptop')", [AT, KEY])
        mine.page.wait_for_function("LRFApp.syncInfo().status === 'in-step'")
        check('the farm is in the cloud', mine.page.evaluate('LRFApp.syncInfo().status') == 'in-step', mine.page.evaluate('LRFApp.syncInfo()'))
        many = mine.page.evaluate('LRFApp.state.plan.plantings.length')
        mine.hook('sign-out').click()
        mine.page.locator('dialog[open]').get_by_role('button', name='Sign Out').click()
        mine.hook('people-email').wait_for()
        check('nobody signs out of a farm that knows no address to let them in again', mine.page.evaluate('LRFApp.syncInfo().status') == 'in-step')
        mine.hook('people-back').click()
        mine.page.locator('.np-si').wait_for(state='detached')

        # ── its owner names an address ──
        mine.page.evaluate("LRFSowView.openPage('farm')")
        door = mine.hook('people-open')
        door.wait_for()
        door.click()
        mine.hook('people-invite').click()
        check('nobody is invited before the farm knows its owner', mine.hook('people-address').is_visible() and mine.hook('people-name').count() == 0)
        mine.hook('people-address').fill('owner@example.com')
        mine.page.keyboard.press('Enter')
        mine.hook('people-code').wait_for()
        mine.hook('people-code').fill('000 000' if code_in(dev()['mail']) != '000000' else '111 111')
        mine.page.keyboard.press('Enter')
        mine.page.wait_for_function("document.getElementById('toast').classList.contains('show')")
        check('a wrong code names nobody', mine.page.evaluate('LRFApp.sync().me.look()')['email'] == '')
        mine.hook('people-code').fill(code_in(dev()['mail']))
        mine.page.keyboard.press('Enter')
        mine.page.wait_for_function("document.querySelector('.np-pp-folk .np-pp-row')?.textContent.includes('Owner') && document.querySelector('.np-pp-ways').textContent.includes('owner@example.com')")
        check('the address is the owner’s once its numbers are typed', mine.page.evaluate('LRFApp.sync().me.look()')['owner'])
        mine.shot('people-laptop')

        # ── two people are invited ──
        def invite(name, kind):
            mine.hook('people-invite').click()
            mine.hook('people-name').fill(name)
            if mine.hook('people-own-name').count():
                mine.hook('people-own-name').fill('Alex')
            mine.page.locator(f'.np-pp-pick[data-kind={kind}]').click()
            if name == 'Dana':
                mine.shot('invite-laptop')
            mine.hook('people-make').click()
            mine.hook('people-card').wait_for()
            if kind == 'jobs':
                check('the jobs are up before the helper is told', any(k.startswith('crew/copy') and 'jobs' in k for k in dev()['keys']))
            mine.shot('card-' + name)
            seen = mine.page.evaluate("""async () => {
              if (!window.ZXingWASM) await new Promise((done, bad) => document.head.append(Object.assign(document.createElement('script'), { src: 'readers/zxing.js', onload: done, onerror: bad })));
              ZXingWASM.prepareZXingModule({ overrides: { locateFile: () => new URL('readers/zxing.wasm', document.baseURI).href } });
              const svg = document.querySelector('.np-pp-code svg').cloneNode(true);
              svg.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
              svg.setAttribute('width', 176);
              svg.setAttribute('height', 176);
              const img = new Image();
              img.src = 'data:image/svg+xml,' + encodeURIComponent(svg.outerHTML);
              await img.decode();
              const c = Object.assign(document.createElement('canvas'), { width: 200, height: 200 }).getContext('2d');
              c.fillStyle = '#fff';
              c.fillRect(0, 0, 200, 200);
              c.drawImage(img, 12, 12);
              return (await ZXingWASM.readBarcodes(c.getImageData(0, 0, 200, 200), { formats: ['QRCode'] })).map(x => x.text); }""")
            mine.hook('people-send').click()
            mine.page.wait_for_function("document.getElementById('toast').textContent.startsWith('Copied')")
            link = mine.page.evaluate('navigator.clipboard.readText()').split(' ')[-1]
            check(f'the square on the card for {name} is read as the link that is sent', seen == [link] and link.startswith(HOME + '/#join='), [seen, len(link)])
            mine.hook('people-shut').click()
            return link[len(HOME):]
        whole, jobs = invite('Dana', 'farm'), invite('Maya', 'jobs')
        folk = mine.page.locator('.np-pp-folk').inner_text()
        check('the invited wait on the list', all(x in folk for x in ('Alex', 'Dana', 'Maya')) and folk.count('Invited, until') == 2, folk)
        codes = mine.page.evaluate("""async () => {
          const wrong = [];
          for (let n = 1; n <= 213; n += 4) {
            const text = Array.from({ length: n }, (_, i) => String.fromCharCode(33 + ((i * 31 + n * 7) % 90))).join('');
            const cells = LRFQR.make(text), size = (cells.length + 8) * 3;
            const image = new ImageData(size, size);
            image.data.fill(255);
            cells.forEach((row, y) => row.forEach((dark, x) => { if (dark) for (let a = 0; a < 9; a++) image.data.fill(0, 4 * (((y + 4) * 3 + Math.floor(a / 3)) * size + (x + 4) * 3 + a % 3), 4 * (((y + 4) * 3 + Math.floor(a / 3)) * size + (x + 4) * 3 + a % 3) + 3); }));
            const [got] = await ZXingWASM.readBarcodes(image, { formats: ['QRCode'] });
            if (!got || got.text !== text) wrong.push(n);
          }
          return wrong; }""")
        check('an address of any length is read back from its square', codes == [], codes)

        # ── a new phone, by the numbers ──
        phone = Device(PHONE).open()
        check('a browser with no farm is asked in', phone.title('See the Season Coming'), phone.say())
        phone.shot('start-phone')
        check('nothing of the planner can be reached under it', phone.page.evaluate("document.elementFromPoint(195, 60).closest('.np-si') !== null && document.querySelector('.np-si').matches(':modal')"))
        phone.hook('signin-email').click()
        phone.hook('signin-address').fill('owner@farm')
        phone.page.keyboard.press('Enter')
        check('half an address is said to be one', phone.title('Your Email') and 'whole email' in phone.say(), phone.say())
        phone.shot('email-phone')
        phone.hook('signin-address').fill('owner@example.com')
        phone.page.keyboard.press('Enter')
        phone.title('Check Your Email')
        code = code_in(dev()['mail'])
        phone.shot('code-phone')
        phone.hook('signin-code').fill('123456' if code != '123456' else '654321')
        phone.page.wait_for_function("document.querySelector('[data-hook=signin-line]').hasAttribute('data-bad')")
        check('wrong numbers are said to be wrong and can be typed again', phone.hook('signin-code').input_value() == '', phone.say())
        phone.shot('wrong-phone')
        cdp = phone.ctx.new_cdp_session(phone.page)
        cdp.send('WebAuthn.enable')
        cdp.send('WebAuthn.addVirtualAuthenticator', {'options': {'protocol': 'ctap2', 'transport': 'internal', 'hasResidentKey': True, 'hasUserVerification': True, 'isUserVerified': True, 'automaticPresenceSimulation': True}})
        phone.hook('signin-code').fill(code)
        check('the numbers open the farm', phone.inside() and phone.page.evaluate('LRFApp.state.plan.plantings.length') == many, phone.say())

        # ── the phone is to know its owner ──
        phone.hook('way-offer').wait_for()
        phone.shot('offer-phone')
        phone.hook('way-on').click()
        phone.hook('way-offer').wait_for(state='detached')
        check('the phone knows its owner from here on', [k['here'] for k in phone.page.evaluate('LRFApp.sync().passkeys.look()')['passkeys']] == [True])
        phone.page.reload()
        phone.page.wait_for_function(STARTED)
        check('a phone that is in is not asked again', phone.inside() and phone.hook('way-offer').count() == 0)
        phone.page.evaluate("""() => { const kept = localStorage.getItem('lrf-next:way'); localStorage.clear(); localStorage.setItem('lrf-next:way', kept); }""")
        phone.page.evaluate("""async () => { LRFApp.sync().disconnect(); for (const { name } of await indexedDB.databases()) await new Promise(done => { const r = indexedDB.deleteDatabase(name); r.onsuccess = r.onerror = r.onblocked = done; }); }""")
        phone.open()
        check('it greets them by the farm’s name', phone.title(phone.page.evaluate(TITLE)) and phone.page.evaluate(TITLE).startswith('Good ') and 'is ready' in phone.say(), phone.say())
        phone.shot('hello-phone')
        phone.hook('signin-face').click()
        check('what the phone knows its owner by opens the farm', phone.inside(), phone.say())

        # ── who is in, and signing one out ──
        phone.people()
        phone.shot('people-phone')
        check('the phone lists every device of its owner’s', phone.page.locator('.np-pp-devices .np-pp-row').count() >= 2 and phone.page.locator('.np-pp-devices').inner_text().count('In use now') == 1, phone.page.locator('.np-pp-devices').inner_text())
        phone.page.keyboard.press('Escape')
        phone.page.locator('.np-si').wait_for(state='detached')
        mine.hook('people-back').click()
        mine.page.locator('.np-si').wait_for(state='detached')
        mine.people()
        second = phone.ctx.new_page()
        second.goto(HOME + '/')
        second.wait_for_function(STARTED)
        waits = [bool(p.evaluate('LRFApp.windowState()')) for p in (phone.page, second)]
        while mine.page.locator('.np-pp-devices .np-pp-key:not([data-hook=people-out-here])').count():
            left = mine.page.locator('.np-pp-devices .np-pp-row').count()
            mine.page.locator('.np-pp-devices .np-pp-key:not([data-hook=people-out-here])').first.click()
            if left == 3:
                mine.shot('signout-laptop')
            mine.hook('people-yes').click()
            mine.page.wait_for_function("n => document.querySelectorAll('.np-pp-devices .np-pp-row').length === n", arg=left - 1)
        (second if waits[0] else phone.page).evaluate("LRFApp.sync().run('look').then(() => 0, () => 0)")
        check('a device signed out from elsewhere closes the farm', phone.title('Signed Out'), phone.say())
        try:
            second.wait_for_function(f"({TITLE}) === 'Signed Out'")
            shut = True
        except Exception:
            shut = False
        check('and in the second window, though only one of the two asks', sorted(waits) == [False, True] and shut, [waits, shut])
        second.close()
        phone.shot('closed-phone')
        phone.page.keyboard.press('Escape')
        phone.page.keyboard.press('Escape')
        # a browser shuts the dialog at a second Escape whatever the page says, and the page opens it again once it has heard: look after that
        phone.page.evaluate("new Promise(done => requestAnimationFrame(() => setTimeout(done)))")
        try:
            phone.page.wait_for_function("document.querySelector('.np-si:not([data-leaving])')?.open", timeout=5000)
            stays = True
        except Exception:
            stays = False
        check('no key opens it', stays)
        phone.open()
        check('nor does opening it again', phone.title('Signed Out') and phone.page.evaluate('LRFApp.state.plan.plantings.length') == many, phone.say())
        phone.open('/?practice')
        check('nor does a practice copy', phone.title('Signed Out') and not phone.page.evaluate('LRFPutAway.on'), phone.say())
        files = []
        phone.page.on('download', lambda d: files.append(d.suggested_filename))
        phone.page.evaluate('() => { window.saves = 0; LRFApp.saveNow = () => { window.saves += 1; }; }')
        phone.page.keyboard.press('Control+s')
        phone.page.keyboard.press('Control+k')
        check('nor do the save key and finding give anything of it', phone.page.evaluate('window.saves') == 0 and files == [] and phone.page.locator('dialog[open]').count() == 1)
        offline['on'] = True
        phone.open()
        check('nor does being without a signal', phone.title('Signed Out'), phone.say())
        offline['on'] = False
        phone.open()
        phone.title('Signed Out')

        # ── a farm of one's own ──
        mine.page.evaluate("LRFApp.sync().growers.add('new@example.com')")
        new = Device(LAPTOP).open()
        new.title('See the Season Coming')
        new.shot('start-laptop')
        new.by_code('new@example.com')
        check('no farm is started while there are no terms to agree to', new.title('Not Open Yet'), new.say())
        terms['on'] = True
        new.open()
        new.by_code('new@example.com')
        check('a new grower is asked where their farm is', new.title('Where Is Your Farm?'), new.say())
        new.shot('where-laptop')
        check('and told what is seen of them before the farm is made', 'will see the pages you open' in new.page.locator('.np-si-fine').inner_text() and new.page.locator('.np-si-fine a').get_attribute('href') == 'privacy.html#terms')
        new.page.get_by_role('button', name='Use Where I Am').click()
        new.page.wait_for_function("!document.querySelector('.np-si') && document.querySelector('.np-setup')")
        check('their farm is made, theirs, and set up from there', new.page.evaluate('LRFApp.sync().me.look()')['owner'] and '/f/f-' in new.page.evaluate('LRFApp.syncInfo().url'), new.page.evaluate('LRFApp.syncInfo()'))
        new.shot('setup-laptop')
        offline['on'] = True
        new.page.evaluate("LRFApp.sync().run('focus')")
        new.page.wait_for_function("LRFApp.syncInfo().status === 'waiting'")
        check('a moment without signal leaves their setup open', new.page.locator('.np-setup').count() == 1 and new.page.evaluate('LRFApp.canStartPlan()'), new.page.evaluate('LRFApp.syncInfo()'))
        new.hook('setup-farm').fill('New Farm')
        new.hook('setup-yes').click()
        new.page.wait_for_function('!LRFApp.isSample()')
        offline['on'] = False
        new.page.evaluate("LRFApp.sync().run('focus')")
        new.page.wait_for_function("LRFApp.syncInfo().status === 'in-step' && LRFApp.syncInfo().cloud")
        check('and the farm named without it goes up when it is back', new.page.evaluate('!LRFApp.isSample()'))

        # ── a grower's own link, in a text message ──
        def ask_grower(name):
            return mine.page.evaluate("name => LRFApp.sync().growers.invite(name).then(({ growers }) => LRFSignIn.growerLink(growers.find(p => p.name === name)))", name)[len(HOME):]
        ruth_link = ask_grower('Ruth')
        terms['on'] = False
        early = Device(PHONE).open(ruth_link)
        check('a link opens no farm while there are no terms, and is not used up', early.title('Not Open Yet') and not mine.page.evaluate("LRFApp.sync().growers.look()")['growers'][-1]['opened'], early.say())
        early.end()
        terms['on'] = True
        ruth = Device(PHONE).open(ruth_link)
        check('a grower’s link says who asked them, and what is seen of them', ruth.title('A Farm of Your Own to Try') and 'Alex asked you to try the planner, Ruth.' in ruth.say() and 'Alex will see' in ruth.page.locator('.np-si-fine').inner_text() and '#' not in ruth.page.url, ruth.say())
        ruth.shot('grower-phone')
        check('all of it fits on the phone', ruth.page.evaluate("(() => { const r = document.querySelector('.np-si-fine').getBoundingClientRect(); return r.bottom <= innerHeight && document.querySelector('.np-si-say h1').getBoundingClientRect().top >= 0; })()"))
        ruth.hook('signin-email').click()
        ruth.page.get_by_role('button', name='Back').click()
        check('going back from the address is to the invitation', ruth.title('A Farm of Your Own to Try'), ruth.say())
        ruth.mail_in('ruth@example.com')
        ruth.open()
        check('a page that reloads while the mail is read still has the invitation', ruth.title('A Farm of Your Own to Try'), ruth.say())
        shared = Device(PHONE).open(ruth_link)
        shared.title('A Farm of Your Own to Try')
        ruth.by_code('ruth@example.com')
        ruth.shot('where-phone')
        check('the address goes straight on to where the farm is', ruth.title('Where Is Your Farm?'), ruth.say())
        ruth.page.get_by_role('button', name='Use Where I Am').click()
        ruth.page.wait_for_function("!document.querySelector('.np-si') && document.querySelector('.np-setup')")
        her = ruth.page.evaluate('LRFApp.sync().me.look()')
        check('the farm is theirs, in the name on the link', her['owner'] and her['name'] == 'Ruth' and '/f/f-' in ruth.page.evaluate('LRFApp.syncInfo().url'), her)
        shared.hook('signin-email').click()
        shared.hook('signin-address').fill('other@example.com')
        shared.page.keyboard.press('Enter')
        check('a page left open on another phone says that the link was used, and lets its user sign in', shared.title('This Invitation Has Ended'), shared.say())
        shared.end()
        late = Device(PHONE).open(ruth_link)
        check('the link works once', late.title('This Invitation Has Ended'), late.say())
        late.page.get_by_role('button', name='Sign In Instead').click()
        late.by_code('ruth@example.com')
        late.page.wait_for_function("!document.querySelector('.np-si')")
        check('and whoever used it signs in with their address', late.page.evaluate('LRFApp.syncInfo().url') == ruth.page.evaluate('LRFApp.syncInfo().url'))
        late.end()

        # ── another person's ordinary sign-in, where a link was opened ──
        spare = Device(PHONE).open(ask_grower('Kit'))
        spare.title('A Farm of Your Own to Try')
        spare.open()
        spare.hook('signin-not').click()
        check('somebody else puts the link aside', spare.title('See the Season Coming'), spare.say())
        spare.by_code('ruth@example.com')
        spare.page.wait_for_function("!document.querySelector('.np-si')")
        check('and signs in to their own farm, with the link still good', spare.page.evaluate('LRFApp.syncInfo().url') == ruth.page.evaluate('LRFApp.syncInfo().url') and any(p['name'] == 'Kit' and p.get('key') for p in mine.page.evaluate("LRFApp.sync().growers.look()")['growers']))
        spare.end()

        # ── somebody on the owner's farm is asked to start their own ──
        pat = Device(LAPTOP).open(ask_grower('Pat'))
        pat.title('A Farm of Your Own to Try')
        mine.page.evaluate("LRFApp.sync().people.add('pat@example.com')")
        pat.by_code('pat@example.com')
        check('their link leads to their own farm, not to the one they are on', pat.title('Where Is Your Farm?'), pat.say())
        pat.open()
        pat.by_code('pat@example.com')
        check('left there, they are still offered it beside the one they are on', pat.title('Which Farm?') and pat.hook('signin-own').is_visible() and pat.hook('signin-farm').count() == 1, pat.say())
        pat.hook('signin-own').click()
        check('and it goes on from there', pat.title('Where Is Your Farm?'), pat.say())
        pat.end()

        # ── their farm is paused ──
        mine.page.evaluate("async () => { const { growers } = await LRFApp.sync().growers.look(); await LRFApp.sync().growers.pause(growers.find(p => p.name === 'Ruth').id); }")
        ruth.page.evaluate("LRFApp.sync().run('look').then(() => 0, () => 0)")
        told = ruth.page.evaluate('LRFApp.syncInfo()')
        check('a grower whose farm is paused is told who did it, and keeps working on their device', told['error'].startswith('Alex has paused this farm') and 'Alex paused this farm' in ruth.page.locator('#saveState').text_content() and not told['out'] and ruth.page.locator('.np-si').count() == 0, [ruth.page.locator('#saveState').text_content(), told])
        shut = Device(PHONE).open()
        doors = "[...document.querySelectorAll('[data-signout]')].every(key => key.hidden)"
        check('and can’t sign out of what signing in would not open', ruth.page.evaluate(doors))
        shut.by_code('ruth@example.com')
        check('and on a new device too', shut.title('This Farm Is Paused') and 'Alex' in shut.say(), shut.say())
        shut.shot('paused-phone')
        shut.end()
        mine.page.evaluate("async () => { const { growers } = await LRFApp.sync().growers.look(); await LRFApp.sync().growers.resume(growers.find(p => p.name === 'Ruth').id); }")
        ruth.page.evaluate("LRFApp.sync().run('look').then(() => 0, () => 0)")
        check('resumed, signing out is there again', not ruth.page.evaluate(doors))
        check('resumed, it goes on', ruth.page.evaluate('LRFApp.syncInfo().error') == '', ruth.page.evaluate('LRFApp.syncInfo()'))
        ruth.ctx.add_init_script("window.barSaid = []; new MutationObserver(() => { const el = document.getElementById('saveState'); if (el && barSaid.at(-1) !== el.textContent) barSaid.push(el.textContent); }).observe(document, { subtree: true, childList: true, characterData: true });")
        ruth.open()
        ruth.page.wait_for_function("LRFApp.syncInfo().checkedAt > 0 && !LRFApp.syncInfo().busy")
        bar = ruth.page.evaluate('barSaid')
        check('and as it opens nothing calls it paused', len(bar) > 0 and not any('paused' in said for said in bar), bar)
        ruth.end()

        # ── the closed phone and another farm ──
        new.page.evaluate("LRFApp.sync().people.add('both@example.com')")
        mine.page.evaluate("LRFApp.sync().people.add('both@example.com')")
        other = new.page.evaluate("LRFApp.sync().people.invite('Lee', 'farm', 'New Farm', 'Gro').then(({ invite }) => LRFSignIn.link(LRFApp.syncInfo().url, invite))")[len(HOME):]
        phone.page.evaluate('hash => { location.hash = hash; }', other[1:])
        check('an invitation pressed where the page is open already is heard, and another farm’s is told of the one held before it is used', phone.title('Another Farm') and len(new.page.evaluate("LRFApp.sync().people.look()")['invites']) == 1, phone.say())
        phone.page.get_by_role('button', name='Back').click()
        phone.title('Signed Out')
        phone.by_code('new@example.com')
        check('another farm is not opened over the one a closed phone holds', phone.title('Another Farm') and phone.page.evaluate('LRFApp.state.plan.plantings.length') == many, phone.say())
        phone.page.get_by_role('button', name='Back').click()
        phone.title('Signed Out')
        phone.by_code('owner@example.com')
        check('its own owner opens it again', phone.inside(), phone.say())
        # ── signing out the device in one's hand ──
        def signed_in():
            return len(mine.page.evaluate('LRFApp.sync().devices.look()')['devices'])
        before = signed_in()
        phone.hook('signin').wait_for(state='detached')
        phone.hook('way-offer').get_by_role('button', name='No').click()   # it stands over the bar at the foot
        phone.page.locator('.np-foot [data-place=more]').click()
        phone.shot('more-phone')
        phone.hook('more-sign-out').click()
        phone.page.locator('dialog[open]').get_by_role('button', name='Cancel').click()
        check('signing out asks first', phone.page.evaluate('LRFApp.syncInfo().configured') and signed_in() == before)
        offline['on'] = True
        phone.hook('more-sign-out').click()
        phone.page.locator('dialog[open]').get_by_role('button', name='Sign Out').click()
        phone.page.wait_for_function("document.getElementById('toast').textContent.includes('no connection')")
        offline['on'] = False
        check('and needs a connection', phone.page.locator('.np-si').count() == 0 and not phone.page.evaluate('LRFApp.syncInfo().out'))
        phone.page.evaluate("LRFApp.sync().run('look')")
        phone.page.evaluate("LRFApp.setPhone('508 555 0144')")
        phone.hook('more-sign-out').click()
        phone.page.locator('dialog[open]').get_by_role('button', name='Sign Out').click()
        check('a phone signs itself out from More', phone.title('Signed Out') and signed_in() == before - 1, [phone.say(), before, signed_in()])
        check('what was changed a moment before is in the cloud', mine.page.evaluate("LRFApp.sync().openCloud().then(() => LRFApp.state.plan.settings.phone)") == '5085550144', mine.page.evaluate('LRFApp.syncInfo()'))
        phone.open()
        check('and it stays signed out', phone.title('Signed Out'), phone.say())
        mine.page.evaluate("LRFApp.sync().people.add('again@example.com')")   # a code is mailed six times a day to one address, and no more
        phone.by_code('again@example.com')
        check('until somebody on the farm signs in', phone.inside(), phone.say())
        both = Device(PHONE).open()
        both.by_code('both@example.com')
        check('an address on two farms asks which', both.title('Which Farm?') and both.hook('signin-farm').count() == 2, both.say())
        both.shot('which-phone')
        both.hook('signin-farm').filter(has_text=f'{many:,} plantings').click()
        check('and opens the one pressed', both.inside(), both.say())
        both.end()

        # ── the button in the mail ──
        press = Device(LAPTOP).open()
        press.title('See the Season Coming')
        link = re.search(r'#in=[\w-]{43}\.\d{6}', json.dumps(press.mail_in('owner@example.com'))).group(0)
        tab = Device(LAPTOP).open('/' + link)
        check('the mail’s button waits for a press, and leaves the address', tab.title('Your Farm Is Ready') and '#' not in tab.page.url, [tab.say(), len(tab.page.url)])
        check('and says that it was asked for on another device', 'another device' in tab.say(), tab.say())
        press.open('/' + link)
        check('where it was asked for it names whose it is', press.title('Your Farm Is Ready') and 'owner@example.com' in press.say(), press.say())
        tab.hook('signin-mailed').click()
        check('and then opens the farm', tab.inside(), tab.say())
        again = Device(LAPTOP).open('/' + link)
        again.title('Your Farm Is Ready')
        again.hook('signin-mailed').click()
        again.page.wait_for_function("document.querySelector('[data-hook=signin-line]').hasAttribute('data-bad')")
        check('a used one opens nothing', not again.page.evaluate('LRFApp.syncInfo().configured'), again.say())
        for d in (press, tab, again):
            d.end()

        # ── the button in the mail, pressed on the computer that asked: it opens a second window ──
        one = Device(LAPTOP).open()
        one.title('See the Season Coming')
        link = re.search(r'#in=[\w-]{43}\.\d{6}', json.dumps(one.mail_in('owner@example.com'))).group(0)
        first, one.page = one.page, one.ctx.new_page()
        one.page.goto(HOME + '/' + link)
        check('a second window goes on from the mail', one.title('Your Farm Is Ready'), one.say())
        one.hook('signin-mailed').click()
        check('and opens the farm, which can be changed there', one.inside() and one.page.evaluate('!LRFApp.windowState()'), [one.say(), one.page.evaluate('LRFApp.windowState()')])
        two, one.page = one.page, first
        check('the window that asked says where the farm is', one.title('Open in Another Window'), one.say())
        one.shot('another-window')
        with one.page.expect_navigation():
            one.hook('signin-window').click()
        one.page.wait_for_function(STARTED)
        check('and can have it back', one.inside() and one.page.evaluate('!LRFApp.windowState()'), one.say())
        one.end()
        pair = Device(LAPTOP).open()
        pair.title('See the Season Coming')
        pair.page = pair.ctx.new_page()
        pair.page.goto(HOME + '/')
        check('a second window with no farm asks for the sign-in, not for a file', pair.title('See the Season Coming'), pair.say())
        pair.end()

        # a farm signed out from elsewhere, and the mail's button opens a second window over it
        gone = Device(LAPTOP).open('/?passphrase')
        gone.page.evaluate("([at, key]) => LRFApp.sync().connect(at, key, 'Laptop')", [AT, KEY])   # a code is mailed six times a day to one address, and no more
        gone.inside()
        mine.page.evaluate("async () => { const got = await LRFApp.sync().devices.look(); for (const d of (got.devices || got)) if (!d.here) await LRFApp.sync().devices.out(d.id); }")
        gone.page.evaluate("LRFApp.sync().run('look').then(() => 0, () => 0)")
        check('the device is signed out', gone.title('Signed Out'), gone.say())
        link = re.search(r'#in=[\w-]{43}\.\d{6}', json.dumps(gone.mail_in('owner@example.com'))).group(0)
        gone.page = gone.ctx.new_page()
        gone.page.goto(HOME + '/' + link)
        gone.title('Your Farm Is Ready')
        gone.hook('signin-mailed').click()
        check('a second window keeps the sign-in of a farm that was signed out', gone.inside() and gone.page.evaluate('!LRFApp.windowState() && !LRFApp.syncInfo().out'), gone.say())
        gone.end()

        # ── the older address ──
        was = Device(LAPTOP)
        was.page.goto(OLD + '/')
        check('a browser with no farm goes on to the new address', was.title('See the Season Coming') and was.page.url == HOME + '/', was.page.url)
        was.end()
        was = Device(LAPTOP)
        ships['on'] = True
        was.page.goto(OLD + '/')
        was.page.wait_for_function(STARTED)
        ships['on'] = False
        check('a farm that is only in this browser is not sent away from it', was.hook('moved').count() == 0 and was.page.url == OLD + '/')
        was.end()
        was = Device(LAPTOP)
        was.page.goto(OLD + '/?passphrase')
        was.page.wait_for_function(STARTED)
        was.page.evaluate("([at, key]) => LRFApp.sync().connect(at, key, 'Laptop')", [AT, KEY])
        was.inside()
        was.page.goto(OLD + '/')
        was.hook('moved').wait_for()
        was.shot('moved')
        was.hook('moved-go').click()
        check('one that is safe in the cloud is shown the way', was.title('See the Season Coming'), was.page.url)
        was.end()

        # ── Google ──
        dev(google={})
        by = Device(LAPTOP).open()
        by.hook('signin-google').wait_for()
        by.shot('google-laptop')
        by.hook('signin-google').click()
        by.page.wait_for_url('https://accounts.google.com/**')
        went = by.google
        dev(google={'good': {'iss': 'https://accounts.google.com', 'aud': went['client_id'], 'exp': 4102444800, 'sub': '1', 'email': 'owner@example.com', 'email_verified': True, 'hd': 'example.com', 'nonce': went['nonce']}})
        by.open('/?' + urllib.parse.urlencode({'state': 'x' * len(went['state']), 'code': 'good'}))
        check('an answer that was not asked for here opens nothing', by.title('See the Season Coming') and 'Google did not' in by.say() and '?' not in by.page.url, by.say())
        by.hook('signin-google').click()
        by.page.wait_for_url('https://accounts.google.com/**')
        went = by.google
        dev(google={'good': {'iss': 'https://accounts.google.com', 'aud': went['client_id'], 'exp': 4102444800, 'sub': '1', 'email': 'owner@example.com', 'email_verified': True, 'hd': 'example.com', 'nonce': went['nonce']}})
        by.open('/?' + urllib.parse.urlencode({'state': went['state'], 'code': 'good', 'scope': 'openid'}))
        check('Google’s own answer opens the farm', by.inside() and '?' not in by.page.url, by.say())
        by.end()
        by = Device(LAPTOP).open()
        by.hook('signin-google').click()
        by.page.wait_for_url('https://accounts.google.com/**')
        went = by.google
        dev(google={'good': {'iss': 'https://accounts.google.com', 'aud': went['client_id'], 'exp': 4102444800, 'sub': '9', 'email': 'nobody@example.com', 'email_verified': True, 'hd': 'example.com', 'nonce': went['nonce']}})
        by.open('/?' + urllib.parse.urlencode({'state': went['state'], 'code': 'good'}))
        by.title('No Farm Yet')
        by.shot('no-farm')
        check('an account no farm has named is offered another', by.title('No Farm Yet') and by.hook('signin-google').is_visible() and by.hook('signin-email').is_visible(), by.say())
        by.end()

        link = ask_grower('Sam')
        small = Device({**PHONE, 'viewport': {'width': 375, 'height': 667}}).open(link)
        small.title('A Farm of Your Own to Try')
        small.hook('signin-google').wait_for()
        small.shot('grower-small')
        fits = small.page.evaluate("(() => { const top = el => document.querySelector(el).getBoundingClientRect(); return [top('.np-si-say h1').top, top('[data-hook=signin-not]').bottom, top('.np-si-fine').bottom, innerHeight]; })()")
        check('its three keys fit on a small phone', fits[0] >= 0 and fits[1] <= fits[3] and fits[2] <= fits[3], fits)
        small.end()
        by = Device(LAPTOP).open(link)
        by.title('A Farm of Your Own to Try')
        by.shot('grower-laptop')
        by.hook('signin-google').click()
        by.page.wait_for_url('https://accounts.google.com/**')
        went = by.google
        dev(google={'good': {'iss': 'https://accounts.google.com', 'aud': went['client_id'], 'exp': 4102444800, 'sub': '77', 'email': 'sam@example.com', 'email_verified': True, 'hd': 'example.com', 'nonce': went['nonce']}})
        by.open('/?' + urllib.parse.urlencode({'state': went['state'], 'error': 'access_denied'}))
        check('stopped at Google, the grower is back at their invitation', by.title('A Farm of Your Own to Try'), by.say())
        by.hook('signin-google').click()
        by.page.wait_for_url('https://accounts.google.com/**')
        went = by.google
        dev(google={'good': {'iss': 'https://accounts.google.com', 'aud': went['client_id'], 'exp': 4102444800, 'sub': '77', 'email': 'sam@example.com', 'email_verified': True, 'hd': 'example.com', 'nonce': went['nonce']}})
        by.open('/?' + urllib.parse.urlencode({'state': went['state'], 'code': 'good'}))
        check('with Google a link takes one press to the new farm', by.title('Where Is Your Farm?'), by.say())
        by.end()

        # ── the invited ──
        dana = Device(PHONE).open(whole)
        check('an invitation says who sent it', dana.title('Alex Invited You') and '#' not in dana.page.url, dana.say())
        dana.shot('invited-phone')
        dana.hook('signin-join').click()
        check('it opens the whole farm', dana.inside() and not dana.page.evaluate('LRFApp.sync().me.look()')['owner'], dana.say())
        dana.people()
        check('somebody invited sees their own devices and not who is on the farm', dana.page.locator('.np-pp-folk').count() == 0 and dana.page.locator('.np-pp-devices .np-pp-row').count() == 1)
        thief = Device(PHONE).open(whole)
        check('it opens it once', thief.title('This Invitation Has Ended'), thief.say())
        thief.end()
        maya = Device(PHONE).open(jobs)
        maya.title('Alex Invited You')
        maya.hook('signin-join').click()
        maya.page.locator('.np-crew-hello .np-key:not([disabled])').wait_for()
        check('a helper’s opens their own page, with the day’s jobs there already', maya.page.locator('.np-si').count() == 0 and 'Hello, Maya' in maya.page.locator('.np-crew-hello').inner_text() and not maya.page.evaluate("JSON.parse(localStorage.getItem('lrf-next:sync') || '{}').token"))
        maya.shot('helper-phone')
        maya.end()
        mine.page.keyboard.press('Escape')
        mine.page.locator('.np-si').wait_for(state='detached')
        mine.people()
        folk = mine.page.locator('.np-pp-folk').inner_text()
        check('both are on the list as people now', 'Invited' not in folk and 'Dana' in folk and 'Maya' in folk, folk)
        mine.page.get_by_role('button', name='Take off Dana').click()
        mine.hook('people-yes').click()
        mine.page.wait_for_function("!document.querySelector('.np-pp-folk').textContent.includes('Dana')")
        dana.page.keyboard.press('Escape')
        dana.page.evaluate("LRFApp.sync().run('look')")
        check('somebody taken off is shut out', dana.title('Signed Out'), dana.say())
        dana.open(mine.page.evaluate("LRFApp.sync().people.invite('Dana', 'jobs', 'Farm', 'Alex').then(({ invite }) => LRFSignIn.link(LRFApp.syncInfo().url, invite))")[len(HOME):])
        check('an invitation to the day’s jobs is not spent on a device that still holds the farm', dana.title('Another Farm') and any(i['name'] == 'Dana' for i in mine.page.evaluate("LRFApp.sync().people.look()")['invites']), dana.say())
        dana.page.get_by_role('button', name='Back').click()
        dana.title('Signed Out')
        dana.by_code('new@example.com')
        dana.title('Another Farm')
        dana.page.get_by_role('button', name='Clear It Off').click()
        check('a farm cleared off a closed phone is gone from it', dana.title('See the Season Coming') and dana.page.evaluate('!LRFApp.syncInfo().url && LRFApp.canStartPlan()'), dana.say())
        dana.by_code('new@example.com')
        dana.page.wait_for_function("!document.querySelector('.np-si')")
        check('and another then opens there', '/f/f-' in dana.page.evaluate('LRFApp.syncInfo().url'))
        dana.end()

        # ── a sign-in that has run out, the farm still here ──
        dev(key='another passphrase altogether')
        phone.open()
        phone.page.evaluate("LRFApp.sync().run('look')")
        check('a sign-in that has run out asks again, and the farm can be worked on meanwhile', phone.title('See the Season Coming'), phone.say())
        phone.page.get_by_role('button', name='Back').click()
        check('nothing of it is shut away', phone.inside())
        check('no error on any page', errors == [], errors)
    except Exception as e:
        check('the check came to its end', False, repr(e)[:1500])
        if shots:
            for n, d in enumerate(x for x in browser.contexts):
                d.pages[0].screenshot(path=os.path.join(shots, f'end-{n}.png'))
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [f['name'] for f in failed], 'details': failed, 'errors': errors}))
service.terminate()
