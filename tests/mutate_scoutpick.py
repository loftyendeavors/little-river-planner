"""Deliberate faults for the picking said to Scout: what an answer is taken for (js/picktalk.js), and what she asks and saves (js/scoutpick.js, and its
part of js/scoutguide.js and js/harvestpage.js). Each is put into a copy of the app folder, and the check must then fail.
usage: python3 -I mutate_scoutpick.py <app> <scratch> <tests-dir> [node | page | list] [words…]     env FROM=, TO= to run a part
  node  against picktalk_test.cjs (under a second each)
  page  against the part "picks" of river_check.py (about half a minute each)
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "node"; words = [w.lower() for w in sys.argv[5:]]
TALK, PICK, GUIDE, SHEET, STYLE = "js/picktalk.js", "js/scoutpick.js", "js/scoutguide.js", "js/harvestpage.js", "css/page-harvest.css"
NODE = [
 ("a word nobody knows is passed over", TALK, "got.rest.every(w => nothing(w) || (w === 'all' && got.n === x.need))", "true"),
 ("all 30 of 20 is 30", TALK, "(w === 'all' && got.n === x.need)", "w === 'all'"),
 ("all but three is all", TALK, "w === 'all' || unit.has(w) || nothing(w)", "true"),
 ("of two amounts the last one counts", TALK, "if (n !== null) return null;", ""),
 ("twelve and a half is twelve", TALK, "        n += more[0];\n", ""),
 ("half of it is half a pound", TALK, "if (!isUnit(list[i++])) return null;", "if (isUnit(list[i])) i++;"),
 ("half a bunch is recorded", TALK, "(!F.counted(x.unit) || Number.isInteger(got.n))", "true"),
 ("a minus is dropped", TALK, " || /(?:^|\\s)[-−–]\\s*\\d/.test(text)", ""),
 ("another day than one she knows is today", TALK, "days.length > 1 || date === 'invalid'", "days.length > 1"),
 ("the day is lost", TALK, "{ count: figure(got.n), date, ...yes }", "{ count: figure(got.n), date: '', ...yes }"),
 ("the day isn't said back", TALK, "picked ${when ? when + ' ' : ''}in", "picked in"),
 ("what is left isn't told", TALK, "left > 0 ?", "left < 0 ?"),
]
PAGE = [
 ("an amount is saved before it is said back", GUIDE, "return heardOf(n, a.date, asked);\n      if (!run.sure ||", "return save(a.date || '', null, n);\n      if (!run.sure ||"),
 ("a bare yes is all of it", GUIDE, "if (!run.sure || !a.yes) return miss();", "if (!run.sure) return save('', null, run.view.all);"),
 ("a press on all of it saves at once", GUIDE, "(a.all || (!run.sure && pressed) ? run.view.all : null);", "null; if (!run.sure && pressed) return save('', null, run.view.all);"),
 ("all of it is a yes to the smaller amount she said back", GUIDE, "a.count ?? (a.all || (!run.sure && pressed) ? run.view.all : null);", "a.count ?? (!run.sure && (a.all || pressed) ? run.view.all : null); if (a.all) a.yes = true;"),
 ("another amount loses the day", GUIDE, "const date = day || run.sure?.date || '';", "const date = day || '';"),
 ("a refused day leaves the amount up for today", GUIDE, "if (count != null && !view.back) askOf(count, '');", "if (count != null) askOf(count, '');"),
 ("pickings stand last", GUIDE, "list.splice(i < 0 ? list.length : i, 0, pick);", "list.push(pick);"),
 ("a day that hasn't come is saved", PICK, "if (date > today)", "if (false)"),
 ("last week's picking is counted for this delivery", PICK, "if (date < got.week[0])", "if (false)"),
 ("the day said is lost", PICK, "Sheet.write(x, n, date)", "Sheet.write(x, n)"),
 ("what was picked meanwhile is passed over", PICK, "sig: JSON.stringify([got.day, x.need, x.have, x.plantings.map(p => [p.p.id, p.ripe])])", "sig: ''"),
 ("a delivery days off is asked for", PICK, "const AHEAD = 2;", "const AHEAD = 9;"),
 ("the page's own day is asked for", SHEET, "listOf(next ? dayOf(told.days, '') : dayOf(told.days), told)", "listOf(dayOf(told.days), told)"),
 ("her bar covers the key that records", STYLE, "padding-bottom: 80px;", "padding-bottom: 12px;"),
]
if mode == "list": print(json.dumps({"node": len(NODE), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in (PAGE if mode == "page" else NODE) if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / f"mutant-scoutpick-{mode}{os.environ.get('FROM', '')}"; caught, missed, broken = [], [], []
def run():
    """The lines that fail, or None when the check gives no result."""
    cmd = ["node", str(tests / "picktalk_test.cjs"), str(copy)] if mode != "page" else ["python3", "-I", str(tests / "river_check.py"), str(copy), "picks"]
    try: out = subprocess.run(cmd, capture_output=True, text=True, timeout=300).stdout
    except subprocess.TimeoutExpired: return None
    try: return json.loads(out[out.rfind('{"passed"'):])["failed"]
    except Exception: return None
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
base = run()
if base is None or base: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
for name, rel, was, new in faults:
    f = copy / rel; s = f.read_text(encoding="utf-8")
    if s.count(was) != 1: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
    f.write_text(s.replace(was, new), encoding="utf-8"); said = run(); f.write_text(s, encoding="utf-8")
    (caught if said else missed).append(name)
    print(("caught " if said else "MISSED ") + name + " :: " + ("; ".join(said[:2])[:160] if said else "no result" if said is None else "nothing failed"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
