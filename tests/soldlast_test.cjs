'use strict';
// Last year's sales beside this year's plan (LRFSoldLast.read), and a file of a year's invoices read into the plan (LRFSalesFile), in figures a grower
// can work by hand: two beds of 35 ft of bush beans at 1.6 lb a foot, nine tenths sold, at $10, picked July 12 to August 8, 2027: 100.8 lb, $1,008.
// Twenty of the 28 days are in July: $720, and $288 in August.
// A change that would count a sale twice, spread one over crops, or measure this year by a sum that was left out fails here. Buyers are made up.
// usage: node soldlast_test.cjs <app-dir> <plan.json (backup or shipped)>
process.env.TZ = 'America/New_York';
const fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), at = n => require(path.join(appDir, 'js', n));
const E = at('engine.js'), Lib = at('library.js'), IO = at('planio.js'), F = at('forecast.js'), S = at('soldlast.js'), File = at('salesfile.js'), Sales = at('sales.js');
const failed = [], state = { finished: false };
let of = 0;
const check = (name, ok, detail) => {
  of++;
  if (!ok) failed.push(name);
  console.log((ok ? 'ok   ' : 'FAIL ') + name + (ok ? '' : ' ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 900)));
};
process.on('exit', () => console.log(JSON.stringify({ passed: of - failed.length, of, finished: state.finished, failed })));
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8')), core = raw.format ? IO.unpack(raw) : IO.split(raw).core, copy = v => JSON.parse(JSON.stringify(v));
const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b)), soil = core.beds.find(b => E.create(copy(core), Lib).isSoilBed(b));
const crop = (id, name) => ({ id, name, family: 'Other', method: 'DS', baseUnit: 'lb', price: 10, dtm: 55, hw: 28, mk: 0.9, yBasis: 'ft', yield: 1, inRow: 6, rowSp: 12, seedsFt: 2, gh: 0, tray: 72, spc: 1, n: 1, p: 1, k: 1, seed1000: 1, tower: false, blackout: null });
const eng = E.create({ ...core, settings: { ...core.settings, year: 2027, turnover: 7, frostLast: '05-03', frostFirst: '11-01', firstCoolField: '04-01', firstWarmField: '05-03', lastOutdoorField: '10-01' },
  gardens: [{ id: 'g', name: 'Front Field', type: 'field', active: true, order: 0, dtmFactor: 1, frost: true }], beds: ['1', '2'].map(n => ({ ...soil, id: 'b' + n, gardenId: 'g', bed: n, l: 35, active: true })),
  plantings: ['1', '2'].map(n => ({ id: 'a' + n, bedId: 'b' + n, cropId: 'bean', date: '2027-05-18' })), crops: [crop('bean', 'Bush beans'), crop('okra', 'Okra')], varieties: [], customers: [], lrfNext: {}, assumptions: { v: 1, crops: { bean: { field: { yield: 1.6 } } }, varieties: {}, sell: {} } }, Lib);
const model = F.build(eng, { year: 2027, use: 'commercial' }), read = (sales, more) => S.read(model, eng, { sales, ...more });
let nth = 0;
const sale = (date, dollars, more) => ({ id: 's' + ++nth, date, cropId: 'bean', unit: 'lb', product: 'bean|lb', customerId: '7', amount: dollars, price: 1, item: 'Produce', ...more });
const bean = led => led.rows.find(r => r.cropId === 'bean');

const plain = read([sale('2026-07-10', 150), sale('2026-08-04', 58)]), x = bean(plain);
check('$720 is planned for July and $288 for August, $1,008 in all', near(x.plan[6], 720) && near(x.plan[7], 288) && near(x.P, 1008), x.plan);
check('$208 sold last year: $800 more to sell, most of it in July', plain.up.length === 1 && near(x.L, 208) && near(x.more, 800) && S.gaps(x)[0][0] === 6 && near(S.gaps(x)[0][1], 570) && near(S.gaps(x)[1][1], 230), [x, S.gaps(x)]);
check('$508 sold is within $500 of the plan, $507 is not', read([sale('2026-07-10', 508)]).same.length === 1 && read([sale('2026-07-10', 507)]).up.length === 1);
const down = read([sale('2026-09-10', 1900), sale('2026-07-10', 100)]);
check('$2,000 sold is more than the plan holds, and the drop is in September first', down.down.length === 1 && near(bean(down).more, -992) && S.gaps(bean(down))[0][0] === 8, down);
check('a crop with nothing sold last year stands apart from those that sold less', plain.fresh.length === 0 && read([]).fresh.map(r => r.cropId).join() === 'bean' && read([]).up.length === 0);
const okra = read([sale('2026-07-10', 700, { cropId: 'okra' })]).down[0];
check('a crop that sold last year and is not planned is on the list', !!okra && okra.name === 'Okra' && okra.P === 0 && near(okra.more, -700), okra);
const units = read([sale('2026-05-20', 90, { unit: 'head', amount: 30, price: 3 }), sale('2026-07-10', 110, { amount: 22, price: 5 })]);
check('30 heads at $3 and 22 lb at $5 are one crop’s $200', units.on.length === 1 && near(bean(units).L, 200), units.on);

