'use strict';
// What was sold, read from invoice lines (#347), without a browser: one sale record a line, known by its invoice and line
// (js/sales.js); read twice, one set; a voided or deleted invoice takes its records away; an edited line is corrected, and a
// copy read before an edit or a void that lands after it undoes neither; a line
// nothing places is held and listed once; an SKU that is the planner's key places a line before the table does. The records
// are held to the plan's shape (plan_shape.cjs) and joined from two devices (js/merge.js): the later read of an invoice stands,
// whichever device is the cloud, and a void beats an older edit. And they move nothing: every
// planting's dates, seed, yield and price, the forecast day by day, the bench room and the Tasks lines of the made-up farm are
// the same with a season of sales beside the plan as without.
// Made-up invoices only: customers "Customer A" and "Customer B" are kept by id, and no figure is any farm's.
// usage: node sales_test.cjs <app-dir> <plan.json: a backup's>
const path = require('path'), fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String(e && e.stack || e).split('\n').slice(0, 4).join(' | '); process.exit(1); });
process.on('exit', () => {
  if (!finished) { results.push(`FAIL (the test stopped before its end) ${stopped}`); fail.push('(the test stopped before its end)'); }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
});
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`); if (!ok) fail.push(name); };
global.window = global;
const E = require(path.join(APP, 'js/engine.js'));
const IO = require(path.join(APP, 'js/planio.js')), Lib = require(path.join(APP, 'js/library.js'));
global.LRFLibrary = global.LRFLibrary || Lib;
const F = require(path.join(APP, 'js/forecast.js')), W = require(path.join(APP, 'js/week.js'));
const S = require(path.join(APP, 'js/sales.js')), M = require(path.join(APP, 'js/merge.js'));
const SH = require('./plan_shape.cjs');
const PS = require(path.join(APP, 'js/planshape.js'));
const farm = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core;
const eng0 = E.create(farm, Lib), year = +farm.settings.year;

// the planner's keys, found on the farm: crop|unit for every crop that has a planting
const crops = [...new Set(farm.plantings.map(p => p.cropId))].map(id => eng0.crop(id)).filter(Boolean);
check('the farm has two crops with plantings to sell', crops.length >= 2, crops.length);
const keyOf = c => `${c.id}|${eng0.unitOf(c)}`;
const products = crops.map(keyOf);
const [K1, K2] = products;
const day = (m, d) => `${year}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

// made-up invoices in the shape the books give them
const line = (id, n, item, qty, price, extra = {}) => ({ Id: id, LineNum: n, DetailType: 'SalesItemLineDetail', Amount: qty * price,
  SalesItemLineDetail: { ItemRef: { value: 'item-' + item, name: item }, Qty: qty, UnitPrice: price, ...extra } });
const invoice = (id, doc, date, customer, lines) => ({ Id: id, DocNumber: doc, TxnDate: date, CustomerRef: { value: customer, name: customer === 'c1' ? 'Customer A' : 'Customer B' },
  SyncToken: '0', MetaData: { LastUpdatedTime: `${date}T08:00:00-05:00` },
  Line: [...lines, { DetailType: 'SubTotalLineDetail', Amount: 1, SubTotalLineDetail: {} }] });
// an invoice as the books give it after an edit or a void: its SyncToken raised by one, its LastUpdatedTime at that hour
const later = (inv, hour, change = {}) => ({ ...inv, ...change, SyncToken: String(+inv.SyncToken + 1), MetaData: { LastUpdatedTime: `${inv.TxnDate}T${hour}:00-05:00` } });
// the table kept in the planner: an old spelling for the first crop, an SKU for the second, and a spelling that points
// elsewhere than its SKU does, so that an SKU that is the planner's key is seen to win
const items = [
  { id: 'row-1', name: 'Greens, old spelling', product: K1 },
  { id: 'row-2', sku: 'SKU-200', product: K2 },
  { id: 'row-3', name: 'Mixed box', product: K2 }
];
const books = () => [
  invoice('101', '1001', day(6, 3), 'c1', [line('1', 1, 'Greens, old spelling', 12, 3), line('2', 2, 'Something new', 4, 5)]),
  invoice('102', '1002', day(6, 10), 'c2', [line('1', 1, 'Pack', 6, 4, { Sku: 'SKU-200' }), line('2', 2, 'Mixed box', 2, 20, { Sku: K1 })])
];

