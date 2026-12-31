"""Autopilot (#1376, js/autopilotpage.js) on the made-up farm, on Friday, July 2, 2027, with hotter days ahead than the week was sized for: the week's water, an extra
run for two gardens, a change of House A's cold alarm and a recipe for the next fill stand on one page, each once; each is answered there and taken back; a
house on Hold keeps its asks in gray without keys, here and on Houses; nothing leaves the page but the greenhouse service's own asking what a change would
write, and that only on a yes to a house; with Climate off Water's stay, and with both off the page is gone. The two services are stand-ins.
usage: python3 -I autopilot_check.py <app-dir> <shots-dir>     env: WIDTH=1707 HEIGHT=842; WIDTH=390 for the phone
"""
import functools, http.server, json, os, re, sys, threading
from pathlib import Path
from urllib.parse import parse_qs, urlparse
from playwright.sync_api import sync_playwright

target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1707"))
PHONE = WIDTH < 700
HEIGHT = int(os.environ.get("HEIGHT", "844" if PHONE else "842"))
shots.mkdir(parents=True, exist_ok=True)
DAY, NOW = "2027-07-02", "2027-07-02T12:05:00Z"


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors, posts = [], [], [], []


def check(name, ok, detail=None):
    (passed if ok else failed).append(name if ok else {"name": name, "detail": json.loads(json.dumps(detail, default=str))})


# House A's cold alarm would go before its heat has started. Nothing is wrong with the other two.
def settings(house):
    vent = {"mode": "5-STEP", "man": 0, "st": 5, "p1": 7, "p2": 15, "p3": 25, "p4": 50, "p5": 99, "threshold": 1, "openTime": 90, "rainOR": 1, "wind1OR": 1, "wind2OR": 0}
    out = {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "OFF", "offset": 4}, "vent3": vent, "vent4": vent, "alarm1l": 58 if house == "a" else 33, "alarm1h": 95, "hc_delay": 5, "on2auto": 10, "clock": "8:05 am", "dry": {"mode": "off"}}
    out.update({f"c{i + 1}": {"mode": "OFF", "offset": o} for i, o in enumerate((25, 28, 30, 31))})
    return {"house": house, "set": out, "can": ["h1", "h2", "vent3", "vent4", "alarm1l", "alarm1h"], "run": False, "guardF": 34, "runs": {}, "kept": {}}


def answer(route):
    url = urlparse(route.request.url)
    path, ask = url.path.split("/sync", 1)[1], {k: v[0] for k, v in parse_qs(url.query).items()}
    if route.request.method == "POST":
        posts.append([path, route.request.post_data_json])
        return route.fulfill(json={"ok": True, "say": "As the service words it.", "confirm": "a prog1", "change": {"id": "c1", "status": "proposed"}})
    prog = {"dayst": "06:00", "daysp": 70, "nitst": "18:00", "nitsp": 55, "difst": "04:00", "difsp": 55}
    body = {}
    if path == "/houses/status":
        body = {"configured": True, "notices": [], "changes": True}
    elif path == "/houses/now":
        body = {h: {"name": h, "at": "2027-07-02T12:00:00Z", "readAt": "2027-07-02T12:00:00Z", "t": 72, "rh": 70, "setF": 70, "heat1": False, "heat2": False, "vent": 0, "cool": [False], "alarm": "NONE", "prog": prog, "writes": True} for h in ("a", "b", "glass")}
    elif path == "/houses/settings":
        body = {**settings(ask["house"]), "prog1": prog}
    elif path == "/houses/hours":
        body = []
    elif path == "/houses/season":
        body = {"house": ask["house"], "from": ask["from"], "to": ask["to"], "days": []}
    elif path == "/hw/status":
        body = {"configured": True, "controllers": [{"id": 1, "name": "Fields", "at": 1814529600, "relays": []}, {"id": 2, "name": "205", "at": 1814510000, "offline": True, "offlineSince": 1814510000, "relays": []}]}
    elif path == "/hw/runs":
        body = {"runs": []}
    return route.fulfill(json=body)


