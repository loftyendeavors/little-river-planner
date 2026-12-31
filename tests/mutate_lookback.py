"""Deliberate faults of Look Back (js/lookback.js). Each is put into a copy of the app folder, and the line of lookback_test.cjs named beside it must fail.
usage: python3 -I mutate_lookback.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
L = "js/lookback.js"
FAULTS = [
 ("a week is good from three quarters on", L, "GOOD = 1 - OFF", "GOOD = 0.75", "17 lb of 20 is a good week"),
 ("one good week of four is enough", L, "MOST = 0.8", "MOST = 0.25", "promise two weeks ahead"),
 ("the farthest good distance counts, whatever lies nearer", L, "while (good < LEADS && held[good] >= MOST * n[good] - EPS) good++;", "for (let k = 0; k < LEADS; k++) if (held[k] >= MOST * n[k] - EPS) good = k + 1;", "past a distance that did not hold"),
 ("a week nobody wrote down is one with nothing picked", L, "const known = got.has(key) || own === 0", "const known = true", "nobody wrote down"),
 ("nothing left to pick is a week nobody wrote down", L, "got.has(key) || own === 0", "got.has(key)", "nothing was picked"),
 ("a thin record is judged", L, " && told.length >= HEARD * (told.length + missing) - EPS", "", "less than two thirds"),
 ("two weeks are enough", L, "n.every(x => x >= STEADY)", "n.every(x => x >= 2)", "too few to go by"),
 ("a week no record reached says 0", L, "[ahead]) || 0 : null)", "[ahead]) || 0 : 0)", "a week less"),
 ("one distance off is the yield", L, "off.every((x, k) => x", "off.some((x, k) => x", "promise two weeks ahead"),
 ("a forecast of nothing is a good one", L, " && !surprise(w, k)", "", "never said anything of"),
 ("a bad end after good weeks is the yield", L, " && 2 * gave[k].filter(w => way * (w.picked - w.said[k]) >= OFF * w.said[k] - EPS).length > gave[k].length", "", "two good weeks, then half"),
 ("cleared beds are a wrong yield", L, "l.filter(w => w.picked > 0)", "l", "cleared after one light week"),
 ("a part switched off is held against the forecast", L, "!day || made > day || shift(week, 1) <= day", "true", "switched off on August 4"),
 ("a part back on is held against the forecast", L, " || wasOff ?", " ?", "off in the week of August 2"),
 ("a small amount was not forecast", L, "w.picked - w.said[k] >= LEAST", "w.picked >= LEAST", "1.8 lb forecast"),
 ("a crop packed two ways has a wrong yield", L, "const wrong = !row.split && ", "const wrong = ", "packed two ways"),
 ("the week in hand is judged", L, "shift(key, 1) <= today", "key <= today", "until it is over"),
 ("the farm's own table is counted", L, "inYear(x) && F.pickUse(eng, x) === 'commercial'", "inYear(x)", "own table"),
 ("a crop whose beds all failed is dropped", L, "&& lost.has(cropId)) rows", "&& false) rows", "failed before their first picking"),
 ("a crop taken out of the plan is judged", L, "&& crop && lost.has(cropId)", "&& crop", "taken out of the plan"),
 ("a sale taken back counts", L, "!x.gone && !x.held", "!x.held", "14 lb sold"),
 ("the first day is before the third week", L, "shift(due[STEADY - 1].key, 1)", "due[0].key", "three weeks picked by August 2"),
 ("records are said to reach a week too soon", L, "shift(records[0].week, LEADS)", "records[0].week", "seven weeks on to July 19"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / f"mutant-lookback"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (L,)}
def run():
    ask = ["node", str(tests / "lookback_test.cjs"), str(copy), str(plan)]
    out = subprocess.run(ask, capture_output=True, text=True, timeout=240)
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
print(json.dumps({"set": "lookback", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