// 1. read twice, one set
const one = S.read([], books(), items, { products });
const two = S.read(one.records, books(), items, { products });
check('made-up invoices read twice give one set of records', JSON.stringify(two.records) === JSON.stringify(one.records) && two.added === 0 && two.changed === 0 && two.removed === 0,
  { first: one.records.length, second: two.records.length });
check('one record a sale line, known by its invoice and its line; subtotals are not sales', one.records.length === 4 && new Set(one.records.map(r => r.id)).size === 4, one.records.map(r => r.id));
const sale = one.records.find(r => r.id === S.idOf('101', '1'));
check('a record says the day, the crop and unit by the planner\'s key, the amount, the price, the customer\'s id, the invoice and line',
  !!sale && sale.date === day(6, 3) && sale.product === K1 && sale.cropId === crops[0].id && sale.amount === 12 && sale.price === 3 && sale.customerId === 'c1' && sale.invoice === '1001' && sale.line === 1, sale);
check('no customer\'s name is kept', !JSON.stringify(one.records).includes('Customer'));
const reread = S.read(one.records, books().reverse().concat(books()), items, { products });
check('the same invoice twice in one read counts once', reread.records.length === 4 && reread.added === 0, reread.records.length);

// 2. a voided or deleted invoice takes its records away; an invoice not read is left as it was
const voided = S.read(one.records, [later(books()[0], '09:00', { status: 'Voided' })], items, { products });
const voidedSales = S.live(voided.records);
check('a voided invoice removes its records', voidedSales.every(r => r.invoiceId !== '101') && voided.removed === 2 && voidedSales.length === 2, voidedSales.map(r => r.id));
const marks = voided.records.filter(r => r.gone);
check('a sale voided is kept only as a mark: no crop, amount or price, the void\'s read on it, never held or listed',
  marks.length === 2 && marks.every(r => !r.product && !r.cropId && r.amount === undefined && r.price === undefined && r.syncToken === '1') && S.heldOf(voided.records).length === 0, marks);
const voidedTwice = S.read(voided.records, [later(books()[0], '09:00', { status: 'Voided' })], items, { products });
check('a voided invoice read again changes nothing', JSON.stringify(voidedTwice.records) === JSON.stringify(voided.records) && voidedTwice.removed === 0 && voidedTwice.added === 0);
const deleted = S.read(one.records, [{ Id: '102', status: 'Deleted', MetaData: { LastUpdatedTime: `${day(6, 11)}T10:00:00-05:00` } }], items, { products });
const deletedSales = S.live(deleted.records);
check('a deleted invoice removes its records, and an invoice not in the read keeps its own', deletedSales.length === 2 && deletedSales.every(r => r.invoiceId === '101') && deleted.removed === 2, deletedSales.map(r => r.id));

// 3. an edited invoice corrects its records: a line changed, a line taken off
const edited = books();
edited[0].Line[0].SalesItemLineDetail.Qty = 10;
edited[0].Line.splice(1, 1);
const fixed = S.read(one.records, edited, items, { products });
const after = fixed.records.find(r => r.id === S.idOf('101', '1'));
check('an edited line is corrected in place, not added again', !!after && after.amount === 10 && S.live(fixed.records).filter(r => r.invoiceId === '101').length === 1 && fixed.changed === 1 && fixed.removed === 1, fixed.records);

// 3b. a read that lands late: invoice 101's first line sold 10, then edited to 12, then voided. A copy read before the edit or
// the void and kept after it never undoes them; read in the books' own order, each copy stands
const sold10 = books()[0];
sold10.Line[0].SalesItemLineDetail.Qty = 10;
const sold12 = later(sold10, '09:00');
sold12.Line = sold10.Line.map(l => JSON.parse(JSON.stringify(l)));
sold12.Line[0].SalesItemLineDetail.Qty = 12;
const voided101 = later(sold12, '10:00', { status: 'Voided' });
const amountAfter = (first, then) => {
  const a = S.read([], [first], items, { products });
  const b = S.read(a.records, [then], items, { products });
  const rec = b.records.find(r => r.id === S.idOf('101', '1'));
  return { rec, read: b };
};
const editLate = amountAfter(sold12, sold10);
const editInOrder = amountAfter(sold10, sold12);
check('a read that lands late does not undo a newer edit; read in order, the edit corrects the line',
  editLate.rec.amount === 12 && editLate.read.changed === 0 && editInOrder.rec.amount === 12 && editInOrder.rec.syncToken === '1',
  { late: [editLate.rec.amount, editLate.read.changed], inOrder: [editInOrder.rec.amount, editInOrder.rec.syncToken] });
