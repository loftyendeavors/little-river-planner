"""Fifteen deliberate faults for the crop card (#1123). Each is put into a copy of the app folder, and a line of its check that
passed with no fault in it must fail: cropcard_test.cjs for the rules, cropcard_check.py for the card.
usage: python3 -I mutate_cropcard.py <app> <scratch> <tests-dir> <plan.json> [all | list] [words…]     env FROM=, TO= to run a part
all: a few seconds for each of the nine on the rules, about two minutes for each of the six on the card.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "all"; words = [w.lower() for w in sys.argv[6:]]
FAULTS = [
 ("seed short takes nothing off for earlier sowings of the same seed", "node", "js/seedlib.js", "const short = trim6(s.estimate - Math.max(0, held.onHand - taken));", "const short = trim6(s.estimate - Math.max(0, held.onHand));"),
 ("the sentence reader takes a sentence it only reads part of", "node", "js/cardsay.js", "const whole = (words, pattern) => words.match(new RegExp('^(?:' + pattern + ')$'));", "const whole = (words, pattern) => words.match(new RegExp('(?:' + pattern + ')'));"),
 ("what follows is moved past everything moved so far, not only what is in its ground", "node", "js/cardkit.js", "const through = Math.max(...inWay.map(c => +c.through));", "const through = Math.max(...inWay.map(c => +c.through), ...among.plan.plantings.map(q => +among.occupancyThrough(q, among.calc(q))));"),
 ("what follows is offered without the whole bed being checked", "node", "js/cardkit.js", "if (!who.length || root.LRFRails.refusal(e, bedWith(bed.map(q => moved.get(q.id) || q)), [...moved.keys()])) return null;", "if (!who.length) return null;"),
 ("a planting grown for a crop's second thing shows the first thing's amount and price", "node", "js/cardkit.js", "parts = y && (e.soldOf(p, r, y) || [y]);", "parts = y && [y];"),
 ("a spacing its share of the rows cannot stand on is taken, and it has the whole bed", "node", "js/cardkit.js", "return !!(q.bedLayout && was && was.layout && is && !is.layout);", "return false;"),
 ("a planting recorded in is offered another day by a sentence", "node", "js/cardscout.js", "return why ? { say: `${why}.` } : { change: { date: E.d2s(date) }, label: 'Change date' };", "return { change: { date: E.d2s(date) }, label: 'Change date' };"),
 ("a typed date is always in the plan's year", "node", "js/cardscout.js", "near = [year - 1, year + 1].find(y => away(y) <= NEW_YEAR && away(y) < away(year)) || year;", "near = App.planYear();"),
 ("a harvest the frost or a last day of its own cut short is given back whole by a new last picking", "node", "js/rails.js", "if (!cleared && (r.harvestMode === 'season' || p.harvestEnd || r.frostCut)) return last;", "if (!cleared && r.harvestMode === 'season') return last;"),
 ("Scout writes a count of harvest days instead of the shared rule", "node", "js/riveractions.js", "what === 'dtm' ? edit.dtm(p, n) : edit.picked(eng, p, n);", "what === 'dtm' ? edit.dtm(p, n) : edit.hw(n);"),
 ("Loose ends writes a count of days for a frost-cut or harvestEnd-cut window crop", "rails", "js/rails.js", "for (const [k, v] of Object.entries(picked(eng, p, E.dayDiff(last, r.first) + 1))) {\n      if (v == null) delete after[k]; else after[k] = v;\n    }", "if (r.harvestMode === 'window') { after.hw = Math.round((+last - +r.first) / 86400000) + 1; after.harvestMode = 'window'; delete after.harvestEnd; } else after.harvestEnd = E.d2s(last);"),
 ("the side panel's Harvest days box writes a count of days instead of the shared rule", "page", "js/panels.js", "onchange: e => set(...edit.picked(eng, p, e.target.value))", "onchange: e => set(...edit.hw(e.target.value))"),
 ("a drip line moved also saves how many there are, which would change Water", "page", "js/cropcard.js", "if (!App.commit(label, BL.placeOps(T, at), { unchecked: true })) C.H.draw();", "if (!App.commit(label, BL.placeOps(T, at).map(o => ({ before: o.before, after: { ...o.after, tapeLines: at.length, tapeLinesAt: new Date().toISOString() } })), { unchecked: true })) C.H.draw();"),
 ("a pull into another crop is saved", "page", "js/cropcard.js", "if (!no) return false;\n    const nearer", "if (no !== 0) return false;\n    const nearer"),
 ("a pressed bed shows its first planting whatever the map's day", "page", "js/cropcard.js", "const inIt = all.find(q => +q.from <= d && d < +(q.free || 1e15));", "const inIt = all[0];"),
 ("an emptied box of rows is saved", "page", "js/cropcard.js", "if (!back && (emptied || !(n > 0) || n === shown)) C.H.draw();", "if (!back && n === shown) C.H.draw();"),
 ("the bar of a planting recorded in is still pulled", "page", "js/cardyear.js", "|| (end ? t.closed.out : t.closed.plant)) return;", ") return;"),
 ("the crops of a shared bed cannot be made equal on the card", "page", "js/cropcard.js", "e.isSoilBed(r.b) ? P.matesBox(e, p) : null,", "null,"),
]
if mode == "list": print(json.dumps({"all": len(FAULTS)})); sys.exit(0)
faults = FAULTS
if words: faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-cropcard"; caught, missed, broken = [], [], []
def run(kind):
    if kind == "node":
        cmd = ["node", str(tests / "cropcard_test.cjs"), str(copy), str(plan)]
    elif kind == "rails":
        cmd = ["node", str(tests / "rails_test.cjs"), str(copy), str(plan)]
    else:
        cmd = ["python3", "-I", str(tests / "cropcard_check.py"), str(copy), str(scratch / "shots-cropcard")]
    try: out = subprocess.run(cmd, capture_output=True, text=True, timeout=600).stdout
    except subprocess.TimeoutExpired: out = "timed out"
    try:
        idx = out.rfind('{"passed"') if '{"passed"' in out else out.rfind('{\n "passed"')
        d = json.loads(out[idx:].splitlines()[0] if '{"passed"' in out else out[idx:])
        return [str(x.get("name") if isinstance(x, dict) else x) for x in d["failed"]]
    except Exception:
        print("   no result: " + out[-300:].replace("\n", " "), flush=True)
        return None
def fresh():
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
already = {}
for kind in sorted({f[1] for f in faults}):
    fresh()
    already[kind] = run(kind)
    if already[kind] is None: print(f"with no fault in it the {kind} check gives no result: nothing can be shown to be caught", flush=True)
    elif already[kind]: print(f"with no fault in it the {kind} check already fails, so these lines catch nothing: " + "; ".join(already[kind])[:700], flush=True)
for name, kind, rel, was, new in faults:
    fresh()
    f = copy / rel; s = f.read_text(encoding="utf-8")
    if s.count(was) != 1 or was == new: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
    f.write_text(s.replace(was, new), encoding="utf-8")
    got = run(kind)
    names = [] if got is None or already[kind] is None else [n for n in got if n not in already[kind]]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + "; ".join(names[:2])[:240], flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
