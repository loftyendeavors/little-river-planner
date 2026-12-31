/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — what was sold, read from invoice lines (#347), with no screen attached.
 *
 * The only harvest figure that counts is what is sold. Each line of an invoice in the
 * farm's books becomes one sale record, kept beside the plan in `lrfNext.sales` as harvest records are kept in
 * `lrfNext.harvestEntries`. Personal use is not in the books, so it is never read here; it stays the crop's percent on
 * Crop data.
 *
 *   Sales.read(records, invoices, items, options) -> { records, added, changed, removed, held }
 *   Sales.place(line, items, products)             -> { product, cropId, unit, thing } or null
 *   Sales.heldOf(records)                          -> the lines no row of the table could place, each once
 *   Sales.live(records)                            -> the records that are sales: a mark of a sale gone is none
 *   Sales.idOf(invoiceId, lineId)                  -> a sale's identity
 *
 * An invoice is read in the shape QuickBooks gives it: { Id, DocNumber, TxnDate, CustomerRef: { value }, Line: [{ Id, LineNum,
 * DetailType, Description?, SalesItemLineDetail: { ItemRef: { value, name }, Qty, UnitPrice, Sku? } }], SyncToken, MetaData: { LastUpdatedTime } },
 * with `status: 'Deleted'` or `'Voided'` (or `voided: true`) when it no longer stands. Only the customer's id is kept: no
 * name, address or total. A line's description is free text, so it is kept on a held line only, where the grower needs it. Each record keeps which read of its invoice it came from: the invoice's SyncToken (an edit count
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
 *      row of the table kept in the planner, `lrfNext.saleItems`: { id, sku or name or description, product, from?, to? }.
 *      A row's SKU is read first, then its description, then its item's name alone. A farm that bills everything under a few
 *      general items writes the crop in the line's description, so a row can go by that. Marigold is a flower under one item
 *      and a tray of microgreens under another, so a row with a description needs its item's name and its SKU, where it has
 *      them, to be the line's too, and stands before a row with the description alone.
 *      A crop sold by the head in spring and by the pound in summer has a row for each, told apart by the invoice's day:
 *      `from` is the first day a row stands for and `to` the last. A line nothing places, or that two rows place on two
 *      products, is held, not guessed: kept with its item's name, its description and no key, and listed once.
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

  /** Strict YYYY-MM-DD calendar date check (rejects Feb 29 on non-leap years, Feb 30, month 13, etc.). */
  function validDay(s) {
    const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(s);
    if (!m) return false;
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }

  /** Which read of an invoice: its SyncToken and its LastUpdatedTime, as the books give them, onto a record. */
  function stamp(rec, inv) {
    const token = text(inv.SyncToken);
    const when = text(inv.MetaData && inv.MetaData.LastUpdatedTime);
    if (token) rec.syncToken = token;
    if (when) rec.lastUpdated = when;
    return rec;
  }

  /** The read stamp of an invoice, for comparing two copies of the same invoice. */
  function invStamp(inv) {
    const rec = gone(inv) ? { gone: goneWord(inv) } : {};
    return stamp(rec, inv);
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

  /** Whether a row of the table stands for a line of this day. A row with a day that does not read as one stands for none. */
  function stands(row, date) {
    const from = text(row.from), to = text(row.to);
    if (!from && !to) return true;
    if (!validDay(date) || (from && !validDay(from)) || (to && !validDay(to))) return false;
    return (!from || date >= from) && (!to || date <= to);
  }

  /**
   * Where a line belongs: by its SKU as the planner's own key, then by the table's SKU, its description, its item's name.
   * line: { item, sku, description, date }.
   */
  function place(line, items, products) {
    const known = products instanceof Set ? products : new Set(products || []);
    const sku = text(line.sku), name = spelling(line.item), words = spelling(line.description);
    if (sku && known.has(sku)) return keyParts(sku);
    const rows = (Array.isArray(items) ? items : []).filter(r => r && stands(r, text(line.date)));
    // a row with a description is never read by its SKU or its item's name alone: it would take every line billed under them
    const general = rows.filter(r => !spelling(r.description));
    const said = rows.filter(r => words && spelling(r.description) === words && (!text(r.sku) || text(r.sku) === sku) && (!spelling(r.name) || spelling(r.name) === name));
    const bare = r => !text(r.sku) && !spelling(r.name);
    const steps = [
      general.filter(r => sku && text(r.sku) === sku),
      said.filter(r => !bare(r)),
      said.filter(bare),
      general.filter(r => name && spelling(r.name) === name)
    ];
    // the order of the list is no answer: two devices' rows are joined in either order, and a row left open runs into the next
    const found = steps.find(step => step.length) || [];
    return new Set(found.map(r => text(r.product))).size === 1 ? keyParts(found[0].product) : null;
  }

  /** The sale lines of one invoice, a group's lines taken out with scoped sub-line ids; any other line (a subtotal, a discount) is not a sale. */
  function linesOf(inv) {
    const out = [];
    const walk = (lines, prefix) => {
      const list = Array.isArray(lines) ? lines : [];
      for (let i = 0; i < list.length; i++) {
        const l = list[i];
        if (!l || typeof l !== 'object') continue;
        if (l.GroupLineDetail) {
          const seg = text(l.Id) ? `id-${text(l.Id)}` : Number.isFinite(num(l.LineNum)) ? `ln-${num(l.LineNum)}` : `ix-${i + 1}`;
          walk(l.GroupLineDetail.Line, prefix ? `${prefix}/${seg}` : `g/${seg}`);
        }
        if (l.DetailType && l.DetailType !== 'SalesItemLineDetail') continue;
        if (l.SalesItemLineDetail) {
          if (!prefix) {
            out.push(l);
          } else {
            const sub = text(l.Id) ? `id-${text(l.Id)}` : Number.isFinite(num(l.LineNum)) ? `ln-${num(l.LineNum)}` : `ix-${i + 1}`;
            out.push({ ...l, Id: `${prefix}/${sub}` });
          }
        }
      }
    };
    walk(inv.Line, '');
    return out;
  }

  /** One record for one line of one invoice. */
  function recordOf(inv, l, items, products) {
    const d = l.SalesItemLineDetail || {}, ref = d.ItemRef || {};
    const rawDate = text(inv.TxnDate);
    const line = { item: text(ref.name), sku: text(d.Sku || l.Sku), description: text(l.Description), date: rawDate };
    const amount = num(d.Qty);
    const price = num(d.UnitPrice);
    const hasDate = validDay(rawDate);
    const rec = { id: idOf(text(inv.Id), text(l.Id)), source: SOURCE, invoiceId: text(inv.Id), lineId: text(l.Id) };
    if (hasDate) rec.date = rawDate;
    stamp(rec, inv);
    if (text(inv.DocNumber)) rec.invoice = text(inv.DocNumber);
    if (Number.isFinite(num(l.LineNum))) rec.line = num(l.LineNum);
    if (text(inv.CustomerRef && inv.CustomerRef.value)) rec.customerId = text(inv.CustomerRef.value);
    if (line.item) rec.item = line.item;
    if (line.sku) rec.sku = line.sku;
    if (Number.isFinite(amount) && amount >= 0) rec.amount = amount === 0 ? 0 : amount;
    if (Number.isFinite(price) && price >= 0) rec.price = price === 0 ? 0 : price;
    const badPrice = Number.isFinite(price) && price < 0;
    const where = place(line, items, products);
    const hold = why => Object.assign(rec, { held: why }, line.description ? { description: line.description } : {});
    if (!where) return hold('unplaced');
    if (!(amount > 0) || !hasDate) return hold('no amount or day');
    if (badPrice) return hold('negative price');
    return Object.assign(rec, where);
  }

  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const merge = () => root.LRFMerge || (typeof module === 'object' && module.exports ? require('./merge.js') : null);
  const tokenOf = rec => {
    const raw = rec && rec.syncToken != null ? String(rec.syncToken).trim() : '';
    const n = raw === '' ? NaN : Number(raw);
    return Number.isFinite(n) ? n : null;
  };
  const updatedOf = rec => {
    const ms = rec && typeof rec.lastUpdated === 'string' ? Date.parse(rec.lastUpdated) : NaN;
    return Number.isFinite(ms) ? ms : null;
  };
  const versioned = rec => tokenOf(rec) !== null || updatedOf(rec) !== null;
  /**
   * Whether this read's copy of a sale is older than the one kept, by the join's own comparison (js/merge.js laterRead): a read
   * that began before an edit or a void and lands after it is skipped, so it never undoes them. Where neither copy carries a
   * read of its invoice, this read's copy stands, as before. An unversioned copy never overwrites a versioned copy. Two reads
   * that cannot be told apart: this read's copy stands, unless the kept one is a mark of a sale gone and this one is not.
   */
  function older(now, kept) {
    if (!versioned(now) && versioned(kept)) return true;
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
    for (const inv of Array.isArray(invoices) ? invoices : []) {
      const id = inv ? text(inv.Id) : '';
      if (!id) continue;
      const prev = last.get(id);
      if (!prev || !older(invStamp(inv), invStamp(prev))) last.set(id, inv);
    }
    const keptByInv = new Map();
    const realInv = new Set();
    for (const r of before) {
      const invId = text(r.invoiceId);
      if (!invId) continue;
      if (r.lineId !== '*') realInv.add(invId);
      const cand = {};
      if (r.syncToken != null) cand.syncToken = r.syncToken;
      if (r.lastUpdated != null) cand.lastUpdated = r.lastUpdated;
      if (r.gone && r.gone !== 'taken off') cand.gone = r.gone;
      const cur = keptByInv.get(invId);
      if (!cur || !older(cand, cur)) keptByInv.set(invId, cand);
    }
    const fresh = new Map();
    for (const [id, inv] of last) {
      const lines = linesOf(inv);
      for (const l of lines) {
        if (!text(l.Id)) continue;
        const rec = gone(inv) ? markOf(idOf(id, text(l.Id)), id, text(l.Id), goneWord(inv), inv) : recordOf(inv, l, items, products);
        fresh.set(rec.id, rec);
      }
      if (gone(inv) && !lines.some(l => text(l.Id)) && !realInv.has(id)) {
        const mark = markOf(idOf(id, '*'), id, '*', goneWord(inv), inv);
        fresh.set(mark.id, mark);
      }
    }
    const wasHeld = new Set(before.filter(r => r.held).map(r => r.id));
    let changed = 0;
    let removed = 0;
    let added = 0;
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
      const invKept = keptByInv.get(text(rec.invoiceId));
      if (invKept && older(rec, invKept)) continue;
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
