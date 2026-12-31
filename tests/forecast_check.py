"""The Forecast page (E3), in a real browser: the Harvest tab renamed Forecast; the page in the frame, its title with "?" beside it and
what its paragraphs said behind "?" in the glossary's words; one line of figures; the table in amounts and in dollars, held cell by cell
to the forecast worked out afresh here for every crop and every week, with each week's worth and the season's as their sums; "Whole
season", which fits every week of the season to the window at one press with nothing to scroll sideways; a figure's popup, a row a
planting with its photograph, variety, bed, amount and how it is picked as a tag (the card's own rule for "Own window"); the list to
send, with things counted in whole numbers and "each"; and the forecast kept for the plan's engine, which a change to a planting, a
crop's yield, a price and the harvest choice each leave behind, the page following. Everything is read by its hook, and every subject
is found on the plan the page was given: nothing here names a crop, a bed or a number of any plan.
usage: python3 -I forecast_check.py <app-dir-or-built-site> <shots-dir> [backup.zip]     env: WIDTH=1280, STOP_AT_FAIL=1
"""
import csv, functools, http.server, json, os, re, sys, threading
from pathlib import Path
from playwright.sync_api import sync_playwright
sys.path.insert(0, str(Path(__file__).resolve().parent))
from pages import go, shown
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
def parse(t):
    try: return float(str(t).replace("$", "").replace(",", "")) if t not in (None, "") else 0.0
    except Exception: return 0.0
def finish():
    print(json.dumps({"passed": len(results) - len(failed), "of": len(results), "failed": failed, "details": [r for r in results if not r["ok"]][:12], "errors": errors[:6]}, default=str))
    sys.stdout.flush(); os._exit(1 if failed else 0)