# Two zones outside and two in House B, a week approved on Monday with Thursday's rain counted, which came, and House B's Dosatron with potassium low in its sap.
# waiting: the week is not approved.
FARM = """([day, waiting]) => {
  const E = LRFEngine, W = LRFWaterFeed, A = LRFAdviceLog, D = LRFDosatrons, MON = '2027-06-28', plan = LRFApp.state.plan;
  const dates = Array.from({ length: 7 }, (_, i) => E.d2s(E.addDays(E.s2d(MON), i))), before = dates.map(d => E.d2s(E.addDays(E.s2d(d), -7)));
  const zone = (id, gardenId, name, controller, station, bed, startLevel, kc) => ({ id, gardenId, name, controller, station, beds: [bed], tawIn: 1.2, refill: 50, inPerHour: 0.45, maxMinutes: 90, startLevel, kc });
  const zones = Object.fromEntries([zone('south', 'g-south-field', 'Front Field South', 'Fields', 1, 'south-field-1', 60, 1.35), zone('north', 'g-south-field', 'Front Field North', 'Fields', 2, 'south-field-3', 66, 1.2),
    zone('b1', 'g-house-b', 'House B East', '205', 1, 'house-b-1', 62, 0.9), zone('b2', 'g-house-b', 'House B West', '205', 2, 'house-b-2', 64, 0.85)].map(z => [z.id, z.id[0] === 'b' ? { ...z, maxMinutes: 15, maxRuns: 24 } : z]));
  const reports = {}, ran = (days, minutes) => days.forEach(d => Object.keys(zones).forEach(id => {
    const at = d + 'T09:00:00.000Z', r = W.run(zones[id], { id: id + d, at, entered: at, elapsed: minutes[id], planned: '', meter: '', status: 'Completed', source: 'Grower observation' });
    reports[r.id] = r;
  }));
  ran(before, { south: 28, north: 26, b1: 28, b2: 28 });
  const skyOf = ahead => ({ sun: 0.6, days: dates.map((date, i) => ({ date, et0In: 0.2 * (i > 3 ? ahead : 1), rainIn: i === 3 ? 0.35 : 0, light: 'mixed' })) });
  const opts = forecast => ({ forecast, clocks: { controllers: [{ name: 'Fields' }, { name: '205' }] } });
  let book = { zones, reports };
  const week = LRFFarmWeek.weekWater(LRFEngine.create({ ...plan, lrfNext: { waterFeed: book } }, LRFLibrary), MON, opts(skyOf(1)));
  if (!waiting) book = A.approveWeek(book, MON, { ...week.approval, by: 'Farm', at: MON + 'T10:30:00.000Z' });
  ran(dates.filter(d => d < day), Object.fromEntries(week.rows.map(r => [r.zoneId, r.thisWeek.minutesADay])));
  book = { ...book, reports };
  for (const bed of plan.beds) if (bed.gardenId === 'g-house-b') bed.media = 'bag';
  book = W.put(book, 'products', W.product('potassium-nitrate', D.PRODUCTS['potassium-nitrate']));
  book = D.save(book, 'd1', { name: 'House B', formula: 'tomato', tanks: { a: { gallons: 5 }, b: { gallons: 5 } } });
  book = D.feedPlace(book, 'garden', 'g-house-b', 'd1');
  const ago = days => new Date(Date.now() - days * 864e5).toISOString(), mark = (id, days) => ({ id: typeof id === 'string' ? id : () => 's' + (mark.n = (mark.n || 0) + 1), at: ago(days), entered: ago(days), plan });
  book = D.refill(book, 'd1', mark(0, 18));
  for (const t of D.tanksOf(D.one(book, 'd1'))) book = D.empty(book, 'd1', t.slot, mark('e' + t.slot, 8.01));
  book = D.refill(book, 'd1', mark(0, 8));
  book = LRFLabTests.save(book, 'sap', { kind: 'sap', date: ago(3).slice(0, 10), gardenId: 'g-house-b', lab: 'Lab', reportId: 'S-1', readings: [{ analyte: 'Potassium', value: 2800, unit: 'ppm', method: 'Sap', range: [3500, 5000] }] }, plan);
  LRFFarmWeek.weekOpts = () => opts(skyOf(1.6));
  LRFApp.saveWaterFeed(book, 'A week for a check');
}"""


