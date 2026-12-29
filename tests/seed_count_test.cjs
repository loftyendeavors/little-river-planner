'use strict';
// Counting the seed (#1261, js/seedlib.js "counting the seed"), without a browser, on the made-up farm: what a picture and a typed
// amount save, what is remembered, whether there is enough, and two devices joined.
// usage: node seed_count_test.cjs <app-dir> <plan.json: a backup's> <inventory.json>
const path = require('path'), fs = require('fs'), assert = require('assert');
const [APP, PLAN, STOCK] = process.argv.slice(2);
global.window = global;
const E = require(path.join(APP, 'js/engine.js')), IO = require(path.join(APP, 'js/planio.js'));
const L = require(path.join(APP, 'js/library.js')), Lib = global.LRFLibrary || L;
const SL = require(path.join(APP, 'js/seedlib.js')), M = require(path.join(APP, 'js/merge.js'));
const clone = x => JSON.parse(JSON.stringify(x)), same = assert.deepStrictEqual;
const FARM = { ...IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core, seedInventory: JSON.parse(fs.readFileSync(STOCK, 'utf8')) };
const EMPTY = { ...FARM, seedInventory: SL.emptyInventory() }, YEAR = 2027, TODAY = '2026-12-28';
const details = [];
let passed = 0;
const test = (name, run) => { try { run(); passed++; } catch (e) { details.push({ name, error: String(e.message).slice(0, 700) }); } };
let tick = 0;
/** One device: its own clock and ids. */
const device = (name, hour) => () => ({ now: `2026-12-28T${hour}:${String(++tick % 60).padStart(2, '0')}:00.000Z`, uid: () => `${name}-${++tick}`, year: YEAR, name: '' });
const phone = device('phone', '14'), laptop = device('laptop', '15');
const engine = plan => E.create(plan, Lib);
const listOf = plan => SL.countList(engine(plan), plan.seedInventory, { today: TODAY, year: YEAR });
const withStock = (plan, inv) => ({ ...plan, seedInventory: inv });
const row = (plan, key) => listOf(plan).rows.find(r => r.key === key);
const lotOf = (plan, id) => plan.seedInventory.lots.find(l => l.id === id);
/** A plan with one lot in it, of a variety the farm still sows. */
function one(lot, plan = EMPTY) {
  const v = listOf(EMPTY).rows.find(r => r.unit === (lot.unit || 'seeds'));
  const inv = SL.addLot(plan.seedInventory, { key: v.stockKey, unit: 'seeds', status: 'usable', year: 2026, ...lot }, phone()), made = inv.lots[inv.lots.length - 1];
  Object.assign(made, lot.bought || {});
  return { plan: withStock(plan, inv), id: made.id, stockKey: v.stockKey, toSow: v.toSow };
}
const worth = (packet, levels = SL.COUNT_LEVELS) => levels.map(f => SL.packetsHold(packet, f));

