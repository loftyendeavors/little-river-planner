"""Deliberate faults in the joining of two copies of a plan (js/merge.js), and in the ids a live-tray demand plan gives what it
makes (js/trays.js, named as the fault's fifth part): each takes one rule or one guard out of a copy of the code, and a named line
of tests/merge_test.cjs must then fail where it passed before.

usage: python3 -I mutate_merge.py <app-dir> <scratch-dir> <tests-dir> <plan.json> <inventory.json> [node | list] [words...]     env FROM=, TO= to run a part

A fault is a few seconds: the check is run with 40 pairs of runs of edits, not 500.
"""
import json, os, shutil, subprocess, sys
app, scratch, tests, plan, stock = sys.argv[1:6]
mode = sys.argv[6] if len(sys.argv) > 6 else 'node'; words = [w.lower() for w in sys.argv[7:]]

# (the rule or guard taken out, as it is, as the fault has it, words of the line that must fail)
NODE = [
  # going back to a version (backTo)
  ('going back loses what was recorded since', "held = parted(own(now), 'lrfNext')[1] || {}", "held = {}", 'each one the plan now holds is still there'),
  ('going back leaves out what was taken back since', "{ ...then, lrfNext: whole(back, records) }", "{ ...then, lrfNext: back }", 'taken back since, beside the ones since'),
  ('going back drops a mark with the record it is on', "const MARKS = ['voids', 'accepted', 'review', 'cancelled'];", "const MARKS = [];", 'taken back since, beside the ones since'),
  ('going back strikes a reading again', ".filter(([id]) => !known.has(id))", "", 'a record both hold stands as it is now'),
  ("the last promise taken back on one device takes the other's with it", "    'settings.promised': joinAnswers,\n", "", 'two crops promised on two devices'),
  ('going back joins what both hold as if neither came of the other', "lrfNext: whole(back, began) }", "lrfNext: back }", 'a record both hold stands as it is now'),
  ('going back gives back what was cleared in a record', "    if (!holds && ![joinKept, joinDayParts].includes(ruleAt(pat))) return then;   // one record, or one part of it that is read as one\n    const own = (key, value) => holds && ", "    const own = (key, value) => ", 'stays cleared, wherever the record is'),
  ('going back to a version kept aside loses what was put right there', "if (!holds && (at(then) > at(now) || ", "if (!holds && (", 'a record both hold stands as it is now'),
  ('going back leaves no list for another device to add to', "if (out[key] === undefined && (", "if (false && (", 'joins with what another device recorded'),
  ('going back takes a fertilizer off the shelf that has a delivery', ".filter(([id]) => named.has(id) && ", ".filter(([id]) => false && ", 'joins with what another device recorded'),
  ('going back loses what a pick was grown for', "const plan = settleUses(now, then, now, ", "const plan = ((a, b, c, d) => d)(now, then, now, ", 'says what it was grown for'),
  ('Undo of a going back leaves what only the version held', "before: lacks.length ? ", "before: false ? ", 'Undo gives the plan from before'),
  ('going back reads what the crew sent once more', "if (sent !== undefined && out.crew === undefined)", "if (sent !== undefined)", 'what a helper sent stays read'),
  ('going back brings sales back without who bought them', "(typeof value === 'object' || TEXTS.has(pat))", "typeof value === 'object'", 'taken back since, beside the ones since'),
  # a helper's job, and a device that went back to before it (goneBack)
  ("a helper's job gone back on comes back from the other device", "[mine, theirs] = [goneBack(report, start, mine, theirs, 'mine'), goneBack(report, start, theirs, mine, 'theirs')];", "", "gone back on by one: it stays gone on both"),
  ("it goes from this device alone, and not from the cloud's plan", "goneBack(report, start, theirs, mine, 'theirs')];", "theirs];", "gone back on by one: it stays gone on both"),
  ("going back does not write down the helpers' jobs it took off", "if (isObj(out.crew)) out.crew = crewGoneBack(", "if (false) out.crew = crewGoneBack(", "gone back on by one: it stays gone on both"),
  ("a helper's job nobody went back on goes", "const gone = (x, id) => isObj(x) && !!x.rec && told.has(jobKey(x.rec, id));", "const gone = (x, id) => isObj(x) && !!x.rec;", "is not gone back on with the other"),
  ("a helper's job that is only missing there is taken for one gone back on", "told = new Set(Object.keys(wentBackIn(other)).filter(key => !Object.hasOwn(known, key)));\n    if (!told.size) return side;", "told = { has: key => !!crewOfTest(other, key) && !Object.hasOwn(known, key) }; function crewOfTest(plan, key) { return (ownIn(plan).crew || {}).upTo > ((ownIn(start).crew || {}).upTo || 0) && !listOf(plan, 'plantings').some(p => linesOf(p, 'history').some(x => x.rec && key === jobKey(x.rec, p.id))); }", "nobody went back on it"),
  ("a going back is written down by the record alone", "const jobKey = (rec, plantingId) => `${rec} ${plantingId}`;", "const jobKey = rec => `${rec}`;", "is not gone back on with the other"),
  ("the Undo of a going back is not kept", ".filter(key => !Object.hasOwn(known, key)));", "); void known;", "Undo of the going back"),
  ("the Undo of a going back leaves it written down", "!Object.hasOwn(S, key) || (Object.hasOwn(M, key) && Object.hasOwn(T, key))", "true", "a going back undone on one device"),
  ("what one of two devices went back on is not written down", "all = { ...M, ...T };", "all = T;", "two devices that went back to two versions"),
  ("a job put on again by a later version stays written down", ".filter(([key]) => had.has(key) || !has.has(key))", "", "strikes it off"),
  ("the jobs gone back on are kept without end", ".slice(0, WENT_BACK)", "", "the newest 400"),
  ("the oldest jobs gone back on are kept", "x < y ? 1 : -1", "x < y ? -1 : 1", "the newest 400"),
  ("a helper's job goes from under the grower's own work", "const alone = added.every(x => isObj(x) && x.rec) && ", "const alone = ", "a job the grower put right"),
  ("a helper's job goes from under a harvest", " && !picked.has(p.id) && same(p.failed, was.failed)", " && same(p.failed, was.failed)", "a job the grower put right"),
  ("a helper's job goes from under a failed mark", " && same(p.failed, was.failed) && ", " && ", "a job the grower put right"),
  ("a helper's job goes from under seed sown again", " && same(up.filter(u => !sown.has(batchOf(u))), us)", "", "a job the grower put right"),
  ("a helper's job kept for the grower's work is not said", "if (!alone) { if (there) said(", "if (!alone) { if (false) said(", "and is said"),
  ("a helper's job goes from under another that nobody went back on", "if (!added.every(x => gone(x, p.id))) continue;", "", "after it that nobody went back on stays"),
  ("a helper's job goes and its day stays moved", "{ next.date = follow.from; if (follow.sowOn)", "{ if (follow.sowOn)", "gone back on by one: it stays gone on both"),
  ("a helper's job goes and its seed stays drawn", "if (!drawn.length) return out;", "return out;", "gone back on by one: it stays gone on both"),
  ("a job recorded again after going back is taken for the helper's", "(there && minus(linesOf(there, 'history'), hs).some(x => kindOf(x) === kind))", "false", "recorded again after going back"),
  ("a packet poured since gets its seed twice", " && !poured.has(l.id)); });", "); });", "a job the grower put right"),
  # what stands in the greenhouses (#1046)
  ('the join takes the house whole', "'lrfNext.houses.*': joinMissing,", "'lrfNext.houses.*': joinWholeKept,", 'houses: two devices change two things'),
  ('an output a thing stands on is still read as joined to nothing', "if (freed[key] && !held.has(key)) drives[key]", "if (freed[key]) drives[key]", 'houses: Nothing said of an output on one device', 'housecontrols.js'),
  ('a planner too old to know the houses\' record takes it away', "      mine = unsaid(start, mine);\n      theirs = unsaid(start, theirs);\n", "", 'houses: a plan sent by an older planner'),
  ('a planner too old to know the weeks hidden on purpose takes them away', "UNSAID = ['houses', 'gapsHidden', 'crew', 'kitchenAnswers', 'pickedTwice', 'saleBuyers', 'saleApart']", "UNSAID = ['houses', 'crew', 'kitchenAnswers', 'pickedTwice', 'saleBuyers', 'saleApart']", 'weeks with none hidden on purpose'),
  # by shape
  ('the same box changed on both sides: this device\'s value stands', "    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });\n    return t;\n  }\n  function joinObject", "    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });\n    return m;\n  }\n  function joinObject", 'the same box changed to different values'),
  ('the same box changed on both sides is not reported', "    said(ctx, { kind: 'same-box', path, mine: m, theirs: t });\n    return t;\n  }\n  function joinObject", "    return t;\n  }\n  function joinObject", 'the same box changed to different values'),
  ('taken out here and changed there: it goes', "      else if (!untouched(pat, S.get(rec.id), rec)) { out.push(rec); said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'mine' }); }", "", 'taken out on one side, changed on the other'),
  ('taken out there and changed here: it goes', "      else if (!untouched(pat, S.get(rec.id), rec)) { out.push(rec); said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'theirs' }); }", "", 'taken out on one side, changed on the other'),
  ('a record this device added is dropped', "      if (!S.has(rec.id)) out.push(rec);                                         // this device added it\n      else if", "      if (!S.has(rec.id)) { /* dropped */ }\n      else if", 'a record added on each side'),
  ('a record the cloud added is dropped', "      else if (!S.has(rec.id)) out.push(rec);                                    // the cloud added it", "      else if (!S.has(rec.id)) { /* dropped */ }", 'a record added on each side'),
  ('a bed\'s place on the map is joined half from each side', "const WHOLE = new Set(['beds[].px', ", "const WHOLE = new Set([", 'a thing taken whole'),
  ('a garden\'s ground is joined half from each side', "'gardens[].growingEnvironment', 'gardens[].ground',", "'gardens[].growingEnvironment',", 'a garden\'s ground is taken whole'),
  ('a garden\'s place on the Map is joined half from each side', "'gardens[].ground', 'gardens[].onMap',", "'gardens[].ground',", 'one garden moved on the Map on both devices'),
  ('the farm\'s place is joined half from each side', "'settings.lastPicking', 'settings.place',", "'settings.lastPicking',", 'the farm\'s place set on both devices'),
  ('of two stamps the earlier is kept', "return m > t ? m : t;", "return m > t ? t : m;", 'a stamp: the later one'),
  ('who saved a file is reported as a box changed on both sides', "    if (alike(pat).some(p => QUIET.has(p))) return t;\n", "", 'a plan as a file holds it'),
  ('a key named __proto__ is lost', "if (key === '__proto__') Object.defineProperty(out, key, { value, enumerable: true, writable: true, configurable: true }); else out[key] = value;", "out[key] = value;", 'a key of any name'),
  # a planting, its place and its day
  ('a planting\'s place is joined box by box', "const PLACE = ['bedId', 'ft', 'startFt', 'bedLayout', 'seat', 'ports', 'net'], TIME", "const PLACE = [], TIME", 'a planting\'s place is one value'),
  ('a sowing day set by hand is joined apart from the planting\'s day', "TIME = ['date', 'sowOn'];", "TIME = ['date'];", 'a sowing day set by hand'),
  ('a planting whose record of work cannot be read is joined as if it could', "    if (![s0, m, t].every(readable)) return joinObject(ctx, pat, path, s0, m, t);\n", "", 'cannot be read is joined by shape'),
  # a recording is one unit
  ('one sowing ticked on both: this device\'s seed stays on the planting', "...um.filter(u => whose(u) === 'm'),", "...um.filter(u => !free(u) && !ut.some(x => same(x, u))),", 'one sowing ticked on both devices draws seed once'),
  ('this device\'s lines of a job are added after the cloud\'s whoever\'s story stands', "if (!loose(x) && side.get(kindOf(x)) === 'm' && take(mineHas, x)) history.push(x);", "if (!loose(x) && !ht.some(y => same(y, x))) history.push(x);", 'recorded and taken back here, recorded there'),
  ('one sowing ticked on both: this device\'s stands over the cloud\'s', "(part || back || !sameJob(jm, js))) said(", "(part || back || !sameJob(jm, js))) who = 'm';\n        else if (false) said(", 'one sowing ticked on both devices draws seed once'),
  ('a sowing recorded on both is not reported', "if (!(carriesOn(ks, km) && begins(km, kt)) && (part ||", "if (false && (part ||", 'one sowing ticked on both devices draws seed once'),
  ('a sowing the cloud holds from this device, taken back here: the cloud\'s copy stands', "else if (theirsSame || (carriesOn(ks, kt) && begins(kt, km))) who = 'm';", "else if (theirsSame) who = 'm';", 'a send whose answer was lost, and that sowing then taken back here'),
  ('two jobs in an order the planner refuses both stand', "      if (day(first) == null || day(second) == null || day(first) <= day(second)) continue;\n", "      if (day(first) !== undefined) continue;\n", 'in an order the planner refuses'),
  ('a side whose story of a job stands is held to have the day only when it recorded the job', "      if (!settled && who === 'm') mineStands = true;", "      if (!settled && who === 'm' && jm) mineStands = true;", 'the day it had pushed goes back'),
  ('a recording both sides hold gives the cloud the planting\'s place', "      if (!settled && who === 't' && !theirsSame) theirsRecorded = true;", "      if (who === 't' && !theirsSame) theirsRecorded = true;", 'then the planting moved here'),
  ('work dropped for the cloud\'s failed mark gives the cloud the planting\'s place', "if (!settled && who === 't' && !theirsSame) theirsRecorded", "if (!settled && who === 't') theirsRecorded", 'moved to another bed here with work recorded after that day'),
  ('a day pushed by a recording both sides hold is measured from the start', "    const shared = pushedTo ? { ...s0, date: pushedTo, sowOn: undefined } : s0;", "    const shared = s0;", 'the day set here stands, though the sowing had pushed it'),
  ('the base for the day is the first shared push, not the last', "    for (const x of ht) if (sharedLines.some(line => same(line, x)) && isObj(x.follow) && x.follow.to && !same(x.follow.from, x.follow.to)) pushedTo = x.follow.to;", "    for (const x of ht) if (!pushedTo && sharedLines.some(line => same(line, x)) && isObj(x.follow) && x.follow.to && !same(x.follow.from, x.follow.to)) pushedTo = x.follow.to;", 'the day after the last of them is the base'),
  ('a push the start already holds is taken as the base for the day', " && !hs.some(x => same(x, j.last))).map(j => j.last);", ").map(j => j.last);", 'long before, the planting since moved'),
  ('the order of jobs is checked once', "    for (let moved = true; moved;) { moved = false; for (const [first, second] of ctx.order) {", "    for (let moved = true, once = true; once; once = false) { moved = false; for (const [first, second] of ctx.order) {", 'given back to the cloud'),
  ('the joined log keeps both sides\' lines of a sowing', "      if (!keep) ctx.report.dropped.push(e.id);", "      if (!keep) ctx.report.dropped.push(e.id); return true;", 'can be joined again, as this device'),
  ('an overdraw is written into the log as a hand count', "          const lines = [...beyond].map(([batch, amount]) => line(batch, amount, `Joined: sowing ${batch} drew ${amount} beyond the lot`));", "          const lines = [...beyond].map(([batch, amount]) => line(batch, amount, `Joined from two devices: ${amount}`));", 'a lot ran short can be joined again'),
  ('an overdraw is not written into the log', "          log = [...log, ...lines];", "          log = [...log];", 'a lot ran short can be joined again'),
  ('a sowing on a planting taken out and kept by the other side is not said', "    for (const u of unlinked) if (kept.some(k => k.removedBy === u.whose)) said(", "    for (const u of unlinked) if (false) said(", 'still drew seed'),
  ('a kept planting\'s sowing goes by the log alone, not by its seed lines', "      else if (placed.has(home.get(batch))) sideOf", "      else if (false) sideOf", 'the planting kept with the cloud'),
  ('test 5 does not check the joined log', "return `A seed lot's count does not follow the joined record of changes (${lot.id}).`; }", "void 0; }", 'a line in the joined log that no lot follows'),
  ('a move made on the other device is applied over recorded work', "const recorder = theirsRecorded && !mineStands ? 't' : mineStands && !theirsRecorded ? 'm' : '';", "const recorder = '';", 'the recorded bed and day stand'),
  ('two different jobs, one on each device: the cloud\'s day stands though only this device changed it', "const recorder = theirsRecorded && !mineStands ? 't' : mineStands && !theirsRecorded ? 'm' : '';", "const recorder = theirsRecorded ? 't' : mineStands ? 'm' : '';", 'the pushed day is kept whichever device'),
  ('two different jobs and two days: this device\'s day is dropped without a word', "      else if (theirsRecorded) said(ctx, { kind: 'move-not-applied', path, id, what, whose: 'mine', mine: shown(m), theirs: shown(t) });\n", "      else if (theirsRecorded) { /* nothing said */ }\n", 'each device also changed the day'),
  ('a sowing taken back here: its seed lines stay on a planting the cloud also changed', "const seedUse = [...ut.filter(u => (free(u) ? !take(goneUse, u) : whose(u) === 't')),", "const seedUse = [...ut,", 'on a planting the other device also changed'),
  # seed on hand
  ('seed: a change the cloud already holds is counted again', "if (!theirs.has(e.id) && !first.has(e.id)) add(e, 1);", "if (!first.has(e.id)) add(e, 1);", 'the same count of a lot seen twice'),
  ('seed: a count undone here stays', "    for (const e of listOf(start, 'adjustments')) if (theirs.has(e.id) && !mine.has(e.id)) add(e, -1);\n", "", 'a count undone here'),
  ('seed: a sowing\'s draw is counted as a hand count too', "(!all && batchIn(e) != null)", "(false)", 'a sowing ticked here while the cloud'),
  ('seed: a sowing taken back is counted as a hand count too', "e.kind === 'count' ? /^Sowing (\\S+) taken back: /.exec(reason) || /^Joined: sowing (\\S+) drew /.exec(reason) : null;", "e.kind === 'count' ? /^Joined: sowing (\\S+) drew /.exec(reason) : null;", 'its seed is back on the lot, once'),
  ('seed: counted by hand on both sides, both are applied', "      if (own && theirsOnly.get(lot.id)) { own = 0; clash = true; }   // counted by hand on both sides: the cloud's count stands\n", "", 'a lot counted by hand on both devices'),
  ('seed: what this device\'s sowings took is not taken off the lot', " + ((lt ? fromTheirs : fromMine).get(String(lot.id)) || 0) + apart(lot.id)", " + apart(lot.id)", 'two sowings of one variety'),
  ('seed: a lot only this device holds has its changes counted twice', "let own = lt && lm ? mineOnly.get(lot.id) || 0 : 0, clash = false;", "let own = mineOnly.get(lot.id) || 0, clash = false;", 'a lot added on each device'),
  ('seed: a sown planting taken out of the plan gives its seed back', "const byLog = (s, m, t) => (near(m, s) ? t : near(t, s) ? m : t);", "const byLog = (s, m, t) => 0;", 'a sown planting taken out of the plan'),
  ('seed: a lot goes below zero', "      if (q < -1e-6) {\n", "      if (false) {\n", 'more drawn on two devices than a lot holds'),
  ('seed: an overdraw is not reported', "        said(ctx, { kind: 'seed-short', path: ['seedInventory', 'lots', '#' + lot.id], id: lot.id, short: whole, loose: round6(whole - short) });\n", "", 'more drawn on two devices than a lot holds'),
  ('seed: this device\'s log is not held to its counts', "throw new Error('The seed on hand here does not follow its own record of changes.');", "void 0;", 'its own log does not account for'),
  # what waits
  ('a planting is left both on its bed and waiting', "const twice = isObj(w) && placed.has(w.id) && !(before.has(w.id) && stillTheirs.has(w.id));", "const twice = false;", 'a planting put on a bed on one side'),
  ('in a file, a planting is left both on its bed and waiting', "    if (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep)) out.lrfNextKeep = ", "    if (false) out.lrfNextKeep = ", 'and in a file too'),
  ('placed on one device and taken off the waiting list on the other: nothing is said', "said(ctx, { kind: 'kept', path: ['plantings', '#' + p.id], id: p.id, removedBy });", "void 0;", 'waiting at the start, put on a bed'),
  # the five tests, and what a plan must be
  ('a plan with a planting that has no id is joined', "        if (not) throw new Error(`The plan ${name} ${not}.`);\n", "", 'not all records with ids'),
  ('test 1 is not made: a plan that does not read back is used', "    if (!same(JSON.parse(text), plan)) return 'The joined plan does not read back as it was written.';\n", "", '1. a joined plan that does not open'),
  ('test 1 is not made: plantings that are not records', "    if (not) return `The joined plan ${not}.`;\n", "", '1. so does one whose plantings'),
  ('test 2 is not made: an id twice', "const twice = repeats(list); if (twice != null && !why", "const twice = null; if (twice != null && !why", '2. an id there twice'),
  ('test 2 refuses a list that already had an id twice', " && !(a && repeats(a) != null) && !(b && repeats(b) != null)) why =", ") why =", 'already had an id twice is one value'),
  ('test 3 is not made: a changed record missing', "for (const rec of list) if ((!was.has(rec.id) || !untouched(pat, was.get(rec.id), rec)) && !(now && now.has(rec.id))", "for (const rec of list) if (false && !(now && now.has(rec.id))", '3. a record one side changed'),
  ('test 3 refuses records that went with a thing taken whole', " && !under(path)) { why =", ") { why =", 'inside a thing taken whole'),
  ('test 4 is not made: a recorded day missing', "        if (!joined || !same(doneOf(joined)[kind], date)) return", "        if (false) return", '4. a day of recorded work'),
  ('test 4 is not made for this device\'s side', "        if (name === 'mine' && twice.has(`${id}|${kind}`)) continue;", "        if (name === 'mine') continue;", '4. and so does one this device recorded'),
  ('test 4 refuses a sowing the other device saw and took back', "        if (seen && !same(doneOf(other.get(id))[kind], date)) continue;\n", "", 'a send whose answer was lost, and that sowing then taken back here'),
  ('test 5 is not made: seed that does not add up', "        if (!near(num(lot.quantity), Math.max(0, to.q))) return", "        if (false) return", '5. seed that does not add up'),
  ('test 5 is not made: two sowings\' seed on one planting', "        if (n(p) > Math.max(1, n(M.get(p.id)), n(T.get(p.id)))) return", "        if (false) return", '5. a planting that draws seed for two sowings'),
  ('test 5 is not made: a lot below zero', "        if (num(lot.quantity) < 0) return", "        if (false) return", '5. a lot below zero'),
  ('test 5 is not made: an overdraw nobody reported', "        if (to.q < -1e-6 && !items.some(", "        if (false && !items.some(", '5. a lot drawn below zero that the report does not name'),
  ('test 5 works the lots the same way they were set, not from the seed lines', "(P.has(home.get(batch)) ? drew(batch, lotId, m, t) : byLog(s, m, t))", "byLog(s, m, t)", '5. seed lines left on a planting'),
  ('test 5 takes the logs\' word though no side holds those seed lines', "near(m, t) && (own === 2 || (own === 1 && !!lot && (lot.deleted === true || (unitOf.has(key) && lot.unit !== unitOf.get(key))))) ? t : -n;", "near(m, t) ? t : -n;", '5. a sowing both devices hold'),
  ('a joined plan that fails a test is handed back all the same', "      return why ? { ok: false, why, report } : { ok: true, plan: ownYields() ? ownYields().settle(mine, theirs, plan) : plan, report };", "      return { ok: true, plan, report };", 'fails one of the five tests is not handed back'),
  ('a list without ids goes unseen', "        if (objects.length && !idsOf(node)) {", "        if (false) {", 'a list added without ids'),
  ('a side that changed nothing: the plan is built again all the same', "      if (plan === mine || plan === theirs) return { ok: true, plan: settleUses(start, mine, theirs, settlePickings(ctx, start, plan, plan, plan)), report };   // one side changed nothing: the other's plan, with its bare picks held to their word\n", "      if (plan === mine || plan === theirs) return { ok: true, plan: JSON.parse(JSON.stringify(plan)), report };\n", 'a side that changed nothing changes nothing: the other side'),
  # things read together (S1c)
  ('a place written with * is matched only by a key named *', "if (STARRED.some(w => w.length === mine.length && w.every((x, i) => (x === '*' ? !mine[i].endsWith('[]') : x === mine[i])))) return true;", "if (STARRED.some(w => w.length === mine.length && w.every((x, i) => (x === mine[i])))) return true;", 'a job put off is taken whole'),
  ('a key that holds a dot is read as two keys', "join(ctx, pat ? pat + '.' + esc(key) : esc(key), path.concat(key), s[key], m[key], t[key]);", "join(ctx, pat ? pat + '.' + key : key, path.concat(key), s[key], m[key], t[key]);", 'a crop\'s selling line is taken whole'),
  ('what a file keeps of the planner\'s own record is not held to that record\'s rules', "{ p = 'lrfNext' + p.slice('lrfNextKeep.keep'.length); out.push(p); }", "{ p = 'lrfNext' + p.slice('lrfNextKeep.keep'.length); }", 'what the planner noted of an edit is taken whole'),
  ('a demand plan is joined row by row', ", 'liveTrayPlans[]']);", "]);", 'a live-tray demand plan is taken whole'),
  ('a nursery space\'s from and to are joined apart', "groupsOf(pat) ? together(ctx, pat, path, s || {}, m, t, {}) : undefined);", "undefined);", 'keys of one record that are read together'),
  ('keys read together, changed on both sides: nothing is said', "      if (!mt && !ms && !ts) said(ctx, { kind: 'same-box', path: path.concat(keys.join('+')),", "      if (false) said(ctx, { kind: 'same-box', path: path.concat(keys.join('+')),", 'keys of one record that are read together'),
  ('keys read together, changed on both sides: this device\'s stand', "      const from = mt || ms ? t : ts ? m : t;", "      const from = mt || ms ? t : m;", 'keys of one record that are read together'),
  ('a planting\'s yield is joined apart from its basis', "    together(ctx, pat, path, s0, m, t, special);\n", "", 'a yield is one value with its basis'),
  ('a device\'s own note of when it loaded the plan is reported', "'lrfNext.importedAt', ", "", 'what a device notes for itself'),
  ('the batches of a demand plan are left as joined', "settleTwins(ctx, start, mine, theirs, settleTrays(ctx, start, mine, theirs, plan))", "settleTwins(ctx, start, mine, theirs, plan)", 'the weekly batches follow the demand plan'),
  ('a batch sown here goes with the demand plan that did not stand', "      else if (Object.keys(doneOf(p)).length) { out.push(p); here.add(p.id); }", "      else if (false) { out.push(p); }", 'the weekly batches follow the demand plan'),
  ('a batch this device took out stays out though the cloud\'s plan stands', "if (planOf(q) === id && !here.has(q.id)) { out.push(q); here.add(q.id); tell(id, 'back', q.id); }", "if (false) { out.push(q); }", 'the weekly batches follow the demand plan'),
  ('a batch this device changed keeps its change though the cloud\'s plan stands', "const keep = same(work(p), work(own)) ? own : p;", "const keep = p;", 'the weekly batches follow the demand plan'),
  ('keys read together are joined apart on a planting that waits', "    for (const p of alike(pat)) {\n      if (TOGETHER[p]) return TOGETHER[p];", "    for (const p of [pat]) {\n      if (TOGETHER[p]) return TOGETHER[p];", 'on a planting that waits to be placed too'),
  ('a demand plan kept though one device took it out keeps only part of its batches', "      else if (x.kind === 'kept') stands.set(String(x.path[1]).slice(1), x.removedBy === 'mine' ? 't' : 'm');\n", "", 'taken out on one device and changed on the other stays'),
  ('a demand plan this device changed, taken out there: the cloud\'s batches are taken as if its plan stood', "x.removedBy === 'mine' ? 't' : 'm');", "'t');", 'taken out on one device and changed on the other stays'),
  ('a batch taken off its plan here comes back beside itself', "      if (id == null) for (const side of [T, M]) { const q = side.get(p.id), qid = planOf(q); if (qid != null && sideOf(qid) === side) id = qid; }\n", "", 'no id twice'),
  ('a batch put back as the other device has it is not said', "        if (keep === own && !same(p, own)) tell(id, 'reset', p.id);\n", "", 'the weekly batches follow the demand plan'),
  ('a recorded tray batch stays detached from its surviving demand plan', "          out.push({ ...p, liveTray: was.liveTray });", "          out.push(keep);", 'pre-0.70 id'),
  ('a demand edit changes the figures on the other device\'s recorded sowing', "          for (const key of TRAY_DEMAND) special[key] = sown[key];", "", 'a demand edit leaves a concurrently sown tray batch as recorded'),
  ('an opening date change overrides the delivery day of a recorded batch', "        special.liveTray = sown.liveTray;\n", "", 'a demand edit leaves a concurrently sown tray batch as recorded'),
  ('two batches of one demand row and week both stand', "    if (!gone.size) return plan;\n    ctx.report.items = ctx.report.items.filter(x => !(x.kind === 'kept' && Array.isArray(x.path) && x.path[0] === 'plantings' && gone.has(x.id)));\n    return { ...plan, plantings: plan.plantings.filter(p => !gone.has(p.id)) };", "    return plan;", 'one demand row and one week is one batch'),
  ('of two batches of one row and week the cloud\'s stays, sown or not', "      const stay = worked.length ? worked : old.length ? old : [twins.find(p => T.has(p.id)) || twins[0]];", "      const stay = old.length ? old : [twins.find(p => T.has(p.id)) || twins[0]];", 'one demand row and one week is one batch'),
  ('a batch the start held stays beside the sown one', "      const stay = worked.length ? worked : old.length ? old : [twins.find(p => T.has(p.id)) || twins[0]];", "      const stay = worked.length ? [...new Set([...worked, ...old])] : old.length ? old : [twins.find(p => T.has(p.id)) || twins[0]];", 'the laptop changed its own unsown batch'),
  ('twins are left as joined', "settleTwins(ctx, start, mine, theirs, settleTrays(ctx, start, mine, theirs, plan))", "settleTrays(ctx, start, mine, theirs, plan)", 'when one device runs an older page'),
  ('of two batches of one row and week, each sown, one is dropped', "conflict: worked.length > 1 });", "conflict: false }); if (worked.length > 1) { gone.add(worked[0].id); }", 'both devices sowed their own batch'),
  ('two batches of one row and week: nothing is said', "      said(ctx, { kind: 'tray-batch-twice',", "      void ({ kind: 'tray-batch-twice',", 'one demand row and one week is one batch'),
  ('a demand plan stamped at two moments is reported as changed on both devices', "      if (same(bare(m), bare(t))) return stamp(m) > stamp(t) ? m : t;\n", "", 'stamped at its own moment'),
  ('a thing taken whole that a side only stamped again is changed there', "      if (isObj(s)) { if (same(bare(s), bare(t))) return m; if (same(bare(s), bare(m))) return t; }\n", "", 'changed and changed back'),
  ('a thing taken whole that the cloud only stamped again is changed there', "if (same(bare(s), bare(t))) return m; ", "", 'undo after a join'),
  ('a thing taken whole that this device only stamped again is changed there', " if (same(bare(s), bare(m))) return t; }", " }", 'changed and changed back'),
  # the seed log slimmed (js/seedlib.js, #223)
  ('a new line of the seed log keeps two whole copies of the lot again', "...slim(before, after) });", "before: before ? copy(before) : null, after: copy(after) });", 'a line written now keeps the lot', 'seedlib.js'),
  ('a slimmed line drops the count', "  const LOG_KEPT = ['quantity'];", "  const LOG_KEPT = [];", 'an old whole-copy log slimmed', 'seedlib.js'),
  ('an old whole-copy log is never slimmed', "    return changed ? { ...inventory, adjustments } : null;", "    return null;", 'an old whole-copy log slimmed', 'seedlib.js'),
  # the ids a demand plan makes (js/trays.js)
  ('a new batch takes a random id again', "free(base, x => taken.has(x))", "uid()", 'two devices that widen one demand plan alike make one record', 'trays.js'),
  ('a new batch takes its worked id though another plan\'s batch holds it', "free(base, x => taken.has(x))", "base", 'any other planting under it keeps it', 'trays.js'),
  ('a sown batch taken off its plan is left plain, and its week made again beside it', "const plain = line.find(p => locked(state, p, options.records)) || line[0];", "const plain = null;", 'taken off its demand plan', 'trays.js'),
  ('a sown batch under a free id after the worked one is not found again', "state.plantings.filter(p => !p.liveTray && nth(base, p.id) &&", "state.plantings.filter(p => !p.liveTray && p.id === base &&", 'found again the same way', 'trays.js'),
  ('a plain planting under the worked id is taken as the week\'s batch whatever it is', " && p.bedId === bed.id && p.cropId === crops.get(b.rowId))", ")", 'any other planting under it keeps it', 'trays.js'),
  ('of plain plantings under those ids the first is taken, recorded or not', "line.find(p => locked(state, p, options.records)) || line[0]", "line[0]", 'found again the same way', 'trays.js'),
  ('a sown batch taken off its plan is made again from the demand, not kept as recorded', "if (plain && locked(state, plain, options.records)) {", "if (false) {", 'taken off its demand plan', 'trays.js'),
  ('a plain planting under the worked id with nothing recorded is left beside the week\'s batch', "      if (plain) original = plain;", "", 'the week\'s own batch, made plain', 'trays.js'),
  ('a batch tied to a demand plan is removed by hand', "if (p && p.liveTray && plans.has(p.liveTray.planId)) kept.push(p); else free.push(id);", "free.push(id);", 'is not removed by hand', 'trays.js'),
  ('a batch\'s id holds its demand plan\'s id unescaped', "'tray:' + encodeURIComponent(planId) + ':' + key", "'tray:' + planId + ':' + key", 'no two give one', 'trays.js'),
  ('the heated greenhouse benches take a random id', "free(POOL_ID, id => gardenIds.has(id))", "uid()", 'no heated greenhouse benches', 'trays.js'),
  ('the bed of the benches takes a random id', "free(POOL_BED_ID, id => bedIds.has(id))", "uid()", 'no heated greenhouse benches', 'trays.js'),
  ('a crop a demand row adds takes a random id', "const id = cropIdOf(r.name) ? free(cropIdOf(r.name), cropTaken) : uid();", "const id = uid();", 'is one crop', 'trays.js'),
  ('a crop a demand row adds takes its worked id though another crop holds it', "free(cropIdOf(r.name), cropTaken)", "cropIdOf(r.name)", 'under the next free id', 'trays.js'),
  ('a batch already in the plan takes the worked id', "const id = (original && original.id) || free(", "const id = free(", 'keeps every batch it had under its id', 'trays.js'),
  ('a joined plan that is the cloud\'s is not known as the cloud\'s', "    const alike = same(bare(r.plan), bare(theirs));", "    const alike = false;", 'three plans as files hold them'),
  ('who saved a file makes a joined plan differ from the cloud\'s', "    if (isObj(plan.lrfNextKeep)) out.lrfNextKeep = { keep: plan.lrfNextKeep.keep };\n", "", 'three plans as files hold them'),
  # a run of successions (E4): its record and its mark on each planting, both taken whole
  ('a run\'s record is joined half from each side', "'lrfNext.runs[]', ", "", 'a run\'s record is taken whole'),
  ('a planting\'s place in a run is joined half from each side', "'plantings[].run',", "", 'a planting\'s place in a run is taken whole'),
  ('a run this device added is dropped', "      if (!S.has(rec.id)) out.push(rec);                                         // this device added it\n      else if", "      if (!S.has(rec.id)) { /* dropped */ }\n      else if", 'two different runs made one on each device both stand'),
  ('a run removed here and changed there goes', "      else if (!untouched(pat, S.get(rec.id), rec)) { out.push(rec); said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'mine' }); }", "", 'a run removed on one device while the other changed it stays'),
  ('a run removed there and changed here goes', "      else if (!untouched(pat, S.get(rec.id), rec)) { out.push(rec); said(ctx, { kind: 'kept', path: here, id: rec.id, removedBy: 'theirs' }); }", "", 'a run removed on one device while the other changed it stays'),
  ('what a file keeps of the planner\'s own record is not held to that record\'s rules', "if (p === 'lrfNextKeep.keep' || p.startsWith('lrfNextKeep.keep.')) { p = 'lrfNext' + p.slice('lrfNextKeep.keep'.length); out.push(p); }", "", 'a run joined the same way in what a file keeps'),
  # a picking recorded on both devices (settlePickings)
  ('one picking recorded on both devices is counted twice', "settleHarvests(ctx, start, mine, theirs, settlePickings(ctx, start, mine, theirs, plan))", "settleHarvests(ctx, start, mine, theirs, plan)", 'one picking recorded on both devices is counted once'),
  ('one picking recorded on both: this device\'s goes without a word', "        said(ctx, { kind: 'picked-twice', path: path.concat('#' + y.id), id: y.id, plantingId: y.plantingId, date: y.date, unit: y.unit, kept: [y.id], dropped: [x.id], conflict: false, ...(asks ? { held: true } : {}) });\n", "", 'one picking recorded on both devices is counted once'),
  ('one picking recorded on both: the cloud\'s record goes and this device\'s stands', "        gone.set(x.id, y.id);\n        // that", "        gone.set(y.id, x.id);\n        // that", 'one picking recorded on both devices is counted once'),
  ('pickings of other amounts are taken for one picking', "groundAgrees(a, b) && amounts(a).every((v, i) => Math.abs(v - amounts(b)[i]) < 1e-6);", "true;", 'a picking of other amounts on each device', 'recording.js'),
  ('pickings of other amounts on each device: nothing is said', "        said(ctx, { kind: 'picked-twice', path: path.concat('#' + there[0].id),", "        void ({ kind: 'picked-twice', path: path.concat('#' + there[0].id),", 'a picking of other amounts on each device'),
  ('pickings of other amounts: the report leaves the culls out', "const amountsOf = x => ({ marketable: num(x.marketable), culls: num(x.culls) });", "const amountsOf = x => ({ marketable: num(x.marketable) });", 'a picking of other amounts on each device'),
  ('pickings of other amounts: said once for every picking of this device\'s', "        if (!there.length || told.has(k)) continue;\n", "        if (!there.length) continue;\n", 'paired, the rest said once'),
  ('one record of the cloud\'s answers for two of this device\'s', "        const [y] = left.splice(i, 1);\n", "        const y = left[i];\n", 'pickings are paired one to one'),
  # #745: the second of two alike is kept beside the list until the grower says
  ('the second of two pickings alike is dropped, and nobody is asked', "        if (asks) held[x.id] = ", "        if (false) held[x.id] = ", 'of two pickings recorded alike both originals are kept'),
  ('a joined plan without the second record is given', "pickedOnce(path, rec, after) && (beside || ", "pickedOnce(path, rec, after) && (true || ", 'a joined plan that has lost a record kept beside the list'),
  ('a device with its old copy alone counts it a second time', "      own = recording().settleTwice(own);", "      own = own;", 'keep one stays 10 and keep both makes 20'),
  ('the first answer stands over the later', "'lrfNext.pickedTwice.*': joinLater,", "'lrfNext.pickedTwice.*': joinEarlier,", 'answered one way on each device'),
  ('a planner too old to know the question takes it away', "'kitchenAnswers', 'pickedTwice', 'saleBuyers', 'saleApart'];", "'kitchenAnswers', 'saleBuyers', 'saleApart'];", 'a planner from before this was kept'),
  ('one harvest by the grower\'s word, taken back, leaves its second record', " || (!step.undo && twice[id].answer === 'one' && out(twice[id].kept))", "", 'taken back once it was one', 'recording.js'),
  ('undoing one\'s own record takes back the other device\'s', "(!step.undo && twice[id]", "(twice[id]", 'one device: taking back the one that counts', 'recording.js'),
  ('the one left is not counted when the other is taken back', "          if (!now) list = [...list, pick];\n", "", 'where the picking that counts is taken back', 'recording.js'),
  ('of three alike, the two left both count', "ids.find(has) || ids[0];", "ids.find(has) || ids[0];\n      if (counts !== lead) { list = [...list, ...ids.filter(id => !has(id)).map(id => twice[id].pick)]; twice = without(twice, ids); continue; }", 'of three alike', 'recording.js'),
  ('the others stay behind one that is gone', "kept !== counts || (now", "(now", 'the others stand behind the one that counts', 'recording.js'),
  ('a planner that knows no question brings a harvest back', "{ from: of(start).harvestEntries, to: own.harvestEntries }", "null", 'on a planner that knows no question'),
  ('both taken back, the one that had moved into the list comes back', "      const back = picksTakenBack(s, m, t);", "      const back = new Set();", 'both taken back on one device'),
  ('an answer leaves a record behind one that is gone', "          if (now) own = ", "          if (false) own = ", 'the others stand behind the one that counts'),
  ('put right and taken back at once, both count', "own = { ...own, pickedTwice: { ...own.pickedTwice, [id]: said.find(y => y.answer) || last } };", "{ /* nothing */ }", 'the one that counts put right on one device'),
  ('a record behind one taken back meanwhile counts beside the one in its place', " || [s, m, t].flatMap(side =>", " || [].flatMap(side =>", 'while a third record comes in behind it'),
  ('each took back another of two, and none is left', "back.delete(ids.filter(", "(ids.filter(", 'each device takes back another of the two'),
  ('what the first took over is taken off the one in its place', "    const { gave, ...rest } = x;", "    const rest = x;", 'it keeps the rows it was recorded with', 'recording.js'),
  ('two records each behind the other both count', "      const lead = open(at) ? met.slice(met.indexOf(at)).sort()[0] : at;", "      if (open(at)) continue;\n      const lead = at;", 'each kept their own record', 'recording.js'),
  ('what one took over from the other stays on both', "for (const key of was.gave || [])", "for (const key of [])", 'kept both, each is again as it was recorded', 'recording.js'),
  # the rows a picking says it came from, and the order walked at harvest
  ('two pickings of other rows and the same amounts are taken for one', "pickKey(a) === pickKey(b) && groundAgrees(a, b) && ", "pickKey(a) === pickKey(b) && ", 'of the same amounts from other rows', 'recording.js'),
  ('the rows one device wrote go with its record', ", ...(groundOf(x) && !groundOf(y) ? { part: x.part } : {})", "", 'keeps the rows one device wrote', 'recording.js'),
  ('a picking left short on one device is one to go on with after the join', ", ...(x.left === true && y.left !== true ? { left: true } : {})", "", 'left short on one of them is left', 'recording.js'),
  ('a record that says no rows takes the place of one that says the same rows', "for (const pair of [(x, y) => pairs(x, y) && sameGround(x, y), pairs])", "for (const pair of [pairs])", 'the two that say the same rows are paired first'),
  ('pickings of rows that do not meet are asked about', "mayBe = (z, y) => !groundApart(z, y) && !(", "mayBe = (z, y) => !(", 'of other amounts from other rows'),
  ('rows that only partly meet are held to be apart', "x.row === y.row && x.from < y.to && y.from < x.to", "x.row === y.row && x.from === y.from && x.to === y.to", 'rows that partly meet'),
  ('a picking of another day is taken for the same picking', "const pickKey = x => canon([x.plantingId, x.date, x.thing || '', x.unit]);", "const pickKey = x => canon([x.plantingId, x.thing || '', x.unit]);", 'another planting, another day, another unit or another product'),
  ('a picking of another planting is taken for the same picking', "const pickKey = x => canon([x.plantingId, x.date, x.thing || '', x.unit]);", "const pickKey = x => canon([x.date, x.thing || '', x.unit]);", 'another planting, another day, another unit or another product'),
  ('a picking in another unit is taken for the same picking', "const pickKey = x => canon([x.plantingId, x.date, x.thing || '', x.unit]);", "const pickKey = x => canon([x.plantingId, x.date, x.thing || '']);", 'another planting, another day, another unit or another product'),
  ('a picking of another product is taken for the same picking', "const pickKey = x => canon([x.plantingId, x.date, x.thing || '', x.unit]);", "const pickKey = x => canon([x.plantingId, x.date, x.unit]);", 'another planting, another day, another unit or another product'),
  ('two pickings the start held are taken for one', "samePick(x, y) && !(S.has(x.id) && S.has(y.id));", "samePick(x, y);", 'two pickings the start held'),
  ('a picking put right here and recorded again there counts twice', "filter(x => !other.has(x.id) && O.has(x.id));", "filter(x => !S.has(x.id) && !other.has(x.id) && O.has(x.id));", 'recorded again as it should be'),
  ('a picking taken back on both devices is paired with one recorded since', "filter(x => !other.has(x.id) && O.has(x.id));", "filter(x => !other.has(x.id));", 'while the other changed something else'),
  ('one that is counted once is said to have been kept as well', "        ctx.report.items = ctx.report.items.filter(k => !(k.kind === 'kept' && [x.id, y.id].includes(k.id) && same(k.path.slice(0, -1), path)));\n", "", 'recorded again as it should be'),
  # a picking put right on one device (joinPick)
  ('a picking put right on one device and left short on the other: the cloud\'s copy stands', "    'lrfNext.harvestEntries[]': joinPick,\n", "", 'while the other left it short'),
  ('what the other device said of a picking is lost with its correction', "if (same(right[k], was[k]) && !same(other[k], was[k])) {", "if (false) {", 'while the other left it short'),
  ('what was said of a helper\'s picking neither began from is lost with its correction', "was = isObj(s) ? s : {};\n    for (const k of SAID) if (", "was = isObj(s) ? s : {};\n    for (const k of SAID) if (isObj(s) && ", 'a helper\'s picking taken in on both devices'),
  ('a helper\'s picking neither began from is joined by who saved first', "(isObj(s) ? x.updatedAt !== s.updatedAt : typeof x.updatedAt === 'string')", "isObj(s) && x.updatedAt !== s.updatedAt", 'a helper\'s picking taken in on both devices'),
  ('a correction undone on one device comes back where the other left the picking short', "(isObj(s) ? x.updatedAt !== s.updatedAt : typeof x.updatedAt === 'string')", "typeof x.updatedAt === 'string' && !(isObj(s) && x.updatedAt === s.updatedAt)", 'a correction undone on one device'),
  ('a picking put right on both devices: nothing is said', "if (put(m) === put(t)) return joinWhole(ctx, path, s, m, t);", "if (put(m) === put(t)) return t;", 'put right on both devices'),
  ('a list of pickings joined as one value is paired from all the same', "filter(x => !other.has(x.id) && O.has(x.id));", "filter(x => !other.has(x.id));", 'not a list of records on one side'),
  ('a picking put right does not hold its planting where the other device took it back and moved the planting', "savedIds.has(x.id) && !(baseIds.has(x.id) && there.has(x.id))", "savedIds.has(x.id) && !baseIds.has(x.id)", 'a picking put right on one device keeps its planting where it was picked'),
  ('undoing a correction puts a harvest back that was taken back since', "      mine = mine.filter(x => !gone.includes(x));\n", "", 'a correction undone after another device took the harvest back'),
  ('what a file keeps beside the plan is not looked at for pickings', "    if (isObj(keepOf(plan))) out.lrfNextKeep = { ...plan.lrfNextKeep, keep: clean(keepOf(plan), keepOf(start), keepOf(mine), keepOf(theirs), ['lrfNextKeep', 'keep', 'harvestEntries']) };\n    return out.lrfNext === plan.lrfNext && (!isObj(keepOf(plan)) || out.lrfNextKeep.keep === keepOf(plan)) ? plan : out;\n", "    return out.lrfNext === plan.lrfNext ? plan : out;\n", 'as a file holds it (lrfNextKeep)'),
  ('the five tests excuse any picking the report names, whatever the joined plan holds', " && !!after && after.some(y => y.id === kept && samePick(y, rec));\n", ";\n", 'the five tests hold the rule'),
  ('the five tests let one record of the cloud\'s answer for two of this device\'s', " || answers.get(at + '|' + kept) !== 1) return false;", ") return false;", 'the five tests hold the rule'),
  ('the five tests let one of this device\'s own answer for another of its own', "T.has(kept) && !M.has(kept) && !(S.has(rec.id) && S.has(kept)) && !!after", "!!after", 'the five tests hold the rule'),
  ('the five tests excuse a picking of the cloud\'s that is gone', "      return M.has(rec.id) && !T.has(rec.id) && T.has(kept)", "      return T.has(kept)", 'the five tests hold the rule'),
  # #771: what a pick was grown for stays with it
  ('a change of use taken in from the other device alone leaves bare picks to the new setting', "if (plan === mine || plan === theirs) return { ok: true, plan: settleUses(start, mine, theirs, settlePickings(ctx, start, plan, plan, plan)), report };", "if (plan === mine || plan === theirs) return { ok: true, plan, report };", 'a change of use from an older page'),
  ('a bare pick is written with the joined plan\'s use, not the one it was read by', "        const was = said === 'personal' || said === 'commercial' ? said : from && from.use(x.plantingId);\n", "        const was = from && now(x.plantingId);\n", 'held to the use its own device had'),
  ('a word alone on a pick counts as a change of it', "    return same(before, after);\n", "    return false;\n", 'taken back on one device and given its word'),
  ('a pick an Undo made bare is read by the start\'s setting, not by the word it had there', "        const was = said === 'personal' || said === 'commercial' ? said : from && from.use(x.plantingId);\n", "        const was = from && from.use(x.plantingId);\n", 'an Undo of a switch on one device leaves the pick commercial'),
  ('a harvest taken back returns where the other device had only left it short', "SAID = ['use', 'part', 'left']", "SAID = ['use', 'part']", 'is not counted twice where the other left it short'),
  ('a harvest taken back returns where a join had only given it its rows', "SAID = ['use', 'part', 'left']", "SAID = ['use', 'left']", 'is not counted twice where the other left it short'),
  ('a picking recorded on both loses the word this device\'s record had', "...(x.use !== undefined && y.use === undefined ? { use: x.use } : {}), ", "", 'keeps the word either record had', 'recording.js'),
  ('a change of use writes nothing on the picks', "      if (use && use !== is(entry.plantingId))", "      if (false)", 'given a word only where a use changes', 'forecast.js'),
  ('an Undo writes a word back on the row it has just made bare', "      const use = had.has(entry.id) ? null : was(entry.plantingId);\n", "      const use = was(entry.plantingId);\n", 'given a word only where a use changes', 'forecast.js'),
  # #312: fertilizer injectors (settleInjectors)
  ('a planting assigned to two different injectors stays on both', "      plan = settleInjectors(ctx, start, mine, theirs, plan);\n", "", 'two devices assigning the same planting to different injectors'),
  ('a planting assigned on both devices keeps this device\'s injector over the cloud\'s', "          const winner = holders.find(r => hasInTheirs(r.id, 'plantingIds', pid)) || holders[0];", "          const winner = holders[0];", 'two devices assigning the same planting to different injectors'),
  ('a garden assigned here and a planting in it assigned there leaves the overlap', "            if (claimingRows.size) expand.push({ gid, claimingIds: [...claimingRows] });", "            if (false) expand.push({ gid, claimingIds: [...claimingRows] });", 'a whole garden assigned on one device and a planting in that garden assigned on the cloud'),
  # #313: yearly soil lab baselines (settleLabReports)
  ('a lab report typed offline on two devices stays twice', "      plan = settleLabReports(ctx, start, mine, theirs, plan);\n", "", 'one lab report typed offline on both devices is kept once'),
  ('two distinct lab reports are paired as duplicates when settling', "        const idx = leftTheirs.findIndex(y => sameLabReport(x, y));", "        const idx = 0;", 'one lab report typed offline on both devices is kept once'),
  # #314: fertility targets and checks (settleFertilityChecks)
  ('a fertility check typed offline on two devices stays twice', "      plan = settleFertilityChecks(ctx, start, mine, theirs, plan);\n", "", 'one fertility check entered offline on both devices is kept once'),
  ('two distinct fertility checks are paired as duplicates when settling', "        const idx = leftTheirs.findIndex(y => sameFertilityCheck(x, y));", "        const idx = 0;", 'one fertility check entered offline on both devices is kept once'),
  # #423: waiting plantings, failed-before-work pushed dates, soft-deleted lot vs recount, coupled settings
  ('waiting plantings bypass joinPlanting', "    for (const p of alike(pat)) {\n      if (ctx.rules[p]) {", "    for (const p of [pat]) {\n      if (ctx.rules[p]) {", 'waiting plantings join through joinPlanting'),
  ('failed-before-work leaks pushed date onto failed planting', "      if (what === 'day' && failedDrop && !mineStands) {\n", "      if (false) {\n", 'a planting marked failed on the cloud does not take a pushed date'),
  ('failed-before-work wipes standing earlier job pushed date', "      if (what === 'day' && failedDrop && !mineStands) {\n", "      if (what === 'day' && failedDrop) {\n", 'keeps a standing earlier job'),
  ('failed-before-work drops day move silently without move-not-applied', "      if (what === 'day' && failedDrop && !mineStands) {\n        if (!mt && !ms) {\n          said(ctx, { kind: 'move-not-applied', path, id, what, whose: 'mine', mine: shown(m), theirs: shown(t) });\n        }\n      }", "      if (what === 'day' && failedDrop && !mineStands) {\n        void 0;\n      }", 'does not take a pushed date'),
  ('soft-deleted seed lot on this device buries concurrent recount', "if (mDel && !tDel && !same(sr, rec))", "if (false)", 'a soft-deleted seed lot does not bury a concurrent recount'),
  ('soft-deleted seed lot on cloud buries concurrent recount', "else if (tDel && !mDel && !same(sr, mr))", "else if (false)", 'a soft-deleted seed lot does not bury a concurrent recount'),
  ('seed lot status and usable are joined apart', "    'seedInventory.lots[]': [['status', 'usable']],\n", "", 'seed lot status and usable stay together'),
  ('a garden\'s days open are joined apart', "'gardens[]': [['open', 'close'], ", "'gardens[]': [", 'a garden\'s days open are one value'),
  ('a garden\'s kind and its frost are joined apart', ", ['type', 'dtmFactor', 'frost', 'frostOffset', 'growingEnvironment']],", "],", 'a garden\'s days open are one value'),
  ('assumptions.starts.* is joined key by key', "'assumptions.starts.*', ", "", 'where a crop\'s days start and how many days less are one rule taken whole'),
  ('settings.cropTypeList is joined key by key', "'settings.cropTypeList', ", "", 'settings.cropTypeList is taken whole'),
  ('variety catalogDtm fields are joined apart', "    'varieties[]': [['catalogDtm', 'catalogDtmMax', 'catalogDtmText', 'catalogMaturityBasis', 'catalogHarvestStage']],\n", "", 'variety catalogDtm fields stay together'),
  # #531: a corrected day of water advice is kept when the other phone removes it
  ('a corrected advice day part is lost when the cloud removes it', "    'lrfNext.waterFeed.weeks.*.days.*': joinDayParts,\n", "    'lrfNext.waterFeed.weeks.*.days.*': joinMissing,\n", 'a day of water advice corrected on one phone and removed on the other'),
  ('a corrected advice day link is lost when the cloud removes it', "    'lrfNext.waterFeed.weeks.*.days.*.links': joinDayParts,\n", "    'lrfNext.waterFeed.weeks.*.days.*.links': joinMissing,\n", 'a day of water advice corrected on one phone and removed on the other'),
  ('an advice day part removed while unchanged on the other phone comes back', "      if (same(sv, mv) || same(sv, tv)) {\n        continue;\n      }", "      if (false) {\n        continue;\n      }", 'removing a whole advice day or week still keeps a part corrected'),
  ('a links map stays whole instead of joining link by link when one phone removes it', "      if (starredRule(ctx, childPat)) {\n        continue;\n      }", "      if (false) {\n        continue;\n      }", 'removing a whole advice day or week still keeps a part corrected'),
  # #739: the last harvest or buyer demand taken back takes its key out of the plan
  ('a list whose last row was taken back on one side is not read as emptied', "    return alike(pat).some(p => EMPTIED.has(p)) ? [] : v;\n", "    return v;\n", 'kept alone when the other device takes back the last row'),
  ('buyer demand whose last row was taken back is not read as emptied', "const EMPTIED = new Set(['lrfNext.harvestEntries', 'lrfNext.buyerDemand']);", "const EMPTIED = new Set(['lrfNext.harvestEntries']);", 'kept alone when the other device takes back the last row'),
  ('a key that holds null is read as every row taken back', "    if (v !== undefined || !idsOf(s)) return v;\n", "    if (v != null || !idsOf(s)) return v;\n", 'kept alone when the other device takes back the last row'),
  ('test 3 lets a dropped advice day part slip through', "      for (const [day, rec] of mapOf(week, 'days')) {", "      for (const [day, rec] of []) {", 'the five tests refuse a joined plan that drops a corrected advice day part'),
  # #678: physical traySlot on a sowing history entry is taken whole
  ('a sowing\'s traySlot is joined half from each side', "    'plantings[].workflow.history[].traySlot',\n", "", 'a recorded sowing\'s traySlot is taken whole'),
  # #1349: a planting's harvest days, mode and last day join as one answer
  ('a planting\'s harvest end is joined apart from harvest days and mode', ", ['hw', 'harvestMode', 'harvestEnd']", "", 'a planting\'s harvest end joins whole with harvest days and mode'),
  ('harvestEnd is left out of the harvest end group', "['hw', 'harvestMode', 'harvestEnd']", "['hw', 'harvestMode']", 'a planting\'s harvest end joins whole with harvest days and mode'),
  ('harvestMode is left out of the harvest end group', "['hw', 'harvestMode', 'harvestEnd']", "['hw', 'harvestEnd']", 'a planting\'s harvest end joins whole with harvest days and mode'),
  ('hw is left out of the harvest end group', "['hw', 'harvestMode', 'harvestEnd']", "['harvestMode', 'harvestEnd']", 'a planting\'s harvest end joins whole with harvest days and mode'),
]
if mode == 'list': print(json.dumps({'node': len(NODE)})); sys.exit(0)

