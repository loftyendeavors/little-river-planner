'use strict';
/* N2, bought-in plants, with no browser: what a planting is started from (js/engine.js startedFrom), what a planting bought in needs
 * and does not (js/engine.js calcRaw, js/sowing.js), how Seeds counts it and the order sheet buys it (js/seedlib.js), and how two
 * devices' plans join it (js/merge.js, by shape).
 *   1. bought in: no sowing day, cells, trays, seed or mix, no room on a bench, no nursery work on Tasks; its plants and the plan's
 *      spare on plugs to buy; its days in the bed, its harvest and its yield as they are sown
 *   2. what says it: the planting's own word over its crop's; a planting's old record of its crop as bought in; bulbs, live trays
 *      and standing crops are not chosen
 *   3. Seeds: a variety bought in for one planting and sown for another is counted both ways, once each; stock in plants is its
 *   4. the order sheet: a shortfall rounded up to whole lots, under the grower the variety names, beside seed
 *   5. two devices: the planting's word is one value, kept beside a change made to the same planting on the other device
 * Every subject is found on the plan given: nothing here names a crop, a bed or a date of any plan.
 * usage: node bought_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
const tryCase = (name, run) => { try { const out = run(); check(name, out === true || (Array.isArray(out) && out[0] === true), Array.isArray(out) ? out[1] : out); } catch (e) { check(name, false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); } };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), W = req('week.js'), N = req('nursery.js'), M = req('merge.js'), F = req('forecast.js'), Rails = req('rails.js'), S = req('succession.js');
const Held = require('./bought_held.cjs');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const eng = E.create(plan, Lib), year = +plan.settings.year, spare = 1 + (+plan.settings.buffer || 0) / 100;
const D = d => (d === Infinity ? 'inf' : d && !Number.isNaN(+d) ? E.d2s(d) : String(d));
const put = (pl, q) => ({ ...pl, plantings: pl.plantings.map(x => (x.id === q.id ? q : x)) });
const said = c => c.plantingMaterial || (c.material === 'bulb' ? 'bulb' : 'seed');
const sown = (e, p) => { const r = e.calc(p); return !!r && !!r.plannedSow && r.cells > 0 && r.trays > 0 && r.seeds > 0; };
const prop = (e, p) => e.benchItems().some(it => it.p.id === p.id && it.kind === 'prop');

// ── subjects, found by the engine's own figures ──
const live = p => { const r = eng.calc(p); return r && !p.established && !p.failed && !p.done && !p.liveTray && r.b.active !== false ? r : null; };
const own = plan.plantings.filter(p => p.startedFrom === 'plant' && live(p));
const plugs = own.find(p => { const v = eng.variety(p.varietyId); return v && v.buyLot > 0 && v.buyFrom; });
const twoWay = own.find(p => p.varietyId && plan.plantings.some(q => q !== p && q.varietyId === p.varietyId && live(q) && eng.startedFrom(q) === 'seed' && sown(eng, q)));
const byCrop = plan.plantings.find(p => !p.startedFrom && live(p) && said(eng.crop(p.cropId)) === 'plant' && eng.crop(p.cropId).method === 'TP' && eng.effective(p).gh > 0);   // raised in a nursery if it were sown
const seedTP = plan.plantings.find(p => !p.startedFrom && live(p) && said(eng.crop(p.cropId)) === 'seed' && sown(eng, p) && !eng.calc(p).tw && !p.growingDefaults);
const bulb = plan.plantings.find(p => live(p) && eng.calc(p).bulbs > 0 && eng.startedFrom(p) === 'bulb');
const tray = plan.plantings.find(p => p.liveTray && eng.calc(p) && eng.calc(p).rack);
check('the plan has a planting bought in as plugs whose variety names its lot and grower, one whose variety is sown for another planting, a crop bought in as plants, a transplant sown from seed, a bulb crop and a live tray, for the check to work on',
  plugs && twoWay && byCrop && seedTP && bulb && tray, { plugs: !!plugs, twoWay: !!twoWay, byCrop: !!byCrop, seedTP: !!seedTP, bulb: !!bulb, tray: !!tray });
if (!(plugs && twoWay && byCrop && seedTP && bulb && tray)) { finished = true; process.exit(0); }

// ── 1. bought in ──
for (const [what, p] of [['a planting that says it is bought in', plugs], ['a planting of a crop bought in as plants', byCrop]]) {
  const r = eng.calc(p);
  check(`${what}: no sowing day, cells, trays, seed or mix`, eng.startedFrom(p) === 'plant' && r.boughtIn === true && !r.sow && !r.plannedSow && r.cells === 0 && r.trays === 0 && r.seeds === 0 && r.seedG === 0 && !r.sowing, { sow: D(r.sow), cells: r.cells, trays: r.trays, seeds: r.seeds });
  check(`${what}: the plants its bed takes, and the plan's spare on plugs, to buy`, r.buy === Math.ceil(r.plants * spare - 1e-9) && r.buy >= r.plants, [r.plants, r.buy, spare]);
  check(`${what}: no room on a bench and no nursery work on Tasks, only its planting`, !prop(eng, p) && W.steps(eng, p).every(st => !['sow', 'potup', 'harden'].includes(st.kind)) && W.steps(eng, p).some(st => st.kind === 'field'), W.steps(eng, p).map(st => st.kind));
  const s = SL.sowing(eng, p);
  check(`${what}: recorded as planted, in plants, what it is bought for`, s && s.kind === 'field' && s.unit === 'plants' && s.stockUnit === 'plants' && s.amount === r.buy, s && [s.kind, s.unit, s.amount]);
}
tryCase('bought in or sown, a planting has the same days in the bed, harvest, ground and yield; only its sowing differs', () => {
  const asSeed = { ...plugs, startedFrom: 'seed' }, e = E.create(put(plan, asSeed), Lib), a = eng.calc(plugs), b = e.calc(asSeed), ya = eng.yieldOf(plugs, a), yb = e.yieldOf(asSeed, b);
  const same = [a.field, a.first, a.last, eng.occupancyThrough(plugs, a)].map(D).join() === [b.field, b.first, b.last, e.occupancyThrough(asSeed, b)].map(D).join() && a.plants === b.plants && Math.abs(ya.units - yb.units) < 1e-9 && ya.price === yb.price;
  return [same && sown(e, asSeed) && prop(e, asSeed) && !a.plannedSow, { bought: [a.field, a.first, a.last].map(D), sown: [b.field, b.first, b.last, b.plannedSow].map(D) }];
});
tryCase('a planting bought in takes its trays and mix off the Nursery, and nothing else there moves', () => {
  const asSeed = { ...plugs, startedFrom: 'seed' }, e = E.create(put(plan, asSeed), Lib), without = E.create({ ...plan, plantings: plan.plantings.filter(p => p.id !== plugs.id) }, Lib);
  const trays = x => { const s = N.supplies(x, year, null); return s.rows ? s.rows.reduce((n, row) => n + (row.need || 0), 0) : JSON.stringify(s).length; };
  const tr = x => { const out = []; for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = E.addDays(d, 1)) { const u = x.traysOn(d); out.push([u.carriers, u.live, ...u.plug.map(t => t.id + ':' + t.n)].join(',')); } return out.join('|'); };
  return [tr(eng) === tr(without) && tr(e) !== tr(eng) && JSON.stringify(N.supplies(eng, year, null)) === JSON.stringify(N.supplies(without, year, null)), { same: tr(eng) === tr(without), sownDiffers: tr(e) !== tr(eng), trays: trays(eng) }];
});
tryCase('its sowing is gone from the forecast of nothing: the season\'s worth is what it is sown', () => {
  const asSeed = { ...plugs, startedFrom: 'seed' }, a = F.build(eng).rows.reduce((n, r) => n + r.worth, 0), b = F.build(E.create(put(plan, asSeed), Lib)).rows.reduce((n, r) => n + r.worth, 0);
  return [Math.abs(a - b) < 1e-6, [a, b]];
});

// ── 1b. bought in by the library's word alone, with nursery work to lose: sown as before (tests/bought_kept.cjs holds it to the build before) ──
{
  const libC = id => (Lib.crops || []).find(c => c.id === id);
  const berry = plan.plantings.find(p => !p.startedFrom && !p.sowOn && live(p) && libC(p.cropId) && said(libC(p.cropId)) === 'plant' && libC(p.cropId).method === 'TP' && !(libC(p.cropId).gh > 0) && !eng.calc(p).tw && !eng.calc(p).ct);
  check('the plan has a planting of a library crop bought in as plants, with no weeks in the nursery', !!berry, null);
  if (berry) {
    const yr = d => `${year}-${d}`, noRec = pl => ({ ...pl, crops: (pl.crops || []).filter(c => c.id !== berry.cropId) });
    const crop0 = berry.growingDefaults && berry.growingDefaults.crop ? berry.growingDefaults.crop : {};
    const snap = { ...berry, date: yr('04-26'), growingDefaults: { v: 1, cropId: berry.cropId, crop: { ...crop0, gh: { present: true, value: 4 } } } };
    const rec = (() => { const q = { ...berry, date: yr('04-26') }; delete q.growingDefaults; return q; })();
    for (const [what, pl, q] of [
      ['its own record of its crop gives it weeks in the nursery', noRec(put(plan, snap)), snap],
      ['a crop record in the plan gives it weeks in the nursery and repeats the library’s word', { ...put(plan, rec), crops: [...(plan.crops || []).filter(c => c.id !== berry.cropId), { id: berry.cropId, gh: 4, plantingMaterial: 'plant' }] }, rec],
      ['a sowing day is set on it by hand, with weeks in the nursery', noRec(put(plan, { ...snap, sowOn: yr('03-25') })), { ...snap, sowOn: yr('03-25') }]]) {
      tryCase(`a library crop bought in as plants, ${what}: sown, its trays and bench room kept, Seeds counting its plants without the spare`, () => {
        const e = E.create(pl, Lib), p = e.planting(q.id), r = e.calc(p), s = SL.sowing(e, p);
        const hand = !q.sowOn || (r.sowSet && E.d2s(r.plannedSow) === q.sowOn);
        return [!r.boughtIn && !e.boughtInOf(p) && !!r.plannedSow && r.trays > 0 && r.cells > 0 && hand && prop(e, p) && W.steps(e, p).some(st => st.kind === 'sow') && e.startedFrom(p) === 'plant' && !!s && s.unit === 'plants' && s.amount === Math.ceil(r.plants), { sow: D(r.plannedSow), set: r.sowSet, trays: r.trays, bought: r.boughtIn, s: s && [s.unit, s.amount, r.plants] }];
      });
    }
    tryCase('a library crop bought in as plants, with a sowing day set by hand but no weeks in the nursery: counted on Seeds as before, with no spare', () => {
      const q = { ...berry, sowOn: yr('03-25') }, e = E.create(put(plan, q), Lib), p = e.planting(q.id), r = e.calc(p), s = SL.sowing(e, p);
      return [!r.boughtIn && !r.plannedSow && !!s && s.unit === 'plants' && s.amount === Math.ceil(r.plants), { bought: r.boughtIn, s: s && [s.unit, s.amount] }];
    });
    tryCase('the same planting with weeks in the nursery, said sown from seed on itself: sown, and Seeds counts its seed', () => {
      const q = { ...snap, startedFrom: 'seed' }, e = E.create(noRec(put(plan, q)), Lib), p = e.planting(q.id), r = e.calc(p), s = SL.sowing(e, p);
      return [!r.boughtIn && !!r.plannedSow && r.trays > 0 && e.startedFrom(p) === 'seed' && !!s && s.unit === 'seeds' && s.amount === r.seeds && r.seeds > 0, { s: s && [s.unit, s.amount, r.seeds] }];
    });
    tryCase('the same planting with weeks in the nursery, said bought in on itself: bought in', () => {
      const q = { ...snap, startedFrom: 'plant' }, e = E.create(noRec(put(plan, q)), Lib), p = e.planting(q.id), r = e.calc(p);
      return [r.boughtIn === true && !r.plannedSow && r.trays === 0 && !prop(e, p), { sow: D(r.plannedSow), trays: r.trays }];
    });
  }
}

// ── 2. what says it ──
tryCase('a planting\'s own word stands over its crop\'s: a planting of a crop bought in as plants that says seed is sown', () => {
  const q = { ...byCrop, startedFrom: 'seed' }, e = E.create(put(plan, q), Lib), r = e.calc(q), s = SL.sowing(e, q);
  return [e.startedFrom(q) === 'seed' && !r.boughtIn && !!r.plannedSow && r.trays > 0 && s.unit === 'seeds' && s.kind === 'sow', { from: e.startedFrom(q), sow: D(r.plannedSow), unit: s.unit }];
});
tryCase('a transplant sown from seed that says it is bought in is bought in, and says nothing more', () => {
  const q = { ...seedTP, startedFrom: 'plant' }, e = E.create(put(plan, q), Lib), r = e.calc(q), r0 = eng.calc(seedTP);
  return [r.boughtIn === true && !r.plannedSow && r.trays === 0 && D(r.field) === D(r0.field) && D(r.first) === D(r0.first) && eng.startedFrom(seedTP) === 'seed' && !eng.calc(seedTP).boughtIn, [D(r0.plannedSow), D(r.plannedSow)]];
});
tryCase('a planting made while its crop was set to bought-in plants keeps that, through its own record of the crop; its own word stands over that too', () => {
  const marked = { ...seedTP, growingDefaults: { v: 1, cropId: seedTP.cropId, crop: { plantingMaterial: { present: true, value: 'plant' } } } };
  const e1 = E.create(put(plan, marked), Lib), back = { ...marked, startedFrom: 'seed' }, e2 = E.create(put(plan, back), Lib);
  return [e1.startedFrom(marked) === 'plant' && e1.calc(marked).boughtIn === true && e2.startedFrom(back) === 'seed' && sown(e2, back), [e1.startedFrom(marked), e2.startedFrom(back)]];
});
tryCase('bulbs are counted as before, exactly, with no spare, whatever a planting says', () => {
  const q = { ...bulb, startedFrom: 'plant' }, e = E.create(put(plan, q), Lib), r0 = eng.calc(bulb), r = e.calc(q), s = SL.sowing(e, q);
  return [eng.startedFrom(bulb) === 'bulb' && e.startedFrom(q) === 'bulb' && !r.boughtIn && r.bulbs === r0.bulbs && r.bulbs === Math.ceil(r.plants) && s.amount === r0.bulbs && s.unit === SL.sowing(eng, bulb).unit, [r0.bulbs, r.bulbs, s.amount]];
});
tryCase('a live tray is always sown, and a standing crop needs nothing, whatever a planting says', () => {
  const q = { ...tray, startedFrom: 'plant' }, e = E.create(put(plan, q), Lib), r = e.calc(q), r0 = eng.calc(tray);
  const sq = { ...seedTP, established: true, startedFrom: 'plant' }, se = E.create(put(plan, sq), Lib), rs = se.calc(sq);
  return [e.startedFrom(q) === 'seed' && !r.boughtIn && r.seedG === r0.seedG && r.seeds === r0.seeds && !!rs && !rs.boughtIn && !(rs.buy > 0) && rs.seeds === 0 && rs.trays === 0, [r0.seeds, r.seeds, rs && rs.buy]];
});
tryCase('a sowing recorded before a crop was bought in stays on record: the planting reads as sown, its sowing on Tasks, and it can be taken back', () => {
  const ctx = { now: `${year}-12-31T12:00:00.000Z`, uid: (() => { let n = 0; return () => 'r-' + (++n); })(), year, name: '', today: `${year}-12-31` };
  const asSeed = { ...byCrop, startedFrom: 'seed' }, e0 = E.create(put(plan, asSeed), Lib), s0 = SL.sowing(e0, asSeed);
  const rec = SL.recordSowing(e0, plan.seedInventory || SL.emptyInventory(), asSeed, { date: E.d2s(s0.planned) }, ctx), q = { ...rec.planting }; delete q.startedFrom;
  const e = E.create({ ...put(plan, q), seedInventory: rec.inventory || plan.seedInventory }, Lib), r = e.calc(q), st = W.steps(e, q);
  const back = SL.takeBackSowing(e, rec.inventory || plan.seedInventory, q, ctx);
  return [e.startedFrom(q) === 'seed' && !r.boughtIn && !!r.plannedSow && st.some(x => x.kind === 'sow' && x.done) && prop(e, q) && !!back && !(back.planting.done && back.planting.done.sow), { from: e.startedFrom(q), steps: st.map(x => x.kind + (x.done ? '✓' : '')) }];
});
tryCase('two devices: one says bought in, the other records the sowing: joined, the recorded sowing stands', () => {
  const ctx = { now: `${year}-12-31T12:00:00.000Z`, uid: (() => { let n = 0; return () => 'm-' + (++n); })(), year, name: '', today: `${year}-12-31` }, s0 = SL.sowing(eng, seedTP);
  const rec = SL.recordSowing(eng, plan.seedInventory || SL.emptyInventory(), seedTP, { date: E.d2s(s0.planned) }, ctx);
  const mine = put(plan, { ...seedTP, startedFrom: 'plant' }), theirs = { ...put(plan, rec.planting), seedInventory: rec.inventory || plan.seedInventory }, r = M.merge(plan, mine, theirs), p = r.plan.plantings.find(x => x.id === seedTP.id), e = E.create(r.plan, Lib);
  return [p.startedFrom === 'plant' && !!(p.done && p.done.sow) && e.startedFrom(p) === 'seed' && !e.calc(p).boughtIn && !!e.calc(p).plannedSow, { from: p.startedFrom, said: e.startedFrom(p) }];
});
tryCase('a copy of a planting bought in is a later succession: it follows its crop; a move keeps the planting\'s word', () => {
  const r0 = eng.calc(plugs), at = { bedId: plugs.bedId, date: E.addDays(r0.field, 120) }, copy = Rails.propose(eng, { plantingId: plugs.id, copy: true }, at), move = Rails.propose(eng, { plantingId: plugs.id }, at);
  return [!!copy.p && copy.p.startedFrom === undefined && !!move.p && move.p.startedFrom === 'plant', { copy: copy.p && copy.p.startedFrom, move: move.p && move.p.startedFrom }];
});
tryCase('marking one planting bought in changes no other planting\'s days, and another\'s cells, seed or trays only where it shared a sowing batch with it', () => {
  const e = E.create(put(plan, { ...seedTP, startedFrom: 'plant' }), Lib), batch = (eng.calc(seedTP).sowing || {}).batchId, group = ((eng.calc(seedTP).sowing || {}).trayGroup || {}).id;
  const off = plan.plantings.filter(p => p.id !== seedTP.id).filter(p => { const a = eng.calc(p), b = e.calc(e.planting(p.id)); if (!a !== !b) return true; if (!a) return false;
    if ([a.sow, a.field, a.first, a.last].map(D).join() !== [b.sow, b.field, b.first, b.last].map(D).join()) return true;
    const same = a.cells === b.cells && a.seeds === b.seeds && Math.abs(a.trays - b.trays) < 1e-9, mate = (a.sowing && (a.sowing.batchId === batch || (a.sowing.trayGroup && a.sowing.trayGroup.id === group)));
    return !same && !mate; });
  return [off.length === 0, off.slice(0, 5).map(p => p.id)];
});
check('a value other than seed or bought in is not read', (() => { const q = { ...seedTP, startedFrom: 'bulb' }; return E.create(put(plan, q), Lib).startedFrom(q) === 'seed'; })());

// ── 3. Seeds ──
const need = SL.required(eng, { today: `${year - 1}-11-19` });
tryCase('a variety bought in for one planting and sown for another is counted both ways, once each: its plants and its seed', () => {
  const v = eng.variety(twoWay.varietyId), rows = need.rows.filter(r => r.variety && r.variety.id === v.id), plants = rows.find(r => r.unit === 'plants'), seeds = rows.find(r => r.unit === 'seeds');
  const mine = plan.plantings.filter(p => p.varietyId === v.id && live(p)), bought = mine.filter(p => eng.startedFrom(p) === 'plant'), sowing = mine.filter(p => eng.startedFrom(p) === 'seed');
  const buy = bought.reduce((n, p) => n + eng.calc(p).buy, 0), seed = sowing.reduce((n, p) => n + SL.sowing(eng, p).amount, 0);
  return [rows.length === 2 && plants && seeds && plants.plantings === bought.length && seeds.plantings === sowing.length && plants.toSow === buy && Math.abs(seeds.toSow - seed) < 1e-9, rows.map(r => [r.unit, r.plantings, r.toSow])];
});
tryCase('what a plan counts in plants is the plants bought in with their spare, and every planting is counted in one row', () => {
  const rows = need.rows.filter(r => r.unit === 'plants'), counted = need.rows.reduce((n, r) => n + r.plantings, 0);
  const bought = plan.plantings.filter(p => { const r = eng.calc(p); return r && r.boughtIn && r.b.active !== false && SL.onTasks(eng, p, year, r); });
  return [rows.reduce((n, r) => n + r.planned, 0) === bought.reduce((n, p) => n + eng.calc(p).buy, 0) && rows.reduce((n, r) => n + r.plantings, 0) === bought.length && counted === plan.plantings.filter(p => { const r = eng.calc(p); return r && r.b.active !== false && SL.onTasks(eng, p, year, r); }).length, [rows.length, bought.length]];
});
tryCase('plants on hand and on order count for the plants row; seed of the same variety for its seed row', () => {
  const v = eng.variety(twoWay.varietyId), ctx = { now: `${year - 1}-11-19T12:00:00.000Z`, uid: (() => { let n = 0; return () => 'b-' + (++n); })(), year, name: v.name };
  let inv = SL.addLot(plan.seedInventory || SL.emptyInventory(), { key: 'v:' + v.id, unit: 'plants', quantity: 30, status: 'ordered' }, ctx);
  inv = SL.addLot(inv, { key: 'v:' + v.id, unit: 'seeds', quantity: 100, status: 'usable' }, ctx);
  const st = SL.stock(inv), before = SL.stock(plan.seedInventory || SL.emptyInventory()), g = (s, u) => s['v:' + v.id + '|' + u] || { onHand: 0, onOrder: 0 };
  const received = SL.stock(SL.receiveLot(inv, inv.lots.find(l => l.unit === 'plants' && l.status === 'ordered' && l.key === 'v:' + v.id).id, ctx));
  const units = new Map([['v:' + v.id, ['seeds', 'plants']]]), odd = SL.unlisted(inv, plan, units).filter(u => u.variety && u.variety.id === v.id);
  return [g(st, 'plants').onOrder - g(before, 'plants').onOrder === 30 && g(st, 'seeds').onHand - g(before, 'seeds').onHand === 100 && g(received, 'plants').onHand - g(before, 'plants').onHand === 30 && odd.length === 0, [g(st, 'plants'), g(received, 'plants'), odd.length]];
});

// ── 4. the order sheet ──
tryCase('a shortfall of plants is rounded up to whole lots of what the variety is sold in', () => {
  const v = eng.variety(plugs.varietyId), lot = v.buyLot, out = [1, lot - 1, lot, lot + 1, 3 * lot + 2].map(n => SL.toCover(n, 'plants', v));
  return [out.every((c, i) => c && c.how === 'lots' && c.total % lot === 0 && c.total >= [1, lot - 1, lot, lot + 1, 3 * lot + 2][i] && c.total - lot < [1, lot - 1, lot, lot + 1, 3 * lot + 2][i] && c.text === `${c.total / lot} × ${lot} plants`) && SL.toCover(10, 'bulbs', { buyLot: 25 }).text === '1 × 25 bulbs', out.map(c => c && c.text)];
});
check('with no lot on file nothing is rounded: the sheet asks for the shortfall itself', SL.toCover(91, 'plants', { name: 'x' }) === null && SL.toCover(91, 'plants', { buyLot: 0 }) === null && SL.toCover(91, 'plants', { buyLot: 2.5 }) === null);
tryCase('the order sheet lists plants beside seed: under the grower the variety names, and a crop\'s own plants under its supplier', () => {
  const rows = need.rows.map(r => ({ ...r, short: r.toSow })), sheet = SL.orderSheet(rows, (a, u, v) => SL.toCover(a, u, v)), lines = sheet.groups.flatMap(g => g.lines.map(l => ({ g, l })));
  const pv = eng.variety(plugs.varietyId), mine = lines.find(x => x.l.variety.id === pv.id && x.l.unit === 'plants'), seedOf = lines.find(x => x.l.unit === 'seeds');
  const tw = eng.variety(twoWay.varietyId), twPlants = lines.find(x => x.l.variety.id === tw.id && x.l.unit === 'plants'), twSeeds = lines.find(x => x.l.variety.id === tw.id && x.l.unit === 'seeds');
  const cv = byCrop.varietyId && eng.variety(byCrop.varietyId), crop = cv && lines.find(x => x.l.variety.id === cv.id && x.l.unit === 'plants');
  return [!!mine && mine.g.name === pv.buyFrom && mine.l.sku === '' && (!pv.sku || !seedOf || lines.some(x => x.l.unit === 'seeds' && x.l.sku)) && mine.l.sized && mine.l.buy % pv.buyLot === 0 && mine.l.buy >= mine.l.amount && /plants$/.test(mine.l.text) && !!seedOf
    && (!twPlants || tw.buyFrom || twPlants.g.key === '') && (!twSeeds || twSeeds.g.name === SL.supplierOf(tw) || !SL.supplierOf(tw))
    && (!crop || crop.g.name === (cv.buyFrom || SL.supplierOf(cv) || 'No supplier named')), { mine: mine && [mine.g.name, mine.l.buy, mine.l.text], tw: twPlants && twPlants.g.name, crop: crop && crop.g.name }];
});
tryCase('a variety that names a grower for its plants still has its seed listed under its seed house', () => {
  const tw = eng.variety(twoWay.varietyId), pl = { ...plan, varieties: plan.varieties.map(x => (x.id === tw.id ? { ...x, buyFrom: 'A plug grower' } : x)) }, e = E.create(pl, Lib);
  const rows = SL.required(e, { today: `${year - 1}-11-19` }).rows.map(r => ({ ...r, short: r.toSow })), sheet = SL.orderSheet(rows, (a, u, v) => SL.toCover(a, u, v));
  const of = unit => sheet.groups.find(g => g.lines.some(l => l.variety.id === tw.id && l.unit === unit));
  return [of('plants') && of('plants').name === 'A plug grower' && of('seeds') && of('seeds').name !== 'A plug grower' && (of('seeds').key === '' || of('seeds').name === SL.supplierOf(tw) || SL.supplierKey(of('seeds').name) === SL.supplierKey(SL.supplierOf(tw))), [of('plants') && of('plants').name, of('seeds') && of('seeds').name]];
});
check('the plan that ships with the page keeps who a variety\'s plants are bought from and the lot they are sold in', (() => { const v = eng.variety(plugs.varietyId), back = IO.unpack(IO.pack(plan)).varieties.find(x => x.id === v.id); return !!back && back.buyLot === v.buyLot && back.buyFrom === v.buyFrom; })());
tryCase('the order sheet as text and as a spreadsheet says the lots', () => {
  const rows = need.rows.map(r => ({ ...r, short: r.toSow })), sheet = SL.orderSheet(rows, (a, u, v) => SL.toCover(a, u, v)), pv = eng.variety(plugs.varietyId), text = SL.orderText(sheet, { farm: 'Farm', year }), csv = SL.orderCsv(sheet);
  return [new RegExp(`${pv.buyFrom}`).test(text) && / × \d+ plants/.test(text) && /plants,.*× \d+ plants/.test(csv), text.split('\n').filter(l => / plants/.test(l)).slice(0, 3)];
});

// ── 5. two devices ──
tryCase('two devices: one says a planting is bought in, the other moves it a day; both are kept, and it is bought in on its new day', () => {
  const mine = put(plan, { ...seedTP, startedFrom: 'plant' }), theirs = put(plan, { ...seedTP, date: E.d2s(E.addDays(E.s2d(seedTP.date), 1)) }), r = M.merge(plan, mine, theirs), p = r.plan.plantings.find(x => x.id === seedTP.id);
  const e = E.create(r.plan, Lib);
  return [p.startedFrom === 'plant' && p.date === theirs.plantings.find(x => x.id === seedTP.id).date && e.calc(p).boughtIn === true, { from: p.startedFrom, date: p.date }];
});
tryCase('two devices: one says seed, the other bought in, for the same planting: one of the two stands, whole', () => {
  const a = put(plan, { ...byCrop, startedFrom: 'seed' }), b = put(plan, { ...byCrop, startedFrom: 'plant' }), r = M.merge(plan, a, b), p = r.plan.plantings.find(x => x.id === byCrop.id);
  return [['seed', 'plant'].includes(p.startedFrom), p.startedFrom];
});
tryCase('two devices: a variety\'s lot on one and its grower on the other are both kept', () => {
  const v = eng.variety(seedTP.varietyId) || plan.varieties.find(x => !x.deleted), at = l => ({ ...plan, varieties: plan.varieties.map(x => (x.id === v.id ? { ...x, ...l } : x)) });
  const r = M.merge(plan, at({ buyLot: 72 }), at({ buyFrom: 'A grower' })), got = r.plan.varieties.find(x => x.id === v.id);
  return [got.buyLot === 72 && got.buyFrom === 'A grower', [got.buyLot, got.buyFrom]];
});

// ── 6. seed pieces, cloves and bulbs (#556): exact counts, older stock in seeds, grower overrides, old/new device joins ──
{
  const libById = id => (Lib.crops || []).find(c => c.id === id);
  const soilBed = plan.beds.find(b => eng.isSoilBed(b) && b.active !== false && (eng.gardenOf(b) || {}).active !== false);
  const potPlantings = plan.plantings.filter(p => p.cropId === 'potato' && live(p));
  check('library crops planted from pieces, cloves or bulbs carry their own plantingMaterial',
    libById('potato')?.plantingMaterial === 'piece'
    && libById('garlic')?.plantingMaterial === 'clove'
    && libById('tulip')?.plantingMaterial === 'bulb'
    && !!soilBed && potPlantings.length > 0,
    {
      potato: libById('potato')?.plantingMaterial,
      garlic: libById('garlic')?.plantingMaterial,
      tulip: libById('tulip')?.plantingMaterial,
      potPlantings: potPlantings.length
    });

  if (soilBed && potPlantings.length > 0) {
    const mkCtx = (prefix, todayStr) => {
      let n = 0;
      return {
        now: `${todayStr}T12:00:00.000Z`,
        uid: () => `${prefix}-${++n}`,
        year,
        name: '',
        today: todayStr
      };
    };
    const deep = x => JSON.parse(JSON.stringify(x));
    const potDay = `${year}-04-20`;
    const bed128 = { ...soilBed, id: 'b_t556_128', w: 3, l: 128, active: true };
    const vPot = {
      id: 'v_t556_pot',
      cropId: 'potato',
      name: 'Test Yukon',
      supplier: 'Fedco Seeds',
      active: true,
      seedsPerLb: 1000,
      seedsPerPacket: 50,
      supplierPacks: [{ label: '1 lb', price: 6 }, { label: '250 seeds', price: 10 }]
    };
    const p128 = {
      id: 'p_t556_128',
      cropId: 'potato',
      varietyId: vPot.id,
      bedId: bed128.id,
      date: potDay,
      ft: 128,
      inRow: 12,
      rowsPerBed: 1
    };
    const basePotPlan = {
      ...deep(plan),
      settings: { ...deep(plan.settings), germ: 85 },
      beds: [...deep(plan.beds), bed128],
      varieties: [...deep(plan.varieties), vPot],
      plantings: [...deep(plan.plantings), p128]
    };

    tryCase('potatoes on the made-up farm count exact seed pieces with no germination, and stand under Plant out on Tasks', () => {
      const rows = need.rows.filter(r => r.crop && r.crop.id === 'potato');
      const exact = rows.length > 0 && rows.every(r => {
        const expected = potPlantings
          .filter(p => (r.variety ? p.varietyId === r.variety.id : !p.varietyId))
          .reduce((n, p) => n + Math.ceil(eng.calc(p).plants), 0);
        return r.unit === 'pieces' && r.toSow === expected && r.total === expected && r.planned === expected;
      });
      const potLines = W.lines(eng, plan, year).filter(l => l.crop && l.crop.id === 'potato');
      const onTasks = potLines.length > 0 && potLines.every(l => l.section === 'plant' && l.stock && l.stock.unit === 'pieces' && l.stock.stockUnit === 'seeds');
      return [exact && onTasks, { rows: rows.map(r => [r.unit, r.toSow]), potLines: potLines.map(l => [l.section, l.stock]) }];
    });

    tryCase('expected example: a 128-ft potato planting at 12 in asks for 128 seed pieces with no germination added (at 85% and 50% germ)', () => {
      const e85 = E.create(basePotPlan, Lib);
      const r85 = SL.required(e85, { today: `${year - 1}-11-19` }).rows.find(r => r.variety && r.variety.id === vPot.id);
      const s85 = SL.sowing(e85, p128);
      const e50 = E.create({ ...basePotPlan, settings: { ...basePotPlan.settings, germ: 50 } }, Lib);
      const r50 = SL.required(e50, { today: `${year - 1}-11-19` }).rows.find(r => r.variety && r.variety.id === vPot.id);
      const ok = !!r85 && r85.unit === 'pieces' && r85.toSow === 128 && r85.total === 128 && r85.planned === 128
        && !!s85 && s85.unit === 'pieces' && s85.stockUnit === 'seeds' && s85.amount === 128 && s85.kind === 'field'
        && !!r50 && r50.unit === 'pieces' && r50.toSow === 128;
      return [ok, { r85: r85 && [r85.unit, r85.toSow], r50: r50 && [r50.unit, r50.toSow], s85: s85 && [s85.unit, s85.stockUnit, s85.amount] }];
    });

    tryCase('garlic counts cloves and tulip counts bulbs with no germination added, and older seed stock counts for both', () => {
      const vGar = { id: 'v_t556_gar', cropId: 'garlic', name: 'Test Music', supplier: 'Fedco Seeds', active: true };
      const vTul = { id: 'v_t556_tul', cropId: 'tulip', name: 'Test Apeldoorn', supplier: 'Made-up Bulb & Plant', active: true };
      const pGar = { id: 'p_t556_gar', cropId: 'garlic', varietyId: vGar.id, bedId: bed128.id, date: `${year}-04-10`, ft: 20, inRow: 6, rowsPerBed: 1 };
      const pTul = { id: 'p_t556_tul', cropId: 'tulip', varietyId: vTul.id, bedId: bed128.id, date: `${year}-04-10`, ft: 20, inRow: 4, rowsPerBed: 1 };
      const ctxG = mkCtx('gt', `${year}-03-01`);
      let invG = SL.addLot(SL.emptyInventory(), { key: 'v:' + vGar.id, unit: 'seeds', quantity: 50, status: 'usable' }, ctxG);
      invG = SL.addLot(invG, { key: 'v:' + vTul.id, unit: 'seeds', quantity: 80, status: 'usable' }, ctxG);
      const plG = {
        ...basePotPlan,
        varieties: [...basePotPlan.varieties, vGar, vTul],
        plantings: [...basePotPlan.plantings, pGar, pTul],
        seedInventory: invG
      };
      const eG = E.create(plG, Lib);
      const reqG = SL.required(eG, { today: `${year - 1}-11-19` });
      const rowG = reqG.rows.find(r => r.variety && r.variety.id === vGar.id);
      const rowT = reqG.rows.find(r => r.variety && r.variety.id === vTul.id);
      const stG = SL.stock(invG);
      const odd = SL.unlisted(invG, plG, new Map([['v:' + vGar.id, 'cloves'], ['v:' + vTul.id, 'bulbs']]));
      const ok = !!rowG && rowG.unit === 'cloves' && rowG.toSow === 40 && SL.stockUnit('cloves') === 'seeds'
        && !!rowT && rowT.unit === 'bulbs' && rowT.toSow === 60 && SL.stockUnit('bulbs') === 'seeds'
        && (stG['v:' + vGar.id + '|seeds'] || {}).onHand === 50
        && (stG['v:' + vTul.id + '|seeds'] || {}).onHand === 80
        && odd.length === 0;
      return [ok, { rowG: rowG && [rowG.unit, rowG.toSow], rowT: rowT && [rowT.unit, rowT.toSow], odd: odd.length }];
    });

    tryCase('a potato crop the grower set to another material stays as set; editing other crop fields still inherits seed pieces', () => {
      const asSeedPlan = { ...basePotPlan, crops: [...(basePotPlan.crops || []).filter(c => c.id !== 'potato'), { id: 'potato', plantingMaterial: 'seed' }] };
      const asPlantPlan = { ...basePotPlan, crops: [...(basePotPlan.crops || []).filter(c => c.id !== 'potato'), { id: 'potato', plantingMaterial: 'plant' }] };
      const otherEditPlan = { ...basePotPlan, crops: [...(basePotPlan.crops || []).filter(c => c.id !== 'potato'), { id: 'potato', price: 3.5 }] };
      const rSeed = SL.required(E.create(asSeedPlan, Lib), { today: `${year - 1}-11-19` }).rows.find(r => r.variety && r.variety.id === vPot.id);
      const ePlant = E.create(asPlantPlan, Lib);
      const rPlant = SL.required(ePlant, { today: `${year - 1}-11-19` }).rows.find(r => r.variety && r.variety.id === vPot.id);
      const rOther = SL.required(E.create(otherEditPlan, Lib), { today: `${year - 1}-11-19` }).rows.find(r => r.variety && r.variety.id === vPot.id);
      const ok = !!rSeed && rSeed.unit === 'seeds' && rSeed.toSow === Math.ceil(128 / 0.85)
        && !!rPlant && rPlant.unit === 'plants' && ePlant.calc(p128).boughtIn === true
        && !!rOther && rOther.unit === 'pieces' && rOther.toSow === 128;
      return [ok, { seed: rSeed && [rSeed.unit, rSeed.toSow], plant: rPlant && [rPlant.unit, rPlant.toSow], other: rOther && [rOther.unit, rOther.toSow] }];
    });

    tryCase('older plan potato stock and orders in seeds count once with nothing typed again: not short, not doubled, not orphaned, across backup and compact', () => {
      const ctxO = mkCtx('old', `${year}-03-01`);
      let inv = SL.addLot(SL.emptyInventory(), { key: 'v:' + vPot.id, unit: 'seeds', quantity: 200, status: 'usable', year: year - 1 }, ctxO);
      inv = SL.addLot(inv, { key: 'v:' + vPot.id, unit: 'seeds', quantity: 50, status: 'ordered', year }, ctxO);
      const orderLot = inv.lots.find(l => l.status === 'ordered');
      const fullPlan = { ...basePotPlan, seedInventory: inv };
      const backupRound = IO.split(JSON.parse(JSON.stringify(IO.join(fullPlan, {})))).core;
      const compactRound = IO.unpack(JSON.parse(JSON.stringify(IO.pack(fullPlan))));
      compactRound.seedInventory = deep(inv);

      for (const pl of [fullPlan, backupRound, compactRound]) {
        const e = E.create(pl, Lib);
        const row = SL.required(e, { today: `${year - 1}-11-19` }).rows.find(r => r.variety && r.variety.id === vPot.id);
        const su = SL.stockUnit(row.unit);
        const st = SL.stock(pl.seedInventory)['v:' + vPot.id + '|' + su] || { onHand: 0, onOrder: 0, lots: 0 };
        const short = Math.max(0, Math.ceil(row.toSow - st.onHand - st.onOrder));
        const oddDisplay = SL.unlisted(pl.seedInventory, pl, new Map([['v:' + vPot.id, row.unit]]));
        const oddStock = SL.unlisted(pl.seedInventory, pl, new Map([['v:' + vPot.id, su]]));
        if (!(row.unit === 'pieces' && su === 'seeds' && st.onHand === 200 && st.onOrder === 50 && st.lots === 2 && short === 0 && oddDisplay.length === 0 && oddStock.length === 0)) {
          return [false, { row: [row.unit, row.toSow], su, st, short, oddDisplay: oddDisplay.length, oddStock: oddStock.length }];
        }
      }

      // Recounting via setOnHand with display unit updates the existing seeds lot instead of duplicating it
      const recounted = SL.setOnHand(inv, 'v:' + vPot.id, 'pieces', 175, ctxO);
      const usableAfter = SL.lotsFor(recounted, 'v:' + vPot.id).filter(l => l.life === 'usable' && l.usable === true);
      const stRecount = SL.stock(recounted)['v:' + vPot.id + '|seeds'];

      // Receiving the older seeds order turns it into on-hand seed pieces
      const received = SL.receiveLot(inv, orderLot.id, ctxO);
      const stRecv = SL.stock(received)['v:' + vPot.id + '|seeds'];

      // lotsToUse, recordSowing and takeBackSowing draw and return exact pieces against the older seeds lot
      const foundLots = SL.lotsToUse(inv, 'v:' + vPot.id, 'pieces');
      const eNow = E.create(fullPlan, Lib);
      const rec = SL.recordSowing(eNow, inv, p128, { date: potDay }, mkCtx('rec', `${year}-05-01`));
      const stAfterUse = SL.stock(rec.inventory)['v:' + vPot.id + '|seeds'];
      const back = SL.takeBackSowing(E.create({ ...put(fullPlan, rec.planting), seedInventory: rec.inventory }, Lib), rec.inventory, rec.planting, mkCtx('bk', `${year}-05-02`));
      const stAfterBack = SL.stock(back.inventory)['v:' + vPot.id + '|seeds'];

      const ok = usableAfter.length === 1 && stRecount.onHand === 175
        && stRecv.onHand === 250 && stRecv.onOrder === 0
        && foundLots.length === 1 && foundLots[0].quantity === 200
        && rec.unit === 'pieces' && rec.stockUnit === 'seeds' && rec.quantity === 128 && stAfterUse.onHand === 72
        && back.returned === 128 && stAfterBack.onHand === 200;
      return [ok, { usableAfter: usableAfter.length, stRecount, stRecv, found: foundLots.length, used: rec.quantity, afterUse: stAfterUse, afterBack: stAfterBack }];
    });

    tryCase('no pounds invented for seed pieces: seed packs and seedsPerLb are ignored, order sheet and text say seed pieces, buyLot still rounds', () => {
      const eNow = E.create(basePotPlan, Lib);
      const row = SL.required(eNow, { today: `${year - 1}-11-19` }).rows.find(r => r.variety && r.variety.id === vPot.id);
      const noLot = SL.toCover(128, 'pieces', vPot);
      const withLot = SL.toCover(128, 'pieces', { ...vPot, buyLot: 25 });
      const sheet = SL.orderSheet([{ ...row, short: row.toSow, onHand: 0, onOrder: 0 }], (a, u, v) => SL.toCover(a, u, v));
      const grp = sheet.groups.find(g => g.lines.some(l => l.variety.id === vPot.id));
      const line = grp && grp.lines.find(l => l.variety.id === vPot.id);
      const text = SL.orderText(sheet, { farm: 'Farm', year });
      const csv = SL.orderCsv(sheet);
      const ok = noLot === null
        && !!withLot && withLot.how === 'lots' && withLot.total === 150 && withLot.text === '6 × 25 seed pieces'
        && !!line && line.unit === 'pieces' && line.amount === 128 && line.buy === 128 && line.sized === false
        && /Test Yukon: 128 seed pieces/.test(text) && !/\blb\b/.test(text)
        && /,128,pieces,/.test(csv);
      return [ok, { noLot, withLot, line: line && [line.unit, line.amount, line.buy], text }];
    });

    tryCase('a potato planting already recorded by the older build in seeds keeps its recorded count and takes back cleanly', () => {
      const oldLib = {
        ...Lib,
        crops: Lib.crops.map(c => {
          if (!['potato', 'garlic', 'tulip'].includes(c.id)) return c;
          const copyCrop = { ...c };
          delete copyCrop.plantingMaterial;
          return copyCrop;
        })
      };
      const ctx0 = mkCtx('oldrec', `${year}-05-01`);
      const inv0 = SL.addLot(SL.emptyInventory(), { key: 'v:' + vPot.id, unit: 'seeds', quantity: 200, status: 'usable' }, ctx0);
      const oldEng = E.create({ ...basePotPlan, seedInventory: inv0 }, oldLib);
      const oldRec = SL.recordSowing(oldEng, inv0, p128, { date: potDay }, ctx0);
      const planAfterOld = { ...put(basePotPlan, oldRec.planting), seedInventory: oldRec.inventory };
      const newEng = E.create(planAfterOld, Lib);
      const usedPieces = SL.seedUsed(oldRec.planting, 'pieces');
      const usedSeeds = SL.seedUsed(oldRec.planting, 'seeds');
      const row = SL.required(newEng, { today: `${year}-05-02` }).rows.find(r => r.variety && r.variety.id === vPot.id);
      const back = SL.takeBackSowing(newEng, planAfterOld.seedInventory, oldRec.planting, mkCtx('newbk', `${year}-05-03`));
      const stBack = SL.stock(back.inventory)['v:' + vPot.id + '|seeds'];
      const oldWant = Math.ceil(128 / 0.85);
      const ok = oldRec.quantity === oldWant
        && usedPieces === oldWant && usedSeeds === oldWant
        && !!row && row.unit === 'pieces' && row.toSow === 0 && row.total === oldWant && row.planned === 128
        && back.returned === oldWant && stBack.onHand === 200;
      return [ok, { oldWant, usedPieces, usedSeeds, row: row && [row.unit, row.toSow, row.total, row.planned], stBack }];
    });

    tryCase('older and newer devices join cleanly: older stock/orders count once, concurrent recordings never double-draw, and separate plantings both stand', () => {
      const oldLib = {
        ...Lib,
        crops: Lib.crops.map(c => {
          if (!['potato', 'garlic', 'tulip'].includes(c.id)) return c;
          const copyCrop = { ...c };
          delete copyCrop.plantingMaterial;
          return copyCrop;
        })
      };
      const p128b = { ...p128, id: 'p_t556_128b', date: `${year}-05-15` };
      const ctxInit = mkCtx('j0', `${year}-03-01`);
      let startInv = SL.addLot(SL.emptyInventory(), { key: 'v:' + vPot.id, unit: 'seeds', quantity: 200, status: 'usable', year: year - 1 }, ctxInit);
      startInv = SL.addLot(startInv, { key: 'v:' + vPot.id, unit: 'seeds', quantity: 50, status: 'ordered', year }, ctxInit);
      const lotHId = startInv.lots[0].id;
      const lotOId = startInv.lots[1].id;
      const startPlan = { ...basePotPlan, plantings: [...basePotPlan.plantings, p128b], seedInventory: startInv };

      // Case A: older device receives the 50-seed order while newer device records p128 (128 pieces)
      const oldRecvPlan = { ...deep(startPlan), seedInventory: SL.receiveLot(startInv, lotOId, mkCtx('jo', `${year}-04-21`)) };
      const newRecA = SL.recordSowing(E.create(startPlan, Lib), startInv, p128, { date: potDay }, mkCtx('jn', `${year}-04-21`));
      const newRecPlan = { ...put(deep(startPlan), newRecA.planting), seedInventory: newRecA.inventory };
      for (const [mine, theirs] of [[newRecPlan, oldRecvPlan], [oldRecvPlan, newRecPlan]]) {
        const res = M.merge(startPlan, mine, theirs);
        const st = SL.stock(res.plan.seedInventory)['v:' + vPot.id + '|seeds'];
        const eJ = E.create(res.plan, Lib);
        const row = SL.required(eJ, { today: `${year}-04-22` }).rows.find(r => r.variety && r.variety.id === vPot.id);
        const odd = SL.unlisted(res.plan.seedInventory, res.plan, new Map([['v:' + vPot.id, row.unit]]));
        if (!res.ok || res.report.items.length !== 0 || st.onHand !== 122 || st.onOrder !== 0 || row.unit !== 'pieces' || row.toSow !== 128 || odd.length !== 0) {
          return [false, { case: 'A', ok: res.ok, items: res.report.items, st, row: row && [row.unit, row.toSow], odd: odd.length }];
        }
      }

      // Case B: both devices record the SAME planting offline (older draws 151, newer draws 128) — draws once, never 279
      const oldRecSame = SL.recordSowing(E.create(startPlan, oldLib), startInv, p128, { date: potDay }, mkCtx('jos', `${year}-04-21`));
      const oldSamePlan = { ...put(deep(startPlan), oldRecSame.planting), seedInventory: oldRecSame.inventory };
      const oldWant = Math.ceil(128 / 0.85);
      for (const [mine, theirs, wantQty] of [[oldSamePlan, newRecPlan, 128], [newRecPlan, oldSamePlan, oldWant]]) {
        const res = M.merge(startPlan, mine, theirs);
        const lotH = res.plan.seedInventory.lots.find(l => l.id === lotHId);
        const pJoined = res.plan.plantings.find(x => x.id === p128.id);
        const eJ = E.create(res.plan, Lib);
        const back = SL.takeBackSowing(eJ, res.plan.seedInventory, pJoined, mkCtx('jbk', `${year}-04-23`));
        const restoredH = back.inventory.lots.find(l => l.id === lotHId);
        if (!res.ok || lotH.quantity !== 200 - wantQty || SL.seedUsed(pJoined, 'pieces') !== wantQty || restoredH.quantity !== 200) {
          return [false, { case: 'B', ok: res.ok, wantQty, lotH: lotH && lotH.quantity, used: SL.seedUsed(pJoined, 'pieces'), restored: restoredH && restoredH.quantity }];
        }
      }

      // Case C: older device records p128 (151) while newer device records p128b (128) against a 300-seed lot — both stand
      const inv300 = SL.addLot(SL.emptyInventory(), { key: 'v:' + vPot.id, unit: 'seeds', quantity: 300, status: 'usable' }, mkCtx('j3', `${year}-03-01`));
      const start300 = { ...basePotPlan, plantings: [...basePotPlan.plantings, p128b], seedInventory: inv300 };
      const oldRecC = SL.recordSowing(E.create(start300, oldLib), inv300, p128, { date: potDay }, mkCtx('joc', `${year}-05-16`));
      const newRecC = SL.recordSowing(E.create(start300, Lib), inv300, p128b, { date: `${year}-05-15` }, mkCtx('jnc', `${year}-05-16`));
      const pOldC = { ...put(deep(start300), oldRecC.planting), seedInventory: oldRecC.inventory };
      const pNewC = { ...put(deep(start300), newRecC.planting), seedInventory: newRecC.inventory };
      for (const [mine, theirs] of [[pNewC, pOldC], [pOldC, pNewC]]) {
        const res = M.merge(start300, mine, theirs);
        const st = SL.stock(res.plan.seedInventory)['v:' + vPot.id + '|seeds'];
        const row = SL.required(E.create(res.plan, Lib), { today: `${year}-05-17` }).rows.find(r => r.variety && r.variety.id === vPot.id);
        if (!res.ok || st.onHand !== 300 - oldWant - 128 || row.toSow !== 0 || row.total !== oldWant + 128) {
          return [false, { case: 'C', ok: res.ok, st, row: row && [row.toSow, row.total] }];
        }
      }
      // Case D: older device adds new potato stock (150) and order (120) in seeds while newer device adds p128b (256 pieces total)
      const emptyStart = { ...basePotPlan, seedInventory: SL.emptyInventory() };
      let oldAddedInv = SL.addLot(SL.emptyInventory(), { key: 'v:' + vPot.id, unit: 'seeds', quantity: 150, status: 'usable', year }, mkCtx('jd1', `${year}-03-10`));
      oldAddedInv = SL.addLot(oldAddedInv, { key: 'v:' + vPot.id, unit: 'seeds', quantity: 120, status: 'ordered', year }, mkCtx('jd2', `${year}-03-10`));
      const oldAddedPlan = { ...deep(emptyStart), seedInventory: oldAddedInv };
      const newAddedPlan = { ...deep(emptyStart), plantings: [...deep(emptyStart.plantings), p128b] };
      for (const [mine, theirs] of [[newAddedPlan, oldAddedPlan], [oldAddedPlan, newAddedPlan]]) {
        const res = M.merge(emptyStart, mine, theirs);
        const st = SL.stock(res.plan.seedInventory)['v:' + vPot.id + '|seeds'];
        const row = SL.required(E.create(res.plan, Lib), { today: `${year}-03-11` }).rows.find(r => r.variety && r.variety.id === vPot.id);
        const short = Math.max(0, Math.ceil(row.toSow - st.onHand - st.onOrder));
        const odd = SL.unlisted(res.plan.seedInventory, res.plan, new Map([['v:' + vPot.id, row.unit]]));
        if (!res.ok || res.report.items.length !== 0 || st.onHand !== 150 || st.onOrder !== 120 || row.unit !== 'pieces' || row.toSow !== 256 || short !== 0 || odd.length !== 0) {
          return [false, { case: 'D', ok: res.ok, items: res.report.items, st, row: row && [row.unit, row.toSow], short, odd: odd.length }];
        }
      }
      return [true];
    });
  }
}

// ── the comparisons with the build before leave out what N2 changes, and only that ──
tryCase('the plantings left out of the comparisons with the build before are exactly those bought in', () => {
  const ids = new Set(Held.bought(eng, plan)), want = plan.plantings.filter(p => { const r = eng.calc(p); return r && r.boughtIn; }).map(p => p.id);
  const held = Held.held(E, Lib, plan, { startedFrom: undefined }), kept = Held.held(E, Lib, plan, eng);
  return [ids.size === want.length && want.every(id => ids.has(id)) && held.plantings.length === plan.plantings.length - ids.size && kept === plan, [ids.size, want.length]];
});

// ── 6. #662: potatoes (pieces), garlic (cloves), and tulips (bulbs) count without seed germination markup ──
const Sowing = req('sowing.js');
tryCase('potato (piece) counts exact pieces in bulbs with zero seeds, planted startFixed, and identical planned dates', () => {
  const potatoes = plan.plantings.filter(p => p.cropId === 'potato' && live(p));
  const ok = potatoes.length > 0 && potatoes.every(p => {
    const r = eng.calc(p);
    const sw = SL.sowing(eng, p);
    return r && r.bulbs === Math.ceil(r.plants) && r.seeds === 0 && r.seedG === 0 && r.cells === 0 && r.trays === 0 && r.sow === null && !r.sowing && !r.boughtIn && sw && sw.unit === 'pieces' && sw.amount === r.bulbs;
  });
  const fixedOk = eng.startFixed(eng.crop('potato')) === 'planted';
  const lowGerm = E.create({ ...plan, settings: { ...plan.settings, germ: 50 } }, Lib);
  const germOk = potatoes.every(p => lowGerm.calc(lowGerm.planting(p.id)).bulbs === eng.calc(p).bulbs && lowGerm.calc(lowGerm.planting(p.id)).seeds === 0);
  let datesOk = true;
  if (process.argv[4]) {
    const E0 = require(path.join(process.argv[4], 'engine.js'));
    const o0 = E0.create(plan, Lib);
    datesOk = potatoes.every(p => {
      const a = eng.calc(p);
      const b = o0.calc(p);
      return D(a.field) === D(b.field) && D(a.first) === D(b.first) && D(a.last) === D(b.last) && D(a.sow) === D(b.sow);
    });
  }
  return [ok && fixedOk && germOk && datesOk, { ok, fixedOk, germOk, datesOk }];
});

tryCase('garlic (60 cloves) and tulip (210 bulbs, plantingMaterial only) count exact units with zero germination markup', () => {
  const soil = plan.beds.find(b => eng.isSoilBed(b) && b.active !== false && eng.gardenOf(b).active !== false);
  const garlicCrop = eng.crop('garlic');
  const libTulip = Lib.crops.find(c => c.id === 'tulip');
  const testBed = { ...soil, id: 'mat-test-bed', bed: 'MatTest', w: 2.5, l: 100 };
  const tulipCrop = { ...libTulip, id: 'tulip_mat_only', material: undefined, plantingMaterial: 'bulb' };
  const gp = { id: 'mat-garlic-60', bedId: testBed.id, cropId: 'garlic', date: `${year}-04-15`, ft: (20 * garlicCrop.inRow) / 12 };
  const tp = { id: 'mat-tulip-210', bedId: testBed.id, cropId: tulipCrop.id, date: `${year}-04-15`, ft: (30 * tulipCrop.inRow) / 12 };
  const modPlan = {
    ...plan,
    settings: { ...plan.settings, germ: 50 },
    beds: [...plan.beds, testBed],
    crops: [...(plan.crops || []).filter(c => c.id !== tulipCrop.id), tulipCrop],
    plantings: [...plan.plantings, gp, tp],
  };
  const e = E.create(modPlan, Lib);
  const rg = e.calc(e.planting(gp.id));
  const rt = e.calc(e.planting(tp.id));
  const sg = SL.sowing(e, e.planting(gp.id));
  const st = SL.sowing(e, e.planting(tp.id));
  const ok = rg && rt
    && rg.plants === 60 && rg.bulbs === 60 && rg.seeds === 0 && rg.seedG === 0 && rg.cells === 0 && rg.trays === 0 && !rg.sowing
    && rt.plants === 210 && rt.bulbs === 210 && rt.seeds === 0 && rt.seedG === 0 && rt.cells === 0 && rt.trays === 0 && !rt.sowing
    && e.startFixed(e.crop('garlic')) === 'planted' && e.startFixed(tulipCrop) === 'planted'
    && sg && sg.unit === 'cloves' && sg.amount === 60
    && st && st.unit === 'bulbs' && st.amount === 210;
  return [ok, { rg: rg && [rg.plants, rg.bulbs, rg.seeds], rt: rt && [rt.plants, rt.bulbs, rt.seeds], sg: sg && [sg.unit, sg.amount], st: st && [st.unit, st.amount] }];
});

tryCase('a TP crop with bulb, clove or piece plantingMaterial gets no nursery sowingPlan and established pieces count 0', () => {
  const soil = plan.beds.find(b => eng.isSoilBed(b) && b.active !== false && eng.gardenOf(b).active !== false);
  const baseCrop = eng.crop('potato');
  const tpPiece = { ...baseCrop, id: 'tp-piece-test', name: 'TP Piece', method: 'TP', gh: 4, material: undefined, plantingMaterial: 'piece' };
  const p = { id: 'mat-tp-piece', bedId: soil.id, cropId: tpPiece.id, date: `${year}-05-01`, ft: 10 };
  const pe = { id: 'mat-est-potato', bedId: soil.id, cropId: 'potato', date: `${year}-05-01`, ft: 10, established: true };
  const e = E.create({ ...plan, crops: [...(plan.crops || []), tpPiece], plantings: [...plan.plantings, p, pe] }, Lib);
  const r = e.calc(e.planting(p.id));
  const re = e.calc(e.planting(pe.id));
  const sp = Sowing.sowingPlan({ crop: tpPiece, planting: p, plants: r.plants, settings: plan.settings, nursery: plan.nursery });
  const ok = sp === null && r.bulbs === Math.ceil(r.plants) && r.seeds === 0 && r.cells === 0 && r.trays === 0 && r.sow === null && !r.sowing && e.startFixed(tpPiece) === 'planted'
    && re.bulbs === 0 && re.seeds === 0;
  return [ok, { sp, bulbs: r.bulbs, seeds: r.seeds, re: [re.bulbs, re.seeds] }];
});

tryCase('legacy material bulb counts bulbs when plantingMaterial is absent, and counts seeds when plantingMaterial is set to seed', () => {
  const soil = plan.beds.find(b => eng.isSoilBed(b) && b.active !== false && eng.gardenOf(b).active !== false);
  const libTulip = Lib.crops.find(c => c.id === 'tulip');
  const legacyBulb = { ...libTulip, id: 'legacy-bulb-only', material: 'bulb', plantingMaterial: undefined };
  const overriddenSeed = { ...libTulip, id: 'legacy-bulb-to-seed', material: 'bulb', plantingMaterial: 'seed' };
  const pBulb = { id: 'mat-leg-bulb', bedId: soil.id, cropId: legacyBulb.id, date: `${year}-05-01`, ft: 10 };
  const pSeed = { id: 'mat-leg-seed', bedId: soil.id, cropId: overriddenSeed.id, date: `${year}-05-01`, ft: 10 };
  const e = E.create({ ...plan, settings: { ...plan.settings, germ: 50 }, crops: [...(plan.crops || []), legacyBulb, overriddenSeed], plantings: [...plan.plantings, pBulb, pSeed] }, Lib);
  const rb = e.calc(e.planting(pBulb.id));
  const rs = e.calc(e.planting(pSeed.id));
  const ok = rb && rs
    && rb.bulbs === Math.ceil(rb.plants) && rb.seeds === 0 && e.startFixed(legacyBulb) === 'planted'
    && rs.bulbs === 0 && rs.seeds === Math.ceil(rs.plants / 0.5) && e.startFixed(overriddenSeed) === 'sown';
  return [ok, { rb: rb && [rb.plants, rb.bulbs, rb.seeds], rs: rs && [rs.plants, rs.bulbs, rs.seeds] }];
});

tryCase('material_held.cjs normalizes only pre-#662 non-seed calc bugs and leaves seed crops and current builds untouched', () => {
  const MatHeld = require('./material_held.cjs');
  const potato = plan.plantings.find(p => p.cropId === 'potato' && live(p));
  const seedP = plan.plantings.find(p => live(p) && eng.calc(p).seeds > 0);
  const fakeOld = { startFixed: c => (c.plantingMaterial === 'bulb' ? 'planted' : 'sown') };
  const rPot = eng.calc(potato);
  const rSeed = eng.calc(seedP);
  const oldPotRaw = { ...rPot, bulbs: 0, seeds: 128 };
  const normPot = MatHeld.normalizeOld(fakeOld, potato, oldPotRaw);
  const normSeed = MatHeld.normalizeOld(fakeOld, seedP, rSeed);
  const normCurrent = MatHeld.normalizeOld(eng, potato, oldPotRaw);
  const ok = !MatHeld.knows(fakeOld) && MatHeld.knows(eng)
    && normPot.bulbs === Math.ceil(rPot.plants) && normPot.seeds === 0
    && normSeed === rSeed
    && normCurrent === oldPotRaw;
  return [ok, { normPot: [normPot.bulbs, normPot.seeds], normSeedSame: normSeed === rSeed, normCurrentSame: normCurrent === oldPotRaw }];
});
finished = true;
