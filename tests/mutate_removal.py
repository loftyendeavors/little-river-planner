"""Deliberate faults for a planting's day out (#442, js/engine.js removalOf): the day a crop comes out of its bed, what the bed holds
after, and what follows it. Each is put into a copy of the app's scripts, and a line of removal_test.cjs that passed with no fault in it
must fail.
usage: python3 -I mutate_removal.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
EN = "js/engine.js"
NODE = [
 # what follows
 ("follows: strictly after the day out", EN, "x.from >= out ||", "x.from > out ||"),
 ("follows: only once turnover is done", EN, "x.from >= out ||", "x.from >= clean ||"),
 ("the follower is the latest, not the first", EN, "out.sort((a, b) => a.from - b.from)", "out.sort((a, b) => b.from - a.from)"),
 ("split bed: the other half follows", EN, "const shareGround = (f, g) => !f || !g || rectsCross(f, g);", "const shareGround = (f, g) => true;"),
 ("a planting failed in the nursery follows", EN, "if (!x || neverInGround(q, x) || !shareGround(", "if (!x || !shareGround("),
 ("a stand's own other record follows it", EN, "        if (mates.has(q.id)) continue;\n", ""),
 ("a bench planting is followed", EN, "const near = clean && !r.rack && !r.ct ?", "const near = clean && !r.ct ?"),
 ("a container planting is followed", EN, "const near = clean && !r.rack && !r.ct ?", "const near = clean && !r.rack ?"),
 ("a late clear does not name the crop planted behind it", EN, "x.from >= out || (x.from > start && x.through >= clean)", "x.from >= out"),
 ("a crop in the ground first follows", EN, "(x.from > start && x.through >= clean)", "(x.through >= clean)"),
 # crowded, free days
 ("crowded never told", EN, "const crowded = near.some(x => x.from < clean && (x === next || x.through >= clean));", "const crowded = false;"),
 ("crowded when it goes in on the clean day", EN, "x.from < clean && (x === next", "x.from <= clean && (x === next"),
 ("a crop there first and still standing does not crowd", EN, "(x === next || x.through >= clean)", "(x === next)"),
 ("a crowded bed has free days", EN, "const room = !!clean && !crowded &&", "const room = !!clean &&"),
 ("room when it goes in on the clean day", EN, "!(next && next.from <= clean)", "!(next && next.from < clean)"),
 ("freeUntil off by one", EN, "freeUntil: room && next ? addDays(next.from, -1) : null", "freeUntil: room && next ? next.from : null"),
 ("freeFrom is the last held day", EN, "const clean = cleanUpThrough === Infinity ? null : addDays(cleanUpThrough, 1);", "const clean = cleanUpThrough === Infinity ? null : cleanUpThrough;"),
 # the planned day
 ("planned follows the record", EN, "const planned = !stand ? plannedLast(p, r)", "const planned = !stand ? r.last"),
 ("plannedLast keeps the failed mark", EN, "flip: null }, failed: null, workflow: null })", "flip: null }, workflow: null })"),
 ("plannedLast keeps the clear", EN, "done: { ...p.done, flip: null }, failed: null", "done: { ...p.done }, failed: null"),
 ("plannedLast keeps the older failure", EN, "failed: null, workflow: null }).last", "failed: null }).last"),
 ("a stand's planned day ignores its end", EN, "standEnds.length ? minDate(standEnds) : Infinity;", "Infinity;"),
 # the recorded day, and the day out
 ("actual: the later of clear and failure", EN, "const actual = recorded.length ? minDate(recorded) : null;", "const actual = recorded.length ? new Date(Math.max(...recorded)) : null;"),
 ("actual: failure not counted", EN, "const recorded = [...mates.map(clearDateOf), failedOn(p)].filter(validDate);", "const recorded = [...mates.map(clearDateOf)].filter(validDate);"),
 ("actual: a stand's other records' clears not counted", EN, "const recorded = [...mates.map(clearDateOf), failedOn(p)]", "const recorded = [clearDateOf(p), failedOn(p)]"),
 ("out ignores the record", EN, "const out = actualInBed ? actual : actual && actual < start ? start : (stand ? planned : r.last);", "const out = stand ? planned : r.last;"),
 ("never in ground has a day out", EN, "if (neverInGround(p, r)) return { planned: null", "if (false) return { planned: null"),
 # the kinds
 ("containers read as pull", EN, "r.rack ? 'bench' : r.ct ? 'containers' : stand", "r.rack ? 'bench' : stand"),
 ("clears-at-harvest not told", EN, "sellRule(p.cropId).pattern === 'once' ? 'clears-at-harvest' : 'pull'", "'pull'"),
 # turnover kept on recorded clears (#453)
 ("early clear drops turnover days", EN, "const end = new Date(Math.max(r.field, cleared || r.last));\n      return addDays(end, turnoverFor(p));", "return cleared ? new Date(Math.max(r.field, cleared)) : addDays(new Date(Math.max(r.field, r.last)), turnoverFor(p));"),
 ("cleared bed ignores clear date and uses r.last", EN, "const end = new Date(Math.max(r.field, cleared || r.last));", "const end = new Date(Math.max(r.field, r.last));"),
 ("clear before field date is not clamped to field", EN, "const end = new Date(Math.max(r.field, cleared || r.last));", "const end = cleared || r.last;"),
 ("cleared bed ignores explicit turnover 0", EN, "const end = new Date(Math.max(r.field, cleared || r.last));\n      return addDays(end, turnoverFor(p));", "const end = new Date(Math.max(r.field, cleared || r.last));\n      return addDays(end, cleared ? turnoverDays() : turnoverFor(p));"),
 ("cleared stand drops turnover days", EN, "      if (isStandingCrop(p, r)) {\n        const end = standEndDate(p);\n        if (!end) return Infinity;\n        return addDays(end, turnoverFor(p));\n      }", "      if (isStandingCrop(p, r)) {\n        const end = standEndDate(p);\n        if (!end) return Infinity;\n        const cleared = standMates(p).some(q => doneOf(q, 'flip') === d2s(end));\n        return cleared ? end : addDays(end, turnoverFor(p));\n      }"),
 ("occupiedDays drops turnover on a recorded clear", EN, "occupiedDays: actualClear ? Math.max(1, dayDiff(actualClear, field) + 1) + turnoverFor(p) : days + turnoverFor(p)", "occupiedDays: actualClear ? Math.max(1, dayDiff(actualClear, field) + 1) : days + turnoverFor(p)"),
 ("roomFor drops turnover when a clear is recorded", EN, "const proposed = candidateTurnover == null ? turnoverFor(ignore) : Math.max(0, Math.round(finite(candidateTurnover)));", "const proposed = candidateTurnover == null ? (doneOf(ignore, 'flip') ? 0 : turnoverFor(ignore)) : Math.max(0, Math.round(finite(candidateTurnover)));"),
 # record outside held days (#548)
 ("out takes a record outside the held days", EN, "const out = actualInBed ? actual : actual && actual < start ? start : (stand ? planned : r.last);", "const out = actual || (stand ? planned : r.last);"),
 ("out takes a failure dated on the first free day", EN, "&& (cleanUpThrough < heldThrough(p, r) || (!stand && validDate(r.modeledLast) && lost <= r.modeledLast));", ";"),
 ("out drops a turnover-0 failure inside held days", EN, "|| (!stand && validDate(r.modeledLast) && lost <= r.modeledLast)", ""),
 ("out does not clamp a clear before plant-out", EN, "actual && actual < start ? start :", "actual && actual < start ? actual :"),
]
if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)
faults = NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-removal"
caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    # removal_test.cjs reads only the app's scripts
    shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "removal_test.cjs"), str(copy), str(plan)]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=600).stdout
    except subprocess.TimeoutExpired:
        out = "timed out"
    try:
        d = json.loads(out[out.rfind('{"passed"'):])
        names = [str(x.get("name") if isinstance(x, dict) else x) for x in d["failed"]]
        ran = True
    except Exception:
        names = []
        ran = False
        print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    # a check that only stops has named no line: that is not a catch
    names = [n for n in names if n != "the test ran to its end"]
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
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
