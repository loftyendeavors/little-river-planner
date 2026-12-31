'use strict';
/* What can still go in a bed after its planting failed (js/bedchoices.js, #1721), with no browser:
 *   1. the worked example: 90 ft of summer squash lost on June 9 in Long Rows 5
 *   2. over the farm's field beds: every choice is sown on the day of the failure or later, in ground that is free, as soon as it can be
 *   3. the bed's next planting, a failure written down late, one lost in its trays, and a planting in a part of its bed
 *   4. what is left out, what stays with fewer days, and where this way does not serve
 *   5. under a roof: which crops, plants bought in, weeks of picking, a planting in some of its bed's rows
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
const rows = plan.plantings.find(p => { const r = whole.calc(p); return r && r.g.type === 'field' && r.layout; });
check('in a field, a planting in some of a bed’s rows is not served this way', lost(rows.id, D(E.addDays(whole.calc(rows).field, 5))).out.why === 'shares-its-bed');

// ── 5. under a roof ──
const inBed = (bedId, n = 0) => plan.plantings.filter(p => p.bedId === bedId)[n], away = (d, n) => D(E.addDays(d, n)), ROWS = r => r && r.layout && r.layout.rowCount < r.layout.totalRows;
const vine = inBed('house-a-3'), v = lost(vine.id, '2027-06-02'), [again, bought] = v.out.list, env = whole.envOf(whole.bedOf('house-a-3'));
check('a tomato lost in House A on June 2: sown again it is planted July 14 and picked 18 weeks, bought in a week later it is picked 23', !v.out.why && v.out.house
  && [again.again, again.start, D(again.sow), D(again.field), D(again.first), again.weeks].join() === 'true,trays,2027-06-02,2027-07-14,2027-08-31,18'
  && [bought.again, bought.bought, bought.start, D(bought.field), D(bought.first), bought.weeks].join() === 'true,true,plants,2027-06-09,2027-07-27,23', v.out.list.slice(0, 2).map(x => [x.start, D(x.sow), D(x.field), D(x.first), x.weeks]));
check('both would count the same pounds as the lost bed, so they are marked as a season’s total', again.total && bought.total && Math.round(again.units) === Math.round(bought.units) && B.seasonTotal(whole, vine, whole.calc(vine)));
check('a crop picked over a fixed time is not a season’s total, and neither is one counted by the week', (() => {
  // its own yield, typed on the planting, is a total: the crop's figure counts by the week
  const c = v.out.list.find(x => x.crop.name === 'Basil'), weekly = E.create({ ...v.plan, plantings: v.plan.plantings.map(({ yield: own, ...p }) => (p.id === vine.id ? p : { ...p, ...(own != null ? { yield: own } : {}) })), assumptions: { ...plan.assumptions, sell: { ...(plan.assumptions || {}).sell, tomato: { pattern: 'weekly' } } } }, Lib);
  const again2 = B.choices(weekly, vine.id).list[0];
  return c && !c.total && again2.again && !again2.total && again2.units < weekly.yieldOf(weekly.planting(vine.id), whole.calc(vine)).units;
})());
const grown = new Set(plan.plantings.filter(p => { const r = whole.calc(p); return r && whole.isSoilBed(r.b) && whole.envOf(r.b) === env; }).map(p => p.cropId));
check('only crops the plan grows in that kind of house are offered, and never radishes from the field', v.out.list.length > 4 && v.out.list.every(x => grown.has(x.crop.id)) && one.out.list.some(x => !grown.has(x.crop.id)));
check('after the same crop, sown and bought in, the others stand by first pick', v.out.list.slice(2).every((x, i, all) => !x.again && !x.bought && (!i || all[i - 1].first <= x.first)));
const moved = here => B.choices(v.eng, vine.id, { here }).list.find(x => x.bought);
check('the day bought-in plants arrive moves by a week, not before the day of the failure', bought.sooner === '2027-06-02' && bought.later === '2027-06-16' && D(moved('2027-06-16').field) === '2027-06-16' && moved('2027-06-16').first > bought.first && moved('2027-06-02').sooner === null && moved('2027-06-04').sooner === '2027-06-02');
let last = bought, turns = 0;
while (last.later && turns++ < 60) last = moved(last.later);
check('its last day still leaves two weeks to pick, or all it ever has', turns > 5 && last.later === null && last.r.harvestDays >= 14 && !moved(away(last.field, 7)), [turns, D(last.field), last.r.harvestDays]);
check('bought-in plants are saved as such, with no sowing', bought.p.startedFrom === 'plant' && !bought.sow && v.eng.calc(bought.p).boughtIn && again.p.startedFrom !== 'plant');
const celery = plan.plantings.find(p => { const r = whole.calc(p); return r && r.b.id === 'shade-house-6' && r.boughtIn; }), stalks = lost(celery.id, '2027-05-15').out.list;
check('a crop that was bought in stands once, with the day its plants arrive', stalks.filter(x => x.again).length === 1 && stalks[0].bought && D(stalks[0].field) === '2027-05-22');
const basil = lost(inBed('175b637f-3a97-4d93-b1de-e13ca33b3d31', 1).id, '2027-08-20').out.list.find(x => x.bought);
check('where a week is too long to wait, the last day that still works is given', !!basil && D(basil.field) >= '2027-08-20' && D(basil.field) < '2027-08-27' && basil.later === null, basil && [D(basil.field), basil.sooner, basil.later]);
check('a first pick in October or later is marked, and one in September is not', v.out.list.some(x => x.dark) && v.out.list.every(x => x.dark === (x.first.getMonth() >= 9)));
check('one of another family than the lost crop is told from its own', v.out.list.find(x => x.crop.name === 'Basil').other && !v.out.list.find(x => x.crop.name === 'Cherry tomato').other && !again.other);
const strip = plan.plantings.find(p => p.bedId === 'shade-house-1' && ROWS(whole.calc(p)) && whole.calc(p).layout.rowStart === 1), stripOn = away(whole.calc(strip).field, 10), narrow = lost(strip.id, stripOn);
const ground = p => { const f = narrow.eng.footprint(p, narrow.eng.calc(p)); return [f.a0, f.a1, f.x0, f.x1].join(); }, keeps = list => list.length > 0 && list.every(x => x.crop.id === strip.cropId && ground(x.p) === ground(strip));
check('a planting in some of its bed’s rows is offered its own crop in those rows, beside the crops in the others', keeps(narrow.out.list) && narrow.out.list.every(x => narrow.eng.fit(x.p).ok), narrow.out.list.map(x => [x.crop.name, ground(x.p)]));
const alone = E.create({ ...narrow.plan, plantings: narrow.plan.plantings.filter(p => p.id === strip.id || p.bedId !== strip.bedId) }, Lib);
check('and no other crop, also where the rest of the bed is empty', keeps(B.choices(alone, strip.id).list), B.choices(alone, strip.id).list.map(x => [x.crop.name, ground(x.p)]));
const half = lost(inBed('house-a-1').id, '2027-05-22');
check('one at an end of a shared bed, over all its rows, leaves that stretch to any crop', half.out.list.length > 4 && half.out.list.every(x => x.r.physicalLength === 24 && half.eng.fit(x.p).ok));
const roofs = { early: [], held: [], brief: [], year: [] };
let under = 0;
for (const p of plan.plantings.filter(q => { const r = whole.calc(q); return r && r.g.type !== 'field' && whole.isSoilBed(r.b) && !q.established; })) for (const n of [10, 60]) {
  const on = away(whole.calc(p).field, n), { eng, out } = lost(p.id, on);
  for (const x of out.list) {
    const name = `${p.id} ${on}: ${x.crop.name}`;
    under++;
    if (began(x) < on) roofs.early.push(name);
    if (!eng.fit(x.p).ok) roofs.held.push(name);
    if (x.r.harvestDays < Math.min(14, x.r.expectedHarvestDays)) roofs.brief.push(name);
    if (D(x.last) > '2027-12-31') roofs.year.push(name);
  }
}
check('over the farm’s houses, every choice starts on the day of the failure or later, on free ground, and is picked two weeks or more this year', under > 150 && Object.values(roofs).every(list => !list.length), [under, roofs]);

const kept = JSON.stringify(one.plan);
B.choices(one.eng, squash.id);
check('nothing in the plan is changed', JSON.stringify(one.plan) === kept && JSON.stringify(one.eng.plan.plantings) === JSON.stringify(one.plan.plantings));
finished = true;
