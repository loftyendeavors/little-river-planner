"""What the made-up farm lacks for Scout's look-ups about a house, the weather, picks and water: a stand-in for the greenhouse service
(/sync/houses/*), a few recorded picks, two water zones with last week's runs, and the walks: House A twice, House B once, the tunnel never, all for Sunday, June 27, 2027 at noon.
Used by tests/scout_check.py and tests/scout_live.py. FACTS is what a right answer holds, worked out here and not by the planner."""
import json
import math
from datetime import datetime, timedelta, timezone

EDT = timezone(timedelta(hours=-4))
NOW = datetime(2027, 6, 27, 12, tzinfo=EDT)
MEAN = {"a": 72, "b": 75, "glass": 78}      # °F over a day, warmest at 2 pm and coldest at 2 am but for the hour a door stood open
COLS = ["t", "tempF", "dewF", "skyPct", "popPct", "windMph", "gustMph", "rh"]
WET = "2027-06-28"                           # rain in the afternoon, 70% at most
STATE = {"configured": True, "age": 5, "weather": True, "hour": 12, "changes": False, "calls": []}   # hour: how far June 27 has come; changes: set points can be sent


def hour(house, day, h):
    t = MEAN[house] + 12 * math.cos(2 * math.pi * (h - 14) / 24)
    cold = 6.4 if house == "a" and day == "2027-06-27" and h == 5 else 0
    return {"date": day, "hour": h, "n": 30, "t": round(t, 1), "tmin": round(t - 1 - cold, 1), "tmax": round(t + 1, 1), "rh": 78, "setF": 62, "heatPct": 0, "heat2Pct": 0, "vent": 40, "coolPct": 0, "outF": 66}


GONE = {("b", "2027-06-24"): range(18, 24), ("b", "2027-06-25"): range(0, 5)}   # an evening and a night House B was not read


def hours(house, day):
    end = STATE["hour"] if day == "2027-06-27" else 24 if "2027-06-01" <= day < "2027-06-27" else 0
    return [hour(house, day, h) for h in range(end) if h not in GONE.get((house, day), ())]


def night(house, day):
    eve = (datetime.fromisoformat(day) - timedelta(days=1)).date().isoformat()
    lows = [p["tmin"] for p in hours(house, eve) if p["hour"] >= 17] + [p["tmin"] for p in hours(house, day) if p["hour"] < 7]
    return {"date": day, "complete": True, "hours": 14, "lowF": min(lows), "outLowF": 57, "heaterHours": 1.5} if len(lows) == 14 else {"date": day, "complete": False, "hours": len(lows)}


def weather():
    rows = []
    for i in range(12, 12 + 24 * 7):   # a week by the hour from noon, so its last day is a half
        at = datetime(2027, 6, 27, tzinfo=EDT) + timedelta(hours=i)
        t = 70 + i // 24 + 10 * math.cos(2 * math.pi * (at.hour - 14) / 24)
        rows.append([at.isoformat(), round(t, 1), 58, 40, 70 if at.date().isoformat() == WET and 13 <= at.hour < 18 else 5, 8, 14, 65])
    return {"source": "National Weather Service", "madeAt": (NOW - timedelta(hours=1)).isoformat(), "cols": COLS, "hours": rows, "alerts": []}


def settings(house):
    """What a house is set to, whole, as the service gives it where set points can be sent."""
    vent = {"mode": "OFF", "man": 0, "st": 12, "p1": 7, "p2": 15, "p3": 25, "p4": 50, "p5": 99, "threshold": 1, "openTime": 90, "rainOR": 1, "wind1OR": 1, "wind2OR": 0}
    held = {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "OFF", "offset": 4}, "vent3": vent, "vent4": vent, "alarm1l": 33, "alarm1h": 95, "hc_delay": 5, "on2auto": 10}
    held.update({f"c{i}": {"mode": "OFF", "offset": 24 + i} for i in range(1, 5)})
    return {"house": house, "set": held, "can": ["h1"], "run": [], "guardF": 34, "runs": {}, "kept": {}}


def answer(route):
    path, _, query = route.request.url.split("/sync", 1)[1].partition("?")
    ask = dict(x.split("=") for x in query.split("&") if x)
    STATE["calls"].append(path + ("?" + query if query else ""))
    if path == "/houses/status":
        body = {"configured": STATE["configured"], "notices": [], "changes": STATE["changes"]}
    elif path == "/houses/now":
        at = (NOW.replace(hour=STATE["hour"]) - timedelta(minutes=STATE["age"])).isoformat()
        prog = {"dayst": "06:00", "daysp": 62, "nitst": "18:00", "nitsp": 58, "difst": "04:00", "difsp": 58}
        body = {h: {"name": h, "at": at, "readAt": at, "t": MEAN[h] + 9.6, "rh": 0 if h == "glass" else 71, "setF": 62, "heat1": False, "heat2": False, "vent": 40, "cool": [False], "alarm": "NONE",
                    "prog": prog, "writes": True} for h in MEAN}
    elif path == "/houses/hours":
        body = hours(ask["house"], ask["date"])
    elif path == "/houses/night":
        body = night(ask["house"], ask["date"])
    elif path == "/houses/settings":
        body = settings(ask["house"])
    elif path == "/houses/weather" and STATE["weather"]:
        body = weather()
    else:
        return route.fulfill(status=404, content_type="application/json", body='{"error": "Nothing is served at that address."}')
    return route.fulfill(status=200, content_type="application/json", body=json.dumps(body))


