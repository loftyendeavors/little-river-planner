"""The Climate page (#505, js/climateview.js) on the made-up farm and made-up readings, in a real browser.
usage: python3 -I climate_page_check.py <app-or-site-dir> <shots-dir> [backup.zip]

A stand-in for the sync service answers /houses/…, so the page asks as it does in use. Held here: with Climate off there is no tab, no
line on a phone and not one call; with it on, each house, its temperature and its set point are what was read; a house can be opened and
closed, on a computer and on a phone; signed out, not reached, not joined, one house missing and an old reading each say so in words; the
page asks again after five minutes and not at all while another view is shown or the window is hidden; every call is a GET, and none of
its buttons changes the plan. How a figure is worked out is houses_test.cjs's.
"""
import functools, http.server, json, sys, threading
from datetime import datetime, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright

target, shots = Path(sys.argv[1]), Path(sys.argv[2])
backup = sys.argv[3] if len(sys.argv) > 3 else None
shots.mkdir(parents=True, exist_ok=True)
NOW = datetime.fromisoformat("2027-01-12T09:30:00-05:00")
passed, failed, errors = [], [], []
service = {"mode": "", "calls": [], "age": 5, "leave": None}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
origin = f"http://127.0.0.1:{server.server_address[1]}"


def check(name, ok, detail=None):
    if ok:
        passed.append(name)
    else:
        failed.append({"name": name, "detail": json.loads(json.dumps(detail, default=str)) if detail is not None else None})


TEMPS = {"a": 48, "b": 51, "glass": 57}


def answer(route):
    path, _, query = route.request.url.split("/sync", 1)[1].partition("?")
    service["calls"].append([route.request.method, path])
    if service["mode"] == "down":
        return route.abort()
    ask = dict(x.split("=") for x in query.split("&") if x)
    body = {}
    if path == "/houses/status":
        body = {"configured": service["mode"] != "apart", "notices": []}
    elif path == "/houses/now":
        at = (NOW - timedelta(minutes=service["age"])).isoformat()
        body = {h: {"name": h, "at": at, "readAt": at, "t": t, "rh": 0 if h == "glass" else 80, "setF": 45, "heat1": False, "heat2": False, "vent": 0, "cool": [False], "alarm": "NONE"}
                for h, t in TEMPS.items() if h != service["leave"]}
    elif path == "/houses/hours":
        n = 10 if ask["date"] == "2027-01-12" else 24 if ask["date"] >= "2027-01-10" else 0
        body = [{"date": ask["date"], "hour": i, "n": 30, "t": TEMPS[ask["house"]] - 2, "tmin": 40, "tmax": 60, "rh": 80, "setF": 45, "heatPct": 50 if i < 4 else 0, "heat2Pct": 0, "vent": 0, "coolPct": 0, "outF": 30} for i in range(n)]
    elif path == "/houses/night":
        body = {"date": ask["date"], "complete": True, "lowF": 44, "outLowF": 25, "heaterHours": 2}
    elif path == "/houses/weather":
        body = None
    route.fulfill(status=200, content_type="application/json", body=json.dumps(body))


