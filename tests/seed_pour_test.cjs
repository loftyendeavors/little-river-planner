'use strict';
// Old packets of a variety poured into one (js/seedlib.js: pourLots, passOn), without a browser, on the made-up farm: what the packet
// goes by, where the seed of a sowing taken back goes, and two devices joined (js/merge.js).
// usage: node seed_pour_test.cjs <app-dir> <plan.json: a backup's>
const path = require('path'), fs = require('fs'), assert = require('assert');
const [APP, PLAN] = process.argv.slice(2);
global.window = global;
const E = require(path.join(APP, 'js/engine.js')), IO = require(path.join(APP, 'js/planio.js'));
const L = require(path.join(APP, 'js/library.js')), Lib = global.LRFLibrary || L;
const SL = require(path.join(APP, 'js/seedlib.js')), M = require(path.join(APP, 'js/merge.js'));
const same = assert.deepStrictEqual, CORE = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core;
const details = [];
let passed = 0, tick = 0;
const test = (name, run) => { try { run(); passed++; } catch (e) { details.push({ name, error: String(e.message).slice(0, 700) }); } };
const TODAY = '2027-06-01', device = name => () => ({ today: TODAY, now: `${TODAY}T15:${String(Math.floor(++tick / 60) % 60).padStart(2, '0')}:${String(tick % 60).padStart(2, '0')}.000Z`, uid: () => `${name}-${++tick}`, year: 2027, name: '' });
const laptop = device('laptop'), phone = device('phone'), before = device('before');
// a variety sown from seed two times or more by today, with nothing recorded: its sowings are the ones recorded here
const eng0 = E.create(CORE, Lib), open = new Map();
for (const p of CORE.plantings) { const s = p.varietyId && !p.workflow && !(p.done && Object.keys(p.done).length) ? SL.sowing(eng0, p) : null; if (s && s.kind === 'sow' && s.stockUnit === 'seeds' && !s.done && s.planned && E.d2s(s.planned) <= TODAY && E.d2s(s.planned) > '2027-01-15') open.set(p.varietyId, [...(open.get(p.varietyId) || []), { id: p.id, date: E.d2s(s.planned) }]); }
const [VID, SOWINGS] = [...open].sort((a, b) => b[1].length - a[1].length)[0], KEY = 'v:' + VID;
assert.ok(SOWINGS.length >= 4, 'the farm has a variety sown four times by June');
const lot = (inv, quantity, year, germination, lotNumber, more = {}) => { const next = SL.addLot(inv, { key: KEY, unit: 'seeds', quantity, year, lotNumber, supplier: 'Seed House', ...more }, before()), id = next.lots[next.lots.length - 1].id; return germination == null ? next : SL.updateLot(next, id, { germination }, 'details', before()); };
const TWO = lot(lot(SL.emptyInventory(), 20, 2025, 96, '53616'), 64, 2026, 97, '65785'), [A, B] = TWO.lots.map(l => l.id);
const farm = inv => ({ ...CORE, plantings: CORE.plantings.filter(p => SOWINGS.some(x => x.id === p.id)), seedInventory: inv });   // those sowings alone: a join of the whole farm takes a second
const poured = (plan, ids, n, who) => ({ ...plan, seedInventory: SL.pourLots(plan.seedInventory, ids, n, who()) });
const sow = (plan, n, quantity, who) => { const at = plan.plantings.findIndex(p => p.id === SOWINGS[n].id), r = SL.recordSowing(E.create(plan, Lib), plan.seedInventory, plan.plantings[at], { date: SOWINGS[n].date, quantity }, who()); return { ...plan, plantings: plan.plantings.map((p, i) => (i === at ? r.planting : p)), seedInventory: r.inventory || plan.seedInventory }; };
const unsow = (plan, n, who) => { const at = plan.plantings.findIndex(p => p.id === SOWINGS[n].id), r = SL.takeBackSowing(E.create(plan, Lib), plan.seedInventory, plan.plantings[at], who()); return { ...plan, plantings: plan.plantings.map((p, i) => (i === at ? r.planting : p)), seedInventory: r.inventory || plan.seedInventory }; };
const shelf = plan => SL.lotsFor(plan.seedInventory, KEY).map(l => l.quantity), total = plan => shelf(plan).reduce((n, q) => n + q, 0), last = plan => plan.seedInventory.lots[plan.seedInventory.lots.length - 1].id;

