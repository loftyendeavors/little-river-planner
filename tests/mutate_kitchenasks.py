"""Deliberate faults for what kitchens ask and the answers saved for them (js/kitchenasks.js, #1308). Each is put into a copy of the app
folder, and the line of kitchenasks_test.cjs named beside it must fail.
usage: python3 -I mutate_kitchenasks.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
K, M, S = "js/kitchenasks.js", "js/merge.js", "js/planshape.js"
P, L, C = "js/promise.js", "js/cheflinks.js", "js/chefsnap.js"
FAULTS = [
 ("a farm stand is a kitchen", K, " && x.kind !== 'retail'", "", "read crop by crop"),
 ("pounds are held against heads", K, "asked && !a.apart ?", "asked ?", "read crop by crop"),
 ("a week with nothing is offered", K, "have < asked * SHORT", "have < 0", "short under 80%"),
 ("a yes takes the short weeks too", K, "!w.short && !w.likely", "!w.likely", "a yes keeps its weeks"),
 ("a yes takes the likely weeks too", K, "!w.short && !w.likely", "!w.short", "promised two weeks ahead"),
 ("another amount is not kept", K, "[w.key, amount || w.asked]", "[w.key, w.asked]", "weeks left out and another amount"),
 ("a yes to a crop not grown is taken", K, "!(ask.row && weeks.length)", "false", "weeks left out and another amount"),
 ("the next kitchen is offered what was promised", K, "- promised(row, week, id)", "", "not there for the next"),
 ("an order and its yes count twice", K, "Math.max(each.get(k.id) || 0, yes)", "(each.get(k.id) || 0) + yes", "not there for the next"),
 ("a kitchen's own yes is taken from what it can have", K, "        if (k.id === id) continue;\n", "", "not there for the next"),
 ("an old answer stands for a new ask", K, "had && had.asked === sign ? had : null", "had", "a changed ask is asked again"),
 ("what the kitchen was told is lost", K, "...(told ? { was: told } : {})", "", "a changed ask is asked again"),
 ("one answer taken back leaves its mark", K, "      else delete after[a.key];\n", "", "taking back leaves nothing"),
 ("one that was sent is taken back", K, "a.answer && !a.answer.told);", "a.answer);", "taking back leaves nothing"),
 ("half a list is read", K, "if (+i !== +n || set.length !== +n ||", "if (", "whole or not at all"),
 ("a crop is asked for twice", K, "!sent.some(b => b.crop === a.crop)", "true", "take the place of the list"),
 ("wanting more is added on top", K, "Math.max(p.amount, p.more)", "p.amount + p.more", "take the place of the list"),
 ("a plan from an older page is read", K, "entry && entry.current ? fromPlan", "entry ? fromPlan", "an older page"),
 ("two devices make half an answer each", M, "    'lrfNext.kitchenAnswers.*': joinAnswer,", "    'lrfNext.kitchenAnswers.*': joinKept,", "never half of each"),
 ("an older planner takes the answers away", M, "'crew', 'kitchenAnswers', 'pickedTwice', 'saleBuyers', 'saleApart']", "'crew', 'pickedTwice', 'saleBuyers', 'saleApart']", "an older planner takes none away"),
 ("a sent answer goes when the other device takes it back", M, "    if (last && t === undefined) return m;\n    if (last && m === undefined) return t;\n", "", "never lost to an answer"),
 ("a sent answer goes under one not sent", M, "{ ...bare(stands), was: bare(last) }", "bare(stands)", "never lost to an answer"),
 ("a paused page frees what it was told", K, "if (of === year && k.read) {", "if (of === year) {", "while its page is paused"),
 ("a replaced yes is held on top of the last one", K, "n: day === had.day ? Math.max(had.n, n) : n", "n: had.n + n", "while its page is paused"),
 ("an ask with nothing left for it is hidden", K, "k.asks.filter(a => !a.over || !a.row)", "k.asks.filter(a => a.weeks.length || !a.row)", "nothing left for it"),
 ("a week with no figure is told one", K, "[sure, open].filter(part => part.length)", "[weeks]", "wanting more"),
 ("of two sent on one day the older stands", M, " || (mine.told === theirs.told && older)", "", "never lost to an answer"),
 ("a crop no longer asked for is still held", K, "if (k.asks.some(a => a.key === key && a.answer)) seasons.set(", "seasons.set(", "while its page is paused"),
 ("weeks not asked for are said with the rest", K, "runs = runsOf(yes, weekAfter)", "runs = runsOf(yes, key => all[all.indexOf(key) + 1])", "said apart"),
 ("a yes for weeks that are over is still told", K, " && !a.weeks.some(w => a.answer.weeks?.[w.key] != null)) a.answer = null;", " && false) a.answer = null;", "once its weeks are over"),
 ("stems are not held against flowers counted singly", K, "r.group === 'flower' && r.unit === 'each' ? 'stem' : r.unit", "r.unit", "counted singly"),
 ("more with no figure is dropped", K, "n > 0 || asksMore(ask.parts.get(date))", "n > 0", "wanting more with no figure"),
 ("months of two years are mixed", K, "years.size > 1 ?", "false ?", "turn of the year"),
 ("words that are no words come in", S, "!badKeyIn(x, ['answer', 'name', 'unit', 'product', 'asked', 'at', 'told'])", "true", "held at the door"),
 ("a week is told a week late", P, "weeks > 0 && toldOn(monday, weeks) > today", "weeks > 0 && toldOn(monday, weeks) >= today", "promised two weeks ahead"),
 ("advice that was left counts as one never given", P, "(all[key] === 0 || fits(all[key]))", "fits(all[key])", "0 where advice was left"),
 ("a promise of half a week is kept", P, "Number.isInteger(n) && n >= 1", "n >= 1", "0 where advice was left"),
 ("a promise taken back leaves its box", P, "Object.keys(all).length ? { ...rest, promised: all } : rest", "({ ...rest, promised: all })", "0 where advice was left"),
 ("a promise misses the crop's other unit", P, "all[id] || all[id.split('__')[0]] || 0", "all[id] || 0", "listed by the sheet’s own names"),
 ("a crop sold by another unit since shows its later amounts", P, "!all[id] && !left(plan, engine, id)", "false", "listed by the sheet’s own names"),
 ("a line no kitchen can order by is sent", L, "if (!offered.includes(kind) || !orders(kind, unit)) continue;", "", "whose harvest is gone stays"),
 ("a promised crop goes with its last planting", L, "      if (price > 0) empty(", "      if (false) empty(", "whose harvest is gone stays"),
 ("a crop the kitchen has no share of comes on its sheet", L, " || !(F.buyerAmount(1000, cropId, options) > 0)", "", "whose harvest is gone stays"),
 ("a crop with nothing left is cleaned away", C, "(c.weekly.some(Boolean) || none.has(c.id))", "c.weekly.some(Boolean)", "whose harvest is gone stays"),
 ("an amount that is no number comes in", S, "Number.isFinite(n) && n >= 0)", "true)", "held at the door"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-kitchenasks"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (K, M, S, P, L, C)}
def run():
    out = subprocess.run(["node", str(tests / "kitchenasks_test.cjs"), str(copy), str(plan)], capture_output=True, text=True, timeout=120)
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
print(json.dumps({"set": "kitchenasks", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
