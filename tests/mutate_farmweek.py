"""Deliberate faults of a house's week (#493): each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_farmweek.py <app> <work> <tests> <plan.json> list | node [words…]

The week gathered from the plan (js/farmweek.js) and the rules it rests on in js/farmcore.js and js/waterfeed.js, by
farmweek_test.cjs and, for farmcore.js's own lines, farmcore_test.cjs. A fault names the first words of the line that has to fail.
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
        ("an old plan steers on past a walk made since", "farmweek.js",
         " || (was && walk && weekOfWalk(walk) > was.week)", "", "a plan kept weeks ago"),
        ("a house set by hand is let go by a later walk", "farmweek.js",
         "if (mode === 'hand') return { state: { ...state, lastCheckin }, last: null };", "", "a plan kept weeks ago"),
        ("a job tapped is a walk", "farmweek.js",
         "date, read: read.length > 0,", "date, read: true,", "a job tapped or a squeeze alone"),
        ("a past squeeze is a walk", "farmweek.js",
         "kept.past.filter(w => w.read).at(-1)", "kept.past.at(-1)", "a job tapped or a squeeze alone"),
        ("a walk with no plants read counts as one in the week's plan", "farmcore.js",
         "if (plantsRead(read.plants, u.climate.occupants)) state.lastCheckin", "state.lastCheckin", "a job tapped or a squeeze alone"),
        ("a bed of no known size is left out of the ground", "farmweek.js",
         "return areas.length && areas.every(a => a > 0) ?", "return areas.some(a => a > 0) ?", "a bed whose size is not known"),
        ("a disputed watering is counted as it was first written", "farmweek.js",
         "!group.workConflict && group.chosen.status", "group.chosen.status", "one watering said to be skipped"),
        ("inches are given over a disputed week", "farmweek.js",
         "inches: !whole || inches.includes(null)", "inches: inches.includes(null)", "one watering said to be skipped"),
        ("a house the model does not steer loses its valves", "farmweek.js",
         "valves: linesFor(), notKnown", "valves: [], notKnown", "a house of crops the model does not steer"),
        ("a squeeze takes the day the plants were read", "farmcore.js",
         "date: x.date || checkin.date", "date: checkin.date", "a squeeze keeps its own day"),
        ("a lab test taken since the walk changes the week", "farmweek.js",
         "const seen = asOf(book, day, farmDay);", "const seen = asOf(book, date, farmDay);", "a lab test sampled after the walk"),
        ("a plan kept without its state stops every house", "farmweek.js",
         "(was && was.intent.state) || {}", "was ? was.intent.state : {}", "one record that does not read"),
        ("a time that does not read stops every house", "farmweek.js",
         "      } catch { return null; }", "      } catch (e) { throw e; }", "one record that does not read"),
        ("the tank's day is the day in London", "farmweek.js",
         "const named = farmDay(since);", "const named = since && since.slice(0, 10);", "a tank named late in the evening"),
        ("a plan kept later in the week is shown on Monday", "farmweek.js",
         "farmDay(rec.intent.at) > date", "false", "a plan kept later in the week"),
        ("the week slides with the day asked", "farmweek.js",
         "const day = walked ? kept.walk.date : date;", "const day = date;", "asked on Saturday"),
        ("only the last walk of the week is read", "farmweek.js",
         "const walkOf = wk => joined(walks.filter(w => weekOfWalk(w) === wk));", "const walkOf = wk => joined(walks.filter(w => weekOfWalk(w) === wk).slice(-1));", "a problem added two days after"),
        ("a walk not made yet is read", "farmweek.js",
         ".filter(w => w.date <= date).map", ".map", "a walk made after the day asked"),
        ("the variety is not taken from the plan", "farmweek.js",
         "entries: c.entries.map(named)", "entries: c.entries", "a reading that does not name its variety"),
        ("a problem's variety is not taken from the plan", "farmweek.js",
         "problems: c.problems.map(named)", "problems: c.problems", "what it gives is what the map"),
        ("a planting with two marked plants counts twice", "farmcore.js",
         "w: x.w / list.filter(y => y.id === x.id).length", "w: x.w", "two marked plants of one planting"),
        ("the week before is not read", "farmweek.js",
         "const state = (was && was.intent.state) || {};", "const state = {};", "thin heads two weeks running"),
        ("whether the lever worked is not asked", "farmweek.js",
         "answered: F.answered(line, kept.read)", "answered: null", "thin heads two weeks running"),
        ("not known moves to the next lever", "farmcore.js",
         "if (last.answered !== false) return last.lever;", "if (last.answered) return last.lever;", "a missed walk holds last week's lever"),
        ("the old lean comes back after two missed walks", "farmweek.js",
         "if (missed === 2 ||", "if (missed === 9 ||", "after two missed walks"),
        ("a walk whose plan was not kept is no walk", "farmweek.js",
         "[state.lastCheckin, walk && walk.date]", "[state.lastCheckin]", "a walk whose plan was never kept"),
        ("a past week keeps the reading it was given", "farmweek.js",
         "        if (!read) return rec;", "        if (!read || rec.read) return rec;", "the season's lines read each walk"),
        ("last week's answers are not read", "farmweek.js",
         "lastAnswers: answersOf(lastWalk)", "lastAnswers: []", "a job answered"),
        ("topping done on an earlier crop counts for this one", "farmweek.js",
         " && w.date >= addDays(day, -daysIn(j.crop))", "", "a job answered"),
        ("an overdue lab test is not asked for", "farmweek.js",
         "labOverdue: lab.checkDue", "labOverdue: false", "a lab test of the week"),
        ("a lab test not taken yet is read", "farmweek.js",
         "labReports: until(W.labReports(book)),", "labReports: W.labReports(book),", "a lab test of the week"),
        ("a pre-season lab test is judged", "farmweek.js",
         "r.dueOn && !r.preSeason && finite", "r.dueOn && finite", "a lab test of the week"),
        ("the probe's factor is upside down", "farmweek.js",
         "x.report.solubleSalts / x.probe.ec", "x.probe.ec / x.report.solubleSalts", "a probe is corrected"),
        ("two lab tests are enough to correct a probe", "farmweek.js",
         "if (pairs.length < Q.MIN_PROBE_MATCH_CHECKS) return null;", "if (pairs.length < 2) return null;", "a probe is corrected"),
        ("a factor that swings is used", "farmweek.js",
         "/ Math.min(...factors) > SWING", "/ Math.min(...factors) > 99", "a probe is corrected"),
        ("one of two probes stands for the house", "farmweek.js",
         "probes.length === 1 ?", "probes.length ?", "two probes in a house"),
        ("an old probe reading speaks for now", "farmweek.js",
         "fromDay: addDays(day, 1 - SAME_WEEK), ", "", "two probes in a house"),
        ("a proposed zone is given a valve", "farmweek.js",
         "units.zones.filter(z => !z.proposed)", "units.zones.filter(z => z)", "each valve of House B"),
        ("a run's day is the day in London", "farmweek.js",
         "const dayOf = group => farmDay(timeOf(group));", "const dayOf = group => timeOf(group)?.slice(0, 10);", "a valve's last week"),
        ("a run's hour is the hour in London", "farmweek.js",
         "new Intl.DateTimeFormat('en-GB', { timeZone,", "new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC',", "a valve's last week"),
        ("another valve's runs are counted", "farmweek.js",
         "runs.filter(group => group.chosen.zoneId === zoneId)", "runs", "a valve's last week"),
        ("no watering kept reads as no run", "farmweek.js",
         "    if (!mine.length && !noTime) return null;\n", "", "no watering kept"),
        ("gallons not known are left out of the sum", "farmweek.js",
         "const whole = !sum.unknown && !apart;", "const whole = true;", "no watering kept"),
        ("inches not known are left out of the sum", "farmweek.js",
         "!whole || inches.includes(null) ? null", "!whole ? null", "a bed whose size is not known"),
        ("a hold is said of every valve", "farmweek.js",
         "c.module === 'water' && c.unitId === zone.id", "c.module === 'water'", "a soggy squeeze"),
        ("a valve with a hold reads as scheduled", "farmweek.js",
         "changes.length ? 'proposed' : 'as scheduled'", "'as scheduled'", "a soggy squeeze"),
        ("a valve's flow is read an hour as a minute", "farmweek.js",
         "W.inchesOver(flow.gpm * 60, area)", "W.inchesOver(flow.gpm, area)", "a dry squeeze"),
        ("the tank's ratio is not read", "farmweek.js",
         "ratio: tank ? tank.ratio : null", "ratio: null", "a valve says the ratio"),
        ("water is counted over beds with nothing in them", "waterfeed.js",
         "on.beds.filter(x => x.gpm > 0).map", "on.beds.map", "where a house has a tape chosen"),
        ("the measured floor is not read", "waterfeed.js",
         "['tunnel', 'greenhouse'].includes(garden.type) && floor > 0", "false", "inches are over the bed's share"),
        ("an injector shared is not said", "farmweek.js",
         "    shareFeed(Object.values(out.valves).flat());\n", "", "two valves on one injector"),
        ("a full house the model does not steer is called empty", "farmweek.js",
         "if (here.length && !here.some(o => o.crop)) return", "if (false) return", "a house of crops the model does not steer"),
        ("a forecast not given is not named", "farmweek.js",
         "forecast: !opts.forecast, lab:", "forecast: false, lab:", "a forecast is used where"),
        ("a figure read back long ago stands for now", "farmweek.js",
         "on <= date && on > addDays(date, -SAME_WEEK)", "on <= date", "the air targets Houses read back"),
        ("a row that is no reading stops every house", "farmweek.js",
         ".filter(([, row]) => isRow(row))", "", "a row of a walk that is no reading"),
        ("a squeeze that is no reading takes a good one's place", "farmweek.js",
         "soil: rowsOf('soil')", "soil: walk.soil || {}", "a row of a walk that is no reading"),
        ("a problem that is no reading takes a good one's place", "farmweek.js",
         "problems: rowsOf('problems')", "problems: walk.problems || {}", "a row of a walk that is no reading"),
        ("an answer that is no reading stops every house", "farmweek.js",
         "jobs: rowsOf('jobs')", "jobs: walk.jobs || {}", "a row of a walk that is no reading"),
        ("a crop the model does not steer makes a walk", "farmcore.js",
         "o => o.crop && o.plantingId === e.plantingId", "o => o.plantingId === e.plantingId", "a walk on which only a crop"),
        ("what is not known has a test of its own for a walk", "farmweek.js",
         "const read = F.plantsRead(Object.values(plants), F.units(eng, walk.gardenId, walk.date, links).climate.occupants);", "const read = Object.keys(plants).length > 0;", "a walk on which only a crop"),
        ("a run with no readable time is left out uncounted", "farmweek.js",
         "!(farmDay(group.reports[0].entered) < from)).length;", "!(farmDay(group.reports[0].entered) < from)).length * 0;", "a watering whose time does not read"),
        ("sums are given as whole over a run with no readable time", "farmweek.js",
         "const apart = sum.disputed + noTime;", "const apart = sum.disputed;", "a watering whose time does not read"),
        ("a run with no readable time is counted in weeks after it was written down", "farmweek.js",
         " && !(farmDay(group.reports[0].entered) < from)", "", "a watering whose time does not read"),
        ("a run with no readable time is put in the week it was written down", "farmweek.js",
         "!(farmDay(group.reports[0].entered) < from)", "farmDay(group.reports[0].entered) >= from && farmDay(group.reports[0].entered) <= to", "a watering whose time does not read"),
        ("the time another report gives is not read", "farmweek.js",
         "[group.chosen, ...group.reports].map", "[group.chosen].map", "a watering whose first report"),
        ("a steer held over a missed walk names no crop", "farmcore.js",
         "named(leaning)", "named(plant)", "digest: a steer names"),
        ("a steer names every crop of the house", "farmcore.js",
         "named(leaning)", "named(week.leans)", "digest: a steer names"),
        ("a pace held over a missed walk names no crop", "farmcore.js",
         "week.leans.length === 1 ? week.leans : []", "[]", "digest: a steer names"),
        ("a pace names every crop of the house", "farmcore.js",
         "named(paced)", "named(week.leans)", "digest: a steer names"),
        ("a crop read on its pace is said to be slow", "farmcore.js",
         "paceRead.filter(x => x.pace === (week.pace > 0 ? 'slow' : 'fast'))", "paceRead", "digest: of two crops read"),
        ("a pace names the crops that run the other way", "farmcore.js",
         "x.pace === (week.pace > 0 ? 'slow' : 'fast')", "x.pace === (week.pace > 0 ? 'fast' : 'slow')", "digest: of two crops read"),
        ("a pace held over a missed walk is said of every crop", "farmcore.js",
         "week.leans.length === 1 ? week.leans : []", "week.leans", "digest: of two crops read"),
        ("the time in a report turned down is not read", "farmweek.js",
         "[group.chosen, ...group.reports].map", "[group.chosen, ...group.pending].map", "a watering whose first report"),
        ("the first writing is taken from the reports still open alone", "farmweek.js",
         "group.reports[0].entered", "group.pending[0].entered", "a watering whose first report"),
        ("a sample already taken is asked for again", "farmcore.js",
         "const labWhy = !hasCrop || ending || input.labSince ? null", "const labWhy = !hasCrop || ending ? null", "an unchecked probe reading high"),
        ("an overdue test is asked for again once one is taken", "farmweek.js",
         "lab.checkDue && !since.length", "lab.checkDue", "which tests settle an overdue one"),
        ("only a test with a salts figure settles an overdue one", "farmweek.js",
         "lab.checkDue && !since.length", "lab.checkDue && !saltsSince", "which tests settle an overdue one"),
        ("the root-zone line asks for a test already taken", "farmcore.js",
         "(input.labSince ? `Go by the SME test taken ${input.labSince} before acting.` : 'Confirm with an SME test before acting.')", "'Confirm with an SME test before acting.'", "an unchecked probe reading high"),
        ("a sample taken later than the day asked counts", "farmweek.js",
         "r.date > day && r.date <= date);", "r.date > day);", "once a sample taken since"),
        ("a sample taken before the walk counts as taken since", "farmweek.js",
         "r.dueOn && r.date > day && r.date <= date", "r.dueOn && r.date <= date", "once a sample taken since"),
        ("a lab report with no salts figure answers for an unchecked probe", "farmweek.js",
         "since.find(r => finite(r.solubleSalts) && ", "since.find(r => ", "a test with no salts figure leaves"),
        ("a test of ground still unplanted answers for an unchecked probe", "farmweek.js",
         " && !ofBareGround(eng, gardenId, r, links)", "", "a test of beds with nothing planted"),
        ("a pre-season test of a winter crop's bed is passed over", "farmweek.js",
         "return !F.units(eng, gardenId, report.date, links).climate.occupants.some(o => beds.includes(o.bedId));", "return true;", "a test of beds with nothing planted"),
        ("a lab report on no real day answers for the sample", "farmweek.js",
         "r => r.dueOn && r.date > day", "r => r.date > day", "which tests settle an overdue one"),
        ("another house's lab test answers for the sample", "farmweek.js",
         "return reports.filter(r => r.dueOn &&", "return W.labReports(book).filter(r => r.date.length === 10 &&", "which tests settle an overdue one"),
        ("a pre-season sample does not count as taken", "farmweek.js",
         "r => r.dueOn && r.date > day", "r => r.dueOn && !r.preSeason && r.date > day", "which tests settle an overdue one"),
        ("a row that is no watering stops every house", "waterfeed.js",
         "filter(r=>r && r.kind===kind", "filter(r=>r.kind===kind", "a watering with no time or no note"),
        ("a watering with no note of when it was written down stops every house", "waterfeed.js",
         "timeKey(a.entered).localeCompare(timeKey(b.entered))", "a.entered.localeCompare(b.entered)", "a watering with no time or no note"),
        ("a watering with no time stops every house", "farmweek.js",
         "W.groups(book, 'run', { untimed: true })", "W.groups(book, 'run')", "a watering with no time or no note"),
        ("a clock's run with no time stops every house", "waterfeed.js",
         "if (untimed && typeof r.at !== 'string') continue;", "", "a watering with no time or no note"),
        ("a report with no note of when it was written down is put first", "waterfeed.js",
         "String(time || 'none')", "String(time || '')", "a watering told twice"),
        ("a walk on no real day stops every house", "walklog.js",
         " && A.dayOf(w.date)", "", "a walk on a day that is no day"),
        ("bed.media is ignored when reading a bed's method", "farmcore.js",
         "if (BED_MEDIA.includes(media)) {\n      return media;\n    }", "if (false) {\n      return media;\n    }", "House B beds 1–3 marked as grow bags"),
        ("container beds lose their media value in methodOf", "farmcore.js",
         "const BED_MEDIA = ['soil', 'bag', 'container'];", "const BED_MEDIA = ['soil', 'bag'];", "methodOf reads bed.media first"),
        ("house link method is dropped when bed.media is absent", "farmcore.js",
         "    if (BED_MEDIA.includes(linked)) {\n      return linked;\n    }", "    if (false) {\n      return linked;\n    }", "methodOf reads bed.media first"),
        ("container beds drop the soil levers fallback in weekPlan", "farmcore.js",
         "PROFILES[o.crop].levers[o.method] || PROFILES[o.crop].levers.soil", "PROFILES[o.crop].levers[o.method]", "methodOf reads bed.media first"),
        ("towers and nursery benches get a probe status", "farmcore.js",
         "    if (noProbeSpace(bed, opts)) {\n      return { state: 'none', label: PROBE_STATES.none, method: null, ready: false };\n    }", "    if (false) {\n      return { state: 'none', label: PROBE_STATES.none, method: null, ready: false };\n    }", "probeState (#309 carried into #450)"),
        ("a bed with no probe stops saying No probe", "farmcore.js",
         "const PROBE_STATES = { none: null, 'no-probe': 'No probe', learning: 'Learning', ready: null };", "const PROBE_STATES = { none: null, 'no-probe': null, learning: 'Learning', ready: null };", "probeState (#309 carried into #450)"),
        ("a new probe placement skips Learning before a full day", "farmcore.js",
         "    if (!hasFullDay) {\n      return { state: 'learning', label: PROBE_STATES.learning, method, ready: false };\n    }", "    if (false) {\n      return { state: 'learning', label: PROBE_STATES.learning, method, ready: false };\n    }", "probeState (#309 carried into #450)"),
        ("readings from before the probe moved count toward its full day", "farmcore.js",
         "        if (Number.isFinite(startMs) && ms < startMs) {\n          continue;\n        }", "        if (false) {\n          continue;\n        }", "probeState (#309 carried into #450)"),
        ("a placement under 24 h skips Learning when daily rows exist", "farmcore.js",
         "    if (Number.isFinite(startMs) && Number.isFinite(capMs) && !isBareAsOf && (capMs - startMs) < minHours * 3600000) {\n      return { state: 'learning', label: PROBE_STATES.learning, method, ready: false };\n    }", "    if (false) {\n      return { state: 'learning', label: PROBE_STATES.learning, method, ready: false };\n    }", "probeState (#309 carried into #450)"),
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
    checks = [copy / "tests" / name for name in ("farmweek_test.cjs", "farmcore_test.cjs")]
    for check in checks:
        shutil.copy2(tests / check.name, check)

    def run(check):
        result = subprocess.run(["node", str(check), str(copy), str(plan)], capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    for check in checks:
        baseline, said = run(check)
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
            ran = [run(check) for check in checks]
        finally:
            path.write_text(original)
        found = any(f["name"].startswith(line) for _, said in ran if said for f in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print("".join((result.stderr or result.stdout)[-500:] for result, _ in ran), flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
