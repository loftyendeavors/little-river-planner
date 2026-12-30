'use strict';
/* What can still go in a bed after its planting failed (js/bedchoices.js, #1721), with no browser:
 *   1. the worked example: 90 ft of summer squash lost on June 9 in Long Rows 5
 *   2. over the farm's field beds: every choice is sown on the day of the failure or later, in ground that is free, as soon as it can be
 *   3. the bed's next planting, a failure written down late, one lost in its trays, and a planting in a part of its bed
 *   4. what is left out, what stays with fewer days, and where this way does not serve
 * usage: node bedchoices_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.filter(r => r.ok).length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), W = req('week.js'), B = req('bedchoices.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const D = d => (d ? E.d2s(d) : ''), AT = '2027-01-01T00:00:00.000Z', whole = E.create(plan, Lib);
const other = (id, to) => ({ ...plan, plantings: plan.plantings.map(p => (p.id === id ? to : p)) });
/** The plan with one planting failed on a day (and changed first, or others beside it), its engine and its choices. */
function lost(id, on, { today, edit = {}, beside = [] } = {}) {
  const failed = W.fail({ ...plan.plantings.find(p => p.id === id), ...edit }, on, AT), next = other(id, failed);
  next.plantings = next.plantings.concat(beside);
  const eng = E.create(next, Lib);
  return { eng, failed, plan: next, out: B.choices(eng, id, { today }) };
}
const names = out => out.list.map(x => x.crop.name), began = x => D(x.sow || x.field);

// ── 1. the worked example ──
const squash = plan.plantings.find(p => p.bedId === 'long-rows-5' && whole.crop(p.cropId).name === 'Summer squash');
const one = lost(squash.id, '2027-06-09'), said = name => { const x = one.out.list.find(y => y.crop.name === name); return x && [x.start, D(x.sow), D(x.field), D(x.first), D(x.last), Math.round(x.units), x.unit].join(' '); };
check('the squash sown again that day goes out June 30 and is picked August 21 to October 4, 383 lb', said('Summer squash') === 'trays 2027-06-09 2027-06-30 2027-08-21 2027-10-04 383 lb', said('Summer squash'));
check('beets sown in the ground are picked July 28 to August 17, 153 bunches', said('Beets') === 'bed  2027-06-09 2027-07-28 2027-08-17 153 bunch', said('Beets'));
check('pickling cucumbers are picked July 31 to August 29, 612 lb', said('Pickling cucumber') === 'bed  2027-06-09 2027-07-31 2027-08-29 612 lb', said('Pickling cucumber'));
check('the same crop comes first, then the others by first pick', one.out.list[0].again && one.out.list[0].crop.name === 'Summer squash' && one.out.list.slice(1).every((x, i, all) => !x.again && (!i || all[i - 1].first <= x.first)));
const worked = lost(squash.id, '2027-06-09', { edit: { done: { sow: '2027-05-01', field: '2027-05-22' }, tasks: { note: { sow: 'late' } } } }).out.list[0];
check('the same crop again is the same variety, as a new planting with nothing recorded', (p => p.varietyId === squash.varietyId && p.id !== squash.id && !p.failed && !p.done && !p.tasks)(worked.p) && D(worked.field) === '2027-06-30');
check('plants that are bought in are not said to be sown', one.out.list.filter(x => x.r.boughtIn).length > 0 && one.out.list.every(x => (x.start === 'plants') === !!x.r.boughtIn && (x.start === 'trays') === !!x.sow));

