"""Deliberate faults for extra bench trays (js/trays.js, js/engine.js). Each is put into a copy of the
app's scripts, and a line of extratrays_test.cjs that passed with no fault in it must fail.
usage: python3 -I mutate_extratrays.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
NODE = [
 ('an extra stands in a week no kitchen takes the crop', 'js/trays.js', 'if (trays > 0) for (const w of c.weeks)', 'if (trays > 0) for (const w of [...c.weeks, { ...c.weeks[0], week: add(c.weeks[0].week, -7) }])'),
 ("an extra is sold at its crop's price", 'js/engine.js', 'if (!r || isCoverCrop(r.c) || isSpare(p)) return null;', 'if (!r || isCoverCrop(r.c)) return null;'),
 ("an extra's price of 0 is one of the crop's", 'js/engine.js', 'if (p.cropId !== cropId || isSpare(p)) continue;', 'if (p.cropId !== cropId) continue;'),
 ("the extras' record is a price of the crop's", 'js/engine.js', '.filter(tp => tp.extra !== true)', ''),
 ("a kitchen's change leaves the extras where they were", 'js/trays.js', 'return { plan: follow(state, plan.year, options),', 'return { plan: state,'),
 ('a kitchen taken out leaves its extras', 'js/trays.js', 'return gone && !isExtra(gone) ? follow(left, gone.year, { ...options, records }) : left;', 'return left;'),
 ('a sown extra follows the new amount', 'js/trays.js', 'if (original && done.includes(original)) return original;', ''),
 ("a sown extra taken off its record is a kitchen's", 'js/trays.js', 'return isSpare(p) ? { ...rest, spare: true } : rest;', 'const { spare, ...own } = rest; return own;'),
 ('a day that is past gains an extra', 'js/trays.js', 'if (was) batches.push({ ...b, put, trays: Math.min(b.trays, +was.trays || 0) });', 'batches.push(b);'),
 ('a day that is past gains more', 'js/trays.js', 'trays: Math.min(b.trays, +was.trays || 0)', 'trays: b.trays'),
 ("a day set by hand is the kitchen's alone", 'js/trays.js', 'if (!original && b.sowOn) p.sowOn = b.sowOn;', ''),
 ('the extra is of no variety', 'js/trays.js', 'varietyId: w.varietyId, from: w.from', 'varietyId: null, from: w.from'),
 ("a kitchen's change writes the extras' record anew", 'js/trays.js', '    write(state, plan, batches, bed, old, done, options);\n    return state;', '    write(state, plan, batches, bed, old, done, options);\n    state.liveTrayPlans = state.liveTrayPlans.map(t => (t.id === plan.id ? { ...t, days: kitchens[0].rows[0].days, updatedAt: options.now } : t));\n    return state;'),
 ('an extra is changed as a kitchen is', 'js/trays.js', 'if (isExtra(input)) throw', 'if (false) throw'),
 ('an undo keeps every extra it finds', 'js/trays.js', '    if (!own) return false;\n', '    if (!own) return isSpare(p);\n'),
 ('one a planner without extras made is sold', 'js/trays.js', 'const isSpare = p => p.spare === true || !!(p.liveTray && String(p.liveTray.planId).startsWith(EXTRA));', 'const isSpare = p => p.spare === true;'),
 ('the benches of a day miss the day it is sown', 'js/trays.js', 'for (let d = p.date, end', 'for (let d = addDay(p.date), end'),
 ('the benches hold it on the day it is ready', 'js/trays.js', 'd < end;', 'd <= end;'),
 ('a bench over full by the kitchens alone is laid to the extras', 'js/trays.js', 'crowded: full.some(d => up.has(d))', 'crowded: full.length > 0'),
 ('an extra put off jumps back at the next save', 'js/trays.js', 'const put = putOff(was || first, b.sow)', 'const put = null'),
 ('a put-off outlives the day it was from', 'js/trays.js', 'd && d.from === sow && d.to === p.date', 'd && d.to === p.date'),
 ('a joined plan is taken as it is', 'js/trays.js', 'next = follow(next, t.year, how);', ';'),
 ('extras taken off leave what another device changed of them', 'js/trays.js', 'for (const id of loose) next = remove(next, id, options.records, how);', ''),
 ('runs that sow differently are told as one', 'js/trays.js', 'run.kitchens === kitchens && ', ''),
]
if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)
faults = NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-extratrays"
caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    # extratrays_test.cjs reads only the app's scripts
    shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "extratrays_test.cjs"), str(copy), str(plan)]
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
