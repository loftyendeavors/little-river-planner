// The tray map's arithmetic (js/traymap.js), on made-up lines shaped as js/sowview.js makes them: which rows of which tray a
// variety takes, a sowing that runs over two trays, what is listed and not drawn, what the day takes, and where labels stand.
// usage: node tests/traymap_test.cjs [repo]
const path = require('node:path');
const TM = require(path.join(process.argv[2] || path.join(__dirname, '..'), 'js', 'traymap.js'));
const failed = []; let count = 0;
const check = (name, ok, detail) => { count++; if (!ok) { failed.push(name); console.error('FAIL ' + name, detail === undefined ? '' : JSON.stringify(detail)); } };
const T128 = { id: 'tray-128', cells: 128, rows: 16, columns: 8 }, T72 = { id: 'tray-72', cells: 72, rows: 12, columns: 6 }, W98 = { id: 'rockwool-98', cells: 98, rows: 14, columns: 7 };
const line = (key, name, crop, tray, rows, more = {}) => ({ key, kind: 'plugs', date: '2027-03-15', name, crop: { id: crop, name: crop }, variety: { id: 'v-' + key, name }, unit: 'seeds', state: 'open',
  amount: rows * tray.columns, batch: { tray, cells: rows * tray.columns, rowsSown: rows, trays: Math.ceil(rows / tray.rows), medium: 'plugs' }, ...more });
// two varieties sharing two 128s: 10 rows, then 17 (so the second runs from tray 1 onto tray 2)
const g = { id: 'g1', tray: T128, trays: 2, medium: 'plugs' };
const a = line('a', 'Alpha', 'Lettuce', T128, 10, { group: g, rowsFrom: 0, rowsTo: 10 }), b = line('b', 'Beta', 'Lettuce', T128, 17, { group: g, rowsFrom: 10, rowsTo: 27, amount: 17 * 8 * 2 });
const c = line('c', 'Gamma', 'Chard', T72, 2), done = line('d', 'Delta', 'Basil', T72, 12, { state: 'done' });
const pots = line('p', 'Pot crop', 'Rosemary', T72, 1, { batch: { tray: T72, cells: 12, rowsSown: null, trays: 0, medium: 'pots' } });
const part = line('x', 'Exact', 'Leek', T128, 3, { batch: { tray: T128, cells: 20, rowsSown: 2.5, trays: 1, medium: 'plugs' } });
const wg = { id: 'w1', tray: W98, trays: 1, medium: 'rockwool' };
const w1 = line('w1', 'Tower one', 'Lettuce', W98, 7, { kind: 'rockwool', group: wg, rowsFrom: 0, rowsTo: 7 }), w2 = line('w2', 'Tower two', 'Basil', W98, 7, { kind: 'rockwool', group: wg, rowsFrom: 7, rowsTo: 14 });
const direct = { key: 'z', kind: 'direct', date: '2027-03-15', name: 'Carrot', crop: { id: 'carrot', name: 'Carrot' }, amount: 500, unit: 'seeds', state: 'open' };
const lines = [a, b, c, done, pots, part, w1, w2, direct];

const { trays, rest } = TM.dayTrays(lines);
check('a tray for each physical tray, numbered through the day', trays.length === 5 && trays.every((t, i) => t.n === i + 1), trays.map(t => [t.n, t.cells]));
check('rows are counted from 1 on each tray', JSON.stringify(trays[0].parts.map(p => [p.name, p.from, p.to])) === '[["Alpha",1,10],["Beta",11,16]]' && JSON.stringify(trays[1].parts.map(p => [p.name, p.from, p.to])) === '[["Beta",1,11]]', trays.slice(0, 2).map(t => t.parts.map(p => [p.name, p.from, p.to])));
check('a sowing that runs over says so on both trays', trays[0].parts[1].after && !trays[0].parts[1].before && trays[1].parts[0].before && !trays[1].parts[0].after);
check('its seed is shared out by cells and adds up', Math.round(trays[0].parts[1].amount + trays[1].parts[0].amount) === 17 * 8 * 2 && trays[0].parts[1].amount === 6 * 8 * 2, [trays[0].parts[1].amount, trays[1].parts[0].amount]);
check('cells are rows times the tray’s columns', trays[0].parts[0].cells === 80 && trays[2].parts[0].cells === 12);
check('the rows left over are said, and a full tray has none', trays[1].emptyFrom === 12 && trays[2].emptyFrom === 3 && trays[3].emptyFrom === null && trays[0].emptyFrom === null, trays.map(t => t.emptyFrom));
check('a rockwool sheet is drawn to its own grid, with every crop on it', trays[4].wool && trays[4].rows === 14 && trays[4].cols === 7 && trays[4].crops.join() === 'Lettuce,Basil');
check('a recorded sowing keeps its state', trays[3].parts[0].state === 'done' && trays[0].parts[0].state === 'open');
check('pots and a part row are listed, not drawn; a sowing in the ground is neither', rest.map(l => l.key).join() === 'p,x');
check('the days with a tray sowing', TM.days([...lines, { ...c, key: 'c2', date: '2027-02-01' }]).join() === '2027-02-01,2027-03-15');

