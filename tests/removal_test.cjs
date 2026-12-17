'use strict';
/* A planting's day out (#442, js/engine.js removalOf), with no browser. The day a crop comes out of its bed and what the bed
 * holds after, whether or not another crop follows:
 *   1. a crop picked over time in a heated house, with nothing after it: out on its last picking, the bed held through its
 *      turnover days, free from the day after for the rest of the plan
 *   2. a crop followed in the same bed: what follows is the first crop to go in there once this one is out, and the bed is free up
 *      to the day before it. One that goes in before the turnover days are done still follows, and so does one that went in
 *      behind this one and still stands there; the bed is then crowded. No day is called free while another crop holds the ground
 *   3. a clear recorded early or late: it is the day out, the plan's own last day stays what it was, and the bed is still held
 *      for its turnover days (an explicit turnover of 0 frees it immediately)
 *   4. a planting marked failed: the day it failed is the day out; failed and cleared, the earlier of the two
 *   5. a crop cleared in one day reads as cleared at harvest; a stand as a stand; a tower as a tower cycle; a bench and a group of
 *      containers share their space by count, so nothing is said to follow there
 *   6. nothing else the engine works out moves
 * Every subject is found on the plan given: nothing here names a crop, a bed or a date of any plan.
 * usage: node removal_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const eng = E.create(plan, Lib);
const D = d => (d === Infinity ? 'inf' : d && !Number.isNaN(+d) ? E.d2s(d) : String(d));
const put = (pl, q) => ({ ...pl, plantings: pl.plantings.map(x => (x.id === q.id ? q : x)) });
const all = plan.plantings.map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && !x.p.failed);
const envOf = x => eng.envOf(x.r.b);

// 1. a crop picked over time in a heated house, nothing after it
const house = all.find(x => envOf(x) === 'heated' && !x.r.tw && !x.r.rack && x.r.harvestDays > 20 && eng.removalOf(x.p).kind === 'pull' && !eng.removalOf(x.p).follows);
check('the plan has a crop picked over time in a heated house with nothing after it', house);
if (house) {
  const o = eng.removalOf(house.p), through = eng.occupancyThrough(house.p, house.r);
  check('its day out is its last picking, nothing recorded', D(o.planned) === D(house.r.last) && o.actual === null && D(o.out) === D(house.r.last), [D(o.planned), D(house.r.last), D(o.actual)]);
  check('the bed is held through the turnover days, and free from the day after for the rest of the plan',
    D(o.cleanUpThrough) === D(through) && D(o.freeFrom) === D(E.addDays(through, 1)) && o.freeUntil === null, [D(o.cleanUpThrough), D(o.freeFrom), D(o.freeUntil)]);
}

// 2. a crop followed in the same bed
const from = x => eng.occupancyFrom(x.p, x.r);
const sameGround = (x, y) => {
  const f = eng.footprint(x.p, x.r), g = eng.footprint(y.p, y.r);
  return x.p.id !== y.p.id && x.p.bedId === y.p.bedId && (!f || !g || (f.a0 < g.a1 - 1e-6 && g.a0 < f.a1 - 1e-6 && f.x0 < g.x1 - 1e-6 && g.x0 < f.x1 - 1e-6));
};
const alone = all.filter(x => !x.r.actualClear && !x.r.rack && !x.r.ct && !eng.isStandingCrop(x.p, x.r));
// the first crop to go into the ground of x on or after the day x comes out, read off the dates and not from removalOf
const nextIn = x => all.filter(y => sameGround(x, y) && from(y) >= x.r.last).sort((y, z) => from(y) - from(z))[0] || null;
const idOf = q => (q ? q.id : null);
const wrong = alone.filter(x => {
  const y = nextIn(x), q = eng.removalOf(x.p).follows, at = q && eng.occupancyFrom(q, eng.calc(q));
  return (y && (!q || at > from(y))) || (q && !(at > from(x)));
});
check('all over the farm, no crop goes in on the same ground between a day out and what is said to follow, turnover days done or not', wrong.length === 0, wrong.map(x => [x.p.id, idOf((nextIn(x) || {}).p), idOf(eng.removalOf(x.p).follows)]));
// the other plantings that hold the ground of a planting at some point in a run of days, as the engine's own bed check (holders) finds them
const crosses = (f, g) => !f || !g || (f.a0 < g.a1 - 1e-6 && g.a0 < f.a1 - 1e-6 && f.x0 < g.x1 - 1e-6 && g.x0 < f.x1 - 1e-6);
const holding = (e, p, a, b) => e.holders(e.calc(p).b, a, b, p.id).filter(h => crosses(e.footprint(p, e.calc(p)), h.rect));
// the plantings whose free days run into another crop in the same ground
const overlapped = (e, ps) => ps.filter(p => {
  const o = e.removalOf(p);
  return o.freeFrom && holding(e, p, o.freeFrom, o.freeUntil || Infinity).length > 0;
});
const ground = plan.plantings.filter(p => eng.calc(p) && !eng.calc(p).rack && !eng.calc(p).ct && !eng.neverInGround(p));
const held = overlapped(eng, ground);
check('all over the farm, no day is called free while another crop holds the same ground', held.length === 0, held.map(p => [p.id, D(eng.removalOf(p).freeFrom), holding(eng, p, eng.removalOf(p).freeFrom, eng.removalOf(p).freeUntil || Infinity).map(h => h.p.id)]));
const misread = alone.filter(x => {
  const o = eng.removalOf(x.p), clean = E.addDays(eng.occupancyThrough(x.p, x.r), 1), y = nextIn(x);
  const there = holding(eng, x.p, clean, clean), crowded = there.some(h => h.from < clean) || (!!y && from(y) < clean);
  return o.crowded !== crowded || (o.freeFrom === null) !== (crowded || there.length > 0);
});
check('all over the farm, a bed is crowded only where another crop is in it before the turnover days are done, and has free days wherever some are left', misread.length === 0, misread.slice(0, 5).map(x => [x.p.id, eng.removalOf(x.p).crowded, D(eng.removalOf(x.p).freeFrom), D(eng.removalOf(x.p).freeUntil)]));

// a crop and the one after it, with days to spare between them, so that the second can be moved about on a copy
const pair = alone.map(x => ({ x, y: nextIn(x) })).find(({ x, y }) => y && !x.r.tw && eng.removalOf(x.p).kind === 'pull' && !eng.removalOf(x.p).crowded && x.r.harvestDays > 5 && y.p.established !== true && !eng.isStandingCrop(y.p, y.r) && from(y) > E.addDays(x.r.last, 8)
  && !(y.p.done || {}).field);
check('the plan has a crop with another planting after it on the same ground, with days between them', pair);
// the farm with a week of turnover after the first crop, and the second going in `days` after the first one's last picking
const moved = (days, change, change2) => {
  const p = { ...pair.x.p, turnover: 7, ...change }, q = { ...pair.y.p, date: E.d2s(E.addDays(pair.x.r.last, days)), ...change2 };
  const e = E.create(put(put(plan, p), q), Lib);
  return { p, q, e, o: e.removalOf(p) };
};
const said = m => [m.o.follows && m.o.follows.id, m.o.crowded, D(m.o.out), D(m.o.cleanUpThrough), D(m.o.freeFrom), D(m.o.freeUntil)];
if (pair) {
  const last = pair.x.r.last, id = pair.y.p.id, follows = m => !!m.o.follows && m.o.follows.id === id;
  const late = moved(12);
  check('a crop going in 12 days after the last picking, with a week of turnover: the bed is free from the 8th day to the 11th',
    follows(late) && late.o.crowded === false && D(late.o.freeFrom) === D(E.addDays(last, 8)) && D(late.o.freeUntil) === D(E.addDays(last, 11)), said(late));
  const soon = moved(3);
  check('moved to 3 days after the day out it is still what follows, the bed is crowded and no day of it is free',
    follows(soon) && soon.o.crowded === true && soon.o.freeFrom === null && soon.o.freeUntil === null && D(soon.o.cleanUpThrough) === D(E.addDays(last, 7)), said(soon));
  const sameDay = moved(0);
  check('a crop going in on the very day of the last picking follows it, and the bed is crowded', follows(sameDay) && sameDay.o.crowded === true && sameDay.o.freeFrom === null, said(sameDay));
  // a quick crop that goes in and is cleared again inside a long clean-up
  const quick = days => moved(days, { turnover: 30 }, { done: { flip: E.d2s(E.addDays(last, 12)) } });
  check('a quick crop in and out again before the turnover days are done follows, and the bed is crowded, gone in on the day out or 3 days after',
    [0, 3].map(quick).every(m => follows(m) && m.o.crowded === true && m.o.freeFrom === null), [0, 3].map(quick).map(said));
  const tight = moved(8);
  check('a crop going in the day after the turnover days follows with no day free and nothing crowded', follows(tight) && tight.o.crowded === false && tight.o.freeFrom === null && tight.o.freeUntil === null, said(tight));
  const behindIt = moved(-3);
  check('a crop that went in 3 days before the last picking and still stands after the turnover days follows, the bed is crowded and no day is free',
    follows(behindIt) && behindIt.o.crowded === true && behindIt.o.freeFrom === null && behindIt.o.freeUntil === null, said(behindIt));
  const start = E.d2s(E.addDays(from(pair.x), -5)), there = moved(0, {}, { date: start, harvestEnd: E.d2s(E.addDays(last, 30)) });
  check('a crop that was in the ground first and outlasts this one does not follow it, but the bed is crowded and no day is free',
    there.o.follows === null && there.o.crowded === true && there.o.freeFrom === null, said(there));
  const lateClear = moved(12, { done: { ...(pair.x.p.done || {}), flip: E.d2s(E.addDays(last, 14)) } });
  check('a clear recorded 2 days after the next crop went in still names that crop, and no day is free', follows(lateClear) && lateClear.o.crowded === true && lateClear.o.freeFrom === null, said(lateClear));
  const gone = E.d2s(E.addDays(last, 9)), nursery = moved(12, {}, { failed: { on: gone, at: `${gone}T12:00:00.000Z` } });
  check('a next crop that failed in the nursery does not follow', nursery.e.neverInGround(nursery.q) && !follows(nursery), said(nursery));
  // an established stand dated in June holds its ground from January 1 of that year
  const year = last.getFullYear(), june = y => ({ established: true, date: `${y}-06-15` });
  const nextYear = moved(0, {}, june(year + 1));
  check('an established stand dated next June follows from January 1, so the bed is free to December 31', follows(nextYear) && D(nextYear.o.freeUntil) === `${year}-12-31`, said(nextYear));
  const half = { ft: pair.x.r.cap / 2, bedLayout: undefined }, beside = moved(3, { ...half, startFt: 0 }, { ...half, startFt: half.ft }), behind = moved(3, { ...half, startFt: 0 }, { ...half, startFt: 0 });
  check('a crop going into the other half of the bed does not follow; one going into the same half does', !follows(beside) && follows(behind), [said(beside), said(behind)]);
  const failDay = E.d2s(E.addDays(last, -2)), replanted = moved(-2, { failed: { on: failDay, at: `${failDay}T12:00:00.000Z` } });
  check('a bed replanted on the day its crop failed: the new crop follows, and nothing is crowded, since a failed crop frees its bed that day',
    follows(replanted) && D(replanted.o.out) === failDay && replanted.o.crowded === false, said(replanted));
  const clearedOn = E.d2s(E.addDays(last, -4));
  const clearedEarly = moved(0, { done: { ...(pair.x.p.done || {}), flip: clearedOn } });
  const clearedConflicts = clearedEarly.e.conflicts(clearedEarly.p, clearedEarly.e.calc(clearedEarly.p));
  check('a crop cleared 4 days early still holds its bed for its 7 turnover days, crowding a next crop planted on the original last day',
    follows(clearedEarly)
    && clearedEarly.o.crowded === true
    && D(clearedEarly.o.cleanUpThrough) === D(E.addDays(last, 3))
    && clearedEarly.o.freeFrom === null
    && clearedEarly.o.freeUntil === null
    && clearedConflicts.some(c => c.p && c.p.id === id),
    said(clearedEarly));
  const clearedRoom = clearedEarly.e.roomFor(clearedEarly.e.bedOf(clearedEarly.p.bedId), clearedEarly.e.occupancyFrom(clearedEarly.p, clearedEarly.e.calc(clearedEarly.p)), E.s2d(clearedOn), clearedEarly.p.id);
  const clearedCap = clearedEarly.e.capOf(clearedEarly.e.bedOf(clearedEarly.p.bedId));
  const clearedZero = moved(0, { turnover: 0, done: { ...(pair.x.p.done || {}), flip: clearedOn } });
  const clearedZeroConflicts = clearedZero.e.conflicts(clearedZero.p, clearedZero.e.calc(clearedZero.p));
  const clearedZeroRoom = clearedZero.e.roomFor(clearedZero.e.bedOf(clearedZero.p.bedId), clearedZero.e.occupancyFrom(clearedZero.p, clearedZero.e.calc(clearedZero.p)), E.s2d(clearedOn), clearedZero.p.id);
  check('with explicit turnover 0, a crop cleared 4 days early frees the bed immediately for the 3 days before the next one',
    follows(clearedZero)
    && clearedZero.o.crowded === false
    && D(clearedZero.o.cleanUpThrough) === clearedOn
    && D(clearedZero.o.freeFrom) === D(E.addDays(last, -3))
    && D(clearedZero.o.freeUntil) === D(E.addDays(last, -1))
    && clearedZeroConflicts.length === 0,
    said(clearedZero));
  const clearedLen = clearedEarly.e.calc(clearedEarly.p).len;
  check('roomFor with no explicit candidate turnover still counts turnover days after a recorded clear, and frees them with turnover 0',
    clearedRoom < clearedZeroRoom && clearedZeroRoom >= clearedLen - 1e-6,
    { clearedRoom, clearedZeroRoom, clearedLen, clearedCap });
  const clearedSpaced = moved(6, { done: { ...(pair.x.p.done || {}), flip: clearedOn } });
  check('a next crop going in after an early clear and its 7 turnover days is not crowded and leaves the days between free',
    follows(clearedSpaced)
    && clearedSpaced.o.crowded === false
    && D(clearedSpaced.o.cleanUpThrough) === D(E.addDays(last, 3))
    && D(clearedSpaced.o.freeFrom) === D(E.addDays(last, 4))
    && D(clearedSpaced.o.freeUntil) === D(E.addDays(last, 5)),
    said(clearedSpaced));
  // #548: a failed mark dated after the last held day keeps the engine's own day out, keeps actual, and never skips what follows
  const failMark = day => ({ failed: { on: day, at: `${day}T12:00:00.000Z` } });
  const afterFreeDay = E.d2s(E.addDays(last, 15));
  const failedAfter = moved(12, failMark(afterFreeDay));
  check('a failed mark dated after the next crop went in keeps the engine\'s own day out, keeps actual, and still names what follows',
    D(failedAfter.o.out) === D(last)
    && D(failedAfter.o.actual) === afterFreeDay
    && D(failedAfter.o.planned) === D(last)
    && D(failedAfter.o.cleanUpThrough) === D(E.addDays(last, 7))
    && D(failedAfter.o.freeFrom) === D(E.addDays(last, 8))
    && D(failedAfter.o.freeUntil) === D(E.addDays(last, 11))
    && follows(failedAfter)
    && failedAfter.o.crowded === false,
    [D(failedAfter.o.actual), ...said(failedAfter)]);
  const onFreeDay = E.d2s(E.addDays(last, 8));
  const failedOnFree = moved(12, failMark(onFreeDay));
  const failedOnFreeCrowded = moved(2, failMark(onFreeDay), { done: { flip: E.d2s(E.addDays(last, 4)) }, turnover: 0 });
  check('a failed mark dated on the day the bed was already free keeps the engine\'s own day out and still catches a crop in turnover',
    D(failedOnFree.o.out) === D(last)
    && D(failedOnFree.o.actual) === onFreeDay
    && D(failedOnFree.o.cleanUpThrough) === D(E.addDays(last, 7))
    && D(failedOnFree.o.freeFrom) === onFreeDay
    && follows(failedOnFree)
    && failedOnFree.o.crowded === false
    && follows(failedOnFreeCrowded)
    && failedOnFreeCrowded.o.crowded === true
    && failedOnFreeCrowded.o.freeFrom === null,
    [said(failedOnFree), said(failedOnFreeCrowded)]);
  const lastHeldDay = E.d2s(E.addDays(last, 7));
  const failedLastHeld = moved(12, failMark(lastHeldDay));
  check('a failed mark dated on the last held day stays the day out and frees the bed that day',
    D(failedLastHeld.o.out) === lastHeldDay
    && D(failedLastHeld.o.actual) === lastHeldDay
    && D(failedLastHeld.o.cleanUpThrough) === D(E.addDays(last, 6))
    && D(failedLastHeld.o.freeFrom) === lastHeldDay
    && follows(failedLastHeld)
    && failedLastHeld.o.crowded === false,
    [D(failedLastHeld.o.actual), ...said(failedLastHeld)]);
  const lastDay = E.d2s(last);
  const zeroFailIn = moved(12, { turnover: 0, ...failMark(lastDay) });
  const zeroAfterDay = E.d2s(E.addDays(last, 1));
  const zeroFailAfter = moved(12, { turnover: 0, ...failMark(zeroAfterDay) });
  check('with turnover 0, a failed mark on the last picking stays the day out; one dated the next day keeps the engine\'s own day',
    D(zeroFailIn.o.out) === lastDay
    && D(zeroFailIn.o.actual) === lastDay
    && D(zeroFailIn.o.cleanUpThrough) === D(E.addDays(last, -1))
    && D(zeroFailIn.o.freeFrom) === lastDay
    && D(zeroFailAfter.o.out) === lastDay
    && D(zeroFailAfter.o.actual) === zeroAfterDay
    && D(zeroFailAfter.o.cleanUpThrough) === lastDay
    && D(zeroFailAfter.o.freeFrom) === zeroAfterDay,
    [said(zeroFailIn), said(zeroFailAfter)]);
  const bedSolo = { ...plan, plantings: plan.plantings.filter(x => x.bedId !== pair.x.p.bedId) };
  const beforeIn = E.d2s(E.addDays(from(pair.x), -3));
  const preP = { ...pair.x.p, turnover: 7, done: { ...(pair.x.p.done || {}), flip: beforeIn } };
  const earlierQ = { ...pair.y.p, date: E.d2s(E.addDays(from(pair.x), -2)), turnover: 0, done: { flip: E.d2s(E.addDays(from(pair.x), -1)) } };
  const preEng = E.create({ ...bedSolo, plantings: [...bedSolo.plantings, earlierQ, preP] }, Lib);
  const preO = preEng.removalOf(preP);
  check('a clear dated before plant-out clamps out to plant-out, keeps actual, and does not let an earlier crop follow',
    D(preO.out) === D(from(pair.x))
    && D(preO.actual) === beforeIn
    && preO.follows === null
    && preO.crowded === false
    && D(preO.freeFrom) === D(E.addDays(from(pair.x), 8)),
    [D(preO.actual), D(preO.out), idOf(preO.follows), preO.crowded, D(preO.freeFrom)]);
}
const cycle = alone.find(x => x.r.tw && eng.occupancyThrough(x.p, x.r) < x.r.last && nextIn(x) && D(from(nextIn(x))) === D(x.r.last));
check('the plan has a tower replanted on the day it is cut', cycle);
if (cycle) {
  const o = eng.removalOf(cycle.p);
  check('a tower replanted on the day it is cut: the next cycle follows, and nothing is crowded', !!o.follows && o.follows.id === nextIn(cycle).p.id && o.crowded === false, [cycle.p.id, o.follows && o.follows.id, o.crowded]);
  const late = { ...cycle.p, done: { ...(cycle.p.done || {}), flip: E.d2s(E.addDays(cycle.r.last, 1)) } }, m = E.create(put(plan, late), Lib).removalOf(late);
  check('a tower cleared a day late: the cycle already planted in it still follows, and no day is free', idOf(m.follows) === nextIn(cycle).p.id && m.crowded === true && m.freeFrom === null, [idOf(m.follows), m.crowded, D(m.freeFrom)]);
}

// 3. a clear recorded early, and one recorded late
// the farm with one planting changed, and what is said of it
const withRecord = (p, change) => {
  const q = { ...p, ...change }, e = E.create(put(plan, q), Lib);
  return { q, e, o: e.removalOf(q), r: e.calc(q) };
};
const flip = (p, day) => ({ done: { ...(p.done || {}), flip: day } });
const lostOn = day => ({ failed: { on: day, at: `${day}T12:00:00.000Z` } });
if (house) {
  const turn = eng.turnoverFor(house.p);
  const day = E.d2s(E.addDays(house.r.first, Math.floor(house.r.harvestDays / 2)));
  const early = withRecord(house.p, flip(house.p, day));
  const earlyEnd = E.addDays(E.s2d(day), turn);
  const earlyFree = E.addDays(earlyEnd, 1);
  check('a clear recorded early is the day out, picking ends that day, and the bed stays held through its turnover days',
    turn > 0
    && D(early.o.actual) === day
    && D(early.o.out) === day
    && D(early.r.last) === day
    && D(early.e.standsThrough(early.q, early.r)) === day
    && D(early.o.cleanUpThrough) === D(earlyEnd)
    && D(early.o.freeFrom) === D(earlyFree)
    && early.r.occupiedDays === E.dayDiff(E.s2d(day), early.r.field) + 1 + turn
    && !early.e.cropsAt(early.q.bedId, earlyEnd).some(x => x.planting.id === early.q.id),
    [turn, D(early.o.actual), D(early.r.last), D(early.o.cleanUpThrough), D(early.o.freeFrom), early.r.occupiedDays]);
  const earlyZero = withRecord(house.p, { ...flip(house.p, day), turnover: 0 });
  check('a clear recorded early with turnover 0 frees the bed the next day',
    D(earlyZero.o.cleanUpThrough) === day
    && D(earlyZero.o.freeFrom) === D(E.addDays(E.s2d(day), 1))
    && earlyZero.r.occupiedDays === E.dayDiff(E.s2d(day), earlyZero.r.field) + 1,
    [D(earlyZero.o.cleanUpThrough), D(earlyZero.o.freeFrom), earlyZero.r.occupiedDays]);
  check('with a clear recorded early, the plan\'s own last picking is still told', D(early.o.planned) === D(house.r.last) && early.o.planned > early.o.actual, [D(early.o.planned), D(house.r.last)]);
  const lateDay = E.d2s(E.addDays(house.r.last, 5));
  const lateRec = withRecord(house.p, flip(house.p, lateDay));
  const lateEnd = E.addDays(E.s2d(lateDay), turn);
  check('a clear recorded 5 days late is the day out, 5 days after the plan\'s, and keeps its turnover days',
    D(lateRec.o.out) === lateDay
    && D(lateRec.o.planned) === D(house.r.last)
    && D(lateRec.o.cleanUpThrough) === D(lateEnd)
    && D(lateRec.o.freeFrom) === D(E.addDays(lateEnd, 1))
    && lateRec.r.occupiedDays === E.dayDiff(E.s2d(lateDay), lateRec.r.field) + 1 + turn,
    [D(lateRec.o.out), D(lateRec.o.planned), D(lateRec.o.cleanUpThrough), D(lateRec.o.freeFrom)]);
  const beforeField = E.d2s(E.addDays(house.r.field, -3));
  const preRec = withRecord(house.p, flip(house.p, beforeField));
  const preEnd = E.addDays(house.r.field, turn);
  check('a clear recorded before plant-out clamps to plant-out and still holds the bed for its turnover days',
    !preRec.e.neverInGround(preRec.q, preRec.r)
    && D(preRec.o.out) === D(house.r.field)
    && D(preRec.o.actual) === beforeField
    && D(preRec.o.planned) === D(house.r.last)
    && D(preRec.o.cleanUpThrough) === D(preEnd)
    && D(preRec.o.freeFrom) === D(E.addDays(preEnd, 1))
    && preRec.r.occupiedDays === 1 + turn,
    [D(preRec.o.out), D(preRec.o.actual), D(preRec.o.cleanUpThrough), D(preRec.o.freeFrom), preRec.r.occupiedDays]);
  // #453 example: planned out Jul 6, recorded out Jul 1, turnover 7 -> held through Jul 8, free Jul 9; turnover 0 -> free Jul 2
  const yr = house.r.field.getFullYear();
  const jul1 = `${yr}-07-01`;
  const jul6 = `${yr}-07-06`;
  const jul8 = `${yr}-07-08`;
  const jul9 = `${yr}-07-09`;
  const jul2 = `${yr}-07-02`;
  const startEx = E.d2s(E.addDays(E.s2d(jul1), -(house.r.c.dtm + 15)));
  const solo = { ...plan, plantings: plan.plantings.filter(x => x.bedId !== house.p.bedId) };
  const baseEx = { ...house.p, id: 'ex-453', date: startEx, harvestEnd: jul6, turnover: 7, done: {} };
  const exPlanned = E.create({ ...solo, plantings: [...solo.plantings, baseEx] }, Lib);
  const exEarlyP = { ...baseEx, done: { flip: jul1 } };
  const exEarly = E.create({ ...solo, plantings: [...solo.plantings, exEarlyP] }, Lib);
  const exEarlyOut = exEarly.removalOf(exEarlyP);
  const exBed = exEarly.bedOf(house.p.bedId);
  const exZeroP = { ...baseEx, turnover: 0, done: { flip: jul1 } };
  const exZero = E.create({ ...solo, plantings: [...solo.plantings, exZeroP] }, Lib);
  const exZeroOut = exZero.removalOf(exZeroP);
  check('example (#453): planned out Jul 6, recorded out Jul 1, turnover 7 holds through Jul 8 and frees Jul 9; turnover 0 frees Jul 2',
    D(exPlanned.calc(baseEx).last) === jul6
    && D(exEarlyOut.planned) === jul6
    && D(exEarlyOut.actual) === jul1
    && D(exEarlyOut.cleanUpThrough) === jul8
    && D(exEarlyOut.freeFrom) === jul9
    && exEarly.bedStatus(exBed, E.s2d(jul8)).resting === true
    && exEarly.bedStatus(exBed, E.s2d(jul9)).resting === false
    && D(exZeroOut.cleanUpThrough) === jul1
    && D(exZeroOut.freeFrom) === jul2
    && exZero.bedStatus(exZero.bedOf(house.p.bedId), E.s2d(jul2)).resting === false,
    { planned: D(exPlanned.calc(baseEx).last), early: [D(exEarlyOut.cleanUpThrough), D(exEarlyOut.freeFrom)], zero: [D(exZeroOut.cleanUpThrough), D(exZeroOut.freeFrom)] });
}
// planted 5 days late and cleared early: the plan's day is 5 days on, as the late planting moved it
const slipped = alone.filter(x => x.r.harvestMode === 'window' && x.r.harvestDays > 8 && !x.p.harvestEnd && !x.r.frostCut && !(x.p.done || {}).field)
  .slice(0, 20).map(x => ({ x, done: { ...(x.p.done || {}), field: E.d2s(E.addDays(x.r.field, 5)) } })).find(({ x, done }) => D(withRecord(x.p, { done }).r.last) === D(E.addDays(x.r.last, 5)));
check('the plan has a crop whose last picking moves with its planting day', slipped);
if (slipped) {
  const { x, done } = slipped, day = E.d2s(E.addDays(x.r.last, -2)), o = withRecord(x.p, { done: { ...done, flip: day } }).o;
  check('planted 5 days late and then cleared early, the plan\'s day is 5 days later than first planned', D(o.planned) === D(E.addDays(x.r.last, 5)) && D(o.out) === day, [D(o.planned), D(x.r.last), D(o.out)]);
}
// the first fall frost ends a tender crop outdoors: that is the plan, and it stays so once a clear is recorded
const frosted = all.find(x => x.r.frostCut && x.r.harvestDays > 3);
check('the plan has a crop the first fall frost ends', frosted);
if (frosted) {
  const day = E.d2s(E.addDays(frosted.r.last, -2)), o = withRecord(frosted.p, flip(frosted.p, day)).o;
  check('cleared before the frost, the plan\'s day is still the frost', D(o.planned) === D(frosted.r.last) && D(o.actual) === day, [D(o.planned), D(frosted.r.last), D(o.actual)]);
}

// 4. a planting marked failed
if (house) {
  const turn = eng.turnoverFor(house.p);
  const day = E.d2s(E.addDays(house.r.first, 10)), later = E.d2s(E.addDays(house.r.first, 15));
  const o = withRecord(house.p, lostOn(day)).o;
  check('a planting marked failed comes out the day it failed, and the plan\'s day stays', D(o.actual) === day && D(o.out) === day && D(o.freeFrom) === day && D(o.planned) === D(house.r.last), [D(o.actual), D(o.freeFrom), D(o.planned)]);
  const both = withRecord(house.p, { ...flip(house.p, later), ...lostOn(day) }).o;
  check('failed, and cleared 5 days later: out the day it failed', D(both.actual) === day && D(both.out) === day && D(both.freeFrom) === day && D(both.planned) === D(house.r.last), [D(both.actual), D(both.freeFrom), D(both.planned)]);
  const other = withRecord(house.p, { ...flip(house.p, day), ...lostOn(later) }).o;
  const failCap = turn >= 5 ? later : E.d2s(E.addDays(E.s2d(day), turn + 1));
  check('cleared, and marked failed 5 days later: out the day it was cleared, and the failed mark still caps the bed hold',
    D(other.actual) === day && D(other.out) === day && D(other.freeFrom) === failCap,
    [D(other.actual), D(other.freeFrom), failCap]);
  const afterTurnDay = E.d2s(E.addDays(E.s2d(day), turn + 5));
  const afterTurn = withRecord(house.p, { ...flip(house.p, day), ...lostOn(afterTurnDay) }).o;
  check('cleared, and marked failed after its turnover days: out the day it was cleared, free after turnover',
    D(afterTurn.actual) === day
    && D(afterTurn.cleanUpThrough) === D(E.addDays(E.s2d(day), turn))
    && D(afterTurn.freeFrom) === D(E.addDays(E.s2d(day), turn + 1)),
    [D(afterTurn.actual), D(afterTurn.cleanUpThrough), D(afterTurn.freeFrom)]);
  // the older record of a failure, from before a planting could be marked failed
  const old = withRecord(house.p, { workflow: { ...(house.p.workflow || {}), outcome: 'failed', failureDate: day } }).o;
  check('with the older record of a failure it comes out that day, and the plan\'s day stays', D(old.out) === day && D(old.planned) === D(house.r.last), [D(old.out), D(old.planned)]);
}

// 4b. a planting that failed before it reached the ground (in the nursery) never holds its bed and has no day out
if (house) {
  const before = E.d2s(E.addDays(house.r.field, -3));
  const lostEarly = { ...house.p, failed: { on: before, at: `${before}T12:00:00.000Z` } };
  const eng4 = E.create(put(plan, lostEarly), Lib), o = eng4.removalOf(lostEarly);
  check('a planting failed before plant-out never holds its bed and has no day out', eng4.neverInGround(lostEarly) && o.kind === 'never-in-ground' && o.out === null && o.freeFrom === null, o);
}

// 5. the kinds
// a crop said to be cleared in one day (assumptions.sell[crop].pattern 'once'), set on a copy where the farm has none
const field = all.find(x => !x.r.tw && !x.r.rack && !eng.isStandingCrop(x.p, x.r) && x.r.harvestDays > 0);
const sell = { ...((plan.assumptions || {}).sell || {}) };
sell[field.p.cropId] = { ...(sell[field.p.cropId] || {}), pattern: 'once' };
const engOnce = E.create({ ...plan, assumptions: { ...(plan.assumptions || {}), sell } }, Lib), once = engOnce.sellRule(field.p.cropId).pattern === 'once' ? field : null;
check('a crop cleared in one day reads as cleared at harvest', once && engOnce.removalOf(once.p).kind === 'clears-at-harvest', once && engOnce.removalOf(once.p).kind);
const stand = all.find(x => eng.isStandingCrop(x.p, x.r) && !x.r.tw);
check('a stand reads as a stand, out at its end or never', !stand || (eng.removalOf(stand.p).kind === 'stand' && (eng.removalOf(stand.p).planned === Infinity || D(eng.removalOf(stand.p).planned) !== 'undefined')), stand && eng.removalOf(stand.p));
if (stand) {
  const end = E.d2s(E.addDays(stand.r.field, 400));
  const day = E.d2s(E.addDays(stand.r.field, 300));
  const standTurn = 7;
  const standRec = withRecord(stand.p, { standEnd: end, turnover: standTurn, ...flip(stand.p, day) });
  const standZero = withRecord(stand.p, { standEnd: end, turnover: 0, ...flip(stand.p, day) });
  check('a stand taken out before the end set for it: out the day it was cleared, keeps its turnover days, and the end the plan set still told',
    D(standRec.o.planned) === end
    && D(standRec.o.actual) === day
    && D(standRec.o.out) === day
    && D(standRec.e.standsThrough(standRec.q, standRec.r)) === day
    && D(standRec.o.cleanUpThrough) === D(E.addDays(E.s2d(day), standTurn))
    && D(standZero.o.cleanUpThrough) === day,
    [D(standRec.o.planned), D(standRec.o.actual), D(standRec.o.cleanUpThrough), D(standZero.o.cleanUpThrough)]);
  // next year's record of the same stand: a clear recorded there clears the stand
  const now = { ...stand.p, standId: 'one-stand', standEnd: end }, next = { ...now, ...flip(now, day), id: 'next-record', established: true };
  const both = put(plan, now), m = E.create({ ...both, plantings: [...both.plantings, next] }, Lib).removalOf(now);
  check('a clear on another season\'s record of the same stand is the stand\'s day out', D(m.planned) === end && D(m.actual) === day && D(m.out) === day, [D(m.planned), D(m.actual), D(m.out)]);
  // one season's record marked failed, and the record of the season after: of the same stand it is the stand itself, of another it follows
  const lost = { ...now, ...lostOn(day) };
  const after = standId => {
    const q = { ...now, id: 'later-record', standId, date: E.d2s(E.addDays(stand.r.field, 350)) };
    return idOf(E.create({ ...both, plantings: [...both.plantings.map(x => (x.id === lost.id ? lost : x)), q] }, Lib).removalOf(lost).follows);
  };
  check('the next season\'s record of the same stand does not follow it; another stand in its ground does', after('one-stand') !== 'later-record' && after('another-stand') === 'later-record', [after('one-stand'), after('another-stand')]);
  const standSolo = { ...plan, plantings: plan.plantings.filter(x => x.bedId !== stand.p.bedId) };
  const standBase = { ...stand.p, standId: 'solo-stand', standEnd: end, turnover: standTurn };
  const standBaseEng = E.create({ ...standSolo, plantings: [...standSolo.plantings, standBase] }, Lib);
  const standStart = standBaseEng.occupancyFrom(standBase, standBaseEng.calc(standBase));
  const standFailDay = E.d2s(E.addDays(E.s2d(end), standTurn + 1));
  const standFailP = { ...standBase, ...lostOn(standFailDay) };
  const standFailO = E.create({ ...standSolo, plantings: [...standSolo.plantings, standFailP] }, Lib).removalOf(standFailP);
  const standEarlyClear = E.d2s(E.addDays(standStart, -3));
  const standEarlyP = { ...standBase, ...flip(standBase, standEarlyClear) };
  const standEarlyO = E.create({ ...standSolo, plantings: [...standSolo.plantings, standEarlyP] }, Lib).removalOf(standEarlyP);
  check('a stand marked failed after its last held day keeps its planned end, and one cleared before its first held day clamps out to that day',
    D(standFailO.out) === end
    && D(standFailO.actual) === standFailDay
    && D(standFailO.cleanUpThrough) === D(E.addDays(E.s2d(end), standTurn))
    && D(standFailO.freeFrom) === standFailDay
    && D(standEarlyO.out) === D(standStart)
    && D(standEarlyO.actual) === standEarlyClear
    && D(standEarlyO.cleanUpThrough) === D(E.addDays(E.s2d(standEarlyClear), standTurn)),
    [[D(standFailO.out), D(standFailO.actual), D(standFailO.freeFrom)], [D(standEarlyO.out), D(standEarlyO.actual), D(standEarlyO.cleanUpThrough)]]);
}
const tower = all.find(x => x.r.tw);
check('a tower planting reads as a tower cycle', !tower || eng.removalOf(tower.p).kind === 'tower-cycle', tower && eng.removalOf(tower.p).kind);
check('the plan has a crop cleared in one day, a stand and a tower, so every kind was looked at', once && stand && tower);
// a bench and a group of containers hold many plantings at once, by count: a later one takes trays or containers, not this one's ground
for (const [kind, where, shared] of [['bench', 'on a bench', all.filter(x => x.r.rack)], ['containers', 'in a group of containers', all.filter(x => x.r.ct)]]) {
  const later = shared.find(x => all.some(y => y.p.id !== x.p.id && y.p.bedId === x.p.bedId && from(y) > E.addDays(x.r.last, 30)));
  check(`the plan has a crop ${where} with a later one in the same space`, later);
  const off = shared.map(x => ({ id: x.p.id, o: eng.removalOf(x.p) })).filter(({ o }) => o.kind !== kind || o.follows !== null || o.freeUntil !== null || o.crowded !== false);
  check(`${where}, nothing is said to follow, and it reads as ${kind}`, off.length === 0, off.slice(0, 3).map(({ id, o }) => [id, o.kind, o.follows && o.follows.id]));
}

// 6. nothing else moves: removalOf only reads. The farm is frozen, so that a write to any planting of it stops the call
const frozen = o => {
  if (o && typeof o === 'object' && !Object.isFrozen(o)) Object.values(Object.freeze(o)).forEach(frozen);
  return o;
};
const still = JSON.parse(JSON.stringify(plan));
const recorded = house && [flip(house.p, E.d2s(house.r.last)), lostOn(E.d2s(house.r.last)), { workflow: { outcome: 'failed', failureDate: E.d2s(house.r.last) } }].map((x, i) => ({ ...still.plantings.find(p => p.id === house.p.id), ...x, id: `record-${i}` }));
still.plantings.push(...(recorded || []));
const ice = E.create(frozen(still), Lib);
const figures = () => JSON.stringify(still.plantings.map(p => ({ p, r: ice.calc(p) })).filter(x => x.r).map(({ p, r }) => [r, D(ice.occupancyFrom(p, r)), D(ice.occupancyThrough(p, r))]));
const before = figures();
let stopped = null;
try { still.plantings.forEach(p => ice.removalOf(p)); } catch (err) { stopped = String(err); }
check('asking for every day out writes nothing to the plan and moves no figure', stopped === null && before === figures(), stopped);

finished = true;
