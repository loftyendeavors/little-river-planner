"""Deliberate faults for the Delay calendar's look ahead (#759): each is put into a copy of the app folder, and delay_fit_check.py,
which passes with no fault in it, must fail.
usage: python3 -I mutate_delay_fit.py <app> <scratch> <tests-dir> [page | list] [words…]
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"; words = [w.lower() for w in sys.argv[5:]]
SV = "js/sowview.js"; AW = "js/appwork.js"
PAGE = [
 ("asking does not put the guard rails' question", "js/app.js", "const no = options.unchecked ? null : Rails.refusal(", "const no = options.unchecked || options.ask ? null : Rails.refusal("),
 ("the save does not check again", AW, "ops, { quiet: !!options.quiet }))", "ops, { quiet: !!options.quiet, unchecked: true }))"),
 ("looking at a day saves it", AW, "const got = judge(step.ops, { ask: true });", "const got = judge(step.ops, { ask: true });\n      if (!got.refused) commit('looked', step.ops);"),
 ("a refused shortcut is still offered", SV, "out.blocked = f; out.quick = null;", "out.blocked = f;"),
 ("the offered day may book the ground twice", SV, "(!f.engine.conflicts(p, r).length && ", "("),
 ("a day that changes the season is saved without saying", SV, "if (ui.pop.ask !== k && beforeSave(t, f))", "if (false)"),
 ("a day left booked twice passes in silence", SV, "[twiceText(t, f), seasonText(t, f)]", "[seasonText(t, f)]"),
]
if mode == "list": print(json.dumps({"page": len(PAGE)})); sys.exit(0)
faults = [f for f in PAGE if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-delay-fit"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = subprocess.run([sys.executable, "-I", str(tests / "delay_fit_check.py"), str(copy), str(scratch / "mutant-delay-fit-shots")], capture_output=True, text=True, timeout=600).stdout
    try: names = json.loads(out[out.rfind('{"passed"'):])["failed"]
    except Exception: names = None
    if name is None:
        if names != []: print("with no fault in it the check does not pass: " + out[-600:]); sys.exit(1)
        continue
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + "; ".join((names or [])[:2])[:200], flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
