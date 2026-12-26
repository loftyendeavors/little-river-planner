"""Deliberate faults of greenhouse disease-weather rules (#637, #349 step 2, js/diseaseweather.js):
each is put into a copy of the app, and the line named for it in diseaseweather_test.cjs has to fail.

  python3 -I mutate_diseaseweather.py <app> <work> <tests> <plan.json> list | node [words…]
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
        ("dusk leaf offset zeroed for twin-wall poly HAF", "diseaseweather.js",
         "duskF: setting(1.5, '°F', 'starting', ['blanchard2012', 'vanWestreenen2020'],",
         "duskF: setting(0.0, '°F', 'starting', ['blanchard2012', 'vanWestreenen2020'],",
         "worked night 1 (safe),"),
        ("night leaf offset widened to single-glass 3.5 F in poly HAF", "diseaseweather.js",
         "nightF: setting(2.0, '°F', 'starting', ['blanchard2012', 'umassHumidity', 'msuTempVar'],",
         "nightF: setting(3.5, '°F', 'starting', ['blanchard2012', 'umassHumidity', 'msuTempVar'],",
         "worked night 2 (borderline)"),
        ("sunrise warming rate ignored and flat offset always used", "diseaseweather.js",
         "leafOffsetF = tempRise !== null && tempRise + EPS >= warmRate ? offsets.sunriseWarmingF : offsets.sunriseFlatF;",
         "leafOffsetF = offsets.sunriseFlatF;",
         "worked night 2 (borderline)"),
        ("single-glass house detection skipped in resolveOffsets", "diseaseweather.js",
         "        if (isGlass || noHaf) {\n          presetName = 'singleGlass';\n        }",
         "        if (false) {\n          presetName = 'singleGlass';\n        }",
         "worked night 2 (borderline)"),
        ("+4% RH sensor uncertainty band zeroed", "diseaseweather.js",
         "rhErrorPct: setting(4, '% RH', 'sourced', ['montross2006', 'both2015', 'chenChen2018', 'lawrence2005'],",
         "rhErrorPct: setting(0, '% RH', 'sourced', ['montross2006', 'both2015', 'chenChen2018', 'lawrence2005'],",
         "worked night 2 (borderline)"),
        ("96% RH saturation cap dropped", "diseaseweather.js",
         "if (marginNominalF <= 0 || rh >= satCap - EPS) {",
         "if (marginNominalF <= 0) {",
         "worked night 2 (borderline)"),
        ("MAYBE sensor-band weight zeroed", "diseaseweather.js",
         "maybeWeight: setting(0.5, 'weight', 'starting', ['montross2006', 'kim2010'],",
         "maybeWeight: setting(0, 'weight', 'starting', ['montross2006', 'kim2010'],",
         "worked night 2 (borderline)"),
        ("evaporation carryover 0.5 h dropped", "diseaseweather.js",
         "evapCarryoverHours: setting(0.5, 'hours', 'sourced', ['montross2006'],",
         "evapCarryoverHours: setting(0, 'hours', 'sourced', ['montross2006'],",
         "worked night 2 (borderline)"),
        ("evaporation carryover ignores 85% RH minimum", "diseaseweather.js",
         "if (prevRow && prevRow.state === 'WET' && rh >= evapMinRh - EPS) {",
         "if (prevRow && prevRow.state === 'WET') {",
         "worked night 2 (borderline)"),
        ("missing hour fails to break evaporation carryover", "diseaseweather.js",
         "        prevRow = null;\n        curContinuousWet = 0;\n        continue;",
         "        curContinuousWet = 0;\n        continue;",
         "missing hours, steady 99% counts as wet,"),
        ("missing hour fails to break continuous wet streak", "diseaseweather.js",
         "        prevRow = null;\n        curContinuousWet = 0;\n        continue;",
         "        prevRow = null;\n        continue;",
         "missing hours, steady 99% counts as wet,"),
        ("tomato gray mold bad threshold raised to 12 hours", "diseaseweather.js",
         "badEffectiveWetHours: setting(5, 'hours', 'sourced', ['umnGrayMold', 'osuGrayMold', 'uconnTomatoGrayMold', 'ucipmBotrytis'],",
         "badEffectiveWetHours: setting(12, 'hours', 'sourced', ['umnGrayMold', 'osuGrayMold', 'uconnTomatoGrayMold', 'ucipmBotrytis'],",
         "worked night 3 (bad),"),
        ("tomato gray mold pruning-wound escalation within 24 h dropped", "diseaseweather.js",
         "      } else if (recentlyPruned && (m.effectiveWetHours >= th.watchEffectiveWetHours.value - EPS || m.lowVpdHours >= th.watchLowVpdHours.value)) {",
         "      } else if (false && recentlyPruned) {",
         "worked night 2 (borderline)"),
        ("isolated tomato-only borderline night speaks instead of staying silent", "diseaseweather.js",
         "    if (chosen.level === 'watch' && !hasFastWatch && !consecutiveBorderline) {\n      return null;\n    }",
         "    if (false) {\n      return null;\n    }",
         "worked night 2 (borderline)"),
        ("tomato leaf mold fires on retired two-night rule instead of five", "diseaseweather.js",
         "consecutiveNightsForAlert: setting(5, 'nights', 'starting', ['ownerLeafMoldLine', 'inraeTomatoLeafMold'],",
         "consecutiveNightsForAlert: setting(2, 'nights', 'starting', ['ownerLeafMoldLine', 'inraeTomatoLeafMold'],",
         "worked night 3 (bad),"),
        ("tomato leaf mold weekly reminder fires every night after night 5", "diseaseweather.js",
         "const alertDue = spellActive && (streakNights - alertNights) % reminderStep === 0;",
         "const alertDue = spellActive;",
         "cucumber house and tomato house"),
        ("tomato leaf mold non-due reminder silences another speakable risk in mixed house", "diseaseweather.js",
         "    const speakable = risks.filter(r =>\n      r.nightWarning &&\n      (r.level === 'bad' || r.level === 'watch') &&\n      (r.id !== 'tomato-leaf-mold' || !r.metrics || r.metrics.alertDue)\n    );\n    const chosen = pickTopRisk(speakable);",
         "    if (topRisk.id === 'tomato-leaf-mold' && topRisk.metrics && !topRisk.metrics.alertDue) {\n      return null;\n    }\n    const speakable = risks;\n    const chosen = topRisk;",
         "cucumber house and tomato house"),
        ("tomato leaf mold streak fails to reset on a dry night", "diseaseweather.js",
         "const streakNights = nightQualifies ? priorStreak + 1 : 0;",
         "const streakNights = nightQualifies ? priorStreak + 1 : priorStreak;",
         "worked night 1 (safe),"),
        ("cucumber downy mildew warm >= 68 F bar raised from 2 to 5 hours", "diseaseweather.js",
         "warmWetHours: setting(2, 'hours', 'sourced', ['ontarioCucurbitDm', 'neufeldOjiambo2012', 'inraeCucurbitDm'],",
         "warmWetHours: setting(5, 'hours', 'sourced', ['ontarioCucurbitDm', 'neufeldOjiambo2012', 'inraeCucurbitDm'],",
         "cucumber house and tomato house"),
        ("cucumber downy mildew ignores mild 59-68 F 6-hour band and uses 2 hours", "diseaseweather.js",
         "mildWetHours: setting(6, 'hours', 'sourced', ['ontarioCucurbitDm'],",
         "mildWetHours: setting(2, 'hours', 'sourced', ['ontarioCucurbitDm'],",
         "cucumber house and tomato house"),
        ("cucumber downy mildew ignores cool 50-59 F 12-hour band and uses 2 hours", "diseaseweather.js",
         "coolWetHours: setting(12, 'hours', 'sourced', ['ontarioCucurbitDm'],",
         "coolWetHours: setting(2, 'hours', 'sourced', ['ontarioCucurbitDm'],",
         "cucumber house and tomato house"),
        ("cucumber downy mildew fires Bad with zero nominal WET hours (MAYBE-only night)", "diseaseweather.js",
         "(wet > 0 && effective >= needed - EPS ? 'bad'",
         "(effective >= needed - EPS ? 'bad'",
         "cucumber house and tomato house"),
        ("cucumber powdery mildew fires as a night warning instead of weekly scout", "diseaseweather.js",
         "    if (rule.id === 'cucumber-powdery-mildew') {\n      return {\n        ...base,\n        level: 'weekly-scout',",
         "    if (rule.id === 'cucumber-powdery-mildew') {\n      return {\n        ...base,\n        nightWarning: true,\n        level: 'bad',",
         "worked night 1 (safe),"),
        ("lettuce downy mildew post-sunrise lingering wetness escalation dropped", "diseaseweather.js",
         "const lingeringMorning = m.postSunriseWetHours >= th.postSunriseBadHours.value - EPS;",
         "const lingeringMorning = false;",
         "cucumber house and tomato house"),
        ("basil downy mildew ignores drying break and counts non-continuous wet hours", "diseaseweather.js",
         "const infectionBad = m.maxContinuousWetHours >= th.badContinuousWetHours.value - EPS || m.effectiveWetHours >= th.badEffectiveWetHours.value - EPS;",
         "const infectionBad = m.wetHours >= th.badContinuousWetHours.value - EPS || m.effectiveWetHours >= th.badEffectiveWetHours.value - EPS;",
         "cucumber house and tomato house"),
        ("basil downy mildew dark-only sporulation rule dropped", "diseaseweather.js",
         "const sporulationBad = sp.nominal >= th.sporulationDarkHours.value - EPS;",
         "const sporulationBad = false;",
         "cucumber house and tomato house"),
        ("basil gray mold 48 h post-cut Watch escalation dropped", "diseaseweather.js",
         "      } else if (recentlyCut && m.effectiveWetHours >= th.watchEffectiveWetHours.value - EPS) {",
         "      } else if (false && recentlyCut) {",
         "worked night 2 (borderline)"),
        ("temperature gates disabled across all diseases", "diseaseweather.js",
         "  function inTempBand(tempF, band) {\n    return finite(tempF) && tempF >= band[0] - EPS && tempF <= band[1] + EPS;\n  }",
         "  function inTempBand(tempF) {\n    return finite(tempF);\n  }",
         "cucumber house and tomato house"),
        ("rh = 0 treated as dry air instead of missing humidity sensor", "diseaseweather.js",
         "minPlausibleRh: setting(1, '% RH', 'sourced', ['housesContract'],",
         "minPlausibleRh: setting(0, '% RH', 'sourced', ['housesContract'],",
         "missing hours, steady 99% counts as wet,"),
        ("no-humidity-sensor check skipped so house guesses instead of staying silent", "diseaseweather.js",
         "    if (observedTempCount > 0 && observedRhCount === 0) {",
         "    if (false && observedTempCount > 0 && observedRhCount === 0) {",
         "missing hours, steady 99% counts as wet,"),
        ("steady 99% RH rejected as out-of-range instead of counting as wet", "diseaseweather.js",
         "maxPlausibleRh: setting(100, '% RH', 'sourced', ['housesContract'],",
         "maxPlausibleRh: setting(98, '% RH', 'sourced', ['housesContract'],",
         "missing hours, steady 99% counts as wet,"),
        ("sparse quiet night under 50% coverage falsely marked safe", "diseaseweather.js",
         "const incompleteQuiet = (!topRisk || topRisk.level !== 'bad') && coverageShare < minShare;",
         "const incompleteQuiet = false;",
         "missing hours, steady 99% counts as wet,"),
        ("DST fall-back repeated 01:00 hour overwritten onto single slot", "diseaseweather.js",
         "targetIdx = Math.floor((r.ms - grid.startMs) / HOUR_MS);",
         "targetIdx = grid.slots.findIndex(s => s.date === r.date && s.hour === r.hour);",
         "clock change nights"),
        ("outdoor or uncovered garden allowed through cropsInHouse", "diseaseweather.js",
         "    const covered = coveredIds.includes(gardenId);\n    if (!covered) {",
         "    const covered = true;\n    if (!covered) {",
         "made-up farm integration"),
        ("compareMethods fails to reset streak across multi-day calendar gap", "diseaseweather.js",
         "      if (prevDate && isIsoDate(prevDate) && isIsoDate(date) && isoDayDiff(prevDate, date) !== 1) {\n        prior = null;\n      }",
         "      if (false) {\n        prior = null;\n      }",
         "three-way comparison"),
        ("groupReadingsByNight creates phantom silent nights from midday-only readings", "diseaseweather.js",
         "      } else if (norm.hour <= dayEndHour) {\n        ensure(byNight, addIsoDays(norm.date, -1)).push(raw);\n      }",
         "      } else if (norm.hour <= dayEndHour) {\n        ensure(byNight, addIsoDays(norm.date, -1)).push(raw);\n      } else {\n        ensure(byNight, addIsoDays(norm.date, -1)).push(raw);\n      }",
         "three-way comparison"),
        ("sensorSensitivity omits -delta shift check", "diseaseweather.js",
         "const minus = judgeNight({ ...input, rhShiftPct: -delta });",
         "const minus = judgeNight({ ...input, rhShiftPct: 0 });",
         "sensor error of +-4"),
        ("borrowed flag cleared on lettuce gray mold", "diseaseweather.js",
         "      borrowed: true,\n      borrowedFrom: 'tomato-gray-mold',\n      borrowedNote: 'No lettuce-specific figures found;",
         "      borrowed: false,\n      borrowedFrom: null,\n      borrowedNote: 'No lettuce-specific figures found;",
         "borrowed gray mold"),
        ("cooler wet hours take back a cucumber downy mildew window already met", "diseaseweather.js",
         "if (LEVEL_RANK[level] > LEVEL_RANK[decided.level]) {", "if (false) {",
         "cucumber house and tomato house"),
        ("a night half unread counted as a quiet one", "diseaseweather.js",
         "['no-humidity-sensor', 'sensor-silent', 'incomplete', 'no-crop',", "['no-humidity-sensor', 'sensor-silent', 'no-crop',",
         "three-way comparison"),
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
    check = copy / "tests" / "diseaseweather_test.cjs"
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