def failed_lines(out):
    i = out.rfind('{"passed"')
    if i < 0: return None
    try: return [str(x) for x in json.loads(out[i:].split('\n')[0])['failed']]
    except Exception: return None
def copy():
    work = os.path.join(scratch, 'fault'); shutil.rmtree(work, ignore_errors=True)
    shutil.copytree(os.path.join(app, 'js'), os.path.join(work, 'js'))
    return work
def run(work):
    try: out = subprocess.run(['node', os.path.join(tests, 'merge_test.cjs'), work, plan, stock], capture_output=True, text=True, timeout=300, env={**os.environ, 'LRF_PAIRS': '40'}).stdout
    except subprocess.TimeoutExpired: out = ''
    return failed_lines(out)
STOPS = ('(the test stopped',)   # a check that only stops has named no line: that is not a catch

faults = [f for f in NODE if not words or any(w in f[0].lower() for w in words)]
faults = faults[int(os.environ.get('FROM', '0')):int(os.environ.get('TO', '999'))]
caught, missed, broken, already = [], [], [], None
if faults:
    names = run(copy())
    if names is None: print('with no fault in it the check gives no report: nothing can be shown to be caught', flush=True)
    else:
        already = set(names)
        if names: print('with no fault in it the check already fails, so these lines catch nothing: ' + '; '.join(names)[:700], flush=True)
for n, (what, now, fault, line, *where) in enumerate(faults):
    work = copy(); path = os.path.join(work, 'js', where[0] if where else 'merge.js'); src = open(path, encoding='utf-8').read()
    if src.count(now) != 1:
        broken.append(what); print('BROKEN %d: %s -> the text to change is there %d times' % (n, what, src.count(now)), flush=True); continue
    open(path, 'w', encoding='utf-8').write(src.replace(now, fault))
    names = run(work) or []
    hit = [x for x in names if line.lower() in x.lower() and already is not None and x not in already and not x.startswith(STOPS)]
    (caught if hit else missed).append(what)
    print(('caught ' if hit else 'MISSED ') + '%d: %s -> ' % (n, what) + (hit[0][:140] if hit else 'failed lines: %s' % names[:4]), flush=True)
print(json.dumps({'mode': mode, 'faults': len(caught) + len(missed) + len(broken), 'caught': len(caught), 'missed': missed, 'broken': broken}, ensure_ascii=False))
