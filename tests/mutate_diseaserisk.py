"""Deliberate faults of js/diseaserisk.js (#1206 PR 1)."""
import json, os, shutil, subprocess, sys, tempfile
from pathlib import Path

app, work, tests, plan, repo = map(Path, sys.argv[1:6])
mode, *terms = sys.argv[6:]
H_A, H_B, EDGE = "House A 2026 expected example table", "House B 2026 May 24", "edge cases:"

faults = {"node": [
    ("Septoria summed for whole season instead of 7-day rolling", "diseaserisk.js",
     "week = daily.slice(-win);", "week = daily.slice();", H_A),
    ("Septoria counted before 35 season points", "diseaserisk.js",
     "firstSeasonPoints: setting(35,", "firstSeasonPoints: setting(15,", H_A),
    ("Septoria 5-week field gate dropped", "diseaserisk.js",
     "        if (sept.daysInField < sMinD) {", "        if (false) {", EDGE),
    ("No rule yet turned into Low", "diseaserisk.js",
     "name: o.name, level: 'No rule yet', tone: 'none'",
     "name: o.name, level: 'Low', tone: 'ok'", H_A),
    ("No reading turned into Low", "diseaserisk.js",
     "if (weatherState === 'no-reading') {\n      return { level: 'No reading', tone: 'none' };",
     "if (weatherState === 'no-reading') {\n      return { level: 'Low', tone: 'ok' };", EDGE),
    ("half-missing quiet night called Low", "diseaserisk.js",
     "maxMissingShare: setting(0.5,", "maxMissingShare: setting(1.1,", EDGE),
    ("powdery mildew moved on night step", "diseaserisk.js",
     "stepEffect: stepSim ? stepNoMove('Weekly look', o.stepMsg) : null,",
     "stepEffect: stepSim ? { applied: true, moved: true, beforeLevel: 'Weekly look', afterLevel: 'Low', beforeFigure: null, afterFigure: null, sentence: o.stepMsg } : null,", H_A),
    ("cucumber downy fires High when none near", "diseaserisk.js",
     "level: 'Weather suits it, none near', tone: 'near'",
     "level: 'High', tone: 'bad'", H_B),
    ("leaf mold 2-week High threshold raised past 10.2", "diseaserisk.js",
     "highAvgDampHoursPerDay: setting(10,", "highAvgDampHoursPerDay: setting(15,", H_A),
    ("gray mold 55-75 F window narrowed to 55-62 F", "diseaserisk.js",
     "tempRangeF: setting([55, 75],", "tempRangeF: setting([55, 62],", H_A),
    ("finished-day cache ignored in loadHistory", "diseaserisk.js",
     "if (cache && finished) {\n        const hit = cache.get(",
     "if (false && cache && finished) {\n        const hit = cache.get(", "finished-day device cache"),
    ("Septoria: a night not read counts as a dry one", "diseaserisk.js",
     "const gap = read && !s.halfMissing ? 0 : Math.max(0, most - points);", "const gap = 0;", "nights not read are gaps"),
    ("Septoria: any number of unread nights leaves the season's count standing", "diseaserisk.js",
     "maxUnreadSeasonShare: setting(0.05,", "maxUnreadSeasonShare: setting(1,", "nights not read are gaps"),
    ("a silent night kept as measured dry", "diseaserisk.js",
     "const ifRead = v => (notRead ? null : v);\n", "const ifRead = v => v;\n", "nights not read are gaps"),
    ("the five-night run stopped by an unread night says nothing", "diseaserisk.js",
     "stoppedAtUnread: stood(d) && unknown(dayMap.get(d)) ? d : null,", "stoppedAtUnread: null,", "nights not read are gaps"),
    ("leaf mold: the nights before planting counted", "diseaserisk.js",
     "const stood = d => !isIsoDate(planted) || d >= planted;", "const stood = () => true;", "the leaf mold line"),
    ("leaf mold: said every night of a spell", "diseaserisk.js",
     "alertDue: active && (streak - bar) %", "alertDue: active && 0 * (streak - bar) %", "the leaf mold line"),
    ("House A tested on its id and name joined together", "diseaserisk.js",
     ".some(v => /(^|[\\s-])house[\\s-]*a$|^a$/i.test(String(v || '').trim()));",
     ".length > 0 && /^(house\\s*a|a|g-house-a)$/i.test(`${houseId} ${houseName}`);", "House A leaf mold by garden id"),
    ("leaf mold sentence picked from the level, not the figure", "diseaserisk.js",
     "`${lmSt === 'suits' ? 'Two damp weeks", "`${lmLv.level === 'High' ? 'Two damp weeks", "House A leaf mold by garden id"),
    ("a kept day used again for other options", "diseaserisk.js",
     "(basis === undefined || p.basis === basis)", "true", "a finished day is kept for the options"),
    ("the humidity shift left out of what a kept day rests on", "diseaserisk.js",
     "o.dayF, finite(cfg.rhShiftPct) ? cfg.rhShiftPct : 0].join('|')", "o.dayF].join('|')", "a finished day is kept for the options"),
    ("the leaf offsets left out of what a kept day rests on", "diseaserisk.js",
     "o.duskF, o.nightF, o.sunriseWarmingF, o.sunriseFlatF, o.dayF, finite", "finite", "a finished day is kept for the options"),
]}

if mode == "list":
    print(json.dumps({k: len(v) for k, v in faults.items()}))
    sys.exit()
sel = [f for f in faults[mode] if not terms or any(t.lower() in f[0].lower() for t in terms)]
sel = sel[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(sel)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=work) as tmp:
    cp = Path(tmp) / "app"
    shutil.copytree(app, cp)
    (cp / "tests").mkdir()
    chk = cp / "tests" / "diseaserisk_test.cjs"
    shutil.copy2(tests / chk.name, chk)
    def run():
        r = subprocess.run(["node", str(chk), str(cp), str(plan), str(repo)], capture_output=True, text=True, timeout=600)
        last = (r.stdout.strip().splitlines() or [""])[-1]
        try: return r, json.loads(last[last.index("{"):])
        except Exception: return r, None
    base, said = run()
    if base.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("Baseline failed: " + (base.stderr or base.stdout)[-400:])
    for name, fn, before, after, line in sel:
        p = cp / "js" / fn
        orig = p.read_text()
        if orig.count(before) != 1:
            broken.append(name); print("BROKEN", name, flush=True); continue
        p.write_text(orig.replace(before, after))
        try: r, out = run()
        finally: p.write_text(orig)
        ok = bool(out and any(f["name"].startswith(line) for f in out.get("failed", [])))
        (caught if ok else missed).append(name)
        print("caught" if ok else "MISSED", name, flush=True)
        if not ok: print((r.stderr or r.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(sel), "caught": len(caught), "missed": missed, "broken": broken}))
