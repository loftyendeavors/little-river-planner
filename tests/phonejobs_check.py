"""The page of the next seven days' jobs (js/farmday.js) in a real browser on the made-up farm, on a pretended July 27 with kitchens' orders, a spray and
work done and late: for each of the seven days it holds the jobs that Today and the harvest sheet show, by the same words; and what was put into
the plan as a price, a chef's name or a note is nowhere in it. The page as it stands is taken by the plan's service itself.
usage: python3 -I phonejobs_check.py <app-dir> <repo>
"""
import functools, http.server, json, os, subprocess, sys, threading, uuid
from datetime import date, timedelta
from pathlib import Path
from playwright.sync_api import sync_playwright
target, repo = Path(sys.argv[1]), Path(sys.argv[2])
HERE = Path(__file__).resolve().parent
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors, book = 0, [], [], {"harvest": []}
def check(name, ok, detail=None):
    global passed
    if ok: passed += 1
    else: failed.append(f"{name}: {json.dumps(detail, default=str, ensure_ascii=False)[:900]}")

TODAY, NOW = "2027-07-27", 1816696800000   # Tuesday, 10 am in New York
DAYS = [(date.fromisoformat(TODAY) + timedelta(days=i)).isoformat() for i in range(7)]
FRIDAY = DAYS[3]
CROPS = [("lettuce_head", "Lettuce", "head", 2.75, 105), ("cucumber", "Cucumbers", "lb", 2.25, 24), ("tomato_cherry", "Cherry tomatoes", "lb", 6, 16), ("basil", "Basil", "lb", 12, 3)]
PRICE = {c[0]: (c[2], round(c[3] * 100)) for c in CROPS}
KITCHENS = {"guest": "Marguerite Kitchen", "dune": "Dune House", "north": "Northside Table"}
sheet = lambda id: {"v": 1, "updated": TODAY, "farm": {"name": "Example Farm"}, "restaurant": {"id": id, "name": KITCHENS[id]}, "mondays": ["2027-07-26"], "trays": {"mixes": []},
    "crops": [{"id": i, "kind": "veg", "name": n, "unit": u, "min": 0.5 if u == "lb" else 1, "price": p, "weekly": [cap], "photo": "", "varieties": []} for i, n, u, p, cap in CROPS]}
