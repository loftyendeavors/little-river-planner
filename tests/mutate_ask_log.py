"""Deliberate faults of what kitchens asked for each week. Each is put into a copy of the app folder, and the line named beside it must fail: of
ask_log_test.cjs (node: js/asklog.js, the shape and the join) or of ask_log_check.py (page: when it is written and what keeps it).
usage: python3 -I mutate_ask_log.py <app> <scratch> <tests-dir> <plan.json> [node | page | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
L, C, M, G, I, A, V, K = "js/asklog.js", "js/forecastlog.js", "js/merge.js", "js/planshape.js", "js/planio.js", "js/app.js", "js/appsave.js", "js/kitchenspage.js"
FAULTS = [
 ("a week that is over is written again", L, "if (monday >= week && isMonday(monday)) weeks", "if (isMonday(monday)) weeks", "on July 20 a new plan"),
 ("an order for a week that is over writes it again", L, "if (monday < week || !isMonday(monday)) return;", "if (!isMonday(monday)) return;", "on July 20 a new plan"),
 ("the record is not followed once made", L, "if (isObj(was) && alike([was.rows, was.unread], [seen.rows, seen.unread]) && (key !== week || was.day === day)) continue;", "if (isObj(was)) continue;", "until Sunday night"),
 ("the week starts on Sunday", L, "E.d2s(F.monday(date))", "E.d2s(F.monday(E.addDays(date, 1)))", "until Sunday night"),
 ("an order is asked for again", L, "Math.max(x.ask || 0, x.order || 0)", "(x.ask || 0) + (x.order || 0)", "count once"),
 ("a larger order is lost", L, "Math.max(x.ask || 0, x.order || 0)", "(x.ask || x.order || 0)", "ordered more than it asked for"),
 ("an order by name alone is another buyer's", L, "F.accountOf(plan.customers, x.buyerId, x.buyer)", "F.accountOf(plan.customers, x.buyerId, '')", "count once"),
 ("orders by phone are left out", L, "if (!(+x.amount > 0)) continue;", "continue;", "came by phone"),
 ("a wish for more is dropped", L, "more: x.more || more, ", "", "a wish for more"),
 ("what the plan has is what one day has", L, "F.weekSupply(model, eng, key, monday, { use: 'commercial' })", "F.spanSupply(model, eng, key, E.s2d(monday), E.s2d(monday), { use: 'commercial' })", "a kitchen asks for 6 lb"),
 ("a crop nobody knows had none to sell", L, "(other || !crops.some(c => c.id === cropOf(key)))", "other", "by the name the kitchen wrote"),
 ("an ask with no week is in none", L, "if (!dated) add(week, a.each || 0, false);", "if (!dated) ;", "by the name the kitchen wrote"),
 ("a crop counted another way has none to sell", L, "(other || !crops", "(!crops", "sold by the bunch"),
 ("a kitchen's page paused is nothing asked", L, "(!k.held || held[k.id].fresh)", "true", "page is paused still asked"),
 ("a page turned to Season Planning is nothing asked", L, "if (!held[k.id].fresh || !now[k.id].some(", "if (!held[k.id].fresh && !now[k.id].some(", "turned to Season Planning"),
 ("a list's old line stands beside its new one", L, "(!k.held || held[k.id].fresh)", "false", "turned to Season Planning"),
 ("a crop that failed takes its asks with it", L, "(x.part.past === k.sent || !k.offers(x.key, monday))", "x.part.past === k.sent", "the planting fails"),
 ("an ask taken back stands", L, "(x.part.past === k.sent || !k.offers(x.key, monday))", "true", "takes the ask back"),
 ("two devices: a kitchen one could not read is dropped", L, "if (!from.length || ", "if (true || ", "the later device read while"),
 ("a page that is off holds its asks", "js/kitchenasks.js", "held: !page || open || entry ? ''", "held: !page ? 'all' : open || entry ? ''", "a page turned off"),
 ("an ask left out for want of the crop goes once there is some", L, "(x.part.past === k.sent || !k.offers(x.key, monday))", "!k.offers(x.key, monday)", "there is enough again"),
 ("what the farm has is what a page offers", L, "x.weekly[i] > 0]", "true]", "in the weeks it has some"),
 ("a list's line takes the place of the plan sent", L, "if (list && sent.has(cropOf(key))) continue;", "", "its old list still adds nothing"),
 ("an old list is read again once the plan is held back", L, "(!since || k.listed > since)", "true", "on its old list and on the plan"),
 ("a list sent since is not read", L, "(!since || k.listed > since)", "!since", "a list for the fall"),
 ("two devices: a plan read goes before a newer list", L, "word(was, id) > word(rec, id)", "readAt(was, id) > readAt(rec, id)", "stands against the plan the other read"),
 ("two devices: a new list stands beside the plan's ask", L, "setAsk(rows, x, true)", "setAsk(rows, x)", "where the list asks by the bunch"),
 ("a new list read before the page was paused is lost", L, "heard > since ? heard : ''", "''", "once that page is paused"),
 ("a list with no months is lost before the season", L, "return rec ? asked(rec, id, crop, true) : !season.some(x => asked(x, id, crop, false));", "return !!rec && asked(rec, id, crop, true);", "every week of January"),
 ("last year's week tells what this year's plan had", L, "+monday.slice(0, 4) === model.year && had[monday]", "monday && had[monday]", "every week of January"),
 ("an old list's crop is added beside the plan's", L, "!season.some(x => asked(x, id, crop, false))", "true", "but not where the plan"),
 ("a flower out of the forecast has another row", L, "was ? was.key : keyOf(", "keyOf(", "by the stem keeps its row"),
 ("a crop the farm never changed is not known", L, "crops = eng.crops()", "crops = plan.crops || []", "a crop of the library"),
 ("a week that comes while a plan is held says nothing was asked", L, "if (kitchens.some(k => k.held)) weeks[week] = {};", "", "a week that comes while"),
 ("a crop out of the forecast has another row", L, "keyOf(cropOf(a.id), a.id.split('|')[1], crops)", "a.id", "keeps its row"),
 ("a second thing of a crop is the crop", L, "rest && !rest.startsWith('_') ? '|' + rest : ''", "''", "keeps its row"),
 ("a held ask passes for a new one", L, "heldBack(held[k.id].since, held", "heldBack(now.toISOString(), held", "gives way to what the other read"),
 ("a week that read the same is as old as its record", L, "heldBack(held[k.id].since, held", "heldBack(had[monday] ? readAt(had[monday], k.id) : '', held", "read the same in both"),
 ("an ask taken back comes back from the other device", L, "readAt(was, id) > readAt(rec, id) ? was : rec, list: word(was, id) > word(rec, id) ? was : rec", "was, list: was", "does not come back from Monday"),
 ("what was held here stays beside what the other read", L, "for (const x of asksOf(rec, () => true)) dropAsk(rows, x.key, id);", "", "nor does the one a device holds"),
 ("what a kitchen wrote can't be taken back", L, "if (key.startsWith('word/')) return true;", "", "in the weeks it has some"),
 ("last season's plan puts aside this season's list", L, "filter(([monday]) => +monday.slice(0, 4) === model.year)", "filter(() => true)", "last season does not"),
 ("another unit is added to the crop's own", L, "a.row ? (a.apart ? `${a.row.cropId}|${unit}` : a.row.key)", "a.row ? a.row.key", "another unit"),
 ("a plan not read is nothing asked", L, "if (kitchens.some(k => k.stale)) return null;", "", "could not be read"),
 ("an empty week has no record", L, "if (key !== week && !was", "if (!was", "nothing was asked for says so"),
 ("an ask withdrawn early reads as a week with nothing asked", L, " && (Object.keys(rec.rows).length > 0 || rec.day >= week)", "", "withdrawn before its week"),
 ("an ask withdrawn stands", L, "if (monday >= week && isMonday(monday)) weeks[monday] = {};", ";", "withdrawn before its week"),
 ("another season's week is emptied", L, "if (+key.slice(0, 4) !== year) continue;", "", "next year’s plan"),
 ("the same reading is written each time", L, "(key !== week || was.day === day)", "false", "with nothing moved"),
 ("the water records are dropped", L, "? { ...mapOf(book), asks: out } : book", "? { asks: out } : book", "holds besides"),
 ("the earlier reading stands", L, "madeAt(a) > madeAt(b) ?", "madeAt(a) < madeAt(b) ?", "two devices wrote one week"),
 ("an Undo takes the asks out", C, "add(add(coming, 'forecasts', join), 'asks', Asks.join)", "add(coming, 'forecasts', join)", "a step taken back"),
 ("asks are the grower's change", C, "const { forecasts, asks, ...rest } = book;", "const { forecasts, ...rest } = book;", "left out together"),
 ("a week told by its Tuesday is not noted", G, "getUTCDay() !== 1) note(here, `what was asked", "getUTCDay() === 9) note(here, `what was asked", "a record that does not read"),
 ("an amount below nothing is not noted", G, "isAmount = n => typeof n === 'number' && n >= 0;", "isAmount = n => typeof n === 'number';", "a record that does not read"),
 ("two records of a week are joined row by row", M, "    'lrfNext.waterFeed.asks': joinAsks,\n", "", "two devices wrote one week"),
 ("a book emptied empties the other's", M, "'pests', 'forecasts', 'asks'];", "'pests', 'forecasts'];", "lost its book"),
 ("asks alone are water and feed records", I, "key === 'forecasts' || key === 'asks'", "key === 'forecasts'", "asks alone"),
]
PAGE = [
 ("nothing is kept once the plans are read", K, "if (turn === book.turn) App.keepAsks(", "if (false) App.keepAsks(", "stopped"),
 ("a reading that failed says nothing was asked", K, "      book.trouble = err?.code === 'setup'", "      App.keepAsks(() => [], Date.now());\n      book.trouble = err?.code === 'setup'", "could not be read in"),
 ("a page is taken to offer nothing", K, "return root.LRFAskLog.offers(sheet", "return false && root.LRFAskLog.offers(sheet", "stopped"),
 ("the pages are not looked at", K, "pages: book.pages, crops:", "crops:", "stopped"),
 ("a practice copy writes one", A, " && !(root.LRFPutAway && root.LRFPutAway.on);", ";", "a practice copy"),
 ("the record is a change to send", C, "const { forecasts, asks, ...rest } = book;", "const { forecasts, ...rest } = book;", "nothing to send"),
 ("an Undo is put together from two devices' changes", A, "const stands = op => (op.kind === 'own' && op.key === 'waterFeed' ?", "const stands = op => (false ?", "an Undo of a water step"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in (PAGE if mode == "page" else FAULTS) if not words or any(w in f[0].lower() for w in words)]
copy = scratch / f"mutant-asklog-{mode}"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (L, C, M, G, I, A, V, K, "js/kitchenasks.js")}
def run():
    ask = ["python3", "-I", str(tests / "ask_log_check.py"), str(copy), str(tests.parent)] if mode == "page" else ["node", str(tests / "ask_log_test.cjs"), str(copy), str(plan)]
    out = subprocess.run(ask, capture_output=True, text=True, timeout=240)
    try: return json.loads(out.stdout.strip().splitlines()[-1])
    except Exception: return None
base = run()
if not base or base["failed"] or base.get("finished") is False: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
caught, missed, broken = [], [], []
for name, file, was, new, line in faults:
    text = originals[file]
    if text.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", text.count(was), flush=True); continue
    (copy / file).write_text(text.replace(was, new), encoding="utf-8")
    said = run(); found = bool(said) and any(line in f for f in said["failed"])
    (caught if found else missed).append(name); print("caught" if found else "MISSED", name, "" if found else json.dumps(said), flush=True)
    (copy / file).write_text(text, encoding="utf-8")
print(json.dumps({"set": "asklog", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
