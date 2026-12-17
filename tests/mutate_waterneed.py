"""Deliberate faults of weekly outdoor bed water need (#629, js/waterneed.js):
each is put into a copy of the app, and the line named for it in waterneed_test.cjs has to fail.

  python3 -I mutate_waterneed.py <app> <work> <tests> <plan.json> list | node [words…]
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
        ("on-track band widened from 15% to 25%", "waterneed.js",
         "const ON_TRACK_BAND = 0.15;",
         "const ON_TRACK_BAND = 0.25;",
         "verdict band:"),
        ("judgeWater drops short lower bound", "waterneed.js",
         "    if (gotIn < lo - EPS) {\n      return 'short';\n    }",
         "    if (false) {\n      return 'short';\n    }",
         "verdict band:"),
        ("judgeWater drops over upper bound", "waterneed.js",
         "    if (gotIn > hi + EPS) {\n      return 'over';\n    }",
         "    if (false) {\n      return 'over';\n    }",
         "verdict band:"),
        ("gallonsFor multiplies instead of dividing by inchesOver", "waterneed.js",
         "return inPerGal > 0 ? inches / inPerGal : null;",
         "return inPerGal > 0 ? inches * inPerGal : null;",
         "expected example (#629):"),
        ("bed area ignores waterfeed.bedBasis path width", "waterneed.js",
         "const areaSqFt = basis.areaOf(bed.id);",
         "const areaSqFt = bed.l * bed.w;",
         "ground basis follows waterfeed.bedBasis:"),
        ("rainShare omitted when rain fell silently defaults to all counted", "waterneed.js",
         "    if (rainShare === null) {\n      return {\n        totalIn: round(totalIn, 2),\n        totalGal: totalGalRaw === null ? null : round(totalGalRaw, 1),\n        share: null,\n        countedIn: null,\n        countedGal: null,\n        countedInRaw: null,\n        countedGalRaw: null,\n        known: false,\n        status: NOT_KNOWN,\n        reason: 'rain share not set'\n      };\n    }",
         "    if (false) {\n      return null;\n    }\n    rainShare = rainShare === null ? 1 : rainShare;",
         "rain is shown on its own line;"),
        ("plastic mulch rainShare=0 still counts full rainfall", "waterneed.js",
         "const countedInRaw = totalIn * rainShare;",
         "const countedInRaw = totalIn;",
         "rain is shown on its own line;"),
        ("missing daily rain silently treated as zero", "waterneed.js",
         "      } else if (daily.every(v => v !== null)) {\n        totalIn = daily.reduce((sum, v) => sum + v, 0);",
         "      } else if (true) {\n        totalIn = daily.reduce((sum, v) => sum + (v || 0), 0);",
         "rain is shown on its own line;"),
        ("counted rain omitted from total water received", "waterneed.js",
         "const gotInRaw = gotKnown ? irr.inchesRaw + rain.countedInRaw : null;",
         "const gotInRaw = gotKnown ? irr.inchesRaw : null;",
         "expected example (#629):"),
        ("typed weekly target ignored in favour of FAO-56", "waterneed.js",
         "    if (targetIn !== null) {\n      needInRaw = targetIn;",
         "    if (false) {\n      needInRaw = targetIn;",
         "typed weekly target wins"),
        ("typed weekly target mislabelled as fao-56 source", "waterneed.js",
         "      needInRaw = targetIn;\n      needSource = 'typed';",
         "      needInRaw = targetIn;\n      needSource = 'fao-56';",
         "typed weekly target wins"),
        ("covered bed runs FAO-56 instead of returning not worked out under cover yet", "waterneed.js",
         "    } else if (covered) {\n      status = 'covered';",
         "    } else if (false) {\n      status = 'covered';",
         "open ground only:"),
        ("covered bed detection always returns false", "waterneed.js",
         "  function isCoveredBed(eng, bed, garden) {\n    if (bed && COVERED_ENVS.includes(eng.envOf(bed))) {\n      return true;\n    }\n    if (garden && COVERED_GARDENS.includes(garden.type)) {\n      return true;\n    }\n    return false;\n  }",
         "  function isCoveredBed() {\n    return false;\n  }",
         "open ground only:"),
        ("more than two missing weather days still produces a verdict", "waterneed.js",
         "const MAX_MISSING_WEATHER_DAYS = 2;",
         "const MAX_MISSING_WEATHER_DAYS = 3;",
         "missing weather days are counted;"),
        ("one or two missing weather days are not scaled by week mean ETo", "waterneed.js",
         "        } else if (!tooManyMissing && finite(weatherWeek.meanEtoIn)) {",
         "        } else if (false) {",
         "missing weather days are counted;"),
        ("Hargreaves fallback omits which weather readings were missing", "waterneed.js",
         "const hargreavesMissing = [...new Set(valid.filter(x => x.method === 'hargreaves').flatMap(x => x.missing))];",
         "const hargreavesMissing = [];",
         "ETo method reports"),
        ("disputed or unknown irrigation returns zero instead of not known", "waterneed.js",
         "    if (unknown > 0) {\n      return {",
         "    if (false) {\n      return {",
         "disputed, unknown,"),
        ("scopeConflict run is not flagged as not known", "waterneed.js",
         "      if (group.scopeConflict) {\n        bedsForLedger = [{ id: bedId, gpm: null }];",
         "      if (false) {\n        bedsForLedger = [{ id: bedId, gpm: null }];",
         "disputed, unknown,"),
        ("multi-bed run without stored flow silently splits equally", "waterneed.js",
         "          bedsForLedger = ids.map(id => ({ id, gpm: null }));",
         "          bedsForLedger = ids.map(id => ({ id, gpm: 1 }));",
         "disputed, unknown,"),
        ("untimed run is ignored instead of marking irrigation not known", "waterneed.js",
         "        if (couldBeThisWeek && (group.workConflict || group.chosen.status !== 'Skipped')) {\n          untimed++;\n        }",
         "        if (false) {\n          untimed++;\n        }",
         "disputed, unknown,"),
        ("untimed run entered before the week is counted in this week", "waterneed.js",
         "const couldBeThisWeek = !(enteredDay && enteredDay < bounds.from);",
         "const couldBeThisWeek = true;",
         "disputed, unknown,"),
        ("run date uses UTC slice instead of farm timezone", "waterneed.js",
         "const runDay = farmDay(timeOf(group));",
         "const runDay = (timeOf(group) || '').slice(0, 10) || null;",
         "weekBounds handles dates"),
        ("kcOnly crops such as lettuce are dropped by kcKeyOf", "waterneed.js",
         "return Object.keys(F.KC).find(k => raw.includes(k)) || null;",
         "return null;",
         "two crops in one bed:"),
        ("two crops in one bed use unweighted mean Kc instead of area-weighted", "waterneed.js",
         "const dayKc = !dayMissingKc && totalW > 0 ? pairs.reduce((s, p) => s + p.v * p.w, 0) / totalW : null;",
         "const dayKc = !dayMissingKc && pairs.length > 0 ? pairs.reduce((s, p) => s + p.v, 0) / pairs.length : null;",
         "two crops in one bed:"),
        ("crop without Kc in a shared bed is silently ignored", "waterneed.js",
         "      } else if (missingAnyKc) {\n        status = 'missing-kc';",
         "      } else if (false) {\n        status = 'missing-kc';",
         "two crops in one bed:"),
        ("mid-week planted bed checks Monday instead of last planted day for valve flow", "waterneed.js",
         "const refDay = cropInfo.lastPlantedDay || bounds.to;",
         "const refDay = bounds.from;",
         "mid-week planting,"),
        ("ambiguous bed on two zones silently picks the first valve", "waterneed.js",
         "    } else if (allZones.length > 1) {\n      ambiguous = true;\n    }",
         "    } else if (allZones.length > 1) {\n      zone = allZones[0];\n    }",
         "valve resolution handles"),
        ("valve minutes multiplies gallons by gpm instead of dividing", "waterneed.js",
         "const diffMinRaw = valve.bedGpmRaw !== null ? diffGalRaw / valve.bedGpmRaw : null;",
         "const diffMinRaw = valve.bedGpmRaw !== null ? diffGalRaw * valve.bedGpmRaw : null;",
         "expected example (#629):"),
        ("empty bed gets judged over when rain falls", "waterneed.js",
         "      if (status !== 'empty') {\n        verdict = judgeWater(gotInRaw, needInRaw, band);",
         "      if (true) {\n        verdict = judgeWater(gotInRaw, needInRaw, band);",
         "mid-week planting,"),
        ("weekBounds skips ISO week round-trip check allowing invalid week 53", "waterneed.js",
         "      if (!from || A.weekOf(from) !== text) {",
         "      if (!from) {",
         "weekBounds handles dates"),
    ],
}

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
    check = copy / "tests" / "waterneed_test.cjs"
    shutil.copy2(tests / check.name, check)

    def run():
        result = subprocess.run(["node", str(check), str(copy), str(plan)], capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try:
            return result, json.loads(last[last.index("{"):])
        except Exception:
            return result, None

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
            result, out = run()
        finally:
            path.write_text(original)
        found = bool(out and any(f["name"].startswith(line) for f in out.get("failed", [])))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)

print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
