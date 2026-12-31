"""Today (js/today.js) in a real browser on the made-up farm, on a pretended May 5 with a few jobs due and many late, at WIDTH wide:
the day's open jobs are listed, a total narrows the list, the ring records and gives back, a job's card records the seed that was typed,
keeps a note, skips and puts off; a day with nothing due lists the next jobs; the week is one press away.
usage: python3 -I today_check.py <app-dir> <shots-dir>     env: WIDTH=1707
"""
import functools, http.server, json, os, sys, threading
from datetime import date, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1707"))
shots.mkdir(parents=True, exist_ok=True)
PHONE = WIDTH < 700
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors = 0, [], []
def check(name, ok, detail=None):
    global passed
    if ok: passed += 1
    else: failed.append(f"{name}: {json.dumps(detail, default=str)[:600]}")

PRE = """const A = LRFApp, S = A.state, V = LRFSowView, open = t => t.state === 'open' || t.state === 'part', now = A.today(), rows = () => [...document.querySelectorAll('#tkRows [data-line]')],
  keys = () => rows().filter(r => !r.dataset.next && r.dataset.kind !== 'house' && (r.dataset.state === 'open' || r.dataset.state === 'part')).map(r => r.dataset.line).sort(), job = k => V.tasks().find(t => t.key === k);"""