test('20 seeds of 2025 at 96% and 64 of 2026 at 97%, and 80 are in it: one packet of 80 that goes by 2025 and 96%, and names both lots', () => {
  const inv = SL.pourLots(TWO, [A, B], '80', laptop()), [packet, ...more] = SL.lotsFor(inv, KEY);
  same([more.length, packet.quantity, packet.year, SL.percentOf(packet), packet.supplier, SL.pouredIn(inv, packet).map(l => [l.lotNumber, l.year, SL.percentOf(l)])], [0, 80, 2025, 96, 'Seed House', [['53616', 2025, 96], ['65785', 2026, 97]]]);
  same(SL.stock(inv)[KEY + '|seeds'], { onHand: 80, onOrder: 0, lots: 1 });
  same(SL.lotsToUse(inv, KEY, 'seeds').map(l => l.id), [packet.id]);
});
test('what is not known, or not the same on all, is not made up', () => {
  const mixed = lot(lot(SL.emptyInventory(), 5, '', null, ''), 5, 2026, 80, '7', { supplier: 'Another House' }), packet = l => SL.lotsFor(l, KEY)[0], ids = mixed.lots.map(l => l.id);
  same([packet(SL.pourLots(mixed, ids, 10, laptop()))].map(l => [l.year, SL.percentOf(l), l.supplier]), [[2026, 80, '']]);
  const bare = lot(lot(SL.emptyInventory(), 5, ''), 5, '');
  same([packet(SL.pourLots(bare, bare.lots.map(l => l.id), 10, laptop()))].map(l => [l.year, SL.percentOf(l)]), [[null, null]]);
});
test('one packet, an empty one, one on order, one of another variety or in grams, or nothing in it can’t be poured', () => {
  const more = [{ status: 'ordered' }, { key: 'v:other' }, { unit: 'g' }].reduce((inv, x) => SL.addLot(inv, { key: KEY, unit: 'seeds', quantity: 5, ...x }, before()), SL.addLot(TWO, { key: KEY, unit: 'seeds', quantity: 0 }, before()));
  for (const l of more.lots.slice(2)) assert.throws(() => SL.pourLots(more, [A, l.id], 25, laptop()), /poured into one/);
  assert.throws(() => SL.pourLots(TWO, [A, A], 20, laptop()), /two packets or more/);
  for (const n of ['', 0, -1, 1.5]) assert.throws(() => SL.pourLots(TWO, [A, B], n, laptop()), /In it now/);
});
test('a sowing of 10 recorded before is taken back after: its seed is in the packet, and in the next one if that was poured too', () => {
  const sown = sow(farm(TWO), 0, 10, laptop), one = poured(sown, [A, B], 74, laptop);
  same([shelf(unsow(one, 0, laptop)), shelf(one)], [[84], [74]]);
  const third = { ...one, seedInventory: lot(one.seedInventory, 6, 2024, 90, '1') }, two = poured(third, SL.lotsFor(third.seedInventory, KEY).map(l => l.id), 80, laptop), back = unsow(two, 0, laptop);
  same([shelf(back), SL.pouredIn(back.seedInventory, SL.lotsFor(back.seedInventory, KEY)[0]).map(l => l.lotNumber).sort()], [[90], ['1', '53616', '65785']]);
});
test('the packet was deleted: seed taken back after stands on its own lot again, and is not lost from sight', () => {
  const one = poured(sow(farm(TWO), 0, 10, laptop), [A, B], 74, laptop), gone = { ...one, seedInventory: SL.deleteLot(one.seedInventory, last(one), laptop()) };
  same([shelf(gone), shelf(unsow(gone, 0, laptop))], [[], [10]]);
});
test('counted in this season’s count before they were poured: the packet is counted; with one of them not counted it is still to count', () => {
  const eng = E.create(farm(TWO), Lib), seen = inv => { const list = SL.countList(eng, inv, { today: TODAY, year: 2027 }).rows.filter(r => r.stockKey === KEY); return list.map(r => [r.lot && r.lot.quantity, r.counted, r.mark && r.mark.was]); };
  const a = SL.countLot(TWO, A, { quantity: 18 }, laptop()), both = SL.countLot(a, B, { quantity: 60 }, laptop());
  same([seen(SL.pourLots(both, [A, B], 78, laptop())), seen(SL.pourLots(a, [A, B], 82, laptop()))], [[[78, true, 84]], [[82, false, null]]]);
});

