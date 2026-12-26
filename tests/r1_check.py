"""Preview 0.31 (R1, where things live) in a real browser: the top bar in three groups, the Nursery on Week with its other pages and
the benches always open on Set-up, nursery and field apart in Tasks with a scope that is remembered, To settle counted in the header,
the weekly amount reached from the head of Harvest and from a crop's row, and the words that had gone stale.
Nothing here works a figure out anew, so every figure on the page is checked against the engine's own.
The page is told it is Wednesday May 5 of the plan's year.
usage: python3 -I r1_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1480, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go, bar as bar_now
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1280")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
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
def fake(y):   # the page's clock: Wednesday May 5 of the plan's year, ten in the morning
    return f"(() => {{ const R = Date, off = new R({y}, 4, 5, 10).getTime() - R.now(); class D extends R {{ constructor(...a) {{ if (a.length) super(...a); else super(R.now() + off); }} static now() {{ return R.now() + off; }} }} window.Date = D; }})();"
# The two halves, written out here and not read from the page: nursery is the raising of the plant, field is planting and seed sown in place.
NURSERY_SOW, NURSERY_JOBS, FIELD_SOW, FIELD_JOBS = ["plugs", "rockwool", "live"], ["potup", "harden"], ["direct"], ["plant", "move", "out"]
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, N = LRFNursery, B = LRFBench, V = LRFSowView, NV = LRFTraysView, T = LRFTrays, $ = id => document.getElementById(id), eng = S.engine, year = A.planYear(), now = T.monday(A.today());"
       f"const NS = {json.dumps(NURSERY_SOW)}, NJ = {json.dumps(NURSERY_JOBS)}, FS = {json.dumps(FIELD_SOW)}, FJ = {json.dumps(FIELD_JOBS)};"
       "const sowOf = () => V.figures().list.filter(l => l.week === now), jobsOf = () => V.jobs().filter(l => l.week === now && !l.passed);"
       "const want = () => ({ nursery: sowOf().filter(l => NS.includes(l.kind)).length + jobsOf().filter(l => NJ.includes(l.section)).length, field: sowOf().filter(l => FS.includes(l.kind)).length + jobsOf().filter(l => FJ.includes(l.section)).length });"
       "const rowsIn = sel => document.querySelectorAll(sel + ' tbody tr[data-line]').length, txt = id => ($(id) || {}).textContent || '';")
STALE = ["Bench room", "Sowing tab", "Trays view", "Week view", "Sowing view", "Review…", "starting point", "Link reader", "link reader", "Assumptions tab", "Benches…", "supplier page”"]
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    def open_page(width, height, ctx=None):
        ctx = ctx or browser.new_context(viewport={"width": width, "height": height}, color_scheme="light")
        ctx.add_init_script(SIDE_PANEL)
        page = ctx.new_page(); page.add_init_script(fake(2027))
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
        if backup and page.evaluate("LRFApp.isSample()"):
            page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(1200)
        return ctx, page
    ctx, page = open_page(WIDTH, 900)
    js = lambda body: page.evaluate("(() => { " + PRE + " " + body + " })()")
    wait = lambda ms=350: page.wait_for_timeout(ms)
    def has(sel): return page.locator(sel).count() > 0
    def click(sel, ms=400):   # a thing a fault has removed is not clicked: the named line after it fails, and the check goes on
        if not has(sel): wait(100); return False
        page.locator(sel).first.click(); wait(ms); return True
    key0 = js("return A.contentKey()")
    start = js("return { n: S.plan.plantings.length, undo: S.undo.length, today: A.today(), now };")
    check("the page believes it is May 5 of the plan's year, with a plan in it and nothing to undo", start["today"].endswith("-05-05") and start["now"].endswith("-05-03") and start["n"] > 300 and start["undo"] == 0, start)

    # ── the bar: six words, and the pages of the open one beside it (#1302); how it fits is held by polish_check.py ──
    bar = js("""const words = [...document.querySelectorAll('.np-word')];
      return { order: words.map(w => [w.querySelector('[data-word-btn]').textContent, ...[...w.querySelectorAll('[data-view-btn]')].map(b => b.dataset.viewBtn)]), titles: [...document.querySelectorAll('[data-hook="view-tab"]')].every(b => (b.title || '').length > 10) };""")
    check("the bar reads Today, Plan, Nursery, Houses & Fields, Harvest, Crops, and every page has its place under one of them, by the id it always had (the Nursery is still the view 'trays', Tasks still 'sow')",
          bar["order"] == [["Today", "sow"], ["Plan", "map", "timeline", "succession"], ["Nursery", "trays"], ["Houses & Fields", "climate", "water"], ["Harvest", "orders", "harvest"], ["Crops", "assume", "seeds"]], bar)
    check("each page says in a tooltip what it is for", bar["titles"], bar)
    wait(400)
    crowd = js("const s = $('saveState'), was = [s.textContent, s.dataset.state]; s.textContent = 'Browser full · not saved · click to retry'; s.dataset.state = 'error'; return was;"); wait(300)
    full = bar_now(page); js("const s = $('saveState'); [s.textContent, s.dataset.state] = %s; return 0;" % json.dumps(crowd)); wait(200)
    check("the bar fits on one line with Loose ends counted and the longest save note: nothing clipped, nothing off the side", full["whole"] and bool(full["said"]) and full["high"] <= 60 and bar_now(page)["whole"], full)

    # ── To settle, in the header: since the frame it is a row of Loose ends (tests/loose_check.py holds the list itself) ──
    st = js("""const b = $('settleBadge'), cs = getComputedStyle(b);
      return { hidden: b.hidden, text: b.textContent, count: LRFPanels.settleCount(), lots: LRFPanels.looseEnds().filter(r => r.key === 'lots').reduce((n, r) => n + r.n, 0), raw: (() => { const c = LRFRails.cleanup(eng); return { groups: c.groups.length, long: new Set(c.long.map(x => x.r.b.gardenId + '|' + x.want + '|' + x.cap)).size }; })(),
        bg: cs.backgroundColor, flagBg: (() => { const p = document.createElement('i'); p.style.background = 'var(--flag-soft)'; document.body.append(p); const c = getComputedStyle(p).backgroundColor; p.remove(); return c; })(), title: b.title };""")
    n_settle = st["raw"]["groups"] + st["raw"]["long"]
    said = lambda n: "Loose ends" + (str(n + st["lots"]) if n + st["lots"] else "")   # what the button reads with n to settle
    check("the header counts what waits under To settle: ground booked twice, and plantings longer than their bed a garden at a time", n_settle > 0 and not st["hidden"] and st["text"] == said(n_settle) and st["count"] == n_settle, st)
    check("it is quiet: the page's own ink on its own surface, not the colour of a warning, and its tooltip says what it counts", st["bg"] != st["flagBg"] and "booked twice" in st["title"], st)
    go(page, 'sow'); wait(500)
    click("#settleBadge", 300); click('#looseList [data-loose="ground"]', 600)
    went = js("const el = $('toSettle'), host = $('inspectorBody'); return { view: S.view, sel: S.sel, there: !!el, head: el ? el.querySelector('h3').textContent : '', seen: el ? el.getBoundingClientRect().top < innerHeight - 80 && el.getBoundingClientRect().top >= host.getBoundingClientRect().top - 4 : false, fixes: el ? el.querySelectorAll('.fix').length : 0, undo: S.undo.length, key: A.contentKey() };")
    check("a click on it from another view goes to the map with the list in view, whole, and changes nothing", went["view"] == "map" and went["sel"] is None and went["there"] and went["head"] == f"To settle · {n_settle}" and went["seen"] and went["fixes"] == n_settle and went["undo"] == 0 and went["key"] == key0, went)
    # a box above the list comes and goes (pictures being read after a backup is loaded): the list stays where the click put it
    held = js("""const host = $('inspectorBody'), real = A.photoGaps, top = () => { const el = $('toSettle'); return el ? Math.round(el.getBoundingClientRect().top - host.getBoundingClientRect().top) : null; };
      const out = { before: top(), boxBefore: !!$('photoGaps') };
      A.photoGaps = () => ({ map: true, varieties: 3 }); A.emit('photos'); out.withBox = top(); out.box = !!$('photoGaps'); out.boxHigh = $('photoGaps') ? Math.round($('photoGaps').getBoundingClientRect().height) : 0;
      A.photoGaps = real; A.emit('photos'); out.without = top(); out.boxAfter = !!$('photoGaps');
      host.dispatchEvent(new WheelEvent('wheel', { deltaY: 1, bubbles: true }));
      const at = host.scrollTop; A.photoGaps = () => ({ map: true, varieties: 3 }); A.emit('photos'); out.touched = top(); out.same = host.scrollTop === at;
      A.photoGaps = real; A.emit('photos'); out.key = A.contentKey(); out.undo = S.undo.length; return out;""")
    check("a box that comes or goes above the list does not push it out of sight; once the panel is scrolled by hand it is left alone", held["before"] is not None and abs(held["before"]) <= 4 and held["box"] != held["boxBefore"] and held["boxHigh"] > 60 and abs(held["withBox"]) <= 4 and abs(held["without"]) <= 4
          and held["same"] and abs(held["touched"]) > 60 and held["key"] == key0 and held["undo"] == 0, held)
    if click("#toSettle .fix .fix-btn", 700):
        page.evaluate("Promise.race([LRFPanels.settled().then(() => true), new Promise(r => setTimeout(() => r(false), 5000))])")   # the count is worked out when the page is at rest (#256): wait for it, not for a time
        less = js("return { text: $('settleBadge').hidden ? '' : $('settleBadge').textContent, count: LRFPanels.settleCount(), undo: S.undo.length };")
        js("A.undo()"); wait(600); page.evaluate("Promise.race([LRFPanels.settled().then(() => true), new Promise(r => setTimeout(() => r(false), 5000))])")
        again = js("return { text: $('settleBadge').textContent, key: A.contentKey() };")
        check("settling one takes one off the count, and undoing puts it back", less["count"] == n_settle - 1 and less["text"] in ((said(n_settle - 1),) if n_settle > 1 or st["lots"] else ("Loose ends", "")) and less["undo"] == 1 and again["text"] == said(n_settle) and again["key"] == key0, [less, again])
    else: check("settling one takes one off the count, and undoing puts it back", False, "no fix to press")
    page.screenshot(path=str(shots / f"r1-settle-{WIDTH}.png"))

    # ── the Nursery: it opens on This week; its four pages are tabs, and Set-up opens from Benches ──
    go(page, 'trays'); wait(700)
    nu = js("""const tabs = [...document.querySelectorAll('#nuTabs button[data-tab]')], keys = [...document.querySelectorAll('#nuHead button')].map(b => b.getBoundingClientRect());
      return { tab: NV.tab(), title: txt('nuTitle'), tabs: tabs.map(b => [b.dataset.tab, b.textContent, b.getAttribute('aria-current')]), past: Math.round(Math.max(...keys.map(r => r.right)) - innerWidth),
        top: Math.round($('nuTabs').getBoundingClientRect().top), clipped: tabs.filter(b => b.scrollWidth > b.clientWidth + 1).length, library: getComputedStyle(document.querySelector('.library')).display };""")
    check("the view is the Nursery and opens on This week, with Benches, Live trays and Supplies as its other tabs, and no key of its head cut", nu["tab"] == "week" and nu["tabs"] == [["week", "This week", "page"], ["benches", "Benches", None], ["live", "Live trays", None], ["supplies", "Supplies", None]] and nu["past"] <= 0 and nu["clipped"] == 0, nu)
    mine = js("""const rows = [...document.querySelectorAll('[data-hook="nursery-job"], [data-hook="nursery-done"]')].flatMap(r => (r.dataset.keys || r.dataset.line).split(' ')).sort(), now0 = A.today(), open = x => x.state === 'open' || x.state === 'part', end = T.add(now, 6);
      return { got: rows, mine: V.tasks().filter(x => x.half === 'nursery' && ((open(x) && x.due <= end && !(x.before && x.due < now0)) || (!open(x) && x.on && x.on >= now && x.on <= end))).map(x => x.key).sort(), bench: !!$('bnRoom') };""")
    check("on it stand that week's nursery jobs and the late ones, every one Tasks has and no other, and no bench", mine["got"] == mine["mine"] and len(mine["mine"]) > 0 and not mine["bench"], mine)
    tops = {"week": nu["top"]}
    click('#nuTabs [data-tab="benches"]')
    room = js("""const f = B.figures(), t = f.tightest, top = Math.round($('nuTabs').getBoundingClientRect().top);
      return { where: V.where(), reading: document.querySelector('[data-hook="bench-reading"]').textContent, t: t && { used: Math.round(t.used), cap: t.cap }, top, title: txt('nuTitle'), charts: [...document.querySelectorAll('#bnRoom .bn-kind-day')].map(x => x.dataset.pool), shown: f.shown, editor: !!$('bnEditor'), supplies: !!$('bnSupplies'), demand: !!document.querySelector('.tr-demand'),
        now: (document.querySelector('#bnRoom .bn-col.now') || { dataset: {} }).dataset.week || null, floor: !!$('bnFloor'), side: document.querySelector('.view-trays').scrollWidth > document.querySelector('.view-trays').clientWidth + 1 };""")
    check("Benches reads how the season stands from the engine's own figure, with a row for each kind of bench and the week in hand marked on it", room["t"] and f"{room['t']['used']} of {room['t']['cap']}" in room["reading"] and room["charts"] == room["shown"] and room["now"] == js("return now") == room["where"]["week"], room)
    check("then the benches; there is no bench to edit, no demand and no supplies here", room["floor"] and not room["editor"] and not room["supplies"] and not room["demand"] and not room["side"] and room["title"] == "Benches", room)
    page.screenshot(path=str(shots / f"r1-room-{WIDTH}.png"))
    tops["benches"] = room["top"]
    # Live trays
    click('#nuTabs [data-tab="live"]')
    live = js("""const plans = (S.plan.liveTrayPlans || []).filter(p => p.year === year), f = NV.figures(), kids = [...$('trWrap').children].map(e => e.id || e.className.split(' ')[0]);
      const wk = document.querySelector('.tr-weeks'), last = [...document.querySelectorAll('#trWrap .tr-plan')].pop();
      return { tab: NV.tab(), title: txt('nuTitle'), top: Math.round($('nuTabs').getBoundingClientRect().top), plans: plans.length, sections: document.querySelectorAll('#trWrap .tr-plan').length, rows: document.querySelectorAll('.tr-demand tbody tr').length, wantRows: plans.reduce((n, p) => n + p.rows.length, 0),
        tiles: [...document.querySelectorAll('#trWrap .tr-stat')].map(e => [...e.children].map(x => x.textContent)), trays: f.trays, weeks: document.querySelectorAll('.tr-week tbody tr').length, chips: document.querySelectorAll('.tr-week .tr-chip').length, batches: f.list.length,
        between: wk && last ? kids.slice(kids.indexOf('tr-plan'), kids.indexOf('tr-weeks')).filter(k => !['tr-plan', 'tr-more', 'tr-callout'].includes(k)) : null, bench: !!document.querySelector('#trWrap .bn'), supplies: !!$('bnSupplies'), link: txt('trToTasks') };""")
    tops["live"] = live["top"]
    check("Live trays holds the demand plans with the season's three figures, and nothing of the benches or the supplies", live["tab"] == "live" and live["title"] == "Live trays" and live["sections"] == max(1, live["plans"]) and live["rows"] == live["wantRows"] and len(live["tiles"]) == 3 and live["tiles"][0][0] == "Trays this season" and live["tiles"][0][1] == f"{live['trays']:,}" and not live["bench"] and not live["supplies"], live)
    if live["plans"]:
        check("the same batches week by week come directly under the demand they are worked out from, with nothing between", live["between"] == [] and live["weeks"] > 0 and live["chips"] == live["batches"] and live["link"] == "Record what was sown, in Tasks", live)
    else: check("with no demand yet the tab opens on the way to start a plan", has("#trWrap .tr-empty"), live)
    page.screenshot(path=str(shots / f"r1-live-{WIDTH}.png"))
    # Supplies
    click('#nuTabs [data-tab="supplies"]')
    sup = js("""const s = N.supplies(eng, year, (S.plan.lrfNext || {}).supplies || null), rows = [...document.querySelectorAll('#bnSupplies tbody tr')].filter(r => r.dataset.supply !== 'mix');
      return { tab: NV.tab(), title: txt('nuTitle'), top: Math.round($('nuTabs').getBoundingClientRect().top), want: s.rows.map(r => [r.id, String(r.need)]), got: rows.map(r => [r.dataset.supply, r.children[1].textContent.replace(/,/g, '')]), bench: !!document.querySelector('#trWrap .bn'), demand: !!document.querySelector('.tr-demand'), tiles: document.querySelectorAll('#trWrap .tr-stat').length };""")
    tops["supplies"] = sup["top"]
    check("Supplies is the supplies table and nothing else, row for row the nursery's own count", sup["tab"] == "supplies" and sup["got"] == sup["want"] and len(sup["want"]) >= 3 and not sup["bench"] and not sup["demand"], sup)
    # Set-up
    click('#nuTabs [data-tab="benches"]'); click("#nuHead .np-keys .np-key:text-is('Change benches')")
    su = js("""const list = eng.benchList(), rows = [...document.querySelectorAll('#bnEditor tbody tr')];
      return { tab: NV.tab(), title: txt('nuTitle'), top: Math.round($('nuTabs').getBoundingClientRect().top), rows: rows.length, list: list.length, boxes: [...document.querySelectorAll('#bnSetup .bn-edit')].map(b => [b.id, (b.querySelector('.bn-edit-head h3') || {}).textContent]), lines: [...document.querySelectorAll('#bnSetup .bn-pools li')].map(l => l.dataset.pool),
        order: (() => { const a = document.querySelector('#bnSetup .bn-pools'), b = $('bnEditor'), c = $('bnRules'); return !!a && !!b && !!c && !!(a.compareDocumentPosition(b) & 4) && !!(b.compareDocumentPosition(c) & 4); })(), harden: $('bnHarden') && $('bnHarden').closest('#bnRules') ? $('bnHarden').value : null, cool: !!($('bnCool') && $('bnCool').closest('#bnRules')), packing: !!($('bnPacking') && $('bnPacking').closest('#bnEditor')),
        counted: [...document.querySelectorAll('#bnCount .bn-facts dt')].map(e => e.textContent), close: !!$('bnEditClose'), toggle: !!$('bnEdit'), charts: document.querySelectorAll('#bnSetup .bn-weeks').length, key: A.contentKey(), undo: S.undo.length, days: String(eng.hardenDays()),
        wide: !$('bnEditor') || !$('bnEditor').querySelector('table') || $('bnEditor').querySelector('table').scrollWidth > $('bnEditor').querySelector('.tr-scroll').clientWidth + 1, side: document.querySelector('.view-trays').scrollWidth > document.querySelector('.view-trays').clientWidth + 1 };""")
    tops["setup"] = su["top"]
    check("Set-up is always open: every bench in a table with no button to press first and nothing to close", su["tab"] == "setup" and su["rows"] == su["list"] and su["rows"] > 0 and not su["close"] and not su["toggle"] and not su["wide"] and not su["side"], su)
    check("it has three subjects under their own names, in this order: the benches, hardening off and growing on, how trays and crates are counted", su["boxes"] == [["bnEditor", "Benches"], ["bnRules", "Hardening off and growing on"], ["bnCount", "How trays and crates are counted"]] and su["packing"] and su["harden"] == su["days"] and su["cool"] and "Shared trays" in su["counted"], su)
    check("a line of the room the benches give stands above them, so a change shows where it is made; the charts stay on Benches", su["lines"][:1] == ["heated"] and su["order"] and su["charts"] == 0, su)
    check("the tabs stay where they are from one to the next: the title above them is one line on each", len(set(tops.values())) == 1, tops)
    check("looking at all five changes nothing in the plan", su["key"] == key0 and su["undo"] == 0)
    # a change on Set-up shows in the line above it, and is one undoable step
    n = su["rows"]
    if has(f"#bnEditor tbody tr:nth-child({n}) [data-f=kind]"):
        page.select_option(f"#bnEditor tbody tr:nth-child({n}) [data-f=kind]", "outside"); wait(550)
    moved = js("return { lines: [...document.querySelectorAll('#bnSetup .bn-pools li')].map(l => l.dataset.pool), toast: $('toast').firstChild ? $('toast').firstChild.textContent : '', focus: document.activeElement && document.activeElement.getAttribute('aria-label'), tab: NV.tab(), undo: S.undo.length, kind: eng.benchList().pop().kind };")
    check("a bench set outside there is one step: the toast says what it does to the room, the line above gains the benches outside, and the cursor stays in the field", moved["kind"] == "outside" and "outside 0 →" in moved["toast"] and "outside" in moved["lines"] and moved["focus"] == f"Bench {n}: kind" and moved["tab"] == "setup" and moved["undo"] == 1, moved)
    click('#nuTabs [data-tab="benches"]')
    two = js("return { charts: [...document.querySelectorAll('#bnRoom .bn-kind-day')].map(x => x.dataset.pool) };")
    js("A.undo()"); wait(500)
    one = js("return { charts: [...document.querySelectorAll('#bnRoom .bn-kind-day')].map(x => x.dataset.pool), key: A.contentKey() };")
    check("Benches then has a row for the benches outside, and undoing takes it away again", two["charts"] == ["heated", "outside"] and one["charts"] == ["heated"] and one["key"] == key0, [two, one])
    click('#nuTabs [data-tab="benches"]'); click("#nuHead .np-keys .np-key:text-is('Change benches')")
    page.screenshot(path=str(shots / f"r1-setup-{WIDTH}.png"))
    js("B.openEditor(false);"); wait(300)
    check("what was written for the old toggle still works: shutting the benches is going back to Benches, opening them is Set-up", js("return NV.tab()") == "benches" and js("B.openEditor(true); return NV.tab();") == "setup")
    # between the two pages the day or the week is kept
    click('#nuTabs [data-tab="week"]'); js("V.open('nursery')"); wait(600)
    to = js("return { view: S.view, scope: V.scope(), where: V.where() };")
    check("from This week to Tasks: the same week, with the Nursery's list the one a phone would show", to["view"] == "sow" and to["scope"] == "nursery" and to["where"]["week"] == js("return now") and to["where"]["day"] is None, to)
    js("A.setView('trays'); A.setDate(E.addDays(E.s2d(now), 21));"); wait(500); go(page, 'sow'); wait(500)
    far = js("return { view: S.view, where: V.where(), want: E.d2s(E.addDays(E.s2d(now), 21)) };")
    check("a later week in the Nursery is the week Tasks opens on, by the top bar too", far["view"] == "sow" and far["where"]["week"] == far["want"] and far["where"]["day"] is None, far)
    js("A.setDate(E.s2d(A.today())); A.setView('map');"); wait(300); go(page, 'sow'); wait(500)
    check("from anywhere else Tasks opens on today", js("return V.where().day === A.today()"))
    js("V.setScope('all'); V.showWeek(now);"); wait(400)
    LATE = '[data-hook="tasks-late"][aria-expanded="false"]'   # what is late is one line under today's work: opened, its rows stand under it
    for i in range(page.locator(LATE).count()): page.locator(LATE).first.click(); wait(250)

    # ── Tasks: nursery and field apart ──
    tk = js("""const today = A.today(), end = E.d2s(E.addDays(E.s2d(now), 6)), open = t => t.state === 'open' || t.state === 'part';
      return { print: txt('wkPrint'), lists: [...document.querySelectorAll('.view-sow .tk-list')].map(l => ({ id: l.dataset.half, kinds: [...new Set([...l.querySelectorAll('.tk-row:not(.done)')].map(r => r.dataset.kind))],
        rows: [...l.querySelectorAll('.tk-row:not(.done)')].map(r => r.dataset.line), want: V.tasks().filter(t => t.half === l.dataset.half && open(t) && t.due <= end).length })),
        line: [...document.querySelectorAll('.np-bench-card')].length };""")
    hv = {h["id"]: h for h in tk["lists"]}
    check("the week is in two lists, the nursery's raising of the plant and the field's planting, and every task still to do is in one of them only once",
          list(hv) == ["nursery", "field"] and set(hv["nursery"]["kinds"]) <= set(NURSERY_SOW + NURSERY_JOBS) and set(hv["field"]["kinds"]) <= set(FIELD_SOW + FIELD_JOBS)
          and all(len(h["rows"]) == h["want"] > 0 for h in tk["lists"]) and len(set(hv["nursery"]["rows"] + hv["field"]["rows"])) == hv["nursery"]["want"] + hv["field"]["want"], tk)
    page.screenshot(path=str(shots / f"r1-tasks-all-{WIDTH}.png"))
    js("V.show(A.today())"); wait(300)
    lineOk = js("const p = B.figures().weeks.find(w => w.week === now).pools.heated; return { said: (document.querySelector('#bnLine') || {}).textContent || '', used: Math.round(p.used), cap: p.cap };")
    check("the day's page says what stands on the benches this week, the engine's own figure", f"This week{lineOk['used']} of {lineOk['cap']}" in lineOk["said"], lineOk)
    # a day, back to the week, and a week on
    tomorrow = js("return E.d2s(E.addDays(E.s2d(A.today()), 1))")
    click(f'#tkDays [data-day="{tomorrow}"]')
    dayv = js("return { day: V.where().day, pressed: [...document.querySelectorAll('#tkDays [aria-pressed=true]')].map(b => b.dataset.day) };")
    click('.np-today nav button:text-is("Whole week")')
    weekv = js("return V.where()")
    click('[data-hook="tasks-step"][data-by="1"]')
    nxt = js("return { day: V.where().day, week: V.where().week, late: document.querySelectorAll('[data-hook=\"tasks-late\"]').length };")
    click('#wkToday')
    home = js("return V.where().day;")
    check("a press on a day shows that day, “Whole week” its week, the arrow the week after with nothing late in it, and Today comes home",
          dayv == {"day": tomorrow, "pressed": [tomorrow]} and weekv["day"] is None and weekv["week"] == js("return now") and nxt == {"day": None, "week": js("return E.d2s(E.addDays(E.s2d(now), 7))"), "late": 0} and home == js("return A.today()"), [dayv, weekv, nxt, home])
    # the sheet
    js("V.showWeek(now)"); wait(300)
    sheet = js("const s = V.sheet(), t = s.querySelectorAll('table')[0]; return { h1: s.querySelector('h1').textContent, scope: s.dataset.scope, rows: t.querySelectorAll('tbody tr:not(.wkp-head):not(.wkp-half)').length, want: sowOf().filter(l => !l.skipped).length + jobsOf().filter(l => !l.skipped).length, halves: [...t.querySelectorAll('tr.wkp-half')].map(r => r.textContent), heads: [...t.querySelectorAll('tr.wkp-head')].map(r => r.textContent) };")
    check("the sheet to print is the week's: both lists, Nursery and then Field, its rows the week's tasks, set out by task", tk["print"] == "Print" and sheet["h1"].startswith("Week of May 3") and sheet["scope"] == "all" and sheet["rows"] == sheet["want"] and sheet["halves"] == ["Nursery", "Field"] and "Plant out" in sheet["heads"] and "Harden off" in sheet["heads"], sheet)
    page.evaluate("(() => { window.__printed = null; window.print = () => { const s = document.querySelector('#printSheet .wkp'); window.__printed = { h1: s.querySelector('h1').textContent, rows: s.querySelectorAll('table')[0].querySelectorAll('tbody tr:not(.wkp-head):not(.wkp-half)').length }; }; })()")
    click("#wkPrint", 300)
    pr = page.evaluate("window.__printed")
    check("and the button prints exactly that", pr is not None and pr["h1"].startswith("Week of May 3") and pr["rows"] == sheet["want"], pr)
    wait(1700)
    # the arrow keys
    js("V.show(A.today()); document.activeElement && document.activeElement.blur();"); wait(300)
    page.keyboard.press("ArrowRight"); wait(300); k1 = js("return V.where().day")
    page.keyboard.press("ArrowLeft"); page.keyboard.press("ArrowLeft"); wait(300); k2 = js("return V.where().day")
    click("#tkDate"); page.keyboard.press("ArrowRight"); wait(250); k3 = js("return [V.where().day, V.where().pop]"); page.keyboard.press("Escape"); wait(250)
    js("V.show(A.today())"); wait(300)
    check("the left and right arrow keys move a day, and are left alone while a calendar is open", k1 == tomorrow and k2 == js("return E.d2s(E.addDays(E.s2d(A.today()), -1))") and k3 == [k2, "go"], [k1, k2, k3])
    fld = js("""const sow = sowOf(), jobs = jobsOf(), t = V.tasks(); return { sowOpen: sow.filter(l => FS.includes(l.kind) && l.state !== 'done').length, plant: jobs.filter(l => l.section === 'plant').length, towers: t.filter(x => x.id === 'plant' && x.line.members.some(m => m.r.tw)).map(x => x.half), wool: t.filter(x => x.id === 'rockwool').map(x => x.half) };""")
    check("a subject is found: this week the field has seed to sow in the ground as well as planting out", fld["sowOpen"] > 0 and fld["plant"] > 0, fld)
    check("tower planting is field work, and sowing for the towers is the nursery's", len(fld["towers"]) > 0 and set(fld["towers"]) == {"field"} and len(fld["wool"]) > 0 and set(fld["wool"]) == {"nursery"}, [len(fld["towers"]), len(fld["wool"])])
    page.screenshot(path=str(shots / f"r1-tasks-field-{WIDTH}.png"))
    # a row opened by its words
    js("V.showWeek(now)"); wait(300)
    words = page.locator(".tk-list[data-half=field] .tk-row:not(.done) .tk-words")
    # the second row opened is one that goes out on another day than the planner's own: "Show on the map" is seen to move the date
    # (since 0.97 the first rows are today's, which go out on the planner's day; a row picked by its place would test nothing there)
    away = js("const rows = [...document.querySelectorAll('.tk-list[data-half=field] [data-hook=\"tasks-row\"]')].filter(r => r.dataset.state !== 'done'), d0 = E.d2s(S.date); const i = rows.findIndex((r, k) => k > 0 && E.d2s(V.tasks().find(t => t.key === r.dataset.line).line.members[0].r.field) !== d0); return i > 0 ? i : null;")
    words.nth(0).click(); wait(450)
    op1 = js("const o = [...document.querySelectorAll('.tk-row.open')]; return { n: o.length, line: o[0] && o[0].dataset.line, note: o[0] && !!o[0].querySelector('.tk-note'), acts: o[0] ? [...o[0].querySelectorAll('.tk-acts button')].map(b => b.textContent) : [] };")
    words.nth(away or 1).click(); wait(450)
    op2 = js("const o = [...document.querySelectorAll('.tk-row.open')]; return { n: o.length, line: o[0] && o[0].dataset.line, id: V.tasks().find(t => t.key === o[0].dataset.line).line.members[0].p.id, out: E.d2s(V.tasks().find(t => t.key === o[0].dataset.line).line.members[0].r.field) };")
    check("a press on a task's words opens it: a note, “Delay…”, “Skip this task” and its place on the map; opening another closes the first", op1["n"] == 1 and op1["note"] and op1["acts"] == ["Delay…", "Skip this task", "Show on the map"] and op2["n"] == 1 and op2["line"] != op1["line"], [op1, op2])
    was_date = js("return E.d2s(S.date);")
    click(".tk-row.open [data-act=map]", 600)
    onmap = js("return { view: S.view, sel: S.sel, date: E.d2s(S.date) };"); onmap["was"] = was_date
    check("“Show on the map” goes to the planting, on the day it goes out", onmap["view"] == "map" and onmap["sel"] and onmap["sel"]["type"] == "planting" and onmap["sel"]["id"] == op2["id"] and onmap["date"] == op2["out"] and op2["out"] != onmap.get("was"), [onmap, op2])
    js("A.select(null); A.setDate(E.s2d(A.today())); V.setScope('field');"); wait(300)
    # remembered
    kept = page.evaluate("localStorage.getItem('lrf-next:tasks')")
    js("NV.setTab('supplies');"); wait(400)   # the Nursery is left on another tab: a new visit must not find it there
    page.reload(); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); wait(900)
    go(page, 'sow'); wait(600)
    rem = js("return { scope: V.scope(), where: V.where(), nursery: NV.tab(), key: A.contentKey() };")
    check("which list was last asked for is remembered in the browser from one visit to the next, for a phone to open on; nothing of it is in the plan, and the page opens on today", json.loads(kept or "{}") == {"scope": "field"} and rem["scope"] == "field" and rem["where"]["tab"] == "field" and rem["where"]["day"] == js("return A.today()") and rem["key"] == key0, [kept, rem])
    check("the Nursery opens on Week again at each visit", rem["nursery"] == "week", rem["nursery"])
    js("V.setScope('nursery'); V.showWeek(now);"); wait(400)
    # recording still works
    rec = js("const l = sowOf().find(x => x.state === 'open' && NS.includes(x.kind) && x.kind !== 'live' && x.date >= A.today()); return l ? { key: l.key, ids: l.members.map(m => m.p.id), todo: Object.fromEntries(V.GROUPS.map(g => [g.id, V.tasks().filter(t => t.half === g.id && (t.state === 'open' || t.state === 'part')).length])) } : null;")
    if rec and has(f'.tk-row[data-line={json.dumps(rec["key"])}] .tk-tick'):
        page.locator(f'.tk-row[data-line={json.dumps(rec["key"])}] .tk-tick').click(); page.wait_for_timeout(250); _ah = page.locator('[data-hook="tasks-ahead-yes"]'); _ah.first.click() if _ah.count() and _ah.first.is_visible() else None; wait(1500)   # a tick a week or more ahead asks first (Tasks part 2)
        said = js("return (document.querySelector('.toast') || {}).textContent || ''")
        done = js(f"const ps = {json.dumps(rec['ids'])}.map(id => eng.planting(id)); return {{ done: ps.every(p => p.done && (p.done.sow || p.done.field)), undo: S.undo.length, todo: Object.fromEntries(V.GROUPS.map(g => [g.id, V.tasks().filter(t => t.half === g.id && (t.state === 'open' || t.state === 'part')).length])), state: (V.tasks().find(t => t.key === {json.dumps(rec['key'])}) || {{}}).state }};")
        js("A.undo()"); wait(600)
        check("a task ticked in the nursery's list is recorded as it always was, in one step that undoes", " sown" in said and done["done"] and done["undo"] == 1 and done["state"] == "done" and js("return A.contentKey()") == key0, [said, done])
        check("and what is still to do in the nursery goes down by that one", done["todo"]["nursery"] == rec["todo"]["nursery"] - 1 and done["todo"]["field"] == rec["todo"]["field"], [rec["todo"], done["todo"]])
    else: check("a task ticked in the nursery's list is recorded as it always was, in one step that undoes", False, rec)
    js("V.setScope('all');"); wait(300)
    # an empty list says so
    emptyWeek = js("const weeks = new Set([...V.figures().list.filter(l => NS.includes(l.kind)).map(l => l.week), ...V.jobs().filter(l => NJ.includes(l.section) && !l.passed).map(l => l.week)]); for (let d = E.s2d(year + '-12-27'); d.getFullYear() === year; d = E.addDays(d, -7)) { const w = T.monday(E.d2s(d)); if (!weeks.has(w)) return w; } return null;")
    if emptyWeek:
        js(f"V.showWeek({json.dumps(emptyWeek)});"); wait(500)
        none = js("const l = document.querySelector('.tk-list[data-half=nursery]'); return { text: (l.querySelector('.tk-empty') || {}).textContent || '', rows: l.querySelectorAll('.tk-row').length, count: l.querySelector('.tk-count').textContent };")
        check("a week with nothing in the nursery says so, in the nursery's list", "Nothing is planned." in none["text"] and none["rows"] == 0 and none["count"] == "", none)
        js("V.show(A.today());"); wait(400)

    # ── the ways into Live trays from the plan ──
    go(page, 'timeline'); wait(700)
    strip = js("const row = document.querySelector('.tl-row.tl-strip'); if (!row) return null; row.scrollIntoView({ block: 'center' }); const r = row.querySelector('.tl-lane').getBoundingClientRect(), s = $('tlScroll').getBoundingClientRect(); return { x: Math.max(r.left, s.left + 150) + 40, y: r.top + r.height / 2, title: row.title };")
    if strip:
        wait(200)
        strip = js("const row = document.querySelector('.tl-row.tl-strip'), r = row.querySelector('.tl-lane').getBoundingClientRect(), s = $('tlScroll').getBoundingClientRect(); return { x: Math.max(r.left, s.left + 150) + 40, y: r.top + r.height / 2, title: row.title };")
        page.mouse.click(strip["x"], strip["y"]); wait(500)
        got = js("return { view: S.view, tab: NV.tab(), title: txt('nuTitle') };")
        check("a click on the timeline's strip of live trays goes to Live trays in the Nursery, and its tooltip says so", got["view"] == "trays" and got["tab"] == "live" and "in the Nursery view" in strip["title"], [got, strip["title"]])
        batch = js("const p = S.plan.plantings.find(p => p.liveTray && String(p.date).slice(0, 4) === String(year)); return p ? p.id : null;")
        if batch:
            js(f"NV.setTab('week'); A.setView('timeline'); A.select({{ type: 'planting', id: {json.dumps(batch)} }});"); wait(600)
            click("#fToLive", 500)
            got2 = js("return { view: S.view, tab: NV.tab() };")
            check("a tray batch's panel leads there too", got2["view"] == "trays" and got2["tab"] == "live", got2)
            js("A.select(null);")
    else: check("a click on the timeline's strip of live trays goes to Live trays in the Nursery (this plan has no tray demand: nothing to click)", not js("return (S.plan.liveTrayPlans || []).some(p => p.year === year)"))

    # ── Harvest: the weekly amount, from the head of the page and from a crop's row ──
    go(page, 'harvest'); wait(800)
    hvw = js("""const head = document.querySelector('.hv-head-acts'), bar = document.querySelector('.hv-bar'), tops = [...bar.children].map(c => Math.round(c.getBoundingClientRect().top + c.getBoundingClientRect().height / 2));
      const rows = [...document.querySelectorAll('#hvTable tr.hv-row')], plans = [...document.querySelectorAll('#hvTable .hv-plan')];
      const can = id => { const c = eng.crop(id); return !!c && LRFSuccessions.plans(eng, c); };
      return { acts: head ? [...head.children].map(b => [b.dataset.hook || b.id, b.textContent]) : null, primary: head?.querySelector('.primary')?.id, oneLine: Math.max(...tops) - Math.min(...tops) <= 14, inBar: !!bar.querySelector('#hvShareBtn, #hvPlanBar'), near: head ? Math.round(head.getBoundingClientRect().right - document.querySelector('.hv-bar').getBoundingClientRect().right) : null,
        clipped: head ? [...head.children].filter(b => b.scrollWidth > b.clientWidth + 1 || b.getBoundingClientRect().right > innerWidth).length : -1, rows: rows.length, want: rows.filter(r => can(r.dataset.crop)).map(r => r.dataset.crop), got: plans.map(p => p.dataset.crop),
        micro: rows.filter(r => { const c = eng.crop(r.dataset.crop); return c && c.micro; }).filter(r => r.querySelector('.hv-plan')).length, hidden: plans.length ? getComputedStyle(plans[0]).opacity : null, side: document.documentElement.scrollWidth > innerWidth + 1 };""")
    forecast_actions = [["fc-recorded", "Recorded harvest…"], ["fc-buyers", "Buyer demand…"], ["hvShareBtn", "A list to send…"]]
    check("the Forecast header offers recorded harvest, buyer demand, and the list to send as its primary action, with the filters on one line",
          hvw["acts"] == forecast_actions and hvw["primary"] == "hvShareBtn" and hvw["oneLine"] and not hvw["inBar"] and hvw["clipped"] == 0 and not hvw["side"], hvw)
    check("every crop that can be planned to an amount has “plan…” on its row, tray crops have none, and it shows only when the row is pointed at", hvw["got"] == hvw["want"] and len(hvw["want"]) > 5 and hvw["micro"] == 0 and hvw["hidden"] == "0", hvw)
    if hvw["want"]:
        cid = hvw["want"][min(3, len(hvw["want"]) - 1)]
        page.locator(f'#hvTable tr.hv-row[data-crop={json.dumps(cid)}]').hover(); wait(250)
        seen = js(f"const b = document.querySelector('#hvTable tr.hv-row[data-crop=' + JSON.stringify({json.dumps(cid)}) + '] .hv-plan'), r = b.getBoundingClientRect(), c = b.closest('td').getBoundingClientRect(); return {{ opacity: getComputedStyle(b).opacity, inside: r.left >= c.left - 1 && r.right <= c.right + 1, label: b.getAttribute('aria-label') }};")
        page.locator(f'#hvTable tr.hv-row[data-crop={json.dumps(cid)}] .hv-plan').click(); wait(800)
        tool = js("const D = LRFSuccessions.state.D; return { view: S.view, by: D.by, crop: D.cropId, dates: D.datesFor, want: +D.want > 0, undo: S.undo.length, key: A.contentKey() };")
        check("pointed at, it shows inside the crop's cell; pressed, it opens the Successions page on that crop, to an amount a week, and adds nothing", seen["opacity"] == "1" and seen["inside"] and "succession" in seen["label"] and tool["view"] == "succession" and tool["by"] == "amount" and tool["want"] and tool["undo"] == 0 and tool["key"] == key0, [seen, tool])
        check("and on the crop of that row, by picking dates", tool["crop"] == cid and tool["dates"] == "picking", [tool, cid])
    go(page, 'harvest'); wait(500)
    rec_ooy = js("""const prevDate = S.date, prevEntries = (S.plan.lrfNext && S.plan.lrfNext.harvestEntries) ? [...S.plan.lrfNext.harvestEntries] : null;
      const p0 = S.plan.plantings[0], crop = S.engine.crop(p0.cropId);
      S.plan.lrfNext = S.plan.lrfNext || {};
      S.plan.lrfNext.harvestEntries = [
        ...(prevEntries || []),
        { id: 'h_ooy_test', plantingId: p0.id, cropId: p0.cropId, date: (A.planYear() - 2) + '-06-15', name: crop ? crop.name : 'Crop', unit: 'lb', thing: '', space: 'Test', marketable: 1, culls: 0 },
        { id: 'h_bad_test', plantingId: p0.id, cropId: p0.cropId, date: A.planYear() + '-05-01T12:00:00Z', name: crop ? crop.name : 'Crop', unit: 'lb', thing: '', space: 'Test', marketable: 1, culls: 0 }
      ];
      A.setDate(new Date(A.planYear() - 2, 5, 15));
      document.querySelector('[data-hook="fc-recorded"]').click();
      const dlg = document.querySelector('dialog[open][aria-label="Recorded harvest"]');
      const optCount = dlg ? dlg.querySelectorAll('select option').length : 0, val = dlg && dlg.querySelector('select') ? dlg.querySelector('select').value : '';
      if (dlg) dlg.close();
      if (prevEntries) S.plan.lrfNext.harvestEntries = prevEntries; else delete S.plan.lrfNext.harvestEntries;
      A.setDate(prevDate);
      return { opened: !!dlg, optCount, val };""")
    check("Recorded harvest opens without error when entries or the planning date fall outside the plan year", rec_ooy["opened"] and rec_ooy["optCount"] > 0 and bool(rec_ooy["val"]), rec_ooy)
    page.screenshot(path=str(shots / f"r1-harvest-{WIDTH}.png"))

    # ── the words: nothing on any page names a view or a button that is gone ──
    seen_text = {}
    def sweep(name):
        seen_text[name] = js("return [document.querySelector('header.np-bar').innerText, document.querySelector('main.work').innerText, ...[...document.querySelectorAll('main.work [title], header.np-bar [title]')].map(e => e.title), ...[...document.querySelectorAll('main.work [aria-label]')].map(e => e.getAttribute('aria-label'))].join(' ⏎ ');")
    for view in ("map", "timeline", "harvest", "sow", "assume", "seeds"):
        go(page, view); wait(700 if view != "seeds" else 1300); sweep(view)
    js("LRFCropView.open('farm');"); wait(500); sweep("crop-data-every-crop"); js("LRFCropView.check();"); wait(500); sweep("crop-data-check")
    go(page, 'trays'); wait(500)
    for tabname in ("week", "live", "supplies", "setup"):
        js(f"NV.setTab('{tabname}');"); wait(350); sweep("nursery-" + tabname)
    js("NV.setTab('week');")
    stale = sorted({f"{w} ({v})" for v, text in seen_text.items() for w in STALE if w in text})
    check("no page still says Trays view, Week view, Review…, starting point, Link reader, Assumptions tab or Benches…", stale == [] and all(len(t) > 200 for t in seen_text.values()), stale[:8])
    filt = js("A.setView('seeds'); return 0;"); wait(1200)
    chip = js("return [...document.querySelectorAll('#sdFilters .chip, #sdFilters button')].map(b => b.textContent.replace(/[0-9,]+$/, '').trim());")
    check("the Seeds filter for varieties whose days have no stated start says so in the planner's present words", "Days counted from: not said" in chip and not any("starting point" in c for c in chip), chip)
    fitc = js("const f = $('sdFilters'); return { wide: f.scrollWidth > f.clientWidth + 1, clipped: [...f.querySelectorAll('button')].filter(b => b.scrollWidth > b.clientWidth + 1).map(b => b.textContent), side: document.documentElement.scrollWidth > innerWidth + 1 };")
    check("and the longer name still fits its row", not fitc["wide"] and fitc["clipped"] == [] and not fitc["side"], fitc)
    go(page, 'map'); wait(400)
    end = js("return { key: A.contentKey(), undo: S.undo.length, n: S.plan.plantings.length, bg: getComputedStyle(document.body).backgroundColor };")
    check("after all of it the plan is as it was found", end["key"] == key0 and end["undo"] == 0 and end["n"] == start["n"], end)
    check("the page is light, whatever the computer says", end["bg"] == "rgb(228, 235, 231)", end["bg"])   # the sage ground, under every page
    page.evaluate("localStorage.removeItem('lrf-next:tasks')")
    ctx.close()

    # ── a phone: the whole week, one list at a time ──
    ctx, page = open_page(390, 844)
    js = lambda body: page.evaluate("(() => { " + PRE + " " + body + " })()")
    page.locator('[data-hook="tasks-mode"]').click(); page.wait_for_timeout(400)
    page.locator('#tkTabs [data-half="field"]').click(); page.wait_for_timeout(500)
    pn = js("const vis = e => getComputedStyle(e).display !== 'none'; return { day: V.where().day, scope: V.scope(), lists: [...document.querySelectorAll('.tk-list')].filter(vis).map(l => l.dataset.half), side: document.documentElement.scrollWidth > innerWidth + 1 };")
    check("on a phone the whole week is one press away, one list at a time, and nothing runs off sideways", pn == {"day": None, "scope": "field", "lists": ["field"], "side": False}, pn)
    page.screenshot(path=str(shots / "r1-phone.png"))
    page.evaluate("localStorage.removeItem('lrf-next:tasks')")
    ctx.close()
    check("no error was written to the console", errors == [], errors[:5])
    browser.close()
finish()
