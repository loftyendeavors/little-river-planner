"""Deliberate faults for a sowing stopped part-way (js/seedlib.js, sowPart). Each is put into a copy of the app folder, and a case of
sow_part_test.cjs that passed with no fault in it must fail.
usage: python3 -I mutate_sowpart.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
S, L, E, W, M, C = "js/sowing.js", "js/seedlib.js", "js/engine.js", "js/week.js", "js/merge.js", "js/crewcopy.js"
NODE = [
 ("a part taken back still counts", S, "x.action === 'part' && !back.has(x.part)", "x.action === 'part'"),
 ("the rest takes the whole sowing's seed again", L, "const prior = part + uses.reduce(", "const prior = uses.reduce("),
 ("Seeds still has all of it to sow", L, "const left = begun ? (failed ? 0 : Math.max(", "const left = false ? (failed ? 0 : Math.max("),
 ("marked failed, the rest is still to sow", L, "if (sown || failed) continue;", "if (sown) continue;"),
 ("a finished sowing's seed leaves its parts out", L, "u.batchId === last.sowingReview.batchId || isPart(u)).concat(again)", "u.batchId === last.sowingReview.batchId).concat(again)"),
 ("the rest can be sown before the part", L, "if (last && date < last.date) throw", "if (false) throw"),
 ("a part can be more than is left", L, "if (quantity > s.estimate) throw", "if (false) throw"),
 ("the first part doesn't say where in the tray it stands", L, "if (place) entry.traySlot = place;", ""),
 ("a part taken back leaves its seed off the lot", L, "returnSeed(inventory, mine, last.part, ctx), workflow", "{ lib: inventory, returned: 0, lost: 0 }, workflow"),
 ("Undo takes the first part and not the last", L, "engine.partsSown(p).pop() : null;", "engine.partsSown(p).shift() : null;"),
 ("found to be another variety, only the last part is put right", L, "const lines = [...(engine.partsSown ? engine.partsSown(p) : []), line],", "const lines = [line],"),
 ("finished on a later day, it moves to that day's trays", E, "return part ? part.date : doneOf(p, 'sow'); };", "return doneOf(p, 'sow') || (part ? part.date : null); };"),
 ("put off once begun, it leaves its tray", E, "if (part && isIsoDay(part.planned)) return s2d(part.planned);", ""),
 ("a variety for two beds, stopped a day late, is laid out as two", E, "Math.max(0, dayDiff(sow, s2d(part.planned)))", "0"),
 ("a variety for two beds, put off once begun, is laid out as two", E, "addDays(field, -dayDiff(now, s2d(part.planned))) : field;", "field : field;"),
 ("a potted variety for two beds is laid out as two", E, ", potUpDate: dayText(potUpPlanned(at)) };", " };"),
 ("what was sown before it is packed onto other rows", E, "lines.size > 1 && !stopped && ", "lines.size > 1 && "),
 ("a begun sowing can be skipped", W, "if (day != null && kind === 'sow' && E.partsSown(p).length) throw", "if (false) throw"),
 ("a part is recorded as the whole sowing", W, "if (input && input.part && kind === 'sow') return", "if (false) return"),
 ("Undo finds nothing to take back", W, "if (!was && kind === 'sow' && E.partsSown(p).length) return", "if (false) return"),
 ("a part dropped by the join is not said", M, "(part || back || !sameJob(jm, js))) said(", "(back || !sameJob(jm, js))) said("),
 ("a part taken back that the other device went on from is dropped without a word", M, "(part || back || ", "(part || "),
 ("a variety sown to a row can be swapped for another", "js/swap.js", "(s.sown || s.begun)", "s.sown"),
 ("Successions counts seed that is in the tray as still to come off the shelf", "js/succession.js", "Math.max(0, (r.seeds || 0) - part)", "(r.seeds || 0)"),
 ("begun on one device and skipped on the other, it is not a job", W, " && !(st.kind === 'sow' && E.partsSown(p).length)", ""),
 ("a helper's phone is not told how much is in", C, "previousActual rec sown who", "previousActual rec who"),
]
if mode == "list": print(json.dumps({"node": len(NODE)})); sys.exit(0)
faults = [f for f in NODE if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-sowpart"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
def run():
    cmd = ["node", str(tests / "sow_part_test.cjs"), str(copy), str(plan), str(tests / "farm/data/inventory.json")]
    out = subprocess.run(cmd, capture_output=True, text=True, timeout=300).stdout
    try: return json.loads(out.strip().splitlines()[-1])["failed"]
    except Exception: return None
base = run()
if base != []: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
caught, missed, broken = [], [], []
for name, rel, was, new in faults:
    f = copy / rel; text = f.read_text(encoding="utf-8")
    if text.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", text.count(was), flush=True); continue
    f.write_text(text.replace(was, new), encoding="utf-8")
    said = run(); f.write_text(text, encoding="utf-8")
    (caught if said else missed).append(name); print("caught" if said else "MISSED", name, "::", json.dumps(said)[:160], flush=True)
print(json.dumps({"set": "sowpart", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
