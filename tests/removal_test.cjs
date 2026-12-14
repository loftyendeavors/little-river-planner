'use strict';
/* A planting's day out (#442, js/engine.js removalOf), with no browser. The day a crop comes out of its bed and what the bed
 * holds after, whether or not another crop follows:
 *   1. a crop picked over time in a heated house, with nothing after it: out on its last picking, the bed held through its
 *      turnover days, free from the day after for the rest of the plan
 *   2. a crop followed in the same bed: what follows is that planting, and the bed is free up to the day before it
 *   3. a clear recorded early: it is the day out, and the harvest ends that day
 *   4. a planting marked failed: the day it failed is the day out
 *   5. a crop cleared in one day reads as cleared at harvest; a stand as a stand; a tower as a tower cycle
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
const followed = all.find(x => !x.r.tw && !x.r.rack && eng.removalOf(x.p).kind === 'pull' && eng.removalOf(x.p).follows);
check('the plan has a crop with another planting after it on the same ground', followed);
if (followed) {
  const o = eng.removalOf(followed.p), q = o.follows, qx = eng.calc(q);
  check('what follows is in the same bed, starts after the clean-up, and the bed is free up to the day before it',
    q.bedId === followed.p.bedId && eng.occupancyFrom(q, qx) >= o.freeFrom && D(o.freeUntil) === D(E.addDays(eng.occupancyFrom(q, qx), -1)), [q.id, D(o.freeFrom), D(o.freeUntil)]);
  const earlier = all.filter(x => x.p.bedId === followed.p.bedId && x.p.id !== followed.p.id && x.p.id !== q.id && eng.occupancyFrom(x.p, x.r) >= o.freeFrom && eng.occupancyFrom(x.p, x.r) < eng.occupancyFrom(q, qx));
  const fp = eng.footprint(followed.p, followed.r);
  const sameGround = earlier.filter(x => { const g = eng.footprint(x.p, x.r); return !fp || !g || (fp.a0 < g.a1 && g.a0 < fp.a1 && fp.x0 < g.x1 && g.x0 < fp.x1); });
  check('no planting on the same ground starts between the clean-up and what follows', sameGround.length === 0, sameGround.map(x => x.p.id));
}

// 3. a clear recorded early
if (house) {
  const day = E.d2s(E.addDays(house.r.first, Math.floor(house.r.harvestDays / 2)));
  const cleared = { ...house.p, done: { ...(house.p.done || {}), flip: day } };
  const eng3 = E.create(put(plan, cleared), Lib), o = eng3.removalOf(cleared), r3 = eng3.calc(cleared);
  check('a clear recorded early is the day out, the plan\'s day stays, and picking ends that day',
    D(o.actual) === day && D(o.out) === day && D(o.planned) === D(r3.last) && D(r3.last) <= day && D(o.freeFrom) === D(E.addDays(E.s2d(day), 1)), [D(o.actual), D(o.planned), D(r3.last), D(o.freeFrom)]);
}

// 4. a planting marked failed
if (house) {
  const day = E.d2s(E.addDays(house.r.first, 10));
  const lost = { ...house.p, failed: { on: day, at: `${day}T12:00:00.000Z` } };
  const o = E.create(put(plan, lost), Lib).removalOf(lost);
  check('a planting marked failed comes out the day it failed', D(o.actual) === day && D(o.out) === day && D(o.freeFrom) === day, [D(o.actual), D(o.freeFrom)]);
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
const tower = all.find(x => x.r.tw);
check('a tower planting reads as a tower cycle', !tower || eng.removalOf(tower.p).kind === 'tower-cycle', tower && eng.removalOf(tower.p).kind);
check('the plan has a crop cleared in one day, a stand and a tower, so every kind was looked at', once && stand && tower);

// 6. nothing else moves: removalOf only reads
const before = JSON.stringify(all.map(x => [D(x.r.field), D(x.r.last), D(eng.occupancyThrough(x.p, x.r))]));
all.forEach(x => eng.removalOf(x.p));
const after = JSON.stringify(plan.plantings.map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && !x.p.failed).map(x => [D(x.r.field), D(x.r.last), D(eng.occupancyThrough(x.p, x.r))]));
check('asking for every day out moves no date', before === after);

finished = true;