test('a picture saves its share of a full packet, rounded down to a whole seed', () => {
  const { plan, id } = one({ quantity: 40, bought: { packSize: 250, packs: 1 } });
  same(worth(row(plan, id).packet), [250, 187, 125, 62, 0]);
});
test('a lot in grams shows grams', () => same(worth({ size: 113.4, unit: 'g' }), [113, 85, 56, 28, 0]));
test('with no packet size, a full packet is what was bought, else what was first entered, whatever is left now', () => {
  const bought = one({ quantity: 40, bought: { purchasedQuantity: 500, packs: 2 } });
  same(row(bought.plan, bought.id).packet.size, 250);
  const typed = one({ quantity: 200 }), half = withStock(typed.plan, SL.countLot(typed.plan.seedInventory, typed.id, { quantity: 100 }, phone()));
  same([row(typed.plan, typed.id).packet.size, row(half, typed.id).packet.size], [200, 200]);
});
test('typed: a number, a part of a packet, packets and a part, and a weight by that packet’s own figure', () => {
  const packet = { size: 15000, packs: 1, grams: 56.7, rate: 15000 / 56.7, unit: 'seeds' }, snack = { size: 50, packs: 2, rate: null, unit: 'seeds' };
  same(['130', '1,300', '1/2', '3/4', '½', '0'].map(t => SL.readLeft(t, packet).quantity), [130, 1300, 7500, 11250, 7500, 0]);
  same(['1 1/2', '1½'].map(t => SL.readLeft(t, snack).quantity), [75, 75]);
  same(SL.readLeft('18 g', packet), { quantity: 4761, about: true });
  for (const bad of ['', '12.5', '-3', 'half', '1/0', '18 g']) assert.throws(() => SL.readLeft(bad, snack), Error, bad);
  same(SL.readLeft('18 g', { size: 113, unit: 'g' }), { quantity: 18, about: false });
});
test('Turkish Delight: a packet of 250, 195 to sow, half full: 125, and 70 short', () => {
  const { plan, id, toSow } = one({ quantity: 250, bought: { packSize: 250, packs: 1 } });
  const after = withStock(plan, SL.countLot(plan.seedInventory, id, { quantity: SL.packetsHold(row(plan, id).packet, 0.5) }, phone())), r = row(after, id);
  same([r.lot.quantity, r.counted, r.short], [125, true, Math.max(0, toSow - 125)]);
});
test('Cucumber Snack: 2 packets of 50, one unopened and one half: 75 in the one lot', () => {
  const { plan, id } = one({ quantity: 100, bought: { packSize: 50, packs: 2 } }), r = row(plan, id);
  const after = withStock(plan, SL.countLot(plan.seedInventory, id, { quantity: SL.packetsHold(r.packet, 1.5) }, phone()));
  same([lotOf(after, id).quantity, after.seedInventory.lots.length], [75, 1]);
});
test('Cannes Mix: nothing entered, a packet of 1,000 half full: a new lot of 500, its year asked and none made up', () => {
  const r = listOf(EMPTY).rows[0];
  const after = withStock(EMPTY, SL.countAdd(EMPTY.seedInventory, { key: r.stockKey, unit: r.unit, quantity: 500, packSize: 1000 }, phone())), lot = after.seedInventory.lots[0];
  same([lot.quantity, lot.packSize, lot.year, row(after, lot.id).asksYear, row(after, lot.id).counted], [500, 1000, null, true, false]);
  const told = withStock(after, SL.countLot(after.seedInventory, lot.id, { noYear: true }, phone()));
  same([row(told, lot.id).lot.year, row(told, lot.id).counted], [null, true]);
});
test('the list: every lot of seed on hand and every variety still to sow with none; no plants, no orders; crops A to Z', () => {
  const { rows } = listOf(FARM), lots = FARM.seedInventory.lots, names = rows.map(r => r.crop.name), eng = engine(FARM);
  const left = lots.filter(l => l.usable && l.unit !== 'plants' && !rows.some(r => r.key === l.id)).map(l => eng.crop(eng.variety(l.key.slice(2)).cropId));
  assert(left.length === 1 && left.every(c => c.material === 'bulb' || (c.plantingMaterial && c.plantingMaterial !== 'seed')), JSON.stringify(left.map(c => c.name)));
  assert(rows.some(r => !r.lot) && rows.filter(r => !r.lot).every(r => r.toSow > 0 && !lots.some(l => l.usable && l.key === r.stockKey)));
  same(names, names.slice().sort((a, b) => a.localeCompare(b)));
  const plugs = one({ quantity: 72 }); lotOf(plugs.plan, plugs.id).unit = 'plants';
  same(row(plugs.plan, plugs.id), undefined);   // plugs bought in for a crop that is also sown
});
test('counted is remembered where the figure did not change and where nothing is entered, and a new count begins at zero with the log kept', () => {
  const lot = listOf(FARM).rows.find(r => r.lot && r.lot.year), none = listOf(FARM).rows.find(r => !r.lot);
  let inv = SL.countLot(FARM.seedInventory, lot.key, { quantity: lot.lot.quantity }, phone());
  inv = SL.countNone(inv, none.key, phone());
  const now = listOf(withStock(FARM, inv));
  same(now.rows.filter(r => r.counted).map(r => r.key).sort(), [lot.key, none.key].sort());
  const next = SL.countAgain(inv, phone());
  same([listOf(withStock(FARM, next)).counted, next.adjustments.length, Object.keys(next.counts)], [0, inv.adjustments.length, ['2027-1', '2027-2']]);
});
test('enough is not said while another packet of the variety is not counted, and then it adds them up', () => {
  const a = one({ quantity: 9e6 }), b = one({ quantity: 5 }, a.plan), half = withStock(b.plan, SL.countLot(b.plan.seedInventory, a.id, { quantity: 9e6 }, phone()));
  same([row(half, a.id).open, row(half, a.id).short], [1, null]);
  const both = withStock(half, SL.countLot(half.seedInventory, b.id, { quantity: 4 }, phone()));
  same([row(both, a.id).open, row(both, a.id).short, row(both, a.id).have], [0, 0, 9e6 + 4]);
});
test('at the end: short now and before the count, soonest first, and seed on order is not short', () => {
  const { plan, id, stockKey, toSow } = one({ quantity: 9e6 }), empty = withStock(plan, SL.countLot(plan.seedInventory, id, { quantity: 0 }, phone()));
  const said = SL.countShort(listOf(empty)), days = said.now.map(r => +r.first);
  same([said.now.length - said.before, said.now.some(r => r.stockKey === stockKey)], [1, true]);
  same(days, days.slice().sort((a, b) => a - b));
  const coming = withStock(empty, SL.addLot(empty.seedInventory, { key: stockKey, unit: 'seeds', quantity: toSow, status: 'ordered' }, phone()));
  assert(!SL.countShort(listOf(coming)).now.some(r => r.stockKey === stockKey));
});
test('a sowing that is due and not ticked is said on its row', () => {
  const eng = engine(FARM), first = SL.countList(eng, FARM.seedInventory, { today: '2027-01-10', year: YEAR }).rows.filter(r => r.first).sort((a, b) => a.first - b.first)[0], due = first.first;
  const on = d => SL.countList(eng, FARM.seedInventory, { today: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, year: YEAR }).rows.find(r => r.key === first.key);
  same([on(new Date(due.getFullYear(), due.getMonth(), due.getDate() - 1)).late.length, on(due).late.length > 0], [0, true]);
});