const voidLate = amountAfter(voided101, sold12);
const voidInOrder = amountAfter(sold12, voided101);
check('a read that lands late does not bring back a voided invoice; read in order, the void removes it',
  S.live(voidLate.read.records).every(r => r.invoiceId !== '101') && voidLate.read.added === 0 && voidLate.rec.gone === 'voided' &&
  S.live(voidInOrder.read.records).every(r => r.invoiceId !== '101') && voidInOrder.read.removed === 2,
  { late: voidLate.read.records, inOrder: voidInOrder.read.removed });

// 4. a line nothing places is held, not guessed, and listed once
const held = one.records.find(r => r.id === S.idOf('101', '2'));
check('an unmapped line is held, with its item and no crop', !!held && held.held && !held.product && !held.cropId && held.item === 'Something new', held);
check('an unmapped line is listed once: in the read that found it, and not again', one.held.length === 1 && two.held.length === 0 && S.heldOf(two.records).length === 1, { first: one.held.length, second: two.held.length });
const placed = S.read(two.records, books(), [...items, { id: 'row-4', name: 'something  NEW', product: K2 }], { products });
check('a held line is placed once the table has a row for it', placed.records.find(r => r.id === S.idOf('101', '2')).product === K2 && S.heldOf(placed.records).length === 0 && placed.changed === 1);
const noQty = S.read([], [invoice('103', '1003', day(6, 4), 'c1', [line('1', 1, 'Greens, old spelling', 0, 3)])], items, { products });
check('a line with no amount is held, not counted', noQty.records.length === 1 && !!noQty.records[0].held && !noQty.records[0].product, noQty.records);

// 5. an SKU that is the planner's key places the line before the table's spelling; the table's SKU before its spelling
const box = one.records.find(r => r.id === S.idOf('102', '2'));
check('an SKU that is the planner\'s key wins over a name in the table', !!box && box.product === K1, box);
check('the table\'s SKU places a line whose name it does not know', one.records.find(r => r.id === S.idOf('102', '1')).product === K2);
check('a row of the table whose SKU differs does not place a line by spelling alone',
  S.place({ item: 'Pack', sku: 'SKU-999' }, items, products) === null && S.place({ item: 'Mixed box', sku: 'SKU-200' }, items, products).product === K2);

// 5b. a farm that bills under a few general items and writes the crop in the line's description
const says = (id, n, item, description, qty, price) => ({ ...line(id, n, item, qty, price), ...(description ? { Description: description } : {}) });
const LB = `${crops[0].id}|lb`, HEAD = `${crops[0].id}|head`, TRAY = 'made-up-micro|tray';
const words = [
  { id: 'w-1', name: 'Greenhouse goods', description: 'Curly greens', product: TRAY },
  { id: 'w-2', description: 'curly greens', product: K2 },
  { id: 'w-3', name: 'Field goods', description: 'Butter leaf', product: HEAD, to: day(6, 14) },
  { id: 'w-4', name: 'Field goods', description: 'Butter leaf', product: LB, from: day(6, 15) },
  { id: 'w-5', name: 'Flat box', product: K1 },
  { id: 'w-6', sku: 'SKU-300', description: 'Red stems', product: K2 }
];
const general = [
  invoice('201', '2001', day(6, 14), 'c1', [says('1', 1, 'Greenhouse goods', 'curly  GREENS', 2, 20), says('2', 2, 'Field goods', 'Curly greens', 3, 4), says('3', 3, 'Field goods', 'Butter leaf', 30, 2), says('4', 4, 'Field goods', 'Never heard of', 1, 9)]),
  invoice('202', '2002', day(6, 15), 'c2', [says('1', 1, 'Field goods', 'Butter leaf', 11.5, 6), says('2', 2, 'Flat box', 'Butter leaf', 1, 30), says('3', 3, 'Field goods', '', 5, 3)])
];
const read2 = S.read([], general, words, { products });
const at = (invId, l) => read2.records.find(r => r.id === S.idOf(invId, l));
check('a line under a general item is placed by its description', at('201', '2').product === K2 && at('201', '2').amount === 3 && !at('201', '2').held, at('201', '2'));
check('the same words under two items are two crops: the row that names the item stands first',
  at('201', '1').product === TRAY && at('201', '2').product === K2 &&
  S.place({ item: 'Greenhouse goods', description: 'Curly greens' }, [...words].reverse(), products).product === TRAY, [at('201', '1'), at('201', '2')]);
