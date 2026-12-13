/* Little River Farm Planner — what was sold, read from invoice lines (#347), with no screen attached.
 *
 * The only harvest figure that counts is what is sold (the owner's word, Dec 11, 2026). Each line of an invoice in the
 * farm's books becomes one sale record, kept beside the plan in `lrfNext.sales` as harvest records are kept in
 * `lrfNext.harvestEntries`. Personal use is not in the books, so it is never read here; it stays the crop's percent on
 * Assumptions.
 *
 *   Sales.read(records, invoices, items, options) -> { records, added, changed, removed, held }
 *   Sales.place(line, items, products)             -> { product, cropId, unit, thing } or null
 *   Sales.heldOf(records)                          -> the lines no row of the table could place, each once
 *   Sales.live(records)                            -> the records that are sales: a mark of a sale gone is none
 *   Sales.idOf(invoiceId, lineId)                  -> a sale's identity
 *
 * An invoice is read in the shape QuickBooks gives it: { Id, DocNumber, TxnDate, CustomerRef: { value }, Line: [{ Id, LineNum,
 * DetailType, SalesItemLineDetail: { ItemRef: { value, name }, Qty, UnitPrice, Sku? } }], SyncToken, MetaData: { LastUpdatedTime } },
 * with `status: 'Deleted'` or `'Voided'` (or `voided: true`) when it no longer stands. Only the customer's id is kept: no
 * name, address or total. Each record keeps which read of its invoice it came from: the invoice's SyncToken (an edit count
 * the books raise at each change) and its LastUpdatedTime. Two devices that read one invoice at different times are joined
 * by it: the later read stands (js/merge.js joinSale).
 *
 * Rules:
 *   1. A sale is known by its invoice's id and its line's id. Read again, the same line is the same record: never two.
 *   2. An invoice read again replaces its records: a line changed is corrected, a line taken off it is removed. A copy older
 *      than the record kept (by its SyncToken, then its LastUpdatedTime, as the join compares them) is skipped: a read that
 *      began before an edit or a void and lands after it never undoes them.
 *   3. A deleted or voided invoice removes its records. An invoice not in this read is left as it was (a read of some
 *      invoices is not a read of all of them). A record removed (by a void, a delete or a line taken off) is kept as a mark,
 *      `{ id, source, invoiceId, lineId, gone, syncToken, lastUpdated }`, so that an older copy on another device cannot
 *      bring the sale back. A mark is no sale: it has no crop, amount or price, and live() and heldOf() leave it out.
 *   4. A line is placed by its item's SKU where the SKU is a key of the planner (crop|unit, or crop|unit|thing), then by a
 *      row of the table kept in the planner (`lrfNext.saleItems`: an SKU or an item's spelling, and the key it means).
 *      A line nothing places is held, not guessed: kept with its item's name and no key, and listed once.
 *   5. A record moves nothing in the plan. No date, yield, price, forecast or task reads `lrfNext.sales`; a change to a
 *      figure is an offer the grower accepts, made elsewhere (tests/sales_test.cjs holds this on the made-up farm).
 */
