"""Deliberate faults of Sold (js/soldlast.js) and of the file of a year's invoices (js/salesfile.js). Each is put into a copy of the app folder, and the line of soldlast_test.cjs named beside it must fail.
usage: python3 -I mutate_soldlast.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
L, I = "js/soldlast.js", "js/salesfile.js"
FAULTS = [
 ("a difference of $505 is a small one", L, "NEAR = 500", "NEAR = 505", "within $500 of the plan"),
 ("a month's last day is left out of its plan", L, "new Date(year, m + 1, 0)", "new Date(year, m + 1, -1)", "$1,008 in all"),
 ("units are counted for dollars", L, "(+x.amount || 0) * (+x.price || 0) * 100", "(+x.amount || 0) * 100", "are one crop’s $200"),
 ("a voided sale counts", L, "Sales.live((own || {}).sales)", "((own || {}).sales || [])", "a voided sale not at all"),
 ("a sale with no crop is dropped without a word", L, "other.worth += dollars;", "", "counted by itself"),
 ("the year before last counts as last year", L, "if ((y !== before && y !== year) ||", "if (", "the year before counts nowhere"),
 ("last year's sale counts as sold so far", L, "mine[y === before ? 'last' : 'sold'][m]", "mine.sold[m]", "is last year’s"),
 ("no sale known is none sold", L, "now = false;", "now = true;", "nothing is said to have sold so far"),
 ("a crop left out counts in the sums", L, "const on = all.filter(r => !r.apart)", "const on = all", "is in no sum"),
 ("a crop is left out for good", L, "apartId = (year, cropId) => `${year}|${cropId}`", "apartId = (year, cropId) => `|${cropId}`", "the year after compares it again"),
 ("a day already written is written over", L, "if ((had !== undefined) === !!day) return was;", "if (had === undefined && !day) return was;", "gives the record back as it is"),
 ("a crop that is not planned is left off", L, "all = [...rows.values()].map(", "all = [...rows.values()].filter(r => total(r.plan) > 0).map(", "is not planned is on the list"),
 ("a buyer with no name leads", L, "!a.name - !b.name || ", "", "a buyer with no name last"),
 ("a drop is said of the month that gained", L, "(r.more < 0 ? a[1] - b[1] : b[1] - a[1])", "(b[1] - a[1])", "in September first"),
 ("a crop with nothing sold is one that sold less than planned", L, "far.filter(r => r.L > 0 && r.more > 0)", "far.filter(r => r.more > 0)", "stands apart from those that sold less"),
 ("a crop taken in again is left out again", I, "if (!Sales.live(was).some(", "if (true || !Sales.live(was).some(", "stays in when the file comes in again"),
 ("the file's names take the place of the grower's own", I, "[...list.map(x =>", "[...list.filter(x => by.has(x.id)).map(x =>", "stays beside it"),
 ("a name put right is not read", I, "had[x.id] !== x.name.trim()", "!had[x.id]", "corrects two sales and a name"),
 ("the same file is news", I, "items !== (mine.saleItems || items)", "true", "the same file again changes nothing"),
 ("the buyers in the plan are lost", I, "{ ...had, ...Object.fromEntries(", "{ ...Object.fromEntries(", "stays beside it"),
 ("an invoice of another year comes in", I, " && x.TxnDate.startsWith(`${data.year}-`)", "", "an invoice of another year"),
 ("this year's sale with no crop is not counted", L, "if (y === year) other.now += dollars;", "if (y === year) continue;", "$300 sold this year"),
 ("a line with no price comes in as nothing", I, "if (bad) throw", "if (false) throw", "refused by its invoice"),
 ("a line that does not come to its sum is taken", I, " - l.Amount) > 0.011", " - l.Amount) > 100", "refused by its invoice"),
 ("two lines with one number come in as one", I, "if (lost) throw", "if (false) throw", "a sale that would be lost"),
 ("a day that is none comes in", I, " && isDay(x.TxnDate)", "", "a sale that would be lost"),
 ("a file for a newer planner is read", I, "if (data.v !== 1)", "if (false)", "one for a newer planner"),
 ("a name's row may stand twice", I, " && new Set(v.map(x => x.id)).size === v.length", "", "a name’s row twice"),
 ("words that are not text come in", I, "WORDS.every(k => x[k] === undefined || typeof x[k] === 'string')", "true", "words that are not text"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / f"mutant-soldlast"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (L, I)}
def run():
    ask = ["node", str(tests / "soldlast_test.cjs"), str(copy), str(plan)]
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
print(json.dumps({"set": "soldlast", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
