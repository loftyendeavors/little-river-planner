"""Deliberate faults of what the Forecast said each week. Each is put into a copy of the app folder, and the line named beside it must fail: of
forecast_log_test.cjs (node: js/forecastlog.js, the shape and the join) or of forecast_log_check.py (page: when it is written and what keeps it).
usage: python3 -I mutate_forecast_log.py <app> <scratch> <tests-dir> <plan.json> [node | page | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
L, M, G, I, A, V = "js/forecastlog.js", "js/merge.js", "js/planshape.js", "js/planio.js", "js/app.js", "js/appsave.js"
FAULTS = [
 ("each week is the week before it", L, "E.addDays(start, k * 7)", "E.addDays(start, k * 7 - 7)", "on Monday, June 14"),
 ("a week is six days", L, "i0, i0 + 6)", "i0, i0 + 5)", "on Monday, June 14"),
 ("a record is made again at each opening", L, "if (!owed(book, now)) return book;", "", "nothing changes a record"),
 ("the week starts on Sunday", L, "E.d2s(F.monday(date))", "E.d2s(F.monday(E.addDays(date, 1)))", "Sunday night"),
 ("the farm's own table is counted", L, "{ year, use: 'commercial' }", "{ year }", "own table"),
 ("the new year's days are left out", L, "year <= end.getFullYear()", "year <= start.getFullYear()", "New Year"),
 ("the later year's days take the place of the earlier's", L, "(rows[row.key][k] || 0) + n", "n", "New Year"),
 ("a farm with nothing to pick has no record", L, "if (!owed(book, now)) return book;", "if (!owed(book, now) || !Object.keys(rowsFrom(eng, mondayOf(now))).length) return book;", "nothing to pick"),
 ("the water records are dropped", L, "return { ...mapOf(book), forecasts: { ...weeksOf(book)", "return { forecasts: { ...weeksOf(book)", "what the book holds besides"),
 ("the later record stands", L, "madeAt(a) < madeAt(b) ? a : b", "madeAt(a) > madeAt(b) ? a : b", "two devices opened in one week, on a farm with no book"),
 ("the plan opened has only its own weeks", L, "both(mapOf(mapOf(here)[part]), was)", "was", "an earlier version opened again"),
 ("an Undo takes the records out", L, "!out || Object", "!book || !out || Object", "a step taken back"),
 ("a week not reached reads 0", L, "x.ahead >= 0 && x.ahead < WEEKS", "x.ahead >= 0", "a week a record reached"),
 ("a week told by its Tuesday is read", L, "isMonday(week) && isObj(rec) && isObj(rec.rows) && !Number.isNaN(madeAt(rec))", "isObj(rec)", "a record that does not read"),
 ("a week told by its Tuesday is not noted", G, "getUTCDay() !== 1) note(here, `a kept", "getUTCDay() === 9) note(here, `a kept", "a record that does not read"),
 ("an amount below nothing is not noted", G, "typeof n !== 'number' || !(n > 0)", "typeof n !== 'number'", "a record that does not read"),
 ("the cloud's record stands, early or late", M, "'lrfNext.waterFeed.forecasts': joinForecasts,", "'lrfNext.waterFeed.forecasts': (ctx, pat, path, s, m, t) => ({ ...m, ...t }),", "two devices opened in one week"),
 ("two records of a week are joined row by row", M, "    'lrfNext.waterFeed.forecasts': joinForecasts,\n", "", "two devices opened in one week"),
 ("a book emptied empties the other's", M, "'pests', 'forecasts', 'asks'];", "'pests', 'asks'];", "nor does one whose water"),
 ("a record is told as a change to water and feed", M, "? 'own.notes' : 'own.' + key", "? 'own.' + key : 'own.' + key", "a record alone taken in"),
 ("records alone are water and feed records", I, "key === 'forecasts' || key === 'asks'", "key === 'asks'", "records alone are no water"),
 ("a joined plan that differs by a record is sent back", M, "alike || same(unnoted(r.plan), unnoted(theirs))", "alike", "nothing to send back"),
]
PAGE = [
 ("the week's first change is in the record", A, "    if (engine !== state.engine) plan = withForecasts(plan);", "    //", "the week's first change"),
 ("an Undo of the first water record finds another book", A, "const stands = op => (op.kind === 'own' && op.key === 'waterFeed' ?", "const stands = op => (false ?", "a water record made first"),
 ("the sample's forecast is kept", A, "state.ready && !isSample() && !state.unreadable", "state.ready && !state.unreadable", "the sample has none"),
 ("a second window writes one too", A, "!state.unreadable && !elsewhere() && !root.LRFApp.crew", "!state.unreadable && !root.LRFApp.crew", "a window that only shows"),
 ("a practice copy writes one", A, " && !(root.LRFPutAway && root.LRFPutAway.on);", ";", "a practice copy"),
 ("a plan opened over this one drops the weeks since", V, "if (replacing && !wasUnreadable && (sameFarm(state.plan, core) || sharesPlanting(state.plan, core))) {", "if (false) {", "a backup of June"),
 ("the week is kept from the plan of last week, before the cloud was looked at", V, "      if (c.busy || c.first) return false;\n      return c.status === 'in-step' ?", "      return true;\n      return c.status === 'in-step' ?", "with a cloud, the plan another device"),
 ("a file's own weeks are dropped", V, "if (!extra.exact) resolvedKeep.waterFeed = Log.carry(", "if (false) resolvedKeep.waterFeed = Log.carry(", "a week only the file has"),
 ("the record is a change to send", A, "key === 'waterFeed' && !weeks ? root.LRFForecastLog.without(mine[key]) : mine[key]", "mine[key]", "is nothing to send"),
 ("the record alone is written to the folder", V, "        shared.store.save(state.plan);\n      }, 2000);", "        adopt(state.plan, state.engine);\n      }, 2000);", "the folder's file"),
 ("the record is written into another plan than the open one", V, "state.plan.lrfNext = plan.lrfNext;", "state.plan = plan;", "a box on the card"),
 ("a key noted by the version before is a change", V, "keyBefore: () => contentKey(state.plan, true)", "keyBefore: () => null", "noted by the version before"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in (PAGE if mode == "page" else FAULTS) if not words or any(w in f[0].lower() for w in words)]
copy = scratch / f"mutant-forecastlog-{mode}"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (L, M, G, I, A, V)}
def run():
    ask = ["python3", "-I", str(tests / "forecast_log_check.py"), str(copy), str(tests.parent)] if mode == "page" else ["node", str(tests / "forecast_log_test.cjs"), str(copy), str(plan)]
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
print(json.dumps({"set": "forecastlog", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
