"""A practice copy (#1314, js/putaway.js): the grower's plan opened in memory on a day to come. Nothing of it is stored, synced or sent
but Scout's words and his sound; "Practice" stands on every page and sheet; leaving gives back the plan as it was.
A July week can be filled in too (js/practicefarm.js), and is held to the same.
usage: python3 -I practice_check.py <app> [pictures folder]     env: ONLY=390, PART=july"""
import functools
import http.server
import json
import math
import os
import re
import struct
import sys
import tempfile
import threading
import wave
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import farm_page


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


app = Path(sys.argv[1]).resolve()
shots = Path(sys.argv[2]) if len(sys.argv) > 2 else None
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(app)))
threading.Thread(target=server.serve_forever, daemon=True).start()
HOME = f"http://127.0.0.1:{server.server_port}"
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
SERVICE = "https://lrf-plan-sync.example.workers.dev"
ALLOWED = {("POST", SERVICE + "/say"), ("POST", SERVICE + "/hear"), ("POST", SERVICE + "/listen")}
passed, failed, errors = [], [], []


def check(name, ok, detail=None):
    passed.append(name) if ok else failed.append([name, detail])


def sound(path, seconds, loud):
    with wave.open(str(path), "wb") as f:
        f.setnchannels(1), f.setsampwidth(2), f.setframerate(48000)
        f.writeframes(b"".join(struct.pack("<h", int(loud * 32000 * math.sin(i / 48000 * 2 * math.pi * 220))) for i in range(int(seconds * 48000))))
    return str(path)


# Everything this browser holds for the site: both small stores, and every record of every database, with its key and its version.
DUMP = """async () => {
  const out = { local: { ...localStorage }, session: { ...sessionStorage }, caches: await caches.keys(), cookie: document.cookie, db: {} };
  const ask = r => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
  for (const { name, version } of await indexedDB.databases()) {
    const db = await ask(indexedDB.open(name)), all = out.db[name] = { version };
    for (const store of db.objectStoreNames) {
      const at = db.transaction(store).objectStore(store);
      all[store] = [await ask(at.getAllKeys()), await ask(at.getAll())];
    }
    db.close();
  }
  return JSON.stringify(out, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).sort()) : v));
}"""
# Before any script of the page: no speech of the browser's own, so that Scout's comes from the service, and the browser's real network
# calls kept aside, to try the browser's own rule with (the page's guard is not asked by them).
FIRST = """() => {
  delete window.SpeechRecognition; delete window.webkitSpeechRecognition;
  window._real = { fetch: window.fetch.bind(window), Socket: window.WebSocket }; window._broke = [];
  document.addEventListener('securitypolicyviolation', e => _broke.push(e.blockedURI));
}"""


