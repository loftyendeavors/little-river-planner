"""The plants that went in, and which recorded sowing goes back (js/today.js, js/sowview.js, js/card.js) in a real browser on the
made-up farm: a planting-out job's bed slid along to where its plants end (js/bedrow.js), one for each planting of a group, put right on
the planting's card, and still there after a reload; a finished job recorded by two presses is two lines, each with its own Undo.
usage: python3 -I setout_check.py <app-dir> <shots-dir>     env: WIDTH=1707
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1707"))
CHROME = os.environ.get("CHROME", "/usr/bin/google-chrome")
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

READY = "window.LRFApp && LRFApp.state.ready && (LRFApp.state.inventoryRead === 'ready' || !!LRFApp.state.plan.seedInventory)"
PRE = """const A = LRFApp, S = A.state, V = LRFSowView, now = A.today(), P = id => S.engine.planting(id), jobOf = (id, sow) => V.tasks().find(t => !!t.sow === sow && (sow || t.id === 'plant') && t.line.members.some(m => m.p.id === id));
  const went = id => S.engine.setOut(P(id)), heads = id => Math.round(S.engine.yieldOf(P(id)).units);"""

def tools(page):
    js = lambda body, arg=None: page.evaluate("arg => { " + PRE + body + " }", arg)
    hook = lambda name, inside="": page.locator(f'{inside} [data-hook="{name}"]')
    def press(name, inside="", at=0):
        hook(name, inside).nth(at).click()
        page.wait_for_timeout(350)
    line = lambda key: f'#tkRows [data-line={json.dumps(key)}]'
    def today():
        js("A.setView('sow'); V.show(now);")
        page.wait_for_timeout(350)
    def slide(share, at=0, let_go=True):
        """From the grip at the plants' end to that share of the bed; with let_go False the page takes the finger over, as when it scrolls."""
        bed = page.locator(".np-bedrow-bed").nth(at)
        bed.scroll_into_view_if_needed()
        b, stood = bed.bounding_box(), int(bed.get_attribute("aria-valuenow")) / int(bed.get_attribute("aria-valuemax"))
        x, y = b["x"] + b["width"] * stood, b["y"] + b["height"] / 2
        page.mouse.move(x - 3, y); page.mouse.down(); page.mouse.move(b["x"] + b["width"] * share - 3, y, steps=5)
        if not let_go: page.evaluate("i => document.querySelectorAll('.np-bedrow-bed')[i].dispatchEvent(new PointerEvent('pointercancel'))", at)
        page.mouse.up(); page.wait_for_timeout(150)
    def unfold():
        """The day's photos of what is done."""
        press("tasks-done-open")
    return js, hook, press, line, today, unfold, slide

def catch_up(js):
    """Everything due before today is recorded on its own day, so that today's plants are there to set out."""
    js("""A.setView('map'); for (let k = 0; k < 6; k++) { const l = V.tasks().filter(t => (t.state === 'open' || t.state === 'part') && t.due < now && t.items().length); if (!l.length) break; let did = 0;
      for (const t of l) if (A.recordWork(t.items(), { date: t.due, follow: false, unchecked: true })) did++; if (!did) break; } LRFUI.hideToast();""")