// ── 2. over the farm ──
let seen = 0, trays = 0;
const wrong = { early: [], held: [], season: [], late: [], outside: [], year: [] };
const fields = plan.plantings.filter(p => { const r = whole.calc(p); return r && r.g.type === 'field' && whole.isSoilBed(r.b) && !r.layout && !p.established; });
fields.filter((p, i) => i % 3 === 0).forEach((p, i) => {
  const r = whole.calc(p), on = D(E.addDays(r.field, [3, 30, 60][i % 3])), { eng, out } = lost(p.id, on);
  for (const x of out.list) {
    const name = `${p.id} ${on}: ${x.crop.name}`, fit = eng.fit(x.p), sooner = eng.fit({ ...x.p, date: D(E.addDays(x.field, -1)) });
    seen++;
    if (x.sow) trays++;
    if (began(x) < on) wrong.early.push(name);
    if (!fit.ok) wrong.held.push(name);
    if (eng.warnings(x.p, x.r).some(w => ['field', 'closed', 'timing'].includes(w.k)) || !(x.r.harvestDays > 0)) wrong.season.push(name);
    // a day sooner it would be sown before the failure, or stand on ground that is held, or go out before its season
    if (D(sooner.r.sow || sooner.r.field) >= on && sooner.ok && D(eng.firstSoundDate(x.r.c, x.r.b, E.addDays(x.field, -1))) < D(x.field)) wrong.late.push(name);
    if (x.r.physicalLength !== Math.min(r.physicalLength, r.cap)) wrong.outside.push(name);
    if (D(x.last) > '2027-12-31') wrong.year.push(name);
  }
});
check('there are choices to look at, some of them raised in trays', seen > 200 && trays > 50, [seen, trays]);
for (const [key, name] of [['early', 'nothing is sown before the day of the failure'], ['held', 'every choice stands on ground that is free'], ['season', 'every choice is in season and is picked'],
  ['late', 'every choice goes in on the first day it can'], ['outside', 'every choice takes the ground that was lost, and no more'], ['year', 'nothing is still picked after the year ends']]) check(name, !wrong[key].length, wrong[key].slice(0, 4));

// ── 3. the days the ground is free ──
const after = { id: 'next-1', bedId: squash.bedId, cropId: squash.cropId, date: '2027-09-01' }, two = lost(squash.id, '2027-06-09', { beside: [after] });
const clear = one.out.list.filter(x => one.eng.occupancyThrough(x.p, x.r) < E.s2d('2027-09-01')).map(x => x.crop.name);
check('with a planting due September 1, only what is out of the bed by then stays, its turnover days counted', clear.length > 0 && clear.length < one.out.list.length && names(two.out).join() === clear.join(), [names(two.out), clear]);
check('the day the ground is free to and the planting that takes it are given', D(two.out.until) === '2027-08-31' && two.out.next.p.id === 'next-1' && one.out.until === null && one.out.next === null);
const noted = lost(squash.id, '2027-06-09', { today: '2027-06-20' });
check('a failure written down later is sown from today, not from the day it failed', D(noted.out.from) === '2027-06-20' && noted.out.list.length > 0 && noted.out.list.every(x => began(x) >= '2027-06-20') && began(noted.out.list.find(x => x.crop.name === 'Beets')) === '2027-06-20');
const before = { id: 'before-1', bedId: squash.bedId, cropId: one.out.list.find(x => x.crop.name === 'Beets').crop.id, date: '2027-03-25', harvestEnd: '2027-05-14' };
const young = lost(squash.id, '2027-05-10', { beside: [before] }), open = D(E.addDays(young.eng.occupancyThrough(before, young.eng.calc(before)), 1));
check('one lost in its trays leaves the bed only once the crop before it is out', open > '2027-05-10' && young.out.list.length > 0 && young.out.list.every(x => D(x.field) >= open) && young.out.list.some(x => D(x.field) === open), [open, young.out.list.slice(0, 3).map(x => [x.crop.name, D(x.field)])]);
const spring = lost(squash.id, '2027-05-02').out.list, cucumber = spring.find(x => x.crop.name === 'Pickling cucumber');
check('one lost in spring gives a warm crop its first field day, and a cool one goes in at once', !!cucumber && D(cucumber.field) === '2027-05-15' && spring.some(x => D(x.field) === '2027-05-02'), cucumber && D(cucumber.field));
const beside = { id: 'beside-1', bedId: squash.bedId, cropId: squash.cropId, date: '2027-05-22', ft: 30 }, part = lost(squash.id, '2027-06-09', { edit: { ft: 40, startFt: 30 }, beside: [beside] });
const lingers = { ...before, harvestEnd: '2027-05-18' }, waits = lost(squash.id, '2027-05-10', { beside: [lingers] });
check('a crop before it that holds the bed past the day it was to go in is waited out', D(waits.out.from) === '2027-05-10' && waits.out.list.length > 0 && waits.out.list.every(x => D(x.field) >= '2027-05-26') && waits.out.list.some(x => D(x.field) === '2027-05-26'), waits.out.list.slice(0, 3).map(x => [x.crop.name, D(x.field)]));
const resting = { ...plan, plantings: one.plan.plantings, beds: plan.beds.map(b => (b.id === squash.bedId ? { ...b, restPeriods: [{ from: '2027-08-25', to: '2027-10-01' }] } : b)) }, rests = B.choices(E.create(resting, Lib), squash.id);
check('a rest planned for the bed is kept', D(rests.until) === '2027-08-24' && rests.next === null && rests.list.length > 0 && rests.list.every(x => x.last < E.s2d('2027-08-25')) && !rests.list.some(x => x.again));
check('a planting in a part of its bed leaves that stretch to the others', part.out.ft === 40 && part.out.list.length > 1 && part.out.list[0].again && part.out.list.every(x => x.p.ft === 40 && x.p.startFt === 30 && part.eng.fit(x.p).ok));
check('one written down as longer than its bed is sown again over the bed', (x => x.again && x.r.physicalLength === 90)(lost(squash.id, '2027-06-09', { edit: { ft: 200 } }).out.list[0]));
const past = lost(squash.id, '2027-06-09', { edit: { ft: 80, startFt: 30 } }).out;
check('one written down as running past the end of its bed is sown again to the end', past.ft === 60 && past.list[0].again && past.list.every(x => x.p.ft === 60 && x.p.startFt === 30));
check('one written down as starting past the end of its bed has nothing to offer', (o => o.ft === 0 && o.list.length === 0)(lost(squash.id, '2027-06-09', { edit: { ft: 40, startFt: 120 } }).out));
check('a bed that was planted again before the failure was written down has nothing to offer', lost(squash.id, '2027-06-09', { today: '2027-09-10', beside: [after] }).out.list.length === 0);

