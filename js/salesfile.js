/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — a file of a year's invoices, read into the plan (#347), with no screen attached.
 *
 *   SalesFile.check(data)               -> the file, or it throws the reason in words
 *   SalesFile.bring(own, file, { today, products }) -> { after, added, changed, removed, invoices, lines, held, worth, months, year, same }
 *
 * The file: { kind: 'lrf-sales', v: 1, year, invoices, saleItems, buyers, apart }. `invoices` in the shape the books give (js/sales.js), `saleItems`
 * the names on them and the crops they stand for, `buyers` [{ id, name }], `apart` the crops whose sales of that year are no measure.
 *
 * `after` holds the lists of the plan's own part this changes: sales, saleItems, saleBuyers, saleApart. Nothing else of the plan is touched, and
 * nothing is saved here. Rules:
 *   1. The same file again changes nothing: a sale is known by its invoice's and its line's id, a name's row and a buyer by their own.
 *   2. A file put right takes the place of what the first one said: its invoices are read again whole, and its rows stand for the ones kept.
 *   3. A line with no amount or no price would come in as nothing sold, a credit would be left off, and of two lines with one number only the last
 *      would stay: a file with one is refused, by its invoice.
 *   4. The crops to leave out come in with a year's first sales only. After that they are the grower's: one taken in again stays in.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const Sales = node ? require('./sales.js') : root.LRFSales, Sold = node ? require('./soldlast.js') : root.LRFSoldLast;
  const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v), text = v => typeof v === 'string' && v.trim() !== '';
  const rowsOf = (v, ok) => Array.isArray(v) && v.every(x => isObj(x) && text(x.id) && ok(x)) && new Set(v.map(x => x.id)).size === v.length;
  const isDay = v => /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v);
  const WORDS = ['sku', 'name', 'description', 'product', 'from', 'to'];

  function check(data) {
    if (!isObj(data) || data.kind !== 'lrf-sales') throw Error('This file holds no sales. Choose the one named for last year’s sales.');
    if (data.v !== 1) throw Error('This file was made for a newer planner. Reload the page, then choose it again.');
    const fine = Number.isInteger(data.year) && Array.isArray(data.invoices) && data.invoices.length > 0 && rowsOf(data.invoices.map(x => ({ ...x, id: isObj(x) ? x.Id : '' })), x => Array.isArray(x.Line) && isDay(x.TxnDate) && x.TxnDate.startsWith(`${data.year}-`)) &&
      rowsOf(data.saleItems, x => text(x.product) && WORDS.every(k => x[k] === undefined || typeof x[k] === 'string')) && rowsOf(data.buyers, x => text(x.name)) && Array.isArray(data.apart) && data.apart.every(text);
    if (!fine) throw Error('This file is damaged or not whole, so nothing was read from it.');
    const bad = data.invoices.find(x => Sales.linesOf(x).some(l => !(l.SalesItemLineDetail.Qty > 0 && l.SalesItemLineDetail.UnitPrice >= 0) || (l.Amount !== undefined && Math.abs(l.SalesItemLineDetail.Qty * l.SalesItemLineDetail.UnitPrice - l.Amount) > 0.011)));
    if (bad) throw Error(`Invoice ${bad.DocNumber || bad.Id} in this file has a line with no amount or price, or one that does not come to its sum. Nothing was read, because that sale would count for nothing.`);
    const lost = data.invoices.find(x => !rowsOf(Sales.linesOf(x).map(l => ({ id: l.Id })), () => true));
    if (lost) throw Error(`Invoice ${lost.DocNumber || lost.Id} in this file has two lines that can’t be told apart. Nothing was read, because one of them would be lost.`);
    return data;
  }
  /** The rows kept, each as the file has it where the file has it, and the file's new ones after them. The very same list where nothing changes. */
  function joined(kept, fresh, pick) {
    const list = Array.isArray(kept) ? kept : [], by = new Map(fresh.map(x => [x.id, pick(x)])), here = new Set(list.map(x => x.id));
    const out = [...list.map(x => (by.has(x.id) && JSON.stringify(by.get(x.id)) !== JSON.stringify(x) ? by.get(x.id) : x)), ...[...by.values()].filter(x => !here.has(x.id))];
    return out.length === list.length && out.every((x, i) => x === list[i]) ? list : out;
  }
  /** options.today: 'YYYY-MM-DD', the day a crop is left out from. options.products: the planner's own keys (crop|unit), for a line whose item carries one. */
  function bring(own, file, options = {}) {
    const mine = own || {}, was = Array.isArray(mine.sales) ? mine.sales : [], year = file.year;
    const items = joined(mine.saleItems, file.saleItems, x => Object.fromEntries(['id', ...WORDS].filter(k => x[k] !== undefined).map(k => [k, x[k]])));
    const got = Sales.read(was, file.invoices, items, { products: options.products || [] });
    const had = mine.saleBuyers || {}, fresh = file.buyers.filter(x => had[x.id] !== x.name.trim()), buyers = fresh.length ? { ...had, ...Object.fromEntries(fresh.map(x => [x.id, x.name.trim()])) } : had;
    let apart = mine.saleApart || {};
    if (!Sales.live(was).some(x => String(x.date || '').startsWith(`${year}-`))) for (const cropId of file.apart) apart = Sold.setApart({ saleApart: apart }, year, cropId, options.today);
    const ids = new Set(file.invoices.map(x => x.Id.trim())), here = Sales.live(got.records).filter(x => ids.has(String(x.invoiceId)));
    const after = { sales: got.records, saleItems: items, saleBuyers: buyers, saleApart: apart };
    const moved = !!(got.added + got.changed + got.removed) || items !== (mine.saleItems || items) || buyers !== had;
    return { after, year, added: got.added, changed: got.changed, removed: got.removed, invoices: ids.size, lines: here.length, held: here.filter(x => x.held).length,
      months: Array.from({ length: 12 }, (_, m) => here.reduce((n, x) => n + (Number(String(x.date).slice(5, 7)) === m + 1 ? Sold.worth(x) : 0), 0)),
      worth: here.reduce((n, x) => n + Sold.worth(x), 0), same: !moved };
  }

  const api = { check, bring };
  if (node) module.exports = api;
  else root.LRFSalesFile = api;
})(typeof window === 'undefined' ? globalThis : window);
