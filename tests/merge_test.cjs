'use strict';
// Two copies of one plan joined, record by record (js/merge.js), without a browser.
// Every edit below is made with the planner's own functions (the week's record and take back, the seed library's lots), on
// the made-up farm, by one of two made-up devices: "mine" (this device) and "theirs" (the one that reached the cloud first).
//   1. the rules, one case each: by shape, the exceptions, a recording as one unit, seed on hand
//   2. the five tests a joined plan must pass, each fed a plan that breaks it
//   3. the farm holds no list of records that the merge does not know how to join
//   4. some 500 pairs of made-up runs of edits, held to six properties
// usage: node merge_test.cjs <app-dir> <plan.json: a backup's> <inventory.json>      env LRF_PAIRS=40 for fewer pairs (the deliberate faults use it)
const path = require('path'), fs = require('fs');
const [APP, PLAN, STOCK] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String(e && e.stack || e).split('\n').slice(0, 4).join(' | '); process.exit(1); });
process.on('exit', () => { if (!finished) { results.push(`FAIL (the test stopped before its end) ${stopped}`); fail.push('(the test stopped before its end)'); } console.log(results.join('\n')); console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail })); });
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`); if (!ok) fail.push(name); };
/** A case that throws is one failed line, by its name, and the rest still run. */
const tryCase = (name, run) => { try { const out = run(); check(name, out === true || (Array.isArray(out) && out[0] === true), Array.isArray(out) ? out[1] : out); } catch (e) { check(name, false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
global.window = global;
const E = require(path.join(APP, 'js/engine.js')), IO = require(path.join(APP, 'js/planio.js'));
const L = require(path.join(APP, 'js/library.js')), Lib = global.LRFLibrary || L; require(path.join(APP, 'js/guide.js'));
const F = require(path.join(APP, 'js/forecast.js')), SL = require(path.join(APP, 'js/seedlib.js')), W = require(path.join(APP, 'js/week.js'));
const M = require(path.join(APP, 'js/merge.js')), TR = require(path.join(APP, 'js/trays.js'));
const clone = x => JSON.parse(JSON.stringify(x));
const split = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8')));
const FARM = Object.freeze({ ...split.core, seedInventory: JSON.parse(fs.readFileSync(STOCK, 'utf8')) });

// ── the two devices, and the edits they make ──
/** A device: its own clock and its own ids, so that nothing two devices make is alike by chance and every run is the same run. */
function device(name, hour) {
  let n = 0, tick = 0;
  return { name, uid: () => `${name}-${(++n).toString(36).padStart(4, '0')}`, now: () => new Date(Date.UTC(2027, 2, 1, hour, 0, tick++)).toISOString() };
}
const ctxOf = dev => ({ now: dev.now(), uid: dev.uid, year: 2027, name: '', today: '2027-12-31' });
const eng = plan => E.create(plan, Lib);
const planting = (plan, id) => plan.plantings.find(p => p.id === id);
const putPlanting = (plan, p) => ({ ...plan, plantings: plan.plantings.map(q => (q.id === p.id ? p : q)) });
const lot = (plan, id) => plan.seedInventory.lots.find(l => l.id === id);
const setP = (plan, id, change) => { const p = { ...planting(plan, id) }; for (const [k, v] of Object.entries(change)) { if (v === undefined) delete p[k]; else p[k] = v; } return putPlanting(plan, p); };
/** Record a job as the Tasks page does: the planting and the seed on hand change in one step. */
function record(plan, id, kind, date, dev, input = {}) {
  const r = W.record(eng(plan), plan.seedInventory, planting(plan, id), kind, { date, ...input }, ctxOf(dev));
  return { ...putPlanting(plan, r.planting), ...(r.inventory ? { seedInventory: r.inventory } : {}) };
}
function takeBack(plan, id, kind, dev) {
  const r = W.takeBack(eng(plan), plan.seedInventory, planting(plan, id), kind, ctxOf(dev));
  return { ...putPlanting(plan, r.planting), ...(r.inventory ? { seedInventory: r.inventory } : {}) };
}
const countLot = (plan, id, q, dev) => ({ ...plan, seedInventory: SL.updateLot(plan.seedInventory, id, { quantity: q }, 'count', ctxOf(dev)) || plan.seedInventory });
const addLot = (plan, key, q, dev) => ({ ...plan, seedInventory: SL.addLot(plan.seedInventory, { key, unit: 'seeds', quantity: q, status: 'usable' }, ctxOf(dev)) });
const draws = (plan, lotId) => plan.plantings.reduce((n, p) => n + ((p.workflow && p.workflow.seedUse) || []).reduce((m, u) => m + (u.lotId === lotId ? u.quantity : 0), 0), 0);
const loose = (plan, id) => ((planting(plan, id).workflow || {}).seedUse || []).filter(u => u.lotId == null).reduce((n, u) => n + u.quantity, 0);
const items = (r, kind) => r.report.items.filter(x => x.kind === kind);

// ── subjects, found on the farm and named nowhere ──
const e0 = eng(FARM);
const sowable = FARM.plantings.map(p => ({ p, s: SL.sowing(e0, p) })).filter(x => x.s && x.s.kind === 'sow' && !x.p.liveTray && x.s.stockUnit === 'seeds' && x.s.estimate > 0)
  .map(x => ({ id: x.p.id, key: x.s.key, need: x.s.estimate, planned: E.d2s(x.s.planned), lots: SL.lotsFor(FARM.seedInventory, x.s.key).filter(l => l.unit === 'seeds' && l.life === 'usable' && l.usable === true && Number(l.quantity) > 0) }))
  .filter(x => x.lots.length === 1 && x.planned.slice(0, 4) === '2027');
const byKey = new Map();
for (const x of sowable) byKey.set(x.key, [...(byKey.get(x.key) || []), x]);
// two sowings of one variety whose one lot covers both; and two whose lot covers either alone and not both
const ample = [...byKey.values()].find(v => v.length >= 3 && v[0].lots[0].quantity >= v[0].need + v[1].need + v[2].need);
const tight = [...byKey.values()].find(v => v.length >= 2 && v !== ample && v[0].lots[0].quantity >= Math.max(v[0].need, v[1].need) && v[0].lots[0].quantity < v[0].need + v[1].need);
check('the farm has three sowings of one variety that one lot covers, and two of another that its lot covers one at a time', !!ample && !!tight, { ample: !!ample, tight: !!tight });
if (!ample || !tight) { finished = true; process.exit(1); }
const [A1, A2, A3] = ample, [T1, T2] = tight, LOT = ample[0].lots[0].id, HELD = ample[0].lots[0].quantity, SMALL = tight[0].lots[0].id, SMALLQ = tight[0].lots[0].quantity;
const plain = FARM.plantings.filter(p => !p.liveTray && !p.bedLayout && !sowable.some(x => x.id === p.id)).slice(0, 6).map(p => p.id);
const [X1, X2] = plain;
const BED = FARM.beds.find(b => b.px), GARDEN = FARM.gardens.find(g => g.bedOrder && Array.isArray(g.bedOrder.ids)), TRAYS = FARM.liveTrayPlans.find(t => t.rows && t.rows.length >= 2);
const mine = () => device('mine', 9), theirs = () => device('theirs', 14);
const DAY = A1.planned;
const ok = r => r && r.ok === true;
const same = M.same;

// ───────────────────────────── 1. the rules ─────────────────────────────
// by shape
tryCase('a side that changed nothing changes nothing: the other side\'s plan comes back, the very one', () => {
  const t = setP(FARM, X1, { note: 'theirs' }), m = setP(FARM, X2, { note: 'mine' });
  const a = M.merge(FARM, FARM, t), b = M.merge(FARM, m, FARM), c = M.merge(FARM, FARM, FARM);
  return [ok(a) && a.plan === t && ok(b) && b.plan === m && ok(c) && c.plan === FARM && !a.report.items.length && !b.report.items.length, [a.ok, b.ok, c.ok]];
});
tryCase('the three plans given are never changed', () => {
  const s = clone(FARM), m = record(setP(clone(FARM), X1, { note: 'mine' }), A1.id, 'sow', DAY, mine()), t = record(setP(clone(FARM), X1, { note: 'theirs' }), A1.id, 'sow', DAY, theirs());
  const before = [s, m, t].map(x => JSON.stringify(x));
  M.merge(s, m, t);
  return [s, m, t].every((x, i) => JSON.stringify(x) === before[i]);
});
tryCase('different records changed on each side: both kept', () => {
  const r = M.merge(FARM, setP(FARM, X1, { note: 'mine' }), setP(FARM, X2, { note: 'theirs' }));
  return [ok(r) && planting(r.plan, X1).note === 'mine' && planting(r.plan, X2).note === 'theirs' && !r.report.items.length && r.plan.plantings.length === FARM.plantings.length, r.report];
});
tryCase('one record changed in different boxes: both kept', () => {
  const r = M.merge(FARM, setP(FARM, X1, { note: 'mine' }), setP(FARM, X1, { price: 7.25 }));
  return [ok(r) && planting(r.plan, X1).note === 'mine' && planting(r.plan, X1).price === 7.25 && !r.report.items.length, r.report];
});
tryCase('the same box changed to different values: the cloud\'s stands, and this device\'s value is in the report', () => {
  const r = M.merge(FARM, setP(FARM, X1, { note: 'mine' }), setP(FARM, X1, { note: 'theirs' })), said = items(r, 'same-box');
  return [ok(r) && planting(r.plan, X1).note === 'theirs' && said.length === 1 && said[0].mine === 'mine' && said[0].theirs === 'theirs' && said[0].path.join('.') === `plantings.#${X1}.note`, r.report];
});
tryCase('the same box changed to the same value: nothing to report', () => {
  const r = M.merge(FARM, setP(FARM, X1, { note: 'alike', price: 3 }), setP(FARM, X1, { note: 'alike' }));
  return [ok(r) && planting(r.plan, X1).note === 'alike' && planting(r.plan, X1).price === 3 && !r.report.items.length, r.report];
});
tryCase('a box emptied on one side and another filled on the other: both', () => {
  const s = setP(FARM, X1, { note: 'was here' }), r = M.merge(s, setP(s, X1, { note: undefined }), setP(s, X1, { price: 4 }));
  return [ok(r) && !('note' in planting(r.plan, X1)) && planting(r.plan, X1).price === 4 && !r.report.items.length, planting(r.plan || s, X1)];
});
tryCase('taken out on one side, untouched on the other: it goes', () => {
  const gone = { ...FARM, plantings: FARM.plantings.filter(p => p.id !== X1) };
  const a = M.merge(FARM, gone, setP(FARM, X2, { note: 't' })), b = M.merge(FARM, setP(FARM, X2, { note: 'm' }), gone);
  return [ok(a) && ok(b) && !planting(a.plan, X1) && !planting(b.plan, X1) && !a.report.items.length && !b.report.items.length, [a.report, b.report]];
});
tryCase('taken out on one side, changed on the other: it stays, as changed, and the report says so (both ways)', () => {
  const gone = { ...FARM, plantings: FARM.plantings.filter(p => p.id !== X1) }, changed = setP(FARM, X1, { note: 'still wanted' });
  const a = M.merge(FARM, gone, changed), b = M.merge(FARM, changed, gone);
  return [ok(a) && ok(b) && planting(a.plan, X1).note === 'still wanted' && planting(b.plan, X1).note === 'still wanted' && items(a, 'kept')[0].removedBy === 'mine' && items(b, 'kept')[0].removedBy === 'theirs' && items(a, 'kept')[0].id === X1, [a.report, b.report]];
});
tryCase('a record added on each side: both kept, the cloud\'s order first, then what this device added', () => {
  const add = (plan, id) => ({ ...plan, plantings: [...plan.plantings, { ...planting(FARM, X1), id }] });
  const r = M.merge(FARM, add(add(FARM, 'new-mine-1'), 'new-mine-2'), add(FARM, 'new-theirs'));
  return [ok(r) && r.plan.plantings.slice(-3).map(p => p.id).join() === 'new-theirs,new-mine-1,new-mine-2' && r.plan.plantings.length === FARM.plantings.length + 3, r.plan && r.plan.plantings.slice(-3).map(p => p.id)];
});
tryCase('a thing taken whole is never half from each side: a bed\'s place on the map', () => {
  const bed = (plan, px) => ({ ...plan, beds: plan.beds.map(b => (b.id === BED.id ? { ...b, px: { ...b.px, ...px } } : b)) });
  const both = M.merge(FARM, bed(FARM, { x: 11 }), bed(FARM, { rot: 45 })), one = M.merge(FARM, bed(FARM, { x: 11 }), setP(FARM, X1, { note: 't' }));
  const px = both.plan.beds.find(b => b.id === BED.id).px;
  return [ok(both) && px.rot === 45 && px.x === BED.px.x && items(both, 'same-box').length === 1 && ok(one) && one.plan.beds.find(b => b.id === BED.id).px.x === 11 && !one.report.items.length, [px, both.report]];
});
tryCase('a garden\'s ground is taken whole: its width changed here and its middle moved there are never joined half of each (#180)', () => {
  const G0 = FARM.gardens[0], ground = (plan, g) => ({ ...plan, gardens: plan.gardens.map(x => (x.id === G0.id ? { ...x, ground: { ...(x.ground || {}), ...g } } : x)) });
  const base = ground(FARM, { x: 100, y: 200, rot: 0, w: 12, l: 30 }), both = M.merge(base, ground(base, { w: 20 }), ground(base, { x: 140 })), one = M.merge(base, ground(base, { w: 20 }), base);
  const g = both.plan.gardens.find(x => x.id === G0.id).ground, g1 = one.plan.gardens.find(x => x.id === G0.id).ground;
  return [ok(both) && g.x === 140 && g.w === 12 && items(both, 'same-box').length === 1 && ok(one) && g1.w === 20 && g1.x === 100 && !one.report.items.length, [g, g1, both.report]];
});
// how the gardens stand on the Map (#1387)
const onMap = (plan, at, change) => ({ ...plan, gardens: plan.gardens.map((g, i) => (i === at ? { ...g, onMap: { ...g.onMap, ...change } } : g)) });
tryCase('a garden set beside another here and a second one turned there: both stand on both, and the ground, the zones and the feet are what they were (#1387)', () => {
  const start = onMap(onMap(FARM, 0, { x: 52, y: 159.6 }), 1, { x: 154, y: 159.6 }), r = M.merge(start, onMap(start, 0, { x: 905.2, y: 275.2 }), onMap(start, 1, { turned: true }));
  const bare = plan => ({ ...plan, gardens: plan.gardens.map(({ onMap: gone, ...g }) => g) }), [a, b] = r.plan.gardens;
  return [ok(r) && same(a.onMap, { x: 905.2, y: 275.2 }) && same(b.onMap, { x: 154, y: 159.6, turned: true }) && !r.report.items.length && same(bare(r.plan), bare(FARM)), [a.onMap, b.onMap, r.report]];
});
tryCase('one garden moved on the Map on both devices: one whole record stands, the cloud\'s, and it is reported once (#1387)', () => {
  const start = onMap(FARM, 0, { x: 52, y: 159.6, long: 64.2 }), r = M.merge(start, onMap(start, 0, { x: 905, long: 90 }), onMap(start, 0, { y: 275, turned: true })), g = r.plan.gardens[0];
  return [ok(r) && same(g.onMap, { x: 52, y: 275, long: 64.2, turned: true }) && items(r, 'same-box').length === 1 && r.report.items.length === 1 && r.report.items[0].path.join('.') === `gardens.#${g.id}.onMap`, [g.onMap, r.report]];
});
tryCase('a garden taken out here takes its place on the Map with it; a short name given there arrives (#1387)', () => {
  const start = onMap(FARM, 0, { x: 52, y: 44 }), id = FARM.varieties[0].id, r = M.merge(start, { ...start, gardens: start.gardens.slice(1) }, { ...start, varieties: start.varieties.map(v => (v.id === id ? { ...v, short: 'Tropea' } : v)) });
  return [ok(r) && !r.plan.gardens.some(g => g.id === FARM.gardens[0].id || g.onMap) && r.plan.varieties[0].short === 'Tropea' && !r.report.items.length, r.report];
});
tryCase('the farm\'s place set on both devices: one whole place stands, never one\'s north with the other\'s east, and it is reported once', () => {
  const at = place => ({ ...FARM, settings: { ...FARM.settings, place } }), start = at({ lat: 44, lon: -72, name: 'Old' }), r = M.merge(start, at({ lat: 45, lon: -72, name: 'Old' }), at({ lat: 44, lon: -73, name: 'New' }));
  return [ok(r) && same(r.plan.settings.place, { lat: 44, lon: -73, name: 'New' }) && items(r, 'same-box').length === 1 && r.report.items.length === 1, [r.plan.settings.place, r.report]];
});
tryCase('a bed changed in different boxes, its place among them: both kept', () => {
  const r = M.merge(FARM, { ...FARM, beds: FARM.beds.map(b => (b.id === BED.id ? { ...b, px: { ...b.px, x: 11 } } : b)) }, { ...FARM, beds: FARM.beds.map(b => (b.id === BED.id ? { ...b, note: 'wet end' } : b)) });
  const b = r.plan.beds.find(x => x.id === BED.id);
  return [ok(r) && b.px.x === 11 && b.note === 'wet end' && !r.report.items.length, b];
});
tryCase('a stamp: the later one, and nothing is said', () => {
  const stamp = (plan, at, note) => ({ ...plan, seedInventory: { ...plan.seedInventory, lots: plan.seedInventory.lots.map(l => (l.id === LOT ? { ...l, updatedAt: at, ...(note ? { note } : {}) } : l)) } });
  const r = M.merge(FARM, stamp(FARM, '2027-03-02T10:00:00.000Z', 'Mine'), stamp(FARM, '2027-03-01T10:00:00.000Z'));
  const l = lot(r.plan, LOT);
  return [ok(r) && l.updatedAt === '2027-03-02T10:00:00.000Z' && l.note === 'Mine' && !r.report.items.length, [l.updatedAt, r.report]];
});
// things whose parts are read together: taken whole, or their keys joined as one value
const trayPlan = (plan, change) => ({ ...plan, liveTrayPlans: plan.liveTrayPlans.map(t => (t.id === TRAYS.id ? change(t) : t)) });
const rowPrice = (i, price) => t => ({ ...t, rows: t.rows.map((x, j) => (j === i ? { ...x, price } : x)) });
tryCase('a live-tray demand plan is taken whole: two rows changed one on each device, the cloud\'s plan stands and this device\'s is reported', () => {
  const r = M.merge(FARM, trayPlan(FARM, rowPrice(0, 91)), trayPlan(FARM, rowPrice(1, 92))), rows = r.plan.liveTrayPlans.find(x => x.id === TRAYS.id).rows;
  const one = M.merge(FARM, trayPlan(FARM, rowPrice(0, 91)), setP(FARM, X1, { note: 't' }));
  return [ok(r) && rows[0].price === TRAYS.rows[0].price && rows[1].price === 92 && items(r, 'same-box').length === 1 && items(r, 'same-box')[0].path[0] === 'liveTrayPlans'
    && ok(one) && one.plan.liveTrayPlans.find(x => x.id === TRAYS.id).rows[0].price === 91 && !one.report.items.length, [rows.slice(0, 2), r.report.items.map(x => x.kind)]];
});
tryCase('the weekly batches follow the demand plan that stands: this device\'s new batch goes, one it took out comes back, one it changed is the cloud\'s; a batch sown here stays', () => {
  const batches = FARM.plantings.filter(p => p.liveTray && p.liveTray.planId === TRAYS.id && !p.done);
  if (batches.length < 4) return [false, 'the farm has too few open batches of one demand plan: ' + batches.length];
  const [gone, changed, sown, quiet] = batches;
  let m = trayPlan(FARM, rowPrice(0, 91));
  m = { ...m, plantings: [...m.plantings.filter(p => p.id !== gone.id).map(p => (p.id === changed.id ? { ...p, trays: (p.trays || 0) + 5 } : p.id === sown.id ? { ...p, done: { sow: '2027-03-03' }, workflow: { history: [{ action: 'complete', kind: 'sow', date: '2027-03-03', at: '2027-03-03T09:00:00.000Z', note: '' }] } } : p)),
    { ...quiet, id: 'mine-new-batch', liveTray: { ...quiet.liveTray, key: quiet.liveTray.rowId + ':2027-12-27', week: '2027-12-27' } },
    { ...quiet, id: 'mine-sown-batch', liveTray: { ...quiet.liveTray, key: quiet.liveTray.rowId + ':2027-12-20', week: '2027-12-20' }, done: { sow: '2027-03-04' }, workflow: { history: [{ action: 'complete', kind: 'sow', date: '2027-03-04', at: '2027-03-04T09:00:00.000Z', note: '' }] } }] };
  const t = trayPlan(FARM, rowPrice(1, 92)), r = M.merge(FARM, m, t), at = id => r.ok && r.plan.plantings.find(p => p.id === id), told = items(r, 'tray-batches')[0];
  const twice = r.ok ? M.merge(t, r.plan, t) : null;   // and joined again, as this device, against the cloud's: nothing more moves
  return [ok(r) && !at('mine-new-batch') && !!at('mine-sown-batch') && !!at(gone.id) && at(changed.id).trays === changed.trays && at(sown.id).done && at(sown.id).done.sow === '2027-03-03'
    && !!told && same(told.dropped, ['mine-new-batch']) && same(told.back, [gone.id]) && same(told.reset, [changed.id]) && told.whose === 'theirs' && ok(twice) && !!twice.plan.plantings.find(p => p.id === sown.id).done, [r.ok ? r.report.items : r.why]];
});
tryCase('a demand plan taken out on one device and changed on the other stays, as changed, with all of that device\'s batches: none is left out, either way round', () => {
  const batches = FARM.plantings.filter(p => p.liveTray && p.liveTray.planId === TRAYS.id), n = batches.length;
  const without = { ...FARM, liveTrayPlans: FARM.liveTrayPlans.filter(t => t.id !== TRAYS.id), plantings: FARM.plantings.filter(p => !(p.liveTray && p.liveTray.planId === TRAYS.id)) };
  const changed = trayPlan(FARM, rowPrice(0, 91)), count = r => r.ok && r.plan.plantings.filter(p => p.liveTray && p.liveTray.planId === TRAYS.id).length;
  const a = M.merge(FARM, without, changed), b = M.merge(FARM, changed, without);
  return [n > 3 && ok(a) && count(a) === n && ok(b) && count(b) === n && a.plan.liveTrayPlans.some(t => t.id === TRAYS.id) && b.plan.liveTrayPlans.some(t => t.id === TRAYS.id) && items(b, 'tray-batches')[0].whose === 'mine' && items(a, 'tray-batches')[0].back.length === n, [n, count(a), count(b), a.ok ? '' : a.why, b.ok ? '' : b.why]];
});
tryCase('a batch this device took off its demand plan while the cloud\'s version of that plan stands is the cloud\'s batch again, once: no id twice', () => {
  const b1 = FARM.plantings.find(p => p.liveTray && p.liveTray.planId === TRAYS.id && !p.done);
  const m = trayPlan(FARM, rowPrice(0, 91)), off = { ...m, plantings: m.plantings.map(p => { if (p.id !== b1.id) return p; const q = { ...p }; delete q.liveTray; return q; }) };
  const r = M.merge(FARM, off, trayPlan(FARM, rowPrice(1, 92))), got = r.ok ? r.plan.plantings.filter(p => p.id === b1.id) : [];
  return [ok(r) && got.length === 1 && same(got[0].liveTray, b1.liveTray) && same(items(r, 'tray-batches')[0].reset, [b1.id]), r.ok ? got : r.why];
});
tryCase('keys read together are one value on a planting that waits to be placed too, in the plan and in what a file keeps of it', () => {
  const wait = (plan, change) => { const w = [{ id: 'w1', cropId: 'c', date: '2027-05-01', yield: 10, yieldBasis: 'plant', wait: { s: 's1', k: 1, of: 2, every: 7 }, ...change }]; return { ...plan, lrfNext: { ...(plan.lrfNext || {}), waiting: w }, lrfNextKeep: { v: 1, savedAt: '2027-03-01T08:00:00.000Z', device: 'd', keep: { waiting: w } } }; };
  const s = wait(FARM, {}), r = M.merge(s, wait(s, { yield: 20 }), wait(s, { yieldBasis: 'container' })), a = r.ok && r.plan.lrfNext.waiting[0], b = r.ok && r.plan.lrfNextKeep.keep.waiting[0];
  return [ok(r) && a.yield === 10 && a.yieldBasis === 'container' && b.yield === 10 && b.yieldBasis === 'container' && items(r, 'same-box').length === 2, [a, b, r.report]];
});
// One demand row and one delivery week is one batch: made with the planner's own functions, the demand
// plan by Trays.apply as the Trays page does, the sowing by the week's record as Tasks does. A new batch is made under an id worked
// from its demand plan and its week (js/trays.js), so two devices that widen one demand plan alike make one record for the week. A
// page from before that made the same record under an id of its own (`older`): the merge settles such twins (settleTwins).
const TWIN = (() => {
  const row = { id: 'row-twin', name: 'Twin Shoots', days: 14, price: 18, spring: 3, summer: 3, fall: 3 };
  const demand = through => ({ v: 1, year: 2027, name: 'Twin demand', customerId: '', from: '2027-05-03', through, summer: '2027-07-01', fall: '2027-09-16', rows: [row] });
  const apply = (farm, input, dev) => TR.apply(farm, input, { uid: dev.uid, now: dev.now(), crop: id => eng(farm).crop(id), keepRecorded: true }).plan;
  const start = apply(FARM, demand('2027-05-03'), device('first', 8)), id = start.liveTrayPlans.find(t => t.name === 'Twin demand').id;
  const to = (farm, through, dev) => apply(farm, { ...farm.liveTrayPlans.find(t => t.id === id), through }, dev);
  const widen = (farm, dev) => to(farm, '2027-05-10', dev);
  /** A page from before this build widening the same way: the same records, each new batch under an id of the device's own. */
  const older = (farm, dev) => { const had = new Set(farm.plantings.map(p => p.id)), made = widen(farm, dev); return { ...made, plantings: made.plantings.map(p => (had.has(p.id) || !p.liveTray ? p : { ...p, id: dev.uid() })) }; };
  const batches = plan => plan.plantings.filter(p => p.liveTray && p.liveTray.planId === id), week = (plan, w) => batches(plan).filter(p => p.liveTray.week === w);
  const sow = (plan, dev, day, input = {}) => record(plan, week(plan, '2027-05-10')[0].id, 'sow', day, dev, input);
  // what Harvest shows for the crop: its trays in a week (May 10 unless said), and in the season
  const harvest = (plan, w = '2027-05-10') => { const en = eng(plan), r = F.build(en).rows.find(x => x.cropId === batches(plan)[0].cropId), at = Math.round(E.dayDiff(E.s2d(w), new Date(2027, 0, 1))); let n = 0; for (let d = at; d < at + 7; d++) n += r.days[d] || 0; return [n, r.total]; };
  const open = plan => week(plan, '2027-05-10').filter(p => { const sw = SL.sowing(eng(plan), p); return sw && !(p.done || {}).sow; }).length;
  return { start, id, apply, to, widen, older, batches, week, sow, harvest, open, join: (s, m, t) => M.merge(s, m, t, { order: SL.DONE_ORDER }) };
})();
tryCase('two devices that widen one demand plan alike make one record for the new week, under one id worked from the plan and the week; the phone sows it; joined either way round there is that one batch of three trays, sown, Harvest shows three, and no twins to settle; and a second round, a change on each device, joins the same way', () => {
  const X = TWIN, phone = X.sow(X.widen(X.start, mine()), mine(), '2027-04-26'), laptop = X.widen(X.start, theirs()), W = X.week(laptop, '2027-05-10')[0];
  const made = !!W && X.week(phone, '2027-05-10').length === 1 && X.week(phone, '2027-05-10')[0].id === W.id && !/^(mine|theirs|first)-/.test(W.id) && same(X.harvest(phone), [3, 6]) && same(X.harvest(laptop), [3, 6]);
  const out = [];
  for (const [me, cloud, name] of [[phone, laptop, 'the phone joins'], [laptop, phone, 'the laptop joins']]) {
    const r = X.join(X.start, me, cloud);
    if (!ok(r)) { out.push([name, r.why]); continue; }
    const w = X.week(r.plan, '2027-05-10');
    const good = w.length === 1 && w[0].id === W.id && w[0].trays === 3 && (w[0].done || {}).sow === '2027-04-26' && w[0].workflow.history.filter(h => h.kind === 'sow' && h.action === 'complete').length === 1
      && X.open(r.plan) === 0 && same(X.harvest(r.plan), [3, 6]) && X.batches(r.plan).length === 2 && !r.report.items.length;
    // the joined plan goes to the cloud; the other device takes it in from the plan it sent, having changed a planting of its own since; the first, changed too, takes that in; and once more round
    const one = j => ok(j) && X.week(j.plan, '2027-05-10').length === 1 && (X.week(j.plan, '2027-05-10')[0].done || {}).sow === '2027-04-26' && same(X.harvest(j.plan), [3, 6]) && X.open(j.plan) === 0;
    const other = X.join(cloud, setP(cloud, X1, { note: 'the other device, since' }), r.plan), back = other.ok ? X.join(r.plan, setP(r.plan, X2, { note: 'the first, since' }), other.plan) : other, again = back.ok ? X.join(other.plan, setP(other.plan, X1, { note: 'and round' }), back.plan) : back;
    const steady = [other, back, again].every(one) && planting(again.plan, X2).note === 'the first, since' && planting(again.plan, X1).note === 'and round';
    // a second round on the plan both now hold: each device widens it a week more, to May 17, and the phone notes the sown batch
    const held = again.ok ? again.plan : r.plan, phone2 = setP(X.to(held, '2027-05-17', mine()), W.id, { note: 'sown on the phone' }), laptop2 = X.to(held, '2027-05-17', theirs());
    const second = X.join(held, phone2, laptop2), w17 = second.ok ? X.week(second.plan, '2027-05-17') : [];
    const round = ok(second) && w17.length === 1 && w17[0].id === X.week(laptop2, '2027-05-17')[0].id && X.week(second.plan, '2027-05-10').length === 1 && planting(second.plan, W.id).note === 'sown on the phone'
      && (planting(second.plan, W.id).done || {}).sow === '2027-04-26' && same(X.harvest(second.plan, '2027-05-17'), [3, 9]) && X.batches(second.plan).length === 3 && !second.report.items.length;
    if (!good || !steady || !round) out.push([name, good, steady, round, w.map(p => [p.id, p.trays, p.done]), X.harvest(r.plan), r.report.items.map(x => x.kind), second.ok ? [w17.map(p => p.id), second.report.items.map(x => x.kind)] : second.why]);
  }
  return [made && out.length === 0, [made, W && W.id, out]];
});
tryCase('the laptop changed that batch before it took the phone\'s sown one in: still one record, sown, and the laptop\'s change joined as on any planting: its note kept; a sowing day set by hand there not applied over the sowing, and said', () => {
  const X = TWIN, phone = X.sow(X.widen(X.start, mine()), mine(), '2027-04-26'), laptop = X.widen(X.start, theirs()), r = X.join(X.start, phone, laptop);
  if (!ok(r)) return [false, r.why];
  const W = X.week(phone, '2027-05-10')[0].id, out = [];
  for (const [change, want] of [[{ note: 'a note on the batch' }, j => planting(j.plan, W).note === 'a note on the batch' && !j.report.items.length],
    [{ sowOn: '2027-04-28' }, j => planting(j.plan, W).sowOn === undefined && items(j, 'move-not-applied').length === 1 && items(j, 'move-not-applied')[0].id === W]]) {
    const j = X.join(laptop, setP(laptop, W, change), r.plan), w = j.ok ? X.week(j.plan, '2027-05-10') : [];
    const good = ok(j) && w.length === 1 && w[0].id === W && w[0].done.sow === '2027-04-26' && same(X.harvest(j.plan), [3, 6]) && X.open(j.plan) === 0 && want(j);
    // and the phone, taking that in with a change of its own, has the one batch too
    const back = good ? X.join(r.plan, setP(r.plan, X1, { note: 'the phone, since' }), j.plan) : j;
    if (!good || !(ok(back) && X.week(back.plan, '2027-05-10').length === 1 && same(X.harvest(back.plan), [3, 6]))) out.push([change, j.ok ? [w.map(p => [p.id, p.trays, p.done, p.sowOn, p.note]), X.harvest(j.plan), j.report.items.map(x => [x.kind, x.id])] : j.why]);
  }
  return [out.length === 0, out];
});
tryCase('where the sowing draws seed: the batch is sown once and the seed comes off its lot once, joined either way round and round again', () => {
  const X = TWIN, key = SL.sowing(eng(X.start), X.batches(X.start)[0]).key, stocked = addLot(X.start, key, 500, device('stock', 7)), id = stocked.seedInventory.lots[stocked.seedInventory.lots.length - 1].id;
  const sown = (plan, dev) => record(plan, X.week(plan, '2027-05-10')[0].id, 'sow', '2027-04-26', dev, { quantity: 60 });
  const phone = sown(X.widen(stocked, mine()), mine()), laptop = X.widen(stocked, theirs()), drew = lot(phone, id).quantity === 440 && X.week(phone, '2027-05-10')[0].workflow.seedUse.length === 1, out = [];
  for (const [me, cloud, name] of [[phone, laptop, 'the phone joins'], [laptop, phone, 'the laptop joins']]) {
    const r = X.join(stocked, me, cloud), other = r.ok ? X.join(cloud, setP(cloud, X1, { note: 'since' }), r.plan) : r;
    const fine = j => ok(j) && lot(j.plan, id).quantity === 440 && X.week(j.plan, '2027-05-10').length === 1 && X.week(j.plan, '2027-05-10')[0].workflow.seedUse.length === 1 && j.plan.plantings.reduce((n, p) => n + ((p.workflow || {}).seedUse || []).filter(u => u.lotId === id || (u.lots || []).some(l => l.id === id)).length, 0) <= 1;
    if (!fine(r) || !fine(other)) out.push([name, r.ok ? [lot(r.plan, id).quantity, X.week(r.plan, '2027-05-10').map(p => (p.workflow || {}).seedUse)] : r.why]);
  }
  return [drew && out.length === 0, [drew, out]];
});
tryCase('the same when neither device has sown it: one batch, the one record both made, and nothing is said, not even of the demand plan each stamped at its own moment', () => {
  const X = TWIN, a = X.widen(X.start, mine()), b = X.widen(X.start, theirs()), r = X.join(X.start, a, b), w = r.ok ? X.week(r.plan, '2027-05-10') : [];
  return [ok(r) && w.length === 1 && w[0].id === X.week(a, '2027-05-10')[0].id && w[0].id === X.week(b, '2027-05-10')[0].id && same(X.harvest(r.plan), [3, 6]) && !r.report.items.length, r.ok ? [w.map(p => p.id), r.report.items] : r.why];
});
tryCase('both devices sowed that one batch: one record; the cloud\'s sowing stands and this device\'s goes whole, its seed with it, said as recorded twice; the lot gives the seed once, either way round', () => {
  const X = TWIN, key = SL.sowing(eng(X.start), X.batches(X.start)[0]).key, stocked = addLot(X.start, key, 500, device('stock', 7)), id = stocked.seedInventory.lots[stocked.seedInventory.lots.length - 1].id;
  const phone = X.sow(X.widen(stocked, mine()), mine(), '2027-04-26', { quantity: 60 }), laptop = X.sow(X.widen(stocked, theirs()), theirs(), '2027-04-27', { quantity: 60 }), out = [];
  for (const [me, cloud, name, day] of [[phone, laptop, 'the phone joins', '2027-04-27'], [laptop, phone, 'the laptop joins', '2027-04-26']]) {
    const r = X.join(stocked, me, cloud), w = r.ok ? X.week(r.plan, '2027-05-10') : [], told = r.ok ? items(r, 'recorded-twice') : [];
    const fine = ok(r) && w.length === 1 && w[0].done.sow === day && told.length === 1 && told[0].id === w[0].id && lot(r.plan, id).quantity === 440 && w[0].workflow.seedUse.length === 1
      && w[0].workflow.history.filter(h => h.kind === 'sow' && h.action === 'complete').length === 1 && !items(r, 'tray-batch-twice').length;
    if (!fine) out.push([name, r.ok ? [w.map(p => [p.id, p.done, (p.workflow || {}).seedUse]), lot(r.plan, id).quantity, r.report.items.map(x => x.kind)] : r.why]);
  }
  return [out.length === 0, out];
});
// the same week made by a page from before this build on the laptop: twins, settled by settleTwins
tryCase('one demand row and one week is one batch, when one device runs an older page: the laptop made its batch under an id of its own and the phone sowed its own; joined either way round there is one batch of three trays, the sown one, and Harvest shows three', () => {
  const X = TWIN, phone = X.sow(X.widen(X.start, mine()), mine(), '2027-04-26'), laptop = X.older(X.start, theirs());
  const made = X.week(phone, '2027-05-10')[0].id !== X.week(laptop, '2027-05-10')[0].id && same(X.harvest(phone), [3, 6]) && same(X.harvest(laptop), [3, 6]);
  const out = [];
  for (const [me, cloud, name] of [[phone, laptop, 'the phone joins'], [laptop, phone, 'the laptop joins']]) {
    const r = X.join(X.start, me, cloud);
    if (!ok(r)) { out.push([name, r.why]); continue; }
    const w = X.week(r.plan, '2027-05-10'), told = items(r, 'tray-batch-twice');
    const good = w.length === 1 && w[0].trays === 3 && (w[0].done || {}).sow === '2027-04-26' && w[0].id === X.week(phone, '2027-05-10')[0].id && w[0].workflow.history.filter(h => h.kind === 'sow' && h.action === 'complete').length === 1
      && X.open(r.plan) === 0 && same(X.harvest(r.plan), [3, 6]) && told.length === 1 && told[0].conflict === false && same(told[0].dropped, [X.week(laptop, '2027-05-10')[0].id]) && X.batches(r.plan).length === 2;
    const one = j => ok(j) && X.week(j.plan, '2027-05-10').length === 1 && (X.week(j.plan, '2027-05-10')[0].done || {}).sow === '2027-04-26' && same(X.harvest(j.plan), [3, 6]) && X.open(j.plan) === 0;
    const other = X.join(cloud, setP(cloud, X1, { note: 'the other device, since' }), r.plan), back = other.ok ? X.join(r.plan, setP(r.plan, X2, { note: 'the first, since' }), other.plan) : other;
    if (!good || ![other, back].every(one)) out.push([name, good, w.map(p => [p.id, p.trays, p.done]), X.harvest(r.plan), r.report.items.map(x => x.kind)]);
  }
  return [made && out.length === 0, [made, out]];
});
tryCase('the laptop changed its own unsown batch of that week, made by an older page, before it took the phone\'s sown one in: still one batch, the sown one, three trays in Harvest, and the laptop\'s batch is named as dropped (the reviewing agent, on #64)', () => {
  const X = TWIN, phone = X.sow(X.widen(X.start, mine()), mine(), '2027-04-26'), laptop = X.older(X.start, theirs()), r = X.join(X.start, phone, laptop);
  if (!ok(r)) return [false, r.why];
  const A = X.week(phone, '2027-05-10')[0].id, B = X.week(laptop, '2027-05-10')[0].id, out = [];
  for (const change of [{ note: 'a note on the batch that was never sown' }, { trays: 4 }, { sowOn: '2027-04-28' }]) {
    const j = X.join(laptop, setP(laptop, B, change), r.plan), w = j.ok ? X.week(j.plan, '2027-05-10') : [], told = j.ok ? items(j, 'tray-batch-twice') : [];
    const good = ok(j) && w.length === 1 && w[0].id === A && w[0].trays === 3 && w[0].done.sow === '2027-04-26' && same(X.harvest(j.plan), [3, 6]) && X.open(j.plan) === 0
      && told.length === 1 && told[0].conflict === false && same(told[0].dropped, [B]) && same(told[0].kept, [A]) && !j.report.items.some(x => x.kind === 'kept' && x.id === B);
    const back = good ? X.join(r.plan, setP(r.plan, X1, { note: 'the phone, since' }), j.plan) : j;
    if (!good || !(ok(back) && X.week(back.plan, '2027-05-10').length === 1 && same(X.harvest(back.plan), [3, 6]))) out.push([change, j.ok ? [w.map(p => [p.id, p.trays, p.done]), X.harvest(j.plan), j.report.items.map(x => [x.kind, x.dropped])] : j.why]);
  }
  return [out.length === 0, out];
});
tryCase('neither sown, one device on an older page: one batch, the cloud\'s', () => {
  const X = TWIN, a = X.widen(X.start, mine()), b = X.older(X.start, theirs()), r = X.join(X.start, a, b), w = r.ok ? X.week(r.plan, '2027-05-10') : [];
  return [ok(r) && w.length === 1 && w[0].id === X.week(b, '2027-05-10')[0].id && same(X.harvest(r.plan), [3, 6]) && items(r, 'tray-batch-twice').length === 1, r.ok ? [w.map(p => p.id), r.report.items] : r.why];
});
tryCase('both devices sowed their own batch of that row and week, one on an older page: both records stay, with their days, and the report says the two conflict', () => {
  const X = TWIN, phone = X.sow(X.widen(X.start, mine()), mine(), '2027-04-26'), laptop = X.sow(X.older(X.start, theirs()), theirs(), '2027-04-27');
  const r = X.join(X.start, phone, laptop), w = r.ok ? X.week(r.plan, '2027-05-10') : [], told = items(r, 'tray-batch-twice')[0];
  return [ok(r) && w.length === 2 && same(w.map(p => p.done.sow).sort(), ['2027-04-26', '2027-04-27']) && !!told && told.conflict === true && told.dropped.length === 0 && told.kept.length === 2, r.ok ? [w.map(p => [p.id, p.done]), told] : r.why];
});
tryCase('a sown batch taken off its demand plan rejoins its week under its id: one batch, 2 trays that week in Harvest and 5 in the season, before the next demand save and after, and no id twice', () => {
  const X = TWIN, start = X.widen(X.start, device('first', 8)), W = X.week(start, '2027-05-10')[0].id, plan = start.liveTrayPlans.find(t => t.id === X.id);
  const phone = TR.remove(setP(X.sow(start, mine(), '2027-04-26'), W, { trays: 2 }), X.id, {}, { keepRecorded: true }), laptop = X.apply(start, { ...plan, rows: plan.rows.map(r => ({ ...r, price: 19 })) }, theirs());
  const r = X.join(start, phone, laptop);
  if (!ok(r)) return [false, r.why];
  const was = planting(r.plan, W), stays = r.plan.liveTrayPlans.some(t => t.id === X.id) && was?.liveTray?.planId === X.id && was.done?.sow === '2027-04-26' && was.trays === 2 && X.week(r.plan, '2027-05-10').length === 1 && same(X.harvest(r.plan), [2, 5]);
  // the plan saved once more on the joined plan, its name only, as the Trays page saves it
  const saved = TR.apply(r.plan, { ...r.plan.liveTrayPlans.find(t => t.id === X.id), name: 'Twin demand, again' }, { uid: device('again', 10).uid, now: '2027-03-02T08:00:00.000Z', crop: id => eng(r.plan).crop(id), keepRecorded: true });
  const again = saved.plan, ids = again.plantings.map(p => p.id), w = X.week(again, '2027-05-10'), after = planting(again, W);
  const good = stays && ids.length === new Set(ids).size && w.length === 1 && w[0].id === W && same({ ...after, liveTray: undefined }, { ...was, liveTray: undefined }) && after.liveTray.planId === X.id && after.liveTray.week === '2027-05-10'
    && same(X.harvest(again), [2, 5]) && saved.kept === 1 && !again.plantings.some(p => String(p.id).startsWith(W + '~'));
  // and the other device takes that in, with a change of its own
  const j = good ? X.join(r.plan, setP(r.plan, X1, { note: 'since' }), again) : null, jIds = j && j.ok ? j.plan.plantings.map(p => p.id) : [];
  return [good && ok(j) && jIds.length === new Set(jIds).size && X.week(j.plan, '2027-05-10').length === 1 && (planting(j.plan, W).done || {}).sow === '2027-04-26' && same(X.harvest(j.plan), [2, 5]),
    [stays, was && [!!was.liveTray, was.done, was.trays], X.harvest(r.plan), w.map(p => [p.id, p.trays, p.done]), X.harvest(again), saved.kept, r.report.items.map(x => x.kind), j && (j.ok ? '' : j.why)]];
});
for (const [makeBatch, label] of [[TWIN.widen, 'current id'], [TWIN.older, 'pre-0.70 id']]) {
  tryCase(`deleting a demand plan with a newly sown batch (${label}) while the other device edits it: one batch after saving, with its sowing and seed draw intact, in both sync orders`, () => {
    const X = TWIN, week = '2027-05-10', sowDay = '2027-04-26';
    const demandOf = plan => plan.liveTrayPlans.find(t => t.id === X.id);
    const key = SL.sowing(eng(X.start), X.batches(X.start)[0]).key;
    const stocked = addLot(X.start, key, 500, device('tray-delete-stock', 7));
    const lotId = stocked.seedInventory.lots.at(-1).id;
    const start = makeBatch(stocked, device('tray-delete-start', 8));
    const batch = X.week(start, week)[0];
    const sown = X.sow(start, mine(), sowDay, { quantity: 60 });
    const history = planting(sown, batch.id).workflow;
    const phone = TR.remove(sown, X.id, {}, { keepRecorded: true });
    const demand = demandOf(start);
    const laptop = X.apply(start, { ...demand, rows: demand.rows.map(row => ({ ...row, price: 19 })) }, theirs());
    const failures = [];
    for (const [local, cloud, order] of [[phone, laptop, 'laptop first'], [laptop, phone, 'phone first']]) {
      const joined = X.join(start, local, cloud);
      if (!ok(joined) || !demandOf(joined.plan)) {
        failures.push({ order, why: joined.why || 'The edited demand plan disappeared' });
        continue;
      }
      const keptDemand = demandOf(joined.plan);
      const saved = X.apply(joined.plan, { ...keptDemand, name: 'Twin demand, renamed' }, device('tray-delete-save', 16));
      const kept = planting(saved, batch.id);
      const linked = X.week(saved, week);
      const beforeSave = X.harvest(joined.plan), afterSave = X.harvest(saved);
      const seedOnHand = lot(saved, lotId).quantity, seedUsed = draws(saved, lotId);
      const openSowings = X.open(saved);
      if (keptDemand.rows[0].price !== 19 || !same(beforeSave, [3, 6]) || !same(afterSave, [3, 6])
        || X.week(joined.plan, week)[0]?.id !== batch.id || !items(joined, 'tray-batches').some(row => row.back.includes(batch.id))
        || linked.length !== 1 || linked[0].id !== batch.id || kept?.done?.sow !== sowDay
        || !same(kept?.workflow, history) || seedOnHand !== 440 || seedUsed !== 60 || openSowings !== 0) {
        failures.push({ order, linked: linked.map(p => p.id), keptId: kept?.id, sowDay: kept?.done?.sow, beforeSave, afterSave, seedOnHand, seedUsed, openSowings });
      }
    }
    return [failures.length === 0, failures];
  });
}
tryCase('a demand edit leaves a concurrently sown tray batch as recorded, with or without deleting its plan', () => {
  const X = TWIN, week = '2027-05-10', sowDay = '2027-04-26';
  const demandOf = plan => plan.liveTrayPlans.find(t => t.id === X.id);
  const withRow = (plan, edit) => ({ ...demandOf(plan), rows: demandOf(plan).rows.map(row => ({ ...row, ...edit })) });
  const cropId = X.batches(X.start)[0].cropId;
  const farm = { ...X.start, varieties: [...X.start.varieties,
    { id: 'tray-variety-a', cropId, name: 'Trial A' }, { id: 'tray-variety-b', cropId, name: 'Trial B' }] };
  const varied = X.apply(farm, withRow(farm, { varietyId: 'tray-variety-a' }), device('tray-variety', 6));
  const stock = addLot(varied, SL.sowing(eng(varied), X.batches(varied)[0]).key, 500, device('tray-demand-stock', 7));
  const lotId = stock.seedInventory.lots.at(-1).id, failures = [];
  for (const [makeBatch, label] of [[X.widen, 'current id'], [X.older, 'pre-0.70 id']]) {
    const widened = makeBatch(stock, device('tray-demand-start', 8));
    const start = X.apply(widened, { ...demandOf(widened), from: week, through: '2027-05-17' }, mine());
    const edit = { ...withRow(start, { days: 10, spring: 5, price: 19, varietyId: 'tray-variety-b' }), from: '2027-05-12' };
    const batchId = X.week(start, week)[0].id, sown = X.sow(start, mine(), sowDay, { quantity: 60 });
    const laptop = X.apply(start, edit, theirs()), expected = X.apply(sown, edit, theirs());
    const matches = plan => X.week(plan, week).length === 1 && same(planting(plan, batchId), planting(expected, batchId))
      && same(X.harvest(plan), [3, 8]) && lot(plan, lotId).quantity === 440 && draws(plan, lotId) === 60;
    for (const [phone, action] of [[sown, 'kept the plan'], [TR.remove(sown, X.id, {}, { keepRecorded: true }), 'deleted the plan']]) {
      for (const [local, cloud, order] of [[phone, laptop, 'laptop first'], [laptop, phone, 'phone first']]) {
        const joined = X.join(start, local, cloud);
        if (!ok(joined) || !matches(joined.plan) || items(joined, 'same-box').some(row => same(row.path, ['plantings', '#' + batchId, 'liveTray']))
          || !items(joined, 'move-not-applied').some(row => row.id === batchId && row.what === 'tray-demand')) {
          failures.push({ label, action, order, got: joined.ok ? planting(joined.plan, batchId) : joined.why });
          continue;
        }
        const again = X.join(cloud, setP(cloud, X1, { note: 'changed during sync' }), joined.plan);
        if (!ok(again) || !matches(again.plan) || planting(again.plan, X1).note !== 'changed during sync') failures.push({ label, action, order, again: again.why || 'batch changed on second join' });
      }
    }
  }
  return [failures.length === 0, failures];
});
tryCase('a recorded old tray batch stays as history when the surviving demand removes the week or replaces its row', () => {
  const X = TWIN, week = '2027-05-10', sowDay = '2027-04-26';
  const start = X.older(X.start, device('tray-history-start', 8));
  const batch = X.week(start, week)[0];
  const sown = X.sow(start, mine(), sowDay);
  const phone = TR.remove(sown, X.id, {}, { keepRecorded: true });
  const demandOf = plan => plan.liveTrayPlans.find(t => t.id === X.id);
  const demand = demandOf(start);
  const withoutWeek = { ...demand, through: '2027-05-03' };
  const replacement = { ...demand, rows: demand.rows.map(row => ({ ...row, id: 'replacement-row' })) };
  const failures = [];
  for (const [edit, wantedRow, forecast] of [[withoutWeek, null, [3, 6]], [replacement, 'replacement-row', [6, 9]]]) {
    const laptop = X.apply(start, edit, theirs());
    for (const [local, cloud, order] of [[phone, laptop, 'laptop first'], [laptop, phone, 'phone first']]) {
      const joined = X.join(start, local, cloud);
      if (!ok(joined) || !demandOf(joined.plan)) {
        failures.push({ order, wantedRow, why: joined.why || 'The edited demand plan disappeared' });
        continue;
      }
      const saved = X.apply(joined.plan, { ...demandOf(joined.plan), name: 'Twin demand, renamed' }, device('tray-history-save', 16));
      const kept = planting(saved, batch.id);
      const linked = X.week(saved, week);
      if (!kept || kept.liveTray || kept.done?.sow !== sowDay || !same(kept.workflow, planting(sown, batch.id).workflow)
        || !same(linked.map(p => p.liveTray.rowId), wantedRow ? [wantedRow] : []) || !same(X.harvest(saved), forecast)) {
        failures.push({ order, wantedRow, kept, linked: linked.map(p => p.liveTray), forecast: X.harvest(saved) });
      }
    }
  }
  return [failures.length === 0, failures];
});
tryCase('a planting put by hand under a week\'s worked id: the week\'s own batch, made plain, is made that week\'s batch again, under its id; any other planting under it keeps it, untouched, recorded or not, and the week takes the next free id: no id twice either way', () => {
  const X = TWIN, scratch = X.widen(X.start, device('scratch', 8)), made0 = X.week(scratch, '2027-05-10')[0], W = made0.id, other = FARM.plantings.find(p => p.liveTray && p.liveTray.planId === TRAYS.id && !p.done);
  const { liveTray, ...bare } = made0, field = planting(record(FARM, A1.id, 'sow', DAY, device('field', 7)), A1.id), out = [];
  for (const [holder, name] of [[bare, 'the week\'s batch, plain, nothing recorded'], [{ ...other, id: W }, 'a batch of another plan'], [{ ...field, id: W }, 'a recorded planting of another crop and bed']]) {
    const odd = { ...X.start, plantings: [...X.start.plantings, holder] }, made = X.widen(odd, mine()), ids = made.plantings.map(p => p.id), w = X.week(made, '2027-05-10'), held = planting(made, W);
    const good = ids.length === new Set(ids).size && w.length === 1 && (holder === bare ? w[0].id === W && held.liveTray.planId === X.id
      : w[0].id !== W && w[0].id.startsWith(W) && same(held, holder));
    if (!good) out.push([name, w.map(p => p.id), held && held.liveTray, ids.length - new Set(ids).size]);
  }
  return [!!other && !!field && out.length === 0, out];
});
tryCase('a batch marked failed, its plan then deleted and the mark taken off is a plain planting with nothing recorded on it under its worked id; the join with the other device\'s changed plan ties it back (settleTrays: its work is the same as the cloud\'s), so the plan\'s next save keeps it as the week\'s batch, and the week holds it once (the reviewing agent, on #80)', () => {
  const X = TWIN, start = X.widen(X.start, device('first', 8)), WK = X.week(start, '2027-05-10')[0].id, plan = start.liveTrayPlans.find(t => t.id === X.id);
  const failed = putPlanting(start, W.fail(planting(start, WK), '2027-04-28', '2027-04-28T10:00:00Z'));
  const removed = TR.remove(failed, X.id, {}, { keepRecorded: true }), off = putPlanting(removed, W.fail(planting(removed, WK), null)), p = planting(off, WK);
  const plainNone = !!p && !p.liveTray && !TR.locked(off, p, {});
  const laptop = X.apply(start, { ...plan, rows: plan.rows.map(r => ({ ...r, price: 19 })) }, theirs()), r = X.join(start, off, laptop);
  if (!ok(r)) return [false, r.why];
  const s = X.apply(r.plan, { ...r.plan.liveTrayPlans.find(t => t.id === X.id), name: 'renamed' }, device('again', 10)), w = X.week(s, '2027-05-10'), ids = s.plantings.map(x => x.id);
  return [plainNone && !!(planting(r.plan, WK) || {}).liveTray && w.length === 1 && w[0].id === WK && same(X.harvest(s), [3, 6]) && ids.length === new Set(ids).size, [plainNone, w.map(x => x.id), X.harvest(s), X.harvest(r.plan)]];
});
tryCase('a batch tied to a demand plan is not removed by hand: it stays (LRFTrays.removable, under the Delete key and the card\'s Remove), a plain planting is removed; so a sown batch is never made again unsown under its id: the plan renamed on one device, a note on the other, joined either way round, one batch, sown, 60 seeds off a lot of 500 once (the reviewing agent, on #80)', () => {
  const X = TWIN, key = SL.sowing(eng(X.start), X.batches(X.start)[0]).key, stocked = addLot(X.start, key, 500, device('stock', 7)), lotId = stocked.seedInventory.lots[stocked.seedInventory.lots.length - 1].id;
  const wide = X.widen(stocked, device('first', 8)), WK = X.week(wide, '2027-05-10')[0].id, sown = X.sow(wide, device('first', 8), '2027-04-26', { quantity: 60 });
  // device A asks to remove the sown batch and a plain planting, as removePlantings does, then renames the demand plan; B notes another planting
  const asked = TR.removable(sown, [WK, X2]), gone = new Set(asked.ids), removed = { ...sown, plantings: sown.plantings.filter(p => !gone.has(p.id)) };
  const A = X.apply(removed, { ...removed.liveTrayPlans.find(t => t.id === X.id), name: 'Twin demand, renamed' }, mine()), B = setP(sown, X1, { note: 'B since' }), out = [];
  for (const [me, cloud, name] of [[A, B, 'A joins'], [B, A, 'B joins']]) {
    const r = X.join(sown, me, cloud), w = r.ok ? X.week(r.plan, '2027-05-10') : [];
    if (!(ok(r) && w.length === 1 && w[0].id === WK && (w[0].done || {}).sow === '2027-04-26' && lot(r.plan, lotId).quantity === 440 && !planting(r.plan, X2) && !r.report.items.length)) out.push([name, r.ok ? [w.map(p => [p.id === WK, (p.done || {}).sow]), lot(r.plan, lotId).quantity, r.report.items.map(x => x.kind)] : r.why]);
  }
  return [same(asked.ids, [X2]) && asked.kept.length === 1 && asked.kept[0].id === WK && out.length === 0, [asked.ids, asked.kept.map(p => p.id), out]];
});
tryCase('on a plan whose heated greenhouse benches have ids of their own (made before this build, as in a grower\'s plan), two devices that widen one demand plan alike still make one record on those benches, and no second garden or bed; the phone sows it; joined either way round, one batch of three trays, sown', () => {
  const pool = FARM.gardens.find(g => g.liveTrayPool === true), bench = FARM.beds.find(b => b.liveTrayPool === true), G = '0f5c2a7e-91d4-4b3a-8e6f-2c4d1b7a9e30', B = '6b1e8d42-3c7f-4a95-b0d2-9f4e7a1c5d86';
  const old = { ...FARM, gardens: FARM.gardens.map(g => (g.id === pool.id ? { ...g, id: G } : g)), beds: FARM.beds.map(b => (b.id === bench.id ? { ...b, id: B, gardenId: G } : b)), plantings: FARM.plantings.map(p => (p.bedId === bench.id ? { ...p, bedId: B } : p)) };
  const row = { id: 'row-old', name: 'Twin Shoots', days: 14, price: 18, spring: 3, summer: 3, fall: 3 }, demand = through => ({ v: 1, year: 2027, name: 'Old benches', customerId: '', from: '2027-05-03', through, summer: '2027-07-01', fall: '2027-09-16', rows: [row] });
  const start = TWIN.apply(old, demand('2027-05-03'), device('first', 8)), id = start.liveTrayPlans.find(t => t.name === 'Old benches').id, plan = start.liveTrayPlans.find(t => t.id === id);
  const week = p => p.plantings.filter(x => x.liveTray && x.liveTray.planId === id && x.liveTray.week === '2027-05-10');
  const phoneW = TWIN.apply(start, { ...plan, through: '2027-05-10' }, mine()), phone = record(phoneW, week(phoneW)[0].id, 'sow', '2027-04-26', mine()), laptop = TWIN.apply(start, { ...plan, through: '2027-05-10' }, theirs()), out = [];
  for (const [me, cloud, name] of [[phone, laptop, 'the phone joins'], [laptop, phone, 'the laptop joins']]) {
    const r = TWIN.join(start, me, cloud), w = r.ok ? week(r.plan) : [];
    if (!(ok(r) && w.length === 1 && w[0].id === week(laptop)[0].id && w[0].bedId === B && w[0].trays === 3 && (w[0].done || {}).sow === '2027-04-26' && r.plan.gardens.filter(g => g.liveTrayPool === true).length === 1 && r.plan.beds.filter(b => b.liveTrayPool === true).length === 1 && !r.report.items.length)) out.push([name, r.ok ? [w.map(p => [p.id, p.bedId, p.trays, p.done]), r.report.items.map(x => x.kind)] : r.why]);
  }
  return [week(phone)[0].id === week(laptop)[0].id && out.length === 0, out];
});
tryCase('a sown batch made under a free id after its worked one and taken off its demand plan is found again the same way: on join, or on save if joined by an older app, and no id after it is made', () => {
  const X = TWIN, W = X.week(X.widen(X.start, device('scratch', 8)), '2027-05-10')[0].id, other = FARM.plantings.find(p => p.liveTray && p.liveTray.planId === TRAYS.id && !p.done);
  const odd = { ...X.start, plantings: [...X.start.plantings, { ...other, id: W }] }, start = X.widen(odd, device('first', 8)), W2 = X.week(start, '2027-05-10')[0].id, plan = start.liveTrayPlans.find(t => t.id === X.id);
  const phone = TR.remove(X.sow(start, mine(), '2027-04-26'), X.id, {}, { keepRecorded: true }), laptop = X.apply(start, { ...plan, rows: plan.rows.map(r => ({ ...r, price: 19 })) }, theirs()), r = X.join(start, phone, laptop);
  if (!ok(r)) return [false, r.why];
  const out = [];
  // as joined; and again with the worked id held by a plain planting of that week with nothing recorded on it (also only by a hand edit): the sown one is taken first
  const { liveTray: _link, ...plainBatch } = planting(r.plan, W2), { done: _d, workflow: _w, ...blank } = plainBatch;
  // the sown batch kept as it was recorded (2 trays, where the demand now asks 3), not made again from the demand
  const olderJoin = { ...r.plan, plantings: r.plan.plantings.map(p => p.id === W2 ? { ...plainBatch, trays: 2 } : p.id === W ? { ...blank, id: W } : p) };
  const cases = [[r.plan, 'as joined'], [olderJoin, 'joined by an older app, with the worked id held by a plain unsown planting']];
  for (const [joined, name] of cases) {
    const again = TR.apply(joined, { ...joined.liveTrayPlans.find(t => t.id === X.id), name: 'Twin demand, again' }, { uid: device('again', 10).uid, now: '2027-03-02T08:00:00.000Z', crop: id => eng(joined).crop(id), keepRecorded: true }).plan;
    const w = X.week(again, '2027-05-10'), ids = again.plantings.map(p => p.id);
    if (!(w.length === 1 && w[0].id === W2 && (w[0].done || {}).sow === '2027-04-26' && (joined === r.plan || w[0].trays === 2) && ids.length === new Set(ids).size && !ids.includes(W + '~3'))) out.push([name, w.map(p => [p.id, p.trays, p.done]), ids.filter(id => String(id).startsWith(W))]);
  }
  return [W2 === W + '~2' && planting(r.plan, W2).liveTray?.planId === X.id && out.length === 0, [W2, out]];
});
tryCase('a batch\'s id is worked from its demand plan and its key so that no two give one: a plan "a" with a row "b:c" on one device and a plan "a:b" with a row "c" on the other each keep a batch of their own when joined', () => {
  const dev = id => ({ uid: () => id, now: '2027-03-01T08:00:00.000Z' }), row = (id, n) => ({ id, name: 'Twin Shoots', days: 14, price: 18, spring: n, summer: n, fall: n });
  const make = (name, id, rowId, n) => TR.apply(FARM, { ...TR.draft(2027), from: '2027-05-03', through: '2027-05-03', name, rows: [row(rowId, n)] }, { ...dev(id), crop: x => eng(FARM).crop(x), keepRecorded: true }).plan;
  const a = make('Plan a', 'a', 'b:c', 1), b = make('Plan a:b', 'a:b', 'c', 2), mineOf = (p, id) => p.plantings.filter(x => x.liveTray && x.liveTray.planId === id);
  const r = M.merge(FARM, a, b), ofA = r.ok ? mineOf(r.plan, 'a') : [], ofB = r.ok ? mineOf(r.plan, 'a:b') : [];
  return [mineOf(a, 'a')[0].id !== mineOf(b, 'a:b')[0].id && ok(r) && ofA.length === 1 && ofB.length === 1 && ofA[0].trays === 1 && ofB[0].trays === 2 && !items(r, 'same-box').length, [mineOf(a, 'a').map(p => p.id), mineOf(b, 'a:b').map(p => p.id), r.ok ? r.report.items.map(x => x.kind) : r.why]];
});
tryCase('a demand plan saved on this build keeps every batch it had under its id, and changes nothing else; only a new week is made, under an id that is no device\'s own', () => {
  const t = FARM.liveTrayPlans.find(x => x.id === TRAYS.id), d = mine(), after = TR.apply(FARM, { ...t, through: TR.add(t.through, 7) }, { uid: d.uid, now: d.now(), crop: id => eng(FARM).crop(id), keepRecorded: true }).plan;
  const byId = new Map(after.plantings.map(p => [p.id, p])), had = new Set(FARM.plantings.map(p => p.id)), added = after.plantings.filter(p => !had.has(p.id));
  const kept = FARM.plantings.every(p => same(byId.get(p.id), p)) && after.plantings.length === FARM.plantings.length + added.length;
  return [kept && added.length > 0 && added.every(p => p.liveTray && p.liveTray.planId === TRAYS.id && p.liveTray.week > t.through.slice(0, 10) && !/^mine-/.test(p.id)), [kept, added.map(p => [p.id, p.liveTray && p.liveTray.week])]];
});
tryCase('undo after a join, as the planner takes a step out of records another device changed since: both devices widened the demand plan alike, each stamping it at its own moment; the step taken back on either device, the demand plan goes back with its batch', () => {
  const X = TWIN, out = [];
  for (const [first, second, name] of [[mine, theirs, 'the later stamp is the other device\'s'], [theirs, mine, 'the later stamp is this device\'s']]) {
    // this device's step, as saveTrays commits it: the list of demand plans before and after, and the batch it made (js/app.js, undoWay)
    const a = X.widen(X.start, first()), b = X.widen(X.start, second()), r = X.join(X.start, a, b);
    if (!ok(r)) { out.push([name, r.why]); continue; }
    const W = X.week(a, '2027-05-10')[0], plans = M.joinOne('liveTrayPlans', a.liveTrayPlans, X.start.liveTrayPlans, r.plan.liveTrayPlans);
    // the batch is as the step left it, so undo takes it out as made; the demand plan comes back as it was before the step
    if (!(same(planting(r.plan, W.id), W) && same(plans.value, X.start.liveTrayPlans) && !plans.items.length)) out.push([name, same(planting(r.plan, W.id), W), plans.value.map(t => t.through), plans.items.map(x => x.kind)]);
  }
  return [out.length === 0, out];
});
tryCase('a demand plan one device changed and changed back, only its stamp moved, while the other widened it: the widening stands with its batch, and nothing is said, either way round', () => {
  const X = TWIN, t = X.start.liveTrayPlans.find(x => x.id === X.id), d = mine(), there = X.apply(X.start, { ...t, rows: t.rows.map(r => ({ ...r, price: 19 })) }, d);
  const back = X.apply(there, { ...there.liveTrayPlans.find(x => x.id === X.id), rows: t.rows }, d), wide = X.widen(X.start, theirs()), bare = p => { const { updatedAt, ...rest } = p.liveTrayPlans.find(x => x.id === X.id); return rest; };
  const moved = same(bare(back), bare(X.start)) && back.liveTrayPlans.find(x => x.id === X.id).updatedAt !== t.updatedAt && same(X.batches(back), X.batches(X.start)), out = [];
  for (const [me, cloud, name] of [[back, wide, 'this device changed it back'], [wide, back, 'the cloud changed it back']]) {
    const r = X.join(X.start, me, cloud), p = r.ok && r.plan.liveTrayPlans.find(x => x.id === X.id);
    if (!(ok(r) && p.through === '2027-05-10' && X.week(r.plan, '2027-05-10').length === 1 && same(X.harvest(r.plan), [3, 6]) && !r.report.items.length)) out.push([name, r.ok ? [p.through, r.report.items.map(x => x.kind)] : r.why]);
  }
  return [moved && out.length === 0, [moved, out]];
});
// What a demand plan makes besides its batches: the heated greenhouse benches and a crop for a row that names one the plan does not hold.
const BARE = (() => { const pool = new Set(FARM.gardens.filter(g => g.liveTrayPool === true).map(g => g.id)); return { ...FARM, gardens: FARM.gardens.filter(g => !pool.has(g.id)), beds: FARM.beds.filter(b => b.liveTrayPool !== true), plantings: FARM.plantings.filter(p => !p.liveTray), liveTrayPlans: [] }; })();
const fresh = (name, rows) => ({ ...TR.draft(2027), from: '2027-05-03', name, rows });
const NEWCROP = rowId => ({ id: rowId, name: 'Pea tendrils', days: 12, price: 20, spring: 2, summer: 2, fall: 0 });
const tendrils = p => (p.crops || []).filter(c => TR.norm(c.name) === 'peatendrils');
tryCase('two devices that each start a demand plan on a farm with no heated greenhouse benches make one garden and one bed for them: joined, one of each, every batch of both plans on that bed, and saving again makes no other', () => {
  const a = TWIN.apply(BARE, fresh('Phone demand', [{ id: 'row-a', name: 'Borage', days: 12, price: 20, spring: 2, summer: 0, fall: 0 }]), mine());
  const b = TWIN.apply(BARE, fresh('Laptop demand', [{ id: 'row-b', name: 'Twin Shoots', days: 14, price: 18, spring: 1, summer: 0, fall: 0 }]), theirs()), r = M.merge(BARE, a, b);
  if (!ok(r)) return [false, r.why];
  const gardens = r.plan.gardens.filter(g => g.liveTrayPool === true), beds = r.plan.beds.filter(x => x.liveTrayPool === true), trays = r.plan.plantings.filter(p => p.liveTray);
  let again = null;
  try { again = TWIN.apply(r.plan, r.plan.liveTrayPlans[0], device('again', 10)); } catch (e) { again = String(e.message); }
  const good = gardens.length === 1 && beds.length === 1 && beds[0].gardenId === gardens[0].id && trays.length > 0 && trays.every(p => p.bedId === beds[0].id) && new Set(trays.map(p => p.liveTray.planId)).size === 2
    && typeof again === 'object' && again.gardens.filter(g => g.liveTrayPool === true).length === 1 && again.beds.filter(x => x.liveTrayPool === true).length === 1;
  return [good, [gardens.map(g => g.id), beds.map(x => [x.id, x.gardenId]), typeof again === 'string' ? again : '']];
});
tryCase('a demand plan is made by the grower, not worked out: two devices that each start one keep two, each with all its batches, and nothing of either is dropped or joined half from each', () => {
  const a = TWIN.apply(FARM, fresh('Weekly', [{ id: 'row-a', name: 'Borage', days: 12, price: 20, spring: 2, summer: 0, fall: 0 }]), mine());
  const b = TWIN.apply(FARM, fresh('Weekly', [{ id: 'row-b', name: 'Twin Shoots', days: 14, price: 18, spring: 1, summer: 0, fall: 0 }]), theirs()), r = M.merge(FARM, a, b);
  const own = (p, id) => p.plantings.filter(x => x.liveTray && x.liveTray.planId === id), A = a.liveTrayPlans.find(t => t.name === 'Weekly'), B = b.liveTrayPlans.find(t => t.name === 'Weekly');
  return [A.id !== B.id && ok(r) && r.plan.liveTrayPlans.filter(t => t.name === 'Weekly').length === 2 && own(r.plan, A.id).length === own(a, A.id).length && own(r.plan, B.id).length === own(b, B.id).length && !r.report.items.length,
    r.ok ? [r.plan.liveTrayPlans.map(t => t.name), r.report.items.map(x => x.kind)] : r.why];
});
tryCase('a crop that a demand row adds, added on two devices, is one crop: two new demand plans that each name it, or one plan that each device gave the same new crop, leave one crop of that name, which the rows name, and none of the planner\'s own', () => {
  const a = TWIN.apply(FARM, fresh('Phone demand', [NEWCROP('row-a')]), mine()), b = TWIN.apply(FARM, fresh('Laptop demand', [NEWCROP('row-b')]), theirs()), r = M.merge(FARM, a, b);
  const one = r.ok && tendrils(r.plan), two = ok(r) && tendrils(a).length === 1 && one.length === 1 && r.plan.liveTrayPlans.filter(t => t.rows.some(x => x.cropId === one[0].id)).length === 2 && !Lib.crops.some(c => c.id === one[0].id) && !r.report.items.length;
  // one plan, the same new crop row added on each device (the rows differ by id): the cloud's demand plan stands, and there is still one crop
  const add = (dev, rowId) => { const t = FARM.liveTrayPlans.find(x => x.id === TRAYS.id); return TWIN.apply(FARM, { ...t, rows: [...t.rows, NEWCROP(rowId)] }, dev); };
  const s = M.merge(FARM, add(mine(), 'row-m'), add(theirs(), 'row-t')), single = ok(s) && tendrils(s.plan).length === 1 && s.plan.liveTrayPlans.find(t => t.id === TRAYS.id).rows.some(x => x.cropId === tendrils(s.plan)[0].id);
  return [two && single, [r.ok ? one.map(c => c.id) : r.why, s.ok ? tendrils(s.plan).map(c => c.id) : s.why]];
});
tryCase('a crop row that names a crop the plan holds under another name now is a crop of its own, under the next free id; the renamed crop is left as it is', () => {
  const a = TWIN.apply(FARM, fresh('Phone demand', [NEWCROP('row-a')]), mine()), c = tendrils(a)[0];
  const renamed = { ...a, crops: a.crops.map(x => (x.id === c.id ? { ...x, name: 'Micro · Pea tips' } : x)) }, b = TWIN.apply(renamed, fresh('Another', [NEWCROP('row-c')]), device('again', 10));
  const ids = b.crops.map(x => x.id), made = tendrils(b), kept = b.crops.find(x => x.id === c.id);
  return [ids.length === new Set(ids).size && made.length === 1 && made[0].id !== c.id && made[0].id.startsWith(c.id) && !!kept && kept.name === 'Micro · Pea tips', [ids.filter(x => x.startsWith(c.id)), made.map(x => x.id)]];
});
tryCase('a job put off is taken whole, whatever the job: a from, a to and its own day never come half from each device', () => {
  const put = (plan, kind, delay) => { const p = planting(plan, X1); return putPlanting(plan, { ...p, tasks: { ...(p.tasks || {}), delay: { ...((p.tasks || {}).delay || {}), [kind]: delay } } }); };
  const s = put(FARM, 'sow', { from: '2027-06-01', to: '2027-06-03', own: '2027-06-01' });
  const r = M.merge(s, put(s, 'sow', { from: '2027-06-02', to: '2027-06-04', own: '2027-06-02' }), put(s, 'sow', { from: '2027-06-01', to: '2027-06-05', own: '2027-06-01' }));
  const other = M.merge(s, put(s, 'field', { from: '2027-07-01', to: '2027-07-04', own: '2027-07-01' }), put(s, 'sow', { from: '2027-06-01', to: '2027-06-05', own: '2027-06-01' }));
  const d = r.ok && planting(r.plan, X1).tasks.delay, o = other.ok && planting(other.plan, X1).tasks.delay;
  return [ok(r) && same(d.sow, { from: '2027-06-01', to: '2027-06-05', own: '2027-06-01' }) && items(r, 'same-box').length === 1 && ok(other) && o.sow.to === '2027-06-05' && o.field.to === '2027-07-04' && !other.report.items.length, [d, o]];
});
tryCase('a note shared with the crew is never joined to words that were not shared: written over on another device, or by a planner that knows only the note, it is private', () => {
  const at = (plan, change) => putPlanting(plan, change(planting(plan, X1))), read = r => [ok(r) && W.noteOf(planting(r.plan, X1), 'field'), ok(r) && W.sharedOf(planting(r.plan, X1), 'field')];
  const bare = at(FARM, p => W.withNote(p, 'field', 'Use the blue trays')), shared = at(bare, p => W.share(p, 'field', true)), older = plan => at(plan, p => W.withTask(p, 'note', 'field', 'Pay the crew late'));
  const both = ways => ways.map(([s, m, t]) => read(M.merge(s, m, t))), changed = both([[bare, shared, older(bare)], [bare, older(bare), shared], [shared, shared, older(shared)], [shared, older(shared), shared]]);
  const [here, there] = both([[bare, shared, bare], [bare, bare, shared]]), other = M.merge(bare, shared, at(bare, p => W.withNote(p, 'harden', 'Not yet')));
  const back = IO.unpack(JSON.parse(JSON.stringify(IO.pack(shared))));
  return [changed.every(([note, crew]) => note && (!crew || crew === note) && crew !== 'Pay the crew late') && same(here, there) && here[1] === 'Use the blue trays' && read(other)[1] === 'Use the blue trays' && W.sharedOf(planting(other.plan, X1), 'harden') === ''
    && W.sharedOf(planting(back, X1), 'field') === 'Use the blue trays' && !planting(at(shared, p => W.withNote(p, 'field', '')), X1).tasks?.share, [changed, here, there, read(other)]];
});
tryCase('keys of one record that are read together are one value: a nursery space\'s from and to, while its name is still joined beside them', () => {
  const SPACE = (FARM.nursery && FARM.nursery.spaces || [])[0];
  if (!SPACE) return [false, 'the farm has no nursery space'];
  const sp = (plan, change) => ({ ...plan, nursery: { ...plan.nursery, spaces: plan.nursery.spaces.map(x => (x.id === SPACE.id ? { ...x, ...change } : x)) } });
  const s = sp(FARM, { from: '01-01', to: '03-01' });
  const r = M.merge(s, sp(s, { from: '02-01', name: 'Mine' }), sp(s, { to: '04-01' })), x = r.ok && r.plan.nursery.spaces.find(y => y.id === SPACE.id);
  const one = M.merge(s, sp(s, { from: '02-01' }), sp(s, { holds: 7 })), y = one.ok && one.plan.nursery.spaces.find(z => z.id === SPACE.id);
  return [ok(r) && x.from === '01-01' && x.to === '04-01' && x.name === 'Mine' && items(r, 'same-box').length === 1 && same(items(r, 'same-box')[0].mine, { from: '02-01', to: '03-01' })
    && ok(one) && y.from === '02-01' && y.to === '03-01' && y.holds === 7 && !one.report.items.length, [x, r.report, y]];
});
tryCase('a garden\'s days open are one value, and so is its kind with the frost it holds off: half from each device never shuts it before it opens, or keeps frost out of a tunnel', () => {
  const G = FARM.gardens[0], garden = (plan, change) => ({ ...plan, gardens: plan.gardens.map(g => (g.id === G.id ? { ...g, ...change } : g)) }), of = r => r.ok && r.plan.gardens.find(g => g.id === G.id);
  const s = garden(FARM, { open: '', close: '', type: 'field', dtmFactor: 1, frost: true, frostOffset: 0, growingEnvironment: { v: 1, kind: 'outdoor' } });
  const house = { type: 'greenhouse', dtmFactor: 0.9, frost: false, frostOffset: 0, growingEnvironment: { v: 1, kind: 'heated' } }, tunnel = { type: 'tunnel', dtmFactor: 0.9, frost: true, frostOffset: 21, growingEnvironment: { v: 1, kind: 'tunnel' } };
  const days = M.merge(s, garden(s, { open: '06-01', notes: 'mine' }), garden(s, { close: '05-01' })), kind = M.merge(s, garden(s, house), garden(s, tunnel)), apart = M.merge(s, garden(s, { ...house, open: '04-01' }), garden(s, { name: 'Theirs', notes: 'theirs' }));
  const d = of(days), k = of(kind), a = of(apart), has = (g, x) => Object.keys(x).every(key => same(g[key], x[key]));
  return [ok(days) && has(d, { open: '', close: '05-01', notes: 'mine' }) && items(days, 'same-box').length === 1 && ok(kind) && has(k, tunnel) && items(kind, 'same-box').length === 1
    && ok(apart) && has(a, { ...house, open: '04-01', name: 'Theirs', notes: 'theirs' }) && !apart.report.items.length, [d, k, a, days.report, kind.report]];
});
tryCase('a yield is one value with its basis: on a crop and on a planting, the basis from one device never meets the yield from the other', () => {
  const CROP = FARM.crops[0];
  const crop = (plan, change) => ({ ...plan, crops: plan.crops.map(c => (c.id === CROP.id ? { ...c, ...change } : c)) });
  const s = setP(crop(FARM, { yield: 2, yBasis: 'plant' }), X1, { yield: 2, yieldBasis: 'plant' });
  const r = M.merge(s, setP(crop(s, { yBasis: 'ft', note: 'mine' }), X1, { yieldBasis: 'container' }), setP(crop(s, { yield: 9 }), X1, { yield: 9 }));
  const c = r.ok && r.plan.crops.find(x => x.id === CROP.id), p = r.ok && planting(r.plan, X1);
  return [ok(r) && c.yield === 9 && c.yBasis === 'plant' && c.note === 'mine' && p.yield === 9 && p.yieldBasis === 'plant' && items(r, 'same-box').length === 2, [c && [c.yield, c.yBasis], p && [p.yield, p.yieldBasis], r.report]];
});
tryCase('a planting\'s harvest end joins whole with harvest days and mode: laptop sets 10 days and phone sets August 1, never both, in either order; one-sided edits pass through (#1349)', () => {
  const s = setP(FARM, X1, { hw: undefined, harvestMode: undefined, harvestEnd: undefined });
  const laptop = setP(s, X1, { hw: 10, harvestMode: 'window', harvestEnd: undefined, note: 'laptop' });
  const phone = setP(s, X1, { hw: undefined, harvestMode: undefined, harvestEnd: '2027-08-01', price: 6 });
  const a = M.merge(s, laptop, phone), b = M.merge(s, phone, laptop);
  const pa = a.ok && planting(a.plan, X1), pb = b.ok && planting(b.plan, X1);
  const sa = a.ok ? items(a, 'same-box') : [], sb = b.ok ? items(b, 'same-box') : [];
  const bothOrders = ok(a) && ok(b)
    && pa.harvestEnd === '2027-08-01' && pa.hw === undefined && pa.harvestMode === undefined && pa.note === 'laptop' && pa.price === 6
    && sa.length === 1 && same(sa[0].path, ['plantings', '#' + X1, 'hw+harvestMode+harvestEnd']) && same(sa[0].keys, ['hw', 'harvestMode', 'harvestEnd'])
    && same(sa[0].mine, { hw: 10, harvestMode: 'window' }) && same(sa[0].theirs, { harvestEnd: '2027-08-01' })
    && pb.hw === 10 && pb.harvestMode === 'window' && pb.harvestEnd === undefined && pb.note === 'laptop' && pb.price === 6
    && sb.length === 1 && same(sb[0].path, ['plantings', '#' + X1, 'hw+harvestMode+harvestEnd']) && same(sb[0].keys, ['hw', 'harvestMode', 'harvestEnd'])
    && same(sb[0].mine, { harvestEnd: '2027-08-01' }) && same(sb[0].theirs, { hw: 10, harvestMode: 'window' });
  // each of the three fields participates: hw vs harvestEnd (mode unchanged), and harvestMode vs harvestEnd (hw absent)
  const s2 = setP(s, X1, { harvestMode: 'window' });
  const r2a = M.merge(s2, setP(s2, X1, { hw: 10 }), setP(s2, X1, { harvestEnd: '2027-08-01' }));
  const r2b = M.merge(s2, setP(s2, X1, { harvestEnd: '2027-08-01' }), setP(s2, X1, { hw: 10 }));
  const hwVsEnd = ok(r2a) && ok(r2b)
    && planting(r2a.plan, X1).hw === undefined && planting(r2a.plan, X1).harvestMode === 'window' && planting(r2a.plan, X1).harvestEnd === '2027-08-01' && items(r2a, 'same-box').length === 1
    && planting(r2b.plan, X1).hw === 10 && planting(r2b.plan, X1).harvestMode === 'window' && planting(r2b.plan, X1).harvestEnd === undefined && items(r2b, 'same-box').length === 1;
  const r3a = M.merge(s, setP(s, X1, { harvestMode: 'season' }), setP(s, X1, { harvestEnd: '2027-08-01' }));
  const r3b = M.merge(s, setP(s, X1, { harvestEnd: '2027-08-01' }), setP(s, X1, { harvestMode: 'season' }));
  const modeVsEnd = ok(r3a) && ok(r3b)
    && planting(r3a.plan, X1).harvestMode === undefined && planting(r3a.plan, X1).harvestEnd === '2027-08-01' && items(r3a, 'same-box').length === 1
    && planting(r3b.plan, X1).harvestMode === 'season' && planting(r3b.plan, X1).harvestEnd === undefined && items(r3b, 'same-box').length === 1;
  // one device only changes harvest end (clearing an earlier last day), other changes an unrelated field: identical in both orders, no clash
  const s4 = setP(s, X1, { harvestEnd: '2027-07-20' }), l4 = setP(s4, X1, { hw: 10, harvestMode: 'window', harvestEnd: undefined }), p4 = setP(s4, X1, { note: 'from phone' });
  const r4a = M.merge(s4, l4, p4), r4b = M.merge(s4, p4, l4);
  const oneSide = ok(r4a) && ok(r4b) && same(planting(r4a.plan, X1), planting(r4b.plan, X1))
    && planting(r4a.plan, X1).hw === 10 && planting(r4a.plan, X1).harvestMode === 'window' && planting(r4a.plan, X1).harvestEnd === undefined && planting(r4a.plan, X1).note === 'from phone'
    && !r4a.report.items.length && !r4b.report.items.length;
  // a waiting planting joins the three fields whole too, in lrfNext and lrfNextKeep
  const wait = (plan, change) => { const w = [{ id: 'w-hw', cropId: 'c', date: '2027-05-01', wait: { s: 's1', k: 1, of: 2, every: 7 }, ...change }]; return { ...plan, lrfNext: { ...(plan.lrfNext || {}), waiting: w }, lrfNextKeep: { v: 1, savedAt: '2027-03-01T08:00:00.000Z', device: 'd', keep: { waiting: w } } }; };
  const sw = wait(FARM, {}), rw = M.merge(sw, wait(sw, { hw: 10, harvestMode: 'window' }), wait(sw, { harvestEnd: '2027-08-01' }));
  const w1 = rw.ok && rw.plan.lrfNext.waiting[0], w2 = rw.ok && rw.plan.lrfNextKeep.keep.waiting[0];
  const waitingOk = ok(rw) && w1.harvestEnd === '2027-08-01' && w1.hw === undefined && w1.harvestMode === undefined
    && w2.harvestEnd === '2027-08-01' && w2.hw === undefined && w2.harvestMode === undefined && items(rw, 'same-box').length === 2;
  return [bothOrders && hwVsEnd && modeVsEnd && oneSide && waitingOk,
    { bothOrders, hwVsEnd, modeVsEnd, oneSide, waitingOk, pa: pa && [pa.hw, pa.harvestMode, pa.harvestEnd], pb: pb && [pb.hw, pb.harvestMode, pb.harvestEnd], sa, sb }];
});
tryCase('a crop\'s selling line is taken whole: a unit from one device never meets a price from the other; two crops\' lines are still joined', () => {
  const sell = (plan, id, line) => ({ ...plan, assumptions: { ...(plan.assumptions || {}), sell: { ...((plan.assumptions || {}).sell || {}), [id]: line } } });
  const s = sell(sell(FARM, 'crop.a', { unit: 'lb', price: 4 }), 'crop-b', { unit: 'lb', price: 3 });
  const r = M.merge(s, sell(s, 'crop.a', { unit: 'bunch', price: 4 }), sell(s, 'crop.a', { unit: 'lb', price: 5 })), a = r.ok && r.plan.assumptions.sell['crop.a'];
  const two = M.merge(s, sell(s, 'crop.a', { unit: 'bunch', price: 2 }), sell(s, 'crop-b', { unit: 'lb', price: 6 }));
  return [ok(r) && same(a, { unit: 'lb', price: 5 }) && items(r, 'same-box').length === 1 && ok(two) && two.plan.assumptions.sell['crop.a'].unit === 'bunch' && two.plan.assumptions.sell['crop-b'].price === 6 && !two.report.items.length, [a, r.report]];
});
tryCase('where a crop\'s days start and how many days less are one rule taken whole: from and less from two devices never mix', () => {
  const st = (plan, id, line) => ({ ...plan, assumptions: { ...(plan.assumptions || {}), starts: { ...((plan.assumptions || {}).starts || {}), [id]: line } } });
  const s = st(st(FARM, 'crop-a', { from: 'seed', less: 7 }), 'crop-b', { from: 'transplant', less: 14 });
  const m = st(st(s, 'crop-a', { from: 'direct', less: 14 }), 'crop-b', { from: 'sowing', less: 14 });
  const t = st(s, 'crop-b', { from: 'transplant', less: 10 });
  const r = M.merge(s, m, t);
  const said = items(r, 'same-box');
  return [ok(r)
    && same(r.plan.assumptions.starts['crop-a'], { from: 'direct', less: 14 })
    && same(r.plan.assumptions.starts['crop-b'], { from: 'transplant', less: 10 })
    && said.length === 1
    && said[0].path.join('.') === 'assumptions.starts.crop-b',
  r.ok ? [r.plan.assumptions.starts, r.report] : r.why];
});
tryCase('what the planner noted of an edit is taken whole, in the plan and in what a file keeps of it; a variety\'s photo is one file with its type', () => {
  const V = FARM.varieties[0];
  const fact = (plan, f) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), facts: { varieties: { [V.id]: f } } }, lrfNextKeep: { v: 1, savedAt: '2027-03-01T08:00:00.000Z', device: 'd', keep: { facts: { varieties: { [V.id]: f } } } },
    varieties: plan.varieties.map(v => (v.id === V.id ? { ...v, photo: f.photo } : v)) });
  const s = fact(FARM, { name: V.name, set: { dtm: 60 }, was: { dtm: 55 }, photo: { sha256: 'aa', mime: 'image/jpeg' } });
  const m = fact(s, { name: V.name, set: { dtm: 62 }, was: { dtm: 55 }, photo: { sha256: 'bb', mime: 'image/jpeg' } }), t = fact(s, { name: V.name, set: { dtm: 60, germ: 80 }, was: { dtm: 55, germ: 85 }, photo: { sha256: 'aa', mime: 'image/png' } });
  const r = M.merge(s, m, t), f = r.ok && r.plan.lrfNext.facts.varieties[V.id], k = r.ok && r.plan.lrfNextKeep.keep.facts.varieties[V.id], ph = r.ok && r.plan.varieties.find(v => v.id === V.id).photo;
  return [ok(r) && same(f.set, { dtm: 60, germ: 80 }) && same(f.was, { dtm: 55, germ: 85 }) && same(k, f) && same(ph, { sha256: 'aa', mime: 'image/png' }) && items(r, 'same-box').length === 3, [f, k, ph, r.report.items.map(x => x.path.join('.'))]];
});
tryCase('what a device notes for itself about the plan it holds is never reported: when it was loaded and from where, whether it has the farm photo', () => {
  const own = (plan, at, from, sha) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), importedAt: at, from, attic: 'cloud', mapImage: { mime: 'image/jpeg', sha256: sha } } });
  const s = own(FARM, '2027-03-01T08:00:00.000Z', 'a.zip', 'aa'), r = M.merge(s, setP(own(s, '2027-03-02T08:00:00.000Z', 'the cloud', 'bb'), X1, { note: 'mine' }), setP(own(s, '2027-03-03T08:00:00.000Z', 'b.zip', 'cc'), X2, { note: 'theirs' }));
  return [ok(r) && !r.report.items.length && planting(r.plan, X1).note === 'mine' && planting(r.plan, X2).note === 'theirs' && r.plan.lrfNext.mapImage.sha256 === 'cc', r.report];
});
tryCase('three plans as files hold them: with nothing of its own to add, this device gets the cloud\'s very text; what was taken in is counted', () => {
  const file = (plan, at, dev) => JSON.stringify({ ...plan, lrfNext: { ...(plan.lrfNext || {}), importedAt: at }, lrfNextKeep: { v: 1, savedAt: at, device: dev, keep: {} } });
  const t = record(setP(FARM, X2, { note: 'theirs' }), A1.id, 'sow', DAY, theirs()), tText = file(t, '2027-03-03T08:00:00.000Z', 'd-theirs');
  const quiet = M.joinTexts(file(FARM, '2027-03-01T08:00:00.000Z', 'd-mine'), file(FARM, '2027-03-04T08:00:00.000Z', 'd-mine'), tText, { order: SL.DONE_ORDER });
  const busy = M.joinTexts(file(FARM, '2027-03-01T08:00:00.000Z', 'd-mine'), file(setP(FARM, X1, { note: 'mine' }), '2027-03-02T08:00:00.000Z', 'd-mine'), tText, { order: SL.DONE_ORDER });
  const bad = M.joinTexts('{', tText, tText);
  return [ok(quiet) && quiet.same === true && quiet.text === tText && quiet.taken.recorded.sow === 1 && quiet.taken.changed === 1 && quiet.taken.lists.includes('seedInventory') && quiet.taken.any
    && ok(busy) && busy.same === false && JSON.parse(busy.text).plantings.find(p => p.id === X1).note === 'mine' && busy.taken.recorded.sow === 1 && bad.ok === false, [quiet.same, quiet.taken, busy.same, busy.taken, bad.why]];
});
tryCase('a list of plain values is one value: an order of beds changed on both sides is the cloud\'s, and reported', () => {
  const order = (plan, ids) => ({ ...plan, gardens: plan.gardens.map(g => (g.id === GARDEN.id ? { ...g, bedOrder: { ...g.bedOrder, ids } } : g)) });
  const ids = GARDEN.bedOrder.ids, a = ids.slice().reverse(), b = [...ids.slice(1), ids[0]];
  const r = M.merge(FARM, order(FARM, a), order(FARM, b));
  return [ok(r) && M.same(r.plan.gardens.find(g => g.id === GARDEN.id).bedOrder.ids, b) && items(r, 'same-box').length === 1, r.report.items.length];
});
tryCase('a list of objects that have no ids, and no rule of its own, is one value', () => {
  const s = { ...FARM, loose: [{ a: 1 }, { a: 2 }] }, r = M.merge(s, { ...s, loose: [{ a: 1 }, { a: 2 }, { a: 3 }] }, { ...s, loose: [{ a: 9 }, { a: 2 }] });
  return [ok(r) && M.same(r.plan.loose, [{ a: 9 }, { a: 2 }]) && items(r, 'same-box').length === 1, r.plan && r.plan.loose];
});
tryCase('the farm\'s settings are joined key by key', () => {
  const set = (plan, change) => ({ ...plan, settings: { ...plan.settings, ...change } });
  const r = M.merge(FARM, set(FARM, { germ: 80 }), set(FARM, { buffer: 15, turnover: 9 }));
  return [ok(r) && r.plan.settings.germ === 80 && r.plan.settings.buffer === 15 && r.plan.settings.turnover === 9 && r.plan.settings.frostLast === FARM.settings.frostLast && !r.report.items.length, r.plan && r.plan.settings];
});
// a planting's place and its day
tryCase('a planting\'s place is one value: moved to another bed here and shifted along its bed there, the cloud\'s place stands whole', () => {
  const other = FARM.beds.find(b => b.id !== planting(FARM, X1).bedId).id;
  const r = M.merge(FARM, setP(FARM, X1, { bedId: other }), setP(FARM, X1, { startFt: 5, ft: 10 })), p = planting(r.plan, X1), said = items(r, 'same-box');
  return [ok(r) && p.bedId === planting(FARM, X1).bedId && p.startFt === 5 && p.ft === 10 && said.length === 1 && said[0].mine.bedId === other, [p.bedId, said]];
});
tryCase('a planting moved to another bed here and to another day there: both, since place and day are two things', () => {
  const other = FARM.beds.find(b => b.id !== planting(FARM, X1).bedId).id;
  const r = M.merge(FARM, setP(FARM, X1, { bedId: other }), setP(FARM, X1, { date: '2027-06-06' })), p = planting(r.plan, X1);
  return [ok(r) && p.bedId === other && p.date === '2027-06-06' && !r.report.items.length, [p.bedId, p.date, r.report]];
});
// a planting that waits to be placed
tryCase('a planting put on a bed on one side and changed as it waited on the other is on its bed once, and the report says so', () => {
  const w = { ...planting(FARM, X1), id: 'waits-1' }; delete w.bedId;
  const s = { ...FARM, lrfNext: { ...(FARM.lrfNext || {}), waiting: [w] } };
  const placed = { ...s, plantings: [...s.plantings, { ...w, bedId: planting(FARM, X1).bedId }], lrfNext: { ...s.lrfNext, waiting: [] } }, edited = { ...s, lrfNext: { ...s.lrfNext, waiting: [{ ...w, date: '2027-07-07' }] } };
  const a = M.merge(s, placed, edited), b = M.merge(s, edited, placed);
  return [ok(a) && ok(b) && [a, b].every(r => r.plan.plantings.filter(p => p.id === 'waits-1').length === 1 && !r.plan.lrfNext.waiting.length && items(r, 'placed-and-waiting').length === 1), [a.why, b.why, a.report, b.report]];
});
// #312: fertilizer injectors
tryCase('two devices editing different injectors or adding separate injectors keep both', () => {
  const wf = (plan, list) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), feedInjectors: list } } });
  const i1 = { id: 'inj-1', name: 'Injector 1', strength: 1.5, plantingIds: [], gardenIds: [] };
  const i2 = { id: 'inj-2', name: 'Injector 2', strength: 2.7, plantingIds: [], gardenIds: [] };
  const s = wf(FARM, [i1, i2]);
  const m = wf(s, [{ ...i1, strength: 2.0 }, i2]);
  const t = wf(s, [i1, { ...i2, plantingIds: [X1] }]);
  const r = M.merge(s, m, t);
  const both = M.merge(FARM, wf(FARM, [i1]), wf(FARM, [i2]));
  const diffFields = M.merge(s, wf(s, [{ ...i1, name: 'Main' }, i2]), wf(s, [{ ...i1, strength: 3.1 }, i2]));
  const out = r.ok && r.plan.lrfNext.waterFeed.feedInjectors;
  const m1 = out && out.find(x => x.id === 'inj-1'), m2 = out && out.find(x => x.id === 'inj-2');
  const df = diffFields.ok && diffFields.plan.lrfNext.waterFeed.feedInjectors.find(x => x.id === 'inj-1');
  return [ok(r) && m1.strength === 2.0 && same(m2.plantingIds, [X1]) && !r.report.items.length
    && ok(both) && both.plan.lrfNext.waterFeed.feedInjectors.length === 2 && !both.report.items.length
    && ok(diffFields) && df.name === 'Main' && df.strength === 3.1, [r.why, both.why, diffFields.why]];
});
tryCase('two devices assigning the same planting to different injectors keep the cloud\'s assignment and strip the other', () => {
  const wf = (plan, list) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), feedInjectors: list } } });
  const i1 = { id: 'inj-1', name: 'Injector 1', strength: 2.0, plantingIds: [], gardenIds: [] };
  const i2 = { id: 'inj-2', name: 'Injector 2', strength: 2.7, plantingIds: [], gardenIds: [] };
  const s = wf(FARM, [i1, i2]);
  const r = M.merge(s, wf(s, [{ ...i1, plantingIds: [X1] }, i2]), wf(s, [i1, { ...i2, plantingIds: [X1] }]));
  const out = r.ok && r.plan.lrfNext.waterFeed.feedInjectors;
  const j1 = out && out.find(x => x.id === 'inj-1'), j2 = out && out.find(x => x.id === 'inj-2');
  return [ok(r) && same(j1.plantingIds, []) && same(j2.plantingIds, [X1]) && items(r, 'same-box').length >= 1, [r.why, out, r.report.items]];
});
tryCase('a whole garden assigned on one device and a planting in that garden assigned on the cloud keeps both without overlap', () => {
  const g0 = FARM.gardens.find(g => FARM.beds.some(b => b.gardenId === g.id && FARM.plantings.some(p => p.bedId === b.id)));
  const gPlantings = FARM.plantings.filter(p => FARM.beds.some(b => b.id === p.bedId && b.gardenId === g0.id));
  if (!g0 || gPlantings.length < 2) return [false, 'no garden with two plantings'];
  const pTarget = gPlantings[0].id;
  const wf = (plan, list) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), feedInjectors: list } } });
  const i1 = { id: 'inj-1', name: 'Injector 1', strength: 2.0, plantingIds: [], gardenIds: [] };
  const i2 = { id: 'inj-2', name: 'Injector 2', strength: 2.7, plantingIds: [], gardenIds: [] };
  const s = wf(FARM, [i1, i2]);
  const r = M.merge(s, wf(s, [{ ...i1, gardenIds: [g0.id] }, i2]), wf(s, [i1, { ...i2, plantingIds: [pTarget] }]));
  const out = r.ok && r.plan.lrfNext.waterFeed.feedInjectors;
  const j1 = out && out.find(x => x.id === 'inj-1'), j2 = out && out.find(x => x.id === 'inj-2');
  return [ok(r) && same(j1.gardenIds, []) && !j1.plantingIds.includes(pTarget) && j1.plantingIds.length === gPlantings.length - 1
    && same(j2.plantingIds, [pTarget]), [r.why, j1, j2]];
});
tryCase('two devices adding their first injectors from an old plan with the same planting, and lrfNextKeep file joins, strip the overlap cleanly', () => {
  const i1 = { id: 'inj-1', name: 'Injector 1', strength: 2.0, plantingIds: [X1], gardenIds: [] };
  const i2 = { id: 'inj-2', name: 'Injector 2', strength: 2.7, plantingIds: [X1], gardenIds: [] };
  const withWf = (plan, list) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), feedInjectors: list } } });
  const freshConflict = M.merge(FARM, withWf(FARM, [i1]), withWf(FARM, [i2]));
  const fcOut = freshConflict.ok && freshConflict.plan.lrfNext.waterFeed.feedInjectors;
  const fc1 = fcOut && fcOut.find(x => x.id === 'inj-1'), fc2 = fcOut && fcOut.find(x => x.id === 'inj-2');
  const keepFile = (list, at, dev) => JSON.stringify({ ...FARM, lrfNextKeep: { v: 1, savedAt: at, device: dev, keep: { waterFeed: { feedInjectors: list } } } });
  const kj = M.joinTexts(
    keepFile([{ ...i1, plantingIds: [] }, { ...i2, plantingIds: [] }], '2027-03-01T08:00:00.000Z', 'd-start'),
    keepFile([i1, { ...i2, plantingIds: [] }], '2027-03-02T08:00:00.000Z', 'd-mine'),
    keepFile([{ ...i1, plantingIds: [] }, i2], '2027-03-03T08:00:00.000Z', 'd-theirs')
  );
  const kOut = kj.ok && kj.plan.lrfNextKeep.keep.waterFeed.feedInjectors;
  const k1 = kOut && kOut.find(x => x.id === 'inj-1'), k2 = kOut && kOut.find(x => x.id === 'inj-2');
  return [ok(freshConflict) && same(fc1.plantingIds, []) && same(fc2.plantingIds, [X1])
    && ok(kj) && same(k1.plantingIds, []) && same(k2.plantingIds, [X1]), [freshConflict.why, fcOut, kj.why, kOut]];
});
// #313: yearly soil lab baselines and sample links
tryCase('two devices adding separate lab reports or sample links keep both, while edits to one report take cloud whole', () => {
  const g0 = FARM.gardens[0].id;
  const withLab = (plan, reports, samples) => ({
    ...plan,
    lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), labReports: reports, ...(samples ? { labSamples: samples } : {}) } },
  });
  const r1 = { id: 'lab-1', gardenId: g0, bedIds: [], sampleName: 'House A', labNumber: 'L1', date: '2027-03-10', solubleSalts: 1.1, nitrate: 8, ammonium: null, ph: null, organicMatter: null };
  const r2 = { id: 'lab-2', gardenId: g0, bedIds: [], sampleName: 'House A July', labNumber: 'L2', date: '2027-07-10', solubleSalts: 2.6, nitrate: 140, ammonium: null, ph: null, organicMatter: null };
  const both = M.merge(FARM, withLab(FARM, [r1], { 'house a': { sampleName: 'House A', gardenId: g0, bedIds: [] } }), withLab(FARM, [r2], { 'house a july': { sampleName: 'House A July', gardenId: g0, bedIds: [] } }));
  const sameRec = M.merge(
    withLab(FARM, [r1]),
    withLab(FARM, [{ ...r1, solubleSalts: 1.5, nitrate: 9 }]),
    withLab(FARM, [{ ...r1, ph: 6.4 }])
  );
  const outSame = sameRec.ok && sameRec.plan.lrfNext.waterFeed.labReports[0];
  return [ok(both) && both.plan.lrfNext.waterFeed.labReports.length === 2 && !both.report.items.length
    && ok(sameRec) && outSame.ph === 6.4 && outSame.solubleSalts === 1.1 && items(sameRec, 'same-box').length >= 1, [both.why, sameRec.why, outSame]];
});
tryCase('one lab report typed offline on both devices is kept once (cloud stands) and passes the five tests, in plan and lrfNextKeep file', () => {
  const g0 = FARM.gardens[0].id;
  const rMine = { id: 'lab-m', gardenId: g0, bedIds: [], sampleName: '  House   A ', labNumber: 'l-1', date: '2027-03-10', solubleSalts: 1.1, nitrate: 8, ammonium: null, ph: null, organicMatter: null };
  const rTheirs = { id: 'lab-t', gardenId: g0, bedIds: [], sampleName: 'House A', labNumber: 'L-1', date: '2027-03-10', solubleSalts: 1.1, nitrate: 8, ammonium: null, ph: null, organicMatter: null };
  const rDiff = { id: 'lab-diff', gardenId: g0, bedIds: [], sampleName: 'House A', labNumber: 'L-1', date: '2027-03-10', solubleSalts: 2.6, nitrate: 8, ammonium: null, ph: null, organicMatter: null };
  const withLab = (plan, list) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), labReports: list } } });
  const dedup = M.merge(FARM, withLab(FARM, [rMine]), withLab(FARM, [rTheirs]));
  const distinct = M.merge(FARM, withLab(FARM, [rDiff]), withLab(FARM, [rTheirs]));
  const keepFile = (list, at, dev) => JSON.stringify({ ...FARM, lrfNextKeep: { v: 1, savedAt: at, device: dev, keep: { waterFeed: { labReports: list } } } });
  const kj = M.joinTexts(
    keepFile([], '2027-03-01T08:00:00.000Z', 'd-start'),
    keepFile([rMine], '2027-03-02T08:00:00.000Z', 'd-mine'),
    keepFile([rTheirs], '2027-03-03T08:00:00.000Z', 'd-theirs')
  );
  return [ok(dedup) && dedup.plan.lrfNext.waterFeed.labReports.length === 1 && dedup.plan.lrfNext.waterFeed.labReports[0].id === 'lab-t'
    && items(dedup, 'lab-report-twice').length === 1
    && ok(distinct) && distinct.plan.lrfNext.waterFeed.labReports.length === 2
    && ok(kj) && kj.plan.lrfNextKeep.keep.waterFeed.labReports.length === 1 && kj.plan.lrfNextKeep.keep.waterFeed.labReports[0].id === 'lab-t',
    [dedup.why, dedup.report, distinct.why, kj.why]];
});