test('a year alone counts nothing, and "Can’t tell" takes a wrong year off', () => {
  const { plan, id } = one({ quantity: 250, year: null }), dated = withStock(plan, SL.countLot(plan.seedInventory, id, { year: 2025 }, phone()));
  same([lotOf(dated, id).year, row(dated, id).counted, dated.seedInventory.counts], [2025, false, undefined]);
  assert.throws(() => SL.countLot(plan.seedInventory, id, { noYear: true }, phone()));
  const told = withStock(dated, SL.countLot(SL.countLot(dated.seedInventory, id, { quantity: 125 }, phone()), id, { noYear: true }, phone()));
  same([lotOf(told, id).year, row(told, id).counted, row(told, id).asksYear], [null, true, false]);
});
test('a lot refiled from grams to seeds has its full packet in seeds, however much of it was left that day', () => {
  for (const [bought, left] of [[{ packSize: 500 }, 500], [{ packSize: 500, packLabel: '500 g' }, 250], [{ purchasedQuantity: 1000, packs: 2 }, 250], [{}, 250]]) {
    const { plan, id } = one({ quantity: 500, bought });
    lotOf(plan, id).unit = 'g';
    let inv = left < 500 ? SL.updateLot(plan.seedInventory, id, { quantity: left }, 'count', phone()) : plan.seedInventory;
    inv = SL.moveLot(inv, id, { unit: 'seeds', quantity: left * 240 }, phone());
    const { packet } = row(withStock(plan, inv), id);
    same(worth(packet), [120000, 90000, 60000, 30000, 0], JSON.stringify(bought));
    if (bought.packLabel) same(SL.readLeft('18 g', packet).quantity, 4320);
  }
});
test('a lot whose packet was turned into seeds with it, as his bought by the ounce were, keeps that packet, and a refile after it still counts', () => {
  const { plan, id } = one({ quantity: 28, bought: { packSize: 28.35, purchasedQuantity: 28.35, purchaseWeightG: 28.35, packLabel: '1 Ounce' } });
  const lot = lotOf(plan, id);
  lot.unit = 'g';
  const was = { unit: 'g', quantity: 28.35, packSize: 28.35, purchasedQuantity: 28.35 }, now = { unit: 'seeds', quantity: 2288, packSize: 2288, purchasedQuantity: 2288 };
  Object.assign(lot, now);
  plan.seedInventory.adjustments = [...(plan.seedInventory.adjustments || []), { id: 'turned', lotId: id, at: '2026-12-09T18:06:00.000Z', kind: 'details', reason: '', before: was, after: now }];
  const { packet } = row(plan, id);
  same(worth(packet), [2288, 1716, 1144, 572, 0]);
  same(SL.readLeft('14.175 g', packet).quantity, 1144);
  lot.packSize = null;
  same(worth(row(plan, id).packet)[0], 2288, 'by what was bought');
  lot.packSize = 2288;
  const back = SL.moveLot(plan.seedInventory, id, { unit: 'g', quantity: 28.35 }, phone()), again = SL.moveLot(back, id, { unit: 'seeds', quantity: 4576 }, phone());
  same(worth(row(withStock(plan, again), id).packet)[0], 4576, 'refiled after');
});