def run(page):
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    hook = lambda name, inside="": page.locator(f'{inside} [data-hook="{name}"]')
    line = lambda key: f'#tkRows [data-line={json.dumps(key)}]'
    settle = lambda: page.wait_for_timeout(450)
    def press(name, inside=""):
        hook(name, inside).first.click()
        settle()
    def plan(): return js("return JSON.stringify(S.plan.plantings);")
    def undo_all():
        js("while (S.undo.length) A.undo();")
        settle()

    page.evaluate("LRFApp.setView('sow')")
    settle()
    page.screenshot(path=str(shots / f"today-{WIDTH}.png"))
    start = plan()
    day = js("return { shown: keys(), due: V.standing().filter(t => open(t) && t.due === now).map(t => t.key).sort(), late: V.standing().filter(t => open(t) && !t.before && t.due < now).length };")
    check("the page opens on every job due today that is still to do", day["shown"] == day["due"] and len(day["due"]) > 3, day)

    press("tasks-late")
    check("the late total shows every late job, and nothing else", js("return keys().length;") == day["late"] and js("return keys().every(k => job(k).due < now);"), day["late"])
    press("tasks-late")
    check("pressed again, the whole day is back", js("return keys();") == day["due"])

    # the ring: recorded today at once, and given back
    first = day["due"][0]
    press("tasks-tick", line(first))
    page.wait_for_timeout(700)
    did = js("const t = job(arg); return { state: t.state, on: t.on, now, listed: keys().includes(arg) };", first)
    check("a press on a job's ring records it as done today, and it leaves the open jobs", did["state"] == "done" and did["on"] == did["now"] and not did["listed"], did)
    press("tasks-done-open")
    page.evaluate("key => [...document.querySelectorAll('[data-hook=\"done-photo\"]')].find(x => x.dataset.rec.startsWith(`job|${key}|`)).click()", first)
    press("done-back")
    js("V.show(now);")
    settle()
    check("Take back on the done job's photo puts it back among the open ones", js("return job(arg).state;", first) == "open" and first in js("return keys();"))
    undo_all()

    # a watering alone, with no job done and nothing picked
    lone = lambda: js("const l = document.querySelector('[data-hook=\"tasks-done-open\"]'); l?.click(); const seen = [...document.querySelectorAll('[data-hook=\"done-photo\"]')].map(x => x.dataset.rec.split('|')[0]); V.show(now); return { line: !!l, seen };")
    check("with nothing recorded today there is no line to the day's photos", not lone()["line"])
    js("""const bed = S.plan.beds[0], zone = { id: 'z-lone', gardenId: bed.gardenId, beds: [bed.id], name: 'Zone 1' }, at = now + 'T12:00:00.000Z';
      const b = { ...(S.plan.lrfNext?.waterFeed || {}) }; b.zones = { ...(b.zones || {}), 'z-lone': zone };
      A.saveWaterFeed(LRFWaterFeed.put(b, 'reports', LRFWaterFeed.run(zone, { id: 'lone-1', at, entered: at, elapsed: 45, status: 'Completed', source: 'Grower observation' })), 'Watering');""")
    settle()
    seen = lone()
    check("a watering alone brings the line to the day's photos, with the watering in them", seen["line"] and seen["seen"] == ["water"], seen)

    # an amount put right on its photo, saved, and given back by the photo's own Undo
    js("""const ok = S.plan.plantings.some(p => { const g = A.harvestProducts(p)?.[0]; return g && g.unit === 'lb' && A.recordHarvest({ id: 'lone-2', plantingId: p.id, date: now, thing: g.thing, unit: g.unit, marketable: 12, culls: 0 }); });
      if (!ok) throw Error('no harvest');""")
    settle()
    PICKED = "return A.harvestEntries().filter(x => x.date === now).map(x => [x.marketable, x.culls]);"
    WATERED = "return LRFWaterFeed.groups(S.plan.lrfNext.waterFeed, 'run').filter(g => LRFGardenWater.dayOfRun(S.engine, g) === now).map(g => g.elapsed ?? g.chosen.elapsed);"
    for kind, was, to, read in (("pick", 12, 9, PICKED), ("water", 45, 35, WATERED)):
        js("V.show(now);"); press("tasks-done-open"); before = js(read)
        page.locator(f'[data-hook="done-photo"][data-rec^="{kind}|"]').first.click(); settle()
        box = hook("done-n"); shown = box.input_value(); box.fill(str(to)); press("done-save"); after = js(read)
        press("done-undo"); again = js(read)
        want = lambda n: [[n, 0]] if kind == "pick" else [n]
        check(f"a {'harvest' if kind == 'pick' else 'watering'} put right on its photo counts once, by the new amount, and Undo there gives the first back",
              shown == str(was) and before == want(was) and after == want(to) and again == want(was), [shown, before, after, again])
    js("V.show(now);")
    undo_all()

    # a job's card: the seed that was typed is the seed that comes off stock
    sow = js("""const t = V.standing().find(t => t.due === now && open(t) && t.sow && t.items().length === 1 && t.line.unit === 'seeds' && t.line.amount > 20); return t && { key: t.key, id: t.items()[0].id, planned: t.line.amount };""")
    check("a sowing of seed is due, for the card's check", sow)
    if sow:
        used = lambda: js("const p = S.engine.planting(arg); return ((p.workflow || {}).seedUse || []).filter(u => !u.reversed).reduce((n, u) => n + u.quantity, 0);", sow["id"])
        press("tasks-open", line(sow["key"]))
        press("tasks-card-more")
        page.locator('[data-hook="tasks-note"]').fill("Thin seed, sown by hand")
        page.locator('[data-hook="tasks-seed-input"]').click()   # the press that leaves the note is not lost
        page.keyboard.press("Control+a")
        page.keyboard.type("-5")
        check("an amount that is no amount cannot be recorded", hook("tasks-card-done").is_disabled())
        page.keyboard.press("Control+a")
        page.keyboard.type("11")
        page.screenshot(path=str(shots / f"card-{WIDTH}.png"))
        press("tasks-card-done")
        page.wait_for_timeout(700)
        rec = js("const t = job(arg.key); return { state: t.state, note: JSON.stringify(S.engine.planting(arg.id)).includes('Thin seed, sown by hand'), card: !!document.querySelector('[data-hook=\"tasks-card\"]') };", sow)
        check("the card records the sowing with the 11 seeds typed and keeps the note", rec["state"] == "done" and rec["note"] and used() == 11, [rec, used(), sow])
        check("the card closes once its job is recorded", not rec["card"])
        undo_all()
        press("tasks-open", line(sow["key"]))
        press("tasks-card-more")
        press("tasks-skip")
        check("Skip leaves the job out of the day, with nothing recorded as done", js("return job(arg).state;", sow["key"]) == "skipped" and used() == 0 and sow["key"] not in js("return keys();"))
        undo_all()

    # put off through the card: a day that changes only the job is one press, a day that moves the next crop asks first
    GOES = "return V.tasks().some(t => t.due === arg.to && t.items().some(i => arg.ids.includes(i.id)));"
    IN = "return arg.moves.map(id => LRFEngine.d2s(S.engine.occupancyFrom(S.engine.planting(id), S.engine.calc(S.engine.planting(id)))));"
    a_day = page.locator('[data-hook="put-off-day"]')
    quiet = js("""const to = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(now), 1));
      for (const t of V.standing().filter(t => t.due === now && open(t))) { const f = V.desk.offCheck([t.key], to); if (f.ok && f.quiet) return { key: t.key, to, ids: t.items().map(i => i.id) }; } return null;""")
    check("a job of the day can go to tomorrow with nothing else changing, for the check of putting off", quiet)
    if quiet:
        press("tasks-open", line(quiet["key"]))
        a_day.first.click(); settle()
        check("a day that moves nothing else puts the job off in one press", js(GOES, quiet) and quiet["key"] not in js("return keys();") and not hook("put-off-card").count(), quiet)
        undo_all()
    tight = js("""for (const t of V.standing().filter(t => t.due === now && open(t))) for (let i = 1; i < 15; i++) { const to = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(now), i)), f = V.desk.offCheck([t.key], to);
      if (f.ok && f.after.length) return { key: t.key, to, ids: t.items().map(i => i.id), moves: f.after.map(x => x.id), will: f.after.map(x => x.into.now) }; } return null;""")
    check("a job of the day has a crop after it in the bed, for the check of putting off", tight)
    if tight:
        was = js(IN, tight)
        press("tasks-open", line(tight["key"]))
        press("put-off-pick")
        page.locator(f'[data-hook="put-off-card"] [data-day="{tight["to"]}"]').click(); settle()
        check("a day that moves the next crop asks before anything is saved", hook("put-off-go").count() == 1 and plan() == start)
        press("put-off-go")
        check("a yes puts the job off and moves the crops after it to the days that were shown", js(GOES, tight) and js(IN, tight) == tight["will"] != was, tight)
        page.evaluate("LRFApp.undo()"); settle()
        check("one Undo takes both moves back", plan() == start and js(IN, tight) == was)
        undo_all()
    # several late jobs put off together, asked for while the card of one of them is open
    both = js("""const D = V.desk, late = V.standing().filter(t => t.due <= now && t.due > '2027-05-01' && open(t)), to = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(now), 6));
      for (const a of late.filter(t => t.due === now)) for (const b of late) if (a !== b) { const f = D.offCheck([a.key, b.key], to); if (f.ok && f.after.length) return { keys: [a.key, b.key], to, ids: [a, b].map(t => t.items().map(i => i.id)), after: f.after.map(x => x.id), will: f.after.map(x => x.into.now) }; } return null;""")
    check("two jobs together have a crop after them, for the check of putting them off", both)
    if both:
        ask = lambda: (js("LRFTodayPutOff.press(arg.keys, arg.to, true);", both), settle())
        press("tasks-open", line(both["keys"][0]))
        ask()
        asked = hook("put-off-go").count()
        page.keyboard.press("Escape"); settle()
        check("late jobs asked together take the place of the open card, and Escape lets go of the question", asked == 1 and not hook("put-off-card").count() and plan() == start, asked)
        ask()
        press("put-off-go")
        check("a yes puts both off and moves the crops after them", all(js(GOES, {"to": both["to"], "ids": ids}) for ids in both["ids"]) and js(IN, {"moves": both["after"]}) == both["will"], both)
        page.evaluate("LRFApp.undo()"); settle()
        check("and one Undo takes all of it back", plan() == start)
    check("Undo has given back the plan as it was", plan() == start)

    # a job of last Monday's farm walk, a leak found on it and a To do with no day (May 5 is a Wednesday; the walk was April 26)
    js("""const K = LRFWalkLog, bed = S.plan.beds[0], g = bed.gardenId, at = '2027-04-26T12:00:00Z', zone = { id: 'z-walk', gardenId: g, beds: [bed.id], name: 'Zone 1' };
      let b = { ...(S.plan.lrfNext?.waterFeed || {}) }; b.zones = { ...(b.zones || {}), 'z-walk': zone };
      b = K.walkTask(b, { id: 'walk-lean', text: 'Lean and lower', gardenId: g, bedId: bed.id, date: '2027-04-26', from: { walk: g + '|2027-04-26', key: 'work:lean:tomato' }, at });
      b = K.leak(b, g, '2027-05-03', { id: 'leak-1', zoneId: 'z-walk', bedId: bed.id, spot: K.SPOTS[0], kind: 'tape', result: 'found', at: '2027-05-03T12:00:00Z' });
      b = K.task(b, { id: 'own-1', text: 'Fix the door latch', gardenId: g, date: '2027-04-01', at });
      A.saveWaterFeed(b, 'Farm walk');""")
    settle()
    ASKED = "return LRFWalkJobs.dueJobs(S.plan.lrfNext.waterFeed, S.plan.beds[0].gardenId, '2027-05-10').map(t => t.id).sort();"
    farm = js("return rows().filter(r => r.dataset.kind === 'house').map(r => [r.dataset.line, r.innerText.replace(/\\s+/g, ' ')]);")
    late = {k: "late" in v for k, v in farm}
    check("a walk's job, a leak and a To do of a house are on today's list; only the job of the week before is late", late == {"walk-lean": True, "leak-1": False, "own-1": False}, farm)
    check("each says the house it is in", all(js("return A.state.engine.gardenOf(S.plan.beds[0]).name;") in v for _, v in farm), farm)
    check("the next walk would ask about the open job", "walk-lean" in js(ASKED), js(ASKED))
    press("tasks-house-tick", line("walk-lean"))
    check("ticked here, the next walk does not ask", "walk-lean" not in js(ASKED), js(ASKED))
    js("A.undo();")
    settle()
    check("one Undo, and it asks again", "walk-lean" in js(ASKED), js(ASKED))
    press("tasks-house-tick", line("leak-1"))
    check("a leak ticked here is mended", js("return LRFWalkLog.walks(S.plan.lrfNext.waterFeed).some(w => w.leaks?.['leak-1']?.fixedOn || w.leaks?.['leak-1']?.fixedAt);"))
    undo_all()

    # a day with nothing due lists what comes next
    free = js("""const days = new Set(V.standing().filter(open).map(t => t.due)); for (let i = 1; i < 40; i++) { const k = LRFEngine.d2s(LRFEngine.addDays(LRFEngine.s2d(now), i)); if (!days.has(k)) return k; } return null;""")
    js("V.show(arg);", free)
    settle()
    nxt = js("return { own: keys(), next: rows().filter(r => r.dataset.next).map(r => r.dataset.due), want: V.standing().filter(t => open(t) && t.due > arg).map(t => t.due).sort() };", free)
    check("a day with nothing due says so and lists the next jobs in order", nxt["own"] == [] and len(nxt["next"]) > 0 and nxt["next"] == nxt["want"][:len(nxt["next"])] and "Nothing is planned" in page.locator("#tkRows").inner_text(), [free, nxt["next"], nxt["want"][:8]])
    js("V.show(now);")
    settle()

    if PHONE:
        press("tasks-open", line(first))
        box = js("const r = document.querySelector('[data-hook=\"tasks-card\"]').getBoundingClientRect(); return [r.left, r.right, r.bottom, innerWidth, innerHeight, r.top];")
        check("on a phone a job's card stands whole at the foot of the screen", box[0] >= 0 and box[1] <= box[3] and abs(box[2] - box[4]) < 2 and box[5] >= 0, box)
        press("tasks-card-close")
        check("its cross closes it", hook("tasks-card").count() == 0)
        press("tasks-mode")
    else: page.locator('#pageDrawer [data-page="week"]').click(); settle()
    check("the whole week is one press away", js("return V.where().day;") is None and page.locator("#swWrap " + ('[data-hook="tasks-week-day"]' if PHONE else ".tk-list")).count() >= (1 if PHONE else 2))
    check("Record harvest is there on the whole week too", page.locator('#swWrap [data-act="harvest"]').is_visible())
    check("nothing runs off the side", js("return document.documentElement.scrollWidth <= innerWidth + 1;"))

