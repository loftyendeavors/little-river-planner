'use strict';
/* A harvest recorded for a planting with nothing ticked (js/engine.js harvestedOn), with no browser: its earlier jobs, its seed, the plantings
 * beside it, and a sowing that was skipped. Every subject is found on the plan given.
 * usage: node picked_sown_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const results = []; let finished = false;
const tryCase = (name, run) => { try { const [ok, detail] = run(); results.push({ name, ok: !!ok, detail }); } catch (e) { results.push({ name, ok: false, detail: String(e && e.stack || e).slice(0, 500) }); } };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end' });
  console.log(JSON.stringify({ passed: results.filter(r => r.ok).length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), W = req('week.js'), S = req('succession.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), FARM = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const year = +FARM.settings.year, eng = plan => E.create(plan, Lib), e0 = eng(FARM), iso = d => E.d2s(d);
const picked = (plan, p, ...days) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), harvestEntries: [...((plan.lrfNext || {}).harvestEntries || []),
  ...days.map((date, i) => ({ id: `pick-${p.id}-${i}`, plantingId: p.id, cropId: p.cropId, date, name: 'Test', unit: 'lb', thing: '', marketable: 8, culls: 0 }))] } });
const open = (e, id) => W.steps(e, e.planting(id)).filter(s => !s.done && !s.passed && !s.skipped).map(s => s.kind);
const had = new Set(((FARM.lrfNext || {}).harvestEntries || []).map(x => x.plantingId));
const fresh = FARM.plantings.map(p => ({ p, r: e0.calc(p), s: SL.sowing(e0, p) })).filter(x => x.r && x.s && !x.s.sown && !x.s.begun && !x.s.failed && !had.has(x.p.id) && !x.p.tasks
  && x.r.harvestDays > 0 && x.r.b.active !== false && x.r.g.active !== false && x.r.first.getFullYear() === year && x.r.field.getFullYear() === year && x.s.estimate > 0);
const kinds = x => W.steps(e0, x.p).map(s => s.kind);
const raised = fresh.find(x => ['sow', 'potup', 'harden', 'field'].every(k => kinds(x).includes(k)) && x.s.unit === 'seeds'), house = fresh.find(x => kinds(x).includes('sow') && kinds(x).includes('out'));
const direct = fresh.find(x => x.s.kind === 'field' && x.s.unit === 'seeds'), crate = fresh.find(x => kinds(x).includes('move'));
const toSow = (e, x) => { const row = SL.required(e, { today: `${year}-01-01` }).rows.find(r => r.key === x.s.key + '|' + x.s.unit); return row ? { toSow: row.toSow, used: row.used, total: row.total, waiting: row.waiting } : null; };
const near = (a, b) => Math.abs(a - b) < 1e-6;

tryCase('the plan has a transplant that is potted up, one in a house, a direct sowing and a crate to test with', () => [raised && house && direct && crate, [!!raised, !!house, !!direct, !!crate]]);
if (!raised || !house || !direct || !crate) { finished = true; process.exit(0); }

tryCase('picked with nothing ticked, its sowing, potting up, hardening off and planting out are no longer to do, and no day is made up for them', () => {
  const e = eng(picked(FARM, raised.p, iso(raised.r.first))), all = W.steps(e, e.planting(raised.p.id)), was = open(e0, raised.p.id);
  return [['sow', 'potup', 'harden', 'field'].every(k => was.includes(k)) && !open(e, raised.p.id).length && all.every(s => s.done === null && s.late === null) && !e.planting(raised.p.id).done, [was, all]];
});
tryCase('none of them is among the lines of the list as work to do', () => {
  const lines = e => W.lines(e, e.plan, year).filter(l => l.section !== 'out' && l.open.some(m => m.p.id === raised.p.id)).length;
  return [lines(e0) === 3 && lines(eng(picked(FARM, raised.p, iso(raised.r.first)))) === 0, lines(e0)];
});
tryCase('a direct sowing that was picked is sown', () => {
  const e = eng(picked(FARM, direct.p, iso(direct.r.first)));
  return [open(e0, direct.p.id).includes('field') && !open(e, direct.p.id).includes('field') && SL.sowing(e, direct.p).sown && !SL.sowing(e, direct.p).done, open(e, direct.p.id)];
});
tryCase('pulling out, and moving crates out, are still to do after a pick', () => {
  const a = open(eng(picked(FARM, house.p, iso(house.r.first))), house.p.id), b = open(eng(picked(FARM, crate.p, iso(crate.r.first))), crate.p.id);
  return [a.join() === 'out' && b.includes('move') && !b.includes('field'), [a, b]];
});
tryCase('its seed is no longer still to sow, and counts as used for the season as the plan has it', () => {
  const a = toSow(e0, raised), b = toSow(eng(picked(FARM, raised.p, iso(raised.r.first))), raised), n = raised.s.amount;
  return [near(a.toSow - b.toSow, n) && near(b.used - a.used, n) && near(a.total, b.total) && a.waiting - b.waiting === 1, [a, b, n]];
});
tryCase('Successions no longer holds seed back for it', () => {
  const stock = { [raised.s.key + '|seeds']: { onHand: 1e6, onOrder: 0, lots: 1 } }, held = e => S.seedStockFor(e, raised.p, raised.r, stock, year).committed;
  const a = held(e0), b = held(eng(picked(FARM, raised.p, iso(raised.r.first))));
  return [Math.abs(a - b - raised.s.amount) <= 1, [a, b, raised.s.amount]];
});
tryCase('the plantings beside it, the same variety on the same day too, stay as they were', () => {
  const e = eng(picked(FARM, raised.p, iso(raised.r.first))), off = FARM.plantings.filter(p => p.id !== raised.p.id && open(e0, p.id).join() !== open(e, p.id).join());
  return [!off.length, off.map(p => p.id)];
});
tryCase('no planting moves, changes its yield or takes other ground', () => {
  const e = eng(picked(FARM, raised.p, iso(raised.r.first))), say = (x, p) => { const r = x.calc(x.planting(p.id)); return r && JSON.stringify([+r.sow, +r.field, +r.first, +r.last, +x.occupancyThrough(p, r), (x.yieldOf(x.planting(p.id), r) || {}).units]); };
  const off = FARM.plantings.filter(p => say(e0, p) !== say(e, p));
  return [!off.length, off.slice(0, 3).map(p => p.id)];
});
tryCase('a potting up put off to the day hardening starts closes with the rest once it is picked', () => {
  const p = W.delay(e0, raised.p, 'potup', iso(W.step(e0, raised.p, 'harden').planned)).planting, plan = { ...FARM, plantings: FARM.plantings.map(x => (x.id === p.id ? p : x)) }, a = open(eng(plan), p.id), b = open(eng(picked(plan, p, iso(raised.r.first))), p.id);
  return [a.includes('potup') && !!W.step(eng(plan), p, 'potup').delayedFrom && !b.length, [a, b]];
});
tryCase('a sowing that was skipped and picked after all was sown', () => {
  const p = { ...raised.p, tasks: { skip: { sow: iso(raised.r.plannedSow) } } }, plan = { ...FARM, plantings: FARM.plantings.map(x => (x.id === p.id ? p : x)) }, a = eng(plan), b = eng(picked(plan, p, iso(raised.r.first)));
  return [a.skippedStart(p) && !b.skippedStart(p) && SL.sowing(b, p).sown && !open(b, p.id).length && !W.steps(b, p).some(s => s.skipped) && toSow(b, raised).used > toSow(a, raised).used, [a.skippedStart(p), b.skippedStart(p)]];
});
tryCase('of several pickings the first is the one its sowing came before, and a planting never picked has none', () => {
  const [a, b, c] = [3, 0, 7].map(n => iso(E.addDays(raised.r.first, n))), e = eng(picked(FARM, raised.p, a, b, c));
  return [e.harvestedOn(raised.p) === b && e.harvestedOn(direct.p) === null, e.harvestedOn(raised.p)];
});
finished = true;
