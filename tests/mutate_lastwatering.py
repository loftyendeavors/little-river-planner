"""Deliberate faults of the last watering: each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_lastwatering.py <app> <work> <tests> <plan.json> list | node | page [words…]

node: when a rise may be claimed at a zone's meter, and the forecast beside it (lastwatering_test.cjs).
page: its card on Water (water_week_check.py). A fault names the first words of the line that has to fail.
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
        ("a silent meter claims a rise", "lastwatering.js", "p.ms <= raw.end + NEAR).reduce(", "p.ms <= raw.end + 24 * NEAR).reduce(", "a reading that comes more than two hours after"),
        ("an old reading stands for the soil before the run", "lastwatering.js", "p.ms >= raw.ms - NEAR &&", "p.ms >= 0 &&", "a reading more than two hours before"),
        ("rain is taken for the run's water", "lastwatering.js", "const RAIN = 0.05;", "const RAIN = 50;", "a day with rain"),
        ("rain nobody read is taken for a dry day", "lastwatering.js", "known.length < fell.length ? 'unknown' : 'dry'", "'dry'", "rain that is not known"),
        ("only the day a run started is asked for rain", "lastwatering.js", "const days = new Set([farmDay(to)]);", "const days = new Set([farmDay(from)]); to = from;", "a run late at night"),
        ("the forecast stands beside rain it never counted", "lastwatering.js", "rainOver(before.ms, last.ms, farmDay, rainOn) !== 'dry'", "false", "a rise before midnight"),
        ("a run just ended is called silent", "lastwatering.js", "now - raw.end < NEAR ? 'early'", "false ? 'early'", "a run that ended an hour ago"),
        ("a meter with no marks is read in usable water", "lastwatering.js", ".filter(m => m.own?.bands.source === 'meter')", "", "a meter without both marks"),
        ("one pulse of many is judged", "lastwatering.js", "const PULSES = 3;", "const PULSES = 30;", "a zone watered in pulses"),
        ("a skipped run counts as water", "lastwatering.js", "g.chosen.status !== 'Skipped'", "true", "no run in the last seven days"),
        ("an old run is still the last watering", "lastwatering.js", "const BACK = 7 * DAY;", "const BACK = 70 * DAY;", "no run in the last seven days"),
        ("the lowest reading after is taken for the rise", "lastwatering.js", "top && top.pct >= p.pct ? top : p", "top && top.pct <= p.pct ? top : p", "61% before and 70% after"),
        ("the forecast forgets what the crop drinks", "lastwatering.js", "* use / soil.tawIn * 100", "* 0", "the forecast is the run"),
        ("the forecast is of another day", "lastwatering.js", "find(d => d.date === day)", "at(0)", "with no approved week"),
        ("the wettest meter is shown", "lastwatering.js", "(a.before?.pct ?? 101) - (b.before?.pct ?? 101)", "(b.before?.pct ?? 101) - (a.before?.pct ?? 101)", "of two meters"),
    ],
    "page": [
        ("the card stands with no reading behind it", "lastwateringview.js", "silent: ['No reading since'", "silent: ['Up 9 points'", "a meter not heard since the run"),
        ("nobody is asked to feel the soil", "lastwateringview.js", "feel = it.state === 'silent'", "feel = false", "a meter not heard since the run"),
        ("under the forecast reads as over it", "lastwateringview.js", "off < 0 ? 'under forecast'", "off > 0 ? 'under forecast'", "the last watering says how far"),
        ("Why stays shut", "lastwateringview.js", "why = open ? '' : z.id;", "why = '';", "its Why opens"),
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
        check = copy / "tests/lastwatering_test.cjs"
        shutil.copy2(tests / check.name, check)
        command = ["node", str(check), str(copy), str(plan)]
    else:
        command = ["python3", "-I", str(tests / "water_week_check.py"), str(copy)]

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