tryCase('one fertility check entered offline on both devices is kept once (cloud wins) while distinct checks both stand, and crop targets are taken whole', () => {
  const g0 = FARM.gardens[0].id;
  const b0 = FARM.beds.find(b => b.gardenId === g0).id;
  const p0 = FARM.plantings.find(p => p.bedId === b0) || FARM.plantings[0];
  const withFert = (plan, checks, targets) => ({
    ...plan,
    lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), fertilityChecks: checks, ...(targets ? { cropTargets: targets } : {}) } },
  });
  const baseTarget = { id: 'pepper_grow_bags', label: 'Peppers, grow bags', cropId: '', cropIds: ['pepper'], method: 'grow_bags', judgedBy: 'drain', feedMin: 2.5, feedMax: 3.0, rootMin: 3.5, rootMax: 4.0, source: 'Alberta Agriculture', none: false };
  const base = withFert(FARM, [], { pepper_grow_bags: baseTarget });
  const cMine = { id: 'fc-m', plantingId: p0.id, cropId: p0.cropId, bedId: p0.bedId, gardenId: g0, date: '2027-05-12', method: 'drain', ec: 3.7, baseline: false, note: 'Midday' };
  const cTheirs = { id: 'fc-t', plantingId: p0.id, cropId: p0.cropId, bedId: p0.bedId, gardenId: g0, date: '2027-05-12', method: 'drain', ec: 3.7, baseline: false, note: 'Midday' };
  const cDiff = { id: 'fc-diff', plantingId: p0.id, cropId: p0.cropId, bedId: p0.bedId, gardenId: g0, date: '2027-05-19', method: 'drain', ec: 3.9, baseline: false, note: 'Evening' };
  const mDup = withFert(base, [cMine], { pepper_grow_bags: baseTarget });
  const tDup = withFert(base, [cTheirs], { pepper_grow_bags: { ...baseTarget, rootMax: 4.2 } });
  const mWholeDiff = withFert(base, [cMine], { pepper_grow_bags: { ...baseTarget, rootMax: 3.9 } });
  const tDistinct = withFert(base, [cDiff], { pepper_grow_bags: baseTarget });
  const keepFile = (list, at, dev) => JSON.stringify({ ...FARM, lrfNextKeep: { v: 1, savedAt: at, device: dev, keep: { waterFeed: { fertilityChecks: list } } } });
  const dedup = M.merge(base, mDup, tDup);
  const distinct = M.merge(base, mWholeDiff, tDup);
  const keepMerge = M.joinTexts(
    keepFile([], '2027-05-01T08:00:00.000Z', 'd-start'),
    keepFile([cMine], '2027-05-02T08:00:00.000Z', 'd-mine'),
    keepFile([cTheirs], '2027-05-03T08:00:00.000Z', 'd-theirs')
  );
  const distinctOnly = M.merge(base, mDup, tDistinct);
  return [ok(dedup) && dedup.plan.lrfNext.waterFeed.fertilityChecks.length === 1 && dedup.plan.lrfNext.waterFeed.fertilityChecks[0].id === 'fc-t'
    && items(dedup, 'fertility-check-twice').length === 1
    && ok(distinct) && distinct.plan.lrfNext.waterFeed.cropTargets.pepper_grow_bags.rootMax === 4.2
    && ok(distinctOnly) && distinctOnly.plan.lrfNext.waterFeed.fertilityChecks.length === 2
    && ok(keepMerge) && keepMerge.plan.lrfNextKeep.keep.waterFeed.fertilityChecks.length === 1 && keepMerge.plan.lrfNextKeep.keep.waterFeed.fertilityChecks[0].id === 'fc-t',
    [dedup.why, dedup.report, distinct.why, distinctOnly.why, keepMerge.why]];
});

