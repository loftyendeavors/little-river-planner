"""Deliberate faults for counting the seed (js/seedlib.js, "counting the seed", #1261). Each is put into a copy of the app folder, and the
line of seed_count_test.cjs named beside it must fail.
usage: python3 -I mutate_seedcount.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
FAULTS = [
 ("a picture is rounded to the nearest seed", "return packet.unit !== 'g' || q >= 10 ? Math.floor(q + 1e-9)", "return packet.unit !== 'g' || q >= 10 ? Math.round(q)", "a picture saves"),
 ("a full packet is what the lot holds now", "held: Number(first.quantity) || 0", "held: Number(lot.quantity) || 0", "with no packet size"),
 ("1 1/2 is read as a half", "+(part[1] || 0) + part[2] / part[3]", "part[2] / part[3]", "typed:"),
 ("a weight is taken for seeds", "Math.floor(weighed[1] * packet.rate + 1e-9)", "Math.floor(+weighed[1])", "typed:"),
 ("a year is made up for a new packet", "year: packet.year || '' }, ctx)", "year: packet.year || ctx.year }, ctx)", "Cannes Mix"),
 ("a count that confirms the figure is not remembered", "return markCounted(after, lotId, was", "return markCounted(after, said.quantity === was ? '' : lotId, was", "counted is remembered"),
 ("a new count wipes the one before", "lib.counts = { ...(lib.counts || {}), [`${ctx.year}-${next}`]", "lib.counts = { [`${ctx.year}-${next}`]", "counted is remembered"),
 ("Enough is said with a packet still to count", "r.short = same && !r.open ?", "r.short = same ?", "enough is not said"),
 ("one lot stands for all of its variety", "trim6((held.get(`${r.stockKey}|${r.unit}`) || 0) + (Number(r.lot.quantity) || 0))", "Number(r.lot.quantity) || 0", "enough is not said"),
 ("the figures before the count are today's", "v.was += r.mark && r.mark.was != null ? r.mark.was : Number(r.lot.quantity) || 0;", "v.was += Number(r.lot.quantity) || 0;", "at the end"),
 ("seed on order is short", "held + v.row.onOrder < v.row.toSow", "held < v.row.toSow", "at the end"),
 ("a sowing due today is not said", "isoOf(i.start) <= today", "isoOf(i.start) < today", "a sowing that is due"),
 ("a year that can't be told is asked again", "mark.noYear = true;", "mark.noYear = false;", "can’t be told"),
 ("a year alone counts the packet", "if (said.quantity === undefined && !countMarks(lib, countId(lib, ctx.year))[lotId]) {", "if (false) {", "a year alone"),
 ("a wrong year stays when it can't be told", "patch.year = said.noYear ? null : said.year;", "if (!said.noYear) patch.year = said.year;", "a year alone"),
 ("a refiled lot keeps its packet in the old unit", "lot.packSize * by('packSize')", "+lot.packSize", "however much of it was left"),
 ("what was bought stays in the old unit", "lot.purchasedQuantity * by('purchasedQuantity')", "lot.purchasedQuantity", "however much of it was left"),
 ("a packet turned with its lot is turned twice", "log.slice(set(field))", "log", "turned into seeds with it"),
 ("plants are counted as seed", "(l.unit === 'seeds' || l.unit === 'g') && /^[vc]", "l.unit && /^[vc]", "the list"),
 ("sowing from an estimate makes it sure", "('quantity' in patch && kind === 'count')) delete after.about", "'quantity' in patch) delete after.about", "sowing from it"),
 ("a new count is still an estimate", "('quantity' in patch && kind === 'count')) delete after.about", "false) delete after.about", "sowing from it"),
 ("seed that comes back makes an estimate sure", ", about: lot.about === true }, 'count', ctx, `Sowing", " }, 'count', ctx, `Sowing", "sowing from it"),
 ("a packet poured from an estimate is sure", "if (lots.some(l => l.about === true) &&", "if (false &&", "poured together"),
 ("a poured packet counted anew is an estimate", "&& Math.abs(held - lot.quantity) < 1e-6) lot.about", "&& held) lot.about", "poured together"),
 ("whether it is an estimate comes from the other count", "if (to.counted) lots[i] =", "if (false) lots[i] =", "goes with the count", "js/merge.js"),
 ("a count taken into a poured packet leaves it as sure as it was", "if (isObj(lots[i]) && partsOf(lots[i]).length)", "if (false)", "as sure as the counts", "js/merge.js"),
 ("a lot the packet holds no seed of still makes it an estimate", "(num(quantity) > 1e-6 || lot.about === true) && byId.has(id)", "byId.has(id)", "the second packet is no estimate", "js/merge.js"),
 ("a lot the packet holds no seed of makes an estimate sure", "(num(quantity) > 1e-6 || lot.about === true)", "num(quantity) > 1e-6", "one sowed from its packet", "js/merge.js"),
 ("a poured packet counted at what it was said to hold leaves no trace", "if (counted && after === lib &&", "if (false &&", "as sure as the counts"),
 ("a year alone is a count", "counted ? 'count' : 'details', ctx, 'Seed count'", "'count', ctx, 'Seed count'", "as sure as the counts"),
 ("a packet counted as it was poured is as sure as its lots", "|| ownCount.has(lot.id) ?", "?", "as sure as the counts", "js/merge.js"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-seedcount"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
def run():
    out = subprocess.run(["node", str(tests / "seed_count_test.cjs"), str(copy), str(plan), str(tests / "farm/data/inventory.json")], capture_output=True, text=True, timeout=120)
    try: return json.loads(out.stdout.strip().splitlines()[-1])
    except Exception: return None
base = run()
if not base or not base.get("finished") or base["failed"]: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
caught, missed, broken = [], [], []
for name, was, new, line, *file in faults:
    target = copy / (file[0] if file else "js/seedlib.js"); original = target.read_text(encoding="utf-8")
    if original.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", original.count(was), flush=True); continue
    target.write_text(original.replace(was, new), encoding="utf-8")
    said = run(); target.write_text(original, encoding="utf-8"); found = bool(said) and any(line in f for f in said["failed"])
    (caught if found else missed).append(name); print("caught" if found else "MISSED", name, flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
