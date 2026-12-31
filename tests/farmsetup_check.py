"""A new farm set up from nothing, in a real browser, on a computer and on a phone.
A browser that holds no plan is asked where the farm is, whether this is it (its name and its two frosts), and how big its first garden is.
The plan starts with the yes to the farm; a garden is in it once it is saved, as one step that Undo takes back; and what was agreed to
stays when the setup is left part way, which goes on from there.
The outside services are stood in for: no address, town or place leaves the machine. The farm is made up.
usage: python3 -I farmsetup_check.py <app-dir> <shots-dir>     env: WIDTHS=1707,1280,390,320
"""
import base64, functools, http.server, json, os, sys, threading, traceback, urllib.parse
from pathlib import Path

from playwright.sync_api import sync_playwright

app, shots = sys.argv[1], Path(sys.argv[2])
shots.mkdir(parents=True, exist_ok=True)
WIDTHS = [int(w) for w in os.environ.get("WIDTHS", "1707,390").split(",")]
HIGH = {1707: 842, 1280: 800, 3440: 1340, 390: 844, 320: 568}


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=app))
threading.Thread(target=server.serve_forever, daemon=True).start()
URL = f"http://127.0.0.1:{server.server_address[1]}/index.html"
passed, failed, errors, asked = [], [], [], []
# the page's clock: Feb 1, 2027, so that the year offered is that year's
CLOCK = "(() => { const R = Date, off = new R(2027, 1, 1, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
TILE = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" fill="#8a9b74"/><path d="M0 190C80 150 170 230 256 180" stroke="#d6d3bd" stroke-width="9" fill="none"/><circle cx="90" cy="80" r="46" fill="#6b7f58"/></svg>'
DOVERS = [("Dover", "DE", "Kent", 39.1582, -75.5244), ("Dover", "NH", "Strafford", 43.1979, -70.8737)]
# three stations: one by each Dover, and one where it never freezes
FROSTS = "3916 -7552 0412 1025 Dover\n4315 -7095 0503 1010 Durham\n2456 -8178 - - Key West International Airport\n"


def check(label, ok, detail=None):
    (passed if ok else failed).append(label)
    if not ok and detail is not None:
        print("   ", label, "::", str(detail)[:900], file=sys.stderr)


def names(route):
    asked.append(route.request.url)
    q = urllib.parse.parse_qs(urllib.parse.urlparse(route.request.url).query)
    where, rows = q.get("where", [""])[0], []
    if "/3/query" in route.request.url:
        if where:
            rows = [d for d in DOVERS if "='DOVER'" in where and ("state_alpha" not in where or f"'{d[1]}'" in where)]
        else:
            lon, lat = map(float, q["geometry"][0].split(","))
            rows = [d for d in DOVERS if abs(d[3] - lat) < 0.15 and abs(d[4] - lon) < 0.2]
    route.fulfill(json={"features": [{"attributes": {"gaz_name": n, "state_alpha": s, "county_name": c}, "geometry": {"points": [[lon, lat]]}} for n, s, c, lat, lon in rows]}, headers={"access-control-allow-origin": "*"})


hook = lambda name: f'[data-hook="{name}"]'
PLAN = """() => { const A = LRFApp, p = A.state.plan, s = p.settings; return { sample: A.isSample(), farm: s.farm, year: s.year, last: s.frostLast, first: s.frostFirst, cool: s.firstCoolField, place: s.place || null,
  gardens: p.gardens.map(g => [g.name, g.type]), beds: p.beds.length, sqft: p.beds.reduce((n, b) => n + b.w * b.l, 0), plantings: p.plantings.length, undo: A.state.undo.map(x => x.label), step: document.body.dataset.setup || '' }; }"""


PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==")   # a picture of one point


def new_browser(browser, width, more=""):
    phone = width < 700
    ctx = browser.new_context(viewport={"width": width, "height": HIGH[width]}, has_touch=phone, is_mobile=phone, locale="en-US", timezone_id="America/New_York", service_workers="block")
    ctx.add_init_script(CLOCK + more)
    ctx.route("**/data/**", lambda r: r.abort())   # no plan comes with the page
    ctx.route("**/geonames/MapServer/**", names)
    ctx.route("**/MapServer/tile/**", lambda r: r.fulfill(body=TILE, content_type="image/svg+xml"))
    ctx.route("**/ImageServer/**", lambda r: r.abort())
    ctx.route("**/readers/frosts.txt", lambda r: r.fulfill(body=FROSTS, content_type="text/plain"))
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(f"{width}: {(e.stack or str(e))[:700]}"))
    page.set_default_timeout(15000)
    return ctx, page


