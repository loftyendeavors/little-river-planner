"""A helper's own phone in a real browser (#482), against the sync Worker's own code served on this computer.

usage: python3 -I crew_check.py <app-dir> <repo-dir> [shots-dir]

The grower's laptop holds the made-up farm on a Friday in June, with every job due before it on record. Maya is let in on the farm's page and
Sam by the service's own route, and each opens their link on a phone of their own.

The rules under test:
  - the link lets a person in, does not stay in the address, and never takes the place of a grower's own plan;
  - a helper sees Today, the Map and the picking, with no price on them, and nothing there changes the plan;
  - only a job that is due, and whose bed is free, can be recorded;
  - what one of them records is on the others' phones and in the grower's plan with their name, and only they can take it back;
  - with no signal a record is kept, also over a reload, is said to be kept, and goes in with the signal;
  - a person taken off, or given a new link, is shut out, and nothing of the farm stays on that phone;
  - what somebody can't do stands over the grower's list until the job is answered.
"""
import base64, datetime, functools, http.server, json, os, re, socket, subprocess, sys, threading, time, urllib.error, urllib.request
from playwright.sync_api import sync_playwright
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from crewwalk_steps import steps as walk_steps

app, repo = sys.argv[1], sys.argv[2]
shots = sys.argv[3] if len(sys.argv) > 3 else None
if shots:
    os.makedirs(shots, exist_ok=True)
WALK = bool(os.environ.get('WALK'))   # the farm walk's steps in place of these (crewwalk_steps.py)
NOW = datetime.datetime(2027, 6, 28 if WALK else 25, 13, tzinfo=datetime.timezone.utc)
KEY = 'two words twice two words twice'
results, failed, errors = [], [], []

def check(name, ok, detail=None):
    results.append(name)
    if not ok:
        failed.append({'name': name, 'detail': detail})
    if os.environ.get('LIVE'):
        print('ok  ' if ok else 'FAIL', name, '' if ok else json.dumps(detail, default=str)[:900], file=sys.stderr, flush=True)

class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass
def done():
    service.terminate()
    print(json.dumps({'passed': len(results) - len(failed), 'of': len(results), 'failed': [f['name'] for f in failed], 'details': failed}))
    sys.exit(1 if failed else 0)
server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=app))
threading.Thread(target=server.serve_forever, daemon=True).start()
ORIGIN = 'http://127.0.0.1:%d' % server.server_address[1]
PAGE = ORIGIN + '/index.html'
with socket.socket() as sock:
    sock.bind(('127.0.0.1', 0))
    PORT = sock.getsockname()[1]