def run(p, width, mic, tone):
    phone = width < 500
    name = lambda text: f"{text}, {width} wide"
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox", "--autoplay-policy=no-user-gesture-required", "--use-fake-ui-for-media-stream",
                                "--use-fake-device-for-media-stream", f"--use-file-for-fake-audio-capture={mic}"])
    ctx = browser.new_context(viewport={"width": width, "height": 844}, is_mobile=phone, has_touch=phone, timezone_id="America/New_York")
    ctx.add_init_script(f"({FIRST})()")
    sent, answers, asked = [], [], []
    cors = {"access-control-allow-origin": "*", "access-control-allow-headers": "*"}

    def service(route):
        q = route.request
        if q.method == "OPTIONS":
            return route.fulfill(status=204, headers=cors)
        sent.append((q.method, q.url))
        if q.method == "POST" and q.url.endswith("/say") and (q.post_data or "").startswith("{"):
            asked.append(json.loads(q.post_data)["text"])
            return route.fulfill(status=200, headers={**cors, "content-type": "audio/wav"}, body=tone)
        if q.url.endswith("/hear"):
            return route.fulfill(status=200, headers=cors, body=json.dumps({"ticket": "hear.1.a.b"}))
        route.fulfill(status=503, headers=cors, body="{}")

    def line(ws):
        heard = {"n": 0}

        def got(data):
            heard["n"] += len(data)
            if heard["n"] >= 16000 and answers:
                heard["n"] = -10**9
                ws.send(json.dumps({"text": answers.pop(0), "done": True}))
        sent.append(("WS", ws.url))
        ws.on_message(got)

    ctx.route(SERVICE + "/**", service)
    ctx.route_web_socket(lambda url: url.startswith("wss://"), line)
    page = ctx.new_page()
    page.set_default_timeout(20000)
    page.on("pageerror", lambda e: errors.append([width, str(e)]))
    page.on("request", lambda q: None if q.url.startswith((SERVICE, "blob:", "data:")) or (q.url.startswith(HOME) and q.method == "GET") or q.resource_type in ("image", "stylesheet", "font") else sent.append((q.method, q.url)))
    ev, hook = page.evaluate, lambda h: page.locator(f'[data-hook="{h}"]')

    # the grower's own planner, with a plan, a photo kept beside it, and a cloud it is signed in to (which does not answer today)
    page.goto(HOME + "/index.html")
    page.wait_for_function("window.LRFApp?.state.ready")
    ev("LRFApp.kept()")
    ev("""url => { localStorage.setItem('lrf-next:sync', JSON.stringify({ url, token: 'farm-key', v: 5 })); }""", SERVICE)
    ev("""() => new Promise(ok => { const o = indexedDB.open('lrf-next', 1); o.onupgradeneeded = () => o.result.createObjectStore('blobs');
      o.onsuccess = () => { const t = o.result.transaction('blobs', 'readwrite'); t.objectStore('blobs').put('{"kept":"beside"}', 'attic-new'); t.oncomplete = () => { o.result.close(); ok(); }; }; })""")
    page.reload()
    page.wait_for_function("window.LRFApp?.state.ready && LRFApp.linkService()")
    farm_page(page)
    offer = hook("practice-open").inner_text()
    lots = "LRFApp.loadInventory().then(() => JSON.stringify(LRFApp.inventoryNow().lots))"
    shelf = ev(lots)
    due = ev("LRFSowView.tasks().filter(t => t.state === 'open' && t.due === '2027-05-03').length")
    # a change made this moment is still waiting to be saved when Practice is pressed
    key, plan, waits = ev("""() => {
      const A = LRFApp, was = A.state.plan.settings;
      A.commit('A name', [{ kind: 'settings', before: was, after: { ...was, farm: 'Changed Farm' } }]);
      const now = [A.contentKey(), JSON.stringify(A.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v), A.pending()];
      document.querySelector('[data-hook="practice-open"]').click();
      return now;
    }""")
    page.wait_for_function("document.body.dataset.copy === 'ready'")
    look = ctx.new_page()
    look.goto(HOME + "/manifest.webmanifest")
    before = look.evaluate(DUMP)
    check(name("a change still waiting is saved before the copy is made, and is in both"),
          '"Changed Farm"' in json.loads(before)["local"]["lrf-next:plan"].replace('\\"', '"') and ev("LRFApp.state.plan.settings.farm") == "Changed Farm" and waits)
    at_entry = len(sent)
    sent.clear()

    day = ev("LRFScoutGuide.day()")
    check(name("it opens on May 3, with that day's own jobs, nothing late and nothing to undo"),
          "May 3" in offer and ev("LRFApp.today()") == "2027-05-03" and day["jobs"] == due > 0 and day["late"] == 0 and ev("LRFApp.state.undo.length") == 0 and ev("new Date().getHours()") == 7,
          [offer, due, day["jobs"], day["late"]])
    check(name("seed on the shelf is as it was"), len(shelf) > 100 and ev(lots) == shelf)
    check(name("photos and records kept beside the plan can be read"), ev("LRFPutAway.photo('attic-new')") == '{"kept":"beside"}' and ev("LRFPutAway.photo('none')") is None)

    # ── "Practice" everywhere ──
    def says():
        return ev("""() => { const b = document.getElementById('copyBand').getBoundingClientRect(), at = document.elementFromPoint(b.x + 24, b.y + b.height / 2);
          return !!at?.closest('#copyBand') && document.querySelector('#copyBand p').innerText.startsWith('Practice') && b.height >= 40; }""")
    if shots:
        shots.mkdir(parents=True, exist_ok=True)
        page.screenshot(path=str(shots / f"tasks-{width}.png"))
    views = ev("[...document.querySelectorAll('[data-view-btn]')].filter(b => !b.hidden).map(b => b.dataset.viewBtn)")
    silent = []
    # on a phone by the bar at the foot, and the page fills what is between the band and that bar
    FILLS = """() => { const page = [...document.querySelectorAll('.work, #morePage')].find(e => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden').getBoundingClientRect(), bar = document.getElementById('phoneBar').getBoundingClientRect();
      return Math.abs(page.bottom - bar.top) <= 1 && Math.abs(bar.bottom - innerHeight) <= 1 && page.height > innerHeight / 2; }"""
    for view in views if not phone else ["houses", "more", "today"]:
        if phone:
            page.click(f'#phoneBar [data-place="{view}"]')
        else:
            ev("v => LRFApp.setView(v)", view)
        page.wait_for_timeout(120)
        if not says() or phone and not ev(FILLS):
            silent.append(view)
    ev("LRFApp.setView('sow')")
    sheet = ev("""() => { const d = document.createElement('dialog'); d.className = 'dialog'; document.body.append(d); d.showModal();
      const said = getComputedStyle(d, '::before').content; d.close(); d.remove(); return said; }""")
    if phone:
        page.click('#phoneBar [data-place="more"]'); page.click('#morePage .np-top .np-crest')
    else: page.locator("#pmark").click()
    card = page.locator("#pcard").bounding_box()
    scout = says() or ev("getComputedStyle(document.getElementById('pname'), '::after').content").find("Practice") >= 0
    page.locator("#pclose").click()
    ev("LRFApp.setView('sow')")
    page.emulate_media(media="print")
    paper = ev("getComputedStyle(document.body, '::before').content")
    page.emulate_media(media="screen")
    check(name('"Practice" is on every page, on a sheet over it, on Scout\'s card and on paper'), not silent and "Practice" in sheet and scout and "Practice" in paper, [silent, sheet, scout, paper, card])
    leave = hook("copy-leave").bounding_box()
    mute = ev("(() => { const s = document.getElementById('saveState'), was = [s.textContent, s.hidden]; s.textContent = 'Save failed · click to retry'; s.hidden = false; const gone = !s.getClientRects().length; [s.textContent, s.hidden] = was; return gone; })()")
    check(name("Leave can be pressed with a thumb, and nothing in the copy speaks of saving, trouble included"), leave["height"] >= (48 if phone else 40) and page.locator("#saveState").is_hidden() and mute, [leave, mute])

    # ── the day by voice ──
    work = "JSON.stringify(LRFApp.state.plan.plantings)"
    start = ev(work)
    answers += ["Yes."] * 40
    hook("guide-start").click()
    hook("guide-yes").wait_for()
    if hook("guide-yes").text_content() == "Use the microphone":
        page.wait_for_selector('#pguide[data-ready="yes"]')
        hook("guide-yes").click()
    page.wait_for_function("document.querySelector('#pguide').hidden", timeout=120000)
    done = ev("LRFScoutGuide.day().jobs")
    check(name("Scout asks in her own voice, hears him, and records the day in the copy"), done == 0 and ev(work) != start and len(asked) >= 3 and ("WS", SERVICE.replace("https", "wss") + "/hear") in sent,
          [done, asked[-4:], sorted(set(sent))])
    ev("LRFApp.undo()")
    check(name("undo works in the copy"), ev("LRFScoutGuide.day().jobs") > 0)

    # ── the rest of the planner, and what tries to get out ──
    ev("() => { const p = LRFApp.state.plan.plantings.find(p => !p.done || !Object.keys(p.done).length); LRFApp.removePlantings([p.id]); }")
    ev("LRFApp.saveNow()")
    ev("LRFApp.exportBackup()")
    ev("LRFApp.snapshot('Mine')")
    page.keyboard.press("Control+s")
    page.wait_for_timeout(1200)                        # longer than a save waits
    tried = ev("""async url => {
      const got = {}, S = Storage.prototype, no = async (name, run) => { try { const r = await run(); got[name] = r === undefined || r === null || r === false ? 'no' : 'YES'; } catch { got[name] = 'no'; } };
      localStorage.setItem('in-the-copy', '1'); sessionStorage.setItem('in-the-copy', '1'); document.body.dataset.x = '';
      await no('indexedDB', () => window.indexedDB); await no('caches', () => window.caches); await no('locks', () => navigator.locks); await no('channel', () => window.BroadcastChannel);
      await no('beacon', () => navigator.sendBeacon('/x', 'x')); await no('xhr', () => window.XMLHttpRequest); await no('events', () => window.EventSource); await no('window', () => window.open('about:blank'));
      await no('folder', () => window.showDirectoryPicker); await no('worker', () => window.Worker);
      await no('factory', () => IDBFactory.prototype.open.call({}, 'x')); await no('storage', () => { S.setItem.call({}, 'a', 'b'); return true; });
      for (const path of ['/plan', '/river', '/status', '/orders', '/houses/now', '/hydrawise', '/say/more', '/say?x=1']) await no('post ' + path, () => fetch(url + path, { method: 'POST', body: 'x' }));
      await no('get /say', () => fetch(url + '/say')); await no('put own', () => fetch('/index.html', { method: 'PUT', body: 'x' })); await no('equipment', () => fetch('/equipment-api/soil', { method: 'POST', body: '{}' }));
      await no('elsewhere', () => fetch('https://example.com/')); await no('socket', () => new WebSocket(url.replace('https', 'wss') + '/other'));
      await no('put back storage', () => { Object.defineProperty(window, 'localStorage', { value: 1 }); return true; }); await no('put back fetch', () => { 'use strict'; window.fetch = 1; return window.fetch === 1; });
      await no('the key', () => LRFApp.linkService());
      return got; }""", SERVICE)
    check(name("every way to store or send that the page has is refused"), all(v == "no" for v in tried.values()), {k: v for k, v in tried.items() if v != "no"})
    n = ev("_broke.length")
    rule = ev("""async url => { const got = []; for (const [path, how] of [['/plan', 'POST'], ['/river', 'POST'], ['/say', 'POST']]) got.push(await _real.fetch(url + path, { method: how, body: '{"text":"x"}' }).then(() => true, () => false));
      return [got, _broke.map(u => new URL(u).pathname)]; }""", SERVICE)
    check(name("the browser is told the same: past the page's guard, only Scout's voice gets through"), n == 0 and rule[0] == [False, False, True] and set(rule[1]) == {"/plan", "/river"}, [n, rule])

    # ── again from the start, by pressing ──
    page.reload()
    page.wait_for_function("document.body.dataset.copy === 'ready'")
    again = ev("LRFScoutGuide.day().jobs")
    ev("speechSynthesis.getVoices = () => []")
    hook("guide-start").click()
    for _ in range(60):
        page.wait_for_function("document.querySelector('#pguide').hidden || document.querySelector('#pguide').dataset.ready === 'yes'")
        if page.locator("#pguide").is_hidden() or hook("guide-yes").inner_text() == "Close":
            break
        q = hook("guide-ask").inner_text()
        mute = hook("guide-yes").text_content() == "Use the microphone"
        hook("guide-no" if mute else "guide-yes").click()
        page.wait_for_function("q => document.querySelector('#pguide').hidden || document.querySelector('#pguide').dataset.ready === 'no' || document.querySelector('[data-hook=\"guide-ask\"]').textContent !== q", arg=q)
    check(name("a reload starts the day afresh, and it can be done by pressing alone"), again == due and ev("LRFScoutGuide.day().jobs") == 0, [again, ev("LRFScoutGuide.day().jobs")])

    out = sorted({s for s in sent if s not in ALLOWED and s != ("WS", SERVICE.replace("https", "wss") + "/hear")})
    check(name("nothing was sent but Scout's words and his sound"), not out, out)
    after = look.evaluate(DUMP)
    a, b = json.loads(before), json.loads(after)
    check(name("every record in the browser's storage and databases is the same, byte for byte"), before == after and len(a["db"]) > 0,
          [[k for k in {*a["local"], *b["local"]} if a["local"].get(k) != b["local"].get(k)], [k for k in {*a["db"], *b["db"]} if a["db"].get(k) != b["db"].get(k)], b["session"], b["caches"]])

    page.locator("#pguide").evaluate("e => e.hidden = true")
    hook("copy-leave").click()
    page.wait_for_function("window.LRFApp?.state.ready && !LRFPutAway.on")
    check(name("leaving gives back his plan as it was, on the real day"),
          ev("LRFApp.contentKey()") == key and ev("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)") == plan and ev("LRFApp.today() === new Date().toLocaleDateString('en-CA')") and page.locator("#copyBand").is_hidden() and "practice" not in page.url)
    check(name("his own planner was talking to its cloud before and after"), at_entry > 0, at_entry)
    ctx.close()
    browser.close()