check('a row that names an item places none of another item\'s lines, whatever they say', at('202', '2').product === K1, at('202', '2'));
check('a crop sold by the head and later by the pound takes each unit on its own days, the last day and the first included',
  at('201', '3').product === HEAD && at('201', '3').unit === 'head' && at('202', '1').product === LB && at('202', '1').unit === 'lb', [at('201', '3'), at('202', '1')]);
check('a row that goes by a description takes no line by its item or its SKU alone',
  at('202', '3').held === 'unplaced' && S.place({ item: 'Pack', sku: 'SKU-300', description: 'Green stems' }, words, products) === null, at('202', '3'));
check('a held line keeps its description, so that it can be told from the others under its item',
  at('201', '4').held === 'unplaced' && at('201', '4').description === 'Never heard of' && at('201', '4').item === 'Field goods' && !at('201', '4').product, at('201', '4'));
check('a line that is placed keeps none of its free text', read2.records.filter(r => !r.held).every(r => r.description === undefined));
const put = (row, ...table) => S.place(row, table, products);
const stems = { item: 'Greenhouse goods', sku: 'SKU-B', description: 'Red stems' };
check('a row with a description and an SKU needs both: the same words under another SKU are not its line',
  put(stems, { sku: 'SKU-A', description: 'Red stems', product: K1 }) === null &&
  put(stems, { sku: 'SKU-A', description: 'Red stems', product: K1 }, { sku: 'SKU-B', description: 'Red stems', product: K2 }).product === K2);
check('the table is read by SKU, then by description, then by the item\'s name alone, in whatever order its rows stand', [t => t, t => [...t].reverse()].every(turn => {
  const table = turn([{ sku: 'SKU-B', product: K1 }, { description: 'Red stems', product: K2 }, { name: 'Greenhouse goods', product: TRAY }]);
  return put(stems, ...table).product === K1 && put({ ...stems, sku: '' }, ...table).product === K2 && put({ ...stems, sku: '', description: 'Peas' }, ...table).product === TRAY;
}));
// the row for heads was left open when the row for pounds was added, or came back open when two devices were joined
const open = [{ name: 'Field goods', description: 'Butter leaf', product: HEAD }, { name: 'Field goods', description: 'Butter leaf', product: LB, from: day(6, 15) }];
const leaf = d => ({ item: 'Field goods', description: 'Butter leaf', date: d });
check('a line that two rows place on two products is held, whichever row stands first; two rows that agree place it',
  put(leaf(day(6, 20)), ...open) === null && put(leaf(day(6, 20)), ...[...open].reverse()) === null && put(leaf(day(6, 1)), ...open).product === HEAD &&
  put({ item: 'Box' }, { name: 'Box', product: K1 }, { name: 'Box', product: K2 }) === null && put({ item: 'Box' }, { name: 'Box', product: K1 }, { name: 'box', product: K1 }).product === K1);
check('a row whose day does not read as one, or a line with no day, is not guessed at',
  S.place({ item: 'A', date: day(6, 1) }, [{ id: 'x', name: 'A', product: K1, to: 'June' }], products) === null &&
  S.place({ item: 'A' }, [{ id: 'x', name: 'A', product: K1, to: day(12, 31) }], products) === null &&
  S.place({ item: 'A', date: day(6, 1) }, [{ id: 'x', name: 'A', product: K1, from: day(1, 1) }], products).product === K1);
