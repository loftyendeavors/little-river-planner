"""Deliberate faults for a harvest recorded with nothing ticked (js/engine.js, harvestedOn). Each is put into a copy of the app folder, and a
case of picked_sown_test.cjs that passed with no fault in it must fail.
usage: python3 -I mutate_picked_sown.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
E, L, W, S = "js/engine.js", "js/seedlib.js", "js/week.js", "js/succession.js"
NODE = [
 ("no harvest is ever found", E, "return picks.get(p.id) || null;", "return null;"),
 ("the last picking is taken for the first", E, "!(picks.get(x.plantingId) <= x.date)", "!(picks.get(x.plantingId) >= x.date)"),
 ("every planting counts as picked once one is", E, "return picks.get(p.id) || null;", "return [...picks.values()][0] || null;"),
 ("a skipped sowing stays skipped once picked", E, "doneOf(p, k)) && !harvestedOn(p);", "doneOf(p, k));"),
 ("the earlier jobs stay open", W, " || (picked && AFTER[st.kind].includes('harvest'))", ""),
 ("a pick closes pulling out and moving out too", W, "(picked && AFTER[st.kind].includes('harvest'))", "picked"),
 ("the sowing's own line stays open", L, "sown: SOWN_KINDS.some(k => doneDate(p, k)) || !!engine.harvestedOn(p), uses", "sown: SOWN_KINDS.some(k => doneDate(p, k)), uses"),
 ("a potting up put off stays on the list", W, "pot.delayedFrom && !picked", "pot.delayedFrom"),
 ("its seed is still to sow", L, "done[k]) || !!engine.harvestedOn(p);", "done[k]);"),
 ("Successions still holds its seed back", S, "done[k]) || !!eng.harvestedOn(p);", "done[k]);"),
]
if mode == "list": print(json.dumps({"node": len(NODE)})); sys.exit(0)
faults = [f for f in NODE if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-picked-sown"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
def run():
    cmd = ["node", str(tests / "picked_sown_test.cjs"), str(copy), str(plan)]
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
print(json.dumps({"set": "picked-sown", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
