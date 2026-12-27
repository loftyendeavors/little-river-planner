"""Deliberate faults for a garden's settings (#1415): what is written and what a change is said to move (js/gardenset.js, and the comparison
of js/farmdates.js for one garden), held by gardenset_test.cjs; and what waits, what is saved and what is never written over on the Map's
card (js/gardencard.js, js/mapacts.js, js/appassume.js), held by gardenset_check.py. Each is put into a copy of the app, and a line that
passed with no fault in it must fail.
usage: python3 -I mutate_gardenset.py <app> <scratch> <tests-dir> <plan.json> [node | page | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault, four side by side. page: under a minute a fault. list: how many faults each mode has, and nothing else.
"""
import json, os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
GS, FD, CARD, ACTS, ASSUME = "js/gardenset.js", "js/farmdates.js", "js/gardencard.js", "js/mapacts.js", "js/appassume.js"
NODE = [
 # what is written
 ("a kind keeps the days of frost of the one before", GS, "frost: own.frost, frostOffset: own.frostOffset }", "frost: own.frost }"),
 ("a kind doesn't say whether frost is kept out", GS, "dtmFactor: own.dtmFactor, frost: own.frost,", "dtmFactor: own.dtmFactor,"),
 ("the kind the engine reads first stays as it was", GS, "if (env && env.v === 1 && kindOf(to.type))", "if (false)"),
 ("a kind from a later planner is written over", GS, "if (env && env.v === 1 && kindOf(to.type))", "if (env && kindOf(to.type))"),
 ("days set with a kind are lost to the kind's own", GS, "if (Number.isFinite(to.days)) out.frostOffset", "if (Number.isFinite(to.days) && !own) out.frostOffset"),
 ("the day it closes is written as the day it opens", GS, "out[end] = day(to[end])", "out.open = day(to[end])"),
 ("a change of nothing makes a new record", GS, "if (same(garden, out)) return garden;", ""),
 ("a shared card on the Map takes one garden's name", GS, "if (one && out.name", "if (out.name"),
 ("a garden renamed keeps its old name on the Map", GS, "const { name: _, ...on } = out.onMap;", "const on = { ...out.onMap };"),
 ("a renamed garden loses its place on the Map", GS, "if (Object.keys(on).length) out.onMap = on;\n      else delete", "delete"),
 # what can't stand
 ("another garden's name is taken", GS, "g.id !== garden.id && g.name === x.name", "false"),
 ("a garden can close before it opens", GS, "return !(x.open && x.close) || x.open < x.close;", "return true;"),
 ("a garden can open and close on one day", GS, "|| x.open < x.close;", "|| x.open <= x.close;"),
 # what it moves
 ("a planting that picks sooner to begin and as late at the end is not counted", GS, "(was[0] === is[0] && was[1] === is[1])", "was[1] === is[1]"),
 ("cover crops are counted", GS, "now.isCoverCrop(b.c) || ", ""),
 ("the plantings of the whole farm are looked at, and none of the garden's own", GS, "p => mine.has(p.bedId) ||", "p => !mine.has(p.bedId) ||"),
 ("the last pick said is the first planting's", GS, ".sort().at(pick))", ".sort().at(0))"),
 ("the least days and the most are the same", GS, "least: Math.min(...lasts.map(Math.abs))", "least: Math.max(...lasts.map(Math.abs))"),
 ("days fewer are said to be days more", GS, "most: Math.max(...lasts.map(Math.abs)) * Math.sign(lasts[0])", "most: Math.max(...lasts.map(Math.abs))"),
 ("longer is said where the first pick moves too", GS, "both.every(e => !e.first) && ", ""),
 ("a planting that is no longer picked is said to pick on another day", GS, "(a.harvestDays > 0 ? b.harvestDays > 0 ? picks : stops : starts)", "picks"),
 ("the frost's day is said to be the last pick of a planting never picked", GS, "is: b.harvestDays > 0 && is,", "is,"),
 ("a planting that is no longer picked is not named", GS, "...ends.filter(e => e.why)", "...ends.filter(e => !e)"),
 ("a crop the closing day stops is laid to a spring frost", GS, "r.frostCut ? of('frost') : of('timing')", "of('frost')"),
 ("a sown planting is not told apart", GS, "typeof (p.done || {})[k] === 'string'", "typeof (p.done || {})[k] === 'number'"),
 ("a planting that doesn't fit is listed twice", GS, ".filter((m, i, all) => all.findIndex(o => o.id === m.id) === i)", ".concat(x.outside)"),
 ("a new double booking is counted as one settled", GS, "fresh: x.ground.fresh.length, settled: x.ground.settled.length", "fresh: x.ground.settled.length, settled: x.ground.fresh.length"),
 # the comparison, of one garden
 ("a double booking of one garden is not looked for", FD, "for (const p of eng.plan.plantings) if (of(p)) {", "for (const p of eng.plan.plantings) if (!of(p)) {"),
]
PAGE = [
 ("a change is written as it is made", CARD, "at.change.days = v + way;", "at.change.days = v + way;\n          App.setGarden(at.id, at.change, alone());\n          at.was = stands(record());"),
 ("a garden changed elsewhere keeps the old draft", CARD, "if (stands(g) !== at.was) take(at.id);", ""),
 ("Save doesn't look whether the plan has changed", CARD, "if (drawn !== App.state.engine || stands(record()) !== at.was) {", "if (false) {"),
 ("a wrong name can be saved", CARD, "if (want === 'waits') keys.lastChild.disabled = !!view.wrong;", ""),
 ("Save sends the kind and forgets the rest", CARD, "App.setGarden(at.id, at.change, alone())", "App.setGarden(at.id, at.change.type ? { type: at.change.type } : at.change, alone())"),
 ("the figures are those of the change before", ASSUME, "|| lastMoves.key !== key)", ")"),
]
if mode == "list":
    print(json.dumps({"node": len(NODE), "page": len(PAGE)}))
    sys.exit(0)
