"""Deliberate faults of the soil meters: each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_soilmeter.py <app> <work> <tests> <plan.json> list | node | page [words…]

node: when a bed is watered next, and what stays of a history when a meter is placed, moved, replaced or taken out (soilmeter_test.cjs).
page: the page of a garden's meters (equipment_check.py). A fault names the first words of the line that has to fail.
"""

import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile

app, work, tests, plan = map(Path, sys.argv[1:5])
mode, *terms = sys.argv[5:]
faults = {
    "node": [
        ("a rise after a gap hides how the bed dries", "soilmeter.js", "else if (p.sensor >= low + WET) {", "else if (false) {", "a watering between two readings"),
        ("one point of noise is a watering", "soilmeter.js", "const WET = 2;", "const WET = 1;", "one point up on the sensor"),
        ("a silent week counts as drying", "soilmeter.js", "const BLIND = 1.5 * DAY;", "const BLIND = 30 * DAY;", "days in which the meter was not heard"),
        ("half a day of drying is enough to tell", "soilmeter.js", "return took >= DAY ?", "return took >= DAY / 4 ?", "a meter seen drying for less than a day"),
        ("the day is rounded up", "soilmeter.js", "Math.floor((level - line) / loss + 1e-9)", "Math.ceil((level - line) / loss)", "a bed at 62%"),
        ("a silent meter still tells a day", "soilmeter.js", "!last || now - last.ms > DAY ? 'silent'", "!last ? 'silent'", "a meter not heard for more than a day"),
        ("a meter with no marks is given a share", "soilmeter.js", "const level = marked ? own.reading.pctUsable : null", "const level = own.reading?.pctUsable ?? last?.sensor", "a meter with no marks"),
        ("the spot is lost on the way to the plan", "soilmeter.js", "fromTopFt: draft.ft ?? null, fromTopAt", "fromTopFt: null, fromTopAt", "a placed meter keeps its spot"),
        ("a spot off the end of the bed is taken", "equipment.js", "value < 0 || value > most) throw", "value < 0) throw", "a spot past the end"),
        ("a meter chosen from another bed stands in two", "soilmeter.js", "const done = there ? E.moveProbe(book, there.id, input, ctx) : E.placeProbe(", "const done = E.placeProbe(", "choosing a meter that stands"),
        ("a new meter carries the old one's record", "soilmeter.js", "input = { gateway, gatewayId, channel, probeId", "input = { ...draft.source, probeId", "a new meter on the same number"),
        ("a moved meter forgets how deep it is", "soilmeter.js", "depth: p.depthIn ?? ''", "depth: ''", "moved or replaced, a deep meter"),
        ("a deep meter chosen by its number is placed as a shallow one", "soilmeter.js", "on ? on.depthIn ?? '' : had", "on ? '' : had", "a standing meter chosen for another bed by its number"),
        ("a meter takes over the hardware ID of the one chosen before it", "soilmeter.js", "hardware: on || had ? own :", "hardware: on ? own :", "a standing meter chosen for another bed by its number"),
        ("a new meter takes the old one's hardware ID", "soilmeter.js", "hardware: mode === 'replace' ? '' : p.probeId || ''", "hardware: p.probeId || ''", "moved or replaced, a deep meter"),
        ("marking a meter again changes how fast its bed dried", "soilmeter.js", "own.pctOn(now, p.sensor)", "own.pctOn(p.ms, p.sensor)", "marked again in the middle"),
        ("saying the spot starts the history again", "equipment.js", "const updated = { ...prior, fromTopFt, fromTopAt", "const updated = { ...prior, startAt: ctx.now, fromTopFt, fromTopAt", "saying where a meter stands"),
        ("two devices: the spot is dropped in the join", "merge.js", "out.fromTopFt = ftVal;", "out.fromTopFt = null;", "a spot said on one device"),
    ],
    "page": [
        ("a meter just placed freezes the page", "soilmeterview.js", "if (drawn.length < 2) return card(", "if (drawn.length === 1) return card(", "A bed pressed 18 ft down"),
        ("a press is read from the wrong end of the bed", "soilmeterview.js", "(e.clientY - lines.top) / lines.height", "(lines.bottom - e.clientY) / lines.height", "A bed pressed 18 ft down"),
        ("an unmarked meter does not say it is estimated", "soilmeterview.js", "% of usable water, estimated.`", "% of usable water.`", "A meter with no marks"),
        ("the day to water is not named", "soilmeterview.js", "['today', 'tomorrow'][next.days]", "'soon'", "At 62%"),
        ("a meter with no spot is not asked about", "soilmeterview.js", "mine.fromTopFt == null;", "false;", "A meter placed before asks"),
        ("Undo of a meter taken out leaves it out", "soilmeterview.js", "`${seen.name} · taken out of bed ${bedOn(mine)}`, done.undoBook)", "`${seen.name} · taken out of bed ${bedOn(mine)}`, done.book)", "Taken out"),
        ("the readings of another meter are not offered", "soilmeterview.js", "others.length > 1 ? t.choice(", "false ? t.choice(", "A reading of another meter"),
        ("the page stays on the spot of a meter that is gone", "soilmeterview.js", "if (m.mode === 'spot' && !here.some(", "if (false && !here.some(", "A meter taken out elsewhere"),
        ("a meter whose bed is gone is not named", "soilmeterview.js", "looking && astray.length ?", "false ?", "A meter whose bed is gone"),
        ("a file loaded twice is saved twice without a word", "soilmeterview.js", "if (!add.length) throw", "if (false) throw", "A file of readings"),
        ("an odd jump is not said", "soilmeterview.js", "seen.health.anomaly.status === 'suspect' ? seen.health.anomaly.detail :", "", "In a house a jump"),
    ],
}
if mode == "list":
    print(json.dumps({k: len(v) for k, v in faults.items()}))
    sys.exit()

selected = [f for f in faults[mode] if not terms or any(t.lower() in f[0] for t in terms)]
selected = selected[int(os.environ.get("FROM", 0)):int(os.environ.get("TO", len(selected)))]
missed, broken, caught = [], [], []
work.mkdir(parents=True, exist_ok=True)
with tempfile.TemporaryDirectory(dir=work) as tmp:
    copy = Path(tmp) / "app"
    shutil.copytree(app, copy)
    if mode == "node":
        (copy / "tests").mkdir()
        check = copy / "tests/soilmeter_test.cjs"
        shutil.copy2(tests / check.name, check)
        shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
        command = ["node", str(check), str(copy), str(plan)]
    else:
        command = ["python3", "-I", str(tests / "equipment_check.py"), str(copy)]

    def run():
        result = subprocess.run(command, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])

    for name, filename, before, after, line in selected:
        path = copy / "js" / filename
        original = path.read_text()
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        try:
            result, said = run()
        finally:
            path.write_text(original)
        found = bool(said) and any(label.startswith(line) for label in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
