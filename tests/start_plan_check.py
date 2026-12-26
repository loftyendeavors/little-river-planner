"""A new grower starts a plan of their own, in a real browser.
Until 0.92 the first screen offered three ways to bring an existing plan in and none to begin: no empty plan, no farm name,
no year (found on the walk of Nov 29, where a farm was built from nothing only after a backup file was edited by hand).
"Start a new plan…" asks the farm's name, the year and the two frosts, works the three field dates from the frosts, and
opens an empty plan of the grower's own with Edit layout on. It is offered only while the sample is showing.
The page is opened with no plan (the app folder's own plan is kept from it); the farm started here is made up.
usage: python3 -I start_plan_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1280, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
import plan_store
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1280")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP: finish()
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
# the page's clock: Feb 1, so that the year offered is this year's (from October it is the year to come)
FAKE = "(() => { const R = Date, off = new R(2027, 1, 1, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
FARM = "Hollow Oak Farm"
hook = lambda name: '[data-hook="%s"]' % name
STATE = """() => { const A = LRFApp, p = A.state.plan, s = p.settings, eng = A.state.engine; return { sample: A.isSample(), strip: !document.getElementById('firstRun').hidden,
  start: (() => { const b = document.getElementById('firstStart'); return !!b && !b.hidden && b.getClientRects().length > 0; })(),
  farm: s.farm, year: s.year, dates: LRFFarmDates.KEYS.map(k => s[k]), own: LRFFarmDates.KEYS.every(k => LRFFarmDates.read(eng).own[k]),
  n: [p.gardens.length, p.beds.length, p.plantings.length, (p.varieties || []).length], edit: LRFMapEdit.on(), view: A.state.view,
  save: document.getElementById('saveState').dataset.state, note: document.getElementById('buildNote').textContent }; }"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, accept_downloads=True, locale="en-US"); ctx.add_init_script(FAKE)
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)[:300])); page.set_default_timeout(20000)
    page.route("**/data/**", lambda r: r.abort())   # no plan comes with the page: a browser that holds none shows the sample
    try:
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000); page.wait_for_timeout(500)
        first = page.evaluate(STATE)
        check("a browser with no plan shows the sample, and its first screen offers “Start a new plan…” beside the ways to bring one in", first["sample"] and first["strip"] and first["start"], first)
        page.click("#firstStart"); page.wait_for_timeout(300)
        page.fill(hook("start-farm"), FARM); page.wait_for_timeout(100)
        held = page.evaluate("() => ({ go: document.querySelector('[data-hook=\"start-go\"]').disabled, hint: (document.querySelector('[data-hook=\"start-frost-hint\"]') || {}).textContent })")
        check("a name alone does not start a plan: both frosts are asked for, with a line on where to find them", held["go"] is True and "extension office" in (held["hint"] or ""), held)
        page.fill(hook("start-farm"), ""); page.wait_for_timeout(100)
        dlg = page.evaluate("""() => { const d = document.querySelector('[data-hook="start-dialog"]'), q = n => d && d.querySelector('[data-hook="' + n + '"]');
          return d ? { open: d.open, go: q('start-go').disabled, year: q('start-year').value, says: q('start-says').textContent, lf: q('start-frostLast').value, ff: q('start-frostFirst').value } : null; }""")
        check("it asks the farm's name, the year and the two frosts; the year offered is the season's, the frosts are empty (no day is offered), and nothing can be started without a name and both frosts", bool(dlg) and dlg["open"] and dlg["go"] is True and dlg["year"] == "2027" and dlg["says"] == ""
              and dlg["lf"] == "" and dlg["ff"] == "", dlg)
        page.fill(hook("start-farm"), FARM); page.fill(hook("start-frostLast"), "2027-10-12"); page.fill(hook("start-frostFirst"), "2027-05-10"); page.wait_for_timeout(150)
        bad = page.evaluate("() => ({ go: document.querySelector('[data-hook=\"start-go\"]').disabled, says: document.querySelector('[data-hook=\"start-says\"]').textContent })")
        check("a first fall frost before the last spring frost is refused in words, and nothing can be started", bad["go"] is True and "after the last spring frost" in bad["says"], bad)
        page.fill(hook("start-frostLast"), "2027-10-01"); page.fill(hook("start-frostFirst"), "2027-10-15"); page.wait_for_timeout(150)
        close = page.evaluate("""() => ({ go: document.querySelector('[data-hook="start-go"]').disabled, says: document.querySelector('[data-hook="start-says"]').textContent })""")
        check("frosts in order that leave no season are refused in words about the frosts, not about dates nobody typed", close["go"] is True and "two frosts" in close["says"] and "Outdoor planting" not in close["says"], close)
        page.fill(hook("start-frostLast"), "2027-05-10"); page.fill(hook("start-frostFirst"), "2027-10-12"); page.fill(hook("start-year"), "2028"); page.wait_for_timeout(150)   # a year other than the one offered
        shown = page.evaluate("""() => [document.querySelector('[data-hook="start-frostLast"]').value, document.querySelector('[data-hook="start-frostFirst"]').value]""")
        check("the frosts are shown as days of the year typed", shown == ["2028-05-10", "2028-10-12"], shown)
        # Feb 29 typed for a year that has one, the year changed to one that has not, and back: the day typed is not lost
        page.fill(hook("start-frostLast"), "2028-02-29"); page.fill(hook("start-year"), "2027"); page.wait_for_timeout(120)
        none = page.evaluate("""() => ({ v: document.querySelector('[data-hook="start-frostLast"]').value, go: document.querySelector('[data-hook="start-go"]').disabled, says: document.querySelector('[data-hook="start-says"]').textContent })""")
        page.fill(hook("start-year"), "2028"); page.wait_for_timeout(120)
        back = page.evaluate("""() => document.querySelector('[data-hook="start-frostLast"]').value""")
        check("Feb 29 is a frost of 2028 and not of 2027, where it is refused in words; with the year back at 2028 the day typed is in its field again", none["v"] == "" and none["go"] is True and "A day of 2027" in none["says"] and back == "2028-02-29", [none, back])
        page.fill(hook("start-frostLast"), "2028-05-10"); page.wait_for_timeout(120)
        worked = page.evaluate("() => { const L = LRFLibrary.defaults, FD = LRFFarmDates, d = FD.fromFrosts(LRFLibrary, '05-10', '10-12', 2028), day = md => new Date('2027-' + md + 'T12:00:00'), apart = (a, b) => Math.round((day(a) - day(b)) / 864e5);"
                               " return { dates: FD.KEYS.map(k => d[k]), cool: apart(d.firstCoolField, d.frostLast) === apart(L.firstCoolField || '04-15', L.frostLast), warm: apart(d.firstWarmField, d.frostLast) === apart(L.firstWarmField || '05-01', L.frostLast),"
                               " end: apart(d.lastOutdoorField, d.frostFirst) === apart(L.lastOutdoorField || '10-01', L.frostFirst), words: FD.KEYS.slice(2).map(k => FD.word(d[k])),"
                               " go: document.querySelector('[data-hook=\"start-go\"]').disabled, says: document.querySelector('[data-hook=\"start-says\"]').textContent }; }")
        check("with the frosts in order it says the three field dates it works from them, each as far from its frost as the built-in date stands from the built-in frost", worked["go"] is False and worked["cool"] and worked["warm"] and worked["end"]
              and all(w in worked["says"] for w in worked["words"]) and "Season" in worked["says"], worked)
        page.screenshot(path=str(shots / "start-dialog.png"))
        page.focus(hook("start-farm")); page.keyboard.press("Enter")   # Enter in a field starts it, as the button does
        try: page.wait_for_function("!LRFApp.isSample()", timeout=6000); entered = True
        except Exception:
            entered = False
            if page.locator(hook("start-go")).count(): page.click(hook("start-go"))
            else: page.evaluate("void LRFApp.startPlan({ farm: 'Hollow Oak Farm', year: 2028, frostLast: '05-10', frostFirst: '10-12' }).then(ok => { if (ok) LRFMapEdit.open(); })")
            page.wait_for_function("!LRFApp.isSample()", timeout=20000)
        page.wait_for_timeout(1500)
        check("Enter in a field starts the plan, as the button does", entered)
        now = page.evaluate(STATE)
        check("Start the plan: the plan is the grower's own, with the name and year typed, the two frosts typed and the three dates worked from them, all five its own", not now["sample"] and now["farm"] == FARM and now["year"] == 2028 and now["dates"] == worked["dates"] and now["own"], now)
        check("it holds no ground, no planting and no variety of the sample's", now["n"] == [0, 0, 0, 0], now["n"])
        check("the first screen's strip is gone, the map is open in Edit layout, and the header says the plan is saved", not now["strip"] and now["edit"] and now["view"] == "map" and now["save"] == "saved" and not page.evaluate("!!document.querySelector('[data-hook=\"start-dialog\"]')"), now)
        check("the Backup menu's line says it was started here, not loaded from a file", "started here on" in now["note"] and "loaded from" not in now["note"], now["note"])
        toast = page.evaluate("""document.querySelector('[data-hook="toast"]').textContent""")
        check("and the page says what to do first, by the control's own name", FARM in toast and "New garden…" in toast, toast)
        page.screenshot(path=str(shots / "start-started.png"))
        # a new plan carries no farm's own figures, opens on Jan 1 of its year (it is empty and not that year), and its name and year can be changed
        kept = page.evaluate("() => { const s = LRFApp.state.plan.settings, d = LRFApp.state.date; return { owner: ['prodBase', 'trayCost', 'soilN', 'benchTrays', 'compostCost'].filter(k => k in s), day: d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() }; }")
        check("the new plan holds none of the library farm's product, cost, soil or bench figures, and opens on January 1 of its year", kept["owner"] == [] and kept["day"] == "2028-1-1", kept)
        page.evaluate("() => LRFSeason.openDates()"); page.wait_for_timeout(200)
        page.fill(hook("farm-name"), "Hollow Oak Orchard"); page.fill(hook("farm-year"), "2029"); page.click(hook("farm-save")); page.wait_for_timeout(300)
        renamed = page.evaluate("() => ({ farm: LRFApp.state.plan.settings.farm, year: LRFApp.state.plan.settings.year, brand: document.querySelector('.np-farm-name').textContent, sub: document.getElementById('seasonYear').textContent, open: !!document.getElementById('seasonDlg') })")
        check("the farm's name and year are changed after the start, in the Season dialog: the plan, the header and the year all follow, in one step", renamed["farm"] == "Hollow Oak Orchard" and renamed["year"] == 2029 and renamed["brand"] == "Hollow Oak Orchard" and renamed["sub"] == "2029" and not renamed["open"], renamed)
        page.evaluate("() => LRFApp.undo()"); page.wait_for_timeout(200)
        check("and one undo puts both back", page.evaluate("() => LRFApp.state.plan.settings.farm + '|' + LRFApp.state.plan.settings.year") == FARM + "|2028")
        with page.expect_download() as dl:
            page.evaluate("void LRFApp.exportBackup()")
        name = dl.value.suggested_filename
        check("a backup of it is a file named for the farm", name.startswith("hollow-oak-farm-plan-2028-") and name.endswith(".json"), name)
        # (were it not refused, the page would ask before replacing a plan: the answer is not waited for, and that question is closed)
        refused = page.evaluate("async () => { const key = LRFApp.contentKey(); const r = await Promise.race([LRFApp.startPlan({ farm: 'Another', year: 2029, frostLast: '05-01', frostFirst: '10-01' }), new Promise(done => setTimeout(() => done('asked'), 1500))]);"
                                " const d = [...document.querySelectorAll('dialog[open]')].pop(); if (d) { const no = d.querySelector('.dialog-actions .btn'); if (no) no.click(); }"
                                " return { r, same: LRFApp.contentKey() === key, farm: LRFApp.state.plan.settings.farm }; }")
        check("with a plan in the browser another cannot be started over it: refused, and the plan is as it was", refused["r"] is False and refused["same"] and refused["farm"] == FARM, refused)
        page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000); page.wait_for_timeout(600)
        again = page.evaluate(STATE)
        check("the page opened again holds the plan: no sample, no strip, the farm's name and dates", not again["sample"] and not again["strip"] and not again["start"] and again["farm"] == FARM and again["dates"] == worked["dates"], again)
        # ── where a plan is here, or is to be fetched, it is not offered and not done ──
        def other(init, wait=400):
            c = browser.new_context(viewport={"width": WIDTH, "height": 900}, locale="en-US"); c.add_init_script(FAKE); c.add_init_script(init)
            q = c.new_page(); q.on("pageerror", lambda e: errors.append(str(e)[:300])); q.set_default_timeout(20000); q.route("**/data/**", lambda r: r.abort())
            q.goto(url); q.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000); q.wait_for_timeout(wait); return c, q
        TRY = f"""async () => {{ const d0 = document.querySelectorAll('dialog[open]').length; const r = await Promise.race([LRFApp.startPlan({{ farm: 'Another', year: 2029, frostLast: '05-01', frostFirst: '10-01' }}), new Promise(done => setTimeout(() => done('asked'), 1500))]);
          const b = document.getElementById('firstStart'); return {{ r, sample: LRFApp.isSample(), offered: !b.hidden && b.getClientRects().length > 0, asked: document.querySelectorAll('dialog[open]').length > d0, stored: await {plan_store.READ_TEXT_JS}() }}; }}"""
        c3, held = other(plan_store.seed_init_js('{not a plan'))
        got = held.evaluate(TRY)
        check("where the plan stored in this browser could not be opened, a new plan is not offered, starting one is refused, and what is stored is as it was", got["r"] is False and not got["offered"] and not got["asked"] and got["stored"] == "{not a plan" and held.evaluate("!!LRFApp.state.unreadable"), got)
        c3.close()
        NOTE = "(() => { localStorage.setItem('lrf-next:sync', JSON.stringify({ url: 'http://127.0.0.1:9/', token: 'a made-up token', label: 'A device' })); })();"
        c4, synced = other(NOTE, 900)
        got = synced.evaluate(TRY)
        check("on a device set up for Cloud sync a new plan is not offered and not started: its plan is to be fetched", synced.evaluate("LRFApp.syncInfo().configured") is True and got["r"] is False and not got["offered"] and got["sample"], got)
        c4.close()
        # the same device once its cloud has said it holds no plan: there is nothing to fetch, and a plan can be started
        c4b = browser.new_context(viewport={"width": WIDTH, "height": 900}, locale="en-US"); c4b.add_init_script(FAKE); c4b.add_init_script(NOTE)
        empty = c4b.new_page(); empty.on("pageerror", lambda e: errors.append(str(e)[:300])); empty.set_default_timeout(20000); empty.route("**/data/**", lambda r: r.abort())
        empty.route("http://127.0.0.1:9/**", lambda r: r.fulfill(status=200, content_type="application/json", headers={"access-control-allow-origin": "*"}, body=json.dumps({"plan": None, "files": {}})))
        empty.goto(url); empty.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        try: empty.wait_for_function("LRFApp.syncInfo().status === 'empty'", timeout=8000)
        except Exception: pass
        empty.wait_for_timeout(300)
        seen = empty.evaluate("({ status: LRFApp.syncInfo().status, can: LRFApp.canStartPlan(), offered: !document.getElementById('firstStart').hidden })")
        check("where that device's cloud holds no plan there is nothing to fetch: a new plan is offered", seen["status"] == "empty" and seen["can"] and seen["offered"], seen)
        c4b.close()
        # a second window of the browser only shows the plan: nothing is started from it
        c6 = browser.new_context(viewport={"width": WIDTH, "height": 900}, locale="en-US"); c6.add_init_script(FAKE)
        w1 = c6.new_page(); w1.route("**/data/**", lambda r: r.abort()); w1.goto(url); w1.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000); w1.wait_for_timeout(500)
        w2 = c6.new_page(); w2.on("pageerror", lambda e: errors.append(str(e)[:300])); w2.route("**/data/**", lambda r: r.abort()); w2.goto(url); w2.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000); w2.wait_for_timeout(900)
        two = w2.evaluate("({ only: !!LRFApp.windowState(), can: LRFApp.canStartPlan(), offered: !document.getElementById('firstStart').hidden })")
        check("in a second window of the browser, which only shows the plan, a new plan is not offered", two["only"] and not two["can"] and not two["offered"], two)
        c6.close()
        page.set_viewport_size({"width": 390, "height": 800}); page.wait_for_timeout(400)
        c5, phone = other("void 0;"); phone.set_viewport_size({"width": 390, "height": 800}); phone.wait_for_timeout(500)
        small = phone.evaluate("({ phone: document.body.classList.contains('phone'), strip: !document.getElementById('firstRun').hidden, offered: !document.getElementById('firstStart').hidden })")
        phone.set_viewport_size({"width": WIDTH, "height": 900}); phone.wait_for_timeout(500)
        wide = phone.evaluate("!document.getElementById('firstStart').hidden")
        check("on the phone's page the strip stands without it, and it is back when the window is wide again", small["phone"] and small["strip"] and not small["offered"] and wide, [small, wide])
        c5.close()
        # ── #911: joining an empty cloud farm via invite on a phone vs desktop ──
        invite_url = page.evaluate("() => LRFInvite.make('http://127.0.0.1:9/f/cedar', 'two words twice', 'Cedar Hill Farm')")
        def empty_cloud(route):
            req = route.request
            hdrs = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "GET,POST,PUT,DELETE,OPTIONS"}
            if req.method == "OPTIONS":
                route.fulfill(status=204, headers=hdrs, body="")
            elif req.url.endswith("/login"):
                route.fulfill(status=200, content_type="application/json", headers=hdrs, body=json.dumps({"token": "tok-invite-test"}))
            elif req.url.endswith("/snaps"):
                route.fulfill(status=200, content_type="application/json", headers=hdrs, body=json.dumps({"snaps": []}))
            elif req.method == "PUT":
                route.fulfill(status=200, content_type="application/json", headers=hdrs, body=json.dumps({"etag": "e1", "savedAt": "2027-02-01T10:00:00Z"}))
            else:
                route.fulfill(status=200, content_type="application/json", headers=hdrs, body=json.dumps({"plan": None, "files": {}}))
        # Phone (390x844): joining an empty cloud farm connects without opening Start a new plan or Edit layout
        c_ph = browser.new_context(viewport={"width": 390, "height": 844}, locale="en-US"); c_ph.add_init_script(FAKE)
        p_ph = c_ph.new_page(); p_ph.on("pageerror", lambda e: errors.append(str(e)[:300])); p_ph.set_default_timeout(20000)
        p_ph.route("**/data/**", lambda r: r.abort()); p_ph.route("http://127.0.0.1:9/**", empty_cloud)
        p_ph.goto(invite_url); p_ph.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        join_ph = p_ph.locator("dialog.dialog", has=p_ph.locator("h2", has_text="Join Cedar Hill Farm?"))
        try:
            join_ph.wait_for(timeout=8000)
            join_ph.locator("button", has_text="Join").click()
            p_ph.wait_for_function("LRFApp.syncInfo().configured && LRFApp.syncInfo().status === 'empty'", timeout=8000)
        except Exception:
            pass
        p_ph.wait_for_timeout(400)
        ph_join = p_ph.evaluate("""() => ({
          phone: document.body.classList.contains('phone'),
          sync: LRFApp.syncInfo(),
          sample: LRFApp.isSample(),
          startDlg: !!document.querySelector('[data-hook="start-dialog"]'),
          edit: LRFMapEdit.on(),
          view: LRFApp.state.view,
          firstStartHidden: document.getElementById('firstStart').hidden,
          firstNew: (document.getElementById('firstNew') || {}).textContent || '',
          toast: (document.querySelector('[data-hook="toast"]') || {}).textContent || ''
        })""")
        check("#911: on a 390x844 phone, joining an empty cloud farm connects without opening Start a new plan, toasts to start at a computer, and leaves Edit layout off",
              ph_join["phone"] and ph_join["sync"].get("configured") and ph_join["sync"].get("status") == "empty"
              and ph_join["sample"] and not ph_join["startDlg"] and not ph_join["edit"] and ph_join["view"] == "sow"
              and ph_join["firstStartHidden"] and "computer" in ph_join["toast"].lower() and "follow" in ph_join["toast"].lower()
              and "New garden" not in ph_join["toast"], ph_join)
        # Phone (390x844): even if Start a new plan is submitted in phone mode, Edit layout never opens and no map-layout toast is shown
        if ph_join["startDlg"]:
            p_ph.evaluate("() => { const d = document.querySelector('[data-hook=\"start-dialog\"]'); if (d) d.close(); }")
            p_ph.wait_for_timeout(150)
        p_ph.evaluate("() => LRFStart.open(false, 'Cedar Hill Farm')"); p_ph.wait_for_timeout(150)
        p_ph.fill(hook("start-frostLast"), "2027-05-10"); p_ph.fill(hook("start-frostFirst"), "2027-10-12")
        p_ph.click(hook("start-go"))
        try: p_ph.wait_for_function("!LRFApp.isSample()", timeout=8000)
        except Exception: pass
        p_ph.wait_for_timeout(400)
        ph_start = p_ph.evaluate("""() => ({
          phone: document.body.classList.contains('phone'),
          sample: LRFApp.isSample(),
          farm: LRFApp.state.plan.settings.farm,
          edit: LRFMapEdit.on(),
          view: LRFApp.state.view,
          toast: (document.querySelector('[data-hook="toast"]') || {}).textContent || ''
        })""")
        check("#911: submitting Start a new plan in phone mode never opens Edit layout and omits map-layout instructions from the toast",
              ph_start["phone"] and not ph_start["sample"] and ph_start["farm"] == "Cedar Hill Farm"
              and not ph_start["edit"] and ph_start["view"] == "sow"
              and "New garden" not in ph_start["toast"] and "drag a block" not in ph_start["toast"].lower()
              and "computer" in ph_start["toast"].lower(), ph_start)
        c_ph.close()
        # Desktop (1440x900): joining an empty cloud farm still opens Start a new plan pre-filled and then Edit layout on Map
        c_dt = browser.new_context(viewport={"width": 1440, "height": 900}, locale="en-US"); c_dt.add_init_script(FAKE)
        p_dt = c_dt.new_page(); p_dt.on("pageerror", lambda e: errors.append(str(e)[:300])); p_dt.set_default_timeout(20000)
        p_dt.route("**/data/**", lambda r: r.abort()); p_dt.route("http://127.0.0.1:9/**", empty_cloud)
        p_dt.goto(invite_url); p_dt.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        join_dt = p_dt.locator("dialog.dialog", has=p_dt.locator("h2", has_text="Join Cedar Hill Farm?"))
        dt_opened, dt_farm_in = False, ""
        try:
            join_dt.wait_for(timeout=8000)
            join_dt.locator("button", has_text="Join").click()
            p_dt.locator(hook("start-dialog")).wait_for(timeout=8000)
            dt_opened = True
            dt_farm_in = p_dt.locator(hook("start-farm")).input_value()
            p_dt.fill(hook("start-frostLast"), "2027-05-10"); p_dt.fill(hook("start-frostFirst"), "2027-10-12")
            p_dt.click(hook("start-go"))
            p_dt.wait_for_function("!LRFApp.isSample()", timeout=8000)
        except Exception:
            pass
        p_dt.wait_for_timeout(400)
        dt_after = p_dt.evaluate("""() => ({
          phone: document.body.classList.contains('phone'),
          sample: LRFApp.isSample(),
          farm: LRFApp.state.plan.settings.farm,
          edit: LRFMapEdit.on(),
          view: LRFApp.state.view,
          toast: (document.querySelector('[data-hook="toast"]') || {}).textContent || ''
        })""")
        check("#911: at 1440x900 desktop, joining an empty cloud farm still opens Start a new plan pre-filled and starts into Edit layout on Map",
              not dt_after["phone"] and dt_opened and dt_farm_in == "Cedar Hill Farm"
              and not dt_after["sample"] and dt_after["farm"] == "Cedar Hill Farm"
              and dt_after["edit"] and dt_after["view"] == "map"
              and "Cedar Hill Farm" in dt_after["toast"] and "New garden…" in dt_after["toast"],
              {"opened": dt_opened, "farm_in": dt_farm_in, **dt_after})
        c_dt.close()
        page.set_viewport_size({"width": 1366, "height": 820}); page.wait_for_timeout(300)
        # ── #487: drawing two gardens and adding a farm photo on a new plan ──
        page.evaluate("LRFMapEdit.open(); LRFMapEdit.setTool('block');"); page.wait_for_timeout(200)
        tool_has_line = page.evaluate("document.getElementById('layoutPanel').innerText.includes('Changes apply as you make them')")
        mbox = page.locator("#map").bounding_box()
        page.mouse.move(mbox["x"] + 200, mbox["y"] + 200); page.mouse.down()
        page.mouse.move(mbox["x"] + 400, mbox["y"] + 340, steps=6); page.mouse.up(); page.wait_for_timeout(250)
        draft_has_line = page.evaluate("document.getElementById('layoutPanel').innerText.includes('Changes apply as you make them')")
        page.click("#leCancel"); page.wait_for_timeout(200)
        cancel_tool = page.evaluate("LRFMapEdit.tool()")
        check("#487: the New garden panel omits 'Changes apply as you make them', and Cancel puts the tool away",
              not tool_has_line and not draft_has_line and cancel_tool is None,
              {"tool_has_line": tool_has_line, "draft_has_line": draft_has_line, "cancel_tool": cancel_tool})
        z0 = page.evaluate("LRFMap.view().z")
        page.evaluate("LRFMapEdit.setTool('block');"); page.wait_for_timeout(150)
        page.mouse.move(mbox["x"] + 460, mbox["y"] + 220); page.mouse.down()
        page.mouse.move(mbox["x"] + 620, mbox["y"] + 340, steps=6); page.mouse.up(); page.wait_for_timeout(250)
        page.click("#leCreate"); page.wait_for_timeout(350)
        z1 = page.evaluate("LRFMap.view().z")
        page.evaluate("LRFMapEdit.setTool('block');"); page.wait_for_timeout(150)
        page.mouse.move(mbox["x"] + 16, mbox["y"] + 220); page.mouse.down()
        page.mouse.move(mbox["x"] + 140, mbox["y"] + 320, steps=6); page.mouse.up(); page.wait_for_timeout(250)
        can_make_second = page.locator("#leCreate").is_enabled()
        if can_make_second:
            page.click("#leCreate"); page.wait_for_timeout(300)
        check("#487: creating the first garden does not zoom in to fill the map, leaving room to draw a second garden without zooming out",
              abs(z1 - z0) < 0.01 and can_make_second and page.evaluate("LRFApp.state.plan.gardens.length") == 2,
              {"z0": z0, "z1": z1, "can_make_second": can_make_second, "gardens": page.evaluate("LRFApp.state.plan.gardens.length")})
        page.evaluate("LRFMapEdit.close()"); page.wait_for_timeout(350)
        CLEAR = """(() => {
          const lib = document.querySelector('.library').getBoundingClientRect();
          const m = document.getElementById('map').getBoundingClientRect();
          const plates = [...document.querySelectorAll('#map .plate')].map(e => {
            const r = e.getBoundingClientRect();
            return { left: Math.round(r.left), right: Math.round(r.right), gapToLib: Math.round(r.left - lib.right), gapToMap: Math.round(r.left - m.left) };
          });
          return { libRight: Math.round(lib.right), mapLeft: Math.round(m.left), plates, allClear: plates.length === 2 && plates.every(p => p.gapToLib >= 12 && p.gapToMap >= 4) };
        })()"""
        clear_done = page.evaluate(CLEAR)
        page.evaluate("LRFMap.fitFarm(false)"); page.wait_for_timeout(300)
        clear_fit = page.evaluate(CLEAR)
        check("#487: after Done and after Fit farm, no garden plate sits under or touches the Crop library",
              clear_done["allClear"] and clear_fit["allClear"], {"done": clear_done, "fit": clear_fit})
        photo_res = page.evaluate("""(async () => {
          const c = document.createElement('canvas'); c.width = 600; c.height = 400; c.getContext('2d').fillRect(0, 0, 600, 400);
          const blob = await new Promise(r => c.toBlob(r, 'image/png'));
          await LRFApp.addPhotos([new File([blob], 'farm.png', { type: 'image/png' })]);
          const t = document.getElementById('toast');
          const act = t.querySelector('[data-hook="toast-action"]');
          const text = t.textContent || '', label = act ? act.textContent : '';
          if (act) act.click();
          return { text, label, edit: LRFMapEdit.on(), tool: LRFMapEdit.tool() };
        })()""")
        check("#487: setting a new farm photo prompts to set its scale and Measure… opens Edit layout on the Measure tool",
              "scale" in photo_res["text"].lower() and "Measure" in photo_res["text"] and photo_res["label"] == "Measure…"
              and photo_res["edit"] is True and photo_res["tool"] == "tape", photo_res)
        page.set_viewport_size({"width": WIDTH, "height": 900})
        # ── a browser that cannot write the plan: it is opened, and not said to be kept ──
        ctx2 = browser.new_context(viewport={"width": WIDTH, "height": 900}, locale="en-US"); ctx2.add_init_script(FAKE)
        ctx2.add_init_script(plan_store.refuse_init_js())
        full = ctx2.new_page(); full.on("pageerror", lambda e: errors.append(str(e)[:300])); full.set_default_timeout(20000); full.route("**/data/**", lambda r: r.abort())
        full.goto(url); full.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000); full.wait_for_timeout(400)
        full.click("#firstStart"); full.fill(hook("start-farm"), FARM); full.fill(hook("start-frostLast"), "2027-05-10"); full.fill(hook("start-frostFirst"), "2027-10-12"); full.click(hook("start-go")); full.wait_for_function("!LRFApp.isSample()", timeout=20000); full.wait_for_timeout(1500)
        unkept = full.evaluate("""({ toast: document.querySelector('[data-hook="toast"]').textContent, save: document.getElementById('saveState').dataset.state, farm: LRFApp.state.plan.settings.farm })""")
        check("where the browser cannot write the plan it is opened, said plainly not to be saved, with what to do, and the header says so too", unkept["farm"] == FARM and "could not be saved" in unkept["toast"] and "Download a backup" in unkept["toast"] and "kept in this browser" not in unkept["toast"] and unkept["save"] == "error", unkept)
        ctx2.close()
        # ── #536: a script that fails to arrive or throws before the plan opens says so in place of "Opening your plan…"; later errors are ignored ──
        for label, route_glob, handler in [
            ("a missing script before App.start() replaces 'Opening your plan…' with what to do", "**/js/waterview.js", lambda r: r.fulfill(status=404, body="Not found")),
            ("even when js/ui.js fails to arrive, the startup failure message still appears", "**/js/ui.js", lambda r: r.fulfill(status=404, body="Not found")),
            ("an unhandled rejection before the plan opens shows the same startup failure message", "**/js/invite.js", lambda r: r.fulfill(status=200, content_type="application/javascript", body="window.LRFInvite = { init() { window.LRFApp.start = () => new Promise(() => {}); Promise.reject(new Error('boot promise failed')); } };")),
        ]:
            cf = browser.new_context(viewport={"width": WIDTH, "height": 900}, locale="en-US", service_workers="block")
            pf = cf.new_page()
            pf.set_default_timeout(20000)
            pf.route("**/data/**", lambda r: r.abort())
            pf.route(route_glob, handler)
            pf.goto(url)
            pf.wait_for_function("document.getElementById('saveState') && document.getElementById('saveState').dataset.state === 'error'", timeout=10000)
            st = pf.evaluate("(() => ({ ready: !!(window.LRFApp && LRFApp.state && LRFApp.state.ready), body: (document.getElementById('inspectorBody') || {}).textContent || '', save: (document.getElementById('saveState') || {}).textContent || '', state: (document.getElementById('saveState') || {}).dataset.state || '' }))()")
            check(label, not st["ready"] and "Opening your plan" not in st["body"] and "The planner could not start:" in st["body"] and "Reload the page" in st["body"] and st["save"] == "Not loaded" and st["state"] == "error", st)
            cf.close()
        cl = browser.new_context(viewport={"width": WIDTH, "height": 900}, locale="en-US", service_workers="block")
        pl = cl.new_page()
        pl.set_default_timeout(20000)
        pl.route("**/data/**", lambda r: r.abort())
        pl.goto(url)
        pl.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        pl.wait_for_timeout(300)
        pl.evaluate("(() => { setTimeout(() => { throw new Error('after ready throw'); }, 0); Promise.reject(new Error('after ready reject')); })()")
        pl.wait_for_timeout(250)
        late = pl.evaluate("(() => ({ body: (document.getElementById('inspectorBody') || {}).textContent || '', save: (document.getElementById('saveState') || {}).textContent || '', state: (document.getElementById('saveState') || {}).dataset.state || '' }))()")
        check("errors and unhandled rejections after the plan has opened do not overwrite the page with a startup failure", "The planner could not start" not in late["body"] and late["save"] != "Not loaded" and late["state"] != "error", late)
        cl.close()
        check("no error on the page", errors == [], errors[:3])
    except Exception as e:
        check("the check ran to its end", False, repr(e)[:300])
    finish()