// ── two devices, joined both ways round; and the joined plan with each of the two again, as the next save of each does ──
function joined(start, a, b, holds, again = true) {
  for (const [mine, theirs] of [[a, b], [b, a]]) {
    const res = M.merge(start, mine, theirs);
    assert.ok(res.ok, JSON.stringify(res).slice(0, 300));
    holds(res.plan, res.report);
    if (!again) continue;
    const next = M.merge(theirs, sow(theirs, 3, 1, phone), res.plan);
    assert.ok(next.ok, 'joined again: ' + JSON.stringify(next).slice(0, 300));
    same(total(next.plan), total(res.plan) - 1);
  }
}
const START = farm(TWO), quiet = r => r.items.filter(x => x.kind === 'seed-short' || x.kind === 'same-box');
test('poured here while the phone sows 10: 70 are left of 80, whichever is joined to the other', () => {
  joined(START, poured(START, [A, B], 80, laptop), sow(START, 0, 10, phone), (plan, report) => same([shelf(plan), quiet(report)], [[70], []]));
});
test('the phone sowed more than the first lot held: both lots’ seed comes off the packet', () => {
  joined(START, poured(START, [A, B], 84, laptop), sow(START, 0, 50, phone), (plan, report) => same([shelf(plan), quiet(report)], [[34], []]));
});
test('5 sown from the first lot here before it was poured, and all 20 of it on the phone: the 25 are out of the packet, and it is short only of what no lot held', () => {
  joined(START, poured(sow(START, 1, 5, laptop), [A, B], 79, laptop), sow(START, 0, 20, phone), (plan, report) => same([shelf(plan), quiet(report)], [[59], []]));
  joined(START, poured(sow(START, 1, 5, laptop), [A, B], 79, laptop), sow(START, 0, 84, phone), (plan, report) => same([shelf(plan), report.items.filter(x => x.kind === 'seed-short').length], [[0], 1]), false);
});
test('the phone takes back a sowing of 10 made before, or counts a lot again: the packet has that much more', () => {
  const start = sow(START, 0, 10, before);
  joined(start, poured(start, [A, B], 74, laptop), unsow(start, 0, phone), plan => same(shelf(plan), [84]));
  joined(START, poured(START, [A, B], 84, laptop), { ...START, seedInventory: SL.updateLot(TWO, B, { quantity: 70 }, 'count', phone()) }, plan => same(shelf(plan), [90]));
});
test('both devices pour the same two packets, whatever they count in them: no seed is made and none is lost', () => {
  joined(START, poured(START, [A, B], 84, laptop), poured(START, [A, B], 84, phone), plan => same(total(plan), 84));
  joined(START, sow(poured(START, [A, B], 84, laptop), 0, 30, laptop), poured(START, [A, B], 84, phone), plan => same(total(plan), 54));
  for (const n of [80, 50, 90, 1]) joined(START, poured(START, [A, B], n, laptop), poured(START, [A, B], n, phone), (plan, report) => same([total(plan), quiet(report)], [n, []]), n > 1);
});
test('both devices pour the same two packets and count differently: the cloud’s count stands whole, and both are said once', () => {
  for (const [x, y] of [[90, 50], [83, 80], [42, 83]]) for (const [mine, theirs] of [[x, y], [y, x]]) {
    const { plan, report } = M.merge(START, poured(START, [A, B], mine, laptop), poured(START, [A, B], theirs, phone));
    same([total(plan), quiet(report).map(z => [z.mine, z.theirs])], [theirs, [[mine, theirs]]]);
  }
  // one seed fewer found on both, where one had sown 50 first
  const other = farm(lot(lot(SL.emptyInventory(), 64, 2025, 96, '1'), 20, 2026, 97, '2')), ids = other.seedInventory.lots.map(l => l.id);
  joined(other, poured(other, ids, 83, laptop), poured(sow(other, 0, 50, phone), ids, 33, phone), (plan, report) => same([total(plan), quiet(report)], [33, []]));
  // a packet counted again on both after it was poured, and one on one side only
  const one = poured(START, [A, B], 80, laptop), again = (n, who) => ({ ...one, seedInventory: SL.updateLot(one.seedInventory, last(one), { quantity: n }, 'count', who()) });
  same((({ plan, report }) => [shelf(plan), quiet(report).map(z => [z.mine, z.theirs])])(M.merge(one, again(75, laptop), again(70, phone))), [[70], [[75, 70]]]);
});
test('counts by hand of single packets beside a pour are counts of their own, and each is kept', () => {
  const count = (plan, id, n, who) => ({ ...plan, seedInventory: SL.updateLot(plan.seedInventory, id, { quantity: n }, 'count', who()) });
  joined(START, poured(count(START, A, 16, laptop), [A, B], 80, laptop), count(START, B, 60, phone), (plan, report) => same([shelf(plan), quiet(report)], [[76], []]));
  joined(START, poured(START, [A, B], 80, laptop), count(START, A, 18, phone), (plan, report) => same([shelf(plan), quiet(report)], [[78], []]));
  // a packet the phone has not heard of, entered as 400 and put right to 40 before it was poured
  const more = farm(lot(TWO, 400, 2025, 90, '9')), C = last(more);
  joined(START, poured(count(more, C, 40, laptop), [A, C], 60, laptop), count(START, A, 18, phone), (plan, report) => same([shelf(plan).sort(), quiet(report)], [[58, 64], []]));
});
test('both devices pour the same packets in another order, or count the packet after they poured it: the seed is counted once', () => {
  const four = farm(lot(lot(TWO, 16, 2024, 90, '3'), 30, 2024, 90, '4')), [, , C, D] = four.seedInventory.lots.map(l => l.id);
  const twice = (who, first, then, n) => { const p = first.reduce((plan, ids) => poured(plan, ids, sumOf(plan, ids), who), four), into = p.seedInventory.lots.filter(l => l.pouredFrom).map(l => l.id); return poured(p, [...into, ...then], n, who); };
  const sumOf = (plan, ids) => plan.seedInventory.lots.filter(l => ids.includes(l.id)).reduce((n, l) => n + l.quantity, 0);
  joined(four, twice(laptop, [[A, B]], [C], 95), twice(phone, [[A, C]], [B], 95), (plan, report) => same([total(plan), quiet(report)], [125, []]));
  joined(four, twice(laptop, [[A, B], [C, D]], [], 120), twice(phone, [[A, B], [C, D]], [], 120), (plan, report) => same([total(plan), quiet(report)], [120, []]));
  const card = (n, who, at = 84) => { const p = poured(START, [A, B], at, who); return { ...p, seedInventory: SL.updateLot(p.seedInventory, last(p), { quantity: n }, 'count', who()) }; };
  joined(START, card(80, laptop), card(80, phone), (plan, report) => same([total(plan), quiet(report)], [80, []]));
  for (const [mine, theirs, n, said] of [[card(80, laptop), poured(START, [A, B], 70, phone), 70, [80, 70]], [poured(START, [A, B], 70, laptop), card(75, phone, 80), 75, [70, 75]]]) {
    same((({ plan, report }) => [total(plan), quiet(report).map(z => [z.mine, z.theirs])])(M.merge(START, mine, theirs)), [n, [said]]);
  }
});
test('the seed both poured was counted together with other seed on one of them: nobody can say whose count holds, so the plans are not joined', () => {
  const big = farm(lot(TWO, 400, 2024, 90, '3')), C = last(big), m = poured(big, [A, B], 80, laptop), t = poured(big, [A, B], 80, phone), one = poured(big, [A, B], 80, laptop);
  const asks = (start, a, b) => { for (const [x, y] of [[a, b], [b, a]]) { const res = M.merge(start, x, y); assert.ok(!res.ok && /can’t be joined/.test(res.why), JSON.stringify([res.ok, res.why])); } };
  asks(big, poured(m, [last(m), C], 120, laptop), t);
  asks(big, poured(big, [A, B, C], 120, laptop), t);
  asks(one, poured(big, [A, B], 81, laptop), poured(one, [last(one), C], 440, phone));
  // the first count is put right on the card to what the lots were said to hold, while the pour is undone elsewhere and another made
  asks(one, { ...one, seedInventory: SL.updateLot(one.seedInventory, last(one), { quantity: 84 }, 'count', laptop()) }, poured(big, [A, C], 410, phone));
  // only one of them counted: its count stands
  joined(big, poured(big, [A, B, C], 120, laptop), poured(big, [A, B], 84, phone), (plan, report) => same([total(plan), quiet(report)], [120, []]));
  // as many lots on both, and not the same ones: B was put down as 400
  const wrong = farm(lot(lot(lot(SL.emptyInventory(), 20, 2025, 96, '1'), 400, 2026, 97, '2'), 16, 2024, 90, '3')), [P, Q, R] = wrong.seedInventory.lots.map(l => l.id);
  asks(wrong, poured(wrong, [P, Q], 60, laptop), poured(wrong, [P, R], 30, phone));
  // two pours counted before: one device poured the first again, the other poured both packets into one. The second count is of other seed
  const four = farm(lot(lot(TWO, 400, 2024, 90, '3'), 30, 2024, 90, '4')), [, , X, Y] = four.seedInventory.lots.map(l => l.id), first = poured(four, [A, B], 80, before), pair = poured(first, [X, Y], 70, before);
  for (const n of [81, 84]) asks(pair, poured(four, [A, B], n, laptop), poured(pair, [last(first), last(pair)], 150, phone));
  // turned to grams after it was counted: a count of seeds can't be taken off grams
  const grams = (p, who) => ({ ...p, seedInventory: SL.moveLot(p.seedInventory, last(p), { unit: 'g', quantity: 2 }, who()) });
  asks(START, grams(poured(START, [A, B], 80, laptop), laptop), grams(poured(START, [A, B], 80, phone), phone));
});
test('a full packet of a poured one is what was counted in it as it was poured, also after a join', () => {
  const full = plan => plan.seedInventory.lots.filter(l => l.pouredFrom && l.quantity > 0).map(l => SL.packetOf(plan.seedInventory, l).size);
  same([full(poured(START, [A, B], 50, laptop)), full(poured(START, [A, B], 84, laptop))], [[50], [84]]);
  // both poured them: one packet has the seed, and it is the one whose count stands
  for (const [mine, theirs, n] of [[90, 50, 50], [80, 70, 70], [50, 90, 90], [80, 84, 80], [84, 80, 80]]) same([mine, theirs, (plan => plan.seedInventory.lots.filter(l => l.quantity > 0).map(l => [l.quantity, SL.packetOf(plan.seedInventory, l).size]))(M.merge(START, poured(START, [A, B], mine, laptop), poured(START, [A, B], theirs, phone)).plan)], [mine, theirs, [[n, n]]]);
  for (const n of [80, 90]) joined(START, poured(START, [A, B], n, laptop), poured(START, [A, B], n, phone), plan => assert.ok(full(plan).length && full(plan).every(x => x === n), JSON.stringify(full(plan))));
  // two devices sowed more from a packet than it held: the join's own line for that is not how the packet was entered
  joined(START, sow(START, 0, 60, laptop), sow(START, 1, 60, phone), (plan, report) => same([quiet(report).some(x => x.kind === 'seed-short'), plan.seedInventory.lots.map(l => SL.packetOf(plan.seedInventory, l).size)], [true, [20, 64]]), false);
});
test('a pour is undone here, or undone and made again, while the phone counts the packet: the plans are joined, and one count stands', () => {
  const one = poured(START, [A, B], 80, laptop), counted = { ...one, seedInventory: SL.updateLot(one.seedInventory, last(one), { quantity: 75 }, 'count', phone()) };
  joined(one, START, counted, (plan, report) => same([shelf(plan), quiet(report)], [[75], []]));
  // poured again with another count: two counts of the same seed, so the cloud's stands and both are said
  const again = poured(START, [A, B], 82, laptop);
  for (const [mine, theirs, n, said] of [[again, counted, 75, [82, 75]], [counted, again, 82, [75, 82]]]) same((({ plan, report }) => [total(plan), quiet(report).map(z => [z.mine, z.theirs])])(M.merge(one, mine, theirs)), [n, [said]]);
  // the count put right on the card is what the lots were said to hold: it is a count all the same
  const right = { ...one, seedInventory: SL.updateLot(one.seedInventory, last(one), { quantity: 84 }, 'count', phone()) };
  for (const [mine, theirs, n, said] of [[right, again, 82, [84, 82]], [again, right, 84, [82, 84]]]) same((({ plan, report }) => [total(plan), quiet(report).map(z => [z.mine, z.theirs])])(M.merge(one, mine, theirs)), [n, [said]]);
  joined(one, poured(START, [A, B], 84, laptop), counted, (plan, report) => same([total(plan), quiet(report)], [75, []]));
  joined(one, poured(START, [A, B], 84, laptop), one, plan => same(shelf(plan), [84]));
  joined(one, poured(START, [A, B], 84, laptop), sow(one, 0, 10, phone), (plan, report) => same([total(plan), quiet(report)], [74, []]));
});
test('two pours are undone here, one on top of the other, while the phone pours on from the last: every packet the seed went through stays', () => {
  const four = farm(lot(lot(TWO, 40, 2024, 90, '3'), 50, 2024, 90, '4')), [, , C, D] = four.seedInventory.lots.map(l => l.id), one = poured(four, [A, B], 80, before), two = poured(one, [last(one), C], 120, before);
  joined(two, four, poured(two, [last(two), D], 170, phone), (plan, report) => same([shelf(plan), quiet(report), SL.pouredIn(plan.seedInventory, SL.lotsFor(plan.seedInventory, KEY)[0]).map(l => l.lotNumber).sort()], [[170], [], ['3', '4', '53616', '65785']]));
  // two packets undone and all of it poured into one here; the phone counts one of the two again, so only that one is in the joined plan
  const pair = poured(poured(four, [A, B], 80, before), [C, D], 85, before), [first] = pair.seedInventory.lots.filter(l => l.pouredFrom).map(l => l.id);
  const res = M.merge(pair, poured(four, [A, B, C, D], 172, laptop), { ...pair, seedInventory: SL.updateLot(pair.seedInventory, first, { quantity: 82 }, 'count', phone()) });
  same([res.ok, /can’t be joined/.test(res.why)], [false, true]);
});
test('a third device that poured the same seed is told what is in the packet, and not what is in the one that gave way', () => {
  const cloud = M.merge(START, sow(poured(START, [A, B], 90, laptop), 0, 10, laptop), poured(START, [A, B], 50, phone)).plan;
  same((({ plan, report }) => [total(plan), quiet(report).map(z => [z.mine, z.theirs])])(M.merge(START, poured(START, [A, B], 70, device('tablet')), cloud)), [40, [[70, 50]]]);
});
test('poured twice here while the phone sows from the first lots: it comes off the last packet', () => {
  const three = farm(lot(TWO, 6, 2024, 90, '1')), C = last(three), one = poured(three, [A, B], 84, laptop), two = poured(one, [C, last(one)], 90, laptop);
  joined(three, two, sow(three, 0, 25, phone), (plan, report) => same([shelf(plan), quiet(report)], [[65], []]));
  const start = sow(farm(lot(TWO, 6, 2027, 90, '1')), 0, 10, before), first = poured(start, [A, B], 74, laptop), again = poured(first, [last(start), last(first)], 80, laptop);
  joined(first, unsow(first, 0, phone), again, plan => same(shelf(plan), [90]));
  joined(start, again, unsow(start, 0, phone), plan => same(shelf(plan), [90]));
});
test('Undo of a pour that both know: both lots are as they were, and where the phone had sown from the packet it stays poured', () => {
  const one = poured(START, [A, B], 84, laptop);
  joined(one, START, one, plan => same(shelf(plan), [20, 64]));
  joined(one, START, sow(one, 0, 10, phone), plan => same(total(plan), 74));
  const first = poured(START, [A, B], 80, laptop);   // undone and poured again to put its count right, while the phone sows from the first pour
  joined(first, poured(START, [A, B], 82, laptop), sow(first, 0, 10, phone), (plan, report) => same([total(plan), quiet(report)], [72, []]));
});
test('the packet or one of its lots is turned to grams on the other device: the plans are not joined, and the reason is said', () => {
  const grams = SL.moveLot(TWO, B, { unit: 'g', quantity: 2 }, phone());
  for (const [mine, theirs] of [[poured(START, [A, B], 84, laptop), farm(grams)], [farm(grams), poured(START, [A, B], 84, laptop)]]) { const res = M.merge(START, mine, theirs); same([res.ok, /another unit/.test(res.why)], [false, true]); }
});
test('any run of sowings, take-backs, counts and pours on two devices adds up: what was there, and what each did', () => {
  // what the join leaves out of the total: this device's counts of seed that both counted as they poured it. null: they counted it with
  // different other seed, so it has to be asked
  const left = (start, ...sides) => {
    const known = new Set(start.seedInventory.lots.map(l => l.id)), groups = [];
    sides.forEach((plan, side) => plan.seedInventory.lots.filter(l => l.pouredFrom && !known.has(l.id)).forEach(l => {
      const lots = id => { const x = plan.seedInventory.lots.find(y => y.id === id); return x.pouredFrom ? x.pouredFrom.flatMap(y => lots(y.id)) : [id]; };
      const one = { lots: [new Set(), new Set()], under: [new Set(), new Set()], typed: [0, 0], counted: [false, false] }, typed = plan.seedInventory.adjustments.filter(e => e.lotId === l.id && e.reason === 'Counted as it was poured').map(e => e.after.quantity - e.before.quantity);
      lots(l.id).forEach(id => { one.lots[side].add(id); if (typed.length) one.under[side].add(id); }); one.typed[side] = typed[0] || 0; one.counted[side] = typed.length > 0;
      for (const g of groups.filter(x => x.lots.some(ids => [...ids].some(id => one.lots[side].has(id))))) {
        groups.splice(groups.indexOf(g), 1);
        for (const k of [0, 1]) { g.lots[k].forEach(id => one.lots[k].add(id)); g.under[k].forEach(id => one.under[k].add(id)); one.typed[k] += g.typed[k]; one.counted[k] = one.counted[k] || g.counted[k]; }
      }
      groups.push(one);
    }));
    const both = groups.filter(g => g.counted[0] && g.counted[1]);
    return both.some(g => [...g.under[0]].sort().join() !== [...g.under[1]].sort().join()) ? null : both.reduce((n, g) => n + g.typed[0], 0);
  };
  let asked = 0;
  for (let seed = 1; seed <= 120; seed++) {
    let r = seed * 2654435761 % 4294967296;
    const next = n => { r = (r * 1664525 + 1013904223) % 4294967296; return Math.floor(r / 4294967296 * n); };
    const step = (plan, who, mine) => {
      const have = SL.lotsFor(plan.seedInventory, KEY).filter(l => l.quantity > 0), at = mine[next(mine.length)], done = p => p.workflow && (p.done || {}).sow, is = done(plan.plantings.find(p => p.id === SOWINGS[at].id));
      if (next(3) === 0 && have.length > 1) { const pick = have.slice(next(have.length - 1)); return poured(plan, pick.map(l => l.id), Math.max(1, pick.reduce((n, l) => n + l.quantity, 0) + (who === laptop ? next(9) - 4 : who === phone && seed % 2 ? next(5) - 2 : 0)), who); }   // the seed is counted as it is poured: on the laptop, and in every other run on the phone too
      if (is) return unsow(plan, at, who);
      return total(plan) > 60 ? sow(plan, at, 1 + next(30), who) : plan;
    };
    let start = farm(lot(lot(TWO, 40, 2024, 90, '3'), 50, 2023, 88, '4'));
    for (let n = next(3); n > 0; n--) start = step(start, before, [0, 1]);
    let a = start, b = start;
    for (let n = 1 + next(4); n > 0; n--) a = step(a, laptop, [0]);
    for (let n = 1 + next(4); n > 0; n--) b = step(b, phone, [1]);
    for (const [mine, theirs] of [[a, b], [b, a]]) {
      const res = M.merge(start, mine, theirs), out = left(start, mine, theirs), all = total(a) + total(b) - total(start);
      if (out === null) { assert.ok(!res.ok && /can’t be joined/.test(res.why), JSON.stringify([seed, res.ok, res.why])); asked++; continue; }
      assert.ok(res.ok, JSON.stringify([seed, res.why]));
      same([seed, total(res.plan)], [seed, all - out]);
      assert.ok(res.plan.seedInventory.lots.every(l => l.quantity >= 0));
      const again = M.merge(theirs, sow(theirs, 3, 1, phone), res.plan);
      assert.ok(again.ok, JSON.stringify([seed, 'joined again', again.why]));
      same(total(again.plan), total(res.plan) - 1);
    }
  }
  assert.ok(asked > 0 && asked < 60, 'asked ' + asked);
});

const failed = details.map(d => d.name);
console.log(JSON.stringify({ passed, of: passed + failed.length, failed, details }));
process.exit(failed.length ? 1 : 0);