def run(browser):
    def opened(waiting=False):
        page = browser.new_context(viewport={"width": WIDTH, "height": HEIGHT}, timezone_id="America/New_York", has_touch=PHONE, is_mobile=PHONE, device_scale_factor=2, reduced_motion="reduce", service_workers="block").new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.set_default_timeout(8000)
        page.route("**/sync/**", answer)
        page.route("https://**", lambda route: route.abort())
        page.clock.install(time=NOW)
        page.goto(f"http://127.0.0.1:{server.server_address[1]}/")
        page.wait_for_function("window.LRFApp?.state.ready")
        page.evaluate("LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 }); LRFApp.setFeature('climate', true); LRFApp.setFeature('water', true)")
        page.evaluate(FARM, [DAY, waiting])
        return page

    page = opened()
    js, view = page.evaluate, lambda: page.evaluate("LRFApp.state.view")
    hook = lambda name: page.locator(f'#autopilotView [data-hook="{name}"]')
    ask = lambda start: page.locator(f'#autopilotView [data-ask^="{start}"]')
    kinds = lambda: [k.split(".")[0] for k in js("[...document.querySelectorAll('#autopilotView [data-ask]')].map(e => e.dataset.ask)")]
    key = lambda: js("LRFApp.contentKey()")
    until = lambda holds: page.wait_for_function(holds)
    fits = lambda: js("[...document.querySelectorAll('#autopilotView .np-ap, #autopilotView .np-ap *')].filter(e => e.getClientRects().length && getComputedStyle(e).display !== 'inline' && e.scrollWidth > e.clientWidth + 1 && !e.closest('svg')).map(e => e.className + ' ' + e.textContent.slice(0, 40))")
    def snap(name):
        page.evaluate("document.querySelectorAll('.toast').forEach(e => { e.style.visibility = 'hidden'; })")
        page.screenshot(path=str(shots / f"{name}-{WIDTH}.png"))

    # from Houses, as a grower goes
    js("document.body.classList.contains('phone') ? LRFSowView.openPage('climate') : LRFApp.setView('climate')")
    way = page.locator('[data-hook="houses-autopilot"]')
    way.wait_for()
    snap("houses")
    way.click()
    ask("air.").wait_for()
    until("LRFWaterView.clocksRead().at")
    start, on_houses = key(), 1
    check("it opens from Houses", view() == "autopilot")
    check("the extra run, the house and the recipe each ask once", sorted(kinds()) == ["air", "extra", "feed"], kinds())
    counts = js("""() => { const v = LRFWaterView.forAutopilot(), m = LRFDosatrons.seen(LRFApp.state.plan.lrfNext.waterFeed, LRFApp.state.plan, LRFApp.shows()).map(LRFFeedView.model);
      return { extra: v.asks.filter(a => a.kind === 'extra' && LRFWaterWeekView.page.freeIn(a).length).length, air: LRFClimateView.forAutopilot().filter(h => h.ask).length, feed: m.filter(x => x.pendingSuggestion).length }; }""")
    check("as many as Water, Climate and Feed each ask", all(kinds().count(k) == n for k, n in counts.items()), counts)
    check("one ask has the solid key", page.locator('#autopilotView [data-hook="ap-approve"][data-look="go"]').count() == 1)
    check("nothing runs over its box", not fits(), fits())
    snap("asks")
    if PHONE:
        page.locator('#autopilotView [data-hook="ap-fold"]').first.click()
        check("a phone's card opens its zones", ask("extra.").locator(".np-ap-zones").is_visible())
        check("nothing runs over its box with a card open", not fits(), fits())
        snap("open")
    check("the clock that is offline is said", "offline" in ask("extra.").inner_text(), ask("extra.").inner_text())

    # its way back, and in again from Find
    page.locator('#autopilotView [data-at="back"], #autopilotView [aria-label="Back"]').first.click()
    check("back goes to the page it was opened from", view() == "climate", view())
    js("LRFFind.open()")
    page.keyboard.type("autopilot")
    page.locator('[data-hook="find-row"][data-id="view:autopilot"]').click()
    check("Find opens it, on a phone on the phone's own page", view() == "autopilot" and js("document.body.classList.contains('phone')") == PHONE, view())

    # an extra run and a recipe, answered and taken back
    asked = kinds()
    ask("extra.").locator('[data-hook="ap-approve"]').click()
    check("a yes to water is kept in the plan and says that no clock was sent it", "extra" not in kinds() and "is sent to" in hook("ap-done").first.inner_text() and key() != start, hook("ap-done").all_inner_texts())
    snap("answered")
    hook("ap-undo").first.click()
    check("Undo brings the ask back", kinds() == asked, kinds())
    ask("feed.").locator('[data-hook="ap-approve"]').click()
    check("a yes to a recipe stands as the recipe for the next fill", "feed" not in kinds() and js("LRFFeedView.model(LRFDosatrons.seen(LRFApp.state.plan.lrfNext.waterFeed, LRFApp.state.plan, LRFApp.shows())[0]).acceptedSuggestion !== null"), kinds())
    ask("extra.").locator('[data-hook="ap-approve"]').click()   # a later answer, so the recipe's is no longer the last step
    hook("ap-done").filter(has_text="recipe").locator('[data-hook="ap-undo"]').click()
    check("Undo brings the recipe back as an ask, whatever was answered since", "feed" in kinds() and "extra" not in kinds(), kinds())
    hook("ap-undo").first.click()
    check("and the water by itself", kinds() == asked, kinds())
    ask("feed.").locator('[data-hook="ap-leave"]').click()
    check("left, a recipe asks no more", "feed" not in kinds(), kinds())

    # Hold
    page.locator('#autopilotView [data-house="g-house-a"]').get_by_role("button", name="Hold").click()
    check("a house on Hold keeps its ask without keys and says so", "House A is on Hold" in ask("air.").inner_text() and ask("air.").locator("button").count() == (0 if not PHONE else ask("air.").locator('[data-hook="ap-fold"]').count()), ask("air.").inner_text())
    page.locator('#autopilotView [data-house="g-house-b"]').get_by_role("button", name="Hold").click()
    split = ask("extra.").all_inner_texts()
    check("a yes to a group leaves out the zones of a house on Hold", len(split) == 2 and "on Hold" in split[1] and "House B" not in split[0], split)
    snap("held")
    ask("extra.").first.locator('[data-hook="ap-approve"]').click()
    said = js("LRFAdviceLog.oneOffsOf(LRFApp.state.plan.lrfNext.waterFeed, '2027-07-02').map(a => a.zoneId)")
    check("and answers for no zone there", said and not [z for z in said if z.startswith("b")], said)
    check("Houses asks nothing for a house on Hold", js("LRFClimateView.needsYou && !JSON.stringify(LRFClimateView.needsYou() || []).includes('House A:')"))
    for house in ("g-house-a", "g-house-b"):
        page.locator(f'#autopilotView [data-house="{house}"]').get_by_role("button", name="Suggest").click()
    check("nothing left the page in all of that", posts == [], posts)

    # a house's yes: written out by the service, sent only from the house's page
    ask("air.").locator('[data-hook="ap-approve"]').click()
    until("LRFApp.state.view === 'climate' && LRFClimateView.houseAt() === 'a'")
    page.locator('.np-hs [data-hook="climate-send"]').first.wait_for()
    check("a yes to a house opens it with its change written out, and nothing is sent", [p[0] for p in posts] == ["/houses/propose"], posts)
    snap("house")

    # the week, with Climate off, and both off
    page = opened(waiting=True)
    js = page.evaluate
    js("LRFApp.setFeature('climate', false); document.body.classList.contains('phone') ? LRFSowView.openPage('water') : LRFApp.setView('water')")
    page.locator('[data-hook="ww-autopilot"]').wait_for()
    snap("water")
    page.locator('[data-hook="ww-autopilot"]').click()
    ask("week").wait_for()
    check("with Climate off Water's asks stay, and the week is the first of them", kinds()[0] == "week" and "air" not in kinds(), kinds())
    check("nothing runs over its box with the week on it", not fits(), fits())
    snap("week")
    ask("week").locator('[data-hook="ap-approve"]').click()
    check("the week is approved there", js("LRFAdviceLog.approvalOf(LRFApp.state.plan.lrfNext.waterFeed, '2027-07-02') !== null") and "week" not in kinds(), kinds())
    while hook("ap-leave").count():
        hook("ap-leave").first.click()
    check("with nothing left it says so", "nothing waits for your yes" in page.locator("#autopilotView").inner_text().lower())
    snap("none")
    js("LRFApp.setFeature('water', false)")
    check("with both off the page is left and nothing leads to it", js("LRFApp.state.view !== 'autopilot' && !LRFAutopilotPage.on()"), js("LRFApp.state.view"))


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    try:
        run(browser)
    except Exception as e:
        failed.append(f"stopped: {str(e)[:900]}")
        for i, p in enumerate(x for c in browser.contexts for x in c.pages):
            p.screenshot(path=str(shots / f"stopped-{i}-{WIDTH}.png"))
    check("no error on the page", not errors, errors)
    browser.close()
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": failed, "details": [], "errors": errors}))