PICKS = [["House A", "2", "2027-06-22", 18.5], ["House A", "2", "2027-06-24", 12.25], ["House B", "1", "2027-06-22", 9], ["House A", "2", "2027-06-15", 7]]
SET_UP = """async picks => {
  const A = LRFApp, E = LRFEngine, W = LRFWaterFeed, eng = A.state.engine;
  A.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 });
  A.setFeature('climate', true);
  A.setFeature('water', true);
  const bed = (garden, n) => eng.plan.beds.find(b => eng.gardenOf(b)?.name === garden && String(b.bed) === n);
  const kept = A.recordHarvests(picks.map(([garden, n, date, marketable], i) => {
    const p = eng.cropsAt(bed(garden, n).id, E.s2d(date))[0].planting, sold = A.harvestProducts(p)[0];
    return { id: 'pick-' + i, plantingId: p.id, thing: sold.thing, unit: sold.unit, date, marketable, culls: 1 };
  }));
  const zone = (id, garden, n, name, station, more) => [id, { id, gardenId: bed(garden, n).gardenId, name, controller: 'Farm', station, beds: [bed(garden, n).id], tawIn: 1.2, refill: 50, inPerHour: 0.45, maxMinutes: 90, startLevel: 70, kc: 1.1, ...more }];
  const zones = Object.fromEntries([zone('za', 'House A', '2', 'House A tomatoes', 1), zone('zn', 'North Field', '2', 'North Field east', 2), zone('zm', 'North Field', '3', 'North Field west', 3)]), reports = {};
  for (let i = 14; i <= 27; i++) for (const id of Object.keys(zones)) {
    const at = '2027-06-' + i + 'T09:00:00.000Z', r = W.run(zones[id], { id: id + i, at, entered: at, elapsed: id === 'za' ? 24 : 30, planned: '', meter: '', status: 'Completed', source: 'Grower observation' });
    reports[r.id] = r;
  }
  // the week of June 21, approved that Monday for two of the three
  const MON = '2027-06-21', days = Array.from({ length: 7 }, (_, i) => ({ date: '2027-06-' + (21 + i), et0In: 0.2, rainIn: i === 2 ? 0.3 : 0, light: 'mixed' }));
  const asOf = E2 => LRFFarmWeek.weekWater(E2, MON, { forecast: { sun: 0.6, days }, clocks: { controllers: [{ name: 'Farm' }] } }).approval;
  const { zones: worked, houses } = asOf(E.create({ ...A.state.plan, lrfNext: { ...A.state.plan.lrfNext, waterFeed: { zones, reports } } }, LRFLibrary));
  const { zm, ...two } = worked;
  // full-size tomatoes Lush two weeks running, which makes a move; peppers Lush once, which waits
  const walked = [['House A', '2027-06-17', 'tomato'], ['House A', '2027-06-25', 'tomato'], ['House B', '2027-06-25', 'pepper']].reduce((book, [name, day, lush]) => {
    const g = eng.plan.gardens.find(x => x.name === name).id;
    return LRFCore.units(eng, g, day).climate.occupants.filter(o => LRFCore.moveCropOf(eng, o)).reduce((b, o) => LRFWalkLog.plant(b, g, day, { plantingId: o.plantingId, varietyId: o.varietyId, headScale: LRFCore.moveCropOf(eng, o) === lush ? 1 : 0, at: day + 'T13:00:00.000Z' }), book);
  }, { zones, reports });
  A.saveWaterFeed(LRFAdviceLog.approveWeek(walked, MON, { zones: two, days, houses, by: 'Farm', at: MON + 'T10:30:00.000Z' }), 'Water for a check');
  return kept;
}"""
FACTS = {
    "lowA": round(night("a", "2027-06-27")["lowF"]),
    "lowB": round(night("b", "2027-06-27")["lowF"]),
    "nowB": round(MEAN["b"] + 9.6),
    "minutesA": 31,        # a day in the approved week, from 24 the week before
    "rain": 70,
    "tuesday": 27.5,       # 18.5 lb and 9 lb
    "week": {"tomato": 30.75, "cucumber": 9},
}


def stand_in(page):
    """Before the page is opened: the service, and nothing let out to the internet."""
    page.route("**/sync/houses/**", answer)


def set_up(page):
    """Once the farm is open."""
    if not page.evaluate(SET_UP, PICKS):
        raise SystemExit("the picks for the check were refused")
    page.evaluate("facts => { window.scoutFacts = facts; }", FACTS)
