"""Seed stock read before it is changed (#520): each fault takes out a part of the guard, and the check must fail on its own line."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys

app, scratch, tests = map(Path, sys.argv[1:4])
faults = [
    ("page", "the guard is taken out of commit", "app.js",
     "    if (block) return refuse(block, options.quiet);", "",
     "a) a write made straight to the plan's commit is refused too"),
    ("page", "a failed read is treated as read", "appwork.js",
     "      if (state.plan.seedInventory || state.inventoryRead === 'ready') return '';", "      if (state.plan.seedInventory || state.inventoryRead === 'ready' || state.inventoryRead === 'failed') return '';",
     "b) a change after the read failed is refused and not written"),
    ("page", "stock held for the session is treated as a failed read", "appwork.js",
     "      } else if (state.attic) found = (state.attic.rest && state.attic.rest.seedInventory) || null;", "      } else if (state.attic && asked.attic === 'session') { state.inventoryRead = 'failed'; return null; } else if (state.attic) found = (state.attic.rest && state.attic.rest.seedInventory) || null;",
     "d) the first lot goes in and gives 1"),
    ("page", "a failed read is not tried again", "appwork.js",
     "      if (state.inventoryRead !== 'loading') loadInventory()", "      if (false) loadInventory()",
     "b) the retry loads the 52 lots"),
    ("page", "the stock at hand is ignored", "appwork.js",
     "      } else if (state.attic) found = (state.attic.rest && state.attic.rest.seedInventory) || null;", "      } else if (state.attic) found = null;",
     "f) the first press starts from the 3 lots at hand"),
    ("page", "stock at hand is treated as still loading", "appwork.js",
     "      } else if (state.attic) found = (state.attic.rest && state.attic.rest.seedInventory) || null;", "      } else if (state.attic) return null;",
     "e) the first press goes in"),
]
mode = sys.argv[4]
if mode == "list":
    print(json.dumps({"page": len(faults)}))
    sys.exit(0)
selected = [f for f in faults if f[0] == mode and all(word in f[1] for word in sys.argv[5:])]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]


def run(target):
    process = subprocess.run([sys.executable, "-I", tests / "stock_load_check.py", target], capture_output=True, text=True, timeout=300)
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