const again2 = S.read(read2.records, general, words, { products });
check('lines placed by their descriptions, read twice, are one set', JSON.stringify(again2.records) === JSON.stringify(read2.records) && again2.added === 0 && again2.changed === 0);

// 6. held to the plan's shape, as the planner keeps it and as a file holds it
const withSales = (plan, sales, table = items) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), sales, saleItems: table } });
const asFile = sales => ({ ...farm, lrfNextKeep: { v: 1, savedAt: 'x', device: 'phone', keep: { sales, saleItems: items } } });
check('the records, a sale\'s mark and the table fit the plan\'s shape', [withSales(farm, voided.records), asFile(voided.records)].every(p => { const r = SH.check(p); return !r.unknown.length && !r.wrong.length; }),
  SH.check(withSales(farm, voided.records)));
const described = withSales(farm, read2.records.filter(r => r.cropId !== 'made-up-micro'), words);
check('a description, and the days a row stands for, fit the plan\'s shape; one that is not text holds the plan',
  !SH.check(described).unknown.length && !SH.check(described).wrong.length && PS.check(described).length === PS.check(farm).length &&
  PS.check(withSales(farm, [{ ...at('201', '2'), description: {} }])).length > PS.check(farm).length &&
  ['description', 'from', 'to'].every(k => PS.check(withSales(farm, [], [{ ...words[2], [k]: {} }])).length > PS.check(farm).length),
  { sh: SH.check(described), ps: PS.check(described).slice(PS.check(farm).length) });

// 7. two devices
const base = withSales(farm, one.records);
const saleIn = (plan, id) => plan.lrfNext.sales.find(r => r.id === id);
const first = S.idOf('101', '1');
// the invoice edited twice in the books: at 08:30 the amount, at 09:30 the price. One device read it after the first edit, the
// other after the second
const amountEdit = later(books()[0], '08:30');
amountEdit.Line[0].SalesItemLineDetail.Qty = 14;
const priceEdit = later(amountEdit, '09:30');
priceEdit.Line = amountEdit.Line.map(l => JSON.parse(JSON.stringify(l)));
priceEdit.Line[0].SalesItemLineDetail.UnitPrice = 3.5;
const early = withSales(farm, S.read(one.records, [amountEdit], items, { products }).records);
const late = withSales(farm, S.read(one.records, [priceEdit], items, { products }).records);
const lateFirst = M.merge(base, late, early);
const earlyFirst = M.merge(base, early, late);
const priceOf = r => r && [r.amount, r.price].join(' at ');
check('the later read of an invoice stands whole, whichever device is the cloud',
  lateFirst.ok && earlyFirst.ok && [lateFirst, earlyFirst].every(j => priceOf(saleIn(j.plan, first)) === '14 at 3.5' && JSON.stringify(saleIn(j.plan, first)) === JSON.stringify(saleIn(late, first))),
  [lateFirst, earlyFirst].map(j => j.ok && saleIn(j.plan, first)));
const voidRead = withSales(farm, S.read(one.records, [later(amountEdit, '10:00', { status: 'Voided' })], items, { products }).records);
const voidFirst = M.merge(base, voidRead, early);
const voidLast = M.merge(base, early, voidRead);
check('a void beats an older edit on the other device, whichever is the cloud: the sale does not come back',
  voidFirst.ok && voidLast.ok && [voidFirst, voidLast].every(j => S.live(j.plan.lrfNext.sales).every(r => r.invoiceId !== '101') && S.live(j.plan.lrfNext.sales).length === 2),
  [voidFirst, voidLast].map(j => j.ok && j.plan.lrfNext.sales.filter(r => r.invoiceId === '101')));
const fileOf = sales => ({ ...farm, lrfNextKeep: { v: 1, savedAt: 'x', device: 'phone', keep: { sales, saleItems: items } } });
const asFiles = M.merge(fileOf(one.records), fileOf(voidRead.lrfNext.sales), fileOf(early.lrfNext.sales));
check('a void beats an older edit in plans as files hold them too', asFiles.ok && S.live(asFiles.plan.lrfNextKeep.keep.sales).every(r => r.invoiceId !== '101'),
  asFiles.ok && asFiles.plan.lrfNextKeep.keep.sales.filter(r => r.invoiceId === '101'));
