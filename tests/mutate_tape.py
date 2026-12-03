"""Deliberate faults of H0, water and feed set-up: drip tape, a planting's lines and the ledger by bed (tape_test.cjs).

  python3 -I mutate_tape.py <app> <work> <tests> <plan.json> list | node | page [words…]

node: the arithmetic (tape_test.cjs). page: the lines on a panel and a card, and a garden's tape on the Water page (tape_check.py).
Each fault is put into a copy of the app, and the line named for it (its first words) has to fail.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests, plan = map(Path, sys.argv[1:5])
mode, *terms = sys.argv[5:]
faults = {
    "node": [
        ("the pressure correction drops its exponent", "waterfeed.js",
         "return tape.gpm * Math.pow(number(psi, 'the pressure at the tape', 0.000001) / tape.psi, tape.exponent);",
         "return tape.gpm * number(psi, 'the pressure at the tape', 0.000001) / tape.psi;",
         "at the tape 15 psi gives 0.384"),
        ("a bed's flow forgets its lines", "waterfeed.js",
         "? perHundred * lengthFt * lines / 100 : null);", "? perHundred * lengthFt / 100 : null);",
         "one 40 ft bed: 0.272 gpm on two lines"),
        ("a bed with no length gives NaN", "waterfeed.js",
         "(Number.isFinite(perHundred) && lengthFt > 0 && Number.isInteger(lines) && lines >= 0 ?", "(true ?",
         "a bed with no length, or lines that are not a count"),
        ("a zone with a bed of no length is worked out anyway", "waterfeed.js",
         "if (!(bed.l > 0)) return { bed, lines: on.lines, gpm: null, why: 'Bed ' + bed.bed + ' has no length' };", "",
         "a bed with no length makes its zone's flow unknown"),
        ("inches are worked over square feet as if a gallon were a cubic foot", "waterfeed.js",
         "const inchesOver = (gallons, sqft) => gallons * 231 / 144 / sqft;", "const inchesOver = (gallons, sqft) => gallons * 12 / 7.48 / sqft / 10;",
         "a 60 minute run is 130.6 gal"),
        ("an unplanted bed is watered at its lines", "waterfeed.js",
         "if (!here.length) return { lines: 0, plantings: [] };", "if (!here.length) return { lines: 4, plantings: [] };",
         "a zone's flow on a day is its planted beds only"),
        ("a run with nothing in the ground is given 0 gal/min", "waterfeed.js",
         "return gpm > 0 ? { gpm, beds: rows, why: '' } : { gpm: null, beds: rows, why: NOTHING };", "return { gpm, beds: rows, why: '' };",
         "a run on a day with nothing in the ground"),
        ("a stored flow is passed over for the typed rate", "waterfeed.js",
         "const flow = r.flow || (group.pending || group.reports).find(x => x.flow)?.flow;\n    if (flow) {", "const flow = null;\n    if (flow) {",
         "a run carrying a stored flow gives its gallons from it"),
        ("an unknown stored flow falls back to the typed rate", "waterfeed.js",
         "if (!Number.isFinite(flow.gpm)) return { gallons: null, basis: flow.why || 'Flow unknown' };", "if (!Number.isFinite(flow.gpm)) return { gallons: r.rate * elapsed, basis: 'Estimated' };",
         "a run whose stored flow is unknown"),
        ("working past waterings again passes metered runs over: they get no shares by bed", "waterfeed.js",
         "      if (group.chosen.gardenId !== gardenId) continue;\n      const metered", "      if (group.chosen.gardenId !== gardenId || group.reports.some(r => r.meter != null)) continue;\n      const metered",
         "working past waterings again is one change"),
        ("working past waterings again gives a run saved with no rate a flow", "waterfeed.js",
         "        if (!reflowable(group, r)) continue;\n        const flow = flowOf(r);", "        const flow = flowOf(r);",
         "working past waterings again is one change"),
        ("clearing the tape leaves the stored flow on the runs", "waterfeed.js",
         "else { delete next.flow; if (!metered) next.estimated = true; }", "else { if (!metered) next.estimated = true; }",
         "clearing a garden's tape takes the stored flow off"),
        ("clearing the tape forgets that a run was estimated", "waterfeed.js",
         "else { delete next.flow; if (!metered) next.estimated = true; }", "else { delete next.flow; }",
         "clearing a tape and choosing one again keeps a run's estimate"),
        ("an estimated run with no typed rate is not worked again", "waterfeed.js",
         " || r.rate != null || !!r.flow || r.estimated === true;", " || r.rate != null || !!r.flow;",
         "clearing a tape and choosing one again keeps a run's estimate"),
        ("a flow does not say what it was worked with", "waterfeed.js",
         "...(on.gpm == null ? { why: on.why } : {}), ...basis });", "...(on.gpm == null ? { why: on.why } : {}) });",
         "a flow says what it was worked with"),
        ("a run worked with another tape is not counted", "waterfeed.js",
         "if (flows.some(f => !sameBasis(f, basis))) other++;", "",
         "a flow says what it was worked with"),
        ("a run that a tape could share and does not is not counted", "waterfeed.js",
         "if (!flows.length) { if (basis && group.chosen.beds?.length) none++; continue; }", "if (!flows.length) continue;",
         "a run with no flow that a tape could share is counted"),
        ("a count at no valid time is taken as set", "waterfeed.js",
         "const setAt = p => { const t = Date.parse(p.tapeLinesAt); return Number.isFinite(t) ? t : null; };", "const setAt = p => (p.tapeLinesAt != null ? 8.64e15 : null);",
         "a count set at no valid time loses to one set at a time"),
        ("a count with no time beats one with a time", "waterfeed.js",
         "if ((ta == null) !== (tb == null)) return ta == null ? 1 : -1;", "if ((ta == null) !== (tb == null)) return ta == null ? -1 : 1;",
         "a count set at no valid time loses to one set at a time"),
        ("a failed planting's days run on past the day it failed", "engine.js",
         "const failedOn = p => { const f = p && p.failed,", "const failedOn = p => { const f = null,",
         "a failed planting's count stands for the days it was in"),
        ("the garden's row leaves out a run whose share of a bed is unknown", "waterfeed.js",
         "      if (run.gallons == null) { notCounted++; continue; }\n", "      if (run.gallons == null || run.beds.some(b => b.gpm == null)) { notCounted++; continue; }\n",
         "the garden's row adds the runs whose gallons are known"),
        ("a planting with no count does not follow its bed-mate's", "waterfeed.js",
         "if (own.length) return { lines: ownLines(own[0]), from: 'planting', by: own[0] };", "",
         "a planting with no count of its own shows its bed-mate's"),
        ("a press writes the bed-mates too", "waterfeed.js",
         "return [{ before: p, after: { ...p, tapeLines: count, tapeLinesAt: at } }];", "return lineMates(eng, p).map(q => ({ before: q, after: { ...q, tapeLines: count, tapeLinesAt: at } }));",
         "a press writes only the planting pressed"),
        ("the earliest set count stands, not the latest", "waterfeed.js",
         "if (ta != null && tb != null && ta !== tb) return tb - ta;", "if (ta != null && tb != null && ta !== tb) return ta - tb;",
         "of two counts set in one bed, the later set stands"),
        ("a tie goes by the list's order", "waterfeed.js",
         "return String(a.id).localeCompare(String(b.id));   // the same time", "return 0;   // the same time",
         "of two counts set in one bed, the later set stands"),
        ("plantings at different times are held to one count", "waterfeed.js",
         "const day = dayFor(eng, p, date), here = lineMates(eng, p).filter(q => { const x = eng.calc(q); return x && inGround(eng, q, x, day); });",
         "const day = dayFor(eng, p, date), here = lineMates(eng, p).filter(q => eng.calc(q));",
         "a chain of plantings in one bed holds one count only"),
        ("a failed planting's count holds the bed after it failed", "waterfeed.js",
         "date <= Math.min(+eng.occupancyThrough(p, r), +r.last);", "(p.failed ? true : date <= Math.min(+eng.occupancyThrough(p, r), +r.last));",
         "a failed planting's count stands for the days it was in"),
        ("a count of 0 in a plan is taken as a count", "waterfeed.js",
         "const ownLines = p => (Number.isInteger(p.tapeLines) && p.tapeLines >= 1 && p.tapeLines <= 6 ? p.tapeLines : null);", "const ownLines = p => (Number.isInteger(p.tapeLines) ? p.tapeLines : null);",
         "in an empty bed a planting with no count takes its crop's usual"),
        ("the crop of the last planting in gives the count", "waterfeed.js",
         "(+eng.occupancyFrom(a.p, a.r) - +eng.occupancyFrom(b.p, b.r))", "(+eng.occupancyFrom(b.p, b.r) - +eng.occupancyFrom(a.p, a.r))",
         "with no count of its own in the bed, the crop of the planting that went in first"),
        ("a copy carries its lines", "rails.js",
         "delete next.tapeLines; delete next.tapeLinesAt; }", "}",
         "a copy for a later succession does not carry its lines"),
        ("a regulator above the tape's limit goes unsaid", "waterfeed.js",
         "if (kit.tape && kit.regulator && kit.regulator.psi > kit.tape.maxPsi)", "if (false)",
         "said, never refused"),
        ("the farm standard chooses every garden's tape", "waterfeed.js",
         "return { setup: own, tape: own ? piece(book, 'tapes', own.tape) : null,", "return { setup: own, tape: own ? piece(book, 'tapes', own.tape) : standard(book, 'tapes'),",
         "a garden has no tape until one is chosen for it"),
        ("a catch test is held to the wrong rated catch", "waterfeed.js",
         "const ratedCatch = (tape, minutes = 5) => tape.gpm * tape.spacing / 1200 * 3785.411784 * minutes;",
         "const ratedCatch = (tape, minutes = 5) => tape.gpm / 100 * 3785.411784 * minutes;",
         "a catch test replaces the rating"),
        ("the ledger splits a run evenly among its beds", "waterfeed.js",
         "const share = known ? b.gpm / flow : null", "const share = known ? 1 / watered.length : null",
         "the ledger splits a run unequally"),
        ("the ledger hands a run's water to the beds that are known", "waterfeed.js",
         "const known = run.gallons != null && watered.every(b => Number.isFinite(b.gpm)) && flow > 0;", "const known = run.gallons != null && flow > 0;",
         "the ledger never hands a run's water to the beds that are known"),
        ("the garden's figures are over the watered beds only", "waterfeed.js",
         "const area = gardenArea > 0 ? gardenArea : season", "const area = season",
         "the garden's figures are over its whole floor"),
        ("a garden's setup is joined by shape", "merge.js",
         "'lrfNext.waterFeed.setups.*', 'lrfNext.waterFeed.reports.*.flow',", "'lrfNext.waterFeed.reports.*.flow',",
         "two devices that change one garden's setup"),
        ("a planting's count and its time are joined apart", "merge.js",
         ", ['tapeLines', 'tapeLinesAt']],", "],",
         "joined: a planting's count and when it was set are one value"),
        ("the garden's row sums the nutrients it knows and prints it though a run's is unknown", "waterfeed.js",
         "known && area > 0 && !sum.unknown[x] ? perAcre(sum[x], area) : null", "known && area > 0 && sum.unknown[x] < known ? perAcre(sum[x], area) : null",
         "the garden's row gives no nutrient figure where a counted run's amount of it is unknown"),
        ("a pressure or catch-test factor is ignored in whether a flow matches the garden's set-up", "waterfeed.js",
         "flow.tape === basis.tape && flow.rated === basis.rated && Math.abs((flow.factor ?? NaN) - basis.factor) < 1e-9", "flow.tape === basis.tape && flow.rated === basis.rated",
         "a flow says what it was worked with"),
        ("a count set at no valid time is taken as an early time", "waterfeed.js",
         "return Number.isFinite(t) ? t : null; };", "return Number.isFinite(t) ? t : p.tapeLinesAt ? 0 : null; };",
         "a count set at no valid time loses to one set at a time"),
    ],
    "page": [
        ("a planting's panel has no lines", "panels.js",
         "        linesBox(eng, p, LINES_FIELD),\n", "",
         "A planting with no count of its own shows its bed-mate's in its panel"),
        ("a bed's panel has no lines", "panels.js",
         "if (soil) { const lines = bedLinesBox(eng, bed, date, LINES_FIELD); if (lines) host.append(h('section.insp-section.form', lines)); }", "",
         "A bed's panel has the lines"),
        ("a planting's card has no lines", "card.js",
         "      P.linesBox(e, p, LINES_BOX),", "      null,",
         "On a planting's card its lines stand"),
        ("a bed's card at a desk's width has no lines", "card.js",
         "      soil ? root.LRFPanels.bedLinesBox(e, bed, date, LINES_BOX) : null,   // H0: the lines of the planting in the ground on the map's day\n      bedSeason(", "      bedSeason(",
         "A bed's card at a desk's width"),
        ("a bed's card in a narrow window has no lines", "card.js",
         "      soil ? root.LRFPanels.bedLinesBox(e, bed, date, LINES_BOX) : null,   // H0: the lines of the planting in the ground on the map's day\n      editable ||", "      editable ||",
         "A bed's card in a narrow window"),
        ("a press writes its bed-mates too", "app.js",
         "try { ops = W.linesOps(state.engine, p, count, new Date().toISOString()); }", "try { const at = new Date().toISOString(); ops = W.lineMates(state.engine, p).map(q => ({ before: q, after: { ...q, tapeLines: count, tapeLinesAt: at } })); }",
         "One press writes the planting pressed alone"),
        ("a tower, a bench, containers and a live tray are given lines", "panels.js",
         "if (!W || !r || !eng.isSoilBed(r.b) || eng.isPool(r.b)) return null;", "if (!W || !r) return null;",
         "A planting on a tower has no lines"),
        ("a bench is given lines", "panels.js",
         "if (!W || !r || !eng.isSoilBed(r.b) || eng.isPool(r.b)) return null;", "if (!W || !r || eng.isTower(r.b) || eng.isCt(r.b) || eng.isPool(r.b)) return null;",
         "A planting on a bench has no lines"),
        ("containers are given lines", "panels.js",
         "if (!W || !r || !eng.isSoilBed(r.b) || eng.isPool(r.b)) return null;", "if (!W || !r || eng.isTower(r.b) || eng.isRack(r.b)) return null;",
         "A planting on a containers has no lines"),
        ("a live tray's panel is given lines", "panels.js",
         "if (eng.isPool(r.b)) { renderTrayBatch(host, p, r); return; }", "if (eng.isPool(r.b)) { renderTrayBatch(host, p, r); host.append(h('div', { dataset: { hook: 'card-lines' } })); return; }",
         "A planting on a live tray has no lines"),
        ("a pair moved together strips each other's counts", "app.js",
         "return c <= b && a <= d && cameFrom.get(q.id) !== op.before.bedId;", "return c <= b && a <= d;",
         "A trade: the pair that shared a bed"),
        ("a planting sent to wait keeps its count", "app.js",
         "'shelter', 'out', 'seat', 'tapeLines', 'tapeLinesAt']) delete w[key];", "'shelter', 'out', 'seat']) delete w[key];",
         "A planting sent to wait drops its count"),
        ("the garden's Setup does not say runs worked with another tape", "waterview.js",
         "        gardenFlow(id)?flowSaid(W.flowStatus(b,id,W.flowBasis(gardenFlow(id).kit)),'wf-setup-flow-status'):null,\n", "",
         "The garden's Setup says how many past runs"),
        ("the ledger's note does not say runs worked with another tape", "waterview.js",
         "      flowSaid(status));", "      null);",
         "The ledger's note says it too"),
        ("a metered run gets no flow when the tape is chosen", "waterfeed.js",
         "const reflowable = (group, r) => group.reports.some(x => x.meter != null) ||", "const reflowable = (group, r) => r.meter == null && group.reports.every(x => x.meter == null) &&",
         "A metered run gets its shares by bed"),
        ("a planting moved into an occupied bed keeps its own count", "app.js",
         "    ops = settleLines(ops);\n", "",
         "A planting moved into a bed that is occupied"),
        ("the crop has no usual count on Seeds", "seeds.js",
         ", ['tapeLines', 'Lines of drip tape (usual)', 1, 6, true]]", "]",
         "The crop's usual count is set on Seeds"),
        ("a zone keeps its typed flow after a tape is chosen", "waterview.js",
         "if(!flow) return zone?W.zoneRate(zone,App.state.plan.beds):null;", "if(flow || !flow) return zone?W.zoneRate(zone,App.state.plan.beds):null;",
         "Taken in one step, the garden holds its tape"),
        ("choosing a tape does not work past runs again", "waterview.js",
         "const re=W.reflowRuns(now,id,flowFor(d,id));", "const re=W.reflowRuns(now,id,()=>undefined);",
         "Taken in one step, the garden holds its tape"),
        ("the past runs' gallons are not shown before the tape is taken", "waterview.js",
         "note('Past unmetered runs, worked again from the plantings in the ground on the day each ran:'),...reflowLines(past),", "",
         "…and its past runs' gallons before and after"),
        ("the old and new gpm are not shown before the tape is taken", "waterview.js",
         "...flows.map(x=>line(h('b',x.name),'Now '+", "...flows.filter(()=>false).map(x=>line(h('b',x.name),'Now '+",
         "Choosing a tape first shows each zone"),
        ("working past waterings again changes them before it is confirmed", "waterview.js",
         "const re=W.reflowRuns(book(),id,flowFor(own,id));\n", "const re=W.reflowRuns(book(),id,flowFor(own,id)); save(re.book,'early');\n",
         "\"Work past waterings again\" shows before and after"),
        ("the run form estimates from today, not the run's day", "waterview.js",
         "return tape?W.zoneFlowOn(App.state.engine,{beds:shownZone.beds},tape.gpm,runDay()):null;", "return tape?W.zoneFlowOn(App.state.engine,{beds:shownZone.beds},tape.gpm,root.LRFEngine.s2d(local().slice(0,10))):null;",
         "The record form offers the flow on the run's own day"),
        ("the run form offers 0 gal/min with nothing in the ground", "waterview.js",
         "const on=tapeFlowOn(), rate=!shownZone?null:on?on.gpm:W.zoneRate(shownZone,App.state.plan.beds);", "const on=tapeFlowOn(), rate=!shownZone?null:on?(on.gpm ?? 0):W.zoneRate(shownZone,App.state.plan.beds);",
         "On a day with nothing in the ground it offers no rate"),
        ("a run with nothing in the ground stores no flow", "waterview.js",
         "const flow=on && (on.gpm==null || useRate.checked || meter.get()!=='')?", "const flow=on && (useRate.checked || meter.get()!=='')?",
         "Saved, that run keeps its typed rate"),
        ("the Fertility Season board has no ledger", "waterview.js",
         "injectorRates(f),bedLedger(g.id),", "injectorRates(f),",
         "The Fertility lens's Season board"),
        ("a tape typed in with Other… is not chosen as the sheet opens again", "waterview.js",
         "equipmentForm(kind,row=>tapeSetup(id,{...current(),...(row?{[kind]:row.id}:{})}))", "equipmentForm(kind,()=>tapeSetup(id))",
         "A tape typed in with \"Other…\""),
        ("a planting replaced by another crop goes to wait with its count", "rails.js",
         "'shelter', 'out', 'seat', 'tapeLines', 'tapeLinesAt']) delete w[key];", "'shelter', 'out', 'seat']) delete w[key];",
         "A planting replaced by another crop goes to wait without its count"),
        ("a bed held only on other days strips a moved planting's count", "app.js",
         "return c <= b && a <= d && cameFrom.get(q.id) !== op.before.bedId;", "return cameFrom.get(q.id) !== op.before.bedId;",
         "Moved into a bed held only on other days"),
        ("the record form stores no flow for a metered run", "waterview.js",
         "(on.gpm==null || useRate.checked || meter.get()!=='')?", "(on.gpm==null || useRate.checked)?",
         "A metered watering recorded on the form stores its flow"),
        ("the tape sheet prints the word null where a garden has zones", "waterview.js",
         "text=>h('p.wf-note',{dataset:{hook:'wf-setup-warning'}},text))].filter(Boolean));", "text=>h('p.wf-note',{dataset:{hook:'wf-setup-warning'}},text))].map(x=>x===false?null:x));",
         "Choosing a tape first shows each zone"),
        ("the ledger's note does not say it counts all years", "waterview.js",
         "'In all years: '+parts.join(' · ')", "parts.join(' · ')",
         "The ledger's note says it too"),
        ("the garden's setup does not say a zone under the regulator", "waterview.js",
         "gardenFlow(id)?W.kitWarnings(", "false?W.kitWarnings(",
         "The garden's setup says the zone"),
    ],
}
if mode == "list":
    print(json.dumps({k: len(v) for k, v in faults.items()}))
    sys.exit()

selected = [f for f in faults[mode] if not terms or any(t.lower() in f[0] for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)
    if mode == "node":
        (copy / "tests").mkdir()
        check = copy / "tests/tape_test.cjs"
        shutil.copy2(tests / check.name, check)
        shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
        command = ["node", str(check), str(copy), str(plan)]
    else:
        command = ["python3", "-I", str(tests / "tape_check.py"), str(copy)]

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    for name, filename, before, after, line in selected:
        path = copy / "js" / filename
        original = path.read_text()
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            result, said = run()
        finally:
            path.write_text(original)
        found = bool(said) and any(label.startswith(line) for label in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
