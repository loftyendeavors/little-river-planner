"""Deliberate faults for E2c part 2: something a crop sells first picked days before the crop's own days to harvest, and a cane stand
by its age (js/engine.js, js/forecast.js). Each is put into a copy of the app folder, and a line of early_young_test.cjs that passed
with no fault in it must fail.
usage: python3 -I mutate_early.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]     env FROM=, TO= to run a part,
OLD= the scripts of the build before (early_young_test.cjs compares with them)
node: seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
old = os.environ.get("OLD") or str(Path(os.environ.get("LRF_WORK", "/tmp/lrf-work")) / "old" / "js")
EN, FC, TH, PN, CD, HV, AP, MP = "js/engine.js", "js/forecast.js", "js/things.js", "js/panels.js", "js/card.js", "js/harvestview.js", "js/app.js", "js/map.js"
NODE = [
 # days before
 ("days before are not read", EN, "before: from !== 'harvest' ? wholeDays(x.before) : null,", "before: null,"),
 ("a thing packed from the harvest is picked early too", EN, "before: from !== 'harvest' ? wholeDays(x.before) : null,", "before: wholeDays(x.before),"),
 ("days before that are no whole number are read", EN, "before: from !== 'harvest' ? wholeDays(x.before) : null,", "before: from !== 'harvest' && +x.before ? +x.before : null,"),
 ("a thing is picked early before its planting is in its bed", EN, "Math.max(0, Math.min(t.before, dayDiff(r.first, r.field) - 1))", "t.before"),
 ("a planting not picked at all is picked early", EN, "t && t.before && r && r.harvestDays > 0 ?", "t && t.before && r ?"),
 ("the early days are not counted in a thing's days", EN, "there = pickedDays(r, t.pattern) + ahead,", "there = pickedDays(r, t.pattern),"),
 ("On demand spreads its total over the days it had before", EN, "nominal = t.days || Math.max(1, r.expectedHarvestDays + ahead),", "nominal = t.days || Math.max(1, r.expectedHarvestDays),"),
 ("the early picking starts on the crop's own first picking", EN, "start = ahead ? addDays(r.first, -ahead) : r.first;", "start = r.first;"),
 ("an early thing's own days are counted from the crop's first picking", EN, "last: addDays(start, Math.max(0,", "last: addDays(r.first, Math.max(0,"),
 ("the part does not say how many days early", EN, "...(ahead ? { ahead } : {}),", ""),
 ("the forecast picks a thing only on the crop's own days", FC, "if (y.first || eng.pickedOn(r, d)) picked.push(i);", "if (eng.pickedOn(r, d)) picked.push(i);"),
 ("the forecast does not carry the days early", FC, "...(y.ahead ? { ahead: y.ahead } : {}),", ""),
 ("a stand grown for a thing since taken away leaves the bed's things out of its earliest year", EN, "list.filter(t => t.from === 'bed' && (!g || g === t.id));", "list.filter(t => t.from === 'bed' && (!p.gives || p.gives === t.id));"),
 ("a stand's earliest year takes a bed thing where its place has a thing of its own", EN, "const early = there ? [there] : g === 'first'", "const early = there ? list.filter(t => t.from === 'bed' || t === there) : g === 'first'"),
 ("soldOf reads a word that names no thing in force as the planting being for the crop alone", EN, "return thingsOf(p.cropId).some(t => t.counts && t.from === 'bed' && t.id === g) ? g : null;", "return thingsOf(p.cropId).some(t => t.counts && t.from === 'bed' && t.id === g) ? g : 'first';"),
 ("an early picking is not among the planting's notes", EN, "if (!x.asked) continue;", "continue;"),
 ("a planting in its bed fewer days than the days before says nothing", EN, "out.push({ k: 'pick', t: x.ahead === x.asked ?", "out.push({ k: 'pick', t: true ?"),
 ("none can apply is not said among the notes", EN, ": `${x.name}: ${x.asked} days early asked; none can apply: it goes into its bed ${d2s(r.field)} and is first picked with ${r.c.name} on ${d2s(x.first)}.` });", ": '' });"),
 ("the notes name no day it goes into its bed", EN, "${x.ahead} of the ${x.asked} days early asked: it goes into its bed ${d2s(r.field)}.`", "${x.ahead} of the ${x.asked} days early asked: it goes into its bed the day before.`"),
 ("a part does not keep the days asked", EN, "...(t.before && r.harvestDays > 0 ? { asked: t.before } : {}),", ""),
 ("a stand picked before it is planted is counted as mature", EN, "if (y > at) return { year: y, season: 0, share: 0, at };", "if (y > at) return null;"),
 ("the bed is picking from a part picked before its stand is planted", EN, "x && x.units > 0 && !(x.age && !(x.age.share > 0))", "x && (x.units > 0 || !!x.age)"),
 ("a part that gets nothing opens a picking window", EN, "x && x.units > 0 && !(x.age && !(x.age.share > 0))", "x && !(x.age && !(x.age.share > 0))"),
 ("the picking windows run across a gap between two parts", EN, "if (last && +a <= +addDays(last[1], 1)) {", "if (last) {"),
 # a young stand
 ("a part picked early is aged to its crop's days to harvest, not to its own first picking", EN, "const age = y.age ? standAge(p, r, start.getFullYear()) : null,", "const age = y.age,"),
 ("a stand's year is not read", EN, "const age = own || liveTray ? null : standAge(p, r),", "const age = null,"),
 ("a planting's own yield is cut by its age", EN, "const age = own || liveTray ? null : standAge(p, r),", "const age = liveTray ? null : standAge(p, r),"),
 ("a crop that is not perennial is cut by a year", EN, "|| at == null || !isPerennial(r.c)) return null;", "|| at == null) return null;"),
 ("a year after the season is read as a young stand", EN, "if (y > at) return { year: y, season: 0, share: 0, at };", "if (false) return { year: y, season: 0, share: 0, at };"),
 ("a stand is counted from the year after it is planted", EN, "const season = Math.min(3, at - y + 1),", "const season = Math.min(3, at - y),"),
 ("the third year is counted as the second", EN, "const season = Math.min(3, at - y + 1),", "const season = Math.min(2, at - y + 1),"),
 ("his share does not replace the published one", EN, "value: m != null ? m : fallback,", "value: fallback != null ? fallback : m,"),
 ("the published share for the year after is another", EN, "{ name: /raspberr/i, shares: [0, 80],", "{ name: /raspberr/i, shares: [0, 70],"),
 ("a crop with no published figure gives nothing in its first year", EN, "share: cell && cell.value != null ? cell.value : 100, at };", "share: cell && cell.value != null ? cell.value : 0, at };"),
 ("a share out of 0 to 100 is read", EN, "+n >= 0 && +n <= 100 ? +n : null;", "+n >= 0 ? +n : null;"),
 ("the card is not given a perennial crop's shares", EN, "if (!c || !isPerennial(c) || c.micro || isCoverCrop(c)) return null;", "if (!c || c.micro || isCoverCrop(c)) return null;"),
 ("a stand that gives nothing yet is counted as having no yield", FC, "if (y.set && y.age && !(y.age.share > 0)) continue;", ""),
 ("the forecast does not carry a young stand's season", FC, "...(y.age && y.age.season < 3 ? { age: y.age } : {})", ""),
 ("a young stand is not among its notes", EN, "if (y && y.age && y.age.season < 3) out.push({ k: 'stand',", "if (false) out.push({ k: 'stand',"),
 ("a thing of a young stand is not cut", EN, "const age = y.age ? standAge(p, r, start.getFullYear()) : null, young = age ? age.share / 100 : 1;", "const age = y.age ? standAge(p, r, start.getFullYear()) : null, young = 1;"),
]
if mode == "list": print(json.dumps({"node": len(NODE)})); sys.exit(0)
faults = NODE
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / ("mutant-early-" + mode); caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "early_young_test.cjs"), str(copy), str(plan), old]
    try: out = subprocess.run(cmd, capture_output=True, text=True, timeout=600).stdout
    except subprocess.TimeoutExpired: out = "timed out"
    try: d = json.loads(out[out.rfind('{"passed"'):]); names = [str(x.get("name") if isinstance(x, dict) else x) for x in d["failed"]]; ran = True
    except Exception: names = []; ran = False; print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    if name is None:
        if not ran: print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        elif names: print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
        already = set(names) if ran else None
        continue
    fails = len(names); names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
