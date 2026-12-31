"""Deliberate faults of a new farm's setup. Each is put into a copy of the app folder, and the line named beside it must fail: of
farmsetup_test.cjs (node: the weather station, the address and the farm's name) or of farmsetup_check.py (page: the steps, the plan and going on).
A line that begins with "walk", "left" or "changed" is that walk stopping where the fault stands.
usage: python3 -I mutate_farmsetup.py <app> <scratch> <tests-dir> [node | page | list] [words…]     env FROM=, TO= to run a part
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "node"; words = [w.lower() for w in sys.argv[5:]]
S, G, D, F, A, M, C = "js/farmsetup.js", "js/gardenmaker.js", "js/frostdays.js", "js/farmfind.js", "js/app.js", "js/main.js", "css/page-mapfarm.css"
FAULTS = [
 ("the first station of the list is taken", D, "if (far < miles) [best, miles]", "if (!best && far < miles) [best, miles]", "of two stations"),
 ("a station of another state is taken", D, "const FAR = 60;", "const FAR = 6000;", "within 60 miles"),
 ("the two frosts change places", D, "last: day(last), first: day(first)", "last: day(first), first: day(last)", "Dover, Delaware"),
 ("a day is made up where it freezes all year", D, "always: true, last: '', first: ''", "always: true, last: '07-01', first: '07-02'", "freezes in any month"),
 ("the street goes to the list of towns", F, "text.split(',').slice(1)", "text.split(',').slice(0)", "neither the street"),
 ("a road with no house number is sent as a town", F, "|| (new RegExp(", "|| (false && new RegExp(", "no town either"),
 ("a town that ends like a road is taken for one", F, " && !onlyState(text)", "", "ends like a road"),
 ("a ZIP code hides the state", F, "text.replace(ZIP, '').toUpperCase()", "text.toUpperCase()", "ends like a road"),
 ("the town of an address is said to be the street", F, "    const list = await towns(town);\n    return { list, street: false", "    const list = await towns(town);\n    return { list, street: true", "goes as far as its town"),
 ("an address with no town is said to be unknown", F, "if (!town) return", "if (false) return", "no town is asked"),
 ("every Main Street makes a Main Farm", F, "!road || /^(main|county|state|first|second|third)$/i.test(road[1])", "!road", "named for its road"),
]
PAGE = [
 ("the setup does not open by itself", M, ".then(() => root.LRFFarmSetup.begin())", "", "walk ("),
 ("a frost the grower set goes when the pin is moved", S, "if (!told.own[which] && !got.lost)", "if (!got.lost)", "stays theirs"),
 ("the place under the pin is not kept", S, "if (ok && told.place) App.setPlace(", "if (false) App.setPlace(", "the place under the pin"),
 ("the yes takes the place the photo was moved from", S, "      hold();\n", "", "while the photo moves"),
 ("the yes does not wait for the new town's frosts", S, "(told.moving || told.reading);", "told.moving;", "waits for its new place"),
 ("Garden in the bar does not wait", S, "    for (const button of parts.ahead || []) button.disabled = waiting();\n", "", "waits for its new place"),
 ("a field date that no longer follows its frost is left out of the change", S, "...App.farmDates().dates, ", "", "changed ("),
 ("the page keeps what it read before another device changed it", S, "    else if (step === 'is' && started()) catchUp();\n", "", "shown on it"),
 ("what is typed here gives way to another device", S, "    if (had.farm !== was.farm) Object.assign(told, { farm: had.farm, named: had.named });\n", "", "has typed here"),
 ("the next garden touches the last one", G, "const BESIDE = 20;", "const BESIDE = 1;", "20 ft beside"),
 ("after Undo the garden is not asked for again", S, "else if (step === 'gardens' && !gardens().length) go('garden');", "", "walk ("),
 ("a grower with a plan is asked each time", S, "if (!root.LRFPutAway.on && App.canStartPlan() && !recall(HAD)) open();", "open();", "nobody is asked"),
 ("I have a plan already is forgotten", S, "      remember(HAD, 'yes');\n", "", "not asked again by itself"),
 ("a device whose plan is in the cloud is asked", A, " && !elsewhere() && !save.cloudMayHoldPlan(),", " && !elsewhere(),", "plan is in the cloud"),
 ("the field dates stay where they were when a frost is moved", S, "App.setFarmDates(frosts(input))", "App.setFarmDates({ ...frosts(settings()), frostLast: input.frostLast, frostFirst: input.frostFirst })", "follows by a day"),
 ("Today does not say what is next", S, "if (el || App.isSample() || App.crew", "if (!el || App.isSample() || App.crew", "left ("),
 ("Silence leaves Scout's line", S, "const words = silent() ? null : scout();", "const words = scout();", "Silence takes"),
 ("a farm that moved keeps the last place's frosts", S, "if (got && got[which] === mine[which]) mine.own[which] = false;", ";", "takes that town's frost"),
 ("with no place under the pin the last one's frosts stay", S, "if (!told.own[which]) told[which] = kept[which] || '';", ";", "frosts and town are gone"),
 ("a phone turned at the garden's page is left with nothing", S, "    if (!Edit.on() && then) {", "    if (!Edit.on() && then && !Parts.onPhone()) {", "as narrow as a phone"),
 ("the garden in hand is lost as a phone is turned", S, "if (hand) Maker.give(hand);", "", "as narrow as a phone"),
 ("a garden kept on the way out ends the setup", S, "      then = next;   // kept", "      // kept", "Farm, then Keep"),
 ("Escape takes the garden's page away", G, "if (G && guide) guide.back();\n    return !!(G && guide);", "return false;", "Escape asks"),
 ("on a phone the farm's list lies over the key that makes a garden", C, ", .np-map[data-none] .np-fm { display: none; }", " { display: none; }", "nothing over it"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS), "page": len(PAGE)})); sys.exit(0)
faults = [f for f in (PAGE if mode == "page" else FAULTS) if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get("FROM", "0")):int(os.environ.get("TO", "999"))]
copy = scratch / f"mutant-farmsetup-{mode}-{os.environ.get('FROM', '0')}"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (S, G, D, F, A, M, C)}
def run():
    ask = [sys.executable, "-I", str(tests / "farmsetup_check.py"), str(copy), str(copy) + "-shots"] if mode == "page" else ["node", str(tests / "farmsetup_test.cjs"), str(copy)]
    out = subprocess.run(ask, capture_output=True, text=True, timeout=400)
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
print(json.dumps({"set": "farmsetup", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
