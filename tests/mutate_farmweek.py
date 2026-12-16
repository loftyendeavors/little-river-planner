"""Deliberate faults of a house's week (#493): each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_farmweek.py <app> <work> <tests> <plan.json> list | node [words…]

The week gathered from the plan (js/farmweek.js) and the rules it rests on in js/farmcore.js and js/waterfeed.js, by
farmweek_test.cjs. A fault names the first words of the line that has to fail.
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
         "kept.past.filter(w => plantsRead(eng, w)).at(-1)", "kept.past.at(-1)", "a job tapped or a squeeze alone"),
        ("a walk with no plants read counts as one in the week's plan", "farmcore.js",
         "if (read.plants.some(p => p.crop)) state.lastCheckin", "state.lastCheckin", "a job tapped or a squeeze alone"),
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
         "const walkOf = wk => joined(eng, walks.filter(w => weekOfWalk(w) === wk));", "const walkOf = wk => joined(eng, walks.filter(w => weekOfWalk(w) === wk).slice(-1));", "a problem added two days after"),
        ("a walk not made yet is read", "farmweek.js",
         ".filter(w => w.date <= date);", ";", "a walk made after the day asked"),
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
         "const dayOf = group => farmDay(group.chosen.at);", "const dayOf = group => group.chosen.at.slice(0, 10);", "a valve's last week"),
        ("a run's hour is the hour in London", "farmweek.js",
         "new Intl.DateTimeFormat('en-GB', { timeZone,", "new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC',", "a valve's last week"),
        ("another valve's runs are counted", "farmweek.js",
         "group.chosen.zoneId === zoneId && ", "", "a valve's last week"),
        ("no watering kept reads as no run", "farmweek.js",
         "    if (!mine.length) return null;\n", "", "no watering kept"),
        ("gallons not known are left out of the sum", "farmweek.js",
         "const whole = !sum.unknown && !sum.disputed;", "const whole = true;", "no watering kept"),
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
    check = copy / "tests/farmweek_test.cjs"
    shutil.copy2(tests / check.name, check)
    command = ["node", str(check), str(copy), str(plan)]

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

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
            result, said = run()
        finally:
            path.write_text(original)
        found = bool(said) and any(f["name"].startswith(line) for f in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
