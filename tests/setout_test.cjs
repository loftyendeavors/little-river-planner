'use strict';
/* The plants that really went in (#784) and taking back one of several recordings (#787), with no browser: what a count changes and what it
 * leaves alone, putting it right later, taking it back, two devices joined, and the presses one finished job was recorded by.
 * usage: node setout_test.cjs <app-dir> <plan.json> <inventory.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile, stockFile] = process.argv.slice(2);
const results = []; let finished = false;
const tryCase = (name, run) => { try { const [ok, detail] = run(); results.push({ name, ok: !!ok, detail }); } catch (e) { results.push({ name, ok: false, detail: String(e && e.stack || e).slice(0, 500) }); } };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end' });
  console.log(JSON.stringify({ passed: results.filter(r => r.ok).length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), W = req('week.js'), M = req('merge.js'), F = req('forecast.js'), R = req('recording.js'), Shape = req('planshape.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), FARM = raw.format ? IO.unpack(raw) : IO.split(raw).core;
if (!FARM.seedInventory) FARM.seedInventory = JSON.parse(fs.readFileSync(stockFile, 'utf8'));
const eng = plan => E.create(plan, Lib), planting = (plan, id) => plan.plantings.find(p => p.id === id);
let n = 0;
const ctx = (today, at = '12:00:00') => ({ now: `${today}T${at}.000Z`, today, year: +today.slice(0, 4), name: '', uid: () => `x${++n}` });
const kept = (plan, r) => ({ ...plan, plantings: plan.plantings.map(p => (p.id === r.planting.id ? r.planting : p)), ...(r.inventory ? { seedInventory: r.inventory } : {}) });
const record = (plan, id, kind, input, c = ctx(input.date)) => kept(plan, W.record(eng(plan), plan.seedInventory, planting(plan, id), kind, input, c));
const back = (plan, id, kind, today) => kept(plan, W.takeBack(eng(plan), plan.seedInventory, planting(plan, id), kind, ctx(today)));
const recount = (plan, id, plants, today, at) => kept(plan, W.recount(eng(plan), planting(plan, id), plants, ctx(today, at)));
const refused = run => { try { run(); return ''; } catch (e) { return e.message; } };
const units = (plan, id) => { const e = eng(plan), p = planting(plan, id), y = e.yieldOf(p, e.calc(p)); return y && y.units; };
const near = (a, b) => Math.abs(a - b) < 1e-6;
const forecast = plan => { const m = F.build(eng(plan), { year: 2027 }); return m.rows.reduce((k, r) => k + r.worth, 0); };
// everything a count must leave as it was
const facts = (plan, id) => { const e = eng(plan), p = planting(plan, id), r = e.calc(p); return JSON.stringify([r.plants, r.seeds, r.cells, r.trays, r.len, r.physicalLength, +r.field, +r.first, +r.last, +e.occupancyFrom(p, r), +e.occupancyThrough(p, r), p.date, p.done, (p.workflow || {}).seedUse, plan.seedInventory]); };

// 25 ft of lettuce in two rows: 60 plants, 54 heads, 80 seeds
const ID = 'p0001', IN = '2027-04-14';
const sown = record(FARM, ID, 'sow', { date: '2027-03-17' });
const full = record(sown, ID, 'field', { date: IN }), forty = record(sown, ID, 'field', { date: IN, plants: 40 });
const line = plan => W.lastRecord(planting(plan, ID), 'field');

tryCase('60 plants planned and 40 set out: 36 heads in place of 54, and the bed, the 80 seeds and every day as they were', () =>
  [near(units(full, ID), 54) && near(units(forty, ID), 36) && facts(full, ID) === facts(forty, ID) && SL.seedUsed(planting(forty, ID), 'seeds') === 80, [units(full, ID), units(forty, ID)]]);
tryCase('the season’s dollars fall by those heads', () => {
  const e = eng(full), p = planting(full, ID), y = e.yieldOf(p, e.calc(p));
  return [near(forecast(full) - forecast(forty), 18 * y.price) && y.price > 0, [forecast(full), forecast(forty), y.price]];
});
tryCase('a full stand says nothing more, whether no count was given or the planned one', () => {
  const typed = record(sown, ID, 'field', { date: IN, plants: 60 });
  return [eng(full).setOut(planting(full, ID)) === null && !('plants' in line(full)) && !('plants' in line(typed)) && eng(forty).setOut(planting(forty, ID)) === 40, line(typed)];
});
tryCase('none set out is a count: nothing is forecast, its bed stays booked, and it isn’t listed as a crop with no yield set', () => {
  const none = record(sown, ID, 'field', { date: IN, plants: 0 }), m = F.build(eng(none), { year: 2027 });
  return [eng(none).setOut(planting(none, ID)) === 0 && units(none, ID) === 0 && facts(none, ID) === facts(full, ID) && !m.unset.some(x => x.p.id === ID), m.unset.map(x => x.p.id)];
});
tryCase('refused: a part of a plant, less than none, words, and a count for another job or for seed sown in the ground', () => {
  const direct = FARM.plantings.find(p => { const s = SL.sowing(eng(FARM), p); return s && s.kind === 'field' && s.unit === 'seeds'; });
  const said = [2.5, -1, 'many', NaN].map(plants => refused(() => record(sown, ID, 'field', { date: IN, plants })));
  said.push(refused(() => record(FARM, ID, 'sow', { date: '2027-03-17', plants: 40 })), refused(() => record(FARM, direct.id, 'field', { date: direct.date, plants: 40 })));
  return [said.every(Boolean) && W.canCount(eng(sown), planting(sown, ID)) && !W.canCount(eng(FARM), direct), said];
});
tryCase('a crop counted by the foot keeps its yield whatever went in', () => {
  const e = eng(FARM), p = FARM.plantings.find(q => { const r = e.calc(q), y = r && e.yieldOf(q, r); return y && y.basis === 'ft' && y.units > 0 && W.canCount(e, q) && !(q.done || {}).field; });
  if (!p) return [false, 'no such planting'];
  const some = record(FARM, p.id, 'field', { date: E.d2s(e.calc(p).planned), plants: 1 });
  return [eng(some).setOut(planting(some, p.id)) === 1 && near(units(some, p.id), units(FARM, p.id)), [p.id, units(some, p.id)]];
});
tryCase('none set out forecasts nothing in any crop, by the foot too, and it isn’t listed as a crop with no yield set', () => {
  const e = eng(FARM), of = basis => FARM.plantings.find(q => { const r = e.calc(q), y = r && e.yieldOf(q, r); return y && y.basis === basis && y.units > 0 && W.canCount(e, q) && !(q.done || {}).field; });
  const list = ['ft', 'plant', 'container'].map(of).filter(Boolean), none = list.map(p => { const plan = record(FARM, p.id, 'field', { date: E.d2s(e.calc(p).planned), plants: 0 }); return [p.id, units(plan, p.id), F.build(eng(plan), { year: 2027 }).unset.some(u => u.p.id === p.id)]; });
  return [list.length > 1 && none.every(([, n, unset]) => n === 0 && !unset), none];
});
tryCase('plugs put in later: the count goes up and the day it went in stays, and back at 60 it is a full stand', () => {
  const more = recount(forty, ID, 52, '2027-04-20'), whole = recount(more, ID, 60, '2027-04-22');
  return [near(units(more, ID), 46.8) && planting(more, ID).done.field === IN && facts(more, ID) === facts(forty, ID) && near(units(whole, ID), 54) && eng(whole).setOut(planting(whole, ID)) === null && line(more).at === line(forty).at, line(more)];
});
tryCase('a planting put in late keeps the push that came with it when its count is put right', () => {
  const late = record(FARM, ID, 'sow', { date: '2027-03-22' }), out = record(late, ID, 'field', { date: planting(late, ID).date, plants: 40 }), right = recount(out, ID, 41, '2027-04-25');
  return [planting(late, ID).date !== FARM.plantings.find(p => p.id === ID).date && JSON.stringify(W.pushed(planting(right, ID), 'sow')) === JSON.stringify(W.pushed(planting(out, ID), 'sow')) && back(back(right, ID, 'field', '2027-04-25'), ID, 'sow', '2027-04-25').plantings.find(p => p.id === ID).date === planting(FARM, ID).date, planting(late, ID).date];
});
tryCase('a count can’t be put right where nothing went in yet', () => [!!refused(() => recount(sown, ID, 40, IN)), '']);
tryCase('an older record with no line of its own can still be given its count', () => {
  const p = { ...planting(FARM, ID), done: { field: IN } }, old = { ...FARM, plantings: FARM.plantings.map(q => (q.id === ID ? p : q)) }, now = recount(old, ID, 40, '2027-04-20');
  return [near(units(old, ID), 54) && near(units(now, ID), 36) && planting(now, ID).done.field === IN, planting(now, ID).workflow];
});
tryCase('taken back, the count goes with the record, and planted out again it is a full stand', () => {
  const gone = back(recount(forty, ID, 30, '2027-04-20'), ID, 'field', '2027-04-21'), again = record(gone, ID, 'field', { date: IN }, ctx('2027-04-21'));
  return [eng(gone).setOut(planting(gone, ID)) === null && near(units(gone, ID), 54) && near(units(again, ID), 54), [units(gone, ID), units(again, ID)]];
});
tryCase('two plantings of one job each keep a count of their own', () => {
  const e = eng(FARM), two = FARM.plantings.filter(p => W.canCount(e, p) && !(p.done || {}).field && e.yieldOf(p).basis === 'plant' && e.yieldOf(p).units > 0 && e.calc(p).plants > 12).slice(0, 2), day = two.map(p => E.d2s(e.calc(p).planned)).sort()[1];
  const { ops, failed } = R.jobs(e, FARM.seedInventory, [{ id: two[0].id, kind: 'field', plants: 10 }, { id: two[1].id, kind: 'field' }], R.jobWork(e, { date: day, follow: false }), { ctx: ctx(day), label: p => p.id });
  const out = { ...FARM, plantings: FARM.plantings.map(p => (ops.find(op => op.after.id === p.id) || { after: p }).after) };
  return [!failed.length && eng(out).setOut(planting(out, two[0].id)) === 10 && eng(out).setOut(planting(out, two[1].id)) === null, [failed, two.map(p => p.id)]];
});
tryCase('the count goes through a backup and back, and the plan’s guard finds nothing wrong with it', () => {
  const plan = JSON.parse(JSON.stringify(forty)), found = Shape.check(plan).filter(x => JSON.stringify(x).includes('workflow'));
  return [eng(plan).setOut(planting(plan, ID)) === 40 && !found.length, found];
});
tryCase('one device sets out 40 while the other changes another planting: both stand', () => {
  const other = FARM.plantings.find(p => p.id !== ID && !p.done && !p.notes), theirs = { ...sown, plantings: sown.plantings.map(p => (p.id === other.id ? { ...p, notes: 'by the door' } : p)) };
  const { plan } = M.merge(sown, forty, theirs);
  return [eng(plan).setOut(planting(plan, ID)) === 40 && planting(plan, other.id).notes === 'by the door', ''];
});
tryCase('a count put right on one device stands over the record the other still holds, whichever joins', () => {
  const right = recount(forty, ID, 52, '2027-04-20'), a = M.merge(forty, right, forty).plan, b = M.merge(forty, forty, right).plan;
  return [eng(a).setOut(planting(a, ID)) === 52 && eng(b).setOut(planting(b, ID)) === 52 && planting(a, ID).done.field === IN, ''];
});
tryCase('two devices with two counts: one stands whole, and the grower is told', () => {
  const { plan, report } = M.merge(sown, forty, record(sown, ID, 'field', { date: IN, plants: 45 })), told = JSON.stringify(report.items);
  return [eng(plan).setOut(planting(plan, ID)) === 45 && planting(plan, ID).workflow.history.filter(x => x.kind === 'field').length === 1 && told.includes('recorded-twice'), told.slice(0, 300)];
});

// Willow Tide on two towers, one of them recorded by itself first
const A1 = 'p0148', A2 = 'p0155', SOW = '2027-03-29', held = plan => plan.seedInventory.lots.filter(l => l.key === 'v:' + planting(FARM, A1).varietyId && l.deleted !== true).reduce((k, l) => k + l.quantity, 0);
const kind = SL.sowing(eng(FARM), planting(FARM, A1)).kind, one = record(FARM, A1, kind, { date: SOW }, ctx(SOW, '13:00:00')), both = record(one, A2, kind, { date: SOW }, ctx(SOW, '15:00:00'));
const items = [A1, A2].map(id => ({ id, kind })), presses = plan => W.presses(eng(plan), items);
tryCase('two towers sown at two times are two recordings, each with its place; in one press they are one', () => {
  const c = ctx(SOW), together = record(record(FARM, A1, kind, { date: SOW }, c), A2, kind, { date: SOW }, c);
  return [presses(both).length === 2 && presses(both).map(x => x.items.map(i => i.id).join()).join('|') === `${A1}|${A2}` && presses(together).length === 1 && presses(together)[0].items.length === 2, presses(both)];
});
tryCase('older records with no moment are not taken to be one press', () => {
  const bare = { ...both, plantings: both.plantings.map(p => ([A1, A2].includes(p.id) ? { ...p, workflow: { ...p.workflow, history: p.workflow.history.map(({ at, ...x }) => x) } } : p)) };
  return [presses(bare).length === 2, presses(bare)];
});
tryCase('A2 taken back alone: 49 seeds return and A1 stands; A1 alone the same; both, all 98', () => {
  const only2 = back(both, A2, kind, SOW), only1 = back(both, A1, kind, SOW), all = back(only2, A1, kind, SOW);
  return [held(FARM) === 2500 && held(both) === 2402 && held(only2) === 2451 && held(only1) === 2451 && held(all) === 2500 && !!planting(only2, A1).done && !(planting(only2, A2).done || {})[kind] && !!planting(only1, A2).done, [held(FARM), held(both), held(only2), held(only1), held(all)]];
});
finished = true;
