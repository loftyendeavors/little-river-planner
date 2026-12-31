"""Deliberate faults of the insects by heat (js/insectheat.js). Each is put into a copy of the app folder, and the line of insectheat_test.cjs named beside it must fail.
usage: python3 -I mutate_insectheat.py <app> <scratch> <tests-dir> <plan.json> <repo> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan, repo = [Path(x).resolve() for x in sys.argv[1:6]]
mode = sys.argv[6] if len(sys.argv) > 6 else "node"; words = [w.lower() for w in sys.argv[7:]]
L = "js/insectheat.js"
FAULTS = [
 ("the base is not taken off", L, "Math.max(0, middle - baseF)", "Math.max(0, middle)", "10 degree days a day"),
 ("a cold day takes heat away", L, "Math.max(0, middle - baseF)", "middle - baseF", "a cold day adds nothing"),
 ("today counts as read", L, "day < today; day = plus(day, 1)) {\n      if (have", "day <= today; day = plus(day, 1)) {\n      if (have", "today is not over"),
 ("a high under its low is a reading", L, " && d.hiF >= d.loF", "", "a high under its low"),
 ("190 °F is a reading", L, "between(d.hiF, -40, 120)", "between(d.hiF, -40, 200)", "a high under its low"),
 ("a day not read adds nothing", L, "if (middle === undefined && season)", "if (middle === undefined && season && day > '2027-02-28')", "ten days not read"),
 ("the forecast is left out", L, "let middle = have.get(day);", "let middle = day < '2027-01-30' ? have.get(day) : undefined;", "reached on the last day forecast"),
 ("a date from past seasons is called the forecast", L, "to >= sure ? 'usual' : to < today", "to < today", "past the forecast"),
 ("a day missing from the forecast is not noticed", L, "while (have.has(sure)) sure = plus(sure, 1);", "for (const d of have.keys()) if (d >= sure) sure = plus(d, 1);", "a day missing from the forecast"),
 ("the first flies are the peak", L, "sum: 290,", "sum: 452,", "the first cabbage maggot flies"),
 ("onion maggot's first flies come a week ahead", L, "days: 14,", "days: 7,", "the first cabbage maggot flies"),
 ("every flight asks for a cover", L, "if (cover && !i)", "if (cover)", "no other flight has a day"),
 ("the later of two middles", L, "(dates.length - 1) >> 1", "dates.length >> 1", "of two middles"),
 ("a season is forecast from itself", L, ".filter(s => s.year !== +year)", "", "never forecast from itself"),
 ("February 29 stops the season", L, " ?? (day.endsWith('02-29') ? season.days.get('02-28') : undefined)", "", "February 29"),
 ("the sum starts a day late", L, "for (let day = `${year}-01-01`; day < end", "for (let day = `${year}-01-02`; day < end", "10 degree days a day"),
 ("a forecast stands over what was read", L, ".filter(y => y.ms > last)", "", "after the last hour read"),
 ("half a day is a day", L, "const HOURS = 22;", "const HOURS = 11;", "after the last hour read"),
 ("the short day in March is left out", L, "const HOURS = 22;", "const HOURS = 24;", "clocks go forward"),
 ("any farm gets Hyannis", L, "if (!(miles <= NEAR)) return null;", "", "near enough to Hyannis"),
 ("cabbage maggot's sum is onion maggot's", L, "'First flight peaks', 452", "'First flight peaks', 735", "the 65 dates"),
 ("corn borer is counted over 40", L, "baseF: 50", "baseF: 40", "the 65 dates"),
 ("the seasons are read a day out", L, "i += 2, day = plus(day, 1)) days", "i += 2, day = plus(day, 1)) if (i) days", "every past season"),
 ("corn borer's first flight is for peppers too", L, "'First flight starts', 374, CORN", "'First flight starts', 374", "corn borer’s first flight"),
 ("a tower counts as ground", L, " || r.tw || r.rack", "", "kale in the ground"),
 ("a house is not marked", L, "covered: ['heated', 'tunnel']", "covered: ['tunnel']", "kale in the ground"),
 ("a planting that comes later counts", L, "eng.occupancyFrom(p, r) <= last && ", "", "kale in the ground"),
 ("the last day is left out", L, "eng.occupancyFrom(p, r) <= last", "eng.occupancyFrom(p, r) < last", "goes in on the last day"),
 ("days lent before today are called read", L, "let sure = `${year}-01-01`;", "let sure = today;", "ten days not read"),
 ("a day that is none is counted from", L, " || E.d2s(E.s2d(today)) !== today", "", "a day that is none"),
 ("a family typed in small letters is another", L, ".trim().toLowerCase()", "", "a crop the grower added"),
 ("an empty family is no family", L, "words.test(c.name || '')))(String", "false))(String", "a crop the grower added"),
 ("crates in the nursery stand outside", L, " || (!!r.out && r.out > last)", "", "crates in the nursery"),
 ("crates moved out half way are covered", L, "r.out > last", "r.out > first", "crates in the nursery"),
 ("the fourth flight's sum is mistyped", L, "'Fourth flight peaks', 3014", "'Fourth flight peaks', 3041", "the 15 sums"),
 ("a day needs 23 hours", L, "const HOURS = 22;", "const HOURS = 23;", "22 hours of a day"),
 ("garlic is a seedling in April", L, "either(LEGUME, CORN, ONION)", "either(LEGUME, CORN, ALLIUM)", "seedcorn maggot feeds on"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-insectheat"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (L,)}
def run():
    ask = ["node", str(tests / "insectheat_test.cjs"), str(copy), str(plan), str(repo)]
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
print(json.dumps({"set": "insectheat", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
