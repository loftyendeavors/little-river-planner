'use strict';
// Ordering seed and saying what came (js/seedlib.js: orderLines, receiveLot, putBack, onTheWay), without a browser, on the made-up farm:
// what is on the way after an order, a delivery of which part came, and two devices joined.
// usage: node seed_orders_test.cjs <app-dir> <plan.json: a backup's>
const path = require('path'), fs = require('fs'), assert = require('assert');
const [APP, PLAN] = process.argv.slice(2);
global.window = global;
const E = require(path.join(APP, 'js/engine.js')), IO = require(path.join(APP, 'js/planio.js'));
const L = require(path.join(APP, 'js/library.js')), Lib = global.LRFLibrary || L;
const SL = require(path.join(APP, 'js/seedlib.js')), M = require(path.join(APP, 'js/merge.js'));
const same = assert.deepStrictEqual, FARM = { ...IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core, seedInventory: SL.emptyInventory() };
const details = [];
let passed = 0, tick = 0;
const test = (name, run) => { try { run(); passed++; } catch (e) { details.push({ name, error: String(e.message).slice(0, 700) }); } };
/** One device on one day: its own clock and ids. The evening of January 9 in New York is January 10 in universal time. */
const device = (name, today, now) => () => ({ today, now: now || `${today}T15:00:${String(++tick % 60).padStart(2, '0')}.000Z`, uid: () => `${name}-${++tick}`, year: 2027, name: '' });
const ordering = device('order', '2027-01-06'), laptop = device('laptop', '2027-01-09', '2027-01-10T01:30:00.000Z'), phone = device('phone', '2027-01-09');
const V = FARM.varieties.find(v => v.active !== false && !v.deleted && SL.required(E.create(FARM, Lib), { today: '2026-12-28' }).rows.some(r => r.variety && r.variety.id === v.id && r.unit === 'seeds')), KEY = 'v:' + V.id;
const sold = (...sizes) => ({ ...V, supplier: 'Seed House', supplierPacks: sizes.map(([seeds, price]) => ({ label: `${seeds} Seeds`, seeds, price })), prices: null });
const need = (variety, short, unit = 'seeds') => ({ key: `${KEY}|${unit}`, stockKey: KEY, unit, stockUnit: SL.stockUnit(unit), variety, crop: null, short, toSow: short, onHand: 0, onOrder: 0 });
const sheetOf = (row, cover = (a, u, v) => SL.toCover(a, u, v)) => SL.orderSheet([row], cover).groups[0];
const ordered = (row, cover) => SL.orderLines(SL.emptyInventory(), sheetOf(row, cover).lines, 'Seed House', ordering());
const held = inv => { const s = SL.stock(inv); return Object.fromEntries(Object.entries(s).map(([k, x]) => [k.split('|')[1], [x.onHand, x.onOrder]])); };
const lots = inv => inv.lots.filter(l => !l.deleted).map(l => [l.quantity, l.packSize, l.packs, l.status]);
const TWO = () => ordered(need(sold([200, 7.15]), 240));