const newer = S.read(one.records, [invoice('104', '1004', day(6, 17), 'c1', [line('1', 1, 'Greens, old spelling', 8, 3)])], items, { products });
const gone = S.read(one.records, [{ Id: '102', status: 'Voided', SyncToken: '1' }], items, { products });
const mixed = M.merge(base, withSales(farm, newer.records), withSales(farm, gone.records));
const ids = mixed.ok ? S.live(mixed.plan.lrfNext.sales).map(r => r.id) : [];
check('two devices\' reads join sale by sale: one\'s new invoice is added, the other\'s voided invoice is gone, nothing twice',
  mixed.ok && ids.includes(S.idOf('104', '1')) && !ids.some(id => id.includes(':102:')) && new Set(mixed.plan.lrfNext.sales.map(r => r.id)).size === mixed.plan.lrfNext.sales.length && ids.length === 3, ids);
const same = M.merge(base, withSales(farm, newer.records), withSales(farm, newer.records));
check('two devices that read the same invoice keep one record of each line', same.ok && same.plan.lrfNext.sales.length === 5, same.ok && same.plan.lrfNext.sales.length);

// 8. the records move nothing in the plan
const season = [];
for (const [i, key] of products.entries()) {
  for (let w = 0; w < 20; w++) {
    season.push(invoice(`s${i}-${w}`, `S${i}${w}`, day(5 + Math.floor(w / 4), 1 + (w % 4) * 7), w % 2 ? 'c1' : 'c2', [line('1', 1, 'Sold ' + i, 3 + w, 2 + i, { Sku: key })]));
  }
}
const sold = S.read([], season, [], { products }).records;
check('a season of made-up sales is placed on every crop of the farm', sold.length === products.length * 20 && sold.every(r => r.product && !r.held), sold.length);
const eng1 = E.create(withSales(farm, sold), Lib);
const row = (e, p) => {
  const r = e.calc(p);
  if (!r) return 'none';
  const y = e.yieldOf(p, r);
  return [r.sow, r.field, r.first, r.last].map(v => (v ? E.d2s(new Date(v)) : '')).join(',') + '|' + [r.plants, r.seeds, r.len, r.trays].join(',') + '|' + JSON.stringify(y && [y.units, y.unit, y.price, y.pattern]);
};
const moved = farm.plantings.filter(p => row(eng0, p) !== row(eng1, eng1.planting(p.id))).map(p => p.id);
check('records do not move a planting\'s dates, seed, yield or price', moved.length === 0, moved.slice(0, 5));
const m0 = F.build(eng0, { year }), m1 = F.build(eng1, { year });
const sameRows = m0.rows.length === m1.rows.length && m0.rows.every((r, i) => r.key === m1.rows[i].key && r.total === m1.rows[i].total && r.worth === m1.rows[i].worth && r.days.every((v, k) => v === m1.rows[i].days[k]));
check('records do not move the forecast or its projected revenue, crop by crop and day by day', sameRows, [m0.rows.length, m1.rows.length]);
const benchOff = [];
for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = E.addDays(d, 1)) {
  if (eng0.benchDay(d).total !== eng1.benchDay(d).total) benchOff.push(E.d2s(d));
}
check('records do not move the bench room', benchOff.length === 0, benchOff.slice(0, 5));
const tasks0 = JSON.stringify(W.lines(eng0, farm, year)), tasks1 = JSON.stringify(W.lines(eng1, eng1.plan, year));
check('records do not add, drop or move a Tasks line', tasks0 === tasks1);

// 9. #426 read safety: stale first-sync resurrection, duplicate inv.Id order, unversioned over versioned, GroupLineDetail id collisions, invalid dates, negative UnitPrice
const preDeletedLineInv0 = later(books()[0], '08:00', { SyncToken: '0' });
const preDeletedLineInv1 = later(books()[0], '09:00', { SyncToken: '1', Line: [books()[0].Line[0]] });
const staleBeforeFirst = S.read(S.read([], [preDeletedLineInv1], items, { products }).records, [preDeletedLineInv0], items, { products });
check('a stale SyncToken read does not resurrect a line deleted before first sync',
  S.live(staleBeforeFirst.records).length === 1 && S.live(staleBeforeFirst.records)[0].id === S.idOf('101', '1') && staleBeforeFirst.added === 0, staleBeforeFirst.records);