def service(asked, low=48, alerts=()):
    """A stand-in greenhouse service: three houses, House B the furthest over the point where it opens, and a night as low as `low` to come. Keeps what was asked of it."""
    at = "2027-05-05T13:55:00Z"
    vent = {"mode": "5-STEP", "man": 0, "st": 12, "p1": 7, "p2": 15, "p3": 25, "p4": 50, "p5": 99}
    kept = {"h1": {"mode": "AUTO", "offset": 2}, "h2": {"mode": "AUTO", "offset": 4}, "vent3": vent, "vent4": vent, "alarm1l": 33, "alarm1h": 95, **{f"c{i}": {"mode": "OFF", "offset": 25} for i in range(1, 5)}}
    prog = {"dayst": "06:00", "daysp": 68, "nitst": "18:00", "nitsp": 62, "difst": "04:00", "difsp": 62}
    now = {k: {"name": k, "at": at, "readAt": at, "t": t, "rh": 70, "setF": 68, "heat1": False, "heat2": False, "vent": 15, "cool": [False], "alarm": "NONE", "prog": prog, "writes": True, "hold": False, "set": kept} for k, t in {"a": 75, "b": 86, "glass": 74}.items()}
    def answer(route):
        path = route.request.url.split("/sync", 1)[1].split("?")[0]
        asked.append([route.request.method, path])
        hours = [[f"2027-05-0{5 + i // 24}T{i % 24:02d}:00:00-04:00", low + (15 if 8 <= i % 24 < 20 else 0), 10, 10, 5, 6, 10, 60] for i in range(72)]
        weather = {"source": "NWS", "madeAt": at, "readAt": at, "cols": ["t", "tempF", "dewF", "skyPct", "popPct", "windMph", "gustMph", "rh"], "hours": hours, "alerts": list(alerts)}
        body = {"configured": True, "notices": [], "changes": False} if path.endswith("status") else weather if path.endswith("weather") else now if path.endswith("now") else [] if path.endswith("hours") else {}
        route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    return answer

