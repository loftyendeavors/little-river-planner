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
    # a step taken back after another device's changes came in: the plans are joined here as js/appsave.js joins them
    JOIN = '''async ([mine, theirs]) => {
      const T = LRFTrays, A = LRFApp, y = A.planYear(), copy = p => JSON.parse(JSON.stringify(p)), today = LRFEngine.d2s(new Date());
      const row = (p, change) => { const k = T.kitchensOf(p, y)[0]; return { ...k, ...change(k) }; }, none = k => ({ rows: k.rows.map((r, i) => (i ? r : { ...r, spring: 0 })) }), some = k => ({ rows: k.rows.map((r, i) => (i ? r : { ...r, spring: 3 })) }), long = k => ({ through: T.add(k.through, 14) });
      const each = p => Object.fromEntries(T.wantedOf(T.kitchensOf(p, y)).map(c => [c.cropId, 1])), how = { today, records: {}, now: new Date().toISOString(), uid: () => 'x', keepRecorded: true, crop: id => A.state.engine.crop(id) };
      const made = { extras: p => T.setExtras(p, y, each(p), how), some: p => T.apply(p, row(p, some), how).plan, long: p => T.apply(p, row(p, long), how).plan };
      let base = A.state.plan;
      await A.saveTrays('None in spring', row(base, none));
      base = copy(A.state.plan);
      if (mine === 'extras') await A.saveExtraTrays('Extras', each(A.state.plan)); else await A.saveTrays('Some', row(A.state.plan, some));
      const r = LRFMerge.merge(base, copy(A.state.plan), copy(made[theirs](base)), { order: LRFSeedLib.DONE_ORDER });
      A.state.plan = T.settle(r.plan, how); A.state.undo.forEach(s => { s.joined = true; }); A.state.engine = LRFEngine.create(A.state.plan, LRFLibrary);
      const read = p => { const taken = new Set(T.wantedOf(T.kitchensOf(p, y)).flatMap(c => c.weeks.map(w => c.cropId + w.week))), x = p.plantings.filter(q => T.isSpare(q)); return [x.length, x.filter(q => !taken.has(q.cropId + q.liveTray.week)).length, !!T.extraOf(p, y)]; }, joined = read(A.state.plan);
      A.undo(); return [joined, read(A.state.plan)]; }'''
    keep = js("JSON.stringify(LRFApp.state.plan)")
    back = lambda: js("k => { const A = LRFApp; A.state.plan = JSON.parse(k); A.state.engine = LRFEngine.create(A.state.plan, LRFLibrary); }", keep)
    js("() => { window.kept = [...LRFApp.state.undo]; const T = LRFTrays, A = LRFApp; A.state.plan = T.setExtras(A.state.plan, A.planYear(), {}, { records: {} }); A.state.engine = LRFEngine.create(A.state.plan, LRFLibrary); }")
    got_a = js(JOIN, ["extras", "long"]); back()
    js("() => { const T = LRFTrays, A = LRFApp; A.state.plan = T.setExtras(A.state.plan, A.planYear(), {}, { records: {} }); A.state.engine = LRFEngine.create(A.state.plan, LRFLibrary); }")
    got_b = js(JOIN, ["some", "extras"]); back(); js("() => { LRFApp.state.undo.splice(0, Infinity, ...window.kept); LRFApp.state.redo.length = 0; }")
    check("extras added here and a longer season joined from another device: Undo leaves no extra behind", got_a[0][0] > 0 and got_a[0][1] == 0 and got_a[1] == [0, 0, False], got_a)
    check("a crop added to a kitchen here and extras joined from another device: Undo leaves no extra in a week no kitchen takes", got_b[0][0] > got_b[1][0] > 0 and got_b[1][1] == 0 and got_b[1][2], got_b)
    # on one device alone: a week whose sowing day was past got no extra, and its tray is put off to a day still ahead
    alone = js("""async () => {
      const T = LRFTrays, A = LRFApp, y = A.planYear(), swap = p => { A.state.plan = p; A.state.engine = LRFEngine.create(p, LRFLibrary); }, whole = A.state.plan, undos = [...A.state.undo], kitchen = T.kitchensOf(whole, y)[0].id;
      const bare = T.setExtras(whole, y, {}, { records: {} }), b = bare.plantings.find(p => p.liveTray && p.liveTray.planId === kitchen);
      swap(T.setExtras(bare, y, { [b.cropId]: 1 }, { today: T.add(b.date, 1), records: {} }));
      const mine = () => A.state.plan.plantings.filter(p => T.isSpare(p)).map(p => [p.id, p.date, p.trays]), start = A.contentKey(), had = JSON.stringify(mine());
      A.commit('Put off', [{ before: b, after: LRFWeek.delay(A.state.engine, b, 'sow', T.add(b.date, 3)).planting }], { unchecked: true });
      const put = A.contentKey(); A.undo(); const back = A.contentKey() === start; A.redo(); const again = A.contentKey() === put; A.undo();
      const out = [back, again, A.contentKey() === start, JSON.stringify(mine()) === had, mine().length > 0];
      swap(whole); A.state.undo.splice(0, Infinity, ...undos); A.state.redo.length = 0; return out; }""")
    check("with no other device, Undo and Redo change what the step holds and no extra", alone == [True] * 5, alone)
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