test('56 short, sold in 15 and 50: one packet of each is on the way, with its size and its day', () => {
  const inv = ordered(need(sold([15, 5.95], [50, 11.95]), 56));
  same(lots(inv).sort((a, b) => b[0] - a[0]), [[50, 50, 1, 'ordered'], [15, 15, 1, 'ordered']]);
  same(held(inv), { seeds: [0, 65] });
  same(inv.lots.map(l => [l.orderDate, l.supplier, l.year]), [['2027-01-06', 'Seed House', 2027], ['2027-01-06', 'Seed House', 2027]]);
});
test('one of the two comes, in the evening: it is on hand from that day, and the other waits', () => {
  const inv = ordered(need(sold([15, 5.95], [50, 11.95]), 56)), big = inv.lots.find(l => l.quantity === 50), after = SL.receiveLot(inv, big.id, laptop());
  same([held(after), after.lots.find(l => l.id === big.id).receivedDate], [{ seeds: [50, 15] }, '2027-01-09']);
});
test('2 packets of 200, and one came: 200 on hand and 200 on the way, each still a packet of 200', () => {
  const inv = TWO(), [lot] = inv.lots;
  same(lots(inv), [[400, 200, 2, 'ordered']]);
  const after = SL.receiveLot(inv, lot.id, laptop(), { packs: 1 });
  same([held(after), lots(after)], [{ seeds: [200, 200] }, [[200, 200, 1, 'usable'], [200, 200, 1, 'ordered']]]);
  same(after.lots.map(l => SL.packetOf(after, l).size), [200, 200]);
});
test('packets that come one at a time lose and make no seed, however many there are, and what was paid is shared with them', () => {
  let inv = ordered(need(sold([50, 3]), 230));
  Object.assign(inv.lots[0], { purchasedQuantity: 250, cost: 15 });
  for (let n = 1; n <= 5; n++) {
    inv = SL.receiveLot(inv, inv.lots.find(l => l.status === 'ordered').id, laptop(), n < 5 ? { packs: 1 } : {});
    same(held(inv).seeds, [50 * n, 250 - 50 * n]);
  }
  same([inv.lots.length, new Set(inv.lots.map(l => l.id)).size, inv.lots.reduce((n, l) => n + l.cost, 0), inv.lots.reduce((n, l) => n + l.purchasedQuantity, 0)], [5, 5, 15, 250]);
});
test('more packets than were ordered, or none, can’t come; an order with no packets on file comes whole', () => {
  const inv = TWO(), id = inv.lots[0].id;
  for (const packs of [0, 3, 1.5]) assert.throws(() => SL.receiveLot(inv, id, laptop(), { packs }), /how many/);
  const old = SL.addLot(SL.emptyInventory(), { key: KEY, unit: 'seeds', quantity: 56, status: 'ordered' }, ordering());
  same([SL.packetsApart(old.lots[0]), held(SL.receiveLot(old, old.lots[0].id, laptop())).seeds], [1, [56, 0]]);
});
test('pressed again, a packet goes back on the way as it was; once it is sown from or counted it stays', () => {
  const inv = TWO(), id = inv.lots[0].id, came = SL.receiveLot(inv, id, laptop()), back = SL.putBack(came, id, phone());
  const plain = l => { const { updatedAt, ...rest } = l; return rest; };
  same(back.lots.map(plain), inv.lots.map(plain));
  const counted = SL.countLot(came, id, { quantity: 390 }, phone());
  assert.throws(() => SL.putBack(counted, id, phone()), /stays on hand/);
  assert.throws(() => SL.putBack(inv, id, phone()), /stays on hand/);
});
test('where only the packet’s size is known, whole packets are on the way and not the shortfall', () => {
  const v = { ...V, supplier: 'Seed House', supplierPacks: null, prices: null, seedsPerPacket: 50 };
  same(lots(ordered(need(v, 56))), [[100, 50, 2, 'ordered']]);
});
test('another size than the least cost is what is ordered; with no size on file, the size that was chosen', () => {
  const v = sold([15, 5.95], [50, 11.95]), none = { ...V, supplier: 'Seed House', supplierPacks: null, prices: null, seedsPerPacket: null, seedsPerOz: null, seedsPerLb: null, seedsPerG: null };
  const small = sheetOf(need(v, 56), (a, u, x) => SL.coverBy(a, u, SL.packs(x).list[0])).lines[0];
  same([small.buy, small.text, Math.round(small.cost * 100)], [60, '4 × 15 seeds', 2380]);
  same(lots(ordered(need(none, 384), (a, u) => SL.coverBy(a, u, { seeds: 250 }))), [[500, 250, 2, 'ordered']]);
  same(lots(ordered(need(none, 384))), [[384, undefined, undefined, 'ordered']]);
});
test('plants bought by the 50, and seed bought by weight, keep their lot and their weight', () => {
  same(lots(ordered(need({ ...V, buyLot: 50 }, 72, 'plants'))), [[100, 50, 2, 'ordered']]);
  const ounce = { ...V, supplier: 'Seed House', supplierPacks: [{ label: '1 Ounce', price: 9 }], prices: null, seedsPerPacket: null };
  same(lots(ordered(need(ounce, 40, 'g'))), [[56.7, 28.35, 2, 'ordered']]);
});
test('what is on the way goes by order, oldest first; what came stays ticked until the order is in, and that day is over', () => {
  let inv = SL.orderLines(TWO(), sheetOf(need(sold([50, 3]), 40)).lines, 'Seed House', ordering());
  inv = SL.addLot(inv, { key: KEY, unit: 'seeds', quantity: 100, status: 'ordered', supplier: 'Seed House' }, ordering());
  Object.assign(inv.lots[2], { orderNumber: '7101', orderDate: '11/5/26' });
  const seen = (stock, day) => SL.onTheWay(stock, day).map(g => [g.date, g.number, g.lots.map(x => (x.came ? 'came' : 'waits')).join(' ')]);
  same(seen(inv, '2027-01-09'), [['2026-11-05', '7101', 'waits'], ['2027-01-06', '', 'waits waits']]);
  const part = SL.receiveLot(SL.receiveLot(inv, inv.lots[2].id, laptop()), inv.lots[0].id, laptop(), { packs: 1 });
  same(seen(part, '2027-01-09'), [['2026-11-05', '7101', 'came'], ['2027-01-06', '', 'came waits waits']]);
  same(seen(part, '2027-01-10'), [['2027-01-06', '', 'came waits waits']]);
});

