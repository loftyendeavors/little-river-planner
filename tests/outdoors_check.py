"""Outdoors (js/outdoors.js) in a real browser on the made-up farm on a pretended June 14, on a phone WIDTH wide (390 or 320): it opens from Today and
from Harvest and is left by Close and by Back; what a press records is in the harvest log once, however often it is pressed, and Undo takes back that
and nothing else; a crop nobody ordered needs its amount typed; an order picked short is left at that or gone on with; a crop whose bed a spray
holds can't be saved; a refused save says why; without a signal it says what is kept, and that is there after a reload; the crops lead on to the
jobs, and those to Today; the screen is let go two minutes after the last press; a laptop and a helper's phone have no way in.
usage: python3 -I outdoors_check.py <app-dir> <shots-dir>     env: WIDTH=390
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import as_typed
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "390"))
shots.mkdir(parents=True, exist_ok=True)
DAY = "2027-06-14"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
passed, failed, errors = 0, [], []
def check(name, ok, detail=None):
    global passed
    if ok: passed += 1
    else: failed.append(f"{name}: {json.dumps(detail, default=str)[:600]}")

# the phone's screen lock, counted: what is held now
LIT = """window.lit = 0; Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => {
  const lock = new EventTarget(); window.lit++;
  lock.release = async () => { window.lit--; lock.dispatchEvent(new Event('release')); };
  return lock;
} } });"""
# a book of one delivery tomorrow, as the order service answers: 32 heads, 28 lb and 8 bunches, each crop in one garden. What is picked after it was read the page counts itself.
BOOK = """() => {
  const A = LRFApp, base = location.origin + '/', week = '2027-06-14', day = '2027-06-15';
  const asks = [['lettuce_head', 'Lettuce', 'head', 32], ['broccoli', 'Broccoli', 'lb', 28], ['beet', 'Beets', 'bunch', 8]];
  window.view = { orders: [{ id: 'o1', name: 'Guest Kitchen', state: 'reserved', week, day, lines: asks.map(([row, name, unit, n]) => ({ row, name, unit, variant: '', approved: n * 1000, requested: n * 1000 })) }],
    stock: asks.map(([row, , unit, n]) => ({ week, row, unit, picked: 0, byDay: { [day]: { demand: n * 1000, stock: 0 } } })) };
  const real = A.sync();
  A.linkService = () => ({ base, key: 'made-up' });
  A.sync = () => ({ ...real, chefOrigin: () => base, ordersEnabled: () => true, chefBase: () => 'plan-1', run: async () => {} });
}"""
# every word at least 20 high, every key at least 56, nothing off the side
FITS = """() => {
  const out = document.querySelector('.np-out'), shown = el => el.getClientRects().length > 0, all = [...out.querySelectorAll('*')].filter(shown);
  return { small: all.filter(el => [...el.childNodes].some(n => n.nodeType === 3 && n.data.trim()) && parseFloat(getComputedStyle(el).fontSize) < 20).map(el => el.textContent),
    low: all.filter(el => el.matches('button') && el.getBoundingClientRect().height < 55.5).map(el => el.textContent),
    off: all.filter(el => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1 || (!el.closest('.np-out-list') && r.bottom > innerHeight + 1); }).map(el => el.className + el.textContent),
    under: (() => { const job = out.querySelector('.np-out-job'); return job ? job.scrollHeight - job.clientHeight : 0; })() };
}"""

def run(page):
    js = page.evaluate
    hook = lambda name: page.locator(f'[data-hook="{name}"]:visible')
    out = page.locator(".np-out")
    words = lambda where=".np-out": " ".join(page.locator(where).inner_text().replace("\u00a0", " ").split())
    entries = lambda: js("LRFApp.harvestEntries().map(h => ({ ...h }))")
    picked = lambda crop, since=0: sum(h["marketable"] for h in entries()[since:] if h["cropId"] == crop)
    later = lambda ms=1500: page.clock.run_for(ms)   # what has just come up doesn't hear a press at once, as on a phone
    def shot(name):
        page.screenshot(path=str(shots / f"{name}-{WIDTH}.png"))
        fits = js(FITS); check(f"{name}: letters, keys and edges", not (fits["small"] or fits["low"] or fits["off"] or fits["under"] > 1), fits)
    def go(name, wait=1500):
        hook(name).click(); later(wait)
    def type_in(text):
        for c in text: page.locator(f'[data-digit="{c}"]').click()
    def open_on(view):
        js(f"LRFSowView.openPage('{view}')"); later(); go("outdoors-open")
    heading = lambda: words(".np-out h1")

    # a farm with no orders: what is there is a guess, and a guess can't be saved
    open_on("sow")
    first = js("LRFHarvestPage.toPick().lines.map(x => x.name)[0]")
    check("it opens from Today on the first crop as the gardens are walked", heading() == first, [heading(), first])
    check("a crop with no order says about how much, and its key asks for the amount", "About" in words() and words(".np-out-slab") == "Type amount", words()); shot("guess")
    go("out-go"); check("the amount can't be saved before it is typed", hook("out-go").is_disabled(), words())
    type_in("4"); had = len(entries()); hook("out-go").click(); later()
    check("typed, it is recorded, and the next crop comes", len(entries()) == had + 1 and heading() != first, [len(entries()) - had, heading()])
    js("LRFApp.commit('Another change', [{ kind: 'own', key: 'elsewhere', before: null, after: { n: 1 } }])"); go("out-undo")
    check("Undo takes back the picking and not what was changed after it", len(entries()) == had and heading() == first and js("LRFApp.state.plan.lrfNext.elsewhere.n") == 1, [len(entries()) - had, heading()])
    page.go_back(); later(300)
    check("Back leads to Today", out.count() == 0 and js("LRFApp.state.view") == "sow", js("LRFApp.state.view"))

    # an order
    js(BOOK); page.route("**/orders", lambda r: r.fulfill(status=200, content_type="application/json", body=json.dumps(js("window.view"))))
    js("LRFSowView.openPage('pick')"); page.wait_for_function("LRFHarvestPage.line()?.ask"); later(); go("outdoors-open")
    check("it opens from Harvest on what the kitchens ordered", heading() == "Lettuce" and "32" in words(".np-out-amount") and words(".np-out-slab") == "Save 32", words()); shot("order")
    had = len(entries()); key = hook("out-go"); key.click(); said = words(".np-out-slab")
    later(300); key.click(); later(300); key.click(); later()
    check("Save says Saved where it was pressed", said == "Saved", said)
    check("three presses within a second record one harvest, from the beds it stands in", picked("lettuce_head", had) == 32 and len({h["plantingId"] for h in entries()[had:]}) == len(entries()) - had, entries()[had:])
    check("then the next crop is there", heading() == "Broccoli", heading())
    # less than was asked for
    go("out-amount"); type_in("24"); shot("pad"); hook("out-go").click(); later(); shot("short")
    check("less than was ordered is recorded, and it says how much is missing", heading() == "4 lb short" and picked("broccoli", had) == 24, [heading(), picked("broccoli", had)])
    go("out-go"); check("left at that, it goes on to the jobs of the day or the next crop", heading() == "Beets", heading())
    page.locator('.np-out [data-hook="out-close"]').click(); later(300)
    line = lambda name: next(x for x in js("LRFHarvestPage.toPick().lines.map(x => ({ name: x.name, done: x.done, short: x.short, have: x.have, need: x.need }))") if x["name"] == name)
    check("Close leads to Harvest, which has the crops as they were recorded", js("LRFApp.state.view") == "pick" and line("Lettuce")["have"] == 32 and line("Lettuce")["done"] and line("Broccoli")["done"] and line("Broccoli")["short"] == 4, [line("Lettuce"), line("Broccoli")])
    hook("outdoors-open").click(); later(); page.locator('[data-hook="out-list"]').click(); later(); shot("list"); page.locator('.np-out [data-line^="broccoli"]').click(); later()
    check("a crop that is done can be looked at, and has no Save", "24 lb picked" in words() and words(".np-out-slab") == "Next", words())
    # the same again, gone on with
    js("LRFHarvestPage.unwrite(LRFApp.harvestEntries().filter(h => h.cropId === 'broccoli').slice(-1).map(h => h.id))"); later(); go("out-amount"); type_in("24"); hook("out-go").click(); later(); go("out-more")
    check("Pick more keeps the crop, with what is left of it", heading() == "Broccoli" and words(".np-out-slab") == "Save 4" and "24 of 28" in words(), words()); shot("more")
    go("out-leave"); check("and it can be left after all, and that taken back", heading() == "Beets" and line("Broccoli")["done"], heading())
    go("out-undo"); check("taken back, the 24 stay and 4 are to pick", line("Broccoli")["need"] == 4 and picked("broccoli", had) == 24, line("Broccoli"))
    go("out-go"); check("the rest is saved on top", picked("broccoli", had) == 28 and heading() == "Beets", picked("broccoli", had))
    # a save the plan refuses
    js("() => { window.real = LRFApp.recordHarvests; LRFApp.recordHarvests = () => { LRFUI.toast('The storage of this phone is full.'); return false; }; }"); hook("out-go").click(); told = words(); later()
    check("a refused save says why, and the key never says Saved", "storage of this phone is full" in told and "Saved" not in told and heading() == "Beets", told); shot("refused")
    js("void (LRFApp.recordHarvests = window.real)")
    # a spray on the bed
    js("""() => { const bed = LRFHarvestPage.toPick().lines.find(x => x.name === 'Beets').plantings[0].bed;
      LRFApp.saveWaterFeed(LRFPestLog.save(LRFApp.state.plan.lrfNext?.waterFeed || {}, { id: 'one', kind: 'spray', day: '2027-06-14', start: '06:00', end: '06:30', product: 'made-up', name: 'Made-up spray', rei: 4, phi: 3, places: [{ gardenId: bed.gardenId, bedIds: [bed.id] }], at: new Date().toISOString() }), 'Spray'); }""")
    later(); had = len(entries())
    check("a spray that holds the bed is said there and then, and nothing can be saved", "Sprayed." in words() and "Save" not in words(".np-out-slab") and hook("out-amount").count() == 0, words()); shot("sprayed")

    # no signal
    js("dispatchEvent(new Event('offline'))"); page.context.set_offline(True); later(300)
    kept = words(".np-out-band"); check("without a signal it says how many presses are kept on the phone", "No signal." in kept and "kept on this phone" in kept and "No signal. 0 " not in kept, kept)
    page.context.set_offline(False); later(4000); before = len(entries()); page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.engine && LRFOutdoors.on()"); later()
    check("after a reload it is open again, and what was recorded is there", len(entries()) == before and out.count() == 1, [len(entries()), before])
    js(BOOK); js("LRFOutdoors.close()"); later(300)

    # the last crop, the jobs, Today
    js("""() => { for (const x of LRFHarvestPage.toPick().lines) if (!x.done && !x.held) LRFHarvestPage.write(x, x.need); }""")
    open_on("sow"); check("with nothing left to pick it begins with the jobs", words(".np-out-slab") == "Mark done", words()); shot("job")
    todo = js("LRFSowView.desk.on(LRFApp.today()).own.length"); name = heading(); go("out-go")
    check("Mark done records the job on Today", js("LRFSowView.desk.on(LRFApp.today()).own.length") == todo - 1 and js("LRFSowView.desk.on(LRFApp.today()).done.length") == 1, [todo, name])
    go("out-undo"); check("and Undo takes it back", js("LRFSowView.desk.on(LRFApp.today()).own.length") == todo and heading() == name, heading())
    for _ in range(40):
        if words(".np-out-slab") != "Mark done": break
        go("out-go")
    check("the last job says so, with a way out", heading() == "These jobs are done" and words(".np-out-slab") == "Close", words()); shot("end")

    # the screen
    held = js("lit"); later(119000 - 1500); still = js("lit"); later(4000)
    check("the screen is held for two minutes after the last press, and no longer", [held, still, js("lit")] == [1, 1, 0], [held, still, js("lit")])
    go("out-go"); check("the way in is gone once nothing is left", out.count() == 0 and js("LRFApp.state.view") == "sow" and hook("outdoors-open").count() == 0, js("LRFApp.state.view"))

    # who has no way in
    js("LRFApp.undo()"); later(); before = hook("outdoors-open").count(); page.set_viewport_size({"width": 1280, "height": 800}); later()
    check("a laptop has no way in", before == 1 and hook("outdoors-open").count() == 0, [before, hook("outdoors-open").count()])
    page.set_viewport_size({"width": WIDTH, "height": 844 if WIDTH > 350 else 568}); later(); before = hook("outdoors-open").count()
    js("LRFApp.crew = { picks: () => [], waits: () => false }"); own = js("LRFOutdoors.wayIn('sow')"); js("LRFApp.crew = null")
    check("nor has a helper's phone", before == 1 and own is None, [before, own])

with sync_playwright() as p:
    b = as_typed(p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"]))
    page = b.new_context(viewport={"width": WIDTH, "height": 844 if WIDTH > 350 else 568}, has_touch=True).new_page()
    page.set_default_timeout(8000); page.on("pageerror", lambda e: errors.append(str(e))); page.add_init_script(LIT)
    page.clock.install(time=f"{DAY}T14:00:00Z"); page.context.route(lambda u: not u.startswith("http://127.0.0.1"), lambda r: r.abort())
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/index.html"); page.wait_for_function("window.LRFApp && LRFApp.state.engine")
    try: run(page)
    except Exception as e: failed.append(f"the check ran to its end: {str(e)[:900]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    check("the page made no error", not errors, errors)
    b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
sys.stdout.flush(); os._exit(1 if failed else 0)
