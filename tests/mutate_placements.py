"""Deliberate faults of dated Ecowitt probe placements (#306): each mutates js/equipment.js and requires probe_placements_test.cjs to fail on the named assertion."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests, plan = map(Path, sys.argv[1:5])
mode, *terms = sys.argv[5:]

FAULTS = {
    "node": [
        ("move boundary is inclusive on prior endAt so noon reading stays on old bed",
         "if (obsMs >= startMs && obsMs < endMs) matches.push(p);",
         "if (obsMs >= startMs && obsMs <= endMs) matches.push(p);",
         "move at noon keeps backfilled 11:55 reading on old bed"),
        ("attribution uses collectedAt instead of observedAt for backfilled readings",
         "const when = observedAt !== undefined ? observedAt : (source?.observedAt !== undefined ? source.observedAt : source?.at);",
         "const when = source?.collectedAt || observedAt || source?.observedAt || source?.at;",
         "move at noon keeps backfilled 11:55 reading on old bed"),
        ("moving a probe copies old depth and distance when omitted",
         "      depthIn: nextInput?.depthIn ?? null,\n      distanceTapeIn: nextInput?.distanceTapeIn ?? null,",
         "      depthIn: nextInput?.depthIn ?? prior.depthIn,\n      distanceTapeIn: nextInput?.distanceTapeIn ?? prior.distanceTapeIn,",
         "move at noon keeps backfilled 11:55 reading on old bed"),
        ("ecowitt history channel alias ch_soil_ec_temp_hum is rejected",
         "    const alt = WH52_ALT_RE.exec(key);\n    if (alt) return 'soil_moisture_ec_ch' + alt[1];",
         "    const alt = null;\n    if (alt) return 'soil_moisture_ec_ch' + alt[1];",
         "collector source identity"),
        ("gateway slug does not fold spaces to match collector gatewayId",
         "    return name.toLowerCase().replace(/\\s+/g, '-');",
         "    return name.toLowerCase();",
         "collector source identity"),
        ("readings without observation timestamp match via collectedAt fallback",
         "    const obsMs = whenText && TZ_SUFFIX_RE.test(whenText) ? Date.parse(whenText) : NaN;",
         "    const obsMs = whenText ? Date.parse(whenText) : Date.parse(source?.collectedAt || '');",
         "collector source identity"),
        ("second gateway is ignored so two gateways collide on the same channel",
         "    return gwId + '|' + ch;",
         "    return ch;",
         "second gateway on the same channel stays isolated"),
        ("reusing a channel without probeId silently succeeds without relink",
         "    if (sameSource.length && !ctx.allowReuse) {\n      const sameProbe = rec.probeId !== null && sameSource.every(p => p.probeId === rec.probeId);\n      if (!sameProbe) {\n        throw Error('This gateway and channel was already used. Move the active probe or explicitly relink the channel.');\n      }\n    }",
         "    if (false) {}",
         "channel reuse rejects implicit placeProbe"),
        ("relinking channel succeeds without explicit confirmation",
         "    if (ctx.confirmed === false) {\n      throw Error('Confirm relinking this channel before saving.');\n    }",
         "    if (false) {}",
         "channel reuse rejects implicit placeProbe"),
        ("overlapping offline placements return the first match instead of conflict",
         "    if (matches.length > 1) {\n      return { status: 'conflict', reason: 'overlap', placement: null, matches };\n    }",
         "    if (false) return { status: 'conflict' };",
         "concurrent offline edits survive merge"),
        ("adjacent handoff at move boundary is falsely flagged as an overlap conflict",
         "  function intervalOverlap(aStart, aEnd, bStart, bEnd) {\n    return aStart < bEnd && bStart < aEnd;\n  }",
         "  function intervalOverlap(aStart, aEnd, bStart, bEnd) {\n    return aStart <= bEnd && bStart <= aEnd;\n  }",
         "concurrent offline edits survive merge"),
        ("garden mismatch between reading and matched placement is ignored",
         "    if (source.gardenId && matches[0].gardenId !== source.gardenId) {\n      return { status: 'conflict', reason: 'garden-mismatch', placement: null, matches };\n    }",
         "    if (false && source.gardenId) {}",
         "garden mismatch between a reading and matched placement stays unresolved"),
        ("removed bed loses preserved historical label",
         "    const bedRemoved = !bed || bed.active === false;\n    const bedName = String(bed?.bed || placement.bedLabel || placement.bedId);\n    const bedDisplay = bedRemoved ? bedName + ' (removed)' : bedName;",
         "    const bedRemoved = false;\n    const bedName = String(bed?.bed || placement.id);\n    const bedDisplay = bedName;",
         "renamed or removed beds and zones preserve historical placement labels"),
        ("legacy reading before placement start is attributed to the later placement",
         "    for (const p of list) {\n      if (safeSourceKey(p) !== key) continue;\n      const startMs = Date.parse(p.startAt);\n      const endMs = intervalEnd(p.endAt);\n      if (!Number.isFinite(startMs) || (!Number.isFinite(endMs) && endMs !== Infinity) || endMs <= startMs) continue;\n      if (obsMs >= startMs && obsMs < endMs) matches.push(p);\n    }",
         "    for (const p of list) {\n      if (safeSourceKey(p) !== key) continue;\n      const startMs = Date.parse(p.startAt);\n      const endMs = intervalEnd(p.endAt);\n      if (!Number.isFinite(startMs) || (!Number.isFinite(endMs) && endMs !== Infinity) || endMs <= startMs) continue;\n      if (obsMs < endMs) matches.push(p);\n    }",
         "legacy garden-only readings remain unplaced"),
        ("overlapping placement is accepted on single device without error",
         "    if (overlapsAny(rec, sameSource)) {\n      throw Error('This gateway and channel already has a placement covering that time. Move the probe, end the earlier placement, or relink the channel.');\n    }",
         "    if (false) {}",
         "invalid assignments, out-of-range measurements and hardware identifiers"),
        ("irrigation zone serving different beds is accepted for unrelated bed",
         "        if (Array.isArray(zone.beds) && zone.beds.length > 0 && !zone.beds.includes(bedId)) {\n          throw Error('This irrigation zone serves other beds, not the selected bed.');\n        }",
         "        if (false) {}",
         "invalid assignments, out-of-range measurements and hardware identifiers"),
        ("hardware MAC address or IMEI is stored in placement identity",
         "    if (MAC_COLON_RE.test(text) || MAC_HEX_RE.test(text) || IMEI_RE.test(text)) {\n      throw Error('Do not store hardware MAC addresses or IMEIs in ' + what + '.');\n    }",
         "    if (false) {}",
         "invalid assignments, out-of-range measurements and hardware identifiers"),
        ("moveProbe undoBook fails to tombstone moved placement",
         "    const undoBook = {\n      ...current,\n      probePlacements: { ...placements, [prior.id]: prior },\n      voids: { ...current.voids, [placed.id]: true }\n    };",
         "    const undoBook = current;",
         "undoBook restores prior open placement"),
        ("voided placements remain active",
         "    return Object.values(map).filter(p => p && p.id && !voids[p.id]);",
         "    return Object.values(map).filter(p => p && p.id);",
         "placementBoundaries exposes sorted dated move transitions"),
        ("invalid spot word is accepted on placementRecord",
         "    if (!SPOTS.includes(spot)) {\n      throw Error('Choose the spot in the bed: door, middle or back.');\n    }",
         "    if (false) {\n      throw Error('Choose the spot in the bed: door, middle or back.');\n    }",
         "placementRecord takes optional spot and map point"),
        ("moving a probe copies old spot and map point when omitted",
         "      spot: nextInput?.spot ?? null,\n      at: nextInput?.at ?? null,",
         "      spot: nextInput?.spot ?? prior.spot,\n      at: nextInput?.at ?? prior.at,",
         "placementRecord takes optional spot and map point"),
        ("invalid probe map point is accepted",
         "    if (!Number.isFinite(x) || !Number.isFinite(y)) {\n      throw Error('Enter a map point with finite x and y coordinates.');\n    }",
         "    if (false) {\n      throw Error('Enter a map point with finite x and y coordinates.');\n    }",
         "placementRecord takes optional spot and map point"),
        ("zoneOfPlacement ignores bed serving zone when zoneId is omitted",
         "    if (serving.length === 1) {\n      return serving[0];\n    }",
         "    if (false) {\n      return serving[0];\n    }",
         "zoneOfPlacement follows the bed even when zoneId is omitted"),
        ("felt damp under dry line fails to step meter out",
         "    if (feltDamp && underDryLine) {\n      return 'Felt ' + feel + ' where the meter read under its dry line';\n    }",
         "    if (false && feltDamp && underDryLine) {\n      return '';\n    }",
         "soil feel disagreeing with a meter steps its placement out"),
        ("felt dry at full fails to step meter out",
         "    if (feltDry && readsFull) {\n      return 'Felt dry where the meter read full';\n    }",
         "    if (false && feltDry && readsFull) {\n      return '';\n    }",
         "soil feel disagreeing with a meter steps its placement out"),
        ("the hand by a high meter is judged as by a low one",
         "(meter.side === 'above') === feltDry",
         "(meter.side === 'above') === feltDamp",
         "soil feel disagreeing with a meter steps its placement out"),
        ("reseatProbe fails to clear steppedOut",
         "    const updated = { ...prior, steppedOut: null, steppedOutAt };",
         "    const updated = { ...prior, steppedOutAt };",
         "soil feel disagreeing with a meter steps its placement out"),
        ("stepOutFromSoil overwrites original steppedOut since on repeat walk",
         "      !isSteppedOut(p)",
         "      true",
         "soil feel disagreeing with a meter steps its placement out"),
        ("stepOutFromSoil matches unspotted placements by bed alone",
         "      p.spot === spot &&",
         "      (p.spot === spot || p.spot == null) &&",
         "soil feel disagreeing with a meter steps its placement out"),
        ("moving a stepped-out probe copies steppedOut to the new placement",
         "      steppedOut: null,",
         "      steppedOut: prior.steppedOut ?? null,",
         "soil feel disagreeing with a meter steps its placement out"),
        ("reseatProbe fails to stamp steppedOutAt",
         "    const steppedOutAt = markStamp(prior.steppedOutAt, ctx.now);\n    const updated = { ...prior, steppedOut: null, steppedOutAt };",
         "    const steppedOutAt = prior.steppedOutAt ?? null;\n    const updated = { ...prior, steppedOut: null, steppedOutAt };",
         "concurrent walk step-out, reseat, map point and probe move"),
        ("placeOnMap fails to stamp atUpdatedAt",
         "    const atUpdatedAt = markStamp(prior.atUpdatedAt, ctx.now);\n    const updated = { ...prior, at: point, atUpdatedAt };",
         "    const atUpdatedAt = prior.atUpdatedAt ?? null;\n    const updated = { ...prior, at: point, atUpdatedAt };",
         "concurrent walk step-out, reseat, map point and probe move"),
        ("probePlacements merge falls back to joinWholeKept and drops concurrent edit",
         "    'lrfNext.waterFeed.probePlacements.*': joinPlacement,\n",
         "    'lrfNext.waterFeed.probePlacements.*': joinWholeKept,\n",
         "concurrent walk step-out, reseat, map point and probe move",
         "merge.js"),
        ("joinPlacementEnd drops mine endAt when theirs is open",
         "    if (mEnd != null && tEnd == null) {\n      if (hasBase && same(sEnd, mEnd)) {\n        return tEnd;\n      }\n      return mEnd;\n    }",
         "    if (mEnd != null && tEnd == null) {\n      return tEnd;\n    }",
         "concurrent walk step-out, reseat, map point and probe move",
         "merge.js"),
        ("joinPlacementEnd drops theirs endAt when mine is open",
         "    if (tEnd != null && mEnd == null) {\n      if (hasBase && same(sEnd, tEnd)) {\n        return mEnd;\n      }\n      return tEnd;\n    }",
         "    if (tEnd != null && mEnd == null) {\n      return mEnd;\n    }",
         "concurrent walk step-out, reseat, map point and probe move",
         "merge.js"),
        ("joinStampedField picks earlier mark instead of later",
         "    if (mMs !== null && tMs !== null && mMs !== tMs) {\n      return mMs > tMs ? [mVal, mStamp] : [tVal, tStamp];\n    }",
         "    if (mMs !== null && tMs !== null && mMs !== tMs) {\n      return mMs < tMs ? [mVal, mStamp] : [tVal, tStamp];\n    }",
         "concurrent walk step-out, reseat, map point and probe move",
         "merge.js"),
        ("joinPlacement drops edited placement when other device removes it",
         "  function joinPlacement(ctx, pat, path, s, m, t) {\n    if (m == null || t == null) {\n      return keepChanged(ctx, path, m, t);\n    }",
         "  function joinPlacement(ctx, pat, path, s, m, t) {\n    if (m == null || t == null) {\n      return undefined;\n    }",
         "concurrent walk step-out, reseat, map point and probe move",
         "merge.js"),
        # #801 part 2a: meter marks survive when two devices meet
        ("marks left out of PLACEMENT_PARTS so concurrent marks conflict whole",
         "const PLACEMENT_PARTS = new Set(['endAt', 'steppedOut', 'steppedOutAt', 'at', 'atUpdatedAt', 'marks']);",
         "const PLACEMENT_PARTS = new Set(['endAt', 'steppedOut', 'steppedOutAt', 'at', 'atUpdatedAt']);",
         "meter marks join across offline devices",
         "merge.js"),
        ("joinPlacement omits joining marks altogether",
         "    const marks = joinPlacementMarks(ctx, path, base, m, t);\n    if (marks !== undefined) {\n      out.marks = marks;\n    }",
         "    void joinPlacementMarks;",
         "meter marks join across offline devices",
         "merge.js"),
        ("a day is read in UTC, not the farm's",
         "      const { day, ms } = markDayOf(raw.at, timeZone);",
         "      const { day, ms } = markDayOf(raw.at, 'UTC');",
         "meter marks join across offline devices",
         "merge.js"),
        ("the first of a day's readings stands, not the last",
         "      if (!prev || ms === null || prev.ms === null || ms >= prev.ms) {",
         "      if (!prev) {",
         "meter marks join across offline devices",
         "merge.js"),
        ('the earlier time of a day stands',
         "stands = mine.ms > theirs.ms ? mine : theirs;",
         "stands = mine.ms < theirs.ms ? mine : theirs;",
         "meter marks join across offline devices",
         "merge.js"),
        ('what one device took back comes back',
         "unchanged(theirs) || (!theirs && !unchanged(mine))",
         "(theirs && unchanged(theirs) && mine) || !theirs",
         "meter marks join across offline devices",
         "merge.js"),
        ('two readings of a day are settled without a word',
         "          said(ctx, { kind: 'same-box', path: path.concat('marks', mine.entry.kind, key.split('|')[0]), mine: box(mine), theirs: box(theirs) });",
         "          void box;",
         "meter marks join across offline devices",
         "merge.js"),
        ("two clashed days are told as one",
         "mine.entry.kind, key.split('|')[0])",
         "mine.entry.kind)",
         "meter marks join across offline devices",
         "merge.js"),
        ('the first mark counts now, not the last',
         "    joined.sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0));",
         "    joined.sort((a, b) => (a.key < b.key ? 1 : a.key > b.key ? -1 : 0));",
         "meter marks join across offline devices",
         "merge.js"),
        ('the history is left out',
         "    if (joined.length > Object.keys(out).length) {",
         "    if (false) {",
         "meter marks join across offline devices",
         "merge.js"),
        ('the mark that counts now is not read with the history',
         "      for (const kind of MARK_KINDS) {\n        put(kind, marks[kind]);\n      }",
         "      void marks;",
         "meter marks join across offline devices",
         "merge.js"),
        ('with no mark left an empty record stays',
         "return joined.length ? out : null;",
         "return out;",
         "meter marks join across offline devices",
         "merge.js"),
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
    test_file = copy / "tests/probe_placements_test.cjs"
    shutil.copy2(tests / "probe_placements_test.cjs", test_file)
    shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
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
        raise SystemExit("The unchanged placement check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    for item in selected:
        name, before, after, line = item[:4]
        where = item[4] if len(item) > 4 else "equipment.js"
        target = copy / "js" / where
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
