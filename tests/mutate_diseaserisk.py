"""Deliberate faults of js/diseaserisk.js (#1206 PR 1)."""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

app, work, tests, plan, repo = map(Path, sys.argv[1:6])
mode, *terms = sys.argv[6:]

faults = {"node": [
    ("Septoria added up for the whole season instead of 7-day rolling sum", "diseaserisk.js",
     "weekSeries.push({ date: d, sevenDayPoints: w7, seasonPoints: seasonTotal, daysInField });",
     "weekSeries.push({ date: d, sevenDayPoints: seasonTotal, seasonPoints: seasonTotal, daysInField });",
     "House A 2026 expected example table"),
    ("Septoria line counted before 35 season points", "diseaserisk.js",
     "firstSeasonPoints: setting(35, 'points', 'sourced', ['fast-1978', 'rut-tomcast', 'uconn-eb'],",
     "firstSeasonPoints: setting(15, 'points', 'sourced', ['fast-1978', 'rut-tomcast', 'uconn-eb'],",
     "House A 2026 expected example table"),
    ("Septoria 5-week field gate dropped", "diseaserisk.js",
     "if (!firstCountDate && seasonTotal >= firstBar && daysInField >= minDays) {",
     "if (!firstCountDate && seasonTotal >= firstBar) {",
     "edge cases:"),
    ("No rule yet turned into Low", "diseaserisk.js",
     "threatIds: o.ids, name: o.name, level: 'No rule yet', tone: 'none',",
     "threatIds: o.ids, name: o.name, level: 'Low', tone: 'ok',",
     "House A 2026 expected example table"),
    ("No reading turned into Low", "diseaserisk.js",
     "if (weatherState === 'no-reading') {\n      return { level: 'No reading', tone: 'none' };\n    }",
     "if (weatherState === 'no-reading') {\n      return { level: 'Low', tone: 'ok' };\n    }",
     "edge cases:"),
    ("half-missing quiet night falsely called Low", "diseaserisk.js",
     "maxMissingShare: setting(0.5, 'share', 'starting', ['dw', 'owner'],",
     "maxMissingShare: setting(1.1, 'share', 'starting', ['dw', 'owner'],",
     "edge cases:"),
    ("powdery mildew moved when night step ticked", "diseaserisk.js",
     "stepEffect: stepSim ? stepNoMove('Weekly look', o.stepMsg) : null,",
     "stepEffect: stepSim ? { applied: true, moved: true, beforeLevel: 'Weekly look', afterLevel: 'Low', beforeFigure: null, afterFigure: null, sentence: o.stepMsg } : null,",
     "House A 2026 expected example table"),
    ("cucumber downy mildew fires High when none is reported near", "diseaserisk.js",
     "if (aboutState === 'not-near') {\n      return weatherState === 'suits' ? { level: 'Weather suits it, none near', tone: 'near' } : { level: 'Low, none near', tone: 'ok' };\n    }",
     "if (aboutState === 'not-near') {\n      return weatherState === 'suits' ? { level: 'High', tone: 'bad' } : { level: 'Low, none near', tone: 'ok' };\n    }",
     "House B 2026 May 24"),
    ("leaf mold 2-week High threshold raised past House A Aug 21 average", "diseaserisk.js",
     "highAvgDampHoursPerDay: setting(10, 'hours/day', 'fitted', ['owner'],",
     "highAvgDampHoursPerDay: setting(15, 'hours/day', 'fitted', ['owner'],",
     "House A 2026 expected example table"),
    ("gray mold 55-75 F temperature window narrowed to 55-62 F", "diseaserisk.js",
     "tempRangeF: setting([55, 75], '°F', 'sourced', ['um-bot', 'psu-bot', 'uconn-bot'],",
     "tempRangeF: setting([55, 62], '°F', 'sourced', ['um-bot', 'psu-bot', 'uconn-bot'],",
     "House A 2026 expected example table"),
    ("finished-day device cache ignored so loadHistory re-fetches cached days", "diseaserisk.js",
     "if (cache && finished) {\n        const hit = cache.get(houseId, d);",
     "if (false && cache && finished) {\n        const hit = cache.get(houseId, d);",
     "finished-day device cache"),
]}

if mode == "list":
    print(json.dumps({k: len(v) for k, v in faults.items()}))
    sys.exit()

selected = [f for f in faults[mode] if not terms or any(t.lower() in f[0].lower() for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)
    (copy / "tests").mkdir()
    check = copy / "tests" / "diseaserisk_test.cjs"
    shutil.copy2(tests / check.name, check)

    def run():
        r = subprocess.run(["node", str(check), str(copy), str(plan), str(repo)], capture_output=True, text=True, timeout=600)
        last = (r.stdout.strip().splitlines() or [""])[-1]
        try: return r, json.loads(last[last.index("{"):])
        except Exception: return r, None

    base, said = run()
    if base.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (base.stderr or base.stdout)[-400:])

    for name, fn, before, after, line in selected:
        p = copy / "js" / fn
        orig = p.read_text()
        if orig.count(before) != 1:
            broken.append(name); print("BROKEN", name, flush=True); continue
        p.write_text(orig.replace(before, after))
        try: r, out = run()
        finally: p.write_text(orig)
        found = bool(out and any(f["name"].startswith(line) for f in out.get("failed", [])))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found: print((r.stderr or r.stdout)[-500:], flush=True)

print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