const joined = (start, mine, theirs) => { const out = M.merge(start, mine, theirs); assert(out.ok, out.why); return out; };
test('two devices: rows counted on each, a "None" and a year that can’t be told all stand, whichever syncs', () => {
  const rows = listOf(FARM).rows, [a, b] = rows.filter(r => r.lot && !r.lot.year), none = rows.find(r => !r.lot);
  let mine = SL.countLot(FARM.seedInventory, a.key, { quantity: 7 }, phone()); mine = SL.countLot(mine, a.key, { noYear: true }, phone());
  let theirs = SL.countLot(FARM.seedInventory, b.key, { quantity: b.lot.quantity, year: 2025 }, laptop()); theirs = SL.countNone(theirs, none.key, laptop());
  for (const [m, t] of [[mine, theirs], [theirs, mine]]) {
    const out = joined(FARM, withStock(FARM, m), withStock(FARM, t));
    same(out.report.items, []);
    same(listOf(out.plan).rows.filter(r => r.counted).map(r => r.key).sort(), [a.key, b.key, none.key].sort());
    same([lotOf(out.plan, a.key).quantity, lotOf(out.plan, b.key).year], [7, 2025]);
  }
});
test('two devices: the same row counted on both stands once, with nothing asked of him about when', () => {
  const r = listOf(FARM).rows.find(x => x.lot && x.lot.year);
  const mine = SL.countLot(FARM.seedInventory, r.key, { quantity: r.lot.quantity }, phone()), theirs = SL.countLot(FARM.seedInventory, r.key, { quantity: r.lot.quantity }, laptop());
  const out = joined(FARM, withStock(FARM, mine), withStock(FARM, theirs));
  same([out.report.items, row(out.plan, r.key).counted], [[], true]);
});
test('two devices: a count on one and a sowing recorded on the other both survive the join', () => {
  const eng = engine(FARM), p = FARM.plantings.find(x => { const s = SL.sowing(eng, x); return s && !s.sown && !s.failed && s.stockUnit === 'seeds' && s.estimate > 0 && SL.lotsToUse(FARM.seedInventory, s.key, 'seeds').some(l => l.quantity >= s.estimate + 10); });
  const s = SL.sowing(eng, p), lot = SL.lotsToUse(FARM.seedInventory, s.key, 'seeds')[0], left = lot.quantity - 5, day = s.planned.toISOString().slice(0, 10);
  const mine = withStock(FARM, SL.countLot(FARM.seedInventory, lot.id, { quantity: left }, phone()));
  const sown = SL.recordSowing(eng, FARM.seedInventory, p, { date: day, quantity: 3 }, { ...laptop(), today: day });
  const theirs = { ...FARM, plantings: FARM.plantings.map(x => (x.id === p.id ? sown.planting : x)), seedInventory: sown.inventory };
  for (const [m, t] of [[mine, theirs], [theirs, mine]]) {
    const out = joined(FARM, m, t);
    same([lotOf(out.plan, lot.id).quantity, out.plan.plantings.find(x => x.id === p.id).done.sow || out.plan.plantings.find(x => x.id === p.id).done.field, !!SL.countList(engine(out.plan), out.plan.seedInventory, { today: TODAY, year: YEAR }).rows.find(r => r.key === lot.id).mark], [left - 3, day, true]);
  }
});
test('a count that is an estimate says so until it is counted again, and sowing from it leaves it one', () => {
  const eng = engine(FARM), p = FARM.plantings.find(x => { const s = SL.sowing(eng, x); return s && !s.sown && !s.failed && s.stockUnit === 'seeds' && s.estimate > 0 && SL.lotsToUse(FARM.seedInventory, s.key, 'seeds').some(l => l.quantity >= s.estimate + 10); });
  const s = SL.sowing(eng, p), id = SL.lotsToUse(FARM.seedInventory, s.key, 'seeds')[0].id, day = s.planned.toISOString().slice(0, 10), about = plan => [lotOf(plan, id).quantity, lotOf(plan, id).about === true];
  const guessed = withStock(FARM, SL.countLot(FARM.seedInventory, id, { quantity: 84, about: true }, phone()));
  const sown = SL.recordSowing(engine(guessed), guessed.seedInventory, p, { date: day, quantity: 3 }, { ...laptop(), today: day }), after = { ...guessed, plantings: guessed.plantings.map(x => (x.id === p.id ? sown.planting : x)), seedInventory: sown.inventory };
  const back = SL.takeBackSowing(engine(after), after.seedInventory, sown.planting, { ...laptop(), today: day });
  same([about(guessed), about(after), about(withStock(FARM, back.inventory))], [[84, true], [81, true], [84, true]]);
  const year = SL.countLot(guessed.seedInventory, id, { year: 2025 }, phone()), counted = SL.countLot(guessed.seedInventory, id, { quantity: 84 }, phone()), typed = SL.updateLot(guessed.seedInventory, id, { quantity: 80 }, 'count', phone());
  same([year, counted, typed].map(inv => about(withStock(FARM, inv))), [[84, true], [84, false], [80, false]]);
});
test('packets poured together at what they were said to hold are an estimate where one of them was; counted anew they are not', () => {
  const a = one({ quantity: 40 }), b = one({ quantity: 20, about: true }, a.plan), pour = n => SL.pourLots(b.plan.seedInventory, [a.id, b.id], n, phone()).lots.at(-1).about === true;
  same([lotOf(b.plan, b.id).about, pour(60), pour(57)], [true, true, false]);
});
test('two devices: whether a count is an estimate goes with the count that stands', () => {
  const r = listOf(FARM).rows.find(x => x.lot && x.lot.quantity > 90), start = withStock(FARM, SL.countLot(FARM.seedInventory, r.key, { quantity: 84, about: true }, device('before', '09')())), count = (who, quantity, about) => withStock(start, SL.countLot(start.seedInventory, r.key, { quantity, about }, who()));
  const says = (m, t) => { const out = joined(start, m, t), l = lotOf(out.plan, r.key); return [l.quantity, l.about === true]; };
  same(says(count(phone, 80), count(laptop, 90, true)), [90, true]);
  same(says(count(phone, 90, true), count(laptop, 80)), [80, false]);
  same(says(count(phone, 80), start), [80, false]);
  same(says(start, count(laptop, 80)), [80, false]);
  same(says(count(phone, 84), count(laptop, 90, true)), [90, true]);
});
test('two devices: a packet poured here while one of its lots was counted there is as sure as the counts it is made of', () => {
  const a = one({ quantity: 20 }), b = one({ quantity: 64 }, a.plan), was = about => withStock(b.plan, SL.countLot(b.plan.seedInventory, b.id, { quantity: 64, about }, device('before', '09')()));
  const says = (start, held, quantity, about, then) => {
    const marked = withStock(start, [a.id, b.id].reduce((inv, id) => { const l = lotOf(start, id); return SL.countLot(inv, id, { quantity: l.quantity, about: l.about === true, noYear: true }, device('marked', '10')()); }, start.seedInventory));
    if (then) start = marked;   // both gone through in the count, so the packet is too
    const poured = SL.pourLots(start.seedInventory, [a.id, b.id], held, laptop()), into = poured.lots.at(-1).id, pour = withStock(start, then ? then(poured, into, laptop()) : poured), count = withStock(start, SL.countLot(start.seedInventory, b.id, { quantity, about }, phone()));
    const [x, y] = [[pour, count], [count, pour]].map(([m, t]) => { const l = lotOf(joined(start, m, t).plan, into); return [l.quantity, l.about === true]; });
    same(x, y);
    return x;
  };
  same([says(was(false), 84, 70, true), says(was(false), 84, 60, true)], [[90, true], [80, true]]);   // more than was poured, and less
  same([says(was(true), 84, 70, false), says(was(true), 84, 60, false)], [[90, false], [80, false]]);
  same([says(was(false), 81, 70, true), says(was(true), 81, 70, false)], [[87, false], [87, false]]);   // counted anew as it was poured
  const after = said => (inv, id, who) => SL.countLot(inv, id, said, who);
  same([says(was(false), 84, 64, true, after({ quantity: 84 })), says(was(false), 84, 64, false, after({ quantity: 84, about: true }))], [[84, false], [84, true]]);   // counted after, at what it was said to hold
  same([says(was(false), 84, 70, true, after({ year: 2025 })), says(was(true), 84, 64, false, after({ year: 2025 }))], [[90, true], [84, false]]);   // its year alone counts nothing
});
test('two devices poured the same lots: the seed left in the second packet is no estimate for a lot it no longer holds', () => {
  const a = one({ quantity: 20 }), b = one({ quantity: 64 }, a.plan), c = one({ quantity: 30 }, b.plan), start = c.plan;
  const here = SL.pourLots(SL.countLot(start.seedInventory, b.id, { quantity: 64, about: true }, laptop()), [a.id, b.id], 80, laptop()), there = SL.pourLots(start.seedInventory, [a.id, b.id, c.id], 114, phone());
  for (const [m, t] of [[here, there], [there, here]]) same([here, there].map(inv => lotOf(joined(start, withStock(start, m), withStock(start, t)).plan, inv.lots.at(-1).id)).map(l => [l.quantity, l.about === true]), [[80, false], [30, false]]);
});
test('two devices poured the same lots, one of them an estimate, and one sowed from its packet: the packet left is an estimate', () => {
  const eng = engine(FARM), p = FARM.plantings.find(x => { const y = SL.sowing(eng, x); return y && !y.sown && !y.failed && y.stockUnit === 'seeds'; }), s = SL.sowing(eng, p), day = s.planned.toISOString().slice(0, 10);
  const lots = SL.addLot(SL.addLot(SL.emptyInventory(), { key: s.key, unit: 'seeds', quantity: 20, status: 'usable', year: 2026, about: true }, phone()), { key: s.key, unit: 'seeds', quantity: 64, status: 'usable', year: 2026 }, phone());
  const start = { ...FARM, seedInventory: lots }, pour = who => withStock(start, SL.pourLots(lots, lots.lots.map(l => l.id), 84, who())), there = pour(laptop), mine = pour(phone);
  const sown = SL.recordSowing(engine(mine), mine.seedInventory, p, { date: day, quantity: 20 }, { ...phone(), today: day }), here = { ...mine, plantings: mine.plantings.map(x => (x.id === p.id ? sown.planting : x)), seedInventory: sown.inventory };
  for (const [m, t] of [[here, there], [there, here]]) same(joined(start, m, t).plan.seedInventory.lots.filter(l => l.quantity > 0).map(l => [l.quantity, l.about === true]), [[64, true]]);
});
test('looking changes nothing: the farm’s stock and its needs are as they were', () => {
  const before = JSON.stringify(FARM);
  listOf(FARM); SL.countShort(listOf(FARM));
  same(JSON.stringify(FARM), before);
});
const of = passed + details.length;
console.log(JSON.stringify({ passed, of, failed: details.map(d => d.name), details, finished: true }));
process.exit(details.length ? 1 : 0);
