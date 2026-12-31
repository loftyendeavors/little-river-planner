"""Deliberate faults for what can still go in a bed after its planting failed (#1721, js/bedchoices.js). Each is put into a copy of the
app's scripts, and a line of bedchoices_test.cjs that passed with no fault in it must fail.
usage: python3 -I mutate_bedchoices.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
BC = "js/bedchoices.js"
NODE = [
 ("trays are taken as sown weeks ago", BC, "const nursery = r.sow ? E.dayDiff(r.field, r.sow) : 0;", "const nursery = 0;"),
 ("trays wait a week too long", BC, "const nursery = r.sow ? E.dayDiff(r.field, r.sow) : 0;", "const nursery = r.sow ? E.dayDiff(r.field, r.sow) + 7 : 0;"),
 ("the first day a crop may go out is not waited for", BC, "eng.firstSoundDate(r.c, r.b, later(free.from, E.addDays(from, nursery)))", "later(free.from, E.addDays(from, nursery))"),
 ("today is not looked at", BC, "from = later(on, today)", "from = on"),
 ("the crop still in the bed is not waited for", BC, "from: before.reduce(later, from)", "from"),
 ("the next planting takes the ground a day later", BC, "until: after ? dayBefore(after.from) : null", "until: after ? after.from : null"),
 ("a crop beside it in the bed is in the way", BC, "ground.a0 < x.rect.a1 - EPS", "true"),
 ("the stretch lost is not kept to", BC, "(ground.a0 > EPS ? { startFt: ground.a0 } : {})", "{}"),
 ("a part of a bed becomes the whole of it", BC, "ft < r.cap - EPS ?", "false ?"),
 ("a crop the frost leaves nothing of is offered", BC, "!(r.harvestDays > r.blackoutDays) ||", ""),
 ("a harvest that runs into the next year is offered", BC, "r.last.getFullYear() !== free.year ||", ""),
 ("next year's crops are offered", BC, "r.last.getFullYear() !== free.year", "r.last.getFullYear() !== r.field.getFullYear()"),
 ("the crop before it is not waited out", BC, "x.through === Infinity || x.from >= r.field", "true"),
 ("a length past the end of its bed is kept", BC, "r.cap - ground.a0)", "r.cap)"),
 ("one that starts past its bed's end is given the whole bed", BC, "!free || ft < EPS", "!free"),
 ("a crop from bulbs is not put in again", BC, "kinds.push(own);", "own.material !== 'bulb' && kinds.push(own);"),
 ("the season is not asked", BC, "|| S.seasonTrouble(eng, p, r)) return null;", ") return null;"),
 ("a crop that only bolts is offered", BC, "!(r.harvestDays > r.blackoutDays)", "!(r.harvestDays > 0)"),
 ("a crop with a day in its summer gap is left out", BC, "!(r.harvestDays > r.blackoutDays)", "!(r.harvestDays > 0) || r.blackoutDays > 0"),
 ("the same crop stands among the others", BC, "b.again - a.again || !!a.bought - !!b.bought || a.first - b.first", "a.first - b.first"),
 ("the others stand by name", BC, "!!a.bought - !!b.bought || a.first - b.first ||", "!!a.bought - !!b.bought ||"),
 ("the sowing day of the one lost is kept", BC, "['sowOn', 'harvestEnd', 'note', ", "['harvestEnd', 'note', "),
 ("the last pick of the one lost is kept", BC, "['sowOn', 'harvestEnd', 'note', ", "['sowOn', 'note', "),
 ("a length its bed has not got is kept", BC, "['ft', 'startFt', 'bedLayout'])", "['bedLayout'])"),
 ("the spacing it was given is forgotten", BC, "same ? { ...again, ...place }", "same ? { id: Rails.newId(), bedId: r.b.id, cropId: crop.id, varietyId: p.varietyId, ...place }"),
 ("another variety of the same crop is sown", BC, "same ? { ...again, ...place }", "same ? { ...again, ...place, varietyId: undefined }"),
 ("bought plants are said to be sown", BC, "r.boughtIn ? 'plants' :", ""),
 ("a planting that stands has choices", BC, "if (!r || !on) return", "if (!r) return"),
 ("some of a field bed's rows are served", BC, "if (r.layout && !house) return", "if (false) return"),
 ("every crop is offered in a house", BC, "(!house || grownIn(eng, c.id, r.b))", "true"),
 ("a crop beside it in other rows is in the way", BC, " && x.rect.x0 < ground.x1 - EPS && ground.x0 < x.rect.x1 - EPS)", ")"),
 ("other crops are offered for some of a bed's rows", BC, "kinds = rows ? []", "kinds = false ? []"),
 ("the rows it had are not kept", BC, "...(rows ? [] : ['ft', 'startFt', 'bedLayout'])", "'ft', 'startFt', 'bedLayout'"),
 ("one over all the rows of its stretch counts as sharing them", BC, "ground.x1 - ground.x0 < 1 - EPS", "true"),
 ("bought-in plants are said to be here at once", BC, "E.addDays(from, 7));\n    for", "from);\n    for"),
 ("a week too long to wait ends the choice", BC, "n >= 0; n--", "n > 6; n--"),
 ("a crop that was bought in stands twice", BC, "!(house && same && x.start === 'plants')", "true"),
 ("a choice picked for days is offered", BC, "SHORT = 14", "SHORT = 1"),
 ("a season's total is not marked", BC, "r.expectedHarvestDays > y.nominal", "false"),
 ("a figure by the week counts as a season's total", BC, "y.pattern !== 'weekly' && ", ""),
 ("fall light is said a month early", BC, "FALL = 9", "FALL = 8"),
 ("bought in, it stands before the one sown again", BC, "!!a.bought - !!b.bought", "!!b.bought - !!a.bought"),
]
if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)
faults = NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-bedchoices"
caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    # bedchoices_test.cjs reads only the app's scripts
    shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "bedchoices_test.cjs"), str(copy), str(plan)]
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
