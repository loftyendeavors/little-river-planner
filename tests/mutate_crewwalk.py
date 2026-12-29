"""Deliberate faults for a helper's farm walk (js/crewwalk.js, and its place in js/crewtake.js, #482). Each is put into a copy of the app folder, and the
line of crewwalk_test.cjs named beside it must fail.
usage: python3 -I mutate_crewwalk.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
C, D = "js/crewwalk.js", "js/crewtake.js"
FAULTS = [
 ("a reading goes in with nobody's name", C, "part, id, sign(kept))", "part, id, kept)", "(plants) is kept"),
 ("a leak's To do has nobody's name", C, "t => ({ ...sign(t), at: t.body.at })", "t => t", "with who found it"),
 ("a leak mended goes as a reading", C, "if (part === 'leaks' && had[id] && row.result === 'found') continue;", "", "with who found it"),
 ("the job for limp plants stays on the phone", C, "if (Object.keys(parts).length || jobs.length) walks.push({ gardenId: walk.gardenId, day: walk.date, parts, jobs });", "if (Object.keys(parts).length) walks.push({ gardenId: walk.gardenId, day: walk.date, parts, jobs: [] });", "the job for limp plants"),
 ("the side the meter stood on is not judged again", C, "feel: row.feel, meter, at }", "feel: row.feel, at }", "a meter their squeeze proves wrong"),
 ("an earlier reading takes the place of a later one", C, "had.at >= r.at", "false", "the later stands"),
 ("their own go by the clock", C, "(mine(had, r) ? had.seq >= r.seq : had.at >= r.at)", "(had.at >= r.at)", "a phone whose clock was set back"),
 ("what the grower marked is taken out", C, "row === null ? !had || !mine(had, r) :", "row === null ? !had :", "only what they marked themselves"),
 ("the note under a find is lost", C, "was && was.note ?", "false ?", "keeps the note under it"),
 ("a reading of a planting that is gone goes in", C, "if (row.plantingId && !plantings.has(row.plantingId))", "if (false)", "a reading of what is gone"),
 ("a bed of another house goes in", C, "some(id => id && !beds.has(id))", "some(() => false)", "a bed of another"),
 ("a house that is gone is written of", C, "if (!plan.gardens.some(g => g.id === gardenId)) throw", "if (false) throw", "a house that is gone"),
 ("a reading under another name goes in", C, "if (!kept) throw Error('It could not be read.');", "if (!kept) { book = next; continue; }", "a house that is gone"),
 ("a helper names what is in a photo", C, "const { beds, spots, namedBy, namedAt, keptUnknown, ...said } = row;", "const { beds, spots, ...said } = row; if (row.namedBy) return { ...book, walks: { ...book.walks, [keyOf(w)]: { ...walkOf(book, w), problems: { [id]: { ...row, at } } } } };", "never taken from a helper"),
 ("a page of the grower's is passed by a helper", C, "if (GROWERS_PAGES.includes(id)) throw", "if (false) throw", "never taken from a helper"),
 ("a photo of anything goes in", C, "/^walk-[\\w-]{4,60}$/.test(x.id)", "true", "only a photo"),
 ("a photo from an address goes in", C, "/^data:image\\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(x.uri)", "true", "only a photo"),
 ("a house waits before its end", D, "data.parts.pages.finish && CrewWalk.waits", "CrewWalk.waits", "waits for the grower, once"),
 ("two who finished one house are told twice", D, "`walk-${data.gardenId}`", "r.id", "waits for the grower, once"),
 ("a house waits though its move is picked", C, "own(w.picks, 'way') || ", "", "no longer waits"),
 ("a house waits though the grower finished it", C, " || (own(w.pages, 'finish') && !w.pages.finish.rec)", "", "no longer waits"),
 ("a house walked last week answers for this one", C, "filter(w => w.date >= x.day)", "filter(() => true)", "no longer waits"),
 ("what the readings leave to do is on nobody's list", C, "if (own(mapOf(mapOf(parts).pages), 'finish')) {", "if (false) {", "on the list from the end"),
 ("a helper's end of a house takes the week's jobs off the list", C, "...Object.fromEntries(theirs)", "", "the week’s jobs and the move"),
 ("a problem that is gone leaves its job", C, "Jobs().withoutGone({ ...kept, tasks: { ...kept.tasks, ...Object.fromEntries(theirs) } }, gardenId, r.day)", "({ ...kept, tasks: { ...kept.tasks, ...Object.fromEntries(theirs) } })", "answers Gone"),
 ("a helper's later record undoes the grower's name", C, "const code = was ? { code: was.code } : {};", "const code = {};", "name for a find stands"),
 ("a helper says that fruit has set", C, "const { newClusters, fruitSet, ...said } = row;", "const { ...said } = row;", "fruit has set"),
 ("a record passes for another helper's", C, "if (r.by && !r.id.startsWith(", "if (false && !r.id.startsWith(", "another helper’s number"),
 ("a photo there was no room for is given up", C, "named.has(x.id) ? !has(x.id) :", "named.has(x.id) ? false :", "asked for again"),
 ("what a helper took out comes back from a device that had not heard", D, "if (walks !== walksOf(side)) out", "if (false) out", "stays out when a device"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-crewwalk"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (C, D)}
def run():
    out = subprocess.run(["node", str(tests / "crewwalk_test.cjs"), str(copy), str(plan)], capture_output=True, text=True, timeout=120)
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
print(json.dumps({"set": "crewwalk", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
