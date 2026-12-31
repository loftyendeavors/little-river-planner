"""Deliberate faults of what a day is asked to look for (js/pestlooks.js). Each is put into a copy of the app folder, and the line of pestlooks_test.cjs named beside it must fail.
usage: python3 -I mutate_pestlooks.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
L = "js/pestlooks.js"
FAULTS = [
 ("a sign is asked for on the day a crop goes in", L, "x.from > plus(day, -look.after)", "x.from > day", "a crop in its first week"),
 ("a crop that is out is still looked at", L, " || x.to < day) return false", ") return false", "a crop in its first week"),
 ("aphids are looked for outside in May", L, "from: '06-01', to: '10-15'", "from: '05-01', to: '10-15'", "aphids are looked for outside"),
 ("a far farm gets the seasons of the Cape", L, "(!w.from || (near && date", "(!w.from || (date", "a season known only"),
 ("a season has no end", L, " && date <= w.to)", ")", "cucumber beetles are looked for"),
 ("crates moved out stay in the house", L, "x.out && x.out > day ?", "x.out ?", "crates count as in the house"),
 ("an insect is looked for in a house", L, "return !!flight && env === 'field' && ", "return !!flight && ", "cabbage maggot is looked for"),
 ("a maggot is looked for a day before its flight", L, "day >= plus(line.likely, look.wait)", "day >= plus(line.likely, look.wait - 1)", "cabbage maggot is looked for"),
 ("a flight is never over", L, " && day <= plus(line.likely, look.wait + look.runs)", "", "cabbage maggot is looked for"),
 ("an insect on its flight comes last", L, "all = LOOKS.map(look", "all = [...LOOKS].reverse().map(look", "a place among the four"),
 ("the photos follow the rules' order", L, "list: [...list.filter(x => !x.look.insect), ...list.filter(x => x.look.insect)]", "list", "a place among the four"),
 ("corn borer is looked for in beans", L, "on: x.on || event(x.insect, id).on", "on: event(x.insect, id).on", "corn borer"),
 ("a round is eight days", L, "plus(day, 1 - look.every)", "plus(day, -look.every)", "asked again the next Monday"),
 ("no leaf mold stands for every problem", L, "(!row.code || row.code === look.code) && ", "", "it says nothing of thrips"),
 ("nothing there at all answers no sign", L, "(!row.code || row.code === look.code) && ", "row.code === look.code && ", "nothing there at all"),
 ("one bed answers for the house", L, ".length * 2 >= bedIds.length;", ".length > 0;", "one bed of four"),
 ("a find is asked for beside its own second look", L, "      if (again.some(row => finds(row, look, gardenId, bedIds))) continue;\n", "", "a find in one bed"),
 ("a find stands only for its bed", L, "all.some(id => Log.covers(row, gardenId, id))", "all.every(id => Log.covers(row, gardenId, id))", "a find in one bed"),
 ("a find answers the same mildew on another crop", L, "all.some(id => Log.covers(row, gardenId, id))", "Log.covers(row, gardenId)", "says nothing of the basil"),
 ("the farm walk's finds are left out", L, ", ...walked.filter(x => x.day < today)]", "]", "a find on the farm walk"),
 ("a sign goes once it is answered", L, "row && row.day < day)", "row && row.day <= day)", "answered today, a sign stays"),
 ("a find today reads as nothing there", L, "clean: mine.filter(row => row.none)", "clean: mine", "a find today"),
 ("five signs a day", L, "const MOST = 4;", "const MOST = 5;", "a month after"),
 ("a sign names every garden", L, "const PLACES = 3;", "const PLACES = 9;", "three gardens at most"),
 ("what is left is not said", L, "concat(all.slice(0, MOST).filter(x => x.map.size > PLACES))", "concat([])", "three gardens at most"),
 ("a garden left out is named", L, ".length * 2 >= bedIds.length;", ".length * 2 > bedIds.length;", "a garden that is left out"),
 ("a cover is asked for on the day of the first flies", L, "today < plus(first, -NOTICE)", "today < first", "a cover is asked for from"),
 ("a cover is asked for on the day of the peak", L, "today >= likely)", "today > likely)", "a cover is asked for from"),
 ("a cover is asked for before the crop is in", L, "&& x.from <= today && x.to >= today", "&& x.to >= today", "what is sown later"),
 ("a house is covered", L, "stands.filter(x => x.env === 'field' && x.soil", "stands.filter(x => (x.env === 'house' || x.soil)", "in a house, a tower or crates"),
 ("crates are covered", L, "x.env === 'field' && x.soil &&", "x.env === 'field' &&", "in a house, a tower or crates"),
 ("any crop is covered", L, "&& insect.on(x.crop) && x.from <= today", "&& x.from <= today", "in a house, a tower or crates"),
 ("a crop that is out before the flies is covered", L, " && x.to >= first", "", "nor for a crop that is out"),
 ("flies are shut in with the crop", L, "!last(x.bedId).some(y => insect.on(y.crop)) && ", "", "a bed that grew the family"),
 ("any crop last year leaves a bed out", L, "!last(x.bedId).some(y => insect.on(y.crop))", "!last(x.bedId).length", "two years ago"),
 ("a crop of two years ago leaves a bed out", L, " && y.to >= lastYear", "", "two years ago"),
 ("a bed the plan knows nothing of is not told", L, "unsure: at.some(x => !last(x.bedId).length)", "unsure: false", "where the plan doesn"),
 ("an established stand says nothing of last year", L, "y.from <= start &&", "y.from < start &&", "a stand from before the plan"),
 ("a covered bed is asked about again", L, "Log.covers(row, x.gardenId, x.bedId))", "false)", "a bed that was covered"),
 ("one bed covered answers for the garden", L, "Log.covers(row, x.gardenId, x.bedId))", "Log.covers(row, x.gardenId))", "a bed that was covered"),
 ("a cover on the crop before still counts", L, "row.day >= x.from && Log", "Log", "a cover laid on the crop before"),
 ("an insect is left alone and covered against", L, "seen = new Set(covered)", "seen = new Set()", "whose beds are to be covered"),
 ("the next look is a day late", L, "const day = plus(today, n), [first]", "const day = plus(today, n + 1), [first]", "tomorrow too"),
 ("a flight that has passed is still to come", L, "line.likely <= today || ", "", "once a flight and its three weeks"),
 ("an insect is named for every flight", L, "      seen.add(line.insect.id);\n", "", "left alone, once"),
 ("a flight on a crop just planted is left alone", L, "fits({ ...look, after: 0 }, x,", "fits(look, x,", "the kale is still too young"),
 ("the hatch is called a flight", L, "event: line.event.id.split('-')[0]", "event: 'flight'", "told from its moths"),
 ("an insect with no beds is named", L, " && shown(x.bedId));", ");", "a garden left out"),
 ("gray mold is looked for the morning after the wet night", L, "shows: [3, 5]", "shows: [1, 5]", "forward on the third day"),
 ("a wet night asks for a week", L, " && day <= plus(n.night, look.shows[1])", "", "forward on the third day"),
 ("a wet house waits its turn", L, "return [...all.filter(x => x.brought.size), ...all.filter(x => !x.brought.size)];", "return all;", "it stands first, with the night"),
 ("a look before the mold can show answers the night", L, "!lookedSince(plus(n.night, look.shows[0]))", "!lookedSince(n.night)", "a look before it could show"),
 ("a look answers no night", L, ".find(n => !lookedSince(plus(n.night, look.shows[0])))", "[0]", "one look answers it"),
 ("wet nights ask every day", L, "const SOON = 3;", "const SOON = 1;", "every third day"),
 ("one house's wet night is every house's", L, "n.risk === look.risk && n.gardenId === gardenId", "n.risk === look.risk", "only the house that was wet"),
 ("the dry house is named first", L, "brought.has(b) - brought.has(a) || ", "", "only the house that was wet"),
 ("the milder night is said", L, "b.value - a.value", "a.value - b.value", "the worse one is said"),
 ("any disease's night brings every sign", L, "n.risk === look.risk && n.gardenId", "n.gardenId", "say nothing of leaf mold"),
 ("every damp night of a spell asks anew", L, "!(look.first && ", "!(false && ", "only its first night in a week"),
 ("leaf mold's damp is told before its day is read", L, "first: true, shows: [2, 8]", "first: true, shows: [1, 8]", "forward two days later"),
 ("the picture is of any crop it comes to", L, "at.find(x => called[0]?.[1].test(x.crop)) || at[0]", "at[0]", "its picture is of one it names"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-pestlooks"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (L,)}
def run():
    ask = ["node", str(tests / "pestlooks_test.cjs"), str(copy), str(plan)]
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
print(json.dumps({"set": "pestlooks", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