def cards(page):
    """What stands beside the jobs: the houses by the last reading, and the week's picking by the forecast and the harvest records."""
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    asked = []
    page.route("**/sync/houses/**", service(asked))
    js("A.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 }); A.setFeature('climate', false); A.setView('map'); A.setView('sow');")
    page.wait_for_timeout(500)
    check("with Climate off no house is shown and none is asked for", page.locator('[data-hook="today-houses"]').count() == 0 and asked == [], asked)
    js("A.setFeature('climate', true); A.setView('map'); A.setView('sow');")
    page.wait_for_timeout(900)
    card = page.locator('[data-hook="today-houses"]')
    check("with Climate on the warmest house over its range is on the dial, and the others under it", card.count() == 1 and card.get_attribute("data-house") == "b" and "86°" in card.inner_text() and sorted(js("return [...document.querySelectorAll('[data-hook=\"today-house\"]')].map(r => r.dataset.house);")) == ["a", "glass"], card.count() and card.inner_text())
    check("Today only reads the houses", all(m == "GET" for m, _ in asked), asked)
    if not PHONE:
        js("""const C = LRFClimateView, was = window.wasToday = C.forToday, at = i => Date.now() - (23 - i * 2) * 36e5;
          C.forToday = () => { const g = was(); g.houses.find(x => x.id === 'a').day = Array.from({ length: 12 }, (_, i) => ({ ms: at(i), v: i === 5 ? 98 : 60 + i })); return g; };
          A.setView('map'); A.setView('sow');""")
        page.wait_for_timeout(300)
        said = js("return [...document.querySelectorAll('.np-day-hill')].map(x => x.getAttribute('aria-label'));")
        check("a house read only every two hours still has its day, with its true high and low", len(said) == 1 and "60° to 98°" in said[0], said)
        js("LRFClimateView.forToday = window.wasToday; A.setView('map'); A.setView('sow');")
        page.wait_for_timeout(300)
    page.screenshot(path=str(shots / f"cards-{WIDTH}.png"), full_page=True)

    want = """const F = LRFForecast, a = LRFTrays.monday(now), m = F.kept(A.seenEngine(), { year: 2027 }), from = LRFEngine.s2d(a), to = LRFEngine.addDays(from, 6);
      return m.rows.filter(r => r.group !== 'micro').map(r => [LRFUI.cropName(r.name), F.spanSupply(m, A.seenEngine(), r.key, from, to).picking]).filter(r => r[1] >= 0.5);"""
    plan, shown = dict(js(want)), js("return [...document.querySelectorAll('[data-hook=\"today-picking\"] div > p > b')].map(b => b.textContent);")
    check("the picking card names crops the forecast has for this week, and stays away in a week with none", all(n in plan for n in shown) and bool(shown) == bool(plan), [plan, shown])
    if card.count():
        name = page.locator('[data-hook="today-house"] b').first.inner_text()
        page.locator('[data-hook="today-house"]').first.click()
        page.wait_for_timeout(900)
        opened = js("return [...document.querySelectorAll('[data-hook=climate-house-page] :is(h1, h2)')].map(x => x.innerText);")
        check("a press on a house opens its own page under Climate", len(opened) > 0 and name in opened[0], [name, opened])

def rest(page):
    """Rest of the farm: what is short by the order sheet's own sum, the finds still open, and a tab that says how many cards ask for something."""
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    js("""const K = LRFWalkLog, bed = S.plan.beds[0], at = '2027-05-03T12:00:00Z', code = Object.keys(LRFCore.PROBLEMS).find(c => !K.NOT_ASKED_AGAIN.includes(c));
      A.setView('sow'); V.show(now); A.saveWaterFeed(K.problem(S.plan.lrfNext?.waterFeed || {}, bed.gardenId, '2027-05-03', { id: 'find-1', code, bedId: bed.id, severity: 'few', spot: K.SPOTS[0], at }), 'Farm walk');""")
    page.wait_for_timeout(400)
    if not PHONE:
        page.locator('#pageDrawer [data-page="farm"]').click()
        page.wait_for_timeout(400)
    page.screenshot(path=str(shots / f"farm-{WIDTH}.png"), full_page=True)
    words = page.locator('[data-hook="farm-page"], [data-hook="farm-lines"]').inner_text()
    check("a find of the walk that is still open is named", js("return LRFCore.PROBLEMS[Object.keys(LRFCore.PROBLEMS).find(c => !LRFWalkLog.NOT_ASKED_AGAIN.includes(c))].label;") in words, words)
    short = js("""const stock = A.stockNow(), by = new Map(LRFSeedLib.required(S.engine, { today: now, inventory: A.inventoryNow() }).rows.map(r => [r.variety?.id, r]));
      return [...document.querySelectorAll('[data-hook="farm-seed"]')].map(b => { const r = by.get(b.dataset.variety), has = stock[r.key] || {}; return r.toSow > (has.onHand || 0) + (has.onOrder || 0); });""")
    check("every variety on the seed card is one the order sheet is short of", all(short) and (PHONE or len(short) > 0), short)
    if not PHONE:
        said = page.locator('[data-hook="farm-page"] .np-rest-beds h3').inner_text()
        js("A.setView('map');")
        page.wait_for_function("LRFMapPage.say() && LRFMapPage.view() && LRFEngine.d2s(LRFMapPage.day()) === LRFApp.today()")
        there = js("return LRFMapPage.say().open(LRFMapPage.view().day);")
        check("as many beds are open here as on the Map that day", there > 0 and said == f"{there} beds are open", [said, there])
        js("A.setView('sow');")
        page.locator('#pageDrawer [data-page="week"]').click()
        page.wait_for_timeout(300)
        check("and the whole week is one press from there", js("return V.where().day;") is None and page.locator('[data-hook="farm-page"]').count() == 0)

def screens(page):
    """One page on four screens: a card that leaves a smaller screen is on Rest of the farm, and a large one has every card and the week to come."""
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    titles = lambda where: page.locator(where).evaluate_all("list => list.map(x => x.closest('section').getAttribute('aria-label') || x.textContent)")   # a card's own name: a title says less on a narrow screen
    js("A.setView('sow'); V.show(now);")
    page.set_viewport_size({"width": 1194, "height": 834})
    page.wait_for_timeout(500)
    day = titles('.np-farm-col h3')
    page.locator('#pageDrawer [data-page="farm"]').click()
    page.wait_for_timeout(300)
    rest = titles('[data-hook="farm-page"] h3')
    check("a tablet has one card beside the jobs, and nothing runs off its side", len(day) == 1 and js("return document.documentElement.scrollWidth;") <= 1194, day)
    page.set_viewport_size({"width": 2560, "height": 1300})
    page.wait_for_timeout(500)
    wide = titles('.np-farm-col h3')
    check("a large screen has every card of both pages, but for the weeks ahead", set(day) | set(rest) - {'Coming up'} == set(wide), [day, rest, wide])
    due = js("""const E = LRFEngine, a = E.d2s(E.addDays(E.s2d(LRFTrays.monday(now)), 7)), z = E.d2s(E.addDays(E.s2d(a), 6));
      return [V.standing().filter(t => (t.state === 'open' || t.state === 'part') && t.due >= a && t.due <= z).length, document.querySelectorAll('[data-hook="tasks-next-week"] [data-line]').length];""")
    check("and every job of the week to come under the day's", due[0] == due[1] and due[0] > 0, due)
    page.clock.set_fixed_time("2027-09-22T10:00:00-04:00")
    js("A.setView('sow'); V.show(now);")
    for width in (1400, 1440):
        page.set_viewport_size({"width": width, "height": 844})
        page.wait_for_timeout(300)
        over = js("const w = document.querySelector('#swWrap'); return w.scrollWidth - w.clientWidth;")
        check(f"the longest date and every key of Today run off no side of a laptop {width} wide", over <= 0, over)
    page.clock.set_fixed_time("2027-05-05T10:00:00-04:00")
    js("A.setView('sow'); V.show(now);")
    page.set_viewport_size({"width": WIDTH, "height": 844})
    page.wait_for_timeout(500)

