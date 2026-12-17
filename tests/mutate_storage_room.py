"""Browser storage running out (#223): each fault takes out a part of the warning or of the full-browser message, and the
check must fail on its own line."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

app, scratch, tests = map(Path, sys.argv[1:4])
faults = [
    ("page", "the warning is given at every save", "appsave.js",
     "      roomSaid = true;\n", "",
     "a plan past the mark is warned of once in a session"),
    ("page", "the warning is never given", "appsave.js",
     "      if (info.state !== 'saved' || info.backend !== 'device' || roomSaid || !(info.size > shared.store.room)) return;", "      return;",
     "a plan past the mark is warned of once in a session"),
    ("page", "the full-browser message is shown at every failed save", "appsave.js",
     "        if (fullSaid) return;\n", "",
     "the message that the browser is full is shown once"),
    ("page", "a plan opened with a whole-copy seed log is not slimmed", "app.js",
     "    const seedInventory = SL.slimLog(plan.seedInventory);", "    const seedInventory = null;",
     "a plan opened with an older, whole-copy seed log is slimmed"),
    ("page", "the save indicator does not say the browser is full", "appsave.js",
     "error: shared.store && info.detail === shared.store.full ? 'Browser full · not saved · click to retry' : 'Save failed · click to retry'", "error: 'Save failed · click to retry'",
     "a save refused for room says the browser is full"),
    ("page", "the bed card calls a change saved while saving fails", "card.js",
     "h('b', last.stored ? 'Saved' : 'Changed, not saved')", "h('b', 'Saved')",
     "with the browser full, the bed card does not call a change saved"),
    ("page", "the side panel calls a change saved while saving fails", "panels.js",
     "h('b', last.stored ? 'Saved' : 'Changed, not saved')", "h('b', 'Saved')",
     "nor does the side panel"),
    ("page", "the card is not told that saving fails or works again", "app.js",
     "        emit('stored');\n", "",
     "once a save goes through, the same line calls the change saved"),
    ("page", "a backup opened while the browser is full ends on a message without the cause", "appsave.js",
     "if (shared.store.failing === shared.store.full) {", "if (false) {",
     "a backup opened while the browser is full ends on the cause, with Backup beside it"),
    ("page", "a save that failed is counted as one", "store.js",
     "        if (count !== from) uncount(before, from);\n", "",
     "a save that failed is not counted as one"),
]
mode = sys.argv[4]
if mode == "list":
    print(json.dumps({"page": len(faults)}))
    sys.exit(0)
selected = [f for f in faults if f[0] == mode and all(word in f[1] for word in sys.argv[5:])]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]


def run(target):
    process = subprocess.run([sys.executable, "-I", tests / "storage_room_check.py", target], capture_output=True, text=True, timeout=300)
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