# The "?" text, word for word from the glossary note, "days to harvest" kept in place of "DTM".
HELP = [
    "How the forecast is worked out\nAmount = plants (or bed-feet, or trays) × marketable yield × sold share.",
    "When it lands follows each crop’s harvest pattern:\nGradually: a week’s picking, every week of its harvest window.\nClear: all of it on the day it is ready.\nOn demand: spread evenly over its harvest window.",
    "Each crop is in the unit it is sold in. A live tray counts whole on the Monday it is due.",
    "Know this. Days to harvest are the same in every month, so an early or late planting is forecast as if it were midsummer. Read the ends of the season as optimistic.",
    "Change a figure on Crops. Click a figure to see its plantings.",
]
PRE = ("const A = LRFApp, S = A.state, E = LRFEngine, F = LRFForecast, HV = LRFHarvestView, $ = id => document.getElementById(id);"
       "const hook = (name, el) => (el || document).querySelector(`[data-hook=\"${name}\"]`), hooks = (name, el) => [...(el || document).querySelectorAll(`[data-hook=\"${name}\"]`)];"
       "const txt = el => el ? el.textContent.replace(/\\s+/g, ' ').trim() : null;"
       # the forecast worked out afresh here, never the one the page keeps
       "const fresh = which => F.build(S.engine, { year: A.planYear(), ...(which && which !== 'all' ? { use: which } : {}) });"
       "const money = n => Number(n || 0).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });"
       # a thing counted is a whole number by the week, rounded down as the list to send rounds it; under one it keeps its decimal
       "const qty = (n, unit) => { const s = F.shown(n), v = unit && F.counted(unit) && s >= 1 ? F.sendShown(n, unit) : s; return v ? v.toLocaleString('en-US', { maximumFractionDigits: v < 10 ? 1 : 0 }) : ''; };"
       # a season's amount as F.amount says it: a thing sold singly reads "each" after its count
       "const said = el => (txt(el) || '').replace(/ each$/, '');"
       "const cash = n => n >= 1 ? money(n) : '';"
       "const parse = t => +String(t || '').replace(/[$,]/g, '') || 0;"
       # the columns the table shows, read from its head, and each row's cells by column
       "const table = () => { const t = hook('fc-table'); if (!t) return null; const cols = [...t.querySelectorAll('thead th[data-col]')].map(th => th.dataset.col);"
       " const rows = [...t.querySelectorAll('tbody tr.np-fc-row')].map(tr => ({ crop: tr.dataset.crop, thing: tr.dataset.thing || '', season: said(tr.querySelector('.np-fc-total')), cells: [...tr.querySelectorAll('td.np-fc-c')].map(td => td.textContent), titles: [...tr.querySelectorAll('td.np-fc-c')].map(td => td.title) }));"
       " const heads = [...t.querySelectorAll('thead th[data-col]')]; return { measure: t.dataset.measure, fit: t.dataset.fit, cols, rows, sums: hooks('fc-kind-total', t).map(tr => ({ group: tr.dataset.group, season: said(tr.querySelector('.np-fc-total')), cells: [...tr.querySelectorAll('td.np-fc-c')].map(td => td.textContent) })),"
       "  weeks: heads.map(th => th.title.split(': ').pop().split(', ')[0].replace(/^\\$0$/, '')), season: txt(hook('fc-season-total', t)) }; };"
       # what the forecast says the table should hold, for the columns it shows (the week that starts on each column's key)
       "const want = (m, cols, rows, dollars) => { const at = new Map(F.periods(m, 'week').map(c => [c.key, c])), list = m.rows.filter(r => r.total > 0);"
       " return { rows: rows.map(r => { const row = list.find(x => x.cropId === r.crop && (x.thing || '') === r.thing); if (!row) return null; const series = dollars ? row.value : row.days;"
       "  return { season: dollars ? money(row.worth) : F.amount(row.total, row.unit, row.group), cells: cols.map(k => { const c = at.get(k); const v = c ? F.sum(series, c.i0, c.i1) : NaN; return dollars ? cash(v) : qty(v, row.unit); }), full: cols.map(k => { const c = at.get(k); return c ? (dollars ? money(F.sum(row.value, c.i0, c.i1)) : F.amount(F.sum(row.days, c.i0, c.i1), row.unit, row.group)) : ''; }) }; }),"
       "  weeks: cols.map(k => { const c = at.get(k); return cash(list.reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0)); }), season: money(list.reduce((n, r) => n + r.worth, 0)), worth: list.reduce((n, r) => n + r.worth, 0) }; };"
       "const seen = el => !!el && el.offsetParent !== null;")
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path="/usr/bin/google-chrome", args=["--no-sandbox"])
    ctx = browser.new_context(viewport={"width": WIDTH, "height": 900}, color_scheme="light")
    ctx.grant_permissions(["clipboard-read", "clipboard-write"])
    page = ctx.new_page()
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" and "fonts.g" not in m.text and "ERR_" not in m.text and "Failed to load resource" not in m.text else None)
    page.goto(url); page.wait_for_function("window.LRFApp && LRFApp.state.ready"); page.wait_for_timeout(900)
    def load_farm(pg):
        """The built site opens on its sample: every window that needs the farm loads it from the backup."""
        if not (backup and pg.evaluate("LRFApp.isSample()")): return
        pg.set_input_files("#importFile", backup); pg.wait_for_timeout(400)
        if pg.locator("dialog[open] .btn.primary").count(): pg.locator("dialog[open] .btn.primary").click()
        pg.wait_for_function("LRFApp.state.plan.plantings.length > 600 && !LRFApp.isSample()", timeout=60000); pg.wait_for_timeout(1500)
    load_farm(page)
    page.evaluate("LRFApp.state.undo.length = 0")
    class Missing(dict):
        """What a reading gives when the thing read is not on the page: false, equal to nothing, so the named line fails and the check goes on."""
        def __getitem__(self, k): return Missing()
        def get(self, k, d=None): return Missing() if d is None else d
        def __bool__(self): return False
        def __eq__(self, o): return False
        def __ne__(self, o): return True
        def __hash__(self): return 0
        def __iter__(self): return iter(())
        def __len__(self): return 0
        def __contains__(self, k): return False
        def __lt__(self, o): return False
        __gt__ = __le__ = __ge__ = __lt__
        def __str__(self): return "(not there)"
    def soft(v):
        if v is None: return Missing()
        if isinstance(v, dict): return type("Soft", (dict,), {"__getitem__": lambda s, k: dict.get(s, k, Missing()), "get": lambda s, k, d=None: dict.get(s, k, Missing() if d is None else d)})({k: soft(x) for k, x in v.items()})
        if isinstance(v, list): return [soft(x) for x in v]
        return v
    def js(body, arg=None):
        try: return soft(page.evaluate("(arg) => { " + PRE + " " + body + " }", arg))
        except Exception as e: errors.append(str(e)[:200]); return Missing()
    wait = lambda ms=300: page.wait_for_timeout(ms)
    def has(sel): return page.locator(sel).count() > 0 and page.locator(sel).first.is_visible()
    def click(sel, ms=400):
        if page.locator(f".np-fc-menu {sel}").count() and not has(sel):
            try: shown(page, sel, ms); return True
            except Exception: return False
        if not has(sel): wait(100); return False
        try: page.locator(sel).first.click(timeout=4000)
        except Exception: return False
        wait(ms); return True
    def shot(name):
        try: page.screenshot(path=str(shots / f"forecast-{name}-{WIDTH}.png"))
        except Exception: pass
    def settle_dialogs():
        for _ in range(3):
            if has("dialog[open] .btn.primary"): click("dialog[open] .btn.primary", 700)

    # ══ the page ══
    go(page, 'harvest'); wait(900)
    check("the page opens on the whole season", js("return { fit: table().fit, pressed: hook('fc-season-btn').getAttribute('aria-pressed') };") == {"fit": "season", "pressed": "true"})
    click('[data-hv-grain="week"]', 600)   # the checks from here read each week's figure in full
    page.evaluate("LRFApp.setDate(new Date(LRFApp.planYear(), 6, 14))"); wait(400)
    frame = js("""const wrap = $('hvWrap'), help = hook('fc-help'), paras = [...wrap.querySelectorAll('p')].filter(p => seen(p) && !p.closest('table'));
      return { title: txt(hook('fc-title')), want: S.date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }), help: seen(help), paras: paras.map(txt), leadSeen: seen(hook('fc-lead')) };""")
    check("the page is headed by its date, with “?” in the head and no paragraph standing over the table", frame["title"] == frame["want"] and frame["help"] and frame["paras"] == [] and not frame["leadSeen"], frame)
    figs = js("""const m = HV.model(), wk = (i => F.periods(m, 'week', i, i)[0])(m.index(S.date)), all = F.glance(m, 0, m.days - 1), line = hook('fc-figs');
      const kinds = hooks('fc-fig', line).filter(e => e.dataset.fig === 'kind').map(e => [e.dataset.kind, txt(e.querySelector('b'))]);
      const weeks = F.periods(m, 'week').map(c => ({ c, worth: m.rows.reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0) })), best = weeks.reduce((a, b) => (b.worth > a.worth ? b : a));
      return { season: txt(line.querySelector('[data-fig="season"] b')), wantSeason: money(m.rows.reduce((n, r) => n + r.worth, 0)),
        kinds, wantKinds: F.GROUPS.map(([k]) => [k, m.rows.filter(r => r.group === k).reduce((n, r) => n + r.worth, 0)]).filter(x => x[1] >= 1).map(([k, v]) => [k, money(v)]),
        week: money(weeks.find(x => x.c.key === wk.key).worth), peak: `${LRFUI.day(best.c.start)}, ${money(best.worth)}`, trays: Number(F.shown(all.trays)).toLocaleString('en-US'), stems: Number(F.shown(all.stems)).toLocaleString('en-US'),
        hill: (() => { const el = hook('fc-hill'), view = el.querySelector('.np-land-view').getBoundingClientRect(), dot = el.querySelector('.np-land-stems circle').getBoundingClientRect(), ths = [...hook('fc-table').querySelectorAll('thead th[data-col]')].map(th => [th.dataset.col, th.getBoundingClientRect()]);
          const x = (dot.left + dot.right) / 2, at = ths.find(([, r]) => x >= r.left && x < r.right); return { over: at && at[0], best: best.c.key, figure: txt(el.querySelector('.np-land-pin')), wantFigure: best.worth, sheets: [...el.querySelectorAll('.np-land-edge')].length, spans: [view.left - ths[0][1].left, view.right - ths[ths.length - 1][1].right].map(Math.round) }; })(), weeks: Object.fromEntries(weeks.map(x => [x.c.key, x.worth])) };""")
    check("projected revenue leads with each kind's under it, and both are the forecast's own", figs["season"] == figs["wantSeason"] and len(figs["kinds"]) >= 2 and figs["kinds"] == figs["wantKinds"], figs)
    hill = figs["hill"]
    check("over the weeks lies the season's revenue as a hill, a layer a kind, its mark over the fullest week with that week's dollars", hill["over"] == hill["best"] and hill["figure"].startswith("$") and abs(float(hill["figure"].strip("$k")) * (1000 if "k" in hill["figure"] else 1) - hill["wantFigure"]) < 100 and hill["sheets"] == len(figs["kinds"]) and all(abs(x) <= 1 for x in hill["spans"]), hill)
    click('[data-hook="fc-help"]', 400)
    hint = js("const t = hook('fc-help-text'), d = t && (t.closest('.hint') || t.parentElement); return t ? { paras: [...t.querySelectorAll('p')].map(p => p.innerText.trim()), seen: seen(t), text: d.textContent.replace(/\\s+/g, ' ') } : null;")
    check("“?” says how the forecast is worked out in the glossary's words, word for word", hint["seen"] and list(hint["paras"])[:5] == HELP, {"got": hint["paras"], "want": HELP})
    check("and it says “days to harvest”, never DTM", "Days to harvest" in str(hint["text"]) and "DTM" not in str(hint["text"]), hint["text"])
    check("and under them the figures behind the page: the week in hand's revenue, the peak week, and the season's trays and stems", all(str(figs[k]) in str(hint["text"]) for k in ("week", "peak", "trays", "stems")), {"text": hint["text"], "want": [figs[k] for k in ("week", "peak", "trays", "stems")]})
    shot("help")
    page.keyboard.press("Escape"); wait(200)
    note = js("const n = hooks('fc-doubt').find(e => e.dataset.doubt === 'prices'); return n ? { text: txt(n), seen: seen(n), title: n.title } : null;")
    check("prices from the library that nobody has looked at are said beside the total, with what rests on them", note["seen"] and "to confirm" in str(note["text"]) and "$" in str(note["title"]), note)
    was_week = js("return txt($('hvWeek'));"); click("#hvNext", 500)
    step = js("const m = HV.model(), i = m.index(S.date), wk = F.periods(m, 'week', i, i)[0], th = hook('fc-table').querySelector('thead th[data-now]'); return { week: txt($('hvWeek')), want: `Week of ${LRFUI.day(wk.start)}`, now: th && th.dataset.col, key: wk.key, season: txt(hook('fc-figs').querySelector('[data-fig=\"season\"] b')) };")
    check("› moves the week and its mark with it; projected revenue stays", step["week"] == step["want"] != was_week and step["now"] == step["key"] and step["season"] == figs["season"], step)
    click("#hvPrev", 500)

    # ══ amounts, week by week: every crop and every week against the forecast worked out afresh ══
    click('[data-hv-grain="week"]', 600); click('[data-hook="fc-measure"] [data-measure="amounts"]', 600)
    a = js("const t = table(), w = want(fresh(HV.use()), t.cols, t.rows, false); return { t, w };")
    bad = [i for i, (r, w) in enumerate(zip(a["t"]["rows"], a["w"]["rows"])) if not w or r["cells"] != w["cells"] or r["season"] != w["season"]]
    check("in amounts every crop's figure for every week, and its season, is the forecast's", a["t"]["measure"] == "amounts" and len(a["t"]["rows"]) > 10 and len(a["t"]["cols"]) > 10 and bad == [], {"bad": bad[:3], "row": a["t"]["rows"][bad[0]] if bad else None, "want": a["w"]["rows"][bad[0]] if bad else None})
    check("and a touch on the weeks gives each week's worth, and the lead the season's, in dollars", a["t"]["weeks"] == a["w"]["weeks"] and any(a["t"]["weeks"]) and a["t"]["season"] == a["w"]["season"], {"weeks": a["t"]["weeks"][:8], "want": a["w"]["weeks"][:8], "season": [a["t"]["season"], a["w"]["season"]]})

    # ══ dollars ══
    click('[data-hook="fc-measure"] [data-measure="dollars"]', 700)
    d = js("const t = table(), m = fresh(HV.use()), w = want(m, t.cols, t.rows, true); const kinds = F.GROUPS.map(([g]) => ({ group: g, worth: m.rows.filter(r => r.total > 0 && r.group === g).reduce((n, r) => n + r.worth, 0), n: m.rows.filter(r => r.total > 0 && r.group === g).length })).filter(k => k.n); return { t, w, kinds: kinds.map(k => ({ group: k.group, season: money(k.worth) })) };")
    bad = [i for i, (r, w) in enumerate(zip(d["t"]["rows"], d["w"]["rows"])) if not w or r["cells"] != w["cells"] or r["season"] != w["season"]]
    check("in dollars every crop's worth for every week, and its season's, is the forecast's", d["t"]["measure"] == "dollars" and len(d["t"]["rows"]) == len(a["t"]["rows"]) and bad == [], {"bad": bad[:3], "row": d["t"]["rows"][bad[0]] if bad else None, "want": d["w"]["rows"][bad[0]] if bad else None})
    rows_sum = sum(parse(r["season"]) for r in d["t"]["rows"]) if d["t"]["rows"] else -1
    week_sum = sum(parse(x) for x in d["t"]["weeks"]) if d["t"]["weeks"] else -1
    ncols = len(d["t"]["cols"]) if d["t"]["cols"] else 0
    season = parse(d["t"]["season"])
    check("the season's total is the sum of the crops' seasons, and of the weeks' worth (within the rounding of whole dollars)", season > 0 and abs(season - rows_sum) <= len(d["t"]["rows"]) * 0.5 + 1 and abs(season - week_sum) <= ncols * 1.0 + 1 and d["t"]["season"] == d["w"]["season"], {"season": season, "rows": rows_sum, "weeks": week_sum})
    check("in dollars each kind has a line of its own totals, its season the sum of its crops'", [{"group": s["group"], "season": s["season"]} for s in d["t"]["sums"]] == list(d["kinds"]) and len(d["kinds"]) >= 2, {"sums": [[s["group"], s["season"]] for s in d["t"]["sums"]], "want": d["kinds"]})
    shot("dollars")

    # ══ the whole season at one press ══
    click('[data-hook="fc-season-btn"]', 900)
    f = js("""const sc = hook('fc-scroll'), t = table(), m = fresh(HV.use()), s = F.season(m), weeks = s ? F.periods(m, 'week', s.i0, s.i1).map(c => c.key) : [], tbl = hook('fc-table');
      const over = [...tbl.querySelectorAll('td.np-fc-c:not([data-long]), td.np-fc-total, tfoot td:not(.np-fc-name)')].filter(td => td.scrollWidth > td.clientWidth + 1 && getComputedStyle(td).color !== 'rgba(0, 0, 0, 0)').length;
      const w = want(m, t.cols, t.rows, true), titles = t.rows.every((r, i) => w.rows[i] && r.titles.every((x, k) => !r.cells[k] || x.endsWith(': ' + w.rows[i].full[k])));
      return { pressed: hook('fc-season-btn').getAttribute('aria-pressed'), fit: t.fit, cols: t.cols, weeks, side: Math.round(sc.scrollWidth - sc.clientWidth), page: Math.round(document.documentElement.scrollWidth - innerWidth), right: Math.round(tbl.getBoundingClientRect().right - innerWidth), over, titles, season: t.season, figure: txt(hook('fc-figs').querySelector('[data-fig="season"] b')), cells: t.rows.length };""")
    check(f"“Whole season” shows every week of the season and no other, at {WIDTH} wide", f["pressed"] == "true" and f["fit"] == "season" and len(f["weeks"]) > 10 and f["cols"] == f["weeks"], {"cols": len(f["cols"]), "weeks": len(f["weeks"]), "fit": f["fit"]})
    check(f"and it fits the window at {WIDTH} wide: nothing to scroll sideways, in the table or the page", f["side"] <= 0 and f["page"] <= 0 and f["right"] <= 0, f)
    check("no figure spills out of its cell, and each cell's full figure is the forecast's", f["over"] == 0 and f["titles"] and f["cells"] > 10, f)
    # what a fitted cell says: "1.2k" rounded down from the figure itself, whatever it rounds to as a whole dollar
    tf = js("""const T = HV.tight, t = table(), m = fresh(HV.use()), at = new Map(F.periods(m, 'week').map(c => [c.key, c])), list = m.rows.filter(r => r.total > 0), bad = [];
      t.rows.forEach(r => { const row = list.find(x => x.cropId === r.crop && (x.thing || '') === r.thing); t.cols.forEach((k, i) => { const c = at.get(k), v = F.sum(row.value, c.i0, c.i1), want = T(cash(v), v); if (r.cells[i] !== want) bad.push([r.crop, k, r.cells[i], want]); }); });
      return { bad: bad.slice(0, 4), edges: [T(money(1299.6), 1299.6), T(money(9999.7), 9999.7), T(money(10999.5), 10999.5), T(money(1000), 1000), T(money(640.2), 640.2), T(qty(12.5), F.shown(12.5))] };""")
    check("each fitted dollar figure is “1.2k” rounded down from the figure itself, never from the whole dollar it rounds to", tf["bad"] == [] and tf["edges"] == ["1.2k", "9.9k", "10k", "1k", "640", "12"], tf)
    # and a figure made to stand just under a boundary: a crop's price set so that one week of it is worth $1,299.5 to $1,300
    u1 = js("return S.undo.length;")
    bd = js("""const m = fresh(HV.use()), t = table(), at = new Map(F.periods(m, 'week').map(c => [c.key, c]));
      for (const r of t.rows) { const row = m.rows.find(x => x.cropId === r.crop && (x.thing || '') === r.thing); if (!row || row.thing || !row.plantings.length || row.plantings.some(x => x.personal || x.price !== row.plantings[0].price) || !(row.plantings[0].price > 0)) continue;
        for (const k of t.cols) { const c = at.get(k), q = F.sum(row.days, c.i0, c.i1); if (q > 3 && q < 40) { const price = Math.ceil(1299.6 / q * 100) / 100; A.setSell(row.cropId, { price }, 'a price for the check'); return { crop: row.cropId, key: k, price }; } } }
      return null;""")
    wait(900); settle_dialogs()
    bv = js("""if (!arg.crop) return null; const m = fresh(HV.use()), row = m.rows.find(x => x.cropId === arg.crop && !x.thing), c = F.periods(m, 'week').find(c => c.key === arg.key), t = table(), i = t.cols.indexOf(arg.key), r = t.rows.find(r => r.crop === arg.crop && !r.thing);
      return { v: F.sum(row.value, c.i0, c.i1), text: r && i >= 0 ? r.cells[i] : null, fit: t.fit };""", bd or {})
    check("a week worth just under $1,300 reads “1.2k” in the whole season, not “1.3k”", bd and bv and bv["fit"] == "season" and 1299.5 <= bv["v"] < 1300 and bv["text"] == "1.2k", [bd, bv])
    if js("return S.undo.length;") > u1: js("A.undo(); return 1;"); wait(800)
    check("its corner is the season's total, the same as the Season figure at the top", f["season"] == f["figure"] and parse(f["season"]) > 0, [f["season"], f["figure"]])
    shot("whole-season")
    click('[data-hook="fc-measure"] [data-measure="amounts"]', 700)
    fa = js("const sc = hook('fc-scroll'), t = table(), w = want(fresh(HV.use()), t.cols, t.rows, false); return { side: Math.round(sc.scrollWidth - sc.clientWidth), titles: t.rows.every((r, i) => w.rows[i] && r.titles.every((x, k) => !r.cells[k] || x.endsWith(': ' + w.rows[i].full[k]))), fit: t.fit };")
    check("in amounts too the whole season fits, and each cell's full figure is the forecast's", fa["fit"] == "season" and fa["side"] <= 0 and fa["titles"], fa)
    shot("whole-season-amounts")
    # a figure that stands for a run of weeks may lie over the next of the run (data-long). A narrow window: the columns are too narrow for any figure; the season still fits, and no figure spills (the cells keep their shade)
    page.set_viewport_size({"width": 960, "height": 900}); wait(900)
    nw = js("""const sc = hook('fc-scroll'), tbl = hook('fc-table'), cells = [...tbl.querySelectorAll('td.np-fc-c:not([data-zero]):not([data-long])')];
      const shown = cells.filter(td => td.scrollWidth > td.clientWidth + 1 && getComputedStyle(td).color !== 'rgba(0, 0, 0, 0)').length;
      return { side: Math.round(sc.scrollWidth - sc.clientWidth), page: Math.round(document.documentElement.scrollWidth - innerWidth), spilled: shown, titled: cells.every(td => /: \\S/.test(td.title)), n: cells.length, cols: tbl.querySelectorAll('thead th[data-col]').length };""")
    check("made narrow (960 wide), the whole season still fits its table with nothing to scroll sideways; a figure that cannot fit keeps its shade and gives itself under the pointer", nw["side"] <= 0 and nw["spilled"] == 0 and nw["titled"] and nw["n"] > 50 and nw["cols"] == len(f["weeks"]), nw)
    page.set_viewport_size({"width": WIDTH, "height": 900}); wait(900)
    click('[data-hv-grain="week"]', 700)
    back = js("const t = table(); return { fit: t.fit, pressed: hook('fc-season-btn').getAttribute('aria-pressed') };")
    check("Weeks takes the page back from the whole season", back["fit"] == "" and back["pressed"] == "false", back)

    # ══ weeks with none: on top, and a press opens Successions on that crop and those weeks ══
    GAPS = """const m = HV.model('commercial'), again = new Set(LRFSuccession.candidates(S.engine, false).map(c => c.id)), today = A.today();
      const short = m.rows.filter(r => r.group !== 'micro' && r.total > 1e-9 && again.has(r.cropId)).map(r => ({ key: r.cropId + '|' + (r.thing || ''), gaps: LRFSuccession.emptyWeeks(S.engine, m, r).filter(g => E.d2s(g.to) >= today) })).filter(x => x.gaps.length);
      const rows = [...hook('fc-table').querySelectorAll('tbody tr.np-fc-row')], none = rows.filter(r => 'none' in r.dataset);
      return { want: short.map(x => x.key).sort(), got: none.map(r => r.dataset.crop + '|' + (r.dataset.thing || '')).sort(), top: rows.slice(0, none.length).every(r => 'none' in r.dataset), first: none.length ? none[0].dataset.crop : null, from: Object.fromEntries(short.map(x => [x.key, E.d2s(x.gaps[0].from)])) };"""
    gp = js(GAPS)
    check("the crops with three weeks or more of none still to come stand on top, those and no other", len(gp["want"]) > 2 and gp["got"] == gp["want"] and gp["top"], gp)
    clash = js("""const over = (a, b) => a && b && a.right > b.left + 0.5 && b.right > a.left + 0.5, box = x => x && x.getBoundingClientRect();
      return hooks('fc-more').filter(b => over(box(b), box(b.closest('tr').querySelector('.np-fc-by')))).length;""")
    check("a row's dots never lie over its sowing day", clash == 0, clash)
    steps0 = js("return S.undo.length;")
    for what, sel in (("its name", '[data-hook="fc-name"]'), ("an empty week", 'td[data-gap]')):
        page.locator(f'[data-hook="fc-table"] tr[data-none] {sel}').first.click(); wait(900)
        to = js("const D = LRFSuccessions.state.D; return { view: (S.view === 'map' && LRFMapPage.acts().mode() === 'succession' ? 'succession' : S.view), crop: D.cropId, by: D.by, from: D.from, undo: S.undo.length };")
        check(f"a press on {what} opens Successions on that crop, to an amount a week, from the first week with none, and plants nothing", to["view"] == "succession" and to["crop"] == gp["first"] and to["by"] == "amount" and to["from"] == gp["from"].get(str(gp["first"]) + "|") and to["undo"] == steps0, [to, gp["first"], gp["from"]])
        go(page, "harvest"); wait(600)
    page.locator('[data-hook="fc-table"] tr[data-none] [data-hook="fc-more"]').first.click(); wait(250)
    click('[data-hook="fc-gap-openings"]', 600)
    check("under its dots, Openings that fit lists the open beds for that crop", js("return !!document.querySelector('[data-hook=\"openings-row\"], [data-hook=\"openings-empty\"]');"))
    click('[data-hook="openings-done"]', 300)
    # the page is drawn again by itself once the days to sow by are worked out, and that may fall behind an open window
    page.locator('[data-hook="fc-more-menu"]').focus()
    js("document.getElementById('hvBuyers').click(); return 1;"); wait(150)
    js("HV.render(); return 1;"); page.keyboard.press("Escape"); wait(150)
    after = js("return { open: !!document.querySelector('dialog[open]'), focus: document.activeElement.dataset.hook };")
    js("HV.render(); return 1;")
    check("drawn again behind a window, or under the focus, the page gives the focus back to the same key", after == {"open": False, "focus": "fc-more-menu"} and js("return document.activeElement.dataset.hook;") == "fc-more-menu", after)
    # left empty on purpose: the gap is asked for no more, in the plan as on the page; Undo, or the same dots, bring it back
    NONE = "return { gaps: [...hook('fc-table').querySelectorAll('tr[data-none]')].filter(r => r.dataset.crop === arg).reduce((n, r) => n + r.querySelectorAll('td[data-gap]').length, 0), kept: Object.keys((S.plan.lrfNext || {}).gapsHidden || {}), record: 'gapsHidden' in (S.plan.lrfNext || {}), plantings: S.plan.plantings.length };"
    dots = lambda: (page.locator(f'[data-hook="fc-table"] tr.np-fc-row[data-crop="{gp["first"]}"] [data-hook="fc-more"]').first.click(), wait(250))
    n0 = js(NONE, gp["first"]); dots(); click('[data-hook="fc-gap-hide"]', 900); n1 = js(NONE, gp["first"])
    js("A.undo(); return 1;"); wait(900); n2 = js(NONE, gp["first"])
    dots(); click('[data-hook="fc-gap-hide"]', 900); dots(); click('[data-hook="fc-gap-show"]', 900); n3 = js(NONE, gp["first"])
    check("weeks left empty on purpose leave the list and are kept in the plan; Undo and Show weeks left empty bring them back, and the emptied record stays for the other device to read",
          n0["gaps"] > n1["gaps"] and len(n1["kept"]) == 1 and [n["gaps"] for n in (n2, n3)] == [n0["gaps"]] * 2 and not n2["kept"] and not n3["kept"] and n2["record"] and n3["record"] and n0["plantings"] == n1["plantings"], [n0, n1, n2, n3])

    # ══ a figure's popup: a row a planting, with how each is picked as a tag ══
    # a figure of a crop that some planting carries a window of its own for, if the plan has one; else the figure with the most plantings
    sub = js("""const m = HV.model(), eng = S.engine, t = table(), at = new Map(F.periods(m, 'week').map(c => [c.key, c]));
      const owns = o => !!o && (o.harvestMode === 'season' || o.harvestMode === 'window' || (o.hw != null && o.hw !== '' && Number.isFinite(+o.hw) && +o.hw >= 0));
      const follows = p => { const v = eng.variety(p.varietyId), b = eng.bedOf(p.bedId); return !owns(p) && !p.harvestEnd && !(v && v.cropId === p.cropId && owns(v)) && !!b && !eng.isRack(b); };
      let best = null;
      t.rows.forEach((r, ri) => { const row = m.rows.find(x => x.cropId === r.crop && (x.thing || '') === r.thing); t.cols.forEach((k, ci) => { const c = at.get(k); if (!row || !c) return; const here = row.plantings.filter(x => F.share(x, c.i0, c.i1) > 1e-9);
        const own = here.filter(x => { const b = eng.bedOf(x.p.bedId); return b && !eng.isRack(b) && !follows(x.p); }).length, score = (own && own < here.length ? 1000 : own ? 500 : 0) + here.length; if (here.length && (!best || score > best.score)) best = { ri, ci, score, own, n: here.length }; }); });
      return best;""")
    check("a subject: a figure that comes from more than one planting, one of them with a window of its own", sub and sub["n"] >= 2 and sub["own"] >= 1, sub)
    if sub:
        page.locator('[data-hook="fc-table"] tbody tr.np-fc-row').nth(sub["ri"]).locator("td.np-fc-c").nth(sub["ci"]).click(); wait(600)
    pop = js("""const d = hook('fc-from'); if (!d) return null; const m = HV.model(), eng = S.engine, t = table(), at = new Map(F.periods(m, 'week').map(c => [c.key, c]));
      const tr = [...hook('fc-table').querySelectorAll('tbody tr.np-fc-row')][arg.ri], r = t.rows[arg.ri], row = m.rows.find(x => x.cropId === r.crop && (x.thing || '') === r.thing), c = at.get(t.cols[arg.ci]);
      const owns = o => !!o && (o.harvestMode === 'season' || o.harvestMode === 'window' || (o.hw != null && o.hw !== '' && Number.isFinite(+o.hw) && +o.hw >= 0));
      const follows = p => { const v = eng.variety(p.varietyId), b = eng.bedOf(p.bedId); return !owns(p) && !p.harvestEnd && !(v && v.cropId === p.cropId && owns(v)) && !!b && !eng.isRack(b); };
      const WORD = { weekly: 'Gradually', once: 'Clear', spread: 'On demand' };
      const fresh0 = F.build(eng, { year: A.planYear(), ...(HV.use() !== 'all' ? { use: HV.use() } : {}) }).rows.find(x => x.key === row.key);
      const list = fresh0.plantings.map(x => ({ id: x.p.id, here: F.share(x, c.i0, c.i1), pattern: x.pattern, own: (() => { const b = eng.bedOf(x.p.bedId); return !!b && !eng.isRack(b) && !follows(x.p); })(), variety: (eng.variety(x.p.varietyId) || {}).name || 'No variety chosen', bed: A.bedLabel(eng.bedOf(x.p.bedId), eng), personal: x.personal })).filter(x => x.here > 1e-9).sort((a, b) => b.here - a.here);
      const total = list.reduce((n, x) => n + x.here, 0);
      return { lead: txt(hook('fc-from-lead', d)), wantLead: `${F.amount(total, row.unit, row.group)} to sell · ${list.length} planting${list.length === 1 ? '' : 's'}`,
        rows: hooks('fc-from-row', d).map(li => ({ id: li.dataset.planting, photo: !!li.querySelector('.thumb'), variety: txt(hook('fc-from-variety', li)), bed: txt(hook('fc-from-bed', li)), amount: txt(hook('fc-from-amount', li)), tags: hooks('fc-tag', li).map(x => [x.dataset.tag, txt(x)]) })),
        want: list.map(x => ({ id: x.id, variety: x.variety, bed: x.bed, amount: F.amount(x.here, row.unit, row.group), tags: [['pattern', WORD[x.pattern] || 'On demand'], ...(x.own ? [['own', 'Own window']] : [])].concat(x.personal ? [['personal', 'Personal use']] : []) })) };""", sub or {})
    check("the popup leads with how much and from how many plantings: “5.6 lb to sell · 1 planting”", pop and str(pop["lead"]).startswith(str(pop["wantLead"])), pop and [pop["lead"], pop["wantLead"]])
    got = [{"id": r["id"], "variety": r["variety"], "bed": r["bed"], "amount": r["amount"], "tags": [t for t in r["tags"] if t[0] != "keeps"]} for r in (pop["rows"] if pop else [])]
    check("then a row a planting, largest first, with its photograph, variety, bed and amount, as the forecast has them", pop and len(got) == len(pop["want"]) and len(got) >= 2 and all(r["photo"] for r in pop["rows"]) and [{k: g[k] for k in ("id", "variety", "bed", "amount")} for g in got] == [{k: w[k] for k in ("id", "variety", "bed", "amount")} for w in pop["want"]], {"got": got[:3], "want": (pop["want"] or [])[:3] if pop else None})
    check("each row's tags say how it is picked, in the list's three words, and “Own window” by the card's own rule", pop and [g["tags"] for g in got] == [w["tags"] for w in pop["want"]] and any(["own", "Own window"] in g["tags"] for g in got) and any(["own", "Own window"] not in g["tags"] for g in got), {"got": [g["tags"] for g in got], "want": [w["tags"] for w in (pop["want"] if pop else [])]})
    shot("popup")
    click('[data-hook="fc-from"] .btn.primary', 300)

    # a second subject made here and taken back: the crop with most plantings in beds, of two varieties at least, is set to be picked
    # gradually, and one of its varieties is given a harvest window of its own. Its plantings with a figure of their own are counted
    # on demand all the same, and the variety's are "Own window" by the variety: the tags must say each as the forecast and the card do.
    u0 = js("return S.undo.length;")
    made = js("""const eng = S.engine, m = F.build(eng, { year: A.planYear() });
      const owns = o => !!o && (o.harvestMode === 'season' || o.harvestMode === 'window' || (o.hw != null && o.hw !== '' && Number.isFinite(+o.hw) && +o.hw >= 0));
      const follows = p => { const v = eng.variety(p.varietyId), b = eng.bedOf(p.bedId); return !owns(p) && !p.harvestEnd && !(v && v.cropId === p.cropId && owns(v)) && !!b && !eng.isRack(b); };
      const rows = m.rows.filter(r => !r.thing && r.group === 'produce').map(r => ({ r, f: r.plantings.filter(x => follows(x.p) && x.p.varietyId) })).filter(o => new Set(o.f.map(x => x.p.varietyId)).size >= 2).sort((a, b) => b.f.length - a.f.length);
      if (!rows.length) return null;
      const row = rows[0].r, counts = {}; for (const x of rows[0].f) counts[x.p.varietyId] = (counts[x.p.varietyId] || 0) + 1;
      const vid = Object.entries(counts).sort((a, b) => a[1] - b[1])[0][0], v = eng.variety(vid);
      return { crop: row.cropId, variety: vid, hw: Math.max(7, Math.round(+eng.crop(row.cropId).hw || 30) + 14), v };""")
    if made:
        js("A.setSell(arg.crop, { pattern: 'weekly' }, 'picked gradually, for the check'); return 1;", made); wait(900); settle_dialogs()
        js("A.commit('a variety with a window of its own, for the check', [{ kind: 'variety', before: arg.v, after: { ...arg.v, hw: arg.hw } }]); return 1;", made); wait(900)
    sub2 = js("""const m = HV.model(), eng = S.engine, t = table(), at = new Map(F.periods(m, 'week').map(c => [c.key, c])), ri = t.rows.findIndex(r => r.crop === arg.crop && !r.thing);
      if (ri < 0) return null; const row = m.rows.find(x => x.cropId === arg.crop && !x.thing); let best = null;
      // a planting of the variety that has no window or last day of its own: it is "Own window" by its variety alone
      const own0 = p => (p.harvestMode === 'season' || p.harvestMode === 'window' || (p.hw != null && p.hw !== '' && Number.isFinite(+p.hw) && +p.hw >= 0)) || !!p.harvestEnd;
      t.cols.forEach((k, ci) => { const c = at.get(k); if (!c) return; const here = row.plantings.filter(x => F.share(x, c.i0, c.i1) > 1e-9), mine = here.filter(x => x.p.varietyId === arg.variety && !own0(x.p)).length, kinds = new Set(here.map(x => x.pattern)).size; const score = (mine && mine < here.length ? 100 : 0) + (kinds > 1 ? 50 : 0) + here.length; if (here.length && (!best || score > best.score)) best = { ri, ci, score, mine, n: here.length, kinds, weekly: here.filter(x => x.pattern === 'weekly').length }; });
      return best;""", made or {})
    vown = js("const v = S.engine.variety(arg.variety); return v ? v.hw : null;", made or {})
    check("a second subject, made here: a crop picked gradually, a figure of it from plantings of a variety with a window of its own and of another", made and vown == made["hw"] and sub2 and sub2["mine"] >= 1 and sub2["n"] > sub2["mine"] and sub2["weekly"] >= 1, [made and {k: made[k] for k in ("crop", "hw")}, vown, sub2])
    if sub2:
        page.locator('[data-hook="fc-table"] tbody tr.np-fc-row').nth(sub2["ri"]).locator("td.np-fc-c").nth(sub2["ci"]).click(); wait(600)
    pop2 = js("""const d = hook('fc-from'); if (!d) return null; const m = HV.model(), eng = S.engine, t = table(), at = new Map(F.periods(m, 'week').map(c => [c.key, c])), c = at.get(t.cols[arg.ci]);
      const owns = o => !!o && (o.harvestMode === 'season' || o.harvestMode === 'window' || (o.hw != null && o.hw !== '' && Number.isFinite(+o.hw) && +o.hw >= 0));
      const follows = p => { const v = eng.variety(p.varietyId), b = eng.bedOf(p.bedId); return !owns(p) && !p.harvestEnd && !(v && v.cropId === p.cropId && owns(v)) && !!b && !eng.isRack(b); };
      const WORD = { weekly: 'Gradually', once: 'Clear', spread: 'On demand' }, row = F.build(eng, { year: A.planYear() }).rows.find(x => x.cropId === t.rows[arg.ri].crop && !x.thing);
      const wanted = Object.fromEntries(row.plantings.filter(x => F.share(x, c.i0, c.i1) > 1e-9).map(x => [x.p.id, [['pattern', WORD[x.pattern]], ...((() => { const b = eng.bedOf(x.p.bedId); return b && !eng.isRack(b) && !follows(x.p); })() ? [['own', 'Own window']] : []), ...(x.personal ? [['personal', 'Personal use']] : [])]]));
      const got = Object.fromEntries(hooks('fc-from-row', d).map(li => [li.dataset.planting, hooks('fc-tag', li).map(x => [x.dataset.tag, txt(x)]).filter(x => x[0] !== 'keeps')]));
      return { same: JSON.stringify(Object.keys(got).sort().map(k => [k, got[k]])) === JSON.stringify(Object.keys(wanted).sort().map(k => [k, wanted[k]])), got, want: wanted, words: [...new Set(Object.values(got).flat().filter(x => x[0] === 'pattern').map(x => x[1]))], own: Object.values(got).filter(x => x.some(y => y[0] === 'own')).length, n: Object.keys(got).length };""", sub2 or {})
    check("its tags: Gradually where the planting is picked gradually, On demand where its own figure makes it so, “Own window” for the variety's own window, as the forecast and the card have each", pop2 and pop2["same"] and "Gradually" in pop2["words"] and 0 < pop2["own"] < pop2["n"], pop2)
    click('[data-hook="fc-from"] .btn.primary', 300)
    for _ in range(4):
        if js("return S.undo.length;") > u0: js("A.undo(); return 1;"); wait(500)
    check("and both changes made for it are taken back", js("return S.undo.length;") == u0, u0)

    # a figure in dollars comes only from the plantings that earn it: one of two plantings in a week is marked for personal use, the
    # page shows Everything in dollars, and that week's popup lists the other alone
    u2 = js("return S.undo.length;")
    mix = js("""const m = HV.model(), at = F.periods(m, 'week');
      for (const row of m.rows.filter(r => !r.thing && r.total > 0 && r.worth > 0)) for (const c of at) { const here = row.plantings.filter(x => F.share(x, c.i0, c.i1) > 1e-9 && x.price > 0 && !x.personal); if (here.length >= 2) { A.setUse('planting', [here[0].p.id], 'personal'); return { crop: row.cropId, key: c.key, mine: here[0].p.id }; } }
      return null;""")
    wait(900); settle_dialogs()
    if mix:
        js("HV.setUse('all'); HV.setMeasure('dollars'); return 1;"); wait(700)
        ci = js("return table().cols.indexOf(arg.key);", mix); ri = js("return table().rows.findIndex(r => r.crop === arg.crop && !r.thing);", mix)
        if isinstance(ci, int) and isinstance(ri, int) and ci >= 0 and ri >= 0:
            page.locator('[data-hook="fc-table"] tbody tr.np-fc-row').nth(ri).locator("td.np-fc-c").nth(ci).click(); wait(600)
    dp = js("""const d = hook('fc-from'); if (!d) return null; const m = fresh('all'), row = m.rows.find(x => x.cropId === arg.crop && !x.thing), c = F.periods(m, 'week').find(c => c.key === arg.key);
      const earn = row.plantings.filter(x => F.share(x, c.i0, c.i1) * (x.price || 0) > 1e-9), total = earn.reduce((n, x) => n + F.share(x, c.i0, c.i1), 0), worth = earn.reduce((n, x) => n + F.share(x, c.i0, c.i1) * x.price, 0);
      return { ids: hooks('fc-from-row', d).map(li => li.dataset.planting).sort(), want: earn.map(x => x.p.id).sort(), mine: arg.mine, lead: txt(hook('fc-from-lead', d)), wantLead: `${F.amount(total, row.unit, row.group)} to sell · ${earn.length} planting${earn.length === 1 ? '' : 's'} · ${money(worth)}`, personal: hooks('fc-tag', d).filter(x => x.dataset.tag === 'personal').length };""", mix or {})
    check("in dollars, a figure's popup lists only the plantings that earn it: one marked for personal use that week is not among them", mix and dp and dp["ids"] == dp["want"] and dp["mine"] not in dp["ids"] and len(dp["ids"]) >= 1 and dp["lead"] == dp["wantLead"] and dp["personal"] == 0, dp)
    js("const d = document.querySelector('dialog[open]'); if (d) { d.close(); d.remove(); } HV.setMeasure('amounts'); return 1;"); wait(400)
    for _ in range(3):
        if js("return S.undo.length;") > u2: js("A.undo(); return 1;"); wait(600)

    # ══ the list to send: things counted in whole numbers, and "each" ══
    click("#hvShareBtn", 600)
    if has("#hvShareRange"): page.select_option("#hvShareRange", "months"); wait(400)
    ls = js("""const m = HV.model('commercial'), s = F.season(m), cols = F.periods(m, 'month', s.i0, s.i1), text = $('hvSheet').textContent, lines = text.split('\\n');
      const wanted = []; let at = -1;
      for (const c of cols) { at = lines.findIndex((l, i) => i > at && l === F.MONTHS[c.start.getMonth()] + ' ' + m.year); const end = lines.findIndex((l, i) => i > at && l === '');
        for (const row of m.rows) { const q = F.sum(row.days, c.i0, c.i1), whole = F.counted(row.unit) ? Math.floor(q + 1e-6) : F.shown(q); if (!(whole > 0)) continue; const line = '    ' + row.name + ': ' + F.sendAmount(q, row.unit, row.group); wanted.push({ line, there: lines.slice(at, end < 0 ? undefined : end).includes(line), counted: F.counted(row.unit), each: row.unit === 'each' && row.group !== 'flower' }); } }
      const items = lines.filter(l => /^    \\S.*: /.test(l)), amounts = items.map(l => l.slice(l.lastIndexOf(': ') + 2));
      return { want: wanted.length, missing: wanted.filter(w => !w.there).slice(0, 4), counted: wanted.filter(w => w.counted).length, each: wanted.filter(w => w.each).length,
        fractions: items.filter(l => { const u = l.slice(l.lastIndexOf(': ') + 2).split(' ').slice(1).join(' '); return /\\./.test(l.slice(l.lastIndexOf(': ') + 2).split(' ')[0]) && !/^(lb|oz|kg|g|bu)$/.test(u); }).slice(0, 4),
        bare: amounts.filter(x => !/^[\\d.,]+ \\S/.test(x)).slice(0, 4), eachSaid: items.filter(l => / each$/.test(l)).length };""")
    check("the list to send has every crop of every month in its own words, the forecast's amount", ls["want"] > 5 and ls["missing"] == [], ls)
    check("things counted are whole numbers there, and a thing sold singly says “each”", ls["counted"] > 0 and ls["fractions"] == [] and ls["bare"] == [] and ls["each"] > 0 and ls["eachSaid"] >= ls["each"], ls)
    shot("list")
    # Check the actual download button, not only the formatter, with the options growers use.
    def download_rows():
        try:
            with page.expect_download(timeout=20000) as dl: page.click("#hvCsv")
            with open(dl.value.path(), encoding="utf-8", newline="") as f: return list(csv.reader(f))
        except Exception as e: errors.append("spreadsheet: " + str(e)[:160]); return []
    cs = js("""const m = HV.model('commercial'), s = F.season(m), cols = F.periods(m, 'month', s.i0, s.i1), [head, ...rows] = arg, expected = [];
      for (const row of m.rows) {
        const amounts = cols.map(c => { const q = F.sum(row.days, c.i0, c.i1); return F.counted(row.unit) ? Math.floor(q + 1e-6) : F.shown(q); });
        if (amounts.some(q => q > 0)) expected.push([row.name, 'All', row.unit, ...amounts]);
      }
      return { same: JSON.stringify(rows.map(r => [...r.slice(1, 4), ...r.slice(4).map(Number)])) === JSON.stringify(expected),
        head: !!head && JSON.stringify(head) === JSON.stringify(['Kind', 'Crop', 'Variety', 'Unit', ...cols.map(c => F.MONTHS[c.start.getMonth()] + ' ' + m.year)]),
        seen: [expected.some(r => F.counted(r[2])), expected.some(r => !F.counted(r[2]))] };""", download_rows())
    check("its spreadsheet contains the reviewed months and quantities, rounded down as in the text, and no extra totals or varieties", cs["same"] and cs["head"] and all(cs["seen"]), cs)

    page.select_option("#hvShareKind", "flower")
    flowers = js("""const m = HV.model('commercial'), s = F.season(m), cols = F.periods(m, 'month', s.i0, s.i1), [head, ...rows] = arg, expected = [];
      const periods = $('hvSheet').textContent.split('\\n\\n').slice(1, -1);
      const lines = cols.map(() => []);
      for (const row of m.rows.filter(r => r.group === 'flower')) {
        const amounts = cols.map((c, i) => {
          const qty = F.sum(row.days, c.i0, c.i1), amount = F.sendShown(qty, row.unit);
          if (amount > 0) lines[i].push('    ' + row.name + ': ' + F.sendAmount(qty, row.unit, row.group));
          return String(amount);
        });
        if (amounts.some(q => Number(q) > 0)) expected.push(['Flowers', row.name, 'All', row.unit, ...amounts]);
      }
      return { seen: expected.length, rows: JSON.stringify(rows) === JSON.stringify(expected),
        text: JSON.stringify(periods.map(p => p.split('\\n').filter(l => l.startsWith('    ')))) === JSON.stringify(lines),
        dates: JSON.stringify(head) === JSON.stringify(['Kind', 'Crop', 'Variety', 'Unit', ...cols.map(c => F.MONTHS[c.start.getMonth()] + ' ' + m.year)]) };""", download_rows())
    check("the Flowers-only download and preview contain the same commercial flower amounts in each reviewed month, with varieties and prices off",
          flowers["seen"] > 0 and flowers["rows"] and flowers["text"] and flowers["dates"], flowers)

    page.check("#hvShareVar"); page.check("#hvSharePrice")
    detailed = js("""const m = HV.model('commercial'), s = F.season(m), cols = F.periods(m, 'month', s.i0, s.i1), [head, ...rows] = arg, text = $('hvSheet').textContent;
      const named = rows.filter(r => r[2] !== 'All');
      const checked = rows.filter(r => r[2] === 'All').flatMap(r => {
        const row = m.rows.find(x => x.group === 'flower' && x.name === r[1] && x.unit === r[3]);
        return cols.map((c, i) => {
          const q = row ? F.sum(row.days, c.i0, c.i1) : 0, w = row ? F.sum(row.value, c.i0, c.i1) : 0;
          const price = F.sendShown(q, r[3]) && w > 0 ? (w / q).toFixed(2) : '';
          const col = 4 + i * 2;
          return { price, ok: Number(r[col]) === F.sendShown(q, r[3]) && r[col + 1] === price };
        });
      });
      return { named: named.length, priced: checked.filter(r => r.price).length, ok: rows.every(r => r[0] === 'Flowers') && checked.every(r => r.ok)
        && named.every(r => text.includes('      ' + r[2] + ': ') && r.slice(4).every((v, i) => i % 2 === 0 || v === ''))
        && !!head && head.length === 4 + cols.length * 2 && head.slice(4).every((h, i) => i % 2 === 0 || h.endsWith(' unit price (USD)')) };""", download_rows())
    check("with varieties and prices on, the Flowers-only download names the varieties in the preview and prices the same periods", detailed["named"] > 0 and detailed["priced"] > 0 and detailed["ok"], detailed)

    page.select_option("#hvShareKind", ""); page.uncheck("#hvSharePrice"); wait(200)
    real_vars = js("""const m = HV.model('commercial'), s = F.season(m), cols = F.periods(m, 'month', s.i0, s.i1), [, ...rows] = arg, text = $('hvSheet').textContent;
      const rawText = F.text(m, cols, { farm: A.state.plan.settings.farm || 'Farm', grain: 'month', varieties: true, prices: false });
      const rawCsv = F.csv(m, cols, { farm: A.state.plan.settings.farm || 'Farm', grain: 'month', varieties: true, prices: false });
      const mixed = m.rows.filter(r => r.varieties.some(v => v.id) && r.varieties.some(v => !v.id) && cols.some(c => F.sendShown(F.sum(r.varieties.find(v => !v.id).days, c.i0, c.i1), r.unit) > 0));
      const sameTotals = rows.filter(r => r[2] === 'All').every(r => {
        const cropRows = rows.filter(x => x[0] === r[0] && x[1] === r[1] && x[3] === r[3] && x[2] !== 'All');
        const row = m.rows.find(x => x.name === r[1] && x.unit === r[3]);
        if (!row) return false;
        return cols.every((c, i) => {
          const allAmt = Number(r[4 + i]);
          if (allAmt !== F.sendShown(F.sum(row.days, c.i0, c.i1), row.unit)) return false;
          if (!cropRows.length) return true;
          const shownSum = cropRows.reduce((n, cr) => n + (cr[4 + i] === '' ? 0 : Number(cr[4 + i])), 0);
          const rawListed = row.varieties.map(v => ({ id: v.id, q: F.sum(v.days, c.i0, c.i1) })).filter(v => F.shown(v.q) > 0);
          const breakdown = rawListed.length > 1 || (rawListed.length === 1 && rawListed[0].id);
          const rawSum = breakdown ? rawListed.reduce((n, v) => n + F.sendShown(v.q, row.unit), 0) : 0;
          return Math.abs(shownSum - rawSum) < 1e-6;
        });
      });
      const textAmountsSame = (() => {
        const a = text.split('\\n'), b = rawText.split('\\n');
        if (a.length !== b.length) return false;
        let crop = '';
        for (let i = 0; i < a.length; i++) {
          if (/^    \\S/.test(b[i])) crop = b[i].slice(4, b[i].lastIndexOf(': '));
          const want = b[i].startsWith('      No variety chosen: ') ? '      ' + crop + b[i].slice('      No variety chosen'.length) : b[i];
          if (a[i] !== want) return false;
        }
        return true;
      })();
      const cropNamed = mixed.every(r => rows.some(x => x[1] === r.name && x[2] === r.name && x[3] === r.unit) && text.includes('      ' + r.name + ': '));
      return { rawHad: rawText.includes('No variety chosen') && rawCsv.includes('No variety chosen'),
        mixed: mixed.map(r => r.name), textClean: !text.includes('No variety chosen'),
        csvClean: rows.every(r => !r.some(c => c.includes('No variety chosen'))),
        sameTotals, textAmountsSame, cropNamed };""", download_rows())
    check("the list to send and its spreadsheet never say “No variety chosen”, name the crop for unnamed shares, and add up to the same totals",
          real_vars["rawHad"] and len(real_vars["mixed"]) >= 1 and real_vars["textClean"] and real_vars["csvClean"] and real_vars["sameTotals"] and real_vars["textAmountsSame"] and real_vars["cropNamed"], real_vars)

    # A selection containing zero rounded whole items, and a genuine harvest outside the selection.
    tiny = js("""const at = (qty, i = 200) => { const d = new Float64Array(365); d[i] = qty; return d; };
      const v = (id, name, qty) => ({ id, name, days: at(qty) });
      const m = { year: 2027, days: 365, rows: [
        { group: 'produce', name: 'Less than one', unit: 'head', days: at(0.6), value: at(0), varieties: [v('a', 'Alone', 0.6)] },
        { group: 'produce', name: 'Some', unit: 'head', days: at(4), value: at(0), varieties: [v('b', 'Most', 3.4), v('c', 'A little', 0.6)] },
        { group: 'produce', name: 'Later', unit: 'head', days: at(20, 255), value: at(0), varieties: [] }] };
      const cols = [{ i0: 199, i1: 205, start: new Date(2027, 6, 19) }], text = F.csv(m, cols, { grain: 'week', varieties: true });
      return { none: !/Less than one|A little|Later/.test(text), some: text.includes('"Some","All","head","4"') && text.includes('"Most","head","3"'),
        dates: text.includes('"2027-07-19"') && !text.includes('Season total') };""")
    check("a one-week spreadsheet leaves out crops outside that week and crops or varieties rounded down to zero", tiny["none"] and tiny["some"] and tiny["dates"], tiny)

    breakdown = js("""const cols = [0, 7, 14, 21].map(i => ({i0: i, i1: i + 6, start: new Date(2027, 0, 4 + i), end: new Date(2027, 0, 10 + i)}));
      const days = (a, b, c) => { const d = new Float64Array(365); d[0] = a; d[7] = b; d[14] = c; return d; };
      const row = { group: 'flower', name: 'Zinnia', unit: 'stem', days: days(20, 40, 10), value: days(0, 0, 0), varieties: [
        { id: 'queen', name: 'Queen Lime', days: days(12, 0, 10) }, { id: '', name: 'No variety chosen', days: days(8, 40, 0) }
      ] };
      const m = {year: 2027, days: 365, rows: [row]}, options = { grain: 'week', group: 'flower', varieties: true };
      const rows = F.csv(m, cols, options).split('\\r\\n').slice(1);
      const week = F.text(m, cols, options).split('\\n\\n')[2];
      return { rows, week, ok: rows.join('\\n') === [
        '"Flowers","Zinnia","All","stem","20","40","10","0"',
        '"Flowers","Zinnia","Queen Lime","stem","12","","10","0"',
        '"Flowers","Zinnia","No variety chosen","stem","8","","0","0"'
      ].join('\\n') && week.includes('Zinnia: 40 stems') && !week.includes('      ') };""")
    check("variety cells are blank when the preview shows only the crop total, and zero where there is nothing on that row", breakdown["ok"], breakdown)
    page.keyboard.press("Escape"); wait(300)
    js("const d = document.querySelector('dialog[open]'); if (d) { d.close(); d.remove(); } return 1;")

    # ══ #693 & #711: restaurant season-planning sheet, shares, list prices, buyer demand verdicts, and preview-only variety notes ══
    u_chef = js("return S.undo.length;")
    chef_sub = js("""const eng = S.engine, m = HV.model('commercial'), weeks = F.periods(m, 'week');
      const row = m.rows.find(r => r.group === 'produce' && !r.thing && r.varieties.some(v => v.id && eng.variety(v.id)) && weeks.filter(c => F.sendShown(F.sum(r.days, c.i0, c.i1), r.unit) >= 4).length >= 4);
      if (!row) return null;
      const otherRow = m.rows.find(r => r.key !== row.key && r.group === 'produce' && !r.thing && weeks.some(c => F.sendShown(F.sum(r.days, c.i0, c.i1), r.unit) >= 10));
      if (!otherRow) return null;
      const vEntry = row.varieties.find(v => v.id && eng.variety(v.id) && weeks.some(c => F.sendShown(F.sum(v.days, c.i0, c.i1), row.unit) > 0));
      if (!vEntry) return null;
      const vObj = eng.variety(vEntry.id);
      const active = weeks.filter(c => F.sendShown(F.sum(row.days, c.i0, c.i1), row.unit) >= 4);
      // Pick 2 consecutive weeks for a covered run and 2 later consecutive weeks for a short run
      let cov = null, sh = null;
      for (let i = 0; i < active.length - 1; i++) {
        if (Math.round(E.dayDiff(E.s2d(active[i + 1].key), E.s2d(active[i].key))) === 7) {
          const pair = [active[i], active[i + 1]];
          if (!cov) { cov = pair; i++; }
          else if (!sh && Math.round(E.dayDiff(E.s2d(pair[0].key), E.s2d(cov[1].key))) > 7) { sh = pair; break; }
        }
      }
      if (!cov || !sh) return null;
      const covMin = Math.min(...cov.map(c => F.sendShown(F.sum(row.days, c.i0, c.i1), row.unit)));
      const shMax = Math.max(...sh.map(c => F.sendShown(F.sum(row.days, c.i0, c.i1), row.unit)));
      const covAmt = Math.max(1, Math.floor(covMin / 4));   // inside the first kitchen's 40%
      const shAmt = shMax + 5;
      const cust = (S.plan.customers || [])[0];
      if (!cust) return null;
      const blendedRow = m.rows.find(r => r.group === 'produce' && !r.thing && r.key !== row.key && r.key !== otherRow.key && r.total > 0
        && eng.harvestFor(r.cropId)?.price?.value > 0
        && Math.abs(r.worth / r.total - eng.harvestFor(r.cropId).price.value) > 0.01);
      const noteText = 'Sweet crisp flavor note for chef check';
      const descText = 'Catalog description detail for chef check';
      A.commit('Variety note for chef check', [{ kind: 'variety', before: vObj, after: { ...vObj, notes: noteText, description: descText } }]);
      const beforeDemand = (S.plan.lrfNext && S.plan.lrfNext.buyerDemand) || null;
      const demand = [
        ...(beforeDemand || []),
        ...cov.map(c => ({ id: JSON.stringify([c.key, row.key, cust.id]), buyerId: cust.id, buyer: cust.name, week: c.key, product: row.key, cropId: row.cropId, name: row.name, unit: row.unit, amount: covAmt })),
        ...sh.map(c => ({ id: JSON.stringify([c.key, row.key, cust.id]), buyerId: cust.id, buyer: cust.name, week: c.key, product: row.key, cropId: row.cropId, name: row.name, unit: row.unit, amount: shAmt })),
        { id: JSON.stringify([cov[0].key, otherRow.key, 'name/harbor kitchen']), buyerId: 'name/harbor kitchen', buyer: 'Harbor Kitchen', week: cov[0].key, product: otherRow.key, cropId: otherRow.cropId, name: otherRow.name, unit: otherRow.unit, amount: 99 },
      ];
      A.commit('Buyer demand for chef check', [{ kind: 'own', key: 'buyerDemand', before: beforeDemand, after: demand }]);
      return {
        cust: cust.name, custShare: cust.share, crop: row.name, key: row.key, varId: vEntry.id, varName: vEntry.name, noteText, descText, covAmt, shAmt,
        blended: blendedRow ? {
          key: blendedRow.key, name: blendedRow.name, unit: blendedRow.unit,
          listPrice: eng.harvestFor(blendedRow.cropId).price.value.toFixed(2),
          blendPrice: (blendedRow.worth / blendedRow.total).toFixed(2),
        } : null,
      };""")
    wait(400)
    check("#693: a subject crop, variety note and restaurant buyerDemand staged for the season sheet check", bool(chef_sub and chef_sub["cust"]), chef_sub)

    # ══ Asked: what is left to sell once restaurants have what they asked for ══
    if chef_sub:
        go(page, "harvest"); wait(500)
        # twice what there is: well past the fifth under that still counts as covered
        twice = js("""const before = S.plan.lrfNext.buyerDemand, after = before.map(x => x.product === arg.key && x.amount === arg.shAmt ? { ...x, amount: arg.shAmt * 2 } : x);
          return A.commit('Twice the short orders', [{ kind: 'own', key: 'buyerDemand', before, after }]) && arg.shAmt * 2;""", chef_sub); wait(400)
        press_asked = lambda word: js("const b = [...document.querySelectorAll('#hvWrap .np-seg button')].find(b => txt(b) === arg); if (b) b.click(); return !!b;", word)
        offered = press_asked("Asked"); wait(900)
        led = js("""const m = HV.model('commercial'), row = m.rows.find(r => r.key === arg.key), at = new Map(F.periods(m, 'week').map(c => [c.key, c])), orders = S.plan.lrfNext.buyerDemand.filter(x => x.product === arg.key);
          const tr = [...document.querySelectorAll('[data-hook="fc-asked-row"]')].find(r => r.dataset.crop === row.cropId && !r.dataset.thing), cell = k => tr.querySelector(`[data-week="${k}"]`), num = el => +txt(el).replace(/[^0-9.-]/g, '');
          const covered = orders.filter(x => x.amount === arg.covAmt), short = orders.filter(x => x.amount === arg.twice), have = x => F.sum(row.days, at.get(x.week).i0, at.get(x.week).i1);
          const foot = document.querySelector('#hvTable tfoot .np-fc-total'), lead = document.querySelector('#hvFigs [data-fig="season"]').textContent.match(/[$][0-9,]+/g).map(x => +x.replace(/[$,]/g, ''));
          return { none: 'none' in tr.dataset, left: covered.map(x => [x.week, num(cell(x.week)), F.sendShown(have(x) - x.amount, row.unit)]), gone: short.map(x => txt(cell(x.week))), missing: num(tr.querySelector('.np-fc-total')), want: F.shown(short.reduce((n, x) => n + x.amount - have(x), 0)),
            top: tr.previousElementSibling.classList.contains('np-fc-group'), lead, open: num(foot), season: Math.round(m.rows.reduce((n, r) => n + r.worth, 0)), from: short[0].week, crop: row.cropId };""", {**chef_sub, "twice": twice}) if offered else None
        check("with orders saved, Asked shows what is left of each week, and leaves empty the weeks there is too little for", led and all(a == b for _, a, b in led["left"]) and led["gone"] == ["", ""], led)
        check("a crop with too little stands first and says how much it is short of the orders", led and led["none"] and led["missing"] == led["want"], led)
        check("what is asked and what is still open make up the season's revenue", led and abs(led["lead"][0] + led["open"] - led["season"]) <= 1 and led["lead"][1] == led["season"], led)
        if led:
            page.locator('[data-hook="fc-asked-row"][data-none] [data-hook="fc-short-go"]').first.click(); wait(900)
            to = js("const D = LRFSuccessions.state.D; return { view: (S.view === 'map' && LRFMapPage.acts().mode() === 'succession' ? 'succession' : S.view), crop: D.cropId, by: D.by, from: D.from };")
            check("its key opens Successions on that crop and its short weeks", to["view"] == "succession" and to["by"] == "amount" and (to["crop"] != led["crop"] or to["from"] == led["from"]), [to, led["crop"], led["from"]])
            go(page, "harvest"); wait(500)
            press_asked("To sell"); wait(500)
            check("To sell comes back as it was left", js("return !!hook('fc-table') && !hook('fc-asked');"))
        js("A.undo({ quiet: true }); return 1;"); wait(400)
    if chef_sub:
        click("#hvShareBtn", 500)
        for_opts = js("const sel = hook('fc-share-for'); return sel ? { val: sel.value, opts: [...sel.options].map(o => o.textContent), hasSeason: [...$('hvShareRange').options].some(o => o.value === 'season') } : null;")
        check("#693: For defaults to Everyone with today's list, and lists both plan.customers and buyers from buyerDemand",
              for_opts and for_opts["val"] == "" and for_opts["hasSeason"] is False and chef_sub["cust"] in for_opts["opts"] and "Harbor Kitchen" in for_opts["opts"], for_opts)
        page.select_option('[data-hook="fc-share-for"]', label=chef_sub["cust"])
        wait(300)
        chef_view = js("""const m = HV.model('commercial'), opts = { farm: S.plan.settings.farm || 'Farm', buyer: F.buyers(S.plan).find(b => b.name === arg.cust), varieties: false, prices: false, demand: S.plan.lrfNext?.buyerDemand || [], customers: S.plan.customers || [], engine: S.engine };
          const wantText = F.seasonText(m, opts);
          const reqs = hooks('fc-share-req').map(el => el.textContent.trim());
          return { range: $('hvShareRange').value, text: $('hvSheet').textContent, head: wantText.split('\\n')[0], reqs, hasHarbor: $('hvSheet').textContent.includes('99') };""", chef_sub)
        check("#693: picking a restaurant switches to The whole season with header, weekly amounts, and that restaurant's covered and short requests only",
              chef_view and chef_view["range"] == "season" and chef_view["head"] in chef_view["text"] and "about " in chef_view["text"] and "a week" in chef_view["text"]
              and any("The forecast covers it." in r for r in chef_view["reqs"]) and any("Short by about" in r for r in chef_view["reqs"]) and not chef_view["hasHarbor"],
              chef_view)
        page.check("#hvShareVar")
        page.check("#hvSharePrice")
        wait(300)
        before_note = js("""const btn = document.querySelector(`[data-hook="fc-share-var"][data-variety="${arg.varId}"]`);
          const note = document.querySelector(`[data-hook="fc-share-var-note"][data-variety="${arg.varId}"]`);
          return { hasBtn: !!btn, expanded: btn ? btn.getAttribute('aria-expanded') : null, hidden: note ? note.hidden : null, noteVisible: note ? seen(note) : null, hasPrice: $('hvSheet').textContent.includes('· $') };""", chef_sub)
        check("#693: variety notes stay hidden on the quiet sheet until a variety name is opened, and Show prices adds prices",
              before_note and before_note["hasBtn"] and before_note["expanded"] == "false" and before_note["hidden"] is True and before_note["noteVisible"] is False and before_note["hasPrice"] is True,
              before_note)
        # #711: check that the restaurant's sheet uses its customer share (not 100% farm supply) and engine list price (never blended worth/qty)
        share_price_check = js("""if (!arg.blended) return null;
          const m = HV.model('commercial'), buyer = F.buyers(S.plan).find(b => b.name === arg.cust);
          const sheet = F.seasonSheet(m, { farm: S.plan.settings.farm || 'Farm', buyer, varieties: false, prices: true, demand: S.plan.lrfNext?.buyerDemand || [], customers: S.plan.customers || [], engine: S.engine });
          const item = sheet.sections.flatMap(s => s.items).find(i => i.key === arg.blended.key);
          const fullSheet = F.seasonSheet(m, { farm: S.plan.settings.farm || 'Farm', buyer, varieties: false, prices: true, demand: [], customers: [{ ...S.plan.customers.find(c => c.name === arg.cust), share: 100 }], engine: S.engine });
          const fullItem = fullSheet.sections.flatMap(s => s.items).find(i => i.key === arg.blended.key);
          const line = [...$('hvSheet').querySelectorAll('.hv-sheet-line')].map(el => el.textContent).find(t => t.startsWith('  ' + arg.blended.name + ', '));
          return { line, itemWeekly: item?.weekly, fullWeekly: fullItem?.weekly, listPrice: arg.blended.listPrice, blendPrice: arg.blended.blendPrice };""", chef_sub)
        check("#711: restaurant sheet in A list to send shows that account's share (below whole farm) and list price without blended cents",
              bool(share_price_check and share_price_check["line"] and share_price_check["itemWeekly"] < share_price_check["fullWeekly"]
                   and f"about {share_price_check['itemWeekly']} a week" in share_price_check["line"]
                   and f"· ${share_price_check['listPrice']}" in share_price_check["line"]
                   and f"· ${share_price_check['blendPrice']}" not in share_price_check["line"]),
              share_price_check)
        page.locator(f'[data-hook="fc-share-var"][data-variety="{chef_sub["varId"]}"]').first.click()
        wait(200)
        opened_note = js("""const btn = document.querySelector(`[data-hook="fc-share-var"][data-variety="${arg.varId}"]`);
          const note = document.querySelector(`[data-hook="fc-share-var-note"][data-variety="${arg.varId}"]`);
          return { expanded: btn ? btn.getAttribute('aria-expanded') : null, hidden: note ? note.hidden : null, visible: note ? seen(note) : null, text: note ? note.textContent : '' };""", chef_sub)
        check("#693: opening a variety name shows its seed-library notes and description in place",
              opened_note and opened_note["expanded"] == "true" and opened_note["hidden"] is False and opened_note["visible"] is True
              and chef_sub["noteText"] in opened_note["text"] and chef_sub["descText"] in opened_note["text"],
              opened_note)
        # While the note is open in the preview, Copy, Print and Download spreadsheet must all stay free of notes
        page.click("#hvCopy")
        wait(200)
        copied_txt = page.evaluate("async () => { try { return await navigator.clipboard.readText(); } catch (_) { return ''; } }")
        printed_txt = js("""const wasPrint = window.print; window.print = () => {}; $('hvPrint').click(); window.print = wasPrint;
          const t = $('printSheet') ? $('printSheet').textContent : ''; document.body.classList.remove('printing'); return t;""")
        chef_csv = download_rows()
        csv_joined = "\n".join(",".join(r) for r in chef_csv)
        check("#693: Copy, Print and Download spreadsheet carry the season sheet and never carry variety notes, even while a note is open in the preview",
              chef_sub["cust"] in copied_txt and chef_sub["varName"] in copied_txt and chef_sub["noteText"] not in copied_txt and chef_sub["descText"] not in copied_txt
              and copied_txt == printed_txt
              and len(chef_csv) > 2 and chef_csv[0][:7] == ["Kind", "Crop", "Variety", "Unit", "From", "To", "About per week"] and chef_csv[0][7] == "Unit price (USD)"
              and "What you have asked for" in csv_joined and chef_sub["noteText"] not in csv_joined and chef_sub["descText"] not in csv_joined,
              {"copied_has_note": chef_sub["noteText"] in copied_txt, "same_print": copied_txt == printed_txt, "csv_head": chef_csv[0] if chef_csv else None, "csv_has_note": chef_sub["noteText"] in csv_joined})
        page.locator(f'[data-hook="fc-share-var"][data-variety="{chef_sub["varId"]}"]').first.click()
        wait(150)
        closed_note = js("""const btn = document.querySelector(`[data-hook="fc-share-var"][data-variety="${arg.varId}"]`);
          const note = document.querySelector(`[data-hook="fc-share-var-note"][data-variety="${arg.varId}"]`);
          return { expanded: btn ? btn.getAttribute('aria-expanded') : null, hidden: note ? note.hidden : null };""", chef_sub)
        check("#693: clicking the variety name again closes its notes", closed_note == {"expanded": "false", "hidden": True}, closed_note)
        page.select_option('[data-hook="fc-share-for"]', value="")
        wait(250)
        back_ev = js("return { hasSeason: [...$('hvShareRange').options].some(o => o.value === 'season'), range: $('hvShareRange').value, text: $('hvSheet').textContent, undo: S.undo.length };")
        check("#693: switching back to Everyone restores today's list unchanged and writes nothing to the plan",
              back_ev and back_ev["hasSeason"] is False and "— what is available" in back_ev["text"] and back_ev["undo"] == u_chef + 2, back_ev)
        page.keyboard.press("Escape")
        wait(200)
        js("const d = document.querySelector('dialog[open]'); if (d) { d.close(); d.remove(); } return 1;")
    for _ in range(3):
        if js("return S.undo.length;") > u_chef:
            js("A.undo(); return 1;")
            wait(400)
    check("#693: temporary chef check records are undone cleanly", js("return S.undo.length;") == u_chef)

    # ══ #740: buyer scope in A list to send — every buyer choice, season vs week-by-week, exports, personal crops and account prices ══
    u_scope = js("return S.undo.length;")
    scope_sub = js("""const eng = S.engine, m = HV.model('commercial'), weeks = F.periods(m, 'week');
      const custs = (S.plan.customers || []).filter(c => c && c.name && Number(c.share) > 0).sort((a, b) => Number(b.share) - Number(a.share));
      const custA = custs[0], custB = custs.find(c => c.id !== custA?.id && Number(c.share) !== Number(custA?.share));
      if (!custA || !custB) return null;
      const sendOf = (eng0, m0) => {
        const real = v => !!v.id && !!eng0.variety(v.id)?.name?.trim();
        return { ...m0, rows: m0.rows.map(row => {
          if (!row.varieties.some(real)) return { ...row, varieties: [] };
          const plain = row.varieties.filter(v => !real(v)).length === 1;
          return { ...row, varieties: row.varieties.map(v => (real(v) ? v : { ...v, ...(plain ? { id: '' } : {}), name: row.name })) };
        }) };
      };
      const send = sendOf(eng, m);
      const sheetA = F.seasonSheet(send, { farm: S.plan.settings.farm || 'Farm', buyer: custA, prices: true, customers: S.plan.customers || [], demand: S.plan.lrfNext?.buyerDemand || [], engine: eng });
      const sheetB = F.seasonSheet(send, { farm: S.plan.settings.farm || 'Farm', buyer: custB, prices: true, customers: S.plan.customers || [], demand: S.plan.lrfNext?.buyerDemand || [], engine: eng });
      const itemsA = sheetA.sections.flatMap(s => s.items), itemsB = sheetB.sections.flatMap(s => s.items);
      let priceRow = null, itemA = null, itemB = null;
      for (const row of m.rows) {
        if (row.group !== 'produce' || row.thing) continue;
        const a = itemsA.find(x => x.key === row.key), b = itemsB.find(x => x.key === row.key);
        const lp = eng.harvestFor(row.cropId)?.price?.value;
        if (a && b && a.weekly > b.weekly && lp > 0 && /^\d/.test(a.price) && /^\d/.test(b.price)) {
          priceRow = row; itemA = a; itemB = b; break;
        }
      }
      if (!priceRow) return null;
      const personalRow = m.rows.find(r => r.key !== priceRow.key && r.group === 'produce' && !r.thing && r.plantings.length > 0 && !r.name.includes(priceRow.name) && !priceRow.name.includes(r.name));
      if (!personalRow) return null;
      const personalIds = [...new Set(personalRow.plantings.map(x => x.p.id))];
      const acctPrice = +(Number(itemA.price) + 1.37).toFixed(2);
      window.__scopeOrigPrices = { id: custA.id, had: Object.prototype.hasOwnProperty.call(custA, 'prices'), prices: custA.prices ? JSON.parse(JSON.stringify(custA.prices)) : undefined };
      custA.prices = { ...(custA.prices || {}), [priceRow.cropId]: { unit: priceRow.unit, price: acctPrice } };
      A.setUse('planting', personalIds, 'personal');
      const wk0 = weeks.find(c => F.sendShown(F.sum(priceRow.days, c.i0, c.i1), priceRow.unit) > 0) || weeks[0];
      const beforeDemand = (S.plan.lrfNext && S.plan.lrfNext.buyerDemand) || null;
      const demand = [...(beforeDemand || []), { id: JSON.stringify([wk0.key, priceRow.key, 'name/harbor kitchen']), buyerId: 'name/harbor kitchen', buyer: 'Harbor Kitchen', week: wk0.key, product: priceRow.key, cropId: priceRow.cropId, name: priceRow.name, unit: priceRow.unit, amount: 5 }];
      A.commit('Demand buyer for buyer-scope check', [{ kind: 'own', key: 'buyerDemand', before: beforeDemand, after: demand }]);
      return {
        farm: S.plan.settings.farm || 'Farm',
        year: m.year,
        custA: custA.name,
        custB: custB.name,
        priceKey: priceRow.key,
        priceCrop: priceRow.name,
        priceUnit: priceRow.unit,
        listPrice: itemB.price,
        acctPrice: acctPrice.toFixed(2),
        personalCrop: personalRow.name,
      };""")
    wait(500); settle_dialogs()
    check("#740: staged two distinct share accounts, a custom account price, a personal-use crop and a demand-only buyer", bool(scope_sub and scope_sub["custA"] and scope_sub["custB"]), scope_sub)
    if scope_sub:
        def download_csv():
            try:
                with page.expect_download(timeout=20000) as dl: page.click("#hvCsv")
                with open(dl.value.path(), encoding="utf-8", newline="") as f:
                    return dl.value.suggested_filename, list(csv.reader(f))
            except Exception as e:
                errors.append("spreadsheet740: " + str(e)[:160])
                return "", []
        def read_share_state():
            info = js("""const r = $('hvShareRange'), sc = hook('fc-share-scope');
              return {
                buyerVal: hook('fc-share-for')?.value,
                rangeVal: r ? r.value : null,
                rangeOpts: r ? [...r.options].map(o => o.value) : [],
                describedBy: r ? r.getAttribute('aria-describedby') : null,
                scopeVisible: sc ? (!sc.hidden && seen(sc)) : false,
                scopeText: sc ? txt(sc) : '',
                preview: $('hvSheet') ? $('hvSheet').textContent : '',
              };""")
            page.click("#hvCopy"); wait(150)
            copied = page.evaluate("async () => { try { return await navigator.clipboard.readText(); } catch (_) { return ''; } }")
            printed = js("""const wasPrint = window.print; window.print = () => {}; $('hvPrint').click(); window.print = wasPrint;
              const t = $('printSheet') ? $('printSheet').textContent : ''; document.body.classList.remove('printing'); return t;""")
            csv_name, csv_rows = download_csv()
            return {**info, "copied": copied, "printed": printed, "csvName": csv_name, "csvRows": csv_rows}
        try:
            click("#hvShareBtn", 500)
            page.check("#hvSharePrice"); wait(200)
            ev_init = js("return { opts: [...$('hvShareRange').options].map(o => o.value), val: $('hvShareRange').value, scopeHidden: hook('fc-share-scope')?.hidden };")
            page.select_option("#hvShareRange", "weeks"); wait(250)
            ev_weeks = read_share_state()
            ev_want = js("""const eng = S.engine, m = HV.model('commercial'), s = F.season(m), cols = s ? F.periods(m, 'week', s.i0, s.i1) : [];
              const real = v => !!v.id && !!eng.variety(v.id)?.name?.trim();
              const send = { ...m, rows: m.rows.map(row => !row.varieties.some(real) ? { ...row, varieties: [] } : row) };
              const opts = { farm: arg.farm, grain: 'week', varieties: false, prices: true };
              const slug = s0 => String(s0 || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'farm';
              return { text: F.text(send, cols, opts), csv: F.csv(send, cols, opts), csvName: `${slug(arg.farm)}-availability-${m.year}.csv` };""", scope_sub)
            ev_csv_want = list(csv.reader(ev_want["csv"].splitlines())) if ev_want and ev_want["csv"] else []
            ev_csv_joined = "\n".join(",".join(r) for r in ev_weeks["csvRows"])
            check("#740: Everyone offers the four farm-wide ranges and week-by-week agrees across preview, Copy, Print and CSV without personal crops or account prices",
                  ev_init["opts"] == ["this", "four", "weeks", "months"] and ev_init["scopeHidden"] is True
                  and ev_weeks["rangeVal"] == "weeks" and ev_weeks["scopeVisible"] is False
                  and ev_weeks["preview"] == ev_want["text"] and ev_weeks["copied"] == ev_want["text"] and ev_weeks["printed"] == ev_want["text"]
                  and ev_weeks["csvName"] == ev_want["csvName"] and ev_weeks["csvRows"] == ev_csv_want
                  and scope_sub["personalCrop"] not in ev_weeks["copied"] and scope_sub["personalCrop"] not in ev_csv_joined
                  and f"@ ${scope_sub['acctPrice']}" not in ev_weeks["copied"],
                  {"init": ev_init, "range": ev_weeks["rangeVal"], "csvName": ev_weeks["csvName"], "wantCsvName": ev_want["csvName"], "sameText": ev_weeks["copied"] == ev_want["text"], "sameCsv": ev_weeks["csvRows"] == ev_csv_want})

            buyer_options = js("return [...hook('fc-share-for').options].filter(o => o.value !== '').map(o => ({ val: o.value, label: o.textContent }));")
            buyer_results = {}
            all_buyers_ok = True
            buyer_bad = []
            for opt in buyer_options:
                page.select_option('[data-hook="fc-share-for"]', value=opt["val"])
                wait(250)
                st = read_share_state()
                want = js("""const eng = S.engine, m = HV.model('commercial'), buyer = F.buyers(S.plan)[Number(arg.val)];
                  const real = v => !!v.id && !!eng.variety(v.id)?.name?.trim();
                  const send = { ...m, rows: m.rows.map(row => !row.varieties.some(real) ? { ...row, varieties: [] } : row) };
                  const opts = { farm: arg.farm, buyer, varieties: false, prices: true, demand: S.plan.lrfNext?.buyerDemand || [], customers: S.plan.customers || [], engine: eng };
                  const sheet = F.seasonSheet(send, opts), item = sheet.sections.flatMap(s => s.items).find(i => i.key === arg.priceKey);
                  const slug = s0 => String(s0 || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'farm';
                  return {
                    head: sheet.head,
                    text: F.seasonText(send, opts),
                    csv: F.seasonCsv(send, opts),
                    csvName: `${slug(arg.farm)}-${slug(buyer.name)}-season-${m.year}.csv`,
                    weekly: item ? item.weekly : null,
                    price: item ? item.price : null,
                  };""", {**scope_sub, "val": opt["val"]})
                want_csv_rows = list(csv.reader(want["csv"].splitlines())) if want and want["csv"] else []
                csv_text_joined = "\n".join(",".join(r) for r in st["csvRows"])
                ok = (st["rangeOpts"] == ["season"] and st["rangeVal"] == "season"
                      and st["describedBy"] == "hvShareScope" and st["scopeVisible"] is True and opt["label"] in st["scopeText"]
                      and want["head"] in st["preview"] and "— what is available" not in st["preview"] and "— what is available" not in st["copied"]
                      and st["copied"] == want["text"] and st["printed"] == want["text"]
                      and st["csvName"] == want["csvName"] and st["csvRows"] == want_csv_rows
                      and scope_sub["personalCrop"] not in st["preview"] and scope_sub["personalCrop"] not in st["copied"] and scope_sub["personalCrop"] not in csv_text_joined)
                if not ok:
                    all_buyers_ok = False
                    buyer_bad.append({"buyer": opt["label"], "rangeOpts": st["rangeOpts"], "rangeVal": st["rangeVal"], "csvName": st["csvName"], "wantCsvName": want["csvName"], "sameCopy": st["copied"] == want["text"], "samePrint": st["printed"] == want["text"], "sameCsv": st["csvRows"] == want_csv_rows, "scopeText": st["scopeText"]})
                buyer_results[opt["label"]] = {"state": st, "want": want}
            check("#740: every named buyer offers only The whole season and matches preview, Copy, Print and CSV for that buyer without personal crops",
                  len(buyer_options) >= 3 and all_buyers_ok, buyer_bad[:3])
            unshared = buyer_results.get("Harbor Kitchen")
            check("#741: a buyer known only by an order is shown no amount to count on, is told why, and its order stays in sight",
                  bool(unshared and "No share of the harvest is set" in unshared["state"]["preview"] and "about " not in unshared["state"]["preview"]
                       and "What you have asked for" in unshared["state"]["preview"]), unshared and unshared["state"]["preview"][:400])

            resA = buyer_results.get(scope_sub["custA"])
            resB = buyer_results.get(scope_sub["custB"])
            rowA_csv = next((r for r in (resA["state"]["csvRows"] if resA else []) if len(r) >= 8 and r[1] == scope_sub["priceCrop"] and r[2] == "All"), None)
            rowB_csv = next((r for r in (resB["state"]["csvRows"] if resB else []) if len(r) >= 8 and r[1] == scope_sub["priceCrop"] and r[2] == "All"), None)
            check("#740: distinct buyer accounts show distinct share quantities and account-specific prices vs list prices across preview, Copy, Print and CSV",
                  bool(resA and resB and rowA_csv and rowB_csv
                       and resA["want"]["weekly"] > resB["want"]["weekly"]
                       and f"about {resA['want']['weekly']} a week · ${scope_sub['acctPrice']}" in resA["state"]["copied"]
                       and f"about {resA['want']['weekly']} a week · ${scope_sub['acctPrice']}" in resA["state"]["preview"]
                       and rowA_csv[6] == str(resA["want"]["weekly"]) and rowA_csv[7] == scope_sub["acctPrice"]
                       and f"about {resB['want']['weekly']} a week · ${scope_sub['listPrice']}" in resB["state"]["copied"]
                       and f"· ${scope_sub['acctPrice']}" not in resB["state"]["copied"]
                       and rowB_csv[6] == str(resB["want"]["weekly"]) and rowB_csv[7] == scope_sub["listPrice"]
                       and resA["state"]["copied"] != resB["state"]["copied"] and resA["state"]["copied"] != ev_weeks["copied"]),
                  {"rowA": rowA_csv, "rowB": rowB_csv, "wantA": resA and resA["want"]["weekly"], "wantB": resB and resB["want"]["weekly"]})

            # Defensive fallback guard: even if range is programmatically forced to weeks while a named buyer stays selected, exports and change never fall back to the whole farm
            page.select_option('[data-hook="fc-share-for"]', label=scope_sub["custA"])
            wait(200)
            js("""const r = $('hvShareRange');
              const opt = document.createElement('option');
              opt.value = 'weeks';
              opt.textContent = 'The whole season, week by week';
              r.append(opt);
              r.value = 'weeks';""")
            forced_csv_name, forced_csv_rows = download_csv()
            js("$('hvShareRange').dispatchEvent(new Event('change', { bubbles: true }));")
            wait(200)
            after_forced = read_share_state()
            check("#740: a named buyer never falls back to the whole farm even if week-by-week is forced on the range control",
                  forced_csv_name == resA["want"]["csvName"] and forced_csv_rows == resA["state"]["csvRows"]
                  and after_forced["rangeOpts"] == ["season"] and after_forced["rangeVal"] == "season"
                  and after_forced["copied"] == resA["want"]["text"] and after_forced["printed"] == resA["want"]["text"]
                  and after_forced["csvName"] == resA["want"]["csvName"],
                  {"forcedCsv": forced_csv_name, "wantCsv": resA and resA["want"]["csvName"], "afterOpts": after_forced["rangeOpts"], "afterVal": after_forced["rangeVal"]})

            # Switching back to Everyone restores the general ranges and the previously selected week-by-week stretch; switching through months and back preserves months
            page.select_option('[data-hook="fc-share-for"]', value="")
            wait(250)
            back_weeks = read_share_state()
            page.select_option("#hvShareRange", "months"); wait(200)
            page.select_option('[data-hook="fc-share-for"]', label=scope_sub["custB"]); wait(200)
            mid_b = js("return { opts: [...$('hvShareRange').options].map(o => o.value), val: $('hvShareRange').value };")
            page.select_option('[data-hook="fc-share-for"]', value=""); wait(200)
            back_months = js("return { opts: [...$('hvShareRange').options].map(o => o.value), val: $('hvShareRange').value, scopeHidden: hook('fc-share-scope')?.hidden };")
            check("#740: switching back to Everyone restores the four farm-wide ranges and remembers the last Everyone stretch across buyer switches",
                  back_weeks["rangeOpts"] == ["this", "four", "weeks", "months"] and back_weeks["rangeVal"] == "weeks"
                  and back_weeks["scopeVisible"] is False and back_weeks["copied"] == ev_weeks["copied"] and back_weeks["csvName"] == ev_weeks["csvName"]
                  and mid_b == {"opts": ["season"], "val": "season"}
                  and back_months == {"opts": ["this", "four", "weeks", "months"], "val": "months", "scopeHidden": True},
                  {"back_weeks_val": back_weeks["rangeVal"], "back_weeks_opts": back_weeks["rangeOpts"], "mid_b": mid_b, "back_months": back_months})
        finally:
            page.keyboard.press("Escape"); wait(200)
            js("""const d = document.querySelector('dialog[open]'); if (d) { d.close(); d.remove(); }
              const saved = window.__scopeOrigPrices;
              if (saved) {
                const c = (S.plan.customers || []).find(x => x.id === saved.id);
                if (c) { if (saved.had) c.prices = saved.prices; else delete c.prices; }
                delete window.__scopeOrigPrices;
              }
              return 1;""")
    for _ in range(4):
        if js("return S.undo.length;") > u_scope:
            js("A.undo(); return 1;")
            wait(400)
    check("#740: temporary buyer-scope check records are undone cleanly", js("return S.undo.length;") == u_scope)

    # ══ a crop's forecast sold amount by month, in one call ══
    bm = js("""const m = F.build(S.engine, { year: A.planYear(), use: 'commercial' }), row = m.rows.filter(r => r.total > 0).sort((a, b) => b.worth - a.worth)[0], got = F.byMonth(S.engine, row.cropId), line = got.rows.find(r => r.key === row.key);
      return { n: line ? line.sold.length : 0, sold: line ? line.sold.reduce((a, b) => a + b, 0) : -1, worth: line ? line.worth.reduce((a, b) => a + b, 0) : -1, total: row.total, value: row.worth, rows: got.rows.length === m.rows.filter(r => r.cropId === row.cropId).length };""")
    check("one call gives a crop's forecast sold amount and worth by month, the twelve adding up to its season", bm["n"] == 12 and abs(bm["sold"] - bm["total"]) < 1e-6 and abs(bm["worth"] - bm["value"]) < 1e-6 and bm["rows"], bm)

    # ══ the forecast kept for the engine, and the page following every change ══
    click('[data-hook="fc-measure"] [data-measure="dollars"]', 500)
    k0 = js("const e = S.engine, a = F.kept(e, { year: A.planYear() }), b = F.kept(e, { year: A.planYear() }); return { same: a === b && HV.model() === a, built: a !== F.build(e, { year: A.planYear() }), kept: F.isKept(e, { year: A.planYear() }) };")
    check("the forecast is kept for the plan's engine and its options: asked twice it is worked out once, and the page reads that one", k0["same"] and k0["built"] and k0["kept"], k0)
    def follows_change(what, body, arg=None):
        before = js("return { worth: want(fresh(HV.use()), table().cols, table().rows, true).worth, engine: (window.__fcE = S.engine, 1), undo: S.undo.length };")
        r = js(body, arg); wait(700); settle_dialogs(); wait(500)
        after = js("""const e = S.engine, t = table(), w = want(fresh(HV.use()), t.cols, t.rows, true), bad = t.rows.filter((r, i) => !w.rows[i] || r.cells.join('|') !== w.rows[i].cells.join('|') || r.season !== w.rows[i].season).length;
          return { newEngine: e !== window.__fcE, kept: F.isKept(e, { year: A.planYear() }), stale: F.isKept(window.__fcE, { year: A.planYear() }), worth: w.worth, season: t.season, wantSeason: w.season, figure: txt(hook('fc-figs').querySelector('[data-fig="season"] b')), bad, undo: S.undo.length };""")
        check(f"{what}: a new engine, its forecast worked out for it, and the page follows: every cell, every season and the Season figure the new forecast's", r is not False and after["newEngine"] and after["kept"] and abs(after["worth"] - before["worth"]) >= 0.5 and after["bad"] == 0 and after["season"] == after["wantSeason"] and after["figure"] == after["wantSeason"] and after["undo"] == before["undo"] + 1, {"before": before, "after": after, "r": r})
        js("A.undo(); return 1;"); wait(800)
        back = js("const t = table(), w = want(fresh(HV.use()), t.cols, t.rows, true); return { worth: w.worth, season: t.season, want: w.season };")
        check(f"and Undo of it brings the page back to the forecast as it was", abs(back["worth"] - before["worth"]) < 1e-6 and back["season"] == back["want"], {"before": before["worth"], "back": back})
    # a planting: one of the largest by worth is taken out (the plainest change that must move the forecast)
    follows_change("a planting changed", """const m = F.build(S.engine, { year: A.planYear() }), x = m.rows.flatMap(r => r.plantings).filter(x => x.inYear * x.price > 1).sort((a, b) => b.inYear * b.price - a.inYear * a.price)[0];
      return x ? A.removePlantings([x.p.id]) !== false : false;""")
    # a crop's yield: the crop worth most has its yield in the place most of it grows in set half again as large
    follows_change("a crop's yield changed", """const eng = S.engine, m = F.build(eng, { year: A.planYear() }), row = m.rows.filter(r => !r.thing && r.total > 0 && r.group === 'produce').sort((a, b) => b.worth - a.worth)[0];
      const env = (() => { const n = {}; for (const x of row.plantings) { const b = x.r.b; if (b && !eng.isRack(b)) { const e = eng.envOf(b); n[e] = (n[e] || 0) + x.inYear; } } return Object.entries(n).sort((a, b) => b[1] - a[1])[0][0]; })();
      const one = row.plantings.find(x => x.r.b && !eng.isRack(x.r.b) && eng.envOf(x.r.b) === env), y = eng.yieldOf(one.p, one.r), each = y && y.each > 0 ? y.each : 1;
      A.setYield('crops', row.cropId, env, Math.round(each * 1.5 * 1000) / 1000 || 1); return true;""")
    # a price
    follows_change("a price changed", """const m = F.build(S.engine, { year: A.planYear() }), row = m.rows.filter(r => !r.thing && r.total > 0 && r.worth > 0).sort((a, b) => b.worth - a.worth)[0];
      A.setSell(row.cropId, { price: Math.round((row.worth / row.total) * 2 * 100) / 100 }, 'price for the check'); return true;""")
    # the harvest choice: a crop picked to the season's end set to a few days, or one picked for days set to the season's end
    follows_change("the harvest choice changed", """const eng = S.engine, m = F.build(eng, { year: A.planYear() }), rows = m.rows.filter(r => !r.thing && r.group === 'produce' && r.total > 0).sort((a, b) => b.worth - a.worth);
      // the first crop, by worth, whose other side of the choice moves the season's worth (worked out on the plan with the step, nothing kept)
      const worthOf = e => F.build(e, { year: A.planYear() }).rows.reduce((n, r) => n + r.worth, 0), was = worthOf(eng);
      for (const row of rows) { const c = eng.crop(row.cropId), hc = eng.harvestFor(row.cropId); if (!c || !hc || hc.micro || !LRFCropView.crops().get(c.id)) continue; const w = LRFCropView.crops().get(c.id).main, to = w.season ? 7 : 'season', ops = A.sellOps(c.id, { days: to });
        if (!ops || Math.abs(worthOf(A.engineAfter(ops)) - was) < 1) continue;
        A.setSell(c.id, { days: to }, 'the harvest choice', { shown: true }); return row.cropId; }
      return false;""")
    # E2c: a last picking set for a place, on a crop picked to the season's end: the first, by worth, where a date a month before its
    # season ends there moves the season's worth (worked out on the plan with the step, nothing kept)
    follows_change("a place's last picking set", """const eng = S.engine, year = A.planYear(), m = F.build(eng, { year }), rows = m.rows.filter(r => !r.thing && r.total > 0).sort((a, b) => b.worth - a.worth);
      const worthOf = e => F.build(e, { year }).rows.reduce((n, r) => n + r.worth, 0), was = worthOf(eng);
      for (const row of rows) { const c = eng.crop(row.cropId), hc = eng.harvestFor(row.cropId); if (!c || !hc || hc.micro || !LRFCropView.crops().get(c.id).main.season) continue;
        for (const x of row.plantings) { const b = x.r.b; if (!b || eng.isRack(b)) continue; const env = eng.envOf(b), md = E.d2s(E.addDays(x.r.last, -30)).slice(5), ops = A.sellOps(c.id, { until: { [env]: md } });
          if (!ops || Math.abs(worthOf(A.engineAfter(ops)) - was) < 1) continue;
          A.setSell(c.id, { until: { [env]: md } }, 'a last picking', { shown: true }); return [row.cropId, env, md]; } }
      return false;""")
    # E2c: the first fall frost moved, under Season…: a frost-tender crop picked past it in open ground is cut
    follows_change("the first fall frost moved", """const d = A.farmDates(), first = E.s2d(`${d.year}-${d.dates.frostFirst}`), md = E.d2s(E.addDays(first, -21)).slice(5);
      return A.setFarmDates({ ...d.dates, frostFirst: md }) ? md : false;""")

    # ══ the order: by revenue as the page opens; the Season heading turns it over, then puts the crops A to Z ══
    page.set_viewport_size({"width": WIDTH, "height": 900}); page.evaluate("LRFHarvestView.setFit(false); LRFHarvestView.setMeasure('amounts')"); wait(500)
    ORDER = """const m = HV.model(), worth = tr => { const r = m.rows.find(x => x.cropId === tr.dataset.crop && (x.thing || '') === (tr.dataset.thing || '')); return r ? r.worth : NaN; };
      const groups = {}; for (const tr of hooks('fc-row', hook('fc-table'))) { if ('none' in tr.dataset) continue; (groups[tr.dataset.group] = groups[tr.dataset.group] || []).push({ key: tr.dataset.crop + '|' + (tr.dataset.thing || ''), name: txt(hook('fc-name', tr)), worth: worth(tr) }); }
      return { order: hook('fc-sort').dataset.order, groups };"""
    def sorted_as(o, how):
        gs = o["groups"] if o else {}
        if not gs: return False
        for rows in gs.values():
            w = [r["worth"] for r in rows]
            if how == "high" and any(w[k] < w[k + 1] - 1e-9 for k in range(len(w) - 1)): return False
            if how == "low" and any(w[k] > w[k + 1] + 1e-9 for k in range(len(w) - 1)): return False
        return True
    keys = lambda o: {k: sorted(r["key"] for r in v) for k, v in (o["groups"] or {}).items()}
    o1 = js(ORDER)
    check("the crops of each kind stand by revenue, highest first, in Amounts too", o1["order"] == "high" and sorted_as(o1, "high") and max(len(v) for v in o1["groups"].values()) > 3, {"order": o1["order"], "groups": {k: [r["worth"] for r in v][:5] for k, v in (o1["groups"] or {}).items()}})
    click('[data-hook="fc-measure"] [data-measure="dollars"]', 500); click("#hvNext", 400); o1b = js(ORDER)
    check("the order holds in Dollars and as the week moves, and no kind loses or gains a crop", o1b["order"] == "high" and sorted_as(o1b, "high") and keys(o1b) == keys(o1), o1b["order"])
    page.focus('[data-hook="fc-sort"]'); page.keyboard.press("Enter"); wait(400); o2 = js(ORDER); kf = js("return document.activeElement === hook('fc-sort');")
    page.keyboard.press("Enter"); wait(400); o3 = js(ORDER); page.keyboard.press("Enter"); wait(400); o4 = js(ORDER)
    check("from the keyboard, Enter on Season puts the lowest first and keeps the focus; again A to Z; again the highest first", o2["order"] == "low" and sorted_as(o2, "low") and kf is True and o3["order"] == "name" and keys(o3) == keys(o1) and not sorted_as(o3, "high") and o4["order"] == "high" and o4["groups"] == o1b["groups"], {"second": o2["order"], "focused": kf, "third": o3["order"], "fourth": o4["order"]})
    click("#hvPrev", 400); click('[data-hook="fc-measure"] [data-measure="amounts"]', 400)

    # drawn only when needed (#233): the table is some thousands of cells, and a step of the date draws it again only when what it
    # shows of the date has changed. A mark is put on the table: a table drawn again has lost it. The weeks and months are the
    # plan's own: a whole week inside one month, and two months whose join is not a Monday (so that the week alone cannot move it)
    rd = js("""const m = HV.model(), s = F.season(m), was = S.date, fitted = HV.fitted(), tbl = () => hook('fc-table'), mark = () => { tbl().dataset.kept = '1'; }, kept = () => tbl().dataset.kept === '1';
      const now = () => { const th = tbl().querySelector('thead th[data-now]'); return th ? th.dataset.col : null; }, named = () => txt($('hvWeek'));
      const by = g => hooks('fc-by-choice').find(x => x.dataset.hvGrain === g).click();
      const weeks = F.periods(m, 'week', s.i0, s.i1), k = weeks.findIndex((c, j) => j > 0 && j < weeks.length - 3 && c.start.getMonth() === c.end.getMonth() && c.i1 - c.i0 === 6), w = weeks[k], next = weeks[k + 1], later = weeks[k + 3];
      const out = { week: w.key };
      by('week'); A.setDate(w.start); mark(); const name0 = named();
      A.setDate(E.addDays(w.start, 1)); A.setDate(E.addDays(w.start, 6));
      out.within = { kept: kept(), now: now(), same: named() === name0 };
      A.setDate(next.start); out.across = { kept: kept(), now: now(), want: next.key, moved: named() !== name0 };
      const months = F.periods(m, 'month', s.i0, s.i1), j = months.findIndex((c, n) => n > 0 && n < months.length - 2 && months[n + 1].start.getDay() !== 1), mo = months[j], mo2 = months[j + 1];
      by('month'); A.setDate(mo.end); mark(); out.month0 = now();
      A.setDate(mo2.start); out.month = { kept: kept(), now: now(), want: mo2.key, was: mo.key, oneWeek: E.d2s(F.monday(mo.end)) === E.d2s(F.monday(mo2.start)) };
      by('day'); A.setDate(w.start); mark(); const d0 = now(), tue = E.addDays(w.start, 1);
      A.setDate(tue); out.day = { kept: kept(), was: d0, now: now(), want: E.d2s(tue), first: tbl().querySelector('thead th[data-col]').dataset.col };
      by('week'); A.setDate(w.start); mark(); A.setView('timeline'); A.setView('harvest'); out.back = { kept: kept(), now: now() };
      A.setView('timeline'); A.setDate(later.start); A.setView('harvest'); out.away = { kept: kept(), now: now(), want: later.key };
      const before = m.date(Math.max(0, s.i0 - 17)), wk = F.periods(m, 'week', m.index(before), m.index(before))[0];
      A.setDate(before); out.outside = { first: tbl().querySelector('thead th[data-col]').dataset.col, now: now(), want: wk.key, isOutside: m.index(before) < s.i0 };
      A.setDate(E.addDays(before, -7)); out.outside2 = { first: tbl().querySelector('thead th[data-col]').dataset.col, now: now(), want: E.d2s(E.addDays(E.s2d(wk.key), -7)) };
      A.setDate(was); if (fitted) HV.setFit(true); out.restored = { now: now(), date: E.d2s(S.date) === E.d2s(was) };
      return out;""")
    check("by the week, a step of the date inside one week draws nothing: the table is the one that was there, with the same week marked and named", rd["within"]["kept"] is True and rd["within"]["now"] == rd["week"] and rd["within"]["same"] is True, rd["within"])
    check("a step into the next week draws the table again, with that week marked and named", rd["across"]["kept"] is False and rd["across"]["now"] == rd["across"]["want"] and rd["across"]["moved"] is True, rd["across"])
    check("by the month, a step from a month's last day to the next month's first, inside one week, moves the marked month", rd["month"]["oneWeek"] is True and rd["month0"] == rd["month"]["was"] and rd["month"]["kept"] is False and rd["month"]["now"] == rd["month"]["want"], rd["month"])
    check("by the day, a step of one day moves the marked day, the four weeks still beginning at the planning week's Monday", rd["day"]["was"] == rd["week"] and rd["day"]["kept"] is False and rd["day"]["now"] == rd["day"]["want"] and rd["day"]["first"] == rd["week"], rd["day"])
    check("coming back to the page with nothing changed draws nothing; a date changed on another page is drawn on coming back", rd["back"]["kept"] is True and rd["back"]["now"] == rd["week"] and rd["away"]["kept"] is False and rd["away"]["now"] == rd["away"]["want"], {"back": rd["back"], "away": rd["away"]})
    check("before the season the columns begin at the planning week, and follow it a week further back", rd["outside"]["isOutside"] is True and rd["outside"]["first"] == rd["outside"]["want"] == rd["outside"]["now"] and rd["outside2"]["first"] == rd["outside2"]["want"] == rd["outside2"]["now"] and rd["restored"]["date"] is True, {"first": rd["outside"], "then": rd["outside2"]})

    # Show on the map (#550): opens on a day the planting is there when the Map was on a later or earlier day, and keeps the Map's day when it is being picked on it
    map_subj = js("""const m = HV.model(), eng = S.engine, shows = A.shows(eng), t = table(), at = new Map(F.periods(m, 'week').map(c => [c.key, c]));
      const dec1 = new Date(A.planYear(), 11, 1);
      for (let ri = 0; ri < t.rows.length; ri++) {
        const r = t.rows[ri], row = m.rows.find(x => x.cropId === r.crop && (x.thing || '') === r.thing);
        if (!row) continue;
        for (let ci = 0; ci < t.cols.length; ci++) {
          const c = at.get(t.cols[ci]);
          if (!c) continue;
          const x = row.plantings.find(p => {
            if (!shows.planting(p.p) || !(F.share(p, c.i0, c.i1) > 1e-9)) return false;
            const first = p.from || p.r.first, last = p.pattern === 'once' ? first : (p.to || p.r.last);
            return E.dayDiff(last, first) >= 3 && E.dayDiff(last, dec1) < 0 && E.dayDiff(first, new Date(A.planYear(), 0, 1)) > 0;
          });
          if (x) {
            const first = x.from || x.r.first, last = x.to || x.r.last, mid = E.addDays(first, 2);
            return { ri, ci, crop: row.cropId, thing: row.thing || '', id: x.p.id, bedId: x.p.bedId, first: E.d2s(first), mid: E.d2s(mid), last: E.d2s(last), dec1: E.d2s(dec1), jan1: E.d2s(new Date(A.planYear(), 0, 1)), col: t.cols[ci] };
          }
        }
      }
      return null;""")
    check("a subject for Show on the map: a planting picked over several days before Dec 1", bool(map_subj and map_subj["id"]), map_subj)
    if map_subj:
        was_date = js("return E.d2s(S.date);")
        def show_on_map_from(date_str):
            js("A.setView('map'); A.setDate(E.s2d(arg)); A.setView('harvest'); return 1;", date_str); wait(400)
            # Scroll the target cell clear of the sticky crop-name and season columns before clicking
            js("""const sc = hook('fc-scroll'), tbl = hook('fc-table'), tr = [...tbl.querySelectorAll('tbody tr.np-fc-row')].find(r => r.dataset.crop === arg.crop && (r.dataset.thing || '') === arg.thing);
              const cols = [...tbl.querySelectorAll('thead th[data-col]')].map(th => th.dataset.col), ci = cols.indexOf(arg.col);
              if (!sc || !tr || ci < 0) return false;
              const td = tr.querySelectorAll('td.np-fc-c')[ci], edge = tbl.querySelector('thead .np-fc-total').getBoundingClientRect().right;
              if (td) sc.scrollLeft = Math.max(0, sc.scrollLeft + td.getBoundingClientRect().left - edge - 12);
              return true;""", map_subj); wait(200)
            thing_sel = f'[data-thing="{map_subj["thing"]}"]' if map_subj["thing"] else ':not([data-thing])'
            row_loc = page.locator(f'[data-hook="fc-table"] tbody tr.np-fc-row[data-crop="{map_subj["crop"]}"]{thing_sel}').first
            ci_now = js("return table().cols.indexOf(arg.col);", map_subj)
            if isinstance(ci_now, int) and ci_now >= 0:
                row_loc.locator("td.np-fc-c").nth(ci_now).click(); wait(400)
            btn_sel = f'[data-hook="fc-from"] [data-hook="fc-from-row"][data-planting="{map_subj["id"]}"] [data-hook="fc-from-map"]'
            if has(btn_sel):
                page.locator(btn_sel).first.click(); wait(400)
            return js("""const here = S.engine.cropsAt(arg.bedId, S.date).map(r => r.planting.id);
              return { view: S.view, date: E.d2s(S.date), sel: S.sel, inBed: here.includes(arg.id) };""", map_subj)
        after_dec = show_on_map_from(map_subj["dec1"])
        check("with the Map on Dec 1, Show on the map for an earlier planting moves to its first picking with it selected and in its bed",
              after_dec["view"] == "map" and after_dec["date"] == map_subj["first"] and after_dec["sel"] == {"type": "planting", "id": map_subj["id"]} and after_dec["inBed"] is True,
              {"subj": map_subj, "got": after_dec})
        during_pick = show_on_map_from(map_subj["mid"])
        check("when the planting is already being picked on the Map's day, Show on the map keeps that day with it selected and in its bed",
              during_pick["view"] == "map" and during_pick["date"] == map_subj["mid"] and during_pick["sel"] == {"type": "planting", "id": map_subj["id"]} and during_pick["inBed"] is True,
              {"subj": map_subj, "got": during_pick})
        before_pick = show_on_map_from(map_subj["jan1"])
        check("with the Map on a day before the planting is picked, Show on the map moves forward to its first picking",
              before_pick["view"] == "map" and before_pick["date"] == map_subj["first"] and before_pick["sel"] == {"type": "planting", "id": map_subj["id"]} and before_pick["inBed"] is True,
              {"subj": map_subj, "got": before_pick})
        js("A.setDate(E.s2d(arg)); A.setView('harvest'); return 1;", was_date); wait(400)

    # Search input (#550): editing in the middle keeps the cursor where it is, so multi-letter corrections work
    search_subj = js("""const m = HV.model(), row = m.rows.find(r => r.total > 0 && /^[a-z]{6,}$/i.test(r.name));
      return row ? { crop: row.cropId, word: row.name.toLowerCase() } : null;""")
    check("a subject for the search check: a crop with a name of at least six letters", bool(search_subj and search_subj["word"]), search_subj)
    if search_subj:
        word = search_subj["word"]
        typo = word[:2] + word[4:]
        show_key = page.locator(".np-fc-menu[data-menu=show] > .np-key")
        if show_key.count(): show_key.click()   # on a very wide screen the choices stand open in the head
        page.focus("#hvSearch"); wait(100)
        page.keyboard.type(typo); wait(200)
        for _ in range(len(word) - 4):
            page.keyboard.press("ArrowLeft")
        page.keyboard.type(word[2]); wait(150)
        mid_edit = js("const el = $('hvSearch'); return { val: el ? el.value : null, start: el ? el.selectionStart : -1, end: el ? el.selectionEnd : -1, focused: document.activeElement === el };")
        page.keyboard.type(word[3]); wait(200)
        done_edit = js("""const el = $('hvSearch'), rows = [...document.querySelectorAll('[data-hook="fc-table"] tbody tr.np-fc-row')].map(tr => tr.dataset.crop);
          return { val: el ? el.value : null, start: el ? el.selectionStart : -1, end: el ? el.selectionEnd : -1, focused: document.activeElement === el, matched: rows.includes(arg.crop) };""", search_subj)
        check("typing in the middle of the search keeps the cursor in place across letters and finds the crop",
              mid_edit["val"] == word[:3] + word[4:] and mid_edit["start"] == 3 and mid_edit["end"] == 3 and mid_edit["focused"] is True
              and done_edit["val"] == word and done_edit["start"] == 4 and done_edit["end"] == 4 and done_edit["focused"] is True and done_edit["matched"] is True,
              {"word": word, "typo": typo, "mid": mid_edit, "done": done_edit})
        page.fill("#hvSearch", ""); wait(300); page.keyboard.press("Escape")

    # ══ #769: clearing a saved buyer request keeps it safe with inline Restore / Remove across both save actions and reload ══
    bd_sub = js("""const m = HV.model('commercial'), eng = S.engine, weeks = F.periods(m, 'week');
      const okRow = r => r.total > 0 && !r.thing && r.group === 'produce'
        && !!window.LRFSuccessions && LRFSuccessions.plans(eng, eng.crop(r.cropId))
        && r.unit === eng.unitOf(eng.crop(r.cropId));
      const row = m.rows.find(r => r.key === 'basil|lb' && okRow(r))
        || m.rows.find(r => okRow(r) && !F.counted(r.unit))
        || m.rows.find(okRow);
      const otherProd = m.rows.find(r => r.key !== row?.key && okRow(r) && F.counted(r.unit))
        || m.rows.find(r => r.key !== row?.key && r.total > 0);
      const cust = (S.plan.customers || []).find(c => c && c.id && c.name);
      if (!row || !otherProd || !cust) return null;
      const fullWeeks = weeks.filter(w => w.i1 - w.i0 === 6 && F.sendShown(F.sum(row.days, w.i0, w.i1), row.unit) >= 1);
      const wk = fullWeeks.find(w => w.key === '2027-06-21') || fullWeeks[0];
      const otherWk = fullWeeks.find(w => w.key !== wk?.key) || weeks.find(w => w.key !== wk?.key);
      if (!wk || !otherWk) return null;
      const avail = F.sendShown(F.sum(row.days, wk.i0, wk.i1), row.unit);
      const unitWord = F.unitWord(6, row.unit, row.group) || 'each';
      return {
        key: row.key, cropId: row.cropId, name: row.name, unit: row.unit, unitWord,
        week: wk.key, otherWeek: otherWk.key,
        otherKey: otherProd.key, otherUnit: otherProd.unit, otherCounted: F.counted(otherProd.unit),
        avail, custId: cust.id, custName: cust.name,
        origDemand: S.plan.lrfNext?.buyerDemand ? JSON.parse(JSON.stringify(S.plan.lrfNext.buyerDemand)) : null,
        plantingsBefore: JSON.stringify(S.plan.plantings),
      };""")
    check("#769: staged commercial plannable crop, second week, second product and customer for blank saved-request checks",
          bool(bd_sub and bd_sub["key"] and bd_sub["week"] and bd_sub["custId"]), bd_sub)
    if bd_sub:
        def reload_and_read(wk_key, prod_key):
            wait(900)
            page.reload()
            page.wait_for_function("window.LRFApp && LRFApp.state.ready", timeout=30000)
            wait(400)
            js("A.setView('harvest'); return 1;"); wait(300)
            return js("""const list = S.plan.lrfNext?.buyerDemand || [];
              return {
                all: list,
                here: list.filter(x => x.product === arg.prod && x.week === arg.wk),
                otherWk: list.filter(x => x.product === arg.prod && x.week === arg.otherWk),
                otherProd: list.filter(x => x.product === arg.otherProd && x.week === arg.wk),
              };""", {"prod": prod_key, "wk": wk_key, "otherWk": bd_sub["otherWeek"], "otherProd": bd_sub["otherKey"]})

        def open_bd(prod_key, wk_key):
            js("""for (const d of document.querySelectorAll('dialog[open]')) { d.close(); d.remove(); }
              HV.openBuyerDemand(arg.prod, arg.wk); return 1;""", {"prod": prod_key, "wk": wk_key})
            wait(250)

        def bd_dlg():
            return page.locator('dialog[open][aria-label="Weekly buyer demand"]').last

        T = 4000
        try:
            # Stage sentinel records in another week and another product, plus Corner Bistro 6 + Lake Cafe 4 in target week
            open_bd(bd_sub["key"], bd_sub["otherWeek"])
            bd_dlg().get_by_label("Buyer", exact=True).fill(bd_sub["custName"], timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").fill("5", timeout=T)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)

            open_bd(bd_sub["otherKey"], bd_sub["week"])
            bd_dlg().get_by_label("Buyer", exact=True).fill(bd_sub["custName"], timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").fill("7", timeout=T)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)

            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_label("Buyer", exact=True).fill(bd_sub["custName"], timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").fill("6", timeout=T)
            bd_dlg().get_by_role("button", name="Add buyer", exact=True).click(timeout=T); wait(100)
            bd_dlg().get_by_label("Buyer", exact=True).last.fill("Lake Cafe", timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").last.fill("4", timeout=T)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)

            # Reopen, clear saved 6 to blank, change Lake Cafe 4 -> 3; inline Restore/Remove shown, Save demand blocked
            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").first.fill("", timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").last.fill("3", timeout=T)
            wait(150)
            blank_ui = js("""const d = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
              const blanks = hooks('fc-demand-blank', d).filter(el => !el.hidden);
              const restores = hooks('fc-demand-restore', d).filter(el => seen(el));
              const removes = hooks('fc-demand-remove', d).filter(el => seen(el));
              const inputs = [...d.querySelectorAll('input[aria-label="Ordered quantity"]')];
              const status = txt(d.querySelector('[role="status"]'));
              return {
                dialogs: document.querySelectorAll('dialog[open]').length,
                blankVisible: blanks.length === 1 && seen(blanks[0]),
                restoreLabel: restores[0] ? txt(restores[0]) : null,
                removeLabel: removes[0] ? txt(removes[0]) : null,
                firstInvalid: inputs[0]?.getAttribute('aria-invalid'),
                secondVal: inputs[1]?.value,
                status,
              };""")
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(150)
            blocked_save = js("""const d = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
              const firstAmt = d ? d.querySelector('input[aria-label="Ordered quantity"]') : null;
              const here = (S.plan.lrfNext?.buyerDemand || []).filter(x => x.product === arg.key && x.week === arg.week);
              return {
                stillOpen: !!d,
                focusedFirst: !!firstAmt && document.activeElement === firstAmt,
                here: here.map(x => [x.buyerId, x.amount]),
                status: d ? txt(d.querySelector('[role="status"]')) : null,
              };""", bd_sub)
            want_restore = f"Restore 6 {bd_sub['unitWord']}"
            check("#769: clearing a saved buyer quantity shows inline Restore and Remove, keeps other edits and blocks Save demand without dropping the saved row",
                  blank_ui["dialogs"] == 1 and blank_ui["blankVisible"] is True
                  and blank_ui["restoreLabel"] == want_restore and blank_ui["removeLabel"] == "Remove"
                  and blank_ui["firstInvalid"] == "true" and blank_ui["secondVal"] == "3"
                  and "9 ordered" in str(blank_ui["status"])
                  and blocked_save["stillOpen"] is True and blocked_save["focusedFirst"] is True
                  and sorted(blocked_save["here"]) == sorted([[bd_sub["custId"], 6], ["name/lake cafe", 4]]),
                  {"blank_ui": blank_ui, "blocked_save": blocked_save})

            # Restore, save and reload -> 6 + 3 = 9
            if blocked_save["stillOpen"]:
                bd_dlg().locator('[data-hook="fc-demand-restore"]:visible').click(timeout=T); wait(150)
                bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)
            after_restore = reload_and_read(bd_sub["week"], bd_sub["key"])
            check("#769: Restore, Save demand and reload keeps 6 + 3 = 9 with buyer identity and leaves other weeks and products untouched",
                  sorted([x["buyerId"], x["amount"]] for x in after_restore["here"]) == sorted([[bd_sub["custId"], 6], ["name/lake cafe", 3]])
                  and sum(x["amount"] for x in after_restore["here"]) == 9
                  and len(after_restore["otherWk"]) == 1 and after_restore["otherWk"][0]["amount"] == 5
                  and len(after_restore["otherProd"]) == 1 and after_restore["otherProd"][0]["amount"] == 7,
                  after_restore)

            # Explicit Remove, save and reload -> 3
            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").first.fill("", timeout=T); wait(100)
            bd_dlg().locator('[data-hook="fc-demand-remove"]:visible').click(timeout=T); wait(150)
            rem_ui = js("""const d = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
              const rem = hooks('fc-demand-removed', d).find(el => !el.hidden);
              const undoBtn = hooks('fc-demand-restore-removed', d).find(el => seen(el));
              return { removedVisible: !!rem && seen(rem), undoLabel: undoBtn ? txt(undoBtn) : null, status: txt(d.querySelector('[role="status"]')) };""")
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)
            after_remove = reload_and_read(bd_sub["week"], bd_sub["key"])
            check("#769: explicit Remove, Save demand and reload saves only 3 and drops the removed buyer",
                  rem_ui["removedVisible"] is True and rem_ui["undoLabel"] == want_restore and "3 ordered" in str(rem_ui["status"])
                  and [[x["buyerId"], x["amount"]] for x in after_remove["here"]] == [["name/lake cafe", 3]]
                  and len(after_remove["otherWk"]) == 1 and len(after_remove["otherProd"]) == 1,
                  {"rem_ui": rem_ui, "after_remove": after_remove})

            # Cancel with no save -> 6 + 4 = 10
            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").first.fill("4", timeout=T)
            bd_dlg().get_by_role("button", name="Add buyer", exact=True).click(timeout=T); wait(100)
            bd_dlg().get_by_label("Buyer", exact=True).last.fill(bd_sub["custName"], timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").last.fill("6", timeout=T)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)

            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").last.fill("", timeout=T)
            bd_dlg().locator('[data-hook="fc-demand-remove"]:visible').click(timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").first.fill("3", timeout=T)
            bd_dlg().get_by_role("button", name="Cancel", exact=True).click(timeout=T); wait(200)
            after_cancel = reload_and_read(bd_sub["week"], bd_sub["key"])
            check("#769: Cancel without saving preserves 6 + 4 = 10 after reload",
                  sorted([x["buyerId"], x["amount"]] for x in after_cancel["here"]) == sorted([[bd_sub["custId"], 6], ["name/lake cafe", 4]])
                  and sum(x["amount"] for x in after_cancel["here"]) == 10,
                  after_cancel)

            # Deliberate zero (0) removes separately from blank, and an unused blank new row may stay blank
            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_role("button", name="Add buyer", exact=True).click(timeout=T); wait(100)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").nth(1).fill("0", timeout=T); wait(100)
            zero_blanks = js("const d = document.querySelector('dialog[open][aria-label=\"Weekly buyer demand\"]'); return hooks('fc-demand-blank', d).filter(el => !el.hidden).length;")
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)
            after_zero = reload_and_read(bd_sub["week"], bd_sub["key"])
            check("#769: deliberate zero removes that buyer cleanly without a blank prompt and an unused blank new row may stay blank",
                  zero_blanks == 0 and [[x["buyerId"], x["amount"]] for x in after_zero["here"]] == [["name/lake cafe", 4]],
                  {"zero_blanks": zero_blanks, "after_zero": after_zero})

            # Last remaining buyer: blank blocks save, invalid blocks save, Remove empties the week while keeping other week/product
            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").fill("", timeout=T)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(150)
            last_blank_blocked = js("return !!document.querySelector('dialog[open][aria-label=\"Weekly buyer demand\"]') && (S.plan.lrfNext?.buyerDemand || []).filter(x => x.product === arg.key && x.week === arg.week).length === 1;", bd_sub)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").fill("-2", timeout=T)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(150)
            last_invalid_blocked = js("return !!document.querySelector('dialog[open][aria-label=\"Weekly buyer demand\"]') && (S.plan.lrfNext?.buyerDemand || []).filter(x => x.product === arg.key && x.week === arg.week).length === 1;", bd_sub)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").fill("", timeout=T); wait(100)
            bd_dlg().locator('[data-hook="fc-demand-remove"]:visible').click(timeout=T); wait(100)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)
            after_last = reload_and_read(bd_sub["week"], bd_sub["key"])
            check("#769: last remaining buyer blocks blank and invalid input, and explicit Remove empties the week without disturbing other weeks or products",
                  last_blank_blocked is True and last_invalid_blocked is True
                  and len(after_last["here"]) == 0
                  and len(after_last["otherWk"]) == 1 and len(after_last["otherProd"]) == 1,
                  {"last_blank_blocked": last_blank_blocked, "last_invalid_blocked": last_invalid_blocked, "after_last": after_last})

            # Counted unit invalid decimal blocked too
            counted_invalid_ok = True
            if bd_sub["otherCounted"]:
                open_bd(bd_sub["otherKey"], bd_sub["week"])
                bd_dlg().get_by_role("spinbutton", name="Ordered quantity").fill("1.5", timeout=T)
                bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(150)
                counted_invalid_ok = js("const d = document.querySelector('dialog[open][aria-label=\"Weekly buyer demand\"]'); const ok = !!d && (S.plan.lrfNext?.buyerDemand || []).find(x => x.product === arg.otherKey && x.week === arg.week)?.amount === 7; if (d) d.close(); return ok;", bd_sub)
            check("#769: counted unit rejects fractional quantity and keeps the saved request", counted_invalid_ok)

            # Save and plan the shortfall… with uncapped grower entry and gap large enough to enable it
            over_base = int(bd_sub["avail"]) + 6
            over_edit = int(bd_sub["avail"]) + 4
            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_label("Buyer", exact=True).fill(bd_sub["custName"], timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").fill("6", timeout=T)
            bd_dlg().get_by_role("button", name="Add buyer", exact=True).click(timeout=T); wait(100)
            bd_dlg().get_by_label("Buyer", exact=True).last.fill("Lake Cafe", timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").last.fill(str(over_base), timeout=T)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)

            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").first.fill("", timeout=T)
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").last.fill(str(over_edit), timeout=T)
            wait(150)
            plan_btn = bd_dlg().get_by_role("button", name="Save and plan the shortfall")
            btn_enabled = plan_btn.is_enabled()
            plan_btn.click(timeout=T); wait(250)
            shortfall_blocked = js("""const d = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
              const here = (S.plan.lrfNext?.buyerDemand || []).filter(x => x.product === arg.key && x.week === arg.week);
              return { stillOpen: !!d, view: S.view, here: here.map(x => [x.buyerId, x.amount]) };""", bd_sub)
            check("#769: Save and plan the shortfall is blocked by an unresolved blank, keeps the saved row and does not send a false total to Successions",
                  btn_enabled is True and shortfall_blocked["stillOpen"] is True and shortfall_blocked["view"] == "harvest"
                  and sorted(shortfall_blocked["here"]) == sorted([[bd_sub["custId"], 6], ["name/lake cafe", over_base]]),
                  {"btn_enabled": btn_enabled, "shortfall_blocked": shortfall_blocked})

            # Restore then Save and plan the shortfall -> opens Successions with true shortfall (6 + over_edit - avail)
            want_gap_restored = round(6 + over_edit - bd_sub["avail"], 6)
            if shortfall_blocked["stillOpen"]:
                bd_dlg().locator('[data-hook="fc-demand-restore"]:visible').click(timeout=T); wait(150)
                plan_btn.click(timeout=T); wait(400)
            page.wait_for_function("LRFMapPage.acts().mode() === 'succession'")
            after_plan_restore = js("""return {
              view: (S.view === 'map' && LRFMapPage.acts().mode() === 'succession' ? 'succession' : S.view),
              want: Number(LRFSuccessions.state.D.want) || null,
              here: (S.plan.lrfNext?.buyerDemand || []).filter(x => x.product === arg.key && x.week === arg.week).map(x => [x.buyerId, x.amount]),
            };""", bd_sub)
            check("#769: after Restore, Save and plan the shortfall saves both buyers and sends the full shortfall to Successions",
                  after_plan_restore["view"] == "succession" and abs((after_plan_restore["want"] or 0) - want_gap_restored) < 1e-6
                  and sorted(after_plan_restore["here"]) == sorted([[bd_sub["custId"], 6], ["name/lake cafe", over_edit]]),
                  {"want": want_gap_restored, "got": after_plan_restore})

            # Explicit Remove then Save and plan the shortfall -> sends reduced shortfall (over_edit - avail)
            js("A.setView('harvest'); return 1;"); wait(300)
            open_bd(bd_sub["key"], bd_sub["week"])
            bd_dlg().get_by_role("spinbutton", name="Ordered quantity").first.fill("", timeout=T); wait(100)
            bd_dlg().locator('[data-hook="fc-demand-remove"]:visible').click(timeout=T); wait(150)
            bd_dlg().get_by_role("button", name="Save and plan the shortfall").click(timeout=T); wait(400)
            want_gap_removed = round(over_edit - bd_sub["avail"], 6)
            page.wait_for_function("LRFMapPage.acts().mode() === 'succession'")
            after_plan_remove = js("""return {
              view: (S.view === 'map' && LRFMapPage.acts().mode() === 'succession' ? 'succession' : S.view),
              want: Number(LRFSuccessions.state.D.want) || null,
              here: (S.plan.lrfNext?.buyerDemand || []).filter(x => x.product === arg.key && x.week === arg.week).map(x => [x.buyerId, x.amount]),
              plantingsSame: JSON.stringify(S.plan.plantings) === arg.plantingsBefore,
            };""", bd_sub)
            check("#769: after explicit Remove, Save and plan the shortfall sends the remaining shortfall and never modifies plantings",
                  after_plan_remove["view"] == "succession" and abs((after_plan_remove["want"] or 0) - want_gap_removed) < 1e-6
                  and after_plan_remove["here"] == [["name/lake cafe", over_edit]]
                  and after_plan_remove["plantingsSame"] is True,
                  {"want": want_gap_removed, "got": after_plan_remove})

            # #741: one buyer on two rows, the second typed with two spaces: nothing is saved until the grower combines them or edits one
            js("A.setView('harvest'); return 1;"); wait(300)
            def two_rows(second="20"):
                open_bd(bd_sub["key"], bd_sub["otherWeek"])
                bd_dlg().get_by_label("Buyer", exact=True).first.fill(bd_sub["custName"], timeout=T)
                bd_dlg().get_by_role("spinbutton", name="Ordered quantity").first.fill("20", timeout=T)
                bd_dlg().get_by_role("button", name="Add buyer", exact=True).click(timeout=T); wait(100)
                bd_dlg().get_by_label("Buyer", exact=True).last.fill(bd_sub["custName"].replace(" ", "\u00a0 ").lower(), timeout=T)
                bd_dlg().get_by_role("spinbutton", name="Ordered quantity").last.fill(second, timeout=T)
                bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)
            there = lambda: js("return (S.plan.lrfNext?.buyerDemand || []).filter(x => x.product === arg.key && x.week === arg.otherWeek).map(x => [x.buyerId, x.buyer, x.amount]);", bd_sub)
            had = there(); two_rows(); held = there()
            offered = bd_dlg().locator('[data-hook="fc-demand-twice"]:visible').count()
            shot("buyer-twice")
            bd_dlg().locator('[data-hook="fc-demand-combine"]:visible').click(timeout=T); wait(100)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)
            combined = there()
            check("#741: a buyer typed a second time with other spaces is not saved as another: Combine quantities keeps one row of 40 under its own name",
                  offered == 1 and held == had and combined == [[bd_sub["custId"], bd_sub["custName"], 40]], {"had": had, "held": held, "offered": offered, "combined": combined})
            two_rows()
            bd_dlg().locator('[data-hook="fc-demand-edit"]:visible').click(timeout=T); wait(100)
            page.keyboard.type("0")
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)
            edited = there()
            # two rows saved long ago for one buyer: both stand until the grower opens the week and settles them
            js("""const before = S.plan.lrfNext.buyerDemand, x = before.find(x => x.product === arg.key && x.week === arg.otherWeek);
              A.commit('Two rows', [{ kind: 'own', key: 'buyerDemand', before, after: [...before, { ...x, id: 'old-row', buyerId: 'name/old', buyer: x.buyer.replace(' ', '  ') }] }]); return 1;""", bd_sub)
            open_bd(bd_sub["key"], bd_sub["otherWeek"])
            old = [len(there()), bd_dlg().locator('[data-hook="fc-demand-twice"]:visible').count()]
            js("for (const d of document.querySelectorAll('dialog[open]')) { d.close(); d.remove(); } return 1;")
            check("#741: Edit on the second row, set to 0, leaves the first row's 20; two rows saved before both stay, and opening their week offers to settle them",
                  edited == [[bd_sub["custId"], bd_sub["custName"], 20]] and old == [2, 1], {"edited": edited, "old": old})
            # two accounts a space apart: a saved row turned to the other's own spelling is the other's
            js("""const before = S.plan.lrfNext.buyerDemand, near = { id: 'c-near', name: arg.custName.replace(' ', '  '), kind: 'wholesale', share: 0, prices: {} };
              A.commit('One row', [{ kind: 'own', key: 'buyerDemand', before, after: before.filter(x => x.id !== 'old-row') }]);
              A.commit('An account a space apart', [{ kind: 'customer', before: null, after: near }]); return 1;""", bd_sub)
            open_bd(bd_sub["key"], bd_sub["otherWeek"])
            bd_dlg().get_by_label("Buyer", exact=True).first.fill(bd_sub["custName"].replace(" ", "  "), timeout=T)
            bd_dlg().get_by_role("button", name="Save demand", exact=True).click(timeout=T); wait(200)
            turned = there()
            js("A.commit('Without it', [{ kind: 'customer', before: S.plan.customers.find(c => c.id === 'c-near'), after: null }]); return 1;")
            check("#741: a saved row turned to the spelling of another account goes to that account", turned == [["c-near", bd_sub["custName"].replace(" ", "  "), 20]], turned)
        except Exception as exc:
            check("#769: buyer demand checks completed without dialog error", False, str(exc))
        finally:
            js("""for (const d of document.querySelectorAll('dialog[open]')) { d.close(); d.remove(); }
              const before = S.plan.lrfNext?.buyerDemand || null;
              const after = Array.isArray(arg.origDemand) && arg.origDemand.length ? arg.origDemand : null;
              A.commit('Restore buyer demand after #769 check', [{ kind: 'own', key: 'buyerDemand', before, after }]);
              A.setView('harvest'); return 1;""", bd_sub)
            wait(900)

    # ══ #743: both buyer views (Weekly buyer demand and Chef season sheet) agree across both year views on a New Year commitment ══
    ny743 = js("""const y0 = A.planYear(), y1 = y0 + 1;
      const nyMon = F.monday(new Date(y1, 0, 1)), nyKey = E.d2s(nyMon), nySun = E.addDays(nyMon, 6);
      const cust = (S.plan.customers || []).find(c => c && c.id && c.name);
      const m0 = F.build(S.engine, { year: y0, use: 'commercial' }), m1 = F.build(S.engine, { year: y1, use: 'commercial' });
      const r0 = m0.rows.find(r => r.key === 'kale|bunch'), r1 = m1.rows.find(r => r.key === 'kale|bunch');
      if (!cust || !r0 || !r1 || nyMon.getFullYear() !== y0 || nySun.getFullYear() !== y1) return null;
      const dec = F.sum(r0.days, m0.index(nyMon), m0.index(new Date(y0, 11, 31)));
      const jan = F.sum(r1.days, m1.index(new Date(y1, 0, 1)), m1.index(nySun));
      return {
        y0, y1, nyKey, fullWhole: F.sendShown(dec + jan, 'bunch'), ask: F.sendShown((dec + jan) * cust.share / 100, 'bunch'),
        custId: cust.id, custName: cust.name, farm: S.plan.settings.farm || '',
        origYear: y0, origDemand: S.plan.lrfNext?.buyerDemand ? JSON.parse(JSON.stringify(S.plan.lrfNext.buyerDemand)) : null,
        monLabel: F.MONTHS[nyMon.getMonth()] + ' ' + nyMon.getDate(),
      };""")
    if ny743:
        try:
            res743 = js("""const before = S.plan.lrfNext?.buyerDemand || null;
              const entry = { id: JSON.stringify([arg.nyKey, 'kale|bunch', arg.custId]), buyerId: arg.custId, buyer: arg.custName, week: arg.nyKey, product: 'kale|bunch', cropId: 'kale', name: 'Kale', unit: 'bunch', amount: arg.ask };
              A.commit('Stage #743 New Year buyer request', [{ kind: 'own', key: 'buyerDemand', before, after: [...(before || []).filter(x => !(x.product === 'kale|bunch' && x.week === arg.nyKey)), entry] }]);
              const readYear = yr => {
                A.setFarmInfo({ farm: arg.farm, year: yr });
                for (const d of document.querySelectorAll('dialog[open]')) { d.close(); d.remove(); }
                HV.openBuyerDemand('kale|bunch', arg.nyKey);
                const bd = document.querySelector('dialog[open][aria-label="Weekly buyer demand"]');
                const bdStatus = bd ? txt(bd.querySelector('[role="status"]')) : null;
                if (bd) { bd.close(); bd.remove(); }
                const shareBtn = $('hvShareBtn');
                if (shareBtn) shareBtn.click();
                const sd = document.querySelector('dialog#hvShare[open]');
                let sheetLine = null;
                if (sd) {
                  const sel = $('hvShareFor');
                  const opt = [...sel.options].find(o => o.textContent.trim() === arg.custName);
                  if (opt) { sel.value = opt.value; sel.dispatchEvent(new Event('change')); }
                  const reqEl = sd.querySelector('[data-hook="fc-share-req"][data-product="kale|bunch"]');
                  sheetLine = reqEl ? txt(reqEl) : null;
                  sd.close(); sd.remove();
                }
                return { bdStatus, sheetLine };
              };
              return { yr0: readYear(arg.y0), yr1: readYear(arg.y1) };""", ny743)
            want_avail = f"{ny743['fullWhole']} forecast available"
            want_sheet = f"Kale: {ny743['ask']} bunches, week of {ny743['monLabel']}. The forecast covers it."
            check("#743: Weekly buyer demand and Chef season sheet both show a New Year request of the kitchen's whole share covered by the full 7-day week from both year views",
                  bool(res743)
                  and want_avail in str(res743["yr0"]["bdStatus"]) and f"{ny743['ask']} ordered" in str(res743["yr0"]["bdStatus"])
                  and want_avail in str(res743["yr1"]["bdStatus"]) and f"{ny743['ask']} ordered" in str(res743["yr1"]["bdStatus"])
                  and res743["yr0"]["sheetLine"] == want_sheet and res743["yr1"]["sheetLine"] == want_sheet,
                  {"want_avail": want_avail, "want_sheet": want_sheet, "got": res743})
        finally:
            js("""for (const d of document.querySelectorAll('dialog[open]')) { d.close(); d.remove(); }
              A.setFarmInfo({ farm: arg.farm, year: arg.origYear });
              const before = S.plan.lrfNext?.buyerDemand || null;
              const after = Array.isArray(arg.origDemand) && arg.origDemand.length ? arg.origDemand : null;
              A.commit('Restore plan after #743 check', [{ kind: 'own', key: 'buyerDemand', before, after }]);
              A.setView('harvest'); return 1;""", ny743)
            wait(300)

    # ══ Picked: what was picked against its forecast, on a July day of the plan's year ══
    summer = browser.new_context(viewport={"width": 1440, "height": 900}, color_scheme="light").new_page()
    summer.on("pageerror", lambda e: errors.append(str(e)))
    summer.clock.set_fixed_time(f"{page.evaluate('LRFApp.planYear()')}-07-15T12:00:00-04:00")
    summer.goto(url); summer.wait_for_function("window.LRFApp && LRFApp.state.ready"); load_farm(summer); summer.evaluate("LRFApp.setView('harvest')"); summer.wait_for_timeout(900)
    # one crop picked at three quarters of its forecast every week, from beds that rest on one yield
    got = summer.evaluate("(arg) => { " + PRE + """ const m = HV.model('commercial'), today = A.today(), weeks = F.periods(m, 'week').filter(w => E.d2s(w.end) < today);
      const try1 = row => { const entries = weeks.flatMap((w, k) => row.plantings.map((x, j) => ({ x, j, n: F.share(x, w.i0, w.i1, true) })).filter(y => y.n > 1e-9).map(({ x, j, n }) => ({ id: `t${k}-${j}`, plantingId: x.p.id, cropId: row.cropId, name: row.name, space: '', date: E.d2s(w.start), unit: row.unit, thing: '', marketable: n * 0.75, culls: 0, use: 'commercial' })));
        const x = entries.length && LRFPicked.read(m, S.engine, entries, today).rows.find(y => y.row === row); return x && x.advice && x.advice.what === 'lower' && x.advice.yield && x.advice.rest.now > 1 ? { entries, x } : null; };
      const found = m.rows.filter(r => !r.thing).map(try1).find(Boolean); if (!found) return null;
      A.commit('Harvests', [{ kind: 'own', key: 'harvestEntries', before: null, after: found.entries }]);
      return { crop: found.x.row.cropId, yield: found.x.advice.yield, picked: Math.round(found.x.picked * found.x.price), forecast: Math.round(found.x.forecast * found.x.price), worth: found.x.row.worth }; }""")
    check("the farm has a crop to pick under its forecast on July 15", got)
    if got:
        summer.wait_for_timeout(700); summer.locator("#hvWrap .np-seg button", has_text="Picked").click(); summer.wait_for_timeout(600)
        lead = [parse(x) for x in re.findall(r"\$[\d,]+", summer.locator("#hvFigs").inner_text())]
        check("Picked says what was picked of what was forecast for the same weeks", len(lead) == 2 and abs(lead[0] - got["picked"]) <= 1 and abs(lead[1] - got["forecast"]) <= 1, [lead, got])
        check("a crop a quarter under every week says so", summer.locator(f'[data-hook="fc-picked-row"][data-crop="{got["crop"]}"] .np-fc-off').inner_text() == "−25%")
        at = "(y) => LRFApp.state.engine.harvestFor(y.kind === 'crops' ? y.id : LRFApp.state.engine.variety(y.id).cropId, y.kind === 'varieties' ? y.id : undefined).cells[y.env].value"
        summer.locator('[data-hook="fc-card"][data-what="lower"] [data-hook="fc-card-do"]').click(); summer.wait_for_timeout(900)
        low = summer.evaluate(at, got["yield"])
        check("Lower it takes a quarter off its yield, and the card goes", abs(low - got["yield"]["value"] * 0.75) < 0.002 and not summer.locator('[data-hook="fc-card"]').count(), [low, got["yield"]])
        summer.evaluate("LRFApp.undo()"); summer.wait_for_timeout(900)
        check("Undo puts the yield and the card back", abs(summer.evaluate(at, got["yield"]) - got["yield"]["value"]) < 1e-9 and summer.locator('[data-hook="fc-card"][data-what="lower"]').count() == 1)
        summer.locator('[data-hook="fc-card-shut"]').click(); summer.wait_for_timeout(400)
        check("a card closed is gone, and its crop still says how far off it is", not summer.locator('[data-hook="fc-card"]').count() and summer.locator(".np-fc-off[data-way=under]").count() == 1)
    summer.context.close()

    check("the page raised no error", not errors, errors[:4])
    browser.close()
finish()
