"""Deliberate faults for the Forecast page (E3): its tab and title, "?" and its words, the line of figures, the table in amounts and
in dollars, its week and season totals, "Whole season", the popup's rows and tags, the list to send, the kept forecast and the call
by month. Each is put into a copy of the app folder, and a line of forecast_check.py that passed with no fault in it must fail.
usage: python3 -I mutate_forecast.py <app> <scratch> <tests-dir> [page | list] [words…]     env FROM=, TO= to run a part
page: against forecast_check.py (about half a minute a fault).
list: how many faults there are, and nothing else.
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"; words = [w.lower() for w in sys.argv[5:]]
def alone(cmd, timeout, env=None, cwd=None):
    """Runs one check in a process group of its own. When it is done or out of time, that group is stopped, and so is whatever it
    started and left behind (known by a mark put in its environment): its own browsers and services, and nobody else's."""
    mark = "LRF_FAULT_RUN=%d.%d" % (os.getpid(), time.time_ns())
    p = subprocess.Popen(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True, cwd=cwd, env={**(env or os.environ), **dict([mark.split("=")])}, start_new_session=True)
    try: out, err = p.communicate(timeout=timeout)
    except subprocess.TimeoutExpired:
        os.killpg(p.pid, signal.SIGTERM)   # the browser's driver closes its browsers when it is asked to stop
        try: out, err = p.communicate(timeout=10)
        except subprocess.TimeoutExpired: os.killpg(p.pid, signal.SIGKILL); out, err = p.communicate()
        out += "\ntimed out"
    try: os.killpg(p.pid, signal.SIGKILL)
    except OSError: pass
    for pid in [x for x in (os.listdir("/proc") if os.path.isdir("/proc") else []) if x.isdigit()]:
        try:
            if mark.encode() in open("/proc/%s/environ" % pid, "rb").read().split(b"\0"): os.kill(int(pid), signal.SIGKILL)
        except OSError: pass
    return out, err
