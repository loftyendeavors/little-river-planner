"""Deliberate faults of Water and feed: each is put into a copy of the app, and the line written for it has to fail.

  python3 -I mutate_water.py <app> <work> <tests> list | node | page [words…]

node: the arithmetic (water_feed_test.cjs). page: the Water page in a real browser (water_feed_check.py).
A fault names the line that has to catch it: for node, a piece of the assertion's own text; for page, the line's first words.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests = map(Path, sys.argv[1:4])
mode, *terms = sys.argv[4:]
faults = {
    "node": [
        ("a controller's report chosen in a review takes the watering's fertilizer away", "waterfeed.js",
         "const others=group.reports.filter(r=>r.feed);", "const others=(group.pending || group.reports).filter(r=>r.feed);",
         "assert.ok(Math.abs((W.feedDelivery(settled)?.totals?.n ?? NaN)-0.1728)<1e-12);"),
        ("two feeds that disagree, neither of them chosen, are not held", "waterfeed.js",
         "if(new Set(others.map(r=>feedKey(r.feed))).size>1) return {feed:others[0].feed,held:true};", "",
         "assert.equal(W.feedDelivery(unsure).held,true);"),
        ("tank mixes and logged waterings are added together", "waterfeed.js",
         "return { n: sum('n'), p: sum('p'), k: sum('k'), count: rows.length, unknown: rows.filter(row => row.n == null).length };\n    };\n    const tanks = side(mixes), logged = side(waterings);",
         "return { n: sum('n'), p: sum('p'), k: sum('k'), count: rows.length, unknown: rows.filter(row => row.n == null).length };\n    };\n    const tanks = side([...mixes, ...waterings]), logged = side(waterings);",
         "assert.equal(both.basis,'tanks');assert.equal(both.counted.n,1);"),
        ("logged waterings stand as the feed whatever the tanks hold", "waterfeed.js",
         "!logged.count || (tanks.count && (tanks.n ?? 0) >= (logged.n ?? 0)) ? 'tanks' : 'waterings'", "!logged.count ? 'tanks' : 'waterings'",
         "assert.equal(both.basis,'tanks');assert.equal(both.counted.n,1);"),
        ("the tanks stand as the feed when the waterings account for more", "waterfeed.js",
         "(tanks.count && (tanks.n ?? 0) >= (logged.n ?? 0)) ? 'tanks'", "tanks.count ? 'tanks'",
         "assert.equal(more.basis,'waterings');assert.equal(more.counted.n,0.8);"),
        ("the larger of the two is taken over the whole garden, so a second injector's feed is dropped", "waterfeed.js",
         "const key = row.tank || only;", "const key = only;",
         "assert.ok(Math.abs(two.counted.n-0.6)<1e-12);"),
        ("phosphate and potash are added up past a job that does not say them", "waterfeed.js",
         "const whole = key => (rows.some(row => row[key] == null) ? null : sum(key));", "const whole = sum;",
         "assert.ok(Math.abs(label.counted.n-0.7)<1e-12);assert.equal(label.counted.p,null);"),
        ("a watering that names no tank is added to the one tank's mixes", "waterfeed.js",
         "const key = row.tank || only;", "const key = row.tank || '';",
         "assert.equal(untagged.counted.n,0.4);assert.equal(untagged.rows.length,1);"),
        ("a mix of unknown weight on a tank counted by its waterings goes unsaid", "waterfeed.js",
         "unknownMixes: mixes.filter(row => row.n == null).length,", "unknownMixes: 0,",
         "assert.ok(Math.abs(holes.counted.n-0.4)<1e-12);assert.equal(holes.unknownMixes,1);"),
        ("a mix of unknown weight is counted as nothing, unsaid", "waterfeed.js",
         "unknown: rows.filter(row => row.n == null).length", "unknown: 0",
         "assert.equal(partly.counted.n,0.5);assert.equal(partly.counted.unknown,1);"),
        ("feed strength over 10 mS/cm is accepted", "waterfeed.js",
         "if (!Number.isFinite(value) || value < 0 || value > 10) throw Error('Enter a feed strength from 0 to 10 mS/cm.');",
         "if (!Number.isFinite(value) || value < 0) throw Error('Enter a feed strength from 0 to 10 mS/cm.');",
         "assert.throws(()=>W.feedStrength(10.1));"),
        ("pre-season lab report is judged instead of Baseline", "waterfeed.js",
         "    } else if (preSeason) {\n      status = 'Baseline';",
         "    } else if (preSeason && false) {\n      status = 'Baseline';",
         "assert.equal(marStatus.status,'Baseline');"),
        ("lab report older than 12 months does not read Check due", "waterfeed.js",
         "    if (overdue) {\n      status = 'Check due';",
         "    if (overdue && false) {\n      status = 'Check due';",
         "assert.equal(W.labReportStatus(oldRow,plan,{asOf:'2027-07-20'}).status,'Check due');"),
        ("second report with remembered sample name does not recall its area", "labtests.js",
         "    const remembered = !rawGarden && !isWater ? rememberedArea(book, fields?.sampleName) : null;",
         "    const remembered = null;",
         "Second report must recall remembered area"),
        ("in-season July 2.6 soluble salts does not read In range", "waterfeed.js",
         "        status = figs.solubleSalts < lo ? 'Below target' : figs.solubleSalts > hi ? 'Above target' : 'In range';",
         "        status = figs.solubleSalts < lo ? 'Below target' : figs.solubleSalts > hi ? 'Above target' : 'Baseline';",
         "assert.equal(julStatus.status,'In range');"),
        ("non-soil test is included in houseLabSummary", "waterfeed.js",
         "    const soilTests = LT ? LT.forGarden(book, gardenId, { bedId }).filter(LT.isSoil) : [];",
         "    const soilTests = LT ? LT.forGarden(book, gardenId, { bedId }) : [];",
         "Non-soil tests must be excluded from houseLabSummary"),
        ("plantingChecks skips lab tests from labtests.js", "waterfeed.js",
         "      const reports = LT ? LT.forGarden(book, gardenId, { bedId: planting.bedId }).filter(LT.isSoil) : [];",
         "      const reports = [];",
         "Non-soil tests must not judge plantingFertility"),
        ("unreadable lab date throws instead of Check date", "waterfeed.js",
         "    const cleanDate = validLabDate(report?.date);\n    if (!cleanDate) {",
         "    const cleanDate = report?.date;\n    if (!cleanDate) {",
         "Unreadable lab date must not throw"),
        ("a crop with no target reads Check due instead of No target", "waterfeed.js",
         "    let status = 'No target';\n    if (target) {",
         "    let status = 'Check due';\n    if (target) {",
         "assert.equal(W.plantingFertility({},plan.plantings[4],plan,{asOf:'2027-06-01'}).status,'No target');"),
        ("a crop is judged on the probe alone when checks are missing", "waterfeed.js",
         "      if (!latestCheck) {\n        status = 'Check due';",
         "      if (!latestCheck) {\n        status = probe.calibrated || probe.latest ? 'Above target' : 'Check due';",
         "assert.equal(twoMatched.status,'Check due');"),
        ("probe draws solid after two matched checks instead of waiting for three", "equipment.js",
         "  const MIN_PROBE_MATCH_CHECKS = 3;",
         "  const MIN_PROBE_MATCH_CHECKS = 2;",
         "assert.equal(twoMatched.probe.faint,true);"),
        ("probe returns a non-null verdict before three checks are matched", "equipment.js",
         "      meanDelta,\n      verdict: null",
         "      meanDelta,\n      verdict: calibrated || matchedCount >= 2 ? 'Above target' : null",
         "assert.equal(twoMatched.probe.verdict,null);"),
        ("grower drain check above rootMax still reads In range", "waterfeed.js",
         "      } else if (latestCheck.ec > target.rootMax) {\n        status = 'Above target';",
         "      } else if (latestCheck.ec > target.rootMax) {\n        status = 'In range';",
         "assert.equal(W.plantingFertility(bCheck,plan.plantings[2],plan,{asOf:'2027-06-01'}).status,'Above target');"),
        ("changing a crop target does not re-judge plantings", "waterfeed.js",
         "      const base = out[key] || { id: key, label: '', cropId: '', cropIds: [], method: '', judgedBy: 'drain', feedMin: null, feedMax: null, rootMin: null, rootMax: null, source: '', none: false };",
         "      continue;",
         "assert.equal(W.plantingFertility(bWidened,plan.plantings[2],plan,{asOf:'2027-06-01'}).status,'In range');"),
        ("peppermint falsely receives pepper grow-bag target", "waterfeed.js",
         "    if (/\\bpeppers?\\b/i.test(label) && (!fam || fam.includes('solan'))) {",
         "    if (/\\bpepper/i.test(label)) {",
         "assert.equal(W.plantingFertility({},plan.plantings[7],plan,{asOf:'2027-06-01'}).status,'No target');"),
        ("unplanted crop reads Check due before planting date", "waterfeed.js",
         "        } else if (notPlanted) {\n          status = 'Not planted';",
         "        } else if (false) {\n          status = 'Not planted';",
         "assert.equal(W.plantingFertility({},plan.plantings[0],plan,{asOf:'2026-12-13'}).status,'Not planted');"),
        ("failed planting reads Check due instead of Ended", "waterfeed.js",
         "        if (isFailed) {\n          status = 'Ended';",
         "        if (false) {\n          status = 'Ended';",
         "assert.equal(W.plantingFertility({},plan.plantings[1],plan,{asOf:'2027-06-01'}).status,'Ended');"),
        ("open-field in-ground pepper falsely receives grow-bag drain target", "waterfeed.js",
         "      if (entry.method === 'grow_bags' && !inGrowBags) {\n        continue;\n      }",
         "      if (false) {\n        continue;\n      }",
         "assert.equal(W.cropTargetFor({},plan.plantings[3],plan),null);"),
        ("container tomato falsely receives in-ground target", "waterfeed.js",
         "      if (entry.method === 'in_ground' && isContainer) {\n        continue;\n      }",
         "      if (false) {\n        continue;\n      }",
         "assert.equal(W.cropTargetFor({},plan.plantings[2],plan),null);"),
        ("low lab nitrate is hidden when soluble salts are in range", "waterfeed.js",
         "        if (!saltsStatus || (saltsStatus === 'In range' && nitrateStatus !== 'In range')) {\n          status = nitrateStatus;\n        }",
         "        if (!saltsStatus) {\n          status = nitrateStatus;\n        }",
         "assert.equal(W.labReportStatus(midLab,plan,{asOf:'2027-07-20'}).status,'Below target');"),
        ("labReportStatus defaults to UTC day instead of farm day", "waterfeed.js",
         "    const asOf = opts.asOf || farmToday(plan, opts);\n    const year = Number(cleanDate.slice(0, 4));",
         "    const asOf = opts.asOf || new Date().toISOString().slice(0, 10);\n    const year = Number(cleanDate.slice(0, 4));",
         "Dec 16 8pm ET lab test must not be overdue"),
        ("plantingFertility defaults to UTC day instead of farm day", "waterfeed.js",
         "    const asOf = opts.asOf || farmToday(plan, opts);\n    const judgingChecks =",
         "    const asOf = opts.asOf || new Date().toISOString().slice(0, 10);\n    const judgingChecks =",
         "Dec 16 8pm ET plantingFertility hand lab check must not be overdue"),
        ("farmToday ignores plan settings.timeZone and always uses default timezone", "waterfeed.js",
         "          tz = equip.farmTimeZone(opts.timeZone || plan);",
         "          tz = equip.DEFAULT_TIME_ZONE || 'America/New_York';",
         "Dec 16 10pm PT lab test must respect plan timeZone"),
        ("a watering with no time stops groups beside other waterings", "waterfeed.js",
         "{ untimed = kind === 'run' } = {}",
         "{ untimed = false } = {}",
         "Untimed watering beside others must not throw in groups"),
        ("runSummary does not count waterings with no time in noTime", "waterfeed.js",
         "      if (!hasTime(r.at)) {\n        total.noTime++;\n      }",
         "      if (false) {\n        total.noTime++;\n      }",
         "assert.equal(W.runSummary(defaultGroups).noTime,1);"),
        ("empty-time station waterings falsely collide in byStationTime", "waterfeed.js",
         "          if (untimed && !hasTime(r.at)) continue;",
         "          if (untimed && typeof r.at !== 'string') continue;",
         "Empty-time station runs must not collide"),
        ("station watering with no time stops groups in byStationTime", "waterfeed.js",
         "          if (untimed && !hasTime(r.at)) continue;",
         "",
         "Untimed station waterings must not throw in groups"),
        ("two waterings written at the same instant with one missing id stop groups", "waterfeed.js",
         "timeKey(a.entered).localeCompare(timeKey(b.entered)) || compareIds(a.id, b.id)",
         "timeKey(a.entered).localeCompare(timeKey(b.entered)) || a.id.localeCompare(b.id)",
         "Same-instant waterings with missing id must not throw in groups"),
        ("a report with no id displaces a real report written at the same instant", "waterfeed.js",
         "    if (hasA !== hasB) {\n      return hasA ? -1 : 1;\n    }",
         "    if (false) {\n      return hasA ? -1 : 1;\n    }",
         "Real report id must stay chosen ahead of missing id"),
        ("two waterings at the same start time with one missing id stop groups", "waterfeed.js",
         "|| compareIds(a.chosen.id, b.chosen.id) || compareIds(a.id, b.id)",
         "|| a.chosen.id.localeCompare(b.chosen.id)",
         "Same-at waterings with missing id must not throw in groups"),
        ("controller join with an equidistant missing-id watering stops groups", "waterfeed.js",
         "gap(a, r) - gap(b, r) || compareIds(a.id, b.id)",
         "gap(a, r) - gap(b, r) || a.id.localeCompare(b.id)",
         "Controller join with missing-id watering must not throw"),
        # #800: zone hard maximum fields (maxMinutes, maxRuns)
        ("zoneMaxMinutes accepts runs over 240 minutes", "waterfeed.js",
         "    const n = number(raw, 'the longest run in minutes (1 to 240)', MAX_RUN_MINUTES[0], MAX_RUN_MINUTES[1]);",
         "    const n = number(raw, 'the longest run in minutes (1 to 240)', MAX_RUN_MINUTES[0], 999);",
         "assert.throws(() => W.zoneMaxMinutes(241), /longest run/);"),
        ("zoneHardMax treats unset maxMinutes as capped", "waterfeed.js",
         "    if (!maxSet) {\n      return { maxSet: false, maxMinutes: null, maxRuns: null, max: null };\n    }",
         "    if (!maxSet) {\n      return { maxSet: true, maxMinutes: 240, maxRuns: null, max: 240 };\n    }",
         "assert.deepEqual(W.zoneHardMax(legacyZone, { kind: 'out' }), { maxSet: false, maxMinutes: null, maxRuns: null, max: null });"),
        ("zoneHardMax for house zones forgets to multiply by 3 runs", "waterfeed.js",
         "    const defaultRuns = opts.kind === 'house' ? 3 : 1;",
         "    const defaultRuns = 1;",
         "assert.deepEqual(W.zoneHardMax(withLim.zones['z-old'], { kind: 'house' }), { maxSet: true, maxMinutes: 45, maxRuns: null, max: 135 });"),
        ("zoneHardMax for bag zones ignores current runsADay default when maxRuns is unset", "waterfeed.js",
         "      const effectiveRuns = maxRuns != null ? maxRuns : currentRuns;",
         "      const effectiveRuns = maxRuns;",
         "assert.deepEqual(W.zoneHardMax(bagBook.zones['z-old'], { kind: 'bags', minutesARun: 3, runsADay: 10 }), { maxSet: true, maxMinutes: 6, maxRuns: 10, max: 30 });"),
        # #760: Ended now eligibility, back-calculation, window preview, and 5-minute matching boundary
        ("canEndNow offers Ended now for Interrupted runs", "waterfeed.js",
         "    if (status !== 'Completed') {\n      return false;\n    }",
         "    if (status === 'Skipped') {\n      return false;\n    }",
         "assert.equal(W.canEndNow('Interrupted', '20'), false);"),
        ("canEndNow offers Ended now for zero minutes", "waterfeed.js",
         "    return Number.isFinite(min) && min > 0;",
         "    return Number.isFinite(min) && min >= 0;",
         "assert.equal(W.canEndNow('Completed', '0'), false);"),
        ("runStartFromEnd adds elapsed minutes instead of subtracting", "waterfeed.js",
         "    const startDate = new Date(baseEndMs - Math.round(min * 60000));",
         "    const startDate = new Date(baseEndMs + Math.round(min * 60000));",
         "assert.equal(W.runStartFromEnd('2027-06-25T16:00:37.412Z', 20), '2027-06-25T15:40:00.000Z');"),
        ("runWindow prints 12:00 pm instead of noon", "waterfeed.js",
         "    if (p.hour === 12 && p.minute === 0) {\n      return 'noon';\n    }",
         "    if (p.hour === 12 && p.minute === 0) {\n      return '12:00 pm';\n    }",
         "assert.equal(W.runWindow('2027-06-25T15:40:00.000Z', 20, ny), '11:40 am \\u2013 noon');"),
        ("runWindow omits timezone labels across a DST change", "waterfeed.js",
         "    const tzChanged = Boolean(a.tz && b.tz && a.tz !== b.tz);",
         "    const tzChanged = false;",
         "assert.equal(W.runWindow('2027-03-14T06:50:00.000Z', 20, ny), '1:50 am EST \\u2013 3:10 am EDT');"),
        ("groups widens controller matching past the five-minute window", "waterfeed.js",
         "  const NEAR = 5 * 60000, fromController = r => r.kind === 'run' && String(r.id).startsWith('hw:');",
         "  const NEAR = 30 * 60000, fromController = r => r.kind === 'run' && String(r.id).startsWith('hw:');",
         "assert.deepEqual([sNoon.started, sNoon.minutes], [2, 40]);"),
    ],
    "page": [
        ("switch, Features: the switch does not hide the tab", "waterview.js",
         "if (tab) tab.hidden = !yes;", "if (tab) tab.hidden = false;",
         "Switched off in Features, for the farm"),
        ("switch, Features: switching Water and feed off deletes its records", "app.js",
         "[{ kind: 'settings', before: state.plan.settings, after }]",
         "[{ kind: 'settings', before: state.plan.settings, after }, { kind: 'own', key: 'waterFeed', before: state.plan.lrfNext.waterFeed, after: yes ? state.plan.lrfNext.waterFeed : { ...state.plan.lrfNext.waterFeed, reports: {} } }]",
         "Switched off, the page and its lists go, and every record stays"),
        ("switch, Features: drip lines go with Water and feed", "panels.js",
         "if (!W || !r || !eng.isSoilBed(r.b) || eng.isPool(r.b)) return null;", "if (!W || !App.feature('water') || !r || !eng.isSoilBed(r.b) || eng.isPool(r.b)) return null;",
         "Switched off, a bed’s tape lines still stand"),
        ("switch, Features: a friend's farm can switch Water and feed on", "features.js",
         "if (friend && ownerOnly(key)) return false;", "",
         "Signed in to a friend’s farm"),
        ("a ticked mix is not counted as fed", "waterview.js",
         "const counted=f.feed.counted;\n    const area=", "const counted=f.feed.mixes?null:f.feed.counted;\n    const area=",
         "A ticked tank mix counts as fed with no watering logged"),
        ("a mix whose reports disagree is counted by whichever came first", "waterview.js",
         ".map(g=>({...(g.unsettled.length?{n:null,p:null,k:null}:W.nutrientTotals(Object.values(g.chosen.items))),at:", ".map(g=>({...W.nutrientTotals(Object.values(g.chosen.items)),at:",
         "A mix whose two reports disagree is not counted until it is reviewed"),
        ("the season's picture leaves the mixes out", "waterview.js",
         "      ...f.feed.rows.map(row=>({at:row.at,n:row.n}))];", "      ];",
         "The season’s picture counts the mix"),
        ("a floor typed on the card is not saved", "app.js",
         "else after.measuredSize = { v: 1, widthFt, lengthFt };", "else after.measuredSize = before.measuredSize;",
         "A garden’s floor is typed on its card"),
        ("the floor's width is saved as its length", "app.js",
         "else after.measuredSize = { v: 1, widthFt, lengthFt };", "else after.measuredSize = { v: 1, widthFt: lengthFt, lengthFt };",
         "A garden’s floor is typed on its card"),
        ("unticked, the refills stay on Tasks", "waterview.js",
         "    if (!on()) return null;\n    const due=V.tasks()", "    const due=V.tasks()",
         "Switched off, the page and its lists go"),
        ("unticked, the tab stays in the header", "waterview.js",
         "if (tab) tab.hidden = !yes;", "if (tab) tab.hidden = false;",
         "With nothing recorded and nothing said"),
        ("a plan that holds records does not show Water by itself", "waterview.js",
         "return said === '1' || (said !== '0' && hasRecords());", "return said === '1';",
         "A browser that has said neither way shows Water"),
        ("with no mix recorded, a logged watering is not counted", "waterview.js",
         "const counted=f.feed.counted;\n    const area=", "const counted=f.feed.waterings?null:f.feed.counted;\n    const area=",
         "With no tank mix recorded, the logged watering stands as the feed"),
        ("unticked, a bed's panel still leads into the garden's records", "panels.js",
         "if (g.id && App.state.plan.lrfNext?.waterFeed && root.LRFWaterView.on()) host.append(", "if (g.id && App.state.plan.lrfNext?.waterFeed) host.append(",
         "Switched off, a bed’s panel has no way in"),
        ("unticked, a refill that is due is still counted in the work to do on Tasks", "sowview.js",
         "const feedDue = isNow && root.LRFWaterView.on() ? ", "const feedDue = isNow ? ",
         "Switched off, a bed’s panel has no way in"),
        ("with Water on, the brand never steps down, and the ninth tab is out of sight on a small laptop", "main.js",
         "    top.dataset.brand = 'short';\n    if (whole()) return;\n", "    return;\n",
         "With Water on the row of ten views fits"),
        ("the brand is never in full, even where there is room", "main.js",
         "    if (whole()) return;\n    top.dataset.brand = 'short';\n", "    top.dataset.brand = 'short';\n",
         "The brand steps down only where the room asks"),
        ("the run list opens nothing", "waterview.js",
         "events.map(e=>button(gardenName(e.r.gardenId)+' · '+printed(e),()=>openRun(e),'wf-open-run'))", "events.map(e=>button(gardenName(e.r.gardenId)+' · '+printed(e),()=>{},'wf-open-run'))",
         "The run list offers the same evidence"),
        ("the Season lens says nothing of the season", "waterview.js",
         "      if(period!=='Today') content.push(summaryBoard);", "",
         "The Season lens says the season’s water and runs"),
        ("a probe with two matched checks is drawn solid instead of faint", "waterview.js",
         "      const probeCls = res.probe && res.probe.faint ? 'faint' : 'solid';",
         "      const probeCls = 'solid';",
         "Probe with two matched checks is drawn faint and gives no verdict"),
        ("undo after adding a fertility check does not restore status", "waterview.js",
         "      return save(next, old ? 'Fertility check updated' : 'Fertility check recorded');",
         "      App.state.plan.lrfNext.waterFeed = next; render(); return true;",
         "Adding a check and pressing Undo restores the planting status"),
        ("a watering with no time crashes insidePeriod on the Water page", "waterview.js",
         "    if (!W.hasTime(r.at)) {\n      return false;\n    }",
         "",
         "A watering with no time never stops Irrigation sums and Water names it"),
        ("Water omits the line naming waterings with no time", "waterview.js",
         "      const untimedNote = allRuns.noTime ? h('p.wf-note', { dataset: { hook: 'wf-untimed-runs' } }, countOf(allRuns.noTime, 'watering') + ' with no time') : null;",
         "      const untimedNote = null;",
         "A watering with no time never stops Irrigation sums and Water names it"),
        ("Garden details prints Invalid Date for a watering with no time", "waterview.js",
         "    return ok ? new Date(stamp).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'No time';",
         "    return new Date(stamp).toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });",
         "A watering with no time never stops Irrigation sums and Water names it"),
        ("saving a lab test skips Undo so a legacy move cannot be undone", "waterview.js",
         "        return save(next, (old ? 'Lab test updated · ' : 'Lab test saved · ') + label);",
         "        App.state.plan.lrfNext.waterFeed = next; render(); return true;",
         "Editing a legacy test moves it on save, and Undo takes back the saved test and its move together"),
        ("baselines board omits plain due again date for a house baseline", "waterview.js",
         "    return FULL_MONTHS[m - 1] + ' ' + d + ', ' + y;",
         "    return clean;",
         "A soil test typed once says due again next April 8"),
        ("baselines board omits paired probe reading beside soil test", "waterview.js",
         "          const pair = E.pairLabWithProbe(b, r);",
         "          const pair = null;",
         "A soil test typed once says due again next April 8"),
        ("unified lab form refuses a whole-farm water test with no garden", "waterview.js",
         "        if (!gardenSelect.value && kind !== 'water') {",
         "        if (!gardenSelect.value) {",
         "At 390 px wide the unified lab form fits without horizontal overflow and saves a whole-farm water test"),
        # #760: visible Run started at, Ended now button, preview span, midnight feed check, and DST-exact start
        ("Record watering omits the start-end window preview", "waterview.js",
         "        const span=row.status!=='Skipped' && row.elapsed>0?W.runWindow(row.at,row.elapsed):'';",
         "        const span='';",
         "Record watering shows editable start, offers Ended now only for Completed runs with duration"),
        ("Record watering keeps Run started at hidden inside collapsed details", "waterview.js",
         "      sheet('Record watering',[garden.el,zone.el,h('fieldset.wf-group',h('legend','Water applied'),meter.el,timeMethod,startRow),feedSection,collision,\n        h('details.wf-section',h('summary','Time, status and controller details'),line(status.el,planned.el),source.el),preview],'Save watering',()=>{",
         "      sheet('Record watering',[garden.el,zone.el,h('fieldset.wf-group',h('legend','Water applied'),meter.el,timeMethod),feedSection,collision,\n        h('details.wf-section',h('summary','Time, status and controller details'),startRow,line(status.el,planned.el),source.el),preview],'Save watering',()=>{",
         "Record watering shows editable start, offers Ended now only for Completed runs with duration"),
        ("Ended now drops its exact UTC instant on fall-back DST night", "waterview.js",
         "      if(endedNowIso && raw===endedNowAt) {",
         "      if(false && endedNowIso && raw===endedNowAt) {",
         "Retrospective starts stay intact, crossing midnight updates date-dependent flow and feed defaults"),
        ("crossing midnight via Ended now still assumes today's automatic feed", "waterview.js",
         "      if(!shownZone || !isCurrentStart() || at.get().slice(0,10)!==local().slice(0,10)) return null;",
         "      if(!shownZone || !isCurrentStart()) return null;",
         "Retrospective starts stay intact, crossing midnight updates date-dependent flow and feed defaults"),
        ("Ended now crossing midnight fails to refresh date-dependent flow rate", "waterview.js",
         "      if (rateLabel() != null && was) {\n        useRate.checked = true;\n      }",
         "      if (false && was) {\n        useRate.checked = true;\n      }",
         "Retrospective starts stay intact, crossing midnight updates date-dependent flow and feed defaults"),
        ("editing Actual minutes after Ended now leaves the old start time", "waterview.js",
         "    elapsed.control.addEventListener('input', syncEndedNow);",
         "    elapsed.control.addEventListener('input', refresh);",
         "Editing Actual minutes after Ended now recomputes start to match controller"),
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
    if mode == "node":
        (copy / "tests").mkdir()
        check = copy / "tests/water_feed_test.cjs"
        shutil.copy2(tests / check.name, check)
        shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
        command = ["node", str(check)]
    else:
        check = tests / "water_feed_check.py"
        command = ["python3", "-I", str(check), str(copy)]
    lines = check.read_text().splitlines()

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    for name, filename, before, after, line in selected:
        path = copy / ("css" if filename.endswith(".css") else "js") / filename
        original = path.read_text()
        places = [i for i, text in enumerate(lines, 1) if line in text]
        if original.count(before) != 1 or len(places) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            result, said = run()
        finally:
            path.write_text(original)
        if mode == "node":   # an assertion that fails stops the file: the line it names is in what was thrown
            found = result.returncode != 0 and "AssertionError" in result.stderr and f"{check}:{places[0]}:" in result.stderr
        else:                # a page line that fails is named in the result
            found = bool(said) and any(label.startswith(line) for label in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