// a recording is one unit
tryCase('what the merge reads in the seed log is what the planner writes there: a sowing\'s draw, and its return', () => {
  const d = mine(), sown = record(FARM, A1.id, 'sow', DAY, d), back = takeBack(sown, A1.id, 'sow', d), log = back.seedInventory.adjustments.slice(-2);
  const batch = planting(sown, A1.id).workflow.seedUse[0].batchId;
  return [log[0].kind === 'use' && log[0].reason.startsWith(`Reviewed sowing ${batch}: `) && log[1].kind === 'count' && log[1].reason.startsWith(`Sowing ${batch} taken back: `) && lot(back, LOT).quantity === HELD, log.map(e => [e.kind, e.reason])];
});
tryCase('a sowing ticked here while the cloud\'s plan changed elsewhere: sown, and the seed is off its lot', () => {
  const r = M.merge(FARM, record(FARM, A1.id, 'sow', DAY, mine()), setP(FARM, X1, { note: 't' })), p = planting(r.plan, A1.id);
  return [ok(r) && p.done.sow === DAY && p.workflow.history.length === 1 && draws(r.plan, LOT) === A1.need && lot(r.plan, LOT).quantity === HELD - A1.need && planting(r.plan, X1).note === 't' && !r.report.items.length, [p.done, lot(r.plan, LOT).quantity, r.report]];
});
tryCase('two sowings of one variety, one ticked on each device: both sown, and both amounts are off the one lot', () => {
  const r = M.merge(FARM, record(FARM, A1.id, 'sow', DAY, mine()), record(FARM, A2.id, 'sow', DAY, theirs()));
  const log = r.plan.seedInventory.adjustments.filter(e => e.lotId === LOT && e.kind === 'use');
  return [ok(r) && planting(r.plan, A1.id).done.sow === DAY && planting(r.plan, A2.id).done.sow === DAY && lot(r.plan, LOT).quantity === HELD - A1.need - A2.need && log.length === 2 && !r.report.items.length, [lot(r.plan, LOT).quantity, HELD, A1.need, A2.need, r.report]];
});
tryCase('one sowing ticked on both devices draws seed once: the cloud\'s stands whole, this device\'s is dropped whole, and the report says so', () => {
  const m = record(FARM, A1.id, 'sow', DAY, mine()), t = record(FARM, A1.id, 'sow', E.d2s(E.addDays(E.s2d(DAY), -1)), theirs());
  const r = M.merge(FARM, m, t), p = planting(r.plan, A1.id), said = items(r, 'recorded-twice');
  const batches = new Set(p.workflow.seedUse.map(u => u.batchId)), theirBatch = planting(t, A1.id).workflow.seedUse[0].batchId;
  return [ok(r) && p.done.sow === planting(t, A1.id).done.sow && p.workflow.history.length === 1 && batches.size === 1 && batches.has(theirBatch) && draws(r.plan, LOT) === A1.need && lot(r.plan, LOT).quantity === HELD - A1.need
    && said.length === 1 && said[0].id === A1.id && said[0].job === 'sow' && said[0].mine === DAY, [p.done, [...batches], lot(r.plan, LOT).quantity, r.report]];
});
tryCase('and the same on the same day: still once', () => {
  const r = M.merge(FARM, record(FARM, A1.id, 'sow', DAY, mine()), record(FARM, A1.id, 'sow', DAY, theirs()));
  return [ok(r) && lot(r.plan, LOT).quantity === HELD - A1.need && draws(r.plan, LOT) === A1.need && planting(r.plan, A1.id).workflow.history.length === 1 && items(r, 'recorded-twice').length === 1, [lot(r.plan, LOT).quantity, r.report]];
});
tryCase('a send whose answer was lost: the cloud holds this device\'s own sowing already, and it is counted once', () => {
  const sent = record(FARM, A1.id, 'sow', DAY, mine()), m = setP(sent, X1, { note: 'made after the send' });
  const r = M.merge(FARM, m, sent), again = M.merge(FARM, sent, sent);
  return [ok(r) && lot(r.plan, LOT).quantity === HELD - A1.need && draws(r.plan, LOT) === A1.need && planting(r.plan, A1.id).workflow.history.length === 1 && planting(r.plan, X1).note === 'made after the send' && !r.report.items.length && again.plan === sent, [lot(r.plan, LOT).quantity, r.report]];
});
tryCase('the same count of a lot seen twice is one count, and a second count made after it is kept', () => {
  const d = mine(), sent = countLot(FARM, LOT, HELD - 7, d), m = countLot(sent, LOT, HELD - 9, d);
  const r = M.merge(FARM, m, { ...sent, settings: { ...sent.settings, buffer: 12 } });
  return [ok(r) && lot(r.plan, LOT).quantity === HELD - 9 && r.plan.settings.buffer === 12 && !r.report.items.length, [lot(r.plan, LOT).quantity, r.report]];
});
tryCase('more drawn on two devices than a lot holds: it stops at zero, the rest is seed used without a counted lot, nothing is asked and the report says so', () => {
  const r = M.merge(FARM, record(FARM, T1.id, 'sow', T1.planned, mine()), record(FARM, T2.id, 'sow', T2.planned, theirs())), short = T1.need + T2.need - SMALLQ, said = items(r, 'seed-short');
  return [ok(r) && lot(r.plan, SMALL).quantity === 0 && draws(r.plan, SMALL) === SMALLQ && loose(r.plan, T1.id) === short && loose(r.plan, T2.id) === 0 && said.length === 1 && said[0].id === SMALL && said[0].short === short
    && planting(r.plan, T1.id).workflow.seedUse.reduce((n, u) => n + u.quantity, 0) === T1.need, [lot(r.plan, SMALL).quantity, draws(r.plan, SMALL), loose(r.plan, T1.id), short, r.why, r.report]];
});
tryCase('a sowing taken back here while the cloud\'s plan changed elsewhere: its seed is back on the lot, once', () => {
  const s = record(FARM, A1.id, 'sow', DAY, device('before', 6));
  const r = M.merge(s, takeBack(s, A1.id, 'sow', mine()), record(s, A2.id, 'sow', DAY, theirs()));
  return [ok(r) && !planting(r.plan, A1.id).done && !planting(r.plan, A1.id).workflow.seedUse && lot(r.plan, LOT).quantity === HELD - A2.need && draws(r.plan, LOT) === A2.need && !r.report.items.length, [lot(r.plan, LOT).quantity, r.report]];
});
tryCase('a sowing taken back on both devices: its seed goes back once, not twice', () => {
  const s = record(FARM, A1.id, 'sow', DAY, device('before', 6));
  const r = M.merge(s, takeBack(s, A1.id, 'sow', mine()), takeBack(s, A1.id, 'sow', theirs()));
  return [ok(r) && !planting(r.plan, A1.id).done && lot(r.plan, LOT).quantity === HELD && draws(r.plan, LOT) === 0, [lot(r.plan, LOT).quantity, HELD, r.why, r.report]];
});
tryCase('taken back here, taken back and sown again there: the cloud\'s sowing stands, and the lot is short by one sowing', () => {
  const s = record(FARM, A1.id, 'sow', DAY, device('before', 6)), d = theirs();
  const t = record(takeBack(s, A1.id, 'sow', d), A1.id, 'sow', DAY, d), r = M.merge(s, takeBack(s, A1.id, 'sow', mine()), t), p = planting(r.plan, A1.id);
  return [ok(r) && p.done.sow === DAY && new Set(p.workflow.seedUse.map(u => u.batchId)).size === 1 && lot(r.plan, LOT).quantity === HELD - A1.need && items(r, 'recorded-twice').length === 1, [p.done, lot(r.plan, LOT).quantity, r.why, r.report]];
});
tryCase('a sowing recorded here on a planting the other device moved: the recorded bed and day stand, and the move is reported, not applied', () => {
  const other = FARM.beds.find(b => b.id !== planting(FARM, A1.id).bedId).id, moved = setP(FARM, A1.id, { bedId: other, date: '2027-08-08' });
  const a = M.merge(FARM, record(FARM, A1.id, 'sow', DAY, mine()), moved), b = M.merge(FARM, moved, record(FARM, A1.id, 'sow', DAY, theirs()));
  const fine = (r, whose) => { const p = planting(r.plan, A1.id), said = items(r, 'move-not-applied'); return ok(r) && p.done.sow === DAY && p.bedId === planting(FARM, A1.id).bedId && p.date === planting(FARM, A1.id).date && said.length === 2 && said.every(x => x.whose === whose && x.id === A1.id) && lot(r.plan, LOT).quantity === HELD - A1.need; };
  return [fine(a, 'theirs') && fine(b, 'mine'), [a.why, b.why, a.report, b.report]];
});
tryCase('a sowing recorded late pushes its planting out; the other device\'s own change of day is reported, and the pushed day stands', () => {
  const late = E.d2s(E.addDays(E.s2d(DAY), 9)), m = record(FARM, A1.id, 'sow', late, mine()), pushed = planting(m, A1.id).date;
  const r = M.merge(FARM, m, setP(FARM, A1.id, { date: E.d2s(E.addDays(E.s2d(planting(FARM, A1.id).date), 2)), note: 'kept' })), p = planting(r.plan, A1.id);
  return [pushed !== planting(FARM, A1.id).date && ok(r) && p.date === pushed && p.done.sow === late && p.note === 'kept' && items(r, 'move-not-applied').length === 1, [pushed, p.date, r.report]];
});
tryCase('a job that draws no seed, recorded on both devices on different days: the cloud\'s day, one line of history, reported', () => {
  const s = record(FARM, A1.id, 'sow', DAY, device('before', 6)), d1 = E.d2s(E.addDays(E.s2d(DAY), 20)), d2 = E.d2s(E.addDays(E.s2d(DAY), 22));
  const r = M.merge(s, record(s, A1.id, 'harden', d1, mine(), { follow: false }), record(s, A1.id, 'harden', d2, theirs(), { follow: false })), p = planting(r.plan, A1.id);
  return [ok(r) && p.done.harden === d2 && p.done.sow === DAY && p.workflow.history.filter(x => x.kind === 'harden').length === 1 && items(r, 'recorded-twice').length === 1 && lot(r.plan, LOT).quantity === HELD - A1.need, [p.done, r.report]];
});
// a planting that is potted up and hardened off, found on the farm: its sowing recorded, then one of the two jobs on each device
const POT = FARM.plantings.find(p => { const k = W.steps(e0, p).map(st => st.kind); return k.includes('sow') && k.includes('potup') && k.includes('harden'); });
const potted = () => {
  const day = kind => W.steps(e0, POT).find(st => st.kind === kind).planned, s = record(FARM, POT.id, 'sow', E.d2s(day('sow')), device('before', 6));
  const late = E.d2s(E.addDays(day('harden'), 5)), pot = E.d2s(day('potup'));
  return { s, late, pot, hardened: record(s, POT.id, 'harden', late, mine()), pottedUp: record(s, POT.id, 'potup', pot, theirs()) };
};
tryCase('two different jobs, one on each device, and one of them pushed the planting out: both stand, and the pushed day is kept whichever device reached the cloud first', () => {
  const { s, late, pot, hardened, pottedUp } = potted(), pushed = planting(hardened, POT.id).date;
  const a = M.merge(s, hardened, pottedUp), b = M.merge(s, pottedUp, hardened);
  const fine = r => { const p = planting(r.plan, POT.id), line = p.workflow.history.find(x => x.kind === 'harden'); return ok(r) && p.date === pushed && line.follow.to === pushed && p.done.harden === late && p.done.potup === pot && !!p.done.sow && !r.report.items.length; };
  return [pushed !== planting(s, POT.id).date && planting(pottedUp, POT.id).date === planting(s, POT.id).date && fine(a) && fine(b), [pushed, a.why, b.why, a.plan && planting(a.plan, POT.id).date, b.plan && planting(b.plan, POT.id).date, a.report, b.report]];
});
tryCase('two different jobs, one on each device, and each device also changed the day: the cloud\'s day stands, and this device\'s is reported', () => {
  const { s, late, pot, hardened, pottedUp } = potted(), r = M.merge(s, hardened, setP(pottedUp, POT.id, { date: '2027-09-09' })), p = planting(r.plan, POT.id), said = items(r, 'move-not-applied');
  return [ok(r) && p.date === '2027-09-09' && p.done.harden === late && p.done.potup === pot && said.length === 1 && said[0].whose === 'mine' && said[0].what === 'day', [p.date, r.report]];
});
tryCase('two different jobs of one planting, one recorded on each device: both stand', () => {
  const s = record(FARM, A1.id, 'sow', DAY, device('before', 6)), d1 = E.d2s(E.addDays(E.s2d(DAY), 20));
  const r = M.merge(s, setP(s, A1.id, { note: 'm' }), record(s, A1.id, 'harden', d1, theirs(), { follow: false })), p = planting(r.plan, A1.id);
  return [ok(r) && p.done.harden === d1 && p.done.sow === DAY && p.note === 'm' && p.workflow.history.length === 2 && !r.report.items.length, [p.done, r.report]];
});
// what a second reader found (the pull request says who): each of these gave a wrong plan and reported nothing
tryCase('a send whose answer was lost, and that sowing then taken back here: it is not sown, and its seed is back on the lot', () => {
  const d = mine(), sent = record(FARM, A1.id, 'sow', DAY, d), m = takeBack(sent, A1.id, 'sow', d);
  const a = M.merge(FARM, m, sent), b = M.merge(FARM, m, setP(sent, X1, { note: 't' }));
  const fine = r => ok(r) && !planting(r.plan, A1.id).done && !planting(r.plan, A1.id).workflow.seedUse && planting(r.plan, A1.id).workflow.history.length === 2 && lot(r.plan, LOT).quantity === HELD && !r.report.items.length;
  return [fine(a) && fine(b) && planting(b.plan, X1).note === 't', [a.why, b.why, a.plan && lot(a.plan, LOT).quantity, a.report]];
});
tryCase('recorded and taken back here, recorded there: the cloud\'s sowing stands, and taking it back afterwards gives its seed back', () => {
  const d = mine(), m = takeBack(record(FARM, A1.id, 'sow', DAY, d), A1.id, 'sow', d), t = record(FARM, A1.id, 'sow', DAY, theirs());
  const r = M.merge(FARM, m, t), p = planting(r.plan, A1.id), last = p.workflow.history[p.workflow.history.length - 1];
  const after = takeBack(r.plan, A1.id, 'sow', device('later', 20));
  return [ok(r) && p.done.sow === DAY && last.action === 'complete' && last.sowingReview.batchId === p.workflow.seedUse[0].batchId && lot(r.plan, LOT).quantity === HELD - A1.need && !r.report.items.length
    && lot(after, LOT).quantity === HELD && !planting(after, A1.id).workflow.seedUse, [r.why, p.workflow.history.map(x => x.action), lot(after, LOT).quantity]];
});
tryCase('a sown planting taken out of the plan, on either device, keeps its seed used: the lot is as one device would have it', () => {
  const S = record(FARM, A1.id, 'sow', DAY, device('before', 6)), rm = (plan, id) => ({ ...plan, plantings: plan.plantings.filter(x => x.id !== id) }), d = mine();
  const rows = [[rm(S, A1.id), setP(S, X1, { note: 't' }), HELD - A1.need], [setP(S, X1, { note: 'm' }), rm(S, A1.id), HELD - A1.need],
    [rm(S, A1.id), record(S, A2.id, 'sow', DAY, theirs()), HELD - A1.need - A2.need], [rm(record(S, A2.id, 'sow', DAY, d), A2.id), setP(S, X1, { note: 't' }), HELD - A1.need - A2.need]];
  const got = rows.map(([m, t]) => M.merge(S, m, t));
  return [got.every((r, i) => ok(r) && lot(r.plan, LOT).quantity === rows[i][2] && !r.report.items.length), got.map(r => r.why || lot(r.plan, LOT).quantity)];
});
tryCase('a sowing taken back here on a planting the other device also changed: its lines and its seed are off the planting, and the change is kept', () => {
  const s = record(FARM, A1.id, 'sow', DAY, device('before', 6)), r = M.merge(s, takeBack(s, A1.id, 'sow', mine()), setP(s, A1.id, { note: 'theirs' })), p = planting(r.plan, A1.id);
  return [ok(r) && !p.done && !p.workflow.seedUse && p.workflow.history.map(x => x.action).join() === 'complete,clear-work' && p.note === 'theirs' && lot(r.plan, LOT).quantity === HELD && !r.report.items.length, [r.why, p.done, p.workflow, lot(r.plan || s, LOT).quantity]];
});
tryCase('two jobs, one on each device, in an order the planner refuses (sown after it was planted out): the cloud\'s stands, this device\'s is dropped with its seed, and the report says so', () => {
  const later = E.d2s(E.addDays(E.s2d(DAY), 20)), sooner = E.d2s(E.addDays(E.s2d(DAY), 5));
  const m = record(FARM, A1.id, 'sow', later, mine(), { follow: false }), t = record(FARM, A1.id, 'field', sooner, theirs(), { follow: false });
  const r = M.merge(FARM, m, t, { order: SL.DONE_ORDER }), p = planting(r.plan, A1.id), said = items(r, 'recorded-twice'), free = M.merge(FARM, m, t);
  let refused = false; try { record(t, A1.id, 'sow', later, mine(), { follow: false }); } catch (_) { refused = true; }
  return [refused && ok(r) && p.done.field === sooner && !p.done.sow && !p.workflow.seedUse && p.workflow.history.length === 1 && lot(r.plan, LOT).quantity === HELD && said.length === 1 && said[0].job === 'sow' && said[0].against === 'field' && said[0].mine === later
    && ok(free) && planting(free.plan, A1.id).done.sow === later, [refused, r.why, p.done, r.report]];
});
// what a third reader found (the pull request says who)
tryCase('a late sowing sent, its answer lost, then taken back here: the day it had pushed goes back with it', () => {
  const late = E.d2s(E.addDays(E.s2d(DAY), 9)), d = mine(), sent = record(FARM, A1.id, 'sow', late, d), here = takeBack(sent, A1.id, 'sow', d), r = M.merge(FARM, here, sent);
  return [planting(sent, A1.id).date !== planting(FARM, A1.id).date && ok(r) && !planting(r.plan, A1.id).done && planting(r.plan, A1.id).date === planting(here, A1.id).date && lot(r.plan, LOT).quantity === HELD, [r.why, planting(r.plan || here, A1.id).date, planting(here, A1.id).date, r.report]];
});
tryCase('a sowing sent, its answer lost, then the planting moved here: the move stands, with nothing to report', () => {
  const d = mine(), sent = record(FARM, A1.id, 'sow', DAY, d), other = FARM.beds.find(b => b.id !== planting(FARM, A1.id).bedId).id, here = setP(sent, A1.id, { bedId: other, date: '2027-07-07' });
  const r = M.merge(FARM, here, sent), p = planting(r.plan, A1.id);
  return [ok(r) && p.bedId === other && p.date === '2027-07-07' && p.done.sow === DAY && lot(r.plan, LOT).quantity === HELD - A1.need && !r.report.items.length, [r.why, p && [p.bedId, p.date], r.report]];
});
tryCase('a late sowing sent, its answer lost, then the day moved here: the day set here stands, though the sowing had pushed it', () => {
  const late = E.d2s(E.addDays(E.s2d(DAY), 9)), d = mine(), sent = record(FARM, A1.id, 'sow', late, d), here = setP(sent, A1.id, { date: '2027-07-07' });
  const r = M.merge(FARM, here, sent), p = planting(r.plan, A1.id);
  return [planting(sent, A1.id).date !== planting(FARM, A1.id).date && ok(r) && p.date === '2027-07-07' && p.done.sow === late && !r.report.items.length, [r.why, p && p.date, r.report]];
});
tryCase('two shared recordings that each pushed the planting out: the day after the last of them is the base, so a day changed on both sides is reported', () => {
  const day = kind => W.steps(e0, POT).find(st => st.kind === kind).planned, d = mine();
  const sown = record(FARM, POT.id, 'sow', E.d2s(E.addDays(day('sow'), 5)), d), first = planting(sown, POT.id).date;
  const hard = record(sown, POT.id, 'harden', E.d2s(E.addDays(W.steps(eng(sown), planting(sown, POT.id)).find(st => st.kind === 'harden').planned, 6)), d), last = planting(hard, POT.id).date;
  const r = M.merge(FARM, setP(hard, POT.id, { date: '2027-12-01' }), setP(hard, POT.id, { date: first })), p = planting(r.plan, POT.id), said = items(r, 'same-box').concat(items(r, 'move-not-applied'));
  return [first !== planting(FARM, POT.id).date && last !== first && ok(r) && p.date === first && said.length === 1, [first, last, r.why, p && p.date, r.report]];
});
tryCase('a sowing that pushed the planting long before, the planting since moved and shared, then moved here and its note changed there: the move stands', () => {
  const late = E.d2s(E.addDays(E.s2d(DAY), 9)), s = setP(record(FARM, A1.id, 'sow', late, device('before', 6)), A1.id, { date: '2027-08-08' });
  const r = M.merge(s, setP(s, A1.id, { date: '2027-12-01' }), setP(s, A1.id, { note: 't' })), p = planting(r.plan, A1.id);
  return [ok(r) && p.date === '2027-12-01' && p.note === 't' && !r.report.items.length, [r.why, p && p.date, r.report]];
});
tryCase('two jobs given back to the cloud\'s side one after the other: the joined jobs are in an order the planner accepts, and a later job can still be recorded', () => {
  const sow = E.d2s(E.addDays(E.s2d(DAY), 0)), hard = E.d2s(E.addDays(E.s2d(DAY), 15)), d0 = device('before', 6), s = record(record(FARM, A1.id, 'sow', sow, d0, { follow: false }), A1.id, 'harden', hard, d0, { follow: false });
  const d = mine(), m = record(record(takeBack(takeBack(s, A1.id, 'harden', d), A1.id, 'sow', d), A1.id, 'sow', E.d2s(E.addDays(E.s2d(DAY), 17)), d, { follow: false }), A1.id, 'harden', E.d2s(E.addDays(E.s2d(DAY), 25)), d, { follow: false });
  const t = record(s, A1.id, 'field', E.d2s(E.addDays(E.s2d(DAY), 20)), theirs(), { follow: false });
  const r = M.merge(s, m, t, { order: SL.DONE_ORDER }), p = planting(r.plan, A1.id), inOrder = SL.DONE_ORDER.every(([a, b]) => !p.done[a] || !p.done[b] || p.done[a] <= p.done[b]);
  let later = true; try { takeBack(r.plan, A1.id, 'field', device('later', 20)); } catch (_) { later = false; }
  return [ok(r) && inOrder && later && items(r, 'recorded-twice').length >= 2, [r.why, p && p.done, r.report]];
});
tryCase('a joined plan whose push was refused can be joined again, as this device\'s plan, with the plan it started from', () => {
  const m = record(FARM, A1.id, 'sow', DAY, mine()), t = record(FARM, A1.id, 'sow', DAY, theirs()), j = M.merge(FARM, m, t), t2 = setP(t, X1, { note: 'moved again' });
  const again = M.merge(FARM, j.plan, t2), fromCloud = M.merge(t, j.plan, t2);
  return [ok(j) && ok(again) && ok(fromCloud) && lot(again.plan, LOT).quantity === HELD - A1.need && planting(again.plan, X1).note === 'moved again', [j.why, again.why, fromCloud.why]];
});
tryCase('a joined plan in which a lot ran short can be joined again by either device', () => {
  const m = record(FARM, T1.id, 'sow', T1.planned, mine()), t = record(FARM, T2.id, 'sow', T2.planned, theirs()), j = M.merge(FARM, m, t);
  const t2 = countLot(t, SMALL, Math.max(0, lot(t, SMALL).quantity - 1), device('theirs2', 16)), m2 = setP(j.plan, X1, { note: 'm' });
  const a = M.merge(t, t2, j.plan), b = M.merge(j.plan, m2, setP(j.plan, X2, { note: 't' }));
  return [ok(j) && items(j, 'seed-short').length === 1 && ok(a) && ok(b) && lot(b.plan, SMALL).quantity === 0, [j.why, a.why, b.why]];
});
tryCase('sown here and then taken out of the plan, sown there: the planting is kept, sown once, and the report says this device\'s sowing still drew seed', () => {
  const d = mine(), m = { ...record(FARM, A1.id, 'sow', DAY, d), plantings: record(FARM, A1.id, 'sow', DAY, d).plantings }, mr = { ...m, plantings: m.plantings.filter(p => p.id !== A1.id) };
  const t = record(FARM, A1.id, 'sow', DAY, theirs()), r = M.merge(FARM, mr, t), said = items(r, 'sowing-of-removed-planting');
  return [ok(r) && planting(r.plan, A1.id).done.sow === DAY && said.length === 1 && said[0].whose === 'mine' && said[0].planting.includes(A1.id) && items(r, 'kept').length === 1, [r.why, r.report]];
});
tryCase('a sowing taken back here and the planting then taken out, the planting\'s note changed there: joined, the planting kept with the cloud\'s sowing and its seed', () => {
  const s = record(FARM, A1.id, 'sow', DAY, device('before', 6)), m = takeBack(s, A1.id, 'sow', mine()), mr = { ...m, plantings: m.plantings.filter(p => p.id !== A1.id) };
  const r = M.merge(s, mr, setP(s, A1.id, { note: 't' }));
  return [ok(r) && planting(r.plan, A1.id).note === 't' && planting(r.plan, A1.id).done.sow === DAY && lot(r.plan, LOT).quantity === HELD - A1.need && items(r, 'kept').length === 1, [r.why, r.report]];
});
tryCase('a plan whose plantings are not all records with ids, each id once, is not joined: nothing of this device is lost under one line of the report', () => {
  const m = setP(FARM, X2, { note: 'mine' }), noted = setP(FARM, X1, { note: 't' });
  const a = M.merge(FARM, m, { ...noted, plantings: [...noted.plantings, null] }), b = M.merge(FARM, m, { ...noted, plantings: [...noted.plantings, noted.plantings[0]] }), c = M.merge(FARM, m, { gardens: [], beds: [], plantings: [null] });
  return [[a, b, c].every(r => r.ok === false && /^The plan in the cloud has plantings .* each id once/.test(r.why) && !r.plan), [a.why, b.why, c.why]];
});
tryCase('waiting at the start, put on a bed on one device and taken off the list on the other: it is on its bed, and the report says so (both ways)', () => {
  const w = { ...planting(FARM, X1), id: 'waits-3' }; delete w.bedId;
  const s = { ...FARM, lrfNext: { ...(FARM.lrfNext || {}), waiting: [w] } };
  const placed = { ...s, plantings: [...s.plantings, { ...w, bedId: planting(FARM, X1).bedId }], lrfNext: { ...s.lrfNext, waiting: [] } }, dropped = { ...s, lrfNext: { ...s.lrfNext, waiting: [] } };
  const a = M.merge(s, placed, setP(dropped, X2, { note: 't' })), b = M.merge(s, setP(dropped, X2, { note: 'm' }), placed);
  const fine = (r, by) => ok(r) && r.plan.plantings.filter(p => p.id === 'waits-3').length === 1 && !r.plan.lrfNext.waiting.length && items(r, 'kept').length === 1 && items(r, 'kept')[0].id === 'waits-3' && items(r, 'kept')[0].removedBy === by;
  return [fine(a, 'theirs') && fine(b, 'mine'), [a.why, b.why, a.report, b.report]];
});
tryCase('a sowing day set by hand goes with the planting\'s day: the sowing day changed on one device and the day on the other, the cloud\'s two stand together and this device\'s is reported', () => {
  const s = setP(FARM, X1, { sowOn: '2027-03-03' }), r = M.merge(s, setP(s, X1, { sowOn: '2027-03-05' }), setP(s, X1, { date: '2027-06-06' })), p = planting(r.plan, X1);
  return [ok(r) && p.date === '2027-06-06' && p.sowOn === '2027-03-03' && items(r, 'same-box').length === 1, [p.date, p.sowOn, r.report]];
});
tryCase('a planting whose record of work cannot be read is joined by shape, and nothing stops', () => {
  const s = setP(FARM, X1, { done: 'not a record' }), r = M.merge(s, setP(s, X1, { note: 'm' }), setP(s, X1, { price: 3 })), p = planting(r.plan, X1);
  return [ok(r) && p.done === 'not a record' && p.note === 'm' && p.price === 3, [r.why, p]];
});
tryCase('a key of any name is a key like any other', () => {
  const odd = JSON.parse('{"__proto__": {"a": 1}}'), r = M.merge(FARM, { ...FARM, settings: { ...FARM.settings, ...odd, germ: 80 } }, { ...FARM, settings: { ...FARM.settings, buffer: 15 } });
  return [ok(r) && Object.prototype.hasOwnProperty.call(r.plan.settings, '__proto__') && r.plan.settings.germ === 80 && r.plan.settings.buffer === 15 && JSON.stringify(r.plan.settings).includes('"__proto__":{"a":1}'), r.why];
});
// seed on hand
tryCase('a lot counted by hand here and drawn on by a sowing there: both are applied', () => {
  const r = M.merge(FARM, countLot(FARM, LOT, HELD - 20, mine()), record(FARM, A1.id, 'sow', DAY, theirs()));
  return [ok(r) && lot(r.plan, LOT).quantity === HELD - 20 - A1.need && !r.report.items.length, [lot(r.plan, LOT).quantity, r.report]];
});
tryCase('a lot counted by hand on both devices: the cloud\'s count stands, and this device\'s is in the report', () => {
  const r = M.merge(FARM, countLot(FARM, LOT, HELD - 20, mine()), countLot(FARM, LOT, HELD - 5, theirs())), said = items(r, 'same-box');
  return [ok(r) && lot(r.plan, LOT).quantity === HELD - 5 && said.length === 1 && said[0].mine === HELD - 20 && said[0].theirs === HELD - 5 && said[0].path.join('.') === `seedInventory.lots.#${LOT}.quantity`, [lot(r.plan, LOT).quantity, r.report]];
});
tryCase('a count undone here (its line is gone from the log) is undone in the joined plan', () => {
  const s = countLot(FARM, LOT, HELD - 20, device('before', 6)), undone = { ...s, seedInventory: FARM.seedInventory };
  const r = M.merge(s, undone, record(s, A1.id, 'sow', DAY, theirs()));
  return [ok(r) && lot(r.plan, LOT).quantity === HELD - A1.need && r.plan.seedInventory.adjustments.filter(e => e.lotId === LOT && e.kind === 'count').length === 0, [lot(r.plan, LOT).quantity, r.why]];
});
tryCase('a lot added on each device, and this device\'s counted again after it was added: both are there, each with its own count and its lines in the log', () => {
  const d = mine(), made = addLot(FARM, A1.key, 120, d), m = countLot(made, made.seedInventory.lots[made.seedInventory.lots.length - 1].id, 111, d);
  const r = M.merge(FARM, m, addLot(FARM, A1.key, 222, theirs())), added = r.plan.seedInventory.lots.slice(FARM.seedInventory.lots.length);
  return [ok(r) && added.map(l => l.quantity).join() === '222,111' && r.plan.seedInventory.adjustments.length === FARM.seedInventory.adjustments.length + 3 && lot(r.plan, LOT).quantity === HELD, added.map(l => l.quantity)];
});
tryCase('seed on hand here that its own log does not account for: nothing is joined, and the answer says why', () => {
  const m = { ...setP(FARM, X1, { note: 'm' }), seedInventory: { ...FARM.seedInventory, lots: FARM.seedInventory.lots.map(l => (l.id === LOT ? { ...l, quantity: l.quantity - 3 } : l)) } };
  const r = M.merge(FARM, m, record(FARM, A1.id, 'sow', DAY, theirs()));
  return [r.ok === false && /record of changes/.test(r.why) && !r.plan, r.why];
});
tryCase('a plan with recorded work, joined with itself, is unchanged to the letter', () => {
  const d = mine(), s = record(record(FARM, A1.id, 'sow', DAY, d), T1.id, 'sow', T1.planned, d), a = clone(s), b = clone(s);
  const r = M.merge(s, a, b);
  return [ok(r) && JSON.stringify(r.plan) === JSON.stringify(s) && !r.report.items.length, r.why];
});
tryCase('a plan as a file holds it is joined as the working plan is: the same plantings, the same seed, what waits to be placed', () => {
  const file = (plan, waiting) => { const out = IO.join(plan, split.attic); out.lrfNextKeep = { v: 1, savedAt: '2027-03-01T0' + waiting.length + ':00:00.000Z', device: 'd-' + waiting.length, keep: { trayStart: 'monday', ...(waiting.length ? { waiting } : {}) } }; return out; };
  const w = { ...planting(FARM, X1), id: 'waits-2' }; delete w.bedId;
  const m = record(FARM, A1.id, 'sow', DAY, mine()), t = record(setP(FARM, X1, { note: 't' }), A2.id, 'sow', DAY, theirs());
  const core = M.merge(FARM, m, t), start = file(FARM, []), here = file(m, []), there = file(t, [w]);
  start.lrfNextKeep.device = 'd-start'; here.lrfNextKeep.device = 'd-here'; here.lrfNextKeep.savedAt = '2027-03-01T00:30:00.000Z';
  const r = M.merge(start, here, there);
  return [ok(core) && ok(r) && M.same(r.plan.plantings, core.plan.plantings) && M.same(r.plan.seedInventory, core.plan.seedInventory) && r.plan.lrfNextKeep.keep.waiting.length === 1 && r.plan.lrfNextKeep.savedAt === '2027-03-01T01:00:00.000Z'
    && r.plan.lrfNextKeep.device === 'd-1' && !r.report.items.length && !!IO.split(r.plan).core, [r.why, r.report]];
});
tryCase('and in a file too, a planting put on a bed on one side and changed as it waited on the other is on its bed once', () => {
  const w = { ...planting(FARM, X1), id: 'waits-4' }; delete w.bedId;
  const file = (plan, waiting) => ({ ...IO.join(plan, split.attic), lrfNextKeep: { v: 1, savedAt: '2027-03-01T00:00:00.000Z', device: 'd', keep: { trayStart: 'monday', waiting } } });
  const r = M.merge(file(FARM, [w]), file({ ...FARM, plantings: [...FARM.plantings, { ...w, bedId: planting(FARM, X1).bedId }] }, []), file(FARM, [{ ...w, date: '2027-07-07' }]));
  return [ok(r) && r.plan.plantings.filter(p => p.id === 'waits-4').length === 1 && !r.plan.lrfNextKeep.keep.waiting.length && items(r, 'placed-and-waiting').length === 1, [r.why, r.report]];
});
tryCase('a list inside a record that already had an id twice is one value, and does not stop the join', () => {
  const rows = (plan, list) => ({ ...plan, liveTrayPlans: plan.liveTrayPlans.map(tp => (tp.id === TRAYS.id ? { ...tp, rows: list(tp.rows) } : tp)) });
  const s = rows(FARM, l => [...l, l[0]]), r = M.merge(s, rows(s, l => l.map((x, i) => (i === 1 ? { ...x, price: 91 } : x))), rows(s, l => l.map((x, i) => (i === 2 ? { ...x, price: 92 } : x)))), got = r.plan && r.plan.liveTrayPlans.find(tp => tp.id === TRAYS.id).rows;
  return [ok(r) && got[2].price === 92 && got[1].price !== 91 && items(r, 'same-box').length === 1, [r.why, r.report.items.length]];
});
tryCase('records this device added inside a thing taken whole go with it when the cloud\'s stands, and the report says the thing was changed on both sides', () => {
  const space = FARM.nursery.spaces[0].id, lay = (plan, benchLayout) => ({ ...plan, nursery: { ...plan.nursery, spaces: plan.nursery.spaces.map(x => (x.id === space ? { ...x, benchLayout } : x)) } });
  const s = lay(FARM, { rows: [{ id: 'r1', n: 1 }] }), r = M.merge(s, lay(s, { rows: [{ id: 'r1', n: 1 }, { id: 'r2', n: 2 }] }), lay(s, { rows: [{ id: 'r1', n: 5 }] }));
  return [ok(r) && M.same(r.plan.nursery.spaces.find(x => x.id === space).benchLayout, { rows: [{ id: 'r1', n: 5 }] }) && items(r, 'same-box').length === 1, [r.why, r.report]];
});
tryCase('a joined plan that fails one of the five tests is not handed back: the answer is no, and why', () => {
  const r = M.merge(FARM, { ...FARM, settings: { ...FARM.settings, germ: NaN } }, setP(FARM, X1, { note: 't' }));
  return [r.ok === false && !('plan' in r) && /read back/.test(r.why), [r.ok, r.why]];
});
tryCase('something that is not a plan is not joined', () => {
  const a = M.merge(FARM, { ...FARM, plantings: null }, FARM), b = M.merge(null, FARM, FARM), c = M.merge(FARM, setP(FARM, X1, { note: 1 }), 'a plan');
  return [a.ok === false && b.ok === false && c.ok === false && [a, b, c].every(r => typeof r.why === 'string' && r.why.length > 10), [a.why, b.why, c.why]];
});

