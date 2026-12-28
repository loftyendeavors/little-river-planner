"""The Nursery view (it was the Trays view until 0.31) in headless Chrome, on the plan the app ships with: figures, editing demand, undo, seed rate, the newer-plan notice.
Since 0.31 the view has four tabs (Bench room, Live trays, Supplies, Set-up): the check goes to the tab each thing is on.
usage: python3 -I trays_check.py <app-dir-or-html-file> <shots-dir> [device|cloud|file]
"""
import functools
import http.server
import json
import sys
import threading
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

    if scenario == "cloud":
        # A stand-in for the page database: same calls, same 256 KiB document limit, kept in memory.
        page.add_init_script("""
          window.__docs = new Map(); window.__writes = 0; window.__maxDoc = 0;
          const snap = path => ({ id: path.split('/').pop(), exists: window.__docs.has(path), data: () => window.__docs.has(path) ? JSON.parse(window.__docs.get(path)) : undefined, metadata: { fromCache: false, hasPendingWrites: false } });
          const doc = path => ({ path,
            get: async () => snap(path),
            set: async data => { const text = JSON.stringify(data); const bytes = new TextEncoder().encode(text).length; if (bytes > 256 * 1024) { const e = new Error('document over 256 KiB: ' + path + ' ' + bytes); e.code = 'invalid_argument'; throw e; } window.__maxDoc = Math.max(window.__maxDoc, bytes); window.__writes++; window.__docs.set(path, text); },
            delete: async () => { window.__docs.delete(path); },
            onSnapshot: () => () => {} });
          window.claude = { use: async name => name === 'db' ? { doc } : null };
        """)

    def js(expr):
        return page.evaluate(f"(() => {{ const A = LRFApp, S = A.state, E = LRFEngine, T = LRFTrays, eng = S.engine; return {expr}; }})()")

    def settle(frames=2):
        page.evaluate(
            "(n) => new Promise(res => { const step = k => k <= 0 ? res() : requestAnimationFrame(() => step(k - 1)); step(n); })",
            frames,
        )

    def wait_until(expr, timeout=5000):
        try:
            page.wait_for_function(
                f"() => {{ const A = LRFApp, S = A.state, E = LRFEngine, T = LRFTrays, eng = S.engine; return Boolean({expr}); }}",
                timeout=timeout,
            )
            return True
        except Exception:
            return False

    def ready():
        page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=20000)
        settle()

    def toast():
        return js("({text: document.querySelector('#toast span') ? document.querySelector('#toast span').textContent : '', action: document.querySelector('#toast .toast-action') ? document.querySelector('#toast .toast-action').textContent : null})")

    def tab(name):   # one of the Nursery's pages
        js(f"LRFTraysView.setTab('{name}')")
        wait_until(f"LRFTraysView.tab() === '{name}'", timeout=3000)
        settle()

    def stats():   # Live trays' figures and the Benches page's reading of the season; the tab that was open is left open
        was = js("LRFTraysView.tab()")
        out = {}
        for name in ("live", "benches"):
            tab(name)
            if name == "benches":
                out["Season"] = js("document.querySelector('[data-hook=\"bench-reading\"]').textContent")
            else:
                out.update(js("(() => { const said = (document.getElementById('ltNote') || {}).textContent || '', seed = document.querySelector('.np-lt tfoot [data-f=seed]'); return { trays: (said.match(/^[\\d,]+/) || [''])[0], revenue: (said.match(/\\$[\\d,]+/) || [''])[0], seed: seed ? seed.textContent : '—' }; })()"))
        tab(was)
        return out

    def typed(selector, value):
        before_undo = js("S.undo.length")
        before_toast = toast()["text"]
        page.fill(selector, str(value))
        page.dispatch_event(selector, "change")
        wait_until(f"S.undo.length !== {before_undo} || ((document.querySelector('#toast span') || {{}}).textContent || '') !== {json.dumps(before_toast)}", timeout=5000)
        settle()

    def window(row, hook):   # a crop's own window, from its line
        page.click(f'.np-lt tbody tr[data-row="{row}"] [data-hook="{hook}"]')
        page.wait_for_selector('dialog[data-hook="live-crop"][open]')

    def shut():
        page.click('dialog.np-dialog[open] header button')
        wait_until("!document.querySelector('dialog.np-dialog[open]')", timeout=3000)
        settle()

    def undo_one():
        before_undo = js("S.undo.length")
        if before_undo <= 0:
            return
        page.keyboard.press("Control+z")
        wait_until(f"S.undo.length < {before_undo}", timeout=3000)
        settle()

    page.goto(url)
    ready()
    truth = js("(() => { const list = T.batches(eng, E), plan = (S.plan.liveTrayPlans || [])[0]; return {batches: list.length, trays: list.reduce((n, b) => n + b.trays, 0), revenue: list.reduce((n, b) => n + b.revenue, 0), plans: (S.plan.liveTrayPlans || []).length, rows: plan ? plan.rows.length : 0, plan: plan && plan.name, plantings: S.plan.plantings.length, crops: S.plan.crops.length}; })()")
    original = js("JSON.stringify({plans: S.plan.liveTrayPlans, trays: S.plan.plantings.filter(p => p.liveTray).map(p => [p.liveTray.key, p.date, p.trays, p.price, p.dtm, p.cropId]).sort(), crops: S.plan.crops})")
    go(page, 'trays')
    wait_until("S.view === 'trays' && !!document.getElementById('nuTitle')", timeout=5000)
    settle()
    opened_on = js("({tab: LRFTraysView.tab(), tabs: [...document.querySelectorAll('#nuTabs button')].map(b => b.textContent), nav: document.querySelector('[data-view-btn=\"trays\"]').textContent})")
    check("the view is the Nursery, and opens on This week with Benches, Live trays and Supplies beside it", opened_on["tab"] == "week" and opened_on["tabs"] == ["This week", "Benches", "Live trays", "Supplies"] and opened_on["nav"] == "Nursery", opened_on)
    st = stats()
    tab("benches")
    shown = js("({cols: document.querySelectorAll('.bn-weeks .bn-col').length, season: LRFBench.figures().weeks.length, bars: document.querySelectorAll('.bn-col .bn-cell i').length, cap: document.querySelector('.bn-kind-day[data-pool=heated]').textContent, library: getComputedStyle(document.querySelector('.library')).display})")
    tab("live")
    shown.update(js("({rows: document.querySelectorAll('.np-lt-crops-card tbody tr').length, weeks: document.querySelectorAll('.np-lt-weeks tbody tr').length, foot: [...document.querySelectorAll('.np-lt-crops-card tfoot td')].map(e => e.textContent)})"))
    check("the Live trays tab shows the saved demand plan and its season totals", truth["plans"] >= 1 and shown["rows"] == truth["rows"] and shown["weeks"] > 0 and st["trays"] == f"{truth['trays']:,}" and st["revenue"] == "$" + f"{round(truth['revenue']):,}" and shown["library"] == "none", {"stats": st, "shown": {k: shown[k] for k in ("rows", "weeks", "foot")}, "truth": truth})
    bench = js("(() => { let worst = null; for (let d = new Date(A.planYear(), 0, 1); d.getFullYear() === A.planYear(); d = E.addDays(d, 1)) { const r = eng.benchDay(d); if (!worst || r.total - r.cap > worst.total - worst.cap) worst = r; } return {total: worst.total, cap: worst.cap, over: worst.over, date: E.d2s(worst.date), spaces: eng.heatedTraySpaces()}; })()")
    fullest = st["Season"]
    check("the season on the benches has a column a week, says the room the benches hold, and names the fullest day", shown["cols"] == shown["season"] >= 20 and shown["bars"] >= 20 and f"of {bench['spaces']}" in shown["cap"] and f"{round(bench['total'])} of {bench['cap']}" in fullest and (bench["over"] <= 0.05 or "Over" in fullest), {"shown": {k: shown[k] for k in ("cols", "season", "bars", "cap")}, "bench": bench, "stat": fullest})
    # the trays themselves: plug trays by kind at their most, open trays under rockwool, and the live trays that leave
    tab("supplies")
    use = js("(() => { const f = LRFBench.figures(), rows = Object.fromEntries([...document.querySelectorAll('#bnSupplies tbody tr')].map(r => [r.dataset.supply, r.textContent])); let plug = new Map(), carriers = 0; for (let d = new Date(A.planYear(), 0, 1); d.getFullYear() === A.planYear(); d = E.addDays(d, 1)) { const u = eng.traysOn(d); carriers = Math.max(carriers, u.carriers); for (const t of u.plug) plug.set(t.id, Math.max(plug.get(t.id) || 0, t.n)); } return {rows, plug: [...plug], carriers, sold: f.flats.sold, liveTrays: T.batches(eng, E).reduce((n, b) => n + b.trays, 0)}; })()")
    check("on the Supplies tab, as a table of supplies: plug trays of each kind filled over the season and not said to come back (0.33), the open trays under rockwool, and the live trays that leave with the sale", all("filled over the season" in use["rows"].get(k, "") and "in use at once" not in use["rows"].get(k, "") for k, n in use["plug"]) and len(use["plug"]) >= 2 and f"{use['carriers']} in use at once, at the most" in use["rows"].get("open-holes", "") and "1 under each rockwool sheet" in use["rows"].get("open-holes", "") and use["carriers"] >= 1 and use["sold"] == use["liveTrays"] and f"{use['sold']} go out as live trays" in (use["rows"].get("open", "") + use["rows"].get("live-unsaid", "")), use)
    page.screenshot(path=str(shots / "t1-trays-top.png"))
    # hover a column: one readout, every kind that is there
    tab("benches")
    col = js("(() => { const f = LRFBench.figures(), many = w => f.shown.reduce((n, k) => n + (w.pools ? LRFBench.KINDS.filter(([s]) => w.pools[k][s] > 1e-9).length : 0), 0), n = f.weeks.map(many), best = Math.max(...n); return {i: n.indexOf(best), kinds: best + f.shown.length}; })()")
    js("document.querySelector('.tr-wrap .bn').scrollIntoView({block: 'start'})")
    settle()
    col = js(f"(() => {{ const r = document.querySelectorAll('.bn-weeks .bn-col')[{col['i']}].querySelector('.bn-cell').getBoundingClientRect(); return {{i: {col['i']}, kinds: {col['kinds']}, x: r.left + r.width / 2, y: r.top + r.height * 0.6}}; }})()")
    page.mouse.move(col["x"], col["y"])
    wait_until("document.querySelector('.bn-tip') && !document.querySelector('.bn-tip').hidden", timeout=3000)
    settle()
    tip = js("({hidden: document.querySelector('.bn-tip').hidden, rows: [...document.querySelectorAll('.bn-tip .bn-tip-row')].map(e => e.textContent), head: (document.querySelector('.bn-tip b') || {}).textContent})")
    check("pointing at a week reads out everything on the benches that week", not tip["hidden"] and len(tip["rows"]) == col["kinds"] and "Week of" in tip["head"], tip)
    page.screenshot(path=str(shots / "t2-benches.png"))
    page.mouse.move(5, 5)

    # change a weekly number: the batches follow, one undo puts everything back
    tab("live")
    first_row = js("S.plan.liveTrayPlans[0].rows[0]")
    weeks_summer = js("(() => { const m = T.schedule(S.plan.liveTrayPlans[0]); return m.weeks.filter(w => w.season === 'summer').length; })()")
    sel = f'.np-lt tr[data-row="{first_row["id"]}"] input[aria-label$="summer trays a week"]'
    typed(sel, first_row["summer"] + 2)
    after = js("(() => { const list = T.batches(eng, E); return {trays: list.reduce((n, b) => n + b.trays, 0), batches: list.length, plantings: S.plan.plantings.length, row: S.plan.liveTrayPlans[0].rows[0].summer, undo: S.undo.length, focus: document.activeElement && document.activeElement.getAttribute('aria-label')}; })()")
    t = toast()
    check("two more trays a week in summer adds exactly those trays, as one step with Undo", after["trays"] == truth["trays"] + 2 * weeks_summer and after["row"] == first_row["summer"] + 2 and stats()["trays"] == f"{after['trays']:,}" and t["action"] == "Undo" and "→" in t["text"], {"after": after, "weeks": weeks_summer, "toast": t})
    sameBatches = js("(() => { const m = T.schedule(S.plan.liveTrayPlans[0]), have = S.plan.plantings.filter(p => p.liveTray).map(p => [p.liveTray.key, p.date, p.trays, p.price].join('|')).sort(), want = m.batches.map(b => [b.key, b.sow, b.trays, b.price].join('|')).sort(); return JSON.stringify(have) === JSON.stringify(want); })()")
    check("the plantings are the batches the edited demand asks for", sameBatches)
    undo_one()
    check("undo restores the demand and every batch", js("JSON.stringify({plans: S.plan.liveTrayPlans, trays: S.plan.plantings.filter(p => p.liveTray).map(p => [p.liveTray.key, p.date, p.trays, p.price, p.dtm, p.cropId]).sort(), crops: S.plan.crops})") == original and stats()["trays"] == f"{truth['trays']:,}")
    typed(sel, "2.5")
    check("a number that makes no sense is refused and put back", js("S.plan.liveTrayPlans[0].rows[0].summer") == first_row["summer"] and page.input_value(sel) == str(first_row["summer"]) and "whole number" in toast()["text"], toast())

    # seed per tray: the one figure the plan was missing for seed
    seed_sel = f'dialog[data-hook="live-crop"] input[aria-label$="grams of seed per tray"]'
    row_trays = js(f"T.batches(eng, E).filter(b => b.p.liveTray && b.p.liveTray.rowId === '{first_row['id']}').reduce((n, b) => n + b.trays, 0)")
    # since 0.28 a tray crop with no weight is taken as sown in cells: this one is said to be broadcast in an open tray first
    before_undo = js("S.undo.length")
    window(first_row["id"], "live-how")
    page.click("dialog[data-hook='live-crop'] .np-seg button:text-is('Open tray')")
    wait_until(f"S.undo.length > {before_undo}", timeout=5000)
    settle()
    typed(seed_sel, 12)
    shut()
    seeded = js(f"(() => {{ const c = eng.crop('{first_row['cropId']}'), need = LRFSeedLib.required(eng).rows.find(r => r.crop && r.crop.id === c.id && r.unit === 'g'); return {{seedG: c.seedG, total: need && need.total, saved: (S.plan.crops.find(x => x.id === c.id) || {{}}).seedG}}; }})()")
    check("grams of seed per tray is saved on the crop, and the seed list counts it", seeded["saved"] == 12 and seeded["total"] == row_trays * 12 and stats()["seed"] != "—", {"seeded": seeded, "trays": row_trays, "stat": stats()["seed"]})
    undo_one()
    undo_one()

    # add a crop the planner already knows, give it demand, take it out again
    crops_before = js("S.plan.crops.length")
    before_undo = js("S.undo.length")
    page.click('[data-hook="live-crop-new"]')
    page.fill('dialog[data-hook="live-add-crop"] input[aria-label="Crop to add"]', "Pea shoots")
    page.click('[data-hook="live-crop-add"]')
    wait_until(f"S.undo.length > {before_undo}", timeout=5000)
    settle()
    added = js("(() => { const rows = S.plan.liveTrayPlans[0].rows, r = rows[rows.length - 1]; return {n: rows.length, name: r.name, cropId: r.cropId, days: r.days, price: r.price, crops: S.plan.crops.length, known: !!eng.crop(r.cropId), id: r.id}; })()")
    check("a crop the planner already keeps is added without making a second copy of it", added["n"] == truth["rows"] + 1 and added["known"] and added["crops"] == crops_before and added["days"] >= 1, added)
    page.wait_for_selector('dialog[data-hook="live-crop"][open]')   # its figures are asked for next
    typed('dialog[data-hook="live-crop"] input[aria-label$="spring trays a week"]', 3)
    shut()
    grown = js(f"S.plan.plantings.filter(p => p.liveTray && p.liveTray.rowId === '{added['id']}').length")
    check("its weekly trays become batches", grown > 0 and js(f"S.plan.plantings.filter(p => p.liveTray && p.liveTray.rowId === '{added['id']}').every(p => p.cropId === '{added['cropId']}' && p.trays === 3)"), {"batches": grown})
    before_undo = js("S.undo.length")
    window(added["id"], "live-more")
    page.click('[data-hook="live-take-out"]')
    wait_until(f"S.undo.length > {before_undo}", timeout=5000)
    settle()
    check("taking a crop out removes its batches", js(f"S.plan.plantings.filter(p => p.liveTray && p.liveTray.rowId === '{added['id']}').length") == 0 and js("S.plan.liveTrayPlans[0].rows.length") == truth["rows"])
    # a shorter season
    through = js("S.plan.liveTrayPlans[0].through")
    typed('.np-lt input[aria-label="Last week"]', js("T.add(S.plan.liveTrayPlans[0].through, -28)"))
    check("an earlier last week drops the batches after it", js("T.batches(eng, E).length") < truth["batches"] and js("S.plan.liveTrayPlans[0].through") != through)
    for _ in range(12):
        if js("S.undo.length") == 0:
            break
        undo_one()
    check("undoing every step gives back exactly the plan that was loaded", js("JSON.stringify({plans: S.plan.liveTrayPlans, trays: S.plan.plantings.filter(p => p.liveTray).map(p => [p.liveTray.key, p.date, p.trays, p.price, p.dtm, p.cropId]).sort(), crops: S.plan.crops})") == original and js("S.plan.plantings.length") == truth["plantings"])

    # where the sheltered crates stand
    before_peak = stats()["Season"]
    tab("setup")   # 0.31: where the crates are counted is said on Set-up, under "How trays and crates are counted"
    link = page.locator("#bnCount [data-hook='bench-crates-floor']")   # L3: a square tick, "Sheltered crates stand on the floor"
    check("where the sheltered crates are counted is a choice on the Set-up tab (0.31)", link.count() == 1, link.count())
    if link.count():
        before_undo = js("S.undo.length")
        link.click()
        wait_until(f"S.undo.length > {before_undo}", timeout=5000)
        settle()
        tab("benches")
        on = js("({bench: eng.cratesOnBenches, own: S.plan.lrfNext.crates, kinds: LRFBench.figures().kinds.map(k => k[1])})")
        on["stat"] = stats()["Season"]
        check("counting the sheltered crates on the benches adds them to the chart; undo takes them off again", on["bench"] and on["own"] == "bench" and "Sheltered crates" in on["kinds"] and on["stat"] != before_peak, on)
        undo_one()
        check("crates are back on the floor", not js("eng.cratesOnBenches") and stats()["Season"] == before_peak)
    # trays open on a Monday
    tab("live")
    opened = js("({from: S.plan.liveTrayPlans[0].from, rule: S.plan.lrfNext.trayStart || null})")
    from_sel = '.np-lt input[aria-label="First ready date"]'
    if opened["rule"] == "monday":
        sat = js("T.add(T.monday(S.plan.liveTrayPlans[0].from), 5)")
        typed(from_sel, sat)
        check("with trays wanted on Mondays, a mid-week first date opens on the Monday after it", js("S.plan.liveTrayPlans[0].from") == js(f"T.mondayOnOrAfter('{sat}')") and "Monday after" in toast()["text"], toast())
        undo_one()
        js("A.setOwn('trayStart', null, 'test: rule off')")
        settle()
    sat = js("T.add(T.monday(S.plan.liveTrayPlans[0].from), -2)")
    typed(from_sel, sat)
    callout = js("({from: S.plan.liveTrayPlans[0].from, text: (document.querySelector('[data-hook=\"live-midweek\"] p') || {}).textContent, button: (document.querySelector('[data-hook=\"live-midweek\"] button') || {}).textContent})")
    check("without that rule a mid-week opening is kept, and the page says what it doubles", callout["from"] == sat and callout["text"] and "mid-week" in callout["text"] and callout["button"] and callout["button"].startswith("Open on Mon"), callout)
    before_undo = js("S.undo.length")
    page.click('[data-hook="live-midweek"] button')
    wait_until(f"S.undo.length > {before_undo}", timeout=5000)
    settle()
    fixed = js("({from: S.plan.liveTrayPlans[0].from, rule: S.plan.lrfNext.trayStart, callout: !!document.querySelector('[data-hook=live-midweek]'), monday: new Date(S.plan.liveTrayPlans[0].from + 'T12:00:00').getDay(), batchesOk: S.plan.plantings.filter(p => p.liveTray).every(p => p.liveTray.ready >= S.plan.liveTrayPlans[0].from)})")
    check("one click opens it on the Monday and makes that the rule here", fixed["from"] == js(f"T.mondayOnOrAfter('{sat}')") and fixed["rule"] == "monday" and not fixed["callout"] and fixed["monday"] == 1 and fixed["batchesOk"], fixed)
    for _ in range(6):
        if js("S.undo.length") == 0:
            break
        undo_one()
    check("and it all undoes", js("S.plan.liveTrayPlans[0].from") == opened["from"] and (js("S.plan.lrfNext.trayStart || null") == opened["rule"]))
    # a sown batch is history; the rest of the plan still follows demand
    batch = js("(() => { const p = S.plan.plantings.find(p => p.liveTray && p.liveTray.rowId === S.plan.liveTrayPlans[0].rows[0].id); return {id: p.id, trays: p.trays, date: p.date}; })()")
    js(f"A.recordSowing('{batch['id']}', {{date: A.today(), quantity: 0}})")
    settle()
    typed(sel, first_row["summer"] + 1)
    typed(f'.np-lt tr[data-row="{first_row["id"]}"] input[aria-label$="spring trays a week"]', first_row["spring"] + 3)
    held = js(f"(() => {{ const p = S.plan.plantings.find(p => p.id === '{batch['id']}'), others = S.plan.plantings.filter(p => p.liveTray && p.liveTray.rowId === '{first_row['id']}' && p.id !== '{batch['id']}'); return {{trays: p.trays, date: p.date, sown: !!(p.done && p.done.sow), spring: S.plan.liveTrayPlans[0].rows[0].spring, moved: others.filter(q => q.trays === {first_row['spring'] + 3}).length, note: (document.querySelector('[data-hook=live-sown]') || {{}}).textContent, inputs: document.querySelectorAll('.np-lt input:disabled').length, sownChips: document.querySelectorAll('.np-lt-sow[data-sown]').length}}; }})()")
    t = toast()
    check("a sown batch keeps its trays and date while the others take the new number, and nothing is locked", held["sown"] and held["trays"] == batch["trays"] and held["date"] == batch["date"] and held["spring"] == first_row["spring"] + 3 and held["moved"] > 0 and "left as recorded" in t["text"] and "already sown" in held["note"] and held["sownChips"] == 1, {"held": held, "toast": t})
    page.click('[data-hook="live-kitchen-open"]')
    page.click('[data-hook="live-delete"]')
    page.wait_for_selector("dialog.dialog")
    said = page.locator("dialog.dialog p").inner_text()
    before_undo = js("S.undo.length")
    page.locator("dialog.dialog .btn.danger").click()
    wait_until(f"S.undo.length > {before_undo}", timeout=5000)
    settle()
    gone = js(f"(() => {{ const p = S.plan.plantings.find(p => p.id === '{batch['id']}'); return {{plans: (S.plan.liveTrayPlans || []).length, planned: S.plan.plantings.filter(p => p.liveTray).length, kept: !!p && !p.liveTray && !!(p.done && p.done.sow), batches: T.batches(eng, E).length, empty: !!document.querySelector('[data-hook=live-start]')}}; }})()")
    check("deleting the plan takes its unsown batches and leaves the sown one on the benches", gone["plans"] == truth["plans"] - 1 and gone["planned"] == 0 and gone["kept"] and gone["batches"] == 1 and "already sown stay" in said, {"gone": gone, "said": said})
    for _ in range(8):
        if js("S.undo.length") == 0:
            break
        undo_one()
    check("every one of those steps undoes, the sowing included", js("JSON.stringify({plans: S.plan.liveTrayPlans, trays: S.plan.plantings.filter(p => p.liveTray).map(p => [p.liveTray.key, p.date, p.trays, p.price, p.dtm, p.cropId]).sort(), crops: S.plan.crops})") == original and not js(f"!!(S.plan.plantings.find(p => p.id === '{batch['id']}').done)"))

    # week by week: a week pressed opens it on Week, and is the one marked on the way back
    wk = js("(() => { const rows = [...document.querySelectorAll('.np-lt-weeks tbody tr')], mid = rows[Math.floor(rows.length / 2)]; return {n: rows.length, week: mid.dataset.week, chips: [...document.querySelectorAll('.np-lt-sow')].reduce((n, e) => n + Number(e.dataset.trays), 0), batches: T.batches(eng, E).reduce((n, b) => n + b.trays, 0)}; })()")
    page.locator(f'.np-lt-weeks tbody tr[data-week="{wk["week"]}"] [data-hook="live-week-open"]').click()
    wait_until("LRFTraysView.tab() === 'week'", timeout=3000)
    settle()
    opened = js("[LRFTraysView.tab(), LRFSowView.where().week]")
    tab("live")
    now = js("({date: E.d2s(S.date), marked: (document.querySelector('.np-lt-weeks tr[data-now]') || {dataset: {}}).dataset.week})")
    check("every tray to sow is in the weeks under the week it is sown, and a week pressed opens it on This week", wk["chips"] == wk["batches"] and now["date"] == wk["week"] and now["marked"] == wk["week"] and opened == ["week", wk["week"]], {"wk": wk, "now": now})
    page.screenshot(path=str(shots / "t3-weeks.png"))
    page.screenshot(path=str(shots / "t4-trays-full.png"), full_page=False)

    # the seed list knows the tray crops; the other views still open
    for view in ("seeds", "assume", "timeline", "harvest", "map"):
        go(page, view)
        wait_until(f"S.view === '{view}'", timeout=5000)
        settle()
    check("the other views still open", js("S.view") == "map" and js("!!document.querySelector('#mapPage').offsetParent"))
    if js("A.storage()") != "memory":
        wait_until("(document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'", timeout=5000)

    if scenario == "cloud":
        # leave one real change in place, then read the plan back out of the page database
        go(page, 'trays')
        wait_until("S.view === 'trays'", timeout=5000)
        settle()
        tab("live")
        writes_before = js("window.__writes")
        typed(sel, first_row["summer"] + 1)
        wait_until(f"window.__writes > {writes_before} && (document.getElementById('saveState') || {{ dataset: {{}} }}).dataset.state === 'saved'", timeout=10000)
        cloud = page.evaluate("""(async () => { const deepEqual = (a, b) => { if (a === b) return true; if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false; if (Array.isArray(a) !== Array.isArray(b)) return false; const ka = Object.keys(a), kb = Object.keys(b); return ka.length === kb.length && ka.every(k => deepEqual(a[k], b[k])); };
          const store = LRFStore.create(() => {}); await store.connect(); const again = await store.load();
          return { backend: store.backend, docs: window.__docs.size, largestDocBytes: window.__maxDoc, same: deepEqual(again, LRFApp.state.plan), plans: (again.liveTrayPlans || []).length, summer: again.liveTrayPlans[0].rows[0].summer }; })()""")
        check("the page database holds exactly the plan on screen, demand plan included", cloud["backend"] == "cloud" and cloud["same"] and cloud["plans"] == truth["plans"] and cloud["summer"] == first_row["summer"] + 1 and cloud["largestDocBytes"] < 256 * 1024, cloud)
    # a copy of the page built from a newer backup than the plan saved here says so, and switches on request
    if js("A.storage()") == "device":
        plan_store.wait_for(page, "text => !!text", timeout=5.0)
        page.evaluate("localStorage.setItem('lrf.tryCard', '0')")   # the newer-plan notice is read in the Timeline's side panel; the card is the default since #175
        older_plan = plan_store.read_json(page)
        older_plan["lrfNext"] = {**(older_plan.get("lrfNext") or {}), "backup": "2026-11-01T00:00:00.000Z"}
        older_plan["plantings"] = older_plan["plantings"][:len(older_plan["plantings"]) - 100]
        plan_store.write_json(page, older_plan)
        page.reload()
        ready()
        js("A.setView('timeline')"); page.wait_for_timeout(400)
        older = js("({plantings: S.plan.plantings.length, notice: !!document.querySelector('.insp-section.newer'), text: (document.querySelector('.insp-section.newer .help') || {}).textContent})")
        page.screenshot(path=str(shots / "t5-newer-plan.png"))
        check("an older plan saved in this browser is opened, with a notice that a newer one came with the page", older["plantings"] == truth["plantings"] - 100 and older["notice"] and f"{truth['plantings']}" in older["text"], older)
        page.locator(".insp-section.newer .btn", has_text="Keep this one").click()
        plan_store.wait_for(
            page,
            "text => !!((JSON.parse(text || '{}').lrfNext || {}).passedOver) && (document.getElementById('saveState') || { dataset: {} }).dataset.state === 'saved'",
            timeout=5.0,
        )
        page.reload()
        ready()
        js("A.setView('timeline')"); page.wait_for_timeout(400)
        check("'Keep this one' is remembered", not js("!!document.querySelector('.insp-section.newer')") and js("S.plan.plantings.length") == truth["plantings"] - 100)
        reopened_plan = plan_store.read_json(page)
        reopened_plan.get("lrfNext", {}).pop("passedOver", None)
        plan_store.write_json(page, reopened_plan)
        page.reload()
        ready()
        js("A.setView('timeline')"); page.wait_for_timeout(400)
        page.locator(".insp-section.newer .btn.primary").click()
        page.wait_for_selector("dialog.dialog")
        with page.expect_navigation(timeout=20000):
            page.locator("dialog.dialog .btn.danger").click()
        ready()
        js("A.setView('timeline')"); page.wait_for_timeout(400)
        switched = js("({plantings: S.plan.plantings.length, notice: !!document.querySelector('.insp-section.newer'), trays: (S.plan.liveTrayPlans || []).length, source: S.plan.lrfNext.source})")
        check("'Use the newer plan' replaces it after a confirmation", switched["plantings"] == truth["plantings"] and not switched["notice"] and switched["trays"] == truth["plans"], switched)
    browser.close()
if server:
    server.shutdown()
check("no errors in the console", not errors, errors[:8])
print(json.dumps({"scenario": scenario, "passed": len(results) - len(failed), "of": len(results), "failed": failed, "results": {k: v for k, v in results.items() if not v["ok"]}}, indent=1))
sys.exit(1 if failed else 0)