def arrange(page):
    """Which cards stand on the day: a card put away is on Rest of the farm, three stand at the most, and the choice is there when the page is opened again."""
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    day = lambda: js("return [...document.querySelectorAll('.np-farm-col h3')].map(x => x.textContent);")
    js("A.setView('sow'); V.show(now);")
    page.wait_for_timeout(300)
    before = day()
    page.locator('[data-hook="arrange-open"]').click()
    first = page.locator('.np-arr-card').first.get_attribute('data-card')
    page.locator('.np-arr-card').first.get_by_role('button', name="Put away").click()
    page.get_by_role('button', name="Cancel").click()
    check("Cancel leaves the day as it was", day() == before, [before, day()])
    page.locator('[data-hook="arrange-open"]').click()
    page.locator(f'.np-arr-card[data-card="{first}"]').get_by_role('button', name="Put away").click()
    page.locator('[data-hook="arrange-row"][data-card="seed"]').drag_to(page.locator('[data-hook="arrange-slot"]').first)
    page.wait_for_timeout(200)
    check("a card dragged to the day stands there", page.locator('.np-arr-card[data-card="seed"]').count() == 1)
    for _ in range(3):
        key = page.locator('[data-hook="arrange-row"] button:not([disabled])')
        if key.count(): key.first.click()
    check("no more than three stand on the day", page.locator('.np-arr-card').count() == 3 and page.locator('[data-hook="arrange-row"] button:not([disabled])').count() == 0)
    page.locator('[data-hook="arrange-save"]').click()
    there = day()
    page.locator('#pageDrawer [data-page="farm"]').click()
    page.wait_for_timeout(300)
    away = page.locator('[data-hook="farm-page"] h3').all_inner_texts()
    check("no card is on both pages or on neither", len(there) == 3 and not set(there) & set(away) and set(before) <= set(there) | set(away), [before, there, away])
    page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.ready && (LRFApp.state.inventoryRead === 'ready' || !!LRFApp.state.plan.seedInventory)")
    js("A.setView('sow'); V.show(now);")
    page.wait_for_timeout(300)
    check("the choice is there when the page is opened again", day() == there, [there, day()])
    js("localStorage.removeItem('lrf-next:today-cards');")

def night(page):
    """A night that freezes has a card of its own, with every house over the lowest outside; a milder one has none."""
    card, seen = page.locator('[data-hook="today-night"]'), []
    for low in (48, 20):
        page.reload()
        page.wait_for_function("window.LRFApp && LRFApp.state.ready")
        page.route("**/sync/houses/**", service([], low))
        page.evaluate("LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 }); LRFApp.setFeature('climate', true); LRFApp.setView('map'); LRFApp.setView('sow');")
        page.wait_for_timeout(1200)
        seen.append(card.all_inner_texts())
    check("a freezing night shows every house over the lowest outside, and a mild one is not shown", seen[0] == [] and len(seen[1]) == 1 and all(w in seen[1][0] for w in ("House A", "House B", "Glass GH", "20°")), seen)

def storm(page):
    """A wind warning at the greenhouses leads the day, with the vents it asks to be shut, and "Not today" puts it away here and on Climate."""
    at = lambda h: f"2027-05-05T{h:02d}:00:00-04:00"
    alerts = [{"event": "High Wind Warning", "from": at(9), "to": at(18), "text": "Southwest winds 30 to 40 mph with gusts up to 65 mph expected."}, {"event": "Coastal Flood Advisory", "from": at(11), "to": at(17), "text": "Up to one foot of inundation."}]
    page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    page.route("**/sync/houses/**", service([], alerts=alerts))
    page.evaluate("LRFApp.linkService = () => ({ base: location.origin + '/sync', key: 'made-up', v: 1 }); LRFApp.setFeature('climate', true); LRFApp.setView('map'); LRFApp.setView('sow');")
    lead = page.locator('[data-hook="today-lead"]')
    lead.wait_for()
    said = lead.inner_text()
    lead.locator('[data-hook="today-lead-away"]').click()
    page.wait_for_function("() => !document.querySelector('[data-hook=today-lead]')")
    page.evaluate("LRFSowView.openPage('climate')")
    page.wait_for_selector('#climateView [data-at="back"]')
    check("a storm leads Today as it leads Climate, both notices in one, and is put away on both at once", "65 mph" in said and "vents open" in said and "Coastal Flood Advisory" in said, said)
    count = lambda: page.evaluate("LRFPanels.settled().then(() => [+document.querySelector('#settleBadge b').textContent, LRFPanels.looseEnds(false).find(r => r.key === 'climate')?.n || 0])")
    before = count()
    if WIDTH < 700:
        page.locator('[data-at="part.yes"]').click()
    listed = page.locator('[data-hook="climate-need"]').count()
    page.locator('[data-hook="climate-need"][data-look="hot"] button').first.click()
    after = count()
    check("Loose ends in the bar counts what Climate lists, and one fewer once the storm is ticked there", before[1] == listed > 0 and after == [before[0] - 1, before[1] - 1], [before, listed, after])


