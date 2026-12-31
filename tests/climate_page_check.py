"""The Climate page (#505, #696, js/climateview.js) on the made-up farm and made-up readings, in a real browser.
usage: python3 -I climate_page_check.py <app-or-site-dir> <shots-dir> [backup.zip]

A stand-in for the sync service answers /houses/…, so the page asks as it does in use. Held here: with Climate off there is no tab, no
line on a phone and not one call; with it on, each house, its temperature and its set point are what was read; a house can be opened and
closed, on a computer and on a phone; signed out, not reached, not joined, one house missing and an old reading each say so in words; the
page asks again after five minutes and not at all while another view is shown or the window is hidden; every read call is a GET, and none
changes the plan; and where the service says it takes changes:
  - the owner's own hand changes send in one press (propose then approve) and show the service's own words + "was … until …, Put back";
  - Autopilot suggestions still take two presses (Review change -> pause -> Send);
  - manual controls live on each house's own page while the main page keeps the picture, headline, and Autopilot;
  - no temporary set point and no non-sendable control is offered;
  - readings older than 30 minutes (or HeadGrower not answering) send nothing and say "<House> offline since <time>";
  - unconfirmed ("may or may not have reached HeadGrower") sends block the house with two-press recovery;
  - Glass GH shows its actual programme with "Fail-safe holds 50 °F", stops its dial at 50 °F plus the largest AUTO offset, allows non-heat
    edits at 40 °F, and refuses any heat edit leaving heat start below 50 °F (49 °F refused, 50 °F allowed);
  - the 24-setting hourly limit is visible before a send that would pass it.
"""
import csv, functools, http.server, json, math, re, sys, threading
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed, bar

target, shots = Path(sys.argv[1]), Path(sys.argv[2])
backup = sys.argv[3] if len(sys.argv) > 3 else None
shots.mkdir(parents=True, exist_ok=True)
FARM_TZ = ZoneInfo("America/New_York")
NOW = datetime.fromisoformat("2027-01-12T09:30:00-05:00")
passed, failed, errors = [], [], []
service = {
    "mode": "",
    "slow": "",   # paths that begin so are held back, in "waiting"
    "waiting": [],
    "calls": [],
    "sent": [],
    "age": 5,
    "leave": None,
    "changes": False,
    "hold": False,
    "run": False,
    "open": False,
    "hold_at": "",
    "held": [],
    "modes": {},
    "set": False,
    "prog1": {},
    "prog": {},
    "prog_by_house": {},
    "crop": {},
    "hourly": None,
    "no_hours": False,   # the service gives no hours at all
    "damp": False,   # every hour of every day since spring at 64 degrees and 97% humidity; "late": only from 2 this morning
    "damp_from": None,   # the evening the damp nights begin, "2027-08-17"; before it every hour is dry
    "refuse_day": "",   # a date whose hours are not answered
    "guard_by_house": {},
    "now_at": None,
    "settings_fail": False,
    "shut": None,
    "thin": False,
    "propose": None,
    "sends": None,
    "can_extra": [],
    "pilot": {},
    "season": "ok",
    "weather": None,
    "season_before": None,
    "season_extra": {},
    "vents": {"vent": 0, "ventC": 0, "ventD": 0},   # how far each is open in a reading; None: between two copies of the log
    "log_to": 24,   # today's hours stop here, as the last copy of the log does
    "season_hot": False,   # the season's days also carry their hours over 90 °F, as the greenhouse service counts them (#1117)
}
PROG = {"dayst": "06:00", "daysp": 45, "nitst": "18:00", "nitsp": 45, "difst": "04:00", "difsp": 45}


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


def house_prog(house):
    return {**PROG, **service["prog"], **service["prog_by_house"].get(house, {})}


def settings(house):
    """One house as /houses/settings gives it: heat 1 known to work a heater, heat 2 in Auto and not known, the louvers off for winter."""
    vent = {"mode": "OFF", "man": 0, "st": 12, "p1": 7, "p2": 15, "p3": 25, "p4": 50, "p5": 99, "threshold": 1, "openTime": 90, "rainOR": 1, "wind1OR": 1, "wind2OR": 0}
    out = {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "AUTO", "offset": 4}, "vent3": vent, "vent4": {**vent, "openTime": 200}, "alarm1l": 33, "alarm1h": 95, "hc_delay": 5, "on2auto": 10, "clock": "9:30 am"}
    out.update({f"c{i + 1}": {"mode": "OFF", "offset": o} for i, o in enumerate((25, 28, 30, 31))})
    out.update({"dry": {"mode": "off", "at": "19:00", "repeat": 1, "rh": 85, "fan1": 5, "heat": 10, "fan2": 5, "low": 50, "high": 80}, "shade": {"mode": "off", "at": 85, "step": 25, "pause": 2, "time": 100}, "float": {"on": 0, "under": 5, "wait": 10}})
    out.update({k: {"mode": "off", "from": "08:00", "min": 30, "sec": 10, "every": 15, "twice": 0, "from2": "16:00", "min2": 30} for k in ("timer1", "timer2")})
    out.update(service["modes"])
    if service["open"]:
        for k in ("vent3", "vent4"):
            out[k] = {**out[k], "mode": "5-STEP"}
        out["c1"] = {"mode": "AUTO", "offset": 25}
    if service["thin"]:   # as the greenhouse service gives it today: the drying cycle is off or on, and no timers, shade or second alarm
        out = {k: v for k, v in out.items() if k not in ("shade", "float", "timer1", "timer2")}
        out.update({"dry": service["modes"].get("dry", {"mode": "off"}), "clock": "09:30"})
    res = {
        "house": house,
        "set": out,
        "can": ["h1", "h2", "c1", "c2", "c3", "c4", "vent3", "vent4", "alarm1l", "alarm1h", *service["can_extra"]],
        "run": service["run"],
        "guardF": service["guard_by_house"].get(house, 38 if house == "glass" else 34),
        "runs": {},
        "kept": {"vent3": "2027-03-15", "c1": "2027-03-15"},
    }
    if service["shut"]:
        res["shut"] = service["shut"]
    if service["prog1"]:
        res["prog1"] = {**house_prog(house), **service["prog1"]}
    if house in service["crop"]:
        res["crop"] = service["crop"][house]
    if house in service["pilot"]:
        res["pilot"] = service["pilot"][house]
    if service["hourly"] is not None:
        res["hourly"] = service["hourly"]
    return res


TEMPS = {"a": 48, "b": 51, "glass": 57}


def seasons():
    """The 2026 record as the service gives a season: the paired days, and its own summary of each."""
    base, n = Path(__file__).resolve().parent.parent / "docs/data/houses-climate-2026", lambda v: None if v in ("", None) else float(v)
    rows = lambda f: csv.DictReader(open(base / f, newline="", encoding="utf-8"))
    own = {(r["house"], r["date"]): r for r in rows("data/season_days_2026.csv")}
    out, wx = {"a": [], "b": [], "glass": []}, {}
    for r in rows("results/houses_daily_inside_outside.csv"):
        if r["date"] not in wx and r["omax"] and r["omean"]:
            wx[r["date"]] = (float(r["omax"]), float(r["omean"]))
        x = own.get((r["house"], r["date"]))
        paired = {k: n(r[k]) for k in ("n", "sp", "onight", "ornight", "omax", "omean", "h1h")}
        day = {k: n(r[k]) for k in ("night", "rhnight", "max", "ventday", "h1h")}
        if x:
            day.update({"nightOpen": n(x["night_open"]), "mj": n(x["sun_mj"]), "spd": n(x["set_day"]), "spn": n(x["set_night"]), "h1d": n(x["h1_day"]), "omax": None})
            day["h1at"] = {k: n(x["h1_at_" + k]) for k in ("66", "68", "70", "72", "74")} if x["h1_day"] else None
            if r["house"] == "B" and r["date"] < "2026-04-15":   # read every 11 minutes then, so its own summary holds a sixth of the day's heat
                day.update({"heatHours": 4.3, "h1h": day["h1h"] / 6})
        else:
            hrs = n(r["n"])
            day.update({"spd": n(r["sp"]), "spn": n(r["sp"]), "omax": None, "observedHours": hrs, "heatHours": hrs, "samples": 720 if (hrs or 0) >= 22 else 0})
        out[r["house"].lower()].append({"date": r["date"], "reference": [{"source": "headgrower-hya-daily-v1", "metrics": paired}, {"source": "house-day-v2", "metrics": day}]})
    return out, wx


SEASON, WEATHER_DAYS = seasons()


def hot_hours():
    """Each day's hours at 90 °F or over in Houses A and B, from the 2026 hourly record."""
    out = {}
    for r in csv.DictReader(open(Path(__file__).resolve().parent.parent / "docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv", newline="", encoding="utf-8")):
        key = (r["house"].lower(), r["local_date"])
        out[key] = out.get(key, 0) + (1 if r["temp_f"] and float(r["temp_f"]) >= 90 else 0)
    return out


HOT = hot_hours()


def make_weather(today_dt, days_ahead=6, overrides=None):
    """Build a /houses/weather payload covering today and `days_ahead` complete coming days from the 2026 record."""
    overrides = overrides or {}
    cols = ["t", "tempF", "dewF", "skyPct", "popPct", "windMph", "gustMph", "rh"]
    hours = []
    base_day = today_dt.date()
    for offset in range(0, days_ahead + 1):
        d = base_day + timedelta(days=offset)
        iso = d.isoformat()
        omax, omean = overrides.get(iso, WEATHER_DAYS.get(iso, (65.0, 55.0)))
        amp = max(0.0, omax - omean)
        for h in range(24):
            dt = datetime(d.year, d.month, d.day, h, 0, tzinfo=FARM_TZ)
            temp = round(omean + amp * math.cos(2 * math.pi * (h - 14) / 24), 4)
            hours.append([dt.isoformat(), temp, round(temp - 10, 1), 25, 10, 6, 10, 62])
    return {
        "source": "National Weather Service",
        "madeAt": (today_dt - timedelta(hours=1)).isoformat(),
        "readAt": (today_dt - timedelta(minutes=15)).isoformat(),
        "cols": cols,
        "hours": hours,
        "alerts": [],
    }


def backup_day(house, fires):
    """A day as the greenhouse service counts it, on the issue's figures: House A's two counts agree, House B's are 2.2 times apart."""
    minutes, per, inside = (5.8, 0.0128, 46) if house == "a" else (4.84, 0.0147, 47.2)
    return {"v": 1, "fires": [[60 + i * 10, 41, minutes] for i in range(fires)], "nightH": 9, "uncountedH": 0, "nightF": inside, "nightLowF": 40,
            "h1NightH": 0, "openNightH": 0, "outNightF": 30, "lossPerF": per}


def answer(route):
    path, _, query = route.request.url.split("/sync", 1)[1].partition("?")
    service["calls"].append([route.request.method, path])
    if path == service["hold_at"]:   # the answer waits until the check lets it go
        service["held"].append(route)
        return None
    return reply(route, path, query)


def reply(route, path, query=""):
    if route.request.method == "POST":
        sent = route.request.post_data_json
        service["sent"].append([path, sent])
        if sent.get("id") in ("mail", "daily"):
            if service.get("mail_fail"):
                return route.fulfill(status=502, content_type="application/json", body=json.dumps({"error": "The greenhouse service did not answer."}))
            service[sent["id"]] = sent["confirm"]
            return route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": True, sent["id"]: sent["confirm"]}))
        if path == "/houses/propose":
            if service["propose"] is not None:
                return route.fulfill(status=200, content_type="application/json", body=json.dumps(service["propose"]))
            first = sent["changes"][0]
            if first["key"] == "prog1" and first["value"].get("nitsp", 99) < 45 and sent.get("house") == "a":
                return route.fulfill(status=200, content_type="application/json", body=json.dumps({"ok": False, "error": "Freeze guard, as the service words it."}))
            if sent.get("house") == "a" and first["key"] == "prog1" and "daysp" in first["value"]:
                was_sp = house_prog("a")["daysp"]
                to_sp = first["value"]["daysp"]
                body = {"ok": True, "say": f"House A day set point {was_sp} → {to_sp} °F", "confirm": f"a prog1=daysp:{to_sp}", "change": {"id": "c1", "status": "proposed"}}
            else:
                body = {"ok": True, "say": "Night 45 to 47, as the service words it.", "confirm": "a prog1=nitsp:47", "change": {"id": "c1", "status": "proposed"}}
        else:
            body = service["sends"] if service["sends"] is not None else {"ok": True, "note": "Read back.", "change": {"id": "c1", "status": "done"}}
        return route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    if service["mode"] == "down":
        return route.abort()
    if service["slow"] and path.startswith(service["slow"]):   # not answered until the check lets it go
        return service["waiting"].append(route)
    ask = dict(x.split("=") for x in query.split("&") if x)
    body = {}
    if path == "/houses/status":
        body = {"configured": service["mode"] != "apart", "notices": [], "changes": service["changes"], **{k: service[k] for k in ("mail", "daily") if service.get(k)}}
    elif path == "/houses/now":
        at = (service["now_at"] or (NOW - timedelta(minutes=service["age"]))).isoformat()
        body = {}
        for h, t in TEMPS.items():
            if h == service["leave"]:
                continue
            p = house_prog(h)
            body[h] = {"name": h, "at": at, "readAt": at, "t": t, "rh": 0 if h == "glass" else 80, "setF": p["daysp"], "heat1": False, "heat2": False, **service["vents"], "cool": [False], "alarm": "NONE", "prog": p, "writes": True, "hold": service["hold"]}
        if service.get("backup"):   # a greenhouse service that counts the backup says so with each reading of A and B (#1133)
            for h in ("a", "b"):
                if h in body:
                    body[h]["backup"] = {"days": {(service["now_at"] or NOW).strftime("%Y-%m-%d"): backup_day(h, 0)}}
        if service["set"]:   # what each controller is set to comes with its reading
            keys = ("h1", "h2", "c1", "c2", "c3", "c4", "vent3", "vent4", "alarm1l", "alarm1h", "hc_delay", "on2auto")
            for h in body:
                body[h]["set"] = {k: v for k, v in settings(h)["set"].items() if k in keys}
    elif path == "/houses/hours" and (service["no_hours"] or ask["date"] == service["refuse_day"]):
        return route.fulfill(status=503, content_type="application/json", body="{}")
    elif path == "/houses/hours":
        ref_day = service["now_at"] or NOW
        today_d = ref_day.strftime("%Y-%m-%d")
        past2_d = (ref_day - timedelta(days=2)).strftime("%Y-%m-%d")
        n = min(10, service["log_to"]) if ask["date"] == today_d else 24 if ask["date"] >= past2_d else 0
        sp = house_prog(ask["house"])["daysp"]
        body = [{"date": ask["date"], "hour": i, "n": 30, "t": TEMPS[ask["house"]] - 2, "tmin": 40, "tmax": 60, "rh": 80, "setF": sp, "heatPct": 50 if i < 4 else 0, "heat2Pct": 0, "vent": 0, "coolPct": 0, "outF": 30} for i in range(n)]
        if service["damp"]:
            body = [{"date": ask["date"], "hour": i, "n": 30, "t": 64, "rh": 97 if service["damp"] != "late" or (ask["date"] == today_d and i >= 2) else 60} for i in range(24 if ask["date"] < today_d else min(n, ref_day.hour))]
        if service["damp_from"]:
            body = [{**r, "rh": 97 if (r["date"], r["hour"]) >= (service["damp_from"], 18) else 60} for r in body]
    elif path == "/houses/night":
        body = {"date": ask["date"], "complete": True, "lowF": 44, "outLowF": 25, "heaterHours": 2}
    elif path == "/houses/settings":
        if service["settings_fail"]:
            return route.fulfill(status=502, content_type="application/json", body=json.dumps({"error": "The greenhouse service did not answer."}))
        body = settings(ask["house"])
    elif path == "/houses/weather":
        body = service["weather"]
    elif path == "/houses/season":
        if service["season"] != "ok":
            return route.fulfill(status=service["season"], content_type="application/json", body=json.dumps({"error": "Nothing is served at that address."}))
        cap = service["season_before"]
        days = [d for d in SEASON[ask["house"]] if ask["from"] <= d["date"] <= ask["to"] and (not cap or d["date"] < cap)]
        extra = [d for d in service["season_extra"].get(ask["house"], []) if ask["from"] <= d["date"] <= ask["to"]]
        if extra:
            by_d = {d["date"]: d for d in days}
            for d in extra:
                by_d[d["date"]] = d
            days = [by_d[k] for k in sorted(by_d)]
        if service["season_hot"]:
            days = [{**d, "reference": d["reference"] + [{"source": "tomato-day-v1", "metrics": {"gt90": HOT[(ask["house"], d["date"])]}}]} if (ask["house"], d["date"]) in HOT else d for d in days]
        if service.get("backup") and ask["house"] in ("a", "b"):
            last = ((service["now_at"] or NOW) - timedelta(days=1)).strftime("%Y-%m-%d")
            if ask["from"] <= last <= ask["to"]:
                days = [d for d in days if d["date"] != last] + [{"date": last, "reference": [{"source": "backup-day-v1", "metrics": backup_day(ask["house"], 20 if ask["house"] == "a" else 16)}]}]
        body = {"house": ask["house"], "from": ask["from"], "to": ask["to"], "days": days}
    route.fulfill(status=200, content_type="application/json", body=json.dumps(body))


TEXT = "() => document.querySelector('#climateView').innerText"
PRESS = "name => { const b = [...document.querySelectorAll('#climateView button')].find(b => (b.getAttribute('aria-label') || b.textContent).trim() === name && b.getClientRects().length); if (b) b.click(); return !!b; }"