def counts(page):
    js, hook, press, line, today, unfold, slide = tools(page)
    catch_up(js); today()
    key, was = js("return [jobOf('p0001', false).key, heads('p0001')];")
    before = js("return JSON.stringify(S.plan.plantings);")
    press("tasks-open", line(key))
    box, go, gives = hook("bedrow-input").first, hook("tasks-card-done"), hook("tasks-plants-gives")
    check("the bed opens full, so a full stand is one press", box.input_value() == "60" and not hook("bedrow-less").is_visible() and "54" in gives.inner_text(), [box.input_value(), gives.inner_text()])
    slide(2 / 3, let_go=False)
    check("a finger that scrolls the page over the bed answers nothing", box.input_value() == "60", box.input_value())
    slide(0.68)
    check("slid along, it stops at a whole rank of the two rows", box.input_value() == "40", box.input_value())
    hook("bedrow-less").click()
    odd = int(box.input_value())
    check("one fewer goes by a single plant", odd == 39, odd)
    box.fill("4o"); box.press("Enter")
    check("what is no whole number is not kept", box.input_value() == str(odd) and str(odd) in go.inner_text(), [box.input_value(), go.inner_text()])
    box.fill("40"); box.press("Enter")
    check("the key and the line under the bed go by the figure", "40" in go.inner_text() and "36" in gives.inner_text(), [go.inner_text(), gives.inner_text()])
    press("tasks-card-more")
    check("opening More keeps it", box.input_value() == "40", box.input_value())
    page.screenshot(path=str(shots / f"count-{WIDTH}.png"))
    check("setting it alone writes nothing", js("return JSON.stringify(S.plan.plantings);") == before)
    press("tasks-card-done"); page.wait_for_timeout(700)
    check("40 on the bed is 40 recorded, and the forecast goes by them", js("return [went('p0001'), heads('p0001')];") == [40, 36] and was == 54, [was, js("return [went('p0001'), heads('p0001')];")])
    unfold()
    check("the finished job says how many went in", "40 of 60" in page.locator(f'[data-rec^="job|{key}|"]').inner_text(), page.locator(f'[data-rec^="job|{key}|"]').inner_text())
    js("A.undo();")
    check("one Undo gives the plan back as it was", js("return JSON.stringify(S.plan.plantings);") == before)
    # a second thing sold from the bed takes its share, here as in the Forecast: 36 heads less three tenths
    js("""const c = P('p0001').cropId, had = S.plan.assumptions || null, next = JSON.parse(JSON.stringify(had || { v: 1 })), sell = next.sell ||= {};
      sell[c] = { ...sell[c], things: { hearts: { id: 'hearts', n: 1, name: 'Hearts', from: 'bed', share: 30, yield: 1, unit: 'bunch', price: 2 } } }; A.commit('Hearts', [{ kind: 'assume', before: had, after: next }], { unchecked: true });""")
    today(); press("tasks-open", line(key)); box.fill("40"); box.press("Enter")
    both = "return S.engine.soldOf({ ...P('p0001'), done: { field: now }, workflow: { history: [{ action: 'complete', kind: 'field', plants: 40 }] } }).map(x => LRFForecast.amount(x.units, x.unit, 'produce'));"
    check("of a crop that sells two things, the job says what the Forecast counts of each", len(js(both)) == 2 and all(x in gives.inner_text() for x in js(both)) and "36" not in gives.inner_text(), [js(both), gives.inner_text()])
    js("A.undo();")
    today(); press("tasks-tick", line(key)); page.wait_for_timeout(700)
    check("a press on the ring is a full stand, with no count kept", js("return [went('p0001'), heads('p0001')];") == [None, 54], js("return [went('p0001'), heads('p0001')];"))

    # put right on the planting's own card
    def card():
        js("A.setView('map'); A.select({ type: 'planting', id: 'p0001' });"); page.wait_for_timeout(600)
        if not hook("card-count").locator("[data-hook=\"bedrow-input\"]").count(): press("gc-worth")
        return hook("card-count").locator("[data-hook=\"bedrow-input\"]").first
    def put(n):
        card().fill(str(n)); press("card-plants-save")
    put(0)
    check("none is an answer of its own: nothing is forecast", js("return [went('p0001'), heads('p0001')];") == [0, 0], js("return [went('p0001'), heads('p0001')];"))
    put(52)
    check("plugs set in the gaps put the count right, and the day it went in stays", js("return [went('p0001'), P('p0001').done.field];") == [52, "2027-04-14"], js("return [went('p0001'), P('p0001').done.field];"))
    card(); face = page.locator('[data-hook=gc] [data-cell="plant"]').text_content()
    check("the face of the card says how many went in, not how many were planned", "52 of 60" in face, face)
    page.wait_for_timeout(1500); page.reload(); page.wait_for_function(READY)
    check("the count is there after a reload", js("return went('p0001');") == 52, js("return went('p0001');"))
    put(60)
    check("back at the planned number it is a full stand", js("return went('p0001');") is None)
    card(); slide(0.5)
    check("the card's bed slides too, and writes nothing before its key", hook("card-count").locator("[data-hook=\"bedrow-input\"]").first.input_value() == "30" and js("return went('p0001');") is None, hook("card-count").locator("[data-hook=\"bedrow-input\"]").first.input_value())

