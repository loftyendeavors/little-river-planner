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
        dlg = page.evaluate("""() => { const d = document.querySelector('[data-hook="start-dialog"]'), q = n => d && d.querySelector('[data-hook="' + n + '"]');
          return d ? { open: d.open, go: q('start-go').disabled, year: q('start-year').value, says: q('start-says').textContent, lf: q('start-frostLast').value, ff: q('start-frostFirst').value } : null; }""")
        check("it asks the farm's name, the year and the two frosts; the year offered is the season's, the frosts the built-in ones, and nothing can be started without a name", bool(dlg) and dlg["open"] and dlg["go"] is True and dlg["year"] == "2027" and dlg["says"] == ""
              and re.fullmatch(r"2027-\d\d-\d\d", dlg["lf"] or "") and re.fullmatch(r"2027-\d\d-\d\d", dlg["ff"] or ""), dlg)
        page.fill(hook("start-farm"), FARM); page.fill(hook("start-frostLast"), "2027-10-12"); page.fill(hook("start-frostFirst"), "2027-05-10"); page.wait_for_timeout(150)
        bad = page.evaluate("() => ({ go: document.querySelector('[data-hook=\"start-go\"]').disabled, says: document.querySelector('[data-hook=\"start-says\"]').textContent })")
        check("a first fall frost before the last spring frost is refused in words, and nothing can be started", bad["go"] is True and "after the last spring frost" in bad["says"], bad)
        page.fill(hook("start-frostLast"), "2027-05-10"); page.fill(hook("start-frostFirst"), "2027-10-12"); page.fill(hook("start-year"), "2028"); page.wait_for_timeout(150)   # a year other than the one offered
        worked = page.evaluate("() => { const L = LRFLibrary.defaults, FD = LRFFarmDates, d = FD.fromFrosts(LRFLibrary, '05-10', '10-12'), day = md => new Date('2001-' + md + 'T12:00:00'), apart = (a, b) => Math.round((day(a) - day(b)) / 864e5);"
                               " return { dates: FD.KEYS.map(k => d[k]), cool: apart(d.firstCoolField, d.frostLast) === apart(L.firstCoolField || '04-15', L.frostLast), warm: apart(d.firstWarmField, d.frostLast) === apart(L.firstWarmField || '05-01', L.frostLast),"
                               " end: apart(d.lastOutdoorField, d.frostFirst) === apart(L.lastOutdoorField || '10-01', L.frostFirst), words: FD.KEYS.slice(2).map(k => FD.word(d[k])),"
                               " go: document.querySelector('[data-hook=\"start-go\"]').disabled, says: document.querySelector('[data-hook=\"start-says\"]').textContent }; }")
        check("with the frosts in order it says the three field dates it works from them, each as far from its frost as the built-in date stands from the built-in frost", worked["go"] is False and worked["cool"] and worked["warm"] and worked["end"]
              and all(w in worked["says"] for w in worked["words"]) and "Season" in worked["says"], worked)
        page.screenshot(path=str(shots / "start-dialog.png"))
        page.click(hook("start-go")); page.wait_for_function("!LRFApp.isSample()", timeout=20000); page.wait_for_timeout(1500)
        now = page.evaluate(STATE)
        check("Start the plan: the plan is the grower's own, with the name and year typed, the two frosts typed and the three dates worked from them, all five its own", not now["sample"] and now["farm"] == FARM and now["year"] == 2028 and now["dates"] == worked["dates"] and now["own"], now)
        check("it holds no ground, no planting and no variety of the sample's", now["n"] == [0, 0, 0, 0], now["n"])
        check("the first screen's strip is gone, the map is open in Edit layout, and the header says the plan is saved", not now["strip"] and now["edit"] and now["view"] == "map" and now["save"] == "saved" and not page.evaluate("!!document.querySelector('[data-hook=\"start-dialog\"]')"), now)
        check("the Backup menu's line says it was started here, not loaded from a file", "started here on" in now["note"] and "loaded from" not in now["note"], now["note"])
        toast = page.evaluate("document.getElementById('toast').textContent")
        check("and the page says what to do first, by the control's own name", FARM in toast and "New garden…" in toast, toast)
        page.screenshot(path=str(shots / "start-started.png"))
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
        check("no error on the page", errors == [], errors[:3])
    except Exception as e:
        check("the check ran to its end", False, repr(e)[:300])
    finish()