// a run of successions (E4): its record kept beside the plan (lrfNext.runs, taken whole) and its mark on each planting (run, taken whole)
const RUN_BASE = planting(FARM, X1);
const runRecord = (id, change = {}) => ({ id, cropId: RUN_BASE.cropId, by: 'beds', datesFor: 'planting', from: '2027-06-01', to: '2027-07-13', reach: 'spacing', every: 14, wholeBeds: true, gardenIds: [FARM.gardens[0].id], bedIds: [], then: [], ...change });
const runPlanting = (id, n, gap = 14) => { const p = { ...RUN_BASE, id: `${id}-p${n}`, date: E.d2s(E.addDays(E.s2d('2027-06-01'), (n - 1) * gap)), run: { id, n, gap } }; delete p.done; delete p.workflow; return p; };
const withRun = (plan, record, list) => ({ ...plan, plantings: [...plan.plantings, ...list], lrfNext: { ...(plan.lrfNext || {}), runs: [...((plan.lrfNext || {}).runs || []), record] } });
const runsOf = plan => (plan.lrfNext || {}).runs || [];
tryCase('a run made on two devices with the same id joins to one run, its plantings once each, and nothing to report', () => {
  const add = () => withRun(FARM, runRecord('run-a'), [1, 2, 3].map(n => runPlanting('run-a', n)));
  const r = M.merge(FARM, add(), add());
  return [ok(r) && runsOf(r.plan).length === 1 && r.plan.plantings.filter(p => p.run && p.run.id === 'run-a').length === 3 && r.plan.plantings.length === FARM.plantings.length + 3 && !r.report.items.length, r.ok ? r.report : r.why];
});
tryCase('two different runs made one on each device both stand, each with its own plantings', () => {
  const m = withRun(FARM, runRecord('run-m'), [1, 2].map(n => runPlanting('run-m', n))), t = withRun(FARM, runRecord('run-t', { every: 21 }), [1, 2, 3].map(n => runPlanting('run-t', n, 21)));
  const r = M.merge(FARM, m, t), ids = runsOf(r.plan || {}).map(x => x.id).sort().join();
  return [ok(r) && ids === 'run-m,run-t' && r.plan.plantings.filter(p => p.run && p.run.id === 'run-m').length === 2 && r.plan.plantings.filter(p => p.run && p.run.id === 'run-t').length === 3 && !r.report.items.length, r.ok ? { ids, report: r.report } : r.why];
});
tryCase('a run\'s record is taken whole: changed on one side, that side\'s; changed on both, the cloud\'s whole, never half of each, and said', () => {
  const s = withRun(FARM, runRecord('run-w'), [1, 2].map(n => runPlanting('run-w', n))), set = (plan, change) => ({ ...plan, lrfNext: { ...plan.lrfNext, runs: plan.lrfNext.runs.map(x => ({ ...x, ...change })) } });
  const one = M.merge(s, set(s, { every: 10 }), s), both = M.merge(s, set(s, { every: 10 }), set(s, { to: '2027-08-01' })), rec = both.ok && runsOf(both.plan)[0];
  return [ok(one) && runsOf(one.plan)[0].every === 10 && ok(both) && rec.to === '2027-08-01' && rec.every === 14 && items(both, 'same-box').length === 1, [one.ok && runsOf(one.plan), rec, both.report]];
});
tryCase('a run removed on one device while the other changed it stays, as changed, and the report says which side removed it (both ways)', () => {
  const s = withRun(FARM, runRecord('run-k'), [1, 2].map(n => runPlanting('run-k', n)));
  const gone = { ...s, plantings: s.plantings.map(p => { if (!p.run) return p; const q = { ...p }; delete q.run; return q; }), lrfNext: { ...s.lrfNext, runs: [] } };
  const changed = { ...s, lrfNext: { ...s.lrfNext, runs: [{ ...s.lrfNext.runs[0], every: 7 }] } };
  const a = M.merge(s, gone, changed), b = M.merge(s, changed, gone), fine = (r, by) => ok(r) && runsOf(r.plan).length === 1 && runsOf(r.plan)[0].every === 7 && items(r, 'kept').some(x => x.id === 'run-k' && x.removedBy === by);
  return [fine(a, 'mine') && fine(b, 'theirs'), [a.report, b.report]];
});
tryCase('a planting of a run taken out on one device leaves the run standing with its other plantings', () => {
  const s = withRun(FARM, runRecord('run-p'), [1, 2, 3].map(n => runPlanting('run-p', n)));
  const less = { ...s, plantings: s.plantings.filter(p => p.id !== 'run-p-p2') }, noted = setP(s, 'run-p-p3', { note: 'theirs' });
  const r = M.merge(s, less, noted), left = r.ok ? r.plan.plantings.filter(p => p.run && p.run.id === 'run-p').map(p => p.run.n).join() : '';
  return [ok(r) && runsOf(r.plan).length === 1 && left === '1,3' && planting(r.plan, 'run-p-p3').note === 'theirs' && !r.report.items.length, { left, report: r.ok && r.report }];
});
tryCase('a planting\'s place in a run is taken whole: its number on one side and its spacing on the other are never joined half of each', () => {
  const s = withRun(FARM, runRecord('run-n'), [1, 2].map(n => runPlanting('run-n', n)));
  const r = M.merge(s, setP(s, 'run-n-p2', { run: { id: 'run-n', n: 5, gap: 14 } }), setP(s, 'run-n-p2', { run: { id: 'run-n', n: 2, gap: 9 } })), got = r.ok && planting(r.plan, 'run-n-p2').run;
  return [ok(r) && same(got, { id: 'run-n', n: 2, gap: 9 }) && items(r, 'same-box').length === 1, [got, r.report]];
});
tryCase('a run joined the same way in what a file keeps beside the plan (lrfNextKeep)', () => {
  const file = (plan, list) => ({ ...plan, lrfNextKeep: { v: 1, savedAt: '2027-03-01T08:00:00.000Z', device: 'd', keep: { runs: list } } });
  const s = file(FARM, [runRecord('run-f')]), r = M.merge(s, file(FARM, [runRecord('run-f', { every: 10 })]), file(FARM, [runRecord('run-f', { from: '2027-06-08' })])), got = r.ok && r.plan.lrfNextKeep.keep.runs;
  return [ok(r) && got.length === 1 && got[0].from === '2027-06-08' && got[0].every === 14 && items(r, 'same-box').length === 1, [got, r.report]];
});

