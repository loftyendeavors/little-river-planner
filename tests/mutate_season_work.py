"""Verify that the season workflow checks catch specific wrong results on the fictional farm."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests = map(Path, sys.argv[1:4])
mode, *terms = sys.argv[4:]
# The last string names the assertion that must detect each change.
faults = {
    "node": [
        ("a later desktop date replaces a picked planting's date", "merge.js",
         "if (!m.size && !t.size) return plan;", "return plan;",
         "assert.equal(joined.plan.plantings[0].date,"),
        ("a tray demand edit shrinks a picked batch", "merge.js",
         "if (p.liveTray) {", "if (false) {", "assert.equal(merged.plan.plantings[0].trays,5)"),
        ("a pick before the crop was started is written", "recording.js",
         "    if (why) return { no: why };\n", "", "assert.equal(base.pick('2026-12-18'), false);"),
        ("the forecast's first pick bounds a pick", "week.js",
         "return r ? [d2s(r.start),", "return r ? [d2s(r.first),", "assert.equal(base.pick(start), true);"),
        ("a pick is taken after the planting failed", "week.js",
         "const marked = engine.failedOn(p), to =", "const marked = engine.failedOn(p), to = null, unused =", "assert.equal(failed.pick('2027-06-04'), false);"),
        ("no pick is taken on the day it failed", "recording.js",
         "!(to && date > to)", "!(to && date >= to)", "assert.equal(failed.pick('2027-06-03'), true);"),
        ("a planting recorded early keeps its planned first day", "week.js",
         ", SL.doneDate(p, 'field')].filter", "].filter", "assert.equal(w.pick(before), true);"),
        ("an established stand is given a first day", "week.js",
         "if (mates.some(q => q.established === true)) return { from: null, to };", "", "assert.equal(w.pick('2026-12-18'), true);"),
        ("a corrected amount is written as a second harvest", "appplace.js",
         "before.map((x, i) => (i === at ? record : x))", "[...before, record]", "assert.deepEqual(w.saved, [[{ ...first, marketable: 5, updatedAt: stamp(w) }, second]]);"),
        ("a correction writes over what another device changed", "appplace.js",
         "if (!alike(before[at], was)) return", "if (false) return", "assert.match(changed.A.correctHarvest(first, { ...first, marketable: 5 }), /changed on another device/);"),
        ("a harvest is put on a day before the crop was started", "recording.js",
         "? pickRefusal(eng, eng.planting(was.plantingId), input.date, say) : 'Choose", "? '' : 'Choose", "assert.match(put({ date: before }), /was not started until/);"),
        ("a corrected amount of no harvest is written", "recording.js",
         "if (!amountsFit(amounts, was.unit)) return { no: NO_AMOUNT };", "", "assert.ok(put({ marketable: wrong[0], culls: wrong[1] }), JSON.stringify(wrong));"),
        ("a day that was not changed is judged again", "recording.js",
         "if (same(['date'])) return { record: { ...was, ...amounts, updatedAt: now } };", "", "assert.equal(marked.A.correctHarvest(first, { ...first, marketable: 5 }), '');"),
        ("what was left of one day goes with the harvest to another", "recording.js",
         "{ record: { ...kept, ...amounts, date", "{ record: { ...was, ...amounts, date", "assert.deepEqual(day.saved[0][0], { ...bare, date: '2027-06-02', updatedAt: stamp(day) });"),
        ("the rows of one planting go with the harvest to another", "recording.js",
         "...(samePlanting && part ? { part } : {}), updatedAt", "...(part ? { part } : {}), updatedAt", "assert.deepEqual(['part', 'left'].filter(k => k in to), []);"),
    ],
    "page": [
        ("a saved run offers its recorded sowings for editing", "app.js",
         "p, locked: !!p.liveTray || Trays.locked(state.plan, p, records)", "p, locked: false",
         'get_by_text("Recorded", exact=True).count() == 2'),
        ("weekly buyer demand ignores available produce", "harvestview.js",
         "gap = Math.max(0,sum - available)", "gap = sum", 'assert "14 more needed"'),
        ("quantities typed for one planting go to another", "harvestform.js",
         "dropped = true;\n          box.value = '';", "dropped = true;", "quantities went to another planting"),
        ("a failure is marked before a recorded pick", "appwork.js",
         "if (pick && pick.date <= today && pick.date >= lo)", "if (false)", 'assert not failed_before'),
        ("the form saves a day before the crop was started", "harvestform.js",
         "!item || !!early ||", "!item ||", 'assert not hook("pick-save").is_enabled()'),
        ("a harvest adds culls to its marketable quantity", "recording.js",
         "marketable: input.marketable, culls: input.culls", "marketable: input.marketable + input.culls, culls: input.culls",
         'assert "72 marketable, 8 culls"'),
        ("a commercial crop week includes the household picking", "harvestview.js",
         "return planting && !F.useOf(engine, planting).personal;", "return !!planting;",
         'assert "5.75 marketable picked · 1.25 culls"'),
        ("a crop week counts stored stock as a forecast picking", "harvestview.js",
         "picking += F.sum(stock.picked", "picking += F.sum(stock.days",
         'assert "Forecast picking 0 lb"'),
        ("the detailed bench week understates peak occupancy", "bench.js",
         "num(pool.used,1) + ' of '", "num(pool.used - 1,1) + ' of '",
         'assert peak["used"]+" of "+peak["cap"]'),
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
        check = copy / "tests/season_records_test.cjs"
        shutil.copy2(tests / check.name, check)
        shutil.copytree(tests / "farm/data", copy / "tests/farm/data")
        command = ["node", str(check)]
    else:
        check = tests / "season_work_check.py"
        command = ["python3", "-I", str(check), str(copy)]
    lines = check.read_text().splitlines()
    baseline = subprocess.run(command, capture_output=True, text=True, timeout=180)
    said = json.loads(baseline.stdout.strip().splitlines()[-1]) if baseline.returncode == 0 else {}
    if not said.get("passed") or said["passed"] != said["of"] or said["failed"]:
        raise SystemExit("The unchanged check did not pass: " + baseline.stderr[-400:])

    for name, filename, before, after, assertion in selected:
        path = copy / "js" / filename
        original = path.read_text()
        locations = [i for i, line in enumerate(lines, 1) if assertion in line]
        if original.count(before) != 1 or len(locations) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            result = subprocess.run(command, capture_output=True, text=True, timeout=180)
        finally:
            path.write_text(original)
        marker = f"{check}:{locations[0]}:" if mode == "node" else f'"{check}", line {locations[0]},'
        found = result.returncode != 0 and "AssertionError" in result.stderr and marker in result.stderr
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print(result.stderr[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