(function (root) {
  'use strict';
  const SOURCE = 'quickbooks';
  const idOf = (invoiceId, lineId) => `${SOURCE}:${invoiceId}:${lineId}`;
  const text = v => (v == null ? '' : String(v).trim());
  const spelling = v => text(v).toLowerCase().replace(/\s+/g, ' ');
  const num = v => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN);
  const gone = inv => /^(deleted|voided?)$/i.test(text(inv.status)) || inv.voided === true;
  const goneWord = inv => (/^deleted$/i.test(text(inv.status)) ? 'deleted' : 'voided');

  /** Which read of an invoice: its SyncToken and its LastUpdatedTime, as the books give them, onto a record. */
  function stamp(rec, inv) {
    const token = text(inv.SyncToken);
    const when = text(inv.MetaData && inv.MetaData.LastUpdatedTime);
    if (token) rec.syncToken = token;
    if (when) rec.lastUpdated = when;
    return rec;
  }

  /** The mark kept for a sale that is gone: its identity, why, and the read that saw it go. */
  function markOf(id, invoiceId, lineId, why, inv) {
    const rec = { id, source: SOURCE, invoiceId, lineId, gone: why };
    return stamp(rec, inv);
  }

  /** A planner key split into its parts, or null when it is not one: crop|unit or crop|unit|thing. */
  function keyParts(key) {
    const parts = text(key).split('|');
    if (parts.length < 2 || parts.length > 3 || parts.some(p => !p)) return null;
    const out = { product: parts.join('|'), cropId: parts[0], unit: parts[1] };
    if (parts[2]) out.thing = parts[2];
    return out;
  }

  /** Where a line belongs: by its SKU as the planner's own key, then by the table's SKU, then by the table's spelling. */
  function place(line, items, products) {
    const known = products instanceof Set ? products : new Set(products || []);
    const sku = text(line.sku), name = spelling(line.item);
    if (sku && known.has(sku)) return keyParts(sku);
    const rows = Array.isArray(items) ? items : [];
    const bySku = sku ? rows.find(r => r && text(r.sku) && text(r.sku) === sku) : null;
    if (bySku) return keyParts(bySku.product);
    const byName = name ? rows.find(r => r && spelling(r.name) && spelling(r.name) === name) : null;
    if (byName) return keyParts(byName.product);
    return null;
  }

  /** The sale lines of one invoice, a group's lines taken out of it; any other line (a subtotal, a discount) is not a sale. */
  function linesOf(inv) {
    const out = [];
    const walk = lines => {
      for (const l of Array.isArray(lines) ? lines : []) {
        if (!l || typeof l !== 'object') continue;
        if (l.GroupLineDetail) walk(l.GroupLineDetail.Line);
        if (l.DetailType && l.DetailType !== 'SalesItemLineDetail') continue;
        if (l.SalesItemLineDetail) out.push(l);
      }
    };
    walk(inv.Line);
    return out;
  }

  /** One record for one line of one invoice. */
  function recordOf(inv, l, items, products) {
    const d = l.SalesItemLineDetail || {}, ref = d.ItemRef || {};
    const line = { item: text(ref.name), sku: text(d.Sku || l.Sku) };
    const amount = num(d.Qty);
    const price = num(d.UnitPrice);
    const rec = { id: idOf(text(inv.Id), text(l.Id)), source: SOURCE, invoiceId: text(inv.Id), lineId: text(l.Id), date: text(inv.TxnDate) };
    stamp(rec, inv);
    if (text(inv.DocNumber)) rec.invoice = text(inv.DocNumber);
    if (Number.isFinite(num(l.LineNum))) rec.line = num(l.LineNum);
    if (text(inv.CustomerRef && inv.CustomerRef.value)) rec.customerId = text(inv.CustomerRef.value);
    if (line.item) rec.item = line.item;
    if (line.sku) rec.sku = line.sku;
    if (Number.isFinite(amount)) rec.amount = amount;
    if (Number.isFinite(price)) rec.price = price;
    const where = place(line, items, products);
    if (!where) {
      rec.held = 'unplaced';
      return rec;
    }
    if (!(amount > 0) || !/^\d{4}-\d\d-\d\d$/.test(rec.date)) {
      rec.held = 'no amount or day';
      return rec;
    }
    return Object.assign(rec, where);
  }

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const merge = () => root.LRFMerge || (typeof module === 'object' && module.exports ? require('./merge.js') : null);
  const versioned = rec => rec.syncToken != null || rec.lastUpdated != null;
  /**
   * Whether this read's copy of a sale is older than the one kept, by the join's own comparison (js/merge.js laterRead): a read
   * that began before an edit or a void and lands after it is skipped, so it never undoes them. Where neither copy carries a
   * read of its invoice, this read's copy stands, as before. Two reads that cannot be told apart: this read's copy stands,
   * unless the kept one is a mark of a sale gone and this one is not (the join counts the mark the later).
   */
  function older(now, kept) {
    if (!versioned(now) && !versioned(kept)) return false;
    const Merge = merge();
    if (!Merge) return false;
    return Merge.laterRead(now, kept) < 0;
  }

  /**
   * The records after a read of some invoices. `records` is what is kept (left as it is), `invoices` this read, `items` the
   * table kept in the planner, options.products the planner's keys. Returns the new list (the same records, in the same order,
   * where nothing changed) with counts, and `held`: the lines held in this read that were not already held before.
   */
  function read(records, invoices, items, options) {
    const before = Array.isArray(records) ? records.filter(r => r && typeof r === 'object' && r.id) : [];
    const products = (options && options.products) || [];
    const last = new Map();
    for (const inv of Array.isArray(invoices) ? invoices : []) if (inv && text(inv.Id)) last.set(text(inv.Id), inv);
    const fresh = new Map();
    for (const [id, inv] of last) {
      for (const l of linesOf(inv)) {
        if (!text(l.Id)) continue;
        const rec = gone(inv) ? markOf(idOf(id, text(l.Id)), id, text(l.Id), goneWord(inv), inv) : recordOf(inv, l, items, products);
        fresh.set(rec.id, rec);
      }
    }
    const wasHeld = new Set(before.filter(r => r.held).map(r => r.id));
    let changed = 0, removed = 0, added = 0;
    const out = [];
    for (const r of before) {
      const inv = last.get(text(r.invoiceId));
      if (!inv) {
        out.push(r);
        continue;
      }
      let now = fresh.get(r.id);
      fresh.delete(r.id);
      if (!now) now = markOf(r.id, text(r.invoiceId), text(r.lineId), gone(inv) ? goneWord(inv) : 'taken off', inv);
      if (same(now, r)) {
        out.push(r);
        continue;
      }
      if (older(now, r)) {
        out.push(r);
        continue;
      }
      if (now.gone && !r.gone) removed++;
      if (!now.gone && r.gone) added++;
      if (!now.gone && !r.gone) changed++;
      out.push(now);
    }
    for (const rec of fresh.values()) {
      if (!rec.gone) added++;
      out.push(rec);
    }
    const held = out.filter(r => r.held && !wasHeld.has(r.id));
    return { records: out, added, changed, removed, held };
  }

  /** The lines held for the grower to place, each once. */
  const heldOf = records => (Array.isArray(records) ? records : []).filter(r => r && r.held && !r.gone);
  /** The records that are sales (placed or held): a mark of a sale gone is left out. */
  const live = records => (Array.isArray(records) ? records : []).filter(r => r && !r.gone);

  const api = { SOURCE, idOf, keyParts, place, linesOf, read, heldOf, live };
  root.LRFSales = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
