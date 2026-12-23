"""Deliberate faults for the field jobs of a day (#758): each is put into a copy of the app folder, and field_jobs_check.py, which
passes with no fault in it, must fail.
usage: python3 -I mutate_field_jobs.py <app> <scratch> <tests-dir> [page | list] [words…]
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"; words = [w.lower() for w in sys.argv[5:]]
SV = "js/sowview.js"
PAGE = [
 ("a held bed's job is put in the button", SV, "const free = run.filter(t => t.id === id && !bedText(t));", "const free = run.filter(t => t.id === id);"),
 ("the press does not look the jobs up again", SV, "    const { keep, left } = stillFree(drawn), now = App.today();\n    if", "    const now = App.today(), left = [], keep = drawn.map(j => ({ ...j, key: tasks().find(t => t.items().some(i => i.id === j.id)).key }));\n    if"),
 ("a partial row is recorded and counted whole", SV, "const jobs = free.flatMap(t => t.line.open.map(m => {", "const jobs = free.flatMap(t => t.line.members.map(m => {"),
 ("beds sort as words, Tower 10 before Tower 9", SV, "const natural = (a, b) => String(a).localeCompare(String(b), undefined, { numeric: true });\n  const areaOf", "const natural = (a, b) => String(a).localeCompare(String(b));\n  const areaOf"),
]
if mode == "list": print(json.dumps({"page": len(PAGE)})); sys.exit(0)
faults = [f for f in PAGE if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-field-jobs"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = subprocess.run([sys.executable, "-I", str(tests / "field_jobs_check.py"), str(copy), str(scratch / "mutant-field-jobs-shots")], capture_output=True, text=True, timeout=600).stdout
    try: names = json.loads(out[out.rfind('{"passed"'):])["failed"]
    except Exception: names = None
    if name is None:
        if names != []: print("with no fault in it the check does not pass: " + out[-600:]); sys.exit(1)
        continue
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + "; ".join((names or [])[:2])[:200], flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
