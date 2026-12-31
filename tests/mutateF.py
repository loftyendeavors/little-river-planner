"""Deliberate faults for step F, which since 0.84 holds that a build moves nothing by itself (node, stepF_test.cjs) and the
Successions page that took the series tool's place (page, successions_check.py): each is put into a copy of the app, and a named check must fail.
usage: python3 -I mutateF.py <app> <scratch> <tests-dir> <plan.json> [node | page | list] [words…]     env FROM=, TO= to run a part
node: every fault against stepF_test.cjs (give OLD=<dir of the previous js> so a fault that moves a figure by itself is caught). page: faults against successions_check.py (about a minute and a half each). list: how many faults there are of each kind, and nothing else.
"""
import json, os, shutil, signal, subprocess, sys, time
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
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
SU, SS, HV, AP = "js/succession.js", "js/successions.js", "js/harvestview.js", "js/app.js"
# node: that the build by itself moves nothing (stepF_test.cjs, against the build before). The series sized by harvest that these
# faults also held went with 0.84; a run's solver has its faults in mutate_runs.py.
NODE = [
  # #256: the Forecast's amounts, written by one formatter kept for each form; the build before's strings, string for string
  ("amounts under ten lose their decimal", "js/forecast.js", "const TENTH = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });", "const TENTH = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });"),
  ("amounts lose the comma between thousands", "js/forecast.js", "const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });", "const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0, useGrouping: false });"),
 ("a yield moved by itself", "js/engine.js", "const figure = liveTray ? 1 : nonNegative(own ? p.yield : mine != null ? mine : c.yield);", "const figure = liveTray ? 1 : nonNegative(own ? p.yield : mine != null ? mine : c.yield) * 1.01;"),
 ("the forecast moved a day by itself, its totals the same", "js/forecast.js", "if (avail[k]) { row.days[i] += avail[k];", "if (avail[k]) { row.days[Math.min(i + 1, row.days.length - 1)] += avail[k];"),
 ("the bench room moved by itself on one day", "js/engine.js", "        if (date < it.from || date >= it.to) continue;\n        if (it.floor)", "        if (date < it.from || date > it.to) continue;\n        if (it.floor)"),
 # #693: restaurant season-planning sheet rules in js/forecast.js
 ("season sheet uses mean instead of median for weekly amount", "js/forecast.js", "return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;", "return a.reduce((t, v) => t + v, 0) / a.length;"),
 ("season sheet includes zero-supply weeks in the weekly median", "js/forecast.js", "if (sendShown(q, unit) <= 0) continue;", "if (false) continue;"),
 ("season sheet drops buyers from buyerDemand who are not in customers", "js/forecast.js", "for (const x of (plan && plan.lrfNext && plan.lrfNext.buyerDemand) || []) {", "for (const x of []) {"),
 ("season sheet mixes another restaurant's requests onto this restaurant's sheet", "js/forecast.js", "if (!sameBuyer) continue;", "if (false) continue;"),
 ("season sheet marks a short request as covered", "js/forecast.js", "if (gap > 1e-9) shortWeeks.push({ week: e.week, col: e.col, gap });", "if (false) shortWeeks.push({ week: e.week, col: e.col, gap });"),
 ("season sheet merges non-consecutive demand weeks into one run", "js/forecast.js", "if (consecutive && sameAmount) lastRun.push(entry);", "if (sameAmount) lastRun.push(entry);"),
 # #711: per-restaurant harvest share allocation and list prices in js/forecast.js
 ("season sheet ignores restaurant share and shows whole farm supply", "js/forecast.js", "return (supply * customerShare(customers[custRIndex].rec, cropId)) / Math.max(100, all);", "return supply;"),
 ("season sheet ignores per-crop share exception", "js/forecast.js", "if (exc !== null) return exc;", "if (false && exc !== null) return exc;"),
 ("season sheet splits what no share covers among the kitchens", "js/forecast.js", "/ Math.max(100, all);", "/ all;"),
 ("season sheet does not scale down shares summing over 100", "js/forecast.js", "/ Math.max(100, all);", "/ 100;"),
 # #741: a kitchen is capped at its share, and no request moves an amount
 ("an ask is held against the whole harvest, not the kitchen's share", "js/forecast.js", "const avail = sendShown(shareOfSupply(rawSupply, bucket.cropId, customers, custRIndex), bucket.unit);", "const avail = sendShown(rawSupply, bucket.unit);"),
 ("a buyer with no share is offered the whole harvest", "js/forecast.js", "if (custRIndex < 0 || !(supply > 0)) return 0;", "if (custRIndex < 0) return supply;"),
 ("a kitchen whose share was never typed has all of it", "js/forecast.js", "return base !== null ? base : 0;", "return base !== null ? base : 100;"),
 ("a buyer with no share is told nothing is forecast", "js/forecast.js", "const none = sharing ? ", "const none = true ? "),
 ("the spreadsheet of a buyer with no share does not say why it is empty", "js/forecast.js", "if (!data.sections.length) out.push([data.none]);", ""),
 ("a buyer with no share is told its ask is short", "js/forecast.js", "const v = customerShare(custR, bucket.cropId) > 0 ? ", "const v = true ? "),
 ("an order typed with two spaces is another buyer's", "js/forecast.js", ".trim().replace(/\\s+/g, ' ').toLowerCase();", ".trim().toLowerCase();"),
 ("an order that two accounts answer to goes to the first", "js/forecast.js", "if (alike.length < 2) return alike[0] || null;", "if (true) return alike[0] || null;"),
 ("the second of two accounts with nearly one name is not on the list", "js/forecast.js", "if (c.id ? byId.has(c.id) : byName.has(key)) continue;", "if (byName.has(key)) continue;"),
 ("the second of two accounts with nearly one name has no share", "js/forecast.js", "if (id ? seenId.has(id) : seenName.has(key)) continue;", "if (seenName.has(key)) continue;"),
 ("season sheet ignores matching customer account price", "js/forecast.js", "if (custPrice !== null) {", "if (false && custPrice !== null) {"),
 ("season sheet applies $0 customer price instead of falling back to list price", "js/forecast.js", "return p > 0 ? p : null;", "return p >= 0 ? p : null;"),
 ("season sheet applies customer price for a different unit", "js/forecast.js", "if (!u || u !== normUnit(unit)) return null;", "if (false && (!u || u !== normUnit(unit))) return null;"),
 ("season sheet omits priced by variety when varieties carry different prices", "js/forecast.js", "if (distinct.size > 1) return { price: 'priced by variety', varPrices };", "if (false && distinct.size > 1) return { price: 'priced by variety', varPrices };"),
 ("season sheet formats priced by variety with a dollar sign", "js/forecast.js", "if (/^\\d/.test(price)) return ` · $${price.replace('–', '–$')}`;", "return ` · $${price}`;"),
 # #743: New Year full-week supply across both year views before rounding
 ("New Year request slices supply to one calendar year instead of summing across years", "js/forecast.js", "const rawSupply = canBuild && e.col.i1 - e.col.i0 < 6", "const rawSupply = false && canBuild && e.col.i1 - e.col.i0 < 6"),
 ("New Year weekSupply rounds each calendar year before summing across years", "js/forecast.js", "      available += sum(stock.days, i0, i1);\n", "      available += Math.floor(sum(stock.days, i0, i1));\n"),
 ("New Year weekSupply drops the second calendar year of a cross-year week", "js/forecast.js", "for (let year = from.getFullYear(); year <= to.getFullYear(); year++) {", "for (let year = from.getFullYear(); year <= from.getFullYear(); year++) {"),
 ("New Year request from the next year view labels the week by Jan 1 instead of its Monday", "js/forecast.js", "const reqCol = E.validDate(mon) ? { ...col, start: mon, end: E.addDays(mon, 6) } : col;", "const reqCol = col;"),
]
# page: the Successions page (successions_check.py), where the series tool was (about a minute and a half each)
PAGE = [
 ("a kept back to back run forgets its last removed position", SU, "run: { ...o.record, placedSlots: list.length },", "run: { ...o.record },"),
 ("the page shows what the plan gives with the run, not the run's own (Weekly amount)", SS, "h('b', num(w.run, 0)), h('i.su-mine', { style: { height: pct(w.run, top) } })", "h('b', num(w.total, 0)), h('i.su-mine', { style: { height: pct(w.total, top) } })"),
 ("a week marked short is not marked", SS, "h('div.su-bar' + (w.short ? '.short' : ''), { dataset: { hook: 'succ-week', week: w.key, run: String(w.run), have: String(w.have), total: String(w.run), short: String(!!w.short) },", "h('div.su-bar', { dataset: { hook: 'succ-week', week: w.key, run: String(w.run), have: String(w.have), total: String(w.run), short: 'false' },"),
 ("the average is not said", SS, "const says = [`Averages ${num(result.average.run, 0)}.`];", "const says = [];"),
 ("the short weeks are not said", SS, "    if (firstShort) says.push(", "    if (false) says.push("),
 ("the spacing is not said", SS, "const spacing = ok && result.every ? `One ${blockName()} every ${plural(result.every, 'day')}.` : '';", "const spacing = '';"),
 ("the Sow column shows the planting day", SS, "{ dataset: { n: String(x.n), past: String(past.includes(x)) } }, day(x.sow))", "{ dataset: { n: String(x.n), past: String(past.includes(x)) } }, day(x.plant))"),
 ("the columns are not ruled", "css/app.css", ".su-col { align-self: stretch; display: flex; align-items: center; padding-left: var(--space-12); border-left: 1px solid var(--line);", ".su-col { align-self: stretch; display: flex; align-items: center; padding-left: var(--space-12);"),
 ("a press elsewhere with a planting's menu open draws the page again under the press", SS, "      for (const m of document.querySelectorAll('.su-menu')) m.remove();\n", "      render();\n"),
 ("Leave this planting out does nothing", SS, "onclick: () => set({ drop: [...D.drop, n] }) }", "onclick: () => set({}) }"),
 ("Leave this planting out takes out another", SS, "onclick: () => set({ drop: [...D.drop, n] }) }", "onclick: () => set({ drop: [...D.drop, n + 1] }) }"),
 ("Escape leaves a planting's choice open", SS, "if (e.key === 'Escape') { e.preventDefault(); close(); }", "if (e.key === 'Escape') { e.preventDefault(); }"),
 ("the amount typed does not reach the solver", SS, "...(by === 'amount' ? { want: +D.want, margin: +D.margin || 0 } : { every: +D.every }),", "...(by === 'amount' ? { want: 10, margin: +D.margin || 0 } : { every: +D.every }),"),
 ("what the plan already gives is not said", SS, "h('p.su-note', { dataset: { hook: 'succ-have' } }, have > 1e-9 ?", "h('p.su-note', { dataset: { hook: 'succ-have' } }, false ?"),
 ("what has no bed is not said", SS, "const list = result.unplaced.slice().sort((a, b) => a.n - b.n);", "const list = [];"),
  ("Add adds without its run", SS, "if (!App.addRun(result, `Add a succession of ${lower(crop)}: ${plural(n, 'planting')}`, { allowPast: !!D.alreadyStarted })) { render(); return; }", "if (!App.addPlantings(result.sowings.map(x => x.p), 'Add')) { render(); return; }"),
 ("the answer has no Undo", SS, "can ? h('button.btn.small', { type: 'button', dataset: { hook: 'succ-undo' }", "false ? h('button.btn.small', { type: 'button', dataset: { hook: 'succ-undo' }"),
 ("the kept run's plantings are not links", SS, "title: 'Open this planting on the Timeline', onclick: open(x) }", "title: 'Open this planting on the Timeline', onclick: () => App.setView('timeline') }"),
 ("Remove run takes its plantings without being asked", SS, "const eng = App.state.engine, crop = eng.crop(run.cropId), all = UI_STATE.removeAll && n > 0;", "const eng = App.state.engine, crop = eng.crop(run.cropId), all = n > 0;"),
 ("See them on the Timeline draws nothing", SS, "    if (!UI_STATE.shown || UI_STATE.pick !== 'draft' || !App.state.ready) return null;", "    if (true) return null;"),
 ("the ghosts stay on the Timeline after the page is opened again", SS, "if (UI_STATE.shown) { UI_STATE.shown = false; App.emit('ghost'); }", "if (UI_STATE.shown) { App.emit('ghost'); }"),
 ("a bed opens the page on the crop's first garden", SS, "const selected = (bed && gardens.find(g => g.garden.id === bed.gardenId && g.kind === eng.spaceKind(bed))) ||", "const selected = false ||"),
 ("a planting opens the page without its variety", SS, "    if (source && source.varietyId) D.varietyId = source.varietyId;\n", ""),
 ("the Forecast opens the page by beds", HV, "App.openAhead({ mode: 'succession', by: 'amount', cropId: row.cropId, thing: row.thing || '',", "App.openAhead({ mode: 'succession', by: 'beds', cropId: row.cropId, thing: row.thing || '',"),
 ("the Forecast supplies an extra week after the selected period", HV, "to: E.d2s(col.end), want", "to: E.d2s(E.addDays(col.end, 7)), want"),
 ("the Forecast plans the entire sales target even when there is stock", HV, "target.valueAsNumber - available) * 7", "target.valueAsNumber) * 7"),
 ("the removal checkbox leaves the explanation stale", SS, "removalNote.textContent = removalText();", "void removalNote;"),
 ("the library arms the crop as well", "js/panels.js", "      if (series) { App.openAhead({ mode: 'succession', cropId: series.dataset.succession }); return; }", "      if (series) { App.arm({ cropId: series.dataset.succession }); App.openAhead({ mode: 'succession', cropId: series.dataset.succession }); return; }"),
 ("Cancel keeps the run being planned", SS, "    Object.assign(UI_STATE, { shown: false, answer: null, planning: false, menu: null });", "    Object.assign(UI_STATE, { shown: false, answer: null, menu: null });"),
 ("a crop on a yield nobody has checked is planned to an amount", SU, "      if (rests.open) return { unchecked: true, error: openWhy(o.crop) };\n", ""),
 ("a variety's own unit is not read for the amount it starts on (Codex on #103)", SS, "    const unit = unitFor(eng, crop, D.thing, D.varietyId), rows = m.rows.filter(", "    const unit = unitFor(eng, crop, D.thing), rows = m.rows.filter("),
 ("a kept run's waiting planting is not counted by the tick (Codex on #103)", SS, "all ? h('label.su-tick', tick, h('span', `Take its ${plural(all, 'planting')} out too`)) : null,", "list.length ? h('label.su-tick', tick, h('span', `Take its ${plural(list.length, 'planting')} out too`)) : null,"),
 ("a kept run's waiting planting is not said", SS, "    if (held.length) out.append(h('p.su-note', { dataset: { hook: 'succ-kept-waiting' } }", "    if (false) out.append(h('p.su-note', { dataset: { hook: 'succ-kept-waiting' } }"),
 ("the runs list leaves out a run's plantings under To place", SS, "n = S.runPlantings(App.state.plan, run.id).length + App.waiting().filter(w => w.run && w.run.id === run.id).length;", "n = S.runPlantings(App.state.plan, run.id).length;"),
 ("the page's figures leave out the plantings of runs under To place", SS, "inRuns = [...App.state.plan.plantings, ...App.waiting()].filter(p => p.run && ids.has(p.run.id)).length;", "inRuns = App.state.plan.plantings.filter(p => p.run && ids.has(p.run.id)).length;"),
 ("a planting of a run sent to To place loses its mark, and is placed again outside the run", AP, "const w = { ...p }, asked =", "const w = (({ run, ...q }) => q)(p), asked ="),
 ("another variety put beside a planting of a run is in the run", AP, "'startFt', 'bedLayout', 'run', 'tapeLines',", "'startFt', 'bedLayout', 'tapeLines',"),
 ("a copy of a planting of a run, dropped on the page, is in the run", "js/rails.js", "delete next.run; delete next.startedFrom;", "delete next.startedFrom;"),
 ("the page says “series”", SS, "h3', { id: 'suTitle', dataset: { hook: 'succ-title' } }, 'New succession')", "h3', { id: 'suTitle', dataset: { hook: 'succ-title' } }, 'New series')"),   # the crop's question (0.100): the page says succession, never series
 # ── Back to back (#148) ──
 ("Back to back is not offered", SS, "...(D.kind === 'bed' ? [['refill', 'Back to back', 'A set of beds, each planted again the day it clears']] : [])", "...[]"),
 ("Back to back's beds do not start from those free on the first date", SS, "D.beds = String(Math.max(1, S.freeOn(", "D.beds = String(Math.max(1, 1 + S.freeOn("),
 ("Back to back's hold line is not the solver's", SS, "${num(result.hold.grow)} growing", "${num(result.hold.pick)} growing"),
 ("Every is shown for Back to back", SS, "refill ? refillFields(eng, result) : amount ? h('div.su-pair',", "refill ? [refillFields(eng, result), h('input', { dataset: { hook: 'succ-every' } })] : amount ? h('div.su-pair',"),
 ("the heading of a Back to back draft says days apart", SS, "const title = D.by === 'refill' ?", "const title = false ?"),
 ("Back to back's bars offer to leave a planting out", SS, "if (n) add(out, bedTable(eng, crop, result.lanes, 'refill'));", "if (n) add(out, bedTable(eng, crop, result.lanes, 'draft'));"),
 # ── the page, cleaned up (#148, build 2) ──
 ("with every planting left out the way back goes (Codex on #157)", SS, "      else if (D.drop.length) add(out, h('p.su-said.su-none', { dataset: { hook: 'succ-dropped' } }", "      else if (false) add(out, h('p.su-said.su-none', { dataset: { hook: 'succ-dropped' } }"),
 ("the notice does not tell the succession's own plantings from another crop", SU, "return first.p.run && runId && first.p.run.id === runId ? { own: true, by } : { by };", "return { by };"),
 ("a garden's chip in the notice adds nothing", SS, "onclick: () => set({ then: [...D.then, g.garden.id], drop: [] }) }, `+ ${", "onclick: () => set({ drop: [] }) }, `+ ${"),
 ("Space them out sets another spacing than it says", SS, "onclick: () => set({ every: String(spaced), drop: [] })", "onclick: () => set({ every: String(spaced + 1), drop: [] })"),
 ("a bed pressed is not left out", SS, "    if (!D.out.length) return [];\n", "    return [];\n"),
 ("If it runs out of room lists every garden", SS, "others.filter(g => D.then.includes(g.garden.id) || free.get(g.garden.id) > 0)", "others"),
 ("the chart by days apart shows the succession alone", SS, "h('b', num(w.have + w.run, 0)), h('i.su-mine', { style: { height: pct(w.run, top) } }), h('i.su-have', { style: { height: pct(w.have, top) } })", "h('b', num(w.run, 0)), h('i.su-mine', { style: { height: pct(w.run, top) } })"),
 ("the hold is not said in Days apart and Weekly amount", SS, "      refill ? null : holdLine(result));", "      null);"),
 ("a kept succession's bars are drawn not added yet", SS, "cls: '.su-mine.su-press', data: { hook: 'succ-kept-bar'", "cls: '.su-new.su-press', data: { hook: 'succ-kept-bar'"),
 ("a kept succession's bar opens nothing", SS, "if (kept) return pressable(el, `Open ${App.cropLabel(it.p)}, in ${day(it.x.plant)}`, open(it.x));", "if (kept) return pressable(el, `Open ${App.cropLabel(it.p)}, in ${day(it.x.plant)}`, () => {});"),
 ("the plan's other plantings are not drawn in a bed's row", SS, "        if (!r || ids.has(p.id)) continue;\n", "        continue;\n"),
 ("the plan's other plantings in a bed are drawn at full strength", "css/app.css", ".su-lane .su-tlbar.su-other { opacity: 0.5; }", ".su-lane .su-tlbar.su-other { opacity: 1; }"),
 ("the run's bars lose the edge of what is not added yet", "css/app.css", ".su-lane .su-tlbar.su-new { outline: 1.5px dashed var(--flag);", ".su-lane .su-tlbar.su-new { outline: none;"),
 ("a bed that waits does not say so", SS, "...mine.filter(x => x.waited).map(", "...mine.filter(x => false).map("),
 ("at a phone's width the cards' drop-downs are not drawn, the Garden among them", "css/app.css", ".su-card .seg button { flex: 1 1 auto;", "@media (max-width: 420px) { .su-card select { display: none; } }\n.su-card .seg button { flex: 1 1 auto;"),
 ("Plan by's three choices break onto two lines in a card of three (Back to back)", "css/app.css", ".su-card .seg button { flex: 1 1 auto; padding-inline: var(--space-4); white-space: nowrap; }", ".su-card .seg button { }"),
 ("the draft at the left says the number of beds from the drawing before (Back to back)", SS, "    if (UI_STATE.planning) settle(eng);\n", ""),
 ("a bed the season stops says why in ISO dates (Back to back)", SS, "[UI.plainDays(lane.stop.why)]", "[lane.stop.why]"),
 ("a planting with no harvest shows a first pick day (Back to back)", SS, "x.r.harvestDays > 0 ? day(x.firstPick) : 'No harvest'", "day(x.firstPick)"),
 ("the frost is not said under the table (Back to back)", SS, "new Set(all.filter(x => x.frost).sort((a, b) => a.plant - b.plant).map(x => UI.plainDays(x.frost)))", "new Set([])"),
 ("picking past the last day asked is not said (Back to back)", SS, "      if (o) said.push(h('p.su-said', { dataset: { hook: 'succ-overshoot' } }", "      if (false) said.push(h('p.su-said', { dataset: { hook: 'succ-overshoot' } }"),
 ("fewer beds than asked reads its last date again as text (Back to back)", SS, "had room by ${day(u.to)}.", "had room by ${day(E.s2d(u.to))}."),
 ("fewer beds for want of dates is said as want of room (Back to back)", SS, "      if (u.passed) says.push(`Only", "      if (true) says.push(`Only"),
 ("the Timeline's ghost of a planting with no harvest says a harvest that ends before it starts (Back to back)", "js/timeline.js", "would go in ${day(r.field)} · ${r.harvestDays > 0 ? 'harvest ' + span(r.first, r.last) : 'no harvest'}`", "would go in ${day(r.field)} · harvest ${span(r.first, r.last)}`"),
 ("a kept Back to back run's edit offers Every", SS, "      run.reach === 'refill' ? h('div.su-pair'", "      false ? h('div.su-pair'"),
 ("Edit remaining plantings stays enabled when none remain", SS, "disabled: !all, dataset: { hook: 'succ-edit' }", "dataset: { hook: 'succ-edit' }"),
 ("After Ctrl+Z the green Added line stays on the page", SS, "    if (a.step && !App.state.undo.includes(a.step)) {\n      UI_STATE.answer = null;\n      return null;\n    }\n", ""),
 # #743: genuinely partial succession windows are labeled by their exact dates
 ("partial succession windows keep Week of label instead of exact dates", SS, "const partialDates = w => (w.days < 7 && w.from && w.to ? (w.days === 1 ? day(w.from) : UI.span(w.from, w.to)) : null);", "const partialDates = () => null;"),
 # #750: optional shorter-planting comparison on Successions
 ("shorter planting comparison opens unasked by default on Successions", SS, "Object.assign(UI_STATE, { pick: 'draft', answer: null, shown: false, removeAll: false, planning: true, menu: null, allGardens: false, sizeOpen: false, sizePick: null, sizeMargin: null, sizeMode: 'additional' });", "Object.assign(UI_STATE, { pick: 'draft', answer: null, shown: false, removeAll: false, planning: true, menu: null, allGardens: false, sizeOpen: true, sizePick: null, sizeMargin: null, sizeMode: 'additional' });"),
 ("shorter planting Add button ignores chosen shorter option and adds whole-bed run", SS, "const onAdd = stagedShorter ? () => addShorter(stagedShorter.opt, crop, stagedShorter.bed) : addIt;", "const onAdd = addIt;"),
 # #766: unsown replacement timing guard on Successions
 ("#766: Successions drops today from solver timing options", SS, "const gardenIds = D.gardenId ? [D.gardenId] : [], bedIds = bedIdsAsked(), timing = { today: draftToday(), alreadyStarted: !!D.alreadyStarted };", "const gardenIds = D.gardenId ? [D.gardenId] : [], bedIds = bedIdsAsked(), timing = {};"),
 ("#766: Successions defaults alreadyStarted to true", SS, "Object.assign(D, { cropId: crop ? crop.id : '', varietyId: '', thing: '', by: focus.by === 'beds' ? 'beds' : 'amount', drop: [], out: [], then: [], fresh: false, gardenHand: false, alreadyStarted: false, askedWindow: null });", "Object.assign(D, { cropId: crop ? crop.id : '', varietyId: '', thing: '', by: focus.by === 'beds' ? 'beds' : 'amount', drop: [], out: [], then: [], fresh: false, gardenHand: false, alreadyStarted: true, askedWindow: null });"),
 ("#766: Successions hides pre-Add timingSummary", SS, "    add(out, timingSummary(eng, crop, result));\n", ""),
 ("#766: Plan for earliest button does not shift draft dates", SS, "        set({\n          from: iso(nextStart),\n          to: iso(nextEnd),\n          drop: [],\n          askedWindow: { label: spanText, from: D.from, to: D.to, have: haveShown, requested, short },\n        });", "        set({ drop: [] });"),
]
if mode == "list": print(json.dumps({"node": len(NODE), "page": len(PAGE)})); sys.exit(0)
faults = NODE if mode == "node" else PAGE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
def unfaulted(names, ran):
    """What the check does with no fault in it, which is looked at first. A line that fails then can catch nothing, and a check that gives no result can catch nothing at all."""
    if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True); return None
    if names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
    return set(names)