TEXT = "() => document.querySelector('#climateView').innerText"
PRESS = "name => { const b = [...document.querySelectorAll('#climateView button')].find(b => (b.getAttribute('aria-label') || b.textContent).trim() === name && b.getClientRects().length); if (b) b.click(); return !!b; }"

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])

    def opened(width=1280, height=800, on=True, signed=True):
        context = browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce", timezone_id="America/New_York", service_workers="block")
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        # the built site's own worker would stand between the page and the stand-in service
        page.add_init_script("if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});")
        page.route("**/sync/houses/**", answer)
        page.route("https://**", lambda route: route.abort())
        page.clock.install(time=NOW)
        page.goto(origin + "/index.html")
        page.wait_for_function("() => window.LRFApp && LRFApp.state")
        if backup and not page.evaluate("() => LRFApp.state.ready"):
            page.set_input_files("input[type=file]", backup)
        page.wait_for_function("() => LRFApp.state.ready", timeout=60000)
        page.evaluate("([on, signed]) => { window.signed = signed; LRFApp.linkService = () => (window.signed ? { base: location.origin + '/sync', key: 'made-up', v: 1 } : null); LRFApp.setFeature('climate', on); LRFApp.setFeature('water', true); }", [on, signed])
        service["calls"].clear()
        return context, page

    def show(page, words):
        page.evaluate("() => (document.body.classList.contains('phone') ? LRFSowView.openPage('climate') : LRFApp.setView('climate'))")
        return wait(page, words)

    def wait(page, words):
        for _ in range(60):
            if words in page.evaluate(TEXT):
                return True
            page.clock.run_for(100)
            page.wait_for_timeout(20)
        return False

    count = lambda path: sum(1 for c in service["calls"] if c[1] == path)

    # off: nothing of it
    context, page = opened(on=False)
    page.evaluate("() => LRFApp.setView('climate')")
    page.clock.run_for(2000)
    check("with Climate off there is no tab, the view is not reached and the service is not asked", page.evaluate("() => document.querySelector('[data-view-btn=\"climate\"]').hidden && LRFApp.state.view !== 'climate'") and not service["calls"], service["calls"])
    context.close()

    # on, as read
    context, page = opened()
    key = page.evaluate("() => LRFApp.contentKey()")
    page.evaluate("() => document.querySelector('[data-view-btn=\"climate\"]').click()")
    read = wait(page, "51°")
    text = page.evaluate(TEXT)
    check("each house is shown with what was read: its temperature and its set point", read and all(w in text for w in ("Production House A", "Production House B", "Glass GH", "48°", "51°", "57°", "Set to 45°F", "Read 5 min ago")), text[:900])
    check("the air of each house is said: its dew point, and the hours of the last day it was damp", "Dew point" in text and "42°" in text and "never damp" in text, text[:1500])
    row = page.evaluate("() => { const tabs = [...document.querySelectorAll('[data-hook=\"view-tab\"]')].filter(t => !t.hidden).map(t => t.getBoundingClientRect()), top = document.querySelector('[data-hook=\"view-tab\"]').closest('header').getBoundingClientRect(); return { rows: new Set(tabs.map(r => Math.round(r.top))).size, n: tabs.length, right: Math.max(...tabs.map(r => r.right)), edge: top.right, wide: document.documentElement.scrollWidth }; }")
    check("the header keeps to one row at 1280 with Water and Climate both on", row["rows"] == 1 and row["right"] <= row["edge"] and row["wide"] <= 1280, row)
    page.screenshot(path=str(shots / "overview-1280.png"))
    check("a house opens", page.evaluate(PRESS, "House A") and wait(page, "Yesterday to tomorrow"), None)
    wait(page, "Gas")
    text = page.evaluate(TEXT)
    check("the open house says last night, and the days the service has no reading for are not counted as nought", "Low last night 44°F" in text and "over the 3 days with readings" in text, text[:2500])
    page.screenshot(path=str(shots / "house-1280.png"))
    now = page.evaluate("() => document.querySelector('.cl-say').textContent")
    for _ in range(6):
        page.evaluate(PRESS, "An hour earlier")
    page.clock.run_for(1000)
    then = page.evaluate("() => document.querySelector('.cl-say').textContent")
    check("with the page on another hour the open house leads with that hour's figure, not with what was said of now", then != now and "°F at " in then, [now, then])
    page.evaluate(PRESS, "Back to now")
    page.clock.run_for(1000)
    moving = page.evaluate("() => document.querySelector('#climateView').getAnimations({ subtree: true }).filter(a => a.effect.getTiming().iterations === Infinity).length")
    check("nothing in the picture moves on its own when the computer asks for reduced motion", moving == 0, moving)
    page.keyboard.press("Escape")
    page.clock.run_for(1500)
    check("Escape closes it", "Yesterday to tomorrow" not in page.evaluate(TEXT), None)

    # asking again: every five minutes while watched, never while not
    now = count("/houses/now")
    page.clock.run_for(4 * 60000)
    early = count("/houses/now")
    page.clock.run_for(70000)
    wait(page, "Read")
    check("the houses are asked for again after five minutes, not before", now == 1 and early == 1 and count("/houses/now") == 2, [now, early, count("/houses/now")])
    page.evaluate("() => LRFApp.setView('map')")
    was = len(service["calls"])
    page.clock.run_for(20 * 60000)
    check("nothing is asked while another view is shown", len(service["calls"]) == was, service["calls"][was:])
    show(page, "Read")
    page.clock.run_for(2000)
    page.evaluate("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }")
    was = len(service["calls"])
    page.clock.run_for(20 * 60000)
    check("nothing is asked while the window is hidden", len(service["calls"]) == was, service["calls"][was:])
    check("every call is a read, and the plan is as it was", all(c[0] == "GET" for c in service["calls"]) and page.evaluate("() => LRFApp.contentKey()") == key, service["calls"][-5:])
    context.close()

    # what cannot be shown is said
    for name, words, change in [
        ("signed out", "Sign in to Cloud sync to see the greenhouses.", {"signed": False}),
        ("the service not reached", "The sync service could not be reached.", {"mode": "down"}),
        ("the greenhouse service not joined to this farm", "The greenhouse service is not joined", {"mode": "apart"}),
        ("a house the service leaves out", "No reading from the controller", {"leave": "b"}),
        ("readings past 45 minutes", "The readings are old", {"age": 50}),
    ]:
        signed = change.pop("signed", True)
        service.update({"mode": "", "age": 5, "leave": None, **change})
        context, page = opened(signed=signed)
        said = show(page, words)
        check(f"said in words: {name}", said and (signed or not service["calls"]), page.evaluate(TEXT)[:600])
        if name.startswith("the greenhouse service"):
            check("a farm whose service is not joined is shown no house of another's", "House A" not in page.evaluate(TEXT) and count("/houses/now") == 0, None)
        context.close()
    service.update({"mode": "", "age": 5, "leave": None})

    # on a phone: from Tasks, a house and back
    context, page = opened(390, 844)
    page.evaluate("() => document.querySelector('[data-hook=\"climate-phone-open\"]').click()")
    came = wait(page, "51°")
    check("on a phone Tasks has the way in, and the page fits its width", came and page.evaluate("() => document.documentElement.scrollWidth") <= 390, page.evaluate("() => document.documentElement.scrollWidth"))
    page.evaluate(PRESS, "House A")
    wait(page, "Yesterday to tomorrow")
    page.clock.run_for(1000)
    shut = page.evaluate("() => { const close = document.querySelector('[data-hook=climate-close]'), b = close.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2, at = document.elementFromPoint(x, y); return { x, y, seen: !!at && close.contains(at) }; }")
    page.screenshot(path=str(shots / "house-390.png"))
    if shut["seen"]:
        page.mouse.click(shut["x"], shut["y"])
    page.clock.run_for(1500)
    check("an open house can be closed there by its button, which nothing covers", shut["seen"] and "Yesterday to tomorrow" not in page.evaluate(TEXT), shut)
    page.evaluate(PRESS, "Back to Tasks")
    check("and there is a way back to Tasks", page.evaluate("() => LRFApp.state.view") == "sow", page.evaluate("() => LRFApp.state.view"))
    context.close()
    check("no script error", not errors, errors[:4])
    browser.close()
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": failed}, ensure_ascii=False, default=str))
