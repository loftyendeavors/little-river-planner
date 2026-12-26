"""Deliberate faults for what fills the weeks a crop has none (#1374, js/succession.js, fillGaps): a crop offered where it has no yield of
its own, summer weeks too hot for it taken as empty, a planting as long as its bed, a day that is not the last one, one bed offered twice,
one cut read as many pickings, a product given its crop's days or refused its own yield, a reason that is not true.
usage: python3 -I mutate_gap.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words...]
"""
import json, os, shutil, subprocess, sys
from pathlib import Path

app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
SU = "js/succession.js"

NODE = [
    (
        "a crop is offered in a place it has no yield of its own for",
        SU,
        "if (!ownYield(eng, crop, variety, o.bed, got.y)) { if (got.t) misses.push({ by: 'yield', o }); else if (got.miss.by === 'past') misses.push({ ...got.miss, o }); continue; }",
        "",
    ),
    (
        "summer weeks too hot for a crop are taken as empty",
        SU,
        ">= HOT_DAYS) { run = null; continue; }",
        ">= 99) { run = null; continue; }",
    ),
    (
        "a planting takes the whole bed, whatever the crop's usual week",
        SU,
        "if (x.usual > 0 && x.usual < x.week - EPS) {",
        "if (false) {",
    ),
    (
        "the day given is a day before the last one that fills the first empty week",
        SU,
        "if (first > gap.from) continue;",
        "if (first >= gap.from) continue;",
    ),
    (
        "one bed is offered to two gaps",
        SU,
        "taken.set(best.got.bed.id, best.x.g.row.name);",
        "",
    ),
    (
        "a crop cleared in one cut is counted as picked through all its harvest days",
        SU,
        "until: y.pattern === 'once' ? E.addDays(first, Math.max(1, Math.round((y.keep || 0) * 7)) - 1) : last",
        "until: last",
    ),
    (
        "what a bed gives in a week is spread over the crop's harvest days, one cut or not",
        SU,
        "const { week } = givesOf(eng, got.t.p, got.t.r, row.key, ask.use);",
        "const week = got.y.units * 7 / Math.max(7, got.t.r.harvestDays);",
    ),
    (
        "a product picked on days of its own is given its crop's",
        SU,
        "const first = y.first || r.first, last = y.last || r.last;",
        "const first = r.first, last = r.last;",
    ),
    (
        "a product with a yield of its own is read as having none",
        SU,
        "(y.by === 'thing' && !y.packed) || ",
        "",
    ),
    (
        "a day still ahead is said to have gone by",
        SU,
        "if (t.pastSow) break;",
        "if (t.pastSow) { miss = { by: 'past' }; break; }",
    ),
]

if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)

faults = NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")) : int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-gap"
caught, missed, broken = [], [], []
already = None

for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    shutil.copytree(app / "js", copy / "js")
    if (app / "data").exists():
        shutil.copytree(app / "data", copy / "data", ignore=shutil.ignore_patterns("thumbs.json", "farm-map.jpg"))
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "gap_test.cjs"), str(copy), str(plan)]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=300).stdout
    except subprocess.TimeoutExpired:
        out = "timed out"
    try:
        d = json.loads(out[out.rfind('{"passed"') :])
        names = [str(x) for x in d["failed"]]
        ran = True
    except Exception:
        names = []
        ran = False
        print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    names = [n for n in names if n != "(the test stopped before its end)"]
    if name is None:
        if not ran:
            print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        elif names:
            print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
        already = set(names) if ran else None
        continue
    fails = len(names)
    names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(
        ("caught " if names else "MISSED ")
        + name
        + " :: "
        + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"),
        flush=True,
    )

print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
