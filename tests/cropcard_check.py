"""The crop card (#1123) in a real browser, by what a grower does with it.
Each pull (when, how long it is picked, its length in the bed, a drip line) and each typed figure (rows, spacings, drip lines)
saves what it says and nothing else, and one Undo gives the plan back. A pull into another crop is not saved; one booked twice
already can still be changed where that is made no worse. A pressed bed
shows what stands in it on the map's day, else its open ground, else what comes next. What is to settle is walked first to
last, one mend undone, and the map's day given back. By keyboard: a day, a spacing, a drip line, the growing space. A sentence
typed to Scout is tried and saved only on Keep. A window only reading has nothing to pull or type.
A box emptied or under one, a press of the length grip and a pull that ends where it began save nothing. A day whose work is
recorded has no press and no pull. Containers, equal shares of a bed, and an opening's variety and length are typed on the card.
Record harvest on the card of a crop being picked opens the window on that planting, also where two in the bed read the same.
Every subject is found on the plan the page was given.
usage: python3 -I cropcard_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1707, STOP_AT_FAIL=1
"""
import datetime, functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import full_planner
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1707")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if not ok:
        failed.append(name)
        if STOP: finish()
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)

CARD = '[data-hook="gc"]'
def cell(key): return f'{CARD} [data-cell="{key}"]'
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, eng = S.engine;"
       "const hook = n => document.querySelector('[data-hook=\"' + n + '\"]');"
       "const read = p => { const r = eng.calc(p); return r; };"
       "const plan = () => JSON.stringify(S.plan.plantings);"
       "const one = id => S.plan.plantings.find(p => p.id === id);")
# a planting in a soil bed that can be moved two weeks either way without meeting anything, with drip lines to pull
FIND = """const soil = S.plan.plantings.filter(p => {
  const r = read(p);
  if (!r || !eng.isSoilBed(r.b) || p.failed || p.established || eng.isPerennial(r.c) || !(r.harvestDays > 20) || p.bedLayout) return false;
  if (r.physicalLength < 8 || eng.conflicts(p, r).length || eng.dateWarnings(p, r).length) return false;
  return [-14, 14].every(n => { const q = { ...p, date: E.d2s(E.addDays(E.s2d(p.date), n)) }; delete q.sowOn; const y = eng.calc(q); return y && !eng.conflicts(q, y).length; });
});
const tp = soil.filter(p => read(p).c.method === 'TP' && read(p).rows === 2);
const best = tp.find(p => read(p).physicalLength < read(p).cap - 1) || soil.find(p => read(p).physicalLength < read(p).cap - 1) || tp[0] || soil[0];
return best ? best.id : null;"""


# two plantings of one crop, variety and start in one bed, on a day both are being picked: the pair a name alone can't tell apart
TWINS = """const seen = new Map();
for (const p of S.plan.plantings) {
  const r = read(p);
  if (!r || p.failed || !eng.isSoilBed(r.b) || (eng.removalOf(p, r) || {}).actual || !A.harvestProducts(p).length) continue;
  const key = [p.cropId, p.varietyId, p.bedId, +r.field].join('|'), other = seen.get(key);
  if (other) return { ids: [other, p.id], day: E.d2s(r.first) };
  seen.set(key, p.id);
}
return null;"""


def harvest_from_card(browser, twins, width):
    """A picking recorded from the crop's card, on the day the twins are first picked."""
    context = browser.new_context(viewport={"width": width, "height": 860}, reduced_motion="reduce", timezone_id="America/New_York")
    page = context.new_page()
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    page.clock.install(time=datetime.datetime.fromisoformat(twins["day"] + "T17:00:00+00:00"))
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.engine", timeout=60000)
    full_planner(page)
    js = lambda body, arg=None: page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)
    key, box = page.locator(f'{CARD} [data-hook="gc-pick"]'), page.locator("dialog.pick-sheet[open]")
    entries = lambda: js("return A.harvestEntries().map(x => [x.plantingId, x.date, x.marketable])")
    place, amount = box.get_by_label("Harvest planting"), box.get_by_label("Marketable quantity")

    def card(ident):
        js("A.setView('timeline'); A.select(null); A.select({ type: 'planting', id: arg }); if (LRFTimelineCard.more) LRFTimelineCard.more()", ident)
        page.locator(CARD).first.wait_for()

    one, other = twins["ids"]
    for ident in (one, other):
        card(ident)
        key.click()
        at = [place.input_value(), box.get_by_label("Harvest date").input_value()]
        check(f"at {width} one press on the card opens the harvest on that planting, today", at == [ident, twins["day"]], [at, ident])
        amount.fill("3")
        box.locator('[data-hook="pick-save"]').click()
        box.wait_for(state="detached")
    check(f"at {width} two that read the same each keep their own harvest", entries() == [[one, twins["day"], 3], [other, twins["day"], 3]], entries())
    js("A.undo()")
    check(f"at {width} one Undo takes back the last of them alone", entries() == [[one, twins["day"], 3]], entries())
    card(one)
    key.click()
    amount.fill("5")
    place.select_option(other)
    check(f"at {width} an amount typed for one planting is not carried to another", amount.input_value() == "" and box.locator('[data-hook="pick-save"]').is_disabled(), amount.input_value())
    page.keyboard.press("Escape")
    # still picked after its last planned day, while others are ready and stand first in the window's list
    late = js("""const today = E.s2d(A.today()), rows = S.plan.plantings.map(p => [p, read(p)]).filter(([p, r]) => r && !p.failed && A.harvestProducts(p).length);
      const old = rows.find(([p, r]) => eng.isSoilBed(r.b) && r.last < today && E.addDays(r.last, 14) >= today && !(eng.removalOf(p, r) || {}).actual);
      return old && rows.some(([, r]) => r.first <= today && r.last >= today) ? old[0].id : null;""")
    if late:
        card(late)
        key.click()
    check(f"at {width} a crop past its last planned picking still opens on itself", bool(late) and place.input_value() == late, late)
    page.keyboard.press("Escape")
    # a crop given up has nothing more to pick
    js("A.markFailed(arg, E.d2s(E.addDays(E.s2d(A.today()), -1)))", other)
    card(other)
    check(f"at {width} a crop marked failed offers no harvest", key.count() == 0 and bool(js("return one(arg).failed", other)))
    context.close()


