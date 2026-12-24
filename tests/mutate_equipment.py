"""Deliberate faults of probe series gateway handling and blank probe-health limits (#642): each mutates js/equipment.js and requires equipment_test.mjs or probe_health_test.cjs to fail on the named assertion."""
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
        ("eq-tap", "missing gateway on soil row crashes probeSeriesForPlanting",
         "const gw = resolveRowGatewayId(r);\n      if (!gw.gatewayId) {\n        recordSkip({\n          source: 'soil',\n          readingId: r.id || null,\n          day,\n          reason: gw.reason\n        });\n        continue;\n      }",
         "const gw = { gatewayId: r.gatewayId || gatewaySlug(r.gateway || ''), reason: null };",
         "probeSeriesForPlanting skips and reports rows without a valid gateway"),
        ("eq-tap", "missing gateway on soilDays row crashes probeSeriesForPlanting",
         "const gw = resolveRowGatewayId(d);\n      if (!gw.gatewayId) {\n        recordSkip({\n          source: 'soilDays',\n          readingId: d.id || null,\n          day: d.date,\n          reason: gw.reason\n        });\n        continue;\n      }",
         "const gw = { gatewayId: d.gatewayId || gatewaySlug(d.gateway || ''), reason: null };",
         "probeSeriesForPlanting skips and reports rows without a valid gateway"),
        ("eq-tap", "missing gateway row is dropped silently without recording skipped",
         "skipped.push(entry);\n      if (Array.isArray(opts.skipped)) {\n        opts.skipped.push(entry);\n      }",
         "if (false) { skipped.push(entry); }",
         "probeSeriesForPlanting skips and reports rows without a valid gateway"),
        ("eq-tap", "matchProbeToChecks drops skipped list from its return value",
         "      meanDelta,\n      verdict: null,\n      skipped",
         "      meanDelta,\n      verdict: null",
         "probeSeriesForPlanting skips and reports rows without a valid gateway"),
        ("eq-tap", "pairLabWithProbe reads blank maxHours as 0",
         "    const maxHours = optionLimit(opts.maxHours, 48, true);\n    const maxMs = maxHours * 3600000;\n    const voids = book.voids || {};",
         "    const maxHours = opts.maxHours ?? 48;\n    const maxMs = maxHours * 3600000;\n    const voids = book.voids || {};",
         "probeSeriesForPlanting skips and reports rows without a valid gateway"),
        ("eq-tap", "matchProbeToChecks reads blank maxHours as 0",
         "    const maxHours = optionLimit(opts.maxHours, 48, true);\n    const maxMs = maxHours * 3600000;\n    const seenIds = new Set();",
         "    const maxHours = opts.maxHours ?? 48;\n    const maxMs = maxHours * 3600000;\n    const seenIds = new Set();",
         "probeSeriesForPlanting skips and reports rows without a valid gateway"),
        ("health", "optionLimit uses Number() instead of decimal() so blank becomes 0",
         "  function optionLimit(raw, fallback, allowZero = false) {\n    const value = decimal(raw);",
         "  function optionLimit(raw, fallback, allowZero = false) {\n    const value = Number(raw);",
         "blank limits fall back to defaults instead of being read as 0"),
        ("health", "probeHealth reads blank moistureJump as 0",
         "soilmoisture: optionLimit(opts.moistureJump, HEALTH_DEFAULTS.moistureJump),",
         "soilmoisture: Number.isFinite(Number(opts.moistureJump)) ? Number(opts.moistureJump) : HEALTH_DEFAULTS.moistureJump,",
         "blank limits fall back to defaults instead of being read as 0"),
        ("health", "probeHealth reads blank maxJumpWindowSeconds as 0",
         "const maxJumpWinSec = optionLimit(opts.maxJumpWindowSeconds, HEALTH_DEFAULTS.maxJumpWindowSeconds);",
         "const maxJumpWinSec = Number.isFinite(Number(opts.maxJumpWindowSeconds)) ? Number(opts.maxJumpWindowSeconds) : HEALTH_DEFAULTS.maxJumpWindowSeconds;",
         "blank limits fall back to defaults instead of being read as 0"),
        ("health", "probeHealth reads blank minFlatlineSamples as 0",
         "const minFlatSamples = optionLimit(opts.minFlatlineSamples, HEALTH_DEFAULTS.minFlatlineSamples);",
         "const minFlatSamples = Number.isFinite(Number(opts.minFlatlineSamples)) ? Number(opts.minFlatlineSamples) : HEALTH_DEFAULTS.minFlatlineSamples;",
         "blank limits fall back to defaults instead of being read as 0"),
        ("health", "probeHealth reads blank minFlatlineHours as 0",
         "const minFlatHours = optionLimit(opts.minFlatlineHours, HEALTH_DEFAULTS.minFlatlineHours);",
         "const minFlatHours = Number.isFinite(Number(opts.minFlatlineHours)) ? Number(opts.minFlatlineHours) : HEALTH_DEFAULTS.minFlatlineHours;",
         "blank limits fall back to defaults instead of being read as 0"),
        ("health", "probeHealth reads blank jitterSeconds as 0",
         "const jitterSeconds = optionLimit(opts.jitterSeconds, defaultJitter, true);",
         "const jitterSeconds = Number.isFinite(Number(opts.jitterSeconds)) && Number(opts.jitterSeconds) >= 0 ? Number(opts.jitterSeconds) : defaultJitter;",
         "blank limits fall back to defaults instead of being read as 0"),
        ("health", "probeHealth rejects explicit numeric jitterSeconds 0",
         "const jitterSeconds = optionLimit(opts.jitterSeconds, defaultJitter, true);",
         "const jitterSeconds = optionLimit(opts.jitterSeconds, defaultJitter, false);",
         "blank limits fall back to defaults instead of being read as 0"),
        ("health", "probeHealth treats stepped-out placement as eligible for suggestions",
         "    if (latestPlacementRes.status === 'matched' && isSteppedOut(latestPlacementRes.placement)) {\n      ineligibleReasons.push('stepped-out');\n    }",
         "    if (false) {\n      ineligibleReasons.push('stepped-out');\n    }",
         "stepped-out placement is ineligible for suggestions until reseated"),
        ("eq-tap", "probeSeriesForPlanting drops spot and steppedOut on soil readings",
         "        bedId: resolved.placement?.bedId || null,\n        spot: resolved.placement?.spot || null,\n        steppedOut: resolved.placement?.steppedOut || null\n      });\n    }\n    const daily = [];",
         "        bedId: resolved.placement?.bedId || null\n      });\n    }\n    const daily = [];",
         "probeSeriesForPlanting carries placement spot and steppedOut"),
        ("eq-tap", "probeSeriesForPlanting drops spot and steppedOut on soilDays readings",
         "        bedId: resolved.placement?.bedId || null,\n        spot: resolved.placement?.spot || null,\n        steppedOut: resolved.placement?.steppedOut || null\n      });\n    }\n    const all = [...direct, ...daily];",
         "        bedId: resolved.placement?.bedId || null\n      });\n    }\n    const all = [...direct, ...daily];",
         "probeSeriesForPlanting carries placement spot and steppedOut"),
        ("eq-tap", "bandsFor drops depletion fraction p in scale formula",
         "const raw = 100 - pVal * 100 * (fullVal - s) / span;",
         "const raw = 100 - 100 * (fullVal - s) / span;",
         "House A tomato example turns sensor readings into % of usable water"),
        ("eq-tap", "bandsFor does not clamp pct reading to 0..100",
         "const clamped = Math.max(0, Math.min(100, raw));",
         "const clamped = raw;",
         "House A tomato example turns sensor readings into % of usable water"),
        ("eq-tap", "bandsFor returns meter source when only one mark exists",
         "if (!full || !refill || full.reading <= refill.reading) {",
         "if ((!full && !refill) || (full && refill && full.reading <= refill.reading)) {",
         "House A tomato example turns sensor readings into % of usable water"),
        ("eq-tap", "bandsFor applies later redone mark to earlier days",
         "    for (const e of entries) {\n      if (e.day > day) {\n        continue;\n      }",
         "    for (const e of entries) {\n      if (false && e.day > day) {\n        continue;\n      }",
         "redoing a mark changes figures from that day on"),
        ("eq-tap", "setMark allows refill mark equal to full mark",
         "if (full && refill && refill.reading >= full.reading) {",
         "if (full && refill && refill.reading > full.reading) {",
         "refuses inverted marks, out-of-range readings, and ended placements"),
        ("eq-tap", "setMark allows reading outside 0 to 100",
         "if (!Number.isFinite(value) || value < 0 || value > 100) {",
         "if (!Number.isFinite(value)) {",
         "refuses inverted marks, out-of-range readings, and ended placements"),
        ("eq-tap", "setMark allows marking an already ended placement",
         "    if (prior.endAt != null) {\n      throw Error('Cannot mark a meter placement that has already ended.');\n    }",
         "    if (false && prior.endAt != null) {\n      throw Error('Cannot mark a meter placement that has already ended.');\n    }",
         "refuses inverted marks, out-of-range readings, and ended placements"),
        ("eq-tap", "moveProbe copies prior marks onto moved placement",
         "      steppedOutAt: null,\n      marks: null,",
         "      steppedOutAt: null,\n      marks: prior.marks ?? null,",
         "moving a meter starts unmarked"),
        ("eq-tap", "isDeepMeter treats 12 in boundary as shallow",
         "return Number.isFinite(depth) && depth >= DEEP_METER_DEPTH_IN;",
         "return Number.isFinite(depth) && depth > DEEP_METER_DEPTH_IN;",
         "lists active shallow meters still to mark"),
        ("eq-tap", "unmarked lists deep meters",
         "      if (isDeepMeter(p)) {\n        continue;\n      }",
         "      if (false && isDeepMeter(p)) {\n        continue;\n      }",
         "lists active shallow meters still to mark"),
        ("eq-tap", "unmarked includes ended placements on or after end day",
         "          if (!endDay || endDay <= targetDay) {",
         "          if (!endDay) {",
         "lists active shallow meters still to mark"),
        ("eq-tap", "unmarked includes future placements before start day",
         "        if (!startDay || startDay > targetDay) {",
         "        if (!startDay) {",
         "lists active shallow meters still to mark"),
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
    eq_test = copy / "tests/equipment_test.mjs"
    health_test = copy / "tests/probe_health_test.cjs"
    shutil.copy2(tests / "equipment_test.mjs", eq_test)
    shutil.copy2(tests / "probe_health_test.cjs", health_test)
    shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
    shutil.copy2(repo / "tools/equipment-reader.mjs", copy / "tools/equipment-reader.mjs")

    def run_tap():
        result = subprocess.run(["node", "--test", "--test-reporter=tap", str(eq_test)], capture_output=True, text=True, timeout=60)
        failed_lines = [ln for ln in result.stdout.splitlines() if ln.startswith("not ok ")]
        has_summary = any(ln.startswith("# tests ") for ln in result.stdout.splitlines())
        return result, failed_lines, has_summary

    def run_health():
        result = subprocess.run(["node", str(health_test), str(copy), str(plan)], capture_output=True, text=True, timeout=60)
        lines = result.stdout.strip().splitlines()
        last = lines[-1] if lines else ""
        try:
            return result, json.loads(last[last.index("{"):])
        except Exception:
            return result, None

    b_tap, b_tap_failed, b_tap_sum = run_tap()
    if b_tap.returncode or not b_tap_sum or b_tap_failed:
        raise SystemExit("The unchanged equipment test did not pass: " + (b_tap.stderr or b_tap.stdout)[-400:])
    b_health, b_said = run_health()
    if b_health.returncode or not b_said or not b_said.get("finished") or b_said.get("failed") or b_said.get("passed") != b_said.get("of"):
        raise SystemExit("The unchanged probe health test did not pass: " + (b_health.stderr or b_health.stdout)[-400:])

    target = copy / "js/equipment.js"
    for runner, name, before, after, line in selected:
        original = target.read_text(encoding="utf-8")
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, "count=", original.count(before), flush=True)
            continue
        target.write_text(original.replace(before, after), encoding="utf-8")
        try:
            if runner == "eq-tap":
                result, failed_lines, has_summary = run_tap()
                found = has_summary and any(line in ln for ln in failed_lines)
            else:
                result, said = run_health()
                failed = (said or {}).get("failed") or []
                found = bool(said) and said.get("finished") is True and any(line in f for f in failed)
        finally:
            target.write_text(original, encoding="utf-8")
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)

print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
if missed or broken:
    sys.exit(1)
