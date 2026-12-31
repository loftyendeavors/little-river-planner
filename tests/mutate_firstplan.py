"""Deliberate faults of a new farm's first plan. Each is put into a copy of the app folder, and the line named beside it must fail: of
firstplan_test.cjs (node: the days, the beds, what waits and the names) or of firstplan_check.py (page: the crops, the plan and the first job).
usage: python3 -I mutate_firstplan.py <app> <scratch> <tests-dir> [node | page | list] [words…]     env FROM=, TO= to run a part
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "node"; words = [w.lower() for w in sys.argv[5:]]
P, C, S, K = "js/firstplan.js", "js/farmcrops.js", "js/farmsetup.js", "js/commoncrops.js"
FAULTS = [
 ("a day that is past is taken", P, "const t = S.firstDay(eng, o, crop, null, today);", "const t = S.firstDay(eng, o, crop, null, '2027-01-01');", "begun in July"),
 ("a crop picked the year after goes in", P, "t.ok && t.r.harvestDays > 0 && t.r.last.getFullYear() === +eng.plan.settings.year", "t.ok", "begun in"),
 ("the ground goes to whatever was named first", P, "a.turn - b.turn || ", "", "pumpkins"),
 ("warm crops have the field first", P, "houses: warm && crop.method === 'TP'", "houses: false", "the example"),
 ("the tunnel opens no sooner than the field", P, "const ahead = garden.type === 'field' ? 0 : garden.frostOffset || 0;", "const ahead = 0;", "the example"),
 ("a bed that has a planting is used again", P, "(all || !eng.plantingsIn(o.bed.id).length)", "true", "not counted"),
 ("more beds are given than the ground has", P, "        if (fits(placed, room)) return true;\n", "        return true;\n", "more beds than there are"),
 ("a crop pushed out for want of a bed is not named", P, "    for (const row of rows) if (!placed.includes(row)) left.push({ ...pickOut(row), why: WHY.full });\n", "", "more crops than beds"),
 ("a crop takes the only ground another has", P, "          if (fits(waiting, room)) {", "          if (true) {", "makes way"),
 ("one crop has all it wants before the next has two", P, "        if (fits(placed, room)) return true;", "        if (fits(placed, room)) { while (row.want < most(row) && (row.want++, fits(placed, room))); if (!fits(placed, room)) row.want--; return true; }", "two have two each"),
 ("a crop that stands for years is planted as a season's", P, "    if (crop.perennial) return WHY.years;\n", "", "raspberries"),
 ("garlic goes in in spring", P, "return days(crop) >= LONG ? WHY.long : '';", "return '';", "garlic"),
 ("a crop the grower keeps is added again", P, " || (common && mine.find(c => plainName(c.name) === plainName(common.name)))", "", "by that name"),
 ("a crop's plural is taken for another crop", P, ".replace(/s$/, '').replace(/e$/, '')", "", "calls Shallot"),
 ("a crop left out leaves its record", P, "asked.filter(c => c.record && use.has(c.id))", "asked.filter(c => c.record)", "leaves no record"),
 ("the second sowing goes in unasked", P, "again && offer ?", "offer ?", "said yes"),
 ("a crop picked with no known end opens its bed", P, " && !mine.get(o.after.p.cropId).open", "", "opens no bed"),
 ("celery root is read as celery", P, "[4, 3, 2, 1].find", "[1, 2, 3, 4].find", "by its own name"),
 ("what is no crop is swallowed", P, "lost.push(part.trim());", ";", "said back"),
 ("what is raised in trays is set out with no sowing", P, "      if (r.sow) add(r.sow, 'tray', r.c);\n", "", "trays first"),
 ("strawberries are sown in the beds", P, " || r.c.method === 'TP' ? 'set'", " ? 'set'", "set out, not sown"),
]
PAGE = [
 ("a crop that waits can be pressed", C, "return why ? h('div.np-first-tile'", "return false ? h('div.np-first-tile'", "can't be pressed"),
 ("a pasted list is only searched for", C, "      e.preventDefault();\n      take(text);", "", "pasted list"),
 ("the crops are forgotten when the setup is left", C, "      if (chosen.length) root.localStorage.setItem(KEPT, JSON.stringify(chosen));\n      else ", "      ", "still chosen"),
 ("the plan is planted without its yes", C, "    draft = work();\n    const { rows,", "    draft = work(); if (draft.plantings.length && !App.state.plan.plantings.length) App.commit('x', draft.plantings.map(after => ({ before: null, after })));\n    const { rows,", "nothing in the plan yet"),
 ("a bed more is given where none is open", C, "most: r.more ? null : r.count", "most: null", "no more to give"),
 ("the second sowing said yes to is left behind", C, "again: again === 'yes' });", "again: false });", "one yes plants it"),
 ("Undo leaves the first job standing", S, "else if (step === 'job' && Crops.undone())", "else if (false)", "walk ("),
 ("Undo loses the crops", C, "      if (was) ({ chosen, counts, again } = was);\n", "", "walk ("),
 ("what Scout says is of the plan before", C, "    draft = work();\n    const { rows,", "    const old = draft || {}; draft = work(); draft.offer = old.offer;\n    const { rows,", "is of the plan on the page"),
 ("the sample's gardens open the later steps", S, "const laid = started() && gardens().length > 0;", "const laid = gardens().length > 0;", "before there is a farm"),
 ("beds that are all planted are said to be too late", C, "full ? 'Every bed has a planting.' : ", "", "a planting in every bed"),
 ("the picture stays in the year before", C, "at && at.getFullYear() === year ? at : null", "at", "a day of that year"),
 ("a picking with no known end is over in a day", C, " || endless(r) ? 'pick'", " ? 'pick'", "no known end"),
 ("a phone's first job has no Undo", S, "step === 'job' ? key('Undo'", "false ? key('Undo'", "changed ("),
 ("Today does not say the crops are next", S, "(gardens().length && !unplanned())", "gardens().length", "left ("),
 ("Undo of a second first plan stands still", C, "p => !was || was.ids.includes(p.id)", "() => true", "second first plan"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in (PAGE if mode == "page" else FAULTS) if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / f"mutant-firstplan-{mode}-{os.environ.get('FROM', '0')}"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (P, C, S, K)}
def run():
    ask = [sys.executable, "-I", str(tests / "firstplan_check.py"), str(copy), str(copy) + "-shots"] if mode == "page" else ["node", str(tests / "firstplan_test.cjs"), str(copy), str(tests)]
    out = subprocess.run(ask, capture_output=True, text=True, timeout=400)
    try: return json.loads(out.stdout.strip().splitlines()[-1])
    except Exception: return None
base = run()
if not base or base["failed"]: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
caught, missed, broken = [], [], []
for name, file, was, new, line in faults:
    text = originals[file]
    if text.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", text.count(was), flush=True); continue
    (copy / file).write_text(text.replace(was, new), encoding="utf-8")
    said = run(); found = bool(said) and any(line in f for f in said["failed"])
    (caught if found else missed).append(name); print("caught" if found else "MISSED", name, "" if found else json.dumps(said), flush=True)
    (copy / file).write_text(text, encoding="utf-8")
print(json.dumps({"set": "firstplan", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
