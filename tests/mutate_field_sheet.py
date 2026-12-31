"""Deliberate faults for the crew's sheets (#755: what waits for its bed, a bed cleared before it is planted, shared notes): each is put into a copy of the app
folder, and field_sheet_check.py, which passes with no fault in it, must fail.
usage: python3 -I mutate_field_sheet.py <app> <scratch> <tests-dir> [page | list] [words…]
"""
import json, os, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests = [Path(x).resolve() for x in sys.argv[1:4]]
mode = sys.argv[4] if len(sys.argv) > 4 else "page"; words = [w.lower() for w in sys.argv[5:]]
FS, SV = "js/fieldsheet.js", "js/sowview.js"
PAGE = [
 ("a job whose bed is taken stands with the work to do", FS, "for (const j of free(iso, jobs)) byBed", "for (const j of jobs) byBed"),
 ("a job whose bed is taken is on no sheet", FS, "      if (!until) continue;\n", "      continue;\n"),
 ("a late job goes on waiting for a bed that is free", FS, "free > (iso > now ? iso : now) ? free", "free > iso ? free"),
 ("the bed is free on the last day the old crop stands", SV, "E.d2s(E.addDays(until, 1))", "E.d2s(until)"),
 ("a blocked job gets a box on the nursery's sheet", "js/nurserysheet.js", "t.state === 'skipped' || free ? h('i')", "t.state === 'skipped' ? h('i')"),
 ("towers to clear and plant again share one line, with no variety", FS, "together(j, tower && into.length > 0)", "together(j, false)"),
 ("out and in again part at the foot of a page", FS, "el.toggleAttribute('data-next', l.beds.length === 1", "el.toggleAttribute('data-next', false && l.beds.length === 1"),
 ("a sowing in rows beside another's counts only its own rows", SV, "if (beside) beside.rows += r.rows;", "if (beside) beside.rows += 0;"),
 ("a note no one shared is printed", "js/paper.js", "root.LRFWeek.sharedOf(engine.planting(x.id), x.kind)", "root.LRFWeek.noteOf(engine.planting(x.id), x.kind)"),
 ("a note is printed with all that is planted, whoever's it is", "js/paper.js", "root.LRFWeek.sharedOf(engine.planting(x.id), x.kind)", "Object.values(((App.state.plan.plantings.find(p => (p.tasks || {}).share) || {}).tasks || {}).share || {})[0] || ''"),
 ("the switch writes over another bed's own note", SV, "if (typed() !== was) App.noteWork", "App.noteWork"),
 ("off and on again, the switch takes another bed's note for words just typed", SV, "if (typed() !== was) App.noteWork", "if (typed() !== noteOf(byKey(t.key) || t)) App.noteWork"),
 ("late, a job with one bed taken is on hold whole", "js/weeksheet.js", "late.flatMap(t => Tasks().desk.byBed(t, App.today()))", "late.map(t => ({ t, free: Tasks().desk.freeOn(t) > App.today() ? Tasks().desk.freeOn(t) : '' }))"),
 ("the switch goes on with the first word written", "js/appwork.js", "after: Week.withNote(p, item.kind, note) }", "after: Week.share(Week.withNote(p, item.kind, note), item.kind, true) }"),
]
if mode == "list": print(json.dumps({"page": len(PAGE)})); sys.exit(0)
faults = [f for f in PAGE if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-field-sheet"; caught, missed, broken = [], [], []
for name, rel, was, new in ([(None, None, None, None)] if faults else []) + faults:
    if copy.exists(): shutil.rmtree(copy)
    shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
    if name is not None:
        f = copy / rel; s = f.read_text(encoding="utf-8")
        if s.count(was) != 1: broken.append(name); print(f"BROKEN {name} :: the text to change is there {s.count(was)} times", flush=True); continue
        f.write_text(s.replace(was, new), encoding="utf-8")
    out = subprocess.run([sys.executable, "-I", str(tests / "field_sheet_check.py"), str(copy), str(scratch / "mutant-field-sheet-shots")], capture_output=True, text=True, timeout=600).stdout
    try: names = json.loads(out[out.rfind('{"passed"'):])["failed"]
    except Exception: names = None
    if name is None:
        if names != []: print("with no fault in it the check does not pass: " + out[-600:]); sys.exit(1)
        continue
    (caught if names else missed).append(name)
    print(("caught " if names else "MISSED ") + name + " :: " + "; ".join((names or [])[:2])[:200], flush=True)
print(json.dumps({"mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}))
