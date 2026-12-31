"""Deliberate faults of weekly bed water need (#629 open ground, #638 under cover, js/waterneed.js):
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
        ("a clock's run leaves out what its Dosatron held", "gardenwater.js",
         "feed: source && carried(book, source, at) };", "feed: null };",
         "a run added from a clock keeps the flow"),
        ("a tank that ran out still feeds a clock's run", "gardenwater.js",
         "source.plain || D.ranDry(book, source.dosatron, at)", "source.plain",
         "a run added from a clock keeps the flow"),
        ("a clock's run puts what the grower said was fed in doubt", "waterfeed.js",
         "return said.length ? said : all;", "return all;",
         "a run added from a clock keeps the flow"),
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
        ("typed weekly target ignored in favour of worked-out need", "waterneed.js",
         "    if (targetIn !== null) {\n      needInRaw = targetIn;",
         "    if (false) {\n      needInRaw = targetIn;",
         "typed weekly target wins"),
        ("typed weekly target mislabelled as fao-56 source", "waterneed.js",
         "      needInRaw = targetIn;\n      needSource = 'typed';",
         "      needInRaw = targetIn;\n      needSource = 'fao-56';",
         "typed weekly target wins"),
        ("covered bed detection always returns false", "waterneed.js",
         "  function isCoveredBed(eng, bed, garden) {\n    if (bed && COVERED_ENVS.includes(eng.envOf(bed))) {\n      return true;\n    }\n    if (garden && COVERED_GARDENS.includes(garden.type)) {\n      return true;\n    }\n    return false;\n  }",
         "  function isCoveredBed() {\n    return false;\n  }",
         "covered expected example (#638):"),
        ("more than two missing weather days still produces a verdict", "waterneed.js",
         "const MAX_MISSING_WEATHER_DAYS = 2;",
         "const MAX_MISSING_WEATHER_DAYS = 3;",
         "missing weather days are counted;"),
        ("more than two missing light days under cover still produces a verdict", "waterneed.js",
         "const MAX_MISSING_WEATHER_DAYS = 2;",
         "const MAX_MISSING_WEATHER_DAYS = 3;",
         "covered missing light days:"),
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
        # ── Covered greenhouse/tunnel water need faults (#638) ──
        ("Almería rising seasonal slope halved", "waterneed.js",
         "const ALMERIA_RISE_SLOPE = 0.0019;",
         "const ALMERIA_RISE_SLOPE = 0.0009;",
         "covered expected example (#638):"),
        ("Almería skips post-peak falling branch after day 220", "waterneed.js",
         "const ALMERIA_PEAK_DAY = 220;",
         "const ALMERIA_PEAK_DAY = 400;",
         "published greenhouse tomato water-use measurements"),
        ("Almería drops 0.408 latent-heat conversion factor", "waterneed.js",
         "const MJ_TO_MM = 0.408;",
         "const MJ_TO_MM = 1;",
         "covered expected example (#638):"),
        ("PAR mol/m2/day conversion drops 2.06 factor", "waterneed.js",
         "const MOL_PER_MJ = 2.06;",
         "const MOL_PER_MJ = 1;",
         "covered expected example (#638):"),
        ("Southern hemisphere seasonal shift omitted in almeriaSlope", "waterneed.js",
         "const J = finite(lat) && lat < 0 ? (((rawJ - 1 + 182) % 365) + 1) : rawJ;",
         "const J = rawJ;",
         "published greenhouse tomato water-use measurements"),
        ("inside light priority ignored in favour of outside light", "waterneed.js",
         "    if (indoor.present) {\n      if (!indoor.ok) {\n        return empty('invalid', [], indoor.reason);\n      }\n      rsInMj = indoor.rsMj;\n      lightSource = LIGHT_SOURCE_INSIDE;\n    } else {",
         "    if (false) {\n      rsInMj = indoor.rsMj;\n      lightSource = LIGHT_SOURCE_INSIDE;\n    } else {",
         "covered light priority:"),
        ("outside light under cover omits multiplication by coverShare", "waterneed.js",
         "        rsInMj = outdoor.rsMj * coverShare;",
         "        rsInMj = outdoor.rsMj;",
         "covered light priority:"),
        ("missing coverShare silently defaults to 0.65", "waterneed.js",
         "        if (coverShare === null) {\n          return empty('missing', ['coverShare'], 'cover light share not set');\n        }",
         "        if (false) {\n          return empty('missing', ['coverShare'], 'cover light share not set');\n        }\n        coverShare = coverShare === null ? 0.65 : coverShare;",
         "covered light priority:"),
        ("climate.lightFactor pairs ignored by resolveCoverShare", "waterneed.js",
         "      const measured = C.lightFactor(lightPairs);",
         "      const measured = null;",
         "covered light priority:"),
        ("incomplete climate.days() light reading treated as full day", "waterneed.js",
         "      const inEntry = rawIn && rawIn.complete === false ? null : rawIn;",
         "      const inEntry = rawIn;",
         "covered light priority:"),
        ("negative light reading silently accepted instead of refused as invalid", "waterneed.js",
         "        if (v < 0 || v > MAX_LIGHT_MOL) {",
         "        if (v > MAX_LIGHT_MOL) {",
         "covered missing light days:"),
        ("light exceeding extraterrestrial Ra silently accepted", "waterneed.js",
         "      if (finite(raMj) && rsMj > raMj) {",
         "      if (false) {",
         "covered missing light days:"),
        ("covered bed allows outdoor rain to block or count toward got", "waterneed.js",
         "  function readRain(rainInOpt, rainShare, weatherWeek, areaSqFt, covered) {\n    if (covered) {",
         "  function readRain(rainInOpt, rainShare, weatherWeek, areaSqFt, covered) {\n    if (false) {",
         "covered expected example (#638):"),
        ("a trained vine takes the figure of one on the ground", "waterneed.js",
         "F.kcOn(kcKey, planted, o.out, d, o.trained)",
         "F.kcOn(kcKey, planted, o.out, d)",
         "covered trellised vines"),
        ("a trained cucumber is given the tomato's mid-season figure", "cropguide.js",
         "value: { ini: 0.6, mid: 1.0, trellisedMid: 1.15,",
         "value: { ini: 0.6, mid: 1.0, trellisedMid: 1.2,",
         "covered trellised vines"),
        ("grow bag and crate rejection bypassed", "waterneed.js",
         "    if (isBagOrCrate(eng, bed, link, media)) {\n      return makeUnavailable(bedId, bed, garden, covered, bounds, 'not-soil-bed', BAGS_REASON, null, null, band);\n    }",
         "    if (false) {\n      return makeUnavailable(bedId, bed, garden, covered, bounds, 'not-soil-bed', BAGS_REASON, null, null, band);\n    }",
         "grow bags and crates"),
        ("crates (CT) not recognised by isBagOrCrate", "waterneed.js",
         "    if (typeof eng.isCt === 'function' && eng.isCt(bed)) {\n      return true;\n    }",
         "    if (false) {\n      return true;\n    }",
         "grow bags and crates"),
        ("grow bag reason text altered from not worked out for bags yet", "waterneed.js",
         "const BAGS_REASON = 'not worked out for bags yet';",
         "const BAGS_REASON = 'only soil beds are supported';",
         "grow bags and crates"),
        ("more minutes are asked for on top of a watering nobody has counted", "gardenwater.js",
         "!leak && !water.unknown &&", "!leak &&",
         "with a watering this week nobody has counted"),
        ("a garden on a clock is asked for minutes by hand", "gardenwater.js",
         "short && !clock && !leak &&", "short && !leak &&",
         "a garden on a clock is told what is short"),
        ("this week's water is spread over every bed, open ones too", "gardenwater.js",
         "planted = ground.planted(monday, plus(monday, 6)), area = ground.area(planted);\n    const got", "planted = ground.planted(monday, plus(monday, 6)), area = ground.basis.area;\n    const got",
         "the expected example of #1488"),
        ("the season's inches are over every bed, open ones too", "gardenwater.js",
         "planted = ground.planted(monday, sunday), area = ground.area(planted);", "planted = ground.planted(monday, sunday), area = ground.basis.area;",
         "the inches are over the beds with something in them"),
        ("water on a valve's open beds counts for the crops", "gardenwater.js",
         "whole > 0 ? sum(places.filter(x => beds.includes(x[0])), x => x[1]) / whole : 0", "1",
         "a valve with a typed flow waters its open beds too"),
        ("a bed the flow says took none counts as watered", "gardenwater.js",
         "wet = named.filter(id => flow.get(id) !== 0);", "wet = named;",
         "on a drip tape a metered watering counts the same"),
        ("a valve on open ground is asked for minutes", "gardenwater.js",
         "own.filter(z => !z.beds?.length || z.beds.some(id => planted.includes(id)))", "own",
         "a valve on open ground is asked for nothing"),
        ("a zone's own figure from This week is not used", "gardenwater.js",
         "inches: zone ? zone.inches : own", "inches: own",
         "a zone This week has worked out gives its own figure"),
        ("waterings before a tank was filled are taken off its fill", "gardenwater.js",
         "drawn.filter(x => x.at >= Date.parse(level.at))", "drawn",
         "what is left in a tank is its last fill"),
        ("a removed bed's water is counted for the beds that are left", "gardenwater.js",
         "const named = group.chosen.beds || [], flow", "const named = (group.chosen.beds || []).filter(ground.has), flow",
         "water that went on a bed since removed"),
        ("a removed bed takes none of a watering with no flow kept by bed", "gardenwater.js",
         "ground.has(id) ? ground.basis.areaOf(id) : usual", "ground.basis.areaOf(id)",
         "water that went on a bed since removed"),
        ("a removed bed is given a line of its own in inches", "gardenwater.js",
         "places.map(x => x[0]).filter(id => ground.basis.areaOf(id) > 0)", "places.map(x => x[0])",
         "water that went on a bed since removed"),
        ("a skipped watering keeps the minutes typed before", "gardenwater.js",
         "if (said.status === 'Skipped') said =", "if (false) said =",
         "a watering written down keeps its zone"),
        ("a bed left out keeps its share of the flow", "gardenwater.js",
         "const typed = !fewer || whole === null ? whole :", "const typed = true ? whole :",
         "a watering written down keeps its zone"),
        ("a clock's run is counted on the watering it was parted from", "gardenwater.js",
         "clocked(group.chosen) ? group.pending.find(r => !clocked(r)) || group.chosen : group.chosen", "group.chosen",
         "a typed watering and the clock"),
        ("a clock's run that two devices added is two waterings", "gardenwater.js",
         "if (clocked(r) && (runs.has(r.job) || r.job === main.job)) voids", "if (false) voids",
         "a typed watering and the clock"),
        ("water lost to a leak counts for the crops", "gardenwater.js",
         "sum(runs.filter(x => !x.lost), x =>", "sum(runs, x =>",
         "water run through an open leak"),
        ("minutes are asked for while a leak is open", "gardenwater.js",
         "short && !clock && !leak &&", "short && !clock &&",
         "water run through an open leak"),
        ("a valve with no beds said takes the flow of the whole garden's tape", "gardenwater.js",
         "tape = loose ? null : W.gardenFlow", "tape = W.gardenFlow",
         "a valve whose beds were never said"),
        ("one station is let start twice in a minute", "gardenwater.js",
         "now.some(g => g.overlap || g.unsettled.length)", "false",
         "two reports of one watering"),
        ("the minutes ticked on Today can't be asked for again", "gardenwater.js",
         "open = own.find(t => !t.done);", "open = own[0];",
         "the missing minutes are one job a week"),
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
