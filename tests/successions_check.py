"""E4 part 1 (0.84), the Successions page, in a real browser (#102's finish line, #90 section 9; #148, builds 1 and 2).
A succession of one crop is planned onto whole beds on a page of its own between the Timeline and the Forecast: by an amount a week
(the spacing found, never the size), by days apart, or back to back; the amount a week (the succession alone against what is wanted;
by days apart and back to back on top of what the plan already gives); one row a bed in every way of planning, its plantings drawn as
the Timeline draws them, with Sow, Plant and First pick one line a planting in ruled columns; a planting's bar that leaves it out; the
frost said, never stopping a planting; the dates no bed takes said once, with what would give them one; the beds of the garden pressed
to leave one out; Add as one step with one Undo; See them on the Timeline as ghosts; a kept succession opened to the same rows;
Remove succession keeping its plantings unless asked; every way in opening the page filled in, and the series tool gone. Every figure
the page shows is held to the solver's own (LRFSuccession.planRun), asked in the same page.
It finds its subjects on the plan it is given and names nothing of it.
usage: python3 -I successions_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1480, STOP_AT_FAIL=1
"""
import functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go, full_planner
SIDE_PANEL = "try { if (localStorage.getItem('lrf.tryCard') === null) localStorage.setItem('lrf.tryCard', '0'); } catch (_) {}"   # the side panel, as this check was written for; the card is the default since #175
target, shots = Path(sys.argv[1]), Path(sys.argv[2]); shots.mkdir(parents=True, exist_ok=True)
backup = sys.argv[3] if len(sys.argv) > 3 else None
WIDTH = int(os.environ.get("WIDTH", "1480")); STOP = os.environ.get("STOP_AT_FAIL") == "1"
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), functools.partial(Quiet, directory=str(target)))
threading.Thread(target=server.serve_forever, daemon=True).start()
url = f"http://127.0.0.1:{server.server_address[1]}/index.html"
results, failed, errors = [], [], []
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)
def check(name, ok, detail=None):
    results.append({"name": name, "ok": bool(ok), **({"detail": detail} if detail is not None and not ok else {})})
    if os.environ.get("LIVE"): print(("ok   " if ok else "FAIL ") + name + ("" if ok else " " + json.dumps(detail, default=str)[:600]), file=sys.stderr, flush=True)
    if not ok:
        failed.append(name)
        if STOP: finish()
PRE = ("const A = LRFApp, St = A.state, E = LRFEngine, S = LRFSuccession, SU = LRFSuccessions, D = SU.state.D, $ = id => document.getElementById(id), eng = St.engine, year = A.planYear();"
       "const q = h => document.querySelector('[data-hook=\"' + h + '\"]'), qa = h => [...document.querySelectorAll('[data-hook=\"' + h + '\"]')];"
       "const txt = h => (q(h) || {}).textContent || '';"
       "const ask = () => { const by = D.by === 'beds' ? 'beds' : 'amount'; return { cropId: D.cropId, varietyId: D.varietyId || undefined, thing: by === 'amount' && D.thing ? D.thing : undefined, by, ...(by === 'amount' ? { want: +D.want, margin: +D.margin || 0 } : { every: +D.every }), datesFor: D.datesFor, from: D.from, to: D.to, reach: 'spacing', wholeBeds: true, gardenIds: D.gardenId ? [D.gardenId] : [], bedIds: [], then: D.then.slice(), drop: D.drop.slice() }; };"
       # the rows as drawn: one a bed, its own bars by number and its Sow, Plant and First pick lines; and as the solver lays them out
       "const shownRows = () => qa('succ-row').map(r => { const lines = hk => [...r.querySelector('[data-hook=\"' + hk + '\"]').children].map(x => x.firstChild ? x.firstChild.textContent : x.textContent); return { bed: r.dataset.bed, n: [...r.querySelectorAll('[data-hook=\"succ-bar\"], [data-hook=\"succ-kept-bar\"]')].map(b => +b.dataset.n).sort((a, b) => a - b), sow: lines('succ-sow'), plant: lines('succ-plant'), first: lines('succ-first') }; });"
       "const solvedRows = r => r.lanes.map(l => { const xs = l.sowings.slice().sort((a, b) => a.plant - b.plant); return { bed: l.bed.id, n: xs.map(x => x.n).sort((a, b) => a - b), sow: xs.map(x => day(x.sow)), plant: xs.map(x => day(x.plant)), first: xs.map(x => x.firstPick && x.r.harvestDays > 0 ? day(x.firstPick) : 'No harvest') }; });"
       "const solve = () => S.planRun(eng, ask());"
       "const day = d => LRFUI.day(d);"
       "const state = () => ({ n: St.plan.plantings.length, undo: St.undo.length, runs: A.runs().length, view: St.view, inRuns: St.plan.plantings.filter(p => p.run).length });")
