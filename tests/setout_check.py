"""The plants that went in, and which recorded sowing goes back (js/today.js, js/sowview.js, js/card.js) in a real browser on the
made-up farm: a count typed on a planting-out job, one for each planting of a group, put right on the planting's card, and still there
after a reload; a finished job recorded by two presses asks which goes back, and one recorded by a single press does not.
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
    def unfold():
        fold = hook("tasks-done-fold").first
        if fold.count() and fold.get_attribute("aria-expanded") != "true": press("tasks-done-fold")
    return js, hook, press, line, today, unfold

def catch_up(js):
    """Everything due before today is recorded on its own day, so that today's plants are there to set out."""
    js("""A.setView('map'); for (let k = 0; k < 6; k++) { const l = V.tasks().filter(t => (t.state === 'open' || t.state === 'part') && t.due < now && t.items().length); if (!l.length) break; let did = 0;
      for (const t of l) if (A.recordWork(t.items(), { date: t.due, follow: false, unchecked: true })) did++; if (!did) break; } LRFUI.hideToast();""")

def counts(page):
    js, hook, press, line, today, unfold = tools(page)
    catch_up(js); today()
    key, was = js("return [jobOf('p0001', false).key, heads('p0001')];")
    before = js("return JSON.stringify(S.plan.plantings);")
    press("tasks-open", line(key)); press("tasks-card-more")
    box = hook("tasks-plants-input").first
    check("the box holds the planned number, so a full stand needs nothing typed", box.input_value() == "60", box.input_value())
    box.fill("4o")
    check("what is no whole number can't be recorded", hook("tasks-card-done").is_disabled())
    box.fill("40")
    page.screenshot(path=str(shots / f"count-{WIDTH}.png"))
    check("typing alone writes nothing", js("return JSON.stringify(S.plan.plantings);") == before)
    press("tasks-card-done"); page.wait_for_timeout(700)
    check("40 typed is 40 recorded, and the forecast goes by them", js("return [went('p0001'), heads('p0001')];") == [40, 36] and was == 54, [was, js("return [went('p0001'), heads('p0001')];")])
    unfold()
    check("the finished job says how many went in", "40 of 60" in page.locator(line(key)).inner_text(), page.locator(line(key)).inner_text())
    js("A.undo();")
    check("one Undo gives the plan back as it was", js("return JSON.stringify(S.plan.plantings);") == before)
    today(); press("tasks-tick", line(key)); page.wait_for_timeout(700)
    check("a press on the ring is a full stand, with no count kept", js("return [went('p0001'), heads('p0001')];") == [None, 54], js("return [went('p0001'), heads('p0001')];"))

    # put right on the planting's own card
    def card():
        js("A.setView('map'); A.select({ type: 'planting', id: 'p0001' });"); page.wait_for_timeout(600)
        if not hook("card-plants-in").count(): press("gc-worth")
        return hook("card-plants-in").first
    def put(n):
        field = card(); field.fill(str(n)); field.dispatch_event("change"); page.wait_for_timeout(400)
    put(0)
    check("none is an answer of its own: nothing is forecast", js("return [went('p0001'), heads('p0001')];") == [0, 0], js("return [went('p0001'), heads('p0001')];"))
    put(52)
    check("plugs set in the gaps put the count right, and the day it went in stays", js("return [went('p0001'), P('p0001').done.field];") == [52, "2027-04-14"], js("return [went('p0001'), P('p0001').done.field];"))
    page.wait_for_timeout(1500); page.reload(); page.wait_for_function(READY)
    check("the count is there after a reload", js("return went('p0001');") == 52, js("return went('p0001');"))
    put(60)
    check("back at the planned number it is a full stand", js("return went('p0001');") is None)

def group(page):
    js, hook, press, line, today, unfold = tools(page)
    catch_up(js); today()
    key = js("return jobOf('p0148', false).key;")
    press("tasks-open", line(key)); press("tasks-card-more")
    boxes = hook("tasks-plants-input")
    check("each planting of a job has a box of its own", boxes.count() == 2 and [boxes.nth(i).input_value() for i in (0, 1)] == ["36", "36"], boxes.count())
    boxes.nth(1).fill("30"); press("tasks-card-done"); page.wait_for_timeout(700)
    check("one counted short leaves the other a full stand", js("return ['p0148', 'p0155'].map(went);") == [None, 30], js("return ['p0148', 'p0155'].map(went);"))

def which(page):
    js, hook, press, line, today, unfold = tools(page)
    today()
    both = "['p0148', 'p0155']"
    state = lambda: js(f"return [{both}.map(id => !!(P(id).done || {{}}).sow), A.inventoryNow().lots.filter(l => l.key === 'v:' + P('p0148').varietyId && !l.deleted).reduce((n, l) => n + l.quantity, 0)];")
    start = state()
    key = js("const t = jobOf('p0148', true); A.recordWork(t.items().filter(i => i.id === 'p0148'), { date: now, follow: true }); return t.key;")
    page.clock.set_fixed_time("2027-03-29T09:15:00-04:00")
    js("A.recordWork(V.tasks().find(t => t.key === arg).items(), { date: now, follow: true });", key)
    done, plan = state(), js("return JSON.stringify([S.plan.plantings, A.inventoryNow()]);")
    check("both sowings are recorded, 49 seeds each", done[0] == [True, True] and start[1] - done[1] == 98, [start, done])
    ask = hook("tasks-which-ask")
    def undo_key(): today(); unfold(); press("tasks-undo", line(key))
    undo_key()
    page.screenshot(path=str(shots / f"which-{WIDTH}.png"))
    words = ask.inner_text() if ask.count() else ""
    check("a job recorded by two presses asks which goes back, with each one's seed", words.count("49 seeds") == 2 and "98 seeds" in words, words)
    check("and the question is on the screen", ask.count() == 1 and page.evaluate("() => { const b = document.querySelector('[data-hook=tasks-which-all]').getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; }"))
    press("tasks-which-no")
    check("leaving them changes nothing and puts the question away", ask.count() == 0 and js("return JSON.stringify([S.plan.plantings, A.inventoryNow()]);") == plan)
    for at, left in ((1, [True, False]), (0, [False, True])):
        undo_key(); press("tasks-which", at=at)
        got = state()
        check(f"number {at + 1} alone goes back with its own seed, and the other stands", got[0] == left and got[1] == done[1] + 49, got)
        js("A.undo();")
        check("one Undo restores the plan and the seed exactly", js("return JSON.stringify([S.plan.plantings, A.inventoryNow()]);") == plan)
    undo_key(); press("tasks-which-all")
    check("both go back in one step", state() == start, [start, state()])
    js("A.undo(); const key = 'v:' + P('p0148').varietyId; for (const l of A.inventoryNow().lots.filter(l => l.key === key && !l.deleted)) A.editStock('a lot deleted', (inv, ctx) => LRFSeedLib.deleteLot(inv, l.id, ctx));")
    undo_key()
    check("where the lot is gone, no seed is promised back", "49 seeds back" not in ask.inner_text() and "gone" in ask.inner_text(), ask.inner_text())
    js("while (S.undo.length) A.undo();")
    js("A.recordWork(jobOf('p0148', true).items(), { date: now, follow: true });")
    undo_key()
    check("sown in one press, one press takes both back without a question", ask.count() == 0 and state() == start, state())

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    for part, day in ((counts, "2027-04-14T10:00:00-04:00"), (group, "2027-04-19T07:30:00-04:00"), (which, "2027-03-29T07:40:00-04:00")):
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
