"""Deliberate faults of what was looked at, sprayed and released (js/pestlog.js, #1551). Each is put into a copy of the app folder, and the line of
pest_record_test.cjs named beside it must fail.
usage: python3 -I mutate_pest_record.py <app> <scratch> <tests-dir> <plan.json> [node | list] [words…]
"""
import json, shutil, subprocess, sys
from pathlib import Path
app, scratch, tests, plan = [Path(x).resolve() for x in sys.argv[1:5]]
mode = sys.argv[5] if len(sys.argv) > 5 else "node"; words = [w.lower() for w in sys.argv[6:]]
P, M, G, I = "js/pestlog.js", "js/merge.js", "js/planshape.js", "js/planio.js"
FAULTS = [
 ("nobody is kept out", P, "x.until === null || x.until > now)", "x.until === null)", "House A sprayed until 9:25"),
 ("keep out counts from when the spray began", P, "instant(last, row.end)", "instant(last, row.start)", "House A sprayed until 9:25"),
 ("a bed nobody may go into is picked", P, "until: until !== null && until > now ? until : 0", "until: 0", "no wait on the label"),
 ("one day after Sunday evening is Monday", P, "plus(last, (known(row.phi, 365) ?? NaN) + 1)", "plus(last, known(row.phi, 365) ?? NaN)", "one day on the label"),
 ("a bed is held by the spray beside it", P, "(!bedId || !p.bedIds.length || p.bedIds.includes(bedId))", "true", "the bed beside a sprayed one"),
 ("the last spray read decides the day", P, "if (got.from > (out.from || ''))", "if (got.from)", "of two sprays on a bed"),
 ("the last spray read decides the hour", P, "got.until > (out.until || 0)", "got.until < (out.until || 0)", "of two sprays on a bed"),
 ("hours never entered are none", P, "until = ended + (known(row.rei, 720) ?? NaN) * HOUR;", "until = ended + (known(row.rei, 720) ?? 0) * HOUR;", "a figure never entered"),
 ("days never entered are none", P, "unknown: until === null || days === null", "unknown: until === null", "one figure of the two missing"),
 ("a spray past midnight ended the morning before", P, "row.end < row.start ? plus(row.day, 1) : row.day", "row.day", "a spray past midnight"),
 ("the clock change shortens the hours to stay out", P, "return new Date(y, m - 1, d, h, min).getTime();", "return Date.UTC(y, m - 1, d, h + 4, min);", "hours to stay out are real hours"),
 ("the next release is a day late", P, "plus(row.day, row.weeks * 7)", "plus(row.day, row.weeks * 7 + 1)", "sachets hung May 31"),
 ("the order day is the day it is hung", P, "plus(due, -(row.lead || 0))", "due", "sachets hung May 31"),
 ("one bed hung again answers for them all", P, "for (const id of left) seen.add(key + id);", "seen.add(key);", "hung again on one bed only"),
 ("sachets are asked for where nothing grows", P, "!due || (grows && !grows(place.gardenId, bedIds, due))", "!due", "a release with no next one"),
 ("ordered can't be taken back", P, "ordered: given(day) ? dayOf(day, 'the day it was ordered') : undefined }), at);", "ordered: given(day) ? dayOf(day, 'the day it was ordered') : row.ordered }), at);", "ordered is kept"),
 ("a clean look answers nothing", P, "(x.none ? !x.code || x.code === row.code : x.code === row.code)", "x.code === row.code", "a look that found nothing"),
 ("any look answers a find", P, "(x.none ? !x.code || x.code === row.code : x.code === row.code)", "true", "a look at another bed"),
 ("no thrips answers a find of aphids", P, "(x.none ? !x.code || x.code === row.code : x.code === row.code)", "(x.none || x.code === row.code)", "a look for one problem that found none"),
 ("what was looked for is forgotten", P, "return { none: true, code: text(f.code) };", "return { none: true };", "a look for one problem that found none"),
 ("a look anywhere in the garden answers it", P, "later.some(x => covers(x, p.gardenId, id))", "later.some(x => covers(x, p.gardenId))", "a look at another bed"),
 ("the photos of an entry taken out are forgotten", P, "(isObj(row) && Array.isArray(row.photos) ?", "(isObj(row) && !row.gone && Array.isArray(row.photos) ?", "the photos of a look"),
 ("an entry taken out stays on the list", P, " && !row.gone)", ")", "the list is the newest day first"),
 ("an entry with no place is kept", P, "    if (!out.size) throw Error('Choose where.');\n", "", "what cannot be a record"),
 ("a day that is not on the calendar is kept", P, " || at.getUTCMonth() !== m[2] - 1", "", "what cannot be a record"),
 ("an entry turns into another kind", P, "had && had.kind !== kind", "false", "what cannot be a record"),
 ("a bed named beside its garden narrows it", P, "(had.bedIds.length && ids.length ? [...new Set([...had.bedIds, ...ids])] : [])", "[...had.bedIds, ...ids]", "a garden named whole"),
 ("a day that does not read stops the page", P, "Number.isFinite(new Date(ms).getTime()) ? new Date(ms).toISOString().slice(0, 10) : ''", "new Date(ms).toISOString().slice(0, 10)", "an entry that does not read"),
 ("loose ones refill the sachets", P, "`${row.product}|${row.form}|${place.gardenId}|`", "`${row.product}|${place.gardenId}|`", "loose ones let go"),
 ("a house hung whole is never answered bed by bed", P, "['', ...((beds && beds(place.gardenId)) || [])]", "['']", "a house hung whole"),
 ("one bed looked at answers for the house", P, "ids.length > 0 && ids.every(", "ids.length > 0 && ids.some(", "a find in the whole house"),
 ("a cover is a fault of the plan", G, "'release', 'cover'].includes", "'release'].includes", "a cover is kept"),
 ("the insect a cover keeps out is lost", P, "cover: f => ({ why: text(f.why) })", "cover: () => ({})", "a cover is kept"),
 ("a figure that does not read is none", P, "(typeof x === 'number' && x >= 0 && x <= hi ? x : null)", "(typeof x === 'number' && x >= 0 && x <= hi ? x : x === null || x === undefined ? null : 0)", "a spray that does not read"),
 ("a spray whose place does not read is dropped", P, " && !row.gone)", " && !row.gone && Array.isArray(row.places))", "a spray that does not read"),
 ("a garden that is not there is not noted", G, "if (!isObj(place) || !gardens.has(place.gardenId)) note(`${here}.places`", "if (false) note(`${here}.places`", "an entry that does not read"),
 ("half of each phone's entry is joined", M, "'lrfNext.waterFeed.pests.log.*': joinBesides(['note', 'by', 'ordered']),", "'lrfNext.waterFeed.pests.log.*': joinKept,", "one spray put right on both"),
 ("a note puts back the hours to stay out", M, "'lrfNext.waterFeed.pests.log.*': joinBesides(['note', 'by', 'ordered']),", "'lrfNext.waterFeed.pests.log.*': joinLater,", "a note written offline"),
 ("a note is lost to a correction", M, "same(m[k], s[k]) ? t : same(t[k], s[k]) ? m : late;", "mine ? m : t;", "a note written offline"),
 ("an order is lost to a count put right", M, "joinBesides(['note', 'by', 'ordered'])", "joinBesides(['note', 'by'])", "an order pressed on one phone"),
 ("a new name puts back an old label", M, "joinBesides(['name', 'off'])", "joinLater", "a label put right on one phone"),
 ("an emptied book loses the entries", M, "'probePlacements', 'pests', 'forecasts', 'asks'];", "'probePlacements', 'forecasts', 'asks'];", "a phone whose book was emptied"),
 ("a backup of these alone says nothing", I, "if (pests) parts.push(", "if (false) parts.push(", "a backup that holds only these"),
]
if mode == "list": print(json.dumps({"node": len(FAULTS)})); sys.exit(0)
faults = [f for f in FAULTS if not words or any(w in f[0].lower() for w in words)]
copy = scratch / "mutant-pests"
if copy.exists(): shutil.rmtree(copy)
shutil.copytree(app, copy, ignore=shutil.ignore_patterns("dev"))
originals = {f: (copy / f).read_text(encoding="utf-8") for f in (P, M, G, I)}
def run():
    out = subprocess.run(["node", str(tests / "pest_record_test.cjs"), str(copy), str(plan)], capture_output=True, text=True, timeout=120)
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
print(json.dumps({"set": "pests", "mode": mode, "faults": len(faults), "caught": len(caught), "missed": missed, "broken": broken}, ensure_ascii=False))
sys.exit(1 if missed or broken else 0)
