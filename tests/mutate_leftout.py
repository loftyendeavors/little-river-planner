"""Deliberate faults of a part of the farm left out (#1382, js/features.js and js/forecast.js): a dollar on two switches, a day counted on
the wrong side, what is picked before the day lost or what comes after it kept, a day not kept in the plan, a switch offered too soon.
usage: python3 -I mutate_leftout.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words...]
"""
import json, os, shutil, subprocess, sys
from pathlib import Path

app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
FE, FC = "js/features.js", "js/forecast.js"

NODE = [
    ("tower rows in a greenhouse garden go with the houses", FE, "    if (eng.isTower(bed)) return 'towers';\n", ""),
    ("crates in a house go with the house", FE, "    if (eng.isCt(bed)) return 'crates';\n", ""),
    ("an unheated tunnel is open ground", FE, "env === 'heated' || env === 'tunnel' ?", "env === 'heated' ?"),
    ("the day a part was left out is not kept", FE, ", ...(!yes && day ? { [key + 'Off']: day } : {})", ""),
    ("leaving out one part switches the others on", FE, "features: { ...features, [key]: !!yes", "features: { [key]: !!yes"),
    ("switched on again, a part keeps its old day", FE, "{ [key + 'Off']: _, ...features }", "{ ...features }"),
    ("a part off with no day is still counted", FC, "day ? at(E.s2d(day)) : -Infinity", "day ? at(E.s2d(day)) : Infinity"),
    ("a part left out goes on being counted", FC, "const day = Features.offFrom(plan, side);", "const day = null;"),
    ("what is picked on the day itself stays", FC, "counts = i => i >= since && i < stop", "counts = i => i > since && i <= stop"),
    ("the days that are left give the whole harvest", FC, ": picked.map(i => [i, rate])", ": picked.map(i => [i, y.units / picked.length])"),
    ("a crop picked once is cut by its harvest days", FC, "if (once ? !counts(picked[0]) : !picked.some(counts)) continue;", "if (!picked.some(counts)) continue;"),
    ("the last picking named is one that was left out", FC, "          to = E.addDays(start, picked[picked.length - 1]);\n", ""),
    ("a planting says it is picked past the day it was left out", FC, "...(y.first || trimmed ? { from, to }", "...(y.first ? { from, to }"),
    ("a crop left out is listed as having no yield", FC, "      if (!parts.some(y => at(y.first || r.first) < stop && at(y.last || r.last) >= since)) continue;\n", ""),
    ("a part takes the whole farm's crops", FC, "      if (only && only.part && only.part !== side) continue;\n", ""),
    ("what a part takes is kept as the plan's own forecast", FC, "options.only ? [options.only.part, options.only.from] : null]", "null]"),
    ("crops for the farm's own table go too", FC, "use: options.use || 'commercial' }, m = kept(eng, { ...asked, only", "use: options.use || 'all' }, m = kept(eng, { ...asked, only"),
    ("Pests is offered on a farm with no page to put it on", FE, " && !(plan && f.needs && !f.needs.some(key => on(plan, key, friend)))", ""),
    ("a new plan starts with its greenhouses off", FE, "const KEYS = ['water', 'climate', 'towers', 'crates'];", "const KEYS = ['water', 'climate', 'towers', 'crates', 'greenhouses'];"),
]

if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)

faults = [f for f in NODE if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")) : int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-leftout"
caught, missed, broken = [], [], []


def failing():
    """The lines that fail, or None where the check gives no result."""
    cmd = ["node", str(tests / "leftout_test.cjs"), str(copy), str(plan)]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=300).stdout
    try:
        return [str(x) for x in json.loads(out[out.rfind('{"passed"') :])["failed"]]
    except ValueError:
        return None


if copy.exists():
    shutil.rmtree(copy)
shutil.copytree(app / "js", copy / "js")
if failing() != []:
    print("with no fault in it the check already fails: nothing can be shown to be caught")
    sys.exit(1)

for name, rel, was, new in faults:
    f = copy / rel
    whole = f.read_text(encoding="utf-8")
    if whole.count(was) != 1:
        broken.append(name)
        print(f"BROKEN {name} :: the text to change is there {whole.count(was)} times", flush=True)
        continue
    f.write_text(whole.replace(was, new), encoding="utf-8")
    try:
        names = [n for n in failing() or [] if not n.startswith("(")]
    finally:
        f.write_text(whole, encoding="utf-8")
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + "; ".join(names[:2])[:200], flush=True)

print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