def opened(page):
    page.goto(URL)
    page.wait_for_function("window.LRFApp?.state.ready")


def shot(page, name):
    page.wait_for_timeout(350)
    page.screenshot(path=str(shots / f"{name}.png"))


def fits(page):
    """Nothing hangs out of the page sideways, and every key in sight can be pressed: 48 high on a phone."""
    return page.evaluate("""() => { const el = document.querySelector('#gardenMaker') || document.querySelector('#farmSetup'), phone = document.body.classList.contains('phone'), out = [];
      for (const b of el.querySelectorAll('button, input')) { const r = b.getBoundingClientRect(); if (!r.width || !b.checkVisibility({ visibilityProperty: true })) continue;
        if (r.left < -0.5 || r.right > innerWidth + 0.5) out.push(['wide', b.textContent || b.getAttribute('aria-label'), Math.round(r.right)]);
        if (phone && b.matches('.np-key') && r.height < 47.5) out.push(['low', b.textContent, r.height]); }
      return document.documentElement.scrollWidth > innerWidth ? [...out, 'the page scrolls sideways'] : out; }""")


def beds_to(page, wanted):
    """The four figures of the garden, typed."""
    for box, value in wanted.items():
        page.fill(f"#{box}", str(value))
        page.press(f"#{box}", "Tab")


