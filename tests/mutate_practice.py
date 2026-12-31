"""Deliberate faults for the practice copy (#1314): each is put into a copy of the app folder, and practice_check.py must fail.
usage: python3 -I mutate_practice.py <app> <scratch> <tests-dir> [page | list] [words…]     about a minute each"""
import json, os, shutil, subprocess, sys
from pathlib import Path

app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"
words = [w.lower() for w in sys.argv[5:]]
PA, SV, PF = "js/putaway.js", "js/appsave.js", "js/practicefarm.js"
STORE = "    put(root, 'localStorage', memory(all.filter(([k]) => k !== SYNC)));\n"
PAGE = [
    # the real storage, with both of its guards off: the one that swaps it and the one that makes it refuse
    ("the copy writes to the browser's own storage", [(PA, STORE, ""), (PA, "put(root.Storage.prototype, name, refuse)", "void name")]),
    ("the copy keeps the browser's databases", [(PA, "    put(root, 'indexedDB', undefined);\n", ""), (PA, "put(root.IDBFactory.prototype, name, refuse)", "void name"),
                                                (SV, "(!(root.LRFPutAway && root.LRFPutAway.on) && root.LRFSnaps)", "root.LRFSnaps")]),
    ("Scout's questions to the AI get out too", [(PA, "'/listen']", "'/listen', '/river']")]),
    ("the page's own guard lets every call through", [(PA, "return may(url, method) ?", "return true ?")]),
    ("the browser is not told the rule", [(PA, "    doc.head.prepend(rule);\n", "")]),
    ("a run added from a clock leaves out its flow and feed", [("js/clocksview.js", "root.LRFGardenWater.clockRun(App.state.engine, b)", "null")]),
    ("the copy syncs", [(PA, "all.filter(([k]) => k !== SYNC)", "all"), (SV, "if (!Sync || sync || (root.LRFPutAway && root.LRFPutAway.on)) return;", "if (!Sync || sync) return;")]),
    ("work before the day is left late", [(PA, "if (day > real) catchUp();", "")]),
    ("four months of sowings empty the shelf", [(PA, "if (shelf && drawn !== shelf)", "if (false)")]),
    ("a change still waiting is not in the copy", [(PA, "A.pending() && !(await A.kept())", "false"), ("js/store.js", "root.addEventListener('pagehide', hidden);", ""),
                                                  ("js/store.js", "if (root.document.visibilityState === 'hidden') hidden();", "")]),
    ("the July week asks the real clocks", [(PF, "root.LRFService = api.service(", "void api.service("), (PA, "return may(url, method) ?", "return true ?"), (PA, "    doc.head.prepend(rule);\n", ""),
                                            (PA, "all.filter(([k]) => k !== SYNC)", "all"),
                                            (SV, "if (!Sync || sync || (root.LRFPutAway && root.LRFPutAway.on)) return;", "if (!Sync || sync) return;")]),
    ("made-up figures in a practice day that is not the July week", [(PA, "if (filled) await fillIn();", "await fillIn();")]),
    ("a link in the July week opens the real clocks' own page", [(PA, "a.origin !== root.location.origin", "false")]),
    ("the July week does not say that its figures are made up", [(PA, " The water figures are made up.", "")]),
]
faults = [f for f in PAGE if not words or any(w in f[0].lower() for w in words)]
if mode == "list":
    print(json.dumps({"page": len(PAGE)}))
    sys.exit()
caught, missed, broken = [], [], []
for name, edits in [(None, []), *faults]:
    copy = scratch / "practice"
    shutil.rmtree(copy, ignore_errors=True)
    shutil.copytree(app, copy)
    bad = False
    for rel, was, new in edits:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        bad = bad or s.count(was) != 1
        f.write_text(s.replace(was, new), encoding="utf-8")
    if bad:
        broken.append(name)
        print(f"BROKEN {name} :: the text to change is not there once", flush=True)
        continue
    out = subprocess.run([sys.executable, "-I", str(tests / "practice_check.py"), str(copy)], capture_output=True, text=True, timeout=400, env={**os.environ, "ONLY": "1280"}).stdout
    failed = json.loads(out[out.rfind('{"passed"'):])["failed"]
    if name is None:
        print("with no fault in it: " + ("passes" if not failed else "ALREADY FAILS " + "; ".join(failed)), flush=True)
        if failed:
            sys.exit(1)
        continue
    (caught if failed else missed).append(name)
    print(("caught " if failed else "MISSED ") + name + " :: " + "; ".join(failed[:3])[:260], flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
