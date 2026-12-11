"""Deliberate faults of farm-day soil summary bucketing (#307): each mutates js/equipment.js or tools/equipment-reader.mjs and requires soil_farm_day_test.cjs to fail on the named assertion."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests, plan, repo = map(Path, sys.argv[1:6])
mode, *terms = sys.argv[6:]

FAULTS = {
    "node": [
        ("eq", "fixed offset timezone string accepted",
         "    if (!tz || !IANA_TZ_RE.test(tz) || FIXED_TZ_RE.test(tz)) {",
         "    if (!tz) {",
         "fixed offsets, UTC and naive timestamps are rejected"),
        ("eq", "UTC string accepted as farm timezone",
         "  const FIXED_TZ_RE = /^(?:Etc\\/|UTC|GMT)/i;",
         "  const FIXED_TZ_RE = /^$/;",
         "fixed offsets, UTC and naive timestamps are rejected"),
        ("eq", "naive timestamp without Z or offset accepted by farmDayOf",
         "    else if (typeof instant === 'string' && TZ_DAY_SUFFIX_RE.test(instant.trim())) ms = Date.parse(instant.trim());",
         "    else if (typeof instant === 'string') ms = Date.parse(instant.trim());",
         "fixed offsets, UTC and naive timestamps are rejected"),
        ("eq", "farmDayOf falls back to UTC slice instead of IANA timezone",
         "    return year + '-' + month + '-' + day;",
         "    return new Date(ms).toISOString().slice(0, 10);",
         "00:30Z on Jan 2 buckets to 2026-01-01 across host TZ processes"),
        ("eq", "farmTimeZone ignores settings.timeZone and always returns default",
         "      const raw = planOrTz.settings?.timeZone ?? planOrTz.timeZone;",
         "      const raw = null;",
         "00:30Z on Jan 2 buckets to 2026-01-01 across host TZ processes"),
        ("eq", "readFile re-buckets legacy UTC archive without timeZone into New York",
         "    const legacy = payload.timeZone === undefined || payload.timeZone === null;\n    const tz = legacy ? 'UTC' : validateFarmTimeZone(payload.timeZone);",
         "    const legacy = false;\n    const tz = payload.timeZone ? validateFarmTimeZone(payload.timeZone) : DEFAULT_TIME_ZONE;",
         "00:30Z on Jan 2 buckets to 2026-01-01 across host TZ processes"),
        ("eq", "readFile truncates partial day instead of throwing on date mismatch",
         "      if (allDays.length > 1 || allDays[0] !== date) {\n        throw Error('Archive timestamps (' + allDays.join(', ') + ') do not match ' + date + ' in ' + tz + '. Do not re-bucket partial day archives.');\n      }",
         "      if (false) {}",
         "00:30Z on Jan 2 buckets to 2026-01-01 across host TZ processes"),
        ("eq", "summarizeFarmDays deduplicates fall-back readings by minute instead of epoch ms",
         "      const obsKey = r.kind + '|' + ms;",
         "      const obsKey = r.kind + '|' + (ms % 3600000);",
         "DST fall-back keeps both 1:30 a.m. readings and updates latest chronologically"),
        ("eq", "readFile deduplicates fall-back readings by minute instead of epoch ms",
         "        const key = r.kind + ' ' + ms;",
         "        const key = r.kind + ' ' + (ms % 3600000);",
         "DST fall-back keeps both 1:30 a.m. readings and updates latest chronologically"),
        ("eq", "summarizeFarmDays ignores chronologically later reading when it appears second",
         "        if (ms > existing[3] * 1000) {\n          existing[2] = r.value;\n          existing[3] = ms / 1000;\n        }",
         "        if (false) {\n          existing[2] = r.value;\n          existing[3] = ms / 1000;\n        }",
         "DST fall-back keeps both 1:30 a.m. readings and updates latest chronologically"),
        ("eq", "readFile skips value conflict check on identical timestamp",
         "          if (seen.get(key) !== r.value) throw Error('Two different values share one sensor timestamp. Check the source archive.');",
         "          if (false) throw Error('Two different values share one sensor timestamp.');",
         "DST fall-back keeps both 1:30 a.m. readings and updates latest chronologically"),
        ("eq", "readFile leaves readings unsorted so latest is insertion order",
         "      p.readings.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));",
         "      // unsorted",
         "DST fall-back keeps both 1:30 a.m. readings and updates latest chronologically"),
        ("eq", "dayRecord flags legacy UTC row as conflict against rebuilt farm-day row",
         "      (legacy ? isLegacyUtcDay(r) : (!isLegacyUtcDay(r) && r.timeZone === tz))",
         "      true",
         "legacy UTC records stay separate and distinctly labeled without inflating counts"),
        ("eq", "dayLabel omits legacy UTC marker on legacy rows",
         "    if (isLegacyUtcDay(row)) return row.date + ' UTC (legacy)';",
         "    if (isLegacyUtcDay(row)) return row.date;",
         "legacy UTC records stay separate and distinctly labeled without inflating counts"),
        ("eq", "separateLegacyDays merges legacy UTC entries into rebuilt farmDays",
         "      if (isLegacyUtcDay(row)) {\n        legacyDays.push(row);\n        continue;\n      }",
         "      if (false) {\n        legacyDays.push(row);\n        continue;\n      }",
         "legacy UTC records stay separate and distinctly labeled without inflating counts"),
        ("eq", "summarizeFarmDays uses collectedAt instead of observedAt for #305 collector rows",
         "      const ts = r?.observedAt ?? r?.at;",
         "      const ts = r?.collectedAt || r?.observedAt || r?.at;",
         "#305 collector rows aggregate by farm clock using observedAt"),
        ("reader", "archiveSoil uses UTC ISO date instead of farmDayOf",
         "      const day = farmDayOf(seconds * 1000, tz);",
         "      const day = new Date(seconds * 1000).toISOString().slice(0, 10);",
         "equipment-reader archiveSoil buckets by farm day, writes beside legacy archives, and isolates per-day errors"),
        ("reader", "appendDay aborts instead of writing beside legacy archive file",
         "  if ((archive.timeZone || 'UTC') !== timeZone) {\n    return false;\n  }",
         "  if ((archive.timeZone || 'UTC') !== timeZone) {\n    throw Error('mismatch');\n  }",
         "equipment-reader archiveSoil buckets by farm day, writes beside legacy archives, and isolates per-day errors"),
        ("reader", "archiveSoil skips remaining days when an earlier day write fails",
         "  for (const [day, data] of days) {\n    try {\n      await appendDay(folder, gateway, day, data, tz);\n    } catch (error) {\n      errors.push(error);\n    }\n  }",
         "  for (const [day, data] of days) {\n    await appendDay(folder, gateway, day, data, tz);\n  }",
         "equipment-reader archiveSoil buckets by farm day, writes beside legacy archives, and isolates per-day errors"),
    ]
}

if mode == "list":
    print(json.dumps({k: len(v) for k, v in FAULTS.items()}))
    sys.exit(0)

selected = [f for f in FAULTS[mode] if not terms or any(t.lower() in f[1].lower() for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)

with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)
    (copy / "tests").mkdir(exist_ok=True)
    (copy / "tools").mkdir(exist_ok=True)
    test_file = copy / "tests/soil_farm_day_test.cjs"
    shutil.copy2(tests / "soil_farm_day_test.cjs", test_file)
    shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
    shutil.copy2(repo / "tools/equipment-reader.mjs", copy / "tools/equipment-reader.mjs")
    command = ["node", str(test_file), str(copy), str(plan)]

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=60)
        lines = result.stdout.strip().splitlines()
        last = lines[-1] if lines else ""
        try:
            return result, json.loads(last[last.index("{"):])
        except Exception:
            return result, None

    baseline, said = run()
    if baseline.returncode or not said or not said.get("finished") or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged farmday check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    targets = {
        "eq": copy / "js/equipment.js",
        "reader": copy / "tools/equipment-reader.mjs",
    }
    for which, name, before, after, line in selected:
        target = targets[which]
        original = target.read_text(encoding="utf-8")
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, "count=", original.count(before), flush=True)
            continue
        target.write_text(original.replace(before, after), encoding="utf-8")
        try:
            result, said = run()
        finally:
            target.write_text(original, encoding="utf-8")
        failed = (said or {}).get("failed") or []
        found = bool(said) and said.get("finished") is True and any(line in f for f in failed)
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)

print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
if missed or broken:
    sys.exit(1)