def walk(browser, width):
    phone, at = width < 700, f"at {width}"
    ctx, page = new_browser(browser, width)
    opened(page)
    page.wait_for_selector("#farmSetup")
    first = page.evaluate(PLAN)
    check(f"{at}: a browser with no plan is asked where the farm is", first["step"] == "where" and first["sample"], first)
    check(f"{at}: every key of the first page is on it and tall enough", fits(page) == [], fits(page))
    shot(page, f"{width}-1-where")
    page.fill(hook("setup-box"), "40 Hollow Oak Road, Dover")
    page.click(hook("setup-find"))
    page.wait_for_selector(".np-setup-found:not([hidden]) button")
    check(f"{at}: two towns by one name are both offered, by their states", page.locator(".np-setup-found button").count() == 2)
    check(f"{at}: the street is not sent to the list of towns", not any("HOLLOW" in u.upper() for u in asked), asked)
    page.click('.np-setup-found button:has-text("Dover, DE")')
    page.wait_for_function("""() => document.querySelector('[data-hook="setup-station"]')?.textContent.startsWith('Dover weather station')""")
    got = page.evaluate("""() => ({ name: document.querySelector('[data-hook="setup-farm"]').value, days: [...document.querySelectorAll('.np-setup-day b')].map(b => b.textContent), run: document.querySelector('.np-setup-season > b').textContent, go: document.querySelector('[data-hook="setup-yes"]').disabled })""")
    check(f"{at}: the farm is named for its road, and its frosts are its weather station's, 196 days apart", got == {"name": "Hollow Oak Farm", "days": ["Apr 12", "Oct 25"], "run": "196 days without frost", "go": False}, got)
    check(f"{at}: nothing is in the plan yet", page.evaluate(PLAN)["sample"])
    check(f"{at}: every key of the second page is on it and tall enough", fits(page) == [], fits(page))
    shot(page, f"{width}-2-is-this-it")
    # the grower's own day wins, also once the picture has been moved again
    page.click('button[aria-label="A day later: Last spring frost"]')
    page.evaluate("() => document.querySelector('[data-hook=\"setup-last\"]').blur()")
    page.fill(hook("setup-first"), "2027-10-04")
    page.evaluate("() => document.activeElement.blur()")
    box = page.locator(hook("setup-photo")).bounding_box()
    page.mouse.click(box["x"] + box["width"] * 0.3, box["y"] + box["height"] * 0.6)
    check(f"{at}: while the photo moves there is no yes to a place not known yet", page.locator(hook("setup-yes")).is_disabled())
    page.wait_for_timeout(1100)
    days = page.evaluate("() => [...document.querySelectorAll('.np-setup-day b')].map(b => b.textContent)")
    check(f"{at}: a frost the grower set stays theirs when the pin is moved", days == ["Apr 13", "Oct 4"], days)
    page.click(hook("setup-yes"))
    page.wait_for_function("() => document.body.dataset.setup === 'garden'")
    page.wait_for_selector("#gmKeep")
    plan = page.evaluate(PLAN)
    check(f"{at}: the yes starts the plan with the name, the year and the two frosts, and nothing of the sample's", [plan[k] for k in ("sample", "farm", "year", "last", "first", "gardens", "beds", "plantings")] == [False, "Hollow Oak Farm", 2027, "04-13", "10-04", [], 0, 0], plan)
    check(f"{at}: and the place under the pin, with its town", bool(plan["place"]) and plan["place"]["name"] == "Dover, DE" and abs(plan["place"]["lat"] - 39.1582) < 0.05, plan["place"])
    check(f"{at}: every key of the garden's page is on it and tall enough", fits(page) == [], fits(page))
    shot(page, f"{width}-3-garden")
    beds_to(page, {"gmBeds": 8, "gmWidth": 48, "gmLength": 50, "gmPath": 24})
    check(f"{at}: eight beds of 4 ft with 2 ft paths are 46 ft across and 1,600 sq ft", all(w in page.locator("#gmSum").text_content() for w in ("46 ft by 50 ft", "1,600 sq ft")), page.locator("#gmSum").text_content())
    if not phone:
        page.click("#gmLittle")
    check(f"{at}: a garden being made is not in the plan", page.evaluate(PLAN)["gardens"] == [])
    page.click("#gmKeep")
    page.wait_for_function("() => document.body.dataset.setup === 'gardens'")
    plan = page.evaluate(PLAN)
    check(f"{at}: saved, it is in the plan: 8 beds, 1,600 sq ft, in one step", plan["gardens"] == [["Field 1", "field"]] and plan["beds"] == 8 and plan["sqft"] == 1600 and "Field 1" in plan["undo"][-1], plan)
    check(f"{at}: every key of the page of gardens is on it and tall enough", fits(page) == [], fits(page))
    shot(page, f"{width}-4-laid-out")
    if not phone:
        lies = page.evaluate("""() => { const g = document.getElementById('layoutGround').getBoundingClientRect(), b = LRFApp.state.plan.beds.map(x => LRFMap.element(x.id).getBoundingClientRect());
          const top = Math.min(...b.map(r => r.top)), foot = Math.max(...b.map(r => r.bottom)), left = Math.min(...b.map(r => r.left)), right = Math.max(...b.map(r => r.right));
          return { high: (foot - top) / g.height, off: [((left + right) / 2 - g.left) / g.width, ((top + foot) / 2 - g.top) / g.height] }; }""")
        check(f"{at}: the garden saved stands large in the middle of its ground", lies["high"] > 0.35 and all(0.4 < x < 0.6 for x in lies["off"]), lies)
        with page.expect_file_chooser() as asks:
            page.click(hook("setup-behind"))
        asks.value.set_files({"name": "above.png", "mimeType": "image/png", "buffer": PNG})
        page.wait_for_selector(hook("setup-behind") + ':has-text("Your photo is behind the Map")')
        page.wait_for_function("LRFApp.backPhoto().then(kept => !!kept)")
        behind = page.evaluate("() => [JSON.stringify(LRFApp.state.plan).includes('data:image'), LRFApp.state.undo.length, JSON.parse(localStorage.getItem('lrf-next:behind-map')).look]")
        check(f"{at}: the grower's own photo is put behind the Map from here, kept beside the plan and not in it", behind == [False, len(plan["undo"]), "photo"], behind)
    else:
        check(f"{at}: a phone, whose Map shows no photo, offers none", page.locator(hook("setup-behind")).count() == 0)
    if phone:
        page.click('#toast button:has-text("Undo"), .toast button:has-text("Undo")')
    else:
        page.click(hook("setup-undo"))
    page.wait_for_function("() => document.body.dataset.setup === 'garden'")
    plan = page.evaluate(PLAN)
    check(f"{at}: one Undo takes the whole garden back, and it is asked for again", plan["gardens"] == [] and plan["beds"] == 0, plan)
    beds_to(page, {"gmBeds": 8, "gmWidth": 48, "gmLength": 50, "gmPath": 24})
    page.click("#gmKeep")
    page.wait_for_function("() => document.body.dataset.setup === 'gardens'")
    # a tunnel beside it
    page.click(hook("setup-another"))
    page.wait_for_selector("#gmKeep")
    page.wait_for_timeout(350)
    check(f"{at}: no message about the last garden lies over the next one's keys", not page.evaluate("() => /is saved/.test(document.getElementById('toast').textContent)"))
    page.click('#gmKind button:has-text("Tunnel")')
    beds_to(page, {"gmBeds": 4, "gmWidth": 48, "gmLength": 48, "gmPath": 24})
    shot(page, f"{width}-5-tunnel")
    page.click("#gmKeep")
    if phone:
        page.wait_for_selector("#gmLies")
        shot(page, f"{width}-6-lies")
        page.click('[data-hook="maker-go"]')
    page.wait_for_function("() => document.body.dataset.setup === 'gardens'")
    apart = page.evaluate("""() => { const A = LRFApp, k = LRFMap.feetPerPx(), Geo = LRFMapGeo, of = name => { const g = A.state.plan.gardens.find(x => x.name === name); return A.state.plan.beds.filter(b => b.gardenId === g.id).map(b => ({ x: b.px.x, y: b.px.y, rot: b.px.rot, W: b.w / k, L: b.l / k })); };
      const field = of('Field 1'), tunnel = of('Tunnel 1'), rot = Geo.upright(field[0].rot), a = Geo.boxAll(field, rot), b = Geo.boxAll(tunnel, rot); return [Math.round((b.u0 - a.u1) * k * 10) / 10, Math.round((b.v0 - a.v0) * k * 10) / 10]; }""")
    check(f"{at}: the next garden lies 20 ft beside the last one, its heads in line", apart == [20, 0], apart)
    shot(page, f"{width}-7-two")
    page.click(hook("setup-crops"))
    page.wait_for_function("() => document.body.dataset.setup === 'crops'")
    page.click(hook("setup-later"))
    page.wait_for_function("() => !document.querySelector('#farmSetup')")
    page.wait_for_function("() => document.getElementById('saveState').dataset.state === 'saved'")
    end = page.evaluate("() => ({ view: LRFApp.state.view, edit: LRFMapEdit.on(), bar: document.querySelector('header.np-bar').checkVisibility({ visibilityProperty: true }), map: document.getElementById('mapPage').checkVisibility({ visibilityProperty: true }) })")
    check(f"{at}: left at the crops, Today shows, with nothing of the setup left over it", end["view"] == "sow" and not end["edit"] and not end["map"] and (phone or end["bar"]), end)
    page.reload()
    page.wait_for_function("window.LRFApp?.state.ready")
    page.wait_for_timeout(500)
    plan = page.evaluate(PLAN)
    check(f"{at}: opened again, the plan is there and nobody is asked", plan["step"] == "" and [g[0] for g in plan["gardens"]] == ["Field 1", "Tunnel 1"] and plan["beds"] == 12, plan)
    ctx.close()