faults = NODE if mode == "node" else PAGE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
END = ("the test ran to its end", "the check ran to its end")   # a run that only stops has named no line: that is not a catch


def run(i, fault):
    """The lines that fail with this fault in a copy of its own (None: no result), and what to say of it."""
    name, rel, was, new = fault
    copy = scratch / f"mutant-gardenset-{mode}-{i}"
    if copy.exists():
        shutil.rmtree(copy)
    if mode == "node":
        shutil.copytree(app / "js", copy / "js")
    else:
        shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    try:
        if name is not None:
            f = copy / rel
            s = f.read_text(encoding="utf-8")
            if s.count(was) != 1 or was == new:
                return "broken", f"the text to change is there {s.count(was)} times"
            f.write_text(s.replace(was, new), encoding="utf-8")
        cmd = ["node", str(tests / "gardenset_test.cjs")] if mode == "node" else [sys.executable, "-I", str(tests / "gardenset_check.py")]
        try:
            out = subprocess.run(cmd + [str(copy), str(plan)], capture_output=True, text=True, timeout=300).stdout
            d = json.loads(out[out.rfind('{"passed"'):])
        except (subprocess.TimeoutExpired, ValueError):
            return "nothing", ""
        return "ran", [x["name"] if isinstance(x, dict) else x for x in d["failed"]]
    finally:
        shutil.rmtree(copy, ignore_errors=True)


caught, missed, broken = [], [], []
how, already = run("none", (None, None, None, None)) if faults else ("ran", [])
if how != "ran":
    print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
elif already:
    print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(already)[:700], flush=True)
with ThreadPoolExecutor(4 if mode == "node" else 1) as pool:
    for fault, (did, lines) in zip(faults, pool.map(lambda x: run(*x), enumerate(faults))):
        if did == "broken":
            broken.append(fault[0])
            print(f"BROKEN {fault[0]} :: {lines}", flush=True)
            continue
        new = [n for n in lines if n not in END and n not in already] if did == "ran" and how == "ran" else []
        (caught if new else missed).append(fault[0])
        print(("caught " if new else "MISSED ") + fault[0] + " :: " + ("; ".join(new[:2])[:220] or (did if did != "ran" else "(no line of its own)")), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