def missed(page):
    """A sowing more than two weeks late is no job of today: it stands in one line, whose window drops it, moves it or records it, with an Undo there."""
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    row, window, said = page.locator('.np-missed-row'), page.locator('[data-hook="tasks-missed-window"]'), page.locator('.np-missed-said')
    def key(words, at=0):
        row.nth(at).get_by_role("button", name=words).click()
        page.wait_for_timeout(300)
    def undo():
        said.get_by_role("button", name="Undo").click()
        page.wait_for_timeout(300)
    left = lambda: js("return { plantings: S.plan.plantings.length, window: document.querySelectorAll('.np-missed-row').length, line: +(document.querySelector('.np-missed-n') || { textContent: 0 }).textContent };")
    js("while (S.undo.length) A.undo(); V.show(now);")
    page.wait_for_timeout(300)
    asked = js("""const late = V.tasks().filter(t => t.sow && open(t) && !t.before && LRFEngine.dayDiff(LRFEngine.s2d(now), LRFEngine.s2d(t.due)) > 14 && !t.items().some(i => S.engine.planting(i.id).liveTray));
      const ids = new Set(late.flatMap(t => t.items().map(i => i.id))), all = V.standing();
      return { n: late.length, listed: late.filter(t => keys().includes(t.key)).length, waiting: all.filter(t => open(t) && t.items().length && t.items().every(i => ids.has(i.id))).length, recent: all.filter(t => t.sow && open(t) && !t.before && t.due < now).length };""")
    first = left()
    check("sowings over two weeks late leave the jobs with the work that waits for them, and one line counts them; a later one is a late job still", asked["n"] > 3 and first["line"] == asked["n"] and asked["listed"] == asked["waiting"] == 0 and asked["recent"] > 0, [asked, first])
    # the printed week lists what the page lists, and a planting that was picked was sown whether or not it was ticked
    paper = js("""const m = V.desk.page().missed, was = LRFTodayMissed.wait, late = () => { const el = LRFPaper.lay(host => LRFWeekSheet.draw(host, 'week', [now])); return [...el.querySelectorAll('[data-hook="week-row"][data-day="late"]')]; };
      const named = rows => rows.flatMap(r => [...r.querySelectorAll('[data-hook="week-line"]')]).flatMap(x => x.textContent.split(', ')).length;
      const mine = late(), short = named(mine), said = mine.some(r => r.textContent.includes(`${m.length} sowings over two weeks late are not listed here`));
      LRFTodayMissed.wait = 1e4; const whole = named(late()); LRFTodayMissed.wait = was;
      LRFTodayMissed.split([], now); V.show(now);
      return { short, whole, said, n: m.length };""")
    check("the printed week leaves them out and says how many", paper["said"] and paper["short"] < paper["whole"], paper)
    # what was picked was sown: a harvest with nothing ticked takes the sowing and the work before it off the page, and Undo brings them back;
    # clearing the bed is work after a harvest, so it alone may stand as late from then on
    held = js("""const jobs = id => V.tasks().filter(t => open(t) && t.id !== 'out' && t.id !== 'move' && t.items().some(i => i.id === id)).map(t => t.id), said = () => ({ line: V.desk.page().missed.length, late: V.standing().filter(t => open(t) && t.due < now).map(t => `${t.id} ${t.key}`) });
      for (const t of V.desk.page().missed.filter(t => t.items().length === 1)) {
        const id = t.items()[0].id, p = S.engine.planting(id), g = A.harvestProducts(p)[0], before = { jobs: jobs(id), ...said() };
        if (!g || before.jobs.length < 2 || !A.recordHarvest({ id: 'was-sown', plantingId: id, date: now, thing: g.thing, unit: g.unit, marketable: 8, culls: 0 })) continue;
        const after = { jobs: jobs(id), ...said() }, seed = V.laterSowing(S.engine.planting(id));
        A.undo();
        const back = { jobs: jobs(id), ...said() }, fresh = after.late.filter(x => !before.late.includes(x)).map(x => x.split(' ')[0]);
        return { before: { ...before, late: before.late.length }, after: { ...after, late: after.late.length }, fresh, back: { ...back, late: back.late.length }, seed: seed && { max: seed.max, by: seed.by, kind: seed.byKind }, now };
      }
      return null;""")
    check("a harvest of a sowing never ticked takes it off the line, and none of its work comes back as late", held and held["after"]["jobs"] == [] and held["after"]["line"] == held["before"]["line"] - 1 and set(held["fresh"]) <= {"out", "move"}, held)
    check("the seed of that sowing can still be taken off stock, on no day after the harvest", held and held["seed"] == {"max": held["now"], "by": held["now"], "kind": "harvest"}, held)
    check("Undo of the harvest brings the sowing and its work back", held and held["back"] == held["before"], held)
    page.locator('[data-hook="tasks-missed-line"]').click()
    page.wait_for_timeout(300)
    check("the line opens every one of them", left()["window"] == asked["n"], left())
    # "Drop All" takes the sowings that have a later one, so a later one that is late itself is none
    later = js("""return [...document.querySelectorAll('.np-missed-row')].map(r => (r.querySelector('p').innerText.match(/next sowing (\\w+ \\d+)/i) || [])[1]).filter(Boolean).map(x => [x, LRFEngine.d2s(new Date(`${x} ${now.slice(0, 4)}`)) >= now]);""")
    check("a next sowing named there is still to come", len(later) > 0 and all(ok for _, ok in later), later)
    key("Drop")
    dropped = left()
    check("Drop takes the sowing out of the plan and leaves the window open on the rest", dropped["plantings"] < first["plantings"] and dropped["window"] == dropped["line"] == asked["n"] - 1 and window.is_visible(), [first, dropped])
    undo()
    check("its Undo is in the window, and brings it back", left() == {**first, "window": asked["n"]}, left())
    key("Move")
    page.locator('.np-missed-row [data-hook="put-off-pick"]').click()
    page.wait_for_timeout(300)
    check("Pick a day opens its days in the window", page.locator('.np-missed-row [data-hook="put-off-day"]:not([disabled])').count() > 5, page.locator('.np-missed-row').first.inner_text())
    key("Move")
    key("Move")
    fits = page.locator('.np-missed-row .np-off-key[data-day][data-shut="false"]')
    days = fits.count()
    if days: fits.first.click()
    page.wait_for_timeout(300)
    go = page.locator('.np-missed-row [data-hook="put-off-go"]')
    if go.count(): go.click()
    page.wait_for_timeout(300)
    moved = left()
    check("a day pressed there moves the sowing, which is a job again", days == 0 or (moved["window"] == asked["n"] - 1 and moved["plantings"] == first["plantings"]), [days, moved, page.locator('.np-missed-row').first.inner_text()])
    if days: undo()
    # sown after all: its ring asks the day, and still asks it when the page is drawn again for another device's change
    row.first.locator('.np-ring').click()
    page.wait_for_timeout(300)
    page.evaluate("LRFSowView.render()")
    page.wait_for_timeout(200)
    asks = page.locator('#tkPop').is_visible()
    if asks: page.locator('#tkPop .tk-quick button').first.click()
    page.wait_for_timeout(300)
    check("a sowing's ring asks when it was done, keeps asking while the page is drawn again, and takes it off the line", asks and left()["line"] == asked["n"] - 1, [asks, left()])
    js("while (S.undo.length) A.undo();")
    page.locator('[data-hook="tasks-missed-line"]').click()
    page.wait_for_timeout(300)
    # all of them gone: the window closes, and the Undo is on the page
    js("const m = V.desk.page().missed; A.removePlantings([...new Set(m.flatMap(t => t.items().map(i => i.id)))], 'all');")
    page.wait_for_timeout(400)
    gone = [window.count(), page.locator('[data-hook="tasks-missed-line"]').count()]
    page.locator('[data-hook="toast-action"]').click()
    page.wait_for_timeout(400)
    check("with none left the window and the line are gone, and Undo on the page brings both sowings and line back", gone == [0, 0] and left() == {**first, "window": 0}, [gone, left()])
    js("while (S.undo.length) A.undo();")

