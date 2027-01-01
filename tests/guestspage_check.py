"""The Guests page (#1927), in a real browser: its invitations against the sync Worker's own code, and its rows from a list made up here, since days of use can't be played.

usage: python3 -I guestspage_check.py <app-dir> <repo-dir> [shots-dir]

The rules under test:
  - only the owner of the farm that asks growers has the door;
  - a name and one press make a link that opens an invitation, and it can be shut off after one question;
  - whoever is stuck comes first, and the headline names them;
  - what a guest wrote is shown as written, never as markup;
  - nothing runs off a phone, and every key is large enough.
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
DAY = 86400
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


made = {'rows': None}   # the list as it is answered while this holds one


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
    if made['rows'] is not None and r.method == 'GET' and r.url.endswith('/growers'):
        route.fulfill(status=200, body=json.dumps({'growers': made['rows']}), content_type='application/json', headers={'access-control-allow-origin': HOME})
        return
    status, headers, body = ask(SYNC + r.url[len(AT):], r.method, r.post_data_buffer, {k: v for k, v in r.headers.items() if k not in ('host', 'content-length')} | {'origin': HOME})
    route.fulfill(status=status, body=body, headers={k: v for k, v in headers.items() if k.lower() not in ('content-length', 'transfer-encoding', 'connection')})


def iso(at):
    return time.strftime('%Y-%m-%dT%H:%M:%S.000Z', time.gmtime(at))


def guests():
    now = int(time.time())
    days = [time.strftime('%Y-%m-%d', time.localtime(now - n * DAY)) for n in (0, 1, 2, 4, 9)]

    def row(name, **more):
        return {'id': 'id' + name.lower(), 'name': name, 'email': name.lower() + '@example.com', 'at': iso(now - 9 * DAY), 'opened': iso(now - 8 * DAY), 'started': True, 'paused': ''} | more

    def log(**more):
        return {'first': now - 5 * DAY, 'last': now - 3600, 'step': 'done', 'stepAt': now - 3 * DAY, 'secs': {'farm': 130, 'garden': 400}, 'pages': {}, 'errors': [], 'wrong': 0, 'stopped': False, 'asks': [], 'opens': {}, 'days': []} | more
    return [
        row('Ines', log=log(pages={'map': {'n': 9, 'at': now}, 'sow': {'n': 4, 'at': now}}, opens={'phone': 3, 'computer': 1}, days=sorted(days))),
        row('Maya Featherstone', id='idmaya', email='', started=False, opened='', until=iso(now + 5.5 * DAY), key='k' * 43),
        row('Theo', log=log(step='crops', stepAt=now - 600, last=now - 300)),
        row('Ben', log=log(step='garden', stepAt=now - 3 * DAY, last=now - 3 * DAY, asks=[{'at': now - 2 * DAY, 'page': 'garden', 'text': 'Do I make <b>one</b> garden for each field?'}])),
        row('Lena', email='', started=False, opened='', until=iso(now - DAY)),
        row('Ruth', log=log(step='farm', stepAt=now - 7000, stopped=True, wrong=2, errors=[{'at': now - 3600 * 3, 'page': 'farm', 'text': 'Address not found'}], opens={'phone': 1})),
        row('Omar', paused=iso(now - DAY), log=log(stopped=True, errors=[{'at': now - DAY, 'page': 'map', 'text': 'Broken'}])),
    ]


FITS = """() => { const page = document.querySelector('[data-hook="guests-page"]'), wide = [...page.querySelectorAll('*')].filter(el => el.checkVisibility() && el.getBoundingClientRect().right > innerWidth + 1).map(el => el.className || el.tagName);
  const low = [...page.querySelectorAll('button, a')].filter(el => el.checkVisibility() && el.getBoundingClientRect().height < 48).map(el => [el.textContent, el.getBoundingClientRect().height]); return { wide, low }; }"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get('CHROME', '/usr/bin/google-chrome'), args=['--no-sandbox'])

    def device(size, hash=''):
        ctx = browser.new_context(service_workers='block', reduced_motion='reduce', permissions=['clipboard-read', 'clipboard-write'], **size)
        ctx.route(re.compile('.*'), lambda route: route.abort())
        ctx.route(HOME + '/**', serve)
        ctx.route(AT + '/**', pass_on)
        page = ctx.new_page()
        page.set_default_timeout(8000)
        page.on('pageerror', lambda e: errors.append(str(e)[:400]))
        page.goto(HOME + ('/' + hash if hash else '/?passphrase'))
        page.wait_for_function('window.LRFApp && LRFApp.state.ready')
        return page

    def shot(page, name):
        if shots:
            page.wait_for_timeout(300)
            page.screenshot(path=os.path.join(shots, name + '.png'))

    def hook(page, name):
        return page.locator(f'[data-hook="{name}"]')

    def open_page(page):
        page.evaluate('LRFGuestsPage.open()')
        page.wait_for_function("document.querySelector('[data-hook=guests-page] .np-pp-top')")

    def title(page):
        return page.locator('[data-hook="guests-page"] h1').inner_text()

    def owner_on(size):
        page = device(size)
        page.evaluate("([at, key]) => LRFApp.sync().connect(at, key, 'Laptop')", [AT, KEY])
        return page

    try:
        for _ in range(300):
            try:
                dev(mail=True)
                break
            except (urllib.error.URLError, ConnectionError):
                time.sleep(0.05)
        owner = owner_on(LAPTOP)
        ticket = owner.evaluate("LRFApp.sync().me.address('owner@example.com')")['ticket']
        code = re.search(r'\b(\d{3}) (\d{3})\b', json.dumps(dev()['mail'])).expand(r'\1\2')
        owner.evaluate("([t, c]) => LRFApp.sync().me.confirm('owner@example.com', t, c, 'Joshua')", [ticket, code])
        owner.reload()
        owner.wait_for_function("window.LRFApp && LRFApp.state.ready && LRFApp.syncInfo().status !== 'checking'")
        check('the owner is offered the page', owner.evaluate('LRFGuestsPage.offered()'))
        owner.evaluate("LRFApp.setView('farm')")
        hook(owner, 'guests-open').wait_for()
        hook(owner, 'guests-open').click()
        owner.wait_for_function("document.querySelector('[data-hook=guests-page] .np-pp-top')")
        check('with nobody asked yet it says how it goes', title(owner) == 'Invite Your First Guest' and owner.locator('.np-gs-how li').count() == 3, title(owner))
        shot(owner, 'first-laptop')

        # ── an invitation ──
        hook(owner, 'guests-invite').click()
        check('the name has the cursor at once', owner.evaluate("document.activeElement.dataset.hook") == 'guests-name')
        owner.keyboard.type('Maya')
        owner.keyboard.press('Enter')
        hook(owner, 'guests-card').wait_for()
        hook(owner, 'guests-copy').click()
        link = owner.evaluate('navigator.clipboard.readText()')
        key = owner.evaluate("LRFApp.sync().growers.look().then(x => LRFSignIn.growerLink(x.growers[0]))")
        check('a name and one press make the link, and Copy gives it', title(owner) == 'Send It to Maya' and link == key and '#' in link, [title(owner), link[:40]])
        owner.evaluate("() => { window.went = []; navigation.addEventListener('navigate', e => { went.push(e.destination.url); e.preventDefault(); }); }")
        hook(owner, 'guests-text').click()
        sms = owner.evaluate('went.pop()')
        check('Text carries a line and the link', sms.startswith('sms:?&body=Maya') and owner.evaluate('([a, b]) => decodeURIComponent(a).endsWith(b)', [sms, link]))
        shot(owner, 'sent-laptop')
        hook(owner, 'guests-shut').click()
        check('the list has the invitation, not opened', title(owner) == 'Nobody Is Stuck' and 'Link not opened, 7 days left' in hook(owner, 'guests-row').inner_text(), hook(owner, 'guests-row').inner_text())
        hook(owner, 'guests-invite').click()
        owner.keyboard.type('maya')
        owner.keyboard.press('Enter')
        owner.wait_for_function("/Add a last name/.test(document.body.textContent)")
        check('a name that is there already is refused in words, with what was typed kept', hook(owner, 'guests-name').input_value() == 'maya')
        owner.keyboard.press('Escape')
        check('and gives the keyboard back to Invite', owner.evaluate('document.activeElement.dataset.hook') == 'guests-invite')
        check('Escape leaves the invitation, not the page', hook(owner, 'guests-row').count() == 1)
        owner.locator('.np-gs-who').click()
        hook(owner, 'guests-ask').click()
        asked = owner.evaluate("LRFApp.sync().growers.look().then(x => x.growers.length)")
        hook(owner, 'guests-off').click()
        owner.wait_for_function("document.querySelector('[data-hook=guests-page] h1').textContent === 'Invite Your First Guest'")
        check('a link is shut off after one question', asked == 1 and owner.evaluate("LRFApp.sync().growers.look().then(x => x.growers.length)") == 0)

        # ── how they get on ──
        made['rows'] = guests()
        hook(owner, 'guests-back').click()
        check('back is the Farm page', hook(owner, 'guests-page').count() == 0)
        for page, size in ((owner, 'laptop'), (owner_on(PHONE), 'phone')):
            open_page(page)
            names = page.locator('.np-gs-who b').all_inner_texts()
            lines = page.locator('.np-gs-who small').all_inner_texts()
            check(f'whoever is stuck is named and comes first, on a {size}', title(page) in ('Ben and Ruth Are Stuck', 'Ruth and Ben Are Stuck') and set(names[:2]) == {'Ben', 'Ruth'} and names[2:4] == ['Theo', 'Ines'], [title(page), names])
            said = dict(zip(names, lines))
            check(f'each line says where they stand, on a {size}', said['Ruth'].startswith('Address not found, ') and said['Ben'] == 'At Garden, 3 days ago' and said['Theo'].startswith('At Crops, 5 min') and said['Ines'] == 'Using it, 4 of the last 7 days' and said['Lena'] == 'The link ran out' and said['Maya Featherstone'] == 'Link not opened, 6 days left' and said['Omar'].startswith('Paused '), said)
            colors = page.evaluate("[...document.querySelectorAll('.np-gs-who small')].map(el => getComputedStyle(el).color)")
            check(f'only the stuck ones are in orange, on a {size}', colors[0] == colors[1] and colors[0] not in colors[2:] and len(set(colors[2:])) == 1, colors)
            under = page.locator('.np-gs-say > p').inner_text()
            check(f'the count under the headline leaves nobody out, on a {size}', under == '1 is using it, 1 is setting up, 2 haven’t started, 1 is paused.', under)
            check(f'a question is shown as it was written, on a {size}', page.locator('.np-gs-row > q').inner_text() == 'Do I make <b>one</b> garden for each field?' and page.locator('.np-gs-row > q b').count() == 0)
            check(f'Write is beside whoever needs a word, and only there, on a {size}', hook(page, 'guests-write').count() == 2, hook(page, 'guests-write').count())
            shot(page, 'list-' + size)
            for name in ('Ruth', 'Ines', 'Maya', 'Lena'):
                page.locator(f'[data-who="id{name.lower()}"]').click()
                row = page.locator('[data-hook="guests-row"]', has=page.locator(f'[data-who="id{name.lower()}"]'))
                fits = page.evaluate(FITS)
                check(f'{name}, opened, fits on a {size}', not fits['wide'] and not fits['low'], fits)
                text = row.inner_text()
                if name == 'Ruth':
                    check(f'the step they stopped at is marked, on a {size}', row.locator('.np-gs-way [data-at="stuck"]').inner_text().startswith('Farm') and '2 errors\nThe last: Address not found' in text and row.locator('img').evaluate('el => el.decode().then(() => el.naturalWidth > 0)'), text)
                if name == 'Ines':
                    check(f'a finished setup shows what they open and never opened, on a {size}', row.locator('.np-gs-week [data-came="yes"]').count() == 4 and 'Opened 4 times\nOn a phone and a computer' in text and 'Mostly Map\nThen ' in text and 'Not opened yet' in text and row.locator('.np-gs-way').count() == 0 and row.locator('img').count() == 0, text)
                if name == 'Maya':
                    apart = page.evaluate("() => { const card = document.querySelector('[data-hook=guests-card]'), range = document.createRange(); range.selectNodeContents(card.querySelector('strong')); const name = range.getBoundingClientRect(), code = card.querySelector('.np-pp-code').getBoundingClientRect(); return name.bottom <= code.top || name.right <= code.left; }")
                    check(f'an invitation opens to its card, and a long name leaves its code free, on a {size}', row.locator('[data-hook="guests-card"] svg').count() == 1 and apart, text)
                if name == 'Lena':
                    check(f'one that ran out offers a new link, on a {size}', hook(row, 'guests-again').count() == 1 and row.locator('svg[role="img"]').count() == 0, text)
                shot(page, f'{name.lower()}-{size}')
        owner.locator('[data-hook="guests-row"]', has=owner.locator('[data-who="idben"]')).locator('[data-hook="guests-write"]').click()
        mail = owner.evaluate('decodeURIComponent(went.pop())')
        check('Write opens a letter to them that quotes the question', mail.startswith('mailto:ben@example.com?') and 'You asked: “Do I make <b>one</b> garden' in mail, mail)
        made['rows'] = None

        # ── nobody else ──
        open_link = owner.evaluate("LRFApp.sync().growers.invite('Ruth').then(x => x.growers[0])")
        ruth = device(LAPTOP)
        ruth.evaluate("async ([at, email, link]) => { window.asked = await LRFApp.sync().byCode.send(at, email, link); }", [AT, 'ruth@example.com', {'id': open_link['id'], 'key': open_link['key']}])
        code = re.search(r'\b(\d{3}) (\d{3})\b', json.dumps(dev()['mail'])).expand(r'\1\2')
        ruth.evaluate("async ([at, code]) => { const S = LRFApp.sync(), way = await S.byCode.check(at, asked.ticket, code, 'Guest'); await S.byCode.enter(at, (await S.startFarm(at, way.start, '', '1', 'Guest'))[0], 'Guest'); }", [AT, code])
        check('a guest is not offered the page', ruth.evaluate('LRFGuestsPage.offered()') is False)
        check('no error on any page', errors == [], errors)
    except Exception as e:
        check('the check came to its end', False, repr(e)[:1500])
        if shots:
            for n, d in enumerate(browser.contexts):
                d.pages[0].screenshot(path=os.path.join(shots, f'end-{n}.png'))
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [f['name'] for f in failed], 'details': failed, 'errors': errors}))
service.terminate()