const m = TM.materials(lines, id => ({ 'tray-128': 0.11, 'tray-72': 0.15 }[id] ?? null), 2.8);
check('shared trays are counted once, by size; sheets apart', JSON.stringify(m.sizes) === JSON.stringify([{ cells: 128, wool: false, n: 3 }, { cells: 72, wool: false, n: 2 }, { cells: 98, wool: true, n: 1 }]) && m.trays === 5 && m.sheets === 1 && m.pots === 12, m);
check('mix is the trays’ own figures, in bags rounded up', Math.abs(m.mix - (3 * 0.11 + 2 * 0.15)) < 1e-9 && m.bags === 1 && m.mixUnsaid === 0, [m.mix, m.bags]);
check('a tray with no figure for mix is said, not guessed', TM.materials([c], () => null, 2.8).mixUnsaid === 1 && TM.materials([c], () => null, 2.8).bags === 0);
check('seed is by variety, every tray sowing of the day, none in the ground', m.seeds.length === 8 && m.seeds.find(x => x.name === 'Beta').amount === 272 && !m.seeds.some(x => x.name === 'Carrot'), m.seeds.map(x => [x.name, x.amount]));

const roomy = TM.place([{ mid: 50, h: 20 }, { mid: 150, h: 20 }], 200, 4);
check('with room, a label stands level with its rows', roomy[0].top === 40 && roomy[1].top === 140, roomy.map(x => x.top));
const tight = TM.place([{ mid: 180, h: 30 }, { mid: 188, h: 30 }, { mid: 196, h: 30 }], 200, 4);
check('where rows are few the labels are pushed apart, inside the tray’s height, in order', tight.every((x, i) => x.top + x.h <= 200 && (i === 0 || x.top >= tight[i - 1].top + tight[i - 1].h + 4)), tight.map(x => x.top));
check('a label may be met at a point of its own', TM.place([{ mid: 50, h: 40, a: 8 }], 200, 4)[0].top === 42);
const skippedLine = line('sk', 'Skipped', 'Kale', T72, 12, { skipped: true });
const mSkip = TM.materials([c, skippedLine], () => 0.15, 2.8);
check('skipped sowings are left out of day materials', mSkip.trays === 1 && !mSkip.seeds.some(x => x.name === 'Skipped'), mSkip);
const g4 = { id: 'g4', tray: T128, trays: 4, medium: 'plugs' };
const p1 = line('p1', 'Early Red', 'Tomato', T128, 20, { group: g4, rowsFrom: 0, rowsTo: 20 });
const p2 = line('p2', 'Late Gold', 'Tomato', T128, 32, { group: g4, rowsFrom: 20, rowsTo: 52 });
const mPlugAll = TM.materials([p1, p2], () => 0.2, 2.8);
const mPlugOpen = TM.materials([p2], () => 0.2, 2.8);
const mPlugUnsaid = TM.materials([p2], () => null, 2.8);
check('finishing the first variety on a shared plug group drops its finished trays and mix while keeping shared trays', mPlugAll.trays === 4 && mPlugOpen.trays === 3 && Math.abs(mPlugOpen.mix - 0.6) < 1e-9 && mPlugUnsaid.mixUnsaid === 3, { mPlugAll, mPlugOpen, mPlugUnsaid });
const mHalf = TM.materials([b], () => 0.11, 2.8);
check('a partially used plug tray stays counted for the variety still open on it', mHalf.trays === 2, mHalf);
const wg4 = { id: 'wg4', tray: W98, trays: 4, medium: 'rockwool' };
const rw1 = line('rw1', 'Basil A', 'Basil', W98, 7, { kind: 'rockwool', group: wg4, rowsFrom: 0, rowsTo: 7 });
const rw2 = line('rw2', 'Basil B', 'Basil', W98, 7, { kind: 'rockwool', group: wg4, rowsFrom: 7, rowsTo: 14 });
const rw3 = line('rw3', 'Lettuce A', 'Lettuce', W98, 35, { kind: 'rockwool', group: wg4, rowsFrom: 14, rowsTo: 49 });
const mSheetAll = TM.materials([rw1, rw2, rw3], () => 0.2, 2.8);
const mSheetPart = TM.materials([rw2, rw3], () => 0.2, 2.8);
const mSheetDone = TM.materials([rw3], () => 0.2, 2.8);
check('finishing a whole rockwool sheet drops it while keeping a partially sown sheet', mSheetAll.sheets === 4 && mSheetPart.sheets === 4 && mSheetDone.sheets === 3 && mSheetDone.trays === 0 && JSON.stringify(mSheetDone.sizes) === JSON.stringify([{ cells: 98, wool: true, n: 3 }]), { mSheetAll, mSheetPart, mSheetDone });
const noRows = line('nr', 'Fallback', 'Tomato', T128, 16, { group: g4 });
check('groupTrays returns 0 for an empty list and falls back to group trays when row spans are absent', TM.groupTrays(g4, []) === 0 && TM.groupTrays(g4, [noRows]) === 4, [TM.groupTrays(g4, []), TM.groupTrays(g4, [noRows])]);
const wgPart = { id: 'wg-part', tray: W98, trays: 1, medium: 'rockwool' };
const wtPart = line('wt-part', 'Willow Tide', 'Lettuce', W98, 14, {
  kind: 'rockwool',
  group: wgPart,
  rowsFrom: 0,
  rowsTo: 14,
  state: 'part',
  amount: 98,
  openAmount: 49,
  doneAmount: 49,
  skippedAmount: 0,
});
const wtSkipPart = line('wt-skip', 'Willow Tide', 'Lettuce', W98, 14, {
  kind: 'rockwool',
  group: wgPart,
  rowsFrom: 0,
  rowsTo: 14,
  state: 'part',
  amount: 98,
  openAmount: 49,
  doneAmount: 0,
  skippedAmount: 49,
});
const wtDoneAll = line('wt-done', 'Willow Tide', 'Lettuce', W98, 14, {
  kind: 'rockwool',
  group: wgPart,
  rowsFrom: 0,
  rowsTo: 14,
  state: 'done',
  amount: 98,
  openAmount: 0,
  doneAmount: 98,
  skippedAmount: 0,
});
const wtDoneSkip = line('wt-doneskip', 'Willow Tide', 'Lettuce', W98, 14, {
  kind: 'rockwool',
  group: wgPart,
  rowsFrom: 0,
  rowsTo: 14,
  state: 'done',
  amount: 98,
  openAmount: 0,
  doneAmount: 49,
  skippedAmount: 49,
});
const dPart = TM.dayTrays([wtPart]);
const pPart = dPart.trays[0] && dPart.trays[0].parts[0];
check('partial rockwool sowing keeps the complete 14-row sheet un-repacked while carrying done and remaining seed amounts (#679)',
  dPart.trays.length === 1 && pPart && pPart.from === 1 && pPart.to === 14 && pPart.cells === 98 && pPart.state === 'open' && pPart.partial === true && pPart.amount === 98 && pPart.doneAmount === 49 && pPart.openAmount === 49 && pPart.skippedAmount === 0,
  pPart);
