"""Deliberate faults of next year's beds (js/nextyear.js). Each is put into a copy of the app folder, and the line of nextyear_test.cjs named beside it must fail.
usage: python3 -I mutate_nextyear.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
N = "js/nextyear.js"
FAULTS = [
 ("a bed that sold a fifth of itself is too many", N, "LOSS = 0.15", "LOSS = 0.25", "sold a fifth"),
 ("no bed that sold anything is too many", N, "LOSS = 0.15", "LOSS = 0.01", "sold a seventh"),
 ("a third of a bed asked for is worth one", N, "WORTH = 0.5", "WORTH = 0.3", "less than half of a bed"),
 ("beets keep one week", N, "if (at < week - keep) continue;", "if (at < week - 1) continue;", "beets keep ten days"),
 ("what was picked once is sold for ever", N, "if (at < week - keep) continue;", "", "beets keep ten days"),
 ("tomorrow's picking is sold today", N, "if (at > week || need <= EPS) break;", "if (need <= EPS) break;", "beets keep ten days"),
 ("a bed is held against what those before it lost", N, "        sold = free[0].sold;\n", "", "against its own sales"),
 ("a bed nobody wrote down can be left out", N, "tooMany(told, rest.weeks, wants, keep)", "tooMany(list.map(b => (b.told ? b : { ...b, amount: 1 })), rest.weeks, wants, keep)", "never the one to leave out"),
 ("no sales are sales of nothing", N, "const known = placed.some(x => x.date <= end)", "const known = true", "sold is not said to be 0"),
 ("beds that sold before the books were read count as unsold", N, "if (unseen > LOSS *", "if (false && unseen > LOSS *", "before the first sale"),
 ("a thin record is judged", N, "if (!told.length || told.length < HEARD * due.length - EPS) return false;", "if (!told.length) return false;", "too few: the crop is not judged"),
 ("a crop is judged while it is picked", N, "if (last >= today || ", "if (", "while its last beds are picked"),
 ("what is in store is called unsold", N, "(today < day && !settle.has(key))", "false", "waits as long as beets keep"),
 ("the grower's word is not taken", N, "today < day && !settle.has(key)", "today < day", "unless the grower says"),
 ("a failed bed can be left out", N, "=== 'bed' && !failed(x.p))", "=== 'bed')", "before it failed was there to sell"),
 ("what a failed bed gave is lost", N, "list.map(b => b.weeks), rest.weeks]), picked", "list.map(b => b.weeks)]), picked", "before it failed was there to sell"),
 ("the farm's own table counts as picked", N, "if (F.pickUse(eng, x) === 'commercial') take", "take", "own table"),
 ("two sowings of a day in a bed are two beds", N, "x.p.bedId + '|' + x.p.date, rec", "x.p.id, rec", "one bed, left out together"),
 ("bunches are held against pounds", N, "if ([...sold].some(", "if (false && [...sold].some(", "not held against each other"),
 ("pounds are left out once some bunches sold", N, "if ([...sold].some(", "if (!sale && [...sold].some(", "what the pounds were taken from"),
 ("a bed is judged on one of its two products", N, "row.thing || row.plantings.some(", "row.thing || false && row.plantings.some(", "baby beets as well"),
 ("what a part switched off gave was not there to sell", N, "for (const x of elsewhere) take", "for (const x of []) take", "switched off were there to sell"),
 ("January's own picking takes none of its sales", N, "fill(lots.after.get(key) || [],", "fill([],", "unless that January picked as much"),
 ("last December's picking takes none of January's sales", N, "sides.before.size ? old : []", "[]", "goes before January"),
 ("last year's beets are part of what a bed brought", N, "total([...map].filter(reach), ([, n]) => n)) : [0, 0]", "total([...map], ([, n]) => n)) : [0, 0]", "sold in February"),
 ("a month gives less than nothing", N, "Math.max(0, Math.round(n - less[i] + more[i]))", "was[i] - Math.round(less[i]) + Math.round(more[i])", "never less"),
 ("a new answer takes the saved ones of other crops with it", N, "...said.set.filter(x => !dropped.has(x.key)", "...said.set.filter(x => false", "stays saved beside a new answer"),
 ("a stand of years is asked about", N, "if (row.plantings.every(stands)) continue;", "", "stands for years"),
 ("a line taken off its invoice sells", N, "sales.filter(x => x && !x.gone && !x.held && x.product", "sales.filter(x => x && !x.held && x.product", "taken off its invoice"),
 ("what there was to sell is not taken off what was asked", N, "said.asked - Math.max(said.have, seen(rec.week), all.get(w) || 0)", "said.asked", "short only by the rest"),
 ("a bed that failed is a reason for one more", N, "asks.length && (eng.plan.plantings || []).some(failed)", "false", "a planned bed failed"),
 ("a bed is added in any week of the year", N, "REACH = 4", "REACH = 40", "out of reach"),
 ("an added bed is picked as early as it can sell", N, "got.n > best.got.n - EPS", "got.n > best.got.n + EPS", "in the weeks they were asked for"),
 ("an answer with no plantings is read", N, "x.out.every(id => typeof id === 'string')", "true", "what is no answer is not"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / f"mutant-nextyear"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (N,)}
def run():
    ask = ["node", str(tests / "nextyear_test.cjs"), str(copy), str(plan)]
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
print(json.dumps({"set": "nextyear", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
