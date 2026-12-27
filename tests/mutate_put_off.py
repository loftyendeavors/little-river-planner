"""Deliberate faults for a job put off and the crops after it (#1304): each is put into a copy of js/, and put_off_test.cjs, which
passes with no fault in it, must fail.
usage: python3 -I mutate_put_off.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
NODE = [
 ("the next crop moves a day short", "daysTo(+through, +o.from) -", "daysTo(+through, +o.from) - 1 -"),
 ("the next crop moves a day too far", "daysTo(+through, +o.from) -", "daysTo(+through, +o.from) + 1 -"),
 ("a double booking may grow", "has.get(nameOf(o)) > was(o)", "!had.has(nameOf(o))"),
 ("a double booking in the plan is cleared as well", "daysTo(+through, +o.from) - was(o)", "daysTo(+through, +o.from)"),
 ("in crates the first to come is moved", "on(short).sort((a, b) => b.from - a.from)", "on(short).sort((a, b) => a.from - b.from)"),
 ("in crates a crop moves before there is room for it", "free.find(x => roomOn(after, r.b, x, o.p.id, o.len).fits)", "free[0] && addDays(free[0], -1)"),
 ("in crates a crop waits for this one to leave", "Math.min(past(o), day ? dayDiff(day, o.from) : Infinity)", "past(o)"),
 ("plantings put off together are asked one by one", "near.map(p => now.get(p.id) || p) });", "near.map(p => (p.id === own[0].id && now.get(p.id)) || p) });"),
 ("moving crates out can wait past the end of the crop", "day > lastDay(engine, o.p, o.r)", "day > addDays(lastDay(engine, o.p, o.r), 5)"),
 ("the frost before New Year is forgotten", "engine.frostDates(engine.occupancyFrom(p, r).getFullYear())", "engine.frostDates(r.first.getFullYear())"),
 ("the crop after the next is forgotten", "if (!queue.includes(o.p.id)) queue.push(o.p.id);", ""),
 ("a crop in the ground is moved", "MOVES.includes(st.kind) && !st.done && !st.passed", "MOVES.includes(st.kind) && !st.passed"),
 ("a crop that was there first is pushed", "x => inGround(engine, x.p.id) > inGround(engine, id) && (", "x => ("),
 ("two late jobs of one planting are put off in the order given", "const leading = kinds => [...new Set(kinds)].sort((a, b) => MOVES.includes(b) - MOVES.includes(a) || ORDER.indexOf(a) - ORDER.indexOf(b));", "const leading = kinds => [...new Set(kinds)];"),
 ("a job taken along is brought forward again", "if (i && (!now || d2s(now.planned) >= date)) {", "if (i && !now) {"),
 ("a resting bed is planted over", "if (way.crops.some(o => o.rest)) return { no: { kind: 'rest' } };", "if (way.crops.some(o => o.rest)) { queue.shift(); continue; }"),
 ("a day more than the bed has is offered", "if (first) return { days: n - 1,", "if (first) return { days: n,"),
 ("a picking after the frost passes in silence", "frost: first.now && !late(before, p, a) ? late(after, q, b) : null", "frost: null"),
]
if mode == "list": print(json.dumps({"node": len(NODE)})); sys.exit(0)
faults = [f for f in NODE if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-put-off"; caught, missed, broken = [], [], []
for name, was, new in ([(None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / "js" / "week.js"; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = subprocess.run(["node", str(tests / "put_off_test.cjs"), str(copy), str(plan)], capture_output=True, text=True, timeout=300).stdout
    try: names = json.loads(out[out.rfind('{"passed"'):])["failed"]
    except Exception: names = None
    if name is None:
        if names != []: print("with no fault in it the test does not pass: " + out[-600:]); sys.exit(1)
        continue
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + "; ".join((names or [])[:2])[:200], flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