const unknown = read([sale('2026-07-10', 100), sale('2026-07-11', 40, { held: 'unplaced', cropId: undefined, description: 'Mixed bouquet' }), sale('2026-07-12', 60, { cropId: 'gone_from_the_plan', description: undefined, item: 'Honey' }), sale('2026-07-12', 500, { gone: 'voided' })]);
check('$100 of sales with no crop is counted by itself, the largest name first, and a voided sale not at all', near(bean(unknown).L, 100) && near(unknown.other.worth, 100) && unknown.other.names.join() === 'Honey,Mixed bouquet' && near(unknown.sums.last, 100), unknown);
check('no sale of this year is known: nothing is said to have sold so far', plain.any === true && plain.now === false && read([sale('2027-07-13', 90)]).now === true && read([]).any === false);
const both = read([sale('2026-07-10', 150), sale('2027-07-13', 90), sale('2025-07-10', 999)]);
check('this year’s $90 is sold so far, last year’s $150 is last year’s, and the year before counts nowhere', near(bean(both).S, 90) && near(bean(both).sold[6], 90) && near(bean(both).L, 150) && near(both.sums.sold, 90) && near(both.sums.last, 150), both);
const loose = read([sale('2027-07-13', 90), sale('2027-07-14', 300, { held: 'unplaced', cropId: undefined, description: 'Mixed bouquet' })]);
check('$300 sold this year with no crop is counted by itself, and not as last year’s', near(loose.other.now, 300) && loose.other.worth === 0 && near(loose.sums.sold, 90), loose);

const saleApart = S.setApart({}, 2026, 'bean', '2027-01-02'), apart = read([sale('2026-07-10', 150), sale('2027-07-13', 90)], { saleApart });
check('a crop left out is in no sum, of either year, and still shows what is planned', apart.out.length === 1 && apart.up.length === 0 && apart.sums.last === 0 && apart.sums.plan === 0 && apart.sums.sold === 0 && near(apart.out[0].P, 1008), apart);
check('it is left out for one year’s sales: the year after compares it again', S.isApart({ saleApart }, 2026, 'bean') && !S.isApart({ saleApart }, 2027, 'bean') && !S.isApart({ saleApart }, 2026, 'constructor'));
check('taken in again it is gone from the record, which stays, emptied; and nothing to change gives the record back as it is', JSON.stringify(S.setApart({ saleApart }, 2026, 'bean', '')) === '{}' && S.setApart({ saleApart }, 2026, 'okra', '') === saleApart && S.setApart({ saleApart }, 2026, 'bean', '2027-02-01') === saleApart);
const who = bean(read([sale('2026-07-10', 40), sale('2026-07-17', 30), sale('2026-07-18', 90, { customerId: '8' }), sale('2026-07-19', 500, { customerId: '9' }), sale('2027-07-13', 20, { customerId: '8' })], { saleBuyers: { 7: 'Customer A', 8: 'Customer B' } })).who;
check('who bought: the most first, each once with both years, and a buyer with no name last', who.map(b => [b.name, b.last, b.now].join()).join(';') === 'Customer B,90,20;Customer A,70,0;,500,0', who);

// ── a file of a year's invoices ──
const line = (id, words, qty, price) => ({ Id: id, LineNum: +id, DetailType: 'SalesItemLineDetail', Description: words, SalesItemLineDetail: { ItemRef: { value: '1', name: 'Produce' }, Qty: qty, UnitPrice: price } });
const invoice = (id, date, lines) => ({ Id: id, DocNumber: '10' + id, TxnDate: date, CustomerRef: { value: '7' }, Line: lines });
const file = { kind: 'lrf-sales', v: 1, year: 2026, invoices: [invoice('1', '2026-07-10', [line('1', 'Green beans', 20, 5), line('2', 'Mixed bouquet', 2, 15)]), invoice('2', '2026-08-04', [line('1', 'Green beans', 10, 6)])],
  saleItems: [{ id: 'last-1', name: 'Produce', description: 'Green beans', product: 'bean|lb' }], buyers: [{ id: '7', name: 'Customer A' }], apart: ['okra'] };
