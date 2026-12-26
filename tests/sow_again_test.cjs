'use strict';
/* A tray sown again where too little came up (js/seedlib.js sowAgain), with no browser: the seed it takes, what it leaves alone, taking it
 * back, and two devices joined (js/merge.js). Every subject is found on the plan given.
 * usage: node sow_again_test.cjs <app-dir> <plan.json> <inventory.json>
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
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), W = req('week.js'), M = req('merge.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), FARM = raw.format ? IO.unpack(raw) : IO.split(raw).core;
if (!FARM.seedInventory) FARM.seedInventory = JSON.parse(fs.readFileSync(stockFile, 'utf8'));
const eng = plan => E.create(plan, Lib), planting = (plan, id) => plan.plantings.find(p => p.id === id), lot = (plan, id) => plan.seedInventory.lots.find(l => l.id === id).quantity;
let n = 0;
const ctx = (today, tag = 'x') => ({ now: `${today}T1${tag === 'mine' ? 1 : 2}:00:${String(n % 60).padStart(2, '0')}.000Z`, today, year: +today.slice(0, 4), name: '', uid: () => `${tag}${++n}` });
const kept = (plan, r) => ({ ...plan, plantings: plan.plantings.map(p => (p.id === r.planting.id ? r.planting : p)), ...(r.inventory ? { seedInventory: r.inventory } : {}) });
const again = (plan, id, date, quantity, tag) => kept(plan, SL.sowAgain(eng(plan), plan.seedInventory, planting(plan, id), { date, quantity }, ctx(date, tag)));
const back = (plan, id, batch, date, tag) => kept(plan, SL.takeBackAgain(eng(plan), plan.seedInventory, planting(plan, id), batch, ctx(date, tag)));
const refused = run => { try { run(); return ''; } catch (e) { return e.message; } };
const later = (day, by) => E.d2s(E.addDays(E.s2d(day), by));

// a tray sowing of counted seed with some to spare in one lot, sown on its day
const e0 = eng(FARM);
const pick = FARM.plantings.map(p => ({ p, s: SL.sowing(e0, p) })).filter(x => x.s && x.s.kind === 'sow' && !x.p.liveTray && x.s.stockUnit === 'seeds' && x.s.estimate > 0 && !x.s.sown)
  .map(x => ({ ...x, lots: SL.lotsToUse(FARM.seedInventory, x.s.key, 'seeds') })).find(x => x.lots.length === 1 && x.lots[0].quantity >= x.s.estimate + 40);
if (!pick) { results.push({ name: 'the plan has a tray sowing with seed to spare', ok: false }); finished = true; process.exit(0); }
const ID = pick.p.id, DAY = E.d2s(pick.s.planned), LATER = later(DAY, 8), LOT = pick.lots[0].id, HELD = pick.lots[0].quantity, NEED = pick.s.estimate;
const sown = kept(FARM, W.record(e0, FARM.seedInventory, pick.p, 'sow', { date: DAY }, ctx(DAY)));
const facts = plan => { const r = eng(plan).calc(planting(plan, ID)), e = eng(plan); return JSON.stringify([r.sow, r.field, r.first, r.plants, r.cells, r.trays, r.seeds, e.potUpDate(r), planting(plan, ID).done, planting(plan, ID).date]); };

tryCase('ten more seeds come off the lot and count as used; the sowing day, the plants and every later date stay', () => {
  const plan = again(sown, ID, LATER, 10), p = planting(plan, ID), row = SL.sownAgain(p);
  return [lot(plan, LOT) === HELD - NEED - 10 && SL.seedUsed(p, 'seeds') === NEED + 10 && facts(plan) === facts(sown) && row.length === 1 && row[0].date === LATER && row[0].quantity === 10, [lot(plan, LOT), HELD, NEED, SL.seedUsed(p, 'seeds'), row]];
});
tryCase('more than the lot holds: it stops at zero and the rest is kept as seed from no counted lot', () => {
  const left = HELD - NEED, plan = again(sown, ID, LATER, left + 5), uses = planting(plan, ID).workflow.seedUse;
  return [lot(plan, LOT) === 0 && uses.filter(u => u.untracked).reduce((k, u) => k + u.quantity, 0) === 5 && SL.sownAgain(planting(plan, ID))[0].quantity === left + 5, uses];
});
tryCase('taken back, its seed is on the lot again and the first sowing stands', () => {
  const plan = again(sown, ID, LATER, 10), undone = back(plan, ID, SL.sownAgain(planting(plan, ID))[0].batchId, LATER);
  return [lot(undone, LOT) === HELD - NEED && !SL.sownAgain(planting(undone, ID)).length && SL.seedUsed(planting(undone, ID), 'seeds') === NEED && planting(undone, ID).done.sow === DAY, lot(undone, LOT)];
});
tryCase('refused: before the first sowing is recorded, before its day, on a day to come, for no seed, and once planted out', () => {
  const out = kept(sown, W.record(eng(sown), sown.seedInventory, planting(sown, ID), 'field', { date: planting(sown, ID).date }, ctx(planting(sown, ID).date))), go = (plan, date, q, today = date) => refused(() => SL.sowAgain(eng(plan), plan.seedInventory, planting(plan, ID), { date, quantity: q }, ctx(today)));
  const said = [go(FARM, LATER, 5), go(sown, later(DAY, -1), 5), go(sown, LATER, 5, DAY), go(sown, LATER, 0), go(sown, LATER, ''), go(sown, LATER, 2.5), go(out, later(planting(sown, ID).date, 1), 5)];
  return [said.every(Boolean), said];
});
tryCase('the first sowing is not taken back from under it', () => {
  const plan = again(sown, ID, LATER, 10);
  return [/first/.test(refused(() => SL.takeBackSowing(eng(plan), plan.seedInventory, planting(plan, ID), ctx(LATER)))), ''];
});
tryCase('sown again on the phone and on the laptop before either was saved: both stand, and the lot is short by both, whichever came first', () => {
  const m = again(sown, ID, LATER, 10, 'mine'), t = again(sown, ID, LATER, 6, 'theirs');
  return [[M.merge(sown, m, t), M.merge(sown, t, m)].every(r => r.ok && lot(r.plan, LOT) === HELD - NEED - 16 && SL.sownAgain(planting(r.plan, ID)).length === 2 && SL.seedUsed(planting(r.plan, ID), 'seeds') === NEED + 16 && !r.report.items.length), [M.merge(sown, m, t).why, M.merge(sown, m, t).report]];
});
tryCase('one device takes it back while the other changes something else: the seed goes back once', () => {
  const s = again(sown, ID, LATER, 10), m = back(s, ID, SL.sownAgain(planting(s, ID))[0].batchId, LATER, 'mine'), t = { ...s, plantings: s.plantings.map(p => (p.id === ID ? { ...p, note: 'kept' } : p)) };
  return [[M.merge(s, m, t), M.merge(s, t, m), M.merge(s, m, back(s, ID, SL.sownAgain(planting(s, ID))[0].batchId, LATER, 'theirs'))].every(r => r.ok && lot(r.plan, LOT) === HELD - NEED && !SL.sownAgain(planting(r.plan, ID)).length), [M.merge(s, m, t).why, lot(M.merge(s, m, t).plan || s, LOT)]];
});
tryCase('taken back after a send whose answer was lost, on either device: it stays taken back and its seed is on the lot, whichever came first', () => {
  const sent = again(sown, ID, LATER, 10, 'mine'), other = plan => ({ ...plan, plantings: plan.plantings.map(p => (p.id === ID ? { ...p, note: 'kept' } : p)) }), undone = back(sent, ID, SL.sownAgain(planting(sent, ID))[0].batchId, LATER, 'theirs');
  const loose = again(sown, ID, LATER, HELD - NEED + 5, 'mine'), looseBack = back(loose, ID, SL.sownAgain(planting(loose, ID))[0].batchId, LATER, 'theirs');
  const got = [[sent, undone], [undone, sent], [undone, other(sent)], [other(sent), undone], [loose, looseBack], [looseBack, other(loose)]].map(([m, t]) => M.merge(sown, m, t));
  return [got.every(r => r.ok && lot(r.plan, LOT) === HELD - NEED && !SL.sownAgain(planting(r.plan, ID)).length && SL.seedUsed(planting(r.plan, ID), 'seeds') === NEED && !r.report.items.length), got.map(r => [r.why, r.plan && lot(r.plan, LOT), r.plan && SL.sownAgain(planting(r.plan, ID)), r.report && r.report.items])];
});
tryCase('a take-back undone stands again, though the other device still has it taken back', () => {
  const s = again(sown, ID, LATER, 10), t0 = back(s, ID, SL.sownAgain(planting(s, ID))[0].batchId, LATER), t = { ...t0, plantings: t0.plantings.map(p => (p.id === ID ? { ...p, note: 'kept' } : p)) }, got = [M.merge(t0, s, t), M.merge(t0, t, s)];
  return [got.every(r => r.ok && lot(r.plan, LOT) === HELD - NEED - 10 && SL.sownAgain(planting(r.plan, ID)).length === 1 && planting(r.plan, ID).note === 'kept'), got.map(r => [r.why, r.report])];
});
const noted = (plan, note) => ({ ...plan, plantings: plan.plantings.map(p => (p.id === ID ? { ...p, note } : p)) });
const unsow = plan => kept(plan, W.takeBack(eng(plan), plan.seedInventory, planting(plan, ID), 'sow', ctx(LATER)));   // the first sowing taken back
tryCase('taken back after its lot was deleted, on one device or on both: the seed is on no lot, and the two plans still join', () => {
  const sent = again(sown, ID, LATER, 10), drop = plan => ({ ...plan, seedInventory: SL.deleteLot(plan.seedInventory, LOT, ctx(LATER)) }), undo = plan => back(plan, ID, SL.sownAgain(planting(sent, ID))[0].batchId, LATER), gone = undo(drop(sent)), first = unsow(drop(sown));
  const got = [[gone, noted(gone, 'a'), noted(gone, 'b')], [sent, gone, noted(sent, 'b')], [sent, noted(sent, 'a'), gone], [sown, gone, noted(sown, 'b')], [sown, noted(sown, 'a'), gone], [sent, gone, undo(sent)], [sent, undo(sent), gone], [first, noted(first, 'a'), noted(first, 'b')]].map(x => M.merge(...x));
  return [got.every(r => r.ok && !SL.sownAgain(planting(r.plan, ID)).length && M.merge(r.plan, noted(r.plan, 'c'), noted(r.plan, 'd')).ok), got.map(r => r.why)];
});
tryCase('taken back after its lot was deleted, where the other device drew on that lot and so keeps it, whether or not it took the planting out: the join is refused, not left short', () => {
  const sent = again(sown, ID, LATER, 10), drop = plan => ({ ...plan, seedInventory: SL.deleteLot(plan.seedInventory, LOT, ctx(LATER)) }), gone = back(drop(sent), ID, SL.sownAgain(planting(sent, ID))[0].batchId, LATER), more = again(sent, ID, LATER, 5, 'mine');
  const one = unsow(drop(sown)), recount = plan => ({ ...plan, seedInventory: SL.updateLot(plan.seedInventory, LOT, { quantity: 50 }, 'count', ctx(LATER, 'mine')) });
  const away = recount({ ...sent, plantings: sent.plantings.filter(p => p.id !== ID) });   // the planting taken out, its seed left used
  const got = [[sent, gone, more], [sent, more, gone], [sent, gone, recount(sent)], [sown, one, recount(sown)], [sown, recount(sown), one], [sent, away, gone], [sent, gone, away], [sown, away, gone], [sown, gone, away]].map(x => M.merge(...x));
  return [got.every(r => !r.ok && /does not add up/.test(r.why)), got.map(r => [r.why, r.plan && lot(r.plan, LOT)])];
});
tryCase('undone on one device, taken back on the other: gone, its seed on the lot once', () => {
  const sent = again(sown, ID, LATER, 10), undone = noted(sown, 'undone'), taken = back(sent, ID, SL.sownAgain(planting(sent, ID))[0].batchId, LATER);
  const got = [[undone, taken], [taken, undone]].map(([m, t]) => M.merge(sent, m, t));
  return [got.every(r => r.ok && lot(r.plan, LOT) === HELD - NEED && !SL.sownAgain(planting(r.plan, ID)).length && planting(r.plan, ID).note === 'undone' && M.merge(r.plan, noted(r.plan, 'c'), noted(r.plan, 'd')).ok), got.map(r => [r.why, r.plan && lot(r.plan, LOT)])];
});
tryCase('the first sowing taken back on one device and sown again on the other: the seed of both follows its own record, and it is all to sow again', () => {
  const m = again(sown, ID, LATER, 10, 'mine'), t = kept(sown, W.takeBack(eng(sown), sown.seedInventory, planting(sown, ID), 'sow', ctx(LATER, 'theirs')));
  return [[M.merge(sown, m, t), M.merge(sown, t, m)].every(r => r.ok && !(planting(r.plan, ID).done || {}).sow && lot(r.plan, LOT) === HELD - 10 && SL.sowing(eng(r.plan), planting(r.plan, ID)).estimate === NEED), [M.merge(sown, m, t).why, M.merge(sown, t, m).why]];
});
tryCase('sown again on a device that also took out another planting, which the other device changed: nothing is said of seed sown on the planting taken out', () => {
  const other = sown.plantings.find(p => p.id !== ID && !p.done), m = again({ ...sown, plantings: sown.plantings.filter(p => p !== other) }, ID, LATER, 10, 'mine'), t = { ...sown, plantings: sown.plantings.map(p => (p === other ? { ...p, note: 'kept' } : p)) };
  const r = M.merge(sown, m, t);
  return [r.ok && lot(r.plan, LOT) === HELD - NEED - 10 && r.report.items.some(x => x.kind === 'kept') && !r.report.items.some(x => x.kind === 'sowing-of-removed-planting'), [r.why, r.report]];
});
const old = { ...FARM, plantings: FARM.plantings.map(p => (p.id === ID ? { ...p, done: { ...p.done, sow: DAY } } : p)) };   // marked sown with no word of its seed, as an older record is
const season = plan => { const rows = SL.required(eng(plan), { today: LATER }).rows.filter(r => r.key === `${pick.s.key}|${pick.s.unit}`); return [rows.reduce((k, r) => k + r.total, 0), rows.reduce((k, r) => k + r.used, 0)]; };
const rowOf = (plan, today) => SL.sownRows(eng(plan), today).find(r => r.ids.has(ID));
tryCase('a sowing whose seed was never recorded still counts the plan\'s own amount for the season, with the ten more on top', () => {
  const was = season(old), is = season(again(old, ID, LATER, 10)), full = [season(sown), season(again(sown, ID, LATER, 10))];
  return [is[0] === was[0] + 10 && is[1] === was[1] + 10 && full[1][0] === full[0][0] + 10 && full[1][1] === full[0][1] + 10, [was, is, full]];
});
tryCase('the list under Sow more: the first sowing\'s seed, less what was sown again, whether it was recorded or not', () => {
  const said = [rowOf(sown, LATER), rowOf(again(sown, ID, LATER, 10), LATER), rowOf(old, LATER), rowOf(again(old, ID, LATER, 10), LATER)];
  return [said.every(r => r.can && r.seeds === said[0].seeds) && said[1].again[0].quantity === 10 && said[0].seeds >= NEED, said.map(r => [r.seeds, r.can, r.again])];
});
tryCase('what was sown again can always be taken back: late to plant out, planted out, failed, or its first sowing taken back on another device', () => {
  const plan = again(sown, ID, LATER, 10), out = E.d2s(eng(plan).calc(planting(plan, ID)).field), late = later(out, 1), change = f => ({ ...plan, plantings: plan.plantings.map(p => (p.id === ID ? f(p) : p)) });
  const plans = [plan, kept(plan, W.record(eng(plan), plan.seedInventory, planting(plan, ID), 'field', { date: out }, ctx(late))), change(p => ({ ...p, workflow: { ...p.workflow, outcome: 'failed' } })), change(p => ({ ...p, done: {} }))];
  const rows = plans.map(x => rowOf(x, late));
  return [rows.every((r, k) => r && !r.can && r.why && r.again.length === 1 && lot(back(plans[k], ID, r.again[0].batchId, late), LOT) === HELD - NEED) && !rowOf(sown, late), rows.map(r => r && [r.why, r.can, r.again])];
});
finished = true;
