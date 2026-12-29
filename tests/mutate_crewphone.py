"""Deliberate faults for a helper's own phone (js/crewphone.js, #482). Each is put into a copy of the app folder, and the line of crewphone_test.mjs named
beside it must fail.
usage: python3 -I mutate_crewphone.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
P = "js/crewphone.js"
FAULTS = [
 ("a link leads wherever it says", "const url = got.v === 1 ? Sync.address(got.u) : '';", "const url = got.v === 1 ? got.u : '';", "leads anywhere but to a sync service"),
 ("a record is not kept before it is sent", "      out = [...out, x];\n      if (!keepOut())", "      out = [...out, x];\n      if (false)", "closed and opened again without a signal"),
 ("a record leaves the phone with the answer, not with the list", "out = out.map(x => (answers.has(x.id) && answers.get(x.id).seq ? { ...x, seq: answers.get(x.id).seq } : x)).filter(x => {", "out = out.filter(x => !(answers.has(x.id) && answers.get(x.id).seq)).filter(x => {", "sent once and no longer kept"),
 ("one whose answer was lost is taken back without a word", "if (x && !x.tried) {", "if (x) {", "the farm hears of that too"),
 ("who was first is not told", "if (no.no === 'held') host.told(", "if (false) host.told(", "the first to be heard has it"),
 ("who was first is not told where the farm has theirs", "for (const { x, by } of first) host.told(", "for (const { x, by } of []) host.told(", "also where the farm has theirs already"),
 ("one that counted is told as somebody else's", " && !jobs.some(mine) ? {", " ? {", "with nobody told"),
 ("taking back what was refused is refused in its turn, and said", ".filter(g => !refused.has(g.x.of))", "", "told once, as theirs"),
 ("the pictures stay where the last of a clearing was cut short", "        host.forgotten();\n        await host.kept", "        await host.kept", "clears the farm’s pictures too"),
 ("records go up in any order", "for (const x of out) {", "for (const x of [...out].reverse()) {", "in the order they were made"),
 ("more go up at once than the service takes", "BATCH = 60", "BATCH = 500", "no more at a time than the service takes"),
 ("an earlier copy does not bring back what came after", "log = copy && n >= copy.n ?", "log = copy ?", "made from an earlier plan"),
 ("another person's link throws away what waits", "if (!same && unsent().length && !sure) return 'waits';", "", "does not lose what waits"),
 ("a replaced link leaves the plan on the phone", "    function shut(why) {\n      forget();", "    function shut(why) {\n      copy = null;", "shuts the phone out"),
 ("the old link from an old message shuts the phone out", "if (error.kind === 'signin' && me.was) {", "if (false) {", "does no harm"),
 ("taken off, what did not go in is not said", "if (left.length) me.left = left;", "", "says what did not go in"),
 ("left, the phone keeps what waited", "      forget();\n      out = [];\n      keepOut();\n      me = null;", "      forget();\n      me = null;", "leaves nothing of the farm on it"),
 ("a list begun again is read from where it stood", "if (held.seq < log.seq) {", "if (false) {", "read from its start"),
 ("what is picked leaves as much to pick", "x.need - now(week, x.key)", "x.need - 0 * now(week, x.key)", "leaves less to pick"),
 ("a pick counts in every week", "Week.monday(x.date) === week && ", "", "another week as it was"),
 ("a pick the farm has counted is taken off again", " + then(week, x.key)", "", "not taken off twice"),
 ("a pick for the farm's own table is taken off", ".filter(x => (x.use || useOf(x.plantingId)) === 'commercial')", "", "for the farm’s own table"),
 ("another person's link waits on what the farm has already", "if (!same && unsent().length && !sure)", "if (!same && out.length && !sure)", "already been sent"),
 ("the answer to one person is said to the next", "if (!me || me.id !== id || me.key !== key) throw problem('other');", "", "does not shut out the next one"),
 ("what the others did waits until the phone's own is taken in", "if (error.kind !== 'refused') throw error;", "throw error;", "where nothing more is taken in"),
 ("a full phone does not say so", "said = 'This phone can’t keep it", "'This phone can’t keep it", "says to keep the page open"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-crewphone"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
text = (copy / P).read_text(encoding="utf-8")
def run():
    out = subprocess.run(["node", str(tests / "crewphone_test.mjs"), str(copy), str(plan), str(tests / "farm/data/inventory.json")], capture_output=True, text=True, timeout=180)
    try: return json.loads(out.stdout.strip().splitlines()[-1])
    except Exception: return None
base = run()
if not base or base["failed"]: raise SystemExit("The unchanged check did not pass: " + json.dumps(base)[:400])
caught, missed, broken = [], [], []
for name, was, new, line in faults:
    if text.count(was) != 1: broken.append(name); print("BROKEN", name, "count=", text.count(was), flush=True); continue
    (copy / P).write_text(text.replace(was, new), encoding="utf-8")
    said = run(); found = bool(said) and any(line in f for f in said["failed"])
    (caught if found else missed).append(name); print("caught" if found else "MISSED", name, "" if found else json.dumps(said, ensure_ascii=False), flush=True)
(copy / P).write_text(text, encoding="utf-8")
print(json.dumps({"set": "crewphone", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
