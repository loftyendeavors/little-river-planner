"""Deliberate faults for the common crops' growing figures (#1383, js/commoncrops.js). Each is put into a copy of the
app's scripts, and a line of commoncrops_test.cjs that passed with no fault in it must fail.
usage: python3 -I mutate_commoncrops.py <app> <scratch> <tests-dir> [node | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "node"
words = [w.lower() for w in sys.argv[5:]]
CC = "js/commoncrops.js"
NODE = [
 ("a missing figure is filled in", CC, "if (!c) return null;", "if (!c) return null; if (!c.days) c.days = [[60, 60, 'bed', 'ts']];"),
 ("a gap is not named", CC, "wanted.filter(f => !Object.hasOwn(record, f))", "wanted.filter(f => f !== 'dtm' && !Object.hasOwn(record, f))"),
 ("days with no start said are used for a transplant", CC, "transplant && (from === 'unsaid' || (from === 'sown' && off == null))", "transplant && from === 'sown' && off == null"),
 ("days from sowing are used with nothing taken off", CC, "(from === 'sown' && off == null)", "false"),
 ("nothing is taken off a count from sowing", CC, "days: [low - (off || 0), high - (off || 0)]", "days: [low, high]"),
 ("a transplant's days in the bed have the weeks in trays taken off too", CC, "from === 'sown' && transplant ?", "transplant ?"),
 ("every page of a publisher counts", CC, "const by = sourceOf(keys[i]).by, had", "const by = keys[i] + i, had"),
 ("every crop is of the cool season", CC, "fieldSeason: tender ? 'warm' : c.perennial ? 'none' : 'cool'", "fieldSeason: 'cool'"),
 ("a standing crop is planned as one season's", CC, "if (c.perennial) record.perennial = true;", ""),
 ("the sources are averaged", CC, "v: middle(ranges.map(r => (r[0] + r[1]) / 2))", "v: ranges.reduce((t, r) => t + (r[0] + r[1]) / 2, 0) / ranges.length"),
 ("the first source is taken alone", CC, "const low = Math.max(...ranges.map(r => r[0])), high = Math.min(...ranges.map(r => r[1]));", "const low = ranges[0][0], high = ranges[0][1];"),
 ("a source set aside loses its reason", CC, "used: false, why, source", "used: false, source"),
 ("a source set aside is used", CC, "low, high, used: false, why, source: sourceOf(key)", "low, high, used: true, days: [low, high], source: sourceOf(key)"),
 ("a yield by the foot is taken for one plant's", CC, "v / PER[per] * inRow / 12", "v / PER[per]"),
 ("a yield is by the foot of bed", CC, "yBasis: 'plant'", "yBasis: 'ft'"),
 ("a head is counted from its row", CC, "if (one) figures.yield =", "if (one && !figures.yield) figures.yield ="),
 ("weeks of picking are taken for days", CC, "Math.round(got.v * 7)", "Math.round(got.v)"),
 ("a tray between two sizes is made up", CC, "sizes[Math.floor((sizes.length - 1) / 2)]", "sizes.reduce((a, b) => a + b, 0) / sizes.length + 1"),
 ("a tender crop is hardy", CC, "const tender = c.frost[0] === 'tender';", "const tender = false;"),
 ("a bulb is raised in a tray", CC, "if (c.material) record.plantingMaterial = c.material;", ""),
 ("a record is shared", CC, "const copy = v => JSON.parse(JSON.stringify(v));", "const copy = v => v;"),
 ("a source without a page", CC, "url: s.url + (page.length ? page.join('/') + (s.end || '') : '')", "url: ''"),
 ("two crops of one name", CC, "name: 'Endive'", "name: 'Escarole'"),
 ("a photo the store has not got", CC, "photo: 'okra'", "photo: 'okra_pods'"),
 ("a range that runs backwards", CC, "inRow: [[8, 24, 'neg/okra']", "inRow: [[24, 8, 'neg/okra']"),
 ("sources a week apart are not listed", CC, "x.days >= 7", "x.days >= 60"),
 ("a price is made up", CC, "record.baseUnit = c.crop", "record.price = 1; record.baseUnit = c.crop"),
]
if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)
faults = NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-commoncrops"
caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    # commoncrops_test.cjs reads only the app's scripts
    shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "commoncrops_test.cjs"), str(copy), str(tests)]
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
    names = [n for n in names if n != "the test did not reach its end"]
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
