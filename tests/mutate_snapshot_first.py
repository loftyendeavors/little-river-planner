"""Nothing replaces the plan unless it was kept first (#221): each fault lets a change go ahead without its snapshot,
and the check must fail on its own line."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

app, scratch, tests = map(Path, sys.argv[1:4])
faults = [
    ("page", "a load goes ahead when the snapshot failed", "app.js",
     "    if (replacing && !state.lastAuto && !wasUnreadable) {", "    if (false) {",
     "a failed snapshot stops the replace and offers a download"),
    ("page", "the load goes ahead when the download is cancelled", "app.js",
     "      if (!go) { toast('Nothing was loaded. The plan here is as it was.'); return false; }", "",
     "cancelled: nothing is loaded"),
    ("page", "the load goes ahead without the download", "app.js",
     "      if (!(await exportBackup())) {", "      if (false) {",
     "the download holds the plan as it was"),
    ("page", "plantings follow the list without their snapshot", "app.js",
     "    if (!kept && Snaps && !isSample()) return refuse('The plan as it stands could not be kept as a snapshot first, so no planting was changed.');", "",
     "with no snapshot kept, no planting follows the list"),
]
mode = sys.argv[4]
if mode == "list":
    print(json.dumps({"page": len(faults)}))
    sys.exit(0)
selected = [f for f in faults if f[0] == mode and all(word in f[1] for word in sys.argv[5:])]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]


def run(target):
    process = subprocess.run([sys.executable, "-I", tests / "snapshot_first_check.py", target], capture_output=True, text=True, timeout=300)
    return process.returncode, process.stdout + process.stderr


report = {"faults": len(selected), "caught": 0, "missed": [], "broken": []}
code, output = run(app)
if code:
    print(output)
    report["broken"].append("the check failed without a fault")
else:
    for index, (_, name, script, old, new, expected) in enumerate(selected):
        target = scratch / str(index)
        shutil.copytree(app, target, dirs_exist_ok=True)
        file = target / "js" / script
        source = file.read_text()
        if source.count(old) != 1:
            report["broken"].append(name)
            print("BROKEN", name)
            continue
        file.write_text(source.replace(old, new, 1))
        code, output = run(target)
        missed = code == 0 or not any(line.startswith(("FAIL " + expected, expected + ":")) for line in output.splitlines())
        if missed:
            report["missed"].append(name)
            print("MISSED", name, output[-1000:])
        else:
            report["caught"] += 1
            print("caught", name)
print(json.dumps(report))
sys.exit(0 if report["caught"] == report["faults"] and not report["missed"] and not report["broken"] else 1)