def group(page):
    js, hook, press, line, today, unfold, slide = tools(page)
    catch_up(js); today()
    key = js("return jobOf('p0148', false).key;")
    press("tasks-open", line(key))
    boxes = hook("bedrow-input")
    check("each planting of a job has a bed of its own", [boxes.nth(i).input_value() for i in range(boxes.count())] == ["36", "36"], boxes.count())
    slide(30 / 36, at=1)
    check("the key adds them up", "66" in hook("tasks-card-done").inner_text(), hook("tasks-card-done").inner_text())
    press("tasks-card-done"); page.wait_for_timeout(700)
    check("one counted short leaves the other a full stand", js("return ['p0148', 'p0155'].map(went);") == [None, 30], js("return ['p0148', 'p0155'].map(went);"))

def asked(page):
    """Scout asks about the one bed left to plant out; what the grower says is handed to her ear, and her voice is a list."""
    js, hook, press, line, today, unfold, slide = tools(page)
    catch_up(js)
    js("""const s = { base: 'https://lrf-plan-sync.example.workers.dev', key: 'k' }, sync = A.sync();
      A.linkService = () => s; A.sync = () => ({ ...sync, riverEnabled: () => true }); LRFRiverWalk.state = async () => 'unavailable'; localStorage.setItem('lrf-scout-clips', 'yes');
      const said = window._said = [], ears = window._ears = [];
      window.LRFScoutVoice = { wake() {}, warm() {}, canHear: () => true, say(s, text, done) { said.push({ text, done }); return () => {}; },
        hear(s, on) { const ear = { on, off: false }; ears.push(ear); queueMicrotask(on.began); return Object.assign(() => { if (!ear.off) { ear.off = true; on.ended(undefined, false); } }, { finish() {} }); } };
      for (const t of V.tasks().filter(t => t.due === now && t.state === 'open' && !t.line.members.some(m => m.p.id === 'p0001'))) A.recordWork(t.items(), { date: now, follow: false, unchecked: true });""")
    today(); press("guide-start")
    def tell(words):
        n = page.evaluate("() => { _said.at(-1).done(true); return _said.length; }"); page.wait_for_timeout(150)
        page.evaluate("t => { const l = _ears.at(-1); l.off = true; l.on.ended(undefined, true); l.on.heard(t, false); }", words)
        page.wait_for_function("n => _said.length > n", arg=n); page.wait_for_timeout(100)
        return hook("guide-ask").inner_text()
    return js, hook, tell, lambda: page.locator(".np-asked:not([data-leaving])").inner_text()

def scout_full(page):
    js, hook, tell, bed = asked(page)
    tell("Only 40 went in yesterday"); tell("No, sixty"); tell("Yes, all 60"); tell("Yes")
    check("put right to all of them, yes saves a full stand on that day", js("return [went('p0001'), P('p0001').done?.field];") == [None, "2027-04-13"], js("return [went('p0001'), P('p0001').done?.field];"))

def scout(page):
    js, hook, tell, bed = asked(page)
    plain = hook("guide-ask").inner_text()
    ask = tell("Only forty went in")
    page.screenshot(path=str(shots / f"scout-{WIDTH}.png"))
    check("Scout shows the number she heard on the bed, and asks before it is saved", "40" in ask and "60" in ask and "40 of 60" in bed() and js("return P('p0001').done?.field || null;") is None, [ask, bed()])
    check("no brings her first question back, with the bed full", tell("No") == plain and "40 of" not in bed(), bed())
    check("a number of another bed is not taken for this one", tell("40 of the 80 went in") == plain, hook("guide-ask").inner_text())
    ask = tell("I was five short")
    check("short is counted from the plan", "55" in ask, ask)
    ask = tell("Yes, tomorrow")
    check("a day that hasn't come saves nothing, and what she asks next is what the bed shows", "55" in ask and "55 of 60" in bed() and js("return P('p0001').done?.field || null;") is None, [ask, bed()])
    ask = tell("Only 40 went in yesterday")
    check("she says the day where it isn't today", "yesterday" in ask, ask)
    ask = tell("No, 14")
    check("a number put right keeps the day already said", "14" in ask and "yesterday" in ask and "14 of 60" in bed(), [ask, bed()])
    ask = tell("No, sixty")
    check("put right to all of them, the day still stands and the bed is full", "yesterday" in ask and "14 of" not in bed(), [ask, bed()])
    tell("No, 14"); tell("Yes, 14"); tell("Yes")   # the second yes is to the first picking that moves with the day
    check("yes with her own number saves it, on the day she asked about", js("return [went('p0001'), P('p0001').done?.field];") == [14, "2027-04-13"], js("return [went('p0001'), P('p0001').done?.field];"))
    heard = page.evaluate("""() => Object.entries({ 'Only fifty-four went in.': 'count 54', 'None went in': 'count 0', 'All but six.': 'short 6', 'one hundred and four plants went in': 'count 104',
      'Only two trays': '', 'I planted 40, the rest tomorrow': '', '40 or 50': '', "40 didn't go in": '', 'Yes, all but the basil': '', 'Yes, all 60': '' })
      .filter(([says, want]) => { const a = LRFScoutGuide.read(says) || {}; return want !== (a.count != null ? `count ${a.count}` : a.short != null ? `short ${a.short}` : ''); })""")
    check("a number counts only where every word is understood", not heard, heard)