// a picking recorded on both devices (settlePickings): each device gives a picking an id of its own
{
  const pick = (id, change = {}) => ({ id, plantingId: X1, cropId: planting(FARM, X1).cropId, date: '2027-07-06', name: 'Crop', unit: 'lb', thing: '', space: 'Bed', marketable: 10, culls: 1, ...change });
  const with_ = (plan, list) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), harvestEntries: list } });
  const file = (plan, list) => ({ ...plan, lrfNextKeep: { v: 1, savedAt: '2027-03-01T08:00:00.000Z', device: 'd', keep: { harvestEntries: list } } });
  const got = r => (r.ok ? ((r.plan.lrfNextKeep && r.plan.lrfNextKeep.keep) || r.plan.lrfNext).harvestEntries : []), total = r => got(r).reduce((n, x) => n + x.marketable, 0);
  const S0 = with_(FARM, []), twice = r => items(r, 'picked-twice');
  tryCase('one picking recorded on both devices is counted once: the cloud\'s record stands, this device\'s goes, and the report says so', () => {
    const a = M.merge(S0, with_(S0, [pick('here-1')]), with_(S0, [pick('there-1')])), b = M.merge(S0, with_(S0, [pick('there-1')]), with_(S0, [pick('here-1')]));
    const fine = (r, kept, dropped) => ok(r) && got(r).length === 1 && got(r)[0].id === kept && total(r) === 10 && twice(r).length === 1 && twice(r)[0].conflict === false && same(twice(r)[0].kept, [kept]) && same(twice(r)[0].dropped, [dropped]) && twice(r)[0].plantingId === X1 && twice(r)[0].date === '2027-07-06';
    return [fine(a, 'there-1', 'here-1') && fine(b, 'here-1', 'there-1'), [a.why, got(a), a.report, got(b), b.report]];
  });
  tryCase('one picking recorded on both: the device whose record stands then takes the joined plan in, and nothing more is joined or said', () => {
    const mineP = with_(S0, [pick('here-1')]), theirsP = with_(S0, [pick('there-1')]), a = M.merge(S0, mineP, theirsP), b = a.ok ? M.merge(S0, theirsP, a.plan) : a, again = a.ok ? M.merge(a.plan, a.plan, a.plan) : a;
    return [ok(a) && ok(b) && same(got(b), got(a)) && total(b) === 10 && !b.report.items.length && ok(again) && again.plan === a.plan, [a.why, b.why, got(b), b.report]];
  });
  tryCase('one picking recorded on both, and the planting moved on this device: one picking, and the planting stays where the standing record was made', () => {
    const moved = setP(with_(S0, [pick('here-1')]), X1, { date: '2027-08-08' }), r = M.merge(S0, moved, with_(S0, [pick('there-1')]));
    return [ok(r) && got(r).length === 1 && got(r)[0].id === 'there-1' && planting(r.plan, X1).date === planting(FARM, X1).date && twice(r).length === 1 && items(r, 'move-not-applied').length === 1, [r.why, got(r), r.report]];
  });
  tryCase('a picking of other amounts on each device may be two pickings: both stay, and the report says so once, with each side\'s marketable and culls', () => {
    const a = M.merge(S0, with_(S0, [pick('here-1')]), with_(S0, [pick('there-1', { marketable: 8 })])), b = M.merge(S0, with_(S0, [pick('here-1', { culls: 3 })]), with_(S0, [pick('there-1')]));
    const fine = (r, mineAmt, theirsAmt) => ok(r) && got(r).length === 2 && twice(r).length === 1 && twice(r)[0].conflict === true && !twice(r)[0].dropped.length && same(twice(r)[0].kept.slice().sort(), ['here-1', 'there-1']) && same(twice(r)[0].mine, [mineAmt]) && same(twice(r)[0].theirs, [theirsAmt]);
    return [fine(a, { marketable: 10, culls: 1 }, { marketable: 8, culls: 1 }) && total(a) === 18 && fine(b, { marketable: 10, culls: 3 }, { marketable: 10, culls: 1 }) && total(b) === 20, [a.why, got(a), a.report, b.report]];
  });
  tryCase('pickings are paired one to one: of two alike recorded here and one there, one of this device\'s goes and the other stays', () => {
    const r = M.merge(S0, with_(S0, [pick('here-1'), pick('here-2')]), with_(S0, [pick('there-1')]));
    return [ok(r) && same(got(r).map(x => x.id), ['there-1', 'here-2']) && total(r) === 20 && twice(r).length === 1 && same(twice(r)[0].dropped, ['here-1']), [r.why, got(r), r.report]];
  });
  tryCase('one alike and one of another amount there, against one here: the one alike is counted once, and the other stays unsaid', () => {
    const r = M.merge(S0, with_(S0, [pick('here-1')]), with_(S0, [pick('there-1', { marketable: 4 }), pick('there-2')]));
    return [ok(r) && same(got(r).map(x => x.id), ['there-1', 'there-2']) && total(r) === 14 && twice(r).length === 1 && twice(r)[0].conflict === false && same(twice(r)[0].kept, ['there-2']), [r.why, got(r), r.report]];
  });
  tryCase('two pickings here and one there, all of other amounts: none is paired, the rest said once, and all three stay', () => {
    const r = M.merge(S0, with_(S0, [pick('here-1'), pick('here-2', { marketable: 7 })]), with_(S0, [pick('there-1', { marketable: 8 })]));
    return [ok(r) && got(r).length === 3 && total(r) === 25 && twice(r).length === 1 && twice(r)[0].conflict === true && same(twice(r)[0].mine.map(x => x.marketable), [10, 7]) && same(twice(r)[0].theirs, [{ marketable: 8, culls: 1 }]) && twice(r)[0].kept.length === 3, [r.why, got(r), r.report]];
  });
  tryCase('pickings of another planting, another day, another unit or another product are never one: each stays, and nothing is said', () => {
    const others = [{ plantingId: X2 }, { date: '2027-07-07' }, { unit: 'bunch' }, { thing: 'thing-1' }], out = [];
    for (const change of others) { const r = M.merge(S0, with_(S0, [pick('here-1')]), with_(S0, [pick('there-1', change)])); out.push(ok(r) && got(r).length === 2 && !r.report.items.length); }
    return [out.every(Boolean), out];
  });
  tryCase('a picking the start already held is not a picking recorded on both: a second one alike, recorded on one device, stays', () => {
    const s = with_(FARM, [pick('first')]), a = M.merge(s, with_(s, [pick('first'), pick('here-1')]), setP(s, X2, { note: 't' })), b = M.merge(s, with_(s, [pick('first'), pick('here-1')]), with_(s, [pick('first'), pick('there-9', { date: '2027-07-09' })]));
    return [ok(a) && got(a).length === 2 && !a.report.items.length && ok(b) && got(b).length === 3 && !b.report.items.length, [a.why, got(a), a.report, got(b), b.report]];
  });
  tryCase('a picking recorded on one device only stands, unsaid', () => {
    const r = M.merge(S0, setP(S0, X2, { note: 'm' }), with_(S0, [pick('there-1')]));
    return [ok(r) && got(r).length === 1 && !r.report.items.length, [r.why, got(r), r.report]];
  });
  tryCase('a list of pickings that is not a list of records on one side (a line with no id) was joined as one value: nothing of it is paired, and nothing more is said', () => {
    const noId = pick('x'); delete noId.id;
    const r = M.merge(S0, with_(S0, [noId]), with_(S0, [pick('there-1')]));
    return [ok(r) && same(got(r).map(x => x.id), ['there-1']) && !twice(r).length && items(r, 'same-box').length === 1, [r.why, got(r), r.report]];
  });
  tryCase('one picking recorded on both, as a file holds it (lrfNextKeep): counted once, and said under the file\'s own record', () => {
    const s = file(FARM, []), r = M.merge(s, file(FARM, [pick('here-1')]), file(FARM, [pick('there-1')]));
    return [ok(r) && got(r).length === 1 && got(r)[0].id === 'there-1' && twice(r).length === 1 && twice(r)[0].path[0] === 'lrfNextKeep' && twice(r)[0].path[2] === 'harvestEntries', [r.why, got(r), r.report]];
  });
  // #745: they may be two pickings alike, so this device's is kept beside the list until the grower says
  const R = require(path.join(APP, 'js', 'recording.js')), ownOf = plan => (plan.lrfNextKeep && plan.lrfNextKeep.keep) || plan.lrfNext, beside = plan => ownOf(plan).pickedTwice || {};
  const say = (plan, id, answer, at = '2027-07-06T12:00:00Z') => { const own = R.answerTwice(ownOf(plan), id, answer, at); return plan.lrfNextKeep ? { ...plan, lrfNextKeep: { ...plan.lrfNextKeep, keep: own } } : { ...plan, lrfNext: own }; };
  const sum = plan => (ownOf(plan).harvestEntries || []).reduce((n, x) => n + x.marketable, 0), asked = plan => R.askedTwice(ownOf(plan)).map(x => x.id);
  const EACH = [['plan', with_], ['file', file]], heldEach = run => { const all = EACH.map(([name, make]) => [name, ...run(make, make(FARM, []))]); return [all.every(x => x[1]), all.map(x => [x[0], x[2]])]; };
  tryCase('of two pickings recorded alike both originals are kept, one is counted, and the grower is asked once, whichever device joins', () => heldEach((make, s) => {
    const A = pick('a'), B = pick('b', { who: 'Ana' }), r = [M.merge(s, make(FARM, [A]), make(FARM, [B])), M.merge(s, make(FARM, [B]), make(FARM, [A]))];
    return [r.every(ok) && same(got(r[0]), [B]) && same(beside(r[0].plan).a.pick, A) && same(asked(r[0].plan), ['a']) && same(got(r[1]), [A]) && same(beside(r[1].plan).b.pick, B) && same(asked(r[1].plan), ['b']) && r.every(x => twice(x)[0].held), r.map(x => [x.why, x.plan && ownOf(x.plan).harvestEntries, x.plan && beside(x.plan)])];
  }));
  tryCase('keep one stays 10 and keep both makes 20, on either device, after every further join and from a device that still holds its own copy alone', () => heldEach((make, s) => {
    const mineP = make(FARM, [pick('a')]), theirsP = make(FARM, [pick('b')]), joined = M.merge(s, mineP, theirsP).plan, out = [];
    for (const [answer, want] of [['one', 10], ['both', 20]]) {
      const said = say(joined, 'a', answer), then = [M.merge(joined, said, joined), M.merge(joined, joined, said), M.merge(joined, setP(joined, X2, { note: 'n' }), said), M.merge(joined, said, setP(joined, X2, { note: 'n' })), M.merge(s, mineP, said), M.merge(s, said, mineP), M.merge(s, theirsP, said), M.merge(said, said, said)];
      out.push(then.every(r => ok(r) && sum(r.plan) === want && !asked(r.plan).length && !twice(r).some(x => x.held)) || [answer, then.map(r => [r.why, r.plan && sum(r.plan), r.plan && asked(r.plan)])]);
    }
    return [out.every(x => x === true), out];
  }));
  // a take back as js/app.js makes it: the step says what it took out
  const took = (plan, id) => { const was = ownOf(plan), to = was.harvestEntries.filter(x => x.id !== id); return { ...plan, lrfNext: R.settleTwice({ ...was, harvestEntries: to }, { from: was.harvestEntries, to }) }; };
  tryCase('taken back once it was one, the harvest is gone and its second record doesn\'t come back', () => {
    const joined = say(M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, 'a', 'one'), gone = took(joined, 'b'), r = M.merge(joined, gone, setP(joined, X2, { note: 'n' }));
    return [ok(r) && sum(r.plan) === 0 && !asked(r.plan).length, [r.why, r.plan && ownOf(r.plan)]];
  });
  tryCase('said to be one harvest on one device while the other takes back one of the two: one still counts', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, said = say(joined, 'a', 'one'), less = took(joined, 'b'), rs = [M.merge(joined, said, less), M.merge(joined, less, said)];
    return [rs.every(r => ok(r) && sum(r.plan) === 10 && !asked(r.plan).length), rs.map(r => [r.why, r.plan && ownOf(r.plan)])];
  });
  tryCase('of three alike, the one that counts taken back leaves one counted and one question, also from a planner that knows no question', () => {
    const three = M.merge(S0, with_(S0, [pick('c')]), M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan).plan, less = took(three, 'b');
    const older = { ...three, lrfNext: { ...three.lrfNext, harvestEntries: [] } };
    delete older.lrfNext.pickedTwice;
    const rs = [less, M.merge(three, less, setP(three, X2, { note: 'n' })).plan, M.merge(three, setP(three, X2, { note: 'n' }), older).plan], both = rs.map(p => p && say(p, asked(p)[0], 'both'));
    return [rs.every(p => p && sum(p) === 10 && asked(p).length === 1) && both.every(p => p && sum(p) === 20), rs.map(p => p && ownOf(p))];
  });
  tryCase('said to be one and then taken back on a planner that knows no question: none comes back', () => {
    const joined = say(M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, 'a', 'one'), older = { ...joined, lrfNext: { ...joined.lrfNext, harvestEntries: [] } };
    delete older.lrfNext.pickedTwice;
    const rs = [M.merge(joined, older, setP(joined, X2, { note: 'n' })), M.merge(joined, setP(joined, X2, { note: 'n' }), older)];
    return [rs.every(r => ok(r) && sum(r.plan) === 0 && !asked(r.plan).length), rs.map(r => [r.why, r.plan && ownOf(r.plan)])];
  });
  tryCase('both taken back on one device and one of them on the other: none comes back; one the other changed meanwhile stays', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, one = took(joined, 'b'), none = took(one, 'a'), more = { ...one, lrfNext: { ...one.lrfNext, harvestEntries: [pick('a', { marketable: 12 })] } };
    const rs = [M.merge(joined, none, one), M.merge(joined, one, none)], kept = [M.merge(joined, none, more), M.merge(joined, more, none)];
    return [rs.every(r => ok(r) && sum(r.plan) === 0) && kept.every(r => ok(r) && sum(r.plan) === 12), [...rs, ...kept].map(r => [r.why, r.plan && ownOf(r.plan)])];
  });
  tryCase('of three alike, with the first gone the others stand behind the one that counts', () => {
    const three = M.merge(S0, with_(S0, [pick('c')]), M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan).plan, less = took(three, 'b'), left = ownOf(less).harvestEntries[0].id, other = asked(less)[0];
    const answered = M.merge(three, less, say(three, other, 'one')), again = M.merge(three, say(three, other, 'one'), less), none = took(say(less, other, 'one'), left);
    const second = M.merge(three, less, { ...three, lrfNext: { ...three.lrfNext, harvestEntries: [...three.lrfNext.harvestEntries, pick('d')] } }), then = second.ok && M.merge(second.plan, second.plan, setP(second.plan, X2, { note: 'n' }));
    return [ok(answered) && ok(again) && sum(answered.plan) === 10 && sum(again.plan) === 10 && !asked(answered.plan).length && sum(none) === 0 && ok(second) && ok(then) && sum(second.plan) === 10 && same(ownOf(then.plan).harvestEntries, ownOf(second.plan).harvestEntries), [answered, again, second, then].map(r => [r.why, r.plan && ownOf(r.plan)]).concat([ownOf(none)])];
  });
  tryCase('the one that counts put right on one device and taken back on the other: it counts alone, asked about or as answered', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, fixed = plan => ({ ...plan, lrfNext: { ...plan.lrfNext, harvestEntries: [pick('b', { marketable: 12 })] } }), said = say(joined, 'a', 'one');
    const helper = { ...said, lrfNext: R.settleTwice({ ...said.lrfNext, harvestEntries: [] }) };   // a helper's own taking back, after the grower's answer
    const rs = [[joined, fixed(joined), took(joined, 'b')], [joined, took(joined, 'b'), fixed(joined)], [said, fixed(said), helper], [said, helper, fixed(said)]].map(x => M.merge(...x));
    return [rs.every(r => ok(r) && sum(r.plan) === 12) && same(rs.map(r => asked(r.plan).length), [1, 1, 0, 0]), rs.map(r => [r.why, r.plan && ownOf(r.plan)])];
  });
  tryCase('one that took the place of another and was then marked left short is still the same record', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, list = (plan, rows) => ({ ...plan, lrfNext: { ...plan.lrfNext, harvestEntries: rows } });
    const less = took(joined, 'b'), left = list(less, [pick('a', { left: true })]), fixed = list(joined, [pick('b', { marketable: 12 })]), none = took(less, 'a');
    const rs = [M.merge(joined, fixed, left), M.merge(joined, left, fixed), M.merge(joined, none, left), M.merge(joined, left, none)];
    return [rs.every(ok) && same(rs.map(r => sum(r.plan)), [12, 12, 0, 0]) && same(rs.map(r => asked(r.plan).length), [1, 1, 0, 0]), rs.map(r => [r.why, r.plan && ownOf(r.plan)])];
  });
  tryCase('kept both, then the first taken back on another device: undoing the answer leaves the second counted', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, both = say(joined, 'a', 'both'), after = M.merge(both, both, took(both, 'b')).plan;
    return [same(beside(after).a, beside(both).a) && sum(after) === 10, ownOf(after)];
  });
  tryCase('of three, one gone on both and each device takes back another: one harvest is left', () => {
    const three = M.merge(S0, with_(S0, [pick('c')]), M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan).plan, but = ids => ({ ...three, lrfNext: { ...three.lrfNext, pickedTwice: Object.fromEntries(Object.entries(beside(three)).filter(([id]) => !ids.includes(id))) } });
    const one = but(['a', 'c']), other = took(but(['c']), 'b'), rs = [M.merge(three, one, other), M.merge(three, other, one)];
    return [rs.every(r => ok(r) && sum(r.plan) === 10), rs.map(r => [r.why, r.plan && ownOf(r.plan)])];
  });
  tryCase('one device takes back the one that counts while a third record comes in behind it: one counts, one is asked', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, more = M.merge(S0, with_(S0, [pick('c')]), joined).plan, less = took(joined, 'b');
    const rs = [M.merge(joined, less, more), M.merge(joined, more, less)];
    return [rs.every(r => ok(r) && sum(r.plan) === 10 && asked(r.plan).length === 1), rs.map(r => [r.why, r.plan && ownOf(r.plan)])];
  });
  tryCase('each device takes back another of the two: one harvest is left, the same on both', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, one = took(joined, 'b'), other = { ...joined, lrfNext: { ...joined.lrfNext, pickedTwice: {} } }, rs = [M.merge(joined, one, other), M.merge(joined, other, one)];
    return [rs.every(r => ok(r) && sum(r.plan) === 10), rs.map(r => [r.why, r.plan && ownOf(r.plan)])];
  });
  tryCase('kept both after another took the place of the first: it keeps the rows it was recorded with', () => {
    const part = [{ row: 1, from: 0, to: 40 }], own = { harvestEntries: [pick('a', { part })], pickedTwice: { b: { kept: 'a', pick: pick('b', { part }) }, c: { kept: 'a', pick: pick('c', { part }), gave: ['part'] } } };
    const less = R.settleTwice({ ...own, harvestEntries: [] }, { from: own.harvestEntries, to: [] }), both = R.answerTwice(less, 'c', 'both', '2027-07-06T12:00:00Z').harvestEntries;
    return [both.length === 2 && both.every(x => same(x.part, part)), both];
  });
  tryCase('two devices that each kept their own record beside the other\'s: one counts and one is asked, the same on both', () => {
    const one = with_(S0, [pick('b')]), two = with_(S0, [pick('a')]);
    one.lrfNext = { ...one.lrfNext, pickedTwice: { a: { kept: 'b', pick: pick('a') } } }; two.lrfNext = { ...two.lrfNext, pickedTwice: { b: { kept: 'a', pick: pick('b') } } };
    const rs = [M.merge(S0, one, two), M.merge(S0, two, one)];
    return [rs.every(r => ok(r) && sum(r.plan) === 10 && asked(r.plan).length === 1) && same(got(rs[0]).map(x => x.id), got(rs[1]).map(x => x.id)), rs.map(r => [r.why, r.plan && ownOf(r.plan)])];
  });
  tryCase('a question not answered yet is still one question after the same device joins again, with its old copy or with the joined plan', () => {
    const mineP = with_(S0, [pick('a')]), theirsP = with_(S0, [pick('b')]), joined = M.merge(S0, mineP, theirsP).plan;
    const then = [M.merge(S0, mineP, joined), M.merge(S0, joined, mineP), M.merge(S0, joined, theirsP), M.merge(S0, theirsP, joined), M.merge(joined, setP(joined, X2, { note: 'n' }), setP(joined, X1, { note: 'm' }))];
    return [then.every(r => ok(r) && sum(r.plan) === 10 && same(asked(r.plan), ['a'])), then.map(r => [r.why, r.plan && sum(r.plan), r.plan && asked(r.plan)])];
  });
  tryCase('answered one way on each device, the later answer stands on both', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, one = at => say(joined, 'a', 'one', at), both = at => say(joined, 'a', 'both', at), early = '2027-07-06T12:00:00Z', late = '2027-07-06T13:00:00Z';
    const sums = [[one(early), both(late)], [both(late), one(early)], [one(late), both(early)], [both(early), one(late)]].map(([m, t]) => { const r = M.merge(joined, m, t); return r.ok ? sum(r.plan) : r.why; });
    return [same(sums, [20, 20, 10, 10]), sums];
  });
  tryCase('where the picking that counts is taken back on one device before anyone answered, the other one counts and nothing is asked', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, gone = { ...joined, lrfNext: { ...joined.lrfNext, harvestEntries: undefined } };
    delete gone.lrfNext.harvestEntries;
    const rs = [M.merge(joined, gone, setP(joined, X2, { note: 'n' })), M.merge(joined, joined, gone)];
    return [rs.every(r => ok(r) && same(got(r).map(x => x.id), ['a']) && !asked(r.plan).length), rs.map(r => [r.why, r.plan && got(r)])];
  });
  tryCase('a planner from before this was kept leaves it out of what it sends: the question and the record stay', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, { pickedTwice, ...older } = joined.lrfNext, sent = setP({ ...joined, lrfNext: older }, X2, { note: 'n' });
    const rs = [M.merge(joined, joined, sent), M.merge(joined, sent, joined)];
    return [rs.every(r => ok(r) && same(beside(r.plan), pickedTwice) && same(asked(r.plan), ['a'])), rs.map(r => r.why || beside(r.plan))];
  });
  tryCase('a third device\'s picking alike is a question of its own, and keeping all three makes 30', () => {
    const joined = M.merge(S0, with_(S0, [pick('a')]), with_(S0, [pick('b')])).plan, r = M.merge(S0, with_(S0, [pick('c')]), joined), all = r.ok && say(say(r.plan, 'a', 'both'), 'c', 'both');
    return [ok(r) && sum(r.plan) === 10 && same(asked(r.plan), ['a', 'c']) && sum(all) === 30, [r.why, r.plan && asked(r.plan)]];
  });
  tryCase('kept both, each is again as it was recorded: rows one took over from the other go back', () => {
    const part = [{ row: 1, from: 0, to: 40 }], r = M.merge(S0, with_(S0, [pick('a', { part, left: true })]), with_(S0, [pick('b')])), both = r.ok && ownOf(say(r.plan, 'a', 'both')).harvestEntries;
    return [ok(r) && same(got(r)[0].part, part) && got(r)[0].left === true && same(both, [pick('b'), pick('a', { part, left: true })]), [r.why, got(r), both]];
  });
  tryCase('going back to a version from before the join brings neither a second count nor a second question', () => {
    const early = with_(S0, [pick('a')]), joined = M.merge(S0, early, with_(S0, [pick('b')])).plan, r = M.backTo(early, joined, { order: SL.DONE_ORDER });
    return [r.ok && sum(r.plan) === 10 && same(asked(r.plan), ['a']), [r.why, r.plan && ownOf(r.plan).harvestEntries]];
  });
  tryCase('a joined plan that has lost a record kept beside the list, or holds it changed, is not given', () => {
    const m = with_(S0, [pick('a')]), t = with_(S0, [pick('b')]), r = M.merge(S0, m, t), less = change => ({ ...r.plan, lrfNext: { ...r.plan.lrfNext, pickedTwice: change } });
    const whys = [M.verify(S0, m, t, less({}), r.report), M.verify(S0, m, t, less({ a: { kept: 'b', pick: pick('a', { marketable: 3 }) } }), r.report), M.verify(S0, r.plan, S0, S0, { items: [] })];
    return [ok(r) && M.verify(S0, m, t, r.plan, r.report) === '' && whys.every(Boolean), whys];
  });
  // the steps of one device (js/app.js), by the same rule
  tryCase('one device: taking back the one that counts leaves the other, a harvest like any; undoing one\'s own record takes back that one alone', () => {
    const own = { harvestEntries: [pick('b')], pickedTwice: { a: { kept: 'b', pick: pick('a') } } }, idsOf = o => (o.harvestEntries || []).map(x => x.id).join(), held = o => Object.keys(o.pickedTwice).join();
    const less = R.settleTwice({ ...own, harvestEntries: [] }, { from: [pick('b')], to: [] }), mineGone = R.settleTwice(own, { from: [pick('a')], to: [] }), one = { ...own, pickedTwice: { a: { ...own.pickedTwice.a, answer: 'one' } } };
    const undone = R.settleTwice({ ...one, harvestEntries: [] }, { from: [pick('b')], to: [], undo: true });
    return [[less, undone].every(o => idsOf(o) === 'a' && held(o) === '') && idsOf(mineGone) === 'b' && held(mineGone) === '' && R.settleTwice(own) === own, [less, mineGone, undone]];
  });
  // the rows a picking came from: they tell two pickings apart, and are never counted
  const rows = (id, part, change = {}) => pick(id, { part, ...change }), R13 = [1, 2, 3].map(row => ({ row, from: 0, to: 40 })), R4 = [{ row: 4, from: 0, to: 40 }], R12 = R13.slice(0, 2);
  const holders = [['plan', with_], ['file', file]], both = run => holders.map(([name, make]) => [name, run(make, make(FARM, []))]), every = list => [list.every(([, x]) => x[0]), list.map(([name, x]) => [name, x[1]])];
  tryCase('one picking recorded on both from the same rows is counted once; of the same amounts from other rows they are two pickings, and nothing is said', () => every(both((make, s) => {
    const one = M.merge(s, make(FARM, [rows('here-1', R13)]), make(FARM, [rows('there-1', [...R13].reverse())])), two = M.merge(s, make(FARM, [rows('here-1', R13)]), make(FARM, [rows('there-1', R4)]));
    return [ok(one) && got(one).length === 1 && twice(one).length === 1 && !twice(one)[0].conflict && ok(two) && got(two).length === 2 && total(two) === 20 && !two.report.items.length, [one.why, got(one), two.why, two.report]];
  })));
  tryCase('a second picking further along the same row, and pickings of other amounts from other rows, are pickings of their own: nothing is said', () => {
    const along = M.merge(S0, with_(S0, [rows('here-1', [{ row: 1, from: 0, to: 20 }])]), with_(S0, [rows('there-1', [{ row: 1, from: 20, to: 40 }])]));
    const other = M.merge(S0, with_(S0, [rows('here-1', R13)]), with_(S0, [rows('there-1', R4, { marketable: 3 })]));
    return [[along, other].every(r => ok(r) && got(r).length === 2 && !r.report.items.length), [along.why, along.report, other.why, other.report]];
  });
  tryCase('one picking recorded on both keeps the rows one device wrote, whichever record stands', () => every(both((make, s) => {
    const a = M.merge(s, make(FARM, [rows('here-1', R13)]), make(FARM, [pick('there-1')])), b = M.merge(s, make(FARM, [pick('here-1')]), make(FARM, [rows('there-1', R13)]));
    return [[a, b].every(r => ok(r) && got(r).length === 1 && got(r)[0].id === 'there-1' && same(got(r)[0].part, R13) && total(r) === 10 && twice(r).length === 1 && !twice(r)[0].conflict), [a.why, got(a), b.why, got(b)]];
  })));
  const feet = to => [1, 2].map(row => ({ row, from: 0, to }));
  tryCase('pickings from rows that partly meet (three rows or two of them, the same rows to 8 feet or to 9) are for the grower to say: both stay, and are said once', () => every(both((make, s) => {
    const all = [[R13, R12], [feet(8), feet(9)]].map(([a, b]) => M.merge(s, make(FARM, [rows('here-1', a)]), make(FARM, [rows('there-1', b)])));
    return [all.every(r => ok(r) && got(r).length === 2 && total(r) === 20 && twice(r).length === 1 && twice(r)[0].conflict && same(twice(r)[0].kept.slice().sort(), ['here-1', 'there-1'])), all.map(r => [r.why, got(r), r.report])];
  })));
  tryCase('one picking recorded on both and left short on one of them is left, whichever record stands', () => every(both((make, s) => {
    const all = [[{ left: true }, {}], [{}, { left: true }], [{}, {}]].map(([a, b]) => M.merge(s, make(FARM, [pick('here-1', a)]), make(FARM, [pick('there-1', b)])));
    return [all.every(r => ok(r) && got(r).length === 1 && total(r) === 10) && same(all.map(r => got(r)[0].left === true), [true, true, false]), all.map(r => [r.why, got(r)])];
  })));
  tryCase('of two recorded here and two there, the two that say the same rows are paired first', () => {
    const r = M.merge(S0, with_(S0, [pick('here-1'), rows('here-2', R13)]), with_(S0, [rows('there-1', R13), rows('there-2', R4)]));
    return [ok(r) && same(got(r).map(x => x.id), ['there-1', 'there-2']) && same(got(r).map(x => x.part), [R13, R4]) && total(r) === 20 && twice(r).length === 2, [r.why, got(r), r.report]];
  });
  tryCase('the rows of a picking corrected on one device while the other only looks: the correction stands, whole', () => {
    const s = with_(FARM, [rows('first', R13)]), r = M.merge(s, with_(s, [rows('first', R12)]), setP(s, X2, { note: 't' })), c = M.merge(s, with_(s, [rows('first', R12)]), with_(s, [rows('first', R4)]));
    return [ok(r) && same(got(r)[0].part, R12) && !r.report.items.length && ok(c) && [R12, R4].some(x => same(got(c)[0].part, x)) && c.report.items.length === 1, [r.why, got(r), c.why, got(c), c.report]];
  });
  // #770: a picking put right on one device (js/recording.js `correct`), and what the other did with it meanwhile
  const right = (id, change = {}) => pick(id, { marketable: 12, updatedAt: '2027-07-06T20:00:00.000Z', ...change });
  /** One case joined from each side, in a plan and in a file: a(make) on one device, b(make) on the other, from start(make). */
  const eachWay = (start, a, b, good) => every(holders.flatMap(([name, make]) => { const s = start(make), A = a(make, s), B = b(make, s);
    return [[name + ', put right here', A, B], [name + ', put right there', B, A]].map(([say, m, t]) => { const r = M.merge(s, m, t); return [say, [ok(r) && !!good(r, say), [r.why, got(r), r.report]]]; }); }));
  const first = (more = {}) => make => make(FARM, [pick('first', more)]);
  tryCase('a picking put right on one device while the other left it short, gave its word or its rows: the correction stands with what was said, whichever saved first', () => {
    const said = { left: true, use: 'personal', part: R13 };
    return eachWay(first(), make => make(FARM, [right('first')]), make => make(FARM, [pick('first', said)]), r => same(got(r), [right('first', said)]) && !r.report.items.length);
  });
  tryCase('a correction undone on one device while the other left the picking short: it is undone, and left short', () =>
    eachWay(make => make(FARM, [right('first')]), make => make(FARM, [pick('first')]), make => make(FARM, [right('first', { left: true })]), r => same(got(r), [pick('first', { left: true })]) && !r.report.items.length));
  tryCase('a helper\'s picking taken in on both devices and put right on one, left short on the other: the correction stands and it is left, whichever saved first', () => {
    const sent = { who: 'Maya', rec: 'maya-1', seq: 4, at: '2027-07-06T12:00:00.000Z' };
    return eachWay(make => make(FARM, []), make => make(FARM, [right('from-maya', sent)]), make => make(FARM, [pick('from-maya', { ...sent, left: true })]), r => same(got(r), [right('from-maya', { ...sent, left: true })]) && !r.report.items.length);
  });
  tryCase('a picking put right on both devices: alike it is one correction and nothing is said; to other amounts the cloud\'s stands and both are said', () => {
    const s = with_(FARM, [pick('first')]), later = '2027-07-06T21:00:00.000Z', M1 = with_(s, [right('first')]);
    const a = M.merge(s, M1, with_(s, [right('first', { updatedAt: later })])), b = M.merge(s, M1, with_(s, [right('first', { marketable: 9, updatedAt: later })])), box = items(b, 'same-box');
    return [ok(a) && same(got(a), [right('first', { updatedAt: later })]) && !a.report.items.length && ok(b) && total(b) === 9 && b.report.items.length === 1 && box[0].mine.marketable === 12 && box[0].theirs.marketable === 9, [a.why, a.report, b.why, b.report]];
  });
  tryCase('a picking put right on one device and taken back on the other stays, as corrected, and is said', () =>
    eachWay(first(), make => make(FARM, [right('first')]), make => make(FARM, []), (r, say) => same(got(r), [right('first')]) && r.report.items.length === 1 && items(r, 'kept')[0].removedBy === (/ here$/.test(say) ? 'theirs' : 'mine')));
  tryCase('a picking put right on one device keeps its planting where it was picked, when the other took the picking back and then moved the planting or took it out', () => every([
    ['moved', plan => setP(plan, X1, { date: '2027-08-08' }), 'move-not-applied'],
    ['taken out', plan => ({ ...plan, plantings: plan.plantings.filter(p => p.id !== X1) }), 'kept'],
  ].map(([how, change, said]) => [how, eachWay(first(), make => make(FARM, [right('first')]), make => change(make(FARM, [])), r => same(got(r), [right('first')]) && planting(r.plan, X1)?.date === planting(FARM, X1).date && items(r, said).some(x => x.id === X1))])));
  tryCase('a correction undone after another device took the harvest back: the harvest stays taken back, the others stay as they are, and one still there is undone', () => {
    const undone = (after, before, now) => M.joinOne('lrfNext.harvestEntries', after, before, now), other = pick('second', { marketable: 8 }), step = [[right('first'), other], [pick('first'), other]];
    const gone = undone(...step, [other]), there = undone(...step, [other, right('first', { left: true })]);
    return [same(gone.value, [other]) && gone.items.length === 1 && same(there.value, [other, pick('first', { left: true })]) && !there.items.length, [gone, there]];
  });
  tryCase('a picking put right on one device, and on the other taken back and recorded again as it should be, is one picking: counted once, said once', () =>
    eachWay(first(), make => make(FARM, [right('first')]), make => make(FARM, [pick('again', { marketable: 12 })]), r => got(r).length === 1 && total(r) === 12 && r.report.items.length === 1 && twice(r).length === 1 && twice(r)[0].conflict === false));
  tryCase('and recorded again with another amount: both stay, and the grower is asked', () =>
    eachWay(first(), make => make(FARM, [right('first')]), make => make(FARM, [pick('again', { marketable: 9 })]), r => got(r).length === 2 && total(r) === 21 && twice(r).length === 1 && twice(r)[0].conflict === true));
  tryCase('a picking taken back on one device and recorded again, as it was or as it should be, while the other changed something else: one picking, and nothing is said', () => every([10, 9].map(marketable =>
    [marketable, eachWay(first(), (make, s) => setP(s, X2, { note: 't' }), make => make(FARM, [pick('again', { marketable })]), r => same(got(r), [pick('again', { marketable })]) && !r.report.items.length)])));
  tryCase('a picking put right on one device beside a second of the same amount recorded on the other, which still holds the first: two pickings', () =>
    eachWay(first(), make => make(FARM, [right('first')]), make => make(FARM, [pick('first'), pick('second', { marketable: 12 })]), r => got(r).length === 2 && total(r) === 24 && !r.report.items.length));
  tryCase('two pickings the start held, each put right to the same amount on one device and taken back on the other, are never one', () =>
    eachWay(make => make(FARM, [pick('one'), pick('two', { marketable: 4 })]), make => make(FARM, [right('one')]), make => make(FARM, [right('two')]), r => got(r).length === 2 && !twice(r).length && items(r, 'kept').length === 2));
  // #739: taking back the last row takes the key out of the plan (js/app.js, an 'own' op whose after is null)
  tryCase('a harvest or buyer demand added offline is kept alone when the other device takes back the last row, in both join orders, in a plan and in a file', () => {
    const order = (id, week, amount) => ({ id, buyerId: 'name/harbor market', buyer: 'Harbor Market', week, product: 'lettuce_head|head', cropId: 'lettuce_head', name: 'Head lettuce', unit: 'head', amount });
    const lists = { harvestEntries: [pick('X', { marketable: 5 }), pick('Y', { date: '2027-07-07', marketable: 8 })], buyerDemand: [order('X', '2027-05-31', 5), order('Y', '2027-06-07', 8)] };
    const own = (key, rows) => (rows === undefined ? {} : { [key]: rows });
    const asPlan = (key, rows) => ({ ...FARM, lrfNext: { ...(FARM.lrfNext || {}), ...own(key, rows) } });
    const asFile = (key, rows) => JSON.stringify({ ...FARM, lrfNextKeep: { v: 1, savedAt: '2027-06-08T08:00:00.000Z', device: 'd', keep: own(key, rows) } });
    const rowsOf = (key, plan) => (((plan.lrfNextKeep && plan.lrfNextKeep.keep) || plan.lrfNext || {})[key] || []).map(x => x.id + ':' + (x.marketable === undefined ? x.amount : x.marketable));
    const bad = [];
    for (const key of Object.keys(lists)) {
      const [x, y] = lists[key];
      const changedX = { ...x, ...(key === 'harvestEntries' ? { marketable: 6 } : { amount: 6 }) };
      for (const cleared of [undefined, []]) {
        for (const whoCleared of ['mine', 'theirs']) {
          const pair = (base, added, gone) => (whoCleared === 'mine' ? [base, gone, added] : [base, added, gone]);
          // a plan as the page holds it
          const [ps, pm, pt] = pair(asPlan(key, [x]), asPlan(key, [x, y]), asPlan(key, cleared));
          const r = M.merge(ps, pm, pt);
          const took = r.ok ? M.merge(whoCleared === 'mine' ? pm : pt, whoCleared === 'mine' ? pm : pt, r.plan) : r;
          if (!ok(r) || !same(rowsOf(key, r.plan), ['Y:8']) || r.report.items.length || !ok(took) || !same(rowsOf(key, took.plan), ['Y:8'])) bad.push({ key, cleared, whoCleared, as: 'plan', why: r.why, got: r.ok && rowsOf(key, r.plan), report: r.report.items });
          // a file as the cloud, a snapshot or a backup holds it; the joined text read back is the same rows
          const [fs, fm, ft] = pair(asFile(key, [x]), asFile(key, [x, y]), asFile(key, cleared));
          const f = M.joinTexts(fs, fm, ft, { order: SL.DONE_ORDER });
          if (!ok(f) || !same(rowsOf(key, JSON.parse(f.text)), ['Y:8']) || f.report.items.length) bad.push({ key, cleared, whoCleared, as: 'file', why: f.why, got: f.ok && rowsOf(key, JSON.parse(f.text)), report: f.report.items });
          // the row taken back on one device and changed on the other stays, as changed, and the report says so
          const [cs, cm, ct] = pair(asFile(key, [x]), asFile(key, [changedX]), asFile(key, cleared));
          const c = M.joinTexts(cs, cm, ct, { order: SL.DONE_ORDER });
          const kept = c.ok ? items(c, 'kept') : [];
          if (!ok(c) || !same(rowsOf(key, JSON.parse(c.text)), ['X:6']) || kept.length !== 1 || kept[0].id !== 'X' || kept[0].removedBy !== whoCleared) bad.push({ key, cleared, whoCleared, as: 'changed', why: c.why, got: c.ok && rowsOf(key, JSON.parse(c.text)), report: c.report.items });
        }
      }
      // a side whose record of its own is missing, or whose key holds null, is not read as every row taken back: said, as before
      const noKeep = JSON.stringify({ ...FARM, lrfNextKeep: { v: 1, savedAt: '2027-06-08T08:00:00.000Z', device: 'd' } });
      const nulled = JSON.stringify({ ...FARM, lrfNextKeep: { v: 1, savedAt: '2027-06-08T08:00:00.000Z', device: 'd', keep: { [key]: null } } });
      for (const odd of [noKeep, nulled]) {
        for (const r of [M.joinTexts(asFile(key, [x]), asFile(key, [x, y]), odd), M.joinTexts(asFile(key, [x]), odd, asFile(key, [x, y]))]) {
          if (r.ok && !items(r, 'same-box').length) bad.push({ key, as: 'odd', got: rowsOf(key, JSON.parse(r.text)), report: r.report.items });
        }
      }
    }
    return [bad.length === 0, bad];
  });
  tryCase('the five tests hold the rule: a picking of this device\'s that is gone is excused only while the cloud\'s record of it is in the joined plan, alike', () => {
    const m = with_(S0, [pick('here-1')]), t = with_(S0, [pick('there-1')]), r = M.merge(S0, m, t);
    const none = with_(r.plan, []), other = with_(r.plan, [pick('there-1', { marketable: 3 })]), unsaid = M.verify(S0, m, t, r.plan, { items: [] });
    // and one record of the cloud's answers for one of this device's, not for two
    const m2 = with_(S0, [pick('here-1'), pick('here-2')]), r2 = M.merge(S0, m2, t), both = r2.ok ? { items: [...r2.report.items, { ...twice(r2)[0], dropped: ['here-2'] }] } : null, two = r2.ok ? M.verify(S0, m2, t, with_(r2.plan, [pick('there-1')]), both) : 'not joined';
    // and only this device's, for the cloud's: not one of a side's own for another of its own, not the cloud's for this device's, not one the start held
    const said = (kept, dropped) => ({ items: [{ kind: 'picked-twice', path: ['lrfNext', 'harvestEntries', '#' + kept], id: kept, kept: [kept], dropped: [dropped], conflict: false }] });
    const own = M.verify(S0, with_(S0, [pick('x1'), pick('x2')]), S0, with_(S0, [pick('x2')]), said('x2', 'x1'));
    const clouds = M.verify(S0, with_(S0, [pick('x')]), with_(S0, [pick('y')]), with_(S0, [pick('x')]), said('x', 'y'));
    const z = with_(FARM, [pick('z')]), old = M.verify(z, with_(z, [pick('z'), pick('x')]), z, z, said('z', 'x'));
    const two_ = with_(FARM, [pick('y'), pick('z')]), held = M.verify(two_, with_(two_, [right('y')]), with_(two_, [right('z')]), with_(two_, [right('z')]), said('z', 'y'));
    const cloudsOwn = M.verify(S0, S0, with_(S0, [pick('y1'), pick('y2')]), with_(S0, [pick('y1')]), said('y1', 'y2'));
    const all = [M.verify(S0, m, t, none, r.report), M.verify(S0, m, t, other, r.report), unsaid, two, own, clouds, cloudsOwn, old, held];
    return [ok(r) && M.verify(S0, m, t, r.plan, r.report) === '' && all.every(why => /not in the joined plan/.test(why)), [r.why, ...all]];
  });
  // #771: a pick keeps what it was grown for. A device on a page from before picks carried that word leaves them bare
  const bedUse = (plan, use) => ({ ...plan, beds: plan.beds.map(b => (b.id !== planting(FARM, X1).bedId ? b : use ? { ...b, use } : (({ use: _, ...rest }) => rest)(b))) });
  const Q = bedUse(setP(S0, X1, { use: undefined }), ''), words = r => got(r).map(x => x.id + ':' + (x.use || '')).sort().join(' ');
  const either = (s, a, b, want) => [[a, b], [b, a]].map(([m, t]) => M.merge(s, m, t)).map(r => [ok(r) && words(r) === want, r.why || words(r)]);
  const all = rows => [rows.every(x => x[0]), rows.map(x => x[1])];
  tryCase('a change of use from an older page leaves a pick held before it as it read, in both join orders, in a plan and in a file', () => {
    const before = with_(Q, [pick('old')]), filed = file(Q, [pick('old')]);
    return all([...either(before, before, bedUse(before, 'personal'), 'old:commercial'), ...either(filed, filed, bedUse(filed, 'personal'), 'old:commercial')]);
  });
  tryCase('a bare pick from an older page is held to the use its own device had when the other has switched since', () => all(either(Q, with_(Q, [pick('phone')]), bedUse(Q, 'personal'), 'phone:commercial')));
  tryCase('a bare pick made on a bed its own device switched reads that way, and nothing is written on it', () => all(either(Q, bedUse(with_(Q, [pick('phone')]), 'personal'), Q, 'phone:')));
  tryCase('a pick taken back on one device and given its word on the other is taken back', () => {
    const before = with_(Q, [pick('keep'), pick('gone', { date: '2027-07-07' })]), marked = bedUse(with_(Q, [pick('keep', { use: 'commercial' }), pick('gone', { date: '2027-07-07', use: 'commercial' })]), 'personal');
    return all(either(before, with_(Q, [pick('keep')]), marked, 'keep:commercial'));
  });
  tryCase('a pick taken back on one device and recorded anew is not counted twice where the other left it short, or a join gave it its rows', () => all([with_, file].flatMap(make => [{ left: true }, { part: [{ row: 1, from: 0, to: 8 }] }, { left: true, part: [{ row: 1, from: 0, to: 8 }] }].flatMap(says => {
    const start = make(Q, [pick('h', { marketable: 17 })]);
    return either(start, make(Q, [pick('g', { marketable: 18 })]), make(Q, [pick('h', { marketable: 17, ...says })]), 'g:');
  }))));
  tryCase('a pick taken back on one device stays where the other changed its amount or its rows', () => all([{ marketable: 12 }, { part: [{ row: 2, from: 0, to: 8 }] }].flatMap(change => {
    const start = with_(Q, [pick('h', { marketable: 17, part: [{ row: 1, from: 0, to: 8 }] })]);
    return either(start, with_(Q, []), with_(Q, [pick('h', { marketable: 17, part: [{ row: 1, from: 0, to: 8 }], ...change })]), 'h:');
  })));
  const undone = (make, rows) => bedUse(make(Q, rows), ''), switched = (make, rows) => bedUse(make(Q, rows), 'personal');
  tryCase('an Undo of a switch on one device leaves the pick commercial after a join, in both join orders, in a plan and in a file', () => all([with_, file].flatMap(make => {
    const start = switched(make, [pick('p', { use: 'commercial' })]);
    return either(start, undone(make, [pick('p')]), setP(start, X2, { note: 'n' }), 'p:');
  })));
  tryCase('a pick taken back on one device while the other undid the switch is taken back', () => all([with_, file].flatMap(make => {
    const rows = [pick('keep', { use: 'commercial' }), pick('gone', { date: '2027-07-07', use: 'commercial' })];
    return either(switched(make, rows), undone(make, [pick('keep'), pick('gone', { date: '2027-07-07' })]), switched(make, rows.slice(0, 1)), 'keep:');
  })));
  tryCase('one picking recorded on both devices keeps the word either record had', () => all(either(Q, with_(Q, [pick('one', { use: 'commercial' })]), with_(Q, [pick('one', { use: 'commercial' })]), 'one:commercial')
    .concat([M.merge(Q, with_(Q, [pick('here', { use: 'commercial' })]), with_(Q, [pick('there')]))].map(r => [ok(r) && words(r) === 'there:commercial', r.why || words(r)]))));
  tryCase('a pick is given a word only where a use changes, and an Undo giving the bare row back stays bare', () => {
    const bare = with_(Q, [pick('p')]), worded = bedUse(with_(Q, [pick('p', { use: 'commercial' })]), 'personal'), kept = F.keptPicks(bare, bedUse(bare, 'personal'));
    const got = [kept && kept[0].use, F.keptPicks(bare, bare), F.keptPicks(worded, bare)];
    return [same(got, ['commercial', null, null]), got];
  });
}

