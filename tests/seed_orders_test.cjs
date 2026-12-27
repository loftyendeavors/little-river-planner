'use strict';
// Ordering seed and saying what came (js/seedlib.js: orderLines, receiveLot, putBack, onTheWay), without a browser, on the made-up farm:
// what is on the way after an order, a delivery of which part came, and two devices joined.
// usage: node seed_orders_test.cjs <app-dir> <plan.json: a backup's>
const path = require('path'), fs = require('fs'), assert = require('assert');
const [APP, PLAN] = process.argv.slice(2);
global.window = global;
const E = require(path.join(APP, 'js/engine.js')), IO = require(path.join(APP, 'js/planio.js'));
const L = require(path.join(APP, 'js/library.js')), Lib = global.LRFLibrary || L;
const SL = require(path.join(APP, 'js/seedlib.js')), M = require(path.join(APP, 'js/merge.js')), W = require(path.join(APP, 'js/week.js'));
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
  same(SL.packetsApart({ ...inv.lots[0], quantity: 25, packSize: 12.5 }), 1);   // half a seed is not a count of seed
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
test('one device says one of two came and the other that both did: there are still two packets, and none is made', () => {
  const inv = TWO(), id = inv.lots[0].id;
  joined(inv, SL.receiveLot(inv, id, laptop(), { packs: 1 }), SL.receiveLot(inv, id, phone()), after => same(held(after).seeds.reduce((n, x) => n + x), 400));
});
const total = inv => held(inv).seeds.reduce((n, x) => n + x), left = (inv, id, n, who) => SL.countLot(inv, id, { quantity: n }, who());
test('one device takes in one of two; the other takes in both and has 390 left, or 150: that is what is left after they join', () => {
  const inv = TWO(), id = inv.lots[0].id, one = SL.receiveLot(inv, id, laptop(), { packs: 1 }), both = SL.receiveLot(inv, id, phone());
  for (const n of [390, 150, 0]) joined(inv, one, left(both, id, n, phone), after => same([total(after), after.lots.every(l => l.quantity >= 0), lots(after).filter(l => l[3] === 'ordered').length], [n, true, n ? 1 : 0]));
  const rest = one.lots[1].id, further = SL.receiveLot(one, rest, laptop());
  joined(inv, further, left(both, id, 150, phone), after => same(held(after).seeds, [150, 0]));
  // the first device ticks the second packet before it has seen that the other used it all
  for (const [m, t] of [[one, left(both, id, 0, phone)], [left(both, id, 0, phone), one]]) {
    const met = M.merge(plan(inv), plan(m), plan(t)).plan.seedInventory;
    joined(one, further, met, (after, report) => same([total(after), report.items.filter(x => x.kind === 'seed-short')], [0, []]));
  }
});
test('one of two came, and both devices know; Undo of that here while the other takes in the second packet makes no seed', () => {
  const inv = TWO(), id = inv.lots[0].id, one = SL.receiveLot(inv, id, laptop(), { packs: 1 }), rest = one.lots[1].id, second = SL.receiveLot(one, rest, phone());
  joined(one, inv, second, after => same(total(after), 400));
  joined(one, inv, left(second, rest, 170, phone), after => same(total(after), 370));
  joined(one, inv, left(one, id, 190, phone), after => same(total(after), 390));
});
test('three packets: one device says one came, the other two; or one goes on to say that the last came too', () => {
  const inv = ordered(need(sold([200, 7.15]), 560)), id = inv.lots[0].id, some = (n, who) => SL.receiveLot(inv, id, who(), { packs: n }), one = some(1, laptop);
  joined(inv, one, some(2, phone), after => same([total(after), after.lots.length], [600, 2]));
  joined(inv, one, left(some(2, phone), id, 75, phone), (after, report) => same([total(after), report.items.filter(x => x.kind === 'seed-short')], [275, []]));
  joined(inv, SL.receiveLot(one, one.lots[1].id, laptop(), { packs: 1 }), some(2, phone), after => same(total(after), 600));
  joined(inv, SL.receiveLot(one, one.lots[1].id, laptop(), { packs: 1 }), left(SL.receiveLot(inv, id, phone()), id, 90, phone), after => same(total(after), 90));
  const two = SL.receiveLot(one, one.lots[1].id, laptop(), { packs: 1 }), last = two.lots.find(l => l.status === 'ordered').id;
  for (const undone of [one, inv]) joined(two, undone, SL.receiveLot(two, last, phone()), after => same(total(after), 600));
});
test('an order a hair off its packets times their size comes in part and still joins', () => {
  const inv = SL.addLot(SL.emptyInventory(), { key: KEY, unit: 'g', quantity: 56.7, packSize: 28.349523, packs: 2, status: 'ordered' }, ordering());
  joined(inv, SL.receiveLot(inv, inv.lots[0].id, laptop(), { packs: 1 }), inv, after => same(Math.round(held(after).g.reduce((n, x) => n + x) * 1e6) / 1e6, 56.7));
});
test('a packet turned from seeds to grams on one device while part of its order comes on the other, or that is undone: the plans are not joined, and the reason is said', () => {
  const inv = TWO(), id = inv.lots[0].id, one = SL.receiveLot(inv, id, laptop(), { packs: 1 }), grams = (stock, quantity) => SL.moveLot(stock, id, { unit: 'g', quantity }, phone());
  for (const [start, a, b] of [[inv, one, grams(inv, 10)], [one, inv, grams(one, 5)]]) for (const [mine, theirs] of [[a, b], [b, a]]) {
    const res = M.merge(plan(start), plan(mine), plan(theirs));
    same([res.ok, /another unit/.test(res.why)], [false, true]);
  }
  joined(one, grams(one, 5), SL.receiveLot(one, one.lots[1].id, phone()), after => same(held(after), { g: [5, 0], seeds: [200, 0] }));
});
test('sown on both devices, more than the first packet holds: the rest is off the second, and only what the order never held is called short', () => {
  const e = E.create(FARM, Lib), byKey = new Map();
  for (const p of FARM.plantings) { const w = SL.sowing(e, p); if (w && w.kind === 'sow' && !w.done && !p.liveTray && w.stockUnit === 'seeds' && w.estimate > 1) byKey.set(w.key, [...(byKey.get(w.key) || []), { id: p.id, need: w.estimate }]); }
  const [key, [a, b]] = [...byKey].find(([, list]) => list.length > 1), size = Math.max(a.need, b.need) + 1;
  const inv = SL.addLot(SL.emptyInventory(), { key, unit: 'seeds', quantity: 2 * size, packSize: size, packs: 2, status: 'ordered' }, ordering()), id = inv.lots[0].id;
  const sow = (seedInventory, x, who) => {
    const at = plan(seedInventory), r = W.record(E.create(at, Lib), seedInventory, at.plantings.find(p => p.id === x.id), 'sow', { date: '2027-01-09' }, who());
    return { ...at, plantings: at.plantings.map(p => (p.id === x.id ? r.planting : p)), seedInventory: r.inventory };
  };
  const one = SL.receiveLot(inv, id, laptop(), { packs: 1 }), both = SL.receiveLot(inv, id, phone());
  const join = (start, m, t) => { const res = M.merge(plan(start), m, t, { order: SL.DONE_ORDER }); assert.ok(res.ok, res.why); return [total(res.plan.seedInventory), res.report.items.filter(x => x.kind === 'seed-short').map(x => x.short)]; };
  const first = sow(one, a, laptop), all = sow(both, b, phone), used = SL.countLot(both, id, { quantity: b.need }, phone());
  for (const [start, m, t] of [[inv, first, all], [inv, all, first], [one, first, sow(one, b, phone)]]) same(join(start, m, t), [2 * size - a.need - b.need, []]);
  same(join(inv, first, sow(used, b, phone)), [0, [a.need]]);
});
test('weeks of deliveries, sowings, presses put back and Undos on two devices that meet now and then: what is left is what was bought less what was used', () => {
  let state = 7;
  const roll = n => (state = (state * 48271) % 2147483647) % n, bare = seedInventory => ({ ...FARM, plantings: [], seedInventory });
  let joins = 0, parts = 0;
  for (let run = 0; run < 150; run++) {
    const start = ordered(need(sold([200, 7.15]), 200 * (2 + roll(3)))), bought = total(start);
    let cloud = start, used = 0;
    const devices = [laptop, phone].map(who => ({ who, base: start, now: start, past: [] }));
    // each device works on from what it last saw, and joins that with what the other has put in the cloud since
    weeks: for (let round = 0; round < 4; round++) for (const d of devices) {
      for (let steps = roll(3); steps >= 0; steps--) {
        const lot = d.now.lots[roll(d.now.lots.length)], waits = lot.status === 'ordered' && lot.quantity > 0, packs = SL.packetsApart(lot), act = roll(4), before = d.now;
        let drew = 0;
        if (act === 3 && d.past.length) { const last = d.past.pop(); d.now = last.before; used -= last.drew; continue; }
        if (waits) { const n = 1 + roll(packs); if (n < packs) parts++; d.now = SL.receiveLot(before, lot.id, d.who(), n < packs ? { packs: n } : {}); }
        else if (act === 0 && SL.canGoBack(before, lot)) d.now = SL.putBack(before, lot.id, d.who());
        else if (lot.status === 'usable' && lot.quantity >= 10) { drew = 10 + roll(lot.quantity - 9); d.now = left(before, lot.id, lot.quantity - drew, d.who); used += drew; }
        if (d.now !== before) d.past.push({ before, drew });
      }
      const res = M.merge(bare(d.base), bare(d.now), bare(cloud));
      assert.ok(res.ok, `run ${run}: ${JSON.stringify(res).slice(0, 300)}`);
      joins++;
      // two counts of one lot, or more used than there was, are the grower's to settle, and the report says so
      if (res.report.items.some(x => x.kind === 'same-box' && x.path[x.path.length - 1] === 'quantity')) break weeks;
      if (res.report.items.some(x => x.kind === 'seed-short')) { assert.ok(used > bought, `run ${run}: called short with ${bought - used} left`); break weeks; }
      const after = res.plan.seedInventory;
      if (!M.same(after, d.now)) d.past = [];
      while (d.past.some(x => x.drew)) d.past.shift();   // the Undo of a count the other device has seen is not a delivery's matter
      d.base = d.now = cloud = after;
      same([run, round, total(after), after.lots.every(l => l.quantity >= 0)], [run, round, bought - used, true]);
    }
  }
  assert.ok(joins > 400 && parts > 100, `${joins} joins, ${parts} part deliveries`);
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
