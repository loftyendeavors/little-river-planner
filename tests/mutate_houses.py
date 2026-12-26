"""Deliberate faults of the Climate page (#505, #696): each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_houses.py <app> <work> <tests> list | node [words…] | page [words…]

node: what is said of a house (js/houses.js, js/climatekit.js) and house control rules (js/housecontrols.js), by houses_test.cjs and
housecontrols_test.cjs. page: when the service is asked and what the page says (js/climateview.js, css/app.css), one-press owner sends,
two-press Autopilot suggestions, 30-minute offline gate, and Glass GH 50 °F floor (js/climateset.js, js/farmcore.js), by climate_page_check.py.
A fault names the first words of the line that has to fail.
"""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests = map(Path, sys.argv[1:4])
mode, *terms = sys.argv[4:]
faults = {
    "node": [
        ("a reading is new for an hour", "houses.js", "OLD = 45", "OLD = 60", "a reading 44 minutes old"),
        ("a 40-minute-old reading is still online", "houses.js", "OFFLINE = 30", "OFFLINE = 60", "a reading past 30 minutes"),
        ("an old reading is judged as if it were new", "houses.js", "The controllers are read every 15 minutes.`);\n        continue;", "The controllers are read every 15 minutes.`);", "an old reading is never read"),
        ("a house the service leaves out is dropped", "houses.js", "[...known.keys(), ...Object.keys(now)", "[...Object.keys(now)", "a controller silent"),
        ("the set point is judged to the degree", "houses.js", "if (under(h) > UNDER) add", "if (under(h) > 0) add", "three degrees under"),
        ("NONE is an alarm", "houses.js", "said && w.alarm !== 'NONE'", "said", "an alarm comes before"),
        ("the worst is not first", "houses.js", "rank[a.level] - rank[b.level]", "rank[b.level] - rank[a.level]", "an alarm comes before"),
        ("a stopped change is said twice", "houses.js", " || key.startsWith('block:')", "", "a change the service stopped"),
        ("a notice stays for a week", "houses.js", "< 24 * HOUR)", "< 168 * HOUR)", "a service notice is shown for a day"),
        ("a day with no reading is a day of noughts", "houses.js", "if (!hours.length) return null;", "", "a day with no reading"),
        ("a past hour counts by how often it was read", "houses.js", "p.hour === running ?", "true ?", "an hour read 8 times"),
        ("the hour under way counts whole", "houses.js", "p.hour === running ?", "false ?", "an hour read 8 times"),
        ("the low is the coldest hour's average", "houses.js", "Math.min(...of('t'), ...of('tmin'))", "Math.min(...of('t'))", "the low and the high"),
        ("a humidity of nought is bone dry", "houses.js", "fin(rh) && rh > 0", "fin(rh)", "a humidity of nought"),
        ("three old houses are three lines", "houses.js", "aged.length === list.length", "false", "every house gone old at once"),
        ("the night is held at the day's set point", "climatekit.js", "const set = p.setF(r.ms);", "const set = p.setF(p.startMs);", "a cold night is held near"),
        ("the hours before the first stage belong to it", "climatekit.js", "|| stages[stages.length - 1])[1]", "|| stages[0])[1]", "ahead, the set point is the stage"),
        ("a backup heater under the controller's is said to hold the house", "climatekit.js", "&& !(other.atF <= point(p.ms))", "", "a backup heater set under"),
        ("a day is judged damp from its average", "climatekit.js", "wet.filter(p => p.rh > damp)", "wet.filter(p => p.rh >= 70)", "the last day"),
        ("a glass-house heat start of 49 F is allowed in controls", "housecontrols.js", "glass: 50", "glass: 38", "the glass house floor is 50 F"),
        ("a vent moved leaves the heat behind", "housecontrols.js", "{ offset: set[t.id].offset + by }", "{ offset: set[t.id].offset }", "vents asked to open at 80"),
        ("a day moved leaves the night behind", "housecontrols.js", "points(['daysp', 'nitsp', 'difsp'])", "points(['daysp'])", "vents asked to open at 80"),
        ("a vent moved leaves the grower's own limits behind", "housecontrols.js", "set.steer[k].map(v => v + by)", "set.steer[k]", "Autopilot suggests the same"),
        ("a set point moves with Heat 1 out of Auto", "housecontrols.js", "if (set[HEAT[0]].mode !== 'AUTO') return", "if (false) return", "no set point and no heat moves"),
        ("the cost ignores the fuel", "housecontrols.js", "...(g.fuel && g.fuel !== 'natural-gas' && { dollarsPerTherm: null }) };", "};", "a heater size he wrote moves the gas"),
        ("the browser's copy wins over the plan", "housecontrols.js", " || (plan && plan.gear && plan.gear[kind])) continue;", ") continue;", "what one browser remembered is taken into the plan once"),
    ],
    "page": [
        ("the page asks with Climate off", "climateview.js", "if (!yes && App.state.view === 'climate') {", "if (false) {", "with Climate off"),
        ("the houses are asked for every minute", "climateview.js", "EVERY = 5 * 60000", "EVERY = 60000", "the houses are asked for again"),
        ("a hidden window goes on asking", "climateview.js", " && !document.hidden", "", "nothing is asked while the window"),
        ("a farm whose service is not joined is asked for houses", "climateview.js", "if (live.status.configured === true) {", "if (live.status) {", "a farm whose service is not joined"),
        ("another hour is led by the sentence about now", "climateview.js", "setText(B.say, near ?", "setText(B.say, true ?", "with the page on another hour"),
        ("a failure is not said", "climateview.js", "if (e) return { text: e.message + kept, act: 'again' };", "", "said in words: the service not reached"),
        ("a house can be changed before the service takes changes", "climateset.js", "(view.status() || {}).changes === true", "true", "where the service takes no changes"),
        ("an Autopilot suggestion sends in one press", "climateset.js", "const needsReview = h => of(h.id).suggested.size > 0 || 'pilot' in of(h.id).d;", "const needsReview = () => false;", "an Autopilot suggestion still takes two presses"),
        ("the first press sends on Autopilot", "climateset.js", "    async function check(h) {\n", "    async function check(h) {\n      setTimeout(() => answer('/houses/approve', { id: 'c1', confirm: 'a prog1=daysp:72' }), 0);\n", "an Autopilot suggestion still takes two presses"),
        ("the second press can follow at once", "climateset.js", "READ_IT = 1500", "READ_IT = 0", "an Autopilot suggestion still takes two presses"),
        ("the page says done on its own account", "climateset.js", "mine.said = { bad: false, text: note ? `${say} ${note}` : say };", "mine.said = { bad: false, text: 'Done.' };", "an owner change sends in one press"),
        ("a send goes out with a 40-minute-old reading", "climateset.js", "if (!isOffline(h)) return false;", "return false;", "a 40-minute-old reading sends nothing"),
        ("a glass-house heat start of 49 F is allowed", "farmcore.js", "glass: 50", "glass: 38", "the glass house refuses a heat start of 49 F"),
        ("the glass house is offered Put back below 50 F", "climateset.js", "if (canPutBack(h, key, rec)) {", "if (true) {", "the glass house shows no Put back below 50"),
        ("the glass house is offered Put it back below 50 F on a combined change", "climateset.js", "&& canUndo(h, back, afterSet, afterProg);", ";", "on Glass GH, a combined change from 40 F offers neither Put back nor Put it back"),
        ("a reading goes on after the window is hidden", "climateview.js", "    if (!busy) return;\n", "    if (busy || !busy) return;\n", "a reading under way when the window is hidden"),
        ("undoing may switch the last known heat off", "climateset.js", "const why = HC.coldAfter(settings(h).set, all(h), h.drives);\n      if (!why) return false;", "const why = HC.coldAfter(settings(h).set, all(h), h.drives);\n      if (why || !why) return false;", "undoing cannot switch off"),
        ("a change is judged by what was read before the last one", "climateset.js", "!((settings(h) || {}).askedAt >= of(h.id).sentAt);", "false;", "after a change is sent"),
        ("a held house can be stepped", "climateset.js", "if (h.hold) return 'Settings are locked: nothing can be sent to this house until you unlock them. It keeps running as it is.';", "", "a held house cannot be stepped"),
        ("on a phone the open house goes under the planner's header", "../css/app.css", "width: 100%; position: absolute; border-radius: 0; }", "width: 100%; border-radius: 0; }", "an open house can be closed there"),
    ],
}
CHECKS = {
    "node": [["node", "houses_test.cjs"], ["node", "housecontrols_test.cjs"]],
    "page": [["python3", "-I", "climate_page_check.py"]],
}
if mode == "list":
    print(json.dumps({k: len(v) for k, v in faults.items()}))
    sys.exit()

selected = [f for f in faults[mode] if not terms or any(t.lower() in f[0].lower() for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)

    def run():
        all_failed = []
        for *how, script in CHECKS[mode]:
            result = subprocess.run([*how, str(tests / script), str(copy), str(Path(tmp) / "shots")], capture_output=True, text=True, timeout=600)
            last = (result.stdout.strip().splitlines() or [""])[-1]
            try:
                all_failed.extend(json.loads(last[last.index("{"):])["failed"])
            except Exception:
                all_failed.append({"name": "no result: " + (result.stderr or result.stdout)[-300:]})
        return {"failed": all_failed}

    baseline = run()
    if baseline["failed"]:
        raise SystemExit("The unchanged check did not pass: " + json.dumps(baseline["failed"])[:600])
    for name, filename, before, after, line in selected:
        path = copy / "js" / filename
        original = path.read_text()
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            said = run()
        finally:
            path.write_text(original)
        found = any(f["name"].startswith(line) for f in said["failed"])
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print(json.dumps(said["failed"])[:500], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
