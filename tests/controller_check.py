"""The irrigation controllers on the Water page (#272), in a browser, against a stand-in for the plan sync service's /hw routes.

Stop is the one way back from an open valve, so this is what the check is for: on a station that is running, "Stop" and
"Stop all" are on the screen, inside the window, of a size a thumb can press and under nothing, at a phone's width as at a
desk's; pressing each sends the command for that controller and station; and where the service fails, the grower is told and
Stop is still there. It also walks a start, the runs offered for the records, and their Undo.
The controllers, stations and zones here are made up; no service, controller or key of any grower is asked or named.
usage: python3 -I controller_check.py <app-dir> <shots-dir>     env: WIDTH=1280, or 390 for a phone
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
WIDTH = int(os.environ.get("WIDTH", "1280")); PHONE = WIDTH < 700
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok: failed.append(name)
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)

# ── the stand-in service: two controllers; a station runs when told to and stops when told to ──
SVC = {"running": set(), "commands": [], "fail": False, "now": 0, "year": 0}
def service(route):
    req = route.request; path = req.url.split("sync.test", 1)[1]
    head = {"access-control-allow-origin": "*", "access-control-allow-headers": "authorization, content-type", "content-type": "application/json"}
    answer = lambda status, body: route.fulfill(status=status, headers=head, body=json.dumps(body))
    if req.method == "OPTIONS": return route.fulfill(status=204, headers=head)
    now = SVC["now"]
    if path.startswith("/hw/status"):
        z = lambda i, relay, name, nxt=None, run=0: {"id": i, "relay": relay, "name": name, "running": i in SVC["running"], "left": 540 if i in SVC["running"] else 0, "next": None if i in SVC["running"] else nxt, "run": 0 if i in SVC["running"] else run}
        return answer(200, {"configured": True, "now": now, "note": "", "open": [], "controllers": [
            {"id": 11, "name": "Barn clock", "at": now, "zones": [z(101, 1, "North"), z(102, 2, "South", now + 5400, 480), z(103, 3, "Spare")]},
            {"id": 22, "name": "Tunnel clock", "at": now, "zones": [z(201, 1, "Tunnel", now + 86400, 900)]}]})
    if path.startswith("/hw/runs"):
        return answer(200, {"runs": [{"id": "11:101:a", "c": 11, "cn": "Barn clock", "relay": 1, "zn": "North", "start": "%d-07-15T09:30:00.000Z" % SVC["year"], "seconds": 1500, "planned": 1800, "by": "schedule", "confirmed": True}]})
    if path.startswith("/hw/command"):
        body = json.loads(req.post_data); SVC["commands"].append(body)
        if SVC["fail"]: return answer(502, {"error": "Hydrawise could not be reached."})
        if body["action"] == "run": SVC["running"].add(body["zone"])
        if body["action"] == "stop": SVC["running"].discard(body["zone"])
        if body["action"] == "stopall": SVC["running"] = {i for i in SVC["running"] if i // 100 * 11 != body["controller"]}
        return answer(200, {"ok": True, "message": "Done"})
    answer(404, {})

# two zones of the plan's first garden with beds, each a station of the first controller
SEED = """() => {
  const W = LRFWaterFeed, A = LRFApp, plan = A.state.plan;
  const g = plan.gardens.find(x => plan.beds.some(b => b.gardenId === x.id && b.active !== false));
  const beds = plan.beds.filter(b => b.gardenId === g.id && b.active !== false).map(b => b.id), half = Math.ceil(beds.length / 2);
  let book = { ...(plan.lrfNext && plan.lrfNext.waterFeed || {}) };
  book = W.put(book, 'zones', { id: 'cz1', name: 'North zone', gardenId: g.id, beds: beds.slice(0, half), rate: 3.2, tapeRate: null, lines: null, controller: 'Barn clock', station: 1 });
  book = W.put(book, 'zones', { id: 'cz2', name: 'South zone', gardenId: g.id, beds: beds.slice(half), rate: 4, tapeRate: null, lines: null, controller: 'Barn clock', station: 2 });
  book = W.put(book, 'zones', { id: 'cz3', name: 'East zone', gardenId: g.id, beds: [], rate: null, tapeRate: null, lines: null });
  book = W.put(book, 'zones', { id: 'cz4', name: 'West zone', gardenId: g.id, beds: [], rate: null, tapeRate: null, lines: null });
  A.saveWaterFeed(book, 'Zones for the check');
  return g.id;
}"""
# a control as a thumb meets it: on the screen, inside the window, its size, and whether the point at its middle is the control itself
AT = """hook => Array.from(document.querySelectorAll('[data-hook="' + hook + '"]')).filter(el => el.getClientRects().length).map(el => {
  el.scrollIntoView({ block: 'center' }); const r = el.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
  return { text: el.textContent.trim(), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
    open: top === el || el.contains(top), enabled: !el.disabled };
})"""
reach = lambda found: bool(found) and all(c["inside"] and c["open"] and c["enabled"] and c["h"] >= (44 if PHONE else 28) and c["w"] >= 40 for c in found)
with sync_playwright() as pw:
    chrome = "/usr/bin/google-chrome"
    browser = pw.chromium.launch(args=["--no-sandbox"], **({"executable_path": chrome} if os.path.exists(chrome) else {}))
    context = browser.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, locale="en-US", timezone_id="UTC", has_touch=PHONE, is_mobile=PHONE)
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)[:300]))
    page.set_default_timeout(20000)
    try:
        page.route("https://sync.test/**", service)
        page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html"); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=40000)
        SVC["year"] = page.evaluate("LRFApp.planYear()")
        page.clock.install(time="%d-07-15T18:30:00Z" % SVC["year"]); SVC["now"] = int(page.evaluate("Date.now()") / 1000)
        page.evaluate(SEED)
        book = lambda: page.evaluate("JSON.stringify(LRFApp.state.plan.lrfNext.waterFeed)")
        groups = lambda: page.evaluate("LRFWaterFeed.groups(LRFApp.state.plan.lrfNext.waterFeed, 'run').map(g => g.reports.map(r => r.id))")
        def tick(ms=5000):
            page.wait_for_timeout(250); page.clock.run_for(ms); page.wait_for_timeout(350)
        def open_water():
            page.evaluate("LRFApp.setView('water')"); page.wait_for_timeout(300)
            for name in ("Irrigation and soil readings", "Irrigation"):
                b = page.get_by_role("button", name=name, exact=True)
                if b.count() and b.first.is_visible(): b.first.click(); break
            page.wait_for_timeout(400)
        # with no Cloud sync on the device nothing is shown and nothing is asked
        asked = []; page.on("request", lambda r: asked.append(r.url) if "sync.test" in r.url else None)
        open_water()
        check("a subject: the Water page's Irrigation view is shown", page.evaluate("LRFApp.state.view") == "water" and page.evaluate("document.body.innerText.includes('Today')"), page.evaluate("LRFApp.state.view"))
        check("on a device with no Cloud sync no controllers are shown and no service is asked", page.locator('[data-hook="wf-hw"]').count() == 0 and not asked, asked[:3])
        page.evaluate("LRFApp.setView('map')"); page.evaluate("LRFApp.linkService = () => ({ base: 'https://sync.test', key: 't', v: 3 })")
        open_water(); page.locator('[data-hook="wf-hw"]').wait_for()
        rows = page.locator('[data-hook="wf-hw-station"]').count()
        check("on Cloud sync the controllers' stations are listed, each with Start and none with Stop while nothing runs", rows == 4 and len(page.evaluate(AT, "wf-hw-start")) >= 4 and not page.evaluate(AT, "wf-hw-stop") and not page.evaluate(AT, "wf-hw-stopall"), {"rows": rows, "stop": page.evaluate(AT, "wf-hw-stop")})
        check("Start can be pressed on every station at this width", reach(page.evaluate(AT, "wf-hw-start")), page.evaluate(AT, "wf-hw-start"))
        # ── start ──
        before = book()
        page.locator('[data-hook="wf-hw-station"] [data-hook="wf-hw-start"]').first.click(); page.wait_for_timeout(300)
        page.get_by_label("Minutes to run", exact=True).fill("500"); page.wait_for_timeout(150)
        page.get_by_role("button", name="Start watering", exact=True).click(); page.wait_for_timeout(300)
        check("a run longer than four hours is refused in the sheet and nothing is sent", not SVC["commands"] and page.locator("dialog[open]").count() == 1, SVC["commands"])
        page.get_by_label("Minutes to run", exact=True).fill("9"); page.wait_for_timeout(150)
        page.get_by_role("button", name="Start watering", exact=True).click(); tick()
        check("Start sends the run for that controller and station, in seconds", SVC["commands"] == [{"action": "run", "controller": 11, "zone": 101, "seconds": 540}], SVC["commands"])
        check("the station is then shown running, with the minutes left", page.locator('[data-hook="wf-hw-station"] [data-hook="wf-hw-running"]').count() == 1 and "9 min left" in page.locator('[data-hook="wf-hw-running"]').first.inner_text(), page.locator('[data-hook="wf-hw"]').inner_text()[:300])
        # ── Stop: the way back from an open valve ──
        stop, stop_all = page.evaluate(AT, "wf-hw-stop"), page.evaluate(AT, "wf-hw-stopall")
        page.screenshot(path=str(shots / ("controller-running-%d.png" % WIDTH)))
        check("on a running station “Stop” is on the screen, inside the window, large enough to press and under nothing", reach(stop) and all(c["text"] == "Stop" for c in stop), stop)
        check("and so is “Stop all” for its controller", len(stop_all) == 1 and reach(stop_all) and stop_all[0]["text"] == "Stop all", stop_all)
        check("no station that is not running offers Stop", len(page.evaluate("Array.from(document.querySelectorAll('[data-hook=wf-hw-station]')).filter(el => el.querySelector('[data-hook=wf-hw-stop]')).map(el => el.textContent)")) == 1)
        SVC["fail"] = True; SVC["commands"].clear()
        page.locator('[data-hook="wf-hw-station"] [data-hook="wf-hw-stop"]').first.click(); tick()
        told = page.evaluate("document.body.innerText.includes('Hydrawise could not be reached.')")
        check("where the service fails the grower is told in a sentence, and Stop is still there to press again", told and SVC["commands"] == [{"action": "stop", "controller": 11, "zone": 101}] and reach(page.evaluate(AT, "wf-hw-stop")), {"told": told, "commands": SVC["commands"]})
        SVC["fail"] = False; SVC["commands"].clear()
        page.locator('[data-hook="wf-hw-station"] [data-hook="wf-hw-stop"]').first.click(); tick()
        check("Stop sends the stop for that controller and station", SVC["commands"] == [{"action": "stop", "controller": 11, "zone": 101}], SVC["commands"])
        check("and the station is no longer shown running", page.locator('[data-hook="wf-hw-running"]').count() == 0 and not page.evaluate(AT, "wf-hw-stop") and not page.evaluate(AT, "wf-hw-stopall"))
        SVC["running"] = {101, 102}; SVC["commands"].clear()
        page.get_by_role("button", name="Read again", exact=True).first.click(); tick(500)
        check("with two stations running each has its own Stop", len(page.evaluate(AT, "wf-hw-stop")) >= 2 and reach(page.evaluate(AT, "wf-hw-stop")), page.evaluate(AT, "wf-hw-stop"))
        page.locator('[data-hook="wf-hw-stopall"]').first.click(); tick()
        check("Stop all sends one command for the controller, naming no station, and nothing is shown running after it", SVC["commands"] == [{"action": "stopall", "controller": 11}] and page.locator('[data-hook="wf-hw-running"]').count() == 0, SVC["commands"])
        check("starting and stopping wrote nothing to the plan", book() == before)
        # ── the runs offered for the records, and Undo ──
        g0 = groups()
        waiting = page.locator('[data-hook="wf-hw-waiting"]')
        check("a run the controller made that is not in the records is offered", waiting.count() == 1 and "1 controller run" in waiting.inner_text(), waiting.count())
        page.locator('[data-hook="wf-hw-runs"]').click(); page.wait_for_timeout(300)
        page.get_by_role("button", name="Add 1 watering", exact=True).click(); page.wait_for_timeout(400)
        g1 = groups()
        check("adding it records one watering of its zone, from the controller", len(g1) == len(g0) + 1 and any(len(g) == 1 and g[0].startswith("hw:11:101:a:") for g in g1) and page.locator('[data-hook="wf-hw-waiting"]').count() == 0, g1)
        page.evaluate("LRFApp.undo()"); page.wait_for_timeout(300)
        check("Undo takes it back and leaves every other watering as it was", groups() == g0, groups())
        # ── a station linked to a planner zone, moved to another, and unlinked ──
        links = lambda: page.evaluate("Object.fromEntries(Object.values(LRFApp.state.plan.lrfNext.waterFeed.zones).map(z => [z.id, 'controller' in z || 'station' in z ? [z.controller, z.station] : null]))")
        def link(value):
            page.locator('[data-hook="wf-hw-station"]').nth(2).locator('[data-hook="wf-hw-station-open"]').click(); page.wait_for_timeout(300)
            page.get_by_label("Planner zone", exact=True).select_option(value); page.get_by_role("button", name="Save", exact=True).click(); page.wait_for_timeout(400)
        start, whole = links(), book()
        check("a subject: two zones are stations of the controller and two are not", start == {"cz1": ["Barn clock", 1], "cz2": ["Barn clock", 2], "cz3": None, "cz4": None}, start)
        link("cz3"); one = links()
        check("a station linked to a zone is written on that zone alone, as its controller and its number", one == {**start, "cz3": ["Barn clock", 3]}, one)
        check("and its row then names the zone", "East zone" in page.locator('[data-hook="wf-hw-station"]').nth(2).inner_text(), page.locator('[data-hook="wf-hw-station"]').nth(2).inner_text())
        link("cz4"); two = links()
        check("moved to another zone, it is taken off the first: no station is two zones", two == {**start, "cz4": ["Barn clock", 3]}, two)
        link(""); three = links()
        check("unlinked, it is on no zone, and the zones linked before are as they were", three == start, three)
        for _ in range(3): page.evaluate("LRFApp.undo()"); page.wait_for_timeout(200)
        check("Undo, three times, leaves the book as it was before the first link", book() == whole and links() == start, links())
        # ── two devices each linked the same station to a different zone before they met ──
        page.evaluate("(() => { const W = LRFWaterFeed, b = LRFApp.state.plan.lrfNext.waterFeed; LRFApp.saveWaterFeed(W.put(b, 'zones', { ...b.zones.cz4, controller: 'Barn clock', station: 1 }), 'A second link'); })()"); page.wait_for_timeout(400)
        first = page.locator('[data-hook="wf-hw-station"]').first
        check("a station two zones name says so on its row, as neither zone", first.locator('[data-hook="wf-hw-clash"]').count() == 1 and "North zone" not in first.inner_text() and "West zone" not in first.inner_text(), first.inner_text())
        first.locator('[data-hook="wf-hw-station-open"]').click(); page.wait_for_timeout(300)
        said = page.locator('[data-hook="wf-hw-clash-note"]').count()
        page.get_by_label("Planner zone", exact=True).select_option("cz1"); page.get_by_role("button", name="Save", exact=True).click(); page.wait_for_timeout(400)
        check("its sheet names the two zones; choosing one takes the station off the other, and the row is a zone again", said == 1 and links() == start and page.locator('[data-hook="wf-hw-clash"]').count() == 0, links())
        check("no error was raised on the page", not errors, errors[:3])
    except Exception as ex:
        check("the check ran to its end", False, str(ex)[:600])
        try: page.screenshot(path=str(shots / "controller-stopped.png"))
        except Exception: pass
    finish()