// the seed log slimmed (#223): a line keeps the count and what changed. An older device's log, a whole lot before and after in
// every line, is slimmed as the plan opens; nothing a count, a sowing or a join reads may move with it
const fat = plan => ({ ...plan, seedInventory: { ...plan.seedInventory, adjustments: plan.seedInventory.adjustments.map(e => {
  const now = plan.seedInventory.lots.find(l => l.id === e.lotId) || {}, whole = (q, src) => ({ ...now, ...(src || {}), quantity: q, receiptAudit: { note: 'x'.repeat(200) } });
  return { ...e, before: e.before ? whole(e.before.quantity, e.before) : null, after: whole(e.after ? e.after.quantity : now.quantity, e.after) };
}) } });
const slimmed = plan => { const inv = SL.slimLog(plan.seedInventory); return inv ? { ...plan, seedInventory: inv } : plan; };
const moves = plan => { const out = {}; for (const e of plan.seedInventory.adjustments) if (e.before && e.after) out[e.lotId] = (out[e.lotId] || 0) + (e.after.quantity || 0) - (e.before.quantity || 0); return JSON.stringify(out); };
tryCase('a line written now keeps the lot\'s count and only what changed, not two whole copies of the lot', () => {
  const m = countLot(FARM, LOT, HELD - 20, mine()), line = m.seedInventory.adjustments[m.seedInventory.adjustments.length - 1];
  return [line.kind === 'count' && JSON.stringify(line.before) === JSON.stringify({ quantity: HELD }) && JSON.stringify(line.after) === JSON.stringify({ quantity: HELD - 20 }), line];
});
tryCase('an old whole-copy log slimmed: every lot\'s count and every line\'s change as before, far shorter, and slimming again changes nothing', () => {
  const dev = mine();
  const noted = { ...FARM, seedInventory: SL.updateLot(FARM.seedInventory, LOT, { note: (lot(FARM, LOT).note || '') + ' checked' }, 'details', ctxOf(dev)) };
  const old = fat(record(countLot(noted, LOT, HELD - 20, dev), A1.id, 'sow', DAY, dev));
  const thin = slimmed(old);
  const lotsSame = JSON.stringify(old.seedInventory.lots) === JSON.stringify(thin.seedInventory.lots);
  const shorter = JSON.stringify(thin.seedInventory).length < JSON.stringify(old.seedInventory).length * 0.6;
  const countsKept = old.seedInventory.adjustments.every((e, i) => {
    const t = thin.seedInventory.adjustments[i];
    return (!e.before || t.before.quantity === e.before.quantity) && (!e.after || t.after.quantity === e.after.quantity);
  });
  return [thin !== old && lotsSame && countsKept && moves(thin) === moves(old) && shorter && SL.slimLog(thin.seedInventory) === null, { lotsSame, countsKept, shorter, a: moves(old).slice(0, 200), b: moves(thin).slice(0, 200) }];
});
tryCase('a slimmed plan joined with an older device\'s whole-copy log: the counts are those of two whole-copy logs joined', () => {
  const start = fat(FARM), m = countLot(start, LOT, HELD - 20, mine()), t = record(start, A1.id, 'sow', DAY, theirs());
  const a = M.merge(start, m, t), b = M.merge(start, slimmed(m), t);
  return [ok(a) && ok(b) && lot(b.plan, LOT).quantity === lot(a.plan, LOT).quantity && lot(b.plan, LOT).quantity === HELD - 20 - A1.need && JSON.stringify(b.plan.seedInventory.lots) === JSON.stringify(a.plan.seedInventory.lots), [a.ok, b.ok, b.why, lot(b.plan || {seedInventory:{lots:[]}}, LOT)]];
});
// ───────────────────────────── 2. the five tests ─────────────────────────────
{
  const m = record(setP(FARM, X1, { note: 'mine' }), A1.id, 'sow', DAY, mine()), t = record(FARM, A2.id, 'sow', DAY, theirs()), good = M.merge(FARM, m, t);
  const v = (plan, report = good.report) => M.verify(FARM, m, t, plan, report);
  check('the joined plan of the two passes the five tests', ok(good) && v(good.plan) === '', good.why);
  check('1. a joined plan that does not open as a plan fails', /no beds/.test(v({ ...good.plan, beds: undefined })) && /read back/.test(v({ ...good.plan, settings: { ...good.plan.settings, germ: NaN } })), v({ ...good.plan, beds: undefined }));
  check('1. so does one whose plantings are not all records with ids, each id once', /each id once/.test(v({ ...good.plan, plantings: [...good.plan.plantings, good.plan.plantings[0]] })) && /each id once/.test(v({ ...good.plan, plantings: [...good.plan.plantings, null] })), v({ ...good.plan, plantings: [...good.plan.plantings, null] }));
  const rowTwice = { ...good.plan, liveTrayPlans: good.plan.liveTrayPlans.map(tp => (tp.id === TRAYS.id ? { ...tp, rows: [...tp.rows, tp.rows[0]] } : tp)) };
  check('2. an id there twice in a list inside a record fails', /twice/.test(v(rowTwice)), v(rowTwice));
  check('3. a record one side changed that is missing fails', /not in the joined plan/.test(v({ ...good.plan, plantings: good.plan.plantings.filter(p => p.id !== X1) })));
  const undone = putPlanting(good.plan, { ...planting(good.plan, A2.id), done: undefined });
  check('4. a day of recorded work that is missing fails', /Work recorded/.test(v(JSON.parse(JSON.stringify(undone)))), v(JSON.parse(JSON.stringify(undone))));
  const mineGone = putPlanting(good.plan, { ...planting(good.plan, A1.id), done: undefined });
  check('4. and so does one this device recorded', /Work recorded/.test(v(JSON.parse(JSON.stringify(mineGone)))), v(JSON.parse(JSON.stringify(mineGone))));
  const off = { ...good.plan, seedInventory: { ...good.plan.seedInventory, lots: good.plan.seedInventory.lots.map(l => (l.id === LOT ? { ...l, quantity: l.quantity + A1.need } : l)) } };
  check('5. seed that does not add up fails: one sowing\'s seed left on the lot', /does not add up/.test(v(off)), v(off));
  const p = planting(good.plan, A1.id), twice = putPlanting(good.plan, { ...p, workflow: { ...p.workflow, seedUse: [...p.workflow.seedUse, { ...p.workflow.seedUse[0], batchId: 'another', lotId: null }] } });
  check('5. a planting that draws seed for two sowings fails', /more than one sowing/.test(v(twice)), v(twice));
  const below = { ...good.plan, seedInventory: { ...good.plan.seedInventory, lots: good.plan.seedInventory.lots.map(l => (l.id === LOT ? { ...l, quantity: -1 } : l)) } };
  check('5. a lot below zero fails', /below zero/.test(v(below)), v(below));
  const over = M.merge(FARM, record(FARM, T1.id, 'sow', T1.planned, mine()), record(FARM, T2.id, 'sow', T2.planned, theirs())), tight2 = { ...over.plan, plantings: over.plan.plantings.map(p => (p.id === T1.id ? planting(record(FARM, T1.id, 'sow', T1.planned, mine()), T1.id) : p)) };
  check('5. a lot drawn below zero that the report does not name fails', ok(over) && /does not say so/.test(M.verify(FARM, record(FARM, T1.id, 'sow', T1.planned, mine()), record(FARM, T2.id, 'sow', T2.planned, theirs()), tight2, { items: [] })), M.verify(FARM, record(FARM, T1.id, 'sow', T1.planned, mine()), record(FARM, T2.id, 'sow', T2.planned, theirs()), tight2, { items: [] }));
  const s5 = record(FARM, A1.id, 'sow', DAY, device('before', 6)), m5 = takeBack(s5, A1.id, 'sow', mine()), t5 = setP(s5, A1.id, { note: 't' }), j5 = M.merge(s5, m5, t5);
  const left = putPlanting(j5.plan, { ...planting(j5.plan, A1.id), workflow: { ...planting(j5.plan, A1.id).workflow, seedUse: planting(s5, A1.id).workflow.seedUse } });
  const logOff = { ...good.plan, seedInventory: { ...good.plan.seedInventory, adjustments: good.plan.seedInventory.adjustments.filter(e => !/^Reviewed sowing theirs/.test(e.reason || '')) } };
  check('5. a joined log that the lots do not follow fails', /does not follow the joined record/.test(v(logOff)) || /not in the joined plan/.test(v(logOff)), v(logOff));
  const logOnly = { ...good.plan, seedInventory: { ...good.plan.seedInventory, adjustments: [...good.plan.seedInventory.adjustments, { id: 'seed_adjustment_extra', lotId: LOT, kind: 'count', reason: '', before: { quantity: 0 }, after: { quantity: 5 } }] } };
  check('5. and so does a line in the joined log that no lot follows', /does not follow the joined record/.test(v(logOnly)), v(logOnly));
  const n5 = setP(s5, A1.id, { note: 'm' }), k5 = M.merge(s5, n5, setP(s5, A2.id, { note: 't' })), bare = putPlanting(k5.plan, (({ seedUse, ...workflow }) => ({ ...planting(k5.plan, A1.id), workflow }))(planting(k5.plan, A1.id).workflow));
  check('5. a sowing both devices hold whose seed lines the joined planting has lost fails', ok(k5) && /does not add up/.test(M.verify(s5, n5, setP(s5, A2.id, { note: 't' }), bare, k5.report)), M.verify(s5, n5, setP(s5, A2.id, { note: 't' }), bare, k5.report));
  check('5. seed lines left on a planting whose sowing was taken back, with the seed back on the lot, fail: the lots are worked a second way, from the lines', ok(j5) && M.verify(s5, m5, t5, j5.plan, j5.report) === '' && /does not add up/.test(M.verify(s5, m5, t5, left, j5.report)), M.verify(s5, m5, t5, left, j5.report));
}

// #423: waiting plantings, failed-before-work pushed dates, soft-deleted lot vs recount, coupled settings
tryCase('waiting plantings join through joinPlanting so place and day stay whole across lrfNext and file keep', () => {
  const baseW = { ...planting(FARM, X1), id: 'waits-rule-1', ft: 10, startFt: 0, date: '2027-06-01', sowOn: '2027-05-01' };
  delete baseW.bedId;
  const wrap = (plan, w, at) => ({
    ...plan,
    lrfNext: { ...(plan.lrfNext || {}), waiting: [w] },
    lrfNextKeep: { v: 1, savedAt: at, device: 'd', keep: { waiting: [w] } }
  });
  const s = wrap(FARM, baseW, '2027-03-01T08:00:00.000Z');
  const m = wrap(FARM, { ...baseW, ft: 20, sowOn: '2027-05-08' }, '2027-03-01T09:00:00.000Z');
  const t = wrap(FARM, { ...baseW, startFt: 5, date: '2027-06-15' }, '2027-03-01T10:00:00.000Z');
  const r = M.merge(s, m, t);
  const wMain = r.ok && r.plan.lrfNext.waiting.find(x => x.id === 'waits-rule-1');
  const wKeep = r.ok && r.plan.lrfNextKeep.keep.waiting.find(x => x.id === 'waits-rule-1');
  const boxes = items(r, 'same-box').map(x => x.path.join('.'));
  return [ok(r)
    && wMain && wMain.ft === 10 && wMain.startFt === 5 && wMain.date === '2027-06-15' && wMain.sowOn === '2027-05-01'
    && same(wMain, wKeep)
    && boxes.includes('lrfNext.waiting.#waits-rule-1.place')
    && boxes.includes('lrfNext.waiting.#waits-rule-1.day'),
  { wMain, wKeep, boxes, report: r.report }];
});
tryCase('a planting marked failed on the cloud does not take a pushed date from a later sowing dropped here', () => {
  const cand = sowable.find(x => {
    try {
      const p0 = planting(FARM, x.id);
      if (p0.established || (p0.done && p0.done.sow)) return false;
      const later = E.d2s(E.addDays(E.s2d(x.planned), 8));
      const res = W.record(e0, FARM.seedInventory, p0, 'sow', { date: later }, ctxOf(mine()));
      return !!res.moved && res.planting.date !== p0.date;
    } catch (_) {
      return false;
    }
  });
  if (!cand) return [false, 'no sowable planting shifts field date when sown late'];
  const p0 = planting(FARM, cand.id);
  const markDay = E.d2s(E.addDays(E.s2d(cand.planned), 2));
  const later = E.d2s(E.addDays(E.s2d(cand.planned), 8));
  const m = record(FARM, cand.id, 'sow', later, mine());
  const t = putPlanting(FARM, W.fail(p0, markDay, ctxOf(theirs()).now));
  const r = M.merge(FARM, m, t, { order: SL.DONE_ORDER });
  const joined = r.ok && planting(r.plan, cand.id);
  const said = items(r, 'failed-before-work');
  const movedNot = items(r, 'move-not-applied').filter(x => x.id === cand.id && x.what === 'day' && x.whose === 'mine');
  return [ok(r)
    && joined && joined.failed && joined.failed.on === markDay
    && !(joined.done && joined.done.sow)
    && joined.date === p0.date
    && same(joined.sowOn, p0.sowOn)
    && said.length === 1 && said[0].whose === 'theirs'
    && movedNot.length === 1,
  { joined, mDate: planting(m, cand.id).date, p0Date: p0.date, said, movedNot, why: r.why }];
});
tryCase('a planting marked failed on the cloud, moved to another bed here with work recorded after that day: the work goes and the bed stands', () => {
  const cand = sowable.find(x => { const p = planting(FARM, x.id); return p.bedId && !p.established && !(p.done && p.done.sow); });
  if (!cand) return [false, 'no planting still to be sown'];
  const p0 = planting(FARM, cand.id), day = n => E.d2s(E.addDays(E.s2d(cand.planned), n)), home = FARM.beds.find(b => b.id === p0.bedId), bedId = FARM.beds.find(b => b.id !== home.id && b.gardenId === home.gardenId).id;
  const worked = record(FARM, cand.id, 'sow', day(8), mine()), m = putPlanting(worked, { ...planting(worked, cand.id), bedId });
  const r = M.merge(FARM, m, putPlanting(FARM, W.fail(p0, day(2), ctxOf(theirs()).now)), { order: SL.DONE_ORDER });
  const joined = r.ok && planting(r.plan, cand.id);
  return [ok(r) && joined && joined.failed && joined.failed.on === day(2) && !(joined.done && joined.done.sow) && joined.bedId === bedId, { joined, p0, bedId, report: r.report, why: r.why }];
});
tryCase('a planting marked failed on the cloud keeps a standing earlier job\'s pushed date when a later job is dropped, and reports a hand day move when no job stands', () => {
  const cand = sowable.find(x => {
    try {
      const p0 = planting(FARM, x.id);
      if (p0.established || (p0.done && p0.done.sow)) return false;
      const sowDay = E.d2s(E.addDays(E.s2d(x.planned), 8));
      const r1 = W.record(e0, FARM.seedInventory, p0, 'sow', { date: sowDay }, ctxOf(mine()));
      if (!r1.moved || r1.planting.date === p0.date) return false;
      const m1 = { ...putPlanting(FARM, r1.planting), ...(r1.inventory ? { seedInventory: r1.inventory } : {}) };
      const afterMark = E.d2s(E.addDays(E.s2d(x.planned), 12));
      W.record(eng(m1), m1.seedInventory, r1.planting, 'field', { date: afterMark }, ctxOf(mine()));
      return true;
    } catch (_) {
      return false;
    }
  });
  if (!cand) return [false, 'no sowable planting supports late sow push plus later field job'];
  const p0 = planting(FARM, cand.id);
  const sowDay = E.d2s(E.addDays(E.s2d(cand.planned), 8));
  const markDay = E.d2s(E.addDays(E.s2d(cand.planned), 10));
  const afterMark = E.d2s(E.addDays(E.s2d(cand.planned), 12));
  const mSown = record(FARM, cand.id, 'sow', sowDay, mine());
  const pushedDate = planting(mSown, cand.id).date;
  const mBoth = record(mSown, cand.id, 'field', afterMark, mine());
  const tFail = putPlanting(FARM, W.fail(p0, markDay, ctxOf(theirs()).now));
  const rA = M.merge(FARM, mBoth, tFail, { order: SL.DONE_ORDER });
  const jA = rA.ok && planting(rA.plan, cand.id);
  const fA = items(rA, 'failed-before-work');
  const mvA = items(rA, 'move-not-applied').filter(x => x.id === cand.id && x.what === 'day');

  const handSow = E.d2s(E.addDays(E.s2d(cand.planned), 3));
  const mHand = record(setP(FARM, cand.id, { sowOn: handSow }), cand.id, 'field', afterMark, mine());
  const rB = M.merge(FARM, mHand, tFail, { order: SL.DONE_ORDER });
  const jB = rB.ok && planting(rB.plan, cand.id);
  const fB = items(rB, 'failed-before-work');
  const mvB = items(rB, 'move-not-applied').filter(x => x.id === cand.id && x.what === 'day' && x.whose === 'mine');

  return [ok(rA) && jA && jA.failed && jA.failed.on === markDay
    && jA.done && jA.done.sow === sowDay && !jA.done.field
    && jA.date === pushedDate && fA.length === 1 && fA[0].job === 'field' && !mvA.length
    && ok(rB) && jB && jB.failed && jB.failed.on === markDay
    && !(jB.done && jB.done.field)
    && jB.date === p0.date && same(jB.sowOn, p0.sowOn)
    && fB.length === 1 && mvB.length === 1,
  { jA, pushedDate, fA, mvA, jB, mvB, wA: rA.why, wB: rB.why }];
});
tryCase('a soft-deleted seed lot does not bury a concurrent recount on either device, while an unchanged soft-delete stays deleted', () => {
  const mCount = countLot(FARM, LOT, HELD - 15, mine());
  const tDel = { ...FARM, seedInventory: SL.deleteLot(FARM.seedInventory, LOT, ctxOf(theirs())) };
  const r1 = M.merge(FARM, mCount, tDel);
  const l1 = r1.ok && lot(r1.plan, LOT);
  const k1 = items(r1, 'kept').filter(x => x.id === LOT);

  const mDel = { ...FARM, seedInventory: SL.deleteLot(FARM.seedInventory, LOT, ctxOf(mine())) };
  const tCount = countLot(FARM, LOT, HELD - 15, theirs());
  const r2 = M.merge(FARM, mDel, tCount);
  const l2 = r2.ok && lot(r2.plan, LOT);
  const k2 = items(r2, 'kept').filter(x => x.id === LOT);

  const r3 = M.merge(FARM, mDel, FARM);
  const l3 = r3.ok && lot(r3.plan, LOT);
  return [ok(r1) && l1 && l1.deleted !== true && l1.usable === true && l1.quantity === HELD - 15 && k1.length === 1 && k1[0].removedBy === 'theirs'
    && ok(r2) && l2 && l2.deleted !== true && l2.usable === true && l2.quantity === HELD - 15 && k2.length === 1 && k2[0].removedBy === 'mine'
    && ok(r3) && l3 && l3.deleted === true && l3.usable === false && !items(r3, 'kept').some(x => x.id === LOT),
  { l1, k1, l2, k2, l3, w1: r1.why, w2: r2.why, w3: r3.why }];
});
tryCase('seed lot status and usable stay together as one pair while independent notes still join', () => {
  const editLot = (plan, patch) => ({
    ...plan,
    seedInventory: {
      ...plan.seedInventory,
      lots: plan.seedInventory.lots.map(l => (l.id === LOT ? { ...l, ...patch } : l))
    }
  });
  const s = editLot(FARM, { status: 'ordered', usable: false, note: 'start' });
  const r = M.merge(s, editLot(s, { status: 'excluded', usable: false, note: 'mine' }), editLot(s, { status: 'ordered', usable: true }));
  const got = r.ok && lot(r.plan, LOT);
  const one = M.merge(s, editLot(s, { status: 'usable', usable: true }), editLot(s, { note: 'theirs' }));
  const gotOne = one.ok && lot(one.plan, LOT);
  const said = items(r, 'same-box');
  return [ok(r) && got && got.status === 'ordered' && got.usable === true && got.note === 'mine'
    && said.length === 1 && same(said[0].keys, ['status', 'usable'])
    && ok(one) && gotOne && gotOne.status === 'usable' && gotOne.usable === true && gotOne.note === 'theirs' && !one.report.items.length,
  { got, gotOne, report: r.report, why: r.why }];
});
tryCase('variety catalogDtm fields stay together while unrelated notes still join independently', () => {
  const V = FARM.varieties[0];
  const editV = (plan, patch) => ({
    ...plan,
    varieties: plan.varieties.map(v => (v.id === V.id ? { ...v, ...patch } : v))
  });
  const s = editV(FARM, { catalogDtm: 60, catalogDtmMax: 65, catalogDtmText: '60-65 days', catalogMaturityBasis: 'transplant', catalogHarvestStage: 'mature', notes: 'start' });
  const m = editV(s, { catalogDtm: 45, catalogDtmMax: 50, catalogDtmText: '45-50 days', notes: 'mine' });
  const t = editV(s, { catalogMaturityBasis: 'seed', catalogHarvestStage: 'baby' });
  const r = M.merge(s, m, t);
  const got = r.ok && r.plan.varieties.find(v => v.id === V.id);
  const one = M.merge(s, editV(s, { catalogDtm: 70, catalogDtmMax: 75, catalogDtmText: '70-75 days' }), editV(s, { notes: 'theirs' }));
  const gotOne = one.ok && one.plan.varieties.find(v => v.id === V.id);
  const said = items(r, 'same-box');
  return [ok(r) && got
    && got.catalogDtm === 60 && got.catalogDtmMax === 65 && got.catalogDtmText === '60-65 days'
    && got.catalogMaturityBasis === 'seed' && got.catalogHarvestStage === 'baby' && got.notes === 'mine'
    && said.length === 1 && said[0].path[said[0].path.length - 1].includes('catalogDtm')
    && ok(one) && gotOne && gotOne.catalogDtm === 70 && gotOne.notes === 'theirs' && !one.report.items.length,
  { got, gotOne, report: r.report, why: r.why }];
});
tryCase('the order walked at harvest set on both devices is taken whole, one of the two, and said; set on one it stands', () => {
  const ids = FARM.gardens.map(g => g.id), walk = order => ({ ...FARM, settings: { ...FARM.settings, harvestOrder: order } }), A = [ids[2], ids[0], ids[1]], B = [ids[1], ids[2]];
  const r = M.merge(FARM, walk(A), walk(B)), one = M.merge(FARM, walk(A), setP(FARM, X2, { note: 't' }));
  return [ok(r) && [A, B].some(x => same(r.plan.settings.harvestOrder, x)) && items(r, 'same-box').length === 1 && ok(one) && same(one.plan.settings.harvestOrder, A) && !one.report.items.length, [r.why, r.ok && r.plan.settings.harvestOrder, r.report, one.why]];
});
tryCase('next year’s beds settled on both devices are taken whole, one answer of the two, and said; settled on one they stand', () => {
  const say = out => ({ ...FARM, settings: { ...FARM.settings, nextBeds: { year: 2026, set: [{ key: 'kale|bunch', beds: 3, out, add: [] }] } } }), A = say(['p1']), B = say(['p2', 'p3']);
  const r = M.merge(FARM, A, B), one = M.merge(FARM, A, setP(FARM, X2, { note: 't' }));
  return [ok(r) && [A, B].some(x => same(r.plan.settings.nextBeds, x.settings.nextBeds)) && items(r, 'same-box').length === 1 && ok(one) && same(one.plan.settings.nextBeds, A.settings.nextBeds) && !one.report.items.length, [r.why, r.ok && r.plan.settings.nextBeds, r.report, one.why]];
});
tryCase('two crops promised on two devices are both promised; one crop promised twice is one of the two, and said', () => {
  const say = told => ({ ...FARM, settings: { ...FARM.settings, promised: told } }), A = say({ 'kale|bunch': 2, 'pea|lb': 0 }), B = say({ 'basil|lb|Genovese no. 2': 3 }), C = say({ 'kale|bunch': 4 });
  const both = M.merge(FARM, A, B), clash = M.merge(FARM, A, C), off = M.merge(A, FARM, setP(A, X2, { note: 't' })),
    one = say({ 'basil|lb': 2 }), two = say({ 'basil|lb': 2, 'kale|bunch': 3 }), last = [M.merge(one, two, FARM), M.merge(one, FARM, two)];   // the last one taken back here, another made there
  return [ok(both) && same(both.plan.settings.promised, { 'kale|bunch': 2, 'pea|lb': 0, 'basil|lb|Genovese no. 2': 3 }) && !both.report.items.length && ok(clash) && [2, 4].includes(clash.plan.settings.promised['kale|bunch']) && clash.plan.settings.promised['pea|lb'] === 0 && items(clash, 'same-box').length === 1
    && ok(off) && !Object.keys(off.plan.settings.promised || {}).length && last.every(r => ok(r) && same(r.plan.settings.promised, { 'kale|bunch': 3 })), [both.why, both.ok && both.plan.settings.promised, both.report, clash.ok && clash.plan.settings.promised, clash.report, off.ok && off.plan.settings.promised, last.map(r => r.ok && r.plan.settings.promised)]];
});
tryCase('next year’s own yields answered on both devices are taken whole, one answer of the two, and said; answered on one they stand', () => {
  const say = to => ({ ...FARM, settings: { ...FARM.settings, ownYields: { year: 2026, set: [{ kind: 'crops', id: 'kale', env: 'field', was: 6, to }] } } }), A = say(7.8), B = say(5);
  const r = M.merge(FARM, A, B), one = M.merge(FARM, A, setP(FARM, X2, { note: 't' }));
  return [ok(r) && [A, B].some(x => same(r.plan.settings.ownYields, x.settings.ownYields)) && items(r, 'same-box').length === 1 && ok(one) && same(one.plan.settings.ownYields, A.settings.ownYields) && !one.report.items.length, [r.why, r.ok && r.plan.settings.ownYields, r.report, one.why]];
});
tryCase('a yes to next year’s own yields on one device and the plan turned on the other: the yields are in use, and what was set by hand stands', () => {
  const at = (plan, year, own, yields) => ({ ...plan, settings: { ...plan.settings, year, ...(own ? { ownYields: own } : {}) }, assumptions: { ...plan.assumptions, crops: { ...(plan.assumptions || {}).crops, zz: { field: { yield: yields } } } } });
  const Y = 2026, yes = { year: Y, set: [{ kind: 'crops', id: 'zz', env: 'field', was: 1.2, to: 0.96 }] }, no = { year: Y, set: [] }, start = at(FARM, Y, null, 1.2), of = r => (r.ok ? r.plan.assumptions.crops.zz.field.yield : r.why);
  const said = at(start, Y, yes, 1.2), turned = at(start, Y + 1, null, 1.2), used = at(start, Y + 1, yes, 0.96);
  const got = [M.merge(start, said, turned), M.merge(start, turned, said), M.merge(start, said, at(start, Y + 1, null, 1.5)), M.merge(start, used, at(start, Y, no, 1.2)), M.merge(start, used, setP(start, X2, { note: 't' })),
    M.merge(used, at(used, Y + 1, { year: Y + 1, set: [] }, 0.96), setP(used, X2, { note: 't' })), M.merge(used, at(used, Y, yes, 1.2), setP(used, X2, { note: 't' }))].map(of);
  return [same(got, [0.96, 0.96, 1.5, 1.2, 0.96, 0.96, 1.2]), got];
});
tryCase('two devices that both agreed to own yields and both turned the plan: what both said stays, and where they differ the yields are those of the answer that stands', () => {
  const Y = 2026, WAS = { beans: 1.2, kale: 6, chard: 2 }, figs = o => Object.entries(o).map(([id, to]) => ({ kind: 'crops', id, env: 'field', was: WAS[id], to }));
  const at = (year, own, list) => ({ ...FARM, settings: { ...FARM.settings, year, ...(own ? { ownYields: { year: Y, set: own } } : {}) }, assumptions: { ...FARM.assumptions, crops: Object.fromEntries(Object.entries({ ...WAS, ...list }).map(([id, n]) => [id, { field: { yield: n } }])) } });
  const start = at(Y, null, {}), of = own => at(Y + 1, figs(own), own), A = of({ beans: 0.96, kale: 7.8 }), B = of({ beans: 0.96, chard: 1.5 }), C = of({ beans: 0.8, kale: 7.8 });
  const got = [[A, B], [B, A], [A, C], [C, A], [B, C], [C, B]].map(([x, y]) => {
    const r = M.merge(start, x, y); if (!r.ok) return r.why;
    const want = { ...WAS, ...Object.fromEntries(r.plan.settings.ownYields.set.map(f => [f.id, f.to])) }, now = Object.fromEntries(Object.keys(WAS).map(id => [id, r.plan.assumptions.crops[id].field.yield]));
    return same(now, want) || [now, want];
  });
  return [got.every(x => x === true), got];
});
tryCase('settings.cropTypeList is taken whole so added, removed and deleted cannot contradict', () => {
  const withTypes = (plan, ctl) => ({ ...plan, settings: { ...plan.settings, cropTypeList: ctl } });
  const s = withTypes(FARM, { v: 1, added: ['kale'], removed: ['corn'], deleted: [] });
  const m = withTypes(s, { v: 1, added: ['kale', 'corn'], removed: [], deleted: [] });
  const t = withTypes(s, { v: 1, added: ['kale'], removed: [], deleted: ['corn'] });
  const r = M.merge(s, m, t);
  const ctl = r.ok && r.plan.settings.cropTypeList;
  const said = items(r, 'same-box');
  return [ok(r)
    && same(ctl, { v: 1, added: ['kale'], removed: [], deleted: ['corn'] })
    && !(ctl.added.includes('corn') && ctl.deleted.includes('corn'))
    && said.length === 1 && said[0].path.join('.') === 'settings.cropTypeList',
  { ctl, report: r.report, why: r.why }];
});
tryCase('beds[].media joins across devices: kept with an unrelated bed edit, cleared back to soil, reported on same-box conflict, and kept on an added bed', () => {
  const b0 = FARM.beds[0];
  const editBed = (plan, patch) => ({
    ...plan,
    beds: plan.beds.map(b => {
      if (b.id !== b0.id) {
        return b;
      }
      const next = { ...b, ...patch };
      if ('media' in patch && patch.media == null) {
        delete next.media;
      }
      return next;
    })
  });
  const bedIn = (plan, id) => plan.beds.find(b => b.id === id);
  const rApart = M.merge(FARM, editBed(FARM, { media: 'bag' }), editBed(FARM, { note: 'north side' }));
  const gotApart = rApart.ok && bedIn(rApart.plan, b0.id);
  const startBag = editBed(FARM, { media: 'bag' });
  const rClear = M.merge(startBag, editBed(startBag, { media: null }), editBed(startBag, { note: 'drip checked' }));
  const gotClear = rClear.ok && bedIn(rClear.plan, b0.id);
  const rClash = M.merge(FARM, editBed(FARM, { media: 'container' }), editBed(FARM, { media: 'bag' }));
  const gotClash = rClash.ok && bedIn(rClash.plan, b0.id);
  const clashItems = items(rClash, 'same-box');
  const addedBed = { ...b0, id: 'bed-media-added', bed: '99', media: 'bag' };
  const rAdd = M.merge(FARM, FARM, { ...FARM, beds: [...FARM.beds, addedBed] });
  const gotAdd = rAdd.ok && bedIn(rAdd.plan, 'bed-media-added');
  return [ok(rApart) && gotApart && gotApart.media === 'bag' && gotApart.note === 'north side' && !rApart.report.items.length
    && ok(rClear) && gotClear && !('media' in gotClear) && gotClear.note === 'drip checked' && !rClear.report.items.length
    && ok(rClash) && gotClash && gotClash.media === 'bag' && clashItems.length === 1 && clashItems[0].path.at(-1) === 'media'
    && ok(rAdd) && gotAdd && gotAdd.media === 'bag',
  { gotApart, gotClear, gotClash, clashItems, gotAdd }];
});
tryCase('a day of water advice corrected on one phone and removed on the other is kept in both join orders', () => {
  const AL = require(path.join(APP, 'js/advicelog.js'));
  const house = FARM.gardens.find(g => g.type === 'greenhouse' && FARM.beds.some(b => b.gardenId === g.id));
  if (!house) {
    return [false, 'the farm has no greenhouse with beds'];
  }
  const G = house.id;
  const WED = '2027-06-02';
  const wk = G + '|2027-W22';
  const at = h => `${WED}T${h}:00:00.000Z`;
  const withBook = b => ({ ...FARM, lrfNext: { ...(FARM.lrfNext || {}), waterFeed: b } });
  const asFile = b => JSON.stringify({ ...FARM, lrfNextKeep: { v: 1, savedAt: at('12'), device: 'dev', keep: { waterFeed: b } } });
  let base = AL.advise({}, G, WED, { minutes: 40, light: 'mixed', at: at('06') });
  base = AL.ran(base, G, WED, { minutes: 40, at: at('07') });
  base = AL.after(base, G, WED, { verdict: 'right', note: 'back to line', at: at('12') });
  base = AL.link(base, G, WED, 'disease', { status: 'look', note: 'humid', at: at('18') });
  base = AL.link(base, G, WED, 'salt', { status: 'fine', note: 'steady', at: at('18') });
  const cases = [
    ['advised',
      b => { const c = clone(b); delete c.weeks[wk].days[WED].advised; return c; },
      b => AL.advise(b, G, WED, { minutes: 55, light: 'bright', at: at('06') }),
      d => d && d.advised && d.advised.minutes === 55 && d.advised.light === 'bright' && d.ran && d.ran.minutes === 40],
    ['ran',
      b => { const c = clone(b); delete c.weeks[wk].days[WED].ran; return c; },
      b => AL.ran(b, G, WED, { minutes: 35, at: at('08') }),
      d => d && d.ran && d.ran.minutes === 35 && d.advised && d.advised.minutes === 40],
    ['after',
      b => { const c = clone(b); delete c.weeks[wk].days[WED].after; return c; },
      b => AL.after(b, G, WED, { verdict: 'short', note: 'dry', at: at('13') }),
      d => d && d.after && d.after.verdict === 'short' && d.after.note === 'dry'],
    ['disease',
      b => { const c = clone(b); delete c.weeks[wk].days[WED].links.disease; return c; },
      b => AL.link(b, G, WED, 'disease', { status: 'fine', note: 'aired out', at: at('19') }),
      d => d && d.links && d.links.disease && d.links.disease.status === 'fine' && d.links.salt && d.links.salt.status === 'fine']
  ];
  const bad = [];
  for (const [id, delFn, editFn, checkDay] of cases) {
    const removed = delFn(base);
    const edited = editFn(base);
    const rMineDel = M.merge(withBook(base), withBook(removed), withBook(edited));
    const rCloudDel = M.merge(withBook(base), withBook(edited), withBook(removed));
    const d1 = rMineDel.ok && rMineDel.plan.lrfNext.waterFeed.weeks[wk].days[WED];
    const d2 = rCloudDel.ok && rCloudDel.plan.lrfNext.waterFeed.weeks[wk].days[WED];
    const k1 = items(rMineDel, 'kept');
    const k2 = items(rCloudDel, 'kept');
    const f1 = M.joinTexts(asFile(base), asFile(removed), asFile(edited));
    const f2 = M.joinTexts(asFile(base), asFile(edited), asFile(removed));
    const fd1 = f1.ok && f1.plan.lrfNextKeep.keep.waterFeed.weeks[wk].days[WED];
    const fd2 = f2.ok && f2.plan.lrfNextKeep.keep.waterFeed.weeks[wk].days[WED];
    if (!ok(rMineDel) || !ok(rCloudDel) || !checkDay(d1) || !checkDay(d2) || !same(d1, d2)
      || k1.length !== 1 || k1[0].id !== id || k1[0].removedBy !== 'mine'
      || k2.length !== 1 || k2[0].id !== id || k2[0].removedBy !== 'theirs'
      || !ok(f1) || !ok(f2) || !checkDay(fd1) || !checkDay(fd2)) {
      bad.push({ id, d1, d2, k1, k2, why1: rMineDel.why, why2: rCloudDel.why });
    }
  }
  return [bad.length === 0, bad];
});
tryCase('removing a whole advice day or week still keeps a part corrected on the other phone and drops unchanged parts', () => {
  const AL = require(path.join(APP, 'js/advicelog.js'));
  const house = FARM.gardens.find(g => g.type === 'greenhouse' && FARM.beds.some(b => b.gardenId === g.id));
  if (!house) {
    return [false, 'the farm has no greenhouse with beds'];
  }
  const G = house.id;
  const WED = '2027-06-02';
  const wk = G + '|2027-W22';
  const at = h => `${WED}T${h}:00:00.000Z`;
  const withBook = b => ({ ...FARM, lrfNext: { ...(FARM.lrfNext || {}), waterFeed: b } });
  let base = AL.advise({}, G, WED, { minutes: 40, light: 'mixed', at: at('06') });
  base = AL.ran(base, G, WED, { minutes: 40, at: at('07') });
  base = AL.link(base, G, WED, 'disease', { status: 'look', note: 'humid', at: at('18') });
  base = AL.link(base, G, WED, 'salt', { status: 'fine', note: 'steady', at: at('18') });
  // Whole day removed vs advised corrected: advised stays, unchanged ran and links stay removed
  const noDay = clone(base);
  delete noDay.weeks[wk].days[WED];
  const editAdv = AL.advise(base, G, WED, { minutes: 55, light: 'bright', at: at('06') });
  const dayA = M.merge(withBook(base), withBook(noDay), withBook(editAdv));
  const dayB = M.merge(withBook(base), withBook(editAdv), withBook(noDay));
  const dA = dayA.ok && dayA.plan.lrfNext.waterFeed.weeks[wk].days[WED];
  const dB = dayB.ok && dayB.plan.lrfNext.waterFeed.weeks[wk].days[WED];
  // Whole week removed vs one link corrected: only that link stays, unchanged salt and advised stay removed
  const noWeek = clone(base);
  delete noWeek.weeks[wk];
  const editLink = AL.link(base, G, WED, 'disease', { status: 'fine', note: 'clear', at: at('19') });
  const wkA = M.merge(withBook(base), withBook(noWeek), withBook(editLink));
  const wkB = M.merge(withBook(base), withBook(editLink), withBook(noWeek));
  const wA = wkA.ok && wkA.plan.lrfNext.waterFeed.weeks[wk];
  const wB = wkB.ok && wkB.plan.lrfNext.waterFeed.weeks[wk];
  // Unchanged part removed on one phone while the other edits another part: removed part stays gone
  const noRan = clone(base);
  delete noRan.weeks[wk].days[WED].ran;
  const rmA = M.merge(withBook(base), withBook(noRan), withBook(editAdv));
  const rmB = M.merge(withBook(base), withBook(editAdv), withBook(noRan));
  const rA = rmA.ok && rmA.plan.lrfNext.waterFeed.weeks[wk].days[WED];
  const rB = rmB.ok && rmB.plan.lrfNext.waterFeed.weeks[wk].days[WED];
  // Both phones edit advised to different values: cloud stands whole, never mixed, same-box reported
  const clash = M.merge(withBook(base), withBook(AL.advise(base, G, WED, { minutes: 60, light: 'mixed', at: at('06') })), withBook(AL.advise(base, G, WED, { minutes: 40, light: 'bright', at: at('06') })));
  const cDay = clash.ok && clash.plan.lrfNext.waterFeed.weeks[wk].days[WED];
  return [ok(dayA) && ok(dayB) && same(dA, dB) && dA.advised && dA.advised.minutes === 55 && dA.ran === undefined && dA.links === undefined
    && ok(wkA) && ok(wkB) && same(wA, wB) && wA.gardenId === G && wA.week === '2027-W22'
    && wA.days[WED].links && wA.days[WED].links.disease && wA.days[WED].links.disease.status === 'fine'
    && wA.days[WED].links.salt === undefined && wA.days[WED].advised === undefined
    && ok(rmA) && ok(rmB) && same(rA, rB) && rA.ran === undefined && rA.advised.minutes === 55 && !rmA.report.items.length && !rmB.report.items.length
    && ok(clash) && cDay.advised.minutes === 40 && cDay.advised.light === 'bright' && items(clash, 'same-box').length === 1,
  { dA, dB, wA, wB, rA, rB, cDay, why: [dayA.why, dayB.why, wkA.why, wkB.why] }];
});
tryCase('the five tests refuse a joined plan that drops a corrected advice day part', () => {
  const AL = require(path.join(APP, 'js/advicelog.js'));
  const house = FARM.gardens.find(g => g.type === 'greenhouse' && FARM.beds.some(b => b.gardenId === g.id));
  if (!house) {
    return [false, 'the farm has no greenhouse with beds'];
  }
  const G = house.id;
  const WED = '2027-06-02';
  const wk = G + '|2027-W22';
  const at = h => `${WED}T${h}:00:00.000Z`;
  const withBook = b => ({ ...FARM, lrfNext: { ...(FARM.lrfNext || {}), waterFeed: b } });
  const asFile = b => ({ ...FARM, lrfNextKeep: { v: 1, savedAt: at('12'), device: 'dev', keep: { waterFeed: b } } });
  const base = AL.advise({}, G, WED, { minutes: 40, light: 'mixed', at: at('06') });
  const edited = AL.advise(base, G, WED, { minutes: 55, light: 'bright', at: at('06') });
  const removed = clone(base);
  delete removed.weeks[wk].days[WED].advised;
  const badPlan = M.verify(withBook(base), withBook(edited), withBook(removed), withBook(removed), { items: [] });
  const badFile = M.verify(asFile(base), asFile(edited), asFile(removed), asFile(removed), { items: [] });
  const goodPlan = M.verify(withBook(base), withBook(edited), withBook(removed), withBook(edited), { items: [] });
  return [Boolean(badPlan) && Boolean(badFile) && goodPlan === '', { badPlan, badFile, goodPlan }];
});
tryCase('a recorded sowing\'s traySlot is taken whole: never half from each side in a recording clash or shape fallback (#678)', () => {
  const slotA = { from: 6, to: 12, rows: 16, cols: 8, cells: 128, medium: 'plugs', shared: true, group: 'g-shared' };
  const slotB = { from: 0, to: 6, rows: 16, cols: 8, cells: 128, medium: 'plugs', shared: false, group: 'own:' + A1.id + '|' + DAY };
  // Both devices record the same sowing on the same day under different engine states: cloud's sowing and traySlot stand whole.
  const recA = record(FARM, A1.id, 'sow', DAY, mine());
  const recB = record(FARM, A1.id, 'sow', DAY, theirs());
  const setSlot = (pl, id, slot) => {
    const p = planting(pl, id);
    const hist = (p.workflow && p.workflow.history ? p.workflow.history : []).slice();
    hist[hist.length - 1] = { ...hist[hist.length - 1], traySlot: slot };
    return putPlanting(pl, { ...p, workflow: { ...p.workflow, history: hist } });
  };
  const bothRec = M.merge(FARM, setSlot(recA, A1.id, slotA), setSlot(recB, A1.id, slotB));
  const recSlot = bothRec.ok && planting(bothRec.plan, A1.id).workflow.history.at(-1).traySlot;
  // Shape-merge fallback (unreadable done with keyed history entry): WHOLE prevents mixing from/to with shared/group.
  const s = setP(FARM, X1, {
    done: 'not a record',
    workflow: { history: [{ id: 'h1', action: 'complete', kind: 'sow', date: DAY, traySlot: slotA }] }
  });
  const m = setP(s, X1, {
    workflow: { history: [{ id: 'h1', action: 'complete', kind: 'sow', date: DAY, traySlot: { ...slotA, from: 0 } }] }
  });
  const t = setP(s, X1, {
    workflow: { history: [{ id: 'h1', action: 'complete', kind: 'sow', date: DAY, traySlot: { ...slotA, shared: false, group: 'own:1' } }] }
  });
  const shape = M.merge(s, m, t);
  const shapeSlot = shape.ok && planting(shape.plan, X1).workflow.history[0].traySlot;
  const oneSide = M.merge(s, m, setP(s, X2, { note: 't' }));
  const oneSlot = oneSide.ok && planting(oneSide.plan, X1).workflow.history[0].traySlot;
  return [
    ok(bothRec) && same(recSlot, slotB) && items(bothRec, 'recorded-twice').length === 1
      && ok(shape) && shapeSlot.from === 6 && shapeSlot.to === 12 && shapeSlot.shared === false && shapeSlot.group === 'own:1'
      && items(shape, 'same-box').length === 1
      && ok(oneSide) && oneSlot.from === 0 && !oneSide.report.items.length,
    { recSlot, shapeSlot, oneSlot, bothReport: bothRec.report, shapeReport: shape.report }
  ];
});

