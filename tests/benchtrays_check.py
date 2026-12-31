"""Bench Trays, on Successions (js/benchtrays.js), in a real browser on the made-up farm, on a pretended December 30: extra trays offered, too many
of them refused, added and undone; the hill read by keyboard; and what Live Trays, the sowing jobs, the Forecast and a kitchen then say.
usage: python3 -I benchtrays_check.py <app-dir> <shots-dir>     env: WIDTH=1440
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
target, shots, WIDTH = Path(sys.argv[1]), Path(sys.argv[2]), int(os.environ.get("WIDTH", "1440"))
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

def run(page):
    js = page.evaluate
    hook = lambda name: page.locator(f'#sowingsWrap [data-hook="{name}"]')
    key = lambda: js("LRFApp.contentKey()")
    got = lambda: js("(() => { const { got: g } = LRFBenchTrays.now(); return { cap: g.cap, total: g.total, extra: g.extra, more: g.more, changed: g.changed, crowded: g.crowded, crops: g.crops.map(c => c.cropId) }; })()")
    live = lambda: js("(() => { const f = LRFLiveTrays.figures(); return [f.trays, Math.round(f.revenue)]; })()")
    sold = lambda: js("Math.round(LRFForecast.build(LRFApp.state.engine, { year: LRFApp.planYear() }).rows.reduce((n, r) => n + r.worth, 0) * 100)")
    jobs = lambda: js("LRFSowView.tasks().filter(t => t.sow && t.line.kind === 'live').reduce((n, t) => n + t.line.trays, 0)")
    fits = lambda: js("[...document.querySelectorAll('#sowingsWrap, .np-cs-one')].every(e => e.scrollWidth <= e.clientWidth + 1)")
    step = lambda i, way: page.locator(".np-bt-crop .np-step").nth(i).locator("button").nth(1 if way > 0 else 0).click()
    changed = lambda k: page.wait_for_function("k => LRFApp.contentKey() !== k", arg=k)

    start = key()
    js("LRFSowView.openPage('sowings')"); hook("cs-bench").click(); page.wait_for_selector(".np-bt-foot")
    was, trays, worth, sown = got(), live(), sold(), jobs(); n = len(was["crops"])
    check("one extra of each is offered, and opening the page changes nothing", was["extra"] == was["more"] > 0 and was["total"] == trays[0] + was["extra"] and hook("bt-go").is_enabled() and key() == start, [was, trays])
    check("the page keeps inside its width", fits()); page.screenshot(path=str(shots / f"open-{WIDTH}.png"))

    # the hill by keyboard
    hill = hook("bt-hill"); hill.focus(); first = hill.get_attribute("aria-valuetext"); page.keyboard.press("ArrowLeft"); second = hook("bt-hill").get_attribute("aria-valuetext"); page.keyboard.press("Home")
    check("the hill is read week by week with the arrow keys, and stays in hand", first != second and hook("bt-hill").get_attribute("aria-valuenow") == "0" and js("document.activeElement.dataset.hook") == "bt-hill", [first, second])

    # too many, on benches that the made-up farm may have room to spare on
    cap = was["cap"]; most = js("LRFBenchTrays.now().got.weeks.reduce((n, w) => Math.max(n, w.most), 0)")
    for i in range(n):
        for _ in range(8): step(i, 1)
    many = got()
    check("trays that do not fit can't be added", many["crowded"] == hook("bt-go").is_disabled() and (many["crowded"] or not cap or most + 8 * n < cap), [many, cap, most])
    for i in range(n):
        for _ in range(8): step(i, -1)

    hook("bt-go").click(); page.wait_for_selector('[data-hook="bt-undo"]')
    now = got(); page.screenshot(path=str(shots / f"added-{WIDTH}.png"))
    check("added: Live Trays and the sowing jobs count them, and nothing more is sold", live() == [trays[0] + was["extra"], trays[1]] and jobs() == sown + was["extra"] and sold() == worth and not now["changed"], [now, live(), jobs(), sown, sold(), worth])
    hook("bt-who").first.click(); check("a crop opens on its sowings", page.locator(".np-bt-list li").count() > 0 and fits())

    # a kitchen takes more: its record is changed as Live Trays changes it
    k = key()
    js("(() => { const p = LRFTrays.kitchensOf(LRFApp.state.plan, LRFApp.planYear())[0]; return LRFApp.saveTrays('More', { ...p, rows: p.rows.map((r, i) => (i ? r : { ...r, summer: r.summer + 3 })) }); })()"); changed(k)
    check("a kitchen's amount goes up, and the extras stay", got()["extra"] == was["extra"] and not got()["changed"] and hook("bt-undo").count() == 0, got())
    js("LRFApp.undo()"); page.wait_for_function("k => LRFApp.contentKey() === k", arg=k)
    check("no kitchen is made of them", js("(() => { LRFTraysView.open('live'); const seg = document.querySelector('#traysWrap, main'); return LRFTrays.kitchensOf(LRFApp.state.plan, LRFApp.planYear()).length; })()") == js("LRFApp.state.plan.liveTrayPlans.length") - 1)
    js("LRFSowingsPage.open({ bench: true })"); page.wait_for_selector(".np-bt-foot")
    step(0, -1); check("one crop's extra less: the key says how many trays go", got()["more"] < 0 and hook("bt-go").is_enabled(), got())
    step(0, 1)
    js("LRFApp.undo()"); page.wait_for_function("k => LRFApp.contentKey() === k", arg=start)
    check("undone in one step, they are offered again", got() == was and hook("bt-go").is_enabled(), got())
    hook("bt-amounts").click(); check("the kitchens' amounts open", js("LRFTraysView.tab()") == "live" and js("LRFApp.state.view") != "sowings")

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"), args=["--no-sandbox"])
    ctx = b.new_context(viewport={"width": WIDTH, "height": 844 if PHONE else 900}, has_touch=PHONE, is_mobile=PHONE, service_workers="block")
    page = ctx.new_page(); page.on("pageerror", lambda e: errors.append(str(e)))
    page.clock.install(time="2026-12-30T12:00:00"); page.set_default_timeout(10000)
    page.goto(f"http://127.0.0.1:{server.server_address[1]}/"); page.wait_for_function("window.LRFApp && LRFApp.state.ready")
    try: run(page)
    except Exception as e: failed.append(f"stopped: {str(e)[:700]}"); page.screenshot(path=str(shots / f"stopped-{WIDTH}.png"))
    check("no error on the page", not errors, errors); b.close()
print(json.dumps({"passed": passed, "of": passed + len(failed), "failed": failed, "details": [], "errors": errors}))