def winter(page):
    """Before the year's first picking the crops that run out lead the day once the last day to sow is near, each with the bed that fills its weeks, and their key opens Successions on that crop."""
    page.clock.set_fixed_time("2027-01-11T10:00:00-05:00")
    page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    sow = page.evaluate("""() => { const A = LRFApp, eng = A.state.engine;   // a bed is only offered on a yield of the grower's own
      for (const c of A.state.plan.crops || eng.plan.crops) { const cell = eng.harvestFor(c.id).cells.field; if (cell && cell.by === 'default' && cell.value > 0) A.setYield('crops', c.id, 'field', cell.value, 'Yield'); }
      A.setView('sow');
      return new Promise(done => { const look = () => { const { rows, work } = LRFWeeksToFill.now(() => {}); if (work) return setTimeout(look, 50); const [g] = [...rows.values()].map(x => x[0]).sort((a, b) => LRFWeeksToFill.bySowing(rows)(a.row, b.row)); done(g.offer && LRFEngine.d2s(g.offer.sow)); }; look(); }); }""")
    day = lambda n: (date.fromisoformat(sow) - timedelta(days=n)).isoformat() + "T10:00:00-05:00"
    leads = []
    for before in (30, 10):
        page.clock.set_fixed_time(day(before))
        page.evaluate("LRFSowView.show(LRFApp.today())")
        page.evaluate("() => new Promise(done => { const look = () => (LRFWeeksToFill.now(() => {}).work ? setTimeout(look, 50) : requestAnimationFrame(done)); look(); })")
        leads.append(page.locator('[data-hook="today-runout"]').count())
    check("a crop that runs out waits on Rest of the farm until its last day to sow is near, and then leads the day", leads == [0, 1], [sow, leads])
    card = page.locator('[data-hook="today-runout"]')
    # after a change to the plan the beds are found a moment after the page is drawn: the card is drawn again then, and the job under the grower's finger isn't
    page.evaluate("""() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(() => {
      LRFApp.undo(); LRFApp.redo();
      LRFSowView.render();
      for (const el of document.querySelectorAll('#tkRows, .np-runout')) el.dataset.before = '1';
      done(); })))""")
    page.wait_for_selector('.np-runout:not([data-before])')
    check("the crops that run out get their beds without the jobs being drawn again", page.locator('#tkRows').get_attribute('data-before') == '1')
    gap = page.evaluate("() => { const { rows } = LRFWeeksToFill.now(() => {}), [g] = [...rows.values()].map(x => x[0]).sort((a, b) => LRFWeeksToFill.bySowing(rows)(a.row, b.row)); return g.offer && { crop: g.row.cropId, from: LRFEngine.d2s(g.from), bed: String(g.offer.bed.bed), variety: LRFApp.state.engine.variety(g.offer.varietyId).name }; }")
    said = card.inner_text() if card.count() else ''
    check("the first crop to sow for empty weeks is on the day, with its variety and bed", gap and card.get_attribute("data-crop") == gap["crop"] and gap["variety"] in said and gap["bed"] in said, [gap, said])
    page.locator('[data-hook="runout-plan"]').click()
    page.wait_for_timeout(600)
    there = page.evaluate("() => { const { D } = LRFSuccessions.state; return [D.cropId, D.from]; }")
    check("its key opens Successions on that crop and its first empty week", there == [gap["crop"], gap["from"]], [gap, there])