with sync_playwright() as pw:
    browser = as_typed(pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"]))

    def opened(width=1280, height=800, on=True, signed=True, first=None, now=NOW):
        context = browser.new_context(viewport={"width": width, "height": height}, reduced_motion="reduce", timezone_id="America/New_York", service_workers="block")
        page = context.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        if first:
            page.add_init_script(first)
        # the built site's own worker would stand between the page and the stand-in service
        page.add_init_script("if (navigator.serviceWorker) navigator.serviceWorker.register = () => new Promise(() => {});")
        page.route("**/sync/houses/**", answer)
        page.route("https://**", lambda route: route.abort())
        page.clock.install(time=now)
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
        said = wait(page, words)
        if said and service["changes"] and not service["hold"] and not service["hold_at"] and not service["settings_fail"] and not service["leave"]:
            settled(page)
        return said

    def settled(page):
        """The houses are drawn before their settings are in, and until then nothing on them can be pressed: on a slow computer that is seen."""
        until(page, "() => !LRFClimateView.reading()")

    def open_starts(page, name="House A"):
        """What comes on when, once its numbers can be pressed where they are ever to be."""
        open_house(page, name)
        press(page, "controls")
        until(page, "() => !!document.querySelector('.np-st')")
        if service["changes"]:
            until(page, "() => !!document.querySelector('.np-st [role=spinbutton]')")

    def open_house_controls(page, name="House A"):
        open_house(page, name)
        press(page, "controls")
        press(page, "controls")
        until(page, "() => !!document.querySelector('.np-hs-board .cl-units')")

    def leave_controls(page):
        """From the controls to What comes on when, and from there to the house's own page."""
        press(page, "close", 2)

    # what comes on at each temperature by day, by the name the controller gives it: "93°"; None where it has no row
    STARTS = "() => Object.fromEntries([...document.querySelectorAll('.np-st [data-starts]')].map(r => [r.dataset.starts, r.querySelector('.np-st-num b').textContent]))"
    NIGHTS = STARTS.replace("data-starts", "data-night").replace("dataset.starts", "dataset.night")

    def open_house(page, name="House A"):
        page.evaluate("n => [...document.querySelectorAll('.np-ov :is([data-at^=\"who.air.\"], [data-at^=\"strip.\"])')].find(b => (b.getAttribute('aria-label') || b.textContent).includes(n)).click()", name)
        until(page, "() => !!document.querySelector('.np-hs [data-at=controls], .np-hs [data-at=heat]')")

    def press(page, at, times=1):
        """Presses a key of the house's page by its name. A key that is shut takes no press, as under a finger."""
        for _ in range(times):
            page.evaluate("at => document.querySelector(`.np-hs [data-at=\"${at}\"]`)?.click()", at)

    def read_again(page, name="House A"):
        """Has the houses read again while one is open: the key is on the page of every house."""
        press(page, "place.all")
        until(page, "() => !!document.querySelector('[data-hook=climate-read]')")
        page.evaluate("() => document.querySelector('[data-hook=climate-read]').click()")
        open_house(page, name)

    def until(page, holds):
        for _ in range(100):
            if page.evaluate(holds):
                return True
            page.clock.run_for(100)
            page.wait_for_timeout(20)
        return False

    def wait(page, words):
        for _ in range(60):
            if words in page.evaluate(TEXT):
                return True
            page.clock.run_for(100)
            page.wait_for_timeout(20)
        return False

    count = lambda path: sum(1 for c in service["calls"] if c[1] == path)

    def arrives(page, holds, step=100, times=100):
        """What the page asks reaches the service a moment after its words change, so what is counted there is waited for there."""
        for _ in range(times):
            if holds():
                return True
            page.clock.run_for(step)
            page.wait_for_timeout(20)
        return False

    def read_through(page):
        """The reading under way has come to its end: all it asks for has been asked, answered and drawn."""
        page.evaluate("async () => { await LRFClimateReads.readNow(); }")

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
    read_through(page)
    text = page.evaluate(TEXT)
    check("each house is shown with what was read and when", read and all(w in text for w in ("House A", "House B", "Glass GH", "48°", "51°", "57°", "damp air", "Every house is at or above its set point", "All read at 9:25 am")), text[:900])
    page.evaluate("() => document.querySelector('.np-ov [data-at=\"sec.air\"]').click()")
    text = page.evaluate("() => document.querySelector('[data-hook=houses-air]').innerText")
    check("the last day of every house on one page: its dew point, the hours it was damp and its gas", all(w in text for w in ("Humidity", "80%", "Dew point", "42°", "0 of 24 h", "$6")), text[:1500])
    page.keyboard.press("Escape")
    row = bar(page)
    check("the header keeps to one row at 1280 with Water and Climate both on", row["whole"] and row["beside"] == ["Climate", "Water", "Equipment", "Pests"], row)
    page.screenshot(path=str(shots / "overview-1280.png"))
    open_house(page)
    check("a house opens", wait(page, "Vents and heat"), None)
    wait(page, "Low last night")   # the night and the gas each come with an answer of their own
    text = page.evaluate(TEXT)
    press(page, "chart.gas")
    wait(page, "days with readings")
    text += page.evaluate(TEXT)
    check("the open house says last night, and the days the service has no reading for are not counted as nought", "Low last night 44°F" in text and "$18 over the 3 days with readings" in text and "at 1.5 therms an hour" in text, text[:2500])
    page.screenshot(path=str(shots / "house-1280.png"))
    check("with a service that does not count the backup, the Gas card reads as before", "The backup heater is not counted." in text and "Light part" not in text and not page.evaluate("() => document.querySelector('[data-hook=\\\"climate-backup-bar\\\"]')"), text[:2500])
    moving = page.evaluate("() => document.querySelector('#climateView').getAnimations({ subtree: true }).filter(a => a.effect.getTiming().iterations === Infinity).length")
    check("nothing in the picture moves on its own when the computer asks for reduced motion", moving == 0, moving)
    page.keyboard.press("Escape")
    page.clock.run_for(1500)
    check("Escape closes it", "Vents and heat" not in page.evaluate(TEXT), None)

    # the season (#1022): settings that move, their figures the rules' own, and what is chosen on To do
    def season(page):
        page.evaluate("() => document.querySelector('[data-hook=climate-page-season]').click()")
        return until(page, "() => !!document.querySelector('.cs-tl b')?.textContent")

    TOTALS = "() => Object.fromEntries([...document.querySelectorAll('.cs-tl')].map(t => [t.dataset.k, [t.querySelector('b').textContent, t.querySelector('.cs-fg i').textContent]]))"
    TASKS = "() => LRFWalkLog.tasks(LRFApp.state.plan.lrfNext?.waterFeed || {}).filter(t => t.id.startsWith('season-')).map(t => [t.id, t.text, t.due, t.done])"
    slide = lambda name, key: (page.focus(f"[data-hook=season-{name}]"), page.keyboard.press(key), page.clock.run_for(400))
    shown = season(page)
    first = page.evaluate(TOTALS)
    fine = page.evaluate("() => document.querySelector('.cs-fine')?.textContent || ''")
    check("the season opens where the rules start it, last season's figure beside each total", shown and first == {"damp": ["140", "234"], "hot": ["172", "172"], "gas": ["$3,430", "$4,950"]} and "at 1.5 therms an hour and $1.977 a therm" in fine, [first, fine])
    page.screenshot(path=str(shots / "season-1280.png"))
    slide("day-a", "Home")
    slide("dry", "Home")
    home = page.evaluate(TOTALS)
    check("with every setting home the totals are last season's", all(a == b for a, b in home.values()), home)
    slide("warm-a", "ArrowRight")
    says = page.evaluate("() => document.querySelector('.cs-rw[data-id=warm-a] .cs-im').innerText")
    damp = page.evaluate(TOTALS)["damp"]
    cost = page.evaluate("() => document.querySelector('.cs-rw[data-id=warm-a] .cs-eff b').textContent")
    check("a move changes the total by what its row says, and says what it costs the crop", int(damp[1]) - int(damp[0]) == int(cost) > 0 and "warmer than" in says, [damp, cost, says])
    page.evaluate("() => [...document.querySelectorAll('.cs-end button')].find(b => b.textContent === 'Back to suggested').click()")
    page.clock.run_for(400)
    check("Back to suggested puts it back", page.evaluate(TOTALS) == first, page.evaluate(TOTALS))
    ASKED = "() => [document.querySelectorAll('#clSeason section[aria-label=Checks]').length, /check at the houses/i.test(document.querySelector('#clSeason').textContent), document.querySelector('[data-hook=season-add]')?.textContent]"
    check("the season asks nothing about the houses, and the button counts the settings only", page.evaluate(ASKED) == [0, False, "Add 2 to To do"], page.evaluate(ASKED))
    page.evaluate("() => document.querySelector('#clTop [data-at=\"place.b\"]').click()")
    page.clock.run_for(400)
    check("a house's tab keeps the season to that house, and opens no house", page.evaluate("() => [document.querySelectorAll('.cs-rw[data-id=day-a]').length, document.querySelectorAll('.np-hs:not([hidden])').length]") == [0, 0] and page.evaluate(TOTALS)["damp"][1] == "84", page.evaluate(TOTALS))
    check("nor for one house", page.evaluate(ASKED)[:2] == [0, False], page.evaluate(ASKED))
    page.evaluate(PRESS, "All houses")
    page.evaluate("() => { const b = document.querySelector('[data-hook=season-add]'); b.click(); b.click(); }")
    page.clock.run_for(400)
    kept = page.evaluate(TASKS)
    check("Add puts each choice on To do once, on its day", sorted(k[0] for k in kept) == ["season-2027-day-a", "season-2027-dry"] and ["season-2027-day-a", "Set House A’s day heat to 68 °F, and its first cooling step 7 °F over it", "2027-03-15", None] in kept, kept)
    slide("day-a", "ArrowRight")
    page.evaluate("() => document.querySelector('[data-hook=season-add]').click()")
    page.evaluate("() => document.querySelector('[data-hook=climate-page-now]').click()")
    season(page)
    again = page.evaluate("() => [document.querySelector('[data-hook=season-day-a]').getAttribute('aria-valuetext'), !!document.querySelector('[data-hook=season-add]')]")
    check("a choice changed is changed on To do, and the page reads its choices back from there", again == ["70 °F, from 78 °F", False] and len(page.evaluate(TASKS)) == 2, [again, page.evaluate(TASKS)])
    page.evaluate("() => document.querySelector('[data-task=\"season-2027-day-a\"]').click()")
    check("a To do can be ticked where it is listed", [k[3] for k in page.evaluate(TASKS) if k[0] == "season-2027-day-a"] == ["2027-01-12"], page.evaluate(TASKS))
    page.screenshot(path=str(shots / "season-chosen-1280.png"))
    slide("day-a", "ArrowLeft")
    page.evaluate("() => document.querySelector('[data-hook=season-add]').click()")
    check("a ticked job that now says something else is one still to do", [k[1:] for k in page.evaluate(TASKS) if k[0] == "season-2027-day-a"] == [["Set House A’s day heat to 68 °F, and its first cooling step 7 °F over it", "2027-03-15", None]], page.evaluate(TASKS))
    for _ in range(2):
        page.evaluate("() => LRFApp.undo()")
    check("nothing on the season page is sent to a controller", not service["sent"] and all(c[0] == "GET" for c in service["calls"]), service["sent"])
    for _ in range(3):
        page.evaluate("() => LRFApp.undo()")
    check("Undo takes them off, on the page too, and Add comes back", page.evaluate(TASKS) == [] and page.evaluate("() => [document.querySelectorAll('.cs-did').length, !!document.querySelector('[data-hook=season-add]')]") == [0, True], page.evaluate(TASKS))
    page.evaluate("() => document.querySelector('[data-hook=climate-page-now]').click()")
    page.clock.run_for(400)
    check("Now brings the houses back", page.evaluate("() => [document.querySelector('[data-hook=houses-page]').hidden, document.querySelector('#clSeason').hidden]") == [False, True], None)
    for status, words in ((404, "No record of the 2026 season"), (502, "Last season could not be read")):
        service["season"] = status
        context2, page2 = opened(width=390, height=844)
        show(page2, "House A")
        page2.evaluate("() => document.querySelector('[data-hook=climate-page-season]').click()")
        check(f"with no season to give ({status}) the page says so and shows no totals", wait(page2, words) and page2.evaluate("() => !document.querySelector('.cs-tl')"), page2.evaluate(TEXT)[:300])
        context2.close()
    service["season"] = "ok"
    # the season's To dos on Tasks when they are due (#1106): one late, one this week, one in March
    context2, page2 = opened()
    show(page2, "House A")
    page2.evaluate("""() => { let b = LRFApp.state.plan.lrfNext?.waterFeed || {};
      for (const [id, text, due] of [['day-a', 'Turn the day heat down', '2027-01-14'], ['warm-a', 'Warm the late nights', '2027-01-08'], ['dry', 'Turn on Dehumidify', '2027-03-17'],
          ['lit-a', 'Does Heat 1 fire up?', '2027-01-08'], ['wide-b', 'Fix the vents before May', '2027-01-14'], ['stray-b', 'Was another heater running?', '2027-03-17']]) b = LRFWalkLog.task(b, { id: 'season-2027-' + id, text, due, date: '2027-01-02', at: '2027-01-02T12:00:00Z' });
      LRFApp.saveWaterFeed(LRFWalkLog.tick(b, 'season-2027-wide-b', '2027-01-12', '2027-01-12T12:00:00Z'), 'Season To do'); }""")
    ON_TASKS = "() => [...document.querySelectorAll('[data-hook=tasks-house]')].map(r => [r.dataset.line, r.querySelector('[role=checkbox]').getAttribute('aria-checked'), r.querySelector('.tk-when')?.textContent || ''])"
    page2.evaluate("() => { LRFApp.setView('sow'); LRFSowView.showWeek(LRFApp.today()); }")
    page2.clock.run_for(400)
    listed = page2.evaluate(ON_TASKS)
    check("a season To do is on Tasks in its week, a late one too, and not before", listed == [["season-2027-warm-a", "false", "4 days late"], ["season-2027-day-a", "false", ""]], listed)
    page2.screenshot(path=str(shots / "tasks-season-1280.png"))
    page2.focus("[data-line=season-2027-day-a] [role=checkbox]")
    page2.keyboard.press("Enter")
    page2.clock.run_for(400)
    done = [page2.evaluate(ON_TASKS)[1], page2.evaluate("() => document.activeElement.closest('.tk-row')?.dataset.line")]
    check("ticked on Tasks it stays there today, ticked, and the keyboard keeps its place", done == [["season-2027-day-a", "true", "Done"], "season-2027-day-a"], done)
    page2.evaluate("() => LRFApp.setView('climate')")
    season(page2)
    on_season = page2.evaluate("() => [...document.querySelectorAll('.cs-did [data-task]')].map(e => e.dataset.task)")
    check("a check put on To do before shows on neither page, ticked or not, and stays in the plan", on_season == ["season-2027-warm-a", "season-2027-day-a", "season-2027-dry"] and len(page2.evaluate(TASKS)) == 6, [on_season, page2.evaluate(TASKS)])
    both = page2.evaluate("() => document.querySelector('[data-task=season-2027-day-a]').checked")
    page2.evaluate("() => document.querySelector('[data-task=season-2027-day-a]').click()")
    page2.evaluate("() => { LRFApp.setView('sow'); LRFSowView.showWeek(LRFApp.today()); window.signed = false; LRFApp.setFeature('climate', false); LRFApp.setFeature('water', false); }")
    page2.clock.run_for(400)
    check("a tick on either page is a tick on both, and with Climate off and signed out they still show", both and page2.evaluate(ON_TASKS) == listed, [both, page2.evaluate(ON_TASKS)])
    page2.evaluate("() => { for (let i = 0; i < 9; i++) document.querySelector('[data-hook=tasks-step][data-by=\"1\"]').click(); }")
    page2.clock.run_for(400)
    ahead = [[r[0] for r in page2.evaluate(ON_TASKS)], page2.locator('#tkDate').inner_text()]
    check("a later week shows what falls due in it", ahead[0] == ["season-2027-dry"], ahead)
    context2.close()
    context2, page2 = opened(width=390, height=844)
    show(page2, "House A")
    page2.evaluate("() => document.querySelector('[data-hook=climate-page-season]').click()")
    until(page2, "() => !!document.querySelector('.cs-tl b')?.textContent")
    wide = page2.evaluate("() => [document.querySelector('#clDesk').scrollWidth <= document.querySelector('#clDesk').clientWidth, [...document.querySelectorAll('.cs *')].filter(e => e.getBoundingClientRect().right > innerWidth + 0.5 && e.getClientRects().length).map(e => e.className).slice(0, 5)]")
    check("on a phone nothing runs off the side", wide == [True, []], wide)
    page2.screenshot(path=str(shots / "season-390.png"))
    page2.evaluate("() => { document.querySelector('#clDesk').scrollTop = 700; }")
    page2.screenshot(path=str(shots / "season-390-down.png"))
    context2.close()

    # asking again: every five minutes while watched, never while not. Counted from here: the phone page just closed may have asked once for Today's card and once for Houses
    read_through(page)   # the five minutes run from the end of a reading
    now = count("/houses/now")
    page.clock.run_for(4 * 60000)
    early = count("/houses/now")
    arrives(page, lambda: count("/houses/now") > now, step=500, times=140)   # in small steps: a clock that runs on past the asking takes it for a service that does not answer
    read_through(page)
    check("the houses are asked for again after five minutes, not before", early == now and count("/houses/now") == now + 1, [now, early, count("/houses/now")])
    page.evaluate("() => LRFApp.setView('map')")
    was = len(service["calls"])
    page.clock.run_for(20 * 60000)
    check("nothing is asked while another view is shown", len(service["calls"]) == was, service["calls"][was:])
    show(page, "All read at")
    page.clock.run_for(2000)
    read_through(page)   # what was asked before the window is hidden has reached the service, and is not counted after it
    page.evaluate("() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); }")
    was = len(service["calls"])
    page.clock.run_for(20 * 60000)
    check("nothing is asked while the window is hidden", len(service["calls"]) == was, service["calls"][was:])
    # hidden while a reading is under way: its answer comes, and nothing more is asked
    asked_status = count("/houses/status")
    for state in ("visible", "hidden"):
        if state == "visible":
            service["hold_at"] = "/houses/now"
        page.evaluate("s => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => s === 'hidden' }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => s }); document.dispatchEvent(new Event('visibilitychange')); }", state)
        if state == "visible":
            arrives(page, lambda: service["held"] and count("/houses/status") > asked_status)
    service["hold_at"] = ""
    under_way, was = len(service["held"]), len(service["calls"])
    for route in service["held"]:
        reply(route, "/houses/now")
    service["held"].clear()
    page.wait_for_timeout(500)
    check("a reading under way when the window is hidden asks for nothing more", under_way == 1 and len(service["calls"]) == was, [under_way, service["calls"][was:]])
    check("every call is a read, and the plan is as it was", all(c[0] == "GET" for c in service["calls"]) and page.evaluate("() => LRFApp.contentKey()") == key, service["calls"][-5:])
    context.close()

    # what cannot be shown is said
    for name, words, change in [
        ("signed out", "Sign in to Cloud sync to see the greenhouses.", {"signed": False}),
        ("the service not reached", "The sync service could not be reached.", {"mode": "down"}),
        ("the greenhouse service not joined to this farm", "The greenhouse service is not joined", {"mode": "apart"}),
        ("a house the service leaves out", "No reading from House B.", {"leave": "b"}),
        ("readings past 45 minutes", "The readings are 50 minutes old.", {"age": 50}),
    ]:
        signed = change.pop("signed", True)
        service.update({"mode": "", "age": 5, "leave": None, **change})
        context, page = opened(signed=signed)
        said = show(page, words)
        check(f"said in words: {name}", said and (signed or not service["calls"]), page.evaluate(TEXT)[:600])
        if change.get("leave"):
            page.evaluate("() => document.querySelector('[data-hook=climate-headline-away]').click()")
            gone = page.evaluate("() => [!document.querySelector('[data-hook=climate-headline]'), document.querySelector('[data-hook=climate-headline-back]').closest('section').innerText]")
            page.evaluate("() => document.querySelector('[data-hook=climate-headline-back]').click()")
            check("a headline put away leaves a line of what is wrong, and can be had back", gone[0] and "No reading from House B" in gone[1] and page.evaluate("() => !!document.querySelector('[data-hook=climate-headline]')"), gone)
            told = page.evaluate("() => [...document.querySelectorAll('[data-hook=climate-need]')].map(e => e.innerText)")
            check("the trouble the headline tells of is not told again beside it", not any("No reading" in t for t in told), told)
        if name.startswith("the greenhouse service"):
            check("a farm whose service is not joined is shown no house of another's", "House A" not in page.evaluate(TEXT) and not page.evaluate("() => LRFClimateView.equipment().houses.some(h => !h.bare)"), None)
        context.close()
    service.update({"mode": "", "age": 5, "leave": None})

    # while nothing has answered yet, and while only the settings have not
    for width, height in ((1280, 800), (390, 844)):
        service.update({"slow": "/houses/", "changes": True})
        context, page = opened(width, height)
        page.evaluate("() => (document.body.classList.contains('phone') ? LRFSowView.openPage('climate') : LRFApp.setView('climate'))")
        reads = wait(page, "Reading the greenhouses")
        stands = page.evaluate("() => { const v = document.querySelector('#climateView'), seen = e => !!e && e.getClientRects().length > 0, said = v.querySelector('[data-hook=climate-note]'); return { pages: seen(v.querySelector('#clPages')), down: said && said.getBoundingClientRect().top - v.getBoundingClientRect().top }; }")
        check(f"a page that is still reading says so at its top, with nothing afloat under it ({width})", reads and not stands["pages"] and stands["down"] is not None and stands["down"] < 160, stands)
        arrives(page, lambda: count("/houses/status") == count("/houses/now") > 0)   # neither is answered yet
        check(f"the readings are asked for beside the status, not after it ({width})", count("/houses/status") == count("/houses/now") > 0, service["calls"])   # a phone opens on Today, which may have begun a reading of its own
        service["slow"] = "/houses/settings"
        held, service["waiting"] = service["waiting"], []
        for route in held:
            answer(route)
        drawn = until(page, "() => /high today\\s*60°|60°\\s*high today/i.test(document.querySelector('#climateView').innerText)") if width > 1000 else wait(page, "48°")
        arrives(page, lambda: len(service["waiting"]) >= 3)
        check(f"the houses' days are drawn before the settings have come ({width})", drawn and len(service["waiting"]) == 3, [len(service["waiting"]), page.evaluate(TEXT)[:600]])
        service["slow"] = ""
        held, service["waiting"] = service["waiting"], []
        for route in held:
            answer(route)
        check(f"and the settings are taken in when they do ({width})", until(page, "() => !LRFClimateView.reading()"), None)
        context.close()
        # opened from Today, which has read the houses for its card: what it read stands while the page reads again
        context, page = opened(width, height)
        page.evaluate("() => (document.body.classList.contains('phone') ? LRFSowView.openPage('') : LRFApp.setView('sow'))")
        had = until(page, "() => LRFClimateView.equipment().houses.some(h => !h.bare) && !LRFClimateView.reading()")
        service["slow"] = "/houses/"
        page.evaluate("() => (document.body.classList.contains('phone') ? LRFSowView.openPage('climate') : LRFApp.setView('climate'))")
        page.wait_for_timeout(100)
        kept = page.evaluate("() => [document.querySelector('#clPages')?.getClientRects().length || 0, /48°/.test(document.querySelector('#climateView').innerText)]")
        check(f"opened from Today, Houses shows what Today read while it reads again ({width})", had and kept == [0, True], [had, kept])
        service.update({"slow": "", "waiting": []})
        context.close()
    service["changes"] = False

    # nothing to press until the service says it takes changes
    context, page = opened()
    show(page, "51°")
    open_house(page)
    check("where the service takes no changes there is nothing to change a house with", page.evaluate("() => !document.querySelector('.np-hs-set .np-step, .cl-stepper, [data-hook=climate-shut], [data-hook=climate-hold], [data-hook=climate-check], [data-hook=climate-send]')"), None)
    context.close()

    # what the controller is set to, read before anything can be sent: all of it in sight, and not one key that would change it
    service.update({"set": True, "modes": {"c1": {"mode": "ON", "offset": 25}}})
    context, page = opened()
    show(page, "51°")
    open_starts(page, "House A")
    starts, keys = page.evaluate(STARTS), page.evaluate("() => document.querySelectorAll('.np-st :is([role=spinbutton], [data-at=send])').length")
    press(page, "controls")
    page.evaluate("() => document.querySelectorAll('.cl-fold-h').forEach((b, i) => document.querySelectorAll('.cl-fold-h')[i].click())")
    text = page.evaluate(TEXT)
    check("a house's settings are shown as read: heat from 43, nothing for a Heat 2 joined to nothing, the alarms at 95 and 33, what runs by hand", [starts.get(k) for k in ("alarm1h", "h1", "h2", "alarm1l")] == ["95°", "43°", None, "33°"] and "by hand, in HeadGrower" in text and "90 s" in text, text[-2500:])
    check("and nothing there can change or send one", page.evaluate("() => !document.querySelector('.np-hs :is(.cl-stepper, .cl-key, .cl-rock, .cl-run, .cl-lever, .cl-shut, .cl-flip, [data-hook=climate-hold], [data-hook=climate-check], [data-hook=climate-send])') && [...document.querySelectorAll('.np-hs input')].every(i => i.disabled)") and not keys and not service["sent"], keys)
    check("what is off on purpose is no job for the grower while it cannot be changed here", "still switched off" not in text, None)
    context.close()
    service.update({"set": False, "modes": {}})

    # #696 expected example: main page has Autopilot only (no old controls deck), House A page sends Day 62 -> 64 in one press,
    # shows the service's own words + "Day set point 64 °F, was 62 until <time>" with one-press "Put back", and no temporary set point.
    service.update({"changes": True, "age": 6, "prog_by_house": {"a": {"daysp": 62, "nitsp": 54, "difsp": 54}}})
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    bay = page.evaluate("() => document.querySelector('[data-hook=sun-bay] figcaption').innerText")
    check("the sun's day outside is the farm's own, up shortly after 7 and down at about 4:30 in the middle of January", re.search(r"\b7:0\d am.*\b4:3\d pm", bay, re.S), bay)
    check("the page of every house has no switch and no set point to step: those are on each house's own", page.evaluate("() => !document.querySelector('.np-ov :is(.cl-turn, .cl-rock, .cl-shut, .cl-stepper, .np-step), .cl-once')"), None)
    open_house_controls(page, "House A")
    page.screenshot(path=str(shots / "controls-1280.png"))
    check("manual controls live on each house's page with no temporary set point or unsendable levers", page.evaluate("() => { const h = document.querySelector('.np-hs'); return !!h.querySelector('[data-hook=climate-dial]') && !!h.querySelector('.cl-unit[data-id=h1]') && !!h.querySelector('[data-hook=climate-shut]') && !document.querySelector('.cl-once, .cl-lever, .cl-run'); }") and "temporary" not in page.evaluate(TEXT).lower() and "only until" not in page.evaluate(TEXT).lower(), None)
    for _ in range(2):
        page.evaluate(PRESS, "Raise the set point one degree")
    check("stepping the dial drafts without sending and offers one-press Send", not service["sent"] and page.evaluate("() => document.querySelector('[data-hook=climate-dial]').textContent.includes('64°') && !!document.querySelector('[data-hook=climate-send]') && !document.querySelector('[data-hook=climate-check]')"), service["sent"])
    service["prog1"] = {"daysp": 64, "nitsp": 54, "difsp": 54}
    page.evaluate(PRESS, "Send to House A")
    done_ok = wait(page, "House A day set point 62 → 64 °F, done. Read back.")
    check("an owner change sends in one press (propose then approve) and shows the service's own words", done_ok and service["sent"] == [["/houses/propose", {"house": "a", "changes": [{"key": "prog1", "value": {"daysp": 64}}], "reason": "Set from the planner’s Climate page"}], ["/houses/approve", {"id": "c1", "confirm": "a prog1=daysp:64"}]], [done_ok, service["sent"], page.evaluate(TEXT)[-600:]])
    leave_controls(page)
    until(page, "() => !!document.querySelector('[data-hook=climate-put-back]') && !document.querySelector('[data-hook=climate-put-back]').disabled")
    was_text = page.evaluate("() => document.querySelector('[data-hook=climate-was]') ? document.querySelector('[data-hook=climate-was]').innerText : ''")
    check("an owner set point change shows was ... until ... with one-press Put back", "Day set point 64 °F, was 62 until 9:30 am" in was_text and "Put back" in was_text, was_text)
    service["sent"].clear()
    service["prog1"] = {"daysp": 62, "nitsp": 54, "difsp": 54}
    page.evaluate("() => document.querySelector('[data-hook=climate-put-back]').click()")
    until(page, "() => !document.querySelector('[data-hook=climate-was]')")
    check("Put back restores the previous set point in one press", service["sent"] == [["/houses/propose", {"house": "a", "changes": [{"key": "prog1", "value": {"daysp": 62}}], "reason": "Set from the planner’s Climate page"}], ["/houses/approve", {"id": "c1", "confirm": "a prog1=daysp:62"}]] and not page.evaluate("() => !!document.querySelector('[data-hook=climate-was]')"), service["sent"])
    context.close()
    service.update({"prog1": {}, "prog_by_house": {}, "age": 5})

    # #696: Autopilot suggestion still takes TWO presses (never one press, and second press waits for READ_IT)
    service.update({"open": True, "prog_by_house": {"a": {"daysp": 62, "nitsp": 54, "difsp": 54}}, "crop": {"a": {"key": "tomato", "name": "tomatoes", "sun": 1, "sky": "Bright"}}})
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    open_house_controls(page)
    until(page, "() => !!document.querySelector('.np-hs .cl-pilot [data-hook=climate-suggestion]')")
    page.evaluate("() => document.querySelector('.np-hs .cl-pilot [data-hook=climate-suggestion]').click()")
    until(page, "() => !!document.querySelector('.np-hs .cl-set-go .main')")
    first_label = page.evaluate("() => document.querySelector('.np-hs .cl-set-go .main').textContent.trim()")
    page.evaluate("() => document.querySelector('.np-hs .cl-set-go .main').click()")
    asked_words = wait(page, "as the service words it")
    after_first = list(service["sent"])
    # try clicking Send immediately before READ_IT (1500 ms) elapses
    early_disabled = page.evaluate("() => { const b = document.querySelector('.np-hs [data-hook=climate-send]'); const d = !!b && b.disabled; if (b) b.click(); return d; }")
    page.wait_for_timeout(150)
    after_early = list(service["sent"])
    page.clock.run_for(2000)
    page.evaluate(PRESS, "Send to House A")
    wait(page, "Read back.")
    after_second = list(service["sent"])
    check("an Autopilot suggestion still takes two presses, pausing before Send",
          first_label.startswith("Review change") and asked_words
          and len(after_first) == 1 and after_first[0][0] == "/houses/propose"
          and early_disabled and len(after_early) == 1
          and len(after_second) == 2 and after_second[1][0] == "/houses/approve",
          {"first_label": first_label, "early_disabled": early_disabled, "after_first": after_first, "after_early": after_early, "after_second": after_second})
    context.close()
    service.update({"open": False, "prog_by_house": {}, "crop": {}})

    # #696: 40-minute-old reading sends nothing and says "House A offline since <time>"; HeadGrower no-answer on propose also says offline
    service.update({"age": 6, "prog_by_house": {"a": {"daysp": 62, "nitsp": 54, "difsp": 54}}})
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    page.evaluate(PRESS, "Raise the set point one degree")
    # advance clock 34 minutes so the 9:24 am reading is now 40 minutes old (without refetching)
    page.clock.run_for(34 * 60000)
    page.evaluate(PRESS, "Send to House A")
    offline_shown = wait(page, "House A offline since 9:24 am.")
    check("a 40-minute-old reading sends nothing and says House A offline since 9:24 am", offline_shown and not service["sent"], [offline_shown, service["sent"], page.evaluate(TEXT)[-600:]])
    context.close()
    # reading already 40 min old on load
    service.update({"age": 40, "prog_by_house": {}})
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    check("a house read 40 minutes ago is offline on load with controls disabled", "House A offline since 8:50 am." in page.evaluate(TEXT) and page.evaluate("() => [...document.querySelectorAll('.np-hs .cl-stepper button, .np-hs .cl-key')].every(b => b.disabled)"), page.evaluate(TEXT)[-600:])
    context.close()
    # HeadGrower did not answer on propose
    service.update({"age": 6, "propose": {"ok": False, "error": "HeadGrower did not answer."}})
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    page.evaluate(PRESS, "Raise the set point one degree")
    page.evaluate(PRESS, "Send to House A")
    no_ans = wait(page, "House A offline since 9:24 am.")
    check("when HeadGrower does not answer on propose, approve is not called and offline is shown", no_ans and len(service["sent"]) == 1 and service["sent"][0][0] == "/houses/propose", [no_ans, service["sent"]])
    context.close()
    service.update({"age": 5, "propose": None})

    # #696: Glass GH 50 °F floor, "Fail-safe holds 50 °F", dial stops at 52 with a 2 F offset, non-heat allowed at 40 °F, 49 °F refused, 50 °F allowed
    service.update({"prog_by_house": {"glass": {"daysp": 40, "nitsp": 40, "difsp": 40}}, "modes": {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "OFF", "offset": 4}}, "guard_by_house": {"glass": 38}})
    service["sent"].clear()
    context, page = opened()
    show(page, "57°")
    open_house_controls(page, "Glass GH")
    glass_text = page.evaluate(TEXT)
    units = page.evaluate("() => [...document.querySelectorAll('.np-hs .cl-unit')].map(u => u.dataset.id).join()")
    check("the glass house has a switch for its boiler, vents, front louvers and exhaust fan, and none for the outputs joined to nothing", units == "h1,vent,c1,c2" and all(w in glass_text for w in ("Boiler", "Front louvers", "Exhaust fan")), units)
    dial_at_40 = page.evaluate("() => { const d = document.querySelector('[data-hook=climate-dial]'); const minus = d.querySelector('[data-at=\"g-sp-1\"]'); return { text: d.textContent, minusDisabled: minus && minus.disabled }; }")
    page.evaluate(PRESS, "Raise the set point one degree")
    dial_after_plus = page.evaluate("() => { const d = document.querySelector('[data-hook=climate-dial]'); const minus = d.querySelector('[data-at=\"g-sp-1\"]'); return { text: d.textContent, minusDisabled: minus && minus.disabled }; }")
    check("the glass house shows 40 as read with Fail-safe holds 50 F and its dial stops at 52 with a 2 F offset",
          "Fail-safe holds 50 °F" in glass_text and "40°" in dial_at_40["text"] and dial_at_40["minusDisabled"]
          and "52°" in dial_after_plus["text"] and dial_after_plus["minusDisabled"],
          {"at40": dial_at_40, "afterPlus": dial_after_plus})
    # partial edit leaving Night/Pre-dawn at 40 -> refused locally before propose
    page.evaluate(PRESS, "Send to Glass GH")
    partial_refused = wait(page, "50 °F")
    check("on Glass GH at 40 F, a partial day set point edit is refused locally against the full effective settings", partial_refused and not service["sent"], [partial_refused, service["sent"]])
    page.evaluate(PRESS, "Cancel")
    # non-heat edit (switching vents to Auto) goes through at 40 °F in one press
    page.evaluate("() => document.querySelector('.np-hs .cl-unit[data-id=vent] .cl-rock .auto').click()")
    page.evaluate(PRESS, "Send to Glass GH")
    non_heat_ok = wait(page, "Read back.")
    check("on Glass GH at 40 F, a change unrelated to heat goes through", non_heat_ok and len(service["sent"]) == 2 and service["sent"][0][0] == "/houses/propose" and service["sent"][1][0] == "/houses/approve", service["sent"])
    context.close()
    service["modes"]["h1"]["offset"] = None
    service["sent"].clear()
    context, page = opened()
    show(page, "57°")
    open_house_controls(page, "Glass GH")
    no_offset = page.evaluate("""() => {
      const d = document.querySelector('[data-hook=climate-dial]');
      const plus = d && d.querySelector('[data-at="g-sp1"]');
      if (plus) plus.click();
      return d && !d.querySelector('.grip') && (!plus || plus.disabled) && !d.textContent.includes('90°');
    }""")
    check("an unread automatic offset cannot offer maximum heat or send a change",
          no_offset and "offset not read" in page.evaluate(TEXT) and not service["sent"], [no_offset, page.evaluate(TEXT)[:600]])
    context.close()
    # Glass GH raised from 40 F to 52 F: history says "was 40", no "Put back" below 50 F; a further raise from 52 -> 54 offers Put back for Day only
    service.update({"prog_by_house": {"glass": {"daysp": 40, "nitsp": 40, "difsp": 40}}, "modes": {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "OFF", "offset": 4}}, "guard_by_house": {"glass": 38}})
    service["sent"].clear()
    context, page = opened()
    show(page, "57°")
    open_house(page, "Glass GH")
    press(page, "sp-day1")
    press(page, "sp-nite1")
    service["prog_by_house"]["glass"] = {"daysp": 52, "nitsp": 52, "difsp": 52}
    page.evaluate(PRESS, "Send to Glass GH")
    wait(page, "Read back.")
    until(page, "() => [...document.querySelectorAll('.np-hs-set output')].map(o => o.textContent).join() === '52°,52°'")
    until(page, "() => [...document.querySelectorAll('.np-hs-set .np-step button')].some(b => !b.disabled)")
    after_40_to_52 = page.evaluate("() => ({ was: [...document.querySelectorAll('[data-hook=climate-was]')].map(w => w.innerText), putBack: document.querySelectorAll('[data-hook=climate-put-back]').length, anyBackBtn: [...document.querySelectorAll('.np-hs button')].some(b => /put (it )?back/i.test(b.textContent)) })")
    for _ in range(2):
        press(page, "sp-day1")
    service["prog_by_house"]["glass"] = {"daysp": 54, "nitsp": 52, "difsp": 52}
    page.evaluate(PRESS, "Send to Glass GH")
    wait(page, "Read back.")
    until(page, "() => [...document.querySelectorAll('.np-hs-set output')].map(o => o.textContent).join() === '54°,52°'")
    until(page, "() => [...document.querySelectorAll('.np-hs-set .np-step button')].some(b => !b.disabled)")
    after_52_to_54 = page.evaluate("() => ({ rows: [...document.querySelectorAll('[data-hook=climate-was]')].map(w => ({ text: w.innerText, hasBack: !!w.querySelector('[data-hook=climate-put-back]') })) })")
    check("the glass house shows no Put back below 50 after a change from 40",
          len(after_40_to_52["was"]) == 2
          and any("Day set point 52 °F, was 40 until" in t for t in after_40_to_52["was"])
          and any("Night set point 52 °F, was 40 until" in t for t in after_40_to_52["was"])
          and after_40_to_52["putBack"] == 0 and not after_40_to_52["anyBackBtn"]
          and len(after_52_to_54["rows"]) == 2
          and any("Day set point 54 °F, was 52 until" in r["text"] and r["hasBack"] for r in after_52_to_54["rows"])
          and any("Night set point 52 °F, was 40 until" in r["text"] and not r["hasBack"] for r in after_52_to_54["rows"]),
          {"after_40_to_52": after_40_to_52, "after_52_to_54": after_52_to_54})
    context.close()
    # Glass GH combined edit from 40 F (set points + vents): neither Put back nor Put it back is offered
    service.update({"prog_by_house": {"glass": {"daysp": 40, "nitsp": 40, "difsp": 40}}, "modes": {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "OFF", "offset": 4}}, "guard_by_house": {"glass": 38}})
    service["sent"].clear()
    context, page = opened()
    show(page, "57°")
    open_house(page, "Glass GH")
    press(page, "sp-day1")
    press(page, "sp-nite1")
    press(page, "thing.vent")
    press(page, "vent.auto")
    service["prog_by_house"]["glass"] = {"daysp": 52, "nitsp": 52, "difsp": 52}
    page.evaluate(PRESS, "Send to Glass GH")
    wait(page, "Read back.")
    until(page, "() => [...document.querySelectorAll('.np-hs-set output')].map(o => o.textContent).join() === '52°,52°'")
    until(page, "() => [...document.querySelectorAll('.np-hs-set .np-step button')].some(b => !b.disabled)")
    combined_back = page.evaluate("() => ({ putBack: document.querySelectorAll('[data-hook=climate-put-back]').length, anyBackBtn: [...document.querySelectorAll('.np-hs button')].some(b => /put (it )?back/i.test(b.textContent)) })")
    check("on Glass GH, a combined change from 40 F offers neither Put back nor Put it back",
          combined_back["putBack"] == 0 and not combined_back["anyBackBtn"], combined_back)
    context.close()
    # Glass GH at 52 F (50 F heat start): 51 -> 49 F heat start refused; 52 -> 50 F heat start allowed; What comes on when stops at 50
    service.update({"prog_by_house": {"glass": {"daysp": 52, "nitsp": 52, "difsp": 52}}, "modes": {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "OFF", "offset": 4}}, "guard_by_house": {"glass": 38}})
    service["sent"].clear()
    context, page = opened()
    show(page, "57°")
    open_house(page, "Glass GH")
    night_shut = page.evaluate("() => document.querySelector('.np-hs [data-at=\"sp-nite-1\"]').disabled")
    press(page, "controls")
    until(page, "() => !!document.querySelector('.np-st [role=spinbutton]')")
    press(page, "nite.h1")
    press(page, "nite.h1-1")
    floor = page.evaluate("() => { const r = document.querySelector('.np-st [data-night=h1]'); return { temp: r.querySelector('b').textContent, minusDisabled: r.querySelector('[data-at=\"nite.h1-1\"]').disabled, why: document.querySelector('.np-st-note').textContent }; }")
    press(page, "controls")
    refused_49 = page.evaluate("""() => {
        const d = document.querySelector('[data-hook=climate-dial] [data-at="g-sp-1"]');
        return !!d && d.disabled;
    }""") and night_shut
    leave_controls(page)
    after_49 = list(service["sent"])
    press(page, "sp-day1")
    page.evaluate(PRESS, "Send to Glass GH")
    allowed_50 = wait(page, "Read back.")
    after_50 = list(service["sent"])
    check("the glass house refuses a heat start of 49 F, allows 50 F, and stops there on What comes on when, with the reason",
          floor["temp"] == "50°" and floor["minusDisabled"] and "50 °F" in floor["why"]
          and refused_49 and not after_49
          and allowed_50 and len(after_50) == 2 and after_50[1][0] == "/houses/approve",
          {"floor": floor, "refused_49": refused_49, "after_49": after_49, "allowed_50": allowed_50, "after_50": after_50})
    context.close()

    # #972: Glass GH Limits floor respects second AUTO heat stage (h2.offset > h1.offset), lifts bounds above minSetF, and fails closed on unreadable offsets
    glass_crop = {"glass": {"key": "tomato", "name": "tomatoes", "sun": 1, "sky": "Bright"}}
    steer0 = {"lean": 0, "speed": 0}
    service.update({
        "open": True,
        "prog_by_house": {"glass": {"daysp": 66, "nitsp": 66, "difsp": 66}},
        "modes": {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "AUTO", "offset": 12}, "steer": steer0},
        "guard_by_house": {"glass": 38},
        "crop": glass_crop,
        "can_extra": ["steer"],
    })
    service["sent"].clear()
    context, page = opened()
    show(page, "57°")
    open_house_controls(page, "Glass GH")
    page.evaluate("() => document.querySelector('.np-hs .cl-pilot [data-at=steer]').click()")
    until(page, "() => !!document.querySelector('.np-hs .cl-pilot [data-hook=climate-limits]')")
    page.evaluate("() => document.querySelector('.np-hs .cl-pilot [data-hook=climate-limits]').click()")
    until(page, "() => !!document.querySelector('.np-hs .cl-pilot .cl-limits')")
    for _ in range(10):
        page.evaluate(PRESS, "Nights, no lower than: one degree less")
        page.evaluate(PRESS, "Days, no lower than: one degree less")
    limits_h2 = page.evaluate("""() => {
      const read = key => {
        const b = document.querySelector(`.np-hs .cl-pilot .cl-limits [data-at="${key}-1"]`);
        return { text: b && b.nextElementSibling ? b.nextElementSibling.textContent : null, minusDisabled: !!b && b.disabled };
      };
      return { night: read('night0'), day: read('day0') };
    }""")
    check("the glass house Limits floor stops at 50 F plus the largest AUTO heat offset (including h2)",
          limits_h2 == {"night": {"text": "62°", "minusDisabled": True}, "day": {"text": "62°", "minusDisabled": True}},
          limits_h2)
    context.close()
    # When h2.offset lifts minSetF above the recipe floor (50 + 18 = 68 > 65), bounds and Limits never offer below 68
    service["modes"] = {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "AUTO", "offset": 18}, "steer": steer0}
    context, page = opened()
    show(page, "57°")
    open_house_controls(page, "Glass GH")
    page.evaluate("() => document.querySelector('.np-hs .cl-pilot [data-at=steer]').click()")
    until(page, "() => !!document.querySelector('.np-hs .cl-pilot [data-hook=climate-limits]')")
    page.evaluate("() => document.querySelector('.np-hs .cl-pilot [data-hook=climate-limits]').click()")
    until(page, "() => !!document.querySelector('.np-hs .cl-pilot .cl-limits')")
    limits_lifted = page.evaluate("""() => {
      const read = key => {
        const b = document.querySelector(`.np-hs .cl-pilot .cl-limits [data-at="${key}-1"]`);
        return { text: b && b.nextElementSibling ? b.nextElementSibling.textContent : null, minusDisabled: !!b && b.disabled };
      };
      return { night: read('night0'), day: read('day0') };
    }""")
    check("the glass house steering bounds and Limits lift to 50 F plus h2 offset when it exceeds the recipe floor",
          limits_lifted == {"night": {"text": "68°", "minusDisabled": True}, "day": {"text": "68°", "minusDisabled": True}},
          limits_lifted)
    context.close()
    # Unreadable h2 or h1 offset locks Limits steppers with no NaN and no edits
    limits_unread = {}
    for label, modes in (
        ("h2_none", {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "AUTO", "offset": None}, "steer": steer0}),
        ("h1_none", {"h1": {"mode": "AUTO", "offset": None}, "h2": {"mode": "OFF", "offset": 4}, "steer": steer0}),
    ):
        service["modes"] = modes
        service["sent"].clear()
        context, page = opened()
        show(page, "57°")
        open_house_controls(page, "Glass GH")
        page.evaluate("() => document.querySelector('.np-hs .cl-pilot [data-at=steer]').click()")
        until(page, "() => !!document.querySelector('.np-hs .cl-pilot [data-hook=climate-limits]')")
        page.evaluate("() => document.querySelector('.np-hs .cl-pilot [data-hook=climate-limits]').click()")
        until(page, "() => !!document.querySelector('.np-hs .cl-pilot .cl-limits')")
        limits_unread[label] = page.evaluate("""() => {
          const btns = [...document.querySelectorAll('.np-hs .cl-pilot .cl-limits button')];
          btns.forEach(b => b.click());
          const text = document.querySelector('#climateView').innerText;
          return { count: btns.length, allDisabled: btns.length > 0 && btns.every(b => b.disabled), hasNaN: text.includes('NaN'), hasMsg: text.includes('offset not read'), draftVisible: !!document.querySelector('.np-hs .cl-set-go') };
        }""")
        limits_unread[label]["sent"] = list(service["sent"])
        context.close()
    check("unreadable glass house heater offsets lock Limits steppers without NaN or sends",
          all(v["allDisabled"] and not v["hasNaN"] and v["hasMsg"] and not v["draftVisible"] and not v["sent"] for v in limits_unread.values()),
          limits_unread)

    # #972: logged() Take it back hides on glass house when below 50 + max AUTO offset or when any AUTO heater offset is unreadable
    log_entry = {"at": NOW.isoformat(), "say": "Night set point 54 to 52. Follows the light", "back": {"nitsp": 52, "difsp": 52}}
    service["pilot"] = {"glass": {"mode": "auto", "log": [log_entry]}}
    service["can_extra"] = []
    take_back_cases = {}
    for label, prog, modes in (
        ("allowed", {"daysp": 54, "nitsp": 54, "difsp": 54}, {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "OFF", "offset": 4}}),
        ("below_h2", {"daysp": 62, "nitsp": 62, "difsp": 62}, {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "AUTO", "offset": 10}}),
        ("h1_none_same", {"daysp": 54, "nitsp": 52, "difsp": 52}, {"h1": {"mode": "AUTO", "offset": None}, "h2": {"mode": "OFF", "offset": 4}}),
        ("h2_none_same", {"daysp": 54, "nitsp": 52, "difsp": 52}, {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "AUTO", "offset": None}}),
        ("h1_neg", {"daysp": 54, "nitsp": 54, "difsp": 54}, {"h1": {"mode": "AUTO", "offset": -1}, "h2": {"mode": "OFF", "offset": 4}}),
    ):
        service.update({"prog_by_house": {"glass": prog}, "modes": modes})
        context, page = opened()
        show(page, "57°")
        open_house_controls(page, "Glass GH")
        until(page, "() => !!document.querySelector('.np-hs .cl-pilot .cl-log')")
        take_back_cases[label] = page.evaluate("() => [...document.querySelectorAll('.np-hs .cl-pilot .cl-log button')].filter(b => b.textContent.trim() === 'Take it back').length")
        context.close()
    check("glass house Autopilot Take it back hides below 50 F after h2 offset and on unreadable heater offsets",
          take_back_cases == {"allowed": 1, "below_h2": 0, "h1_none_same": 0, "h2_none_same": 0, "h1_neg": 0},
          take_back_cases)

    # #972: canPutBack() hides Put back on glass house when below 50 + max AUTO offset or when any AUTO heater offset is unreadable
    service.update({"open": False, "crop": {}, "pilot": {}})
    put_back_cases = {}
    for label, prog, modes, rec in (
        ("allowed", {"daysp": 54, "nitsp": 54, "difsp": 54}, {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "OFF", "offset": 4}}, {"was": 52, "to": 54}),
        ("below_h2", {"daysp": 62, "nitsp": 62, "difsp": 62}, {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "AUTO", "offset": 10}}, {"was": 58, "to": 62}),
        ("h1_none_same", {"daysp": 52, "nitsp": 52, "difsp": 52}, {"h1": {"mode": "AUTO", "offset": None}, "h2": {"mode": "OFF", "offset": 4}}, {"was": 52, "to": 52}),
        ("h2_none_same", {"daysp": 52, "nitsp": 52, "difsp": 52}, {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "AUTO", "offset": None}}, {"was": 52, "to": 52}),
        ("h1_neg", {"daysp": 54, "nitsp": 54, "difsp": 54}, {"h1": {"mode": "AUTO", "offset": -1}, "h2": {"mode": "OFF", "offset": 4}}, {"was": 52, "to": 54}),
    ):
        service.update({"prog_by_house": {"glass": prog}, "modes": modes})
        context, page = opened()
        page.evaluate("r => localStorage.setItem('lrf-next:climate-was', JSON.stringify({ glass: { day: { ...r, at: Date.now(), seen: true, tied: false } } }))", rec)
        show(page, "57°")
        open_house(page, "Glass GH")
        until(page, "() => !!document.querySelector('[data-hook=climate-was]')")
        put_back_cases[label] = page.evaluate("() => document.querySelectorAll('[data-hook=climate-put-back]').length")
        context.close()
    check("glass house Put back hides below 50 F after h2 offset and on unreadable heater offsets",
          put_back_cases == {"allowed": 1, "below_h2": 0, "h1_none_same": 0, "h2_none_same": 0, "h1_neg": 0},
          put_back_cases)

    # #972: canUndo() and undo UI fail closed when a glass house heater offset is unreadable (no null -> 0 coercion)
    service.update({"prog_by_house": {"glass": {"daysp": 52, "nitsp": 52, "difsp": 52}}, "modes": {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "OFF", "offset": 4}}, "guard_by_house": {"glass": 38}})
    service["sent"].clear()
    context, page = opened()
    show(page, "57°")
    open_house_controls(page, "Glass GH")
    page.evaluate(PRESS, "Raise the set point one degree")
    page.evaluate("() => document.querySelector('.np-hs .cl-unit[data-id=vent] .cl-rock .auto').click()")
    service["prog_by_house"]["glass"] = {"daysp": 53, "nitsp": 52, "difsp": 52}
    service["modes"] = {"h1": {"mode": "AUTO", "offset": None}, "h2": {"mode": "OFF", "offset": 4}}
    page.evaluate(PRESS, "Send to Glass GH")
    undo_done = wait(page, "Read back.")
    until(page, "() => document.querySelector('#climateView').innerText.includes('offset not read')")
    undo_unread = page.evaluate("""async () => {
      const uiBack = [...document.querySelectorAll('.np-hs button')].some(b => /put (it )?back/i.test(b.textContent));
      const calls = [];
      const set = LRFClimateSet.start({
        oldRead: () => false,
        status: () => ({ changes: true }),
        ask: async path => {
          calls.push(path);
          return path === '/houses/propose'
            ? { ok: true, say: 'Day starts', confirm: 'glass prog1=dayst:06:15', change: { id: 'c1', status: 'proposed' } }
            : { ok: true, note: 'Read back.', change: { id: 'c1', status: 'done' } };
        },
        changed: () => {},
        reload: () => {},
        words: () => [],
        alsoShut: () => null,
        caution: () => '',
        piloted: () => false,
        elsewhere: () => false,
      });
      const glass = {
        id: 'glass',
        sends: true,
        hold: false,
        now: { at: new Date().toISOString(), tempF: 57, setF: 40 },
        controller: { set: { day: 40, nite: 40, dif: 40 }, stageStart: { day: '06:00', nite: '18:00', dif: '04:00' } },
        drives: { h1: { as: 'heater' }, h2: { as: 'heater' } },
        settings: { guardF: 38, can: ['h1', 'h2'], set: { h1: { mode: 'AUTO', offset: null }, h2: { mode: 'OFF', offset: 4 } } },
      };
      set.state('glass').d = { prog1: { daysp: 40, nitsp: 40, difsp: 40, dayst: '06:15', nitst: '18:00', difst: '04:00' } };
      await set.apply(glass);
      const makeGlass = (h1, h2, daysp = 54, hasSettings = true) => ({
        id: 'glass',
        sends: true,
        hold: false,
        now: { at: new Date().toISOString(), tempF: 57, setF: daysp },
        controller: { set: { day: daysp, nite: daysp, dif: daysp }, stageStart: { day: '06:00', nite: '18:00', dif: '04:00' } },
        drives: { h1: { as: 'heater' }, h2: { as: 'heater' } },
        settings: hasSettings ? { guardF: 38, can: ['h1', 'h2'], set: { h1, h2 } } : null,
      });
      const gNullH1 = makeGlass({ mode: 'AUTO', offset: null }, { mode: 'OFF', offset: 4 }, 52);
      const gNullH2 = makeGlass({ mode: 'AUTO', offset: 2 }, { mode: 'AUTO', offset: null }, 52);
      const gNegH1 = makeGlass({ mode: 'AUTO', offset: -1 }, { mode: 'OFF', offset: 4 }, 54);
      const gNoSet = makeGlass(null, null, 54, false);
      const gH2At12 = makeGlass({ mode: 'AUTO', offset: 2 }, { mode: 'AUTO', offset: 12 }, 64);
      const prog40 = { daysp: 40, nitsp: 40, difsp: 40, dayst: '06:00', nitst: '18:00', difst: '04:00' };
      const prog40Late = { ...prog40, dayst: '06:15' };
      const prog62 = { daysp: 62, nitsp: 62, difsp: 62, dayst: '06:00', nitst: '18:00', difst: '04:00' };
      const prog64 = { daysp: 64, nitsp: 62, difsp: 62, dayst: '06:00', nitst: '18:00', difst: '04:00' };
      const prog58 = { daysp: 58, nitsp: 62, difsp: 62, dayst: '06:00', nitst: '18:00', difst: '04:00' };
      const guards = {
        minNullH1: set.minSetF(gNullH1) === null,
        minNullH2: set.minSetF(gNullH2) === null,
        minNoSet: set.minSetF(gNoSet) === null,
        minH2At12: set.minSetF(gH2At12) === 62,
        putBackNullH1: set.canPutBack(gNullH1, 'day', { was: 52, to: 52 }),
        putBackNullH2: set.canPutBack(gNullH2, 'day', { was: 52, to: 52 }),
        putBackNegH1: set.canPutBack(gNegH1, 'day', { was: 52, to: 54 }),
        putBackNoSet: set.canPutBack(gNoSet, 'day', { was: 52, to: 54 }),
        putBackBelowH2: set.canPutBack(gH2At12, 'day', { was: 58, to: 64 }),
        putBackOkH2: set.canPutBack(gH2At12, 'day', { was: 62, to: 64 }),
        undoNullH1: set.canUndo(gNullH1, { prog1: prog40 }, gNullH1.settings.set, prog40Late),
        undoNullH2: set.canUndo(gNullH2, { prog1: prog40 }, gNullH2.settings.set, prog40Late),
        undoNegH1: set.canUndo(gNegH1, { prog1: { daysp: 52, nitsp: 52, difsp: 52 } }, gNegH1.settings.set, { daysp: 54, nitsp: 54, difsp: 54 }),
        undoNoSet: set.canUndo(gNoSet, { prog1: prog62 }, null, prog64),
        undoBelowH2: set.canUndo(gH2At12, { prog1: prog58 }, gH2At12.settings.set, prog64),
        undoOkH2: set.canUndo(gH2At12, { prog1: prog62 }, gH2At12.settings.set, prog64),
      };
      return { uiBack, calls, directUndo: set.state('glass').undo, guards };
    }""")
    check("glass house undo and put-back guards reject unreadable offsets and enforce h2 AUTO offset without null coercion",
          undo_done and not undo_unread["uiBack"] and not undo_unread["calls"] and undo_unread["directUndo"] is None
          and undo_unread["guards"] == {
              "minNullH1": True, "minNullH2": True, "minNoSet": True, "minH2At12": True,
              "putBackNullH1": False, "putBackNullH2": False, "putBackNegH1": False, "putBackNoSet": False,
              "putBackBelowH2": False, "putBackOkH2": True,
              "undoNullH1": False, "undoNullH2": False, "undoNegH1": False, "undoNoSet": False,
              "undoBelowH2": False, "undoOkH2": True,
          },
          {"done": undo_done, **undo_unread})
    context.close()

    service.update({"prog_by_house": {}, "modes": {}, "guard_by_house": {}, "open": False, "crop": {}, "can_extra": [], "pilot": {}})

    # #696: Hourly limit (24/hr) is visible before a send that would pass it
    service["hourly"] = {"used": 23, "limit": 24}
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    page.evaluate("() => document.querySelector('.np-hs .cl-unit[data-id=vent] .cl-rock .auto').click()")
    page.evaluate("() => document.querySelector('.np-hs .cl-unit[data-id=c1] .cl-rock .auto').click()")
    hourly_text = page.evaluate("() => document.querySelector('[data-hook=climate-hourly]') ? document.querySelector('[data-hook=climate-hourly]').innerText : ''")
    check("the hourly limit is shown before a send that would pass it", "1 of 24 settings left this hour" in hourly_text and "pass the hourly limit" in hourly_text, hourly_text)
    context.close()
    service["hourly"] = None

    # Set point draft coupling, reload/controller-beats-older-reading, newer-reading-beats-failed-settings, and service refusal
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    open_house(page)
    wait(page, "Lock settings")
    for _ in range(2):
        press(page, "sp-nite1")
    check("a step is drawn and not sent, and before day goes with the night while the two are equal", not service["sent"] and page.evaluate("() => [...document.querySelectorAll('.np-hs-set output')].map(o => o.textContent).join()") == "45°,47°" and "Your change" in page.evaluate(TEXT), [service["sent"], page.evaluate("() => document.querySelector('.np-hs-set').innerText")])
    page.evaluate(PRESS, "Send to House A")
    wait(page, "Read back.")
    service["sent"].clear()
    until(page, "() => [...document.querySelectorAll('.np-hs-set .np-step button')].some(b => !b.disabled)")
    service["prog1"] = {"nitsp": 47, "difsp": 47}
    read_again(page)
    live = until(page, "() => [...document.querySelectorAll('.np-hs-set output')].map(o => o.textContent).join() === '45°,47°'")
    check("after a change the set points are the controller's own, not the older reading's", live and "Your change" not in page.evaluate(TEXT), page.evaluate("() => [...document.querySelectorAll('.np-hs-set output')].map(o => o.textContent).join()"))
    asked_ms = page.evaluate("() => Date.now()")
    service["now_at"] = datetime.fromtimestamp((asked_ms + 120000) / 1000, tz=NOW.tzinfo)
    service["prog"] = {"nitsp": 50, "difsp": 50}
    service["settings_fail"] = True
    page.clock.run_for(180000)
    calls_before = len(service["calls"])
    read_again(page)
    for _ in range(60):
        if sum(path == "/houses/settings" for _, path in service["calls"][calls_before:]) >= 3:
            break
        page.clock.run_for(100)
        page.wait_for_timeout(20)
    read_through(page)
    newer = page.evaluate("() => [...document.querySelectorAll('.np-hs-set output')].map(o => o.textContent).join()")
    check("a newer reading's set points are not overwritten by older settings when reading settings fails", newer == "45°,50°", newer)
    service.update({"now_at": None, "prog": {}, "settings_fail": False, "prog1": {}})
    read_again(page)
    until(page, "() => [...document.querySelectorAll('.np-hs-set output')].map(o => o.textContent).join() === '45°,45°'")
    until(page, "() => [...document.querySelectorAll('.np-hs-set .np-step button')].some(b => !b.disabled)")
    press(page, "sp-nite-1")
    page.evaluate(PRESS, "Send to House A")
    said = wait(page, "Not sent. Freeze guard")
    check("a refusal is said in the service's words, without calling approve", said and len(service["sent"]) == 1 and service["sent"][0][0] == "/houses/propose", service["sent"])
    context.close()

    # What comes on when (#1373): the temperatures, what moves together, Cancel, the limits, the keyboard; then the controls behind it
    CHANGES = [{"key": "prog1", "value": {"daysp": 76, "nitsp": 73, "difsp": 73}}, {"key": "h1", "value": {"mode": "AUTO", "offset": 8}}]
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    open_starts(page, "House A")
    text = re.sub(r"\n+", "\n", page.evaluate(TEXT))
    check("what comes on is said in temperatures, the warmest first, where the controller keeps offsets: heat at 43, the alarms at 95 and 33, the backup at 40, and nothing for a Heat 2 that is joined to nothing", page.evaluate(STARTS) == {"alarm1h": "95°", "h1": "43°", "alarm1l": "33°"} and "Backup heater\nits own thermostat\n40°" in text and page.evaluate("() => { const v = [...document.querySelectorAll('.np-st [data-starts] .np-st-num b')].map(b => parseInt(b.textContent)); return v.every((x, i) => !i || v[i - 1] >= x); }"), [page.evaluate(STARTS), text[-1500:]])
    check("what is off has no row there, and is named as off", "Off, so not on the chart" in text and "louvers" in text, text[-1500:])
    press(page, "day.h1")
    press(page, "day.h1-1", 60)
    held = page.evaluate("() => [document.querySelector('.np-st [data-starts=h1] .np-st-num b').textContent, document.querySelector('.np-st [data-at=\"day.h1-1\"]').disabled, !!document.querySelector('.np-st-note')]")
    check("the heat's start stops where the freeze guard does, and the page says why", held == ["34°", True, True], held)
    press(page, "cancel")
    check("Cancel puts it back", page.evaluate(STARTS)["h1"] == "43°" and not page.evaluate("() => !!document.querySelector('.np-st [data-at=send]')"), page.evaluate(STARTS))
    press(page, "controls")
    text = page.evaluate(TEXT)
    check("the switches stand on the controls behind it, and say why a thing is off", "Kept closed" in text and "for winter" in text, text[-2500:])
    check("the one heat that works a heater cannot be switched off, though Heat 2 stands in Auto", page.evaluate("() => document.querySelector('.np-hs .cl-unit[data-id=h1] .cl-rock .off').disabled"), None)
    check("where the service starts no runs, no timed-run control is shown", page.evaluate("() => !document.querySelector('.cl-run')"), None)
    check("an output joined to nothing has no switch", page.evaluate("() => !document.querySelector('.cl-unit:is([data-id=c2], [data-id=h2])')"), None)
    # unfold every section under the switches: nothing outside settings.can offers an interactive control
    page.evaluate("() => document.querySelectorAll('.cl-fold-h').forEach((b, i) => document.querySelectorAll('.cl-fold-h')[i].click())")
    non_can_clean = page.evaluate("() => { const box = document.querySelector('.cl-fold[class*=open] .cl-fold-b'); const rest = document.querySelector('.cl-rest'); return !rest.textContent.includes('Set it right') && !rest.querySelector('[data-at=on2auto-1], [data-at=hc_delay-1], [data-at=drymodeoff], [data-at=floaton]'); }")
    check("settings outside the service's can list are read-only, never buttons that fail when sent", non_can_clean, None)
    page.evaluate("() => document.querySelector('.np-hs .cl-unit[data-id=vent] .cl-rock .auto').click()")
    page.evaluate(PRESS, "Send to House A")
    wait(page, "Read back.")
    check("the two vents are switched together, each with its own changed field, in the controller's terms", service["sent"] and service["sent"][0][1]["changes"] == [{"key": "vent3", "value": {"mode": "5-STEP"}}, {"key": "vent4", "value": {"mode": "5-STEP"}}] and service["sent"][1][0] == "/houses/approve", service["sent"])
    context.close()

    # vents on Auto, and a reading that came between two copies of the log, without their position
    service.update({"open": True, "vents": {"vent": None, "ventC": None, "ventD": None}, "log_to": 4})
    context, page = opened()
    show(page, "51°")
    open_house(page)
    row = page.evaluate("() => document.querySelector('.np-hs [data-thing=vent]').innerText")
    lanes = page.evaluate("() => [...document.querySelectorAll('.np-hs [data-lane]')].map(g => [g.dataset.lane, [...g.querySelectorAll('[data-unread]')].length])")
    press(page, "controls")
    press(page, "controls")
    until(page, "() => !!document.querySelector('.np-hs-board .cl-units')")
    page.screenshot(path=str(shots / "vents-not-read-1280.png"))
    unit = page.evaluate("() => { const u = document.querySelector('.np-hs .cl-unit[data-id=vent]'); return [u.querySelector('.cl-unit-s').textContent, u.querySelector('small').textContent.replace(/\\s/g, ' ')]; }")
    check("a vent on Auto whose position was not read is never called closed, and it is said when it was last read", "Not known" in row and unit[0] == "Not known" and "last read 3 am" in unit[1] and "Closed" not in row, [row, unit])
    check("the hours a vent was not read in are left open in the day's chart, not drawn as shut", ["Vents", 1] in lanes, lanes)
    page.evaluate("() => { const f = [...document.querySelectorAll('.cl-fold-h')].find(b => b.textContent.includes('Vent steps')); f.click(); }")
    page.locator("[data-at=faderp4]").scroll_into_view_if_needed()
    at = page.locator("[data-at=faderp4]").bounding_box()
    x, y = at["x"] + at["width"] / 2, at["y"]
    page.mouse.move(x, y + at["height"] * 0.7)
    page.mouse.down()
    page.mouse.move(x, y + at["height"] * 0.4, steps=4)
    page.clock.run_for(61000)   # the page draws itself again each minute
    page.mouse.move(x, y + at["height"] * 0.3, steps=4)
    page.mouse.up()
    page.clock.run_for(1000)
    slid = page.evaluate("() => [+document.querySelector('[data-at=faderp4]').value, document.querySelectorAll('.np-hs [data-held]').length, !!document.querySelector('.cl-foot .cl-move')]")
    check("a vent slider in hand while the page draws itself again keeps its drag, and the change waits to be sent", slid[0] > 64 and slid[1:] == [0, True], slid)
    context.close()
    service.update({"open": False, "vents": {"vent": 0, "ventC": 0, "ventD": 0}, "log_to": 24})

    # a summer house: the louvers and the roof vent open at 78 by day and 75 at night, the heat comes on under 68 and 65
    vent = {"mode": "5-STEP", "man": 0, "st": 4, "p1": 7, "p2": 15, "p3": 25, "p4": 50, "p5": 99, "threshold": 1, "openTime": 90, "rainOR": 1, "wind1OR": 1, "wind2OR": 0}
    summer = {"h1": {"mode": "AUTO", "offset": 6}, "h2": {"mode": "OFF", "offset": 4}, "c1": {"mode": "AUTO", "offset": 4}, "vent3": vent, "vent4": {**vent, "mode": "OFF"}, "alarm1l": 55, "alarm1h": 98}
    service.update({"modes": summer, "prog1": {"daysp": 74, "nitsp": 71, "difsp": 71}, "prog_by_house": {"a": {"daysp": 74, "nitsp": 71, "difsp": 71}}, "can_extra": ["prog1"]})
    service["sent"].clear()
    context, page = opened(width=1707, height=842)
    show(page, "51°")
    open_starts(page, "House A")
    before = [page.evaluate(STARTS), page.evaluate(NIGHTS)]
    check("the louvers and the roof vent stand under one number while they open together", before == [{"alarm1h": "98°", "vent3": "78°", "h1": "68°", "alarm1l": "55°"}, {"vent3": "75°", "h1": "65°"}] and "Louvers" in page.evaluate(TEXT) and "Roof vent" in page.evaluate(TEXT), before)
    hours = page.evaluate("() => { const at = x => x.getBoundingClientRect().left, now = at(document.querySelector('.np-land-row [data-look=strong]')); return [...document.querySelectorAll('.np-land-rows .np-land-row')].slice(1).map(r => [...r.querySelectorAll('[data-x]')].filter(c => /°/.test(c.textContent) && at(c) > now + 20).length); }")
    check("the hours still ahead show yesterday's temperatures, and none for today", hours[0] == 0 and hours[1] > 3, hours)
    still = "() => [...document.querySelectorAll('.np-st :is(.np-land-view, [data-starts=alarm1h])')].map(e => Math.round(e.getBoundingClientRect().top))"
    stood = page.evaluate(still)
    page.evaluate("() => document.querySelector('.np-st [data-at=\"day.vent3\"]').focus()")
    for key in ("ArrowUp", "ArrowUp"):
        page.keyboard.press(key)
        page.clock.run_for(100)
    after = [page.evaluate(STARTS), page.evaluate(NIGHTS), page.evaluate("() => [...document.querySelectorAll('.np-st-num s')].map(e => e.textContent)"), page.evaluate("() => document.querySelector('.np-st-said').innerText.replace(/\\n+/g, '\\n')")]
    check("two presses of the arrow key open the vents at 80, not 78, and at 77 at night; the heat stays, the old numbers are struck through, and the page says so, with what it does this minute", after == [{"alarm1h": "98°", "vent3": "80°", "h1": "68°", "alarm1l": "55°"}, {"vent3": "77°", "h1": "65°"}, ["78°", "75°"], "The vents open at 80°, not 78°\nAt night 77°, not 75°. It’s 48° now, so they stay shut"], after)
    check("neither the rows nor the chart moves when a change is said", page.evaluate(still) == stood, [stood, page.evaluate(still)])
    check("and it fits the screen without scrolling", page.evaluate("() => { const p = document.querySelector('.np-hs'); return p.scrollHeight <= p.clientHeight && p.scrollWidth <= p.clientWidth; }"), None)
    page.screenshot(path=str(shots / "starts-1707.png"))
    page.keyboard.press("Escape")
    check("Escape puts the number down first, and the change stays", page.evaluate("() => !!document.querySelector('.np-st') && !document.querySelector('.np-st [data-open]') && !!document.querySelector('.np-st [data-at=send]')"), None)
    press(page, "day.vent3")
    press(page, "day.vent31", 3)
    clash = page.evaluate("() => [document.querySelector('.np-st [data-starts=vent3] .np-st-num b').textContent, (document.querySelector('.np-st [data-note=vent3]') || {}).textContent]")
    check("vents that open at 83 are fully open only over the hot alarm, and the page says so beside the number", clash[0] == "83°" and "hot alarm" in (clash[1] or ""), clash)
    press(page, "day.vent3-1", 3)
    page.focus(".np-st [data-at=send]")
    page.keyboard.press("Enter")
    wait(page, "Read back.")
    check("Send hands the service one change with the set points and the heat's distance that keep the heat where it was", service["sent"] and service["sent"][0][1]["changes"] == CHANGES and len(service["sent"]) == 2, service["sent"])
    context.close()
    service["sent"].clear()

    # one number of several that moved together is let go on the controls: all of them go, or the heat would start colder than it did
    context, page = opened(width=390, height=844)
    show(page, "51°")
    open_house(page)
    press(page, "heat")
    press(page, "controls")
    until(page, "() => !!document.querySelector('.np-st [role=spinbutton]')")
    phone_rows = page.evaluate(STARTS)
    press(page, "part.nite")
    night_rows = page.evaluate(STARTS)
    press(page, "part.day")
    press(page, "day.vent3")
    press(page, "day.vent31", 2)
    big = page.evaluate("() => [...document.querySelectorAll('.np-st [data-open] .np-key')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })")
    check("on a phone the day and the night are a press apart, the number in hand has keys a thumb can press, and the page fits", [phone_rows, night_rows] == [before[0], {**before[0], **before[1]}] and all(min(key) >= 48 for key in big) and len(big) == 2 and page.evaluate("() => { const p = document.querySelector('.np-hs'); return p.scrollHeight <= p.clientHeight && document.documentElement.scrollWidth <= 390; }"), [phone_rows, night_rows, big])
    page.screenshot(path=str(shots / "starts-390.png"))
    context.close()
    context, page = opened()
    show(page, "51°")
    open_starts(page, "House A")
    press(page, "day.vent3")
    press(page, "day.vent31", 2)
    press(page, "controls")
    chips = page.evaluate("() => [...document.querySelectorAll('.cl-foot .cl-move')].map(b => b.textContent)")
    page.evaluate("() => document.querySelector('.cl-foot .cl-move').click()")
    check("set points and a heat's distance that moved together are let go together", len(chips) > 1 and not page.evaluate("() => document.querySelector('.cl-foot .cl-move, [data-hook=climate-send]')") and not service["sent"], chips)
    context.close()
    # the same with a steering change in the draft: letting that go takes the set points with it, so the heat's distance goes too
    service.update({"open": True, "crop": {"a": {"key": "tomato", "name": "tomatoes", "sun": 1, "sky": "Bright"}}, "modes": {**summer, "steer": {"lean": 0, "speed": 0}}, "can_extra": ["prog1", "steer"]})
    context, page = opened()
    show(page, "51°")
    open_starts(page, "House A")
    press(page, "day.vent3")
    press(page, "day.vent31", 2)
    press(page, "controls")
    press(page, "steer")
    press(page, "speed1")
    chips = page.evaluate("() => [...document.querySelectorAll('.cl-foot .cl-move')].map(b => b.textContent)")
    page.evaluate("() => [...document.querySelectorAll('.cl-foot .cl-move')].find(b => b.textContent.startsWith('Speed')).click()")
    left = page.evaluate("() => [...document.querySelectorAll('.cl-foot .cl-move')].map(b => b.textContent)")
    check("letting a steering change go lets the heat's distance go with the set points", any(c.startswith("Main heat") for c in chips) and not left, {"before": chips, "left": left})
    context.close()
    service.update({"open": False, "crop": {}, "modes": summer, "can_extra": ["prog1"]})

    # a house that is locked, and one whose reading is old: the numbers stand to be read, and the page says why none can be changed
    service["hold"] = True
    context, page = opened()
    show(page, "51°")
    open_house(page)
    press(page, "controls")
    locked = page.evaluate("() => [document.querySelectorAll('.np-st [role=spinbutton]').length, document.querySelector('.np-st-said').innerText]")
    context.close()
    service.update({"hold": False, "age": 40})
    context, page = opened()
    show(page, "51°")
    open_house(page)
    press(page, "controls")
    old = page.evaluate("() => [document.querySelectorAll('.np-st [role=spinbutton]').length, document.querySelector('.np-st-said').innerText]")
    check("a locked house and an old reading each say why nothing can be changed", locked[0] == 0 and "ocked" in locked[1] and old[0] == 0 and "House A offline since 8:50 am." in old[1], [locked, old])
    context.close()
    service.update({"age": 5, "modes": {}, "prog1": {}, "prog_by_house": {}, "can_extra": []})
    service["sent"].clear()

    # Setup (#1046): a fuel or size changed there is kept with the plan and moves that house's gas figure; nothing of it is sent
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")

    def on_page(name):
        page.evaluate("n => document.querySelector(`[data-hook=climate-page-${n}]`).click()", name)
        page.clock.run_for(500)

    def tap(at, times=1):
        for _ in range(times):
            page.evaluate("at => document.querySelector(`#clSetup [data-at=\"${at}\"]`).click()", at)
        page.clock.run_for(500)

    def gas_a():
        on_page("now")
        if not page.evaluate("() => !!document.querySelector('.np-hs').getClientRects().length"):
            open_house(page)
        press(page, "chart.gas")
        until(page, "() => / therms an hour|Cost: Not said/.test(document.querySelector('.np-hs').innerText)")
        return page.evaluate("() => document.querySelector('.np-hs').innerText")

    was = gas_a()
    on_page("setup")
    tap("row.heater")
    tap("heater.btu1", 10)
    row = "() => document.querySelector('#clSetup section[data-k=heater]').innerText"
    bigger = page.evaluate(row)
    tap("undo")
    back = page.evaluate(row)
    check("Setup: ten presses on the heater's size are one change, and one Undo takes them all back", "200,000" in bigger and "150,000" in back, [bigger, back])
    tap("heater.btu1", 10)
    page.reload()
    page.wait_for_function("() => window.LRFApp && LRFApp.state.ready", timeout=60000)
    page.evaluate("() => { LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 }); LRFApp.setFeature('climate', true); }")
    show(page, "51°")
    now = gas_a()
    check("after a reload the size is as it was set, and House A's gas figure has moved with it", "$18 over" in was and "$24 over" in now and "at 2 therms an hour" in now, [was[-500:], now[-500:]])
    on_page("setup")
    tap("row.heater")
    tap("heater.fuel.propane")
    dear = gas_a()
    check("on propane House A's gas reads Not said, never a figure, and nothing was sent", "Cost: Not said" in dear and "$24" not in dear and not service["sent"] and not errors, [dear[-500:], service["sent"], errors[:2]])
    on_page("setup")
    tap("row.cloth")
    tap("cloth.wide1")
    tap("cloth.side.West")
    cloth = page.evaluate("() => document.querySelector('#clSetup section[data-k=cloth]').innerText")
    check("changing the cloth's side from east to west leaves the width he set", "22 ×" in cloth.replace("\xa0", " ") and "west side" in cloth, cloth)
    context.close()

    # which emails go out: kept by the greenhouse service, so only its answer moves the choice
    service["sent"].clear()
    service["mail"] = "emergencies"
    context, page = opened()
    show(page, "51°")
    on_page("setup")
    chosen = "() => [...document.querySelectorAll('[data-hook=climate-mail] [aria-pressed=true]')].map(b => b.dataset.at)"
    first = page.evaluate(chosen)
    tap("mail.all")
    until(page, "() => document.querySelector('[data-hook=climate-mail] p').innerText.includes('cold warnings')")
    moved = page.evaluate(chosen)
    arrives(page, lambda: service["sent"])
    service["mail_fail"] = True
    arrives(page, lambda: len(service["sent"]) > 1 or tap("mail.emergencies"))   # a press takes nothing while the one before it is on its way
    until(page, "() => /Not saved/.test(document.querySelector('[data-hook=climate-mail]').innerText)")
    check("Setup: which emails go out is asked of the greenhouse service, and a choice it did not take is not shown as taken",
          first == ["mail.emergencies"] and moved == ["mail.all"] and page.evaluate(chosen) == ["mail.all"] and service["sent"][0] == ["/houses/approve", {"id": "mail", "confirm": "all"}], [first, moved, page.evaluate(chosen), service["sent"]])
    service["mail_fail"] = None
    alone = page.evaluate("() => document.querySelectorAll('.cset-mail-row').length")
    context.close()
    service["sent"].clear()
    service["daily"] = "on"
    context, page = opened()
    show(page, "51°")
    on_page("setup")
    tap("daily.off")
    until(page, "() => document.querySelector('[data-at=\"daily.off\"]').getAttribute('aria-pressed') === 'true'")
    arrives(page, lambda: service["sent"])
    check("Setup: the daily email is turned off by itself, and is not offered by a service that has none",
          alone == 1 and page.evaluate(chosen) == ["mail.all", "daily.off"] and service["sent"] == [["/houses/approve", {"id": "daily", "confirm": "off"}]], [alone, page.evaluate(chosen), service["sent"]])
    page.wait_for_timeout(300)
    page.evaluate("() => { location.hash = 'climate'; }")
    page.reload()
    page.wait_for_function("() => window.LRFApp && LRFApp.state && LRFApp.state.ready", timeout=60000)
    linked = page.evaluate("() => [LRFApp.state.view, location.hash]")
    check("the daily email's link opens Climate, and leaves the address", linked == ["climate", ""], linked)
    service["mail"] = service["daily"] = None
    context.close()

    # doors worked by hand (#824): marked on a house's Controls, kept with the plan, said on All houses, and nothing sent
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    all_houses = "() => document.querySelector('.np-ov [data-sec=doors] [data-place=a]').innerText"
    unmarked = page.evaluate(all_houses)
    open_house(page)
    hand = "() => document.querySelector('.np-hs [data-hook=climate-hand]').innerText"
    kept = "() => Object.values((((LRFApp.state.plan.lrfNext || {}).houses || {}).a || {}).log || {}).map(c => [c.end, c.far, c.by])"
    def door(at):
        page.evaluate("at => document.querySelector(`.np-hs [data-at=\"${at}\"]`).click()", at)
        page.clock.run_for(500)
    first = page.evaluate(hand)
    door("north.0.5")
    marked = [page.evaluate(kept), page.evaluate(hand), page.evaluate("() => document.querySelector('.np-hs [data-hook=climate-shut]').closest('section').innerText")]
    door("north.undo")
    check("a door marked half open is kept with house, end, how far and whose it was, is named on Close up the house, and Undo takes it back",
          marked[0] == [["north", 0.5, "hand"]] and "you, 9:30\u00a0am" in marked[1] and "north door" in marked[2].lower() and page.evaluate(kept) == [], [first, marked])
    door("south.picture")
    page.focus('.np-hs [data-at="north.0.5"]')
    page.keyboard.press("Enter")
    page.clock.run_for(500)
    kept_place = page.evaluate("() => document.activeElement.dataset.at")
    pressed = sorted(page.evaluate(kept))
    page.keyboard.press("Escape")
    page.clock.run_for(1500)
    said_all = page.evaluate(all_houses)
    check("the picture and the keyboard move a door, which keeps the keyboard's place, the page of every house says how a marked house's doors are and that an unmarked one's are not marked, and nothing was sent",
          pressed == [["north", 0.5, "hand"], ["south", 1, "hand"]] and kept_place == "north.0.5" and "not marked" in unmarked and "north half open" in said_all.lower() and "south open" in said_all.lower() and not service["sent"] and not errors,
          [pressed, unmarked, said_all, service["sent"], errors[:2]])
    side = "() => { document.querySelector('.np-ov [data-at=\"%s\"]').click(); return true; }"
    stands = []
    for key in ("a.far.0", "a.north", "a.far.1", "a.north", "a.undo"):   # both doors, one picked by its picture, that one alone, none picked, and the last press taken back
        page.evaluate(side % key)
        page.clock.run_for(500)
        stands.append(page.evaluate("() => [...document.querySelectorAll('.np-ov [data-sec=doors] [data-place=a] figcaption')].map(f => f.innerText.toLowerCase())"))
    check("on the page of every house Shut marks both doors, a door picked by its picture is marked alone, Undo takes back that press and no earlier one, and nothing is sent",
          stands == [["north shut", "south shut"], ["north shut", "south shut"], ["north open", "south shut"], ["north open", "south shut"], ["north shut", "south shut"]] and not service["sent"] and not errors, [stands, service["sent"], errors[:2]])
    context.close()

    # a cold night ahead (#824): a door left half open is to be shut, said on the house's page and on All houses
    service["weather"] = {"cols": ["t", "tempF", "gustMph", "windMph"], "hours": [[(NOW + timedelta(hours=i)).isoformat(), 28 if 8 <= i <= 22 else 45, 10, 5] for i in range(-2, 48)]}
    context, page = opened()
    show(page, "51°")
    open_house(page)
    door("north.0.5")
    on_house = page.evaluate(hand)
    page.keyboard.press("Escape")
    page.clock.run_for(1500)
    said_all = page.evaluate(all_houses)
    check("a door left half open with a night under 40 °F ahead: Shut the north door, on the house's Controls and on All houses",
          "Shut the north door" in on_house and "28\u00a0°F forecast tonight" in on_house and "Shut the north door" in said_all and not service["sent"], [on_house, said_all])
    page.evaluate("() => document.querySelector('.np-ov [data-at=\"who.doors.a\"]').click()")
    page.clock.run_for(500)
    check("the house's name there opens the page where its doors are marked", page.evaluate("() => { const b = document.querySelector('.np-hs [data-at=\"north.0\"]'); return !!b && b.offsetParent !== null; }"), page.evaluate(TEXT)[:400])
    context.close()
    service["weather"] = None

    # both doors open with the wind known (#1118): the air through the house on its Controls, as an estimate
    service["weather"] = {"cols": ["t", "tempF", "gustMph", "windMph", "windDir", "rh"], "hours": [[(NOW + timedelta(hours=i)).isoformat(), 57, 8, 5, "N", 60] for i in range(-2, 48)]}
    context, page = opened()
    show(page, "51°")
    open_house(page)
    door("north.1")
    one = page.evaluate(hand).replace("\u00a0", " ")
    door("south.1")
    two = page.evaluate(hand).replace("\u00a0", " ")
    check("one door open says it has no through-draft, both say the air going through as an estimate, and nothing is sent",
          "no through-draft" in one and "14,000 to 17,000 cfm" in two and "estimated" in two and not service["sent"] and not errors, [one, two, errors[:2]])
    context.close()
    service["weather"] = None

    # the shade cloth (#1117): Scout's days from last season's hours over 90 °F, one press on and off, late on both pages
    service["season_hot"] = True
    row = "() => document.querySelector('.np-hs [data-hook=climate-cloth]')?.innerText.replaceAll('\\u00a0', ' ') || ''"
    logged = "() => Object.values((((LRFApp.state.plan.lrfNext || {}).houses || {}).a || {}).log || {}).map(c => [c.kind, c.end, c.day])"
    todos = "() => LRFWalkLog.tasks(LRFApp.state.plan.lrfNext?.waterFeed || {}).filter(t => t.id.startsWith('cloth-')).map(t => [t.id, t.due, !!t.done]).sort()"
    context, page = opened(now=datetime.fromisoformat("2027-05-10T09:30:00-04:00"))
    show(page, "51°")
    open_house(page)
    door("cloth.why")
    wait(page, "Aug 17")
    before = page.evaluate(row)
    door("cloth.todo")
    on_list = page.evaluate(todos)
    door("cloth.puton")
    marked = [page.evaluate(logged), page.evaluate(todos), page.evaluate(row)]
    door("cloth.undo")
    check("Scout's days show, Put both days on To do adds two, putting the cloth on ticks its own, and Undo takes both back",
          "Put the cloth on June 29, off August 17" in before and "9%" in before and on_list == [["cloth-2027-a-off", "2027-08-17", False], ["cloth-2027-a-on", "2027-06-29", False]]
          and marked[0] == [["cloth", "on", "2027-05-10"]] and [t[2] for t in marked[1]] == [False, True] and page.evaluate(logged) == [] and page.evaluate(todos) == on_list, [before, on_list, marked])
    door("cloth.off")
    page.evaluate("() => document.querySelector('[data-hook=card-cal-day][data-day=\\'2027-08-25\\']').click()")
    page.clock.run_for(500)
    mine = [page.evaluate(row), page.evaluate(todos)]
    door("cloth.scout")
    check("a day he picks on the calendar wins, the page still says Scout's, its To do moves, and Scout's days can be had back",
          "off August 25" in mine[0] and "August 17" in mine[0] and mine[1][0][1] == "2027-08-25" and "off August 17" in page.evaluate(row) and page.evaluate(todos) == on_list and not service["sent"] and not errors,
          [mine, page.evaluate(row), errors[:2]])
    context.close()

    for day, width, height, say in (("2027-07-02", 390, 844, "Take the cloth off about August 17"), ("2027-08-28", 1280, 800, "Take the cloth off now")):
        context, page = opened(width, height, now=datetime.fromisoformat(day + "T09:30:00-04:00"))
        page.evaluate("() => LRFApp.commit('Cloth', [{ kind: 'own', key: 'houses', before: LRFApp.state.plan.lrfNext?.houses || {}, after: { a: { log: { x: { at: '2027-06-29T12:00:00.000Z', kind: 'cloth', end: 'on', day: '2027-06-29', by: 'hand' } } } } }], { unchecked: true })")
        show(page, "51°")
        if width < 600:   # a phone unfolds one question at a time
            page.evaluate("() => document.querySelector('.np-ov [data-at=\"fold.doors\"][aria-expanded=false]')?.click()")
        shown = "() => document.querySelector('.np-ov [data-sec=doors] [data-place=a]').innerText"
        for _ in range(60):
            if "loth" in page.evaluate(shown):
                break
            page.clock.run_for(100)
            page.wait_for_timeout(20)
        said_all = page.evaluate(shown).replace("\u00a0", " ")
        open_house(page)
        door("cloth.why")
        wait(page, "Aug 17")
        on_house = page.evaluate(row)
        check(f"on {day} with the cloth on: {say}" + (", 11 days late, on the house's page and on All houses" if "now" in say else ""),
              say in on_house and (("11 days past August 17" in on_house and say in said_all) if "now" in say else "Cloth on" in said_all and "Take the cloth" not in said_all) and not errors,
              [on_house, said_all, errors[:2]])
        context.close()

    service["season"] = 404
    context, page = opened(now=datetime.fromisoformat("2027-07-02T09:30:00-04:00"))
    show(page, "51°")
    open_house(page)
    wait(page, "Scout has no days for the cloth")
    door("cloth.why")
    none = page.evaluate(row)
    check("a house with no season record gives no days and says why", "Scout has no days for the cloth" in none and "No record of the 2026 season" in none and "Aug" not in none and not errors, [none, errors[:2]])
    context.close()
    service["season"], service["season_hot"] = "ok", False

    # what one browser held of the houses (#1046): into the plan once, then dropped; with Climate off, or no greenhouse service, nothing is written
    remembered = """{ localStorage.setItem('lrf-next:climate-equipment', JSON.stringify({ a: { heater: { btu: 200000 }, shutter: { cfm: 4000 } } })); localStorage.setItem('lrf-next:climate-free-outputs', JSON.stringify({ glass: { c2: true } })); }"""
    held = "() => [(LRFApp.state.plan.lrfNext || {}).houses || null, !!localStorage.getItem('lrf-next:climate-equipment')]"
    for on, mode in ((False, ""), (True, "apart")):
        service["mode"] = mode
        context, page = opened(on=on, first=remembered)
        if on:
            show(page, "Climate")
        page.clock.run_for(2000)
        check("nothing is taken into a plan " + ("with no greenhouse service joined" if on else "with Climate off"), page.evaluate(held) == [None, True] and not errors, [page.evaluate(held), errors[:2]])
        context.close()
    service["mode"] = ""
    context, page = opened(first=remembered)
    show(page, "51°")
    until(page, "() => !localStorage.getItem('lrf-next:climate-equipment')")
    took = page.evaluate(held)
    check("what the browser held goes into the plan and the browser's copy is dropped; the old 200,000 is not taken", took[1] is False and took[0]["a"]["gear"]["shutter"]["cfm"] == 4000 and "heater" not in took[0]["a"]["gear"] and took[0]["glass"]["free"] == {"c2": True}, took)
    page.evaluate("() => LRFApp.commit('Greenhouse equipment', [{ kind: 'own', key: 'houses', before: LRFApp.state.plan.lrfNext.houses, after: { ...LRFApp.state.plan.lrfNext.houses, a: { gear: { heater: { by: 'h1', btu: 150000, fuel: 'propane', src: 'You', at: new Date().toISOString() } } } } }], { unchecked: true })")
    open_house(page)
    press(page, "chart.gas")
    wait(page, "Heater hours")
    gas = page.evaluate("() => document.querySelector('.np-hs').innerText")
    check("a heater on propane shows its hours, and the cost reads Not said, never a figure", "Cost: Not said" in gas and not errors and not service["sent"], [gas[-400:], errors[:2]])
    context.close()

    # the houses are drawn before their settings are in: until then nothing can be stepped
    service["hold_at"] = "/houses/settings"
    context, page = opened()
    show(page, "51°")
    page.evaluate("() => document.querySelector('.np-ov [data-at=\"who.air.a\"]').click()")
    wait(page, "Vents and heat")
    press(page, "sp-nite1")
    early = page.evaluate("() => [[...document.querySelectorAll('.np-hs-set .np-step button')].every(b => b.disabled), document.querySelector('.np-hs-set').innerText.includes('46°')]")
    check("a set point cannot be stepped before the house's settings are read", early == [True, False] and not errors, [early, errors[:2]])
    service["hold_at"] = ""
    for route in service["held"]:
        route.abort()
    service["held"].clear()
    page.wait_for_timeout(200)
    context.close()

    # what is said of a send that did not simply go, including "may or may not have reached HeadGrower" + two-press recovery
    told = []
    for sends, words in (
        ({"ok": False, "part": True, "note": "Sent h2; prog1 was refused.", "change": {"status": "refused"}}, "Partly sent. Sent h2"),
        ({}, "Not confirmed."),
        ({"ok": False, "note": "Hold is on.", "change": {"status": "refused"}}, "Not sent. Hold is on."),
        ({"ok": False, "note": "The change may or may not have reached HeadGrower.", "change": {"status": "unknown"}}, "Not confirmed. The change may or may not have reached HeadGrower."),
    ):
        service["sends"] = sends
        context, page = opened()
        show(page, "51°")
        open_house(page)
        until(page, "() => [...document.querySelectorAll('.np-hs-set .np-step button')].some(b => !b.disabled)")
        press(page, "sp-day1")
        page.evaluate(PRESS, "Send to House A")
        ok = bool(wait(page, words))
        if sends.get("change", {}).get("status") == "unknown":
            # house is blocked with two-press "I have checked HeadGrower. Allow changes again"
            service["sent"].clear()
            service["sends"] = {"ok": True, "note": "Changes allowed again.", "change": {"id": "clear", "status": "done"}}
            has_clear = page.evaluate("() => { const b = document.querySelector('[data-hook=climate-clear]'); return !!b && b.textContent.includes('I have checked HeadGrower'); }")
            page.evaluate("() => document.querySelector('[data-hook=climate-clear]').click()")
            asked_once = len(service["sent"])
            page.evaluate("() => document.querySelector('[data-hook=climate-clear]').click()")
            cleared = wait(page, "Changes allowed again.")
            ok = ok and has_clear and asked_once == 0 and cleared and service["sent"] == [["/houses/approve", {"id": "clear", "confirm": "a"}]]
        told.append(ok)
        context.close()
    service["sends"] = None
    check("a send that went in part, or that may or may not have reached HeadGrower, is shown as such with two-press recovery", told == [True] * 4, told)

    # what the service does not give has no line, and Autopilot mode lever is hidden when not sendable
    service["thin"] = True
    was_errors = len(errors)
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    page.evaluate("() => document.querySelector('[data-at=foldbox]').click()")
    text = page.evaluate(TEXT)
    check("settings the service does not give are not drawn, and it is said where they are", len(errors) == was_errors and not any(w in text for w in ("Timers and misting", "Draws over", "A second cold alarm\n")) and "They are in HeadGrower." in text and "reads 9:30 am" in text, [errors[was_errors:], text[-900:]])
    check("Autopilot mode lever is hidden where the service does not take it", page.evaluate("() => !document.querySelector('.cl-lever') && document.querySelector('.cl-pilot .cl-mode').textContent === 'Suggest'"), None)
    context.close()
    service["thin"] = False

    # drying cycle on while the service cannot switch it off: the close-up key on House A Controls says so in every state (never "Nothing is open")
    service.update({"thin": True, "modes": {"dry": {"mode": "on"}}})
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    shut_closed = page.evaluate("() => { const b = document.querySelector('.np-hs [data-hook=climate-shut]'); return { disabled: b.disabled, text: b.textContent, small: b.querySelector('small').textContent }; }")
    context.close()
    service["shut"] = {"at": (NOW - timedelta(minutes=15)).isoformat(), "was": {"vent3": "5-STEP", "vent4": "5-STEP"}}
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    shut_after = page.evaluate("() => { const b = document.querySelector('.np-hs [data-hook=climate-shut]'); return { disabled: b.disabled, bold: b.querySelector('b').textContent, small: b.querySelector('small').textContent }; }")
    context.close()
    service.update({"shut": None, "open": True})
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    shut_open = page.evaluate("() => document.querySelector('.np-hs [data-hook=climate-shut] small').textContent")
    context.close()
    service.update({"thin": False, "modes": {}, "open": False})
    check("while a drying cycle is on and cannot be switched off here, the close-up key says so instead of Nothing is open",
          shut_closed["disabled"] and "Nothing is open" not in shut_closed["text"] and "drying cycle" in shut_closed["small"].lower() and "HeadGrower" in shut_closed["small"]
          and not shut_after["disabled"] and shut_after["bold"] == "Open up again" and "drying cycle" in shut_after["small"].lower() and "HeadGrower" in shut_after["small"]
          and "drying cycle" in shut_open.lower(),
          {"closed": shut_closed, "after": shut_after, "open": shut_open})

    # the main heat found off is put in Auto and sent in one press; putting it back would leave no heat that is known to work a heater
    service["modes"] = {"h1": {"mode": "OFF", "offset": 2}}
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    page.evaluate("() => document.querySelector('.np-hs .cl-unit[data-id=h1] .cl-rock .auto').click()")
    service["hold_at"] = "/houses/approve"
    page.evaluate(PRESS, "Send to House A")
    for _ in range(40):
        page.wait_for_timeout(50)
        if service["held"]:
            break
    asked = len(service["calls"])
    read_again(page)   # the houses are read while the change is on its way, and answer as they were
    for _ in range(80):
        page.wait_for_timeout(50)
        if sum(path == "/houses/settings" for _, path in service["calls"][asked:]) >= 3:
            break
    read_through(page)
    meanwhile = sum(path == "/houses/settings" for _, path in service["calls"][asked:])
    service["modes"] = {}
    service["hold_at"] = "/houses/settings"   # the house is read again after a send: here that takes a while
    for route in service["held"]:
        reply(route, "/houses/approve")
    service["held"].clear()
    wait(page, "Read back. Reading the house again")
    sent = len(service["sent"])
    page.clock.run_for(1000)
    page.wait_for_timeout(300)
    early = page.evaluate("() => { const b = [...document.querySelectorAll('.np-hs button')].find(b => b.textContent === 'Put it back'); return !!b && b.disabled; }")
    service["hold_at"] = ""
    for route in service["held"]:
        reply(route, "/houses/settings", route.request.url.partition("?")[2])
    service["held"].clear()
    until(page, "() => [...document.querySelectorAll('.np-hs button')].some(b => b.textContent === 'Put it back' && !b.disabled)")
    put = page.evaluate(PRESS, "Put it back")
    said = wait(page, "has to stay in Auto")
    check("undoing cannot switch off the one heat that is known to work a heater: it is refused here, and nothing is asked or sent", put and sent == 2 and said and len(service["sent"]) == sent, [put, said, service["sent"]])
    check("after a change is sent nothing more can be changed until the house has been read again, and a reading taken while it was on its way does not count", early and meanwhile, [early, meanwhile])
    context.close()

    # timed runs when the service enables them (run: True), plus closed-up disabled state
    service["run"] = True
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    page.evaluate("() => document.querySelector('.np-hs .cl-unit[data-id=c1] .cl-run').click()")
    wait(page, "One Send covers both")
    check("when the service enables runs, drafting a run says one Send covers both and waits for Send", not service["sent"] and "One Send covers both" in page.evaluate(TEXT), service["sent"])
    check("with every vent and fan off the house is said to be closed up, and there is nothing to press", page.evaluate("() => { const b = document.querySelector('.np-hs [data-hook=climate-shut]'); return b.disabled && b.textContent.includes('Closed up'); }"), None)
    context.close()

    # switch chooser + close up for wind in one press + partly sent close-up + "Keep this page open"
    service["open"] = True
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    open_house_controls(page, "House A")
    page.evaluate("() => document.querySelector('.np-hs [data-hook=climate-choose]').click()")
    page.evaluate("() => document.querySelector('.np-hs [data-at=showc1]').click()")
    check("a switch can be put away, the main heat's cannot, and the house controls say how many are", page.evaluate("() => !document.querySelector('.np-hs .cl-unit[data-id=c1]') && document.querySelector('.np-hs [data-at=showh1]').disabled && document.querySelector('.np-hs [data-hook=climate-choose]').textContent === '1 hidden'"), None)
    service["hold_at"] = "/houses/approve"
    service["sends"] = {"ok": False, "part": True, "note": "Closed Vent C; Vent D and Louvers did not go.", "change": {"status": "failed"}}
    page.evaluate("() => document.querySelector('.np-hs [data-hook=climate-shut]').click()")
    for _ in range(40):
        page.wait_for_timeout(50)
        if service["held"]:
            break
    check("closing up for wind is one change: both vents and the louvers off, though their switch is put away, and the heat not in it", service["sent"] == [["/houses/propose", {"house": "a", "changes": [{"key": "vent3", "value": {"mode": "OFF"}}, {"key": "vent4", "value": {"mode": "OFF"}}, {"key": "c1", "value": {"mode": "OFF", "offset": 25}}], "reason": "Closed up for wind", "shut": True}]], service["sent"])
    sending_text = page.evaluate("() => document.querySelector('.cl-foot').innerText")
    check("while a send runs the page says to keep it open", "Keep this page open" in sending_text, sending_text)
    service["hold_at"] = ""
    for route in service["held"]:
        reply(route, "/houses/approve")
    service["held"].clear()
    part_shown = wait(page, "Partly sent. Closed Vent C")
    after_part = page.evaluate("() => document.querySelector('.cl-foot').innerText")
    check("a cut-short close-up send is shown as Partly sent, not Done or Not sent", part_shown and "Done." not in after_part and "Not sent." not in after_part and "Close up" not in after_part, after_part)
    service["sends"] = None
    context.close()
    service["open"] = False
    service["run"] = False

    # Hold / Unlock settings (two presses to unlock)
    service["hold"] = True
    service["sent"].clear()
    context, page = opened()
    show(page, "51°")
    open_house(page)
    wait(page, "Unlock settings")
    still = page.evaluate("() => { const all = [...document.querySelectorAll('.np-hs-set .np-step button')]; return all.length > 0 && all.every(b => b.disabled); }")
    page.evaluate(PRESS, "Unlock settings")
    asked = len(service["sent"])
    page.evaluate(PRESS, "Press again to unlock")
    page.clock.run_for(500)
    wait(page, "Read back.")
    check("a held house cannot be stepped, and letting it go takes two presses", still and asked == 0 and service["sent"] == [["/houses/approve", {"id": "hold", "confirm": "a off"}]], [still, asked, service["sent"]])
    context.close()
    service["hold"] = False
    context, page = opened()
    show(page, "51°")
    open_house(page)
    lock = "() => !!document.querySelector('.np-hs [data-hook=climate-hold]')"
    until(page, lock)
    free = page.evaluate(lock)
    press(page, "sp-nite1")
    check("a house is not locked over a change that is not sent yet", free and not page.evaluate(lock), [free, page.evaluate(lock)])
    context.close()
    service.update({"changes": False, "hold": False})

    # on a phone: from the bar at the foot, a house, its Controls tab, and back
    service["changes"] = True
    context, page = opened(390, 844)
    page.evaluate("() => document.querySelector('#phoneBar [data-place=houses]').click()")
    came = wait(page, "51°")
    check("on a phone the bar at the foot has the way in, and the page fits its width", came and page.evaluate("() => document.documentElement.scrollWidth") <= 390, page.evaluate("() => document.documentElement.scrollWidth"))
    open_house(page)
    page.clock.run_for(1000)
    page.screenshot(path=str(shots / "house-390.png"))
    fits = "() => { const p = document.querySelector('.np-hs'); return p.scrollWidth <= p.clientWidth && document.documentElement.scrollWidth <= innerWidth; }"
    parts = {}
    for at in ("part.water", "part.crops", "part.air"):
        press(page, at)
        parts[at] = [page.evaluate("() => [...document.querySelectorAll('.np-hs .np-card')].map(c => c.getAttribute('aria-label'))"), page.evaluate(fits)]
    check("on a phone a house is three pages, its air with the week’s move and the doors, its water and its crops, and each fits", parts == {"part.water": [["Water"], True], "part.crops": [["Crop health"], True], "part.air": [["Air", "This week", "Doors"], True]}, parts)
    press(page, "heat")
    until(page, "() => !!document.querySelector('.np-hs [data-stage=nite]')")
    page.evaluate("() => { document.querySelector('.np-hs').scrollTop = 60; }")
    AT = "() => Math.round(document.querySelector('.np-hs [data-stage=nite]').getBoundingClientRect().top)"
    was = page.evaluate(AT)
    press(page, "sp-nite1")
    page.clock.run_for(300)
    held = [was, page.evaluate(AT), page.evaluate("() => document.querySelectorAll('[data-hook=climate-send]').length > 0")]
    check("on a phone the page stays where it is when a set point is stepped", held[0] == held[1] and held[2], held)
    page.evaluate(PRESS, "Cancel")
    hold = page.evaluate("() => !!document.querySelector('.np-hs [data-hook=climate-hold]')")
    press(page, "controls")
    wait(page, "What comes on when")
    press(page, "controls")
    page.clock.run_for(500)
    page.screenshot(path=str(shots / "controls-390.png"))
    check("on a phone the heat and vents have the lock, and the controls fit its width with dial and switches", hold and page.evaluate("() => document.documentElement.scrollWidth <= 390 && !!document.querySelector('.np-hs [data-hook=climate-dial]')"), page.evaluate("() => document.documentElement.scrollWidth"))
    BACK = "() => { const b = [...document.querySelectorAll('.np-hs :is(.np-top, .np-hs-top) button')][0], r = b.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; return { x, y, seen: b.contains(document.elementFromPoint(x, y)) }; }"
    ways = []
    for _ in range(4):   # from the controls to what comes on when, to the heat, to the house, to all houses
        back = page.evaluate(BACK)
        ways.append(back["seen"])
        page.mouse.click(back["x"], back["y"])
        page.clock.run_for(500)
    check("on a phone the arrow at the top goes back a page at a time, and nothing covers it", ways == [True] * 4 and page.evaluate("() => document.querySelector('.np-hs').hidden && !!document.querySelector('.np-ov [data-at^=\"strip.\"]').getClientRects().length"), ways)
    context.close()
    service["changes"] = False
    service["sent"].clear()

    # Coming week (#1125): hot week, mild week, December week, Glass GH, uncalled day, set-point change, 404, once-a-day GET-only
    WEEK_INFO = """() => {
      const sec = document.querySelector('[data-hook=climate-week]');
      if (!sec || sec.hidden) return { shown: false };
      const svg = sec.querySelector('.cw-svg');
      if (!svg) return { shown: true, svg: false };
      const texts = [...svg.querySelectorAll('text')].map(el => ({ t: el.textContent.trim(), r: el.getBoundingClientRect() }));
      const lines = [...svg.querySelectorAll('line')].map(el => ({ r: el.getBoundingClientRect() }));
      const hitLine = [], hitText = [];
      for (const tx of texts) {
        for (const ln of lines) {
          if (tx.r.left < ln.r.right && tx.r.right > ln.r.left && tx.r.top < ln.r.bottom && tx.r.bottom > ln.r.top) {
            hitLine.push([tx.t, Math.round(tx.r.top), Math.round(tx.r.bottom), Math.round(ln.r.top)]);
          }
        }
      }
      for (let i = 0; i < texts.length; i++) {
        for (let j = i + 1; j < texts.length; j++) {
          const a = texts[i], b = texts[j];
          if (a.r.left < b.r.right && a.r.right > b.r.left && a.r.top < b.r.bottom && a.r.bottom > b.r.top) {
            hitText.push([a.t, b.t]);
          }
        }
      }
      const dashed = sec.querySelectorAll('[stroke-dasharray]').length + [...sec.querySelectorAll('*'), sec].filter(el => {
        const s = getComputedStyle(el);
        return [s.borderTopStyle, s.borderRightStyle, s.borderBottomStyle, s.borderLeftStyle, s.outlineStyle].some(v => v === 'dashed' || v === 'dotted');
      }).length;
      const card = sec.closest('.np-card');
      return {
        shown: true,
        lead: (sec.querySelector('.cw-say')?.textContent || '').replace(/\u00a0/g, ' ').trim(),
        action: (sec.querySelector('.cw-act')?.textContent || '').replace(/\u00a0/g, ' ').trim(),
        foot: (sec.querySelector('.cw-foot')?.textContent || '').replace(/\u00a0/g, ' ').trim(),
        svgText: texts.map(x => x.t),
        ticks: [...svg.querySelectorAll('text[text-anchor=end]')].map(e => e.textContent.trim()),
        hotZone: !!svg.querySelector('rect[fill="#edf1f4"]'),
        fullWidth: card ? sec.getBoundingClientRect().width >= card.getBoundingClientRect().width - 34 : false,
        dashed,
        hitLine,
        hitText,
        overflow: document.documentElement.scrollWidth > window.innerWidth,
      };
    }"""

    def open_week(now_iso, house_name="House A", width=1280, height=900, progs=None, overrides=None, season_extra=None, season_status="ok"):
        dt = datetime.fromisoformat(now_iso)
        cap = (dt.date() - timedelta(days=1)).isoformat()
        service.update({
            "now_at": dt - timedelta(minutes=5),
            "weather": make_weather(dt, days_ahead=6, overrides=overrides),
            "season": season_status,
            "season_before": cap,
            "season_extra": season_extra or {},
            "prog_by_house": progs or {},
        })
        ctx, pg = opened(width=width, height=height, now=dt)
        key0 = pg.evaluate("() => LRFApp.contentKey()")
        show(pg, "51°")
        on_main = pg.evaluate("() => { const s = document.querySelector('[data-hook=climate-week]'); return !!s && !s.hidden && !!s.getClientRects().length; }")
        open_house(pg, house_name)
        press(pg, "past")
        wait(pg, "Tonight")
        press(pg, "chart.week")
        if season_status == "ok":
            until(pg, "() => !!document.querySelector('[data-hook=climate-week]:not([hidden]) .cw-svg')")
        else:
            pg.clock.run_for(800)
            pg.wait_for_timeout(150)
        return ctx, pg, key0, on_main

    # 1. Hot week (House A, Jun 30 -> Jul 1..6) with null-channel missing day & 15 h part day injected on Jun 29
    bad_jun = {
        "a": [
            {"date": "2026-06-10", "reference": [{"source": "house-day-v2", "metrics": {"max": None, "h1h": None, "omax": None, "omean": None, "sp": None, "observedHours": 0, "heatHours": 0, "samples": 0}}]},
            {"date": "2026-06-29", "reference": [{"source": "house-day-v2", "metrics": {"max": 70, "h1h": 0, "omax": 60, "omean": 55, "sp": 74, "observedHours": 15, "heatHours": 15, "samples": 450}}]},
        ]
    }
    ctx, pg, key0, on_main = open_week("2026-06-30T09:30:00-04:00", "House A", 1280, 900, {"a": {"daysp": 74, "nitsp": 65, "difsp": 65}}, season_extra=bad_jun)
    hot1280 = pg.evaluate(WEEK_INFO)
    pg.locator("[data-hook=climate-week]").screenshot(path=str(shots / "week-hot-1280.png"))
    read_through(pg)
    season_calls_1 = count("/houses/season")
    pg.clock.run_for(6 * 60000)
    read_through(pg)
    season_calls_2 = count("/houses/season")
    # check 860 and 1707 widths too
    widths_ok = {}
    for w in (860, 1707):
        pg.set_viewport_size({"width": w, "height": 900})
        pg.wait_for_timeout(150)
        info = pg.evaluate(WEEK_INFO)
        widths_ok[w] = {"hitLine": info["hitLine"], "hitText": info["hitText"], "overflow": info["overflow"], "dashed": info["dashed"]}
    hot_plan_same = pg.evaluate("() => LRFApp.contentKey()") == key0
    hot_gets_only = all(c[0] == "GET" for c in service["calls"]) and not service["sent"]
    ctx.close()
    ctx, pg, _, _ = open_week("2026-06-30T09:30:00-04:00", "House A", 390, 844, {"a": {"daysp": 74, "nitsp": 65, "difsp": 65}}, season_extra=bad_jun)
    hot390 = pg.evaluate(WEEK_INFO)
    pg.locator("[data-hook=climate-week]").screenshot(path=str(shots / "week-hot-390.png"))
    ctx.close()
    check("the week ahead is only on an open house's own page, as wide as its card, with no dashed lines or colliding labels across widths",
          not on_main and hot1280["shown"] and hot1280["fullWidth"] and hot1280["dashed"] == 0
          and not hot1280["hitLine"] and not hot1280["hitText"] and not hot1280["overflow"]
          and all(not v["hitLine"] and not v["hitText"] and not v["overflow"] and v["dashed"] == 0 for v in widths_ok.values())
          and hot390["shown"] and hot390["dashed"] == 0 and not hot390["hitLine"] and not hot390["hitText"] and not hot390["overflow"],
          {"on_main": on_main, "1280": hot1280, "widths": widths_ok, "390": hot390})
    check("hot week leads with days over 90 F, calls Doors open by 9 am (never Shade on), shows over 95 and too far off, and ignores null/partial days",
          hot1280["lead"].startswith("Over 90 °F") and hot1280["action"] == "Doors open by 9 am" and "Shade" not in hot1280["action"]
          and hot1280["hotZone"] and any(t.startswith("over 9") for t in hot1280["svgText"])
          and any("9" in t and t.endswith("°+") for t in hot390["svgText"])
          and "too far off" in hot1280["svgText"] and "0°" not in hot1280["svgText"]
          and "Usual error:" in hot1280["foot"] and "forecast itself misses" in hot1280["foot"] and "Humidity inside" in hot1280["foot"],
          {"1280": hot1280, "390_svg": hot390["svgText"]})
    check("coming week reads /houses/season once a day (not on refresh), as the cloth does for Houses A and B, sends only GETs, and leaves the plan untouched",
          season_calls_1 == 3 and season_calls_2 == 3 and hot_gets_only and hot_plan_same,
          {"calls1": season_calls_1, "calls2": season_calls_2, "gets": hot_gets_only, "plan": hot_plan_same})

    # 2. Mild week (House A, Oct 4 -> Oct 5..10): leads with heat + $, No change needed, no 90 F zone
    ctx, pg, _, _ = open_week("2026-10-04T09:30:00-04:00", "House A", 1280, 900, {"a": {"daysp": 78, "nitsp": 65, "difsp": 65}})
    mild1280 = pg.evaluate(WEEK_INFO)
    pg.locator("[data-hook=climate-week]").screenshot(path=str(shots / "week-mild-1280.png"))
    ctx.close()
    ctx, pg, _, _ = open_week("2026-10-04T09:30:00-04:00", "House A", 390, 844, {"a": {"daysp": 78, "nitsp": 65, "difsp": 65}})
    mild390 = pg.evaluate(WEEK_INFO)
    pg.locator("[data-hook=climate-week]").screenshot(path=str(shots / "week-mild-390.png"))
    ctx.close()
    check("mild week leads with heat hours and cost, says No change needed when the uncalled day is cool, and hides the 90 F zone",
          "hours of heat" in mild1280["lead"] and "$" in mild1280["lead"] and mild1280["action"] == "No change needed"
          and not mild1280["hotZone"] and "too far off" in mild1280["svgText"]
          and not mild1280["hitLine"] and not mild1280["hitText"] and not mild390["hitLine"] and not mild390["hitText"] and not mild390["overflow"],
          {"1280": mild1280, "390": mild390})

    # 3. Uncalled day >= 75 F outside is never an all-clear
    ctx, pg, _, _ = open_week("2026-10-04T09:30:00-04:00", "House A", 1280, 900, {"a": {"daysp": 78, "nitsp": 65, "difsp": 65}}, overrides={"2026-10-10": (78.0, 66.0)})
    uncalled_warm = pg.evaluate(WEEK_INFO)
    ctx.close()
    check("an uncalled day at 75 F or warmer outside never gives No change needed",
          uncalled_warm["shown"] and uncalled_warm["action"] != "No change needed" and "October 10" in uncalled_warm["action"],
          uncalled_warm)

    # 4. Set point changed (> 1 F from newest day's spd/spn): Heat 1 row reads Not said
    ctx, pg, _, _ = open_week("2026-10-04T09:30:00-04:00", "House A", 1280, 900, {"a": {"daysp": 72, "nitsp": 65, "difsp": 65}})
    sp_changed = pg.evaluate(WEEK_INFO)
    ctx.close()
    check("when the set point has just changed, the heat row reads Not said and the foot says why",
          sp_changed["shown"] and "Not said" in sp_changed["svgText"] and "$" not in sp_changed["lead"]
          and "set point has just changed" in sp_changed["foot"],
          sp_changed)

    # 5. December week (House A, Dec 12 -> Dec 13..18): winter scale (not 60-106), heat hours + $
    ctx, pg, _, _ = open_week("2026-12-12T09:30:00-05:00", "House A", 1280, 900, {"a": {"daysp": 60, "nitsp": 60, "difsp": 60}})
    dec1280 = pg.evaluate(WEEK_INFO)
    pg.locator("[data-hook=climate-week]").screenshot(path=str(shots / "week-dec-1280.png"))
    ctx.close()
    ctx, pg, _, _ = open_week("2026-12-12T09:30:00-05:00", "House A", 390, 844, {"a": {"daysp": 60, "nitsp": 60, "difsp": 60}})
    dec390 = pg.evaluate(WEEK_INFO)
    pg.locator("[data-hook=climate-week]").screenshot(path=str(shots / "week-dec-390.png"))
    ctx.close()
    check("December week scales from its own winter figures (no 90 F zone), leads with heat hours and cost, and keeps labels clear",
          "hours of heat" in dec1280["lead"] and "$" in dec1280["lead"] and not dec1280["hotZone"]
          and dec1280["ticks"][0] == "40°" and dec1280["ticks"][-1] == "80°"
          and "too far off" in dec1280["svgText"] and dec1280["action"] == "No change needed"
          and not dec1280["hitLine"] and not dec1280["hitText"] and not dec390["hitLine"] and not dec390["hitText"] and not dec390["overflow"],
          {"1280": dec1280, "390": dec390})

    # 6. Glass GH: singular "Door open by 9 am" on hot week; heat hours with no cost and "its gas is not known" in December
    ctx, pg, _, _ = open_week("2026-06-30T09:30:00-04:00", "Glass GH", 1280, 900, {"glass": {"daysp": 70, "nitsp": 60, "difsp": 60}})
    glass_hot = pg.evaluate(WEEK_INFO)
    ctx.close()
    ctx, pg, _, _ = open_week("2026-12-12T09:30:00-05:00", "Glass GH", 1280, 900, {"glass": {"daysp": 60, "nitsp": 60, "difsp": 60}})
    glass_dec = pg.evaluate(WEEK_INFO)
    ctx.close()
    check("Glass GH uses Door open by 9 am and shows heat hours with no cost (its gas is not known)",
          glass_hot["shown"] and glass_hot["action"] == "Door open by 9 am"
          and glass_dec["shown"] and "hours of heat" in glass_dec["lead"] and "$" not in glass_dec["lead"]
          and "its gas is not known" in glass_dec["lead"].lower(),
          {"hot": glass_hot, "dec": glass_dec})

    # 7. Season 404: card stays hidden and House A's Readings look as they do today
    ctx, pg, _, _ = open_week("2026-06-30T09:30:00-04:00", "House A", 1280, 900, {"a": {"daysp": 74, "nitsp": 65, "difsp": 65}}, season_status=404)
    no_season = pg.evaluate(WEEK_INFO)
    still_tonight = "Tonight" in pg.evaluate(TEXT)
    ctx.close()
    check("with /houses/season answering 404, Coming week is hidden and House A Readings stay unchanged",
          not no_season["shown"] and still_tonight, [no_season, still_tonight])

    service.update({"now_at": None, "weather": None, "season": "ok", "season_before": None, "season_extra": {}, "prog_by_house": {}})
    # the backup heater's gas, from a greenhouse service that counts it (#1133)
    service["backup"] = True
    context, page = opened()
    page.evaluate("() => document.querySelector('[data-view-btn=\\\"climate\\\"]').click()")
    wait(page, "51°")
    open_house(page)
    press(page, "chart.gas")
    said = wait(page, "Backup heater, estimated: about $5, lit 20 times yesterday.")
    text = page.evaluate(TEXT)
    bars = page.evaluate("() => document.querySelectorAll('[data-hook=\\\"climate-backup-bar\\\"]').length")
    check("House A says the backup's estimate as one figure, draws it as a lighter part, and no longer calls it not counted", said and bars >= 1 and "not counted" not in text and "Main heater: " in text, [bars, text[:2500]])
    check("a day whose backup was not counted says so, over its main heater's own figure", "no count" in text and page.evaluate("() => document.querySelectorAll('[data-hook=\\\"climate-backup-uncounted\\\"]').length") == 2, text[:2500])
    page.screenshot(path=str(shots / "house-backup-1280.png"))
    check("House B, whose two counts are far apart, says both ends", page.evaluate("() => { document.querySelectorAll('.np-hs .np-places button')[2].click(); return true; }") and wait(page, "Backup heater, estimated: $3 to $7, lit 16 times yesterday."), page.evaluate(TEXT)[:2500])
    context.close()
    # the two heaters' figures stay apart and clear of each other, on a phone and on a wide screen
    read_figures = """() => {
      const svg = document.querySelector('[data-hook="climate-backup-bar"]').closest('svg'), box = e => e.getBoundingClientRect();
      const hit = (a, b) => a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 1.5 && b.top < a.bottom - 1.5;
      const texts = [...svg.querySelectorAll('text')].map(box), parts = [...svg.querySelectorAll('[data-hook="climate-backup-bar"]')].map(box);
      const all = name => [...svg.querySelectorAll('[data-hook="' + name + '"]')];
      return { ours: all('climate-backup-figure').map(e => e.textContent), main: all('climate-gas-figure').map(e => e.textContent),
        collide: texts.some((a, i) => texts.some((b, j) => j > i && hit(a, b))),
        onPart: [...all('climate-backup-figure'), ...all('climate-gas-figure')].filter(e => parts.some(p => hit(box(e), p))).map(e => e.textContent) };
    }"""
    seen = {}
    for width, height in ((390, 844), (1280, 900), (1707, 960)):
        for name in ("House A", "House B"):
            context, page = opened(width=width, height=height)
            show(page, "51°")
            open_house(page, name)
            press(page, "past")
            press(page, "chart.gas")
            until(page, """() => !!document.querySelector('[data-hook="climate-backup-figure"]')""")
            seen[f"{name} {width}"] = page.evaluate(read_figures)
            page.locator('[data-hook="climate-backup-bar"]').first.locator("xpath=ancestor::*[local-name()='svg'][1]/ancestor::*[2]").screenshot(path=str(shots / f"gas-{name[-1]}-{width}.png"))
            context.close()
    check("at 390, 1280 and 1707 the backup's figure stands clear over its own part, apart from the main heater's",
          all(v["ours"] and v["main"] and not v["collide"] and not v["onPart"] for v in seen.values()), seen)
    service["backup"] = False
    # disease risk (#1206): a step moves the level, the figure and the graph at once, and never powdery mildew; a house that is not read is never Low
    service.update({"damp": True, "now_at": datetime.fromisoformat("2027-08-22T10:00:00-04:00")})
    service["sent"].clear()
    RISK = """() => ({ levels: Object.fromEntries([...document.querySelectorAll('.np-rk-row')].map(b => [b.dataset.risk, b.querySelector('.np-rk-level').textContent])),
      says: document.querySelector('.np-rk-one h4')?.textContent, was: !!document.querySelector('.np-rk rect[data-look="was"]') })"""
    context, page = opened(now=datetime.fromisoformat("2027-08-22T10:05:00-04:00"))
    show(page, "51°")
    open_house(page)
    until(page, "() => document.querySelector('[data-risk=\"tomato-leaf-mold\"] .np-rk-level')?.textContent === 'High'")
    press(page, "risk.tomato-gray-mold")
    before = page.evaluate(RISK)
    press(page, "risk.go")
    after = page.evaluate(RISK)
    check("a warmer night takes gray mold off High in its level, its sentence and its graph, and leaves powdery mildew a weekly look",
          before["levels"]["tomato-gray-mold"] == "High" and not before["was"] and after["levels"]["tomato-gray-mold"] != "High" and after["was"] and before["says"] != after["says"]
          and before["levels"]["tomato-powdery"] == after["levels"]["tomato-powdery"] == "Weekly look", [before, after])
    check("showing what a step does sends nothing", not service["sent"], service["sent"])
    press(page, "risk.tomato-leaf-mold")
    JOBS = "() => LRFWalkLog.tasks(LRFApp.state.plan.lrfNext.waterFeed).filter(j => j.id.startsWith('risk-')).map(j => [j.gardenId, j.due])"
    press(page, "risk.go")
    booked = page.evaluate(JOBS)
    press(page, "risk.go")
    check("a look put on To do is one job of that house for Monday, and the same key takes it off", booked == [["g-house-a", "2027-08-23"]] and page.evaluate(JOBS) == [], booked)
    context.close()
    # the leaf mold line on Today (#1018): the morning after the fifth damp night, not the fourth, nor the sixth; again a week on; and nothing where a day of the record was not answered
    ROWS = "() => [...document.querySelectorAll('#swWrap [data-line^=damp-]')].map(e => [e.dataset.state, e.querySelector('.np-do-name').innerText])"
    line = {}
    for name, day, more in (("four", "21", {}), ("five", "22", {}), ("six", "23", {}), ("twelve", "29", {}), ("a day not answered", "22", {"refuse_day": "2027-08-19"})):
        service.update({"damp": True, "damp_from": "2027-08-17", "refuse_day": "", "now_at": datetime.fromisoformat(f"2027-08-{day}T10:00:00-04:00"), **more})
        context, page = opened(now=datetime.fromisoformat(f"2027-08-{day}T10:05:00-04:00"))
        page.evaluate("() => LRFApp.setView('sow')")
        page.clock.run_for(3000)
        until(page, "() => !!document.querySelector('#swWrap [data-line^=damp-]')")
        line[name] = page.evaluate(ROWS)
        if name == "five":
            page.screenshot(path=str(shots / "leaf-mold-line.png"))
            count = "() => document.querySelectorAll('#tkRows [data-line^=damp-]').length"
            page.click("#swWrap [data-line^=damp-] .np-ring")
            kept = page.evaluate("() => LRFWalkLog.tasks(LRFApp.state.plan.lrfNext.waterFeed).filter(t => t.id.startsWith('damp-')).map(t => [t.id, t.text, t.gardenId, t.done])")
            gone = page.evaluate(ROWS)
            page.evaluate("() => LRFApp.undo()")
            back = page.evaluate(ROWS)
            page.click("#swWrap [data-line^=damp-] .np-do-open")
            opened_at = until(page, "() => LRFClimateView.houseAt() === 'a' && document.querySelector('[data-risk=tomato-leaf-mold]')?.getAttribute('aria-pressed') === 'true'")
        context.close()
    check("five damp nights running in the tomato house are one line on Today that morning, said again a week on and on no morning between",
          [len(line[k]) for k in ("four", "five", "six", "twelve")] == [0, 1, 0, 1] and "House A: 5 damp nights running" in line["five"][0][1] and "12 damp nights" in line["twelve"][0][1], line)
    check("where a day of its record is not answered the count is not known, and nothing is said", line["a day not answered"] == [], line)
    check("ticked, it is kept as a job done on that house, Undo brings it back, and its name opens the house's disease risk on leaf mold",
          kept == [["damp-g-house-a-2027-08-21", "Take out old lower leaves", "g-house-a", "2027-08-22"]] and gone == [] and len(back) == 1 and opened_at, [kept, gone, back])
    service.update({"damp_from": None, "refuse_day": ""})
    # leaves wet only since 2 am are still wet at 5:30: the night has hours to run and could yet reach a line
    ran = {}
    for hour in ("05:30", "10:05"):
        service.update({"damp": "late", "now_at": datetime.fromisoformat(f"2027-08-22T{hour}:00-04:00")})
        context, page = opened(now=datetime.fromisoformat(f"2027-08-22T{hour}:00-04:00"))
        show(page, "51°")
        open_house(page)
        until(page, "() => !['Reading', undefined].includes(document.querySelector('[data-risk=\"tomato-gray-mold\"] .np-rk-level')?.textContent)")
        press(page, "risk.tomato-gray-mold")
        ran[hour] = page.evaluate(RISK)
        context.close()
    check("a night still running has no level until it is over, and says until when it is counted", {hour: r["levels"]["tomato-gray-mold"] for hour, r in ran.items()} == {"05:30": "Not over yet", "10:05": "Medium"}
          and re.search(r"counted until \d{1,2} am", ran["05:30"]["says"] or ""), ran)
    # cucumbers and peppers: the step is asked for by one disease, and shown on one that asks for none of its own
    service.update({"damp": True, "now_at": datetime.fromisoformat("2027-05-25T10:00:00-04:00")})
    context, page = opened(now=datetime.fromisoformat("2027-05-25T10:05:00-04:00"))
    show(page, "51°")
    open_house(page, "House B")
    until(page, "() => /suits/.test(document.querySelector('[data-risk=\"cucumber-downy\"] .np-rk-level')?.textContent)")
    press(page, "risk.cucumber-gray-mold" if page.query_selector('[data-risk="cucumber-gray-mold"]') else "risk.gray-mold")
    press(page, "risk.go")
    press(page, "risk.cucumber-downy")
    says = page.evaluate(RISK)["says"]
    check("in a house of cucumbers, Dehumidify pressed on gray mold is told on downy mildew too", "65°F" in (says or ""), says)
    context.close()
    # the farm model's week (#1014): the move and the air it asks for on the house's page and in its row, with no key; a planted house gets no set point worked out by the page
    service.update({"damp": False, "changes": True, "age": 6, "open": True, "prog_by_house": {"a": {"daysp": 62, "nitsp": 54, "difsp": 54}}, "crop": {"a": {"key": "tomato", "name": "tomatoes", "sun": 1, "sky": "Bright"}}, "now_at": datetime.fromisoformat("2027-06-28T10:00:00-04:00")})
    service["sent"].clear()
    context, page = opened(now=datetime.fromisoformat("2027-06-28T10:05:00-04:00"))
    show(page, "51°")
    page.evaluate("""() => { const A = LRFApp; let book = A.state.plan.lrfNext.waterFeed;
      for (const day of ['2027-06-21', '2027-06-28']) for (const o of LRFCore.units(A.state.engine, 'g-house-a', day).climate.occupants)
        book = LRFWalkLog.plant(book, 'g-house-a', day, { plantingId: o.plantingId, varietyId: o.varietyId, at: day + 'T13:00:00.000Z', headScale: LRFCore.moveCropOf(A.state.engine, o) === 'tomato' ? 1 : 0 });
      A.saveWaterFeed(book, 'A walk'); }""")
    WEEK = "() => { const w = LRFHouseWeek.say(LRFHouseWeek.now('g-house-a')); return { title: w.title, night: Math.round(w.air.night) + '°', day: Math.round(w.air.day) + '°' }; }"
    asks = page.evaluate(WEEK)
    row = until(page, f"() => document.querySelector('.np-ov [data-place=a] .np-ov-move')?.innerText.includes({json.dumps(asks['title'].replace(', on the air', ''))})")
    open_house_controls(page)
    pilot = until(page, "() => !!document.querySelector('.np-hs .cl-pilot')")
    offers = page.evaluate("() => [...document.querySelectorAll('.np-hs [data-hook=climate-suggestion]')].map(e => e.querySelector('span').textContent)")
    leave_controls(page)
    card = page.evaluate("() => { const e = document.querySelector('[data-hook=house-week]'); return e && { text: e.innerText, keys: e.querySelectorAll('button').length }; }")
    check("a planted house shows the farm model's move and its air for the week, offers no set point of the page's own, and nothing is sent",
          row and pilot and card and all(asks[k] in card["text"] for k in asks) and not card["keys"] and offers and not {"Night", "Day"} & set(offers) and not service["sent"], [asks, row, pilot, card, offers, service["sent"]])
    context.close()
    service.update({"changes": False, "age": 5, "open": False, "prog_by_house": {}, "crop": {}, "now_at": datetime.fromisoformat("2027-08-22T10:00:00-04:00")})
    service["damp"] = True
    service["no_hours"] = True
    context, page = opened(now=datetime.fromisoformat("2027-08-22T10:05:00-04:00"))
    show(page, "51°")
    open_house(page)
    until(page, "() => document.querySelector('.np-rk')?.textContent.includes('could not be read')")
    unread = page.evaluate(RISK)["levels"]
    check("with no record of its nights a house's diseases read No reading, never Low", unread["tomato-gray-mold"] == unread["tomato-leaf-mold"] == unread["tomato-septoria"] == "No reading", unread)
    page.evaluate("LRFApp.setFeature('pests', false)")
    until(page, "() => !document.querySelector('.np-rk')")
    check("with Pests and diseases left out the house's page stands without its disease risk", page.locator(".np-hs-grid").count() > 0 and not page.evaluate("/disease risk/i.test(document.querySelector('.np-hs-grid').parentElement.innerText)"))
    page.evaluate("LRFApp.setFeature('pests', true)")
    until(page, "() => !!document.querySelector('.np-rk')")
    # pairs of tanks that last ten days: filled to half five days ago; the second filled nine days after the first; both filled full yesterday
    tanks = page.evaluate("""() => { const A = LRFApp, D = LRFDosatrons; let book = A.state.plan.lrfNext?.waterFeed || {}, n = 0;
      const when = day => ({ at: day + 'T12:00:00.000Z', entered: day + 'T12:00:00.000Z' }), fill = (id, day, more) => { book = D.refill(book, id, { id: () => 'fill' + ++n, ...when(day), ...more }); };
      for (const id of ['half', 'pair', 'full']) {
        book = D.save(book, id, { name: id, formula: 'tomato', water: 'well', tanks: { a: { gallons: 5 }, b: { gallons: 5 } } });
        fill(id, '2027-08-01');
        for (const slot of ['a', 'b']) book = D.empty(book, id, slot, { id: 'out' + ++n, ...when('2027-08-11') });
      }
      fill('half', '2027-08-17', { water: { a: { added: 2.5, byDays: null }, b: { added: 2.5, byDays: null } } });
      fill('pair', '2027-08-12', { slots: ['a'] });
      fill('pair', '2027-08-21', { slots: ['b'] });
      fill('full', '2027-08-21');
      A.saveWaterFeed(book, 'Tanks filled');
      return LRFHouseSections.feeds().filter(f => ['half', 'pair', 'full'].includes(f.d.id)).map(f => [f.d.id, f.say, LRFFeedView.model(f.d).daysToFill]); }""")
    check("a tank is due by its own fill and by what was put in it, on the houses page as on Feed", {t[0]: t[1:] for t in tanks} == {"half": ["Due for a fill", 0], "pair": ["Due for a fill", 0], "full": ["About 9 days left", 9]}, tanks)
    context.close()
    service.update({"damp": False, "no_hours": False, "now_at": None})
    check("no script error", not errors, errors[:4])
    browser.close()
print(json.dumps({"passed": len(passed), "of": len(passed) + len(failed), "failed": failed}, ensure_ascii=False, default=str))