// ── 4. what is left out ──
check('a crop picked only in its own summer gap is left out, and one with some days outside it stays', !names(one.out).includes('Spinach') && one.out.list.some(x => x.r.blackoutDays > 0 && x.r.blackoutDays < x.r.harvestDays) && one.out.list.every(x => x.r.blackoutDays < x.r.harvestDays));
check('a crop with fewer days to pick than usual stays, with the smaller amount', (x => x && x.r.harvestDays < x.r.expectedHarvestDays && x.units < one.eng.yieldOf({ ...x.p, date: '2027-05-20' }).units)(one.out.list.find(x => x.crop.name === 'Tomato')));
const august = lost(squash.id, '2027-08-20').out;
check('late in August the squash itself has no time left before the frost', august.list.length > 0 && !august.list.some(x => x.again), names(august));
check('in October nothing can go in', lost(squash.id, '2027-10-20', { edit: { harvestEnd: '2027-11-10' } }).out.list.length === 0);
const november = lost(squash.id, '2027-11-08', { edit: { harvestEnd: '2027-11-20' } }).out;
check('a failure in November is not answered with next year’s crops', !november.why && november.list.length === 0, november.list.map(x => [x.crop.name, D(x.field)]));
const bulb = whole.crops().find(c => c.material === 'bulb' && +c.dtm > 0 && !whole.isPerennial(c)), corms = bulb && lost(squash.id, '2027-06-01', { edit: { cropId: bulb.id, varietyId: undefined, date: '2027-05-20' } }).out;
check('a crop grown from bulbs can be put in again, and is not said to be sown', !!corms && corms.list[0].again && corms.list[0].start === 'pieces', corms && names(corms).slice(0, 3));
const mine = lost(squash.id, '2027-06-09', { edit: { inRow: 36, sowOn: '2027-04-28', harvestEnd: '2027-08-10', note: 'by the gate' } }).out.list[0].p;
check('the same crop again keeps the spacing it was given, and not the days or the note of the one that was lost', mine.inRow === 36 && !('sowOn' in mine) && !('harvestEnd' in mine) && !('note' in mine), mine);
check('a planting that has not failed has no choices', B.choices(whole, squash.id).why === 'not-failed');
const house = plan.plantings.find(p => { const r = whole.calc(p); return r && r.g.type === 'greenhouse' && whole.isSoilBed(r.b) && !p.established; }), rows = plan.plantings.find(p => { const r = whole.calc(p); return r && r.g.type === 'field' && r.layout; });
check('a greenhouse bed, and a planting in some of a bed’s rows, are not served this way', lost(house.id, D(E.addDays(whole.calc(house).field, 5))).out.why === 'not-a-field-bed' && lost(rows.id, D(E.addDays(whole.calc(rows).field, 5))).out.why === 'shares-its-bed');
const kept = JSON.stringify(one.plan);
B.choices(one.eng, squash.id);
check('nothing in the plan is changed', JSON.stringify(one.plan) === kept && JSON.stringify(one.eng.plan.plantings) === JSON.stringify(one.plan.plantings));
finished = true;
