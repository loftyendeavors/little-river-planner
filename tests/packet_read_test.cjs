'use strict';
// New packets taken in from the codes on their labels (js/packetread.js), without a browser: which lot of the stock each is, what is
// saved, and what is left to the grower.
// usage: node packet_read_test.cjs <app-dir>
const path = require('path'), assert = require('assert');
const at = f => require(path.resolve(process.argv[2], 'js', f));
const SL = at('seedlib.js'), P = at('packetread.js'), M = at('merge.js');
const YEAR = 2027, varieties = [{ id: 'red', name: 'Red One', sku: '5576', source: 'Farm entry' }, { id: 'kale', name: 'Curly', sku: '7282' }, { id: 'pea', name: 'Tall', sku: '4120G.11' }];
let n = 0;
const ctx = () => ({ now: `2026-12-29T10:00:${String(n).padStart(2, '0')}.000Z`, today: '2026-12-29', uid: () => `u${++n}`, year: YEAR, name: '' });
const stock = (...lots) => lots.reduce((lib, lot) => SL.addLot(lib, { unit: 'seeds', year: '', packs: 1, ...lot }, ctx()), SL.emptyInventory());
const rowsOf = lib => {
  const marks = ((lib.counts || {})[SL.countId(lib, YEAR)] || {}).rows || {};
  return lib.lots.filter(l => l.status === 'usable').map(lot => ({ lot, stockKey: lot.key, unit: lot.unit, packet: SL.packetOf(lib, lot), mark: marks[lot.id] || null }));
};
const look = (...texts) => P.gather([texts.map(text => ({ text }))]);
const meet = (lib, seen, more) => P.match(seen, { rows: rowsOf(lib), inventory: lib, varieties, ...more });
const size = (code, n) => ({ sizes: new Map([[code, n]]) });
const red = more => ({ key: 'v:red', quantity: 250, packSize: 250, productCode: '5576.50', ...more });
const holds = lib => lib.lots.map(l => [l.key.slice(2), l.quantity, l.lotNumber, l.status]);
const details = [];
let passed = 0;
function test(name, run) {
  try {
    run();
    passed++;
  } catch (e) {
    details.push({ name, error: String(e.message).slice(0, 700) });
  }
}

