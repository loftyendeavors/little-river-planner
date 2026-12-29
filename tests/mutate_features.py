"""Deliberate faults of Towers and Crates and containers switched off in Features (#355): each is put into a copy of the app,
and the line of features_check.py written for it has to fail.

  python3 -I mutate_features.py <app> <work> <tests> list | page [words…]

A fault names the line that has to catch it by the line's first words.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests = map(Path, sys.argv[1:4])
mode, *terms = sys.argv[4:]
faults = {
    "page": [
        ("the switches hide nothing", "features.js",
         "if (greenhouses && towers && crates) return ALL;", "return ALL;",
         "Off, the map draws none"),
        ("the plan as drawn replaces the plan, dropping the hidden records", "appassume.js",
         "const seen = E.create(root.LRFFeatures.seenPlan(state.plan, v), Lib);", "const seen = E.create(state.plan = root.LRFFeatures.seenPlan(state.plan, v), Lib);",
         "Hidden, every tower"),
        ("the map draws the hidden spaces, and Edit layout picks them", "map.js",
         "      if (!shows.bed(bed) || !shows.garden(engine.gardenOf(bed))) continue;", "",
         "Off, the map draws none"),
        ("Tasks lists the hidden parts' rows", "sowview.js",
         "const seen = l => { const v = App.shows(); return v.all || l.members.some(m => v.planting(m.p)); };", "const seen = () => true;",
         "Off, Tasks lists"),
        ("the Timeline keeps the Towers and Crates filters", "timeline.js",
         "return FILTERS.filter(([id]) => (id !== 'cover' || v.greenhouses) && (id !== 'tower' || v.towers) && (id !== 'crate' || v.crates)); };", "return FILTERS; };",
         "Off, the Timeline"),
        ("the benches count tower seedlings and crates", "bench.js",
         "function figures(eng = App.seenEngine()) {", "function figures(eng = App.state.engine) {",
         "Off, the Nursery has no"),
        ("the tray map draws tower seedlings Tasks does not list", "traymapview.js",
         "const all = Sow.figures().list.filter(l => TM.inTrays(l) && Sow.seen(l));", "const all = Sow.figures().list.filter(TM.inTrays);",
         "Off, the Nursery’s tray map"),
        ("the benches drawn on Week hold tower seedlings and crates", "bench.js",
         "const eng = App.seenEngine();   // the plan as drawn: with Towers", "const eng = App.state.engine;   // the plan as drawn: with Towers",
         "Off, the benches drawn"),
        ("Crop data keeps its Towers place", "cropview.js",
         "const shows = App.shows(eng), study = D.study(eng, shows)", "const shows = D.ALL, study = D.study(eng, shows)",
         "Off, Crop data"),
        ("search finds the hidden spaces", "find.js",
         "eng = App.seenEngine(), plan = eng.plan,", "eng = App.state.engine, plan = eng.plan,",
         "Off, the Forecast, Seeds"),
        ("the Nursery's page stays open with Nursery off", "traysview.js",
         "const yes = App.feature('nursery');", "const yes = true;", "With Nursery left out its page"),
        ("lines keep the nursery's name with Nursery off", "features.js",
         "(nursery || typeof text !== 'string' ? text : text", "(true ? text : text",
         "With Nursery left out no page"),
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
    check = tests / "features_check.py"
    command = ["python3", "-I", str(check), str(copy)]
    lines = check.read_text().splitlines()

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    for name, filename, before, after, line in selected:
        path = copy / ("css" if filename.endswith(".css") else "js") / filename
        original = path.read_text()
        places = [i for i, text in enumerate(lines, 1) if line in text]
        if original.count(before) != 1 or len(places) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            result, said = run()
        finally:
            path.write_text(original)
        found = bool(said) and any(label.startswith(line) for label in said.get("failed", []))   # a page line that fails is named in the result
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
