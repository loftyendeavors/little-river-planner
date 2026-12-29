"""Deliberate faults in how long a picking keeps (js/keeping.js): each must fail tests/keeping_test.cjs with an assertion.
usage: python3 mutate_keeping.py <repo-dir> <faults-dir> <tests-dir>"""
import os, re, shutil, subprocess, sys
from pathlib import Path

repo, work, tests = map(Path, sys.argv[1:4])
FAULTS = [
    ("the newest picking leaves first", "b.date.localeCompare(a.date))", "a.date.localeCompare(b.date))"),
    ("a lot is worth its whole picking", "Math.min(left, p.amount)", "p.amount"),
    ("a picking of another week is drawn on", "[x.row, x.unit, x.week]", "[x.row, x.unit]"),
    ("a picking in another unit is drawn on", "[x.row, x.unit, x.week]", "[x.row, x.week]"),
    ("free with no picking behind it is dropped", "if (left > 0)", "if (left > 1e9)"),
    ("old only on the last day", "days * 2 >= keeps", "days >= keeps"),
    ("gone on its last good day", "days > keeps", "days >= keeps"),
    ("the grower's days are passed over", "if (mine) return mine;", ""),
    ("storage weeks are read as days", "weeks * 7", "weeks"),
    ("half a day is taken as typed", "Number.isInteger(crop.freshDays)", "Number.isFinite(crop.freshDays)"),
    ("a crop is matched by the start of its name", "said.includes(` ${w} `)", "said.includes(` ${w}`)"),
]
source, bad = (repo / "js/keeping.js").read_text(), 0
for i, (name, was, now) in enumerate(FAULTS):
    app = work / f"keeping-{i}"
    shutil.copytree(repo / "js", app / "js", dirs_exist_ok=True)
    changed = source.replace(was, now)
    (app / "js/keeping.js").write_text(changed)
    got = subprocess.run(["node", "--test", "--test-reporter=tap", str(tests / "keeping_test.cjs")], env={**os.environ, "LRF_APP": str(app)}, capture_output=True, text=True).stdout
    caught = changed != source and "ERR_ASSERTION" in got and re.search(r"^# pass [1-9]", got, re.M)
    bad += not caught
    print(("caught  " if caught else "MISSED  ") + name)
print(f"{len(FAULTS) - bad} of {len(FAULTS)} caught")
sys.exit(bool(bad))