def houses_left_out(page, name):
    """Greenhouses left out, with a clock and a Dosatron that a house shares with the fields: no list names a house, its valve keeps its station, and all of it is there again with the part."""
    ev = page.evaluate
    ev("""() => { const A = LRFApp, D = LRFDosatrons, W = LRFWaterFeed; let b = A.state.plan.lrfNext.waterFeed;
      b = W.put(b, 'zones', { ...b.zones['g-house-a-whole-house'], controller: 'Garden clock', station: 7 });
      A.saveWaterFeed(D.feedPlace(b, 'bed', A.state.plan.beds.find(x => x.gardenId === 'g-house-b').id, 'field-6'), 'A house on the fields\u2019 clock and Dosatron'); }""")
    page.evaluate("LRFWaterView.openPart('Clocks')")
    page.locator('[data-hook="ck-refresh"]:visible').click()
    page.locator('[data-hook="ck-row"][data-station="7"]').wait_for()
    ev("LRFWaterView.openPart('Irrigation')")          # this page reads the clocks for itself, and the station the valve left is no zone's until it does
    page.locator('[data-hook="wf-hw-refresh"]:visible').click()
    page.wait_for_function("LRFWaterView.clocksRead().status.controllers.find(c => c.name === 'Garden clock').zones.length === 7")

    def walk():
        said = {}
        for part, press in (("This week", "LRFWaterView.openPart('This week')"), ("Feed", "LRFWaterView.openPart('Feed')"), ("Recipes", "LRFWaterView.turnTo('recipes')"), ("Set-up", "LRFWaterView.turnTo('setup')"),
                            ("Clocks", "LRFWaterView.openPart('Clocks')"), ("Irrigation", "LRFWaterView.openPart('Irrigation')"), ("Fertility", "LRFWaterView.openPart('Fertility')"), ("Shelf", "LRFWaterView.openShelf()"),
                            ("A zone", "LRFWaterView.openGarden('g-north-field', { show: 'zone' })"), ("Equipment", "LRFApp.setView('equipment')"), ("Loose ends", "LRFPanels.openLoose()")):
            ev(press)
            page.wait_for_timeout(250)
            said[part] = ev("""() => [document.body.innerText, ...[...document.querySelectorAll('[aria-label], [title], option')].filter(e => (e.closest('select') || e).getClientRects().length)
              .map(e => [e.getAttribute('aria-label'), e.getAttribute('title'), e.tagName === 'OPTION' && e.textContent].join(' '))].join('\\n')""")
        page.keyboard.press("Escape")
        return {part: sorted(set(re.findall(r"House (?:clock|[A-Z0-9])\b|Shade House|Caterpillar Tunnel", text))) for part, text in said.items()}
    kept, whole = ev("JSON.stringify(LRFForecastLog.without(LRFApp.state.plan.lrfNext.waterFeed))"), walk()
    ev("LRFApp.setFeatures({ greenhouses: false })")
    page.wait_for_timeout(200)
    out = walk()
    check(name("with Greenhouses left out, no tank, clock, zone or meter of a house is listed on any water page, on Equipment or in Loose ends"),
          all(whole[part] for part in ("Feed", "Recipes", "Clocks", "Irrigation", "Equipment", "A zone")) and not any(out.values()), [whole, out])
    ev("LRFWaterView.openPart('Clocks')")
    listed = [page.locator('[data-hook="ck-clock"]').count(), page.locator('[data-hook="ck-row"]').count()]
    ev("LRFWaterView.openClock('Garden clock')")
    note = page.locator('[data-hook="ck-left-out"]').first.inner_text()
    feeds = ev("LRFDosatrons.seen(LRFApp.state.plan.lrfNext.waterFeed, LRFApp.state.plan, LRFApp.shows()).map(d => d.name).join()")
    check(name("a clock and a Dosatron the fields share with a house stay, and the clock says that its keys reach one zone more"),
          listed == [2, 12] and feeds == "Field 1,Field 2,Field 3,Field 4,Field 5,Field 6" and "1 zone of a part you left out" in note, [listed, feeds, note])
    held = ev("""() => { const Z = LRFZoneSetup, A = LRFApp, e = A.state.engine, b = A.state.plan.lrfNext.waterFeed, d = Z.draftOf(e, b, 'g-north-field', 'g-north-field-first-half');
      try { Z.saved(e, b, { ...d, clock: 'Garden clock', station: 7 }, 'new', e.plan.gardens.filter(g => A.shows().garden(g))); return ''; } catch (x) { return x.message; } }""")
    same = ev("JSON.stringify(LRFForecastLog.without(LRFApp.state.plan.lrfNext.waterFeed))") == kept
    ev("LRFApp.setFeatures({ greenhouses: true })")
    page.wait_for_timeout(200)
    again, named = walk(), lambda walked: sorted({n for names in walked.values() for n in names})
    check(name("a house's valve keeps its station while the houses are left out, and every house is listed again with the part"), "a part you left out" in held and same and named(again) == named(whole), [held, same, again])


