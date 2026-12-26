'use strict';
// A job put off and the ground after it (#1304): how long it can wait with nothing else moving, which crops move for it and by how much,
// and what that does to the pickings.  node put_off_test.cjs <app-dir> <plan.json>
const path = require('path');
const fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
const results = [];
const fail = [];
let finished = false;
process.on('uncaughtException', e => {
  results.push(`FAIL ${String((e && e.stack) || e).split('\n').slice(0, 3).join(' | ')}`);
  fail.push('(the test stopped before its end)');
  process.exit(1);
});
process.on('exit', () => {
  if (!finished) fail.push('(the test stopped before its end)');
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.filter(x => x.startsWith('ok')).length, of: results.length, failed: fail }));
});
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 700)}`);
  if (!ok) fail.push(name);
};

global.window = global;
const load = f => require(path.join(APP, 'js', f));
const E = load('engine.js');
const IO = load('planio.js');
const Lib = global.LRFLibrary || load('library.js');
load('guide.js');
const Rails = load('rails.js');
const W = load('week.js');
const raw = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const farm = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const year = +farm.settings.year;
const build = plan => E.create(plan, Lib, { sowing: false });
const plus = (day, n) => E.d2s(E.addDays(E.s2d(day), n));
const through = (eng, id) => {
  const p = eng.planting(id);
  return E.d2s(eng.occupancyThrough(p, eng.calc(p)));
};
const withEdits = (plan, edits) => ({ ...plan, plantings: plan.plantings.map(p => (edits.find(e => e.before.id === p.id) || { after: p }).after) });

// one bed with a sowing in the ground and the crops after it: `days` are the days each goes in. The bed, the first crop and the onions are the farm's own.
const whole = build(farm);
const bed = farm.beds.find(b => whole.isSoilBed(b) && whole.openGround(whole.gardenOf(b)));
const field = whole.gardenOf(bed);
const cropNamed = name => Lib.crops.find(c => name.test(c.name));
const radish = cropNamed(/^radish/i);
const onion = cropNamed(/onion/i);
const planting = (id, crop, date, more) => ({ id, cropId: crop.id, bedId: bed.id, date, ...more });
const bedOf = (...plantings) => ({ ...farm, plantings });
const item = (eng, id) => {
  const st = W.steps(eng, eng.planting(id)).find(x => x.kind === 'field');
  return { items: [{ id, kind: 'field' }], due: E.d2s(st.planned) };
};
/** The plan with the first job put off to a day and what is after it moved, as the page would save it. */
function putOff(plan, id, date) {
  const eng = build(plan), one = item(eng, id), put = W.delay(eng, eng.planting(id), 'field', date);
  const room = W.makeRoom(eng, [{ before: eng.planting(id), after: put.planting }], build);
  return { eng, one, room, after: room.no ? null : build(withEdits(plan, room.edits)) };
}

// ── a sowing with days to spare before the next crop ──
const base = build(bedOf(planting('first', radish, `${year}-04-15`)));
const free = plus(through(base, 'first'), 24);   // 23 days between the two
const two = bedOf(planting('first', radish, `${year}-04-15`), planting('next', onion, free));
const engTwo = build(two), wait = W.canWait(engTwo, item(engTwo, 'first').items, build);
check('with 23 days free before the next crop, the sowing can wait 23 days', wait.days === 23 && wait.stop.kind === 'crop' && wait.stop.id === 'next' && wait.stop.from === free, wait);
const last = putOff(two, 'first', plus(`${year}-04-15`, 23));
check('put off to the last of them, nothing else moves', !last.room.no && last.room.moves.length === 0 && !last.after.conflicts(last.after.planting('next')).length, last.room);
const over = putOff(two, 'first', plus(`${year}-04-15`, 24));
check('the day after it moves the next crop one day', !over.room.no && over.room.moves.length === 1 && over.room.moves[0].id === 'next' && over.room.moves[0].days === 1 && over.room.moves[0].to === plus(free, 1), over.room);
check('and the guard rails take the two together', Rails.refusal(engTwo, over.after, ['first', 'next']) === null);

// ── one crop after another ──
const third = plus(through(engTwo, 'next'), 3);   // two days free after the second
const three = bedOf(...two.plantings, planting('last', radish, third));
const down = putOff(three, 'first', plus(`${year}-04-15`, 28));
check('a third crop moves only by the days the second one still lacks', !down.room.no && down.room.moves.map(m => `${m.id} ${m.days}`).join() === 'next 5,last 3', down.room);
const apart = putOff(bedOf(...two.plantings, planting('last', radish, plus(through(engTwo, 'next'), 30))), 'first', plus(`${year}-04-15`, 28));
check('and stays where it is when it has the room', !apart.room.no && apart.room.moves.map(m => m.id).join() === 'next', apart.room);

// ── what cannot move ──
const stood = putOff(bedOf(two.plantings[0], { ...two.plantings[1], done: { field: free } }), 'first', plus(`${year}-04-15`, 24));
check('a crop recorded in the ground is not moved', !!stood.room.no && stood.room.no.kind === 'planted' && stood.room.no.id === 'next', stood.room);
const engBefore = build(two), forward = W.makeRoom(engBefore, [{ before: two.plantings[1], after: W.delay(engBefore, two.plantings[1], 'field', plus(free, -30)).planting }], build);
check('a crop brought forward onto one that was there first does not push it', !!forward.no && forward.no.kind === 'before' && forward.no.id === 'first', forward);
const resting = { ...two, plantings: [two.plantings[0]], beds: two.beds.map(b => (b.id === bed.id ? { ...b, restPeriods: [{ from: free, to: plus(free, 20) }] } : b)) };
check('a bed that rests is not planted over', putOff(resting, 'first', plus(`${year}-04-15`, 24)).room.no?.kind === 'rest' && W.canWait(build(resting), [{ id: 'first', kind: 'field' }], build).stop.kind === 'rest');

// ── a double booking that is in the plan already ──
const tight = bedOf(two.plantings[0], planting('next', onion, plus(through(base, 'first'), -4))), engTight = build(tight), shared5 = W.canWait(engTight, [{ id: 'first', kind: 'field' }], build);
check('a job whose bed is booked twice already cannot wait at all without making it longer', shared5.days === 0 && shared5.stop.id === 'next', shared5);
const longer = putOff(tight, 'first', plus(`${year}-04-15`, 1));
check('put off a day, the crop after it moves a day and the double booking lasts as long as before', !longer.room.no && longer.room.moves.map(m => `${m.id} ${m.days}`).join() === 'next 1' && Rails.refusal(engTight, longer.after, ['first', 'next']) === null, longer.room);

// ── crates, which crops share by count ──
const crates = farm.beds.find(b => whole.isCt(b)), cap = whole.capOf(crates);
const inCrates = (id, date, share, more) => ({ id, cropId: radish.id, bedId: crates.id, date, ft: Math.floor(cap * share), ...more });
const cratesOf = (...plantings) => ({ ...farm, plantings, beds: farm.beds.map(b => (b.id === crates.id ? { ...b, restPeriods: [] } : b)) });
const alone = build(cratesOf(inCrates('old', `${year}-04-15`, 0.4))), oldEnd = through(alone, 'old');
const shared = cratesOf(inCrates('old', `${year}-04-15`, 0.4), inCrates('beside', plus(`${year}-04-15`, 20), 0.4), inCrates('soon', plus(oldEnd, 4), 0.4));
const engShared = build(shared), waitShared = W.canWait(engShared, [{ id: 'old', kind: 'field' }], build);
check('in crates, what ends the wait is the crop that no longer fits and not the one growing beside it', waitShared.days === 3 && waitShared.stop.id === 'soon', waitShared);
const crowded = putOff(shared, 'old', plus(`${year}-04-15`, 10));
check('and that crop is the one to move, by the days it lacks', !crowded.room.no && crowded.room.moves.map(m => `${m.id} ${m.days}`).join() === 'soon 7', crowded.room);
check('which the guard rails take', !!crowded.after && Rails.refusal(engShared, crowded.after, ['old', 'soon']) === null);
// crates that are booked past their number already
const full = (more, n) => { const plan = cratesOf(inCrates('old', `${year}-04-15`, 0.4), ...more), out = putOff(plan, 'old', plus(`${year}-04-15`, n)); return { ...out, wait: W.canWait(out.eng, [{ id: 'old', kind: 'field' }], build), refused: out.after && Rails.refusal(out.eng, out.after, out.room.edits.map(e => e.before.id)) }; };
const grown = full([inCrates('next', plus(oldEnd, -7), 0.7)], 1);
check('crates booked twice already: the crop after moves by the day it grew, not until all of it is cleared', !grown.room.no && grown.room.moves.map(m => `${m.id} ${m.days}`).join() === 'next 1' && grown.refused === null && grown.wait.days === 0, grown.room);
const brief = { cropId: radish.id, harvestEnd: plus(`${year}-04-15`, 24) }, elsewhere = full([inCrates('beside', plus(`${year}-04-15`, 9), 0.7, brief), inCrates('soon', plus(oldEnd, 4), 0.4)], 5);
check('and a double booking earlier in the season does not make its crop the one to move', !elsewhere.room.no && elsewhere.room.moves.map(m => `${m.id} ${m.days}`).join() === 'soon 2' && elsewhere.refused === null && elsewhere.wait.days === 3 && elsewhere.wait.stop.id === 'soon', [elsewhere.room, elsewhere.wait]);
const turn = E.dayDiff(E.s2d(through(build(cratesOf(inCrates('beside', `${year}-04-15`, 0.4, { harvestEnd: plus(oldEnd, 3) }))), 'beside')), E.s2d(plus(oldEnd, 3)));
const sooner = full([inCrates('beside', plus(`${year}-04-15`, 20), 0.4, { harvestEnd: plus(oldEnd, 6 - turn) }), inCrates('soon', plus(oldEnd, 4), 0.4)], 10);
check('a crop moves only until any other crop leaves room for it', !sooner.room.no && sooner.room.moves.map(m => `${m.id} ${m.days}`).join() === 'soon 3' && sooner.refused === null, sooner.room);
const stand = Lib.crops.find(c => whole.isPerennial(c)), withStand = cratesOf({ ...inCrates('years', `${year}-04-15`, 0.4), cropId: stand.id }, inCrates('old', `${year}-04-15`, 0.4), inCrates('soon', plus(oldEnd, 4), 0.4)), engYears = build(withStand);
const years = W.makeRoom(engYears, ['years', 'old'].map(id => ({ before: engYears.planting(id), after: W.delay(engYears, engYears.planting(id), 'field', plus(`${year}-04-15`, 10)).planting })), build);
check('a stand that is left for years, put off with a crop, does not hold what comes after them', !years.no && years.moves.map(m => `${m.id} ${m.days}`).join() === 'soon 7', years);
const pair = cratesOf(inCrates('one', `${year}-04-15`, 0.3), inCrates('two', `${year}-04-15`, 0.3), inCrates('soon', plus(oldEnd, 4), 0.5));
const together = W.canWait(build(pair), [{ id: 'one', kind: 'field' }, { id: 'two', kind: 'field' }], build);
check('two plantings put off together wait only as long as there is room for both', together.days === 3 && together.stop.id === 'soon', together);

const sheltered = farm.plantings.map(p => ({ p, st: W.steps(whole, p).find(s => s.kind === 'move' && !s.done && !s.passed) })).find(x => x.st);
// ── several late jobs of one planting put off to one day ──
const raised = farm.plantings.map(p => ({ p, at: Object.fromEntries(W.steps(whole, p).filter(s => !s.done && !s.passed).map(s => [s.kind, E.d2s(s.planned)])) })).find(x => ['sow', 'potup', 'harden', 'field'].every(k => x.at[k]) && x.at.harden < x.at.field);
const allTo = (kinds, date) => { const put = W.delayAll(whole, raised.p, kinds, date), eng = build(withEdits(farm, [{ before: raised.p, after: put.planting }])); return { ...put, at: Object.fromEntries(W.steps(eng, eng.planting(raised.p.id)).map(s => [s.kind, E.d2s(s.planned)])) }; };
const day1 = plus(raised.at.field, 8), later = allTo(['field', 'harden'], day1), gap = E.dayDiff(E.s2d(raised.at.field), E.s2d(raised.at.harden));
check('hardening and planting out, both late: hardening goes to the day and planting out follows it by the days between them', later.at.harden === day1 && later.at.field === plus(day1, gap) && later.done.length === 2, { was: raised.at, later });
const early = allTo(['potup', 'sow'], day1), pots = allTo(['harden', 'potup'], day1);
check('a sowing and the potting up after it: the sowing goes to the day and stays before its potting up', early.at.sow === day1 && early.at.potup > day1, { was: raised.at, early });
check('potting up and hardening, both late: both stand on the day', pots.at.harden === day1 && pots.at.potup === day1, { was: raised.at, pots });
const waits = kinds => W.canWait(whole, kinds.map(kind => ({ id: raised.p.id, kind })), build);
check('potting up and hardening asked together can wait as long as hardening alone: potting up goes along', waits(['potup', 'harden'])?.days === waits(['harden'])?.days && waits(['harden']).days > waits(['potup']).days, [waits(['potup', 'harden']), waits(['harden']), waits(['potup'])]);

const boxDue = sheltered.p.date, afterIt = plus(boxDue, 40), box = { ...sheltered.p, out: undefined, shelter: { ...sheltered.p.shelter, until: plus(boxDue, 35).slice(5) } }, withBox = p => build(withEdits(farm, [{ before: box, after: p }]));
const moveOf = eng => W.steps(eng, eng.planting(box.id)).some(x => x.kind === 'move'), engBox = withBox(box), boxLate = W.delayAll(engBox, box, ['field', 'move'], afterIt);
check('crates planted after the day they were to be moved out go in on the day chosen, with no moving out left', moveOf(engBox) && boxLate.planting.date === afterIt && !moveOf(withBox(boxLate.planting)), boxLate);
const onDay = W.delayAll(whole, raised.p, ['harden', 'field'], raised.at.harden);
check('a job that stands on the day already keeps the one after it where it is', onDay.done.length === 0 && onDay.planting === raised.p, onDay);

// ── a job that moves nothing ──
check('asked about no jobs at all, there is no answer', W.canWait(whole, [], build) === null);
const moveOut = W.canWait(whole, [{ id: sheltered.p.id, kind: 'move' }], build), leaves = through(whole, sheltered.p.id);
check('moving crates out can wait until the crop is over and no longer', moveOut.days === E.dayDiff(E.s2d(leaves), sheltered.st.planned) && moveOut.stop.kind === 'order', { moveOut, leaves });

// ── what it does to the pickings ──
const said = W.effects(over.eng, over.after, ['first', 'next']);
check('each first picking is said as it was and as it will be', said.length === 2 && said.every(x => x.first.was && x.first.now > x.first.was) && said[1].into.was === free && said[1].into.now === plus(free, 1), said);
const frost = E.d2s(E.addDays(base.frostDates(year).first, Number(field.frostOffset) || 0)), dtm = E.dayDiff(base.calc(base.planting('first')).first, E.s2d(`${year}-04-15`));
const autumn = bedOf(planting('first', radish, plus(frost, -dtm - 2))), engAutumn = build(autumn);
const cold = n => {
  const put = W.delay(engAutumn, autumn.plantings[0], 'field', plus(autumn.plantings[0].date, n));
  return W.effects(engAutumn, build(withEdits(autumn, [{ before: autumn.plantings[0], after: put.planting }])), ['first'])[0];
};
check('a first picking put past the first fall frost says so, and one before it does not', cold(1).frost === null && cold(12).frost === frost, [cold(1), cold(12), frost]);

// put off so far that it is picked after New Year: the frost that came before is still the one that counts
const hardy = { ...radish, id: 'hardy', name: 'Winter roots', frostTender: false, dtm: 70, harvestWeeks: 6 }, HardyLib = { ...Lib, crops: [...Lib.crops, hardy] }, buildHardy = plan => E.create(plan, HardyLib, { sowing: false });
const late = bedOf({ ...planting('first', hardy, plus(frost, -82)) }), engLate = buildHardy(late), far = { ...late.plantings[0], date: plus(frost, 12) }, engFar = buildHardy(bedOf(far)), winter = W.effects(engLate, engFar, ['first'])[0];
check('picked after New Year, it is still said to come after the frost', !!winter.first.now && +winter.first.now.slice(0, 4) === year + 1 && winter.frost === frost, winter);

// ── the farm as it is planned: whatever is put off, the ground is never booked by two that were apart ──
const engFarm = whole, jobs = farm.plantings.map(p => ({ p, st: W.steps(engFarm, p).find(s => (s.kind === 'sow' || s.kind === 'field') && !s.done) })).filter(x => x.st);
const bad = [], tooMany = [], tooFew = [];
let moved = 0;
for (const { p, st } of jobs.filter((_, i) => i % 5 === 0)) {
  const can = W.canWait(engFarm, [{ id: p.id, kind: st.kind }], build);
  const refused = n => { const put = n && W.delay(engFarm, p, st.kind, plus(E.d2s(st.planned), n)); return put ? Rails.refusal(engFarm, build(withEdits(farm, [{ before: p, after: put.planting }])), [p.id]) : null; };
  if (refused(can.days)) tooMany.push(p.id);
  if (can.stop.kind !== 'crop') continue;
  if (!refused(can.days + 1)) tooFew.push(p.id);
  const put = W.delay(engFarm, p, st.kind, plus(E.d2s(st.planned), can.days + 1)), room = W.makeRoom(engFarm, [{ before: p, after: put.planting }], build);
  if (room.no) continue;
  moved++;
  if (!room.moves.length || Rails.refusal(engFarm, build(withEdits(farm, room.edits)), room.edits.map(e => e.before.id))) bad.push(p.id);
}
check('on the whole farm, the guard rails take the last day a job can wait to and turn down the day after it', !tooMany.length && !tooFew.length, { tooMany, tooFew });
check('on the whole farm, a day too late always moves a crop, and the guard rails take every one', moved > 20 && !bad.length, { moved, bad: bad.slice(0, 5) });
finished = true;