def run(pw):
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": WIDTH, "height": 960}, reduced_motion="reduce")
    page = context.new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    js = lambda body, arg=None: page.evaluate("(arg) => { %s %s }" % (PRE, body), arg)

    def load(p):
        p.goto(url)
        p.wait_for_function("window.LRFApp && LRFApp.state.engine", timeout=60000)
        if backup:
            p.set_input_files("#restoreFile", backup)
            p.wait_for_selector("dialog[open] .btn.danger, dialog[open] .btn.primary", timeout=60000)
            p.click("dialog[open] .btn.danger, dialog[open] .btn.primary")
        p.wait_for_timeout(1200)
        p.evaluate("() => LRFApp.setView('timeline')")
        p.wait_for_timeout(400)

    def pick(kind, ident):
        js("A.select(null); A.select({ type: arg[0], id: arg[1] }); LRFTimelineCard.more()", [kind, ident])
        page.wait_for_timeout(250)

    def undo():
        js("A.undo()")
        page.wait_for_timeout(250)

    def pull(selector, dx, dy):
        hit = page.locator(selector)
        if not hit.count():
            return False
        hit.first.scroll_into_view_if_needed()
        b = hit.first.bounding_box()
        x, y = b["x"] + b["width"] / 2, b["y"] + b["height"] / 2
        page.mouse.move(x, y)
        page.mouse.down()
        for i in range(1, 6):
            page.mouse.move(x + dx * i / 5, y + dy * i / 5)
        page.mouse.up()
        page.wait_for_timeout(350)
        return True

    def type_into(key, value):
        hit = page.locator(cell(key))
        if not hit.count():
            return False
        hit.first.click(timeout=3000)
        box = page.locator(f"{CARD} .gc-cell.typing input")
        if not box.count():
            return False
        box.fill(str(value))
        box.press("Enter")
        page.wait_for_timeout(350)
        return True

    def changed(before, ident):
        """The fields that differ, on the one planting; 'others' where another planting moved too."""
        was = {p["id"]: p for p in json.loads(before)}
        now = {p["id"]: p for p in json.loads(js("return plan()"))}
        others = [i for i in was if i != ident and was[i] != now.get(i)]
        a, b = was[ident], now.get(ident, {})
        fields = sorted(k for k in set(a) | set(b) if a.get(k) != b.get(k))
        return fields + (["others"] if others or len(was) != len(now) else [])

    load(page)
    ident = js(FIND)
    check("the farm has a planting in a soil bed with room to move", ident)
    if not ident:
        finish()
    pick("planting", ident)
    check("a planting in a soil bed opens the card with its year, its bed and Scout", all(page.locator(f"{CARD} [data-hook='{n}']").count() == 1 for n in ("gc-season", "gc-bed", "gc-scout")))

    # ── pulls ──
    before = js("return plan()")
    pulled = pull(f"{CARD} [data-hook='gc-bar']", 24, 0)
    got = changed(before, ident)
    later = js("return one(arg).date > JSON.parse(%s).find(p => p.id === arg).date" % json.dumps(before), ident)
    check("its bar pulled to the right moves the planting later, and only its day", pulled and later and set(got) <= {"date", "sowOn"} and "date" in got, got)
    undo()
    check("one Undo gives the plan back after the pull", js("return plan()") == before)

    pulled = pull(f"{CARD} .gc-end", -20, 0)
    got = changed(before, ident)
    check("the end of its bar pulled changes how long it is picked, and no date", pulled and set(got) == {"hw", "harvestMode"} - (set() if "harvestMode" in got else {"harvestMode"}), got)
    undo()

    pulled = pull(f"{CARD} .gc-grip", -60, 0)
    got = changed(before, ident)
    check("the grip on the strip pulled makes it shorter in its bed, and moves no date", pulled and "ft" in got and "date" not in got and "others" not in got, got)
    undo()

    lines = js("return LRFWaterFeed.linesOf(eng, one(arg), read(one(arg)).field).lines", ident)
    if not lines:
        js("A.setLines(arg, 2)", ident)
        page.wait_for_timeout(300)
    before = js("return plan()")
    pulled = pull(f"{CARD} .gc-bed .line[data-tape='0'] .grab", 0, 12)
    got = changed(before, ident)
    check("a drip line pulled saves where it lies and nothing else", pulled and got == ["tapeAt"], got)
    undo()
    check("one Undo puts the drip line back", js("return plan()") == before)

    # ── typed figures ──
    for key, value, field in (("rowSp", 14, "rowSp"), ("inRow", 9, "inRow"), ("rows", 3, "rowsPerBed"), ("drip", 3, "tapeLines"), ("ft", 8, "ft")):
        if key == "ft":
            page.locator(f"{CARD} [data-hook='gc-worth']").click()
            page.wait_for_timeout(300)
        typed = type_into(key, value)
        now = js("return one(arg[0])[arg[1]]", [ident, field])
        got = changed(before, ident)
        check(f"a typed {field} is saved on this planting alone", typed and now == value and "others" not in got and "date" not in got, [now, got])
        undo()
        check(f"one Undo gives the plan back after typing {field}", js("return plan()") == before)

    # ── a box emptied or under one, and a press that is no pull, write no record ──
    steps = lambda: js("return S.undo.length")
    pick("planting", ident)
    before, undos = js("return plan()"), steps()
    for key, value in (("rows", ""), ("rows", 0), ("inRow", -5), ("rowSp", 0)):
        type_into(key, value)
    check("rows emptied or zero, and a spacing of zero or under, save nothing", js("return plan()") == before and steps() == undos, [changed(before, ident), steps() - undos])
    type_into("inRow", 9)
    type_into("inRow", "")
    got = js("const p = one(arg), r = read(p), bare = { ...p }; delete bare.inRow; return [p.inRow == null, r.inRow === eng.calc(bare).inRow, r.inRow]", ident)
    check("a spacing of its own emptied goes back to Crop data's, and saves no nought", got[0] and got[1] and got[2] > 0, got)
    js("while (S.undo.length > arg) A.undo()", undos)
    grip = page.locator(f"{CARD} .gc-grip").first.bounding_box()
    x, y = grip["x"] + 2, grip["y"] + 6
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + 1, y)
    page.mouse.up()
    page.wait_for_timeout(250)
    pressed = js("return plan()") == before and steps() == undos
    page.mouse.move(x, y)
    page.mouse.down()
    for by in (-40, -80, -40, 0):
        page.mouse.move(x + by, y)
    page.mouse.up()
    page.wait_for_timeout(250)
    check("the length grip pressed, or pulled out and back, saves nothing", pressed and js("return plan()") == before and steps() == undos, [pressed, js("return one(arg).ft", ident), steps() - undos])
    js("const p = one(arg); A.updatePlanting(arg, LRFRails.rowsChange(eng, p, 0, 1, read(p).rows), 'One of its rows')", ident)   # the rows beside it stand free
    pick("planting", ident)
    before, plants = js("return plan()"), js("return read(one(arg)).plants", ident)
    type_into("inRow", "")
    check("on some rows of its bed, an emptied spacing leaves its rows and its plants as they were", js("return plan()") == before, [changed(before, ident), plants, js("return read(one(arg)).plants", ident)])
    js("while (S.undo.length > arg) A.undo()", undos)

    # ── a day whose work is recorded: no press, no pull, and the menu leads to the way to take it back ──
    js("const p = one(arg); A.commit('Record it', [{ before: p, after: { ...p, done: { sow: E.d2s(read(p).sow || E.addDays(E.s2d(p.date), -20)), field: E.d2s(E.addDays(E.s2d(p.date), 2)) } } }], { unchecked: true })", ident)
    pick("planting", ident)
    recorded = js("return plan()")
    presses = js("return ['sow', 'plant', 'pick', 'out'].filter(k => document.querySelector('[data-hook=\"gc\"] button[data-cell=\"' + k + '\"]'))")
    pull(f"{CARD} [data-hook='gc-bar'] i:first-child", 40, 0)
    check("sown and planted, and recorded: only its picking days are still pressed, and its bar is not pulled", presses == ["pick", "out"] and js("return plan()") == recorded, [presses, changed(recorded, ident)])
    js("A.setView('timeline')")
    page.wait_for_timeout(500)
    page.locator(f"#tlBody .np-tl-bar[data-planting='{ident}']").first.click(button="right")
    page.wait_for_timeout(300)
    page.locator("[data-hook='card-menu-item'][data-act='date']").click()
    page.wait_for_timeout(500)
    at = js("const n = document.activeElement; return [n && n.dataset.hook, n && n.dataset.job, !!hook('card-cal')]")
    check("“Change the date…” on it is no dead end: it stands on the way to take the planting back", at[0] in ("card-job-back", "card-sow-back") and at[1] in ("field", None) and not at[2], at)
    js("A.setView('timeline'); A.undo()")
    page.wait_for_timeout(400)

    # ── a crop picked to the season's end, given a last day of its own (a Loose ends mend, Pull out put off): the last word on it stands ──
    ended = js("""for (const p of S.plan.plantings) { const r = read(p); if (!r || !eng.isSoilBed(r.b) || r.harvestMode !== 'season' || r.harvestDays < 40 || p.harvestEnd || p.failed || p.established || eng.isPerennial(r.c) || r.first.getDate() > 1 && r.first.getMonth() > 8) continue;
        const y = eng.yieldOf(p, r); if (!y || !(y.units > 0)) continue;
        const end = n => E.d2s(E.addDays(r.first, n - 1)), whole = y.units, days = E.addDays(r.first, 24).getMonth() === E.addDays(r.first, 14).getMonth();
        if (days) return { id: p.id, end: end(25), pick: end(15), first: E.d2s(r.first), whole }; } return null;""")
    check("the farm has a crop picked to the season's end", ended)
    if ended:
        js("A.updatePlanting(arg.id, { harvestEnd: arg.end }, 'Its own last day')", ended)
        pick("planting", ended["id"])
        said = "const p = one(arg.id), r = eng.calc(p); return [E.d2s(r.last), r.harvestDays, Math.round(eng.yieldOf(p, r).units * 10) / 10];"
        was = js(said, ended)
        page.locator(cell("out")).click()
        page.wait_for_timeout(250)
        page.locator(f"[data-hook='card-cal-day'][data-day='{ended['pick']}']").click()
        page.wait_for_timeout(350)
        now = js(said, ended)
        check("the day chosen for its last picking is its last picking, and ten days fewer give less, not the whole season's", now[0] == ended["pick"] and now[1] == 15 and now[2] < was[2], [ended, was, now])
        js("while (S.undo.length > arg) A.undo()", undos)
        # the side panel's Harvest days box uses the same rule, keeps its typed days, and emptied goes back to Crop data's days
        js("LRFCard.turn(false); A.select({ type: 'planting', id: arg.id }); LRFTimelineCard.more()", ended)
        page.wait_for_timeout(300)
        page.locator("#fHw").fill("15")
        page.locator("#fHw").press("Tab")
        page.wait_for_timeout(350)
        pnow = js("const p = one(arg.id), r = eng.calc(p); return [E.d2s(r.last), r.harvestDays, Math.round(eng.yieldOf(p, r).units * 10) / 10, (document.getElementById('fHw') || {}).value];", ended)
        page.locator("#fHw").fill("")
        page.locator("#fHw").press("Tab")
        page.wait_for_timeout(350)
        pback = js("const p = one(arg.id), r = eng.calc(p); return [p.hw == null, p.harvestEnd == null, Math.round(eng.yieldOf(p, r).units * 10) / 10, (document.getElementById('fHw') || {}).value];", ended)
        js("LRFCard.turn(true); while (S.undo.length > arg) A.undo()", undos)
        page.wait_for_timeout(250)
        check("the side panel's Harvest days box gives the same proportional pounds on 15 days and emptied goes back to Crop data's days",
              pnow[0] == ended["pick"] and pnow[1] == 15 and pnow[2] == now[2] and pnow[3] == "15" and pback[0] and pback[1] and pback[2] == round(ended["whole"], 1) and pback[3] == "",
              [ended, now, pnow, pback])

    # ── controls the card before it had ──
    pick("planting", ident)
    before = js("return plan()")
    if not page.locator(cell("hw")).count():   # open already where the menu led to it
        page.locator(f"{CARD} [data-hook='gc-worth']").click()
        page.wait_for_timeout(300)
    typed = type_into("hw", 0)
    got = [js("return one(arg).hw", ident), changed(before, ident), steps() - undos]
    js("while (S.undo.length > arg) A.undo()", undos)
    check("0 typed under Harvest days is saved as 0 on this planting alone, and one Undo gives the plan back", typed and got[0] == 0 and set(got[1]) <= {"hw", "harvestMode"} and got[2] == 1 and js("return plan()") == before, got)
    js("A.setUse('planting', [arg], LRFForecast.useOf(eng, one(arg)).personal ? 'commercial' : 'personal')", ident)
    pick("planting", ident)
    page.locator(".lrf-card [data-hook='card-more']").click()
    page.wait_for_timeout(250)
    way = page.locator("[data-hook='card-menu-item'][data-act='asbed']")
    if way.count():
        way.click()
        page.wait_for_timeout(300)
    check("a planting with a word of its own on whom it is grown for goes back to its bed's", js("return plan()") == before and steps() == undos + 2, [changed(before, ident), steps() - undos])
    js("while (S.undo.length > arg) A.undo()", undos)
    crates = js("const q = S.plan.plantings.find(p => { const r = read(p); return r && r.ct && r.cap >= 3 && !p.failed && r.harvestDays > 0; }); return q ? q.id : null;")
    check("the farm has a planting in containers", crates)
    if crates:
        pick("planting", crates)
        before = js("return plan()")
        typed = type_into("count", 2)
        got = changed(before, crates)
        check("how many containers a planting fills is typed, and one Undo gives them back", typed and got == ["ft"] and js("return read(one(arg)).len", crates) == 2, [typed, got])
        if got:
            undo()
        check("and the plan is as it was", js("return plan()") == before)
    pair = js("""const q = S.plan.plantings.find(p => { const r = read(p); if (!r || !eng.isSoilBed(r.b) || p.bedLayout || !(r.physicalLength > 8)) return false; const m = LRFRails.mates(eng, p); return m.length > 1 && !eng.conflicts(p, r).length && !LRFRails.equalize(eng, m.map(x => x.p.id)).no; }); return q ? q.id : null;""")
    check("the farm has a bed whose crops could share it equally", pair)
    if pair:
        js("A.updatePlanting(arg, { ft: read(one(arg)).physicalLength - 3 }, 'Less than its share')", pair)
        pick("planting", pair)
        before = js("return plan()")
        page.locator(f"{CARD} [data-hook='gc-worth']").click()
        page.wait_for_timeout(300)
        equal = page.locator(f"{CARD} [data-hook='gc-more'] [data-hook='panel-equal']")
        if equal.count():
            equal.first.click()
            page.wait_for_timeout(400)
        check("under every figure and step the crops of a shared bed are made equal", equal.count() == 1 and js("return plan()") != before)
        js("while (S.undo.length > arg) A.undo()", undos)
    room = js("""for (const o of LRFSuccession.openings(eng, { empty: true })) {
        if (!o.whole || o.length < 12) continue;
        const t = LRFAhead.fitsIn(eng, o).find(t => eng.varietiesOf(t.crop.id).length && t.spare > 7);
        if (t) return { id: o.id, bed: o.bed.id, crop: t.crop.id, variety: eng.varietiesOf(t.crop.id)[0].id, had: eng.varietiesOf(t.crop.id).length };
      } return null;""")
    check("the farm has an opening with a crop to choose a variety of", room)
    if room:
        page.mouse.move(700, 4)   # off the card: a hand left on the edge of a row makes the table step up and down under it
        js("A.select({ type: 'opening', id: arg.id, bedId: arg.bed }); LRFTimelineCard.more()", room)
        page.wait_for_timeout(400)
        page.locator(f"{CARD} [data-hook='gc-fit'][data-crop='{room['crop']}']").first.click()
        page.wait_for_timeout(300)
        way = page.locator(f"{CARD} [data-hook='gc-form']")
        before = js("return plan()")
        planted = None
        if way.count():
            way.click()
            page.wait_for_timeout(300)
            sized = page.locator(f"{CARD} [data-hook='opening-size-toggle']").count()
            page.select_option("#ahVariety", room["variety"])
            page.wait_for_timeout(300)
            page.fill("#ahFt", "6")
            page.press("#ahFt", "Tab")
            page.wait_for_timeout(300)
            buttons = page.locator(f"{CARD} #ahAdd, {CARD} [data-hook='gc-add']").count()
            page.locator(f"{CARD} [data-hook='gc-add']").click()
            page.wait_for_timeout(400)
            planted = js("const was = new Set(JSON.parse(arg).map(p => p.id)), q = S.plan.plantings.filter(p => !was.has(p.id)); return q.length === 1 ? { crop: q[0].cropId, variety: q[0].varietyId, ft: q[0].ft } : q.length;", before)
            undo()
        check("a crop picked in an opening is planted with the variety and length asked for on the card, by its one Plant button", planted == {"crop": room["crop"], "variety": room["variety"], "ft": 6} and buttons == 1 and sized == 1, planted)
        check("and one Undo takes it out", js("return plan()") == before)
    js("A.select(null)")

    # ── a pull into another crop ──
    met = js("""const pairs = [];
      for (const p of S.plan.plantings) {
        const r = read(p);
        if (!r || !eng.isSoilBed(r.b) || p.failed || p.established || p.bedLayout || eng.conflicts(p, r).length || r.physicalLength < r.cap - 0.1) continue;
        for (let n = 20; n <= 60; n += 10) {
          const q = { ...p, date: E.d2s(E.addDays(E.s2d(p.date), n)) }; delete q.sowOn;
          const y = eng.calc(q);
          if (y && eng.conflicts(q, y).some(o => o.p && o.p.id !== p.id)) return { id: p.id, days: n };
        }
      }
      return null;""")
    check("the farm has a planting with another crop after it", met)
    if met:
        pick("planting", met["id"])
        before = js("return plan()")
        width = page.locator(f"{CARD} [data-hook='gc-season']").bounding_box()["width"]
        pull(f"{CARD} [data-hook='gc-bar']", width / 365 * met["days"] * 1.6, 0)
        says = page.locator(f"{CARD} [data-hook='gc-scout']").inner_text()
        check("a pull that would run into another crop saves nothing, and Scout says so", js("return plan()") == before and "Runs into" in says, says)

        # already booked twice: what does not make it worse is still kept, typed in the card or to Scout
        js("""const p = one(arg.id), q = { ...p, date: E.d2s(E.addDays(E.s2d(p.date), arg.days)) }; delete q.sowOn;
          A.commit('Book it twice', [{ before: p, after: q }], { unchecked: true });""", met)
        pick("planting", met["id"])
        before = js("return plan()")
        type_into("inRow", 9)
        got = changed(before, met["id"])
        check("on a planting already booked twice a typed spacing is saved", got == ["inRow"], got)
        undo()
        page.locator(f"{CARD} [data-hook='gc-scout'] .gc-crest").click()
        page.locator(f"{CARD} [data-hook='gc-ask']").fill("9 in in the row")
        page.locator(f"{CARD} [data-hook='gc-ask']").press("Enter")
        page.wait_for_timeout(300)
        check("and typed to Scout it is offered to keep", page.locator(f"{CARD} [data-hook='gc-keep']").count() == 1, page.locator(f"{CARD} [data-hook='gc-scout']").inner_text())
        js("A.select(null)")
        undo()

    # ── Scout's sentence ──
    pick("planting", ident)
    before = js("return plan()")
    page.locator(f"{CARD} [data-hook='gc-scout'] .gc-crest").click()
    page.locator(f"{CARD} [data-hook='gc-ask']").fill("a week later")
    page.locator(f"{CARD} [data-hook='gc-ask']").press("Enter")
    page.wait_for_timeout(300)
    check("a sentence is tried on the card and nothing is saved yet", js("return plan()") == before and page.locator(f"{CARD} [data-hook='gc-keep']").count() == 1)
    if page.locator(f"{CARD} [data-hook='gc-keep']").count():
        page.locator(f"{CARD} [data-hook='gc-keep']").click()
        page.wait_for_timeout(350)
        days = js("return Math.round((E.s2d(one(arg).date) - E.s2d(JSON.parse(%s).find(p => p.id === arg).date)) / 864e5)" % json.dumps(before), ident)
        check("Keep saves it: the planting goes in a week later", days == 7, days)
        undo()
        check("and Undo takes it back", js("return plan()") == before)

    pick("planting", ident)
    tapes = lambda: js("return [...document.querySelectorAll('[data-hook=\"gc\"] .tape')].map(n => +n.getAttribute('y1')).join()")
    was = tapes()
    before = js("return plan()")
    page.locator(f"{CARD} [data-hook='gc-scout'] .gc-crest").click()
    page.locator(f"{CARD} [data-hook='gc-ask']").fill("drip 5 in from the rows")
    page.locator(f"{CARD} [data-hook='gc-ask']").press("Enter")
    page.wait_for_timeout(300)
    drawn = tapes()
    keeps = page.locator(f"{CARD} [data-hook='gc-keep']")
    if keeps.count():
        keeps.click()
        page.wait_for_timeout(350)
    check("drip lines asked for in a sentence are drawn where they would lie before they are kept, and lie there after", was and drawn != was and tapes() == drawn and changed(before, ident) == ["tapeAt"], [was, drawn, tapes(), changed(before, ident)])
    undo()

    # ── by keyboard ──
    pick("planting", ident)
    before = js("return plan()")
    page.locator(cell("plant")).focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(300)
    page.keyboard.press("Tab")
    page.keyboard.press("Enter")
    page.wait_for_timeout(350)
    check("by keyboard alone the planting day is changed", "date" in changed(before, ident), changed(before, ident))
    undo()
    page.locator(cell("inRow")).focus()
    page.keyboard.press("Enter")
    page.keyboard.type("11")
    page.keyboard.press("Enter")
    page.wait_for_timeout(350)
    check("by keyboard alone a spacing is changed", js("return one(arg).inRow", ident) == 11)
    undo()
    line = page.locator(f"{CARD} .gc-bed .line[data-tape='0']")
    if line.count():
        line.focus()
        page.keyboard.press("ArrowDown")
        page.wait_for_timeout(350)
    check("by keyboard alone a drip line is moved", changed(before, ident) == ["tapeAt"], changed(before, ident))
    undo()
    page.locator(f"{CARD} [data-hook='gc-worth']").focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(350)
    space = page.locator(f"{CARD} [data-hook='card-space']")
    check("by keyboard alone the growing space can be reached and changed", space.count() == 1 and space.focus() is None and js("return document.activeElement.dataset.hook") == "card-space")

    # ── a pressed bed ──
    bed = js("""for (const b of S.plan.beds) {
        if (!eng.isSoilBed(b) || b.active === false) continue;
        const all = eng.plantingsIn(b.id).map(p => ({ p, r: eng.calc(p) })).filter(x => x.r).sort((a, c) => a.r.field - c.r.field);
        const inOn = d => all.filter(x => +x.r.field <= +d && eng.occupancyThrough(x.p, x.r) >= +d);
        if (all.length < 2) continue;
        for (let i = 0; i + 1 < all.length; i++) {
          const through = eng.occupancyThrough(all[i].p, all[i].r);
          if (through === Infinity) break;
          const gap = E.addDays(through, 3), next = all[i + 1];
          if (inOn(gap).length || gap >= next.r.field || gap.getFullYear() !== A.planYear()) continue;
          if (!LRFSuccession.openings(eng, { bedId: b.id, empty: true }).some(o => +o.from <= +gap && +gap <= +o.to)) continue;
          if (inOn(all[i].r.field)[0] !== all[i] || inOn(next.r.field)[0] !== next) continue;
          return { bed: b.id, first: all[i].p.id, inFirst: E.d2s(all[i].r.field), inGap: E.d2s(gap), second: next.p.id, inSecond: E.d2s(next.r.field) };
        }
      }
      return null;""")
    check("the farm has a bed with two plantings and open ground between", bed)
    if bed:
        was = js("return E.d2s(S.date)")
        head = lambda: page.locator(f"{CARD} [data-hook='gc-where'], {CARD} .gc-head h2").first.inner_text()
        name = lambda i: js("const r = read(one(arg)); return r.c.vname || r.c.name", i)
        for when, who, words in ((bed["inFirst"], bed["first"], "the planting in it that day"), (bed["inSecond"], bed["second"], "the later planting on its day")):
            js("A.setDate(E.s2d(arg))", when)
            pick("bed", bed["bed"])
            shown = page.locator(f"{CARD} [data-hook='gc-name']").first.inner_text().strip() if page.locator(f"{CARD} [data-hook='gc-name']").count() else head()
            check(f"a pressed bed shows {words}", name(who) in shown, [shown, name(who)])
        js("A.setDate(E.s2d(arg))", bed["inGap"])
        pick("bed", bed["bed"])
        check("a pressed bed with nothing in it that day shows its open ground with what fits", page.locator(f"{CARD} .gc-fit-head, {CARD} [data-hook='gc-fit'], {CARD} .gc-none-fit").count() > 0, [bed, head()])
        before = js("return plan()")
        page.keyboard.press("Delete")
        page.wait_for_timeout(250)
        check("with the bed picked, Delete removes nothing", js("return plan()") == before)
        js("A.setDate(E.s2d(arg))", was)

    # ── what is to settle ──
    js("A.select(null)")
    day = js("return E.d2s(S.date)")
    total = js("return LRFPanels.settleItems().length")
    check("the farm has things to settle", total > 1, total)
    if total > 1:
        js("LRFCard.walk(0)")
        page.wait_for_timeout(500)
        seen = []
        count = page.locator("[data-hook='card-settle-count']")
        for i in range(total):
            seen.append(count.first.inner_text() if count.count() else "")
            nxt = page.locator("[data-hook='card-settle-next']")
            if nxt.count() and nxt.first.is_enabled():
                nxt.first.click()
                page.wait_for_timeout(200)
        check("what is to settle is walked first to last on the card", seen == [f"To settle {i + 1} of {total}" for i in range(total)], seen[:4])
        js("LRFCard.walk(0)")
        page.wait_for_timeout(400)
        before = js("return plan()")
        mend = page.locator("[data-hook='card-settle-mend']")
        if mend.count():
            mend.first.click()
            page.wait_for_timeout(700)
        did = js("return plan()") != before
        back = page.locator("[data-hook='card-said'] button", has_text="Undo")
        if back.count():
            back.first.click()
            page.wait_for_timeout(500)
        else:
            undo()
        check("a mend pressed changes the plan and its Undo gives it back", did and js("return plan()") == before)
        js("A.select(null)")
        page.wait_for_timeout(300)
        check("the walk over, the map's day is the one it found", js("return E.d2s(S.date)") == day, [day, js("return E.d2s(S.date)")])

    # ── outside the walk: one line, so the card fits; its mends open by keyboard ──
    page.set_viewport_size({"width": 1707, "height": 860})
    tall = js("""const items = LRFPanels.settleItems(), seen = {};
      for (const p of S.plan.plantings) { const r = read(p); if (r && eng.isSoilBed(r.b) && items.some(x => x.beds.includes(p.bedId)))
        seen[p.bedId] = { id: p.id, n: Math.max(...items.filter(x => x.beds.includes(p.bedId)).map(x => x.mends.length * 100 + x.says.length)) }; }
      return Object.values(seen).sort((a, b) => b.n - a.n).slice(0, 6).map(x => x.id);""")
    over, shut = [], []
    for one in tall:
        pick("planting", one)
        o = page.evaluate("""() => { const c = document.querySelector('.stage > .lrf-card:not(.leaving)');
          return [c.scrollHeight - c.clientHeight, c.querySelectorAll('[data-hook="card-settle-mend"]').length, c.querySelectorAll('[data-hook="card-settle-open"]').length]; }""")
        if o[0] > 1: over.append((one, o[0]))
        shut.append(o[1:])
    check("at 1707 x 860 the tallest cards with something to settle fit, their mends shut behind one press", tall and not over and all(x == [0, 1] for x in shut), [over, shut])
    page.locator("[data-hook='card-settle-open']").first.focus()
    page.keyboard.press("Enter")
    page.wait_for_timeout(300)
    opened = js("""const m = document.querySelectorAll('[data-hook="card-settle-mend"]'); return [m.length, !!(document.activeElement && document.activeElement.closest('[data-hook="card-settle"]')), LRFCard.walking()];""")
    check("by keyboard the line opens its mends in place, with the focus on them and no walk begun", opened[0] > 0 and opened[1] and not opened[2], opened)
    pick("planting", tall[-1])
    pick("planting", tall[0])
    check("another pick shuts them again", page.locator("[data-hook='card-settle-mend']").count() == 0)
    js("A.select(null)")
    page.set_viewport_size({"width": WIDTH, "height": 960})

    # ── a window that only reads ──
    second = context.new_page()
    load(second)
    second.wait_for_function("!!LRFApp.windowState()", timeout=20000)
    second.evaluate("id => { LRFApp.select({ type: 'planting', id }); LRFTimelineCard.more(); }", ident)
    second.wait_for_timeout(500)
    held = second.evaluate("""() => { const c = document.querySelector('[data-hook="gc"]'); return !c ? null : {
        typed: c.querySelectorAll('button[data-hook="gc-cell"]').length, pulls: c.querySelectorAll('.gc-end, .gc-grip, [data-tape]').length,
        keep: c.querySelectorAll('[data-hook="gc-tell"], [data-hook="gc-keep"], [data-hook="card-settle-mend"]:not([hidden])').length }; }""")
    check("a window only reading shows the card with nothing to pull or type", held == {"typed": 0, "pulls": 0, "keep": 0}, held)
    second.close()
    # ── a phone: nothing off the side, no amount cut, and every press 44 px to the finger ──
    phone = browser.new_context(viewport={"width": 390, "height": 844}, reduced_motion="reduce").new_page()
    phone.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))
    phone.goto(url)
    phone.wait_for_function("window.LRFApp && LRFApp.state.engine", timeout=60000)
    phone.wait_for_timeout(1200)
    full_planner(phone)
    phone.evaluate("LRFApp.setView('timeline')")
    phone.wait_for_timeout(400)
    seen = phone.evaluate("""() => {
      const A = LRFApp, e = A.state.engine, side = [], cut = [], short = {};
      const picks = [...A.state.plan.plantings.map(p => ['planting', p.id]), ...A.state.plan.beds.filter(b => b.active !== false && !e.isPool(b)).map(b => ['bed', b.id])];
      const pressed = c => {
        for (const el of c.querySelectorAll('button')) {
          if (!el.getClientRects().length || el.disabled || el.matches('[data-tape]')) continue;
          const kind = el.dataset.hook || el.dataset.grip || el.className, by = el.matches('.gc-near, [data-hook="gc-mate"], .gc-tr.th button') ? [[0, -21], [0, 21]] : [[0, -21], [0, 21], [-21, 0], [21, 0]];
          if (kind in short) continue;
          if (el.matches('[data-hook="gc-mate"]') && el.offsetHeight < 8) continue;   // the bed split by rows: each has a slice of the strip
          el.scrollIntoView({ block: 'center' });
          const r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
          const miss = by.filter(([dx, dy]) => { const n = document.elementFromPoint(x + dx, y + dy); const shared = '.gc-near, [data-hook="gc-mate"]';   // two crops drawn on the same ground share it
            return !n || (n !== el && !el.contains(n) && !(el.matches(shared) && n.matches(shared + ', .gc-bar, .gc-bar *, .gc-end'))); });
          if (miss.length) short[kind] = [Math.round(r.width), Math.round(r.height)];
        }
      };
      for (const [type, id] of picks) {
        A.select(null); A.select({ type, id });
        const c = document.querySelector('.stage > .lrf-card:not(.leaving)');
        if (!c || !c.querySelector('[data-hook="gc"]')) continue;
        if (c.scrollWidth > c.clientWidth + 1) side.push(id);
        for (const el of c.querySelectorAll('.gc-cell b, .gc-cell small, .gc-tr span, .gc-tr b')) if (el.clientWidth && el.scrollWidth > el.clientWidth + 1) cut.push(el.textContent);
        pressed(c);
      }
      return { side: side.length, cut: [...new Set(cut)], short };
    }""")
    check("at 390 px no card runs off the side", seen["side"] == 0, seen["side"])
    check("at 390 px no figure is cut off", not seen["cut"], seen["cut"][:8])
    check("on a phone every press on the card is 44 px, the drip knobs aside", not seen["short"], seen["short"])
    page.screenshot(path=str(shots / "cropcard.png"))
    # ── a harvest recorded from the card ──
    twins = js(TWINS)
    if twins:
        for width in (1280, 390):
            harvest_from_card(browser, twins, width)
    check("the plan has two alike plantings to pick from", bool(twins), twins)
    check("no page error through all of it", not errors, errors[:4])
    browser.close()


with sync_playwright() as pw:
    run(pw)
finish()
