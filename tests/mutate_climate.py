"""Deliberate faults of climate log reading and DST day accounting (#642): each mutates js/climate.js and requires climate_test.mjs to fail on the named test."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests = map(Path, sys.argv[1:4])
mode, *terms = sys.argv[4:]

FAULTS = {
    "node": [
        ("second repeated hour collapses onto first pass instant",
         "const utc = ambig && inSecondPass ? cands[1] : cands[0];",
         "const utc = cands[0];",
         "the day the clocks go back counts both repeated hours in full"),
        ("identical lines in second repeated hour are dropped by line-only dedup",
         "key = `${utc}|${line}`;",
         "key = line;",
         "the day the clocks go back counts both repeated hours in full"),
        ("un-zoned log silently defaults to America/New_York and misreads non-US logs",
         "const explicitTz = validateZone(options.timeZone) || validateZone(options.plan && options.plan.settings && options.plan.settings.timeZone);",
         "const explicitTz = validateZone(options.timeZone) || 'America/New_York';",
         "a log without timeZone stays on wall time so non-US farms are not misread"),
        ("readLog ignores plan.settings.timeZone when options.timeZone is omitted",
         "const explicitTz = validateZone(options.timeZone) || validateZone(options.plan && options.plan.settings && options.plan.settings.timeZone);",
         "const explicitTz = validateZone(options.timeZone);",
         "the day the clocks go back counts both repeated hours in full"),
        ("readLog drops timeZone tag so days buckets UTC instants as UTC dates",
         "      if (explicitTz) {\n        row.timeZone = explicitTz;\n      }",
         "      if (explicitTz) {\n        row.timeZone = null;\n      }",
         "the day the clocks go back counts both repeated hours in full"),
        ("reverse-chronological fall-back log is not reversed before pass detection",
         "const ordered = descSteps > ascSteps ? parsed.slice().reverse() : parsed;",
         "const ordered = parsed;",
         "the day the clocks go back counts both repeated hours in full"),
        ("days caps 15-minute readings at 10 minutes when maxGapMinutes is omitted",
         "const gap = explicitGap ?? (baseStep !== null && baseStep > 10 ? Math.min(60, Math.round(baseStep * 2)) : 10);",
         "const gap = explicitGap ?? 10;",
         "the day the clocks go forward counts 92 readings and 23 hours"),
        ("days coerces blank humid limit to 0",
         "const rawHumid = num(options.humid);\n    const humid = rawHumid !== null && rawHumid >= 0 ? rawHumid : 85;",
         "const humid = options.humid ?? 85;",
         "the day the clocks go forward counts 92 readings and 23 hours"),
        ("days coerces blank wet limit to 0",
         "const rawWet = num(options.wet);\n    const wet = rawWet !== null && rawWet >= 0 ? rawWet : 90;",
         "const wet = options.wet ?? 90;",
         "the day the clocks go forward counts 92 readings and 23 hours"),
        ("advise coerces blank wetLimit to 0",
         "const rawWetLimit = num(input.wetLimit);\n      const wetLimit = rawWetLimit !== null && rawWetLimit > 0 ? rawWetLimit : 2;",
         "const wetLimit = input.wetLimit ?? 2;",
         "the day the clocks go forward counts 92 readings and 23 hours"),
        ("the forecast's slope is fitted on the weeks it is scored on",
         "const slope = changeSlope(pairs.filter(p => p.week < w), all);",
         "const slope = changeSlope(pairs, all);",
         "a slope learned from a later week never reaches an earlier score"),
        ("a forecast that loses to yesterday still counts",
         "e.model.length >= 7 && mae < persistence };",
         "e.model.length >= 7 };",
         "the forward gate beats yesterday on equal dates, withholds ties and ignores later weeks and neighbours"),
        ("a forecast starts from the last day of last week, not the newest day",
         "last: days.at(-1) || null",
         "last: pairs.at(-1) || null",
         "a coming day starts from the last whole day, and each day ahead is scored and refused by itself"),
        ("a day too far ahead takes the score of another day",
         "return model.ahead[Date.parse(day.date) / 86400000 - model.last.day - 1] || null;",
         "return model.ahead[Date.parse(day.date) / 86400000 - model.last.day - 1] || model.ahead[0];",
         "a coming day starts from the last whole day, and each day ahead is scored and refused by itself"),
    ]
}

if mode == "list":
    print(json.dumps({k: len(v) for k, v in FAULTS.items()}))
    sys.exit(0)

selected = [f for f in FAULTS[mode] if not terms or any(t.lower() in f[0].lower() for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)

with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)
    (copy / "tests").mkdir(exist_ok=True)
    test_file = copy / "tests/climate_test.mjs"
    shutil.copy2(tests / "climate_test.mjs", test_file)
    command = ["node", "--test", "--test-reporter=tap", str(test_file)]

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=60)
        failed_lines = [ln for ln in result.stdout.splitlines() if ln.startswith("not ok ")]
        has_summary = any(ln.startswith("# tests ") for ln in result.stdout.splitlines())
        return result, failed_lines, has_summary

    baseline, base_failed, base_summary = run()
    if baseline.returncode or not base_summary or base_failed:
        raise SystemExit("The unchanged climate check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    target = copy / "js/climate.js"
    for name, before, after, line in selected:
        original = target.read_text(encoding="utf-8")
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, "count=", original.count(before), flush=True)
            continue
        target.write_text(original.replace(before, after), encoding="utf-8")
        try:
            result, failed_lines, has_summary = run()
        finally:
            target.write_text(original, encoding="utf-8")
        found = has_summary and any(line in ln for ln in failed_lines)
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)

print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
if missed or broken:
    sys.exit(1)