tryCase('water zones with maxMinutes and maxRuns merge whole like the zone’s other fields (#800)', () => {
  const WF = require(path.join(APP, 'js/waterfeed.js'));
  const g0 = FARM.gardens[0];
  const b0 = FARM.beds.find(b => b.gardenId === g0.id && b.active !== false);
  const withBook = b => ({ ...FARM, lrfNext: { ...(FARM.lrfNext || {}), waterFeed: b } });
  const base = { zones: { z1: { id: 'z1', gardenId: g0.id, name: 'Zone 1', beds: [b0.id], rate: 2 } } };
  const mineOne = WF.setZoneLimits(base, 'z1', { maxMinutes: 45, maxRuns: 10 });
  const rOne = M.merge(withBook(base), withBook(mineOne), withBook(base));
  const theirsDiff = WF.setZoneLimits(base, 'z1', { maxMinutes: 60 });
  const rBoth = M.merge(withBook(base), withBook(mineOne), withBook(theirsDiff));
  const zOne = rOne.ok && rOne.plan.lrfNext.waterFeed.zones.z1;
  const zBoth = rBoth.ok && rBoth.plan.lrfNext.waterFeed.zones.z1;
  return [rOne.ok && zOne.maxMinutes === 45 && zOne.maxRuns === 10 && rOne.report.items.length === 0
    && rBoth.ok && zBoth.maxMinutes === 60 && zBoth.maxRuns === undefined && rBoth.report.items.length >= 1,
  { one: zOne, both: zBoth, items: rBoth.report && rBoth.report.items }];
});

// ── what stands in the greenhouses (#1046) ──
const thing = (by, fields, at = '2027-01-05T10:00:00.000Z') => ({ by, ...fields, src: 'You', at });
const equipped = (plan, houses) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), houses } });
const EQUIPPED = equipped(FARM, { a: { gear: { heater: thing('h1', { btu: 150000 }), haf: thing('always', { n: 4 }) } } });
const gearOf = r => r.plan.lrfNext.houses.a.gear;
const changeGear = (kind, v) => equipped(FARM, { a: { gear: { ...EQUIPPED.lrfNext.houses.a.gear, [kind]: v } } });
tryCase('houses: two devices change two things of one house, and both changes stand (with no record at the start, and with one)', () => {
  const r = M.merge(EQUIPPED, changeGear('heater', thing('h1', { btu: 100000 })), changeGear('haf', thing('always', { n: 2 })));
  const first = M.merge(FARM, equipped(FARM, { a: { gear: { heater: thing('h1', { btu: 100000 }) } } }), equipped(FARM, { a: { free: { c2: true } } }));
  return [ok(r) && gearOf(r).heater.btu === 100000 && gearOf(r).haf.n === 2 && !r.report.items.length &&
    ok(first) && gearOf(first).heater.btu === 100000 && first.plan.lrfNext.houses.a.free.c2 === true, [r.report, first.report]];
});
tryCase('houses: two devices change one thing: taken whole, the cloud\'s, and said; the same word said on both is one and nothing is said', () => {
  const r = M.merge(EQUIPPED, changeGear('heater', thing('h1', { btu: 100000 })), changeGear('heater', thing('h1', { btu: 150000, fuel: 'propane' })));
  const alike = M.merge(EQUIPPED, changeGear('heater', thing('h1', { btu: 100000 })), changeGear('heater', thing('h1', { btu: 100000 }, '2027-01-06T10:00:00.000Z')));
  return [ok(r) && gearOf(r).heater.btu === 150000 && gearOf(r).heater.fuel === 'propane' && items(r, 'same-box').length === 1 && ok(alike) && !alike.report.items.length, [r.report, alike.report]];
});
tryCase('houses: the backup thermostat set on two devices keeps both settings by their days (both ways), and another field changed with it is still said', () => {
  const at40 = changeGear('backup', thing('own', { atF: 40 }));
  const one = changeGear('backup', thing('own', { atF: 45, was: [{ to: '2026-12-20', atF: 40 }] }, '2026-12-20T15:00:00.000Z'));
  const two = changeGear('backup', thing('own', { atF: 42, was: [{ to: '2026-12-22', atF: 40 }] }, '2026-12-22T15:00:00.000Z'));
  const got = [M.merge(at40, one, two), M.merge(at40, two, one)];
  const want = thing('own', { atF: 42, was: [{ to: '2026-12-20', atF: 40 }, { to: '2026-12-22', atF: 45 }] }, '2026-12-22T15:00:00.000Z');
  const sized = changeGear('backup', thing('own', { atF: 40, btu: 100000 }, '2026-12-23T15:00:00.000Z'));
  const other = M.merge(at40, one, sized);
  return [got.every(r => ok(r) && same(gearOf(r).backup, want) && !r.report.items.length) && ok(other) && gearOf(other).backup.atF === 45 && gearOf(other).backup.btu === 100000 &&
    items(other, 'same-box').length === 1, [got.map(r => [gearOf(r).backup, r.report.items]), gearOf(other).backup]];
});
tryCase('houses: a thing taken out on one device and changed on the other stays, as changed (both ways)', () => {
  const gone = changeGear('haf', { gone: true, src: 'You', at: '2027-01-07T10:00:00.000Z' }), changed = changeGear('haf', thing('always', { n: 2 }));
  const a = M.merge(EQUIPPED, gone, changed), b = M.merge(EQUIPPED, changed, gone);
  return [ok(a) && ok(b) && gearOf(a).haf.n === 2 && gearOf(b).haf.n === 2 && items(a, 'kept')[0].removedBy === 'mine' && items(b, 'kept')[0].removedBy === 'theirs', [a.report, b.report]];
});
tryCase('houses: Nothing said of an output on one device and its thing changed on the other: the thing stands, on that output (both ways)', () => {
  const HC = require(path.join(APP, 'js/housecontrols.js')), house = require(path.join(APP, 'js/housesdata.js'))[0], at = '2027-01-07T10:00:00.000Z';
  const got = [['louvers', 'c1', { n: 3 }], ['heater', 'h1', { btu: 100000 }]].map(([kind, key, fields]) => {
    const nothing = equipped(FARM, { a: HC.freeOutput(house, undefined, key, kind, at) }), changed = equipped(FARM, { a: HC.putThing(house, undefined, kind, fields, at) });
    return [[nothing, changed], [changed, nothing]].map(([m, t]) => {
      const r = M.merge(FARM, m, t), rec = ok(r) && HC.record(house, r.plan.lrfNext.houses.a);
      return [rec && rec.gear[kind].by, rec && rec.drives[key].as, rec && rec.gear[kind][Object.keys(fields)[0]]];
    });
  });
  return [same(got, [[['c1', 'louvers', 3], ['c1', 'louvers', 3]], [['h1', 'heater', 100000], ['h1', 'heater', 100000]]]), got];
});
tryCase('houses: a plan sent by an older planner, which leaves the record out, takes nothing away, in the plan and in a file\'s own note', () => {
  const noted = plan => ({ ...FARM, lrfNextKeep: { v: 1, keep: plan.lrfNext?.houses ? { houses: plan.lrfNext.houses } : {} } });
  const older = setP(FARM, X2, { note: 'from the older one' });
  const a = M.merge(EQUIPPED, EQUIPPED, older), b = M.merge(noted(EQUIPPED), noted(EQUIPPED), { ...noted(FARM), plantings: older.plantings });
  return [ok(a) && ok(b) && gearOf(a).heater.btu === 150000 && planting(a.plan, X2).note === 'from the older one' && b.plan.lrfNextKeep.keep.houses.a.gear.haf.n === 4, [a.report, b.report]];
});
tryCase('weeks with none hidden on purpose: a plan sent by an older planner, which leaves them out, takes nothing away; one shown again goes', () => {
  const hide = gaps => ({ ...FARM, lrfNext: { ...FARM.lrfNext, gapsHidden: gaps } }), start = hide({ 'beet|lb|2027-08-02': '2027-08-29' }), older = setP(FARM, X2, { note: 'from the older one' });
  const a = M.merge(start, start, older), b = M.merge(start, older, start), c = M.merge(start, hide({}), setP(start, X2, { note: 't' }));
  return [ok(a) && ok(b) && ok(c) && [a, b].every(r => r.plan.lrfNext?.gapsHidden?.['beet|lb|2027-08-02'] === '2027-08-29' && planting(r.plan, X2).note === 'from the older one') && !Object.keys(c.plan.lrfNext.gapsHidden || {}).length, [a, b, c].map(r => r.plan?.lrfNext?.gapsHidden ?? null)];
});
tryCase('who bought, and the crops not compared with last year: an older planner takes none away, one set on each device both stay, and one taken in again goes', () => {
  const held = own => ({ ...FARM, lrfNext: { ...FARM.lrfNext, ...own } }), start = held({ saleBuyers: { 7: 'Customer A' }, saleApart: { '2026|kale': '2027-01-02' } }), older = setP(FARM, X2, { note: 'from the older one' }), of = r => [r.plan?.lrfNext?.saleBuyers, r.plan?.lrfNext?.saleApart];
  const a = M.merge(start, start, older), b = M.merge(start, older, start), c = M.merge(start, held({ saleBuyers: { 7: 'Customer A', 8: 'Customer B' }, saleApart: {} }), held({ saleBuyers: { 7: 'Customer A' }, saleApart: { '2026|kale': '2027-01-02', '2026|okra': '2027-01-03' } }));
  return [[a, b, c].every(ok) && [a, b].every(r => same(of(r), of({ plan: start }))) && same(of(c), [{ 7: 'Customer A', 8: 'Customer B' }, { '2026|okra': '2027-01-03' }]), [a, b, c].map(of)];
});
tryCase('houses: a change undone on one device (the record emptied) goes on the other', () => {
  const r = M.merge(EQUIPPED, equipped(FARM, {}), setP(EQUIPPED, X2, { note: 't' }));
  return [ok(r) && !Object.keys(r.plan.lrfNext.houses || {}).length && !r.report.items.length, r.report];
});

// ───────────────────────────── 3. lists the merge does not know ─────────────────────────────
{
  const d = mine(), worked = record(record(FARM, A1.id, 'sow', DAY, d), T1.id, 'sow', T1.planned, d), file = IO.join(worked, split.attic);
  const odd = M.unkeyed(file).filter(x => !(x.pattern in M.NO_IDS) || x.why === 'repeated');
  check('on the farm, with work recorded, every list of records has ids, none twice, but those the merge has a rule for', odd.length === 0 && M.unkeyed(file).length === Object.keys(M.NO_IDS).length, M.unkeyed(file));
  const found = M.unkeyed({ ...file, extras: [{ name: 'no id' }], more: [{ id: 'a' }, { id: 'a' }] }).map(x => x.pattern + ':' + x.why).sort().join();
  check('and a list added without ids, or with one twice, would be found', found.includes('extras:no-id') && found.includes('more:repeated'), found);
}

// ───────────────────────────── going back to a version (backTo) ─────────────────────────────
{
  const O = { order: SL.DONE_ORDER }, WEEK = '2027-06-07', bed = FARM.beds.find(b => b.gardenId), own = plan => plan.lrfNext || {}, book = plan => own(plan).waterFeed || {};
  // one record of every kind that stays, by its place: { a list } or { a map }, with `at` where the kind has one
  const seen = (id, at) => ({ id, at, value: 3 });
  const KINDS = { harvestEntries: id => [{ id, plantingId: X1, date: '2027-06-08', thing: 'head', unit: 'lb', marketable: id === 'old' ? 4 : 6, culls: 0, use: 'commercial' }], sales: id => [{ id, invoiceId: id, syncToken: '1', quantity: 2 }], saleItems: id => [{ id, sku: id }],
    saleBuyers: id => ({ [id]: 'Customer ' + id }), saleApart: id => ({ ['2026|' + id]: '2027-01-02' }),
    buyerDemand: id => [{ id, buyer: id, week: WEEK, amount: 5 }], kitchenAnswers: id => ({ [id]: { answer: 'yes', weeks: { [WEEK]: 4 }, told: '2027-06-08' } }), 'houses.*.log': id => ({ [id]: seen(id, '2027-06-08T10:00:00Z') }),
    labReports: id => [{ id, date: id === 'old' ? '2027-06-01' : '2027-06-08', sample: id }], labTests: id => [{ id, date: '2027-06-08', sample: id }], fertilityChecks: id => [{ id, date: '2027-06-08', bedId: id }],
    pickedTwice: id => ({ ['like-' + id]: { kept: id, pick: { id: 'like-' + id, plantingId: X1, date: '2027-06-08', thing: 'head', unit: 'lb', marketable: 6, culls: 0 }, answer: 'one', at: '2027-06-08T10:00:00Z' } }),
    walks: id => ({ ['house|' + WEEK]: { garden: 'house', day: WEEK, soil: { [id]: seen(id, '2027-06-07T09:00:00Z') } } }), weeks: id => ({ ['house|' + WEEK]: { garden: 'house', week: WEEK, days: { [id === 'old' ? '2027-06-07' : '2027-06-08']: { ran: { minutes: 20 } } } } }),
    pests: id => ({ log: { [id]: { id, kind: 'spray', at: '2027-06-08T10:00:00Z', productId: 'p' } } }), voids: id => ({ ['gone-' + id]: true }), accepted: id => ({ ['job-' + id]: 'r-' + id }), review: id => ({ ['gone-' + id]: 'same' }), cancelled: id => ({ ['job-' + id]: true }),
    forecasts: id => ({ [id === 'old' ? '2027-05-31' : WEEK]: { at: '2027-06-08T10:00:00Z', rows: [] } }), asks: id => ({ [id === 'old' ? '2027-05-31' : WEEK]: { at: '2027-06-08T10:00:00Z', rows: [] } }) };
  const kinds = [...M.STAYS].filter(place => place !== 'lrfNext.crew').map(place => ({ place, inBook: place.startsWith('lrfNext.waterFeed.'), key: place.replace(/^lrfNext\.(waterFeed\.)?/, '') }));
  const recordOf = (kind, id) => (KINDS[kind.key] || (x => ({ [x]: seen(x, '2027-06-08T10:00:00Z') })))(id);
  const at = (plan, kind) => (kind.inBook ? book(plan)[kind.key] : kind.key === 'houses.*.log' ? own(plan).houses?.a?.log : own(plan)[kind.key]);
  const put = (plan, kind, value) => ({ ...plan, lrfNext: kind.inBook ? { ...own(plan), waterFeed: { ...book(plan), [kind.key]: value } } : kind.key === 'houses.*.log' ? { ...own(plan), houses: { ...own(plan).houses, a: { ...own(plan).houses?.a, log: value } } } : { ...own(plan), [kind.key]: value } });
  const inBoth = (a, b) => (Array.isArray(a) ? [...a, ...b] : Object.fromEntries([...new Set([...Object.keys(a), ...Object.keys(b)])].map(key => [key, isObj(a[key]) && isObj(b[key]) ? inBoth(a[key], b[key]) : key in a ? a[key] : b[key]])));
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), holds = (a, b) => (Array.isArray(b) ? b.every(x => a?.some(y => same(x, y))) : isObj(b) ? Object.entries(b).every(([key, value]) => holds(a?.[key], value)) : same(a, b));
  const all = (plan, id) => kinds.reduce((p, kind) => put(p, kind, recordOf(kind, id)), plan), laid = { ...FARM, lrfNext: { waterFeed: { zones: { z: { id: 'z', name: 'North' } }, products: { p: { id: 'p', name: 'Fish' } } }, houses: { a: { gear: { heater: { btu: 1 } } } }, groups: { [FARM.crops[0].id]: { lb: 'root' } } } };
  // the version, and the plan now: a planting moved, one taken out and one added, a zone renamed, a heater swapped, the work of a sowing
  const added = { ...planting(FARM, X1), id: 'since' }, changed = plan => {
    const next = record(setP(plan, X2, { date: E.d2s(E.addDays(E.s2d(planting(plan, X2).date), 9)) }), A1.id, 'sow', DAY, mine()), o = own(next);
    return { ...next, plantings: [...next.plantings.filter(p => p.id !== plain[2]), added], lrfNext: { ...o, waiting: [{ id: 'w', cropId: added.cropId }], waterFeed: { ...o.waterFeed, zones: { z: { id: 'z', name: 'South' }, y: { id: 'y', name: 'West' } }, tanks: { t: { id: 't', name: 'Drum' } } }, houses: { a: { ...o.houses.a, gear: { heater: { btu: 2 } } } } } };
  };
  const planOf = plan => { const { waterFeed: b = {}, houses = {}, groups, waiting = [] } = own(plan); return { ...plan, lrfNext: { groups, waiting, zones: b.zones || {}, tanks: b.tanks || {}, products: b.products || {}, gear: houses.a?.gear || {} } }; };
  const undoOf = (r, now) => M.merge(r.plan, r.before, now, O);
  tryCase('going back: the plan is as it was at the version, and of every kind of record that stays, each one the plan now holds is still there', () => {
    const now = changed(all(laid, 'new')), r = M.backTo(laid, now, O), lost = kinds.filter(kind => !holds(at(r.plan, kind), recordOf(kind, 'new'))).map(kind => kind.place);
    return [ok(r) && kinds.length > 20 && same(planOf(r.plan), planOf(laid)) && !lost.length, [r.ok, r.why, lost]];
  });
  tryCase('and so is each one the version holds that was taken back since, beside the ones since', () => {
    const now = changed(all(laid, 'new')), r = M.backTo(all(laid, 'old'), now, O), lost = kinds.filter(kind => !holds(at(r.plan, kind), inBoth(recordOf(kind, 'old'), recordOf(kind, 'new')))).map(kind => kind.place);
    return [ok(r) && !lost.length && r.returned === 1, [r.ok, r.why, lost, r.returned]];
  });
  tryCase('a record both hold stands as it is now: a harvest put right since, a sale read again, a mark taken off a reading, a time taken off a record', () => {
    const then = all(laid, 'one'), pick = { ...recordOf(kinds.find(k => k.key === 'harvestEntries'), 'one')[0], marketable: 9, updatedAt: '2027-06-09T10:00:00Z' }, sale = { id: 'one', invoiceId: 'one', syncToken: '2', quantity: 1 };
    const struck = { ...then, lrfNext: { ...own(then), waterFeed: { ...book(then), reports: { one: { ...seen('one', '2027-06-08T10:00:00Z'), job: 'j' } }, voids: { one: true }, probePlacements: { one: { id: 'one', bedId: 'b', at: '2027-06-01T10:00:00Z', endAt: '2027-06-05T10:00:00Z' } } } } };
    const { endAt, ...open } = book(struck).probePlacements.one, now = { ...changed(struck), lrfNext: { ...own(changed(struck)), harvestEntries: [pick], sales: [sale], waterFeed: { ...book(changed(struck)), voids: {}, probePlacements: { one: open } } } };
    const r = M.backTo(struck, now, O), aside = M.backTo(now, struck, O);
    return [ok(r) && same(own(r.plan).harvestEntries, [pick]) && same(own(r.plan).sales, [sale]) && !book(r.plan).voids.one && same(book(r.plan).probePlacements.one, open) && ok(aside) && same(own(aside.plan).harvestEntries, [pick]) && same(own(aside.plan).sales, [sale]),
      [r.why, own(r.plan || {}).harvestEntries, own(r.plan || {}).sales, book(r.plan || {}).voids, book(r.plan || {}).probePlacements, aside.why]];
  });
  tryCase('what the grower cleared in a record both hold stays cleared, wherever the record is, with what else the same edit changed', () => {
    const BOOK = 'lrfNext.waterFeed.', WALK = BOOK + 'walks.w.', WEEKLY = BOOK + 'weeks.w.', was = { id: 'r', kind: 'spray', at: '2027-06-08T10:00:00Z', used: { n: 3, unit: 'oz' }, mixed: { n: 2, unit: 'gal' }, rows: [{ row: 1 }], note: 'as mixed' };
    const { used, rows, ...rest } = was, is = { ...rest, at: '2027-06-08T13:00:00Z', note: 'none used' };
    // every place that holds one record, as the plan's path to it; and records of several parts, one part of which was taken off
    const places = ['harvestEntries', 'sales', 'saleItems', 'buyerDemand'].map(key => ['lrfNext', key, 0]).concat(['labReports', 'labTests', 'fertilityChecks'].map(key => ['lrfNext', 'waterFeed', key, 0]), [['lrfNext', 'houses', 'a', 'log', 'r']],
      ['reports', 'receipts', 'requests', 'soil', 'soilDays', 'probePlacements', 'labs', 'labSamples', 'waters', 'tasks'].map(key => ['lrfNext', 'waterFeed', key, 'r']),
      ['log', 'products'].map(key => ['lrfNext', 'waterFeed', 'pests', key, 'r']), ['read', 'call', 'intent', 'approval'].map(key => (WEEKLY + key).split('.')), [(WEEKLY + 'houses.a').split('.')], ['advised', 'ran', 'after', 'links.r'].map(key => (WEEKLY + 'days.d.' + key).split('.')),
      ['proposal', 'answer'].map(key => (WEEKLY + 'changes.r.' + key).split('.')), ['auto', 'body', 'tick'].map(key => (BOOK + 'tasks.r.' + key).split('.')),
      ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'answers', 'suggestions', 'samples', 'set', 'lowered', 'pages', 'picks', 'jobs', 'steps'].map(key => (WALK + key + '.r').split('.')));
    const lay = (node, [key, ...way], value) => { const next = way.length || value !== undefined ? (way.length ? lay(node?.[key], way, value) : value) : undefined; if (typeof key === 'number') return [next]; const { [key]: gone, ...left } = node || {}; return next === undefined ? left : { ...left, [key]: next }; };
    const get = (node, way) => way.reduce((n, key) => n?.[key], node), back = (way, a, b) => { const now = lay(changed(laid), way, b), r = M.backTo(lay(laid, way, a), now, O); return ok(r) && same(get(r.plan, way), b); };
    const wrong = places.filter(way => !back(way, was, is)).map(way => way.join('.')), marks = { full: { at: '2027-06-01T10:00:00Z', reading: 40 } };
    const parts = [[WEEKLY + 'approval', was], [WEEKLY + 'read', was], [WEEKLY + 'changes.r.answer', was], [WEEKLY + 'days.d.ran', was], [WEEKLY + 'days.d.links.r', was], [BOOK + 'tasks.r.tick', was], [BOOK + 'probePlacements.r.endAt', '2027-06-05T10:00:00Z'], [BOOK + 'probePlacements.r.marks', marks]];
    const kept = parts.filter(([place, part]) => { const way = place.split('.'), up = way.slice(0, -1), base = lay(lay(laid, [...up, 'name'], 'kept'), [...(place.startsWith(WEEKLY) ? WEEKLY.split('.').slice(0, -1) : up), 'read2'], was); const now = lay(changed(base), [...up, 'name'], 'kept'), r = M.backTo(lay(base, way, part), now, O); return !(ok(r) && get(r.plan, way) === undefined); }).map(([place]) => place);
    return [places.length > 40 && !wrong.length && !kept.length, { wrong, kept }];
  });
  tryCase('Undo gives the plan from before, whatever the version held that it doesn\'t, and Redo the plan gone back to', () => {
    const out = [[laid, changed(all(laid, 'new'))], [all(laid, 'old'), changed(all(laid, 'new'))], [all(changed(laid), 'old'), FARM], [FARM, all(changed(laid), 'new')]].map(([then, now]) => {
      const r = M.backTo(then, now, O), undone = undoOf(r, r.plan), redone = ok(undone) && M.merge(r.before, r.plan, undone.plan, O), empty = o => Object.fromEntries(Object.entries(o || {}).filter(([, v]) => !isObj(v) || Object.keys(v).length));
      return ok(r) && ok(undone) && ok(redone) && same({ ...undone.plan, lrfNext: empty(own(undone.plan)) }, { ...now, lrfNext: empty(own(now)) }) && same(redone.plan, r.plan);
    });
    return [out.every(Boolean), out];
  });
  tryCase('a plan that differs only by what was recorded since is already as it was at the version', () => {
    const r = M.backTo(laid, all(laid, 'new'), O), other = M.backTo(laid, changed(laid), O), now = all(laid, 'new');
    return [ok(r) && same(r.plan, now) && !same(other.plan, changed(laid)), [r.why, same(r.plan, now)]];
  });
  // a harvest and a reading on a planting and a zone the version hasn't got, and a phone that has recorded more on them meanwhile
  tryCase('what was recorded on a planting the version hasn\'t got stays, says what it was grown for, and joins with what another device recorded meanwhile', () => {
    const entry = (id, plantingId, more) => ({ id, plantingId, cropId: added.cropId, name: 'Picked', date: '2027-06-08', unit: 'lb', marketable: 6, culls: 0, ...more }), base = changed(laid);
    const kept = { ...base, plantings: base.plantings.map(p => (p.id === 'since' ? { ...p, use: 'personal' } : p)), lrfNext: { ...own(base), harvestEntries: [entry('h1', 'since')], waterFeed: { ...book(base), reports: { r1: { id: 'r1', kind: 'run', job: 'j1', zoneId: 'y', at: '2027-06-08T10:00:00Z' } }, receipts: { d: { id: 'd', productId: 'q', lb: 50 } }, products: { ...book(base).products, q: { id: 'q', name: 'Kelp' }, u: { id: 'u', name: 'Unused' } } } } };
    const r = M.backTo(laid, kept, O), phone = { ...kept, lrfNext: { ...own(kept), waiting: [...own(kept).waiting, { id: 'w2', cropId: added.cropId }], harvestEntries: [...own(kept).harvestEntries, entry('h2', X1)], waterFeed: { ...book(kept), reports: { ...book(kept).reports, r2: { id: 'r2', kind: 'run', job: 'j2', zoneId: 'y', at: '2027-06-08T12:00:00Z' } } } } };
    const both = M.merge(kept, phone, r.plan, O), back = ok(both) && undoOf(r, both.plan), ids = plan => (own(plan).harvestEntries || []).map(x => x.id).sort().join();
    return [ok(r) && !planting(r.plan, 'since') && own(r.plan).harvestEntries[0].use === 'personal' && !!book(r.plan).reports.r1 && !!book(r.plan).products.q && !book(r.plan).products.u
      && ok(both) && ids(both.plan) === 'h1,h2' && !planting(both.plan, 'since') && Object.keys(book(both.plan).reports).length === 2 && own(both.plan).waiting.map(w => w.id).join() === 'w2'
      && ok(back) && ids(back.plan) === 'h1,h2' && !!planting(back.plan, 'since') && Object.keys(book(back.plan).reports).length === 2, [r.why, own(r.plan || {}), both.why, back && back.why, ok(both) && own(both.plan).waiting]];
  });
  tryCase('what a helper sent stays read, and what a helper took back since doesn\'t come back', () => {
    const helped = id => ({ id, plantingId: X1, date: '2027-06-08', unit: 'lb', marketable: 5, culls: 0, who: 'Maya', rec: 'c-' + id, seq: id === 'h1' ? 3 : 7 }), withCrew = (plan, upTo, list, open) => ({ ...plan, lrfNext: { ...own(plan), harvestEntries: list, crew: { upTo, open } } });
    const then = withCrew(laid, 4, [helped('h1')], { a: { kind: 'stuck', what: 'done', seq: 4 } }), now = withCrew(changed(laid), 9, [helped('h2')], { b: { kind: 'stuck', what: 'done', seq: 8 } }), r = M.backTo(then, now, O), none = M.backTo(laid, now, O), before = undoOf(r, r.plan);
    return [ok(r) && same(own(r.plan).crew, own(now).crew) && same(own(none.plan).crew, own(now).crew) && own(r.plan).harvestEntries.map(x => x.id).join() === 'h2' && ok(before) && same(before.plan, now), [r.why, own(r.plan || {}).crew, own(r.plan || {}).harvestEntries]];
  });
}