def setv(page, sel, value):
    page.fill(sel, str(value))
    page.keyboard.press("Tab")  # Let the browser commit the field on blur.
    page.wait_for_timeout(900)

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 1000}, color_scheme="light")
    ctx.add_init_script(SIDE_PANEL)
    page = ctx.new_page(); page.set_default_timeout(20000)
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000); page.wait_for_timeout(900)
    if backup and page.evaluate("LRFApp.isSample()"):
        page.set_input_files("#importFile", backup); page.wait_for_timeout(400)
        if page.locator("dialog[open] .btn.primary").count(): page.locator("dialog[open] .btn.primary").click()
        page.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); page.wait_for_timeout(6000)
    page.evaluate("LRFApp.state.undo.length = 0")
    def js(body, arg=None):
        try: return page.evaluate("async (arg) => { " + PRE + " " + body + " }", arg)
        except Exception as e:
            errors.append(str(e)[:300]); return None
    def wait(ms=500): page.wait_for_timeout(ms)
    def press(hook, ms=900, nth=0):
        loc = page.locator(f'[data-hook="{hook}"]')
        if loc.count() <= nth: errors.append(f"no {hook}"); return False
        loc.nth(nth).click(); wait(ms); return True
    plan0 = js("return { key: A.contentKey(), n: St.plan.plantings.length };") or {}

    # ── the tab ──
    tabs = js("return [...document.querySelectorAll('[data-hook=\"view-tab\"]')].map(b => b.dataset.viewBtn);") or []
    check("Successions stands after the Timeline, under Plan", "succession" in tabs and tabs.index("succession") == tabs.index("timeline") + 1, tabs)
    go(page, 'succession'); wait(1800)
    # from its tab the page asks for the crop first (0.99); with one chosen, the three numbered cards
    asked = js("return { ask: !!q('succ-ask'), cards: qa('succ-card').length, head: txt('succ-title'), inside: !!document.querySelector('[data-hook=\"succ-ask\"] [data-hook=\"succ-title\"]') };") or {}
    check("opened from its tab, the page asks for the crop in one card headed “New succession” and drafts nothing", asked.get("ask") and asked.get("cards") == 0 and asked.get("inside") and asked.get("head") == "New succession", asked)
    # a crop the grower grows is a tile: one press starts the setup of that crop, as the menu does; the page is then put back to the blank asking state
    tile = js("const t = q('succ-crop-tile'); return t ? t.dataset.crop : null;")
    page.locator('[data-hook="succ-crop-tile"]').first.click(); wait(1200)
    opened = js("return { crop: D.cropId, cards: qa('succ-card').length };") or {}
    check("pressing a crop's tile opens the setup of that crop: its three steps are drawn", bool(tile) and opened.get("crop") == tile and opened.get("cards") == 3, [tile, opened])
    press("succ-cancel", 900); press("succ-new-main", 1200)
    page.locator('[data-hook="succ-crop"]').select_option(index=1); wait(1200)
    frame = js("return { view: St.view, title: txt('succ-page-title'), help: !!q('succ-help'), figs: txt('succ-figs'), runs: !!q('succ-runs'), cards: qa('succ-card').map(c => c.getAttribute('aria-label')) };") or {}
    check("the page stands in the frame: its title, “?”, one line of figures, the successions at the left and the three numbered cards", frame.get("view") == "succession" and frame.get("title") == "Successions" and frame.get("help") and "succession" in frame.get("figs", "").lower() and frame.get("runs") and frame.get("cards") == ["What and how much", "When", "Where"], frame)

    # ── the subject: a crop the plan grows, counted, with a checked yield, and a field garden where a run to an amount a week places at least four whole beds ──
    sub = js("""const A2 = S.candidates(eng, true).filter(c => SU.plans(eng, c) && !(eng.harvestFor(c.id).open || {}).yield && ['head', 'each', 'bunch'].includes(eng.unitOf(c)));
      for (const c of A2) for (const g of S.gardensFor(eng, c).filter(g => g.kind === 'bed' && g.garden.type === 'field')) {
        const one = S.planRun(eng, { cropId: c.id, by: 'beds', every: 7, datesFor: 'planting', from: year + '-06-01', to: year + '-06-01', gardenIds: [g.garden.id] });
        if (one.error || !one.sowings.length) continue;
        const want = Math.max(5, Math.round(one.sowings[0].units * 7 / 10 / 5) * 5);
        const then = S.gardensFor(eng, c).filter(x => x.kind === 'bed' && x.garden.type === 'field' && x.garden.id !== g.garden.id).map(x => x.garden.id);
        const r = S.planRun(eng, { cropId: c.id, by: 'amount', want, datesFor: 'picking', from: year + '-08-02', to: year + '-09-30', gardenIds: [g.garden.id], then });
        if (!r.error && r.sowings.length >= 4 && !r.unplaced.length && r.every >= 2 && r.short[0] === r.weeks[0] && r.sowings.every(x => x.nursery) && r.average.have > 0) return { crop: c.id, name: c.name, garden: g.garden.id, then, want, every: r.every, n: r.sowings.length };
      } return null;""")
    check("the plan has a crop it already gives, sown in the nursery, and a field garden for a run to an amount a week of four whole beds or more, each with a bed", bool(sub), sub)
    if not sub: finish()
    js("void LRFSuccessions.page({ cropId: arg.crop }); return 1;", sub); wait(1800)
    page.select_option('[data-hook="succ-garden"]', sub["garden"]); wait(1200)
    if page.locator('[data-hook="succ-then-all"]').count(): page.locator('[data-hook="succ-then-all"]').click(); wait(600)   # every garden, those with no bed free on the first date too
    for g in sub["then"]: page.locator(f'[data-hook="succ-then-garden"][data-garden="{g}"]').click(); wait(600)
    if js("return D.by;") != "amount": press("succ-choice", 1200, nth=1)
    if js("return D.datesFor;") != "picking": page.locator('[data-hook="succ-dates-are-for"] [data-value="picking"]').click(); wait(900)
    setv(page, '[data-hook="succ-want"]', sub["want"]); setv(page, '[data-hook="succ-from"]', "%s-08-02" % js("return year;")); setv(page, '[data-hook="succ-to"]', "%s-09-30" % js("return year;")); wait(1200)
    page.screenshot(path=str(shots / "succ-planned.png"), full_page=True)
    seen = js("""const r = solve(); if (r.error) return { err: r.error };
      const weeks = qa('succ-week').map(w => { const b = w.querySelector('b'), i = w.querySelector('i'); return { run: +w.dataset.run, total: +w.dataset.total, short: w.dataset.short === 'true', shown: b.textContent, clear: b.getBoundingClientRect().bottom <= i.getBoundingClientRect().top + 0.5 }; });
      const ruled = qa('succ-row').every(row => ['succ-sow', 'succ-plant', 'succ-first'].every(h => parseFloat(getComputedStyle(row.querySelector('[data-hook="' + h + '"]')).borderLeftWidth) >= 1));
      return { every: r.every, sowings: r.sowings.map(x => ({ n: x.n, bed: x.bed.id, sow: day(x.sow), plant: day(x.plant), first: day(x.firstPick), units: x.units, gap: x.p.run.gap })), weeks: r.weeks.map(w => ({ run: w.run, short: !!w.short })), average: r.average, short: r.short.map(w => day(w.start)),
        firstShort: r.short[0] === r.weeks[0], shownWeeks: weeks, rows: shownRows(), want: solvedRows(r), ruled, wantLabelOnBars: !!document.querySelector('[data-hook="succ-weeks"] .su-bars [data-hook="succ-want-line"]'), wantSaid: txt('succ-want-line'), spacing: txt('succ-spacing'), avg: txt('succ-average'), totals: txt('succ-totals'), title: txt('succ-title'), add: txt('succ-add'), unit: r.totals.unit, units: r.totals.units, have: r.average.have, haveSaid: txt('succ-have'),
        hold: txt('succ-hold'), h: r.hold, unplaced: r.unplaced.length, unplacedSaid: +((q('succ-unplaced') || { dataset: {} }).dataset.count || 0), beds: txt('succ-beds-used'), used: new Set(r.sowings.filter(x => x.bed.gardenId === D.gardenId).map(x => x.bed.id)).size, n0: St.plan.plantings.length };""") or {}
    check("the page asks the solver what it asks: no error, and one whole bed every so many days, said in words", not seen.get("err") and seen.get("every", 0) >= 2 and seen.get("spacing") == "One whole bed every %s days." % seen.get("every"), [seen.get("err"), seen.get("every"), seen.get("spacing")])
    check("the title says it in his words: the crop, the amount a week and its unit", seen.get("title", "").startswith(sub["name"] + ": %s " % sub["want"]) and seen.get("title", "").endswith(" a week"), seen.get("title"))
    check("one bar a week, each the succession's own amount that week as the forecast gives it and nothing else (Weekly amount), short weeks marked", [round(w["run"], 6) for w in seen.get("shownWeeks", [])] == [round(w["run"], 6) for w in seen.get("weeks", [])] and all(abs(w["total"] - w["run"]) < 1e-9 for w in seen.get("shownWeeks", [])) and [w["shown"] for w in seen.get("shownWeeks", [])] == [js("return LRFUI.num(arg, 0);", w["run"]) for w in seen.get("weeks", [])] and [w["short"] for w in seen.get("shownWeeks", [])] == [w["short"] for w in seen.get("weeks", [])] and len(seen.get("weeks", [])) >= 8, [seen.get("shownWeeks"), seen.get("weeks")])
    check("each week's figure stands clear above its own bar, and the amount wanted is said in the key, not on the bars", seen.get("shownWeeks") and all(w["clear"] for w in seen["shownWeeks"]) and not seen.get("wantLabelOnBars") and seen.get("wantSaid", "").endswith("a week wanted"), [seen.get("wantSaid"), [w for w in seen.get("shownWeeks", []) if not w["clear"]][:3]])
    check("the average is said, and it is at least the amount wanted (the widest spacing that gives it)", ("Averages %d." % round(seen.get("average", {}).get("run", -1))) in seen.get("avg", "") and seen.get("average", {}).get("run", 0) >= sub["want"] - 1e-6, [seen.get("avg"), seen.get("average")])
    check("the short first week is said, with what it gives", seen.get("firstShort") and ("The first week gives" in seen.get("avg", "") or seen.get("short", [""])[0] in seen.get("avg", "")), [seen.get("avg"), seen.get("short")])
    check("what the plan already gives is said beside the succession, and not taken off", ("already gives" in seen.get("haveSaid", "") and "not taken off" in seen.get("haveSaid", "")) if seen.get("have", 0) > 1e-9 else "gives no" in seen.get("haveSaid", ""), seen.get("haveSaid"))
    check("Weekly amount: one row a bed the succession uses, a bar for each of its plantings there, and Sow, Plant and First pick one line a planting, as the solver gives them", seen.get("rows") == seen.get("want") and len(seen.get("rows") or []) >= 2 and sum(len(r["n"]) for r in seen.get("rows", [])) == len(seen.get("sowings", [])) >= 4, [seen.get("rows"), seen.get("want")])
    check("Sow, Plant and First pick stand in ruled columns", seen.get("rows") and seen.get("ruled"), seen.get("ruled"))
    check("what a planting holds its bed for is said in Weekly amount too, in the solver's figures", seen.get("h") and seen.get("hold") == "A planting holds its bed %s days: %s growing, %s picking, %s turnover." % (seen["h"]["days"], seen["h"]["grow"], seen["h"]["pick"], seen["h"]["turn"]), [seen.get("hold"), seen.get("h")])
    check("every planting is one whole bed, the same number of days apart, and the totals say how many beds and about how much", all(x["gap"] == seen.get("every") for x in seen.get("sowings", [])) and ("%d plantings" % len(seen.get("sowings", []))) in seen.get("totals", "") and "whole bed" in seen.get("totals", ""), [seen.get("totals"), seen.get("sowings")])
    check("the garden's beds used are said, against how many it has", seen.get("beds", "").startswith("%d of " % seen.get("used", -1)), [seen.get("beds"), seen.get("used")])
    check("what finds no bed in the succession's gardens is counted as the solver counts it", seen.get("unplaced") == seen.get("unplacedSaid"), [seen.get("unplaced"), seen.get("unplacedSaid")])
    check("“Add N plantings” names how many, and nothing is in the plan yet", seen.get("add") == "Add %d plantings" % len(seen.get("sowings", [])) and js("return state();")["n"] == plan0.get("n") and js("return St.undo.length;") == 0, [seen.get("add"), js("return state();")])
    # ── the dates no bed takes, said once (#148, build 2): the same crop and garden by days apart, closer than its beds are held ──
    nb = js("""const g = D.gardenId, base = { ...ask(), by: 'beds', every: 2, want: undefined, margin: undefined, thing: undefined, datesFor: 'planting', from: year + '-05-01', to: year + '-07-20', then: [] }, r = S.planRun(eng, base);
      if (r.error || !r.unplaced.length) return { none: r.error || 'every date found a bed' };
      const keep = { by: D.by, every: D.every, datesFor: D.datesFor, from: D.from, to: D.to, then: D.then.slice() };
      Object.assign(D, { by: 'beds', every: '2', datesFor: 'planting', from: base.from, to: base.to, then: [], drop: [] }); SU.render(); await new Promise(res => setTimeout(res, 1500));
      const el = q('succ-unplaced'), own = Math.max(0, ...r.unplaced.flatMap(u => (u.held || []).filter(w => w.own).map(w => w.spaces)));
      const room = new Map(); for (const u of r.unplaced) for (const x of u.room || []) room.set(x.garden.id, Math.max(room.get(x.garden.id) || 0, x.beds));
      const out = { n: r.unplaced.length, ns: r.unplaced.map(u => u.n).join(','), count: el ? +el.dataset.count : -1, shownNs: el ? el.dataset.ns : '', said: el ? el.querySelector('p').textContent : '', own, ownSaid: el ? +el.dataset.own : -1, lines: qa('succ-unplaced').length,
        chips: qa('succ-room-garden').map(c => [c.dataset.garden, +c.dataset.beds]).sort(), room: [...room].sort(), every: (q('succ-space-out') || { dataset: {} }).dataset.every, b2b: !!q('succ-to-b2b'), oldLines: document.querySelectorAll('[data-hook="succ-unplaced"][data-n]').length };
      out.solved = S.spaceOut(eng, base);
      if (out.solved) { const r2 = S.planRun(eng, { ...base, every: out.solved }), r1 = S.planRun(eng, { ...base, every: out.solved - 1 }); out.spaced = r2.unplaced.length; out.closer = out.solved - 1 > 2 ? r1.unplaced.length : 1; }
      const chip = q('succ-room-garden'); if (chip) { const gid = chip.dataset.garden; chip.click(); await new Promise(res => setTimeout(res, 1500)); out.added = D.then.includes(gid) && S.planRun(eng, ask()).unplaced.length < r.unplaced.length; D.then = []; SU.render(); await new Promise(res => setTimeout(res, 1200)); }
      const sp = q('succ-space-out'); if (sp) { sp.click(); await new Promise(res => setTimeout(res, 1500)); out.after = { every: +D.every, unplaced: S.planRun(eng, ask()).unplaced.length, notice: !!q('succ-unplaced') }; }
      Object.assign(D, keep, { drop: [] }); SU.render(); await new Promise(res => setTimeout(res, 1500)); return out;""") or {}
    check("by days apart, the dates no bed takes are said in one notice above the rows, counted, dated and numbered as the solver has them", not nb.get("none") and nb.get("lines") == 1 and nb.get("count") == nb.get("n") >= 2 and nb.get("shownNs") == nb.get("ns") and nb.get("oldLines") == 0 and ("%d plantings" % nb.get("n", -1)) in nb.get("said", "") and "find no free bed" in nb.get("said", ""), nb)
    check("the notice names the beds held by this succession's own plantings as such, by the solver's flag", nb.get("own", 0) >= 1 and nb.get("ownSaid") == nb.get("own") and ("this succession’s own plantings hold %d bed" % nb.get("own", -1)) in nb.get("said", ""), [nb.get("own"), nb.get("ownSaid"), nb.get("said")])
    check("its chips are the gardens outside the succession with room on those dates, each with the most beds free on any one of them, and one pressed adds its garden", nb.get("chips") and nb.get("chips") == nb.get("room") and nb.get("added") is True, [nb.get("chips"), nb.get("room"), nb.get("added")])
    check("“Space them out” offers the closest spacing at which no date is left without a bed, and pressing it leaves none", nb.get("solved") and nb.get("every") == str(nb.get("solved")) and nb.get("spaced") == 0 and nb.get("closer", 0) > 0 and nb.get("after") == {"every": nb.get("solved"), "unplaced": 0, "notice": False} and nb.get("b2b"), nb)

    # ── a bed of the garden pressed is left out: sent as the garden's other beds, and no planting goes in it ──
    bp = js("""const sq = qa('succ-bed-pick'), first = sq[0]; if (!first) return { none: true }; const bed = first.dataset.bed, all = sq.map(b => b.dataset.bed);
      // the page's own input is read where it is made: its answer, as Add would keep it
      first.click(); await new Promise(res => setTimeout(res, 1500));
      const sq2 = qa('succ-bed-pick').find(b => b.dataset.bed === bed), r = SU.current ? SU.current() : null;
      const out = { pressed: sq2 ? sq2.getAttribute('aria-pressed') : null, out: D.out.slice(), rowsBed: qa('succ-row').some(x => x.dataset.bed === bed), solverBed: !r || r.sowings.some(x => x.bed.id === bed), title: sq2 ? sq2.title : '',
        record: r && r.run ? r.run.bedIds : null, want: all.filter(id => id !== bed), rows: qa('succ-row').length };
      sq2.click(); await new Promise(res => setTimeout(res, 1200)); out.back = D.out.length === 0; return out;""") or {}
    check("a bed pressed in Where is left out: the page sends the garden's other beds as bedIds, and no planting goes in it", not bp.get("none") and bp.get("pressed") == "true" and bp.get("out") and not bp.get("rowsBed") and not bp.get("solverBed") and bp.get("record") == bp.get("want") and bp.get("rows", 0) >= 1 and "left out" in bp.get("title", "") and bp.get("back"), bp)
    # ── a bed left out and dates with no bed, together: the notice does not offer the succession's own garden, and a garden it
    #    does offer brings no planting into the bed left out. Read off the page's own answer, as Add would keep it ──
    lo = js("""const sq = qa('succ-bed-pick'); if (!sq.length) return { none: true };
      const keep = { by: D.by, every: D.every, datesFor: D.datesFor, from: D.from, to: D.to, then: D.then.slice(), out: D.out.slice() };
      // a bed of the garden that is free on the last day asked: left out, it would be counted as room were its own garden offered
      const to = year + '-07-20', free = sq.map(b => b.dataset.bed).find(id => S.planRun(eng, { cropId: D.cropId, varietyId: D.varietyId || undefined, by: 'beds', every: 1, datesFor: 'planting', from: to, to, bedIds: [id] }).sowings.length === 1);
      if (!free) return { none: 'no bed of the garden is free on the last day' };
      Object.assign(D, { by: 'beds', every: '2', datesFor: 'planting', from: year + '-05-01', to, then: [], drop: [], out: [free] }); SU.render(); await new Promise(res => setTimeout(res, 1500));
      const r = SU.current(), out = { bed: free, own: D.gardenId, unplaced: r ? r.unplaced.length : -1, notice: !!q('succ-unplaced'), chips: qa('succ-room-garden').map(c => c.dataset.garden), inBed: r ? r.sowings.filter(x => x.bed.id === free).length : -1 };
      const chip = q('succ-room-garden'); if (chip) { chip.click(); await new Promise(res => setTimeout(res, 1500)); const r2 = SU.current(); out.after = { then: D.then.slice(), inBed: r2 ? r2.sowings.filter(x => x.bed.id === free).length : -1, out: D.out.slice() }; }
      Object.assign(D, keep, { drop: [] }); SU.render(); await new Promise(res => setTimeout(res, 1500)); return out;""") or {}
    check("with a bed left out, the notice for the dates with no bed does not offer the succession's own garden, and a garden it offers brings no planting into that bed",
          not lo.get("none") and lo.get("notice") and lo.get("unplaced", 0) >= 1 and lo.get("own") and lo.get("own") not in lo.get("chips", [lo.get("own")]) and lo.get("inBed") == 0
          and (not lo.get("chips") or (lo.get("after") and lo["after"].get("inBed") == 0 and lo["after"].get("out") == [lo.get("bed")] and len(lo["after"].get("then", [])) == 1)), lo)
    ov = js("""if (SU.state.UI.allGardens) { q('succ-then-all').click(); await new Promise(res => setTimeout(res, 1200)); }
      const listed = qa('succ-then-garden').map(c => [c.dataset.garden, +c.dataset.free, c.getAttribute('aria-pressed')]);
      const truth = listed.map(([id]) => [id, S.freeOn(eng, { cropId: D.cropId, kind: D.kind, varietyId: D.varietyId || undefined, datesFor: D.datesFor, from: D.from, gardenIds: [id] })]);
      const others = S.runGardens(eng, eng.crop(D.cropId)).filter(g => g.kind === D.kind && g.garden.id !== D.gardenId), hidden = others.filter(g => !listed.some(([id]) => id === g.garden.id));
      return { listed, truth, hiddenFree: hidden.map(g => S.freeOn(eng, { cropId: D.cropId, kind: D.kind, varietyId: D.varietyId || undefined, datesFor: D.datesFor, from: D.from, gardenIds: [g.garden.id] })), all: !!q('succ-then-all') && hidden.length > 0 };""") or {}
    check("“If it runs out of room” lists the gardens with a whole bed free on the first date, or chosen, each with its count; the rest only under All gardens", ov.get("listed") and all(x[1] == t[1] and (x[1] > 0 or x[2] == "true") for x, t in zip(ov["listed"], ov.get("truth", []))) and all(n == 0 for n in ov.get("hiddenFree", [1])) and (ov.get("all") or not ov.get("hiddenFree")), ov)

    # ── leave one planting out from its bar, see them on the Timeline ──
    before = js("return { rows: qa('succ-bar').length, ns: qa('succ-bar').map(b => +b.dataset.n).sort((a, b) => a - b), n: St.plan.plantings.length, drop: qa('succ-drop').length };") or {}
    target = before.get("ns", [0, 0])[1] if len(before.get("ns", [])) > 1 else -1
    page.locator(f'[data-hook="succ-bar"][data-n="{target}"]').focus(); page.keyboard.press("Enter"); wait(600)
    menu = js("return { items: qa('succ-leave-out').map(b => [b.textContent, +b.dataset.n]), focus: (document.activeElement || { dataset: {} }).dataset.hook };") or {}
    page.keyboard.press("Escape"); wait(600)
    closed = js("return { items: qa('succ-leave-out').length, focus: (document.activeElement || { dataset: {} }).dataset.hook };") or {}
    page.locator(f'[data-hook="succ-bar"][data-n="{target}"]').click(); wait(600); press("succ-leave-out", 1500)
    dropped = js("const r = solve(); return { ns: qa('succ-bar').map(b => +b.dataset.n).sort((a, b) => a - b), n: St.plan.plantings.length, solved: r.sowings.map(x => x.n), said: txt('succ-dropped'), add: txt('succ-add') };") or {}
    check("a planting's bar, pressed or reached by the keyboard, offers “Leave this planting out”, and Escape closes it; there is no Drop column", before.get("drop") == 0 and len(menu.get("items") or []) == 1 and menu["items"][0][1] == target and menu["items"][0][0].startswith("Leave this planting out") and menu.get("focus") == "succ-leave-out" and closed == {"items": 0, "focus": "succ-bar"}, [before, menu, closed])
    check("“Leave this planting out” takes exactly that planting out of the proposal, says so, and adds nothing", dropped.get("ns") == [n for n in before.get("ns", []) if n != target] == dropped.get("solved") and dropped.get("said", "").startswith("1 planting left out") and dropped.get("n") == before.get("n"), dropped)
    press("succ-undrop", 1500)
    check("Put them back brings the planting back", js("return qa('succ-bar').map(b => +b.dataset.n).sort((a, b) => a - b);") == before.get("ns"))
    # every planting left out: the line and its way back stay
    one = js("""const keep = { by: D.by, every: D.every, to: D.to, drop: D.drop.slice() }; Object.assign(D, { by: 'beds', every: '7', to: D.from, drop: [] }); SU.render(); await new Promise(res => setTimeout(res, 1500));
      const bars = qa('succ-bar'); if (bars.length !== 1) { Object.assign(D, keep); SU.render(); await new Promise(res => setTimeout(res, 1200)); return { bars: bars.length }; }
      bars[0].click(); await new Promise(res => setTimeout(res, 500)); q('succ-leave-out').click(); await new Promise(res => setTimeout(res, 1500));
      const out = { bars: 1, left: qa('succ-bar').length, said: txt('succ-dropped'), back: !!q('succ-undrop') };
      if (q('succ-undrop')) { q('succ-undrop').click(); await new Promise(res => setTimeout(res, 1500)); } out.again = qa('succ-bar').length;
      Object.assign(D, keep); SU.render(); await new Promise(res => setTimeout(res, 1500)); return out;""") or {}
    # a planting's menu open, and a real press on another control of the page: the menu closes and that one press does its work (the page was drawn again under the press, and the control lost its click). A press of the mouse, not a click called on the element
    js("const b = qa('succ-bar')[0]; if (b) b.click(); return 1;"); wait(900)
    opened = js("return { menu: !!q('succ-bar-menu'), expanded: (qa('succ-bar')[0] || { getAttribute() {} }).getAttribute('aria-expanded'), then: D.then.slice() };") or {}
    chip = page.locator('[data-hook="succ-then-garden"]').first   # pressed or not: one press turns its garden on or off
    gid = chip.get_attribute("data-garden") if chip.count() else None
    if gid: chip.click(); wait(1500)
    pressed = js("return { menu: !!q('succ-bar-menu'), open: qa('succ-bar').filter(b => b.getAttribute('aria-expanded') === 'true').length, bars: qa('succ-bar').length, then: D.then.slice() };") or {}
    was, now = opened.get("then", []), pressed.get("then", [])
    check("with a planting's menu open, one press on another control of the page closes the menu and does that control's work", opened.get("menu") and opened.get("expanded") == "true" and gid and pressed.get("menu") is False and pressed.get("bars", 0) >= 1 and pressed.get("open") == 0
          and ((gid in was) != (gid in now)) and sorted(set(was) ^ set(now)) == [gid], [opened, gid, pressed])
    js("D.then = arg.slice(); SU.render(); return 1;", was); wait(1200)
    check("with its only planting left out, the draft still says so, of one planting as “it”, and Put it back brings it back", one == {"bars": 1, "left": 0, "said": "1 planting left out. Put it back", "back": True, "again": 1}, one)
    press("succ-see", 2000)
    ghosts = js("return { view: St.view, ghosts: document.querySelectorAll('#tlBody [data-hook=\"tl-space\"][data-bed] [data-ghost]').length, n: St.plan.plantings.length };") or {}
    check("See them on the Timeline shows them there as ghosts, one a planting, and adds nothing", ghosts.get("view") == "timeline" and ghosts.get("ghosts") == before.get("rows") and ghosts.get("n") == before.get("n"), ghosts)
    page.screenshot(path=str(shots / "succ-ghosts.png"))
    go(page, 'succession'); wait(1500)
    check("back on the page, the ghosts are gone from the Timeline and the succession is still being planned", js("return !SU.ghosts() && qa('succ-bar').length;") == before.get("rows"))

    # ── Add: one step, one Undo ──
    want_rows = js("const r = solve(); return r.sowings.map(x => [x.bed.id, x.p.date, x.n, x.p.run.gap]);") or []
    press("succ-add", 2000)
    added = js("""const run = A.runs()[A.runs().length - 1], mine = run ? S.runPlantings(St.plan, run.id) : [];
      return { s: state(), run: run || null, plantings: mine.map(p => [p.bedId, p.date, p.run.n, p.run.gap]), answer: txt('succ-answer'), undoBtn: !!q('succ-undo'), picked: (document.querySelector('[data-hook="succ-run"][aria-pressed="true"]') || { dataset: {} }).dataset.run,
        kept: qa('succ-kept-bar').map(r => r.dataset.planting), solid: qa('succ-kept-bar').every(b => getComputedStyle(b).outlineStyle !== 'dashed' && +getComputedStyle(b).opacity === 1), rows: shownRows(), want: solvedRows({ lanes: (() => { const ls = []; for (const p of mine) { const r = eng.calc(p); let l = ls.find(x => x.bed.id === p.bedId); if (!l) ls.push(l = { bed: eng.bedOf(p.bedId), sowings: [] }); l.sowings.push({ n: p.run.n, sow: r.sow || r.field, plant: r.field, firstPick: r.first, r }); } return ls; })() }),
        links: qa('succ-kept-link').length, keys: Object.keys(run || {}).sort() };""") or {}
    s1 = added.get("s", {})
    check("Add puts the run's plantings in the plan as one step", s1.get("n") == plan0.get("n") + len(want_rows) and s1.get("undo") == 1 and s1.get("runs") == 1, s1)
    check("each carries its run: the run's id, its number and the spacing, on the bed and day it was shown with", sorted(map(tuple, added.get("plantings") or [])) == sorted(map(tuple, want_rows)), [added.get("plantings"), want_rows])
    check("the run is kept as the record #90 names: crop, by, amount, margin, dates for, from, to, spacing, whole beds, gardens", added.get("run") and all(k in added["keys"] for k in ["id", "cropId", "by", "want", "margin", "datesFor", "from", "to", "reach", "every", "wholeBeds", "gardenIds", "then"]) and added["run"]["wholeBeds"] is True and added["run"]["reach"] == "spacing", added.get("keys"))
    check("the answer is said where the action happened, with its Undo", added.get("answer", "").startswith("Added %d plantings" % len(want_rows)) and added.get("undoBtn"), added.get("answer"))
    check("the succession is then in the list at the left, picked, and opens as the same table: one row a bed, a solid bar and a line for each of its plantings", added.get("run") and added.get("picked") == added["run"]["id"] and len(added.get("kept") or []) == len(want_rows) == added.get("links") and added.get("solid") and added.get("rows") == added.get("want"), [added.get("picked"), added.get("kept"), added.get("solid"), added.get("rows"), added.get("want")])
    page.screenshot(path=str(shots / "succ-kept.png"), full_page=True)
    press("succ-undo", 1500)
    undone = js("return { s: state(), key: A.contentKey(), answer: !!q('succ-answer') };") or {}
    check("one Undo takes all of it back: the plantings and the run", undone.get("s", {}).get("n") == plan0.get("n") and undone.get("s", {}).get("runs") == 0 and undone.get("key") == plan0.get("key"), undone)
    js("A.redo(); return 1;"); wait(1200)
    check("and Redo puts it all back as one step", js("return state();").get("runs") == 1 and js("return state();").get("inRuns") == len(want_rows))

    # ── the kept run: its links, Remove run ──
    js("const run = A.runs()[0]; document.querySelector('[data-hook=\"succ-run\"][data-run=\"' + run.id + '\"]').click(); return 1;"); wait(1000)
    first = js("return (qa('succ-kept-link')[0] || { dataset: {} }).dataset.planting;")
    press("succ-kept-link", 1200)
    check("a planting of the succession is a link to it: the Timeline, with the planting picked", js("return { v: St.view, sel: St.sel && St.sel.type === 'planting' && St.sel.id };") == {"v": "timeline", "sel": first})
    go(page, 'succession'); wait(1200)
    js("const run = A.runs()[0]; document.querySelector('[data-hook=\"succ-run\"][data-run=\"' + run.id + '\"]').click(); return 1;"); wait(1000)
    bar = js("return (qa('succ-kept-bar')[1] || qa('succ-kept-bar')[0] || { dataset: {} }).dataset.planting;")
    page.locator(f'[data-hook="succ-kept-bar"][data-planting="{bar}"]').click(); wait(1200)
    check("and so is its bar", bar and js("return { v: St.view, sel: St.sel && St.sel.type === 'planting' && St.sel.id };") == {"v": "timeline", "sel": bar}, bar)
    go(page, 'succession'); wait(1200)
    js("const run = A.runs()[0]; document.querySelector('[data-hook=\"succ-run\"][data-run=\"' + run.id + '\"]').click(); return 1;"); wait(1000)
    u0 = js("return St.undo.length;")
    press("succ-remove", 1500)
    kept = js("return { s: state(), marks: St.plan.plantings.filter(p => p.run).length, answer: txt('succ-answer') };") or {}
    check("Remove run takes the run out as one step and keeps its plantings as plain plantings", kept.get("s", {}).get("runs") == 0 and kept.get("s", {}).get("n") == plan0.get("n") + len(want_rows) and kept.get("marks") == 0 and kept.get("s", {}).get("undo") == u0 + 1 and "stay as plain plantings" in kept.get("answer", ""), kept)
    press("succ-undo", 1500)
    check("its Undo puts the run back on its plantings", js("return state();").get("runs") == 1 and js("return state();").get("inRuns") == len(want_rows))
    js("const run = A.runs()[0]; document.querySelector('[data-hook=\"succ-run\"][data-run=\"' + run.id + '\"]').click(); return 1;"); wait(1000)
    # a planting of the run sent to To place is said on the run, and counted by the tick that takes them out
    wt = js("""const run = A.runs()[0], p = S.runPlantings(St.plan, run.id)[0]; A.sendToWait(p.id); await new Promise(r => setTimeout(r, 600));
      document.querySelector('[data-hook="succ-run"][data-run="' + run.id + '"]').click(); await new Promise(r => setTimeout(r, 900));
      const out = { said: txt('succ-kept-waiting'), tick: (q('succ-remove-all') && q('succ-remove-all').closest('label') || {}).textContent || '', n: S.runPlantings(St.plan, run.id).length };
      const link = qa('succ-waiting-link').find(b => b.dataset.waiting === p.id);
      if (link) { link.click(); await new Promise(r => setTimeout(r, 600)); }
      out.opened = !!link && St.view === 'timeline' && St.sel?.id === p.id && St.sel?.type === 'waiting'; A.setView('succession');
      A.undo(); await new Promise(r => setTimeout(r, 600)); document.querySelector('[data-hook="succ-run"][data-run="' + run.id + '"]').click(); await new Promise(r => setTimeout(r, 900)); return out;""") or {}
    check("a planting of the run sent to To place is said on the run, and the tick to take its plantings out counts it", wt.get("opened") and "1 planting of it waits under To place" in wt.get("said", "") and ("Take its %d plantings out too" % (wt.get("n", 0) + 1)) in wt.get("tick", ""), wt)
    # EVERY planting of the run under To place: the run is still listed and counted, opens, says them, and Remove run with the tick
    # takes them all; one Undo puts them back
    every = js("""const run = A.runs()[0], ids = S.runPlantings(St.plan, run.id).map(p => p.id), u0 = St.undo.length; for (const id of ids) A.sendToWait(id);
      await new Promise(r => setTimeout(r, 600)); A.setView('succession'); document.querySelector('[data-hook="succ-run"][data-run="' + run.id + '"]').click(); await new Promise(r => setTimeout(r, 900));
      const row = document.querySelector('[data-hook="succ-run"][data-run="' + run.id + '"]'), out = { n: ids.length, placed: S.runPlantings(St.plan, run.id).length, word: row ? row.textContent : '', figs: txt('succ-figs'), said: txt('succ-kept-waiting'), tick: (q('succ-remove-all') && q('succ-remove-all').closest('label') || {}).textContent || '' };
      q('succ-remove-all').click(); q('succ-remove').click(); await new Promise(r => setTimeout(r, 900));
      out.removed = { runs: A.runs().length, waiting: A.waiting().filter(w => ids.includes(w.id)).length, steps: St.undo.length - u0 };
      A.undo(); await new Promise(r => setTimeout(r, 600)); out.back = { runs: A.runs().length, waiting: A.waiting().filter(w => ids.includes(w.id) && w.run && w.run.id === run.id).length };
      while (St.undo.length > u0) A.undo(); await new Promise(r => setTimeout(r, 600)); out.placedAgain = S.runPlantings(St.plan, run.id).length;
      document.querySelector('[data-hook="succ-run"][data-run="' + run.id + '"]').click(); await new Promise(r => setTimeout(r, 900)); return out;""") or {}
    n_all = every.get("n", 0)
    check("every planting of a run under To place: the run is still listed with its sowings counted, the page counts them in runs, says they wait, and the tick counts them", n_all >= 2 and every.get("placed") == 0 and ("%d plantings" % n_all) in every.get("word", "") and ("%d plantings in them" % n_all) in every.get("figs", "") and ("%d plantings of it wait under To place" % n_all) in every.get("said", "") and ("Take its %d plantings out too" % n_all) in every.get("tick", ""), every)
    check("and Remove run with the tick takes the run and all of them as one step; one Undo puts them back, and the rest of the undoing places them again", every.get("removed") == {"runs": 0, "waiting": 0, "steps": n_all + 1} and every.get("back") == {"runs": 1, "waiting": n_all} and every.get("placedAgain") == n_all, every)
    # the page's own steps on a planting of a run: placed again from To place it is still in the run; a copy of it, and the plantings
    # of another variety put beside it, are in no run (the run's plantings are counted by their mark, so these must not carry it)
    ops = js("""const run = A.runs()[0], list = S.runPlantings(St.plan, run.id), u0 = St.undo.length, out = {};
      const p1 = list[1]; A.sendToWait(p1.id); await new Promise(r => setTimeout(r, 400)); const w = A.waiting().find(x => x.id === p1.id);
      const back = w ? await A.placeWaiting(w.id, w.wait.from) : null; out.placed = back ? !!(back.run && back.run.id === run.id && back.run.n === p1.run.n) : null;
      const p0 = S.runPlantings(St.plan, run.id)[0], n0 = St.plan.plantings.length;
      for (let k = 60; k < 200 && St.plan.plantings.length === n0; k += 7) for (const b of St.plan.beds.filter(b => eng.isSoilBed(b))) { const d = E.addDays(E.s2d(p0.date), k); if (A.preview({ plantingId: p0.id, copy: true }, { bedId: b.id, date: d }).state === 'ok') { A.place({ plantingId: p0.id, copy: true }, b.id, d); break; } }
      const copy = St.plan.plantings.length > n0 ? St.plan.plantings[St.plan.plantings.length - 1] : null; out.copy = copy ? !('run' in copy) && copy.id !== p0.id : null;
      const v2 = eng.varietiesOf(p0.cropId).find(v => v.id !== p0.varietyId), before = new Set(St.plan.plantings.map(p => p.id)), res = v2 ? A.addVarieties(p0.id, [v2.id]) : null;
      const fresh = St.plan.plantings.filter(p => !before.has(p.id)); out.varieties = fresh.length ? fresh.every(p => !('run' in p)) && !!(St.engine.planting(p0.id) || {}).run : (res && res.no) || null;
      out.counted = S.runPlantings(St.plan, run.id).length === list.length;
      while (St.undo.length > u0) A.undo(); await new Promise(r => setTimeout(r, 600)); out.end = S.runPlantings(St.plan, run.id).length === list.length && St.plan.plantings.length === n0;
      document.querySelector('[data-hook="succ-run"][data-run="' + run.id + '"]').click(); await new Promise(r => setTimeout(r, 900)); return out;""") or {}
    check("a planting of a run placed again from To place is still in the run; a copy of one, and another variety put beside one, are in no run; the run counts the same", ops.get("placed") is True and ops.get("copy") is True and ops.get("varieties") is True and ops.get("counted") and ops.get("end"), ops)
    page.locator('[data-hook="succ-remove-all"]').check(); wait(200)
    remove_says = page.locator('[data-hook="succ-remove-effect"]').inner_text()
    press("succ-remove", 1500)
    gone = js("return state();") or {}
    check("asked to, Remove run takes its plantings out too, as one step", "succession and its plantings go" in remove_says and gone.get("runs") == 0 and gone.get("n") == plan0.get("n") and gone.get("undo") == u0 + 1, [remove_says, gone])
    js("A.undo(); return 1;"); wait(900); js("A.undo(); return 1;"); wait(900); js("A.undo(); return 1;"); wait(1200)
    check("undoing every step leaves the plan as it was", js("return A.contentKey();") == plan0.get("key"), js("return state();"))

    # ── by beds, and the frost ──
    js("void LRFSuccessions.page({ cropId: arg.crop }); return 1;", sub); wait(1500)
    page.select_option('[data-hook="succ-garden"]', sub["garden"]); wait(900)
    page.locator('[data-hook="succ-plan-by"] [data-value="beds"]').click(); wait(900)
    page.locator('[data-hook="succ-dates-are-for"] [data-value="planting"]').click(); wait(900)
    setv(page, '[data-hook="succ-from"]', "%s-06-01" % js("return year;")); setv(page, '[data-hook="succ-to"]', "%s-07-27" % js("return year;")); setv(page, '[data-hook="succ-every"]', 14); wait(900)
    beds = js("""const r = solve(), weeks = qa('succ-week').map(w => ({ run: +w.dataset.run, have: +w.dataset.have, total: +w.dataset.total, shown: w.querySelector('b').textContent }));
      return { err: r.error || null, rows: shownRows(), want: solvedRows(r), onDay: r.sowings.every(x => E.dayDiff(x.plant, E.s2d(year + '-06-01')) === (x.n - 1) * 14), each: txt('succ-each'), everyIn01: !!(q('succ-every') && q('succ-every').closest('[data-hook="succ-card"]').getAttribute('aria-label') === 'What and how much'), spacing: !!q('succ-spacing'),
        weeks, truth: r.weeks.map(w => ({ run: w.run, have: w.have })), hold: txt('succ-hold'), h: r.hold, key: txt('succ-weeks-key'), haveLine: !!q('succ-have'), avg: txt('succ-average'), run: r.average.run };""") or {}
    check("by days apart, one whole bed every so many days typed in card 01, under Plan by: one row a bed, each planted on its number's day", not beds.get("err") and beds.get("rows") == beds.get("want") and sum(len(r["n"]) for r in beds.get("rows", [])) >= 2 and beds.get("onDay") and beds.get("each") == "Each planting is one whole bed." and beds.get("everyIn01") and not beds.get("spacing") and beds.get("hold", "").startswith("A planting holds its bed %s days" % (beds.get("h") or {}).get("days")), beds)
    check("by days apart each week's bar is this succession on top of what the plan already gives, its figure the total, with a key and no sentence under it", beds.get("weeks") and len(beds["weeks"]) == len(beds.get("truth", [])) and all(abs(w["run"] - t["run"]) < 1e-9 and abs(w["have"] - t["have"]) < 1e-9 and abs(w["total"] - (t["have"] + t["run"])) < 1e-9 and w["shown"] == js("return LRFUI.num(arg, 0);", t["have"] + t["run"]) for w, t in zip(beds["weeks"], beds["truth"])) and "this succession" in beds.get("key", "") and "already in the plan" in beds.get("key", "") and not beds.get("haveLine") and beds.get("avg") == "This succession adds about %s a week." % js("return LRFUI.num(arg, 0);", beds.get("run", 0)), [beds.get("weeks", [])[:3], beds.get("truth", [])[:3], beds.get("key"), beds.get("avg")])
    frost = js("""for (const c of S.candidates(eng, true).filter(c => SU.plans(eng, c) && c.frostTender)) for (const g of S.gardensFor(eng, c).filter(g => g.kind === 'bed' && g.garden.type === 'field')) {
        const r = S.planRun(eng, { cropId: c.id, by: 'beds', every: 10, datesFor: 'planting', from: year + '-08-15', to: year + '-09-30', gardenIds: [g.garden.id], then: S.gardensFor(eng, c).filter(x => x.kind === 'bed' && x.garden.id !== g.garden.id).map(x => x.garden.id) });
        if (!r.error && r.sowings.some(x => x.frost)) return { crop: c.id, garden: g.garden.id, then: r.run.then, frost: r.sowings.filter(x => x.frost).map(x => x.n), sentences: new Set(r.sowings.filter(x => x.frost).map(x => LRFUI.plainDays(x.frost))).size }; } return null;""")
    check("the plan has a frost-tender crop a run into the fall places where the frost touches it", bool(frost), frost)
    if frost:
        js("void LRFSuccessions.page({ cropId: arg.crop }); D.gardenId = arg.garden; D.then = arg.then; D.by = 'beds'; D.datesFor = 'planting'; D.every = 10; D.from = year + '-08-15'; D.to = year + '-09-30'; SU.render(); return 1;", frost); wait(2000)
        fr = js("return { marked: qa('succ-bar').filter(r => r.dataset.frost === 'true').map(r => +r.dataset.n).sort((a, b) => a - b), said: qa('succ-frost-said').length, count: txt('succ-frost-count') };") or {}
        frost["frost"] = sorted(frost["frost"])
        check("a frost date stops no planting of a succession: each it touches is placed, marked “frost” on its line, and each sentence of the frost said once", fr.get("marked") == frost["frost"] and fr.get("said") == frost["sentences"] and "frost date" in fr.get("count", ""), [fr, frost])

    # ── a yield nobody has checked ──
    open_crop = js("const c = S.candidates(eng, false).find(c => SU.plans(eng, c) && (eng.harvestFor(c.id).open || {}).yield); return c ? c.id : null;")
    if open_crop:
        js("void LRFSuccessions.page({ cropId: arg, by: 'amount' }); return 1;", open_crop); wait(1800)
        if js("return D.by;") != "amount": page.locator('[data-hook="succ-plan-by"] [data-value="amount"]').click(); wait(1500)
        un = js("const el = q('succ-error'); return { said: el ? el.textContent : '', unchecked: el ? el.dataset.unchecked : null, add: !!q('succ-add') };") or {}
        check("a crop on a yield nobody has checked is refused to an amount, in words, with nothing to add", "nobody has checked" in un.get("said", "") and un.get("unchecked") == "1" and not un.get("add"), un)
    else: check("a crop on a yield nobody has checked is refused to an amount, in words, with nothing to add", False, "no such crop in this plan")

    # ── a variety sold in a unit of its own: the amount starts from, and the crop's line is said in, that unit ──
    vu = js("""const c = eng.crop(arg.crop), v = eng.varietiesOf(c.id)[0]; if (!v) return { none: true };
      const base = eng.unitOf(c), other = base === 'pint' ? 'quart' : 'pint', u0 = St.undo.length; await A.setSellV(v.id, { unit: other }, 'A unit of its own'); await new Promise(r => setTimeout(r, 400));
      LRFSuccessions.page({ cropId: c.id, varietyId: v.id, by: 'amount' }); await new Promise(r => setTimeout(r, 1800));
      const m = LRFHarvestView.model('commercial'), rowsOf = u => m.rows.filter(r => r.cropId === c.id && r.unit === u && !r.thing && r.total > 0);
      const avg = rows => { const s = LRFForecast.season(m, rows); return s ? rows.reduce((n, r) => n + LRFForecast.sum(r.days, s.i0, s.i1), 0) / Math.max(1, LRFForecast.periods(m, 'week', s.i0, s.i1).length) : null; };
      const round = n => (!(n > 0) ? 1 : n >= 20 ? Math.round(n / 5) * 5 : n >= 2 ? Math.round(n) : Math.max(0.1, Math.round(n * 10) / 10));
      const baseAvg = rowsOf(base).length ? round(avg(rowsOf(base))) : null, opt = (document.querySelector('[data-hook="succ-unit"]') || document.querySelector('[data-hook="succ-thing"] option') || {}), said = opt.value !== undefined && opt.tagName === 'INPUT' ? opt.value : opt.textContent || '';
      const out = { variety: D.varietyId === v.id, want: +D.want, baseAvg, said, other, word: LRFForecast.unitWord(2, other, LRFForecast.groupOf(c, other)) || other };
      // a kept run of that variety, to an amount, is listed in the variety's unit
      const others = S.gardensFor(eng, c).filter(g => g.kind === 'bed').map(g => g.garden.id), r = S.planRun(A.state.engine, { cropId: c.id, varietyId: v.id, by: 'amount', want: 20, datesFor: 'picking', from: year + '-08-02', to: year + '-09-30', gardenIds: others.slice(0, 1), then: others.slice(1) });
      if (!r.error && r.sowings.length && A.addRun(r)) { SU.render(); await new Promise(res => setTimeout(res, 900)); const row = document.querySelector('[data-hook="succ-run"][data-run="' + r.run.id + '"]'); out.kept = row ? row.textContent : ''; }
      while (St.undo.length > u0) A.undo(); return out;""", sub) or {}
    check("a variety sold in a unit of its own: the amount wanted does not start from the crop's own unit, “Sold by” says the variety's unit, and a kept run of it is listed in that unit", not vu.get("none") and vu.get("variety") and vu.get("baseAvg") is not None and vu.get("want") != vu.get("baseAvg") and vu.get("word", "?") in vu.get("said", "") and (vu.get("word", "?") + " a week") in vu.get("kept", ""), vu)

    # ── Back to back (#148): a set of beds, each planted again the day it clears ──
    # the subject: a crop the plan grows and a field garden with nothing planted in it, where every bed is planted twice or more
    bb = js("""for (const c of S.candidates(eng, true).filter(c => SU.plans(eng, c))) for (const g of S.gardensFor(eng, c)) {
        if (g.kind !== 'bed' || g.garden.type !== 'field' || g.spaces < 3 || g.planted || St.plan.beds.some(b => b.gardenId === g.garden.id && eng.plantingsIn(b.id).length)) continue;
        const r = S.planRun(eng, { cropId: c.id, by: 'beds', reach: 'refill', beds: g.spaces, datesFor: 'planting', from: year + '-04-20', to: year + '-09-10', gardenIds: [g.garden.id], then: [] });
        if (!r.error && r.started.beds === g.spaces && r.lanes.every(l => l.sowings.length >= 2)) return { crop: c.id, name: c.name, garden: g.garden.id, beds: g.spaces }; } return null;""")
    check("back to back: the plan has a crop and an empty field garden where every bed is planted twice or more", bool(bb), bb)
    if bb:
        js("void LRFSuccessions.page({ cropId: arg.crop }); return 1;", bb); wait(1500)
        page.select_option('[data-hook="succ-garden"]', bb["garden"]); wait(900)
        # asked first, by name: with the choice missing, the press below would wait for it and stop the whole check with no line failed
        offered = js("return qa('succ-choice').filter(b => b.closest('[data-hook=\"succ-plan-by\"]')).map(b => b.dataset.value);") or []
        check("back to back: Plan by offers it, as its third choice, for a crop grown in beds", offered[2:] == ["refill"] and len(offered) == 3, offered)
        if "refill" not in offered: bb = None
    if bb:
        # the runs at the left, the heading and the field say the same number of beds on every drawing (the rail was drawn a step behind)
        agree = "const num = t => (t.match(/(\\d+) beds?, back to back/) || [])[1] || null; return [num((document.querySelector('[data-hook=\"succ-run\"][data-run=\"draft\"]') || {}).textContent || ''), num(txt('succ-title')), (q('succ-refill-beds') || {}).value || null];"
        page.locator('[data-hook="succ-plan-by"] [data-value="refill"]').click(); wait(1200)
        said = [js(agree)]
        page.locator('[data-hook="succ-dates-are-for"] [data-value="%s"]' % ("picking" if js("return D.datesFor;") == "planting" else "planting")).click(); wait(900)
        said.append(js(agree))
        page.locator('[data-hook="succ-dates-are-for"] [data-value="planting"]').click(); wait(900)
        said.append(js(agree))
        check("back to back: the draft at the left, the heading and the beds field say the same number of beds as soon as it is chosen, and after a field changes", all(x and x[0] and x[0] == x[1] == x[2] for x in said), said)
        fit = js("return qa('succ-choice').filter(b => b.closest('[data-hook=\"succ-plan-by\"]')).map(b => { const r = document.createRange(); r.selectNodeContents(b); return [b.textContent, r.getClientRects().length, b.scrollWidth <= b.clientWidth + 1]; });") or []
        check("Plan by's three choices each stand on one line, inside the control", len(fit) == 3 and all(x[1] == 1 and x[2] for x in fit), fit)
        setv(page, '[data-hook="succ-from"]', "%s-04-20" % js("return year;")); setv(page, '[data-hook="succ-to"]', "%s-09-10" % js("return year;")); wait(900)
        page.screenshot(path=str(shots / "succ-back-to-back.png"), full_page=True)
        B2 = "const askB = () => ({ cropId: D.cropId, by: 'beds', reach: 'refill', beds: +D.beds, ...(D.even ? {} : { every: +D.gap }), datesFor: D.datesFor, from: D.from, to: D.to, gardenIds: [D.gardenId], bedIds: [], then: D.then.slice() }), rb = S.planRun(eng, askB());"
        f = js(B2 + """const opts = qa('succ-choice').filter(b => b.closest('[data-hook="succ-plan-by"]')), first = q('succ-refill-first');
          return { err: rb.error || null, choices: opts.map(b => [b.dataset.value, b.textContent, b.getAttribute('aria-pressed')]), beds: (q('succ-refill-beds') || {}).value, free: S.freeOn(eng, { cropId: D.cropId, datesFor: D.datesFor, from: D.from, gardenIds: [D.gardenId] }),
            first: first ? first.selectedOptions[0].textContent : '', every: rb.every, even: rb.even, says: txt('succ-refill-says'), hold: txt('succ-hold'), h: rb.hold, n: rb.sowings.length, title: txt('succ-title'), totals: txt('succ-totals'), everyBox: !!q('succ-every'),
            runWord: (document.querySelector('[data-hook="succ-run"][data-run="draft"]') || {}).textContent || '' };""") or {}
        h0 = f.get("h") or {}
        check("back to back is the third way to plan: Days apart, Weekly amount, Back to back", [c[:2] for c in f.get("choices", [])] == [["beds", "Days apart"], ["amount", "Weekly amount"], ["refill", "Back to back"]] and f["choices"][2][2] == "true", f.get("choices"))
        check("its fields: the beds free on the first date, first plantings spread evenly as the solver works them out, and no Every under When", not f.get("err") and f.get("beds") == str(bb["beds"]) == str(f.get("free")) and f.get("even") and f.get("first") == "Spread evenly: %s days apart" % f.get("every") and not f.get("everyBox"), f)
        check("it says what it comes to, in the solver's figures: the beds, the days apart, and how long a planting holds its bed", f.get("says") == "%d beds, first planted %s days apart, then each planted again the day it clears." % (bb["beds"], f.get("every")) and f.get("hold") == "A planting holds its bed %s days: %s growing, %s picking, %s turnover." % (h0.get("days"), h0.get("grow"), h0.get("pick"), h0.get("turn")), [f.get("says"), f.get("hold")])
        check("the heading, the draft at the left and the figures say back to back, in plantings", f.get("title") == "%s: %d beds, back to back" % (bb["name"], bb["beds"]) and "%d beds, back to back" % bb["beds"] in f.get("runWord", "") and ("%d plantings" % f.get("n", -1)) in f.get("totals", ""), [f.get("title"), f.get("runWord"), f.get("totals")])
        rows = js(B2 + """const day2 = d => day(d);
          return { want: solvedRows(rb),
            shown: qa('succ-row').map(r => { const lines = hk => [...r.querySelector('[data-hook="' + hk + '"]').children].map(x => x.firstChild ? x.firstChild.textContent : x.textContent), bars = [...r.querySelectorAll('[data-hook="succ-bar"]')];
              return { bed: r.dataset.bed, n: bars.map(b => +b.dataset.n).sort((a, b) => a - b), sow: lines('succ-sow'), plant: lines('succ-plant'), first: lines('succ-first'), dashed: bars.every(b => getComputedStyle(b).outlineStyle === 'dashed' && +getComputedStyle(b).opacity === 1), drag: bars.every(b => b.draggable !== true), pressable: bars.some(b => b.getAttribute('role') === 'button' || b.tabIndex >= 0) }; }) };""") or {}
        if rows.get("shown"): page.locator('[data-hook="succ-bar"]').first.click(); wait(600)
        offers = js("return qa('succ-leave-out').length;")
        shown = rows.get("shown") or []
        check("one row a bed, with as many bars as that bed's plantings, and Sow, Plant and First pick one line a planting, as the solver gives them", len(shown) == bb["beds"] and [{k: x[k] for k in ("bed", "n", "sow", "plant", "first")} for x in shown] == rows.get("want"), rows)
        check("the succession's own bars are at full strength with the dashed edge of what is not added yet; pressed, a bar offers nothing", shown and all(x["dashed"] and x["drag"] and not x["pressable"] for x in shown) and offers == 0, [shown, offers])
        # another crop in the second bed between two of its plantings: drawn there muted, and the bed waits for it and says so
        other = js(B2 + """const l = rb.lanes[1], at = E.addDays(l.sowings[0].through, 4);
          for (const c of S.candidates(eng, true)) { if (c.id === D.cropId) continue; const p = { id: 'b2b-other', bedId: l.bed.id, cropId: c.id, date: E.d2s(at) }, f = eng.fit(p);
            if (f.ok && f.through !== Infinity && E.addDays(f.through, 1) < E.s2d(D.to)) { const u0 = St.undo.length; A.addPlantings([p], 'A crop between'); await new Promise(r => setTimeout(r, 1500));
              const rb2 = S.planRun(St.engine, askB()), row = qa('succ-row').find(r => r.dataset.bed === l.bed.id), muted = row ? [...row.querySelectorAll('[data-hook="succ-other"]')] : [];
              const out = { name: c.name.toLowerCase(), muted: muted.map(m => [m.dataset.planting, +getComputedStyle(m).opacity]), note: row ? (row.querySelector('[data-hook="succ-bed-note"]') || {}).textContent || '' : '',
                waited: (rb2.lanes.find(x => x.bed.id === l.bed.id).sowings.find(x => x.waited) || {}).waited || null, bars: row ? row.querySelectorAll('[data-hook="succ-bar"]').length : -1, plantings: rb2.lanes.find(x => x.bed.id === l.bed.id).sowings.length };
              while (St.undo.length > u0) A.undo(); await new Promise(r => setTimeout(r, 1200)); return out; } } return null;""") or {}
        w0 = other.get("waited") or {}
        check("the plan's other plantings in a bed are drawn in its row, muted; a bed that waits for one says how long and for what", other.get("muted") and other["muted"][0][0] == "b2b-other" and abs(other["muted"][0][1] - 0.5) < 0.01 and w0.get("what") == other.get("name") and other.get("note") == "Waited %d days: %s" % (w0.get("days", -1), other.get("name")) and other.get("bars") == other.get("plantings"), other)
        # a bed whose chain the season ends says why in the page's own days, never in ISO dates. Dates for planting, to a day after the open
        # ground's season: with dates for picking such a bed ends for the last day asked, which is said of every bed alike
        season = js(B2 + """const a = { ...askB(), datesFor: 'planting', from: year + '-06-01', to: year + '-10-31' }, r = S.planRun(eng, a), l = r.error ? null : r.lanes.find(x => x.stop && !x.stop.end && /\\d{4}-\\d{2}-\\d{2}/.test(x.stop.why));
          if (!l) return { none: r.error || r.lanes.map(x => x.stop && x.stop.why) };
          const keep = { datesFor: D.datesFor, from: D.from, to: D.to }; Object.assign(D, { datesFor: 'planting', from: a.from, to: a.to }); SU.render(); await new Promise(res => setTimeout(res, 1500));
          const row = qa('succ-row').find(x => x.dataset.bed === l.bed.id), note = row ? (row.querySelector('[data-hook="succ-bed-note"]') || {}).textContent || '' : '';
          Object.assign(D, keep); SU.render(); await new Promise(res => setTimeout(res, 1500)); return { why: l.stop.why, note, plain: LRFUI.plainDays(l.stop.why) };""") or {}
        check("back to back: a bed the season stops says why in the page's days, not in ISO dates", not season.get("none") and season.get("note") == season.get("plain") and not re.search(r"\d{4}-\d{2}-\d{2}", season.get("note", "0000-00-00")), season)
        # the frost, picking past the last day asked, and fewer beds than asked, each said on the page in the page's days
        said3 = js("""const keep = { cropId: D.cropId, datesFor: D.datesFor, from: D.from, to: D.to, beds: D.beds, bedsHand: D.bedsHand }, out = {}, pause = () => new Promise(res => setTimeout(res, 1500));
          const show = async change => { Object.assign(D, change); SU.render(); await pause(); return S.planRun(St.engine, { cropId: D.cropId, by: 'beds', reach: 'refill', beds: +D.beds, datesFor: D.datesFor, from: D.from, to: D.to, gardenIds: [D.gardenId], bedIds: [], then: D.then.slice() }); };
          const md = t => { const m = /([A-Z][a-z]{2}) (\\d{1,2})/.exec(t); return m ? LRFUI.MONTHS.indexOf(m[1]) * 100 + +m[2] : null; };
          // a frost-tender crop late in the season: a planting with no harvest and plantings the frost touches
          const c = S.candidates(eng, true).filter(c => c.frostTender && SU.plans(eng, c)).find(c => { const r = S.planRun(eng, { cropId: c.id, by: 'beds', reach: 'refill', beds: 2, datesFor: 'planting', from: year + '-08-15', to: year + '-10-01', gardenIds: [D.gardenId], then: [] }); return !r.error && r.sowings.some(x => !(x.r.harvestDays > 0)) && r.sowings.some(x => x.frost); });
          if (c) {
            const r = await show({ cropId: c.id, beds: '2', bedsHand: true, datesFor: 'planting', from: year + '-08-15', to: year + '-10-01' });
            const titles = qa('succ-bar').map(b => b.title), spans = titles.map(t => /harvest ([A-Z][a-z]{2} \\d+) to ([A-Z][a-z]{2} \\d+)/.exec(t)).filter(Boolean);
            const firsts = qa('succ-first').flatMap(col => [...col.children].map(x => x.firstChild ? x.firstChild.textContent : ''));
            const order = r.lanes.flatMap(l => l.sowings);
            out.frost = { titles, reversed: spans.filter(m => md(m[2]) < md(m[1])).length, none: titles.filter(t => /no harvest/.test(t)).length, want: order.filter(x => !(x.r.harvestDays > 0)).length,
              firsts, firstsOk: firsts.length === order.length && order.every((x, i) => x.r.harvestDays > 0 ? firsts[i] === day(x.firstPick) : firsts[i] === 'No harvest'),
              marks: qa('succ-frost').length, frosts: order.filter(x => x.frost).length, said: qa('succ-frost-said').map(x => x.textContent), sentences: [...new Set(order.filter(x => x.frost).map(x => LRFUI.plainDays(x.frost)))] };
          }
          Object.assign(D, { cropId: keep.cropId });
          // picking past the last day asked: one bed, a stretch of three picking days
          const o = await show({ beds: '1', bedsHand: true, datesFor: 'picking', from: year + '-06-01', to: year + '-06-03' });
          out.over = { said: txt('succ-overshoot'), want: o.overshoot ? 'Picked to ' + day(o.overshoot.lastPick) + ', ' + o.overshoot.days + ' days past the last day asked.' : null };
          // more beds than the garden has
          const u = (await show({ beds: String(St.plan.beds.filter(b => b.gardenId === D.gardenId).length + 2), datesFor: 'planting', from: keep.from, to: keep.to })).unplaced[0];
          out.short = { said: txt('succ-refill-short'), want: u ? 'Only ' + u.started + ' of ' + u.asked + ' beds had room by ' + day(u.to) + '.' + (u.room.length ? ' Room on ' + day(u.on) + ' in ' + u.room.map(g => g.garden.name + ' (' + g.beds + ' bed' + (g.beds === 1 ? '' : 's') + ')').join(', ') + '.' : '') : null, room: u ? u.room.length : 0 };
          // fewer beds for want of dates: a frost-tender crop picked in the fall at three beds, where every date of the window took a bed
          const fc = S.candidates(eng, true).filter(c => c.frostTender && SU.plans(eng, c)).find(c => { const r = S.planRun(eng, { cropId: c.id, by: 'beds', reach: 'refill', beds: 3, datesFor: 'picking', from: year + '-09-01', to: year + '-10-01', gardenIds: [D.gardenId], then: [] }); return !r.error && r.started.beds < 3 && r.started.passed === 0; });
          if (fc) {
            const d = (await show({ cropId: fc.id, beds: '3', bedsHand: true, datesFor: 'picking', from: year + '-09-01', to: year + '-10-01' })).unplaced[0], ord = ['first', 'second', 'third'][d.started];
            out.dates = { said: txt('succ-refill-short'), want: d.started + ' of 3 beds start by ' + day(d.to) + ': at ' + d.every + " days apart the target for the " + ord + " bed's first pick is " + day(d.next) + '.',
              gardens: St.plan.gardens.filter(g => txt('succ-refill-short').includes(g.name)).map(g => g.name) };
            Object.assign(D, { cropId: keep.cropId });
          }
          await show(keep); return out;""") or {}
        fz = said3.get("frost") or {}
        check("back to back: a planting with no harvest shows none, no harvest reads backwards, and what the frost touches is marked on its line and said once", fz and fz.get("want", 0) >= 1 and fz.get("none") == fz.get("want") and fz.get("reversed") == 0 and fz.get("firstsOk") and fz.get("marks") == fz.get("frosts") >= 1 and sorted(x.strip() for x in fz.get("said", [])) == sorted(fz.get("sentences", [])), fz)
        check("back to back: picking past the last day asked is said, in days", said3.get("over", {}).get("want") and said3["over"]["said"] == said3["over"]["want"], said3.get("over"))
        check("back to back: fewer beds than asked is one line with the last date and the day the room is for", said3.get("short", {}).get("want") and said3["short"]["room"] > 0 and said3["short"]["said"] == said3["short"]["want"] and "—" not in said3["short"]["said"], said3.get("short"))
        check("back to back: fewer beds for want of dates gives the next first-pick target and offers no garden", said3.get("dates", {}).get("want") and said3["dates"]["said"].startswith(said3["dates"]["want"]) and not said3["dates"]["gardens"], said3.get("dates"))
        advice = js("""const keep = { ...D }, cases = {};
          // Extend the draft through the actual next target and read that planting's own harvest.
          // Find both outcomes on Example Farm instead of trusting the new advice field as the oracle.
          for (const crop of S.candidates(eng, true).filter(c => c.frostTender && SU.plans(eng, c))) {
            for (const g of S.gardensFor(eng, crop).filter(g => g.kind === 'bed' && g.garden.type === 'field' && g.spaces >= 3 && !g.planted)) {
              for (const end of ['09-15', '10-01', '10-15']) {
                const input = { cropId: crop.id, by: 'beds', reach: 'refill', beds: 3, datesFor: 'picking', from: year + '-09-01', to: year + '-' + end, gardenIds: [g.garden.id] };
                const draft = S.planRun(eng, input);
                if (!draft.started?.ranOut) continue;
                const next = draft.started.next, extended = S.planRun(eng, { ...input, to: E.d2s(next) });
                const sowing = extended.sowings?.find(x => x.cycle === 1 && +x.target === +next);
                const outcome = !sowing ? '' : sowing.r.harvestDays > 0 ? 'harvest' : sowing.r.frostCut ? 'frost' : '';
                if (!outcome || cases[outcome]) continue;
                SU.page({ cropId: crop.id, gardenId: g.garden.id });
                Object.assign(D, { by: 'refill', beds: '3', bedsHand: true, datesFor: input.datesFor, from: input.from, to: input.to, even: true });
                SU.render();
                cases[outcome] = { text: txt('succ-refill-short'), next: day(next), days: sowing.r.harvestDays };
              }
              if (cases.harvest && cases.frost) break;
            }
            if (cases.harvest && cases.frost) break;
          }
          Object.assign(D, keep); SU.render(); return cases;""") or {}
        harvest, frost = advice.get("harvest", {}), advice.get("frost", {})
        check("back to back: a later last day is offered only where the next target has a harvest",
              bool(harvest and frost) and harvest["next"] in harvest["text"] and "a later last day" in harvest["text"]
              and frost["next"] in frost["text"] and "a later last day" not in frost["text"]
              and "Frost ends the season" in frost["text"], advice)
        # the Timeline's ghost of a planting the frost leaves nothing to pick says "no harvest", never a harvest that ends before it starts
        tl = js("""const keep = { cropId: D.cropId, datesFor: D.datesFor, from: D.from, to: D.to, beds: D.beds, bedsHand: D.bedsHand }, pause = () => new Promise(res => setTimeout(res, 1500));
          const ask1 = c => ({ cropId: c.id, by: 'beds', reach: 'refill', beds: 2, datesFor: 'planting', from: year + '-08-15', to: year + '-10-01', gardenIds: [D.gardenId], then: [] });
          const c = S.candidates(eng, true).filter(c => c.frostTender && SU.plans(eng, c)).find(c => { const r = S.planRun(eng, ask1(c)); return !r.error && r.sowings.some(x => !(x.r.harvestDays > 0)); });
          if (!c) return null;
          Object.assign(D, { cropId: c.id, beds: '2', bedsHand: true, datesFor: 'planting', from: year + '-08-15', to: year + '-10-01' }); SU.render(); await pause();
          const want = S.planRun(eng, ask1(c)).sowings.filter(x => !(x.r.harvestDays > 0)).length; q('succ-see').click(); await pause(); await pause();
          const md = t => { const m = /([A-Z][a-z]{2}) (\\d{1,2})/.exec(t); return m ? LRFUI.MONTHS.indexOf(m[1]) * 100 + +m[2] : null; };
          const titles = [...document.querySelectorAll('#tlBody [data-ghost]')].map(b => b.title), spans = titles.map(t => /harvest ([A-Z][a-z]{2} \\d+)\\D+([A-Z][a-z]{2} \\d+)/.exec(t)).filter(Boolean);
          const out = { want, none: titles.filter(t => /no harvest/.test(t)).length, reversed: spans.filter(m => md(m[2]) < md(m[1])).map(m => m[0]), ghosts: titles.length };
          A.setView('succession'); await pause(); Object.assign(D, keep); SU.render(); await pause(); return out;""") or {}
        check("back to back: on the Timeline, the ghost of a planting the frost leaves nothing to pick says no harvest, and no harvest there ends before it starts", tl.get("want", 0) >= 1 and tl.get("none") == tl.get("want") and not tl.get("reversed"), tl)
        n_b2b = js(B2 + "return rb.sowings.length;")
        press("succ-see", 2000)
        gh = js("return { view: St.view, ghosts: document.querySelectorAll('#tlBody [data-hook=\"tl-space\"][data-bed] [data-ghost]').length, n: St.plan.plantings.length };") or {}
        check("See them on the Timeline draws each planting of the table as a ghost in its bed's row, and adds nothing", gh.get("view") == "timeline" and gh.get("ghosts") == n_b2b and gh.get("n") == plan0.get("n"), [gh, n_b2b])
        go(page, 'succession'); wait(1500)
        u0 = js("return St.undo.length;")
        press("succ-add", 2000)
        ad = js("const run = A.runs()[A.runs().length - 1]; return { run: run || null, n: run ? S.runPlantings(St.plan, run.id).length : 0, steps: St.undo.length };") or {}
        rr = ad.get("run") or {}
        check("Add puts the back to back run in the plan as one step: its plantings, and its record with the way it is laid and its beds", ad.get("n") == n_b2b and ad.get("steps") == u0 + 1 and rr.get("reach") == "refill" and rr.get("beds") == bb["beds"] and "every" not in rr, ad)
        # a page opened again on the same browser reads the run back from where the plan is stored
        wait(2500)
        p2 = ctx.new_page(); p2.goto(url); p2.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000); p2.wait_for_timeout(1500)
        again = p2.evaluate("(id) => { const r = LRFApp.runs().find(x => x.id === id); return r ? { reach: r.reach, beds: r.beds, n: LRFSuccession.runPlantings(LRFApp.state.plan, id).length } : null; }", rr.get("id")); p2.close()
        check("opened again, the plan keeps the run back to back, with its beds and its plantings", again == {"reach": "refill", "beds": bb["beds"], "n": n_b2b}, again)
        kept_b = js("return { title: txt('succ-title'), rows: qa('succ-kept-bar').length, gaps: qa('succ-kept-gap').length };") or {}
        press("succ-edit", 1500)
        ed = js("const d = document.querySelector('dialog[open]'); return { open: !!d, shift: !!d && [...d.querySelectorAll('label')].some(l => l.textContent.includes('Shift')), every: !!q('succ-edit-every'), why: txt('succ-edit-no-every') };") or {}
        page.keyboard.press("Escape"); wait(600)
        check("the kept succession says back to back and draws its plantings; its edit offers Shift, and says in a line why it is not spaced again", "%d beds, back to back" % bb["beds"] in kept_b.get("title", "") and kept_b.get("rows") == n_b2b and kept_b.get("gaps") == 0 and ed.get("open") and ed.get("shift") and not ed.get("every") and "follow each bed as it clears" in ed.get("why", ""), [kept_b, ed])
        # Keep the last actual position when its planting is removed from a bed row and the run is opened again.
        member = js("""const list = S.runPlantings(St.plan, arg), p = list.reduce((last, p) => !last || p.run.n > last.run.n ? p : last, null);
          return p && { id: p.id, bed: p.bedId, date: p.date, n: p.run.n, key: A.contentKey(), card: LRFCard.on() };""", rr.get("id"))
        taken = resumed = returned = None
        if member:
            run_button = '[data-hook="succ-run"][data-run="%s"]' % rr["id"]
            js("""LRFCard.turn(true); A.setView('timeline'); A.setDate(E.s2d(arg.date)); A.select({ type: 'planting', id: arg.id }); LRFTimelineCard.more(); return null;""", member); wait(650)
            more = page.locator('[data-hook="card-more"]')
            if more.is_visible():
                more.click(); wait(300)
                page.locator('[data-hook="card-menu-item"][data-act="remove"]').click(); wait(1000)
            go(page, 'succession')
            page.locator(run_button).click(); wait(500)
            observed = """const A = LRFApp, run = A.runs().find(r => r.id === arg.run);
              return { count: run?.placedSlots, rows: [...document.querySelectorAll('[data-hook="succ-kept-bar"]')].map(e => +e.dataset.n).sort((x, y) => x - y),
                gaps: [...document.querySelectorAll('[data-hook="succ-kept-gap"]')].flatMap(e => e.dataset.n.split(',').map(Number)), said: (document.querySelector('[data-hook="succ-kept-gap"]') || {}).textContent || '', hasPlanting: !!A.state.engine.planting(arg.id), key: A.contentKey() };"""
            args = { "run": rr["id"], "id": member["id"] }
            taken = page.evaluate("(arg) => { " + observed + " }", args)
            if not taken["hasPlanting"]:
                wait(2500)
                p2 = ctx.new_page(); p2.goto(url)
                p2.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000)
                go(p2, 'succession')
                p2.locator(run_button).click()
                resumed = p2.evaluate("(arg) => { " + observed + " }", args)
                p2.close()
                js("A.undo(); return null;"); wait(650)
                returned = page.evaluate("(arg) => { " + observed + " }", args)
            js("LRFCard.turn(arg); return null;", member["card"])
        check("after removing the final planting of a kept back to back run, its position is shown after reopening and Undo restores the plan",
              member and member["n"] == n_b2b and taken and resumed and returned
              and taken["rows"] == resumed["rows"] == list(range(1, n_b2b))
              and taken["gaps"] == resumed["gaps"] == [n_b2b] and taken["count"] == resumed["count"] == n_b2b
              and taken["said"] == "Planting %d is not in the plan: it was left out or taken out since the succession was added." % n_b2b
              and not resumed["hasPlanting"] and returned["hasPlanting"] and returned["key"] == member["key"]
              and returned["rows"] == list(range(1, n_b2b + 1)) and returned["gaps"] == [],
              [member, taken, resumed, returned])
        if not press("succ-undo", 1500):
            js("A.undo(); return null;"); wait(650)
        check("one Undo takes the back to back run back whole", js("return { key: A.contentKey(), runs: A.runs().length };") == {"key": plan0.get("key"), "runs": 0})

    # ── Cancel ──
    js("void LRFSuccessions.page({ cropId: arg.crop }); return 1;", sub); wait(1500)
    n_before = js("return St.plan.plantings.length;")
    press("succ-cancel", 1000)
    check("Cancel leaves nothing being planned, and adds nothing", js("return { draft: !!document.querySelector('[data-hook=\"succ-run\"][data-run=\"draft\"]'), idle: !!q('succ-idle'), n: St.plan.plantings.length };") == {"draft": False, "idle": True, "n": n_before})

    # ── every way in opens the page filled in; the series tool is gone ──
    ways = js("""const out = {}, open = () => St.view === 'map' && LRFMapPage.acts().mode() === 'succession';
      // a planting in a field bed whose garden is not the one the page would choose for its crop by itself, so that "that garden" is seen
      const own = c => { const gs = S.gardensFor(eng, c).filter(g => g.kind === 'bed'); return ((gs.find(g => g.planted && g.garden.type === 'field') || gs.find(g => g.planted) || gs[0] || {}).garden || {}).id; };
      const p = St.plan.plantings.find(p => { const r = eng.calc(p); return r && eng.spaceKind(r.b) === 'bed' && !eng.isRack(r.b) && SU.plans(eng, eng.crop(p.cropId)) && eng.gardenOf(r.b).type === 'field' && p.varietyId && own(eng.crop(p.cropId)) !== r.b.gardenId; });
      // a bed's panel
      A.setView('timeline'); A.select({ type: 'bed', id: p.bedId }); await new Promise(r => setTimeout(r, 500));
      const asked = E.d2s(St.date), bedBtn = q('bed-succession') || q('card-succession'); if (bedBtn) { bedBtn.click(); await new Promise(r => setTimeout(r, 1500)); }
      out.bed = { btn: !!bedBtn, open: open(), garden: D.gardenId === eng.bedOf(p.bedId).gardenId, dates: D.datesFor, from: D.from === asked };
      // a planting's panel
      A.setView('timeline'); A.select({ type: 'planting', id: p.id }); LRFTimelineCard.more(); await new Promise(r => setTimeout(r, 500));
      const pBtn = q('panel-succession'); if (pBtn) { pBtn.click(); await new Promise(r => setTimeout(r, 1500)); }
      out.planting = { btn: !!pBtn, open: open(), crop: D.cropId === p.cropId, variety: D.varietyId === p.varietyId, garden: D.gardenId === eng.bedOf(p.bedId).gardenId, every: +D.every > 0, after: D.from > p.date };
      // a crop in the library
      A.setView('timeline'); A.select(null); LRFPanels.openLibrary(); await new Promise(r => setTimeout(r, 400));
      const lib = document.querySelector('[data-hook="lib-succession"][data-succession="' + p.cropId + '"]'); if (lib) { lib.click(); await new Promise(r => setTimeout(r, 1500)); }
      out.library = { btn: !!lib, open: open(), crop: D.cropId === p.cropId, armed: St.armed == null };
      // the old ways are gone
      A.select({ type: 'series' }); await new Promise(r => setTimeout(r, 300));
      out.gone = { form: !!document.getElementById('srForm'), series: typeof LRFSeries.open === 'undefined' && typeof LRFSuccession.series === 'undefined' && typeof LRFSuccession.pace === 'undefined' && typeof A.addSuccessions === 'undefined' && typeof A.addSeries === 'undefined' };
      A.select(null);
      return out;""") or {}
    b = ways.get("bed", {}); pl = ways.get("planting", {}); lb = ways.get("library", {})
    check("from a bed: “Plan a succession here” opens the page on that garden, planting dates from the map's day", b.get("btn") and b.get("open") and b.get("garden") and b.get("dates") == "planting" and b.get("from"), b)
    check("from a planting: it opens on that crop, variety and garden, the run starting after the planting", pl.get("btn") and pl.get("open") and pl.get("crop") and pl.get("variety") and pl.get("garden") and pl.get("after"), pl)
    check("from a crop in the library: it opens on that crop, and does not pick the crop up to plant", lb.get("btn") and lb.get("open") and lb.get("crop") and lb.get("armed"), lb)
    op = js("""const o = S.openings(eng).find(o => o.garden.type === 'field' && S.fits(eng, o, { mine: true }).some(t => t.ok && SU.plans(eng, t.crop)));
      if (!o) return null; A.setView('timeline'); A.select({ type: 'opening', id: o.id, bedId: o.bed.id }); LRFTimelineCard.more(); await new Promise(r => setTimeout(r, 600));
      const chip = document.querySelector('#inspectorBody .ah-fit'); if (chip) { chip.click(); await new Promise(r => setTimeout(r, 600)); }
      const btn = q('opening-succession'); if (!btn) return { btn: false };
      const day0 = (LRFAhead.state && LRFAhead.state.O && LRFAhead.state.O.pick) ? null : null; btn.click(); await new Promise(r => setTimeout(r, 1500));
      return { btn: true, open: LRFMapPage.acts().mode() === 'succession', garden: D.gardenId === o.garden.id, dates: D.datesFor };""")
    check("from an opening: it opens on that crop in that garden, planting dates from the opening's day", op and op.get("btn") and op.get("open") and op.get("garden") and op.get("dates") == "planting", op)
    # what the Map says it would plant is what goes into the plan, and one Undo takes all of it back
    put = js("""const key = A.contentKey(), n0 = St.plan.plantings.length, had = new Set(St.plan.plantings.map(p => p.id)), rows = qa('su-sowing').length, add = q('su-add');
      if (!add) return null;
      const W = LRFSuWeeks, seen = () => A.seenEngine(), made = SU.current().sowings, sells = LRFForecast.build(seen(), { year }).rows.find(r => r.cropId === D.cropId && !r.thing), unit = sells ? sells.unit : eng.unitOf(eng.crop(D.cropId));
      const x = W.read(seen(), { cropId: D.cropId, unit, mine: made }), shown = [...document.querySelectorAll('.np-su-weeks .np-land-row')].map(r => [...r.querySelectorAll('[data-x]')]).find(c => c.length && c.every(e => /^[\\d,.]+$/.test(e.textContent))) || [];
      const says = c => +c.textContent.replace(/,/g, ''), fits = x.list.some((_, o) => shown.every(c => x.list[o + +c.dataset.x] && Math.abs(x.list[o + +c.dataset.x].all - says(c)) <= 1));
      add.click(); await new Promise(r => setTimeout(r, 1500));
      const now = St.plan.plantings.filter(p => !had.has(p.id)), then = W.read(seen(), { cropId: D.cropId, unit }), weeks = shown.length > 3 && fits && x.list.some(w => w.own > 0) && x.list.every((w, i) => Math.abs(w.all - then.list[i].have) < 1e-6); A.undo(); await new Promise(r => setTimeout(r, 600));
      return { rows, weeks, shown: shown.length, fits, added: now.length, says: add.textContent, back: A.contentKey() === key && St.plan.plantings.length === n0 };""")
    check("on the Map, the key adds the plantings the panel lists, and one Undo takes them all back", put and put["added"] > 0 and put["rows"] == put["added"] and put["back"], put)
    check("the figures under the hills are what the forecast gives each week once the plantings are in", put and put["weeks"], put)
    # one kept on the Map: moved a few days as one step, and taken out as another, each taken back by one Undo
    kept = js("""const wait = n => new Promise(r => setTimeout(r, n)), press = async (name, n = 1200) => { const el = q(name); if (el) { el.click(); await wait(n); } return !!el; }, key = A.contentKey();
      const c = S.candidates(eng, true).find(c => SU.plans(eng, c) && S.gardensFor(eng, c).some(g => g.kind === 'bed'));
      LRFSuccessions.open({ cropId: c.id, by: 'beds' }); await wait(2500);
      if (!await press('su-add', 1500)) return { crop: c.name, add: false };
      const added = A.contentKey(), dates = () => St.plan.plantings.map(p => p.date).join(), was = dates();
      const edit = await press('su-edit'), more = document.querySelector('.np-su-panel .np-step button:last-of-type'); more?.click(); await wait(600);
      const saved = await press('su-save', 1500), moved = dates() !== was; if (moved) A.undo(); await wait(600);
      const back = A.contentKey() === added, n = St.plan.plantings.length;
      LRFSuccessions.kept.onMap(St.plan.lrfNext.runs.at(-1).id); await wait(1500);
      const gone = await press('su-remove', 1500), less = St.plan.plantings.length < n; if (less) A.undo(); await wait(600);
      const again = A.contentKey() === added; A.undo(); await wait(400);
      return { crop: c.name, add: true, edit, saved, moved, back, gone, less, again, clean: A.contentKey() === key };""") or {}
    check("a succession kept on the Map is moved with Save and taken out with Remove it, and one Undo takes each back", all(kept.get(k) for k in ["add", "edit", "saved", "moved", "back", "gone", "less", "again", "clean"]), kept)
    fc = js("""A.setView('harvest'); await new Promise(r => setTimeout(r, 800));
      const rows = qa('fc-row'), market = LRFHarvestView.model('commercial');
      const period = (row, cell) => {
        const from = cell.dataset.from, to = cell.dataset.to, i0 = market.index(E.s2d(from)), i1 = market.index(E.s2d(to));
        const stock = market.rows.find(r => r.cropId === row.dataset.crop && !r.thing && r.unit === eng.unitOf(eng.crop(r.cropId)));
        return {from, to, have: stock ? LRFForecast.sendShown(LRFForecast.sum(stock.days, i0, i1), stock.unit) : 0, days: i1-i0+1};
      };
      const row = rows.find(row => !row.dataset.thing && !('none' in row.dataset) && SU.plans(eng, eng.crop(row.dataset.crop)) &&
        [...row.querySelectorAll('[data-hook="fc-period"]')].some(c => period(row,c).have > 0) &&
        [...row.querySelectorAll('[data-hook="fc-period"]')].some(c => !c.textContent.trim() && !period(row,c).have));
      if (!row) return null;
      const crop = row.dataset.crop, cells = [...row.querySelectorAll('[data-hook="fc-period"]')], filled = cells.find(c => period(row,c).have > 0);
      const demand = period(row,filled); filled.click();
      const btn = q('fc-succession'), target = q('fc-target'); if (!btn || !target) return null;
      const typeTarget = n => { target.value=String(n); target.dispatchEvent(new Event('input')); };
      typeTarget(demand.have); const covered = btn.disabled;
      typeTarget(demand.have + 37); const enabled = !btn.disabled;
      btn.click(); await new Promise(r => setTimeout(r, 1500));
      const exact = LRFMapPage.acts().mode() === 'succession' && D.cropId === crop && !D.thing && D.by === 'amount' && D.datesFor === 'picking' &&
        D.from === demand.from && D.to === demand.to && Math.abs(+D.want - 37 * 7 / demand.days) < 1e-6;
      A.setView('harvest'); await new Promise(r => setTimeout(r, 700));
      const empty = qa('fc-row').find(r => r.dataset.crop === crop && !r.dataset.thing)?.querySelector('[data-hook="fc-period"][data-zero]');
      if (!empty) return null;
      const nBefore = St.plan.plantings.length;
      const blankFrom = empty.dataset.from, blankTo = empty.dataset.to; empty.click();
      const blank = q('fc-target')?.value === ''; q('fc-succession')?.click(); await new Promise(r => setTimeout(r, 650));
      const cRows = market.rows.filter(r => r.cropId === crop && !r.thing && r.unit === eng.unitOf(eng.crop(crop)) && r.total > 0);
      const cSeason = cRows.length ? LRFForecast.season(market, cRows) : null;
      const avg = cSeason ? cRows.reduce((n, r) => n + LRFForecast.sum(r.days, cSeason.i0, cSeason.i1), 0) / Math.max(1, LRFForecast.periods(market, 'week', cSeason.i0, cSeason.i1).length) : 0;
      const roundFirst = n => (!(n > 0) ? 1 : n >= 20 ? Math.round(n / 5) * 5 : n >= 2 ? Math.round(n) : Math.max(0.1, Math.round(n * 10) / 10));
      const expectedWant = roundFirst(avg);
      return {exact, covered, enabled, want: +D.want, expectedWant, err: txt('succ-error'), title: txt('succ-title'),
        blank: blank && D.from === blankFrom && D.to === blankTo && D.by === 'amount' && +D.want === expectedWant && !q('succ-error') && !/: 0 /.test(txt('succ-title')) && St.plan.plantings.length === nBefore};""") or {}
    check("a Forecast cell carries its sales shortfall and exact picking dates; an empty cell starts ready with a round amount and plants nothing", all(fc.get(k) for k in ["exact", "covered", "enabled", "blank"]), fc)
    check("the series tool is gone: no panel opens for it, and its functions are no more", ways.get("gone") == {"form": False, "series": True}, ways.get("gone"))
    words = js("""const bad = []; A.setView('succession'); await new Promise(r => setTimeout(r, 900));
      for (const el of [document.body]) { const t = el.innerText; for (const w of ['Plan a series', 'A series', 'Repeat as successions', 'Add successions', 'Plan to a weekly amount', 'Plan a longer series']) if (t.includes(w)) bad.push(w); }
      A.setView('timeline'); await new Promise(r => setTimeout(r, 300));
      const labels = [...document.querySelectorAll('#timeline [title], .np-tl-wait [title], .np-tl-waithead')].map(el => (el.title || '') + ' ' + el.textContent);
      return bad.concat(labels.filter(t => /the series|a series/i.test(t)));""")
    check("no screen visited says “series” for a succession, nor “Plan to a weekly amount”", words == [], words)
    # a phone's width, in the full planner (a review of #150): every control of the three cards in each way of planning is in view and on top.
    # The controls are named first at the wide page, way by way: one that is there wide and not drawn at a phone's width is said, by name,
    # and not passed over for having no place on the screen
    CTRL = """const ctrl = () => { const count = new Map(); return [...document.querySelectorAll('[data-hook="succ-card"] :is(button, select, input)')].filter(el => !el.disabled).map(el => {
        const k = (el.dataset.hook || el.id || el.tagName) + ':' + (el.dataset.value || el.dataset.bed || el.dataset.garden || el.dataset.n || ''), i = count.get(k) || 0; count.set(k, i + 1); return { el, key: k + '#' + i }; }); };"""
    js("void LRFSuccessions.page({ cropId: arg.crop }); return 1;", sub); wait(1800)
    wide = js(CTRL + """const out = {}; for (const mode of ['beds', 'amount', 'refill']) { D.by = mode; SU.render(); await new Promise(r => setTimeout(r, 1200)); out[mode] = ctrl().filter(c => c.el.getClientRects().length).map(c => c.key); } return out;""") or {}
    page.set_viewport_size({"width": 390, "height": 844}); wait(1500)
    full_planner(page); wait(1000)
    js("void LRFSuccessions.page({ cropId: arg.crop }); return 1;", sub); wait(1800)
    narrow = js(CTRL + """const out = [], seen = { n: 0 }, wide = arg; for (const mode of ['beds', 'amount', 'refill']) { D.by = mode; SU.render(); await new Promise(r => setTimeout(r, 1200));
        const drawn = new Set();
        for (const { el, key } of ctrl()) { if (!el.getClientRects().length) continue; drawn.add(key); seen.n++;
          el.scrollIntoView({ block: 'center', inline: 'center' }); const b = el.getBoundingClientRect(), top = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
          if (!(b.width > 0 && b.left >= 0 && b.right <= innerWidth + 0.5 && top && (top === el || el.contains(top)))) out.push([mode, key, Math.round(b.left), Math.round(b.right)]); }
        for (const key of wide[mode] || []) if (!drawn.has(key)) out.push([mode, key, 'there at the wide page, not drawn here']); }
      return { phone: document.body.classList.contains('phone'), view: St.view, n: seen.n, covered: out };""", wide) or {}
    named = {m: len(wide.get(m) or []) for m in ("beds", "amount", "refill")}
    check("at a phone's width in the full planner, every control the wide page has in cards 01 to 03 is drawn, in view and uncovered, in each way of planning",
          narrow.get("phone") is False and narrow.get("view") == "succession" and min(named.values()) >= 12 and narrow.get("n", 0) >= sum(named.values()) and narrow.get("covered") == []
          and all(any(k.startswith(h + ":") for k in wide.get(m) or []) for m in named for h in ("succ-crop", "succ-variety", "succ-choice", "succ-from", "succ-to", "succ-garden", "succ-bed-pick")), [named, narrow])
    page.set_viewport_size({"width": WIDTH, "height": 1000}); wait(800)
    # #486: typing in "Wanted a week" and clicking "Picked through" keeps focus on #suTo and takes what is typed
    js("void LRFSuccessions.page({ cropId: arg.crop }); D.by = 'amount'; SU.render(); return 1;", sub); wait(500)
    page.locator("#suWant").click()
    page.keyboard.press("Control+a")
    page.keyboard.type("42")
    page.locator("#suTo").click(); wait(250)
    foc = js("return { id: document.activeElement ? document.activeElement.id : '', want: ($('suWant') || {}).value || '' };") or {}
    page.keyboard.type("10152027")
    page.keyboard.press("Enter"); wait(300)
    typed_to = js("return { to: ($('suTo') || {}).value || '', D_to: D.to };") or {}
    # After keyboard Tab inside Successions and moving focus outside #suWrap, a redraw must not steal focus back
    page.keyboard.press("Tab"); wait(100)
    outside = js("""const btn = document.querySelector('[data-view-btn="succession"]');
      if (btn) btn.focus();
      SU.render();
      return { kept: document.activeElement === btn };""") or {}
    check("#486: on Successions, clicking Picked through after typing in Wanted a week keeps focus on Picked through and takes what is typed",
          foc.get("id") == "suTo" and foc.get("want") == "42" and typed_to.get("to") == "2027-10-15" and typed_to.get("D_to") == "2027-10-15" and outside.get("kept"),
          {"focus": foc, "typed": typed_to, "outside": outside})
    # #613: Ctrl+Z clears the green Added line, a later change of something else leaves it, and Edit remaining plantings is off with none remaining
    def new613():   # the subject's own run, whatever the planning date has become on the pages visited above
        js("void LRFSuccessions.page({ cropId: arg.crop }); D.by = 'amount'; D.want = String(arg.want); D.datesFor = 'picking'; D.gardenId = arg.garden; D.then = arg.then; D.from = year + '-08-02'; D.to = year + '-09-30'; SU.render(); return 1;", sub); wait(500)
    new613()
    added613 = js("""const btn = q('succ-add');
      if (!btn || btn.disabled) return null;
      const before = St.plan.plantings.length, u0 = St.undo.length;
      btn.click();
      return { before, u0, after: St.plan.plantings.length, runId: SU.state.UI.pick, answer: txt('succ-answer'), undoBtn: !!q('succ-undo'), editDisabled: (q('succ-edit') || {}).disabled };""")
    wait(250)
    page.keyboard.press("Control+z"); wait(300)
    undone613 = js("""return { count: St.plan.plantings.length, answer: !!q('succ-answer') };""")
    # Redo does not have to bring the line back, and a fresh run followed by another change keeps the line without Undo
    new613()
    later613 = js("""const btn = q('succ-add');
      if (!btn || btn.disabled) return null;
      btn.click();
      const runId = SU.state.UI.pick;
      const origFarm = (St.plan.settings && St.plan.settings.farm) || '';
      A.setFarmInfo({ farm: origFarm + ' check', year: A.planYear() });
      const keepLine = txt('succ-answer');
      const keepUndo = !!q('succ-undo');
      const mine = S.runPlantings(St.plan, runId).map(p => p.id);
      A.removePlantings(mine, 'Remove test succession plantings');
      SU.state.UI.pick = runId;
      SU.render();
      const noneText = txt('succ-kept-none');
      const editOff = !!(q('succ-edit') && q('succ-edit').disabled);
      A.undo(); A.undo(); A.undo();
      return { keepLine, keepUndo, noneText, editOff, clearedAfterUndo: !q('succ-answer') };""")
    check("#613: Ctrl+Z removes the added succession and its green Added line; a later change of something else leaves the line without Undo",
          bool(added613) and added613["after"] > added613["before"] and added613["answer"].startswith("Added ") and added613["undoBtn"] is True
          and undone613["count"] == added613["before"] and undone613["answer"] is False
          and bool(later613) and later613["keepLine"].startswith("Added ") and later613["keepUndo"] is False and later613["clearedAfterUndo"] is True,
          [added613, undone613, later613])
    check("#613: Edit remaining plantings is enabled while plantings remain and disabled when none remain",
          bool(added613) and added613["editDisabled"] is False and bool(later613) and "None of its plantings" in later613["noneText"] and later613["editOff"] is True,
          [added613, later613])
    # #743: seven-day New Year picking window keeps 7 days/7 bunches, while genuinely partial windows are labeled by their exact dates
    ny743 = js("""const house = (St.plan.gardens || []).find(g => g.id === 'g-house-a') || (St.plan.gardens || []).find(g => g.type === 'greenhouse' && g.active !== false);
      if (!house || !eng.crop('kale')) return null;
      const keepD = JSON.parse(JSON.stringify(D));
      const keepUI = { pick: SU.state.UI.pick, planning: SU.state.UI.planning };
      const readWin = (from, to) => {
        LRFSuccessions.page({ cropId: 'kale', by: 'amount', want: 7, from, to, gardenId: house.id });
        Object.assign(D, { margin: 0, datesFor: 'picking', from, to, gardenId: house.id, then: [], drop: [], out: [] });
        SU.render();
        const r = SU.current ? SU.current() : null;
        const bar = q('succ-week');
        const tick = q('succ-tick');
        return {
          days: r && r.weeks && r.weeks[0] ? r.weeks[0].days : null,
          wanted: r && r.weeks && r.weeks[0] ? r.weeks[0].wanted : null,
          tick: tick ? tick.textContent.trim() : null,
          title: bar ? bar.title : null,
        };
      };
      const nyMon = LRFForecast.monday(new Date(year + 1, 0, 1));
      const nySun = E.addDays(nyMon, 6);
      const dec31 = new Date(year, 11, 31);
      const jan1 = new Date(year + 1, 0, 1);
      const full = readWin(E.d2s(nyMon), E.d2s(nySun));
      const lastPart = readWin(E.d2s(nyMon), E.d2s(dec31));
      const firstPart = readWin(E.d2s(jan1), E.d2s(nySun));
      Object.assign(D, keepD);
      Object.assign(SU.state.UI, keepUI);
      SU.render();
      return {
        full, lastPart, firstPart,
        monDay: day(nyMon),
        lastSpan: LRFUI.span(nyMon, dec31),
        firstSpan: LRFUI.span(jan1, nySun),
      };""")
    check("#743: full New Year week keeps 7 days/7 wanted and Week of label, while partial windows show exact dates on ticks and tooltips",
          bool(ny743)
          and ny743["full"]["days"] == 7 and abs((ny743["full"]["wanted"] or 0) - 7) < 1e-6
          and ny743["full"]["tick"] == ny743["monDay"] and str(ny743["full"]["title"]).startswith("Week of " + ny743["monDay"] + ":")
          and ny743["lastPart"]["days"] == 5 and ny743["lastPart"]["tick"] == ny743["lastSpan"] and str(ny743["lastPart"]["title"]).startswith(ny743["lastSpan"] + ":")
          and ny743["firstPart"]["days"] == 2 and ny743["firstPart"]["tick"] == ny743["firstSpan"] and str(ny743["firstPart"]["title"]).startswith(ny743["firstSpan"] + ":"),
          ny743)
    # #750: optional inline shorter-planting comparison on Successions when a whole bed overshoots a weekly target
    sz750 = js("""const ng = (St.plan.gardens || []).find(g => /new ground/i.test(g.name));
      if (!ng || !eng.crop('cilantro')) return null;
      const beforeN = St.plan.plantings.length;
      const beforeRuns = A.runs().length;
      const from = year + '-09-20';
      const to = year + '-09-26';
      LRFSuccessions.page({ cropId: 'cilantro', by: 'amount', want: 10, from, to, gardenId: ng.id });
      Object.assign(D, { margin: 0, datesFor: 'picking', from, to, gardenId: ng.id, then: [], drop: [], out: [] });
      SU.render();
      const closedDefault = !document.getElementById('suSizePanel') && !!q('succ-size-toggle') && q('succ-size-toggle').getAttribute('aria-expanded') === 'false';
      q('succ-size-toggle').click();
      const opts = [...document.querySelectorAll('#suSizePanel [data-hook="size-option"]')].map(el => ({
        id: el.dataset.option,
        ft: el.dataset.ft,
        feasible: el.dataset.feasible === 'true',
      }));
      const marginIn = document.getElementById('suSizeMargin');
      marginIn.value = '30';
      marginIn.dispatchEvent(new Event('change'));
      const bufAfter30 = (document.querySelector('#suSizePanel [data-hook="size-option"][data-option="buffer"]') || {}).dataset?.ft || '';
      const meetRadio = document.querySelector('#suSizePanel [data-hook="size-option-radio"][data-option="meet"]');
      meetRadio.click();
      const stagedCount = St.plan.plantings.length;
      const addBtnText = (document.getElementById('suAdd') || {}).textContent || '';
      document.getElementById('suAdd').click();
      const afterAddN = St.plan.plantings.length;
      const afterRuns = A.runs().length;
      const addedP = St.plan.plantings[St.plan.plantings.length - 1];
      const undoBtn = q('succ-undo');
      if (undoBtn) undoBtn.click();
      else A.undo();
      const afterUndoN = St.plan.plantings.length;
      return {
        year, beforeN, beforeRuns, closedDefault, opts, bufAfter30, stagedCount, addBtnText,
        afterAddN, afterRuns,
        addedFt: addedP && addedP.ft,
        addedDate: addedP && addedP.date,
        addedHasRun: !!(addedP && addedP.run),
        afterUndoN,
      };""")
    check("#750: Successions keeps shorter-planting options collapsed by default, compares 15/18/40 ft inline, updates buffer, adds only on Add, and undoes in one step",
          bool(sz750)
          and sz750["closedDefault"] is True
          and [(o["id"], o["ft"]) for o in sz750["opts"]] == [("meet", "15"), ("buffer", "18"), ("full", "40")]
          and sz750["bufAfter30"] == "19.5"
          and sz750["stagedCount"] == sz750["beforeN"]
          and sz750["addBtnText"] == "Add 15 ft planting"
          and sz750["afterAddN"] == sz750["beforeN"] + 1
          and sz750["afterRuns"] == sz750["beforeRuns"]
          and sz750["addedFt"] == 15 and sz750["addedDate"] == "%d-08-06" % sz750["year"] and sz750["addedHasRun"] is False
          and sz750["afterUndoN"] == sz750["beforeN"],
          sz750)
    # #766: unsown replacement cannot cover this week's shortfall (June 25 basil scenario, with and without loss, save + reload, future week, and already-started opt-in)
    FAKE766 = "(() => { const R = Date, off = new R(2027, 5, 25, 10).getTime() - R.now(); class D extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + off); } static now() { return R.now() + off; } } window.Date = D; })();"
    ctx766 = browser.new_context(viewport={"width": WIDTH, "height": 1000}, color_scheme="light")
    ctx766.add_init_script(SIDE_PANEL)
    ctx766.add_init_script(FAKE766)
    p766 = ctx766.new_page(); p766.set_default_timeout(20000)
    p766.on("pageerror", lambda e: errors.append("766: " + str(e)))
    p766.goto(url); p766.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000); p766.wait_for_timeout(900)
    if backup and p766.evaluate("LRFApp.isSample()"):
        p766.set_input_files("#importFile", backup); p766.wait_for_timeout(400)
        if p766.locator("dialog[open] .btn.primary").count(): p766.locator("dialog[open] .btn.primary").click()
        p766.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); p766.wait_for_timeout(5000)
    r766_1 = p766.evaluate("""() => {
      const A = LRFApp, St = A.state, E = LRFEngine, F = LRFForecast, SU = LRFSuccessions, D = SU.state.D, eng = St.engine;
      const ng = (St.plan.gardens || []).find(g => /new ground/i.test(g.name));
      if (!ng || !eng.crop('basil')) return null;
      const weekAvail = () => {
        const m = F.build(St.engine, { year: 2027, use: 'commercial' });
        const s = F.spanSupply(m, St.engine, 'basil|lb', E.s2d('2027-06-21'), E.s2d('2027-06-27'), { use: 'commercial' });
        return F.sendShown(s.available, 'lb');
      };
      const availBefore = weekAvail();
      // 1. Without crop loss: opening Jun 21-27 in New Ground adds 0 lb and disables Add
      LRFSuccessions.page({ by: 'amount', cropId: 'basil', from: '2027-06-21', to: '2027-06-27', want: 2, gardenId: ng.id });
      Object.assign(D, { margin: 0, datesFor: 'picking', from: '2027-06-21', to: '2027-06-27', gardenId: ng.id, then: [], drop: [], out: [] });
      SU.render();
      const fe0 = document.querySelector('[data-hook="succ-feasibility"]');
      const add0 = document.querySelector('[data-hook="succ-add"]');
      const tick0 = document.querySelector('[data-hook="succ-already-started"]');
      const noLoss = {
        checked: !!(tick0 && tick0.checked),
        state: fe0 ? fe0.dataset.state : '',
        added: fe0 ? fe0.dataset.added : '',
        earliestPick: fe0 ? fe0.dataset.earliestPick : '',
        earliestSow: fe0 ? fe0.dataset.earliestSow : '',
        earliestPlant: fe0 ? fe0.dataset.earliestPlant : '',
        addDisabled: !!(add0 && add0.disabled),
        unplacedNotice: !!document.querySelector('[data-hook="succ-unplaced"]'),
      };
      // 2. With June 25 crop loss + recorded harvest + saved buyer demand
      const targetP = St.engine.planting('p0140') || St.plan.plantings.find(p => {
        if (p.cropId !== 'basil' || p.failed) return false;
        const r = St.engine.calc(p);
        return r && r.harvestDays > 0 && E.d2s(r.first) <= '2027-06-25' && E.d2s(r.last) >= '2027-06-25';
      });
      if (!targetP) return { noLoss, availBefore, missingTarget: true };
      const recOk = A.recordHarvest({ id: 'test-766-harv', plantingId: targetP.id, date: '2027-06-24', thing: '', unit: 'lb', marketable: 3, culls: 1 });
      const failOk = !!A.markFailed(targetP.id, '2027-06-25');
      const availAfterLoss = weekAvail();
      const req1 = Math.ceil((availAfterLoss + 2) / 2), req2 = (availAfterLoss + 2) - req1;
      const beforeDem = St.plan.lrfNext?.buyerDemand || null;
      const demRows = [
        { id: JSON.stringify(['2027-06-21', 'basil|lb', 'name/corner bistro']), buyerId: 'name/corner bistro', buyer: 'Corner Bistro', week: '2027-06-21', product: 'basil|lb', cropId: 'basil', name: 'Basil', unit: 'lb', amount: req1 },
        { id: JSON.stringify(['2027-06-21', 'basil|lb', 'name/lake cafe']), buyerId: 'name/lake cafe', buyer: 'Lake Cafe', week: '2027-06-21', product: 'basil|lb', cropId: 'basil', name: 'Basil', unit: 'lb', amount: req2 },
      ];
      A.commit('Save weekly buyer demand', [{ kind: 'own', key: 'buyerDemand', before: beforeDem, after: [...(beforeDem || []).filter(x => !(x.product === 'basil|lb' && x.week === '2027-06-21')), ...demRows] }]);
      LRFSuccessions.page({ by: 'amount', cropId: 'basil', from: '2027-06-21', to: '2027-06-27', want: 2, gardenId: ng.id });
      Object.assign(D, { margin: 0, datesFor: 'picking', from: '2027-06-21', to: '2027-06-27', gardenId: ng.id, then: [], drop: [], out: [] });
      SU.render();
      const fe1 = document.querySelector('[data-hook="succ-feasibility"]');
      const add1 = document.querySelector('[data-hook="succ-add"]');
      const useBtn = document.querySelector('[data-hook="succ-use-earliest"]');
      const withLossBefore = {
        state: fe1 ? fe1.dataset.state : '',
        added: fe1 ? fe1.dataset.added : '',
        requested: fe1 ? fe1.dataset.requested : '',
        have: fe1 ? fe1.dataset.have : '',
        short: fe1 ? fe1.dataset.short : '',
        earliestPick: fe1 ? fe1.dataset.earliestPick : '',
        text: fe1 ? fe1.textContent : '',
        addDisabled: !!(add1 && add1.disabled),
        useLabel: useBtn ? useBtn.textContent : '',
      };
      // Click explicit "Plan for Sep 1 instead" button and save
      if (useBtn) useBtn.click();
      const fe2 = document.querySelector('[data-hook="succ-feasibility"]');
      const add2 = document.querySelector('[data-hook="succ-add"]');
      const shifted = {
        from: D.from, to: D.to,
        state: fe2 ? fe2.dataset.state : '',
        text: fe2 ? fe2.textContent : '',
        sow: [...document.querySelectorAll('[data-hook="succ-sow"] > span')].map(x => x.textContent),
        plant: [...document.querySelectorAll('[data-hook="succ-plant"] > span')].map(x => x.textContent),
        first: [...document.querySelectorAll('[data-hook="succ-first"] > span')].map(x => x.firstChild ? x.firstChild.textContent : x.textContent),
        addDisabled: !!(add2 && add2.disabled),
      };
      const beforeAddN = St.plan.plantings.length;
      if (add2 && !add2.disabled) add2.click();
      const afterAddN = St.plan.plantings.length;
      const addedP = St.plan.plantings[St.plan.plantings.length - 1];
      return {
        targetId: targetP.id, availBefore, availAfterLoss, reqTotal: req1 + req2, recOk, failOk,
        noLoss, withLossBefore, shifted,
        beforeAddN, afterAddN,
        addedId: addedP ? addedP.id : '',
        addedDate: addedP ? addedP.date : '',
        addedDone: addedP ? !!addedP.done : null,
        availAfterAdd: weekAvail(),
      };
    }""")
    p766.wait_for_timeout(1200)
    p766.reload(); p766.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=60000); p766.wait_for_timeout(900)
    r766_2 = p766.evaluate("""(arg) => {
      const A = LRFApp, St = A.state, E = LRFEngine, F = LRFForecast, SU = LRFSuccessions, D = SU.state.D;
      const ng = (St.plan.gardens || []).find(g => /new ground/i.test(g.name));
      const m = F.build(St.engine, { year: 2027, use: 'commercial' });
      const s = F.spanSupply(m, St.engine, 'basil|lb', E.s2d('2027-06-21'), E.s2d('2027-06-27'), { use: 'commercial' });
      const availAfterReload = F.sendShown(s.available, 'lb');
      const addedP = St.plan.plantings.find(p => p.id === arg.addedId);
      const targetP = St.plan.plantings.find(p => p.id === arg.targetId);
      const harv = (St.plan.lrfNext?.harvestEntries || []).find(x => x.id === 'test-766-harv');
      const demSum = (St.plan.lrfNext?.buyerDemand || []).filter(x => x.product === 'basil|lb' && x.week === '2027-06-21').reduce((n, x) => n + x.amount, 0);
      // 3. Feasible future week (Sep 6-12) still gets its contribution
      LRFSuccessions.page({ by: 'amount', cropId: 'basil', from: '2027-09-06', to: '2027-09-12', want: 2, gardenId: ng.id });
      Object.assign(D, { margin: 0, datesFor: 'picking', from: '2027-09-06', to: '2027-09-12', gardenId: ng.id, then: [], drop: [], out: [] });
      SU.render();
      const feFut = document.querySelector('[data-hook="succ-feasibility"]');
      const fut = { state: feFut ? feFut.dataset.state : '', added: +(feFut ? feFut.dataset.added : 0), addDisabled: !!(document.querySelector('[data-hook="succ-add"]') || {}).disabled };
      // 4. Deliberate "Crop already started" entry allows earlier date without auto-marking done
      LRFSuccessions.page({ by: 'amount', cropId: 'basil', from: '2027-06-21', to: '2027-06-27', want: 2, gardenId: ng.id });
      Object.assign(D, { margin: 0, datesFor: 'picking', from: '2027-06-21', to: '2027-06-27', gardenId: ng.id, then: [], drop: [], out: [] });
      SU.render();
      const tick = document.querySelector('[data-hook="succ-already-started"]');
      if (tick) tick.click();
      const feSt = document.querySelector('[data-hook="succ-feasibility"]');
      const addSt = document.querySelector('[data-hook="succ-add"]');
      const beforeSt = St.plan.plantings.length;
      if (addSt && !addSt.disabled) addSt.click();
      const addedSt = St.plan.plantings.length > beforeSt ? St.plan.plantings[St.plan.plantings.length - 1] : null;
      if (addedSt) A.undo();
      return {
        availAfterReload,
        addedKept: !!addedP,
        addedDate: addedP ? addedP.date : '',
        addedDone: addedP ? !!addedP.done : null,
        failedKept: !!(targetP && targetP.failed && targetP.failed.on === '2027-06-25'),
        harvKept: !!(harv && harv.marketable === 3 && harv.culls === 1),
        demSum,
        fut,
        startedState: feSt ? feSt.dataset.state : '',
        startedAdded: !!addedSt,
        startedNoDone: !!(addedSt && !addedSt.done),
      };
    }""", r766_1 or {})
    ctx766.close()
    is_example = bool(r766_1) and r766_1.get("targetId") == "p0140" and r766_1.get("availBefore") == 24
    check("#766: June 25 unsown basil replacement adds 0 lb to Jun 21-27 (with and without loss), shows earliest first pick, shifts only when asked, stays short after save and reload, and keeps future weeks and already-started opt-in working",
          bool(r766_1) and bool(r766_2)
          and r766_1["noLoss"]["checked"] is False
          and r766_1["noLoss"]["state"] == "late" and r766_1["noLoss"]["added"] == "0"
          and r766_1["noLoss"]["addDisabled"] is True and r766_1["noLoss"]["unplacedNotice"] is False
          and r766_1["recOk"] is True and r766_1["failOk"] is True
          and r766_1["withLossBefore"]["state"] == "late" and r766_1["withLossBefore"]["added"] == "0"
          and r766_1["withLossBefore"]["short"] == "2" and r766_1["withLossBefore"]["addDisabled"] is True
          and (not is_example or (r766_1["availAfterLoss"] == 21 and r766_1["withLossBefore"]["requested"] == "23" and r766_1["withLossBefore"]["have"] == "21" and r766_1["withLossBefore"]["earliestPick"] == "2027-09-01" and r766_1["shifted"]["from"] == "2027-09-01" and r766_1["shifted"]["sow"] == ["Jun 25"] and r766_1["shifted"]["plant"] == ["Jul 23"] and r766_1["shifted"]["first"] == ["Sep 1"]))
          and r766_1["afterAddN"] == r766_1["beforeAddN"] + 1 and r766_1["addedDone"] is False
          and r766_1["availAfterAdd"] == r766_1["availAfterLoss"]
          and r766_2["availAfterReload"] == r766_1["availAfterLoss"]
          and r766_2["addedKept"] is True and r766_2["addedDate"] == r766_1["addedDate"] and r766_2["addedDone"] is False
          and r766_2["failedKept"] is True and r766_2["harvKept"] is True and r766_2["demSum"] == r766_1["reqTotal"]
          and r766_2["fut"]["state"] == "ok" and r766_2["fut"]["added"] > 0 and r766_2["fut"]["addDisabled"] is False
          and r766_2["startedState"] == "started" and r766_2["startedAdded"] is True and r766_2["startedNoDone"] is True,
          {"part1": r766_1, "part2": r766_2})
    check("the plan is as it was: nothing was added by looking", js("return A.contentKey();") == plan0.get("key"))
    check("no error on the page", not [e for e in errors if "Failed to load resource" not in e], errors[:4])
    finish()
