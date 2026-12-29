"""Deliberate faults in Scout's figure for a crop that is missing one (js/gaps.js): each must fail tests/gaps_test.cjs with an assertion.
usage: python3 mutate_gaps.py <repo-dir> <faults-dir> <tests-dir> [list | node [words…]]"""
import json, os, re, shutil, subprocess, sys
from pathlib import Path

repo, work, tests = map(Path, sys.argv[1:4])
FAULTS = [
    ("one relative of several is enough", "list.every(x => x === list[0])", "true"),
    ("the crop list stands over what the farm typed", "typed.length ? typed : have,", "have,"),
    ("a relative of another family counts", "|| family(x) === family(c)", "|| true"),
    ("sweet potato follows potato", "if (apart) return apart[1].toLowerCase();", ""),
    ("a relative is named that the farm doesn't grow", "grown(b.c.id) - grown(a.c.id)", "grown(a.c.id) - grown(b.c.id)"),
    ("a hardy crop's page gives a warm season", " && !HARDY.test(page)", ""),
    ("the first of two spans is taken", "spans.every(s => s[0] === spans[0][0] && s[1] === spans[0][1])", "true"),
    ("the page of a variety nobody planted is read", "(planted.length ? planted : all)", "all"),
    ("two pages that share no week give a figure", "return lo > hi ? null :", "return"),
    ("a relative and a page that disagree pass as sure", "sure: !differ", "sure: true"),
    ("weeks are offered as days", "(lo + hi) / 2 * 7", "(lo + hi) / 2"),
    ("a figure that stands is offered again", "HAS[field].value(eng, c) != null) return false", "false) return false"),
    ("a crop sown in the bed gets nursery days", "return D.raised(c) && at.length", "return at.length"),
    ("a perennial is asked for its season", "return !eng.isPerennial(c);", "return true;"),
    ("a refused figure comes back", "answer(eng.plan, o.crop, o.field).no !== o.value", "true"),
    ("another figure stays refused too", "answer(eng.plan, o.crop, o.field).no !== o.value", "answer(eng.plan, o.crop, o.field).no == null"),
    ("a stopped kind goes on", ".filter(field => !stopped(eng.plan, field))", ""),
    ("one refusal is enough to ask", ".no != null).length > 1", ".no != null).length > 0"),
    ("it asks again after an answer", "all[`ask|${field}`] == null && ", ""),
    ("a second refusal forgets the first", "{ ...kept(plan), ...change }", "{ ...change }"),
    ("a figure typed since still carries Scout's source", "a.took != null && a.took === HAS[field].value(eng, c)", "a.took != null"),
    ("the days are kept without their weeks", "({ gh: n / 7, startDays: n })", "({ startDays: n })"),
    ("a sowing date gained is no move", "'sow', 'start', 'first', 'last'", "'first', 'last'"),
    ("a double booking is not seen", "out.booked = pairs(after) - pairs(before);", ""),
    ("a dollar that moves is not seen", "worth(after) - worth(before)", "0"),
]
if sys.argv[4:] == ["list"]:
    print(json.dumps({"node": len(FAULTS)}))
    sys.exit()
wanted = sys.argv[5:]
chosen = [f for f in FAULTS if not wanted or any(w.lower() in f[0].lower() for w in wanted)]
source, missed, broken = (repo / "js/gaps.js").read_text(), [], []
for i, (name, was, now) in enumerate(chosen):
    if source.count(was) != 1:
        broken.append(name)
        print("BROKEN  " + name)
        continue
    app = work / f"gaps-{i}"
    shutil.copytree(repo / "js", app / "js", dirs_exist_ok=True)
    changed = source.replace(was, now)
    (app / "js/gaps.js").write_text(changed)
    got = subprocess.run(["node", "--test", "--test-reporter=tap", str(tests / "gaps_test.cjs")], env={**os.environ, "LRF_APP": str(app)}, capture_output=True, text=True).stdout
    caught = "ERR_ASSERTION" in got and re.search(r"^# pass [1-9]", got, re.M)
    if not caught: missed.append(name)
    print(("caught  " if caught else "MISSED  ") + name)
print(json.dumps({"faults": len(chosen), "caught": len(chosen) - len(missed), "missed": missed, "broken": broken}))
