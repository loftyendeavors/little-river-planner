"""Deliberate faults for a bed's year (#1388, js/bedyear.js): what stands in a bed on a day, what comes after, whether its ground is open,
its week, and the farm's fullest day. Each is put into a copy of the app's scripts, and a line of bedyear_test.cjs that passed with no
fault in it must fail.
usage: python3 -I mutate_bedyear.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
BY = "js/bedyear.js"
NODE = [
 # what stands
 ("a crop is picked from its first day to its last, gaps and all", BY, "x.windows.some(([a, b]) => a <= d && d <= b)", "!!x.first && x.first <= d && d < x.last"),
 ("grown is counted from the first pick back a day", BY, "E.dayDiff(d, x.from) / whole", "E.dayDiff(d, x.from) / (whole + 1)"),
 ("the next date after the first pick is still the first", BY, "x.first && d < x.first ? {", "x.first && d <= x.first ? {"),
 ("the last pick is not said on its own day", BY, "x.last && d <= x.last ?", "x.last && d < x.last ?"),
 ("only one planting of a shared bed is given", BY, "crops: here.map(x => asOf(x, d))", "crops: here.slice(0, 1).map(x => asOf(x, d))"),
 # open ground
 ("two crops are enough", BY, "const AT_LEAST = 3;", "const AT_LEAST = 2;"),
 ("four crops are asked for", BY, "const AT_LEAST = 3;", "const AT_LEAST = 4;"),
 ("any opening will do", BY, "&& ++n >= AT_LEAST) break;", ") { n = AT_LEAST; break; }"),
 ("half a bed counts as open", BY, "if (o.whole) whole.set(", "if (o) whole.set("),
 ("a field stays open past the first fall frost", BY, "frost && frost < o.to ? frost : o.to", "frost && frost < o.to ? o.to : o.to"),
 ("a house closes at the frost too", BY, "eng.envOf(o.bed) === 'field' && frost", "frost"),
 ("a bed with nothing planned is not open", BY, "S.openings(eng, { empty: true })", "S.openings(eng, {})"),
 ("the first opening of the year is always the one said", BY, "find(o => o.from <= d && d <= o.to)", "find(o => d <= o.to)"),
 ("a farm with one crop has no open ground", BY, "mine.length >= AT_LEAST ? mine : S.candidates(eng, false)", "mine.length ? mine : S.candidates(eng, false)"),
 ("a farm with no crop has no open ground", BY, "mine.length >= AT_LEAST ? mine : S.candidates(eng, false)", "mine"),
 # what comes after
 ("what goes in today comes after today", BY, "filter(x => x.from > d && x.p.established", "filter(x => x.from >= d && x.p.established"),
 ("the crop in the other half is passed over", BY, "const d = dayOf(day), next = planted(bedId).filter(x => x.from > d", "const d = dayOf(day), next = planted(bedId).filter(x => x.from > Math.max(d, ...standing(bedId, d).map(y => y.through))"),
 ("open ground before the next crop is not said", BY, "if (room && !(next.length && next[0].from <= room.from))", "if (room && !next.length)"),
 ("open ground is said before a crop that comes first", BY, "if (room && !(next.length && next[0].from <= room.from))", "if (room)"),
 ("only one of the crops going in that day is named", BY, "next.filter(x => +x.from === +next[0].from)", "next.slice(0, 1)"),
 ("an established stand comes after", BY, "x.from > d && x.p.established !== true)", "x.from > d)"),
 # the year
 ("crops that share the bed are steps of their own", BY, "if (step && x.from <= step.to) {", "if (step && x.from < step.from) {"),
 ("a step ends with its first crop", BY, "if (x.through > step.to) step.to = x.through;", ""),
 ("crops that never meet share a step", BY, "if (step && x.from <= step.to) {", "if (step && x.from <= E.addDays(step.to, 40)) {"),
 ("crops that share the bed for one day are two steps", BY, "if (step && x.from <= step.to) {", "if (step && x.from < step.to) {"),
 ("a step runs on through the turnover days", BY, "steps.push({ open: false, from: x.from, to: x.through,", "steps.push({ open: false, from: x.from, to: E.addDays(x.through === Infinity ? DEC31 : x.through, 3),"),
 ("a tower cut and planted the same day holds both that day", BY, "through = eng.shownThrough(p, r)", "through = eng.standsThrough(p, r)"),
 ("a crop set out behind the frost is said to go in", BY, "if (through < from) continue;", ""),
 ("open ground is left out of the year", BY, "for (const o of openIn(bedId)) steps.push({", "for (const o of []) steps.push({"),
 ("open ground stands at the end, out of order", BY, "return steps.sort((a, b) => a.from - b.from);", "return steps;"),
 ("a stand is there once a season", BY, "const key = eng.standKey(x.p) || x.p.id", "const key = x.p.id"),
 # the week
 ("a week has eight days", BY, "end = E.addDays(d, 6)", "end = E.addDays(d, 7)"),
 ("a week has six days", BY, "end = E.addDays(d, 6)", "end = E.addDays(d, 5)"),
 ("a crop picked on one day is two jobs", BY, "if (x.last && +x.last !== +x.first) put(", "if (x.last) put("),
 ("last picks are not in the week", BY, "put(x, 'last', x.last);", "put(x, 'last', null);"),
 ("an established stand goes in", BY, "if (x.p.established !== true) put(x, 'in', x.from);", "put(x, 'in', x.from);"),
 ("the first planted is named, not the first due", BY, "list.sort((a, b) => a.on - b.on ||", "list.sort((a, b) => 0 * (a.on - b.on) ||"),
 ("the job named is counted among the rest", BY, "more: list.length - 1", "more: list.length"),
 # the fullest day
 ("a bed half planted counts whole", BY, "here.reduce((sum, x) => sum + x.r.len, 0)) : 0, ripe", "eng.capOf(b)) : 0, ripe"),
 ("ground booked twice counts twice", BY, "Math.min(eng.capOf(b), here.reduce((sum, x) => sum + x.r.len, 0))", "here.reduce((sum, x) => sum + x.r.len, 0)"),
 ("the picking does not settle a tie", BY, " || (more > -1e-6 && picking[k] > picking[best])", ""),
 ("a crop is counted a day past its last", BY, "changes.add(at(E.addDays(x.through, 1)))", "changes.add(at(E.addDays(x.through, 2)))"),
 ("an empty farm has a fullest day", BY, "if (!any) return null;", ""),
 # how it is asked
 ("the hour of a day counts", BY, "d instanceof Date ? new Date(d.getFullYear(), d.getMonth(), d.getDate())", "d instanceof Date ? d"),
 ("a new plan is answered from the old one", BY, "let reader = readers.get(eng);", "let reader = readers.get(E) || readers.set(E, read(eng)).get(E);"),
 ("reading ahead never ends", BY, "return ahead >= pieces.length;", "return ahead > pieces.length;"),
]
if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)
faults = NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-bedyear"
caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    # bedyear_test.cjs reads only the app's scripts
    shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "bedyear_test.cjs"), str(copy), str(plan)]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=600).stdout
    except subprocess.TimeoutExpired:
        out = "timed out"
    try:
        d = json.loads(out[out.rfind('{"passed"'):])
        names = [str(x.get("name") if isinstance(x, dict) else x) for x in d["failed"]]
        ran = True
    except Exception:
        names = []
        ran = False
        print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    # a check that only stops has named no line: that is not a catch
    names = [n for n in names if n != "the test ran to its end"]
    if name is None:
        if not ran:
            print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        elif names:
            print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
        already = set(names) if ran else None
        continue
    fails = len(names)
    names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