const delNoLines = { Id: '109', status: 'Deleted', SyncToken: '1', MetaData: { LastUpdatedTime: `${day(6, 12)}T10:00:00-05:00` } };
const delInitial = S.read([], [delNoLines], items, { products });
const delIdem = S.read(delInitial.records, [delNoLines], items, { products });
const delStale = S.read(delInitial.records, [invoice('109', '1009', day(6, 12), 'c1', [line('1', 1, 'Greens, old spelling', 5, 3)])], items, { products });
check('a pre-deleted invoice with no lines is kept as a mark and not resurrected by a stale read',
  delInitial.records.length === 1 && delInitial.records[0].gone === 'deleted'
  && JSON.stringify(delIdem.records) === JSON.stringify(delInitial.records) && delIdem.added === 0
  && S.live(delStale.records).length === 0 && delStale.added === 0, [delInitial.records, delStale.records]);

const dupNewestFirst = S.read([], [sold12, sold10], items, { products });
const dupOldestFirst = S.read([], [sold10, sold12], items, { products });
const dupWithVoid = S.read([], [voided101, sold12], items, { products });
const unv101 = { Id: '101', DocNumber: '1001', TxnDate: day(6, 3), Line: [line('1', 1, 'Greens, old spelling', 99, 3), line('2', 2, 'Something new', 4, 5), line('3', 3, 'Greens, old spelling', 7, 3)] };
const dupWithUnversioned = S.read([], [sold12, unv101], items, { products });
check('duplicate invoice ids in one read keep the later read regardless of order',
  dupNewestFirst.records[0].amount === 12 && dupNewestFirst.records[0].syncToken === '1'
  && dupOldestFirst.records[0].amount === 12 && dupOldestFirst.records[0].syncToken === '1'
  && S.live(dupWithVoid.records).length === 0
  && dupWithUnversioned.records[0].amount === 12 && dupWithUnversioned.records[0].syncToken === '1' && dupWithUnversioned.records.length === 2,
  [dupNewestFirst.records[0], dupWithUnversioned.records]);

const kept12 = S.read([], [sold12], items, { products }).records;
const overByUnv = S.read(kept12, [unv101], items, { products });
const bogusToken = { ...unv101, SyncToken: 'abc', MetaData: { LastUpdatedTime: 'not-a-date' } };
const overByBogus = S.read(kept12, [bogusToken], items, { products });
const unvVoid101 = { Id: '101', status: 'Voided' };
const overByUnvVoid = S.read(kept12, [unvVoid101], items, { products });
const unvLiveThenVer = S.read(S.read([], [{ Id: '108', DocNumber: '1008', TxnDate: day(6, 3), Line: [line('1', 1, 'Greens, old spelling', 5, 3)] }], items, { products }).records,
  [{ Id: '108', DocNumber: '1008', TxnDate: day(6, 3), SyncToken: '1', Line: [line('1', 1, 'Greens, old spelling', 7, 3)] }], items, { products });
check('an unversioned read never overwrites a versioned record or adds lines to a versioned invoice',
  overByUnv.records.find(r => r.id === S.idOf('101', '1')).amount === 12 && overByUnv.records.length === 2 && overByUnv.changed === 0 && overByUnv.added === 0
  && overByBogus.records.find(r => r.id === S.idOf('101', '1')).amount === 12 && overByBogus.records.length === 2 && overByBogus.changed === 0 && overByBogus.added === 0
  && S.live(overByUnvVoid.records).length === 2 && overByUnvVoid.removed === 0
  && unvLiveThenVer.records[0].amount === 7 && unvLiveThenVer.records[0].syncToken === '1',
  [overByUnv, overByBogus, overByUnvVoid, unvLiveThenVer]);

