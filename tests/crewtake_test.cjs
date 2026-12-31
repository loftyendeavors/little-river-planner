'use strict';
/* What the crew recorded on their own phones, taken into the plan (js/crewtake.js, #482), with no browser: a job, a pick, an added job, "Can't do it"
 * and taking back, each as the owner's own press would have done it, with who and when; nothing taken twice and nothing passed over; and two of the
 * owner's devices that took the same records in.
 * usage: node crewtake_test.cjs <app-dir> <plan.json> <inventory.json> */
const path = require('path'), fs = require('fs');
const [APP, PLAN, STOCK] = process.argv.slice(2);
global.window = global;
const req = f => require(path.join(APP, 'js', f));
const L = req('library.js'), Lib = global.LRFLibrary || L, E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), W = req('week.js');
const M = req('merge.js'), R = req('recording.js'), T = req('crewtake.js'), K = req('walklog.js'), SH = require('./plan_shape.cjs');
const results = [], fail = [];
let finished = false;
process.on('exit', () => {
  if (!finished) fail.push('(the test stopped before its end)');
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
});
function check(name, run) {
  let got;
  try { got = run(); } catch (e) { got = [false, String(e && e.stack || e).slice(0, 400)]; }
  const ok = got === true || (Array.isArray(got) && got[0] === true);
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(Array.isArray(got) ? got.slice(1) : got).slice(0, 700)}`);
  if (!ok) fail.push(name);
}

const raw = JSON.parse(fs.readFileSync(PLAN, 'utf8')), stock = JSON.parse(fs.readFileSync(STOCK, 'utf8'));
const FARM = { ...(raw.format ? IO.unpack(raw) : IO.split(raw).core), seedInventory: stock.seedInventory || stock };
const make = plan => E.create(plan, Lib), eng = make(FARM), YEAR = +FARM.settings.year;
const say = { crop: p => eng.crop(p.cropId).name, bed: b => (b ? String(b.bed) : ''), day: d => E.d2s(d) };
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

/** A sowing that draws a counted lot, with nothing recorded, and the day it is due. */
const sowings = FARM.plantings.filter(p => !p.done && !p.liveTray).map(p => ({ p, s: SL.sowing(eng, p) })).filter(({ s }) => s && s.kind === 'sow' && s.stockUnit === 'seeds' && FARM.seedInventory.lots.some(l => l.key === s.key && l.unit === s.stockUnit && l.quantity > s.estimate * 3));
const { p: LEAF, s: SOWN } = sowings[0], due = E.d2s(SOWN.planned), TODAY = E.d2s(E.addDays(SOWN.planned, 20));
const at = (day, n = 0) => `${day}T13:${String(n).padStart(2, '0')}:00.000Z`;
let numbered = 0;
const rec = (kind, more = {}) => {
  numbered += 1;
  return { seq: numbered, id: `rec-${kind}-00000000-${numbered}`, kind, day: due, at: at(more.day || due, numbered % 60), by: 'aaaaaaaa', name: 'Maya', data: {}, ...more };
};
const take = (plan, records, o = {}) => T.take(plan, records, { engine: make(plan), make, today: TODAY, year: YEAR, stock: plan.seedInventory || null, say, ...o });
const planting = (plan, id) => plan.plantings.find(p => p.id === id), crewOf = plan => plan.lrfNext.crew;
const job = (p, kind, more) => rec('done', { job: `sow|${p.id}`, data: { name: 'Sow it', items: [{ id: p.id, kind }] }, ...more });
const order = { order: SL.DONE_ORDER };
const drawn = plan => E.create(plan, Lib) && plan.seedInventory.lots.reduce((n, l) => n + (Number(l.quantity) || 0), 0);
/** The owner's own press for the same job, day and moment. */
function pressed(plan, p, kind, day, now) {
  let n = 0;
  const e = make(plan), step = R.jobs(e, plan.seedInventory, [{ id: p.id, kind }], R.jobWork(e, { date: day, follow: true }), { ctx: { now, uid: () => `own-${++n}`, year: YEAR, name: '', today: TODAY }, label: say.crop, stays: null });
  return { planting: step.ops[0].after, inventory: step.inventory };
}

// ── a job ──
check('a sowing a helper recorded does what the owner’s own press does: its day, the seed it draws, how far it moves', () => {
  const late = E.d2s(E.addDays(SOWN.planned, 4)), r = job(LEAF, 'sow', { day: late }), got = take(FARM, [r]).plan, mine = planting(got, LEAF.id), own = pressed(FARM, LEAF, 'sow', late, r.at);
  const bare = p => JSON.stringify(p).replace(/"(who|rec|batchId)":"[^"]*",?/g, '').replace(/,}/g, '}');
  return [bare(mine) === bare(own.planting) && mine.done.sow === late && drawn(got) === drawn({ ...FARM, seedInventory: own.inventory }) && drawn(got) < drawn(FARM), bare(mine), bare(own.planting)];
});
check('it says who and when, on the line the job made and on no other', () => {
  const r = job(LEAF, 'sow'), first = take(FARM, [r]).plan, p = planting(first, LEAF.id), lines = p.workflow.history;
  const own = pressed(first, p, W.steps(make(first), p).find(st => !st.done).kind, TODAY, at(TODAY)).planting;
  return [same(T.who(p, 'sow'), { who: 'Maya', at: r.at }) && lines.at(-1).rec === r.id && own.workflow.history.filter(x => x.who).length === 1, lines, own.workflow.history];
});
check('a helper’s job after the owner’s own names the helper for theirs alone', () => {
  const own = pressed(FARM, LEAF, 'sow', due, at(due)), plan = { ...FARM, plantings: FARM.plantings.map(p => (p.id === LEAF.id ? own.planting : p)), seedInventory: own.inventory }, next = W.steps(make(plan), own.planting).find(st => !st.done).kind;
  const p = planting(take(plan, [job(LEAF, next, { day: TODAY })]).plan, LEAF.id);
  return [T.who(p, 'sow') === null && T.who(p, next).who === 'Maya', p.workflow.history];
});
check('a job already recorded stands as it was: the first to record it has it', () => {
  const own = pressed(FARM, LEAF, 'sow', due, at(due)), plan = { ...FARM, plantings: FARM.plantings.map(p => (p.id === LEAF.id ? own.planting : p)), seedInventory: own.inventory }, got = take(plan, [job(LEAF, 'sow', { day: TODAY })]).plan;
  return [same(planting(got, LEAF.id), own.planting) && drawn(got) === drawn(plan) && !Object.keys(crewOf(got).open).length, crewOf(got)];
});
check('a day still to come here is recorded as today', () => {
  const next = E.d2s(E.addDays(E.s2d(TODAY), 1)), got = take(FARM, [job(LEAF, 'sow', { day: next, at: at(TODAY) })]).plan;
  return [planting(got, LEAF.id).done.sow === TODAY, planting(got, LEAF.id).done];
});
check('two sowings of one variety draw its seed down in turn', () => {
  const twin = sowings.find(x => x.p.id !== LEAF.id && x.s.key === SOWN.key && Math.abs(x.s.planned - SOWN.planned) < 60 * 864e5);
  if (!twin) return [false, 'no second sowing of one variety on the farm'];
  const one = take(FARM, [job(LEAF, 'sow')]).plan, two = take(FARM, [job(LEAF, 'sow'), job(twin.p, 'sow', { day: TODAY })]).plan;
  return [drawn(two) < drawn(one) && drawn(one) < drawn(FARM), drawn(FARM), drawn(one), drawn(two)];
});
check('the plan before the year’s first job is handed back, once', () => {
  const none = { ...FARM, plantings: FARM.plantings.map(({ done, workflow, ...p }) => p) }, first = take(none, [rec('job', { data: { text: 'Mend the door', gardenId: FARM.gardens[0].id } }), job(LEAF, 'sow')]);
  return [first.before && !first.before.plantings.some(p => p.done) && take(first.plan, [job(sowings[1].p, 'sow')]).before === null, !!first.before];
});

// ── nothing twice, nothing passed over ──
check('records already taken in are passed over, by their number and, sent again under a new one, by their id', () => {
  const records = [job(LEAF, 'sow'), rec('pick', { data: { picks: [] } }), rec('job', { data: { text: 'Mend the door' } })], once = take(FARM, records).plan, again = take(once, records);
  const later = take(once, records.map((r, i) => ({ ...r, seq: r.seq + 100 + i }))).plan;
  return [again.plan === once && drawn(later) === drawn(once) && planting(later, LEAF.id).workflow.history.length === planting(once, LEAF.id).workflow.history.length
    && Object.keys(later.lrfNext.waterFeed.tasks).length === Object.keys(once.lrfNext.waterFeed.tasks).length && same(crewOf(later).open, crewOf(once).open), crewOf(once), crewOf(later)];
});
check('a sowing waits while the seed on hand has not been read, and so does all after it', () => {
  const { seedInventory, ...unread } = FARM, records = [rec('job', { data: { text: 'Mend the door' } }), job(LEAF, 'sow'), rec('job', { data: { text: 'Sweep the barn' } })], got = take(unread, records);
  const then = take({ ...got.plan, seedInventory }, records);
  return [got.stopped === 'seed' && T.upTo(got.plan) === records[0].seq && Object.keys(got.plan.lrfNext.waterFeed.tasks).length === 1 && !then.stopped && T.upTo(then.plan) === records[2].seq && planting(then.plan, LEAF.id).done.sow === due, got.stopped, crewOf(got.plan)];
});
check('a kind this planner does not know waits for one that does', () => {
  const records = [rec('later', { data: {} }), rec('job', { data: { text: 'Mend the door' } })], got = take(FARM, records);
  return [got.stopped === 'newer' && got.plan === FARM, got.stopped];
});
check('a list that begins again is read from its start', () => {
  const plan = { ...FARM, lrfNext: { ...(FARM.lrfNext || {}), crew: { upTo: 900, open: {} } } }, r = { ...job(LEAF, 'sow'), seq: 1 }, got = take(plan, [r], { seq: 1 }).plan;
  return [planting(got, LEAF.id).done.sow === due && crewOf(got).upTo === 1, crewOf(got)];
});

// ── what can't be recorded ──
check('one that can’t be read, or whose planting is gone, waits for the owner and holds nothing back', () => {
  const gone = rec('done', { job: 'sow|x', data: { name: 'Sow Meadow Tide', items: [{ id: 'nothing-here', kind: 'sow' }] } }), odd = rec('done', { job: 'sow|y', data: { items: 'oops' } }), bare = rec('pick', { data: null }), good = job(LEAF, 'sow');
  const got = take(FARM, [gone, odd, bare, good]).plan, open = T.open(got, make(got));
  return [open.length === 3 && open[0].name === 'Sow Meadow Tide' && open[0].who === 'Maya' && open.every(x => x.why) && planting(got, LEAF.id).done.sow === due && T.upTo(got) === good.seq, open];
});
check('a job whose day contradicts work on record waits with the reason, and is gone once the job is recorded', () => {
  const kinds = W.steps(eng, LEAF).map(st => st.kind), later = kinds[kinds.indexOf('sow') + 1], sown = take(FARM, [job(LEAF, 'sow', { day: TODAY })]).plan;
  const got = take(sown, [job(LEAF, later, { day: due })]).plan, open = T.open(got, make(got));
  const fixed = take(got, [job(LEAF, later, { day: TODAY })]).plan;
  return [open.length === 1 && /before the/.test(open[0].why) && !T.open(fixed, make(fixed)).length && !Object.keys(crewOf(fixed).open).length, open, crewOf(fixed)];
});

check('of two plantings in one job, only the one that could not be recorded waits, with its own reason', () => {
  const sown = take(FARM, [job(LEAF, 'sow')]).plan, got = take(sown, [rec('done', { job: 'sow|two', data: { name: 'Sow two', items: [{ id: LEAF.id, kind: 'sow' }, { id: 'nothing-here', kind: 'sow' }] } })]).plan, open = T.open(got, make(got));
  return [open.length === 1 && same(open[0].items, [{ id: 'nothing-here', kind: 'sow' }]) && open[0].why === 'It is no longer in the plan.', open];
});

// ── a pick ──
const picked = FARM.plantings.map(p => ({ p, x: R.products(eng, p)[0], r: eng.calc(p) })).find(({ p, x, r }) => x && r && E.validDate(r.first) && E.d2s(r.start) < TODAY && !eng.failedOn(p));
const pick = (more, x = {}) => rec('pick', { day: TODAY, data: { name: 'Pick', picks: [{ plantingId: picked.p.id, thing: picked.x.thing, unit: picked.x.unit, marketable: 6, culls: 1, ...x }] }, ...more });
check('a pick is on the harvest record with the name of whoever picked, and the time', () => {
  const r = pick(), got = take(FARM, [r]).plan.lrfNext.harvestEntries, own = R.pick(eng, { id: got[0].id, plantingId: picked.p.id, date: TODAY, thing: picked.x.thing, unit: picked.x.unit, marketable: 6, culls: 1 }, { today: TODAY, say }).record;
  return [got.length === 1 && same(got[0], { ...own, who: 'Maya', rec: r.id, seq: r.seq, at: r.at }), got, own];
});
check('a pick sent again under a new number is counted once', () => {
  const r = pick(), once = take(FARM, [r]).plan, again = take(once, [{ ...r, seq: r.seq + 100 }]).plan;
  return [again.lrfNext.harvestEntries.length === 1 && crewOf(again).upTo === r.seq + 100, again.lrfNext.harvestEntries];
});
check('of a picking from two beds, the one that can’t stand is kept with its amount, and the other is recorded', () => {
  const r = pick({ data: { name: 'Pick', picks: [{ plantingId: picked.p.id, thing: picked.x.thing, unit: picked.x.unit, marketable: 6, culls: 0 }, { plantingId: 'nothing-here', unit: 'lb', marketable: 4, culls: 0 }] } }), got = take(FARM, [r]).plan, open = T.open(got, make(got));
  return [got.lrfNext.harvestEntries.length === 1 && open.length === 1 && open[0].picks[0].marketable === 4, open];
});

// ── an added job, and one of the houses' To dos ──
check('an added job stands on the list with who added it, and is done and taken back by name', () => {
  const bed = FARM.beds.find(b => b.gardenId), add = rec('job', { data: { text: '  Mend   the door ', bedId: bed.id } }), id = `crew-${add.id}`, tick = rec('done', { job: `task:${id}`, name: 'Sam', data: { task: id } });
  const plan = take(FARM, [add, tick]).plan, row = plan.lrfNext.waterFeed.tasks[id], back = take(plan, [rec('undo', { of: tick.id, name: 'Sam' })]).plan.lrfNext.waterFeed.tasks[id];
  const seen = K.tasks(plan.lrfNext.waterFeed).find(t => t.id === id);
  return [seen.text === 'Mend the door' && seen.gardenId === bed.gardenId && seen.done === due && row.who === 'Maya' && row.tick.who === 'Sam' && back.tick.on === null && back.who === 'Maya', row, back];
});

// ── "Can't do it" ──
const cant = more => rec('cant', { job: `sow|${LEAF.id}`, data: { name: 'Sow it', items: [{ id: LEAF.id, kind: 'sow' }], why: 'Something ran out', more: 'No trays left' }, ...more });
check('“Can’t do it” changes no planting, and waits until the job is done, skipped or on another day', () => {
  const plan = take(FARM, [cant()]).plan, wait = p => T.open(p, make(p)).length, put = p => ({ ...plan, plantings: plan.plantings.map(q => (q.id === LEAF.id ? p : q)) }), p = planting(plan, LEAF.id);
  const put_off = W.delay(eng, LEAF, 'sow', E.d2s(E.addDays(SOWN.planned, 3))).planting, open = T.open(plan, make(plan))[0];
  return [same(plan.plantings, FARM.plantings) && same(plan.seedInventory, FARM.seedInventory) && wait(plan) === 1 && open.who === 'Maya' && open.more === 'No trays left' && wait(put(pressed(plan, p, 'sow', TODAY, at(TODAY)).planting)) === 0
    && wait(put(put_off)) === 0 && wait(put({ ...p, tasks: { ...p.tasks, skip: { sow: TODAY } } })) === 0 && wait({ ...plan, plantings: plan.plantings.filter(q => q.id !== LEAF.id) }) === 0, open, wait(plan), wait(put(put_off))];
});
check('an answered one stays answered', () => {
  const r = rec('done', { job: 'sow|x', data: { name: 'Sow Meadow Tide', items: [{ id: 'nothing-here', kind: 'sow' }] } }), plan = take(FARM, [r]).plan, after = { ...plan, lrfNext: { ...plan.lrfNext, crew: T.answered(plan, r.id) } };
  return [T.open(plan, eng).length === 1 && !T.open(after, eng).length && !T.open(take(after, [r]).plan, eng).length, crewOf(after)];
});

// ── taking back ──
check('a helper takes back their own sowing: its day goes, the seed is back, and the planting stands where it stood', () => {
  const late = E.d2s(E.addDays(SOWN.planned, 4)), r = job(LEAF, 'sow', { day: late }), plan = take(FARM, [r]).plan, back = take(plan, [rec('undo', { of: r.id, day: late })]).plan, p = planting(back, LEAF.id);
  return [!p.done && p.date === LEAF.date && drawn(back) === drawn(FARM) && T.who(p, 'sow') === null && p.workflow.history.at(-1).who === 'Maya', p, drawn(back), drawn(FARM)];
});
check('a pick, an added job and a “Can’t do it” are taken back too', () => {
  const list = [pick(), rec('job', { data: { text: 'Mend the door' } }), cant()], back = take(take(FARM, list).plan, list.map(r => rec('undo', { of: r.id }))).plan;
  return [!back.lrfNext.harvestEntries.length && !Object.keys(back.lrfNext.waterFeed.tasks).length && !Object.keys(crewOf(back).open).length, back.lrfNext];
});
check('a bed pulled out by a helper says who, and is standing again when they take it back', () => {
  const p = FARM.plantings.find(x => !x.done && !eng.failedOn(x) && W.step(eng, x, 'out') && E.d2s(eng.occupancyFrom(x, eng.calc(x))) < TODAY), out = rec('done', { job: `out|${p.id}`, day: TODAY, data: { name: 'Pull out', items: [{ id: p.id, kind: 'out' }] } });
  const plan = take(FARM, [out]).plan, back = take(plan, [rec('undo', { of: out.id, day: TODAY })]).plan, isOut = x => W.step(make(x), planting(x, p.id), 'out').done, who = T.who(planting(plan, p.id), 'out');
  return [isOut(plan) === TODAY && !!who && who.who === 'Maya' && !isOut(back) && !W.lastRecord(planting(back, p.id), 'out'), isOut(plan), who, planting(back, p.id).done, crewOf(back)];
});
check('taking back does not touch a job the owner has since recorded again', () => {
  const r = job(LEAF, 'sow'), plan = take(FARM, [r]).plan, e = make(plan);
  let n = 0;
  const cleared = W.takeBack(e, plan.seedInventory, planting(plan, LEAF.id), 'sow', { now: at(TODAY), uid: () => `o-${++n}`, today: TODAY, year: YEAR }), mid = { ...plan, plantings: plan.plantings.map(p => (p.id === LEAF.id ? cleared.planting : p)), seedInventory: cleared.inventory };
  const own = pressed(mid, cleared.planting, 'sow', TODAY, at(TODAY, 5)), mine = { ...mid, plantings: mid.plantings.map(p => (p.id === LEAF.id ? own.planting : p)), seedInventory: own.inventory }, got = take(mine, [rec('undo', { of: r.id })]).plan;
  return [same(planting(got, LEAF.id), own.planting) && drawn(got) === drawn(mine), planting(got, LEAF.id).done];
});
check('a pick the grower has since put right stays when its helper takes it back', () => {
  const r = pick(), plan = take(FARM, [r]).plan, [x] = plan.lrfNext.harvestEntries, right = { ...x, marketable: 9, updatedAt: at(TODAY, 9) };
  const got = take({ ...plan, lrfNext: { ...plan.lrfNext, harvestEntries: [right] } }, [rec('undo', { of: r.id })]).plan.lrfNext.harvestEntries;
  return [same(got, [right]), got];
});
check('a helper takes back a pick that two devices had recorded alike: theirs alone goes, whether it counted or was kept beside the other, and it is not taken in again', () => {
  const r = pick(), got = take(FARM, [r]).plan, [x] = got.lrfNext.harvestEntries, own = { ...x, id: 'own' }, undo = rec('undo', { of: r.id });
  for (const k of ['rec', 'who', 'at', 'seq']) delete own[k];
  const beside = { ...got, lrfNext: { ...got.lrfNext, harvestEntries: [own], pickedTwice: { [x.id]: { kept: 'own', pick: x } } } }, counted = { ...got, lrfNext: { ...got.lrfNext, pickedTwice: { own: { kept: x.id, pick: own } } } };
  const again = take({ ...beside, lrfNext: { ...beside.lrfNext, crew: undefined } }, [r]).plan.lrfNext.harvestEntries, a = take(beside, [undo]).plan.lrfNext, b = take(counted, [undo]).plan.lrfNext;
  return [same(again, [own]) && same(a.harvestEntries, [own]) && same(a.pickedTwice, {}) && same(b.harvestEntries, [own]) && !R.askedTwice(b).length, [again, a.harvestEntries, a.pickedTwice, b.harvestEntries]];
});
// ── the same picking by somebody else ──
const ASKS = { asks: true };
/** The farm with the grower's own record of what `pick()` says, and what else is said of it. */
const mineIs = (...more) => ({ ...FARM, lrfNext: { ...(FARM.lrfNext || {}), harvestEntries: more.map((x, i) => {
  const { rec: _r, who: _w, at: _a, seq: _s, ...own } = take(FARM, [pick()]).plan.lrfNext.harvestEntries[0];
  return { ...own, id: `own-${i + 1}`, ...x };
}) } });
const behind = plan => Object.entries(plan.lrfNext.pickedTwice || {}).map(([id, x]) => [id, x.kept]), listed = plan => plan.lrfNext.harvestEntries.map(x => x.id), idOf = (r, n = 1) => `pick-${r.id}-${n}`;
check('a helper and the grower record the same picking: one counts, the grower is asked once, and their answer or the helper taking it back settles it', () => {
  const r = pick(), got = take(mineIs({}), [r], ASKS).plan, asked = R.askedTwice(got.lrfNext), say2 = way => ({ ...got, lrfNext: R.answerTwice(got.lrfNext, idOf(r), way, at(TODAY)) });
  const back = take(got, [rec('undo', { of: r.id })], ASKS).plan, own = R.settleTwice({ ...got.lrfNext, harvestEntries: [] }, { from: got.lrfNext.harvestEntries, to: [], undo: false });
  return [same(listed(got), ['own-1']) && asked.length === 1 && asked[0].pick.who === 'Maya' && same(listed(say2('one')), ['own-1']) && same(listed(say2('both')), ['own-1', idOf(r)])
    && same(listed(back), ['own-1']) && !behind(back).length && same(own.harvestEntries.map(x => x.id), [idOf(r)]), [listed(got), behind(got), listed(say2('both')), listed(back), behind(back), own]];
});
check('a helper whose phone showed the picking when they recorded theirs picked a second time: both count, and nothing is asked', () => {
  const r = pick(), knew = { ...r, data: { ...r.data, picks: r.data.picks.map(x => ({ ...x, seen: ['own-1'] })) } };
  const got = take(mineIs({}), [knew], ASKS).plan, other = take(mineIs({}, {}), [knew], ASKS).plan;
  return [same(listed(got), ['own-1', idOf(r)]) && !behind(got).length && same(behind(other), [[idOf(r), 'own-2']]), [listed(got), behind(got), behind(other)]];
});
check('two pickings alike by one helper are two; beside the grower’s one, one of them is asked about; two helpers alike are asked about', () => {
  const a = pick(), b = pick(), alone = take(FARM, [a, b], ASKS).plan, beside = take(mineIs({}), [a, b], ASKS).plan, sam = take(FARM, [a, { ...b, name: 'Sam', by: 'bbbbbbbb' }], ASKS).plan;
  return [listed(alone).length === 2 && !behind(alone).length && same(listed(beside), ['own-1', idOf(b)]) && same(behind(beside), [[idOf(a), 'own-1']]) && same(listed(sam), [idOf(a)]) && same(behind(sam), [[idOf(b), idOf(a)]]), [listed(alone), listed(beside), behind(beside), behind(sam)]];
});
check('a helper takes a pick back and records it again from other rows: the first leaves nothing on the grower’s record, and it is one picking still', () => {
  const p = FARM.plantings.find(x => R.rows(eng, x) && R.rows(eng, x).rows > 1 && R.products(eng, x).length === 1 && !W.pickDays(eng, x).from && !W.pickDays(eng, x).to) || FARM.plantings.find(x => R.rows(eng, x) && R.rows(eng, x).rows > 1 && R.products(eng, x).length && !R.pickRefusal(eng, x, TODAY, say));
  const x = R.products(eng, p)[0], of = row => pick({}, { plantingId: p.id, thing: x.thing, unit: x.unit, marketable: 6, culls: 0, part: [{ row, from: 0, to: 2 }] });
  const h1 = of(1), un = rec('undo', { of: h1.id }), h2 = of(2), { rec: _r, who: _w, at: _a, seq: _s, part: _p, ...own } = take(FARM, [h1]).plan.lrfNext.harvestEntries[0];
  const farm = { ...FARM, lrfNext: { ...(FARM.lrfNext || {}), harvestEntries: [{ ...own, id: 'own-1' }] } }, first = take(farm, [h1], ASKS).plan, less = take(first, [un], ASKS).plan, got = take(less, [h2], ASKS).plan, heard = [M.merge(first, first, less, order), M.merge(first, less, first, order), M.merge(farm, first, less, order), M.merge(farm, less, first, order)];
  return [!!first.lrfNext.harvestEntries[0].part && !less.lrfNext.harvestEntries[0].part && same(listed(got), ['own-1']) && same(behind(got), [[idOf(h2), 'own-1']]) && heard.every(j => !j.why && same(listed(j.plan), ['own-1']) && !behind(j.plan).length && !j.plan.lrfNext.harvestEntries[0].part),
    [first, less, got, ...heard.map(j => j.plan || j)].map(z => z.lrfNext ? [z.lrfNext.harvestEntries, behind(z)] : z.why)];
});
check('another amount, or a day of its own, is a picking of its own; and on the helper’s own phone every record counts', () => {
  const r = pick(), more = take(mineIs({ marketable: 1.5 }), [r], ASKS).plan, phone = take(mineIs({}), [r]).plan, day = take(mineIs({ date: due }), [r], ASKS).plan;
  return [[more, phone, day].every(x => listed(x).length === 2 && !behind(x).length), [listed(more), listed(phone), listed(day)]];
});
check('one of the grower’s devices has the helper’s record alone and the other keeps it beside the grower’s own: joined either way, one counts and one question', () => {
  const r = pick(), alone = take(FARM, [r], ASKS).plan, both = take(mineIs({}), [r], ASKS).plan, rs = [M.merge(FARM, alone, both, order), M.merge(FARM, both, alone, order)];
  return [rs.every(x => !x.why && listed(x.plan).length === 1 && R.askedTwice(x.plan.lrfNext).length === 1), rs.map(x => [x.why, x.plan && [listed(x.plan), behind(x.plan)]])];
});
check('taking back does not touch a job the grower has since put right, by counting the plants that went in', () => {
  const p = FARM.plantings.find(x => !x.done && W.canCount(eng, x) && W.step(eng, x, 'field') && !W.step(eng, x, 'field').seed && eng.yieldOf(x, eng.calc(x)).basis === 'plant');
  const out = rec('done', { job: `plant|${p.id}`, data: { name: 'Plant it out', items: [{ id: p.id, kind: 'field' }] } }), plan = take(FARM, [out]).plan, e = make(plan);
  const right = W.recount(e, planting(plan, p.id), 3, { now: at(TODAY), today: TODAY }).planting, mine = { ...plan, plantings: plan.plantings.map(x => (x.id === p.id ? right : x)) }, got = take(mine, [rec('undo', { of: out.id, day: TODAY })]).plan;
  return [make(got).setOut(planting(got, p.id)) === 3 && planting(got, p.id).done.field === due, planting(got, p.id).done];
});
check('an added job the grower has since done, or put in other words, stays when the helper takes back adding it', () => {
  const add = rec('job', { data: { text: 'Mend the door' } }), id = `crew-${add.id}`, undo = rec('undo', { of: add.id }), plan = take(FARM, [add]).plan, book = plan.lrfNext.waterFeed;
  const kept = change => take({ ...plan, lrfNext: { ...plan.lrfNext, waterFeed: change } }, [undo]).plan.lrfNext.waterFeed.tasks[id];
  const ticked = kept(K.tick(book, id, TODAY, at(TODAY, 7))), reworded = kept(K.task(book, { id, text: 'Hang a new door', at: at(TODAY, 7) })), unticked = kept(K.tick(K.tick(book, id, TODAY, at(TODAY, 7)), id, null, at(TODAY, 8)));
  return [ticked && ticked.tick.on === TODAY && reworded && reworded.body.text === 'Hang a new door' && !unticked && !kept(book), ticked, reworded, unticked];
});

// ── a planting already picked ──
const withPick = plan => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), harvestEntries: [{ id: 'own-pick', plantingId: LEAF.id, cropId: LEAF.cropId, date: TODAY, name: 'Leaf', unit: 'lb', thing: '', space: '', marketable: 3, culls: 0 }] } });
check('a late job never moves a planting that has a recorded harvest: that one waits with the reason, and the rest of the job is done', () => {
  const twin = sowings.find(x => x.p.id !== LEAF.id && x.s.key === SOWN.key).p, late = E.d2s(E.addDays(SOWN.planned, 4)), farm = withPick(FARM), items = [LEAF, twin].map(p => ({ id: p.id, kind: 'sow' }));
  const got = take(farm, [rec('done', { job: 'sow|two', day: late, data: { name: 'Sow two', items } })]).plan, alone = take(farm, [job(twin, 'sow', { day: late })]).plan, open = T.open(got, make(got));
  return [same(planting(got, LEAF.id), LEAF) && planting(got, twin.id).done.sow === late && drawn(got) === drawn(alone) && open.length === 1 && same(open[0].items, [items[0]]) && /recorded harvest/.test(open[0].why), planting(got, LEAF.id).date, LEAF.date, open];
});
check('a job that moves nothing is recorded on a planting already picked', () => {
  const got = take(withPick(FARM), [job(LEAF, 'sow', { day: E.d2s(SOWN.planned) })]).plan;
  return [planting(got, LEAF.id).done.sow === E.d2s(SOWN.planned) && planting(got, LEAF.id).date === LEAF.date && !Object.keys(crewOf(got).open).length, crewOf(got)];
});
check('nor does taking back a late job: it stays recorded, and waits with the reason', () => {
  const r = job(LEAF, 'sow', { day: E.d2s(E.addDays(SOWN.planned, 4)) }), plan = withPick(take(FARM, [r]).plan), got = take(plan, [rec('undo', { of: r.id })]).plan, open = T.open(got, make(got));
  return [planting(plan, LEAF.id).date !== LEAF.date && same(planting(got, LEAF.id), planting(plan, LEAF.id)) && drawn(got) === drawn(plan) && open.length === 1 && open[0].what === 'undo' && /recorded harvest/.test(open[0].why), open];
});

// ── two of the owner's devices ──
const ALL = [job(LEAF, 'sow'), job(sowings[1].p, 'sow', { day: E.d2s(sowings[1].s.planned) < TODAY ? E.d2s(sowings[1].s.planned) : TODAY }), pick(), rec('job', { data: { text: 'Mend the door' } }), cant({ job: `sow|${sowings[2].p.id}`, data: { name: 'Sow', items: [{ id: sowings[2].p.id, kind: 'sow' }], why: 'No time today' } })];
check('two devices that took the same records in hold the same plan, letter for letter', () => {
  const a = take(FARM, ALL).plan, b = take(JSON.parse(JSON.stringify(FARM)), JSON.parse(JSON.stringify(ALL))).plan;
  return [same(a, b), 'they differ'];
});
check('each with changes of its own besides, the two are joined with every record once and the seed drawn once', () => {
  const other = FARM.plantings.find(p => !p.done && p.id !== LEAF.id && !ALL.some(r => JSON.stringify(r.data).includes(`"${p.id}"`)));
  const noted = (plan, note) => ({ ...plan, plantings: plan.plantings.map(p => (p.id === other.id ? { ...p, note } : p)) });
  const a = noted(take(FARM, ALL).plan, 'from the laptop'), b = take(FARM, ALL.slice(0, 3)).plan, both = [M.merge(FARM, a, b, order), M.merge(FARM, b, a, order)];
  const right = noted(take(FARM, ALL).plan, 'from the laptop');
  return both.every(r => r.ok && !r.report.items.length && crewOf(r.plan).upTo === ALL.at(-1).seq && drawn(r.plan) === drawn(right) && r.plan.lrfNext.harvestEntries.length === 1
    && planting(r.plan, LEAF.id).workflow.history.length === planting(right, LEAF.id).workflow.history.length && Object.keys(crewOf(r.plan).open).length === 1) || [false, both.map(r => [r.ok, r.why, r.report.items, r.plan && crewOf(r.plan)])];
});
check('one answered on the phone and still waiting on the laptop is answered, and a planner too old to know the crew’s number does not lose it', () => {
  const plan = take(FARM, ALL).plan, id = ALL.at(-1).id, done = { ...plan, lrfNext: { ...plan.lrfNext, crew: T.answered(plan, id) } }, { crew, ...older } = plan.lrfNext;
  const edited = p => ({ ...p, plantings: p.plantings.map((q, i) => (i ? q : { ...q, note: 'changed' })) }), a = M.merge(plan, done, edited(plan), order), b = M.merge(plan, edited(plan), { ...done, lrfNext: older }, order);
  return [a.ok && !Object.keys(crewOf(a.plan).open).length && b.ok && same(crewOf(b.plan), crew), a.why, b.why, a.plan && crewOf(a.plan), b.plan && b.plan.lrfNext.crew];
});
/** A farm with a To do of the grower's own; what a helper did on it, one of each kind; and the two devices, each with something of its own to send. */
const TODO = 'own-todo', BASE = { ...FARM, lrfNext: { ...(FARM.lrfNext || {}), waterFeed: K.task((FARM.lrfNext || {}).waterFeed, { id: TODO, text: 'Clean the filter', date: due, at: at(due) }) } };
const EACH = [pick(), rec('job', { data: { text: 'Mend the door' } }), rec('done', { job: `task:${TODO}`, data: { task: TODO } }), cant(), rec('done', { job: 'sow|x', data: { name: 'Sow Meadow Tide', items: [{ id: 'nothing-here', kind: 'sow' }] } })];
const touched = (plan, i) => ({ ...plan, plantings: plan.plantings.map((p, n) => (n === i ? { ...p, note: 'changed' } : p)) });
/** The two joined, whichever of them is this device's: as the planner holds a plan, and as it is saved, where all this stands in the part kept for older planners. */
const saved = ({ lrfNext, ...plan }) => ({ ...plan, lrfNextKeep: { v: 1, keep: lrfNext } }), opened = ({ lrfNextKeep, ...plan }) => ({ ...plan, lrfNext: lrfNextKeep.keep });
const bothWays = (start, one, two) => {
  const a = touched(one, 0), b = touched(two, 1);
  return [M.merge(start, a, b, order), M.merge(start, b, a, order), ...[[a, b], [b, a]].map(pair => M.merge(saved(start), ...pair.map(saved), order)).map(r => (r.ok ? { ...r, plan: opened(r.plan) } : r))];
};
const held = plan => { const n = plan.lrfNext, tasks = n.waterFeed.tasks; return [(n.harvestEntries || []).length, Object.keys(tasks).length - 1, ((tasks[TODO] || {}).tick || {}).on ? 1 : 0, Object.keys(crewOf(plan).open).length]; };
check('the name the crew knows the owner by: joined with what another device took in, and undone, it does not come back', () => {
  const crew = c => ({ ...FARM, lrfNext: { ...(FARM.lrfNext || {}), crew: c } }), named = crew({ owner: 'Alex' }), start = crew({}), took = crew({ upTo: 4, open: {} });
  const both = [M.merge(start, named, took, order), M.merge(start, took, named, order)].map(r => crewOf(r.plan)), gone = [M.merge(named, crew({}), named, order), M.merge(named, crew({}), crew({ owner: 'Alex', upTo: 4 }), order)].map(r => crewOf(r.plan));
  return [both.every(c => c.owner === 'Alex' && c.upTo === 4) && gone.every(c => !(c || {}).owner), both, gone];
});
check('what a helper took back stays taken back when a device that had not heard of it joins one that had', () => {
  const lagging = take(BASE, EACH).plan, ahead = take(lagging, EACH.map(r => rec('undo', { of: r.id }))).plan, both = bothWays(BASE, lagging, ahead);
  return [same(held(lagging), [1, 1, 1, 2]) && both.every(r => r.ok && !r.report.items.length && same(held(r.plan), [0, 0, 0, 0]) && crewOf(r.plan).upTo === crewOf(ahead).upTo), held(lagging), held(ahead), both.map(r => [r.ok, r.why, r.report.items, r.plan && held(r.plan)])];
});
check('and so does what the grower took out on the device that had heard as much', () => {
  const lagging = take(BASE, EACH).plan, n = lagging.lrfNext, tasks = { [TODO]: K.tick(n.waterFeed, TODO, null, at(TODAY, 9)).tasks[TODO] };
  const cleared = { ...lagging, lrfNext: { ...n, harvestEntries: [], waterFeed: { ...n.waterFeed, tasks }, crew: { ...n.crew, open: {} } } }, { harvestEntries, ...none } = cleared.lrfNext, both = [cleared, { ...cleared, lrfNext: none }].flatMap(ahead => bothWays(BASE, lagging, ahead));
  return [both.every(r => r.ok && !r.report.items.length && same(held(r.plan), [0, 0, 0, 0])), both.map(r => [r.ok, r.why, r.report.items, r.plan && held(r.plan)])];
});
check('what one device has not come to yet is no removal: it is kept', () => {
  const ahead = take(BASE, EACH).plan, both = [BASE, take(BASE, EACH.slice(0, 1)).plan].flatMap(behind => bothWays(BASE, behind, ahead));
  return [both.every(r => r.ok && same(held(r.plan), held(ahead)) && crewOf(r.plan).upTo === crewOf(ahead).upTo), both.map(r => [r.ok, r.why, r.report.items, r.plan && held(r.plan)])];
});
check('a pick both began from, corrected on one device and taken out on the other, stays as any other record would', () => {
  const start = take(BASE, EACH).plan, n = start.lrfNext, lagging = { ...start, lrfNext: { ...n, harvestEntries: n.harvestEntries.map(x => ({ ...x, marketable: 9 })) } }, both = bothWays(start, lagging, { ...start, lrfNext: { ...n, harvestEntries: [] } });
  return [both.every(r => r.ok && r.plan.lrfNext.harvestEntries.length === 1 && r.report.items.some(x => x.kind === 'kept')), both.map(r => [r.ok, r.why, r.report.items, r.plan && r.plan.lrfNext.harvestEntries])];
});
check('a pick put right on the device that had not heard its helper take it back stays, as the grower put it', () => {
  const lagging = take(BASE, EACH).plan, n = lagging.lrfNext, right = { ...n.harvestEntries[0], marketable: 9, updatedAt: at(TODAY, 9) }, ahead = take(lagging, [rec('undo', { of: EACH[0].id })]).plan;
  const both = bothWays(BASE, { ...lagging, lrfNext: { ...n, harvestEntries: [right] } }, ahead);
  return [!ahead.lrfNext.harvestEntries.length && both.every(r => r.ok && same(r.plan.lrfNext.harvestEntries, [right])), both.map(r => [r.ok, r.why, r.plan && r.plan.lrfNext.harvestEntries])];
});
check('an added job the grower has done on the device that lags stays done, though its helper took it back', () => {
  const add = EACH[1], id = `crew-${add.id}`, first = take(BASE, EACH).plan, lagging = { ...first, lrfNext: { ...first.lrfNext, waterFeed: K.tick(first.lrfNext.waterFeed, id, TODAY, at(TODAY, 7)) } }, ahead = take(first, [rec('undo', { of: add.id })]).plan, both = bothWays(BASE, lagging, ahead);
  return [!ahead.lrfNext.waterFeed.tasks[id] && both.every(r => r.ok && (r.plan.lrfNext.waterFeed.tasks[id] || { tick: {} }).tick.on === TODAY), both.map(r => [r.ok, r.why, r.plan && r.plan.lrfNext.waterFeed.tasks[id]])];
});
check('a pick one device recorded and the other could not is on record once after they join, and no longer waits', () => {
  const second = FARM.plantings.map(p => ({ p, x: R.products(eng, p)[0], r: eng.calc(p) })).find(({ p, x, r }) => p.id !== picked.p.id && x && r && E.validDate(r.first) && E.d2s(r.start) < TODAY && !eng.failedOn(p));
  const line = ({ p, x }, marketable) => ({ plantingId: p.id, thing: x.thing, unit: x.unit, marketable, culls: 0 }), r = pick({ data: { name: 'Pick', picks: [line(picked, 6), line(second, 4)] } });
  const without = { ...BASE, plantings: BASE.plantings.filter(p => p.id !== picked.p.id) }, failed = { ...BASE, plantings: BASE.plantings.map(p => (p.id === picked.p.id ? { ...p, failed: { on: E.d2s(eng.calc(p).start), at: at(TODAY) } } : p)) };
  const laptop = take(BASE, [r]).plan, phones = [without, failed].map(farm => take(farm, [r]).plan), both = phones.flatMap(phone => bothWays(BASE, laptop, phone));
  return [phones.every(p => p.lrfNext.harvestEntries.length === 1 && T.open(p, make(p)).length === 1) && both.every(x => x.ok && x.plan.lrfNext.harvestEntries.length === 2 && !Object.keys(crewOf(x.plan).open).length && planting(x.plan, picked.p.id)), both.map(x => [x.ok, x.why, x.plan && x.plan.lrfNext.harvestEntries.map(e => e.id), x.plan && crewOf(x.plan)])];
});
check('one of two beds the grower took out of a picking stays out after they join', () => {
  const r = pick({ data: { name: 'Pick', picks: [1, 2].map(n => ({ plantingId: picked.p.id, thing: picked.x.thing, unit: picked.x.unit, marketable: n, culls: 0 })) } }), laptop = take(BASE, [r]).plan, n = laptop.lrfNext, phone = { ...laptop, lrfNext: { ...n, harvestEntries: n.harvestEntries.slice(1) } }, both = bothWays(BASE, laptop, phone);
  return [both.every(x => x.ok && same(x.plan.lrfNext.harvestEntries.map(e => e.marketable), [2])), both.map(x => [x.ok, x.why, x.plan && x.plan.lrfNext.harvestEntries])];
});
check('a job one device recorded and the other could not still waits where the join lets it go, and not where it stands', () => {
  const r = job(LEAF, 'sow', { day: TODAY }), laptop = take(BASE, [r]).plan, phone = take({ ...BASE, plantings: BASE.plantings.filter(p => p.id !== LEAF.id) }, [r]).plan, kept = bothWays(BASE, laptop, phone);
  const marked = { ...BASE, plantings: BASE.plantings.map(p => (p.id === LEAF.id ? { ...p, failed: { on: due, at: at(TODAY) } } : p)) }, waits = keep => ({ ...keep, lrfNext: { ...keep.lrfNext, crew: { upTo: r.seq, open: { [r.id]: { kind: 'stuck', what: 'done', name: 'Sow it', items: [{ id: LEAF.id, kind: 'sow' }], why: 'It was marked failed.', who: 'Maya', at: r.at, day: TODAY, seq: r.seq } } } } });
  const lost = bothWays(BASE, laptop, waits(marked)), told = x => [!!(planting(x.plan, LEAF.id) || { done: null }).done, T.open(x.plan, make(x.plan)).length];
  return [kept.every(x => x.ok && same(told(x), [true, 0])) && lost.every(x => x.ok && (told(x)[0] || told(x)[1] === 1)) && lost.some(x => !told(x)[0]), kept.map(x => [x.ok, x.why, x.ok && told(x)]), lost.map(x => [x.ok, x.why, x.ok && told(x), x.report.items.map(i => i.kind)])];
});
check('an added job that was ticked, unticked and then taken back stays gone, on one device and on two', () => {
  const add = rec('job', { data: { text: 'Mend the door' } }), id = `crew-${add.id}`, tasks = plan => plan.lrfNext.waterFeed.tasks;
  const got = ['Maya', 'Sam'].map(name => {
    const tick = rec('done', { job: `task:${id}`, name, data: { task: id } }), off = rec('undo', { of: tick.id, name }), back = rec('undo', { of: add.id }), lagging = take(BASE, [add, tick]).plan, ahead = take(lagging, [off, back]).plan;
    return [tasks(lagging)[id].tick.on, !!tasks(ahead)[id], bothWays(BASE, lagging, ahead).map(x => x.ok && !!tasks(x.plan)[id])];
  });
  const tick = rec('done', { job: `task:${id}`, data: { task: id } }), own = take(BASE, [add, tick, rec('undo', { of: add.id })]).plan, sam = take(BASE, [add, { ...tick, name: 'Sam' }, rec('undo', { of: add.id })]).plan;
  return [got.every(([on, there, joined]) => on && !there && !joined.some(Boolean)) && !tasks(own)[id] && tasks(sam)[id].tick.on === due, got, tasks(own)[id], tasks(sam)[id]];
});
check('a job one device had recorded and the other only kept waiting is taken back on both, once its taking back is read again', () => {
  const r = job(LEAF, 'sow', { day: E.d2s(E.addDays(SOWN.planned, 4)) }), more = pick(), undo = rec('undo', { of: r.id }), log = [r, more, undo], laptop = take(BASE, [r]).plan;
  const ahead = take({ ...BASE, plantings: BASE.plantings.filter(p => p.id !== LEAF.id) }, log).plan, phone = { ...ahead, lrfNext: { ...ahead.lrfNext, harvestEntries: [] } }, both = bothWays(BASE, laptop, phone);
  const told = both.map(x => { if (!x.ok) return x.why; const got = take(x.plan, log).plan, p = planting(got, LEAF.id); return [T.since(x.plan), !!planting(x.plan, LEAF.id).done, !!p.done, p.date, drawn(got) === drawn(BASE), got.lrfNext.harvestEntries.length, T.since(got), 'undoFrom' in crewOf(got), T.open(got, make(got)).length]; });
  const unread = take({ ...both[0].plan, seedInventory: undefined }, log);
  return [!planting(ahead, LEAF.id) && told.every(x => same(x, [r.seq, true, false, LEAF.date, true, 0, undo.seq, false, 0])) && unread.stopped === 'seed' && T.since(unread.plan) === r.seq, told, unread.stopped];
});
check('one the grower has answered stays answered after a join, though another planting of the same job is on record', () => {
  const r = rec('done', { job: 'sow|two', data: { name: 'Sow two', items: [{ id: LEAF.id, kind: 'sow' }, { id: 'nothing-here', kind: 'sow' }] } }), laptop = take(BASE, [r]).plan, phone = { ...laptop, lrfNext: { ...laptop.lrfNext, crew: T.answered(laptop, r.id) } }, both = bothWays(BASE, laptop, phone);
  return [T.open(laptop, make(laptop)).length === 1 && both.every(x => x.ok && planting(x.plan, LEAF.id).done && !Object.keys(crewOf(x.plan).open).length), both.map(x => [x.ok, x.why, x.plan && crewOf(x.plan)])];
});
check('everything written has its place in the plan’s shape', () => {
  const plan = take(FARM, [...ALL, rec('done', { job: 'sow|x', data: { items: [{ id: 'nothing-here', kind: 'sow' }] } }), pick({}, { plantingId: 'nothing-here' }), cant({ data: { task: 'x', name: 'To do' } })]).plan, was = SH.check(FARM, '', { attic: IO.CORE_KEYS }), now = SH.check(plan, '', { attic: IO.CORE_KEYS });
  return [now.unknown.length === was.unknown.length && now.wrong.length === was.wrong.length, now.unknown.slice(0, 6), now.wrong.slice(0, 6)];
});
finished = true;
