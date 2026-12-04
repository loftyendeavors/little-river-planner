"""Restore stale writes and require each check to catch its own fault."""
import json
from pathlib import Path
import shutil
import subprocess
import sys

app, repo, scratch, backup = map(Path, sys.argv[1:5])
faults = [
    ("page", "the late import write saves the pre-edit plan", "app.js",
     "    store.save(state.plan);\n    folderSoon();\n    if (sync) sync.touch();\n    rebuildThumbs();",
     "    store.save(core);\n    folderSoon();\n    if (sync) sync.touch();\n    rebuildThumbs();",
     "reopening keeps all three plantings and the single run on their original beds and dates"),
    ("page", "the header says Saved while import work is owed", "app.js",
     "    if (backupApplying && info.state === 'saved') info = { ...info, state: 'saving' };", "",
     "the header shows an import write is still owed while the photos are held"),
    ("node", "a cloud open notes the edited plan as the received one", "sync.js",
     "key: opened.key, savedAt: meta.savedAt", "key: host.key(), savedAt: meta.savedAt",
     "a cloud open keeps the received plan and key as its sync base"),
    ("node", "an edit accepted during a cloud open is not sent", "sync.js",
     "      if (host.key() !== opened.key) schedule('change', timing.push);", "",
     "an edit made during a cloud open is sent as an ordinary change"),
]
mode = sys.argv[5]
if mode == "list":
    print(json.dumps({kind: sum(f[0] == kind for f in faults) for kind in ("node", "page")}))
    sys.exit(0)

import os
selected = [f for f in faults if f[0] == mode and all(word in f[1] for word in sys.argv[6:])]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]


def run(target):
    if mode == "node":
        command = ["node", repo / "tools/sync_client_test.mjs", target / "js", os.environ["OLD"]]
    else:
        command = [sys.executable, "-I", repo / "tests/backup_save_check.py", target, backup]
    process = subprocess.run(command, capture_output=True, text=True, timeout=120)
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
