"""Deliberate faults for the plants that went in and for taking back one recorded sowing (#784, #787). Each is put into a copy of the app
folder, and a case of setout_test.cjs (node) or setout_check.py (page) that passed with no fault in it must fail.
usage: python3 -I mutate_setout.py <app> <scratch> <tests-dir> <plan.json> [node | page | list] [words…]
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
E, W, F, SV, TD, C, B, G = "js/engine.js", "js/week.js", "js/forecast.js", "js/sowview.js", "js/today.js", "js/card.js", "js/bedrow.js", "js/scoutguide.js"
NODE = [
 ("the forecast goes by the plan whatever went in", E, "const went = setOut(p),", "const went = null,"),
 ("none set out counts as a full stand", E, "Number.isInteger(n) && n >= 0 ? n : null", "Number.isInteger(n) && n > 0 ? n : null"),
 ("a crop counted by the foot follows the plants", E, "count = stood != null ? stood : basis !== 'plant' ? r.len : r.plants;", "count = went != null ? went : basis !== 'plant' ? r.len : r.plants;"),
 ("a count outlives the planting out it was made for", E, "const n = doneOf(p, 'field') ? (lastWorkRecord(p, 'field') || {}).plants : null;", "const n = ((p.workflow || {}).history || []).map(x => x.plants).filter(x => x != null).pop();"),
 ("none set out still gives a crop counted by the foot its yield", E, "basis === 'plant' || went === 0 ? went : null", "basis === 'plant' ? went : null"),
 ("none set out is listed as a crop with no yield", F, "if (y.stood === 0) continue;", ""),
 ("a part of a plant is taken", W, "if (!Number.isInteger(plants) || plants < 0)", "if (!(plants >= 0))"),
 ("a count is taken for any job", W, "if (kind !== 'field' || !canCount(engine, p))", "if (false)"),
 ("the planned number is kept as a count", W, "return plants === Math.round(engine.calc(p).plants) ? null : plants;", "return plants;"),
 ("the count is not kept with the record", W, "history.push({ ...history.pop(), plants });", ""),
 ("a count put right loses the day's own moment", W, "...line, ...(n == null ? {} : { plants: n }), corrected: true }", "...line, at: ctx.now, date: ctx.today, ...(n == null ? {} : { plants: n }), corrected: true }"),
 ("back at the planned number the old count stays", W, "...line, ...(n == null ? {} : { plants: n }), corrected", "...line, ...(n == null ? (before == null ? {} : { plants: before }) : { plants: n }), corrected"),
 ("records with no moment are taken for one press", W, "press = at && out.find(x => x.at === at);", "press = out.find(x => x.at === at);"),
 ("two presses are taken for one", W, "press = at && out.find(x => x.at === at);", "press = out[0];"),
]
PAGE = [
 ("the bed's number is not what is recorded", SV, "return t.items().map(i => ({ ...i, plants: seedQty[i.id] }));", "return t.items();"),
 ("a group's counts all go to its first planting", SV, "plants: seedQty[i.id] }));", "plants: Object.values(seedQty)[0] }));"),
 ("a finger that scrolls leaves its number behind", B, "if (hold) put(hold.was);", ""),
 ("the bed stops between two plants of a rank", B, "all = Math.ceil(planned / rows);", "all = planned / rows * 60;"),
 ("words can stand as a count", B, "input.addEventListener('blur', draw);", ""),
 ("opening More empties the bed's answer", SV, "if (t && t.sow) ui.adjust = null; render();", "ui.adjust = null; render();"),
 ("Scout saves a number without asking", G, "    askOf(n, date);\n    put('');", "    askOf(n, date);\n    save(date, null, n);"),
 ("Scout forgets the number at the yes", G, "a.date ? null : run.sure, run.sure?.count);", "a.date ? null : run.sure);"),
 ("Scout takes another bed's number", G, "(a.of ?? planned) !== planned || ", ""),
 ("a number put right loses the day", G, "const date = day || run.sure?.date || '';", "const date = day || '';"),
 ("a refused day leaves the bed short of its question", G, "if (count != null) askOf(count, '');", ""),
 ("all of them, put right, can't be saved", G, "count === view.planned ? null : count", "count"),
 ("yes to all of them is taken for a part", G, "&& !all && !(run", "&& !(run"),
 ("yes with her number is asked again", G, "if (!(a.yes && asked && n === run.sure?.count))", "if (true)"),
 ("a job's forecast leaves out what else the crop sells", "js/cardkit.js", "parts = y && (e.soldOf(p, r, y) || [y]);", "parts = y && [y];"),
 ("the last hand on a job stands on every line of it", "js/crewtoday.js", "filter(m => !press || press.items.some(i => i.id === m.p.id))", "filter(() => true)"),
 ("a word she doesn't know is passed over", G, "if (rest.some(w => !SOME.has(w)) || ", "if ("),
 ("the finished job doesn't say how many", TD, "some = went ? `${num(went.n)} of ${num(went.of)} plants` : '';", "some = '';"),
 ("the card's key changes nothing", C, ", x = App.recountPlants(p.id, n);", ", x = null;"),
 ("two presses stand on one line", SV, "return list.length < 2 ? null : list.map", "return list.length ? null : list.map"),
 ("one line's Undo takes both back", SV, "items = items || madeItems(t);", "items = madeItems(t);"),
 ("with no line named, the first press goes back", SV, "(r.at > x ? r.at : x), '')", "(!x || r.at < x ? r.at : x), '')"),
]
if mode == "list": print(json.dumps({"node": len(NODE), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in (PAGE if mode == "page" else NODE) if not words or any(w in f[0].lower() for w in words)]
copy = scratch / f"mutant-setout-{mode}"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
def run():
    cmd = ["node", str(tests / "setout_test.cjs"), str(copy), str(plan), str(tests / "farm/data/inventory.json")] if mode == "node" else [sys.executable, "-I", str(tests / "setout_check.py"), str(copy), str(scratch / "setout-shots")]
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
print(json.dumps({"set": "setout", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