HV, FC, UI, CSS, IDX = "js/harvestview.js", "js/forecast.js", "js/ui.js", "css/app.css", "index.html"
PAGE = [
 ("the tab still reads Harvest", IDX, 'aria-pressed="false" title="What the plan gives and earns, week by week, and over the season">Forecast</button>', 'aria-pressed="false" title="What the plan gives and earns, week by week, and over the season">Harvest</button>'),
 ("the page's paragraph stands on the page", HV, "h('div.fc-lead', { id: 'hvLead', hidden: true,", "h('div.fc-lead', { id: 'hvLead', hidden: false,"),
 ("\"?\" says DTM", HV, "' Days to harvest are the same in every month,", "' DTM is the same in every month,"),
 ("\"?\" names two patterns", HV, "h('br'), 'Clear: all of it on the day it is ready.', ", ""),
 ("the season figure is the week's", HV, "fig('season', '', money(season), `projected revenue", "fig('season', '', money(weekWorth), `projected revenue"),
 # his note of Nov 20: projected revenue leads at the largest size, with the season's own figures under it, in financial words
 ("projected revenue is no larger than the figures beside it", CSS, ".fc-fig.lead b { font: 700 var(--type-32)/1 var(--display);", ".fc-fig.lead b { font: 700 var(--type-18)/1 var(--display);"),
 ("revenue by kind is the week's", HV, "worth: m.rows.filter(r => r.group === g).reduce((n, r) => n + r.worth, 0)", "worth: now.list.filter(x => x.row.group === g).reduce((n, x) => n + x.worth, 0)"),
 ("the week's figure leaves out the microgreens the bars count", HV, "weekWorth = m.rows.reduce((n, r) => n + F.sum(r.value, wk.i0, wk.i1), 0);", "weekWorth = m.rows.filter(r => r.group !== 'micro').reduce((n, r) => n + F.sum(r.value, wk.i0, wk.i1), 0);"),
 ("the season's trays are the week's", HV, "const trays = F.shown(all.trays), stems = F.shown(all.stems);", "const trays = F.shown(now.trays), stems = F.shown(all.stems);"),
 ("the week's revenue stands under the lead, not beside it", CSS, ".fc-fig.now { margin-left: auto; }", ".fc-fig.now { flex: 0 0 100%; }"),
 ("the lead still says worth", HV, "`projected revenue${worthSays ?", "`the season’s worth${worthSays ?"),
 ("the weekly bars are drawn against the first week, not the peak", HV, "W = 7, BAR = 5, H = 28, top = best.worth;", "W = 7, BAR = 5, H = 28, top = Math.max(1, shown[0].worth);"),
 ("the weekly bars leave out the last week with revenue", HV, "const shown = weeks.slice(first, last + 1),", "const shown = weeks.slice(first, last),"),
 ("the orange bar is not the week in hand", HV, "svg('g.fc-spark-week' + (w.c.key === wk.key ? '.now' : '')", "svg('g.fc-spark-week' + (i === 0 ? '.now' : '')"),
 ("a click on a bar goes nowhere", HV, "onclick: () => App.setDate(w.c.start) },\n        svg('title'", "onclick: null },\n        svg('title'"),
 ("the weekly bars keep their full width in a narrow window", CSS, ".fc-spark { flex: 0 1 auto; min-width: 0; max-width: 100%; height: auto;", ".fc-spark { flex: none;"),
 ("the Season heading sorts nothing", HV, "      const part = ordered(rows.filter(r => r.group === g));", "      const part = rows.filter(r => r.group === g);"),
 ("highest first is lowest first", HV, "(order === 'high' ? b[0].worth - a[0].worth : a[0].worth - b[0].worth)", "(a[0].worth - b[0].worth)"),
 ("the sort goes from highest straight back to A to Z", HV, "const ORDERS = ['high', 'low', 'name'];", "const ORDERS = ['high', 'name', 'low'];"),
 ("the sort button is only as tall as its word", CSS, "width: 100%; min-height: var(--control-in); border: 0; background: none;", "border: 0; background: none;"),
 ("the sort button loses the keyboard's focus", HV, "if (kept && $('hvSort')) $('hvSort').focus();", ""),
 ("the table's foot still says worth", HV, "model().personal > 0 ? 'Revenue, commercial only' : 'Revenue'),", "model().personal > 0 ? 'Revenue, commercial only' : 'Worth, at each crop’s own price'),"),
 ("a dollar cell is the amount", HV, "const v = F.sum(series, c.i0, c.i1), text = cash$ ? cash(v) : qty(v, unit && unit.unit),", "const v = F.sum(series, c.i0, c.i1), text = qty(v, unit && unit.unit),"),
 ("dollars read what is picked, not what is sold", HV, "const seriesOf = (m, x) => (dollars() ? x.value :", "const seriesOf = (m, x) => (dollars() ? x.days :"),
 ("a crop's season in dollars is its amount", HV, "}, money(worth))\n", "}, money(whole))\n"),
 ("a week's worth leaves out the last crop", HV, "c => rows.reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0));", "c => rows.slice(0, -1).reduce((n, r) => n + F.sum(r.value, c.i0, c.i1), 0));"),
 ("in dollars no kind has a total", HV, "if (cash$ ? part.length > 0 : g !== 'produce' && part.length > 1) {", "if (cash$ ? false : g !== 'produce' && part.length > 1) {"),
 ("the whole season leaves out its last week", HV, "if (fit) return F.periods(m, 'week', s.i0, s.i1);", "if (fit) return F.periods(m, 'week', s.i0, s.i1 - 7);"),
 ("the whole season does not fit", CSS, "table.hv.fit { width: 100%; table-layout: fixed; }", "table.hv.fit { width: 100%; }"),
 ("a narrow cell's figure spills out", HV, "if (over()) tbl.classList.add('bare');", "if (false) tbl.classList.add('bare');"),
 ("a fitted figure is shortened from the dollar it was rounded to", HV, "onclick: row ? e => pressed(row, c, part, e.currentTarget) : null }, say(text, cash$ ? v : F.shown(v)));", "onclick: row ? e => pressed(row, c, part, e.currentTarget) : null }, say(text, cash$ ? Math.round(v) : F.shown(v)));"),
 ("a fitted cell's full figure is rounded", HV, "title: row ? `${row.name}, ${colTitle(c)}: ${full}`", "title: row ? `${row.name}, ${colTitle(c)}: ${text}`"),
 ("the popup counts the plantings of the whole season", HV, "const lead = `${F.amount(total, row.unit, row.group)} ${picked ? 'picked' : 'to sell'} · ${num(list.length)} planting", "const lead = `${F.amount(total, row.unit, row.group)} ${picked ? 'picked' : 'to sell'} · ${num(row.plantings.length)} planting"),
 ("the popup's rows have no photograph", HV, "        root.LRFThumbs.el({ varietyId: x.p.varietyId, cropId: x.p.cropId, color: eng.cropColor(x.r.c), label: x.r.c.vname || x.r.c.name, size: 40 }),\n        h('span', h('b.row-name'", "        h('span', h('b.row-name'"),
 ("every planting is tagged On demand", HV, "tag('pattern', PATTERN[x.pattern] || PATTERN.spread,", "tag('pattern', PATTERN.spread,"),
 ("no planting is tagged Own window", HV, "own ? tag('own', 'Own window',", "false ? tag('own', 'Own window',"),
 ("the list to send keeps a fraction of a thing counted", FC, "function sendShown(n, unit) { return counted(unit) ? (n > 0 ? Math.floor(n + 1e-6) : 0) : shown(n); }", "function sendShown(n, unit) { return shown(n); }"),
 ("the spreadsheet ignores the chosen crop kind", FC, "for (const item of offered(model, c, options)) {", "for (const item of offered(model, c, { ...options, group: '' })) {"),
 ("the spreadsheet keeps a crop rounded down to zero", FC, "if (amount <= 0) continue;", "if (amount < 0) continue;"),
 ("the spreadsheet keeps a variety of noughts", FC, ".filter(v => v.amount > 0) : [];", ".filter(v => v.amount >= 0) : [];"),
 ("the spreadsheet shows zero where no variety breakdown is offered", FC, "(crop[i] && !crop[i].breakdown ? '' : 0)", "0"),
 ("a dollar figure's popup lists plantings that earn nothing", HV, ".filter(x => x.here > 1e-9 && (!dollars() || x.here * (x.price || 0) > 1e-9) && shows.planting(x.p))", ".filter(x => x.here > 1e-9 && shows.planting(x.p))"),
 ("the list to send says nothing for each", FC, "return `${fmt(v)} ${w || 'each'}`;", "return `${fmt(v)}${w ? ' ' + w : ''}`;"),
 ("the kept forecast is worked out afresh at every call", FC, "    if (!mine.has(key)) mine.set(key, build(eng, options));\n    return mine.get(key);", "    mine.set(key, build(eng, options));\n    return build(eng, options);"),
 ("the kept forecast is kept for the first engine and never again", FC, "    let mine = KEPT.get(eng);\n    if (!mine) { mine = new Map(); KEPT.set(eng, mine); }", "    let mine = KEPT.get(KEPT) || KEPT.get(eng);\n    if (!mine) { mine = new Map(); KEPT.set(eng, mine); KEPT.set(KEPT, mine); }"),
 ("by month leaves out December", FC, "for (let k = 0; k < 12; k++) months.push(", "for (let k = 0; k < 11; k++) months.push("),
 ("a step into the next week leaves the old week marked", HV, "return [thisWeek(m).key, d.getFullYear(), d.getMonth(),", "return ['', d.getFullYear(), d.getMonth(),"),
 ("a step into the next month, inside one week, leaves the old month marked", HV, "return [thisWeek(m).key, d.getFullYear(), d.getMonth(),", "return [thisWeek(m).key, d.getFullYear(), 0,"),
 ("by the day, a step of one day leaves the old day marked", HV, "d.getMonth(), grain === 'day' ? todayIndex(m) : ''].join('|'); };", "d.getMonth(), ''].join('|'); };"),
 ("the table is drawn again at every step of the date", HV, "else if (dirty || drawnFor !== dayKey()) render(); });", "else render(); });"),
 ("coming back to the page draws the table again", HV, "if (App.state.view !== 'harvest') return; if (dirty || drawnFor !== dayKey()) render(); else fitHeight($('hvScroll')); });", "if (App.state.view !== 'harvest') return; render(); });"),
 ("a date changed on another page is never drawn", HV, "if (App.state.view !== 'harvest') return; if (dirty || drawnFor !== dayKey()) render(); else fitHeight($('hvScroll')); });\n    App.on('date', () => { if (App.state.view !== 'harvest') dirty = true; else", "if (App.state.view !== 'harvest') return; if (dirty) render(); else fitHeight($('hvScroll')); });\n    App.on('date', () => { if (App.state.view !== 'harvest') return; else"),
 ("\"?\" is not beside the title", HV, "h('h2', { id: 'hvTitle', dataset: { hook: 'fc-title' } }, 'Forecast'), helpBtn, lead(m, marked)", "h('h2', { id: 'hvTitle', dataset: { hook: 'fc-title' } }, 'Forecast'), lead(m, marked)"),
 # #693: restaurant season-planning sheet in A list to send
 ("the list to send drops buyerDemand names from the For selector", HV, "const buyerList = F.buyers(App.state.plan);", "const buyerList = (App.state.plan.customers || []).map(c => ({ id: c.id || '', name: c.name, key: String(c.name || '').toLowerCase() }));"),
 ("variety notes appear open on the season sheet without clicking", HV, "const noteBox = h('div.hv-var-note', { id: noteId, hidden: true, dataset: { hook: 'fc-share-var-note', variety: v.id } }, notes.map(t => h('p', t)));", "const noteBox = h('div.hv-var-note', { id: noteId, hidden: false, dataset: { hook: 'fc-share-var-note', variety: v.id } }, notes.map(t => h('p', t)));"),
 ("print carries the preview's expanded variety notes", HV, "framed ? null : h('button.btn', { type: 'button', id: 'hvPrint', onclick: () => print(plainText) }, 'Print'),", "framed ? null : h('button.btn', { type: 'button', id: 'hvPrint', onclick: () => print(sheet.textContent) }, 'Print'),"),
 ("copy carries the preview's expanded variety notes", HV, "h('button.btn.primary', { type: 'button', id: 'hvCopy', onclick: () => copy(plainText, isSeasonSheet() ? null : sheet) }, 'Copy')));", "h('button.btn.primary', { type: 'button', id: 'hvCopy', onclick: () => copy(sheet.textContent, sheet) }, 'Copy')));"),
 # #711: restaurant shares and engine list prices wired into A list to send
 ("the season sheet does not pass plan.customers so restaurant shares are ignored", HV, "customers: App.state.plan.customers || [],", "customers: [],"),
 ("the season sheet does not pass engine so list prices disappear", HV, "engine: eng,", "engine: null,"),
 # #740: named buyer scope and stretch menu in A list to send
 ("a named buyer keeps farm-wide ranges in the stretch menu", HV, "range.replaceChildren(seasonOpt);", "range.replaceChildren(seasonOpt, ...rangeOpts);"),
 ("a named buyer falls back to the whole farm when range is not season", HV, "const buyer = pickedBuyer();\n      if (buyer) {\n        return {\n          season: true,", "const buyer = pickedBuyer();\n      if (buyer && range.value === 'season') {\n        return {\n          season: true,"),
 ("switching back to Everyone loses the previously selected farm-wide range", HV, "range.value = ranges.some(([v]) => v === lastEveryoneRange) ? lastEveryoneRange : 'this';", "range.value = 'this';"),
 # #769: clearing a saved buyer request keeps it safe with inline Restore / Remove across save actions
 ("blank saved buyer quantity is silently dropped on save", HV, "if (isBlankSaved(f)) {", "if (isBlankSaved(f)) continue;\n          if (false) {"),
 ("Save and plan the shortfall navigates even when storeDemand fails", HV, "if (beforePlan && !beforePlan()) return;", "if (beforePlan) beforePlan();"),
 ("Restore button does not put back the saved buyer amount", HV, "amount.value = String(saved.amount);", "amount.value = '';"),
 ("Remove button fails to mark the saved buyer removed", HV, "field.removed = true;", "field.removed = false;"),
 ("deliberate zero on a buyer row is rejected instead of removing", HV, "if (amount === 0) continue;", "if (amount === 0) return false;"),
 ("an unused blank new row blocks saving buyer demand", HV, "if (!buyer) continue;", "if (!buyer) return false;"),
 ("live total drops an unresolved blank saved request", HV, "if (isBlankSaved(f)) return v + f.saved.amount;", "if (isBlankSaved(f)) return v;"),
 # #743: Weekly buyer demand shares cross-year full-week supply across both year views
 ("Weekly buyer demand slices New Year supply to one calendar year", HV, "const { available, picking } = F.spanSupply(commercial, App.seenEngine(), row.key, week.start, week.end, { use: 'commercial' });", "const { available, picking } = F.spanSupply(commercial, null, row.key, week.start, week.end, { use: 'commercial' });"),
]
if mode == "list": print(json.dumps({"page": len(PAGE)})); sys.exit(0)
faults = PAGE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True); return None
    if names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
    return set(names)
copy = scratch / "mutant-forecast"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append((name, s.count(was))); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = alone([sys.executable, "-I", str(tests / "forecast_check.py"), str(copy), str(scratch / "mutant-forecast-shots")], 600)[0]
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else str(x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None: already = unfaulted(names, ran); continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": [b[0] for b in broken]}))