def lowered(page):
    """Leaning and lowering: the walk asks, two of six rows are pressed, four stay on Today until they are done there."""
    walk, house = page.locator('[data-hook="walk"]'), "g-house-a"
    hook = lambda name: walk.locator(f'[data-hook="{name}"]')
    row = page.locator(f'#tkRows [data-line="lower|{house}"][data-state="open"]')
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    kept = lambda: js("return LRFWalkLog.walks(S.plan.lrfNext.waterFeed, arg).filter(w => w.lowered).map(w => [w.date, Object.keys(w.lowered).sort()]);", house)
    head = lambda: walk.locator(".np-walk-words h1").last.inner_text()
    def at(day):
        page.clock.set_fixed_time(f"2027-07-{day}T10:00:00-04:00")
        js("A.setView('map'); A.setView('sow'); V.show(now);")
        page.wait_for_timeout(400)
    def go(target, wait=450):
        target.click()
        page.wait_for_timeout(wait)
    at("05")
    # Carry on opens at the first question not passed: every page before this one is
    js("""let b = S.plan.lrfNext?.waterFeed || {}; for (const id of ['look:tomato', 'look:cherry', 'signs:tomato', 'signs:cherry', 'stem', 'leaks', 'mid', 'soil', 'new']) b = LRFWalkLog.page(b, arg, now, id, now + 'T12:00:00Z');
      A.saveWaterFeed(b, 'Walked so far');""", house)
    check("before the walk has asked, nothing about lowering is on Today", row.count() == 0)
    js("LRFWalkView.open(arg);", house)
    page.wait_for_timeout(400)   # a page that has just come takes no press
    go(walk.locator(f'.np-walk-house[data-garden="{house}"] [data-hook="walk-house"]'))
    page.screenshot(path=str(shots / f"lower-{WIDTH}.png"))
    keys = [b.strip() for b in walk.locator(".np-walk-keys button").all_inner_texts()]
    check("the walk asks with a picture and three keys", head() == "Leaned and lowered?" and sorted(keys) == ["Not today", "Only some rows", "Yes, all 6 rows"] and js("const i = document.querySelector('.np-walk-cover'); return i.naturalWidth > 0;"), [head(), keys])
    go(hook("walk-lower-some"))
    strips = hook("walk-lower-row")
    pictures = strips.locator("i").evaluate_all("list => list.map(i => /lower-(\\w+)/.exec(i.style.backgroundImage)?.[1])")
    check("each row is a strip of the picture, a bed of cherry tomatoes with the cherry picture, and nothing is saved before a row is touched", pictures == ["full"] * 4 + ["cherry"] * 2 and hook("walk-next").is_disabled(), pictures)
    fits = walk.evaluate("d => [...d.querySelectorAll('.np-walk-keys button, [data-hook=walk-lower-row]')].every(b => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight && r.height >= 44; })")
    for i in (0, 4): go(strips.nth(i), 60)
    page.screenshot(path=str(shots / f"lower-rows-{WIDTH}.png"))
    check("a touched row is marked as done, and every row and key is within reach", fits and [s == "true" for s in strips.evaluate_all("list => list.map(b => b.ariaPressed)")] == [True, False, False, False, True, False] and head() == "2 of 6 rows", head())
    go(hook("walk-next"))
    two = kept()
    check("only the rows touched are saved as done that day", two == [["2027-07-05", ["house-a-1|1", "house-a-4|1"]]], two)
    go(hook("walk-close"))
    check("the four left are on Today", row.count() == 1 and "4 of 6 rows left" in row.inner_text(), row.all_inner_texts())
    at("06")
    check("and still there the next day, never late", row.count() == 1 and "4 of 6 rows left" in row.inner_text() and "late" not in row.inner_text(), row.all_inner_texts())
    go(row.locator('[data-hook="tasks-house-tick"]'))
    go(hook("walk-lower-not"))
    check("its ring opens the question, and Not today leaves the job open", walk.count() == 0 and row.count() == 1 and kept() == two, kept())
    go(row.locator('[data-hook="tasks-house-open"]'))
    check("asked again, it is for the rows left", hook("walk-next").inner_text() == "Yes, the other 4 rows", hook("walk-next").inner_text())
    go(hook("walk-next"))
    rest = kept()
    check("Yes there does the rest, today, and the job is off the list", len(rest) == 2 and rest[1][0] == "2027-07-06" and len(rest[1][1]) == 4 and row.count() == 0 and walk.count() == 0, rest)
    go(page.locator('[data-hook="tasks-done-open"]'))
    go(page.locator(f'[data-rec="house|lower|{house}"]'))
    go(page.locator('[data-hook="done-record"] [data-act="house"]'))
    said = walk.locator(".np-walk-words").last.inner_text()
    check("the finished job tells the rows done today from the ones done the day before", "4 rows today" in said and "2 rows 1 day ago" in said, said)
    go(hook("walk-next"))
    js("A.undo(); V.show(A.today());")
    page.wait_for_timeout(400)
    check("one Undo, and the four rows are back", kept() == two and row.count() == 1, kept())

def from_map(page):
    """Where a job goes is looked at on the Map, and one key there comes back to the job, in the week it was in; done meanwhile, to the next open one."""
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    week, field, back = "2027-04-19", "2027-06-14", page.locator('[data-hook="map-to-job"]')
    where = lambda: js("return { ...V.where(), view: S.view, on: document.activeElement.closest('[data-line], [data-card]')?.dataset.line };")
    page.clock.set_fixed_time("2027-04-12T10:00:00-04:00")
    js("A.setView('map'); A.setView('sow');")
    job = js("return V.standing().find(t => t.sow && t.due === arg[0] && t.line.members.some(m => LRFEngine.d2s(m.r.field) === arg[1])).key;", [week, field])
    def leave():
        js("arg[1] ? V.show(arg[0]) : V.showWeek(arg[0]);", [week, PHONE])
        page.wait_for_timeout(300)
        page.locator(f'#swWrap [data-line={json.dumps(job)}] [data-hook="tasks-open"]').first.click()
        page.locator('#swWrap [data-act="map"]').first.click()
        back.wait_for()
    leave()
    check("a job's place opens on the Map on the day it is planted out", js("return [S.view, LRFEngine.d2s(S.date)];") == ["map", field])
    page.screenshot(path=str(shots / f"from-job-{WIDTH}.png"))
    back.click()
    here = where()
    check("one key comes back to that job, open, in the week it was left in", [here["view"], here["week"], here["open"], here["on"]] == ["sow", week, job, job], here)
    leave()
    js("A.recordWork(job(arg).items(), { date: now, follow: true });", job)
    back.click()
    here = where()
    check("a job done meanwhile is not opened: the keyboard is on another open job of that week", here["week"] == week and here["open"] is None and here["on"] not in (None, job) and js("return open(job(arg));", here["on"]), here)
    js("A.undo();")
    leave()
    js("A.setView('sow');")
    check("Today opened from the bar is today, as ever", where()["day"] == "2027-04-12", where())
    js("A.setView('map'); A.select({ type: 'bed', id: S.plan.plantings[0].bedId });")
    page.wait_for_timeout(400)
    check("and the way back is gone with the visit", page.locator('[data-hook="map-drawer"] header').count() == 1 and back.count() == 0)
    js("A.setView('sow');")

with sync_playwright() as pw:
    browser = as_typed(pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"]))
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 844}, is_mobile=PHONE, has_touch=PHONE, reduced_motion="reduce", timezone_id="America/New_York")
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append((e.stack or str(e))[:300]))
    page.clock.set_fixed_time("2027-05-05T10:00:00-04:00")
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html")
    page.wait_for_function("window.LRFApp && LRFApp.state.ready && (LRFApp.state.inventoryRead === 'ready' || !!LRFApp.state.plan.seedInventory)")
    try:
        run(page)
        rest(page)
        cards(page)
        if not PHONE:
            screens(page)
            arrange(page)
        night(page)
        storm(page)
        lowered(page)
        missed(page)
        winter(page)
        from_map(page)
    except Exception as e: check("the check ran to its end", False, repr(e)[:500])
    check("no error on the page", not errors, errors[:4])
    browser.close()
server.shutdown()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed}))
sys.exit(1 if failed else 0)
