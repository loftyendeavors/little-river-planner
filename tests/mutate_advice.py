"""Deliberate faults of the season's record of advice (#317): each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_advice.py <app> <work> <tests> <plan.json> list | node | page [words…]

node: the record's rules, its shape, its notes and its join (advice_record_test.cjs). page: the list, a backup and a restore,
and Water and feed switched off (advice_record_check.py). A fault names the first words of the line that has to fail.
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
        ("leak answers overwrite each other in one week", "advicelog.js",
         "const unitId = observed + '|' + (evidence.kind || 'draw') + '|' + item.source;",
         "const unitId = '1|draw|' + item.source;",
         "both leak dismissals"),
        ("leak answers drop observed timestamp", "advicelog.js",
         "const observed = Number.isFinite(rawObserved) ? rawObserved : null;",
         "const observed = null;",
         "leak answers keep the dismissed observation time"),
        ("a day's run is kept over its advice", "advicelog.js",
         "return keep(book, gardenId, day, today => ({ ...today, ran: row }));",
         "return keep(book, gardenId, day, today => ({ ran: row }));",
         "a week with one watering suggestion and one tripped link"),
        ("each day is kept in a week of its own", "advicelog.js",
         "return gardenId + '|' + weekOf(day);", "return gardenId + '|' + day;",
         "one record per house per week"),
        ("weeks start on Sunday", "advicelog.js",
         "thursday.setUTCDate(d.getUTCDate() + 3 - ((d.getUTCDay() + 6) % 7));", "thursday.setUTCDate(d.getUTCDate() + 3 - d.getUTCDay());",
         "a week is ISO"),
        ("a link that says fine counts as tripped", "advicelog.js",
         "if (got.status === 'look') tripped.add(l.key);", "tripped.add(l.key);",
         "a link that only says fine"),
        ("minutes past a day are taken", "advicelog.js",
         "n < 0 || n > MAX_MINUTES)", "n < 0)",
         "minutes outside 0 to a day"),
        ("the advice is joined half from each side", "merge.js",
         "'lrfNext.waterFeed.weeks.*.days.*.advised', ", "",
         "the same advice changed on both"),
        ("a week's day is taken whole, so the other device's part is lost", "merge.js",
         "    'lrfNext.waterFeed.weeks.*': joinMissing,\n", "    'lrfNext.waterFeed.weeks.*': joinLater,\n",
         "two devices editing the same week and day"),
        ("minutes past a day are not noted", "planshape.js",
         "m >= 0 && m <= 1440)", "m >= 0)",
         "minutes past a day and a day that is not"),
        ("a day that is not on the calendar is not noted", "planshape.js",
         "if (!isDay(day) || day.length !== 10) note(", "if (false) note(",
         "minutes past a day and a day that is not"),
    ],
    "page": [
        ("the list is not drawn under Season", "waterview.js",
         "if(period==='Season') content.push(adviceBoard(garden));", "",
         "Irrigation, Season lists the week"),
        ("the tripped links are left off the list", "waterview.js",
         "tripped.length ? h('span.wf-note'", "false ? h('span.wf-note'",
         "Irrigation, Season lists the week"),
        ("the record is left out of a backup", "app.js",
         "'harvestEntries', 'waterFeed'];", "'harvestEntries'];",
         "the record survives a backup and a restore"),
        ("the Water page stays drawn when the part is off", "waterview.js",
         "for (const id of ['wfWrap', 'waterWeek']) document.getElementById(id)?.replaceChildren();", "",
         "with Water and feed off the record's list is not shown"),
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
        check = copy / "tests/advice_record_test.cjs"
        shutil.copy2(tests / check.name, check)
        shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
        command = ["node", str(check), str(copy), str(plan)]
    else:
        check = tests / "advice_record_check.py"
        command = ["python3", "-I", str(check), str(copy)]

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