const grpInv = {
  Id: '106', DocNumber: '1006', TxnDate: day(6, 5), SyncToken: '0',
  Line: [
    line('1', 1, 'Greens, old spelling', 5, 3),
    { Id: '2', LineNum: 2, DetailType: 'GroupLineDetail', GroupLineDetail: { Line: [line('1', 1, 'Greens, old spelling', 2, 3), line('2', 2, 'Something new', 1, 5)] } },
    { Id: '3', LineNum: 3, DetailType: 'GroupLineDetail', GroupLineDetail: { Line: [line('1', 1, 'Mixed box', 6, 4)] } },
    { LineNum: 4, DetailType: 'GroupLineDetail', GroupLineDetail: { Line: [line('', 1, 'Greens, old spelling', 3, 3)] } }
  ]
};
const grpBefore = JSON.stringify(grpInv);
const grpRead = S.read([], [grpInv], items, { products });
const grpIdem = S.read(grpRead.records, [grpInv], items, { products });
const grpVoid = S.read(grpRead.records, [{ Id: '106', status: 'Voided', SyncToken: '1' }], items, { products });
check('GroupLineDetail sub-line ids do not collide with outer lines or other groups',
  grpRead.records.length === 5 && new Set(grpRead.records.map(r => r.id)).size === 5
  && grpRead.records[0].id === S.idOf('106', '1')
  && JSON.stringify(grpInv) === grpBefore
  && JSON.stringify(grpIdem.records) === JSON.stringify(grpRead.records) && grpIdem.added === 0
  && grpVoid.removed === 5 && S.live(grpVoid.records).length === 0, grpRead.records.map(r => r.id));

const badDates = ['2027-02-30', '2027-02-29', '2027-13-01', '2027-04-31'];
const badDateRes = badDates.map((d, i) => S.read([], [invoice(`bd${i}`, `BD${i}`, d, 'c1', [line('1', 1, 'Greens, old spelling', 4, 3)])], items, { products }).records[0]);
const leapDayRes = S.read([], [invoice('lp1', 'LP1', '2028-02-29', 'c1', [line('1', 1, 'Greens, old spelling', 4, 3)])], items, { products }).records[0];
check('invalid calendar dates are held rather than placed, while valid leap days are placed',
  badDateRes.every(r => r && r.held && !r.product && !r.cropId && r.date === undefined)
  && !!leapDayRes && !leapDayRes.held && leapDayRes.product === K1 && leapDayRes.date === '2028-02-29',
  { badDateRes, leapDayRes });

const negPriceRec = S.read([], [invoice('np1', 'NP1', day(6, 4), 'c1', [line('1', 1, 'Greens, old spelling', 4, -3.5)])], items, { products }).records[0];
const zeroPriceRec = S.read([], [invoice('zp1', 'ZP1', day(6, 4), 'c1', [line('1', 1, 'Greens, old spelling', 4, 0)])], items, { products }).records[0];
const negQtyRec = S.read([], [invoice('nq1', 'NQ1', day(6, 4), 'c1', [line('1', 1, 'Greens, old spelling', -4, 3)])], items, { products }).records[0];
check('a negative UnitPrice or negative Qty is held rather than placed, while zero UnitPrice is allowed',
  !!negPriceRec && negPriceRec.held === 'negative price' && !negPriceRec.product && negPriceRec.price === undefined
  && !!zeroPriceRec && !zeroPriceRec.held && zeroPriceRec.product === K1 && zeroPriceRec.price === 0
  && !!negQtyRec && !!negQtyRec.held && !negQtyRec.product && negQtyRec.amount === undefined,
  { negPriceRec, zeroPriceRec, negQtyRec });

const allNew = [...staleBeforeFirst.records, ...delStale.records, ...grpRead.records, ...grpVoid.records, ...badDateRes, leapDayRes, negPriceRec, zeroPriceRec, negQtyRec]
  .map((r, idx) => ({ ...r, id: `${r.id}#${idx}` }));
const basePsCount = PS.check(farm).length;
check('all new sale records, group sub-lines, pre-delete marks, and held lines fit both plan_shape and planshape',
  [withSales(farm, allNew), asFile(allNew)].every(p => { const s = SH.check(p); return !s.unknown.length && !s.wrong.length && PS.check(p).length === basePsCount; }),
  { sh: SH.check(withSales(farm, allNew)), ps: PS.check(withSales(farm, allNew)).slice(basePsCount) });
finished = true;