// ── two devices, joined both ways round ──
const plan = seedInventory => ({ ...FARM, seedInventory });
function joined(start, a, b, holds) {
  for (const [mine, theirs] of [[a, b], [b, a]]) {
    const res = M.merge(plan(start), plan(mine), plan(theirs));
    assert.ok(res.ok, JSON.stringify(res).slice(0, 300));
    holds(res.plan.seedInventory, res.report);
  }
}
test('both devices say that one of two came: it is one packet on hand and one on the way, not three', () => {
  const inv = TWO(), id = inv.lots[0].id, one = who => SL.receiveLot(inv, id, who(), { packs: 1 });
  joined(inv, one(laptop), one(phone), after => same([held(after).seeds, after.lots.length], [[200, 200], 2]));
});
test('one device says one of two came and the other that both did: both are on hand', () => {
  const inv = TWO(), id = inv.lots[0].id;
  joined(inv, SL.receiveLot(inv, id, laptop(), { packs: 1 }), SL.receiveLot(inv, id, phone()), after => same(held(after).seeds.reduce((n, x) => n + x), 400));
});
test('one device puts a packet back on the way while the other sows from it: no seed is made or lost', () => {
  const inv = TWO(), id = inv.lots[0].id, came = SL.receiveLot(inv, id, laptop());
  const sown = JSON.parse(JSON.stringify(came)), lot = sown.lots[0];
  lot.quantity = 340;
  sown.adjustments.push({ id: 'use-1', lotId: id, at: '2027-01-10T02:00:00.000Z', kind: 'count', reason: '', before: { quantity: 400 }, after: { quantity: 340 } });
  joined(came, SL.putBack(came, id, laptop()), sown, after => same(held(after).seeds.reduce((n, x) => n + x), 340));
});
test('one device takes in a packet while the other orders more: nothing is lost', () => {
  const inv = TWO(), more = SL.orderLines(inv, sheetOf(need(sold([50, 3]), 40)).lines, 'Seed House', phone());
  joined(inv, SL.receiveLot(inv, inv.lots[0].id, laptop(), { packs: 1 }), more, after => same([held(after).seeds, after.lots.length], [[200, 250], 3]));
});
console.log(JSON.stringify({ passed, of: passed + details.length, failed: details }));
process.exit(details.length ? 1 : 0);
