"""Deliberate faults of a garden's tests: each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_gardentests.py <app> <work> <tests> <plan.json> list | node | page [words…]

node: low, good or high by the report's range, what a number was before and the pounds to feed (gardentests_test.cjs).
page: the feeding put on Today, and a report, a reading and a crop's range typed in (gardentests_check.py). A fault names the first words of the line that has to fail.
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
        ("the top of the range is high", "labtests.js", "return n < lo ? 'low' : n > hi ? 'high' : 'in-range';", "return n < lo ? 'low' : n >= hi ? 'high' : 'in-range';", "both ends of the report"),
        ("how far under is read from the top", "gardentests.js", "word === 'low' ? range[0] - value", "word === 'low' ? range[1] - value", "82 ppm"),
        ("the good range sits lower on a wide tube", "gardentests.js", "? FROM * value / low", "? TO * value / high", "the good range stands"),
        ("the report's order comes first", "gardentests.js", "[...readings.filter(r => r.word === 'low'), ...readings.filter(r => r.word !== 'low')]", "readings.slice()", "what is low stands first"),
        ("the grower's meter counts as a lab", "labtests.js", "&& !byHand(test);", ";", "a reading of the grower"),
        ("EC is judged however it was read", "gardentests.js", "target && target.judgedBy === check.method &&", "target &&", "an EC of drained water"),
        ("the test before is of any place", "gardentests.js", "|| JSON.stringify(other.beds) !== place", "", "the number before"),
        ("an old test is still acted on", "gardentests.js", "|| LT.addMonths(entry.day, LT.RENEWAL_MONTHS) < day", "", "a test is acted on"),
        ("a test overtaken is still acted on", "gardentests.js", "return !tests.some(x => x.day > entry.day", "return !tests.some(x => false && x.day > entry.day", "a test is acted on"),
        ("the whole goal is fed again", "gardentests.js", "togo = goal - on;", "togo = goal;", "66 lb of potash"),
        ("the label's share is left out", "gardentests.js", "needed / (product[key] / 100)", "needed", "66 lb of potash"),
        ("two beds are fed as the garden", "gardentests.js", "!beds.length ? whole :", "true ? whole :", "a test of some of the beds"),
        ("the other goals are not looked at", "gardentests.js", "Math.abs(a.over - b.over) > HAIR ?", "false ?", "the fertilizer is the one"),
        ("the shelf is not looked at", "gardentests.js", "Number(b.have >= b.lb && b.have !== null) - Number(a.have >= a.lb && a.have !== null)", "0", "between two that fit"),
        ("what isn't known counts as nothing", "gardentests.js", "if (fed.soFar[key] === null) return { why: 'unknown' };", "", "pounds are said only"),
        ("a test with no day is the one before", "gardentests.js", "!LT.validDate(other.day) || ", "", "a test with no day"),
        ("beds are fed the paths of the whole floor", "gardentests.js", "whole * Math.min(1, own / fed.areas.beds)", "whole", "a goal over the garden floor"),
        ("what was spread on the tested beds is spread out over the garden", "gardentests.js", "!beds.length || !(whole > 0) || !(area > 0) ?", "true ?", "what was spread on the tested beds"),
        ("a bed off the Map is fed the garden's pounds", "gardentests.js", "if (entry.beds.length && !beds.length) return { why: 'gone' };", "", "a tested bed taken off"),
        ("a check loses its planting once that is out of the plan", "waterfeed.js", "plantingId !== was?.plantingId && ", "", "a test keeps the planting"),
        ("a check whose planting goes while it is open loses its crop", "waterfeed.js", "was?.plantingId === plantingId ? was.cropId", "false ? was.cropId", "a test keeps the planting"),
        ("any spread writes a feeding down", "gardentests.js", " && Object.values(chosen.items).some(x => x[key] > 0)", "", "a feeding is written down"),
        ("a spread on other beds writes a feeding down", "gardentests.js", " && meets(chosen.beds || [])", "", "a feeding is written down"),
        ("a feeding is written down by its day", "gardentests.js", "String(chosen.entered || chosen.at) >= since", "chosen.at >= since", "a feeding is written down"),
        ("a good number asks for feed", "gardentests.js", "if (!key || reading.word !== 'low') return null;", "if (!key) return null;", "a number that is good"),
        ("a pasted range is dropped", "labtests.js", "method: cols[3] || '', range });", "method: cols[3] || '' });", "rows pasted"),
        ("a former bed's garden is not asked", "gardentests.js", "filter(t => t.gardenId === gardenId)", "filter(t => t.gardenId === gardenId || !t.gardenId)", "a test of a garden"),
    ],
    "page": [
        ("the feeding is planned again and again", "testsview.js", "there?.text === text ?", "false ?", "Plan it puts"),
        ("a press on a number does nothing", "testsview.js", "readings.find(r => idOf(r) === f.name) ||", "", "A number pressed"),
        ("the low and high are not kept", "testsview.js", "? [r.low, r.high] : null })) };", "? null : null })) };", "A report typed in"),
        ("an edit starts without the ranges", "testsview.js", "low: r.range ? String(r.range[0]) : '', high: r.range ? String(r.range[1]) : '', word: r.word || ''", "low: '', high: '', word: r.word || ''", "A number put right"),
        ("taking a test out leaves it", "testsview.js", ": LT.remove(v.book, old.id), `Test removed", ": v.book, `Test removed", "A test taken out"),
        ("an open page writes an old test over a new one", "testsview.js", "if (d.id && stood(old?.test ?? old?.check) !== d.was) throw", "if (false) throw", "A test put right on another device"),
        ("an open page writes an old range over a new one", "testsview.js", "if (stood(was) !== d.was) throw", "if (false) throw", "An EC range changed on another device"),
        ("pasted rows not added are dropped at Save", "testsview.js", ": withPasted().filter(", ": d.readings.filter(", "Rows pasted and not added"),
        ("a feeding ticked is asked for again", "testsview.js", "if (did) return", "if (false) return", "A feeding ticked on Today"),
        ("a check of a removed planting stops the page", "testsview.js", "crop = planting ? App.cropLabel(planting) : check ? cropName(check.cropId) : ''", "crop = check ? App.cropLabel(planting) : ''", "An EC check whose planting"),
        ("the bed pressed is lost", "testsview.js", "bedIds: d.beds, baseline", "bedIds: [], baseline", "A pH of the grower"),
        ("the check forgets its planting", "testsview.js", "{ id, plantingId: d.planting,", "{ id, plantingId: '',", "Drained water at"),
        ("a changed range is not saved", "testsview.js", "{ ...map[id], ...d, id }", "{ ...d, ...map[id], id }", "EC of drained water"),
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
        check = copy / "tests/gardentests_test.cjs"
        shutil.copy2(tests / check.name, check)
        command = ["node", str(check), str(copy), str(plan)]
    else:
        command = ["python3", "-I", str(tests / "gardentests_check.py"), str(copy)]

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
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
