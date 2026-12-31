"""Deliberate faults for which kitchens are told that a planting failed, and in what words (#1721, js/tellkitchens.js). Each is put into a copy of the
app's scripts, and a line of tellkitchens_test.cjs that passed with no fault in it must fail.
usage: python3 -I mutate_tellkitchens.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]     env FROM=, TO= to run a part
node: seconds a fault. list: how many faults there are, and nothing else.
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
TK = "js/tellkitchens.js"
NODE = [
 ("a week with nothing left is said to have less", TK, "nothingLeft ? null : ", ""),
 ("the weeks that come up short end a week early", TK, "const to = E.d2s(E.addDays(E.s2d(week), 6))", "const to = week"),
 ("the full amount is promised with a later week short", TK, "after.every(x => x.enough)", "true"),
 ("the stand's weeks are named to a kitchen", TK, "short && counted.length", "short"),
 ("weeks apart are one stretch", TK, "E.addDays(E.s2d(open.to), 1)) === week", "E.addDays(E.s2d(open.to), 1)) <= week"),
 ("every kitchen is told it asked for the short weeks", TK, "x.counted.length === told.size", "true"),
 ("a week that is not short is named", TK, "if (short && counted.length) lean.push(", "if (counted.length) lean.push("),
 ("a full amount is promised after the last order", TK, "after.length > 0 && ", ""),
 ("days gone by are named as short", TK, "from: week > today ? week : today", "from: week"),
 ("the most that is left is said for the least", TK, "left = Math.min(...lean", "left = Math.max(...lean"),
 ("an order counts for nothing", TK, "k.ordered.set(x.week, (k.ordered.get(x.week) || 0) + +x.amount)", "0"),
 ("two orders for a week count as the last", TK, "(k.ordered.get(x.week) || 0) + +x.amount", "+x.amount"),
 ("another crop's order counts", TK, "!x || x.product !== row.key || !(+x.amount > 0)", "!x || !(+x.amount > 0)"),
 ("a yes that was never sent counts", TK, "x && (x.told ? x : x.was)", "x"),
 ("one sent before a new answer is forgotten", TK, "x && (x.told ? x : x.was)", "x && (x.told ? x : null)"),
 ("an earlier yes stands over a later no", TK, "!had || said.told > had.day", "!had || said.told < had.day"),
 ("a no counts as a yes", TK, "said.answer !== 'yes' ||", ""),
 ("an order and a yes are added up", TK, "Math.max(k.ordered.get(week) || 0, k.said.get(week) || 0)", "(k.ordered.get(week) || 0) + (k.said.get(week) || 0)"),
 ("the farm's own stand is told", TK, "k.quiet ||", ""),
 ("a week that is over counts", TK, "E.addDays(monday, 6) < start", "false"),
 ("the week in hand is over", TK, "E.addDays(monday, 6) < start", "monday < start"),
 ("a week that lost nothing counts", TK, "if (!(has < had - EPS)) continue;", ""),
 ("whoever ordered is told, enough left or not", TK, "short && k.weeks.get(week) > 0 || gone", "true"),
 ("a yes for any amount is lost with some left", TK, "short && k.weeks.get(week) > 0 || gone", "short || gone || k.weeks.get(week) === 0"),
 ("a yes for any amount never counts", TK, "short && k.weeks.get(week) > 0 || gone", "short && k.weeks.get(week) > 0"),
 ("what the kitchens were promised is looked at one by one", TK, "each.reduce((n, k) => n + (k.weeks.get(week) || 0), 0)", "0"),
 ("a week begins the day it is read", TK, "Math.max(0, was.index(start))", "0"),
 ("a kitchen no longer sold to is told", TK, " || known.active === false", ""),
 ("only a stretch at the end is looked for", TK, "if (on(i) > EPS) continue;", "if (on(i) > EPS || on(end) > EPS) continue;"),
 ("a stretch with none is called less", TK, ": !none.length ?", ": none.length < 2 ?"),
 ("it goes on a day too long", TK, "to: i + 1 < was.days ? E.d2s(dayOf(i)) : null", "to: i + 1 < was.days ? E.d2s(dayOf(i + 1)) : null"),
 ("less after it is not said", TK, "said.none.length > 0 && some", "false"),
 ("none from the start is said where there is some at first", TK, "one && none[0].from === from", "one"),
 ("changed words are lost", TK, "{ ...p.failed, words, tell:", "{ ...p.failed, tell:"),
 ("less runs on past the lost picking", TK, "E.d2s(dayOf(end)) :", "E.d2s(dayOf(end + 7)) :"),
 ("the crop that comes again later is not said", TK, "said.none[said.none.length - 1].to;", "null;"),
 ("it always failed this week", TK, "< 7, since", "< 700, since"),
 ("another crop is more of the same", TK, "next.again ? 'more' : next.crop", "'more'"),
 ("it is all sown today", TK, "next.on <= today ? 'today' : `on ${dayWords(next.on)}`", "'today'"),
 ("plants are sown", TK, "next.sown ? 'sowing' : 'planting'", "'sowing'"),
 ("picking again is said where some comes sooner", TK, "(!until || E.d2s(E.addDays(E.s2d(until), 1)) === next.ready)", "true"),
 ("the day before the new crop is said twice", TK, "(!until || E.d2s(E.addDays(E.s2d(until), 1)) === next.ready)", "!until"),
 ("the full amount is promised by a weekly amount not to go by", TK, " || alone && gap(F.weekSupply(alone, sure, row.key, week, SELL).available) > EPS", ""),
 ("one told already is to be told", TK, "...(k.told ? { told: k.told } : {}) })), words", "})), words"),
 ("telling one tells all", TK, "k.id === id ? { ...k, ...(day", "true ? { ...k, ...(day"),
 ("the words are lost", TK, ", words: String(words || '')", ""),
]
if mode == "list":
    print(json.dumps({"node": len(NODE)}))
    sys.exit(0)
faults = NODE
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / "mutant-tellkitchens"
caught, missed, broken = [], [], []
already = None
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists():
        shutil.rmtree(copy)
    # tellkitchens_test.cjs reads only the app's scripts
    shutil.copytree(app / "js", copy / "js")
    if name is not None:
        f = copy / rel
        s = f.read_text(encoding="utf-8")
        if s.count(was) != 1 or was == new:
            broken.append(name)
            print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True)
            continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    cmd = ["node", str(tests / "tellkitchens_test.cjs"), str(copy), str(plan)]
    try:
        out = subprocess.run(cmd, capture_output=True, text=True, timeout=600).stdout
    except subprocess.TimeoutExpired:
        out = "timed out"
    try:
        d = json.loads(out[out.rfind('{"passed"'):])
        names = [str(x.get("name") if isinstance(x, dict) else x) for x in d["failed"]]
        ran = True
    except Exception:
        names = []
        ran = False
        print("   no result: " + out[-300:].replace("\n", " "), flush=True)
    # a check that only stops has named no line: that is not a catch
    names = [n for n in names if n != "the test ran to its end"]
    if name is None:
        if not ran:
            print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
        elif names:
            print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(names)[:700], flush=True)
        already = set(names) if ran else None
        continue
    fails = len(names)
    names = [n for n in names if already is not None and n not in already]
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + ("; ".join(names[:2])[:200] if names or not fails else "(only what fails with no fault in it too)"), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
