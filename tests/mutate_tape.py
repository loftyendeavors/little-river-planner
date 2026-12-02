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
         "const bedGpm = (perHundred, lengthFt, lines) => perHundred * lengthFt * lines / 100;",
         "const bedGpm = (perHundred, lengthFt, lines) => perHundred * lengthFt / 100;",
         "one 40 ft bed: 0.272 gpm on two lines"),
        ("inches are worked over square feet as if a gallon were a cubic foot", "waterfeed.js",
         "const inchesOver = (gallons, sqft) => gallons * 231 / 144 / sqft;", "const inchesOver = (gallons, sqft) => gallons * 12 / 7.48 / sqft / 10;",
         "a 60 minute run is 130.6 gal"),
        ("an unplanted bed is watered at its lines", "waterfeed.js",
         "if (!here.length) return { lines: 0, plantings: [] };", "if (!here.length) return { lines: 4, plantings: [] };",
         "a zone's flow on a day is its planted beds only"),
        ("a run's gallons are not worked from the plantings on its day", "waterfeed.js",
         "return { ...group, chosen: { ...r, rate }, rateConflict: false, retaped: true };", "return group;",
         "runs of equal minutes in April and July"),
        ("a planting in an occupied bed takes its crop's count, not the bed's", "waterfeed.js",
         "if (mate) return { lines: mate.tapeLines, from: 'bed' };", "",
         "in an occupied bed a new planting takes the count"),
        ("changing lines on one planting leaves its bed-mate", "waterfeed.js",
         "return lineMates(eng, p).filter(q => q.tapeLines !== count)", "return [p].filter(q => q.tapeLines !== count)",
         "changing lines on one of two plantings sharing a bed"),
        ("plantings at different times are held to one count", "waterfeed.js",
         "if (!group.includes(o) && group.some(g => o.s[0] <= g.s[1] && g.s[0] <= o.s[1]))", "if (!group.includes(o))",
         "plantings at different times in one bed keep their own counts"),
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
         "const share = b.gpm / flow, part", "const share = 1 / run.beds.length, part",
         "the ledger splits a run unequally"),
        ("the garden's figures are over the watered beds only", "waterfeed.js",
         "const area = gardenArea > 0 ? gardenArea : season", "const area = season",
         "the garden's figures are over its whole floor"),
        ("a garden's setup is joined by shape", "merge.js",
         "'lrfNext.waterFeed.setups.*',   // H0", "  // H0",
         "two devices that change one garden's setup"),
    ],
    "page": [
        ("a planting's panel has no lines", "panels.js",
         "        linesBox(eng, p, LINES_FIELD),\n", "",
         "A planting in a soil bed has its lines in its panel"),
        ("a planting's card has no lines", "card.js",
         "      P.linesBox(e, p, LINES_BOX),", "      null,",
         "On a planting's card its lines stand"),
        ("a press changes the planting and not its bed-mate", "app.js",
         "return commit(label, ops, { unchecked: true })", "return commit(label, ops.slice(0, 1), { unchecked: true })",
         "One press gives it and its bed-mate"),
        ("a tower is given lines", "panels.js",
         "if (!W || !r || !eng.isSoilBed(r.b) || eng.isPool(r.b)) return null;", "if (!W || !r) return null;",
         "A tower, a bench or containers"),
        ("a zone keeps its typed flow after a tape is chosen", "waterview.js",
         "if(!flow) return zone?W.zoneRate(zone,App.state.plan.beds):null;", "if(flow || !flow) return zone?W.zoneRate(zone,App.state.plan.beds):null;",
         "Taken, the garden holds its tape"),
        ("a past run is not worked again from the plantings on its day", "waterview.js",
         "runs=runGroups(b).filter(x=>x.chosen.gardenId===id)", "runs=W.groups(b,'run').filter(x=>x.chosen.gardenId===id)",
         "Taken, the garden holds its tape"),
        ("the old and new gpm are not shown before the tape is taken", "waterview.js",
         "...flows.map(x=>line(h('b',x.name),'Now '+", "...flows.filter(()=>false).map(x=>line(h('b',x.name),'Now '+",
         "Choosing a tape shows each zone"),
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