const dSkipPart = TM.dayTrays([wtSkipPart]);
const pSkipPart = dSkipPart.trays[0] && dSkipPart.trays[0].parts[0];
check('partial sowing with a skipped destination keeps sheet positions and reports skipped vs remaining seeds (#679)',
  pSkipPart && pSkipPart.partial === true && pSkipPart.doneAmount === 0 && pSkipPart.skippedAmount === 49 && pSkipPart.openAmount === 49,
  pSkipPart);
const mWtPart = TM.materials([wtPart], () => null, 2.8);
const mWtSkipPart = TM.materials([wtSkipPart], () => null, 2.8);
const mWtDoneAll = TM.materials([wtDoneAll], () => null, 2.8);
const mWtDoneSkip = TM.materials([wtDoneSkip], () => null, 2.8);
check('materials counts only remaining seeds for a partial sowing, preserves full total in completed history, and excludes skipped seed (#679)',
  mWtPart.seeds.length === 1 && mWtPart.seeds[0].amount === 49
  && mWtSkipPart.seeds.length === 1 && mWtSkipPart.seeds[0].amount === 49
  && mWtDoneAll.seeds.length === 1 && mWtDoneAll.seeds[0].amount === 98
  && mWtDoneSkip.seeds.length === 1 && mWtDoneSkip.seeds[0].amount === 49,
  { mWtPart: mWtPart.seeds, mWtSkipPart: mWtSkipPart.seeds, mWtDoneAll: mWtDoneAll.seeds, mWtDoneSkip: mWtDoneSkip.seeds });
const wgKept = { id: 'wg-split', tray: W98, trays: 3, medium: 'rockwool', locked: true };
const wgFresh = { id: 'wg-split|open', tray: W98, trays: 3, medium: 'rockwool', locked: false, trayOffset: 3 };
const spKept = line('sp-k', 'Willow Tide', 'Lettuce', W98, 14, { kind: 'rockwool', group: wgKept, rowsFrom: 28, rowsTo: 42, state: 'part', amount: 98, openAmount: 49, doneAmount: 49 });
const spFreshA = line('sp-a', 'Basil A', 'Basil', W98, 28, { kind: 'rockwool', group: wgFresh, rowsFrom: 0, rowsTo: 28 });
const spFreshB = line('sp-b', 'Zephyr Glow', 'Lettuce', W98, 7, { kind: 'rockwool', group: wgFresh, rowsFrom: 28, rowsTo: 35 });
const dSplit = TM.dayTrays([spKept, spFreshA, spFreshB]);
const mSplit = TM.materials([spKept, spFreshA, spFreshB], () => null, 2.8);
check('split fresh group with trayOffset numbers sheets after the kept sheet without inflating physical sheet counts (#678)',
  JSON.stringify(dSplit.trays.map(t => [t.at, t.of])) === '[[3,6],[4,6],[5,6],[6,6]]' && mSplit.sheets === 4,
  { trays: dSplit.trays.map(t => [t.at, t.of]), sheets: mSplit.sheets });
console.log(JSON.stringify({ passed: count - failed.length, of: count, failed }));
