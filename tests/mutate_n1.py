"""Deliberate faults for N1, Starting and nursery: the three figures it adds and the rule it offers (js/engine.js, js/sowing.js), the
compact plan (js/planio.js). Each is put into a copy of the app folder, and a line of n1_test.cjs that passed with no fault in it must fail.
usage: python3 -I mutate_n1.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault.  list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
EN, SW, PI, SD, AP = "js/engine.js", "js/sowing.js", "js/planio.js", "js/seeds.js", "js/app.js"
OLD = app.parent / "old" / "js"
NODE = [
 ("older clients can relabel stock already counted by size", "js/nursery.js", "(own && own.legacyCarrierSize || plain)", "plain"),
 ("Supplies assumes another size than the benches (#788)", "js/nursery.js", "const ASSUMED_POCKETS = 10;", "const ASSUMED_POCKETS = 15;"),
 ("trays counted in an earlier build turn into trays of 10 (#788)", "js/nursery.js", "? size || 15 :", "? size :"),
 ("a count put right under its size no longer says how the farm counts (#788)", "js/nursery.js", "size && have['carrier-' + size] != null ? size : null;", "null;"),
 ("the first count typed under a size moves the whole farm to that size (#788)", "js/nursery.js", "if (/^carrier-/.test(id) && !heldPockets(next)) delete next.legacyCarrierSize;", ""),
 ("a size is kept beside no count, and claims a count that arrives later (#788)", "js/nursery.js", ": heldPockets(own);\n    return size", ": heldPockets(own) || ASSUMED_POCKETS;\n    return size"),
 ("the benches' count is not said beside an older one (#788)", "js/nursery.js", "const other = per === held && benchLots.length ? benchLots[0].per : 0;", "const other = 0;"),
 ("trays counted with no size chosen take the size chosen later (#788)", "js/nursery.js", "&& !heldPockets(next)) next.legacyCarrierSize = ASSUMED_POCKETS;", "&& false) next.legacyCarrierSize = ASSUMED_POCKETS;"),
 ("a size typed in an earlier build is not read (#788)", "js/nursery.js", "if (own && POCKETS.includes(+own.pockets)) return +own.pockets;", ""),
 ("a crop's own older size is left out of Supplies (#788)", "js/nursery.js", "sizes = [...new Set([...POCKETS, ...potLots.map(lot => lot.per), ...onShelf])]", "sizes = [...POCKETS]"),
 ("replacement backup carries half of a nursery interval", PI, "const interval = list === 'crops' && ('startDays' in edits", "const interval = false && ('startDays' in edits"),
 ("whole nursery days are converted back through weeks", EN, "&& c.startDays / 7 === +c.gh ? c.startDays", "&& false ? c.startDays"),
 ("carrier inventory is shared between sizes", "js/nursery.js", "const id = sizedCarriers ? 'carrier-' + per : 'carrier', at", "const id = 'carrier', at"),
 ("a crop's spare is not read in the sowing", SW, "buffer = ownSpare != null && ownSpare <= 100 ? ownSpare : nonnegative(settings.buffer) ?? 10", "buffer = nonnegative(settings.buffer) ?? 10"),
 ("a crop's spare is read where none is typed", SW, "const ownSpare = nonnegative(crop.spare),", "const ownSpare = nonnegative(crop.spare) ?? 12,"),
 ("one station is read where a cell holds one seed", SW, "const station = crop.station === true && seedsPerCell > 1;", "const station = crop.station === true;"),
 ("one station still sows cells over for germination", SW, "minimumCells = station ? bufferedPlants : Math.ceil(bufferedPlants / germination);", "minimumCells = Math.ceil(bufferedPlants / germination);"),
 ("one station is read without being said", SW, "const station = crop.station === true && seedsPerCell > 1;", "const station = seedsPerCell > 1;"),
 ("a variety's seeds a cell is not read", EN, "if (v.spc > 0) e.spc = v.spc;", ""),
 ("a variety's germination is read as its seeds a cell", EN, "if (v.spc > 0) e.spc = v.spc;", "if (v.germ > 0) e.spc = v.germ / 10;"),
 ("a crop's spare is not read for plants bought in", EN, "buffer = 1 + nonNegative(spareOf(c) != null ? spareOf(c) : settings.buffer) / 100;", "buffer = 1 + nonNegative(settings.buffer) / 100;"),
 ("a replacement backup drops the ticks of Starting and nursery", PI, " + Object.values(a.nursery || {}).filter(line => line && line.looked != null).length : 0;", " : 0;"),
 ("the engine counts a spare of 10 where the farm has none set", EN, "buffer = 1 + nonNegative(spareOf(c) != null ? spareOf(c) : settings.buffer) / 100;", "buffer = 1 + nonNegative(spareOf(c) != null ? spareOf(c) : settings.buffer ?? 10) / 100;"),
 ("a variety's germination is not read", EN, "        if (v.germ > 0) e.germ = v.germ;\n", ""),
 ("a variety's nursery days for its place are not read", EN, "      if (profile && own(profile, 'gh')) { e.gh = profile.gh; e.startDays = profile.startDays; }\n", ""),
 ("nursery days and their legacy weeks are joined field by field", "js/merge.js", ", ['gh', 'startDays']], 'plantings[]'", "], 'plantings[]'"),
 ("Started as is joined field by field", "js/merge.js", "'crops[]': [['yield', 'yBasis'], ['method', 'prop', 'plantingMaterial'], ['gh', 'startDays']],", "'crops[]': [['yield', 'yBasis'], ['gh', 'startDays']],"),
 ("a farm spare stored as text is read as unset in the sowing", SW, "buffer = ownSpare != null && ownSpare <= 100 ? ownSpare : nonnegative(settings.buffer) ?? 10,", "buffer = ownSpare != null && ownSpare <= 100 ? ownSpare : (typeof settings.buffer === 'number' ? nonnegative(settings.buffer) : null) ?? 10,"),
 ("the compact plan drops a variety's seeds a cell", PI, "    'spc'];", "    ];"),
]
if mode == "list": print(json.dumps({"node": len(NODE)})); sys.exit(0)
faults = NODE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / ("mutant-n1-" + mode); caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "n1_test.cjs"), str(copy), str(plan), str(OLD), str(OLD.parent.parent / "pre-nursery" / "js")]
    try: out = subprocess.run(cmd, capture_output=True, text=True, timeout=300).stdout
    except subprocess.TimeoutExpired: out = "timed out"
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [str(x.get("name") if isinstance(x, dict) else x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None:
        if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        elif names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
        already = set(names) if ran else None
        continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