test('a label’s code says product, size and lot, and any other code is no packet', () => {
  assert.deepStrictEqual(['5576.48-116529', '5162G.48-108246', '7282-C', '7282-C;VIT31-14', 'VIT31-14', 'https://example.com/5576.48-116529', '012345678905'].map(t => P.read(t)),
    [{ code: '5576.48', base: '5576', lot: '116529' }, { code: '5162G.48', base: '5162G', lot: '108246' }, { code: '7282-C', base: '7282', lot: '' }, { code: '7282-C', base: '7282', lot: '' }, null, null, null]);
});
test('a label that says its product twice is one packet, and the one beside it another', () => {
  const at = (x, y, w) => [[x, y], [x + w, y], [x + w, y + 30], [x, y + 30]];
  const seen = [['7282-C;VIT31-14', at(940, 470, 350)], ['7282-C', at(1005, 805, 180)], ['VIT31-14', at(985, 860, 225)], ['7282-C', at(285, 815, 175)]].map(([text, box]) => ({ text, at: box }));
  assert.deepStrictEqual(P.onePer(seen).map(c => c.at[0][0]), [940, 285]);
});
test('three packets seen, then two of the same three, are three', () => assert.deepStrictEqual(P.gather([['7282-C', '7282-C', '7282-C'], ['7282-C', '7282-C']].map(l => l.map(text => ({ text })))).map(p => p.n), [3]));
test('a packet bought and on the list is counted full, and takes its lot number', () => {
  const lib = stock({ key: 'v:red', quantity: 250, packSize: 250, productCode: '5576.50' }), after = P.take(lib, meet(lib, look('5576.50-116529')), ctx());
  assert.deepStrictEqual(holds(after), [['red', 250, '116529', 'usable']]);
  assert.ok(rowsOf(after)[0].mark, 'counted');
});
test('the same packets looked at again change nothing', () => {
  const lib = stock({ key: 'v:red', quantity: 250, packSize: 250, productCode: '5576.50' }), once = P.take(lib, meet(lib, look('5576.50-116529')), ctx());
  assert.deepStrictEqual(meet(once, look('5576.50-116529'))[0].does, []);
});
test('one lot in two sizes of packet is two lots of the stock, and an unknown size is asked first', () => {
  const lib = stock(red()), look3 = look('5576.50-116529', '5576.48-116529', '5576.48-116529'), before = meet(lib, look3);
  assert.deepStrictEqual(before.map(p => [p.does.map(d => Object.keys(d)[0]), p.size, p.ask, p.takes]), [[['count'], 250, false, 1], [[], 0, true, 0]]);
  const after = P.take(lib, meet(lib, look3, size('5576.48', 50)), ctx());
  assert.deepStrictEqual(holds(after), [['red', 250, '116529', 'usable'], ['red', 100, '116529', 'usable']]);
  assert.deepStrictEqual(meet(after, look3).map(p => p.does), [[], []], 'and a second look adds neither again');
  assert.deepStrictEqual(meet(lib, look3, size('5576.48', 0))[1].why, 'out');
});
test('a packet on order arrives: one of two, and the other goes on waiting', () => {
  const lib = stock({ key: 'v:pea', quantity: 200, packSize: 100, packs: 2, status: 'ordered', productCode: '4120G.11' }), after = P.take(lib, meet(lib, look('4120G.11-120001')), ctx());
  assert.deepStrictEqual(holds(after).sort(), [['pea', 100, '', 'ordered'], ['pea', 100, '120001', 'usable']]);
});
test('a started packet is not filled up by a sealed one like it, with a lot number or without', () => {
  for (const [lot, text, code] of [['', '7282-C', '7282-C'], ['116529', '5576.50-116529', '5576.50']]) {
    const key = lot ? 'v:red' : 'v:kale', [p] = meet(stock({ key, quantity: 100, packSize: 250, productCode: code, lotNumber: lot }), look(text));
    assert.deepStrictEqual([p.open, p.does, p.size], [true, [{ add: 1 }], 250]);
    assert.deepStrictEqual(holds(P.take(stock({ key, quantity: 100, packSize: 250, productCode: code, lotNumber: lot }), [p], ctx())).map(l => l[1]), [100, 250]);
  }
});
test('one of a lot’s three packets seen leaves the lot to the grower', () => {
  const [p] = meet(stock({ key: 'v:kale', quantity: 300, packSize: 100, packs: 3, productCode: '7282-C' }), look('7282-C'));
  assert.deepStrictEqual([p.does, p.takes, p.why], [[], 0, 'part']);
});
test('a code on two varieties, or on none, is left to the grower', () => {
  assert.strictEqual(meet(stock(), look('9999.11-100000'))[0].why, 'product');
  assert.strictEqual(P.match(look('7282-C'), { rows: [], inventory: stock(), varieties: [...varieties, { id: 'twin', name: 'Twin', sku: '7282' }] })[0].why, 'product');
});
test('the same number at the other seller is another product', () => {
  const own = [{ id: 'red', name: 'Red One', sku: '3215', supplier: 'Johnny’s Selected Seeds' }], met = text => P.match(look(text), { rows: [], inventory: stock(), varieties: own })[0].why;
  assert.deepStrictEqual([met('3215.11-100000'), met('3215-C')], ['', 'product']);
});
test('a lot entered without a product code is the packet’s when its size is, and is not added again', () => {
  for (const status of ['usable', 'ordered']) {
    const lib = stock(red({ productCode: '', status })), [p] = meet(lib, look('5576.50-116529'), size('5576.50', 250)), after = P.take(lib, [p], ctx());
    assert.deepStrictEqual(holds(after), [['red', 250, '116529', 'usable']], status);
    assert.strictEqual(meet(after, look('5576.50-116529'))[0].why, 'counted', 'its code is kept, so the size is not asked again');
  }
  assert.deepStrictEqual(meet(stock(red({ productCode: '5576' })), look('5576.48-116529'), size('5576.48', 50))[0].does, [{ add: 1 }], 'another size is another packet');
  assert.strictEqual(meet(stock(red({ productCode: '' })), look('5576.50-116529'))[0].ask, true, 'the size is not taken from it');
});
test('the lot of the very number comes first, whichever was entered first, and an unnumbered one is not another’s', () => {
  const lib = stock(red(), red({ lotNumber: '116529' })), [a, b] = lib.lots;
  assert.deepStrictEqual(meet(lib, look('5576.50-116529'))[0].does, [{ count: b.id }]);
  assert.deepStrictEqual(meet(lib, look('5576.50-120001', '5576.50-116529')).map(p => p.does), [[{ count: a.id }], [{ count: b.id }]]);
});
test('one packet seen uses up one counted lot, and the next is new', () => {
  const lib = [1, 2].reduce(l => P.take(l, meet(l, look('5576.50-116529'), { ...size('5576.50', 250), more: new Set(['5576.50|116529']) }), ctx()), stock());
  assert.deepStrictEqual(holds(lib).map(l => l[1]), [250, 250]);
  assert.deepStrictEqual(['1', '11', '111'].map(n => meet(lib, look(...[...n].map(() => '5576.50-116529')))[0]).map(p => [p.why, p.takes]), [['counted', 0], ['counted', 0], ['', 1]]);
});
test('a packet like one counted already can still be a new one, and one on order comes in with it', () => {
  const had = stock(red()), once = P.take(had, meet(had, look('5576.50-116529')), ctx()), lib = SL.addLot(once, { unit: 'seeds', year: '', packs: 1, status: 'ordered', ...red() }, ctx());
  assert.strictEqual(meet(lib, look('5576.50-116529'))[0].why, 'counted');
  const after = P.take(lib, meet(lib, look('5576.50-116529'), { more: new Set(['5576.50|116529']) }), ctx());
  assert.deepStrictEqual(holds(after), [['red', 250, '116529', 'usable'], ['red', 250, '116529', 'usable']]);
});
test('a lot kept in grams, one with other seeds to the packet, and an order whose amount was changed are left to the grower', () => {
  const why = (lot, text, more) => (([p]) => [p.why, p.does])(meet(stock(lot), look(text), more));
  assert.deepStrictEqual(why(red({ unit: 'g', quantity: 5, packSize: 5 }), '5576.50-116529'), ['grams', []]);
  assert.deepStrictEqual(why(red({ packSize: '' }), '5576.50-116529', size('5576.50', 100)), ['unlike', []]);
  assert.deepStrictEqual(why(red({ packSize: 100, packs: 2, quantity: 180, status: 'ordered' }), '5576.50-116529'), ['part', []]);
});
test('one lot whose packets carry two lot numbers: on hand it is the grower’s, counted it stays counted, on order all of it comes', () => {
  const two = red({ quantity: 500, packs: 2 }), both = look('5576.50-116529', '5576.50-120001'), lib = stock(two);
  assert.deepStrictEqual(meet(lib, both).map(p => [p.does, p.takes, p.why]), [[[], 0, 'part'], [[], 0, 'part']]);
  const counted = SL.countLot(lib, lib.lots[0].id, { quantity: 500 }, ctx());
  assert.deepStrictEqual(meet(counted, both).map(p => [p.does, p.why]), [[[], 'counted'], [[], 'counted']]);
  const came = stock({ ...two, status: 'ordered' }), after = P.take(came, meet(came, both), ctx());
  assert.deepStrictEqual(holds(after).sort(), [['red', 250, '116529', 'usable'], ['red', 250, '120001', 'usable']]);
});
test('a started packet is said as one while more is on order', () => {
  const [p] = meet(stock(red({ quantity: 100, lotNumber: '116529' }), red({ status: 'ordered' })), look('5576.50-116529'));
  assert.deepStrictEqual([p.open, p.takes], [true, 1]);
});
test('an old packet that is left out holds on to no order and no lot of the new one beside it, whichever is read first', () => {
  const old = red({ quantity: 100, lotNumber: '116529' }), labels = ['5576.50-116529', '5576.50-120001'];
  for (const status of ['ordered', 'usable']) for (const texts of [labels, [...labels].reverse()]) {
    const lib = stock(old, red({ status })), after = P.take(lib, meet(lib, look(...texts)).filter(p => !p.open), ctx());
    assert.deepStrictEqual(holds(after), [['red', 100, '116529', 'usable'], ['red', 250, '120001', 'usable']], `${status}, ${texts[0]}`);
  }
  const lib = stock(red({ status: 'ordered' })), [, two] = meet(lib, look('5576.50-116529', '5576.50-120001'), { flip: new Set(['5576.50|116529']) });
  assert.deepStrictEqual(two.does, [{ receive: lib.lots[0].id, n: 1 }], 'nor does one the grower left out');
});
test('a packet used up, poured away or set aside on the list may still lie in the bin, and is said', () => {
  const gone = stock(red({ quantity: 0, lotNumber: '116529' })), aside = stock(red({ status: 'excluded', lotNumber: '116529' })), pair = stock(red({ lotNumber: '116529', quantity: 60 }), red({ lotNumber: '120001', quantity: 70 }));
  const poured = SL.pourLots(pair, pair.lots.map(l => l.id), 130, ctx());
  assert.deepStrictEqual([gone, aside, poured].map(lib => meet(lib, look('5576.50-116529'))[0].open), [true, true, true]);
  assert.strictEqual(meet(gone, look('5576.50-120001'))[0].open, false, 'another lot number is another packet');
});
test('two devices that took in the same packets have them once when joined', () => {
  const start = { gardens: [], beds: [], plantings: [], crops: [], varieties, seedInventory: stock(red()) }, on = () => ({ ...start, seedInventory: P.take(start.seedInventory, meet(start.seedInventory, look('5576.50-116529', '7282-C', '7282-C'), size('7282-C', 100)), ctx()) });
  const { ok, plan, why } = M.merge(start, on(), on());
  assert.ok(ok, why);
  assert.deepStrictEqual(holds(plan.seedInventory), [['red', 250, '116529', 'usable'], ['kale', 200, '', 'usable']]);
});

const failed = details.map(d => d.name);
console.log(JSON.stringify({ passed, of: passed + failed.length, failed, details }));