def left(browser, width):
    """Left part way, silenced, and with no address."""
    phone, at = width < 700, f"at {width}"
    ctx, page = new_browser(browser, width)
    opened(page)
    page.click(hook("setup-without"))
    page.wait_for_selector(hook("setup-yes"))
    say = page.locator(hook("setup-why")).text_content()
    check(f"{at}: with no address the farm is still set up, once it has a name", page.locator(hook("setup-yes")).is_disabled() and "name" in say, say)
    page.fill(hook("setup-farm"), "Cedar Hill Farm")
    say = page.locator(hook("setup-why")).text_content()
    check(f"{at}: and its two frosts, which no one makes up", page.locator(hook("setup-yes")).is_disabled() and "frost" in say, say)
    page.fill(hook("setup-last"), "2027-10-12")
    page.fill(hook("setup-first"), "2027-05-10")
    page.evaluate("() => document.activeElement.blur()")
    say = page.locator(hook("setup-why")).text_content()
    check(f"{at}: a fall frost before the spring one is refused in words", page.locator(hook("setup-yes")).is_disabled() and "after the last spring frost" in say, say)
    page.fill(hook("setup-last"), "2027-05-10")
    page.fill(hook("setup-first"), "2027-10-12")
    page.evaluate("() => document.activeElement.blur()")
    page.click(hook("setup-yes"))
    page.wait_for_function("() => document.body.dataset.setup === 'garden'")
    page.wait_for_selector("#gmKeep")
    check(f"{at}: a farm with no place under a pin says none", page.evaluate(PLAN)["place"] is None)
    # Scout silent, and back
    maker = "#gardenMaker " if phone else "#farmSetup "
    had = page.locator(hook("setup-line")).count() if not phone else page.locator("#gmSay").count()
    page.click(maker + (hook("setup-scout") if phone else hook("setup-silence")))
    page.wait_for_timeout(250)
    now = page.locator(hook("setup-line")).count() if not phone else page.locator("#gmSay").count()
    check(f"{at}: Silence takes Scout's line away, on this page and the next", had == 1 and now == 0, [had, now])
    shot(page, f"{width}-8-silent")
    page.click(maker + hook("setup-scout"))
    page.wait_for_timeout(250)
    # a garden half made is asked about, and only it is lost
    page.click(maker + hook("setup-later"))
    page.wait_for_function("() => !document.querySelector('#farmSetup')")
    page.wait_for_selector(hook("setup-card"))
    shot(page, f"{width}-9-later")
    check(f"{at}: Go on later leaves the farm in the plan, and Today says what is next", page.evaluate(PLAN)["farm"] == "Cedar Hill Farm")
    page.evaluate("() => LRFApp.setView('map')")
    make = page.locator(".np-none button")
    make.wait_for()
    box = make.bounding_box()
    under = page.evaluate("([x, y]) => document.elementFromPoint(x, y)?.closest('.np-none button') !== null", [box["x"] + box["width"] / 2, box["y"] + box["height"] / 2])
    check(f"{at}: a Map with no garden shows the key that makes one, with nothing over it", under)
    shot(page, f"{width}-10-no-garden")
    page.wait_for_function("() => document.getElementById('saveState').dataset.state === 'saved'")
    page.reload()
    page.wait_for_function("window.LRFApp?.state.ready")
    page.evaluate("() => LRFApp.setView('sow')")
    page.click(hook("setup-on"))
    page.wait_for_selector("#gmKeep")
    check(f"{at}: opened again it goes on at the garden", page.evaluate(PLAN)["step"] == "garden")
    page.fill("#gmBeds", "6")
    page.press("#gmBeds", "Tab")
    page.click(maker + hook("setup-later"))
    page.click('[data-hook="leave-stay"]')
    check(f"{at}: a garden half made is asked about before it is left", page.locator("#gmBeds").input_value() == "6")
    # back to the farm: a frost changed there moves the field dates worked from it
    was = page.evaluate(PLAN)["cool"]
    page.click("#gmCancel" if not phone else maker + hook("setup-back"))
    page.click('[data-hook="leave-drop"]')
    page.wait_for_selector(hook("setup-yes"))
    page.click('button[aria-label="A day later: Last spring frost"]')
    page.click(hook("setup-yes"))
    page.wait_for_selector("#gmKeep")
    plan = page.evaluate(PLAN)
    moved = page.evaluate("d => (new Date(`2027-${d[1]}T12:00`) - new Date(`2027-${d[0]}T12:00`)) / 864e5", [was, plan["cool"]])
    check(f"{at}: Back to the farm and a day later in spring: the first cool-season day follows by a day", plan["last"] == "05-11" and moved == 1, [was, plan])
    ctx.close()


