"""Put one fault at a time into the Map bed-card add path."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

FAULTS = [
    ("the form ignores the Map date", "date: E.d2s(App.state.date), query:", "date: E.d2s(E.addDays(App.state.date, 1)), query:",
     "the form starts on the Map date and waits for a crop"),
    ("part-bed fits without a choice", "partial && key === draft.part", "partial && key !== ''",
     "a later booking keeps the full-bed Add disabled on the Map date"),
    ("confirmation takes a changed stretch", "if (bedAddKey(fresh) !== key)", "if (!fresh.p)",
     "a changed fitting stretch requires a fresh confirmation"),
    ("the saved part starts at the wrong end", "const p = { ...fresh.p, id: App.uid() };", "const p = { ...fresh.p, startFt: 0, id: App.uid() };",
     "Add saves exactly the 12 ft at the correct end without changing the first planting"),
    ("the phone confirmation lies below the card", "NARROW.matches && bedAdd ? root.innerHeight - 8", "false ? root.innerHeight - 8",
     "the fit and confirmation are visible when the form opens"),
    ("the next date cuts occupancy off in December", "return fit.state === 'ok' && fit.r.harvestDays > 0;",
     "return fit.state === 'ok' && fit.r.harvestDays > 0 && fit.through <= end;",
     "the later full-bed date can hold ground past New Year"),
    ("the next date offers no forecast harvest", "return fit.state === 'ok' && fit.r.harvestDays > 0;", "return fit.state === 'ok';",
     "a suggested date always has a forecast harvest"),
]

app, scratch, tests, mode, *words = sys.argv[1:]
if mode == "list":
    print(json.dumps({"page": len(FAULTS)}))
    sys.exit(0)
app, scratch, tests = map(Path, (app, scratch, tests))
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
missed, broken = [], []
caught = 0
with tempfile.TemporaryDirectory(prefix="bed-add-faults-", dir=scratch) as folder:
    work = Path(folder)
    mutant = work / "app"

    def run(path, shots):
        result = subprocess.run([sys.executable, "-I", str(tests / "bed_add_check.py"), str(path), str(shots)],
                                env={**os.environ, "WIDTH": "390"},
                                capture_output=True, text=True, timeout=90, check=False)
        try:
            return json.loads(result.stdout.splitlines()[-1])
        except (IndexError, ValueError):
            return None

    baseline = run(app, work / "base")
    for i, (name, before, after, line) in enumerate(faults):
        shutil.copytree(app, mutant, ignore=shutil.ignore_patterns("dev"))
        script = mutant / "js/card.js"
        source = script.read_text()
        if not baseline or baseline["failed"] or source.count(before) != 1:
            broken.append(name)
            print(f"BROKEN {name}", flush=True)
        else:
            script.write_text(source.replace(before, after))
            result = run(mutant, work / str(i))
            if result and line in result["failed"]:
                caught += 1
                print(f"caught {name} :: {line}", flush=True)
            else:
                missed.append(name)
                print(f"MISSED {name} :: {result}", flush=True)
        shutil.rmtree(mutant)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": caught, "missed": missed, "broken": broken}))
sys.exit(bool(missed or broken))
