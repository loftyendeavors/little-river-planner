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
import csv, functools, http.server, json, math, sys, threading
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright

target, shots = Path("/tmp/real/site"), Path("/tmp/real/shots")
backup = None
shots.mkdir(parents=True, exist_ok=True)
FARM_TZ = ZoneInfo("America/New_York")
NOW = datetime.fromisoformat("2027-07-05T07:40:00-04:00")
passed, failed, errors = [], [], []
service = {
    "mode": "",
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
    "season_hot": False,   # the season's days also carry their hours over 90 °F, as the greenhouse service counts them (#1117)
}
PROG = {"dayst": "06:00", "daysp": 62, "nitst": "19:00", "nitsp": 62, "difst": "04:00", "difsp": 62}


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


TEMPS = {"a": 74, "b": 76, "glass": 72}


def seasons():
    """The 2026 record as the service gives a season: the paired days, and its own summary of each."""
    base, n = Path("/home/claude/live") / "docs/data/houses-climate-2026", lambda v: None if v in ("", None) else float(v)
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
for _h in SEASON:
    for _d in SEASON[_h]: _d["date"]="2027"+_d["date"][4:]
WEATHER_DAYS={"2027"+k[4:]:v for k,v in WEATHER_DAYS.items()}


def hot_hours():
    """Each day's hours at 90 °F or over in Houses A and B, from the 2026 hourly record."""
    out = {}
    for r in csv.DictReader(open(Path("/home/claude/live") / "docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv", newline="", encoding="utf-8")):
        key = (r["house"].lower(), "2027"+r["local_date"][4:])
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
    ask = dict(x.split("=") for x in query.split("&") if x)
    body = {}
    if path == "/houses/status":
        body = {"configured": service["mode"] != "apart", "notices": [], "changes": service["changes"]}
    elif path == "/houses/now":
        at = (service["now_at"] or (NOW - timedelta(minutes=service["age"]))).isoformat()
        body = {}
        for h, t in TEMPS.items():
            if h == service["leave"]:
                continue
            p = house_prog(h)
            body[h] = {"name": h, "at": at, "readAt": at, "t": t, "rh": 0 if h == "glass" else 81, "setF": p["daysp"], "heat1": False, "heat2": False, "vent": 0, "cool": [False], "alarm": "NONE", "prog": p, "writes": True, "hold": service["hold"]}
        if service.get("backup"):   # a greenhouse service that counts the backup says so with each reading of A and B (#1133)
            for h in ("a", "b"):
                if h in body:
                    body[h]["backup"] = {"days": {(service["now_at"] or NOW).strftime("%Y-%m-%d"): backup_day(h, 0)}}
        if service["set"]:   # what each controller is set to comes with its reading
            keys = ("h1", "h2", "c1", "c2", "c3", "c4", "vent3", "vent4", "alarm1l", "alarm1h", "hc_delay", "on2auto")
            for h in body:
                body[h]["set"] = {k: v for k, v in settings(h)["set"].items() if k in keys}
    elif path == "/houses/hours":
        ref_day = service["now_at"] or NOW
        today_d = ref_day.strftime("%Y-%m-%d")
        past2_d = (ref_day - timedelta(days=2)).strftime("%Y-%m-%d")
        n = 10 if ask["date"] == today_d else 24 if ask["date"] >= past2_d else 0
        sp = house_prog(ask["house"])["daysp"]
        n = min(n, 8 if ask["date"] == today_d else 24)
        body = []
        for i in range(n):
            r = REC.get(("a" if ask["house"] == "glass" else ask["house"], "2026" + ask["date"][4:], i)); t = float(r["temp_f"]) if r and r["temp_f"] else TEMPS[ask["house"]]; rh = float(r["rh_pct"]) if r and r["rh_pct"] else 78
            body.append({"date": ask["date"], "hour": i, "n": 30, "t": t, "tmin": t - 1, "tmax": t + 1, "rh": rh, "setF": sp, "heatPct": 0, "heat2Pct": 0, "vent": 60 if t > 78 else 0, "coolPct": 0, "outF": t - 7})
    elif path == "/houses/night":
        body = {"date": ask["date"], "complete": True, "lowF": 71, "outLowF": 66, "heaterHours": 0}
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


REC={(r["house"].lower(),r["local_date"],int(r["local_hour"])):r for r in csv.DictReader(open("/home/claude/live/docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv",encoding="utf-8"))}
service["weather"]=make_weather(NOW,6);service["changes"]=True;service["set"]=True;service["open"]=True;service["season_hot"]=True;service["thin"]=True;service["hourly"]={"used":0,"cap":24}
def link(p):
    p.route("**/sync/houses/**",answer);p.evaluate("()=>{LRFApp.linkService=()=>({base:location.origin+'/sync',key:'k',v:1});LRFApp.setFeature('climate',true)}")