node = subprocess.Popen(["node", str(HERE / "orders_service.mjs")], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
def ask(**line):
    node.stdin.write(json.dumps({"now": NOW, **line}) + "\n"); node.stdin.flush()
    return json.loads(node.stdout.readline())
ask(setup={k: sheet(k) for k in KITCHENS})
EARLY, LATE, FIRST = {"from": "13:00", "to": "14:00"}, {"from": "15:00", "to": "16:30"}, {"from": "11:00", "to": "12:00"}
got = ask(path="/farm", harvest=[], input={"action": "delivery-save", "revision": ask(path="/farm", input={"action": "list"}, harvest=[])["revision"], "delivery": {"days": [2, 5, 6], "times": [FIRST, EARLY, LATE], "by": "20:00", "before": 0}})
if "error" in got: raise SystemExit("The made-up delivery times were refused: " + got["error"])
def order(kitchen, day, time, *lines):
    got = ask(path="/kitchen", kitchen=kitchen, input={"action": "submit", "id": str(uuid.uuid4()), "day": day, "time": time, "note": "Ring for Marguerite",
              "items": [{"row": r, "variant": "", "unit": PRICE[r][0], "amount": round(n * 1000), "cents": PRICE[r][1]} for r, n in lines]})
    if "error" in got: raise SystemExit("The made-up order was refused: " + got["error"])
order("guest", TODAY, LATE, ("lettuce_head", 40), ("cucumber", 6))
order("guest", FRIDAY, LATE, ("basil", 1))
order("dune", FRIDAY, EARLY, ("lettuce_head", 12), ("basil", 0.5))
# two that nobody has answered yet: one earlier than what is agreed for its day, and one with a day to itself
order("north", FRIDAY, FIRST, ("basil", 0.5))
order("north", DAYS[4], FIRST, ("basil", 0.5))
PRIVATE = ["Marguerite", "Dune House", "Northside", "Corner Bistro", "7.25", "4417", "Maya", "1 minute", "Radiant"]

# into the plan, by the planner's own ways: a note on a job, To dos somebody typed, a walk's finds and its change of the water, a leak, a spray
PUT = """today => {
  const A = LRFApp, K = LRFWalkLog, V = LRFSowView, at = new Date().toISOString(), g = A.state.plan.gardens.find(x => x.id === 'g-house-a'), [bed, other] = A.state.plan.beds.filter(b => b.gardenId === g.id);
  const book = () => A.state.plan.lrfNext?.waterFeed || {}, walk = `${g.id}|${today}`;
  let b = K.task(book(), { id: 'typed-1', text: 'Call the well driller', note: 'Marguerite wants basil at 7.25. The gate code is 4417', gardenId: g.id, date: today, at });
  b = K.task(b, { id: 'typed-2', text: 'Bring the ladder', note: 'Maya has it', bedId: bed.id, gardenId: g.id, due: '2027-07-24', date: '2027-07-20', at });
  b = K.task(b, { id: 'typed-3', text: 'Order more clips', gardenId: g.id, due: '2027-07-29', date: today, at });
  b = K.walkTask(b, { id: `walk|${walk}|find:f1|aphids`, text: 'Treat the aphids', note: 'Maya saw them', gardenId: g.id, bedId: bed.id, date: today, at, from: { walk, key: 'find:f1' } });
  b = K.walkTask(b, { id: `walk|${walk}|drain:tomato|longer`, text: 'Water 1 minute longer', note: 'Tomato', gardenId: g.id, date: today, at, from: { walk, key: 'drain:tomato' } });
  // another of the walk's jobs, in words the grower put in place of the planner's
  b = K.walkTask(b, { id: `walk|${walk}|find:f2|thrips`, text: 'Treat the thrips', note: '', gardenId: g.id, bedId: bed.id, date: today, at, from: { walk, key: 'find:f2' } });
  b = K.task(b, { id: `walk|${walk}|find:f2|thrips`, text: 'Thrips first', gardenId: g.id, bedId: bed.id, date: today, at });
  b = K.task(b, { id: 'typed-4', text: 'Fix the bed label', bedId: other.id, gardenId: g.id, date: today, at });
  // a bed of a house, a bed with a planting out that is late, and the beds the lettuce is picked from, sprayed this morning
  const late = V.standing().find(t => t.id === 'plant' && t.state === 'open' && t.due < today && !t.before && /^Shade House/.test(V.desk.place(t))), places = [bed, V.desk.members(late)[0].r.b, ...V.lettuce].map(x => ({ gardenId: x.gardenId, bedIds: [x.id] }));
  b = LRFPestLog.save(b, { id: 'spray-1', kind: 'spray', day: today, places, product: 'radiant', name: 'Radiant', start: '08:55', end: '09:25', why: 'thrips', rei: 4, phi: 1, by: 'Maya', at });
  A.saveWaterFeed(b, 'Made-up To dos');
  // a crop that failed, with a kitchen still to be told: a job on Today, and a customer's name
  const lost = A.state.plan.plantings.find(p => p.bedId === 'long-rows-5' && A.state.engine.crop(p.cropId).name === 'Summer squash');
  A.commit('Made-up failure', [{ before: lost, after: { ...lost, failed: { on: today, at, tell: [{ id: 'guest', name: 'Marguerite Kitchen' }], words: 'Our squash failed, Marguerite' } } }], { unchecked: true });
  A.noteWork(late.items(), 'Maya: the gate code is 4417');
  V.desk.record([V.standing().find(t => t.due === today && t.state === 'open' && t.sow).key], { date: today });
  return [late.key, [...new Set(places.map(x => A.state.plan.gardens.find(g => g.id === x.gardenId).name))]];
}"""
JOIN = """() => {
  const A = LRFApp, base = location.origin + '/', wait = { chefOrigin: () => base, ordersEnabled: () => true, chefBase: () => 'plan-1', run: async () => {} };
  A.linkService = () => ({ base, key: 'made-up' }); A.sync = () => wait; A.emit('sync');
  return LRFOrders.readBook(A, LRFForecast).then(() => true);
}"""
# a day of Today as it is drawn, every fold open: [{ name, amount, place, state }]
DRAWN = """day => {
  const V = LRFSowView, A = LRFApp, said = el => (el ? el.textContent : '').replace(/\\s+/g, ' ').trim(), out = new Map();
  A.setView('sow'); V.show(day);
  const read = () => { for (const row of document.querySelectorAll('#tkRows [data-line]')) {
    if (row.dataset.next || row.closest('.np-do-next')) continue;
    out.set(row.dataset.line, { id: row.dataset.line, kind: row.dataset.kind || '', name: said(row.querySelector('.np-do-name b')), amount: said(row.querySelector('.np-do-n')), under: said(row.querySelector('.np-do-name small')), state: /done|skipped/.test(row.dataset.state) ? 'done' : 'open', late: /days? late/.test(said(row.querySelector('.np-do-how'))) });
  } };
  read();
  for (const hook of ['tasks-late']) { const key = document.querySelector(`#swWrap [data-hook="${hook}"]`); if (key) { key.click(); read(); key.click(); } }
  // what is done is on the day's photos, each opened for what the job is called
  V.show(day); document.querySelector('#swWrap [data-hook="tasks-done-open"]')?.click();
  for (const id of [...document.querySelectorAll('[data-hook="done-photo"]')].map(x => x.dataset.rec).filter(id => /^(job|house)[|]/.test(id))) {
    const tile = [...document.querySelectorAll('[data-hook="done-photo"]')].find(x => x.dataset.rec === id); tile.click();
    const card = document.querySelector('[data-hook="done-record"]'), key = id.startsWith('job|') ? id.slice(4, id.lastIndexOf('|')) : id.slice(6);
    out.set(key, { id: key, kind: id.startsWith('job|') ? (V.tasks().find(t => t.key === key) || {}).id || '' : 'house', name: card.getAttribute('aria-label'), amount: '', under: said(tile.querySelector('small')), state: 'done', late: false });
  }
  V.show(day);
  return [...out.values()];
}"""

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    page = browser.new_context(viewport={"width": 1440, "height": 900}).new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2027-07-27T14:00:00Z")
    page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    def orders(route):
        body = json.loads(route.request.post_data); book["harvest"] = body["harvest"]
        got = ask(path="/farm", input=body["input"], harvest=body["harvest"])
        route.fulfill(status=got.get("status", 200) if "error" in got else 200, content_type="application/json", body=json.dumps(got))
    page.route("**/orders", orders)
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html"); page.wait_for_function("window.LRFApp && LRFApp.state.ready && LRFApp.state.inventoryRead === 'ready' && window.LRFFarmDay")
    js = page.evaluate
    js(JOIN)
    # the kitchens' orders are approved, as the farm answers them
    for _ in range(3):
        view = ask(path="/farm", input={"action": "list"}, harvest=book["harvest"]); one = next(o for o in view["orders"] if o["state"] == "pending" and o["buyer"] != "north")
        got = ask(path="/farm", harvest=book["harvest"], input={"action": "reserve", "buyer": one["buyer"], "year": "2027", "key": one["key"], "revision": view["revision"], "decisions": ["approve" for _ in one["lines"]], "amounts": [x["requested"] for x in one["lines"]]})
        if "error" in got: raise SystemExit("The made-up order was not approved: " + got["error"])
    js(JOIN); js("LRFSowView.setScope('all')")
    js("day => { LRFSowView.lettuce = LRFHarvestPage.sheetOf(day).ordered.filter(x => x.name === 'Lettuce').flatMap(x => x.plantings.map(p => p.bed)); }", TODAY)
    late_key, sprayed = js(PUT, TODAY)
    # one crop of today's is picked, on the harvest sheet
    js("day => { LRFApp.setView('pick'); LRFHarvestPage.setDay(day); }", TODAY)
    page.locator('#pickWrap [data-line^="cucumber|"]').first.click(); page.locator('#pickWrap [data-hook="pick-save"]').click()
    page.wait_for_function("LRFApp.harvestEntries().length > 0")
    before = js("JSON.stringify(LRFApp.state.plan)"); shown = js("JSON.stringify(LRFSowView.where())")
    got = js("LRFFarmDay.read()")
    check("making the page changes neither the plan nor what is on screen", js("JSON.stringify(LRFApp.state.plan)") == before and js("JSON.stringify(LRFSowView.where())") == shown)
    check("the page names today and the six days after it", [d["day"] for d in got["days"]] == DAYS and got["made"].startswith("2027-07-27T14:"), got["made"])
    of = dict(zip(DAYS, [d["jobs"] for d in got["days"]]))

    GARDENS = sorted(js("LRFApp.state.plan.gardens.map(g => [g.name, g.type])"), key=lambda g: -len(g[0]))
    def as_page(row):
        """What the page must say of a line that Today draws."""
        name = "Greenhouse job" if "|drain:" in row["id"] else row["name"]
        return name, "" if row["state"] == "done" else row["amount"]
    for day in DAYS:
        drawn = js(DRAWN, day); tell = [r for r in drawn if r["id"].startswith("tell|")]; drawn = [r for r in drawn if r not in tell]; jobs = [j for j in of[day] if not j["name"].startswith("Pick ")]
        if day == TODAY: check("a kitchen still to be told is a job on Today and not on the page", [r["name"] for r in tell] == ["Tell Marguerite Kitchen"] and not [j for j in jobs if j["name"].startswith("Tell ")], [tell, [j["name"] for j in jobs][:20]])
        says = lambda j: (j["name"], "" if j["state"] == "done" else f'{j["n"]} {j["unit"]}'.strip())
        check(f"{day}: the same jobs and amounts as Today", sorted(map(says, jobs)) == sorted(map(as_page, drawn)), [sorted(set(map(says, jobs)) ^ set(map(as_page, drawn)))[:12], len(jobs), len(drawn)])
        kinds = lambda rows: [sorted(n for n, s in rows if s == kind) for kind in ("late", "done")]
        mine, theirs = kinds([(j["name"], j["state"]) for j in jobs]), kinds([(as_page(r)[0], "done" if r["state"] == "done" else "late" if r["late"] else "todo") for r in drawn])
        check(f"{day}: the same ones late and done", mine == theirs, [sorted(set(mine[k]) ^ set(theirs[k])) for k in (0, 1)] + [[len(x) for x in mine + theirs]])
        places = [(r["name"], r["under"]) for r in drawn if r["kind"] != "live"]
        off = [j for j in jobs if j["state"] != "done" and j["name"] != "Greenhouse job" and j["place"] != "Live trays" and not any(n == j["name"] and u.endswith(j["place"].split(", keep out")[0]) for n, u in places)]
        bench = {r["name"] for r in drawn if r["kind"] in ("plugs", "rockwool", "potup", "harden")}
        check(f"{day}: at the same places, and what is done at the bench at the nursery", not [j for j in off if j["place"] != "Nursery" or j["name"] not in bench] and (day != TODAY or any(j["place"] == "Nursery" for j in off)), off[:5])
        # a crop by its name on Today; a roof by the garden the job is in, and a sowing or potting up is at the bench
        roof = lambda r: True if r["kind"] in ("plugs", "rockwool", "live", "potup") else False if r["kind"] == "harden" else next((t != "field" for g, t in GARDENS if f", {g}" in f', {r["under"]}'), None)
        told = lambda r: [j for j in jobs if (j["name"], j["state"] == "done") == (as_page(r)[0], False)]
        off = [r for r in drawn if r["state"] != "done" and r["kind"] not in ("house", "out") and not any(j["crop"] in r["under"] or j["crop"] in r["name"] for j in told(r))]
        check(f"{day}: each with its crop", not off, off[:5])
        off = [r for r in drawn if r["state"] != "done" and roof(r) is not None and not any(j.get("inside") is roof(r) for j in told(r))]
        check(f"{day}: and whether it is under a roof", not off and {roof(r) for r in drawn} >= ({True, False} if day == TODAY else set()), [(r, [j.get("inside") for j in told(r)]) for r in off[:5]])
        js("day => { LRFApp.setView('pick'); LRFHarvestPage.setDay(day); }", day)
        sheet_lines = js("""day => { const say = el => el ? el.textContent.replace(/\\s+/g, ' ').trim() : ''; return LRFHarvestPage.sheetOf(day).asked ? [...document.querySelectorAll('#pickWrap [data-line]')].map(r => say(r)) : []; }""", day)
        picks = [j for j in of[day] if j["name"].startswith("Pick ")]
        check(f"{day}: what the kitchens asked for, as the harvest sheet lists it", len(picks) == len(sheet_lines) and all(any(j["name"][5:] in line and (not j["n"] or j["n"] in line) for line in sheet_lines) for j in picks), [picks, sheet_lines])
    first = of[TODAY]
    check("late ones come first, each with the day it was due, and done ones last", [j["state"] for j in first] == sorted((j["state"] for j in first), key=["late", "todo", "done"].index) and all(j["since"] < TODAY for j in first if j["state"] == "late") and all("since" not in j for j in first if j["state"] != "late"))
    check("the day has every kind of job in it, or this shows nothing", {j["state"] for j in first} == {"late", "todo", "done"} and any(j["name"] == "Pick Cucumber (trellised)" and j["state"] == "done" for j in first) and any(j["name"] == "Treat the aphids" for j in first) and {j["name"] for j in of[FRIDAY] if j["name"].startswith("Pick ")} == {"Pick Lettuce", "Pick Basil"}, [j for j in first + of[FRIDAY] if j["name"].startswith("Pick")] + [sorted({j["state"] for j in first})])
    name = js("k => LRFToday.nameOf(LRFSowView.tasks().find(t => t.key === k))", late_key)
    out = [j for j in first if "keep out until 1:25 pm on Jul 27" in j["place"]]
    check("a job in a sprayed bed says until when to keep out, and one elsewhere does not", any(j["name"] == name for j in out) and all(any(g in j["place"] for g in sprayed) for j in out) and not any("keep out" in j["place"] for j in of[DAYS[1]]), [name, sprayed, out[:6]])
    mine = {j["name"]: "keep out until 1:25 pm on Jul 27" in j["place"] for j in first}
    check("a To do or a walk's job in that bed says so too, and one that names only the house, but not one in the bed beside it", [mine.get(n) for n in ("Treat the aphids", "Thrips first", "Bring the ladder", "Call the well driller", "Fix the bed label")] == [True, True, True, True, False], [j for j in first if j["name"] in ("Treat the aphids", "Bring the ladder", "Call the well driller", "Fix the bed label")])
    check("a To do of a coming day is on that day", [d for d in DAYS if any(j["name"] == "Order more clips" for j in of[d])] == ["2027-07-29"], [[j["name"] for j in of[d][:6]] for d in DAYS])
    lettuce = [j for j in first if j["name"] == "Pick Lettuce"]
    check("a crop that may not be picked yet says so in place of its amount, and is not the next job", lettuce and all(not j["n"] and "pick before Jul 29" in j["place"] and [x["state"] for x in first].index("done") - 1 >= first.index(j) > min(i for i, x in enumerate(first) if x["state"] == "todo") for j in lettuce), lettuce)
    text = json.dumps(got, ensure_ascii=False)
    there = json.dumps(json.loads(before), ensure_ascii=False)
    check("the private words are in the plan or the order book, or this shows nothing", all(w in there or w in json.dumps(ask(path="/farm", input={"action": "list"}, harvest=book["harvest"]), ensure_ascii=False) for w in PRIVATE), [w for w in PRIVATE if w not in there])
    check("a price, a chef's name, a note, what was sprayed and how a clock is set are nowhere on it", not [w for w in PRIVATE if w.lower() in text.lower()], [w for w in PRIVATE if w.lower() in text.lower()])
    fields = {k for d in got["days"] for j in d["jobs"] for k in j}
    check("a job holds nothing but what it is named to hold", fields == {"name", "n", "unit", "place", "state", "since", "due", "crop", "by", "inside"} and {k for d in got["days"] for k in d} == {"day", "out", "jobs"}, fields)
    check("the hour of a day's first agreed delivery is on it, not that of a request, and stands on what is still to be picked for that day", {d["day"]: d["out"] for d in got["days"] if "out" in d} == {TODAY: "15:00", FRIDAY: "13:00"} and all(j.get("by") == (None if j["state"] == "done" or not j["name"].startswith("Pick ") else {TODAY: "15:00", FRIDAY: "13:00"}[day]) for day in DAYS for j in of[day]), [d.get("out") for d in got["days"]])
    SERVICE = """import { isDeepStrictEqual } from 'node:util'; import worker from '%s/worker/lrf-plan-sync.js'; import { fakeBucket } from '%s/tools/fake_r2.mjs';
      const page = await new Response(process.stdin).text(), env = { PLAN: fakeBucket().bucket, SYNC_KEY: 'x' }, ask = (path, method, token, body, more = {}) => worker.fetch(new Request('https://s.example/' + path, { method, body, headers: { origin: 'http://localhost', ...(token ? { authorization: 'Bearer ' + token } : {}), ...more } }), env);
      Date.now = () => Date.parse(JSON.parse(page).made) + 1000; const { token } = await (await ask('login', 'POST', '', '{"key":"x"}')).json(), { etag } = (await (await ask('plan', 'PUT', token, 'PLAN', { 'x-lrf-base': 'none', 'x-lrf-meta': encodeURIComponent('{"savedAt":"2027-07-27"}') })).json()).plan;
      const { key } = await (await ask('farmday', 'POST', token)).json(), put = await ask('farmday/record', 'PUT', token, page, { 'x-lrf-base': etag }); console.log(put.status, isDeepStrictEqual(JSON.parse(page), JSON.parse(await (await env.PLAN.get('farmday/record')).text())), page.length);
      const told = await (await worker.fetch(new Request('https://s.example/farmday/mcp', { method: 'POST', headers: { authorization: 'Bearer ' + key }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'farm_day', arguments: { day: JSON.parse(page).days[1].day } } }) }), env)).json(); console.log(JSON.stringify(told.result.structuredContent?.days[0] ?? null));""".replace("%s", repo.resolve().as_uri())
    took = subprocess.run(["node", "--input-type=module", "-e", SERVICE], input=json.dumps(got, ensure_ascii=False, separators=(",", ":")), capture_output=True, text=True, cwd=repo)
    check("the plan's service takes the page as it stands, and keeps all of it", took.stdout.startswith("200 true"), took.stdout + took.stderr[-300:])
    # the planner stays shut overnight: what Claude is given of the next day, from the page of today, is what the planner itself says once that day has come
    morning = json.loads((took.stdout.split("\n") + [""])[1] or "null") or {"late": None, "left": None, "jobs": []}   # a page that is refused was told of above
    page.clock.set_system_time("2027-07-28T10:00:00Z")
    jobs = js("LRFFarmDay.read().days[0]")["jobs"]; state = {(j["name"], j["place"].split(", keep out")[0]): j["state"] for j in jobs}
    late, left = [sum(j["state"] in kinds for j in jobs) for kinds in (("late",), ("late", "todo"))]
    # a sowing never done leaves Today two weeks after its day: one that does so overnight is on Claude's list until the planner is opened
    gone = js("([a, b]) => { const n = day => LRFTodayMissed.split(LRFSowView.tasks(), day).gone.size; return n(b) - n(a); }", DAYS[:2])
    check("the next morning, from today's page, the same jobs are late and to do as in the planner by then", js("LRFApp.today()") == DAYS[1] and [morning["late"], morning["left"]] == [late + gone, left + gone] and all(state.get((j["name"], j["place"].split(", keep out")[0])) == j["state"] for j in morning["jobs"]), [js("LRFApp.today()"), gone, morning["late"], late, morning["left"], left, [j for j in morning["jobs"] if state.get((j["name"], j["place"].split(", keep out")[0])) != j["state"]][:6]])
    browser.close()
node.kill()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "errors": errors[:4]}, ensure_ascii=False))
sys.stdout.flush(); os._exit(1 if failed or errors else 0)
