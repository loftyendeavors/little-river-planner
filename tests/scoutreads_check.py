"""Scout's look-ups about a house, the weather, harvests and a zone's week (js/scoutreads.js), on the made-up farm with a stand-in for the
greenhouse service (tests/scout/service.py), on Sunday, June 27, 2027 at noon. Each figure is held to the one its own page shows, each
record to the list the sync service keeps (worker/lrf-plan-sync.js, SCOUT), and what is not known has to say so. Then what goes with a question
that goes on from the last one.
usage: python3 -I scoutreads_check.py <app folder>      ALL=1 prints what is sent for one question of each kind"""
import datetime
import functools
import http.server
import json
import os
import pathlib
import re
import sys
import threading
from playwright.sync_api import sync_playwright

here = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(here / "scout"))
import service  # noqa: E402


class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=sys.argv[1]))
threading.Thread(target=server.serve_forever, daemon=True).start()
# the service's own list of what a record may hold, run as it stands
SCOUT = re.search(r"const SCOUT = \(\(\) => \{.*?\n\}\)\(\);", (here.parent / "worker" / "lrf-plan-sync.js").read_text(encoding="utf-8"), re.S).group(0)
passed, failed = 0, []


def check(name, ok, seen=None):
    global passed
    if ok:
        passed += 1
    else:
        failed.append(name)
        print("   ", name, "::", json.dumps(seen, ensure_ascii=False, default=str)[:700], file=sys.stderr)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    errors = []

    def farm(hour=12):
        page = browser.new_page(viewport={"width": 1440, "height": 900}, timezone_id="America/New_York")
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.clock.set_fixed_time(datetime.datetime(2027, 6, 27, hour + 4, tzinfo=datetime.timezone.utc))
        service.stand_in(page)
        page.goto(f"http://127.0.0.1:{server.server_port}/index.html")
        page.wait_for_function("window.LRFApp?.state.ready")
        service.set_up(page)
        page.add_script_tag(content=SCOUT + "\nwindow.scoutList = SCOUT;")
        return page

    page = farm()
    page.evaluate("LRFApp.setView('map')")   # no page that shows the houses is open
    reads = []

    def read(kind, name="", day="", on=None):
        got = (on or page).evaluate("look => LRFScoutReads.read(look)", {"kind": kind, "name": name, "day": day})
        reads.append(got)
        return got

    def text(selector):
        return " ".join(page.locator(selector).first.inner_text().split())

    before = page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)")
    house = page.evaluate("""async () => {
      const own = window.fetch;
      const pages = ['crops', 'map', 'crops', 'map'];
      window.fetch = async (...ask) => { const next = pages.shift(), got = await own(...ask); if (next) LRFApp.setView(next); return got; };   // the page is changed again and again while it is read
      try { return await LRFScoutReads.read({ kind: 'house', name: 'House A' }); } finally { window.fetch = own; } }""")
    reads.append(house)
    weather = read("weather")
    asked = len(service.STATE["calls"])
    tuesday, week, zone = read("harvest", day="2027-06-22"), read("harvest", "tomatoes"), read("zone", "House A")
    check("a second question within five minutes asks the greenhouse service for nothing", service.STATE["calls"][asked:] == [], service.STATE["calls"][asked:])
    whole = "night" in house and "days" in weather and "days" in zone
    check("the houses and the forecast are read with no page open that shows them", whole, [house, weather, zone])
    if not whole:   # nothing below has a figure to hold
        print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed}, ensure_ascii=False))
        sys.exit()
    if os.environ.get("ALL"):
        for ask, got in [("How cold did House A get last night?", house), ("Is it going to rain tomorrow?", weather), ("What did I pick last Tuesday?", tuesday), ("How much water does House A get this week?", zone),
                         ("Why not just warm House A up?", read("steering", "House A")), ("What if the peppers in House B were lean?", read("steering", "House B if peppers lean"))]:
            print(ask + "\n" + json.dumps(got, ensure_ascii=False) + "\n")

    # ── each figure is the one on its page ──
    night, now = house["night"], house["now"]
    drawn = "All read at" in page.evaluate("() => { LRFApp.setView('climate'); return document.querySelector('#climateView').innerText; }")
    check("Climate is drawn at once when it is opened after a question", drawn)
    if not drawn:
        page.evaluate("() => { LRFApp.setView('map'); LRFApp.setView('climate'); }")
    page.wait_for_function("/All read at/.test(document.querySelector('#climateView').innerText)")
    seen = text("#climateView")
    days = weather["days"]
    page.get_by_role("button", name="Full forecast").click()
    page.wait_for_function("/\\d°\\s+outside/.test(document.querySelector('dialog[open]')?.innerText)")   # its charts are drawn a frame after it opens
    sheet = text("dialog[open]")
    page.keyboard.press("Escape")
    check("today's high, and tomorrow's high and low, are the forecast's on Climate", f"{days[0]['highF']}° high today {weather['tonightLowF']}° tonight" in seen and f"{days[1]['highF']}° {days[1]['lowF']}° outside" in sheet, [days[:2], seen[-400:], sheet])
    check("the chance of rain is the forecast's own, on its day alone", days[1]["rainChancePct"] == service.FACTS["rain"] and f"Monday, {days[1]['rainChancePct']}% chance" in sheet and max(d["rainChancePct"] for d in days if d != days[1]) < 50, days)
    check("tonight's low and the air outside are Climate's", f"Tonight {weather['tonightLowF']}° outside" in seen and f"{weather['outsideNowF']}° outside at 11 am" in seen, [weather, seen[-400:]])
    check("a day is sent whole or not at all, with its weekday", [d["day"] for d in days] == ["Sunday, Jun 27, 2027", "Monday, Jun 28, 2027", "Tuesday, Jun 29, 2027", "Wednesday, Jun 30, 2027", "Thursday, Jul 1, 2027", "Friday, Jul 2, 2027", "Saturday, Jul 3, 2027"], days)
    page.evaluate("LRFClimateView.openAt('a')")
    page.wait_for_function("/Low last night/.test(document.querySelector('#climateView').innerText)")
    seen = text("#climateView")
    check("last night's low is the house's own page's", f"Low last night {night['lowF']}°F, with {night['lowestOutsideF']}°F outside. The main heat ran {night['mainHeatRan']}." in seen and night["lowF"] == service.FACTS["lowA"], [night, seen[:900]])
    check("the hour is the one it was coldest in, and the night is named by both its days", night["lowAt"] == "5 AM" and night["from"].startswith("Saturday, Jun 26") and night["to"].startswith("Sunday, Jun 27"), night)
    check("the house now is its page's, with the time it was read", f"{now['temperatureF']}° inside now {now['humidityPct']}% humidity" in seen and now["readAt"] == "Jun 27, 2027, 11:55 AM" and "read at 11:55 am" in seen, [now, seen[:300]])
    check("the day's high and low are its page's, and are said to be only so far", f"High today {house['highF']}° Low today {house['lowF']}°" in seen and "soFar" in house, [house, seen[:1500]])
    page.evaluate("LRFApp.setView('water')")
    page.locator('[data-hook="ww-row"][data-garden="g-house-a"]').click()
    seen, yes = text('.np-ww-panel[data-zone="za"]'), text("#waterView")
    levels, minutes = " ".join(f"{d['usableWaterPct']}%" for d in zone["days"]), " ".join(f"{d['day'][:3]} {d['minutes']} min" for d in zone["days"])
    check("a zone's minutes, last week's, its days and its yes are Water's", f"{zone['minutesADay']} min a day, was {zone['lastWeekMinutesADay']}" in seen and zone["minutesADay"] == service.FACTS["minutesA"] and f"{levels} {minutes}" in seen and "Approved Monday" in yes and zone["approval"] == "approved", [zone, seen])
    check("its beds and what grows there are the plan's", zone["beds"] == ["House A bed 2"] and zone["crops"] == ["Tomatoes"], zone)
    entries = page.evaluate("LRFApp.harvestEntries().map(x => [x.date, x.name, x.marketable, x.unit])")
    total = lambda day: sum(x[2] for x in entries if x[0] == day)
    check("a day's picks add up to what was recorded, culls left out", tuesday["thatDayPounds"] == total("2027-06-22") == service.FACTS["tuesday"] and len(tuesday["thatDay"]) == 2, [tuesday, entries])
    page.evaluate("LRFApp.setView('sow')")
    page.wait_for_selector(".np-picking")
    card = " ".join(page.locator(".np-picking").first.inner_text().split())
    picked = week.get("week", [{}])[0]
    check("a crop's week is Today's Picking card's, Monday to Sunday", picked.get("amount") == service.FACTS["week"]["tomato"] and f"Tomatoes {round(picked['amount'])} of" in card and week["weekFrom"] == "Monday, Jun 21, 2027", [week, card])
    check("only the day asked is under that day", week["kindsPickedThatDay"] == 0 and "thatDay" not in week and week["lastPicked"] == "Thursday, Jun 24, 2027", week)

    # ── a house's week, as the farm model has it ──
    a, b, tunnel = read("steering", "House A"), read("steering", "production house b"), read("steering", "Caterpillar Tunnel")
    page.evaluate("() => { LRFApp.setView('climate'); LRFClimateView.openAt('a'); }")
    page.wait_for_function("/Low last night/.test(document.querySelector('#climateView').innerText)")
    air = text("#climateView")
    check("the week's move is the one the house's own page gives, with its reason", a.get("decision") == "move" and all(a[k] in air for k in ("move", "how", "plants")) and a.get("why"), [a, air[:900]])
    engine = page.evaluate("() => LRFFarmWeek.farmWeek(LRFApp.state.engine, '2027-06-27', LRFFarmWeek.weekOpts(LRFApp.state.engine, '2027-06-27')).weeks['g-house-a'].move.ways.filter(w => w.ruledOut).map(w => ({ way: w.label, reason: w.ruledOut }))")
    check("what was ruled out is the model's, warmer days in a hot house among them", a.get("ruledOut") == engine and any(w["way"] == "Warmer days" and re.search(r"\d+°", w["reason"]) for w in engine), [a, engine])
    check("one sign is a wait, with what would change it, and holds no move", b.get("decision") == "wait" and b.get("changesWith") and "move" not in b, b)
    check("a house nobody walked asks for a walk", tunnel.get("decision", "").startswith("no walk") and "a walk this week" in tunnel.get("missing", []) and not {"move", "walkedOn", "plants"} & set(tunnel), tunnel)
    check("the hours with no reading are named, and a house read whole has none", b.get("hoursNotRead") == ["Thu, Jun 24, 6 PM to Fri, Jun 25, 5 AM"] and b.get("hoursNotReadInAll") == 11 and "hoursNotRead" not in a, [a, b])
    lean, none, hot = read("steering", "House B if peppers lean"), read("steering", "Caterpillar Tunnel if cucumbers lush"), read("steering", "House A if it was hotter")
    check("a what-if says it is one, and a look nobody saw is not called a walk", "Lean" in lean.get("whatIf", "") and "Lean" in lean.get("plants", "") and lean.get("walkedOn") and "no walk" in none.get("whatIf", "") and "walkedOn" not in none, [lean, none])
    check("nothing but a crop's look can be tried, on a crop that is there, this week", all("gap" in x and "move" not in x for x in (hot, read("steering", "House A if peppers lush"), read("steering", "House A", "2027-07-20"))), reads[-3:])

    # ── what is not known says so ──
    past = read("house", "greenhouse b", "2027-06-05")
    check("a day before the seven held is asked for, by another name for the house", past.get("place") == "House B" and past.get("lowF") and "now" not in past, past)
    for name, got in {
        "a house nothing reads": read("house", "Shade House"), "a day with no reading": read("house", "House A", "2027-05-02"), "a house tomorrow": read("house", "House A", "2027-06-28"),
        "a day past the forecast": read("weather", day="2027-08-01"), "weather that has been": read("weather", day="2027-06-20"), "a crop never picked": read("harvest", "kale"),
        "a week with no pick": read("harvest", "tomatoes", "2027-06-09"), "another week's water": read("zone", "House A", "2027-06-13"), "a zone that is not there": read("zone", "South Field"),
    }.items():
        check(name + " is a gap, with no figure", bool(got.get("gap")) and not any(isinstance(v, (int, float)) and v for v in got.values()), got)
    two = read("zone", "North Field")
    check("a name two zones go by is asked back, with both", two.get("near") == ["North Field east", "North Field west"], two)
    check("a misheard house is offered back", "House A" in read("house", "House Eh").get("near", []))
    held = read("zone", "North Field west")
    check("a zone on hold says so", "on hold" in held["approval"] and held["minutesADay"] == 30, held)
    check("looking changed nothing in the plan", page.evaluate("JSON.stringify(LRFApp.state.plan, (k, v) => k === 'waterFeed' ? LRFForecastLog.without(v) || undefined : v)") == before)

    # ── an old reading, a week that waits, and what is off ──
    service.STATE["age"] = 200
    old = farm()
    old.evaluate("LRFApp.setView('sow')")   # Today is open, and is having its own card's few readings read
    got = read("house", "House A", on=old)
    check("an old reading says so, and from when", got["now"].get("needsALook") == "No signal" and got["now"]["readAt"] == "Jun 27, 2027, 8:40 AM" and got["night"]["lowF"] == night["lowF"], got)
    old.evaluate("() => { LRFFarmWeek.weekOpts = () => ({ forecast: null, clocks: { controllers: [{ name: 'Farm' }] } }); LRFApp.saveWaterFeed({ ...LRFApp.state.plan.lrfNext.waterFeed }, ''); }")
    late = read("steering", "House A", on=old)
    check("a house's week says its readings are old", "has not been read since" in " ".join(late.get("mind", [])), late)
    blind = read("zone", "House A", on=old)
    check("with no forecast an approved zone has its minutes, and its soil can't be told", blind.get("approval") == "approved" and blind["minutesADay"] == service.FACTS["minutesA"] and "Can’t tell" in blind.get("soilNow", "") and "usableWaterNowPct" not in blind and not any("usableWaterPct" in d or "rainInches" in d for d in blind["days"]), blind)
    old.evaluate("""() => { const A = LRFApp, days = Array.from({ length: 7 }, (_, i) => ({ date: '2027-06-' + (21 + i), et0In: 0.2, rainIn: 0, light: 'mixed' }));
      LRFFarmWeek.weekOpts = () => ({ forecast: { sun: 0.6, days }, clocks: { controllers: [{ name: 'Farm' }] } });
      A.saveWaterFeed(LRFAdviceLog.undoApproval(A.state.plan.lrfNext.waterFeed, '2027-06-27', { at: '2027-06-27T15:00:00.000Z' }), 'Taken back'); }""")
    check("a week nobody approved is waiting", read("zone", "House A", on=old).get("approval") == "waiting for the grower’s approval", reads[-1])
    service.STATE["weather"] = False
    old.evaluate("LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'another', v: 1 })")
    check("no forecast is a gap", bool(read("weather", on=old).get("gap")), reads[-1])
    service.STATE["configured"] = False
    old.evaluate("LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'a third', v: 1 })")
    check("a farm with no greenhouse service has a gap", "not joined" in read("house", "House A", on=old).get("gap", ""), reads[-1])
    old.evaluate("['climate', 'water'].forEach(f => LRFApp.setFeature(f, false))")
    check("a page that is off is a gap", all("is off" in read(kind, "House A", on=old).get("gap", "") for kind in ("house", "weather", "zone", "steering")), reads[-4:])

    # ── with Climate open, and hours later ──
    service.STATE.update(age=5, weather=True, configured=True, changes=True, hour=8)
    later = farm(8)
    later.evaluate("LRFApp.setView('climate')")
    later.wait_for_function("/All read at/.test(document.querySelector('#climateView').innerText)")
    later.evaluate("LRFClimateView.openAt('a')")
    day = later.locator('[data-stage="day"]').first
    day.locator("button:not([disabled])").last.wait_for()
    early = read("house", "House A", on=later)
    day.locator("button").last.click()
    said = " ".join(day.inner_text().split())
    check("a set point still moves on an open Climate page after a question", "63°" in said and "was 62°" in said, said)
    later.evaluate("LRFApp.setView('water')")
    read("zone", "House A", on=later)
    later.evaluate("LRFApp.setView('climate')")
    later.wait_for_timeout(200)
    day.locator("button").last.click()
    said = " ".join(day.inner_text().split())
    check("and when Climate is opened again after one asked on Water", "64°" in said, said)
    service.STATE["hour"] = 12
    later.clock.set_fixed_time(datetime.datetime(2027, 6, 27, 16, tzinfo=datetime.timezone.utc))
    got = later.evaluate("() => { LRFApp.setView('sow'); return LRFScoutReads.read({ kind: 'house', name: 'House A' }); }")   # as Today starts its own few readings
    reads.append(got)
    check("a day read hours ago is read again, also while Today reads its own", early.get("highAt") == "7 AM" and got.get("highAt") == "11 AM" and got.get("now", {}).get("readAt", "").endswith("11:55 AM"), [early, got])
    kinds = later.evaluate("""() => {
      const A = LRFApp, eng = A.state.engine, p = eng.plan.plantings.find(p => eng.calc(p).c?.name === 'Tomato (Bush)'), sold = A.harvestProducts(p)[0];
      return A.recordHarvests([{ id: 'bush', plantingId: p.id, thing: sold.thing, unit: sold.unit, date: '2027-06-23', marketable: 4, culls: 0 }]); }""")
    both = read("harvest", "tomatoes", on=later)
    check("a total of two crops is named by both", kinds and "Bush tomatoes" in both["of"] and "Tomatoes" in both["of"] and both.get("weekPounds") == service.FACTS["week"]["tomato"] + 4, [kinds, both])
    later.evaluate("""() => { const A = LRFApp, zones = structuredClone(A.state.plan.lrfNext.waterFeed.zones); zones.zm.controller = ''; zones.zm.station = null;
      A.saveWaterFeed({ ...A.state.plan.lrfNext.waterFeed, zones }, 'Run by hand'); }""")
    hand = read("zone", "North Field west", on=later)
    check("a zone on hold that is run by hand says both, and waits for no approval", "on hold" in hand.get("approval", "") and "by hand" in hand.get("clock", ""), hand)

    later.evaluate("() => { const A = LRFApp; A.saveWaterFeed(LRFWalkLog.problem(A.state.plan.lrfNext.waterFeed, 'g-house-a', '2027-06-25', { code: 'bullish', at: '2027-06-25T14:00:00.000Z' }), 'A walk for a check'); }")
    other = read("steering", "House A if tomatoes balanced", on=later)
    check("a look the walk speaks against is a gap, not an answer", "another way" in other.get("gap", "") and "decision" not in other, other)
    bed = later.evaluate("LRFCore.units(LRFApp.state.engine, 'g-house-a', '2027-06-27').climate.occupants.find(o => LRFCore.moveCropOf(LRFApp.state.engine, o) === 'tomato' && o.bedId === 'house-a-2').bedId")
    later.evaluate("bedId => { const A = LRFApp; A.saveWaterFeed(LRFWalkLog.turgor(A.state.plan.lrfNext.waterFeed, 'g-house-a', '2027-06-27', { crop: 'tomato', answer: 'limp', meter: { zoneId: 'za', bedId, band: 'Too dry' }, at: '2027-06-27T15:30:00.000Z' }), 'A midday look'); }", bed)
    limp = read("steering", "House A", on=later)
    check("limp plants on dry soil bring the call to water now beside the week's move", limp.get("midday") == "Water today", limp)

    # ── the next morning, with one request that fails, and with the window hidden ──
    later.clock.set_fixed_time(datetime.datetime(2027, 6, 28, 12, tzinfo=datetime.timezone.utc))
    later.evaluate("() => { const own = window.fetch; window.fetch = (...ask) => (/hours.*2027-06-27/.test(String(ask[0]?.url || ask[0])) ? Promise.reject(new TypeError('no answer')) : own(...ask)); }")
    half = read("house", "House A", "2027-06-27", on=later)
    check("a day last read at its noon is not given as the whole day's", "gap" in half and "highF" not in half, half)
    part = read("steering", "House A", on=later)
    check("a day that could not be fetched is said to be, and not called a day with no readings", "Sunday, Jun 27, 2027 could not all be fetched" in " ".join(part.get("mind", [])) and not any("Jun 27" in x for x in part.get("hoursNotRead", [])), part)
    now = read("house", "House A", on=later)
    later.clock.set_fixed_time(datetime.datetime(2027, 6, 28, 14, tzinfo=datetime.timezone.utc))
    later.evaluate("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); }")
    hidden = read("house", "House A", on=later)
    check("readings two hours old are not given as now's while the window is hidden", "now" in now and "gap" in hidden and "now" not in hidden, [now, hidden])
    later.evaluate("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); }")
    later.evaluate("() => { const own = window.fetch; window.fetch = (...ask) => (/houses/.test(String(ask[0]?.url || ask[0])) ? Promise.reject(new TypeError('no signal')) : own(...ask)); }")
    later.clock.set_fixed_time(datetime.datetime(2027, 6, 28, 21, tzinfo=datetime.timezone.utc))
    away = read("steering", "House A", on=later)
    check("with no signal, the hours since the last fetch are not called hours with no readings", "Monday, Jun 28, 2027" in " ".join(away.get("mind", [])) and not any(re.search("to Mon, Jun 28, (?:[89]|1[0-2]|[1-4] PM)", x) for x in away.get("hoursNotRead", [])), away)

    # ── a question that goes on from the last one ──
    talk = farm()
    talk.evaluate("""() => {
      Object.assign(window, { sent: [], refuse: false });
      LRFApp.sync = () => ({ riverEnabled: () => true });
      LRFApp.linkService = () => ({ base: 'https://lrf-plan-sync.test-account.workers.dev', key: 'made-up' });
      const own = window.fetch;
      window.fetch = (url, opts) => {
        if (!String(url).endsWith('/river')) return own(String(url).replace('https://lrf-plan-sync.test-account.workers.dev', location.origin + '/sync'), opts);
        const body = JSON.parse(opts.body);
        sent.push(body);
        if (refuse && (body.before || body.open || body.steering)) return Promise.resolve(Response.json({ error: 'no' }, { status: 400 }));
        return Promise.resolve(Response.json({ topic: window.answerAs || 'map', answer: 'Answer ' + sent.length + '.', model: 'claude-sonnet-5.6' }));
      };
      LRFApp.setView('map');
      LRFApp.state.plan.customers = [...(LRFApp.state.plan.customers || []), { id: 'c-test', name: 'Hartwood Bistro' }];
    }""")

    def ask(q, fresh=False):
        """What was sent for this question, each request without its day and its records."""
        if fresh and talk.is_visible("#pinput"):
            talk.locator("#pinput").press("Escape")
        if not talk.is_visible("#pinput"):
            talk.keyboard.press("Alt+k")
        n = talk.evaluate("sent.length")
        talk.fill("#pinput", q)
        talk.press("#pinput", "Enter")
        talk.wait_for_function("!/is looking|Checking|Reading the houses/.test(document.querySelector('#pbody').textContent)")
        return [{k: v for k, v in b.items() if k not in ("today", "reads", "steering")} for b in talk.evaluate("n => sent.slice(n)", n)]

    first, why = "When can I plant tomatoes in House A?", "Why not earlier?"
    got = [ask(first, fresh=True), ask(why), ask("And bed 5?"), ask("What about tomorrow?")]
    check("a question goes with the two asked before it, and never with an answer", got == [[{"text": first}], [{"text": why, "before": [first]}], [{"text": "And bed 5?", "before": [first, why]}],
          [{"text": "What about tomorrow?", "before": [why, "And bed 5?"]}]], got)
    check("Scout closed and opened again starts afresh", ask(why, fresh=True) == [{"text": why}], talk.evaluate("sent.at(-1)"))
    ask("What needs me?", fresh=True)
    got = [ask("And tomorrow?"), ask("Task note sow cabbage: ring Pedro first"), ask("Remember that"), ask(why)]
    check("what was told to Scout is not sent as a question", got[1] == [] and "Pedro" not in json.dumps(got) and got[3][0].get("before"), got)
    for q in ("How many heads did Hartwood get?", "Is $4 fair for a head of lettuce?", "What did the chef ask for?"):
        ask(first, fresh=True)
        alone = ask(q)
        got = ask(why)
        check("neither it nor anything of it leaves: " + q, alone == [] and got == [{"text": why, "before": [first]}], [alone, got])
    # one asked and answered before the name was a customer's
    ask("Does Marlowe grow well here?", fresh=True)
    talk.evaluate("LRFApp.state.plan.customers.push({ id: 'c-test2', name: 'Marlowe' })")
    check("an earlier question that names a customer by now is left out", ask(why) == [{"text": why}], talk.evaluate("sent.at(-1)"))
    # on a bed
    talk.locator("#pinput").press("Escape")
    bed = talk.evaluate("""() => { const e = LRFApp.state.engine, b = e.plan.beds.find(b => e.gardenOf(b)?.name === 'House A' && String(b.bed) === '2'),
      p = e.cropsAt(b.id, LRFEngine.s2d('2027-06-27'))[0].planting; LRFApp.select({ type: 'planting', id: p.id }); return e.variety(p.varietyId).name; }""")
    got = ask("Should I worry about the leaves?")
    check("the open bed goes by its name alone, as the service takes it", got == [{"text": "Should I worry about the leaves?", "open": "House A bed 2, " + bed}], got)
    talk.evaluate("refuse = true")
    got = ask(why)
    check("a service that does not take them is asked again with the question alone", len(got) == 2 and got[0].get("open") and got[0].get("before") and got[1] == {"text": why} and "Answer" in talk.locator("#pbody").inner_text(), got)
    talk.evaluate("refuse = false")
    got = [ask("And bed 1?"), ask("What about bed 3 in House B?")]
    check("after an answer from the AI, another bed goes on with that question", [g and g[0].get("before", [])[-1:] for g in got] == [[why], ["And bed 1?"]], got)
    on = lambda: talk.locator("#psubjName").inner_text()
    seen = [on()]
    ask("When is it ready?")
    check("and Scout is on that bed for what is asked next", seen[0].startswith("House B · 3") and on() == seen[0] and [(g or [{}])[0].get("open", "")[:13] for g in got] == ["House A bed 1", "House B bed 3"], [seen, got])
    ask("How humid was it in House A last night?")
    ask("And bed 2?")
    check("a bed's number is counted in the garden last asked about, not the open bed's", on().startswith("House A · 2"), on())
    steps = []
    ask("Do the leaves in House A bed 1 look right?", fresh=True)
    for q in ("And the next bed?", "And the next bed?", "And bed 1?", "And the next bed?"):
        ask(q)
        steps.append(on()[:11])
    check("the next bed is the one after the last bed asked about", steps == ["House A · 2", "House A · 3", "House A · 1", "House A · 2"], steps)
    ask("When is House A bed 1 ready?", fresh=True)
    ask("And bed 2?")   # both from the plan
    ask(why)
    ask("And the next bed?")
    check("also when that was answered from the plan", on().startswith("House A · 3"), on())
    # the map slides to the day a bed's crop stands on, while the question is on its way
    bare = talk.evaluate("""() => { const e = LRFApp.state.engine, on = LRFEngine.s2d('2027-06-27');
      LRFApp.setView('map'); LRFApp.setDate(on);
      const b = e.plan.beds.find(b => b.active !== false && /^\\d+$/.test(b.bed) && !e.cropsAt(b.id, on).length && e.plantingsIn(b.id).some(p => e.calc(p)?.field > on));
      return { garden: e.gardenOf(b).name, bed: b.bed }; }""")
    ask(f"Does {bare['garden']} drain well?", fresh=True)
    got = ask(f"And bed {bare['bed']}?")
    check("a bed that is bare on the map's day is asked about all the same", len(got) == 1 and talk.evaluate("LRFEngine.d2s(LRFApp.state.date)") != "2027-06-27" and "Answer" in talk.locator("#pbody").inner_text(), [bare, got, talk.locator("#pbody").inner_text()])
    talk.evaluate("LRFApp.setDate(LRFEngine.s2d('2027-06-27'))")
    talk.evaluate("window.answerAs = 'recordHarvest'")
    ask("We brought in 8 lb tomatoes from House A bed 2", fresh=True)
    talk.evaluate("window.answerAs = 'map'")
    talk.locator("#pbody button", has_text="Review harvest").click()
    talk.wait_for_function("document.querySelector('#pbody .river-confirm')")
    got = ask(why)
    check("a pick the AI helped to read is not sent on as a question", len(got) == 1 and "before" not in got[0], got)
    # a button in an older answer writes over the turn below it
    ask("What's due tomorrow?", fresh=True)
    ask("Task note sow cabbage: ring Pedro first")
    talk.locator("#phist button.sc-was").first.click()
    talk.locator("#phist button.btn", has_text="Read my tasks").click()
    talk.wait_for_function("/Next jobs|Open Tasks/.test(document.querySelector('#pbody').textContent)")
    got = ask(why)
    check("what was told stays here when an older answer's button takes its place", len(got) == 1 and got[0].get("before") == ["What's due tomorrow?"], got)
    talk.evaluate("""() => { const e = LRFApp.state.engine, b = e.plan.beds.find(b => e.gardenOf(b)?.name === 'House A' && String(b.bed) === '2');
      LRFApp.select(null); LRFApp.select({ type: 'planting', id: e.cropsAt(b.id, LRFEngine.s2d('2027-06-27'))[0].planting.id }); }""")
    ask("When is it ready?")
    got = ask("And bed 1?")
    check("after an answer from the plan, another bed is still answered from the plan", got == [], got)
    talk.evaluate("LRFApp.setView('map')")
    got, said = ask("Crop steering House A", fresh=True), " ".join(talk.locator("#pbody").inner_text().split())
    check("the bar gives the same week with no AI: the move, why, and what was ruled out", got == [] and all(x in said for x in (a.get("move", "?"), a.get("why", "?"), a.get("ruledOut", [{}])[0].get("reason") or "?")), [got, said])
    ask("Crop steering House B", fresh=True)
    said = " ".join(talk.locator("#pbody").inner_text().split())
    check("and the hours with no reading", b.get("hoursNotRead", ["?"])[0] in said, said)
    check("each question says the page can look up a house's week", talk.evaluate("sent.filter(b => !b.steering).length") == 1, talk.evaluate("sent.filter(b => !b.steering)"))
    check("the service takes what goes with every question", not (bad := talk.evaluate("sent.filter(b => ['before', 'open'].some(k => k in b && !scoutList.goesOn[k](b[k])))")), bad)

    # ── what may leave the planner ──
    check("the service takes every record as the planner makes it", not (bad := page.evaluate("rs => rs.filter(r => !scoutList.reads([r]))", reads)), bad)
    check("no record holds a price, a customer, an order, whom a pick is for, or a grower's note", not (found := re.findall(r"price|\$|customer|buyer|chef|order|commercial|personal|culls|note", json.dumps(reads), re.I)), found)
    check("no page error", not errors, errors)
    browser.close()
server.shutdown()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed}, ensure_ascii=False))