def july(p, width):
    """The copy with a July week filled in: every Water page has something on it, the clocks answer, and none of it reaches the grower's plan or a clock."""
    phone = width < 500
    name = lambda text: f"{text}, {width} wide"
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": width, "height": 844}, is_mobile=phone, has_touch=phone, timezone_id="America/New_York")
    sent = []

    def service(route):
        if "practice=" in page.url:                    # the grower's own page may ask the service, on the way in
            sent.append((route.request.method, route.request.url))
        route.fulfill(status=503, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"}, body="{}")
    ctx.route(SERVICE + "/**", service)
    page = ctx.new_page()
    page.set_default_timeout(30000)
    page.on("pageerror", lambda e: errors.append([width, str(e)]))
    ev, hook = page.evaluate, lambda h: page.locator(f'[data-hook="{h}"]:visible')
    page.goto(HOME + "/index.html")
    page.wait_for_function("window.LRFApp?.state.ready")
    setup = (Path(__file__).resolve().parent / "practicefarm_setup.cjs").read_text(encoding="utf-8").split("module.exports = ")[1].rstrip().rstrip(";")
    ev(f"LRFApp.saveWaterFeed(({setup})(LRFApp.state.plan, LRFWaterFeed, LRFDosatrons), 'Set up')")
    ev("url => localStorage.setItem('lrf-next:sync', JSON.stringify({ url, token: 'farm-key', v: 5 }))", SERVICE)
    ev("LRFApp.kept()")
    page.wait_for_function("/^Saved/.test(document.querySelector('[data-hook=\"save-state\"]')?.textContent || '') && !LRFApp.pending()")
    key = ev("LRFApp.contentKey()")
    page.goto(HOME + "/manifest.webmanifest")
    before = page.evaluate(DUMP)
    sent.clear()

    WATER = "JSON.stringify(LRFForecastLog.without(LRFApp.state.plan.lrfNext.waterFeed))"
    own = json.loads(json.loads(before)["local"]["lrf-next:plan"])
    page.goto(HOME + "/index.html?practice=2027-05-03")
    page.wait_for_function("document.body.dataset.copy === 'ready'")
    plain = ev("LRFService.ask('/hw/status').then(() => 'answered', () => 'refused')")
    check(name("a practice day that is not the July week has no made-up figure in it, and no clock that answers"),
          ev("Object.keys(LRFApp.state.plan.lrfNext.waterFeed.reports || {}).length") == 0 and plain == "refused" and "made up" not in page.locator("#copyBand p").inner_text(), [plain, len(own)])

    hook("copy-leave").click()
    page.wait_for_function("window.LRFApp?.state.ready && !LRFPutAway.on")
    farm_page(page)
    hook("july-open").click()
    page.wait_for_function("document.body.dataset.copy === 'ready'")
    day = ev("LRFApp.today()")
    check(name("the July week opens on a Monday in July, says its figures are made up, with nothing late and nothing to undo"),
          day[5:7] == "07" and ev("LRFScoutGuide.day().late") == 0 and ev("LRFApp.state.undo.length") == 0 and ev("d => new Date(d + 'T12:00').getDay()", day) == 1 and "made up" in page.locator("#copyBand p").inner_text(), day)
    ev("LRFSowView.openWater()" if phone else "LRFApp.setView('water')")
    tab = lambda t: page.locator("#waterView button:visible").get_by_text(t, exact=True).first.click()
    zones = ev("Object.keys(LRFApp.state.plan.lrfNext.waterFeed.zones).length")
    page.locator("#waterView").get_by_text(f"{zones} zones").first.wait_for()
    # a garden's card has two figures, nitrogen and potash, and both are above nothing, since the week's waterings carried feed
    fed = ev("() => [...document.querySelectorAll('.np-ww-card')].map(c => [...c.querySelectorAll('.np-fed [data-food] b')].map(b => Number(b.textContent)))")
    check(name("every garden's card shows the nitrogen and the potash its crops were fed"), len(fed) >= 8 and all(len(x) == 2 and min(x) > 0 for x in fed), fed)
    if shots:
        page.screenshot(path=str(shots / f"july-week-{width}.png"))
    tab("Feed")
    if phone:                                          # a phone opens on the tank to fill, with the others behind a key
        hook("tk-all").click()
    hook("tk-row").first.wait_for()
    tanks, unmarked = hook("tk-row").count(), page.locator("#waterView").get_by_text(re.compile("not (marked|filled)", re.I)).count()
    if shots:
        page.screenshot(path=str(shots / f"july-feed-{width}.png"))
    clocks = page.locator("#waterView button:visible").get_by_text("Clocks", exact=True)
    for _ in range(3):
        if phone and not clocks.count():
            page.locator("#waterView").get_by_role("button", name="Back", exact=True).first.click()
    tab("Clocks")
    page.locator("#waterView").get_by_text("3 of 3").first.wait_for()
    check(name("every zone has its minutes to approve, every tank its level, and every clock is on"), tanks >= 8 and unmarked == 0, [tanks, unmarked])
    if shots:
        page.screenshot(path=str(shots / f"july-clocks-{width}.png"))
    hook("ck-pending-runs").first.click()
    hook("ck-add-runs").click()
    added = ev("""() => { const W = LRFWaterFeed; return W.groups(LRFApp.state.plan.lrfNext.waterFeed, 'run').filter(g => /^hw:/.test(g.chosen.id) && !g.chosen.id.endsWith(':practice'))
      .map(g => [g.chosen.label, W.water(g).gallons, W.feedDelivery(g)?.totals?.n ?? null]); }""")
    check(name("runs added from the clocks keep their gallons and the nitrogen that went with them"), len(added) > 0 and all((gallons or 0) > 0 and (n or 0) > 0 for _, gallons, n in added), added)
    OPEN = "LRFService.ask('/hw/status').then(s => s.controllers.map(c => c.zones.filter(z => z.running).length + (c.suspendedUntil ? 's' : '')).join())"
    reads = [ev(OPEN)]
    for body in ("{ action: 'stopall', controller: c[0].id }", "{ action: 'run', controller: c[0].id, zone: c[0].zones[0].id, seconds: 600 }",
                 "{ action: 'suspendall', controller: c[1].id, until: Math.floor(Date.now() / 1000) + 86400 }"):
        ev("LRFService.ask('/hw/status').then(({ controllers: c }) => LRFService.ask('/hw/command', { body: " + body + " }))")
        reads.append(ev(OPEN))
    check(name("a clock stopped, one zone watered now and another clock suspended are read back as pressed"), reads[1] == "0" + reads[0][1:] and reads[2] == "1" + reads[0][1:] and "s" in reads[3].split(",")[1], reads)
    away = ev("""() => { const a = Object.assign(document.createElement('a'), { href: 'https://app.hydrawise.com/', target: '_blank', textContent: 'Open Hydrawise' }); document.body.append(a);
      let stopped = 0; for (const kind of ['click', 'auxclick']) stopped += !a.dispatchEvent(new MouseEvent(kind, { bubbles: true, cancelable: true })); a.click(); a.remove(); return stopped; }""")
    check(name("a link to the real clocks' own page opens nothing"), away == 2 and len(ctx.pages) == 1, [away, len(ctx.pages)])
    if not phone:
        houses_left_out(page, name)
    ev("LRFApp.saveNow()")
    page.wait_for_timeout(1200)                        # longer than a save waits
    page.goto(HOME + "/manifest.webmanifest")
    after = page.evaluate(DUMP)
    check(name("no press on a clock and no made-up figure left the page"), not sent, sent[:5])
    check(name("the grower's storage is the same after the July week, byte for byte"), before == after)
    page.goto(HOME + "/index.html")
    page.wait_for_function("window.LRFApp?.state.ready && !LRFPutAway.on")
    check(name("the grower's own plan has none of the July week in it"), ev("LRFApp.contentKey()") == key and "practice:" not in ev(WATER) and ":practice" not in ev(WATER))
    ctx.close()
    browser.close()


def refusals(p):
    """No plan, or a browser that won't let its storage be put aside: the page stops, says so, and opens nothing."""
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    for name, first in (("a browser with no plan", ""), ("a browser whose storage can't be put aside",
                        "Object.defineProperty(window, 'localStorage', { value: window.localStorage, configurable: false }); localStorage.setItem('lrf-next:plan', '{}');")):
        ctx = browser.new_context()
        if first:
            ctx.add_init_script(first)
        page = ctx.new_page()
        page.goto(HOME + "/index.html?practice=2027-05-03", wait_until="commit")   # the page stops itself: it is never "loaded"
        page.get_by_role("link").wait_for()
        held = page.evaluate("[document.body.innerText, !!window.LRFApp, Object.keys(localStorage).filter(k => k !== 'lrf-next:plan').length, localStorage.getItem('lrf-next:plan')]")
        check(name + ": no copy is opened, and it says so", "Nothing was changed" in held[0] and not held[1] and held[2] == 0 and held[3] in (None, "{}"), held)
        page.get_by_role("link").click()
        page.wait_for_function("window.LRFApp?.state.ready || document.querySelector('#firstBad')")
        ctx.close()
    browser.close()


with sync_playwright() as p, tempfile.TemporaryDirectory() as d:
    mic, tone = sound(Path(d) / "mic.wav", 20, 0.5), Path(sound(Path(d) / "say.wav", 0.15, 0.2)).read_bytes()
    for width in map(int, os.environ.get("ONLY", "1280,390").split(",")):
        for part in [f for n, f in (("day", lambda: run(p, width, mic, tone)), ("july", lambda: july(p, width))) if n in os.environ.get("PART", "day,july")]:
            try:
                part()
            except Exception as e:
                check(f"the run reached its end, {width} wide", False, str(e)[:600])
    if "ONLY" not in os.environ:
        refusals(p)
check("no script failed", not errors, errors[:6])
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": [f[0] for f in failed], "details": failed}, ensure_ascii=False, default=str))
