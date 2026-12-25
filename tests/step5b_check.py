"""Step 5b in a real browser: the benches edited in place (kind, size, a typed count, house, order, in use), the room on
each kind of bench, hardening off going outside, how a live tray is sown, supplies for the season with what is on the
shelf, the Seeds list redrawn only where it changed, and that looking changes nothing.
usage: python3 -I step5b_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1480, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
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
PRE = "const A = LRFApp, S = A.state, E = LRFEngine, N = LRFNursery, B = LRFBench, SL = LRFSeedLib, T = LRFTrays, $ = id => document.getElementById(id), eng = S.engine, year = A.planYear();"
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    def open_page(width, height):
        ctx = browser.new_context(viewport={"width": width, "height": height}, color_scheme="light")
        page = ctx.new_page()
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
        page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
        if backup:
            page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
            if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
            page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(1200)
        return ctx, page
    ctx, page = open_page(WIDTH, 900)
    js = lambda body: page.evaluate("(() => { " + PRE + " " + body + " })()")
    wait = lambda ms=350: page.wait_for_timeout(ms)
    toast = lambda: page.evaluate("document.getElementById('toast').classList.contains('show') ? document.getElementById('toast').firstChild.textContent : ''")
    def undo(): page.keyboard.press("Escape"); js("A.undo()"); wait(350)
    bench_row = lambda i: f"#bnEditor tbody tr:nth-child({i})"
    def tab(name): js(f"LRFTraysView.setTab('{name}');"); wait(350)   # one of the Nursery's pages
    def on_week(body):   # read something that is drawn on Week, and come back to Set-up
        tab("week"); out = js(body); tab("setup"); return out
    def fill(sel, value):   # a field a fault has removed is not typed into: the named line after it fails, and the check goes on
        loc = page.locator(sel)
        if not loc.count(): wait(100); return False
        loc.fill(str(value)); loc.dispatch_event("change"); wait(450); return True
    def light_only():   # light, whatever the computer says
        return page.evaluate("getComputedStyle(document.body).backgroundColor")

    # ── the bench section as it opens: one kind of bench, nothing changed ──
    key0 = js("return A.contentKey()")
    page.click('[data-view-btn="trays"]'); wait(700)
    week = js("return { charts: [...document.querySelectorAll('#bnRoom .bn-kind-day')].map(c => c.dataset.pool), reading: document.querySelector('[data-hook=\"bench-reading\"]').textContent, editor: !!$('bnEditor'), add: !!$('bnEdit') };")
    tab("setup")
    first = js("""const f = B.figures(), lines = [...document.querySelectorAll('.tr-wrap .bn .bn-pools li')].map(l => ({ pool: l.dataset.pool, state: l.dataset.state, text: l.textContent }));
      return { lines, shown: f.shown, room: f.room, harden: f.hardening.most, days: f.hardenDays,
        tight: f.pools.heated.tightest && { used: f.pools.heated.tightest.used, cap: f.pools.heated.tightest.cap }, benches: f.benches.length, sideways: document.querySelector('.view-trays').scrollWidth > document.querySelector('.view-trays').clientWidth + 1 };""")
    heated = next((l for l in first["lines"] if l["pool"] == "heated"), None)
    check("the bench section says, for each kind of bench with room, how many benches, how many tray spaces and its fullest day", heated and f"{first['benches']} benches" in heated["text"] and f"{first['room']['heated']:,} tray spaces" in heated["text"] and first["tight"] and f"{round(first['tight']['used'], 1):g}" in heated["text"].replace(",", "") and week["charts"] == first["shown"], [first, week])
    check("with every bench under heat there is one chart, and hardening off has a line saying it is counted under heat", first["shown"] == ["heated"] and any(l["pool"] == "harden" and "No bench is listed outside" in l["text"] and f"{first['days']} days before planting out" in l["text"] for l in first["lines"]), first["lines"])
    check("Week says how the season stands on its fullest day, and lists no bench to edit; with benches listed it has no button to add them", f"{round(first['tight']['used'])} of {first['tight']['cap']:,}" in week["reading"] and not week["editor"] and not week["add"], week)
    page.screenshot(path=str(shots / "n1-bench-room.png"))

    # ── the benches, in place ──
    tab("setup")
    ed = js("""const rows = [...document.querySelectorAll('#bnEditor tbody tr')], list = eng.benchList();
      return { rows: rows.length, list: list.length, names: rows.map(r => r.querySelector('[data-f=name]').value), kinds: rows.map(r => r.querySelector('[data-f=kind]').value), holds: rows.map(r => r.querySelector('[data-f=holds]').placeholder), est: list.map(b => String(b.estimate)),
        same: rows.filter(r => r.querySelector('.bn-same')).length, shared: [...N.sharedNames(list.filter(b => b.active))].length, tab: LRFTraysView.tab(), title: $('nuTitle').textContent, close: !!$('bnEditClose'), toggle: !!$('bnEdit'),
        lines: document.querySelectorAll('#bnSetup .bn-pools li').length, above: !!(document.querySelector('#bnSetup .bn-pools').compareDocumentPosition($('bnEditor')) & 4), boxes: [...document.querySelectorAll('#bnSetup .bn-edit-head h3')].map(e => e.textContent), facts: [...document.querySelectorAll('#bnCount .bn-facts dt')].map(e => e.textContent), key: A.contentKey(), undo: S.undo.length,
        wide: $('bnEditor').querySelector('table').scrollWidth > $('bnEditor').querySelector('.tr-scroll').clientWidth + 1, packing: $('bnPacking').value, hard: $('bnHarden').value };""")
    check("Set-up lists every bench with its name, kind and what its area gives, always open, under a line of the room they give (0.31: no toggle, no ×)", ed["rows"] == ed["list"] and ed["rows"] > 0 and ed["holds"] == ed["est"] and all(k == "heated" for k in ed["kinds"]) and ed["tab"] == "setup" and ed["title"] == "Nursery" and not ed["close"] and not ed["toggle"] and ed["lines"] >= 1 and ed["above"] and not ed["wide"], ed)
    check("Set-up has three subjects, each under its own heading: the benches, hardening off and growing on, how trays and crates are counted (0.31)", ed["boxes"] == ["Benches", "Hardening off and growing on", "How trays and crates are counted"], ed["boxes"])
    check("how trays and crates are counted is a named list there: shared trays, and the sheltered crates where the plan has any", "Shared trays" in ed["facts"] and all(f in ("Sheltered crates", "Shared trays") for f in ed["facts"]), ed["facts"])
    check("benches that share a name are marked", (ed["same"] >= 2) == (ed["shared"] >= 1), ed)
    check("opening the benches changes nothing in the plan", ed["key"] == key0 and ed["undo"] == 0)
    page.screenshot(path=str(shots / "n2-benches-open.png"))
    n = ed["rows"]

    # a bench goes outside
    page.select_option(f"{bench_row(n)} [data-f=kind]", "outside"); wait(500)
    out = js("""const f = B.figures(), last = eng.benchList()[eng.benchList().length - 1];
      return { toast: $('toast').firstChild.textContent, room: f.room, shown: f.shown, cap: last.cap, kind: last.kind, edited: S.plan.nursery.lrfEdited,
        lines: [...document.querySelectorAll('.bn-pools li')].map(l => [l.dataset.pool, l.dataset.state, l.textContent]), focus: document.activeElement && document.activeElement.getAttribute('aria-label'), editor: !!$('bnEditor'), undo: S.undo.length,
        outside: f.pools.outside.tightest && f.pools.outside.tightest.used, hard: f.hardening.most };""")
    check("the line of the room above the benches follows the change at once: outside has a line of its own (0.31)", any(l[0] == "outside" for l in out["lines"]), out["lines"])
    out.update(on_week("return { charts: [...document.querySelectorAll('#bnRoom .bn-kind-day')].map(c => c.dataset.pool), heads: [...document.querySelectorAll('.bn-kind-day h4')].map(e => e.textContent), reading: document.querySelector('[data-hook=\"bench-reading\"]').textContent };"))
    check("a bench made an outside bench says what that does to the room, in one step that can be undone", out["kind"] == "outside" and "is outside" in out["toast"] and f"outside 0 → {out['cap']} tray spaces" in out["toast"] and "heated greenhouse" in out["toast"] and out["undo"] == 1 and out["edited"] is True, out)
    check("there is then a chart for the benches outside, named, and hardening off stands there", out["shown"] == ["heated", "outside"] and out["charts"] == ["heated", "outside"] and out["heads"] == ["Heated greenhouse", "Outside"] and out["outside"] > 0 and abs(out["outside"] - min(out["hard"], out["cap"])) < 1e-6, out)
    check("the editor stays open and the cursor stays in the field that was changed", out["editor"] and out["focus"] == f"Bench {n}: kind", out["focus"])
    # a typed count beats the area
    fill(f"{bench_row(n)} [data-f=holds]", 5)
    held = js("""const b = eng.benchList()[eng.benchList().length - 1], f = B.figures(); return { cap: b.cap, holds: b.holds, est: b.estimate, toast: $('toast').firstChild.textContent, note: (document.querySelector('#bnEditor tbody tr:last-child .bn-holds small') || {}).textContent, room: f.room.outside, line: [...document.querySelectorAll('.bn-pools li')].find(l => l.dataset.pool === 'outside').dataset.state, hardLine: [...document.querySelectorAll('.bn-pools li')].find(l => l.dataset.pool === 'harden').textContent, inside: f.hardening.inside };""")
    check("a count typed for a bench beats what its area gives, and the area's figure is still shown beside it", held["cap"] == 5 and held["holds"] == 5 and held["room"] == 5 and "holds 5 trays" in held["toast"] and held["note"] == f"area gives {held['est']}", held)
    check("a bench outside that is too small is full, not over: what does not fit stays under heat, and the line says how much", held["line"] == "full" and held["inside"] > 0 and f"{round(held['inside'], 1):g} tray spaces stay under heat" in held["hardLine"], held)
    page.screenshot(path=str(shots / "n3-outside.png"))
    fill(f"{bench_row(n)} [data-f=holds]", "")
    check("clearing the count brings the estimate back", js("const b = eng.benchList()[eng.benchList().length - 1]; return b.holds === null && b.cap === b.estimate;"))
    # an unheated bench
    page.select_option(f"{bench_row(n - 1)} [data-f=kind]", "unheated"); wait(500)
    un_charts = on_week("return document.querySelectorAll('#bnRoom .bn-kind-day').length;")
    un = js("const f = B.figures(); return { shown: f.shown, charts: " + str(un_charts) + ", room: f.room, heated: eng.heatedTraySpaces(), toast: $('toast').firstChild.textContent, hard: f.hardening.most, un: f.pools.unheated.tightest.used, out: f.pools.outside.tightest ? f.pools.outside.tightest.used : 0, line: [...document.querySelectorAll('.bn-pools li')].find(l => l.dataset.pool === 'harden').textContent };")
    check("an unheated bench is a third kind: its room leaves the heated count", un["shown"] == ["heated", "unheated", "outside"] and un["charts"] == 3 and un["room"]["unheated"] > 0 and un["heated"] == un["room"]["heated"] and "under cover without heat" in un["toast"], un)
    check("what hardens off goes onto the unheated benches first, and outside only for what they have no room for", abs(un["un"] - min(un["hard"], un["room"]["unheated"])) < 1e-6 and un["out"] <= max(0, un["hard"] - un["room"]["unheated"]) + 1e-6 and "The unheated benches, then those outside," in un["line"], un)
    # a crop grown on without heat
    cool0 = js("const o = [...document.querySelectorAll('#bnCoolCrop option')].filter(x => x.value); const want = new Set(); for (const it of eng.benchItems()) if (it.kind === 'prop' && !it.r.tw) want.add(it.p.cropId); const by = new Map(); for (const it of eng.benchItems()) if (it.kind === 'prop' && !it.r.tw && it.r.sow.getMonth() >= 4 && it.r.sow.getMonth() <= 7) by.set(it.p.cropId, (by.get(it.p.cropId) || 0) + 1); const pick = [...by].sort((a, b) => b[1] - a[1])[0]; const tw = new Set(); for (const it of eng.benchItems()) if (it.kind === 'prop' && it.r.tw && !want.has(it.p.cropId)) tw.add(it.p.cropId); return { towerOnly: tw.size, options: o.length, want: want.size, rows: document.querySelectorAll('#bnCool tbody tr').length, pick: pick && pick[0], name: pick && eng.crop(pick[0]).name, heated: B.figures().pools.heated.tightest.used };")
    check("a subject is found: a crop raised for the towers and for nothing else, which that list must leave out", cool0["towerOnly"] > 0, cool0)
    check("under the benches, a list of crops grown on without heat, empty until he adds one, offering every crop raised in trays", cool0["rows"] == 0 and cool0["options"] == cool0["want"] and cool0["options"] > 3 and cool0["pick"], cool0)
    dates1 = js("return S.plan.plantings.map(p => { const r = eng.calc(p); return r ? [E.d2s(r.field), E.d2s(r.first), r.sow ? E.d2s(r.sow) : '', r.seeds, r.trays].join() : ''; }).join('|')")
    page.select_option("#bnCoolCrop", cool0["pick"]); page.click("#bnCoolAdd"); wait(600)
    cool1 = js("const f = B.figures(); return { rules: S.plan.nursery.cool, toast: $('toast').firstChild.textContent, rows: document.querySelectorAll('#bnCool tbody tr').length, focus: document.activeElement && document.activeElement.getAttribute('aria-label'), most: f.cool.most, options: [...document.querySelectorAll('#bnCoolCrop option')].filter(x => x.value).length };")
    check("a crop is added in one step, on the unheated benches all year until its days are set, and the toast says how much then stands there", cool1["rows"] == 1 and cool1["rules"] == [{"cropId": cool0["pick"], "from": "", "to": "", "after": 5}] and "all year until its days are set" in cool1["toast"] and "tray spaces on the unheated benches" in cool1["toast"] and cool1["most"] > 0 and cool1["options"] == cool0["options"] - 1 and (cool1["focus"] or "").endswith("on the unheated benches from"), cool1)
    def setd(f, v):
        loc = page.locator(f"#bnCool tbody tr [data-f={f}]")
        if not loc.count(): return
        loc.fill(v); loc.dispatch_event("change"); wait(500)
    setd("from", "2027-06-01"); setd("to", "2027-09-15"); fill("#bnCool tbody tr [data-f=after]", 4)
    cool2 = js("const f = B.figures(); let bad = 0, inwin = 0; for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = E.addDays(d, 1)) { const r = eng.benchDay(d), md = E.d2s(d).slice(5); if (r.cool > 0 && (md < '06-01' || md > '09-15')) bad++; if (r.cool > 0) inwin++; } return { rules: S.plan.nursery.cool, most: f.cool.most, bad, inwin, un: f.pools.unheated.tightest.used, heated: f.pools.heated.tightest.used, toast: $('toast').firstChild.textContent, dates: S.plan.plantings.map(p => { const r = eng.calc(p); return r ? [E.d2s(r.field), E.d2s(r.first), r.sow ? E.d2s(r.sow) : '', r.seeds, r.trays].join() : ''; }).join('|') };")
    check("with its two days and its days under heat set, the crop stands on the unheated benches in that season only, and no planting's days, seed or trays move", cool2["rules"] == [{"cropId": cool0["pick"], "from": "06-01", "to": "09-15", "after": 4}] and cool2["bad"] == 0 and cool2["inwin"] > 0 and cool2["most"] <= cool1["most"] + 1e-9 and "4 days under heat first" in cool2["toast"] and cool2["dates"] == dates1, {k: cool2[k] for k in ("rules", "most", "bad", "inwin", "toast")})
    page.screenshot(path=str(shots / "n3b-grown-on.png"))
    fill("#bnCool tbody tr [data-f=after]", 99)
    check("days under heat that make no sense are refused in words", "0 to 60" in toast() and js("return S.plan.nursery.cool[0].after") == 4)
    page.click("#bnCool tbody tr [data-f=remove]"); wait(500)
    check("taking the crop off the list puts it back under heat", js("return !S.plan.nursery.cool && B.figures().cool.most === 0 && document.querySelectorAll('#bnCool tbody tr').length === 0") and "raised under heat again" in toast())
    # refused, in words
    fill(f"{bench_row(1)} [data-f=w]", 0)
    bad = js("return { toast: $('toast').firstChild.textContent, value: document.querySelector('#bnEditor tbody tr:first-child [data-f=w]').value, w: eng.benchList()[0].w, undo: S.undo.length };")
    check("a width that makes no sense is refused in words and the field shows what the bench is", "feet" in bad["toast"] and float(bad["value"]) == bad["w"] and bad["w"] > 0, bad)
    # rename, house, order, in use, add, remove
    fill(f"{bench_row(1)} [data-f=name]", "Propagation bench")
    page.select_option(f"{bench_row(1)} [data-f=house]", "+"); wait(400)
    naming = js("const el = document.querySelector('#bnEditor tbody tr:first-child .bn-newhouse input'); return { there: !!el, focus: document.activeElement === el };")
    page.keyboard.press("Escape"); wait(350)
    left = js("return { naming: !!document.querySelector('.bn-newhouse'), editor: !!$('bnEditor'), house: eng.benchList()[0].area };")
    check("a new house is named where the bench is; Escape leaves the bench where it stood and the editor open", naming["there"] and naming["focus"] and not left["naming"] and left["editor"], [naming, left])
    page.select_option(f"{bench_row(1)} [data-f=house]", "+"); wait(400)
    page.locator("#bnEditor tbody tr:first-child .bn-newhouse input").fill("Cold frame yard"); page.keyboard.press("Enter"); wait(500)
    housed = js("const b = eng.benchList()[0]; return { name: b.name, area: b.area, areas: (S.plan.nursery.benchAreas || []).map(a => a.name) };")
    housed["where"] = on_week("return [...document.querySelectorAll('#bnFloor .bnf-house h4')].map(e => e.textContent).join(' · ');")
    check("the bench is renamed and stands in the new house, which Week then draws", housed["name"] == "Propagation bench" and housed["area"] == "Cold frame yard" and "Cold frame yard" in housed["areas"] and "Cold frame yard" in housed["where"], housed)
    order0 = js("return eng.benchList().map(b => b.id)")
    page.click(f"{bench_row(1)} [data-f=down]"); wait(400)
    order1 = js("return { ids: eng.benchList().map(b => b.id), focus: document.activeElement && document.activeElement.closest('tr') && document.activeElement.closest('tr').dataset.bench, first: document.querySelector('#bnEditor tbody tr:first-child [data-f=up]').disabled };")
    check("a bench moves down the list, the cursor goes with it, and the first row cannot move up", order1["ids"][0] == order0[1] and order1["ids"][1] == order0[0] and order1["focus"] == order0[0] and order1["first"], order1)
    cap_before = js("return eng.heatedTraySpaces()")
    page.locator(f"{bench_row(3)} [data-f=active]").click(); wait(450)
    off = js("const b = eng.benchList()[2]; return { active: b.active, cap: eng.heatedTraySpaces(), bcap: b.cap, cls: document.querySelector('#bnEditor tbody tr:nth-child(3)').className, toast: $('toast').firstChild.textContent };")
    check("a bench taken out of use holds nothing, and its row is dimmed", off["active"] is False and off["cap"] == cap_before - off["bcap"] and "off" in off["cls"] and "out of use" in off["toast"], off)
    page.click("#bnAdd"); wait(600)
    added = js("const list = eng.benchList(), b = list[list.length - 1], prev = list[list.length - 2]; return { n: list.length, name: b.name, like: b.w === prev.w && b.l === prev.l && b.kind === prev.kind, focus: document.activeElement && document.activeElement.getAttribute('aria-label'), unique: list.filter(x => x.name === b.name).length };")
    check("a bench is added in one click, like the last one, with a name of its own, ready to be renamed", added["n"] == n + 1 and added["like"] and added["unique"] == 1 and added["focus"] == f"Bench {n + 1}: name", added)
    page.click(f"{bench_row(n + 1)} [data-f=remove]"); wait(450)
    check("a bench is removed in one click, and Undo is offered", js("return eng.benchList().length") == n and "removed" in toast())
    # the options
    dates0 = js("return S.plan.plantings.map(p => { const r = eng.calc(p); return r ? [E.d2s(r.field), E.d2s(r.first), r.sow ? E.d2s(r.sow) : '', r.seeds].join() : ''; }).join('|')")
    fill("#bnHarden", 3)
    hard = js("return { days: eng.hardenDays(), nursery: S.plan.nursery.harden, toast: $('toast').firstChild.textContent, line: [...document.querySelectorAll('.bn-pools li')].find(l => l.dataset.pool === 'harden').textContent, dates: S.plan.plantings.map(p => { const r = eng.calc(p); return r ? [E.d2s(r.field), E.d2s(r.first), r.sow ? E.d2s(r.sow) : '', r.seeds].join() : ''; }).join('|') };")
    check("the days of hardening off are set under the benches, and no planting's sowing, planting or harvest day moves", hard["days"] == 3 and hard["nursery"] == 3 and "3 days before planting out" in hard["line"] and hard["dates"] == dates0, {k: hard[k] for k in ("days", "toast", "line")})
    fill("#bnPacking", 70)
    pack = js("return { packing: S.plan.nursery.packing, head: document.querySelector('.bn-edit-head p').textContent, est: eng.benchList()[0].estimate, w: eng.benchList()[0].w, l: eng.benchList()[0].l };")
    check("the share of a bench that takes trays changes what every area gives", pack["packing"] == 70 and "70%" in pack["head"] and pack["est"] == int(pack["w"] * pack["l"] * 0.7 / (200 / 144)), pack)
    fill("#bnPacking", 5)
    check("a share that makes no sense is refused in words", "30 to 100" in toast() and js("return S.plan.nursery.packing") == 70)
    # leaving
    steps = js("return S.undo.length")
    page.locator(f"{bench_row(2)} [data-f=name]").click(); page.keyboard.type(" typed and left"); page.keyboard.press("Escape"); wait(400)
    esc = js("return { editor: !!$('bnEditor'), undo: S.undo.length, name: eng.benchList()[1].name, field: document.querySelector('#bnEditor tbody tr:nth-child(2) [data-f=name]').value, tab: LRFTraysView.tab() };")
    check("Escape while typing drops what was typed and nothing else: the benches stay open, on Set-up (0.31: there is nothing to close)", esc["editor"] and esc["tab"] == "setup" and esc["undo"] == steps and "typed and left" not in esc["name"] and "typed and left" not in esc["field"], esc)
    tab("week")
    away = js("return { editor: !!$('bnEditor'), undo: S.undo.length };")
    page.click('#nuTabs [data-tab="setup"]'); wait(350)
    check("going to Week and back to Set-up changes nothing, and the benches are as they were left", not away["editor"] and away["undo"] == steps and js("return LRFTraysView.tab()") == "setup" and js("return !!$('bnEditor') && S.undo.length") == steps, away)
    for _ in range(steps): js("A.undo()"); wait(120)
    wait(300)
    back = js("return { key: A.contentKey(), shown: B.figures().shown, undo: S.undo.length, edited: (S.plan.nursery || {}).lrfEdited };")
    check("undoing every step puts the benches, and the plan, back exactly as they were", back["key"] == key0 and back["shown"] == ["heated"] and back["undo"] == 0, back)

    # ── Tasks shows one line of the benches, and edits nothing (0.31: the section itself is in the Nursery) ──
    page.click('[data-view-btn="sow"]'); wait(700)
    js("const f = B.figures(), w = f.weeks.find(x => x.pools && x.pools.heated.used > 1); LRFSowView.showWeek(w.week);"); wait(400)
    wk = js("const l = document.querySelector('.view-sow #bnLine'); return { bench: !!document.querySelector('.view-sow .bn'), button: !!document.querySelector('.view-sow #bnEdit'), editor: !!document.querySelector('.view-sow #bnEditor'), supplies: !!document.querySelector('.view-sow #bnSupplies'), line: l ? l.textContent : null, pools: l ? [...l.querySelectorAll('span[data-pool]')].map(x => x.dataset.pool) : [] };")
    named = js("const cur = T.monday(A.today()), m = LRFSowView.where().week, b = document.querySelector('.view-sow #bnLine b'); return { here: B.weekName(cur), next: B.weekName(T.add(cur, 7)), last: B.weekName(T.add(cur, -7)), far: B.weekName(T.add(cur, 21)), moved: m !== cur, head: b ? b.textContent : null, want: 'On the benches' + (m === cur ? ' ' : ', ') + B.weekName(m) };")
    js("const last = eng.benchList().pop(); A.editNursery('a bench outside, for the check', n => N.setBench(n, last.id, { kind: 'outside' }));"); wait(500)
    wk2 = js("const l = document.querySelector('.view-sow #bnLine'); return { pools: l ? [...l.querySelectorAll('span[data-pool]')].map(x => x.dataset.pool) : [], text: l ? l.textContent : null, kind: eng.benchList().pop().kind };")
    check("Tasks has one line of what stands on the benches this week, no chart, no benches to edit and no supplies; and the line follows a change to the benches", not wk["bench"] and not wk["button"] and not wk["editor"] and not wk["supplies"] and wk["line"] and named["head"] == named["want"] and (named["here"], named["next"], named["last"]) == ("this week", "next week", "last week") and named["far"].startswith("week of ") and wk["pools"] == ["heated"] and wk2["kind"] == "outside" and wk2["pools"] == ["heated", "outside"], [wk, wk2, named])
    js("if (S.undo.length) A.undo();"); wait(300)
    page.click("#bnLineGo"); wait(500)
    went = js("return { view: S.view, tab: LRFTraysView.tab(), undo: S.undo.length };")
    check("the line leads to the same week in the Nursery", went["view"] == "trays" and went["tab"] == "week" and went["undo"] == 0, went)

    # ── how a live tray is sown ──
    page.click('[data-view-btn="trays"]'); wait(600); tab("live")
    live = js("""const rows = [...document.querySelectorAll('.tr-demand tbody tr')], plan = (S.plan.liveTrayPlans || []).find(p => p.year === year), r = plan && plan.rows[1];
      return { rows: rows.length, hows: rows.map(x => (x.querySelector('.tr-how') || {}).value), row: r && r.id, crop: r && r.cropId, name: r && r.name, head: [...document.querySelectorAll('.tr-demand thead th')].map(e => e.firstChild.textContent),
        trays: T.batches(eng, E).filter(b => b.cropId === (r && r.cropId) && String(b.p.date).slice(0, 4) <= String(year)).reduce((n, b) => n + b.trays, 0), fit: document.querySelector('.tr-demand').scrollWidth <= document.querySelector('.tr-plan .tr-scroll').clientWidth + 1, stat: [...document.querySelectorAll('#trWrap .tr-stat')][2].textContent };""")
    check("every crop of the demand plan says how its tray is sown: in cells, where it has no weight and he has said nothing", live["rows"] >= 2 and all(h == "cells" for h in live["hows"]) and "Sown" in live["head"] and live["fit"], live)
    sel = f'.tr-demand tr[data-row="{live["row"]}"]'
    sup0 = js("return N.supplies(eng, year, null).rows.map(r => [r.id, r.need])")
    half = js(f"const c = eng.crop({json.dumps(live['crop'])}), how = eng.liveSow(c); return {{ how: how.how, set: how.set, said: how.said, kept: S.plan.crops.find(x => x.id === c.id).liveSow || null, inputs: [...document.querySelectorAll({json.dumps(sel)} + ' .tr-sown input')].map(i => i.getAttribute('aria-label')), seeds: SL.required(eng).rows.filter(r => r.crop && r.crop.id === c.id).reduce((n, r) => n + r.total, 0) }};")
    check("such a row asks for cells a tray and seeds a cell, counts no seed until both are there, and nothing is written on the crop until he types", half["how"] == "cells" and not half["set"] and not half["said"] and half["kept"] is None and half["seeds"] == 0 and len(half["inputs"]) == 2 and half["inputs"][0].endswith("cells a tray") and half["inputs"][1].endswith("seeds a cell"), half)
    fill(f'{sel} input[aria-label$="cells a tray"]', 72); fill(f'{sel} input[aria-label$="seeds a cell"]', 12)
    full = js(f"""const c = eng.crop({json.dumps(live['crop'])}), mine = T.batches(eng, E).filter(b => b.cropId === c.id), trays = mine.reduce((n, b) => n + b.trays, 0), need = SL.required(eng).rows.filter(r => r.crop && r.crop.id === c.id);
      return {{ toast: $('toast').firstChild.textContent, trays, seeds: mine.reduce((n, b) => n + b.seeds, 0), units: need.map(r => r.unit), total: need.reduce((n, r) => n + r.total, 0), cell: document.querySelector({json.dumps(sel)} + ' .tr-seed').textContent,
        stat: [...document.querySelectorAll('#trWrap .tr-stat')][2].querySelector('strong').textContent, clip: [...document.querySelectorAll('#trWrap .tr-stat strong')].some(e => e.scrollWidth > e.parentElement.clientWidth), fit: document.querySelector('.tr-demand').scrollWidth <= document.querySelector('.tr-plan .tr-scroll').clientWidth + 1,
        crop: S.plan.crops.find(x => x.id === c.id).liveSow, sup: N.supplies(eng, year, null).rows.map(r => [r.id, r.need]), boxes: [...document.querySelectorAll({json.dumps(sel)} + ' .tr-sown input')].map(i => i.scrollWidth <= i.clientWidth + 1) }};""")
    check("with both figures the tray takes cells × seeds a cell, and the row, the tile and seeds required all count seeds", "72 cells × 12 = 864 seeds a tray" in full["toast"] and full["seeds"] == full["trays"] * 864 and full["total"] <= full["seeds"] and full["total"] > 0 and set(full["units"]) == {"seeds"} and f"{full['seeds']:,} seeds" in full["cell"] and "seeds" in full["stat"], full)
    check("the figures are kept on the crop, and the table and its tiles still fit", full["crop"] == {"how": "cells", "cells": 72, "perCell": 12} and full["fit"] and not full["clip"] and all(full["boxes"]), full)
    a, b = dict(sup0), dict(full["sup"])
    check("supplies follow: those live trays go out in 72-cell trays, where before the kind of tray was not known", b.get("tray-72", 0) > a.get("tray-72", 0) and b.get("live-unsaid", 0) < a.get("live-unsaid", 0) and (b.get("tray-72", 0) - a.get("tray-72", 0)) == (a.get("live-unsaid", 0) - b.get("live-unsaid", 0)) and a.get("open", 0) == b.get("open", 0), [a, b])
    page.screenshot(path=str(shots / "n4-live-sown.png"))
    page.click('[data-view-btn="sow"]'); wait(600)
    wkline = js(f"const l = LRFSowView.figures().list.find(x => x.kind === 'live' && x.crop && x.crop.id === {json.dumps(live['crop'])}); if (!l) return null; LRFSowView.showWeek(l.week); return {{ week: l.week, unit: l.unit }};")
    wait(600)
    wktext = js(f"const rows = [...document.querySelectorAll('.tk-row[data-kind=live]')].map(r => r.textContent); return rows.filter(t => t.toLowerCase().includes({json.dumps(live['name'])}.toLowerCase()));")
    check("Tasks words that sowing in cells and seeds", wkline and wkline["unit"] == "seeds" and any("12 seeds a cell" in t and "72-cell" in t for t in wktext), [wkline, wktext[:2]])
    page.click('[data-view-btn="seeds"]'); wait(1200)
    seedrow = js(f"const key = 'c:' + {json.dumps(live['crop'])} + '|seeds', r = document.querySelector('#sdBody tr.sd-need[data-key=' + JSON.stringify(key) + ']') || [...document.querySelectorAll('#sdBody .sd-var')].find(x => (S.plan.varieties.find(v => v.id === x.dataset.variety) || {{}}).cropId === {json.dumps(live['crop'])}); return r ? r.textContent : null;")
    check("the Seeds list counts that crop in seeds, with no weight word beside the number", seedrow is not None and "g of seed" not in seedrow, seedrow)
    page.click('[data-view-btn="trays"]'); wait(500)
    page.select_option(f"{sel} .tr-how", "open"); wait(450)
    fill(f'{sel} input[aria-label$="grams of seed per tray"]', 15)
    opened = js(f"const c = S.plan.crops.find(x => x.id === {json.dumps(live['crop'])}), how = eng.liveSow(eng.crop(c.id)); return {{ how: how.how, grams: how.grams, kept: c.liveSow, g: T.batches(eng, E).filter(b => b.cropId === c.id).reduce((n, b) => n + b.seedG, 0), seeds: T.batches(eng, E).filter(b => b.cropId === c.id).reduce((n, b) => n + b.seeds, 0), cell: document.querySelector({json.dumps(sel)} + ' .tr-seed').textContent }};")
    check("back in an open tray it is counted by weight, and the cell figures are kept for another time", opened["how"] == "open" and opened["grams"] == 15 and opened["seeds"] == 0 and opened["g"] > 0 and opened["kept"] == {"how": "open", "cells": 72, "perCell": 12} and ("g" in opened["cell"] or "lb" in opened["cell"]), opened)
    # a crop said to be broadcast, with no weight yet, stays broadcast: the default no longer speaks for it
    other = js("const plan = (S.plan.liveTrayPlans || []).find(p => p.year === year); return plan.rows[0].id;")
    osel = f'.tr-demand tr[data-row="{other}"]'
    page.select_option(f"{osel} .tr-how", "open"); wait(500)
    stays = js(f"const plan = (S.plan.liveTrayPlans || []).find(p => p.year === year), c = S.plan.crops.find(x => x.id === plan.rows[0].cropId); return {{ kept: c.liveSow, how: eng.liveSow(eng.crop(c.id)).how, select: document.querySelector({json.dumps(osel)} + ' .tr-how').value, grams: !!document.querySelector({json.dumps(osel)} + ' input[aria-label$=\"grams of seed per tray\"]'), toast: $('toast').firstChild.textContent }};")
    check("a crop said to be sown in an open tray stays so, though it has no weight yet", stays["kept"] == {"how": "open"} and stays["how"] == "open" and stays["select"] == "open" and stays["grams"] and "no seed figure" in stays["toast"], stays)
    while js("return S.undo.length"): js("A.undo()"); wait(100)
    wait(300)
    check("undoing puts the crop and the plan back", js("return A.contentKey()") == key0)

    # ── supplies for the season ──
    tab("supplies")
    sup = js("""const s = N.supplies(eng, year, null), rows = [...document.querySelectorAll('#bnSupplies tbody tr')];
      return { want: s.rows.map(r => [r.id, String(r.need), String(r.buy)]), got: rows.filter(r => r.dataset.supply !== 'mix').map(r => [r.dataset.supply, r.children[1].textContent.replace(/,/g, ''), (r.children[4].firstChild || {}).textContent.replace(/,/g, '')]),
        mix: rows.find(r => r.dataset.supply === 'mix').textContent, notes: document.querySelectorAll('#bnSupplies .bn-sup-notes li').length, how: rows[0].querySelector('.bn-how').textContent, mixIn: rows.filter(r => r.querySelector('[data-f=mix]')).map(r => r.dataset.supply), takes: s.rows.filter(r => r.fills > 0).map(r => r.id),
        fit: document.querySelector('.bn-supplies').scrollWidth <= document.querySelector('#bnSupplies .tr-scroll').clientWidth + 1, first: s.rows[0], after: LRFTraysView.tab() === 'supplies' && !document.querySelector('.tr-wrap .bn') };""")
    check("supplies for the season, on a tab of its own (0.31), lists every tray, sheet and pot the plan uses with what is needed, and everything is to buy while nothing is on the shelf", sup["got"] == sup["want"] and len(sup["want"]) >= 4 and sup["after"] and sup["fit"] and sup["notes"] == 3, sup)
    check("each line says how it is counted, and only what takes mix asks how much", "filled over the season" in sup["how"] and sup["mixIn"] == sup["takes"] and "bags of 2.8 cu ft" in sup["mix"], sup)   # 0.33: used once, mix from round figures
    sid = sup["first"]["id"]; srow = f'#bnSupplies tr[data-supply="{sid}"]'
    fill(f"{srow} [data-f=have]", max(1, sup["first"]["need"] - 2))
    had = js(f"const s = N.supplies(eng, year, S.plan.lrfNext.supplies).rows[0]; return {{ have: s.have, buy: s.buy, cell: document.querySelector({json.dumps(srow)}).children[4].textContent, own: S.plan.lrfNext.supplies, toast: $('toast').firstChild.textContent, undo: S.undo.length }};")
    check("what is on the shelf comes off what is to buy, as one step, kept beside the plan", had["have"] == max(1, sup["first"]["need"] - 2) and had["buy"] == sup["first"]["need"] - had["have"] and had["cell"].startswith(str(had["buy"])) and had["own"] == {"have": {sid: had["have"]}} and "on hand" in had["toast"] and had["undo"] == 1, had)
    fill(f"{srow} [data-f=mix]", 3.5)
    mixed = js(f"const s = N.supplies(eng, year, S.plan.lrfNext.supplies), r = s.rows[0], row = document.querySelector('#bnSupplies tr[data-supply=mix]'); return {{ qt: r.mixCuFt, own: r.mixOwn, bags: s.mix.bags, fills: r.fills, total: s.mix.need, text: row.textContent, cell: document.querySelector({json.dumps(srow)}).children[6].textContent.replace(/,/g, ''), missing: s.mix.missing.length, others: s.rows.filter(x => x.fills > 0 && x.mixDefault == null && !x.mixOwn).length, of: s.mix.of }};")
    check("mix one tray takes × the trays filled is the mix, in cubic feet and bags of 2.8 (0.33), his figure over the round one, and no quarts", abs(mixed["qt"] - mixed["fills"] * 3.5) < 1e-9 and mixed["own"] and abs(float(mixed["cell"]) - mixed["qt"]) < 0.06 and f"{round(mixed['total']):,} cu ft" in mixed["text"] and f"{mixed['bags']:,} bags of 2.8 cu ft" in mixed["text"] and " qt" not in mixed["text"] and mixed["missing"] == mixed["others"], mixed)   # nothing waits for a figure but a container the planner has no round figure for and he has typed none
    fill(f"{srow} [data-f=have]", "1.5")
    check("part of a tray on the shelf is refused in words", "whole number" in toast() and js("return S.plan.lrfNext.supplies.have[" + json.dumps(sid) + "]") == had["have"])
    page.screenshot(path=str(shots / "n5-supplies.png"), full_page=False)
    saved = js("return A.exportText ? null : null")
    while js("return S.undo.length"): js("A.undo()"); wait(100)
    wait(300)
    check("undoing clears the shelf again", js("return !(S.plan.lrfNext || {}).supplies && A.contentKey()") == key0)

    # ── the Seeds list is redrawn only where it changed ──
    page.click('[data-view-btn="seeds"]'); wait(1500)
    seeds = js("""const v = S.plan.varieties.find(x => x.active !== false && !x.deleted && document.querySelector('#sdBody .sd-var[data-variety="' + x.id + '"]')), rows = [...document.querySelectorAll('#sdBody tr')];
      window.__rows = new Map(rows.map(r => [r.dataset.variety || r.dataset.crop || r.dataset.key, r])); window.__v = v.id; window.__built = LRFSeeds.drawn().builtEver;
      return { rows: rows.length, id: v.id, name: v.name, imgs: document.querySelectorAll('#sdBody img').length, foot: document.querySelector('#sdFoot').textContent, para: document.querySelector('#sdFoot').tagName };""")
    # how the seed is counted is behind the page's "?" (his notes of Nov 16, section 3): read there by its hook, and closed again
    page.click('[data-hook="seeds-help"]'); wait(300)
    seeds["help"] = js("const card = document.querySelector('[data-hook=\"seeds-help-card\"]'); return card ? [...card.querySelectorAll('dt')].map(e => e.textContent) : null;")
    page.click('[data-hook="seeds-help"]'); wait(200)
    page.evaluate("(async () => { const A = LRFApp, v = A.state.plan.varieties.find(x => x.id === window.__v); await A.revise('renamed for the check', [{ kind: 'variety', before: v, after: { ...v, name: v.name + ' (checked)' } }]); })()"); wait(700)
    re = js("""const rows = [...document.querySelectorAll('#sdBody tr')], old = window.__rows; let same = 0, fresh = 0;
      for (const r of rows) { const k = r.dataset.variety || r.dataset.crop || r.dataset.key; if (old.get(k) === r) same++; else fresh++; }
      return { rows: rows.length, same, fresh, built: LRFSeeds.drawn().builtEver - window.__built, name: document.querySelector('#sdBody .sd-var[data-variety="' + window.__v + '"] .as-vname').textContent, order: rows.map(r => r.dataset.variety || r.dataset.crop || r.dataset.key).join() === [...old.keys()].join() };""")
    check("a change to one variety builds one row again; every other row of the list is the row that was there", re["rows"] == seeds["rows"] and re["fresh"] == 1 and re["same"] == seeds["rows"] - 1 and re["built"] == 1 and re["name"].endswith("(checked)"), re)
    js("A.undo()"); wait(600)
    check("how the Seeds list counts is behind “?”, a name for each line, and no longer stands at its foot", seeds["para"] == "DIV" and seeds["help"] is not None and all(w in seeds["help"] for w in ("Seed counts", "On hand", "Vendor size")) and "Seed counts" not in seeds["foot"] and "Vendor size" not in seeds["foot"], {"help": seeds["help"], "foot": seeds["foot"][:200]})
    page.fill("#sdSearch", "zzzz-no-such"); wait(500)
    emptied = js("return document.querySelectorAll('#sdBody .sd-var').length")
    page.fill("#sdSearch", ""); wait(500)
    refilled = js("const rows = [...document.querySelectorAll('#sdBody tr')]; return { n: rows.length, order: rows.map(r => r.dataset.variety || r.dataset.crop || r.dataset.key).filter(Boolean).length };")
    check("filtering the list away and back leaves it whole and in order", emptied == 0 and refilled["n"] == seeds["rows"], [emptied, refilled, seeds["rows"]])
    check("the plan is as it was found", js("return A.contentKey()") == key0 and js("return S.undo.length") == 0)
    check("the page is light, whatever the computer says", light_only() in ("rgb(239, 241, 238)", "rgb(224, 228, 223)"), light_only())   # the look's ground, and its deeper tray under the Map and Timeline
    ctx.close()

    # ── a phone has the week and no benches to edit ──
    ctx, page = open_page(390, 844)
    ph = page.evaluate("({ phone: document.body.classList.contains('phone'), bench: !!document.querySelector('.view-sow .bn'), edit: !!document.getElementById('bnEdit') })")
    check("on a phone the week is still the whole page: no bench section", ph["phone"] and not ph["bench"] and not ph["edit"], ph)
    ctx.close()

    # ── #780: occupied plug tray stays on the bench with details and floor drawing when one planting fails (plus reload, undo, and sub-half details button) ──
    ictx, ipage = open_page(WIDTH, 900)
    ijs = lambda body: ipage.evaluate("(() => { " + PRE + " " + body + " })()")
    setup780 = ijs("""
      const byBatch = new Map();
      for (const p of S.plan.plantings) {
        const r = eng.calc(p);
        if (!r || !r.sow || r.tw || r.c.prop === 'pot' || !r.sowing || r.sowing.trayGroup || !r.sowing.shared) continue;
        if (r.sowing.batch && r.sowing.batch.trays !== 1) continue;
        const list = byBatch.get(r.sowing.batchId) || [];
        list.push({ p, r });
        byBatch.set(r.sowing.batchId, list);
      }
      const pair = [...byBatch.values()].find(l => l.length === 2 && l.some(x => x.r.sowing.trays < 0.5) && l.some(x => x.r.sowing.trays >= 0.5));
      if (!pair) return null;
      pair.sort((a, b) => b.r.sowing.trays - a.r.sowing.trays);
      const sowIso = E.d2s(pair[0].r.sow);
      const pd = eng.potUpDate(pair[0].r);
      const checkDate = pd && pd > E.addDays(pair[0].r.sow, 2) ? E.addDays(pd, -2) : E.addDays(pair[0].r.sow, 2);
      const checkIso = E.d2s(checkDate);
      const isoPlan = { ...JSON.parse(JSON.stringify(S.plan)), plantings: [JSON.parse(JSON.stringify(pair[0].p)), JSON.parse(JSON.stringify(pair[1].p))] };
      const e0 = E.create(isoPlan, eng.lib);
      const inv0 = isoPlan.seedInventory || SL.emptyInventory();
      const ctx = { now: sowIso + 'T12:00:00.000Z', uid: () => 'u780', today: year + '-12-31', year };
      const r1 = LRFWeek.record(e0, inv0, isoPlan.plantings[0], 'sow', { date: sowIso, follow: false }, ctx);
      const r2 = LRFWeek.record(e0, r1.inventory || inv0, isoPlan.plantings[1], 'sow', { date: sowIso, follow: false }, ctx);
      isoPlan.plantings = [LRFWeek.fail(r1.planting, checkIso, checkIso + 'T12:00:00.000Z'), r2.planting];
      if (r2.inventory || r1.inventory) isoPlan.seedInventory = r2.inventory || r1.inventory;
      const cap = eng.heatedTraySpaces();
      const tinyTray = { id: 'tray-780-mini', name: 'Mini 50-cell', cells: 50, rows: 10, columns: 5, widthIn: 6, lengthIn: 10, active: true };
      const tinyPlan = {
        ...JSON.parse(JSON.stringify(isoPlan)),
        nursery: { ...(isoPlan.nursery || {}), trayTypes: [...((isoPlan.nursery && isoPlan.nursery.trayTypes) || []), tinyTray] },
        plantings: [{ ...JSON.parse(JSON.stringify(r2.planting)), trayId: tinyTray.id }]
      };
      return { isoPlan, tinyPlan, checkIso, cap, survId: r2.planting.id, survName: (eng.variety(r2.planting.varietyId) || {}).name || eng.crop(r2.planting.cropId).name };
    """)
    check("#780: isolated shared plug tray test subject found in browser", bool(setup780))
    if setup780:
        ipage.evaluate("async b => LRFApp.importBackup(new File([JSON.stringify(b)], 'iso-780.json', {type: 'application/json'}), {quiet: true, asked: true})", setup780["isoPlan"])
        ipage.wait_for_function("LRFApp.state.plan.plantings.length === 2", timeout=20000)
        ipage.reload(); ipage.wait_for_function("window.LRFApp && LRFApp.state.ready && LRFApp.state.plan.plantings.length === 2"); ipage.wait_for_timeout(500)
        ijs(f"A.setDate(E.s2d({json.dumps(setup780['checkIso'])})); LRFTraysView.open('week');")
        ipage.wait_for_timeout(500)
        after_fail1 = ijs("""
          const fig = document.querySelector('#bnRoom .bn-kind-day[data-pool="heated"]');
          const btn = document.querySelector('[data-hook="bench-day-list"][data-pool="heated"]');
          const drawn = document.querySelectorAll('#bnFloor .bnf-house[data-pool="heated"] .bnf-tray').length;
          return { text: fig ? fig.textContent : '', hasBtn: !!btn, btnText: btn ? btn.textContent : '', drawn };
        """)
        if after_fail1["hasBtn"]:
            ipage.click('[data-hook="bench-day-list"][data-pool="heated"]'); ipage.wait_for_timeout(300)
            detail_text = ijs("const d = document.querySelector('[data-hook=\"bench-day-details\"]'); const t = d ? d.textContent : ''; if (d) d.close(); return t;")
        else:
            detail_text = ""
        cap = setup780["cap"]
        check("#780: after bed 1 fails and reload, heated bench shows 1 space with details button, surviving planting in dialog, and 1 tray drawn on bench floor",
          f"1 of {cap:,}" in after_fail1["text"] and f"{cap - 1:,} free" in after_fail1["text"]
          and after_fail1["hasBtn"] and after_fail1["drawn"] == 1
          and setup780["survName"] in detail_text and "1 plug tray in batch" in detail_text,
          {"after_fail1": after_fail1, "detail": detail_text[:300], "cap": cap, "survName": setup780["survName"]})

        # Fail the surviving bed 2 as well -> bench drops to 0 and Undo restores 1
        ipage.evaluate(f"""(async () => {{
          const p = LRFApp.state.plan.plantings.find(x => x.id === {json.dumps(setup780['survId'])});
          const next = LRFWeek.fail(p, {json.dumps(setup780['checkIso'])}, {json.dumps(setup780['checkIso'] + 'T12:00:00.000Z')});
          await LRFApp.revise('Mark second bed failed', [{{ kind: 'planting', before: p, after: next }}]);
        }})()""")
        ipage.wait_for_timeout(450)
        after_fail2 = ijs("""
          const fig = document.querySelector('#bnRoom .bn-kind-day[data-pool="heated"]');
          const btn = document.querySelector('[data-hook="bench-day-list"][data-pool="heated"]');
          const drawn = document.querySelectorAll('#bnFloor .bnf-house[data-pool="heated"] .bnf-tray').length;
          return { text: fig ? fig.textContent : '', hasBtn: !!btn, drawn };
        """)
        ijs("A.undo();")
        ipage.wait_for_timeout(450)
        after_undo = ijs("""
          const fig = document.querySelector('#bnRoom .bn-kind-day[data-pool="heated"]');
          const btn = document.querySelector('[data-hook="bench-day-list"][data-pool="heated"]');
          const drawn = document.querySelectorAll('#bnFloor .bnf-house[data-pool="heated"] .bnf-tray').length;
          return { text: fig ? fig.textContent : '', hasBtn: !!btn, drawn };
        """)
        check("#780: failing both beds frees the bench space and Undo restores 1 space and its drawn tray",
          f"0 of {cap:,}" in after_fail2["text"] and not after_fail2["hasBtn"] and after_fail2["drawn"] == 0
          and f"1 of {cap:,}" in after_undo["text"] and after_undo["hasBtn"] and after_undo["drawn"] == 1,
          {"after_fail2": after_fail2, "after_undo": after_undo})

        # Sub-half custom tray (6x10 in = 0.3 spaces) still keeps the details button so no survivor is hidden
        ipage.evaluate("async b => LRFApp.importBackup(new File([JSON.stringify(b)], 'tiny-780.json', {type: 'application/json'}), {quiet: true, asked: true})", setup780["tinyPlan"])
        ipage.wait_for_function("LRFApp.state.plan.plantings.length === 1", timeout=20000)
        ijs(f"A.setDate(E.s2d({json.dumps(setup780['checkIso'])})); LRFTraysView.open('week');")
        ipage.wait_for_timeout(450)
        tiny_res = ijs("""
          const fig = document.querySelector('#bnRoom .bn-kind-day[data-pool="heated"]');
          const btn = document.querySelector('[data-hook="bench-day-list"][data-pool="heated"]');
          const used = eng.benchDay(E.s2d(LRFEngine.d2s(S.date))).pools.heated.used;
          return { used, text: fig ? fig.textContent : '', hasBtn: !!btn, btnText: btn ? btn.textContent : '' };
        """)
        check("#780: a surviving tray under 0.5 tray spaces still keeps the details button reachable",
          0 < tiny_res["used"] < 0.5 and tiny_res["hasBtn"] and "0.3" in tiny_res["btnText"], tiny_res)
    ictx.close()

    # ── #1345: the morning after a half-done shared sowing, at start-up and when the day turns with the page open, the bench count matches Tasks ──
    sctx, spage = open_page(WIDTH, 900)
    subj1345 = spage.evaluate("(() => { " + PRE + """
      const found = new Map();
      for (const b of eng.sowingBatches()) if (b.plan.trayGroup) found.set(b.plan.trayGroup.id, [...(found.get(b.plan.trayGroup.id) || []), b]);
      const set = [...found.values()].find(list => {
        const g = list[0].plan.trayGroup;
        if (list.length < 2 || g.medium === 'rockwool' || g.trays !== 3) return false;
        const due = E.d2s(list[0].members[0].r.sow), d1 = E.d2s(E.addDays(E.s2d(due), 1)), d2 = E.d2s(E.addDays(E.s2d(due), 2));
        const half = list.slice(0, Math.ceil(list.length / 2));
        let pl = { ...S.plan, plantings: S.plan.plantings.filter(p => list.some(b => b.memberIds.includes(p.id))) };
        const inv0 = pl.seedInventory || SL.emptyInventory();
        let m = 0;
        for (const b of half) {
          const made = b.memberIds.map(id => LRFWeek.record(E.create(pl, eng.lib), inv0, pl.plantings.find(p => p.id === id), 'sow', { date: d1 }, { now: d1 + 'T10:0' + (m++) + ':00.000Z', uid: () => 'u1345-' + m, today: year + '-12-31', year }).planting);
          const kept = E.create(pl, eng.lib).keepTraySlots(made, d1 + 'T10:0' + (m - 1) + ':00.000Z');
          const by = new Map(kept.map(p => [p.id, p]));
          pl = { ...pl, plantings: pl.plantings.map(p => by.get(p.id) || p) };
        }
        const ePlain = E.create(pl, eng.lib), eNext = E.create(pl, eng.lib, { today: d2 });
        const sum = e => Math.round(pl.plantings.reduce((n, p) => n + e.calc(p).trays, 0));
        return sum(eNext) > sum(ePlain);
      });
      if (!set) return null;
      const due = E.d2s(set[0].members[0].r.sow), d1 = E.d2s(E.addDays(E.s2d(due), 1)), d2 = E.d2s(E.addDays(E.s2d(due), 2));
      const ids = set.map(b => b.memberIds), mine = new Set(ids.flat());
      return {
        due, d1, d2,
        half: ids.slice(0, Math.ceil(ids.length / 2)),
        plan: { ...JSON.parse(JSON.stringify(S.plan)), plantings: JSON.parse(JSON.stringify(S.plan.plantings.filter(p => mine.has(p.id)))) }
      };
    })()""")
    sctx.close()
    check("#1345: 3-tray shared set subject found on the made-up farm", bool(subj1345))
    if subj1345:
        mctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, color_scheme="light")
        mctx.add_init_script(f"""(() => {{
          const RealDate = Date;
          window.__lrfShift = new RealDate({json.dumps(subj1345['d1'] + 'T10:00:00')}).getTime() - RealDate.now();
          class FakeDate extends RealDate {{
            constructor(...a) {{ super(...(a.length ? a : [RealDate.now() + window.__lrfShift])); }}
            static now() {{ return RealDate.now() + window.__lrfShift; }}
          }}
          window.Date = FakeDate;
        }})()""")
        mpage = mctx.new_page()
        mpage.on("pageerror", lambda e: errors.append(str(e)))
        mpage.goto(url); mpage.wait_for_function("window.LRFApp && LRFApp.state.ready"); mpage.wait_for_timeout(500)
        mpage.evaluate("async b => LRFApp.importBackup(new File([JSON.stringify(b)], 'iso-1345.json', {type: 'application/json'}), {quiet: true, asked: true})", subj1345["plan"])
        mpage.wait_for_function(f"LRFApp.state.plan.plantings.length === {len(subj1345['plan']['plantings'])}", timeout=20000)
        mpage.wait_for_function("() => !!LRFApp.state.plan.seedInventory || LRFApp.state.inventoryRead === 'ready'")
        for group_ids in subj1345["half"]:
            mpage.evaluate("({ ids, d1 }) => LRFApp.recordWork(ids.map(id => ({ id, kind: 'sow' })), { date: d1 })", {"ids": group_ids, "d1": subj1345["d1"]})
            mpage.wait_for_timeout(150)
        read_1345 = f"""(() => {{
          {PRE}
          const list = LRFSowView.figures().list.filter(LRFTrayMap.inTrays);
          const openList = list.filter(l => !l.doneOn);
          const allNeed = LRFTrayMap.materials(list, null, 0).trays, openNeed = LRFTrayMap.materials(openList, null, 0).trays;
          const onD1 = S.engine.traysOn(E.s2d({json.dumps(subj1345['d1'])})).plug.reduce((n, x) => n + x.n, 0);
          const benchUsed = Math.round(S.engine.benchDay(E.s2d({json.dumps(subj1345['d1'])})).pools.heated.used * 1e6) / 1e6;
          const floorDrawn = document.querySelectorAll('#bnFloor .bnf-house[data-pool="heated"] .bnf-tray').length;
          return {{ today: A.today(), allNeed, openNeed, onD1, benchUsed, floorDrawn }};
        }})()"""
        mpage.evaluate(f"() => {{ LRFApp.setDate(LRFEngine.s2d({json.dumps(subj1345['d1'])})); LRFTraysView.open('week'); }}")
        mpage.wait_for_timeout(350)
        monday_state = mpage.evaluate(read_1345)
        # Advance clock to 800 ms before midnight on d1, let focus reschedule the midnight timer, then wait across midnight into d2 without reloading
        mpage.evaluate(f"""() => {{
          const RealDate = Object.getPrototypeOf(Date);
          window.__lrfShift = new RealDate({json.dumps(subj1345['d1'] + 'T23:59:59.200')}).getTime() - RealDate.now();
          window.dispatchEvent(new Event('focus'));
        }}""")
        mpage.wait_for_timeout(1200)
        tuesday_open = mpage.evaluate(read_1345)
        # Also verify fresh page start-up on Tuesday morning before any tick
        mctx2 = browser.new_context(viewport={"width": WIDTH, "height": 900}, color_scheme="light")
        mctx2.add_init_script(f"""(() => {{
          const RealDate = Date;
          const shift = new RealDate({json.dumps(subj1345['d2'] + 'T07:30:00')}).getTime() - RealDate.now();
          class FakeDate extends RealDate {{
            constructor(...a) {{ super(...(a.length ? a : [RealDate.now() + shift])); }}
            static now() {{ return RealDate.now() + shift; }}
          }}
          window.Date = FakeDate;
        }})()""")
        saved_1345 = mpage.evaluate("JSON.parse(JSON.stringify(LRFApp.state.plan))")
        mpage2 = mctx2.new_page()
        mpage2.on("pageerror", lambda e: errors.append(str(e)))
        mpage2.goto(url); mpage2.wait_for_function("window.LRFApp && LRFApp.state.ready"); mpage2.wait_for_timeout(500)
        mpage2.evaluate("async b => LRFApp.importBackup(new File([JSON.stringify(b)], 'tue-1345.json', {type: 'application/json'}), {quiet: true, asked: true})", saved_1345)
        mpage2.wait_for_function(f"LRFApp.state.plan.plantings.length === {len(subj1345['plan']['plantings'])}", timeout=20000)
        mpage2.evaluate(f"() => {{ LRFApp.setDate(LRFEngine.s2d({json.dumps(subj1345['d1'])})); LRFTraysView.open('week'); }}")
        mpage2.wait_for_timeout(350)
        tuesday_fresh = mpage2.evaluate(read_1345)
        mctx2.close()
        mctx.close()
        check("#1345: the morning after half of a 3-tray set was sown, both when the day turns with the page open and on a fresh start, Tasks and the bench count the same trays",
          monday_state["allNeed"] == 3 and monday_state["onD1"] == 3
          and tuesday_open["today"] == subj1345["d2"] and tuesday_open["openNeed"] == 2
          and tuesday_open["onD1"] == tuesday_open["allNeed"] == 4 and tuesday_open["floorDrawn"] == 4
          and tuesday_fresh["today"] == subj1345["d2"] and tuesday_fresh["onD1"] == tuesday_fresh["allNeed"] == 4 and tuesday_fresh["floorDrawn"] == 4,
          {"monday": monday_state, "tuesday_open": tuesday_open, "tuesday_fresh": tuesday_fresh})

    check("no error was written to the console", errors == [], errors[:5])
    browser.close()
finish()
