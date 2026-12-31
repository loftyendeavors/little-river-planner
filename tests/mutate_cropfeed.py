"""Deliberate faults of what a crop is fed and what it is due: each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_cropfeed.py <app> <work> <tests> <plan.json> list | node [words…]

node: the nitrogen due by a day (croptargets_test.cjs), and how a crop stands against it (cropfeed_test.cjs).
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
        ("the first feeding is due whole on the day of planting", "croptargets.js", "return early * part(age, next) + (start", "return early + (start", "peppers planted June 1"),
        ("the second share starts at planting", "croptargets.js", "part(Math.max(0, age - next), life - next)", "part(age, life)", "peppers planted June 1"),
        ("the first share is left out", "croptargets.js", "early = start * (rule.early || 0)", "early = 0", "peppers planted June 1"),
        ("the weekly rate runs from planting", "croptargets.js", "rule.week / 7 * Math.max(0, age - next)", "rule.week / 7 * age", "a tomato under cover: 70"),
        ("the weekly rate is taken as a daily one", "croptargets.js", "rule.week / 7 *", "rule.week *", "a tomato under cover: 70"),
        ("the weekly rate runs past the target", "croptargets.js", "return Math.min(n, early * part", "return Math.max(0, early * part", "a tomato under cover: 70"),
        ("a raise is due from planting on", "croptargets.js", "(n - start) * part(days(r.first), picking)", "(n - start) * part(age, life)", "what is raised by hand"),
        ("a raise is never due", "croptargets.js", " + (n - start) * part(days(r.first), picking)", "", "what is raised by hand"),
        ("basil's second share waits for a week, not a cutting", "croptargets.js", "rule.until === 'pick' ? E.dayDiff(r.first, r.field) :", "", "a source with only a stage"),
        ("a short crop keeps the weeks of a long one", "croptargets.js", "if (next >= life) return start * part(age, life);", "", "a crop that is out before"),
        ("last year's target is held against this year", "croptargets.js", "if (!rule || (eng.isStandingCrop(p, r) && +day.slice(0, 4) > r.field.getFullYear())) return null;", "if (!rule) return null;", "raspberries have 40 lb due"),
        ("half fed is urgent only at a third", "cropfeed.js", "const HALF = 0.5", "const HALF = 0.33", "a crop is short under half"),
        ("nine tenths is still low", "cropfeed.js", "MOST = 0.8", "MOST = 0.9", "a crop is short under half"),
        ("a pound short calls somebody", "cropfeed.js", "SLACK = 10", "SLACK = 1", "fewer than 10 lb an acre behind"),
        ("a crop nearly out is still urgent", "cropfeed.js", "have < due * HALF && left > LATE", "have < due * HALF", "fewer than 10 lb an acre behind"),
        ("a crop with no target is fed", "cropfeed.js", "if (!x.goal || T.due(eng, planting, x.goal, today, r) === null) return none('target');", "if (!x.goal) return { look: 'fed' };", "what is not known never passes"),
        ("a bed with nothing written down is starved", "cropfeed.js", "if (!x.feedings) return none('record');", "", "what is not known never passes"),
        ("a feeding of no known amount is passed over", "cropfeed.js", "if (x.unknown && (look !== 'fed' || !have)) return none('amount');", "", "what is not known never passes"),
        ("a crop is judged by the day", "cropfeed.js", "T.due(eng, planting, x.goal, lastSunday(today), r), look", "T.due(eng, planting, x.goal, today, r), look", "a crop is judged by whole weeks"),
        ("a week runs from Sunday to Saturday", "cropfeed.js", "-((E.s2d(day).getDay() + 6) % 7) - 1", "-(E.s2d(day).getDay() % 7) - 1", "a crop is judged by whole weeks"),
        ("a bed fills with what is due, not with the season", "cropfeed.js", "Math.min(1, have / x.goal.n)", "Math.min(1, have / due)", "a crop is short under half"),
        ("a week shows the whole season's pounds", "cropfeed.js", "fed: had === null || was === null ? null : had - was", "fed: had", "week by week"),
        ("a week to come counts as fed nothing", "cropfeed.js", "had = i > 0 ? null : at(", "had = i > 5 ? null : at(", "week by week"),
        ("a crop fed an unknown amount and nothing else reads as fed nothing", "cropfeed.js", "(look !== 'fed' || !have)", "look !== 'fed'", "what is not known never passes"),
        ("the missing amount goes unsaid", "cropfeed.js", "atLeast: x.unknown > 0", "atLeast: false", "what is not known never passes"),
        ("a shared bed goes by the lower share alone", "cropfeed.js", "RANK[a.look] - RANK[b.look] || ", "", "of two crops in a bed"),
        ("the week over New Year has nothing due", "cropfeed.js", "by(day) ?? by(`${today.slice(0, 4)}-12-31`) ?? 0", "by(day) ?? 0", "the week that runs into the new year"),
        ("every crop is held to December 31", "cropfeed.js", "by(day) ?? by(`${today.slice(0, 4)}-12-31`) ?? 0", "by(day.slice(0, 4) > today.slice(0, 4) ? `${today.slice(0, 4)}-12-31` : day) ?? 0", "the week that runs into the new year"),
        ("a standing crop has weeks in a year it has no target for", "cropfeed.js", " || by(from) === null", "", "the week that runs into the new year"),
        ("weeks before planting are shown", "cropfeed.js", "if (to < E.d2s(r.field) || (i > 0 && (E.s2d(from) > r.last || by(from) === null))) continue;", "", "week by week"),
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
    checks = {}
    for name in ("croptargets", "cropfeed"):
        checks[name + ".js"] = copy / f"tests/{name}_test.cjs"
        shutil.copy2(tests / f"{name}_test.cjs", checks[name + ".js"])

    def run(filename):
        result = subprocess.run(["node", str(checks[filename]), str(copy)], capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    for filename in checks:
        baseline, said = run(filename)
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
            result, said = run(filename)
        finally:
            path.write_text(original)
        found = bool(said) and any((label["name"] if isinstance(label, dict) else label).startswith(line) for label in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
