"""Deliberate faults of the farm walk's records (#451): each is put into a copy of the app, and the line named for it has to fail.

  python3 -I mutate_walk.py <app> <work> <tests> <plan.json> list | node | page [words…]

node: the writers, the week, the run-off check, the shape, the notes and the join (walk_record_test.cjs). page: a walk's photo
through a backup and a restore (advice_record_check.py). A fault names the first words of the line that has to fail.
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
        ("a repair only ticks the task", "walklog.js",
         "if (row.on) {\n      repair.fixedAt = row.at;\n      repair.fixedOn = row.on;\n    }", "if (false) {\n      repair.fixedAt = row.at;\n      repair.fixedOn = row.on;\n    }", "one repair closes"),
        ("a backdated repair drops fixedOn", "walklog.js",
         "      repair.fixedOn = row.on;", "      /* dropped fixedOn */", "a backdated leak repair"),
        ("unticking a repair leaves fixedOn behind", "walklog.js",
         "      delete repair.fixedOn;", "      /* kept fixedOn */", "a backdated leak repair"),
        ("the leak photo is forgotten when its task goes", "walklog.js",
         ".concat(rows(w.leaks))", "", "one repair closes"),
        ("a clear check replaces the original find", "walklog.js",
         "'none|' + zoneId", "'split'", "one repair closes"),
        ("a split can be saved on another valve's bed", "walklog.js",
         "if (!zone.beds?.includes(bedId))", "if (false)", "the walk refuses a leak"),
        ("a repair before a find is not noted", "planshape.js",
         "if (found && given(row.fixedAt)", "if (false && given(row.fixedAt)", "a repaired leak and a midday"),
        ("a repair day before a find is not noted", "planshape.js",
         "if (found && given(row.fixedOn)", "if (false && given(row.fixedOn)", "a repaired leak and a midday"),
        ("a lost midday reading is allowed through", "merge.js",
         "'drain', 'leaks', 'turgor', 'problems'", "'drain', 'leaks', 'problems'", "a lost midday answer"),
        ("a lost find is allowed through", "merge.js",
         "'drain', 'leaks', 'turgor', 'problems'", "'drain', 'turgor', 'problems'", "a lost midday answer"),
        ("the midday reading from the last phone to sync wins", "merge.js",
         "'lrfNext.waterFeed.walks.*.turgor.*': joinLater,", "'lrfNext.waterFeed.walks.*.turgor.*': joinEarlier,", "a later crop answer"),
        ("the photos of a walk on no real day are forgotten", "walklog.js",
         "const named = rows(book && book.walks).flatMap(", "const named = walks(book).flatMap(", "a walk on a day that is no day"),
        ("the last phone to sync wins", "merge.js",
         "return (mineAt - theirsAt) * sign > 0 ? m : t;", "return t;", "two phones offline on one walk"),
        ("times are compared as text", "merge.js",
         "const ms = isObj(rec) && typeof rec.at === 'string' ? Date.parse(rec.at) : NaN;\n    return Number.isFinite(ms) ? ms : null;",
         "return isObj(rec) && typeof rec.at === 'string' ? Number(rec.at.replace(/\\D/g, '').slice(0, 14)) : null;", "times are compared as times"),
        ("a time that does not read wins", "merge.js",
         "if (mineAt === null && theirsAt !== null) return t;", "if (mineAt === null && theirsAt !== null) return m;", "a time that does not read"),
        ("one time for two readings is not reported", "merge.js",
         "if (mineAt === null && theirsAt !== null) return t;\n      said(", "if (mineAt === null && theirsAt !== null) return t;\n      if (false) said(", "one time for two readings"),
        ("a reading is joined in halves", "merge.js",
         "    'lrfNext.waterFeed.walks.*.plants.*': joinLater,\n", "", "two phones offline on one walk"),
        ("the rules are not held to in a saved file", "merge.js",
         "for (const p of alike(pat)) {\n      const place = parts(p);", "for (const p of [pat]) {\n      const place = parts(p);", "the same in the file a phone saves"),
        ("the second plant is written over the first", "walklog.js",
         "row.plantingId + '|' + row.plant, row", "row.plantingId + '|1', row", "a second marked plant"),
        ("the signs seen on a plant are dropped", "walklog.js",
         "if (signs.length) row.signs = signs;", "if (false) row.signs = signs;", "the second signs seen on a plant"),
        ("a sign the farm model does not know is kept", "walklog.js",
         "raw.map(id => word(id, SIGN_IDS, 'a sign'))", "raw.map(String)", "the second signs seen on a plant"),
        ("the stem check's third plant is refused", "walklog.js",
         "[1, 2, 3], 'the marked plant'", "[1, 2], 'the marked plant'", "three marked plants"),
        ("a planting's three stems are kept as one", "walklog.js",
         "row.plantingId + '|' + row.plant, row", "row.plantingId + '|' + Math.min(row.plant, 2), row", "three marked plants"),
        ("the walk does not hand the signs to the week", "walklog.js",
         "entries: rows(walk.plants).map(untimed)", "entries: rows(walk.plants).map(untimed).map(({ signs, ...rest }) => rest)", "kept with the look, two signs"),
        ("a correction keeps a slow clock's time", "advicelog.js",
         "before >= ms ? before + 1 : ms", "false ? before + 1 : ms", "a correction is stamped after"),
        ("what one phone took out and the other changed is gone", "merge.js",
         "return m == null ? t : m;", "return t;", "taken out on one and changed on the other"),
        ("a missing map of walks drops the other phone's readings", "merge.js",
         "    'lrfNext.waterFeed.walks': joinMissing,\n", "", "the first reading undone"),
        ("a missing map of weeks drops the other phone's day", "merge.js",
         "    'lrfNext.waterFeed.weeks': joinMissing,\n", "", "the first advice undone"),
        ("a missing book drops the other phone's readings", "merge.js",
         "    'lrfNext.waterFeed': joinBook,\n", "", "the first reading undone"),
        ("what was undone comes back with the other phone's reading", "merge.js",
         "t == null ? bare : t);", "t == null ? start : t);", "the first reading undone"),
        ("a reading lost in the join is let through", "merge.js",
         "!now.has(place)) return place;", "false) return place;", "a joined plan that lacks a reading"),
        ("the tick is joined with the words", "merge.js",
         "    'lrfNext.waterFeed.tasks.*': joinKept,\n", "    'lrfNext.waterFeed.tasks.*': joinLater,\n", "a task ticked on one phone"),
        ("the untick is a missing day", "walklog.js",
         "const row = { on: given(day) ? day : null, at: A.stampAfter(tasks[id]?.tick || found, at) };", "const row = given(day) ? { on: day, at: A.stampAfter(tasks[id]?.tick || found, at) } : undefined;", "ticked on one and then unticked"),
        ("a figure proposed again wipes the approval", "advicelog.js",
         "[key]: { ...change, [part]:", "[key]: { [part]:", "an approval is for the figure"),
        ("proposal and answer are joined as one", "merge.js",
         "    'lrfNext.waterFeed.weeks.*.changes.*': joinKept,\n", "    'lrfNext.waterFeed.weeks.*.changes.*': joinByTime(1),\n", "a figure proposed again on one phone"),
        ("an approval stands for any figure", "advicelog.js",
         "change.proposal.to !== change.answer.to", "false", "an approval is for the figure"),
        ("the later call wins", "merge.js",
         "const joinEarlier = joinByTime(-1);", "const joinEarlier = joinByTime(1);", "his own call"),
        ("the week starts from its own plan", "advicelog.js",
         "rec.week < before", "rec.week <= before", "a week starts from the week before"),
        ("a week without advice draws a line", "advicelog.js",
         "if (!days.length) continue;", "", "a week with only what the walk led to"),
        ("the seconds are not shared among what was done", "walklog.js",
         "row.seconds / row.n", "row.seconds", "a step's seconds"),
        ("the share is left out of the same-check test", "merge.js",
         "['ec', 'share', 'feedEc', 'ph']", "['ec', 'feedEc', 'ph']", "two run-off checks of one bag"),
        ("the time is left out of the same-check test", "merge.js",
         "['zoneId', 'sky', 'walk', 'at']", "['zoneId', 'sky', 'walk']", "and that differ only in the time"),
        ("a check read again on both is the cloud's", "merge.js",
         "    'lrfNext.waterFeed.fertilityChecks[]': joinCheck,\n", "", "one check read again"),
        ("a check that kept its time wins over one moved to another day", "merge.js",
         "'lrfNext.waterFeed.fertilityChecks[]': joinCheck,", "'lrfNext.waterFeed.fertilityChecks[]': joinLater,", "a check moved to another day"),
        ("today's sheet wipes the share", "waterfeed.js",
         "...(was ? carriedRunOff(was, fields) : {}) };", "};", "an edit in today's check sheet"),
        ("a head past its range is not noted", "planshape.js",
         "row.headMm, 0, 40,", "row.headMm, 0, 400,", "what is wrong on a walk"),
        ("a time that does not read is not noted", "planshape.js",
         "if (!Number.isFinite(ms)) note(`${where}.at`", "if (false) note(`${where}.at`", "what is wrong on a walk"),
        ("a task's photo is not known", "walklog.js",
         ".concat(rows(book && book.tasks).map(row => mapOf(row.body)))", "", "the photos a walk and a task name"),
        ("leachate out over in is accepted", "walklog.js",
         "    if (outOz > inOz) {\n      throw Error('Enter ounces out no higher than ounces in.');\n    }",
         "    if (false) {\n      throw Error('Enter ounces out no higher than ounces in.');\n    }",
         "leachate check refuses out over in"),
        ("leachate negative out is accepted", "walklog.js",
         "    if (!Number.isFinite(outOz) || outOz < 0) {",
         "    if (!Number.isFinite(outOz)) {",
         "leachate check refuses out over in"),
        ("leachate zero in is accepted", "walklog.js",
         "    if (!Number.isFinite(inOz) || inOz <= 0) {",
         "    if (!Number.isFinite(inOz) || inOz < 0) {",
         "leachate check refuses out over in"),
        ("leachate percent is floored instead of rounded", "walklog.js",
         "pct: Math.round((row.outOz / row.inOz) * 100),",
         "pct: Math.floor((row.outOz / row.inOz) * 100),",
         "leachate check keeps ounces in/out"),
        ("leachate drain readings are joined in halves", "merge.js",
         "    'lrfNext.waterFeed.walks.*.drain.*': joinLater,\n", "",
         "two phones offline on leachate check"),
        ("missing drain map drops the other phone's leachate reading", "merge.js",
         "    'lrfNext.waterFeed.walks.*.drain': joinMissing,\n", "",
         "two phones offline on leachate check"),
        ("lost drain reading slips past merge verification", "merge.js",
         "for (const part of ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'answers', 'suggestions', 'samples', 'jobs', 'steps']) {",
         "for (const part of ['plants', 'soil', 'leaks', 'turgor', 'problems', 'answers', 'suggestions', 'samples', 'jobs', 'steps']) {",
         "two phones offline on leachate check"),
        ("soil readings at two spots in one bed overwrite each other", "walklog.js",
         "const id = row.spot ? 'bed:' + row.bedId + '|' + row.spot : (row.zoneId || 'bed:' + need(row.bedId, 'the water zone or the bed'));",
         "const id = row.zoneId || 'bed:' + need(row.bedId, 'the water zone or the bed');",
         "soil feel accepts optional spot in the bed"),
        ("walk soil feel does not step out a disagreeing meter", "walklog.js",
         "    if (row.spot && fields.meter && Q && typeof Q.stepOutFromSoil === 'function') {",
         "    if (false && row.spot && fields.meter && Q) {",
         "walk soil feel in a bed and spot steps out a disagreeing meter"),
        ("a find's spots are dropped", "walklog.js",
         "if (spots.length) row.spots = spots;",
         "if (false) row.spots = spots;",
         "#1086 example"),
        ("a find's extra photos are missing from photoIds", "walklog.js",
         "if (Array.isArray(row.photos) && row.photos.length) {",
         "if (false && Array.isArray(row.photos)) {",
         "#1086 example"),
        ("two finds of one problem in one walk overwrite each other", "walklog.js",
         "const id = row.id || (row.code + '|' + (row.plantingId || row.bedId || 'house'));",
         "const id = row.code + '|' + (row.plantingId || row.bedId || 'house');",
         "#1086 example"),
        ("a fourth photo on a find is accepted", "walklog.js",
         "if (raw.length > MAX_PHOTOS) throw Error('Enter at most ' + MAX_PHOTOS + ' photos.');",
         "if (false) throw Error('Enter at most ' + MAX_PHOTOS + ' photos.');",
         "#1086 old walks"),
        ("correcting a find drops its earlier photos", "walklog.js",
         "else if (!hasPhotos && row.id && isObj(was)) {",
         "else if (false && !hasPhotos && row.id && isObj(was)) {",
         "#1086 correction"),
        ("a find across two varieties credits a variety guess", "farmweek.js",
         "if (varieties.length === 1) add.varietyId = varieties[0];",
         "if (varieties.length >= 1) add.varietyId = varieties[0];",
         "#1086 example"),
        ("a find's crop is not read from its beds", "farmweek.js",
         "if (crops.length === 1) add.crop = crops[0];",
         "if (false) add.crop = crops[0];",
         "#1086 example"),
        ("legacy bedId rows gain variety signals without grower action", "farmweek.js",
         "const bedIds = Array.isArray(out.beds) ? [...new Set(out.beds)] : [];",
         "const bedIds = [...new Set([...(Array.isArray(out.beds) ? out.beds : []), ...(out.bedId ? [out.bedId] : [])])];",
         "#1086 old walks"),
        ("bad find fields are not noted by the plan guard", "planshape.js",
         "if (part === 'problems') {",
         "if (false && part === 'problems') {",
         "#1086 new find fields"),
        ("a place is lost when a find is changed", "walklog.js",
         "if (!hasBeds && !hasSpots && !row.bedId && row.id && isObj(was)) {",
         "if (false && !hasBeds && !hasSpots && !row.bedId && row.id && isObj(was)) {",
         "#1173 changing a find"),
        ("a legacy bedId is lost when a find is changed", "walklog.js",
         "if (typeof was.bedId === 'string' && text(was.bedId)) {",
         "if (false && typeof was.bedId === 'string' && text(was.bedId)) {",
         "#1173 changing a find"),
        ("places are read back as crossed beds and spots", "walklog.js",
         "if (Array.isArray(row.places) && row.places.length) {",
         "if (false && Array.isArray(row.places) && row.places.length) {",
         "#1173 example"),
        ("bad find places are not noted by the plan guard", "planshape.js",
         "if (row.places !== undefined) {",
         "if (false && row.places !== undefined) {",
         "#1173 places fit the plan shape"),
        ("a find stays open after Gone", "walklog.js",
         "if (consecutiveGone >= GONE_TO_CLOSE) {",
         "if (false && consecutiveGone >= GONE_TO_CLOSE) {",
         "#1089 example"),
        ("a later worse answer is ignored after an earlier gone", "walklog.js",
         "if (ansRow.answer === 'gone') {\n              consecutiveGone += 1;\n            } else {\n              consecutiveGone = 0;\n            }",
         "if (ansRow.answer === 'gone') {\n              consecutiveGone += 1;\n              break;\n            } else if (!consecutiveGone) {\n              consecutiveGone = 0;\n            }",
         "#1089 two phones"),
        ("fruit cracks are asked again on the next walk", "walklog.js",
         "'blossomEndRot', 'cracking', 'catface', 'blotchy',",
         "'blossomEndRot', 'catface', 'blotchy',",
         "#1089 asks pests"),
        ("an answer lost in the join is allowed through", "merge.js",
         "for (const part of ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'answers', 'suggestions', 'samples', 'jobs', 'steps']) {",
         "for (const part of ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'suggestions', 'samples', 'jobs', 'steps']) {",
         "#1089 two phones"),
        ("two phones answering the same find keep the earlier one", "merge.js",
         "'lrfNext.waterFeed.walks.*.answers.*': joinLater,",
         "'lrfNext.waterFeed.walks.*.answers.*': joinEarlier,",
         "#1089 two phones"),
        ("a Scout suggestion leaks into checkinOf", "walklog.js",
         "problems: rows(walk.problems).map(untimed), drain: drainOf(walk)",
         "problems: rows(walk.problems).map(untimed), suggestions: rows(walk.suggestions).map(untimed), drain: drainOf(walk)",
         "#1090 example"),
        ("confirming a name Scout did not suggest is accepted", "walklog.js",
         "const allowed = isObj(sug) && sug.state === 'answered' && Array.isArray(sug.names) && sug.names.some(n => isObj(n) && n.code === code);",
         "const allowed = true;",
         "#1090 refusals"),
        ("a suggestion lost in the join is allowed through", "merge.js",
         "for (const part of ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'answers', 'suggestions', 'samples', 'jobs', 'steps']) {",
         "for (const part of ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'answers', 'samples', 'jobs', 'steps']) {",
         "#1090 two devices"),
        ("bad suggestion fields are not noted by the plan guard", "planshape.js",
         "if (part === 'suggestions') {",
         "if (false && part === 'suggestions') {",
         "#1090 two devices"),
        ("an offline edit on a find wipes its grower name", "merge.js",
         "'lrfNext.waterFeed.walks.*.problems.*': joinProblem,",
         "'lrfNext.waterFeed.walks.*.problems.*': joinLater,",
         "#1090 two devices"),
        ("a later failed suggestion wipes Scout's answer", "merge.js",
         "'lrfNext.waterFeed.walks.*.suggestions.*': joinSuggestion,",
         "'lrfNext.waterFeed.walks.*.suggestions.*': joinLater,",
         "#1090 two devices"),
        ("an earlier name erases a later problem code change", "merge.js",
         "const mMs = mNamed !== null ? mNamed : (baseOk && m.code !== s.code ? takenAt(m) : null);",
         "const mMs = mNamed;",
         "#1090 two devices"),
        ("changing a find's code in problem() drops its naming stamp", "walklog.js",
         "row.namedBy = 'grower';\n        row.namedAt = A.stampAfter(was.namedAt ? { at: was.namedAt } : null, stamp);",
         "",
         "#1090 two devices"),
        ("a removed tissue lab test leaves its sample closed", "walklog.js",
         "const test = validLabTest(book, w.gardenId, row.testId);",
         "const test = given(row.testId) ? { date: w.date } : null;",
         "#1091 tissue example"),
        ("a soil test or another house test can be linked to a tissue sample", "walklog.js",
         "if (!validLabTest(book, found.gardenId, tid)) {",
         "if (false) {",
         "#1091 disease example"),
        ("confirming a disease code the lab did not give is accepted", "walklog.js",
         "if (!ansCode || ansCode === 'none' || ansCode !== code) {",
         "if (false) {",
         "#1091 disease example"),
        ("a sample lost in the join is allowed through", "merge.js",
         "for (const part of ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'answers', 'suggestions', 'samples', 'jobs', 'steps']) {",
         "for (const part of ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'answers', 'suggestions', 'jobs', 'steps']) {",
         "#1091 two devices"),
        ("bad sample fields are not noted by the plan guard", "planshape.js",
         "if (part === 'samples') {",
         "if (false && part === 'samples') {",
         "#1091 two devices"),
        ("an offline sample metadata edit wipes a linked test or disease answer", "merge.js",
         "'lrfNext.waterFeed.walks.*.samples.*': joinSample,",
         "'lrfNext.waterFeed.walks.*.samples.*': joinLater,",
         "#1091 two devices"),
        ("a tissue and disease sample on one find overwrite each other", "walklog.js",
         "const sampleKey = sampleKeyOf(found.hit.key, kind);",
         "const sampleKey = found.hit.key;",
         "#1091 two devices"),
        ("merging duplicate lab tests leaves a sample pointing at the dropped test", "merge.js",
         "if (remapped.size && isObj(wf.walks)) {",
         "if (false && remapped.size && isObj(wf.walks)) {",
         "#1091 two devices"),
        ("a printed analyte name skips the tissue in-range check", "walklog.js",
         "    const noParens = stripUnit(stripPrefix(trimmed.replace(/\\([^)]*\\)/g, ' ').replace(/\\s+/g, ' ').trim()));",
         "    return '';\n    const noParens = trimmed;",
         "#1091 tissue example"),
        ("an unrecognized tissue analyte is treated as untested instead of refused", "walklog.js",
         "} else if (readings.some(r => !elementOf(r && r.analyte))) {",
         "} else if (false) {",
         "#1091 tissue example"),
        ("a second copy of an unticked walk job is written on the next walk", "walkjobs.js",
         "if (earlierList && earlierList.length) {",
         "if (false && earlierList && earlierList.length) {",
         "#1174 example"),
        ("every limp answer asks to look at the roots even on dry ground", "walkjobs.js",
         "if (read && read.roots) {",
         "if (row.answer === 'limp') {",
         "#1174 jobsOf"),
        ("a ticked walk job is removed when Finish drops it", "walkjobs.js",
         "if (!fromThisWalk || wanted.has(id) || isTicked(row)) {",
         "if (!fromThisWalk || wanted.has(id)) {",
         "#1174 keepJobs"),
        ("re-saving a walk task overwrites its original from", "walklog.js",
         "if (!was && fields.from !== undefined && fields.from !== null) {",
         "if (fields.from !== undefined && fields.from !== null) {",
         "#1174 keepJobs"),
        ("an open walk job keeps outdated drain or soil instructions on Finish", "walkjobs.js",
         "if (isObj(cur) && !isTicked(cur) && !isObj(cur.body) && differsFromAuto(cur, words, note, bedId)) {",
         "if (false && isObj(cur)) {",
         "#1174 changing instructions"),
        ("grower rewording or bed edit on an open walk job is hidden by Finish's auto words", "walklog.js",
         "const src = isObj(row.body) ? row.body : mapOf(row.auto);",
         "const src = isObj(row.auto) ? row.auto : mapOf(row.body);",
         "#1174 changing instructions"),
        ("ticking one offline copy of a walk job leaves another open copy behind", "walklog.js",
         "if (row.on && !wasTicked && !otherTicked && o.day <= row.on) {",
         "if (false && row.on && !wasTicked && !otherTicked && o.day <= row.on) {",
         "#1174 two offline phones"),
        ("correcting or backdating an earlier walk job closes a newer week's open job", "walklog.js",
         "if (row.on && !wasTicked && !otherTicked && o.day <= row.on) {",
         "if (row.on && !otherTicked) {",
         "#1174 two offline phones"),
        ("overlapping offline walk job copies are counted twice in jobReplies", "walkjobs.js",
         "if (lastEnd && (cur.originDay < lastEnd || cur.date === lastEnd)) {",
         "if (false && lastEnd) {",
         "#1174 two offline phones"),
        ("weekly walk jobs ticked on the next Monday are dropped by jobReplies", "walkjobs.js",
         "if (lastEnd && (cur.originDay < lastEnd || cur.date === lastEnd)) {",
         "if (lastEnd && cur.originDay <= lastEnd) {",
         "#1174 two offline phones"),
    ],
    "page": [
        ("a walk's photo is dropped as no variety's", "appsave.js",
         "for (const id of named) keptIds.add(id);", "", "a farm walk and its photo survive"),
        ("a file of pictures without a walk's photo takes it out", "appsave.js",
         "const kept = { ...unsentThumbs, ", "const kept = { ", "a walk's photo not sent yet"),
        ("a walk's photo deleted on another device comes back", "appsave.js",
         "&& !sentThumbs.has(id)", "", "a walk's photo not sent yet"),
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
    jobs_command = None
    if mode == "node":
        (copy / "tests").mkdir()
        check = copy / "tests/walk_record_test.cjs"
        shutil.copy2(tests / check.name, check)
        shutil.copy2(tests / "plan_shape.cjs", copy / "tests/plan_shape.cjs")
        command = ["node", str(check), str(copy), str(plan)]
        if (tests / "walk_jobs_test.cjs").exists():
            jobs_check = copy / "tests/walk_jobs_test.cjs"
            shutil.copy2(tests / jobs_check.name, jobs_check)
            jobs_command = ["node", str(jobs_check), str(copy), str(plan)]
    else:
        check = tests / "advice_record_check.py"
        command = ["python3", "-I", str(check), str(copy)]

    def run(cmd=command):
        result = subprocess.run(cmd, capture_output=True, text=True, timeout=600)
        last = (result.stdout.strip().splitlines() or [""])[-1]
        try: return result, json.loads(last[last.index("{"):])
        except Exception: return result, None

    baseline, said = run()
    if baseline.returncode or not said or said.get("failed") or said.get("passed") != said.get("of"):
        raise SystemExit("The unchanged check did not pass: " + (baseline.stderr or baseline.stdout)[-400:])
    if jobs_command:
        jb_res, jb_said = run(jobs_command)
        if jb_res.returncode or not jb_said or jb_said.get("failed") or jb_said.get("passed") != jb_said.get("of"):
            raise SystemExit("The unchanged walk_jobs check did not pass: " + (jb_res.stderr or jb_res.stdout)[-400:])

    for name, filename, before, after, line in selected:
        path = copy / "js" / filename
        original = path.read_text()
        if original.count(before) != 1:
            broken.append(name)
            print("BROKEN", name, flush=True)
            continue
        path.write_text(original.replace(before, after))
        cmd = jobs_command if jobs_command and line.startswith("#1174") else command
        try:
            result, said = run(cmd)
        finally:
            path.write_text(original)
        found = bool(said) and any(label.startswith(line) for label in said.get("failed", []))
        (caught if found else missed).append(name)
        print("caught" if found else "MISSED", name, flush=True)
        if not found:
            print((result.stderr or result.stdout)[-500:], flush=True)
print(json.dumps({"faults": len(selected), "caught": len(caught), "missed": missed, "broken": broken}))