def dover(page, state, station):
    """Dover in one state, found by name, with its own weather station read."""
    page.fill(hook("setup-box"), "Dover")
    page.click(hook("setup-find"))
    page.click(f'.np-setup-found button:has-text("Dover, {state}")')
    page.wait_for_function("name => document.querySelector('[data-hook=\"setup-station\"]')?.textContent.startsWith(name)", arg=f"{station} weather station")


DAYS = "() => [...document.querySelectorAll('.np-setup-day b')].map(b => b.textContent)"


def minds(browser, width):
    """Another place after the first one: the frosts are the new place's, or nobody's, and never the last one's."""
    phone, at = width < 700, f"at {width}"
    ctx, page = new_browser(browser, width)
    opened(page)
    dover(page, "DE", "Dover")
    for _ in range(5):
        page.click('button[aria-label="Wider"]')
    page.wait_for_timeout(1100)
    got = page.evaluate("() => ({ days: [...document.querySelectorAll('.np-setup-day b')].map(b => b.textContent), at: document.querySelector('.np-setup-body > small').textContent, no: document.querySelector('[data-hook=\"setup-yes\"]').disabled })")
    check(f"{at}: with no place under the pin the last place's frosts and town are gone", got["days"] == ["Pick a day", "Pick a day"] and "Dover" not in got["at"] and got["no"], got)
    page.click(hook("setup-back"))
    page.click(hook("setup-without"))
    page.wait_for_timeout(900)
    got = page.evaluate(DAYS)
    check(f"{at}: going on without an address keeps no other town's frosts", got == ["Pick a day", "Pick a day"], got)
    page.click(hook("setup-back"))
    dover(page, "DE", "Dover")
    page.fill(hook("setup-farm"), "Two Dovers Farm")
    page.click('button[aria-label="A day later: First fall frost"]')
    page.click(hook("setup-yes"))
    page.wait_for_selector("#gmKeep")
    was = page.evaluate(PLAN)
    if not phone:   # a phone has no Look again there: the picture is moved
        page.click("#gmCancel")
        page.wait_for_selector(hook("setup-yes"))
        page.click('.np-setup-line button:has-text("Look again")')
        dover(page, "NH", "Durham")
        page.wait_for_timeout(300)
        got = page.evaluate(DAYS)
        check(f"{at}: a farm moved to another town takes that town's frost, and keeps the day the grower set", got == ["May 3", "Oct 26"], got)
        page.click(hook("setup-yes"))
        page.wait_for_selector("#gmKeep")
        now = page.evaluate(PLAN)
        check(f"{at}: and the plan has them, with the field dates worked from them", [now["place"]["name"], now["last"], now["first"]] == ["Dover, NH", "05-03", "10-26"] and now["cool"] > was["cool"], [was, now])
    ctx.close()


