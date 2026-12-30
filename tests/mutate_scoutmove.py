"""Deliberate faults for a planting moved in words to Scout (#1159): what the words settle, the days that are shown, what stays put (node),
and on the page the press, the plan that changed meanwhile, the one Undo and the bed that was named. amend: a harvest put right in words (#770).
usage: python3 -I mutate_scoutmove.py <app> <scratch> <tests-dir> <plan.json> [node | page | amend | list] [words…]
"""
import json, os, shutil, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"
words = [w.lower() for w in sys.argv[6:]]
RA, RB = "js/riveractions.js", "js/riverbar.js"

NODE = [
    # what the words settle
    ("earlier is read as later", RA, "const later = side ? side === 'later' : way === 'later';", "const later = true;"),
    ("a week is one day", RA, "* (unit === 'week' ? 7 : 1) *", "* 1 *"),
    ("back alone is taken for later", RA, "else way ||= 'unclear';", "else way ||= 'later';"),
    ("a day with no year is this year's, not the plan's", RA, "planDay(m[5] || A.planYear(),", "planDay(m[5] || 2026,"),
    ("a fraction is read by its last figure", RA, "const plain = !odd(raw) && ", "const plain = true || "),
    ("a word nobody knows is skipped", RA, "return answer(what, lost ? { lost } : {});", "return answer(what);"),
    ("moving a sowing is taken for moving the planting", RA, "const meant = what => !OTHER_WORK.test(what) && ", "const meant = what => "),
    ("the day after tomorrow is tomorrow", RA, "if (/\\bday after tomorrow\\b/.test(t)) return f.add(A.today(), 2);", ""),
    # what is shown is what the plan then holds
    ("the days shown are those without the planner's own judgment", RA, "const next = A.judge([{ before: p, after: seen.p }], { ask: true })", "const next = { engine: E.create({ ...A.state.plan, plantings: A.state.plan.plantings.map(x => (x === p ? seen.p : x)) }, LRFLibrary) }"),
    ("ground held then is refused with no reason", RA, "return blocked(seen.text);", "return blocked('');"),
    ("a sowing day gone by isn't said", RA, "gone = E.d2s(first(to)) < A.today() && E.d2s(first(r)) >= A.today();", "gone = false;"),
    ("the planner's frost warnings aren't said", RA, "...next.engine.dateWarnings(q, to).map(w => UI.plainDays(w.t))", ""),
    # what stays put
    ("a planting already sown is moved", RA, "if (did) return stop(", "if (did === 'none') return stop("),
    ("a planting already picked is moved", RA, "if (picked) return stop(", "if (picked === 'none') return stop("),
    ("a live tray is moved by hand", RA, "if (p.liveTray || eng.isPool(r.b)) return", "if (false) return"),
    ("one of a succession is moved alone", RA, "if (p.run && A.runs().some(run => run.id === p.run.id)) return", "if (false) return"),
    ("one of two flowers in the same crates is moved alone", RA, "if (other) return stop(", "if (false) return stop("),
    ("one of two that share a bed is moved alone", RA, "if (beside) return stop(", "if (false) return stop("),
]
PAGE = [
    ("a spoken yes moves it", RB, "return noteOnPending('Press Move it and I’ll move it.', spoken);", "return commit(previous, { spoken });"),
    ("a press moves it although the plan has changed", RB, "if (!previous || previous.consumed || previous !== pending || box.value.trim() || !fresh(previous)) {", "if (!previous || previous.consumed || previous !== pending || box.value.trim() || (!isMove && !fresh(previous))) {"),
    ("a move is lost when the map slides to its bed", RB, "(s.map === +A.state.date || s.draft?.kind === 'move') &&", "s.map === +A.state.date &&"),
    ("the page's message is a second Undo", RB, "UI.answerHere(() => placing);", ""),
    ("Undo stays after something else was done", RB, "moved.undo.hidden = A.state.undo.at(-1) !== moved.step;", "moved.undo.hidden = false;"),
    ("a take-back clears what Scout said", RB, " && !A.state.redo.length);", ");"),
    ("the bed named is not the one moved", RB, "return open || here.length === 1 ? { ...said, plant: (open || here[0]).p.id }", "return open || here.length ? { ...said, plant: (open || here[0]).p.id }"),
    ("a move that comes back is made under another planting's name", RB, "if (isMove && previous !== pending) return review(previous.draft, stamp(), null, opts);", "if (isMove) pending = previous;"),
    ("what a job should say is taken for a move", RB, "previous?.info.slot === 'text' ? null : moveDraft(", "moveDraft("),
    ("a day typed to a waiting job moves the planting", RB, "if (waiting) return null;", ""),
    ("a press skips what is still in the box", RB, "if (isMove && box.value.trim()) return noteOnPending(", "if (false) return noteOnPending("),
    ("with the name taken off, the card stays at Moved", RB, "      moved: opts.moved || null,\n    };", "    };"),
    ("an Undo that took nothing back says it did", RB, "(moved.back() ? 'Put back.' : 'Another device has changed it since, so it stays.')", "'Put back.'"),
]
AMEND = [
    ("the amount that stands picks no harvest", RA, "onDay.filter(x => (x[key] || 0) === d.was)", "onDay"),
    ("the day that was said is passed over", RA, "d.date ? all.filter(x => x.date === d.date) : all", "all"),
    ("a harvest of an older day is taken with the newest", RA, "fits.filter(x => x.date === newest)", "fits"),
    ("a word that fits no harvest is skipped", RA, "words.every(w => names.has(w))", "words.some(w => names.has(w))"),
    ("bunches are taken for pounds", RA, "if (!sameUnit(d.unit) || !sameUnit(d.wasUnit)) return", "if (false) return"),
    ("half a head is saved", RA, "if (LRFForecast.counted(x.unit) && !Number.isSafeInteger(d.qty)) return held('Use a whole number for that one.');", ""),
    ("where several fit, the first is taken", RA, "if (list.length > 1) return ask('Which harvest?'", "if (false) return ask('Which harvest?'"),
    ("the culls are written over the amount picked", RA, "const key = d.culls ? 'culls' : 'marketable', all", "const key = 'marketable', all"),
    ("the other amount is lost", RA, "marketable: x.marketable || 0, culls: x.culls || 0, [key]: d.qty }", "marketable: 0, culls: 0, [key]: d.qty }"),
    ("a question is taken for a correction", RA, "if (odd(said) || said.includes('?') ||", "if (odd(said) ||"),
    ("a new amount said before the yes is passed over", RA, "{ ...d, qty: said.qty, unit: said.unit || d.unit } : null", "{ ...d } : null"),
]
if mode == "list":
    print(json.dumps({"node": len(NODE), "page": len(PAGE), "amend": len(AMEND)}))
    sys.exit(0)
