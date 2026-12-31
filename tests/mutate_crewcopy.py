"""Deliberate faults for the plan as the crew may see it (js/crewcopy.js, js/crew.js, #482). Each is put into a copy of the app folder, and the line of
crewcopy_test.cjs named beside it must fail.
usage: python3 -I mutate_crewcopy.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
C, D = "js/crewcopy.js", "js/crew.js"
FAULTS = [
 ("a price a planting was made at goes with it", C, "baseUnit gh hw inRow mk rowsPerBed yBasis", "baseUnit gh hw inRow mk price rowsPerBed yBasis", "no price a planting was made at"),
 ("whose tray it is goes with it", C, "liveTray: all('ready week')", "liveTray: all('planId ready rowId week')", "no price, cost"),
 ("the note on a line of history goes with it", C, "corrected date kind part planned", "corrected date kind note part planned", "no price, cost"),
 ("what a variety is bought from goes with it", C, "summerOK timingMode", "summerOK supplier url timingMode", "no price, cost"),
 ("what is not named goes too", C, "under ? only(held, under) : undefined", "under ? only(held, under) : held", "comes to hold later stays on the farm"),
 ("records in the place of a figure go", C, "return isPlain(value) ? value : undefined;", "return value;", "a figure that comes to hold records"),
 ("a crop's figure is left out that its dates are worked from", C, "catalogDtm catalogDtmMax", "catalogDtmMax", "the same jobs on the same days"),
 ("what a late job was counted from stays behind", C, "before: { ...all('date sow sowOn'), jobs: { '*': all('date held late push') } }, ", "", "how late a job was done is the same on both"),
 ("the copy does not say how a tomato grows", C, "? { _determinate: true } : {}", "? {} : {}", "notes say it stops growing"),
 ("every To do goes, the grower's own with them", C, "if (!kept || !(t.from", "if (!kept || !(true || t.from", "one with no garden is the grower’s own"),
 ("what a house is to be set to goes with the To dos", C, "if (!kept || !(t.from", "if (!kept || !(t.id.startsWith('season-') || t.from", "what a house is to be set to stays"),
 ("the address a variety's days came from goes", C, "&& !v.catalogId ? TAKEN_OVER : undefined", "&& !v.catalogId ? v.maturitySource : undefined", "the page’s address stays there"),
 ("days taken from another crop's page are counted another way", C, "includes(TAKEN_OVER) && !v.catalogId ? TAKEN_OVER", "includes(TAKEN_OVER) && !v.catalogId ? undefined", "are counted as on the farm"),
 ("a book that can't be read passes for an empty one", D, "      throw Error('The restaurants’", "      if (F) return;\n      throw Error('The restaurants’", "is refused, not taken for one with nothing in it"),
 ("a farm with no restaurants waits for a book", D, "    if (!Orders) return;\n", "    if (!Orders) throw Error('No book.');\n", "is always ready to"),
 ("a To do goes with its note", C, "body: all('text gardenId bedId due at')", "body: all('text note gardenId bedId due at')", "with no note"),
 ("a day's picking names the kitchen", C, "crops: [all('key name unit total need')]", "crops: [{ ...all('key name unit total need'), kitchens: [all('name')] }]", "for nobody by name"),
 ("the whole water book goes", C, "waterFeed: { tasks: tasksOf(plan) }", "waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), tasks: tasksOf(plan) }", "of the water, feed and climate book"),
 ("what waits for the grower is told to the crew", C, ".filter(([, x]) => x.kind === 'cant')", "", "only a job that can’t be done"),
 ("the grower's name stays behind", C, "crew: { owner: true, upTo", "crew: { upTo", "the name the grower goes by"),
 ("the seed on hand goes", C, "copy.seedInventory = { v: 1, lots: [], adjustments: [] };", "copy.seedInventory = plan.seedInventory;", "no price, cost"),
 ("a day that has not left the farm is not sent", D, "d.day >= from || d.sent !== d.orders.length", "d.day >= from", "an earlier day that has not left yet"),
 ("a spray that is over goes with the rest", C, "Pests().holds((plan.lrfNext || {}).waterFeed, Date.now() - 24 * 3600 * 1000)", "Pests().entries((plan.lrfNext || {}).waterFeed).filter(row => row.kind === 'spray')", "a spray that still holds its beds goes"),
 ("a device in another time zone drops a spray", C, "Date.now() - 24 * 3600 * 1000", "Date.now()", "a spray that still holds its beds goes"),
 ("who sprayed goes with it", C, "name why start end rei phi at", "name why start end rei phi at by", "a spray that still holds its beds goes"),
 ("a helper can't take back a job they added", C, "all('id source created who rec at')", "all('id source created who rec')", "are taken back on both alike"),
 ("the note under a find goes to whoever walks", C, "varietyId severity photo photos", "varietyId note severity photo photos", "a note under a find"),
 ("the week's move goes to whoever walks", C, "      steps: { '*': all(`n seconds ${SIGNED}`) },", "      steps: { '*': all(`n seconds ${SIGNED}`) },\n      picks: { '*': all('id crop at') },", "the week’s move and its answer"),
 ("how a valve is set goes with where it waters", C, "all('id name gardenId beds')", "all('id name gardenId beds maxMinutes rate')", "of a valve only its name and beds"),
 ("the walk goes to a helper with the jobs alone", C, "if (kind === 'walk') {", "if (kind) {", "with the jobs alone"),
 ("a note on a job goes with the shared ones", C, "skip: { '*': true }, share:", "skip: { '*': true }, note: { '*': true }, share:", "the ones that are shared"),
 ("a note written over since it was shared goes as it was", C, ".filter(k => Week().sharedOf(p, k)).map(k => [k, Week().sharedOf(p, k)])", ".map(k => [k, Week().toldOf(p, k)])", "the ones that are shared"),
 ("a farm that steers no water sends a walk", D, "if (!App.feature('water')) return null;", "", "has no walk to send"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-crewcopy"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (C, D)}
def run():
    out = subprocess.run(["node", str(tests / "crewcopy_test.cjs"), str(copy), str(plan), str(tests / "farm/data/inventory.json")], capture_output=True, text=True, timeout=120)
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
print(json.dumps({"set": "crewcopy", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