SYNC = 'http://127.0.0.1:%d' % PORT
service = subprocess.Popen(['node', os.path.join(repo, 'tools', 'sync_dev_server.mjs'), str(PORT), KEY], env={**os.environ, 'LRF_SYNC_DEV': '1'}, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

def call(path, method='GET', body=None, token=None):
    headers = {'origin': ORIGIN, 'content-type': 'application/json', **({'authorization': 'Bearer ' + token} if token else {})}
    with urllib.request.urlopen(urllib.request.Request(SYNC + path, method=method, data=None if body is None else json.dumps(body).encode(), headers=headers), timeout=20) as r:
        return json.loads(r.read() or b'{}')
for _ in range(300):
    try:
        call('/__dev', 'POST', {})
        break
    except (urllib.error.URLError, ConnectionError):
        time.sleep(0.05)
call('/__dev', 'POST', {'add': (NOW - datetime.datetime.now(datetime.timezone.utc)).total_seconds()})

# every job due before today on the day it was due, so that the day stands as it does on a farm that keeps its records
CAUGHT_UP = """() => {
  for (let i = 0; i < 5; i++) {
    const now = LRFApp.today(), late = LRFSowView.tasks().filter(t => (t.state === 'open' || t.state === 'part') && t.due < now);
    if (!late.length) return true;
    LRFApp.recordWork(late.flatMap(t => t.items().map(x => ({ ...x, date: t.due }))), { date: now, follow: false });
  }
  return false; }"""
ROW = "(name => [...document.querySelectorAll('#swWrap .np-do[data-line]')].find(r => r.querySelector('.np-do-name b').textContent === name))"
# whatever this browser keeps: its storage and every record of its databases
HELD = """async () => {
  let text = JSON.stringify({ ...localStorage });
  for (const { name } of await indexedDB.databases()) {
    const db = await new Promise((res, rej) => { const r = indexedDB.open(name); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    for (const at of db.objectStoreNames) text += JSON.stringify(await new Promise((res, rej) => { const r = db.transaction(at).objectStore(at).getAll(); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); }));
    db.close();
  }
  return text; }"""

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    signal = {}

    def device(name, width, height=844):
        ctx = browser.new_context(viewport={'width': width, 'height': height}, timezone_id='America/New_York', reduced_motion='reduce')
        page = ctx.new_page()
        page.set_default_timeout(20000)
        page.on('pageerror', lambda e: errors.append(f'{name}: {str(e)[:300]}'))
        page.clock.install(time=NOW)
        signal[name] = True
        ctx.route(lambda url: not url.startswith('http://127.0.0.1') or url.startswith(SYNC), lambda r: r.continue_() if r.request.url.startswith(SYNC) and signal[name] else r.abort())
        return page

    def until(page, fn, arg=None, timeout=15000):
        try:
            page.wait_for_function(fn, arg=arg, timeout=timeout)
            return True
        except Exception:
            return False
    def looks(page):
        page.evaluate("dispatchEvent(new Event('online'))")
    def sees(page, fn, arg=None):
        """It comes to be so on that phone, which is made to look rather than left to its minute."""
        for _ in range(12):
            looks(page)
            if until(page, fn, arg, 1500):
                return True
        return False
    def takes(fn, arg=None):
        for _ in range(12):
            laptop.clock.fast_forward(20000)   # it takes nothing in while the page has just been used
            laptop.evaluate("LRFApp.sync().run('look')")
            if until(laptop, fn, arg, 1500):
                return True
        return False
    def under(page, name):
        return page.evaluate(f"name => [...({ROW}(name) || document.createElement('i')).querySelectorAll('.np-do-name small')].map(x => x.textContent)", name)
    def ring(page, name):
        page.evaluate(f"name => {ROW}(name).querySelector('.np-ring').click()", name)
    def shot(page, name):
        if shots:
            page.screenshot(path=os.path.join(shots, name + '.png'))
    def did(page, name):
        """What stands under a job on record: nothing while it is still to do."""
        done_fold(page)
        return page.evaluate("name => { const r = [...document.querySelectorAll('#swWrap .np-do')].find(x => x.querySelector('b').textContent === name && !x.querySelector('[aria-checked=\"false\"]') && x.querySelector('.np-did, [aria-checked=\"true\"]')); return r ? r.querySelector('small').textContent : ''; }", name)
    def comes(page, name, said):
        for _ in range(14):
            looks(page)
            if re.match(said, did(page, name)):
                return True
            page.wait_for_timeout(500)
        return False
    def undo(page, name):
        done_fold(page)
        return page.evaluate("name => { const r = [...document.querySelectorAll('#swWrap .np-do')].find(x => x.querySelector('b').textContent === name), k = r && r.querySelector('[data-hook=\"tasks-undo\"]'); if (k) k.click(); return !!k; }", name)
    def done_fold(page):
        page.evaluate("() => { const f = document.querySelector('[data-hook=\"tasks-done-fold\"]'); if (f && f.getAttribute('aria-expanded') !== 'true') f.click(); }")
    def to(page, place):
        page.click(f'#phoneBar [data-place="{place}"]')

    laptop = device('laptop', 1440, 1000)
    laptop.goto(PAGE)
    laptop.wait_for_function("LRFApp.state.ready && (LRFApp.state.plan.seedInventory || ['ready', 'failed'].includes(LRFApp.state.inventoryRead))")
    check('the farm is caught up', laptop.evaluate(CAUGHT_UP))
    farm_data = os.path.join(repo, 'tests', 'farm', 'data')
    laptop.evaluate("""files => LRFApp.addPhotos(files.map(([name, text]) => new File([Uint8Array.from(atob(text), c => c.charCodeAt(0))], name)))""",
                    [[name, base64.b64encode(open(os.path.join(farm_data, name), 'rb').read()).decode()] for name in ['farm-map.jpg', 'thumbs.json']])
    laptop.evaluate("([url, key]) => LRFApp.sync().connect(url, key, 'Laptop')", [SYNC, KEY])
    token = call('/login', 'POST', {'key': KEY})['token']
    laptop.evaluate("LRFSowView.openPage('farm')")
    laptop.click('[data-hook="crew-new"]')
    laptop.fill('[data-hook="crew-name"]', ' Maya ')
    check('nobody is let in before the grower has a name for them', laptop.is_disabled('[data-hook="crew-let-in"]'))
    laptop.fill('[data-hook="crew-owner-name"]', 'Alex')
    laptop.click('[data-hook="crew-let-in"]')
    laptop.wait_for_selector('[data-hook="crew-link"]')
    mayas = laptop.input_value('[data-hook="crew-link"]')
    laptop.click('[data-hook="crew-sheet"] [aria-label="Close"]')
    listed = "() => [...document.querySelectorAll('[data-hook=\"farm-crew\"] .np-crew-row')].map(x => [...x.querySelectorAll('b, small')].map(y => y.textContent).join('|'))"
    check('she stands on the farm’s page, her link not opened', until(laptop, f"() => ({listed})().includes('Maya|Jobs|Link not opened yet')"), laptop.evaluate(listed))
    check('her key is kept nowhere on it', mayas.split('#crew=')[1] not in laptop.evaluate(HELD) + laptop.content() + json.dumps(laptop.evaluate('LRFApp.state.plan')))
    shot(laptop, 'farm')
    crew = {'Maya': call('/crew', token=token)['people'][0], 'Sam': call('/crew', 'POST', {'name': 'Sam', 'kind': 'jobs'}, token)}
    check('the laptop sends the crew their copy', takes('() => LRFApp.syncInfo().crew') and any(call('/crew', token=token)['copies'].values()), call('/crew', token=token))

    def link(who):
        return laptop.evaluate("([page, to]) => LRFCrewPhone.link(page, to)", [PAGE, {'url': SYNC, 'id': who['id'], 'key': who['key'], 'farm': 'Example Farm'}])
    def phone(name, width):
        page = device(name, width)
        page.goto(mayas if name == 'Maya' else link(crew[name]))
        page.wait_for_selector('.np-crew-hello .np-key:not([disabled])')
        return page

    if WALK:
        walk_steps(check, call, token, crew, laptop, phone, takes, sees, until, shot, signal, listed)
        check('no page threw', not errors, errors)
        browser.close()
        done()

    # ── the link ──
    maya = phone('Maya', 390)
    hello = maya.inner_text('.np-crew-hello')
    check('the first page greets her by name, over the farm’s', 'Hello, Maya' in hello and 'Example Farm' in hello and 'Alex added you' in hello, hello)
    check('the key does not stay in the address', '#' not in maya.url, maya.url)
    shot(maya, 'hello')
    maya.click('.np-crew-hello .np-key')
    check('it is asked once', maya.query_selector('.np-crew-hello') is None)
    sam = phone('Sam', 360)
    sam.click('.np-crew-hello .np-key')
    before = laptop.evaluate("JSON.stringify(LRFApp.state.plan).length")
    grower = device('another grower', 390)
    grower.goto(PAGE)
    grower.wait_for_function('LRFApp.state.ready && !LRFApp.isSample()')
    grower.goto('about:blank')
    grower.goto(link(crew['Sam']))
    grower.wait_for_function('LRFApp.state.ready')
    check('a browser with a plan of its own stays the grower’s', grower.evaluate("!LRFApp.crew && !LRFApp.isSample() && !document.body.classList.contains('crew')") and until(grower, "document.getElementById('toast').textContent.includes('plan of its own')"), grower.evaluate("[!!LRFApp.crew, document.getElementById('toast').textContent]"))
    # the same browser with nothing of the plan left but the copy it keeps for that
    grower.evaluate("LRFApp.saveNow()")
    spared = """async () => { const db = await new Promise(done => { const r = indexedDB.open('lrf-next-plan'); r.onsuccess = () => done(r.result); });
      const n = await new Promise(done => { const r = db.transaction('plan').objectStore('plan').count(); r.onsuccess = () => done(r.result); }); db.close(); return n > 0; }"""
    backup = False
    for _ in range(40):
        backup = backup or grower.evaluate(spared)
        if backup:
            break
        grower.wait_for_timeout(250)
    grower.evaluate("Object.keys(localStorage).forEach(k => localStorage.removeItem(k))")
    grower.goto('about:blank')
    grower.goto(link(crew['Sam']))
    check('also where only the copy it keeps for a lost plan is left', until(grower, "window.LRFApp && LRFApp.state.ready && !LRFApp.crew && !LRFApp.isSample()") and backup,
          [backup, grower.evaluate("[!!LRFApp.crew, document.getElementById('toast').textContent]")])
    grower.context.close()

    # ── what they see ──
    shot(maya, 'today')
    bar = maya.evaluate("[...document.querySelectorAll('#phoneBar > *')].filter(x => x.offsetParent).map(x => x.dataset.place)")
    check('three places and no more', bar == ['today', 'map', 'harvest'], bar)
    head = maya.evaluate("[...document.querySelectorAll('#swWrap .np-top button')].map(x => x.textContent.trim())")
    check('nothing of Scout’s at the head', head[1:] == ['Week', 'Add job'], head)
    check('a job says its crop and its bed', under(maya, 'Sow Meadow Tide') == ['Lettuce, North Field 4'], under(maya, 'Sow Meadow Tide'))
    held = maya.evaluate(f"{ROW}('Plant out Meadow Tide').querySelector('.np-ring') === null") and under(maya, 'Plant out Meadow Tide')
    check('a job whose bed is not free is on hold, with the day', bool(held) and held[-1] == 'Bed free Tue Jun 29', held)
    maya.evaluate("document.querySelector('#tkDays [data-day=\"2027-06-26\"]').click()")
    check('tomorrow’s jobs are to look at', maya.evaluate("[document.querySelectorAll('#swWrap .np-do').length > 0, document.querySelectorAll('#swWrap .np-ring, #swWrap footer').length]") == [True, 0])
    maya.click('[data-act="mode"]')
    maya.wait_for_selector('#swWrap .np-wk-day')
    shot(maya, 'week')
    to(maya, 'today')
    text = {}
    for page, name in [(maya, 'Maya'), (sam, 'Sam')]:
        for place in ['today', 'map', 'harvest']:
            to(page, place)
            page.wait_for_timeout(300)
            text[f'{name} {place}'] = page.inner_text('body')
            wide = page.evaluate('[document.documentElement.scrollWidth, innerWidth]')
            check(f'{place} fits {name}’s phone', wide[0] <= wide[1], wide)
            shot(page, f'{name}-{place}')
    check('no price on any page', not [k for k, t in text.items() if '$' in t or 'Revenue' in t or 'revenue' in t], [k for k, t in text.items() if '$' in t])
    to(maya, 'map')
    maya.wait_for_selector('.np-map[data-ready]')
    photos = "[LRFApp.state.mapImageUrl.startsWith('blob:'), LRFThumbs.count()]"
    check('the farm’s photo and its crops’ are on her phone', until(maya, f"{photos}[0] && {photos}[1] > 100") and maya.evaluate(photos)[1] == laptop.evaluate(photos)[1], [maya.evaluate(photos), laptop.evaluate(photos)])
    shot(maya, 'map')
    # a mouse's right key, or a press held on a phone that asks for a menu so
    asked = maya.evaluate("""() => {
      const beds = [...document.querySelectorAll('.np-map [data-bed]')].filter(b => b.checkVisibility()), was = document.querySelectorAll('button').length;
      for (const bed of beds) {
        const r = bed.getBoundingClientRect();
        bed.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: r.x + r.width / 2, clientY: r.y + r.height / 2 }));
      }
      return [beds.length, document.querySelectorAll('button').length - was]; }""")
    check('a bed there has no menu of the grower’s', asked[0] > 0 and asked[1] == 0, asked)
    check('and no way leads off the three places', maya.evaluate("(LRFSowView.leavePhone(), document.body.classList.contains('phone'))"))
    # every bed, on a day in June and one in September: what its card says, and what can be pressed on it
    beds = maya.evaluate("""async () => {
      const out = { said: 0, money: [], keys: new Set() }, frame = () => new Promise(done => requestAnimationFrame(done));
      for (const day of ['2027-06-25', '2027-09-10']) {
        LRFApp.setDate(LRFEngine.s2d(day));
        for (const bed of LRFApp.state.plan.beds) {
          LRFApp.select({ type: 'bed', id: bed.id });
          await frame();
          const card = document.querySelector('.np-drawer'), text = LRFApp.state.sel ? card.innerText : '';
          if (!text) continue;
          out.said++;
          if (/\\$|price|revenue|season/i.test(text)) out.money.push([bed.id, text.slice(0, 120)]);
          for (const b of card.querySelectorAll('button:not(:disabled)')) out.keys.add(b.getAttribute('aria-label') || b.textContent);
        }
      }
      LRFApp.select(null);
      LRFApp.setDate(LRFEngine.s2d(LRFApp.today()));
      return { ...out, keys: [...out.keys] }; }""")
    keys = maya.evaluate("[...document.querySelectorAll('.np-map button:not(:disabled)')].filter(b => b.checkVisibility()).map(b => b.getAttribute('aria-label') || b.title || b.textContent)")
    check('the Map has no way to plant, arrange or set anything', not [k for k in keys if re.search('Plant$|Plant a|Open|Arrange|Find|settings|This week|Scout', k)], keys)
    check('no bed’s card says what it earns', beds['said'] > 100 and not beds['money'], beds)
    check('and it is only to look at', beds['keys'] == ['Close'], beds['keys'])
    ground = maya.evaluate("""async () => {
      const out = { open: 0, plant: 0 }, count = () => { out.open += document.querySelectorAll('.np-fm [data-state="open"]').length; out.plant += document.querySelectorAll('.np-fm-plant').length; };
      LRFApp.setDate(LRFEngine.s2d('2027-12-10'));   // a week with nothing to plant or pick lists the open ground
      await LRFMapPage.whenReady();
      count();
      for (const g of LRFMapPage.lay().gardens.filter(g => g.kind === 'beds')) { await LRFMapPage.garden(g.id); count(); }
      LRFMapPage.acts().garden.close(true);
      LRFApp.setDate(LRFEngine.s2d(LRFApp.today()));
      return out; }""")
    check('open ground is named there, with no key to plant it', ground['open'] > 0 and not ground['plant'], ground)
    bare = maya.evaluate("""async () => {
      const plan = LRFApp.state.plan;
      LRFApp.showCopy({ ...plan, beds: plan.beds.map(b => ({ ...b, active: false })) });
      for (let i = 0; i < 100 && !document.querySelector('.np-map[data-none]'); i++) await new Promise(done => setTimeout(done, 20));
      const el = document.querySelector('.np-map[data-none] .np-none'), said = [el?.innerText.trim(), el?.querySelectorAll('button').length];
      LRFApp.showCopy(plan);
      for (let i = 0; i < 100 && document.querySelector('.np-map[data-none]'); i++) await new Promise(done => setTimeout(done, 20));
      return said; }""")
    check('a farm with no bed has no key to make a garden there', bare == ['No bed is drawn yet.', 0], bare)
    can = maya.evaluate("""() => { const t = LRFSowView.tasks().find(x => x.state === 'open'), was = JSON.stringify(LRFApp.state.plan);
      const said = LRFApp.recordWork(t.items(), { date: LRFApp.today() });
      return [!!said, JSON.stringify(LRFApp.state.plan) === was]; }""")
    check('nothing else on the page can write in the plan', can == [False, True], can)
    to(maya, 'today')
    for keys in ['Control+k', 'Alt+k', '/']:
        maya.keyboard.press(keys)
    opened = maya.evaluate("[...document.querySelectorAll('dialog[open], #pocket')].filter(x => x.checkVisibility()).map(x => x.id || x.className)")
    check('no key opens a page she doesn’t have', not opened, opened)
    maya.keyboard.press('Escape')

    to(sam, 'today')

    # ── a job done, by whom, and taken back ──
    ring(maya, 'Sow Kestrel Dawn')
    check('it is hers at once', comes(maya, 'Sow Kestrel Dawn', r'You, 9:\d\d$'), did(maya, 'Sow Kestrel Dawn'))
    who = """name => LRFApp.state.plan.plantings.flatMap(p => (p.workflow?.history || []).filter(x => x.who === name && x.action === 'complete')).length"""
    check('the grower’s plan takes it in, with her name', takes(f"() => ({who})('Maya') > 0"))
    check('Sam sees whose it is', comes(sam, 'Sow Kestrel Dawn', r'Maya, 9:\d\d$'), did(sam, 'Sow Kestrel Dawn'))
    shot(sam, 'sam-done')
    check('and can’t take it back', not undo(sam, 'Sow Kestrel Dawn'))
    check('she can', undo(maya, 'Sow Kestrel Dawn'))
    check('and it is to do again', until(maya, f"!!{ROW}('Sow Kestrel Dawn')?.querySelector('.np-ring')"))
    check('for Sam too', sees(sam, f"() => !!{ROW}('Sow Kestrel Dawn')?.querySelector('.np-ring')"))
    check('and in the grower’s plan', takes("() => LRFSowView.tasks().some(t => t.state === 'open' && t.due === LRFApp.today() && t.line.name === 'Kestrel Dawn')"))

    # ── the grower's notes ──
    note = "([name, text, on]) => { const t = LRFSowView.tasks().find(t => t.state === 'open' && t.due === LRFApp.today() && t.line.name === name && t.sow), items = t.items(); LRFApp.noteWork(items, text); if (on) LRFApp.noteWork(items, text, true); return items.length; }"
    laptop.evaluate(note, ['Meadow Tide', 'Ask about the rent', False])
    laptop.evaluate(note, ['Kestrel Dawn', 'Use the blue trays', True])
    check('a note the grower shares comes to her job, and one kept back is nowhere on her phone', sees(maya, f"() => {ROW}('Sow Kestrel Dawn')?.textContent.includes('Use the blue trays')")
          and maya.evaluate("!JSON.stringify(LRFApp.state.plan).includes('Ask about the rent') && !document.body.textContent.includes('Ask about the rent')"), under(maya, 'Sow Kestrel Dawn'))
    shot(maya, 'note')
    laptop.evaluate(note, ['Kestrel Dawn', 'Pay the crew late', False])
    check('written over, it is gone from there', sees(maya, f"() => !{ROW}('Sow Kestrel Dawn').textContent.includes('“')") and maya.evaluate("!JSON.stringify(LRFApp.state.plan).includes('Pay the crew late')"), under(maya, 'Sow Kestrel Dawn'))
    laptop.evaluate(note, ['Kestrel Dawn', '', False])
    laptop.evaluate(note, ['Meadow Tide', '', False])

    # ── several late jobs in one press ──
    # a planting whose sowing and hardening off are both late: sown today, it is hardened off later than today
    late = laptop.evaluate("""() => {
      const now = LRFApp.today(), eng = LRFApp.state.engine, Week = LRFWeek;
      for (const p of LRFApp.state.plan.plantings) {
        const kinds = Week.steps(eng, p).filter(x => x.done && !x.skipped).map(x => x.kind);
        if (kinds.join() !== 'sow,harden') continue;
        LRFApp.takeBackWork(kinds.map(kind => ({ id: p.id, kind })));
        const mine = () => LRFSowView.tasks().filter(t => (t.state === 'open' || t.state === 'part') && t.due < now && t.items().some(i => i.id === p.id));
        if (mine().length === 2 && LRFSowView.tasks().filter(t => t.state === 'open' && t.due < now).length === 2) return { id: p.id, was: mine().map(t => [t.id, t.due]) };
        LRFApp.undo();
      }
      return null; }""")
    check('two jobs of one planting are late on her phone', bool(late) and sees(maya, "id => LRFSowView.tasks().filter(t => t.state === 'open' && t.due < LRFApp.today() && t.items().some(i => i.id === id)).length === 2", late['id']), late)
    check('a sowing over two weeks late waits for the grower, and is no job of hers', maya.evaluate("!document.querySelector('[data-hook=\"tasks-mark-all\"], .np-missed')"))
    maya.evaluate('(LRFTodayMissed.wait = 60, LRFSowView.render())')   # as if two weeks were not yet over
    maya.click('[data-hook="tasks-mark-all"]')
    maya.mouse.move(0, 0)   # a phone has no pointer lying over the days
    maya.click('#tkPop .tk-quick button:has-text("Today")')
    told = maya.inner_text('#toast')
    shot(maya, 'all-done')
    stands = """id => { const eng = LRFApp.state.engine, step = kind => LRFWeek.step(eng, eng.planting(id), kind);
      return [step('sow').done, step('harden').done, LRFEngine.d2s(step('harden').planned)]; }"""
    hers = maya.evaluate(stands, late['id'])
    check('sown today, it is not hardened off before its time', hers[:2] == ['2027-06-25', None] and hers[2] > '2027-06-25', hers)
    check('and the page says which job stays, and until when', re.search(r'done .*hardening job now due', told), told)
    check('the grower’s plan has the same', takes("id => { const eng = LRFApp.state.engine; return !!LRFWeek.step(eng, eng.planting(id), 'sow').done; }", late['id']) and laptop.evaluate(stands, late['id']) == hers, [hers, laptop.evaluate(stands, late['id'])])

    # ── what stands in the way, and a job added ──
    maya.evaluate(f"{ROW}('Sow Meadow Tide').querySelector('.np-do-open').click()")
    maya.wait_for_selector('[data-hook="crew-cant"]')
    card = maya.evaluate("[...document.querySelectorAll('.np-job-card button')].map(x => x.textContent).filter(Boolean)")
    shot(maya, 'card')
    check('a job’s card has what a helper can answer', card == ['North Field 4', 'Sown', 'Can’t do it'], card)
    maya.click('[data-hook="crew-cant"]')
    maya.click('.np-crew-why button:nth-child(2)')
    maya.fill('.np-crew-card input', 'Only 3 deep trays left')
    shot(maya, 'cant')
    maya.click('[data-hook="crew-tell"]')
    check('what she said stands on the job', until(maya, f"{ROW}('Sow Meadow Tide').textContent.includes('You told Alex: only 3 deep trays left')"), under(maya, 'Sow Meadow Tide'))
    check('Sam reads who said it', sees(sam, f"() => {ROW}('Sow Meadow Tide').textContent.includes('Maya told Alex: only 3 deep trays left')"), under(sam, 'Sow Meadow Tide'))
    check('it waits for the grower', takes("() => LRFApp.crewOpen().some(x => x.kind === 'cant' && x.who === 'Maya' && x.more === 'Only 3 deep trays left')"))
    laptop.evaluate("LRFSowView.openPage('sow')")
    news = "() => [...document.querySelectorAll('[data-hook=\"crew-news-line\"] p')].map(x => x.innerText.replace(/\\s+/g, ' '))"
    lines = laptop.evaluate(news)
    check('and stands over the grower’s list, with who, why and when', len(lines) == 1 and bool(re.match(r'Maya can’t sow Meadow Tide Only 3 deep trays left, 9:\d\d$', lines[0])), lines)
    laptop.click('[data-hook="crew-see"]')
    shot(laptop, 'grower-today')
    check('it opens the job, which says it too', 'Maya can’t do it' in laptop.inner_text('[data-hook="tasks-card"]') and 'Meadow Tide' in laptop.inner_text('[data-hook="tasks-card"] header'))
    laptop.click('[data-hook="tasks-card-done"]')
    check('done, it no longer waits', until(laptop, f"() => !({news})().length") and not laptop.evaluate('LRFApp.crewOpen().length'), laptop.evaluate(news))
    laptop.evaluate('LRFApp.undo()')
    check('and taken back, it waits again', until(laptop, f"() => ({news})().length === 1"), laptop.evaluate(news))
    # a sowing over two weeks late has left the list for its own window: as if this one had waited so long
    laptop.evaluate('(LRFTodayMissed.wait = -1, LRFSowView.render())')
    laptop.click('[data-hook="crew-see"]')
    check('a job that has left the list is opened where it stands now', 'Meadow Tide' in laptop.evaluate("document.querySelector('dialog[open].np-missed-window')?.innerText || ''"))
    laptop.keyboard.press('Escape')
    laptop.evaluate('(LRFTodayMissed.wait = 14, LRFSowView.render())')
    # a job in a garden the farm leaves out would be on nobody's list, so that garden is not offered
    laptop.evaluate("LRFApp.setFeature('greenhouses', false)")
    fewer = sees(maya, "() => !LRFApp.feature('greenhouses')")
    maya.click('[data-hook="crew-add"]')
    offered = maya.evaluate("() => { const names = [...document.querySelectorAll('.np-crew-card select option')].map(o => o.textContent); return ['House B', 'North Field'].map(n => names.includes(n)); }")
    check('a job is added only where the farm shows its beds', fewer and offered == [False, True], [fewer, offered])
    maya.keyboard.press('Escape')
    laptop.evaluate("LRFApp.setFeature('greenhouses', true)")
    sees(maya, "() => LRFApp.feature('greenhouses')")
    maya.click('[data-hook="crew-add"]')
    maya.fill('.np-crew-card input', 'Fix the door')
    maya.select_option('.np-crew-card select', label='House B')
    shot(maya, 'add')
    maya.click('[data-hook="crew-add-it"]')
    check('a job she adds is on the list', until(maya, f"!!{ROW}('Fix the door')") and under(maya, 'Fix the door') == ['House B, added by you'], under(maya, 'Fix the door'))
    check('and on Sam’s', sees(sam, f"() => !!{ROW}('Fix the door')") and under(sam, 'Fix the door') == ['House B, added by Maya'], under(sam, 'Fix the door'))
    ring(sam, 'Fix the door')
    takes("() => LRFWalkLog.tasks(LRFApp.state.plan.lrfNext.waterFeed).some(t => t.text === 'Fix the door' && t.done)")
    kept = laptop.evaluate("Object.values(LRFApp.state.plan.lrfNext.waterFeed.tasks).filter(t => (t.body || {}).text === 'Fix the door').map(t => [t.who, t.tick && t.tick.who])")
    check('the grower has who added it and who did it', kept == [['Maya', 'Sam']], kept)
    check('she sees that Sam did it', comes(maya, 'Fix the door', r'Sam, 9:\d\d$'), did(maya, 'Fix the door'))
    check('and can’t undo it', maya.evaluate(f"{ROW}('Fix the door').querySelector('.np-ring').disabled"))

    # ── no signal ──
    signal['Maya'] = False
    ring(maya, 'Sow Kestrel Dawn')
    ring(sam, 'Sow Kestrel Dawn')
    takes(f"() => ({who})('Sam') > 0")
    ring(maya, 'Sow Copper Drift')
    check('with no signal it is kept, and says so', comes(maya, 'Sow Copper Drift', 'You, kept on this phone') and until(maya, "/^No signal/.test(document.getElementById('saveState').textContent) && !document.getElementById('saveState').hidden"), [did(maya, 'Sow Copper Drift'), maya.inner_text('#saveState')])
    shot(maya, 'no-signal')
    maya.reload()
    maya.wait_for_function('LRFApp.state.ready')
    check('also after the page is opened again', comes(maya, 'Sow Copper Drift', 'You, kept on this phone'), did(maya, 'Sow Copper Drift'))
    check('and still has the farm’s photo', until(maya, f"{photos}[0] && {photos}[1] > 100"), maya.evaluate(photos))
    signal['Maya'] = True
    looks(maya)
    check('a job somebody else did first is said, with who and when', until(maya, r"/^Sow Kestrel Dawn: already done by Sam, 9:\d\d$/.test(document.getElementById('toast').textContent.trim())"), maya.inner_text('#toast'))
    check('and stands as theirs', comes(maya, 'Sow Kestrel Dawn', r'Sam, 9:\d\d$'), did(maya, 'Sow Kestrel Dawn'))
    check('and goes in with the signal', sees(maya, "() => document.getElementById('saveState').hidden") and takes("() => LRFSowView.tasks().some(t => t.state === 'done' && t.on === LRFApp.today() && t.line.name === 'Copper Drift')"), maya.inner_text('#saveState'))

    # ── picking ──
    to(maya, 'harvest')
    maya.click('[data-hook="pick-line"]')
    maya.wait_for_selector('#pickAmount')
    first = maya.inner_text('#pickView .np-top') if maya.query_selector('#pickView .np-top') else ''
    maya.fill('#pickAmount', '12')
    shot(maya, 'pick')
    maya.click('[data-hook="pick-save"]')
    entries = "() => (LRFApp.state.plan.lrfNext.harvestEntries || []).filter(x => x.who).map(x => [x.who, x.marketable, x.date])"
    check('what she picked is in the grower’s plan', takes(f"() => ({entries})().length === 1") and laptop.evaluate(entries) == [['Maya', 12, '2027-06-25']], [first, laptop.evaluate(entries)])
    maya.click('[data-hook="pick-tally"]')
    shot(maya, 'picked')
    said = maya.inner_text('#pickView .np-hv-row1 small')
    check('the picked list says who and when', said.startswith('You, 9:0'), said)
    maya.click('#pickView .np-hv-row1')
    maya.wait_for_timeout(800)   # a second press this soon after the first is taken for the same one (js/harvestpage.js)
    maya.click('[data-hook="pick-back"]')
    check('she takes it back', takes(f"() => ({entries})().length === 0"), laptop.evaluate(entries))

    # ── the same picking on her phone and on the grower's own (#745) ──
    def she_picks():
        """She picks the first line of the day's list again, and what her phone recorded, as the grower would type it."""
        maya.evaluate("LRFHarvestPage.setDay(LRFApp.today())")
        had = maya.evaluate("LRFApp.harvestEntries().map(x => x.id)")
        maya.evaluate("LRFApp.recordHarvests([{ plantingId: %s, date: LRFApp.today(), thing: %s, unit: %s, marketable: 12, culls: 0 }])" % (json.dumps(line['p']), json.dumps(line['thing']), json.dumps(line['unit'])))
        maya.wait_for_function("n => LRFApp.harvestEntries().length === n + 1", arg=len(had))
    line = maya.evaluate("(() => { const x = LRFHarvestPage.sheetOf(LRFApp.today()).lines.find(x => !x.done); return { p: x.plantings[0].p ? x.plantings[0].p.id : x.plantings[0].id, thing: x.thing || '', unit: x.unit }; })()")
    asked = "() => LRFApp.askedTwice().length"
    signal['Maya'] = False
    she_picks()
    laptop.evaluate("x => LRFApp.recordHarvest({ id: 'laptop-pick', plantingId: x.p, date: LRFApp.today(), thing: x.thing, unit: x.unit, marketable: 12, culls: 0 })", line)
    signal['Maya'] = True
    looks(maya)
    amounts = "() => LRFApp.harvestEntries().map(x => x.marketable)"
    once = takes("() => LRFApp.askedTwice().length === 1")
    check('the grower recorded the same picking while her phone had no signal: it counts once, and the grower is asked', once and laptop.evaluate(amounts) == [12], [once, laptop.evaluate(amounts), line])
    laptop.evaluate("LRFPanels.openLoose()")
    laptop.wait_for_selector('#looseList [data-loose="picked"]')
    words = laptop.evaluate("document.querySelector('#looseList button[data-loose=\"picked\"]').closest('.np-end').innerText")
    shot(laptop, 'picked-twice')
    check('the question says one of the two is from her', 'one from Maya' in words, words)
    laptop.evaluate("document.querySelectorAll('dialog[open]').forEach(d => d.close())")
    laptop.evaluate("LRFApp.undo()")
    check('the grower undoes their own: hers counts, and nothing is asked', laptop.evaluate(amounts) == [12] and laptop.evaluate(asked) == 0 and laptop.evaluate(entries) != [], [laptop.evaluate(amounts), laptop.evaluate(asked)])
    laptop.evaluate("LRFApp.redo()")
    check('and Redo asks again', laptop.evaluate(amounts) == [12] and laptop.evaluate(asked) == 1, [laptop.evaluate(amounts), laptop.evaluate(asked)])
    laptop.evaluate("LRFApp.answerTwice(LRFApp.askedTwice()[0].id, 'one')")
    check('her phone comes to show the one that counts', sees(maya, "() => LRFApp.harvestEntries().length === 1 && !LRFApp.harvestEntries()[0].who"), maya.evaluate("LRFApp.harvestEntries().map(x => [x.id, x.who])"))
    she_picks()
    check('and the same picked again on a phone that shows it is a second picking: both count, and nothing is asked', takes("() => LRFApp.harvestEntries().length === 2") and laptop.evaluate(asked) == 0, [laptop.evaluate(amounts), laptop.evaluate(asked)])
    laptop.evaluate("LRFApp.takeBackHarvest(...LRFApp.harvestEntries().map(x => x.id))")
    check('all of it taken back is off her phone too', sees(maya, "() => LRFApp.harvestEntries().length === 0"), maya.evaluate("LRFApp.harvestEntries().length"))
    maya.evaluate("LRFHarvestPage.setDay('2027-01-08')")
    maya.wait_for_selector('#pickView .np-hv-none')
    shot(maya, 'none-to-pick')
    ways = maya.evaluate("[...document.querySelectorAll('#pickView button')].filter(b => b.checkVisibility()).map(b => b.textContent)")
    check('a day with nothing to pick has only the way to the first that has', len(ways) == 1 and ways[0].startswith('See '), ways)
    maya.evaluate("LRFHarvestPage.setDay(LRFApp.today())")

    # ── a sprayed bed ──
    spray = """([id, day, start, end, rei, phi, bed]) => { const A = LRFApp, L = LRFPestLog, b = A.state.engine.bedOf(bed);
      A.saveWaterFeed(L.save((A.state.plan.lrfNext || {}).waterFeed || {}, { id, kind: 'spray', day, places: [{ gardenId: b.gardenId, bedIds: [b.id] }], product: 'radiant', name: 'Radiant', start, end, rei, phi, note: 'Kestrel only', at: new Date().toISOString() }), 'sprayed'); }"""
    maya.wait_for_selector('[data-hook="pick-line"]')
    bed = maya.evaluate("LRFHarvestPage.sheetOf(LRFApp.today()).lines.find(x => !x.done).plantings[0].bed.id")
    laptop.evaluate(spray, ['sprayed-1', '2027-06-25', '08:00', '08:30', 4, 1, bed])
    waits = "bed => LRFHarvestPage.sheetOf(LRFApp.today()).lines.filter(x => x.waits && x.waits.shut.has(bed)).length > 0"
    told = False
    for _ in range(6):
        laptop.clock.fast_forward(20000)
        laptop.evaluate("LRFApp.sync().run('look')")
        if sees(maya, waits, bed):
            told = True
            break
    check('a bed sprayed this morning is not to be picked on her phone either', told and maya.locator('[data-hook="pick-line"] .np-hv-waits').count() > 0, maya.inner_text('#pickView')[:300])
    shot(maya, 'sprayed-pick')
    to(maya, 'today')
    out = maya.locator('#swWrap .np-pest-out')
    check('and her Today says until when to keep out', out.count() == 1 and 'Keep Out Until' in out.inner_text(), maya.inner_text('#swWrap')[:300])
    shot(maya, 'sprayed-today')
    check('the note under the spray stays on the farm', 'Kestrel only' not in maya.evaluate(HELD))
    laptop.evaluate(spray, ['sprayed-1', '2027-06-25', '08:00', '08:30', None, None, bed])
    unread = "() => document.querySelector('#swWrap .np-pest-out')?.textContent.includes('Until Its Label Is Read')"
    told = any((laptop.clock.fast_forward(20000), laptop.evaluate("LRFApp.sync().run('look')"), sees(maya, unread))[2] for _ in range(6))
    check('a label never entered is for the grower to enter: her phone says so and has no key for it', told and maya.locator('[data-hook="pest-label"]').count() == 0, maya.inner_text('#swWrap')[:300])

    # ── the end of a link ──
    farm = 'Kestrel Dawn'
    check('her phone holds the farm while she is let in', farm in maya.evaluate(HELD))
    fresh = call('/crew/' + crew['Maya']['id'], 'PUT', {'link': True}, token)
    looks(maya)
    check('a replaced link is said', until(maya, "document.querySelector('.np-crew-hello h1')?.textContent === 'This link was replaced'"))
    check('and the farm is gone from the phone', until(maya, "window.LRFApp && !LRFApp.state.ready") and farm not in maya.evaluate(HELD))
    shot(maya, 'replaced')
    crew['Maya'] = fresh
    maya.goto(link(fresh))
    check('the new one opens it again', until(maya, f"window.LRFApp && LRFApp.state.ready && !!{ROW}('Sow Meadow Tide')"))
    laptop.evaluate("LRFSowView.openPage('farm')")
    laptop.clock.fast_forward(20000)
    laptop.evaluate("LRFCrewFarm.draw()")
    laptop.wait_for_selector('[data-hook="crew-person"]:has-text("Sam")')
    laptop.click('[data-hook="crew-person"]:has-text("Sam")')
    laptop.click('[data-hook="crew-take-off"]')
    check('Sam is taken off on the farm’s page', until(laptop, f"() => !({listed})().some(x => x.startsWith('Sam'))"), laptop.evaluate(listed))
    looks(sam)
    check('a person taken off is told', until(sam, "document.querySelector('.np-crew-hello h1')?.textContent === 'This link has ended'"))
    check('and nothing of the farm is left there', farm not in sam.evaluate(HELD))
    shot(sam, 'ended')
    check('the laptop’s plan is whole after it all', laptop.evaluate("LRFApp.state.plan.plantings.length > 600 && LRFApp.state.plan.customers !== undefined") and before > 0)
    check('no page threw', not errors, errors)
    browser.close()

done()