def presses(page):
    js, hook, press, line, today, unfold, slide = tools(page)
    today()
    both = "['p0148', 'p0155']"
    state = lambda: js(f"return [{both}.map(id => !!(P(id).done || {{}}).sow), A.inventoryNow().lots.filter(l => l.key === 'v:' + P('p0148').varietyId && !l.deleted).reduce((n, l) => n + l.quantity, 0)];")
    start = state()
    key = js("const t = jobOf('p0148', true); A.recordWork(t.items().filter(i => i.id === 'p0148'), { date: now, follow: true }); return t.key;")
    page.clock.set_fixed_time("2027-03-29T09:15:00-04:00")
    js("A.recordWork(V.tasks().find(t => t.key === arg).items(), { date: now, follow: true });", key)
    done, plan = state(), js("return JSON.stringify([S.plan.plantings, A.inventoryNow()]);")
    check("both sowings are recorded, 49 seeds each", done[0] == [True, True] and start[1] - done[1] == 98, [start, done])
    undo = page.locator(f'[data-rec^="job|{key}|"]')   # each press has its own photo, and the photo's record takes it back
    def opened(at):
        undo.nth(at).click(); page.wait_for_timeout(350)
        return page.locator('[data-hook="done-record"]').inner_text()
    def back(at): opened(at); press("done-back")
    def lines(): today(); unfold(); return undo.count()
    check("a job recorded by two presses is two photos, each with its place", lines() == 2 and len({undo.nth(i).get_attribute("aria-label") for i in (0, 1)}) == 2, undo.count())
    page.screenshot(path=str(shots / f"undo-{WIDTH}.png"))
    js("P('p0155').workflow.history.at(-1).who = 'Ana';")
    says = []
    for i in (0, 1): lines(); says.append(opened(i))   # on a phone an open record lies over the other photo
    check("where a helper made one of them, her name is on that record alone, beside its place", ["Ana" in x for x in says] == [False, True] and "A 2" in says[1] and "A 1" in says[0], says)
    js("delete P('p0155').workflow.history.at(-1).who;")
    for at, left in ((1, [True, False]), (0, [False, True])):
        lines(); back(at)
        got = state()
        check(f"photo {at + 1} alone goes back with its own seed, and the other stands", got[0] == left and got[1] == done[1] + 49, got)
        js("A.undo();")
        check("one Undo restores the plan and the seed exactly", js("return JSON.stringify([S.plan.plantings, A.inventoryNow()]);") == plan)
    js("V.desk.takeBack([arg]);", key)
    check("taken back with no line named, the last press goes and the first stands", state()[0] == [True, False], state())
    js("while (S.undo.length) A.undo();")
    js("A.recordWork(jobOf('p0148', true).items(), { date: now, follow: true });")
    check("sown in one press, it is one photo", lines() == 1, undo.count())
    back(0)
    check("and one press takes both back", state() == start, state())

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    for part, day in ((counts, "2027-04-14T10:00:00-04:00"), (group, "2027-04-19T07:30:00-04:00"), (scout, "2027-04-14T10:00:00-04:00"), (scout_full, "2027-04-14T10:00:00-04:00"), (presses, "2027-03-29T07:40:00-04:00")):
        ctx = browser.new_context(viewport={"width": WIDTH, "height": 844}, is_mobile=PHONE, has_touch=PHONE, reduced_motion="reduce", timezone_id="America/New_York")
        page = ctx.new_page()
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e: errors.append((e.stack or str(e))[:300]))
        page.clock.set_fixed_time(day)
        page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html")
        page.wait_for_function(READY)
        try: part(page)
        except Exception as e: check(f"{part.__name__} ran to its end", False, repr(e)[:500])
        ctx.close()
    check("no error on the page", not errors, errors[:4])
    browser.close()
server.shutdown()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed}))
sys.exit(1 if failed else 0)