def waits(browser):
    """A farm moved to another town: no yes, by either key, until the new place and its frosts are read."""
    ctx, page = new_browser(browser, 1280)
    opened(page)
    dover(page, "DE", "Dover")
    page.fill(hook("setup-farm"), "Two Dovers Farm")
    page.click(hook("setup-yes"))
    page.wait_for_selector("#gmKeep")
    page.wait_for_function("() => document.getElementById('saveState').dataset.state === 'saved'")
    held = []
    page.route("**/readers/frosts.txt", lambda r: held.append(r))   # a slow line: the stations come when they are let
    page.reload()
    page.wait_for_function("window.LRFApp?.state.ready")
    page.evaluate("() => LRFFarmSetup.open()")
    page.click('.np-setup-bar li button:has-text("Farm")')
    page.click('.np-setup-line button:has-text("Look again")')
    page.fill(hook("setup-box"), "Dover, NH")
    page.click(hook("setup-find"))
    page.wait_for_selector(hook("setup-yes"))
    shut = "() => [document.querySelector('[data-hook=\"setup-yes\"]').disabled, [...document.querySelectorAll('.np-setup-bar li button')].find(b => b.textContent === 'Garden').disabled]"
    first = page.evaluate(shut)
    page.wait_for_function("""() => document.querySelector('[data-hook="setup-station"]').textContent.startsWith('Reading')""")
    check("a farm that moved waits for its new place and that place's frosts before any yes, in the bar too", [first, page.evaluate(shut)] == [[True, True], [True, True]], [first, page.evaluate(shut)])
    for route in held:
        route.fulfill(body=FROSTS, content_type="text/plain")
    page.wait_for_function("""() => document.querySelector('[data-hook="setup-station"]').textContent.startsWith('Durham')""")
    page.click('.np-setup-bar li button:has-text("Garden")')
    page.wait_for_selector("#gmKeep")
    plan = page.evaluate(PLAN)
    check("and Garden in the bar then keeps the move, with that town's frosts", [plan["place"]["name"], plan["last"], plan["first"]] == ["Dover, NH", "05-03", "10-10"], plan)
    ctx.close()