copy = scratch / "mutant"; caught, missed, broken = [], [], []
for name, rel, old, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("thumbs.json", "farm-map.jpg", "dev")) if mode == "node" else shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(old) != 1: broken.append((name, f"the text to change is there {s.count(old)} times")); print(f"BROKEN {name} :: {broken[-1][1]}", flush=True); continue
        f.write_text(s.replace(old, new), encoding="utf-8")
    if mode == "node":
        out = subprocess.run(["node", str(tests / "stepF_test.cjs"), str(copy), str(plan)] + ([os.environ["OLD"]] if os.environ.get("OLD") else []), capture_output=True, text=True, timeout=300).stdout
    else:
        out = alone([sys.executable, "-I", str(tests / "successions_check.py"), str(copy), str(scratch / "mutant-shots")], 600, env={**os.environ, "STOP_AT_FAIL": "1"})[0]
    try:
        d = json.loads(out[out.rfind('{"passed"'):]); names = [x["name"] if isinstance(x, dict) else x for x in d["failed"]]
    except Exception: names = ["(the test did not finish: " + out[-200:].replace("\n", " ") + ")"]
    real = [n for n in names if n != "the test ran to its end" and not n.startswith("(the test did not finish")]
    if name is None: already = unfaulted(real, bool(real) or not names); continue
    real = [n for n in real if already is not None and n not in already]
    (caught if real else missed).append((name, (real or names)[:2]))
    print(("caught " if real else "MISSED ") + name + " :: " + "; ".join((real or names)[:2])[:200] + (" (which fails with no fault in it too)" if names and not real else ""), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": [m[0] for m in missed], "broken": [b[0] for b in broken]}))
