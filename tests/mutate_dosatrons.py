"""Deliberate faults of the Dosatron record (#416): each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_dosatrons.py <app> <work> <tests> <plan.json> list | node [words…]

node: the record, what it feeds, its refills and empty marks, its shape, guard and join (dosatrons_test.cjs).
A fault names the first words of the line that has to fail.
"""

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests, plan = map(Path, sys.argv[1:5])
mode, *terms = sys.argv[5:]
faults = {
    "node": [
        ("a pair mixes at two ratios", "dosatrons.js", "gallons: t.gallons, ratio: d.ratio, beds: [] };", "gallons: t.gallons, ratio: slot === 'a' ? d.ratio : 200, beds: [] };",
         "a pair holds one ratio"),
        ("half a pair's strength is given as the whole", "dosatrons.js", "parts.some(p => p?.[key] == null) ? null : parts.reduce((total, p) => total + p[key], 0)", "parts.every(p => p?.[key] == null) ? null : parts.reduce((total, p) => total + (p?.[key] ?? 0), 0)",
         "a tank with no recipe leaves the strength unknown"),
        ("nobody's word reads as plain water", "dosatrons.js", "if (said === '') return", "if (!said) return", "nobody has said is not plain water"),
        ("the garden's entry stands over the bed's", "dosatrons.js", "[place('bed', bed?.id), place('garden', bed?.gardenId)]", "[place('garden', bed?.gardenId), place('bed', bed?.id)]",
         "a garden on a Dosatron feeds its beds"),
        ("a Dosatron taken away leaves its places pointing at it", "dosatrons.js", ".filter(([, d]) => d !== id)", "", "a Dosatron taken away"),
        ("topping up is weighed as a whole tank", "dosatrons.js", "t.gallons - kept)", "t.gallons)", "a full mix is 5 lb"),
        ("a pair's refill is one tank's", "dosatrons.js", "tanksOf(one(book, id)).map(t => t.slot);", "['a'];", "one press refills a pair"),
        ("both tanks of a pair share one id", "dosatrons.js", "(slot === 'a' ? id : `${id}:${slot}`)", "id", "one press refills a pair"),
        ("each phone's empty mark is a job of its own", "dosatrons.js", "JSON.stringify(['empty', W.cycle(book, t.id)])", "JSON.stringify(['empty', opts.id])", "two phones marking"),
        ("a pair with one tank empty says nothing", "dosatrons.js", "return states.length === 2 && states.includes('empty')", "return states.length === 2 && false", "one tank of a pair empty"),
        ("what is left is made up as none", "dosatrons.js", "remainder: opts.left?.[slot] ?? null", "remainder: opts.left?.[slot] ?? 0", "a refill with nobody"),
        ("a Dosatron is joined half from each side", "merge.js", "    'lrfNext.waterFeed.dosatrons.*',", "", "a ratio changed here and a tank there"),
        ("a place fed by a Dosatron that is gone is not noted", "planshape.js", "} else if (id !== '' && !isObj(dosatrons[id])) {", "} else if (false) {", "a ratio that is no number"),
        ("a tank's name that is an object is let through", "planshape.js", "        if (slot) {\n", "        if (false) {\n", "a tank’s name that is an object"),
    ],
}
if mode == "list":
    print(json.dumps({k: len(v) for k, v in faults.items()}))
    sys.exit()

selected = [f for f in faults[mode] if not terms or any(t.lower() in f[0] for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)
    (copy / "tests").mkdir()
    check = copy / "tests/dosatrons_test.cjs"
    shutil.copy2(tests / check.name, check)
    shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
    command = ["node", str(check), str(copy), str(plan)]

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    for name, filename, before, after, line in selected:
        path = copy / "js" / filename
        original = path.read_text()
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            result, said = run()
        finally:
            path.write_text(original)
        found = bool(said) and any(label.startswith(line) for label in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