def changed(browser):
    """A farm whose name and dates are changed somewhere else, on the farm's page or another device, between two visits to the setup and during one."""
    ctx, page = new_browser(browser, 1280)
    opened(page)
    dover(page, "DE", "Dover")
    turned = page.evaluate("() => { try { LRFApp.emit('plan'); return document.querySelectorAll('.np-setup-day b')[0].textContent; } catch (e) { return String(e); } }")
    check("the day turning over a farm not started yet leaves its page as it is", turned == "Apr 12", turned)
    page.fill(hook("setup-farm"), "Two Dovers Farm")
    page.click(hook("setup-yes"))
    page.wait_for_selector("#gmKeep")
    farm = lambda: page.click('.np-setup-bar li button:has-text("Farm")')
    ready = lambda: page.wait_for_function("() => { const yes = document.querySelector('[data-hook=\"setup-yes\"]'); return yes && !yes.disabled; }")
    said = "() => { const p = LRFApp.state.plan.settings; return [p.farm, LRFApp.planYear(), p.frostLast, p.frostFirst, p.place.name]; }"
    page.evaluate("() => LRFApp.setFarmDates({ ...LRFApp.farmDates().dates, frostLast: '04-20' })")
    was = page.evaluate(PLAN)
    farm()
    ready()
    page.click('button[aria-label="A day later: Last spring frost"]')
    page.click(hook("setup-yes"))
    page.wait_for_selector("#gmKeep")
    now = page.evaluate(PLAN)
    check("a frost can be changed here after the farm's page changed one, and the field dates that no longer follow it stay", [was["last"], now["last"], now["cool"] == was["cool"]] == ["04-20", "04-21", True], [was, now])
    farm()
    ready()
    page.evaluate("() => LRFApp.setFarmInfo({ farm: 'Cedar Hill Farm', year: 2028 })")
    page.evaluate("() => LRFApp.setFarmDates({ ...LRFApp.farmDates().dates, frostFirst: '10-30' })")
    ready()
    boxes = page.evaluate("() => [document.querySelector('[data-hook=\"setup-farm\"]').value, document.querySelectorAll('.np-setup-day b')[1].textContent]")
    page.click(hook("setup-yes"))
    page.wait_for_selector("#gmKeep")
    got = page.evaluate(said)
    check("what another device changes while the page stands open is shown on it, and a yes keeps it", boxes == ["Cedar Hill Farm", "Oct 30"] and got == ["Cedar Hill Farm", 2028, "04-21", "10-30", "Dover, DE"], [boxes, got])
    farm()
    ready()
    page.fill(hook("setup-farm"), "Alder Farm")
    page.evaluate("() => { LRFApp.setFarmInfo({ farm: 'Birch Farm', year: 2027 }); LRFApp.setPlace({ lat: 43.1979, lon: -70.8737, name: 'Dover, NH' }); }")
    page.wait_for_timeout(1200)
    ready()
    page.click(hook("setup-yes"))
    page.wait_for_selector("#gmKeep")
    got = page.evaluate(said)
    check("and what the grower has typed here meanwhile stays, beside the other's year and place", got[:2] == ["Alder Farm", 2027] and got[4] == "Dover, NH", got)
    ctx.close()