const bring = (own, f = file) => File.bring(own, File.check(copy(f)), { today: '2027-01-02' }), first = bring({}), kept = first.after;
check('two invoices, three sales, $190, one of them with no crop', first.added === 3 && first.invoices === 2 && first.lines === 3 && first.held === 1 && near(first.worth, 190) && !first.same, first);
check('they come in under their crop, with who bought and the crop to leave out', Sales.live(kept.sales).filter(s => s.cropId === 'bean').length === 2 && kept.saleBuyers['7'] === 'Customer A' && kept.saleApart['2026|okra'] === '2027-01-02', kept);
const again = bring(kept);
check('the same file again changes nothing, and nothing is there twice', again.same && again.added + again.changed + again.removed === 0 && Object.keys(kept).every(key => JSON.stringify(again.after[key]) === JSON.stringify(kept[key])) && near(again.worth, 190), again);
const mended = copy(file);
mended.invoices[0].Line[0].SalesItemLineDetail.Qty = 24;
mended.saleItems.push({ id: 'last-2', name: 'Produce', description: 'Mixed bouquet', product: 'okra|lb' });
mended.buyers[0].name = 'Customer A, Dockside';
const put = bring(kept, mended);
check('a file put right corrects two sales and a name, and adds none', !put.same && put.added === 0 && put.changed === 2 && put.after.sales.length === 3 && near(put.worth, 210) && put.held === 0 && put.after.saleBuyers['7'] === 'Customer A, Dockside', put);
check('a crop the grower took in again stays in when the file comes in again', !S.isApart(bring({ ...kept, saleApart: {} }, mended).after, 2026, 'okra'));
const mine = { sales: [{ id: 'quickbooks:9:1', invoiceId: '9', lineId: '1', date: '2027-06-01', cropId: 'bean', amount: 1, price: 2 }], saleItems: [{ id: 'mine', name: 'Beans', product: 'bean|lb' }], saleBuyers: { 9: 'Customer C' }, saleApart: { '2025|bean': '2026-01-02' } }, was = JSON.stringify(mine), beside = bring(mine).after;
check('what the plan holds already stays beside it, and the plan itself is not touched', JSON.stringify(mine) === was && beside.sales[0] === mine.sales[0] && beside.sales.length === 4 && beside.saleItems[0] === mine.saleItems[0] && beside.saleBuyers['9'] === 'Customer C' && beside.saleApart['2025|bean'] === '2026-01-02' && beside.saleApart['2026|okra'] === '2027-01-02', beside);
const refused = f => { try { File.check(f); return ''; } catch (error) { return error.message; } }, with_ = more => ({ ...copy(file), ...more });
check('another file is refused: a plan, one for a newer planner, and one with an invoice of another year', refused({ format: 'plan' }).includes('holds no sales') && refused(null).includes('holds no sales') && refused(with_({ v: 2 })).includes('newer planner') && refused(with_({ invoices: [...file.invoices, invoice('3', '2027-01-04', [])] })).includes('damaged'));
check('so is a damaged one: a name’s row twice, a buyer with no name, no invoice, words that are not text', [{ saleItems: [...file.saleItems, ...file.saleItems] }, { buyers: [{ id: '7' }] }, { invoices: [] }, { saleItems: [{ id: 'a', product: 'bean|lb', name: { x: 1 } }] }, { apart: [3] }].every(more => refused(with_(more)).includes('damaged')));
const detail = more => { const f = copy(file), l = f.invoices[1].Line[0]; Object.assign(l.SalesItemLineDetail, more); if ('Amount' in more) l.Amount = more.Amount; return f; };
check('a line with no price, no amount, a credit, or a sum that does not come out is refused by its invoice, and one that does comes in', [{ UnitPrice: undefined }, { Qty: undefined }, { UnitPrice: -6 }, { Amount: 61 }].every(more => refused(detail(more)).includes('Invoice 102')) && refused(detail({ Amount: 60 })) === '');
const twice = more => refused({ ...copy(file), invoices: more(copy(file).invoices) });
check('a sale that would be lost is not read past: a line with no number of its own, one number on two lines, one invoice twice, a day that is none', twice(l => { delete l[0].Line[0].Id; return l; }).includes('Invoice 101') && twice(l => { l[0].Line[1].Id = '1'; return l; }).includes('Invoice 101') && twice(l => [...l, l[0]]).includes('damaged') && twice(l => { l[0].TxnDate = '2026-02-30'; return l; }).includes('damaged'));
state.finished = true;