// ───────────────────────────── a helper's job, and a device that went back ─────────────────────────────
{
  const CT = require(path.join(APP, 'js/crewtake.js')), O = { order: SL.DONE_ORDER }, crewOf = plan => plan.lrfNext.crew;
  const farm = { ...FARM, lrfNext: { ...(FARM.lrfNext || {}), crew: { upTo: 4, open: {} } } }, LATE = E.d2s(E.addDays(E.s2d(DAY), 6));
  const sent = (seq, kind, more) => ({ seq, id: `maya-${seq}`, kind, day: LATE, at: `${LATE}T13:0${seq}:00.000Z`, name: 'Maya', data: {}, ...more });
  const sowed = (seq, ...ids) => sent(seq, 'done', { job: 'sow', data: { name: 'Sow', items: ids.map(id => ({ id, kind: 'sow' })) } });
  const take = (plan, records) => CT.take(plan, records, { engine: eng(plan), make: eng, today: '2027-12-31', year: 2027, stock: plan.seedInventory, say: { crop: p => p.cropId, bed: () => '', day: d => E.d2s(d) }, seq: Math.max(...records.map(r => r.seq)) }).plan;
  const saved = ({ lrfNext, ...plan }) => ({ ...plan, lrfNextKeep: { v: 1, keep: lrfNext } }), opened = ({ lrfNextKeep, ...plan }) => ({ ...plan, lrfNext: lrfNextKeep.keep });
  const back = (then, now) => { const r = M.backTo(then, now, O); if (!r.ok) throw new Error(r.why); return r.plan; };
  /** The two joined, whichever of them is this device's, as a plan is open and as it is saved. */
  const ways = (start, a, b) => [[a, b], [b, a]].flatMap(pair => [M.merge(start, ...pair, O), (r => (r.ok ? { ...r, plan: opened(r.plan) } : r))(M.merge(saved(start), ...pair.map(saved), O))]);
  const by = (plan, id) => ((planting(plan, id).workflow || {}).history || []).filter(x => x.rec).length, seed = plan => lot(plan, LOT).quantity;
  /** Every way gives the plan that is wanted, letter for letter but for the order of what is in it. */
  const all = (joins, want) => [joins.every(r => ok(r) && same(M.bare(r.plan), M.bare(want))), joins.map(r => [r.why, r.ok && M.tally(want, r.plan), r.report.items])];
  const noted = (plan, id = X1) => setP(plan, id, { note: 'from the phone' });
  const both = take(farm, [sowed(5, A1.id)]);

  const went = plan => crewOf(plan).wentBack || {};
  /** The plan before a record was taken in, with what the crew sent as it is on the one that went back. */
  const without = (before, gone) => ({ ...before, lrfNext: gone.lrfNext });

  tryCase('a helper\'s sowing both devices took in, gone back on by one: it stays gone on both, its seed is on the lot and its day is as it was', () => {
    const gone = back(farm, both), joins = ways(farm, noted(both), gone), [good, seen] = all(joins, noted(without(farm, gone)));
    return [by(both, A1.id) === 1 && seed(both) < seed(farm) && planting(both, A1.id).date !== planting(farm, A1.id).date && Object.keys(went(gone)).length === 1 && good && joins.every(r => !r.report.items.length), seen];
  });
  tryCase('and where the one that went back had not sent, and the other had: with its own taking in still on its way, or refused, the job stays gone on both from then on', () => {
    const seen = [both, take(both, [sowed(6, A2.id)])].map(cloud => {   // what the phone sent, once with a record the laptop had not come to
      const gone = back(farm, both), other = cloud === both ? 0 : 1, held = r => ok(r) && !by(r.plan, A1.id) && by(r.plan, A2.id) === other && seed(r.plan) === HELD - draws(r.plan, LOT) && !!went(r.plan)[`maya-5 ${A1.id}`];
      const laptop = ways(farm, noted(gone, X2), cloud), phone = laptop.filter(ok).flatMap(r => ways(cloud, noted(cloud), r.plan)), last = phone.filter(ok).flatMap((r, n) => ways(laptop[Math.floor(n / 4)].plan, laptop[Math.floor(n / 4)].plan, r.plan));
      return [laptop.length === 4 && phone.length === 16 && last.length === 64 && [...laptop, ...phone, ...last].every(held) && last.every(r => planting(r.plan, X1).note && planting(r.plan, X2).note), [...laptop, ...phone].map(r => [r.why, r.ok && [by(r.plan, A1.id), by(r.plan, A2.id), seed(r.plan)]])];
    });
    return [seen.every(([good]) => good), seen];
  });
  tryCase('and so does one that drew two lots, and seed no lot covered', () => {
    const few = countLot(farm, LOT, 5, mine()), farms = [few, addLot(few, A1.key, A1.need - 2, mine())].map((before, n) => {
      const now = take(before, [sowed(5, A1.id)]), gone = back(before, now), [good, seen] = all(ways(before, noted(now), gone), noted(without(before, gone)));
      return [good, new Set(planting(now, A1.id).workflow.seedUse.filter(u => u.lotId).map(u => u.lotId)).size === n + 1 && (n === 1 || loose(now, A1.id) > 0), seen];
    });
    return [farms.every(([good, two]) => good && two), farms];
  });
  tryCase('and so do several of one look, a job of two plantings among them, and one the helper took back again', () => {
    const now = take(farm, [sowed(5, A1.id, A2.id), sowed(6, A3.id), sent(7, 'undo', { of: 'maya-6' })]), gone = back(farm, now), joins = ways(farm, noted(now), gone), [good, seen] = all(joins, noted(without(farm, gone)));
    return [by(now, A3.id) === 2 && by(now, A2.id) === 1 && good && joins.every(r => !r.report.items.length), seen];
  });
  tryCase('where the two have come to different numbers, a job gone back on goes, and one the other device had not come to stays', () => {
    const phone = take(both, [sowed(6, A2.id)]), ahead = take(back(farm, both), [sowed(6, A2.id)]), joins = ways(farm, noted(phone), back(farm, both)), other = ways(farm, noted(both), ahead), one = ways(farm, take(both, [sowed(6, A1.id, A2.id)]), back(farm, both));
    return [joins.every(r => ok(r) && !by(r.plan, A1.id) && by(r.plan, A2.id) === 1 && seed(r.plan) === HELD - draws(r.plan, LOT) && draws(r.plan, LOT) < draws(phone, LOT) && crewOf(r.plan).upTo === 6) && [...other, ...one].every(r => ok(r) && !by(r.plan, A1.id) && by(r.plan, A2.id) === 1 && crewOf(r.plan).upTo === 6),
      [...joins, ...other, ...one].map(r => [r.why, r.ok && [by(r.plan, A1.id), by(r.plan, A2.id), seed(r.plan), crewOf(r.plan)]])];
  });
  tryCase('a job the other device has not read, or keeps waiting for the grower, stays; and one on both is on the plan once, its seed drawn once', () => {
    const waits = { ...farm, lrfNext: { ...farm.lrfNext, crew: { upTo: 5, open: { 'maya-5': { kind: 'stuck', what: 'done', name: 'Sow', items: [{ id: A1.id, kind: 'sow' }], why: 'It was marked failed.', who: 'Maya', at: `${LATE}T13:05:00.000Z`, day: LATE, seq: 5 } } } } };
    const joins = [farm, waits, both].flatMap(other => ways(farm, noted(both), setP(other, X2, { note: 'from the laptop' })));
    return [joins.every(r => ok(r) && by(r.plan, A1.id) === 1 && seed(r.plan) === seed(both) && !r.report.items.length), joins.map(r => [r.why, r.ok && [by(r.plan, A1.id), seed(r.plan)], r.report.items])];
  });
  tryCase('a job passed over on the other device for the grower\'s own, whose Undo then took that off, stays with its seed drawn: nobody went back on it', () => {
    const own = record(farm, A1.id, 'sow', DAY, mine()), passed = take(own, [sowed(5, A1.id)]), undone = { ...farm, lrfNext: passed.lrfNext }, joins = ways(farm, noted(both), undone);
    return [!by(passed, A1.id) && crewOf(passed).upTo === 5 && !Object.keys(crewOf(passed).open).length && joins.every(r => ok(r) && by(r.plan, A1.id) === 1 && planting(r.plan, A1.id).done.sow === LATE && seed(r.plan) === seed(both)), joins.map(r => [r.why, r.ok && [by(r.plan, A1.id), seed(r.plan)]])];
  });
  tryCase('nor on one that waited there, on a planting marked failed or taken out, and that the grower saw to', () => {
    const failed = setP(farm, A1.id, { failed: { on: E.d2s(E.addDays(E.s2d(LATE), 3)), at: '2027-12-01T10:00:00.000Z' } }), out = { ...farm, plantings: farm.plantings.filter(p => p.id !== A1.id) };
    const seen = [failed, out].map(before => { const now = take(before, [sowed(5, A1.id)]), seenTo = { ...now, lrfNext: { ...now.lrfNext, crew: CT.answered(now, 'maya-5') } }; return [!!crewOf(now).open['maya-5'], ways(farm, noted(both), seenTo)]; });
    return [seen.every(([waited, joins]) => waited && joins.every(r => ok(r) && by(r.plan, A1.id) === 1 && planting(r.plan, A1.id).done.sow === LATE && seed(r.plan) === seed(both))), seen.map(([waited, joins]) => [waited, joins.map(r => [r.why, r.ok && [seed(r.plan), !!planting(r.plan, A1.id)], r.report.items])])];
  });
  tryCase('of a job of two plantings, the one that waited there is not gone back on with the other', () => {
    const before = setP(farm, A2.id, { failed: { on: E.d2s(E.addDays(E.s2d(LATE), 3)), at: '2027-12-01T10:00:00.000Z' } }), now = take(before, [sowed(5, A1.id, A2.id)]), gone = back(before, now), seenTo = { ...gone, lrfNext: { ...gone.lrfNext, crew: CT.answered(gone, 'maya-5') } };
    const joins = [gone, seenTo].flatMap(other => ways(farm, take(farm, [sowed(5, A1.id, A2.id)]), other));
    return [by(now, A1.id) === 1 && !by(now, A2.id) && joins.every(r => ok(r) && !by(r.plan, A1.id) && by(r.plan, A2.id) === 1 && seed(r.plan) === HELD - draws(r.plan, LOT)), joins.map(r => [r.why, r.ok && [by(r.plan, A1.id), by(r.plan, A2.id), seed(r.plan)]])];
  });
  tryCase('the grower\'s Undo of the going back puts the job on both again, before the other device has heard of it and after, and Redo takes it off', () => {
    const r = M.backTo(farm, both, O), step = (start, side, now) => { const x = M.merge(start, side, now, O); if (!x.ok) throw new Error(x.why); return x.plan; }, on = x => ok(x) && by(x.plan, A1.id) === 1 && seed(x.plan) === seed(both) && !went(x.plan)[`maya-5 ${A1.id}`], off = x => ok(x) && !by(x.plan, A1.id) && seed(x.plan) === seed(farm);
    const undone = step(r.plan, r.before, r.plan), first = ways(farm, noted(both), undone);                   // the phone hears of neither
    const heard = step(farm, noted(both), r.plan), again = step(r.plan, r.before, heard), then = ways(r.plan, again, setP(heard, X2, { note: 'on the phone' }));   // it had, and so had the laptop of what it changed
    const redone = step(r.before, r.plan, again), last = ways(again, redone, setP(again, X2, { note: 'on the phone' }));
    const late = [undone, take(undone, [sowed(6, A2.id)])].flatMap(plan => ways(r.plan, plan, take(noted(r.plan), [sowed(6, A2.id)])));   // sent while the phone took in one more
    return [first.every(on) && !by(heard, A1.id) && then.every(on) && last.every(off) && late.every(x => ok(x) && by(x.plan, A1.id) === 1 && by(x.plan, A2.id) === 1 && seed(x.plan) === HELD - draws(x.plan, LOT)), [first, then, last, late].map(list => list.map(x => [x.why, x.ok && [by(x.plan, A1.id), by(x.plan, A2.id), went(x.plan)]]))];
  });
  tryCase('a going back undone on one device while the other goes back on another job: the first is on both and no longer written down, the second is off and is', () => {
    const start = back(farm, both), undone = back(both, start), other = back(start, take(start, [sowed(6, A2.id)]));
    const joins = ways(start, take(undone, [sowed(6, A2.id)]), other);
    return [Object.keys(went(start)).length === 1 && Object.keys(went(other)).length === 2 && !Object.keys(went(undone)).length && joins.every(r => ok(r) && by(r.plan, A1.id) === 1 && !by(r.plan, A2.id) && seed(r.plan) === seed(both) && Object.keys(went(r.plan)).join() === `maya-6 ${A2.id}`), joins.map(r => [r.why, r.ok && [by(r.plan, A1.id), by(r.plan, A2.id), seed(r.plan), went(r.plan)]])];
  });
  tryCase('going on to the version from before the going back puts the job on again and strikes it off what was gone back on, on both devices', () => {
    const gone = back(farm, both), on = back(both, gone), joins = ways(gone, on, noted(gone)), other = ways(farm, noted(both), on);
    return [Object.keys(went(gone)).length === 1 && !Object.keys(went(on)).length && [...joins, ...other].every(r => ok(r) && by(r.plan, A1.id) === 1 && seed(r.plan) === seed(both) && !Object.keys(went(r.plan)).length), [went(gone), went(on), [...joins, ...other].map(r => [r.why, r.ok && [by(r.plan, A1.id), went(r.plan)]])]];
  });
  tryCase('two devices that went back to two versions: what either took off is off, and both are written down', () => {
    const now = take(both, [sowed(6, A2.id)]), laptop = back(farm, both), phone = back(both, now), joins = ways(farm, noted(phone), take(laptop, [sowed(6, A2.id)]));
    return [by(phone, A1.id) === 1 && !by(phone, A2.id) && joins.every(r => ok(r) && !by(r.plan, A1.id) && !by(r.plan, A2.id) && seed(r.plan) === HELD && Object.keys(went(r.plan)).length === 2), joins.map(r => [r.why, r.ok && [by(r.plan, A1.id), by(r.plan, A2.id), seed(r.plan), went(r.plan)]])];
  });
  tryCase('of the jobs gone back on, the newest 400 are kept', () => {
    const line = n => ({ action: 'complete', kind: 'x', date: DAY, at: new Date(Date.UTC(2027, 3, 1, 0, n)).toISOString(), rec: `r${n}`, who: 'Maya' }), now = setP(farm, X2, { workflow: { history: Array.from({ length: 450 }, (_, n) => line(n)) } }), kept = went(back(farm, now));
    return [Object.keys(kept).length === 400 && kept[`r449 ${X2}`] && !kept[`r49 ${X2}`], Object.keys(kept).length];
  });
  tryCase('a job the grower put right, or worked, picked or failed the planting or poured its packet after, stays with that work on it, and is said', () => {
    const d = mine(), p = planting(both, A1.id), line = p.workflow.history.at(-1), gone = back(farm, both);
    const after = {
      right: setP(both, A1.id, { workflow: { ...p.workflow, history: [...p.workflow.history, { action: 'clear-work', kind: 'sow', previousActual: LATE, date: LATE, note: '', at: d.now(), corrected: true }, { ...line, corrected: true }] } }),
      again: SL.sowAgain && (r => ({ ...putPlanting(both, r.planting), ...(r.inventory ? { seedInventory: r.inventory } : {}) }))(SL.sowAgain(eng(both), both.seedInventory, p, { date: LATE, quantity: 5 }, ctxOf(d))),
      poured: (inv => ({ ...both, seedInventory: SL.pourLots(inv, [LOT, inv.lots.at(-1).id], seed(both) + 50, ctxOf(d)) }))(addLot(both, A1.key, 50, d).seedInventory),
      failed: setP(both, A1.id, { failed: { on: E.d2s(E.addDays(E.s2d(LATE), 3)), at: d.now() } }),
      picked: { ...both, lrfNext: { ...both.lrfNext, harvestEntries: [{ id: 'own', plantingId: A1.id, date: '2027-12-01', unit: 'lb', marketable: 2, culls: 0 }] } }
    };
    for (const kind of ['harden', 'field']) if (W.step(eng(both), p, kind)) after[kind] = record(both, A1.id, kind, E.d2s(W.step(eng(both), p, kind).planned), d);
    const seen = Object.entries(after).map(([what, plan]) => [what, ways(farm, plan, gone).map(r => ok(r) && same(planting(r.plan, A1.id), planting(plan, A1.id)) && seed(r.plan) === seed(plan) && items(r, 'kept').some(x => x.id === A1.id))]);
    return [seen.length >= 6 && seen.every(([, good]) => good.every(Boolean)), seen];
  });
  tryCase('a helper\'s job with another of theirs after it that nobody went back on stays, and so does that one', () => {
    const next = W.step(eng(both), planting(both, A1.id), 'harden') ? 'harden' : 'field', phone = take(both, [sent(6, 'done', { day: E.d2s(W.step(eng(both), planting(both, A1.id), next).planned), data: { name: 'Next', items: [{ id: A1.id, kind: next }] } })]), joins = ways(farm, noted(phone), back(farm, both));
    return [by(phone, A1.id) === 2 && joins.every(r => ok(r) && same(planting(r.plan, A1.id), planting(phone, A1.id)) && seed(r.plan) === seed(phone)), joins.map(r => [r.why, r.ok && by(r.plan, A1.id)])];
  });
  tryCase('what the grower changed on the planting besides stays without the job, and a planting the version hasn\'t got stays out', () => {
    const gone = back(farm, both), joins = ways(farm, noted(both, A1.id), gone), [good, seen] = all(joins, noted(without(farm, gone), A1.id));
    const before = { ...farm, plantings: farm.plantings.filter(p => p.id !== A1.id) }, out = ways(farm, noted(both), back(before, both));
    return [good && out.every(r => ok(r) && !planting(r.plan, A1.id) && seed(r.plan) === HELD && !r.report.items.length), [seen, out.map(r => [r.why, r.ok && seed(r.plan), r.report.items])]];
  });
  tryCase('what a helper picked and did on the list stays, as it does on the device that went back', () => {
    const product = plan => require(path.join(APP, 'js/recording.js')).products(eng(plan), planting(plan, A2.id))[0], ready = take(farm, [sent(5, 'job', { data: { text: 'Mend the door' } }), sowed(6, A1.id), sent(7, 'pick', { day: '2027-12-30', data: { name: 'Pick', picks: [{ plantingId: A2.id, thing: product(farm).thing, unit: product(farm).unit, marketable: 4, culls: 0 }] } })]);
    const joins = ways(farm, noted(ready), back(farm, ready)), has = plan => [(plan.lrfNext.harvestEntries || []).filter(x => x.rec).length, Object.values((plan.lrfNext.waterFeed || {}).tasks || {}).filter(x => x.rec).length, by(plan, A1.id)];
    return [same(has(ready), [1, 1, 1]) && joins.every(r => ok(r) && same(has(r.plan), [1, 1, 0])), [has(ready), joins.map(r => [r.why, r.ok && has(r.plan)])]];
  });
  tryCase('the rest of a sowing the grower had stopped part-way goes, and the part stands with its own seed', () => {
    const begun = record(farm, A1.id, 'sow', DAY, mine(), { part: true, quantity: 5 }), now = take(begun, [sowed(5, A1.id)]), gone = back(begun, now), joins = ways(begun, noted(now), gone), [good, seen] = all(joins, noted(without(begun, gone)));
    return [E.partsSown(planting(begun, A1.id)).length === 1 && by(now, A1.id) === 1 && planting(now, A1.id).done.sow === LATE && seed(now) < seed(begun) && good, seen];
  });
  tryCase('a job the grower recorded again after going back is joined as one recorded on both: once, and said', () => {
    const own = record(back(farm, both), A1.id, 'sow', DAY, theirs()), joins = ways(farm, noted(both), own);
    return [joins.every(r => ok(r) && planting(r.plan, A1.id).workflow.history.length === 1 && draws(r.plan, LOT) === HELD - seed(r.plan) && items(r, 'recorded-twice').length === 1), joins.map(r => [r.why, r.ok && planting(r.plan, A1.id).workflow, r.report.items])];
  });
}

// ───────────────────────────── 4. pairs of runs of edits ─────────────────────────────
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// the plan the pairs start from has work recorded already, so that taking back has a subject
const START = (() => { const d = device('start', 5); let plan = FARM; for (const x of [A3, ...sowable.filter(y => ![A1, A2, A3, T1, T2].includes(y)).slice(0, 5)]) plan = record(plan, x.id, 'sow', x.planned, d); return plan; })();
const recorded = START.plantings.filter(p => p.done && p.done.sow).map(p => p.id);
const POOL = [A1, A2, T1, T2, ...sowable.filter(y => ![A1, A2, A3, T1, T2].includes(y) && !recorded.includes(y.id)).slice(0, 10)];
const LOTS = [...new Set([...POOL, ...sowable.filter(x => recorded.includes(x.id))].map(x => x.lots[0].id))];
const keyOfLot = new Map(START.seedInventory.lots.map(l => [l.id, l.key])), keyOfPlanting = new Map(sowable.map(x => [x.id, x.key]));
const startEng = eng(START);
const trayOfPlanting = new Map((START.plantings || []).map(p => {
  const r = startEng.calc(p);
  const g = r && r.sowing && r.sowing.trayGroup;
  return g ? [p.id, 'tg:' + g.id] : null;
}).filter(Boolean));
const tgKey = id => (trayOfPlanting.has(id) ? [trayOfPlanting.get(id)] : []);
/** One edit, chosen by chance: (plan, device) -> plan, with what it touches, so that two runs that touch nothing in common can be told. */
function pick(rand, near) {
  const of = list => { const from = near ? list.slice(0, 3) : list; return from[Math.floor(rand() * from.length)]; }, n = Math.floor(rand() * 15), shift = Math.floor(rand() * 9) - 4;
  // a sowing draws what the plan works out with the farm's germination and spare, and locks its slot in any shared tray (#678)
  if (n === 0 || n === 1) { const x = of(POOL); return { keys: ['p:' + x.id, 'k:' + x.key, 's:germ', 's:buffer', ...tgKey(x.id)], run: (plan, d) => record(plan, x.id, 'sow', E.d2s(E.addDays(E.s2d(x.planned), Math.max(0, shift))), d) }; }
  if (n === 2) { const id = of(recorded); return { keys: ['p:' + id, 'k:' + keyOfPlanting.get(id), ...tgKey(id)], run: (plan, d) => takeBack(plan, id, 'sow', d) }; }
  if (n === 3) { const id = of([...POOL.map(x => x.id), ...plain]); return { keys: ['p:' + id, ...tgKey(id)], run: plan => setP(plan, id, { date: E.d2s(E.addDays(E.s2d(planting(plan, id).date), shift || 3)) }) }; }
  if (n === 4) { const id = of([...POOL.map(x => x.id), ...plain]), bed = of(FARM.beds).id; return { keys: ['p:' + id, ...tgKey(id)], run: plan => setP(plan, id, { bedId: bed, startFt: 2 }) }; }
  if (n === 5) { const id = of([...POOL.map(x => x.id), ...plain, ...recorded]), note = 'note ' + Math.floor(rand() * 1000); return { keys: ['p:' + id], run: plan => setP(plan, id, { note }) }; }
  if (n === 6) { const id = of(plain); return { keys: ['p:' + id, ...tgKey(id)], run: plan => { if (!planting(plan, id)) throw new Error('gone'); return { ...plan, plantings: plan.plantings.filter(p => p.id !== id) }; } }; }
  if (n === 7) { const from = of(plain); return { keys: [...tgKey(from)], run: (plan, d) => ({ ...plan, plantings: [...plan.plantings, { ...planting(FARM, from), id: 'new-' + d.uid() }] }) }; }
  if (n === 8) { const id = of(LOTS), by = 1 + Math.floor(rand() * 5); return { keys: ['k:' + keyOfLot.get(id)], run: (plan, d) => countLot(plan, id, Math.max(0, lot(plan, id).quantity - by), d) }; }
  if (n === 9) { const x = of(POOL), q = 10 + Math.floor(rand() * 90); return { keys: ['k:' + x.key], run: (plan, d) => addLot(plan, x.key, q, d) }; }
  if (n === 10) { const bed = of(FARM.beds.filter(b => b.px)).id, dx = 1 + Math.floor(rand() * 20); return { keys: ['b:' + bed], run: plan => ({ ...plan, beds: plan.beds.map(b => (b.id === bed ? { ...b, px: { ...b.px, x: b.px.x + dx } } : b)) }) }; }
  if (n === 11) { const key = of(['germ', 'buffer', 'turnover', 'trayCost']), by = 1 + Math.floor(rand() * 3); return { keys: ['s:' + key], run: plan => ({ ...plan, settings: { ...plan.settings, [key]: plan.settings[key] + by } }) }; }
  if (n === 12) { const x = of(POOL), on = '2027-03-0' + (1 + Math.floor(rand() * 8)); return { keys: ['p:' + x.id], run: plan => putPlanting(plan, W.skip(planting(plan, x.id), 'sow', on)) }; }
  // a sowing recorded and taken back in one run; a planting, sown or not, taken out of the plan (its seed stays used)
  if (n === 13) { const x = of(POOL); return { keys: ['p:' + x.id, 'k:' + x.key, 's:germ', 's:buffer', ...tgKey(x.id)], run: (plan, d) => takeBack(record(plan, x.id, 'sow', x.planned, d), x.id, 'sow', d) }; }
  const id = of([...recorded, ...POOL.map(x => x.id)]); return { keys: ['p:' + id, ...tgKey(id)], run: plan => { if (!planting(plan, id)) throw new Error('gone'); return { ...plan, plantings: plan.plantings.filter(p => p.id !== id) }; } };
}
/** Run a list of edits on a plan as one device. An edit that cannot be made there (already sown, already gone) is left out. */
function runAll(plan, edits, dev) { const made = []; for (const e of edits) { try { const next = e.run(plan, dev); if (next && !M.same(next, plan)) { plan = next; made.push(e); } } catch (_) { /* not possible on this plan */ } } return { plan, made }; }
/** A plan with its lists of records in the order of their ids: two plans that hold the same records in another order are alike. */
const sorted = v => (Array.isArray(v) ? (v.length && v.every(x => x && typeof x === 'object' && !Array.isArray(x) && x.id != null) ? v.map(sorted).sort((a, b) => (String(a.id) < String(b.id) ? -1 : 1)) : v.map(sorted)) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).map(k => [k, sorted(v[k])])) : v);
const alike = (a, b) => M.same(sorted(a), sorted(b));
{
  const rand = rng(20261116), bad = { untouched: [], refused: [], opens: [], both: [], out: [], order: [], settles: [], seed: [], days: [], back: [], seen: [], round: [], gone: [], goneApart: [] };
  const JOIN = { order: SL.DONE_ORDER };
  let apart = 0, together = 0, reported = 0, opened = 0;
  const PAIRS = Math.max(20, Math.floor(+process.env.LRF_PAIRS) || 500);
  for (let i = 0; i < PAIRS; i++) {
    const near = i % 2 === 1;   // every other pair draws its subjects from a few, so that the two runs meet
    const editsA = Array.from({ length: 1 + Math.floor(rand() * 4) }, () => pick(rand, near)), editsB = Array.from({ length: 1 + Math.floor(rand() * 4) }, () => pick(rand, near));
    const a = runAll(START, editsA, device('mine' + i, 9)), b = runAll(START, editsB, device('theirs' + i, 14));
    if (!a.made.length || !b.made.length) continue;
    const r = M.merge(START, a.plan, b.plan, JOIN);
    // A device that had seen all the cloud holds and went on from it (a send whose answer was lost). The plan the two started from is
    // then older than both, so a box changed twice reads as changed on both sides, and that is reported. But seed and recorded work
    // have ids to go by: every lot, and every planting's recorded days and seed lines, are that device's own, and no sowing is dropped.
    if (i % 2 === 0) { const on = runAll(b.plan, editsA, device('mine' + i, 9));
      if (on.made.length) {
        const j = M.merge(START, on.plan, b.plan, JOIN), work = p => [p.done || null, ((p.workflow || {}).seedUse || []).map(u => [u.batchId, u.lotId, u.quantity]).sort()];
        if (!j.ok || j.report.items.some(x => x.kind === 'recorded-twice' || x.kind === 'seed-short') || on.plan.seedInventory.lots.some(l => lot(j.plan, l.id).quantity !== l.quantity)
          || on.plan.plantings.some(p => planting(j.plan, p.id) && !M.same(work(planting(j.plan, p.id)), work(p)))) bad.seen.push([i, j.why || j.report.items.map(x => x.kind).join()]);
      } }
    // a side that changed nothing changes nothing
    if (M.merge(START, START, b.plan).plan !== b.plan || M.merge(START, a.plan, START).plan !== a.plan) bad.untouched.push(i);
    if (!r.ok) { bad.refused.push([i, r.why]); continue; }
    if (r.report.items.length) reported++;
    // the joined plan opens, and on some of them the forecast is run
    try { if (i % 10 === 0) { const en = eng(r.plan); if (IO.split(IO.join(r.plan, split.attic)).core.plantings.length !== r.plan.plantings.length) throw new Error('lost plantings'); F.build(en); opened++; } } catch (e) { bad.opens.push([i, String(e.message)]); }
    // every lot at zero or more; no planting draws for two sowings; every day the cloud's side recorded is there
    if (r.plan.seedInventory.lots.some(l => !(l.quantity >= 0)) || r.plan.plantings.some(p => new Set(((p.workflow || {}).seedUse || []).map(u => u.batchId)).size > 1)) bad.seed.push(i);
    if (b.plan.plantings.some(p => p.done && Object.entries(p.done).some(([k, d]) => { const s = planting(START, p.id), j = planting(r.plan, p.id); return !(s && s.done && s.done[k] === d) && !(j && j.done && j.done[k] === d); }))) bad.days.push(i);
    // every sowing in the joined plan can be taken back as on one device, and its seed goes back to the lots its lines name
    for (const p of i % 2 === 1 ? r.plan.plantings.filter(q => q.done && q.done.sow && keyOfPlanting.has(q.id)).slice(0, 2) : []) {
      try {
        const back = takeBack(r.plan, p.id, 'sow', device('later' + i, 20)), drew = new Map();
        for (const u of (p.workflow.seedUse || [])) if (u.lotId) drew.set(u.lotId, (drew.get(u.lotId) || 0) + u.quantity);
        if (planting(back, p.id).done || (planting(back, p.id).workflow.seedUse || []).length || [...drew].some(([lotId, q]) => lot(back, lotId).quantity !== lot(r.plan, lotId).quantity + q)) bad.back.push([i, p.id]);
      } catch (e) { bad.back.push([i, p.id, String(e.message)]); }
    }
    // a second round: the other device takes the joined plan, each makes one more run, and they are joined again
    if (i % 5 === 0) {
      const a2 = runAll(r.plan, [pick(rand, near)], device('mine2' + i, 10)), b2 = runAll(r.plan, [pick(rand, near)], device('theirs2' + i, 15));
      if (a2.made.length && b2.made.length) { const j = M.merge(r.plan, a2.plan, b2.plan, JOIN); if (!j.ok || j.plan.seedInventory.lots.some(l => !(l.quantity >= 0)) || j.plan.plantings.some(p => new Set(((p.workflow || {}).seedUse || []).map(u => u.batchId)).size > 1)) bad.round.push([i, j.why]); }
    }
    // once both devices hold the joined plan, another look joins nothing
    if (M.merge(b.plan, b.plan, r.plan).plan !== r.plan || M.merge(r.plan, r.plan, r.plan).plan !== r.plan) bad.settles.push(i);
    // the farm gone back to how it stood before one run, on one device, while the other made its own run on top of it: joined from either side
    const then = runAll(a.plan, editsB, device('theirs' + i, 14));
    for (const [side, mine, theirs] of then.made.length ? [['here', START, then.plan], ['there', then.plan, START]] : []) {
      const j = M.merge(a.plan, mine, theirs, JOIN);
      if (!j.ok) { bad.gone.push([i, side, j.why]); continue; }
      if (j.plan.seedInventory.lots.some(l => !(l.quantity >= 0)) || j.plan.plantings.some(p => new Set(((p.workflow || {}).seedUse || []).map(u => u.batchId)).size > 1)) bad.gone.push([i, side, 'seed']);
      if (then.made.flatMap(e => e.keys).some(k => a.made.some(e => e.keys.includes(k)))) continue;
      const alone = runAll(START, editsB, device('theirs' + i, 14));   // the same run on the plan as it stood: comparable where the very same changes could be made there
      if (M.same(alone.made, then.made) && !alike(j.plan, alone.plan)) bad.goneApart.push([i, side]);
    }
    const touchedA = new Set(a.made.flatMap(e => e.keys)), common = b.made.flatMap(e => e.keys).some(k => touchedA.has(k));
    if (common) { together++; continue; }
    apart++;
    // the two runs touch nothing in common: the joined plan is what one device would hold had it made both runs, and nothing is reported
    const one = runAll(a.plan, editsB, device('theirs' + i, 14));   // the same device making the same tries, so that its ids and its clock are the same
    if (one.made.length !== b.made.length || !one.made.every((e, k) => e === b.made[k]) || !alike(r.plan, one.plan) || r.report.items.length) bad.both.push(i);
    // the other way round it is the same plan
    const swapped = M.merge(START, b.plan, a.plan, JOIN);
    if (!swapped.ok || !alike(swapped.plan, r.plan)) bad.order.push(i);
    // taking this device's run out again leaves the other's alone: the plan is the cloud's
    const out = M.merge(a.plan, START, r.plan, JOIN);
    if (!out.ok || !alike(out.plan, b.plan)) bad.out.push([i, out.why]);
  }
  check(`pairs of runs (${PAIRS} unless fewer were asked for): enough of them touch nothing in common, enough touch the same thing, and enough have something to report`, apart >= PAIRS * 0.2 && together >= PAIRS * 0.2 && reported >= PAIRS * 0.04 && opened >= PAIRS * 0.06, { apart, together, reported, opened });
  check('a side that changed nothing changes nothing', bad.untouched.length === 0, bad.untouched.slice(0, 5));
  check('no pair is refused: every one is joined and passes the five tests', bad.refused.length === 0, bad.refused.slice(0, 3));
  check('one joined plan in ten is opened by the engine, goes into a file and comes back, and its forecast runs', bad.opens.length === 0, bad.opens.slice(0, 3));
  check('two runs that touch nothing in common: the joined plan is the plan one device would hold after both, with nothing to report', bad.both.length === 0, bad.both.slice(0, 5));
  check('and it is the same plan whichever of the two reached the cloud first', bad.order.length === 0, bad.order.slice(0, 5));
  check('taking one run out of the joined plan leaves the other run, whole', bad.out.length === 0, bad.out.slice(0, 3));
  check('a farm gone back to how it stood on one device joins what the other device did meanwhile, from either side, with no lot below zero', bad.gone.length === 0, [bad.gone.length, bad.gone.slice(0, 6)]);
  check('and where the two touch nothing in common it is the plan as it stood, with what the other device did', bad.goneApart.length === 0, [bad.goneApart.length, bad.goneApart.slice(0, 6)]);
  check('no lot is below zero and no planting draws seed for two sowings', bad.seed.length === 0, bad.seed.slice(0, 5));
  check('every day of work the cloud\'s side recorded is in the joined plan', bad.days.length === 0, bad.days.slice(0, 5));
  check('once both devices hold the joined plan, another look joins nothing', bad.settles.length === 0, bad.settles.slice(0, 5));
  check('(every other pair) a device that had seen all the cloud holds and went on from it: every lot, every recorded day and every seed line is that device\'s own, and no sowing is dropped', bad.seen.length === 0, bad.seen.slice(0, 3));
  check('(every other pair) every sowing in a joined plan can be taken back as on one device, and its seed goes back to the lots its lines name', bad.back.length === 0, bad.back.slice(0, 3));
  check('a second round of runs on the joined plan joins too', bad.round.length === 0, bad.round.slice(0, 3));
}
finished = true;