def turned(browser):
    """The garden's page when the window goes from a computer's width to a phone's and back, and the ways to leave it."""
    ctx, page = new_browser(browser, 1280)
    opened(page)
    dover(page, "DE", "Dover")
    page.fill(hook("setup-farm"), "Two Dovers Farm")
    page.click(hook("setup-yes"))
    beds_to(page, {"gmBeds": 7, "gmWidth": 48})
    page.set_viewport_size({"width": 390, "height": 844})
    page.wait_for_timeout(600)
    got = page.evaluate("() => ({ step: document.body.dataset.setup, asks: !!document.querySelector('dialog[open]'), page: !!document.querySelector('#gardenMaker'), beds: document.getElementById('gmBeds')?.value })")
    check("a window made as narrow as a phone shows the phone's page, the garden in hand as it was", got == {"step": "garden", "asks": False, "page": True, "beds": "7"}, got)
    page.set_viewport_size({"width": 1280, "height": 800})
    page.wait_for_timeout(600)
    got = page.evaluate("() => ({ step: document.body.dataset.setup, asks: !!document.querySelector('dialog[open]'), page: !!document.querySelector('#gardenMaker'), edit: LRFMapEdit.on(), beds: document.getElementById('gmBeds')?.value })")
    check("and made wide again, the computer's", got == {"step": "garden", "asks": False, "page": False, "edit": True, "beds": "7"}, got)
    # Escape is Back: what is half made is asked about, and nothing of the page is left without its garden
    page.keyboard.press("Escape")
    if page.locator('[data-hook="leave-stay"]').count():
        page.click('[data-hook="leave-stay"]')
    page.wait_for_timeout(300)
    page.fill("#gmSay", "nine beds")
    page.press("#gmSay", "Enter")
    page.wait_for_timeout(300)
    got = page.evaluate("() => document.getElementById('gmBeds')?.value")
    check("Escape asks about a garden half made, and Scout's line still sets the one that is kept", got == "9", got)
    # kept on the way to the farm's page: on to it
    page.click('.np-setup-bar li button:has-text("Farm")')
    page.click('[data-hook="leave-save"]')
    page.wait_for_timeout(700)
    plan = page.evaluate(PLAN)
    check("Farm, then Keep: the garden is in the plan and the farm's page is there", plan["step"] == "is" and plan["beds"] == 9, plan)
    page.wait_for_function("""() => document.querySelector('[data-hook="setup-station"]')?.textContent.startsWith('Dover')""")
    page.click('button[aria-label="A day later: Last spring frost"]')
    page.click('.np-setup-bar li button:has-text("Crops")')
    page.wait_for_function("() => document.body.dataset.setup === 'crops'")
    now = page.evaluate(PLAN)
    check("Crops in the bar keeps a day changed on the farm's page", [plan["last"], now["last"]] == ["04-12", "04-13"], [plan, now])
    ctx.close()


def not_asked(browser):
    """Where a plan is, or may be, elsewhere."""
    ctx, page = new_browser(browser, 1280)
    opened(page)
    page.click(hook("setup-had"))
    seen = page.evaluate("() => ({ setup: !!document.querySelector('#farmSetup'), strip: !document.getElementById('firstRun').hidden, load: document.getElementById('firstLoad').checkVisibility({ visibilityProperty: true }) })")
    check("I have a plan already leads to the ways to bring it in", seen == {"setup": False, "strip": True, "load": True}, seen)
    page.reload()
    page.wait_for_function("window.LRFApp?.state.ready")
    page.wait_for_timeout(400)
    check("and that browser is not asked again by itself", page.locator("#farmSetup").count() == 0)
    page.click("#firstStart")
    check("Start a new plan still opens it", page.locator("#farmSetup").count() == 1)
    ctx.close()
    ctx, page = new_browser(browser, 1280, "localStorage.setItem('lrf-next:sync', JSON.stringify({ url: 'http://127.0.0.1:9/', token: 'a made-up token', label: 'A device' }));")
    opened(page)
    page.wait_for_timeout(900)
    check("a device whose plan is in the cloud is not asked to start another", page.locator("#farmSetup").count() == 0)
    ctx.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    for part, args in [(walk, (w,)) for w in WIDTHS] + [(left, (w,)) for w in WIDTHS if w in (1707, 390)] + [(minds, (w,)) for w in WIDTHS if w in (1707, 390)] + [(waits, ()), (changed, ()), (turned, ()), (not_asked, ())]:
        try:
            part(browser, *args)
        except Exception as e:
            failed.append(f"{part.__name__} {args}: {str(e)[:500]} at line {[f.lineno for f in traceback.extract_tb(e.__traceback__) if f.filename == __file__][-1]}")
            for ctx in browser.contexts:
                for page in ctx.pages:
                    page.screenshot(path=str(shots / f"stopped-{part.__name__}{args[0] if args else ''}.png"))
                ctx.close()
    check("no script error", not errors, errors)
    browser.close()
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": failed}))
sys.exit(1 if failed else 0)
