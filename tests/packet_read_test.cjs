'use strict';
// New packets taken in from the codes on their labels (js/packetread.js), without a browser: which lot of the stock each is, what is
// saved, and what is left to the grower.
// usage: node packet_read_test.cjs <app-dir>
const path = require('path'), assert = require('assert');
const at = f => require(path.resolve(process.argv[2], 'js', f));
const SL = at('seedlib.js'), P = at('packetread.js');
const YEAR = 2027, varieties = [{ id: 'red', name: 'Red One', sku: '5576', source: 'Farm entry' }, { id: 'kale', name: 'Curly', sku: '7282' }, { id: 'pea', name: 'Tall', sku: '4120G.11' }];
let n = 0;
const ctx = () => ({ now: `2026-12-29T10:00:${String(n).padStart(2, '0')}.000Z`, today: '2026-12-29', uid: () => `u${++n}`, year: YEAR, name: '' });
const stock = (...lots) => lots.reduce((lib, lot) => SL.addLot(lib, { unit: 'seeds', year: '', packs: 1, ...lot }, ctx()), SL.emptyInventory());
const rowsOf = lib => {
  const marks = ((lib.counts || {})[SL.countId(lib, YEAR)] || {}).rows || {};
  return lib.lots.filter(l => l.status === 'usable').map(lot => ({ lot, stockKey: lot.key, unit: lot.unit, packet: SL.packetOf(lib, lot), mark: marks[lot.id] || null }));
};
const look = (...texts) => P.gather([texts.map(text => ({ text }))]);
const meet = (lib, seen) => P.match(seen, { rows: rowsOf(lib), lots: lib.lots, varieties });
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
  const lib = stock({ key: 'v:red', quantity: 250, packSize: 250, productCode: '5576.50' }), after = P.take(lib, meet(lib, look('5576.50-116529')), new Map(), ctx());
  assert.deepStrictEqual(holds(after), [['red', 250, '116529', 'usable']]);
  assert.ok(rowsOf(after)[0].mark, 'counted');
});
test('the same packets looked at again change nothing', () => {
  const lib = stock({ key: 'v:red', quantity: 250, packSize: 250, productCode: '5576.50' }), once = P.take(lib, meet(lib, look('5576.50-116529')), new Map(), ctx());
  assert.deepStrictEqual(meet(once, look('5576.50-116529'))[0].does, []);
});
test('one lot in two sizes of packet is two lots of the stock', () => {
  const lib = stock({ key: 'v:red', quantity: 250, packSize: 250, productCode: '5576.50' }), met = meet(lib, look('5576.50-116529', '5576.48-116529', '5576.48-116529'));
  assert.deepStrictEqual(met.map(p => [p.does.map(d => Object.keys(d)[0]), p.size]), [[['count'], 250], [['add'], 0]]);
  assert.throws(() => P.take(lib, met, new Map(), ctx()), /How many seeds/);
  const after = P.take(lib, met, new Map([[met[1].code, 50]]), ctx());
  assert.deepStrictEqual(holds(after), [['red', 250, '116529', 'usable'], ['red', 100, '116529', 'usable']]);
  assert.deepStrictEqual(meet(after, look('5576.50-116529', '5576.48-116529', '5576.48-116529')).map(p => p.does), [[], []], 'and a second look adds neither again');
});
test('a packet on order arrives: one of two, and the other goes on waiting', () => {
  const lib = stock({ key: 'v:pea', quantity: 200, packSize: 100, packs: 2, status: 'ordered', productCode: '4120G.11' }), after = P.take(lib, meet(lib, look('4120G.11-120001')), new Map(), ctx());
  assert.deepStrictEqual(holds(after).sort(), [['pea', 100, '', 'ordered'], ['pea', 100, '120001', 'usable']]);
});
test('a started packet on the list is not filled up by a sealed one like it', () => {
  const lib = stock({ key: 'v:kale', quantity: 40, packSize: 100, productCode: '7282-C' }), [p] = meet(lib, look('7282-C'));
  assert.deepStrictEqual([p.open, p.does, p.size], [true, [{ add: 1 }], 100]);
  assert.deepStrictEqual(holds(P.take(lib, [p], new Map(), ctx())).map(l => l[1]), [40, 100]);
});
test('one of a lot’s three packets seen leaves the lot to the grower', () => {
  const lib = stock({ key: 'v:kale', quantity: 300, packSize: 100, packs: 3, productCode: '7282-C' }), [p] = meet(lib, look('7282-C'));
  assert.deepStrictEqual([p.does, p.some], [[], 1]);
});
test('a code on two varieties, or on none, is left to the grower', () => {
  assert.strictEqual(meet(stock(), look('9999.11-100000'))[0].variety, null);
  assert.strictEqual(P.match(look('7282-C'), { rows: [], lots: [], varieties: [...varieties, { id: 'twin', name: 'Twin', sku: '7282' }] })[0].variety, null);
});

const failed = details.map(d => d.name);
console.log(JSON.stringify({ passed, of: passed + failed.length, failed, details }));