faults = {"node": NODE, "amend": AMEND}.get(mode, PAGE)
if words:
    faults = [f for f in faults if any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
END = ("(the test stopped before its end)", "moving a planting, 1440", "moving a planting, 390")   # a run that only stops has named no line: that is not a catch


def run(i, fault):
    """The lines that fail with this fault in a copy of its own (None: no result), and what to say of it."""
    name, rel, was, new = fault
    copy = scratch / f"mutant-scoutmove-{mode}-{i}"
    if copy.exists():
        shutil.rmtree(copy)
    if mode != "page":
        shutil.copytree(app / "js", copy / "js")
    else:
        shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    try:
        if name is not None:
            f = copy / rel
            s = f.read_text(encoding="utf-8")
            if s.count(was) != 1 or was == new:
                return "broken", f"the text to change is there {s.count(was)} times"
            f.write_text(s.replace(was, new), encoding="utf-8")
        cmd = ["node", str(tests / ("scoutamend_test.cjs" if mode == "amend" else "scoutmove_test.cjs")), str(copy), str(plan)] if mode != "page" else [sys.executable, "-I", str(tests / "river_check.py"), str(copy), "moves"]
        try:
            out = subprocess.run(cmd, capture_output=True, text=True, timeout=300).stdout
            d = json.loads(out[out.rfind('{"passed"'):])
        except (subprocess.TimeoutExpired, ValueError):
            return "nothing", ""
        return "ran", [x["name"] if isinstance(x, dict) else x for x in d["failed"]]
    finally:
        shutil.rmtree(copy, ignore_errors=True)


caught, missed, broken = [], [], []
how, already = run("none", (None, None, None, None)) if faults else ("ran", [])
if how != "ran":
    print("with no fault in it the check gives no result: nothing can be shown to be caught", flush=True)
elif already:
    print("with no fault in it the check already fails, so these lines catch nothing: " + "; ".join(already)[:700], flush=True)
with ThreadPoolExecutor(4 if mode != "page" else 1) as pool:
    for fault, (did, lines) in zip(faults, pool.map(lambda x: run(*x), enumerate(faults))):
        if did == "broken":
            broken.append(fault[0])
            print(f"BROKEN {fault[0]} :: {lines}", flush=True)
            continue
        new = [n for n in lines if n not in END and n not in already] if did == "ran" and how == "ran" else []
        (caught if new else missed).append(fault[0])
        print(("caught " if new else "MISSED ") + fault[0] + " :: " + ("; ".join(new[:2])[:220] or (did if did != "ran" else "(no line of its own)")), flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
