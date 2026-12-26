"""The map and timeline as a grower uses them, in headless Chrome, on whatever plan the app ships with.

A shorter successor to browser_test.py: the Timeline's drags and drops, with every expected count read
from the plan itself, so it does not have to be rewritten each time a newer backup is loaded.
usage: python3 -I browser_core.py <app-dir-or-html-file> <shots-dir> [device|file]
"""
import functools
import http.server
import json
import sys
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parent))
import plan_store
from pages import go

target, shots = Path(sys.argv[1]), Path(sys.argv[2])
scenario = sys.argv[3] if len(sys.argv) > 3 else "device"
shots.mkdir(parents=True, exist_ok=True)
server = None
if scenario == "file":
    url = target.resolve().as_uri()
else:
    class Quiet(http.server.SimpleHTTPRequestHandler):
        def log_message(self, *args):
            pass
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, errors, failed = {}, [], []


def check(name, ok, detail=None):
    results[name] = {"ok": bool(ok), **({"detail": detail} if detail is not None else {})}
    if not ok:
        failed.append(name)


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    context = browser.new_context(viewport={"width": 1480, "height": 900}, offline=(scenario == "file"))
    page = context.new_page()
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text else None)
    page.on("pageerror", lambda e: errors.append("pageerror: " + str(e)))

    def js(expr):
        return page.evaluate(f"(() => {{ const A = LRFApp, S = A.state, E = LRFEngine, R = LRFRails, eng = S.engine; return {expr}; }})()")

    def center(selector):
        return js(f"(() => {{ const el = document.querySelector({json.dumps(selector)}); if (!el) return null; const r = el.getBoundingClientRect(); return {{x: r.left + r.width / 2, y: r.top + r.height / 2}}; }})()")

    def drag(a, b, alt=False, hold=None, steps=12):
        page.mouse.move(a["x"], a["y"])
        if alt:
            page.keyboard.down("Alt")
        page.mouse.down()
        page.mouse.move(a["x"] + 8, a["y"] + 8, steps=3)
        page.mouse.move(b["x"], b["y"], steps=steps)
        page.wait_for_timeout(90)
        seen = hold() if hold else None
        page.mouse.up()
        if alt:
            page.keyboard.up("Alt")
        page.wait_for_timeout(220)
        return seen

    def toast():
        return js("({text: document.querySelector('#toast span') ? document.querySelector('#toast span').textContent : '', action: document.querySelector('#toast .toast-action') ? document.querySelector('#toast .toast-action').textContent : null})")

    def tally():
        return js("(() => { let over = 0; const pairs = new Set(); for (const p of S.plan.plantings) { const r = eng.calc(p); if (!r) continue; if (eng.overflow(p, r)) over++; for (const o of eng.conflicts(p, r)) pairs.add([p.id, o.p ? o.p.id : 'rest'].sort().join('|')); } return {over, pairs: pairs.size, plantings: S.plan.plantings.length}; })()")

    hint = "({hint: document.querySelector('.drag-hint').textContent, state: document.querySelector('.drag-ghost').dataset.state})"
    # the side panel, as this check was written for (the card is the default since #175): kept once in this browser before the
    # measured load, not by an init script, which on a file:// page lost the settled plan over a reload now and then
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    page.evaluate("localStorage.setItem('lrf.tryCard', '0')")
    t0 = time.time()
    page.goto(url)
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    opened = round(time.time() - t0, 1)
    page.wait_for_timeout(1500)
    go(page, 'timeline')   # the list of what came in overlapping is beside the Timeline
    page.wait_for_timeout(500)
    first = js("({plantings: S.plan.plantings.length, places: S.plan.beds.filter(b => b.active !== false && (eng.gardenOf(b) || {}).active !== false && !eng.isPool(b)).length, pools: S.plan.beds.filter(b => eng.isPool(b)).length, bedEls: LRFMapPage.lay().gardens.reduce((n, g) => n + g.beds.length + (g.holds || []).length, 0), poolEls: S.plan.beds.filter(b => eng.isPool(b) && LRFMapPage.lay().bed(b.id)).length, settle: (document.querySelector('.cleanup h3') || {}).textContent, flags: document.querySelectorAll('.flag, .flags, .dot, .flag-hard').length, stats: [...document.querySelectorAll('.stats strong, .stats b')].map(e => e.textContent)})")
    check("opens on the farm's plan, every place drawn and the shared benches not drawn as a bed", first["plantings"] > 100 and first["bedEls"] == first["places"] and first["poolEls"] == 0 and opened < 8, {**first, "seconds": opened})
    start, n0 = tally(), first["plantings"]
    check("no flags; what came in overlapping is one list, and live trays are not in it", first["flags"] == 0 and (start["over"] + start["pairs"] == 0 or first["settle"]) and js("LRFRails.cleanup(eng).groups.every(g => !eng.isPool(g.bed)) && LRFRails.cleanup(eng).long.every(x => !eng.isPool(x.r.b))"), {"settle": first["settle"], **start})
    page.screenshot(path=str(shots / "01-farm.png"))

    # settle what came in with the plan
    if page.locator(".fix-btn", has_text="Make them").count():
        page.locator(".fix-btn", has_text="Make them").first.click()
        page.wait_for_timeout(250)
    clicks = 0
    while page.locator(".cleanup .fix").count() and clicks < 60:
        page.locator(".cleanup .fix .fix-btn").first.click()
        page.wait_for_timeout(200)
        clicks += 1
    settled = tally()
    check("each overlap is settled with a click and the list goes away", settled["over"] == 0 and settled["pairs"] == 0 and page.locator(".cleanup").count() == 0 and settled["plantings"] == n0, {**settled, "clicks": clicks})

    # planting, moving, trading and copying on the Map are in newmap_check.py; here an empty bed for the Timeline
    page.evaluate("LRFApp.setDate(new Date(LRFApp.planYear(), 5, 15))")
    page.wait_for_timeout(250)
    free = js("(() => { const b = S.plan.beds.find(b => eng.isSoilBed(b) && b.active !== false && eng.plantingsIn(b.id).length === 0); return {id: b.id, cap: eng.capOf(b)}; })()")
    # a runner's slowness only ever adds time: after one try untimed, the best of three is held to the figure, and all are said
    # (#263). What the sizing reads (each planting's dates, kept by the engine) is made by the first, untimed one
    tries = [js("(() => { const p = S.plan.plantings.find(p => { const r = eng.calc(p); return r && eng.isSoilBed(r.b) && r.field <= S.date && S.date <= r.last; }); const t = performance.now(); for (const b of S.plan.beds) A.preview({plantingId: p.id}, {bedId: b.id, date: E.s2d(p.date)}); return Math.round(performance.now() - t); })()") for _ in range(4)]
    perf = min(tries[1:])
    check("sizing up every space for a drag takes well under a second", perf < 600, {"ms": perf, "untimed": tries[0], "tries": tries[1:]})

    # timeline: the crowded kinds are summaries until opened; opened, every place has a row and every planting a bar
    go(page, 'timeline')
    page.wait_for_timeout(500)
    shut = js("({banks: document.querySelectorAll('.np-tl-row.np-tl-bank').length, towerRows: [...document.querySelectorAll('.np-tl-row[data-bed]')].filter(r => eng.isTower(eng.bedOf(r.dataset.bed))).length, strips: document.querySelectorAll('.np-tl-row.np-tl-strip').length, cropRows: document.querySelectorAll('.np-tl-row.np-tl-pool:not(.np-tl-strip)').length, towerGardens: new Set(S.plan.beds.filter(b => b.active !== false && eng.isTower(b)).map(b => b.gardenId)).size, pools: S.plan.beds.filter(b => b.active !== false && eng.isPool(b)).length})")
    check("as it opens, the timeline shows each bank of towers as one row and live trays as one strip", shut["banks"] == shut["towerGardens"] and shut["towerRows"] == 0 and shut["strips"] == shut["pools"] and shut["cropRows"] == 0, shut)
    # open every summary: each bank, each crate crop, the trays
    for _ in range(60):
        if not js("(() => { const el = document.querySelector('.np-tl-shut[aria-expanded=\"false\"], .np-tl-fold[aria-expanded=\"false\"]'); if (el) el.click(); return !!el; })()"):
            break
    page.wait_for_timeout(200)
    tl = js("({rows: new Set([...document.querySelectorAll('.np-tl-row[data-bed]:not(.np-tl-pool)')].map(r => r.dataset.bed)).size, poolRows: document.querySelectorAll('.np-tl-row.np-tl-pool:not(.np-tl-strip)').length, bars: document.querySelectorAll('.np-tl-bar[data-planting]').length, sums: document.querySelectorAll('.np-tl-bar.np-tl-sum').length, poolBars: document.querySelectorAll('.np-tl-pool .np-tl-bar').length, trayCrops: new Set(S.plan.plantings.filter(p => eng.isPool(eng.bedOf(p.bedId))).map(p => p.cropId)).size, trayBatches: S.plan.plantings.filter(p => eng.isPool(eng.bedOf(p.bedId))).length, shown: S.plan.beds.filter(b => b.active !== false && (eng.gardenOf(b) || {}).active !== false && !eng.isPool(b)).length})")
    check("opened, the timeline has a row for every place and one for each tray crop, with every planting on it", tl["rows"] == tl["shown"] and tl["poolRows"] == tl["trayCrops"] and tl["bars"] == n0 and tl["sums"] == 0 and tl["poolBars"] == tl["trayBatches"], tl)
    js("LRFPanels.setLibraryShut(false)")   # the crops to drag stand beside the chart once their key is pressed
    page.wait_for_timeout(200)
    js("LRFTimeline.setScale(4)")
    page.wait_for_timeout(150)
    ppd = js("LRFTimeline.scale()")
    js(f"""document.querySelector('.np-tl-row[data-bed="{free['id']}"]').scrollIntoView({{block: 'center'}})""")
    page.wait_for_timeout(150)
    lane = js(f"""(() => {{ const row = document.querySelector('.np-tl-row[data-bed="{free['id']}"]'); const r = row.querySelector('.np-tl-lane').getBoundingClientRect(); const s = document.getElementById('tlScroll').getBoundingClientRect(); return {{left: r.left, y: r.top + r.height / 2, visibleLeft: Math.max(r.left, s.left + LRFTimeline.labelWidth() + 2)}}; }})()""")
    lib = page.locator('.lib-row[data-crop="carrot"]').first.bounding_box()
    tx = lane["visibleLeft"] + 260
    drag({"x": lib["x"] + 60, "y": lib["y"] + 12}, {"x": tx, "y": lane["y"]})
    drop = js(f"(() => {{ const p = S.plan.plantings[S.plan.plantings.length - 1]; return {{added: S.plan.plantings.length - {n0}, bedOk: p.bedId === '{free['id']}', date: p.date, expected: E.d2s(E.addDays(new Date(A.planYear(), 0, 1), Math.floor(({tx} - {lane['left']}) / {ppd})))}}; }})()")
    check("a crop dropped on a timeline row is planted on the date under the pointer", drop["added"] == 1 and drop["bedOk"] and drop["date"] == drop["expected"], drop)
    bar = page.locator(f'.np-tl-row[data-bed="{free["id"]}"] .np-tl-bar').first.bounding_box()
    drag({"x": bar["x"] + 8, "y": bar["y"] + 8}, {"x": bar["x"] + 8 + 14 * ppd, "y": bar["y"] + 8}, steps=6)
    check("sliding its bar two weeks reschedules it", js("S.plan.plantings[S.plan.plantings.length - 1].date") == js(f"E.d2s(E.addDays(E.s2d('{drop['date']}'), 14))"))
    page.keyboard.press("Control+z")
    page.keyboard.press("Control+z")
    if tl["poolBars"]:
        # a tray batch is not dragged: it follows weekly demand
        js("document.querySelector('.np-tl-row.np-tl-pool:not(.np-tl-strip)').scrollIntoView({block: 'center'})")
        page.wait_for_timeout(200)
        page.screenshot(path=str(shots / "03-timeline-trays.png"))
        pid = js("(() => { const v = document.getElementById('tlScroll').getBoundingClientRect(); return [...document.querySelectorAll('.np-tl-pool .np-tl-bar')].find(b => { const r = b.getBoundingClientRect(); return r.left > v.left + LRFTimeline.labelWidth() && r.left < v.right - 100 && r.top > v.top + 60 && r.bottom < v.bottom; }).dataset.planting; })()")
        pb = page.locator(f'.np-tl-pool .np-tl-bar[data-planting="{pid}"]').bounding_box()
        was = js(f"eng.planting('{pid}').date")
        seen = drag({"x": pb["x"] + 4, "y": pb["y"] + 6}, {"x": pb["x"] + 60, "y": pb["y"] + 6}, hold=lambda: js(hint), steps=6)
        check("a tray batch dragged on the timeline stays put, and says where demand is changed", js(f"eng.planting('{pid}').date") == was and seen["state"] == "blocked" and "in the Nursery view" in seen["hint"], seen)
    page.wait_for_timeout(1300)
    final = js("({plantings: S.plan.plantings.length, save: document.getElementById('saveState').textContent})")
    final["onDevice"] = bool(plan_store.read_text(page))
    check("the plan is kept in this browser", final["onDevice"] and "Saved" in final["save"], final)
    page.reload()
    page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
    page.wait_for_timeout(600)
    again = tally()
    check("after a reload the settled plan is still there", again["plantings"] == n0 and again["pairs"] == 0 and again["over"] == 0 and page.locator(".cleanup").count() == 0, again)
    browser.close()
if server:
    server.shutdown()
check("no errors in the console", not errors, errors[:8])
print(json.dumps({"scenario": scenario, "passed": len(results) - len(failed), "of": len(results), "failed": failed, "results": {k: v for k, v in results.items() if not v["ok"] or k.startswith("sizing") or k.startswith("opens")}}, indent=1))
sys.exit(1 if failed else 0)
