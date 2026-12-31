/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — what sold last year beside what this year's plan has to sell, in dollars (#347), with no screen attached.
 *
 *   SoldLast.read(model, eng, own) -> { year, before, rows, on, up, down, fresh, same, out, sums, other, any, now }
 *   SoldLast.isApart(own, year, cropId), SoldLast.setApart(own, year, cropId, day)
 *
 * model: the Forecast of what is grown to sell. own: the plan's `lrfNext`, for `sales` (js/sales.js), `saleBuyers` ({ [a
 * customer's number in the books]: its name }) and `saleApart` ({ ['2026|kale']: the day it was left out }, a crop whose sales of one year are no
 * measure for the next).
 *
 * Rules:
 *   1. Dollars only. A year's invoices may name no unit, and one crop may be sold by the head and by the pound.
 *   2. A crop is one row, whatever it is sold as.
 *   3. What sold is the least that was wanted: a kitchen can only buy what there was. So the difference is said, and no plan is called too much.
 *   4. A crop left out counts in no sum, in either year. It is left out for one year's sales, so the year after compares it again.
 *   5. A sale with no crop of this plan is never spread over crops: it is counted by itself, and said.
 *   6. Where no sale of this year is known, nothing is said of what has sold so far: none known is not none sold.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./forecast.js') : root.LRFForecast, Sales = node ? require('./sales.js') : root.LRFSales;
  const NEAR = 500;   // dollars: a smaller difference is within what prices and weather do from one year to the next
  const total = list => list.reduce((n, x) => n + x, 0), none = () => new Array(12).fill(0);
  /** What a sale came to, in dollars, to the cent as an invoice has it. */
  const worth = x => Math.round((+x.amount || 0) * (+x.price || 0) * 100) / 100;
  const mapOf = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : {}), apartId = (year, cropId) => `${year}|${cropId}`;
  const isApart = (own, year, cropId) => Object.hasOwn(mapOf((own || {}).saleApart), apartId(year, cropId));
  /** The record with a crop left out of one year's comparison from `day` on, or taken in again (no day). The very same record where nothing changes. */
  function setApart(own, year, cropId, day) {
    const was = mapOf((own || {}).saleApart), id = apartId(year, cropId), { [id]: had, ...rest } = was;
    if ((had !== undefined) === !!day) return was;
    return day ? { ...was, [id]: day } : rest;
  }

  function read(model, eng, own) {
    const year = model.year, before = year - 1, rows = new Map(), other = { worth: 0, now: 0, names: new Map() };
    const names = mapOf((own || {}).saleBuyers), nameOf = id => (Object.hasOwn(names, id) ? String(names[id]).trim() : '');
    const row = (cropId, name, color) => {
      if (!rows.has(cropId)) rows.set(cropId, { cropId, name, color, plan: none(), last: none(), sold: none(), who: new Map() });
      return rows.get(cropId);
    };
    for (const r of model.rows) {
      if (!(r.worth > 0)) continue;
      const mine = row(r.cropId, (eng.crop(r.cropId) || r).name, r.color);
      for (let m = 0; m < 12; m++) mine.plan[m] += F.sum(r.value, model.index(new Date(year, m, 1)), model.index(new Date(year, m + 1, 0)));
    }
    let any = false, now = false;
    for (const x of Sales.live((own || {}).sales)) {
      const y = +String(x.date || '').slice(0, 4), m = +String(x.date || '').slice(5, 7) - 1, dollars = worth(x);
      if ((y !== before && y !== year) || !(m >= 0 && m < 12)) continue;
      if (y === year) now = true;
      else any = true;
      const crop = x.held ? null : eng.crop(x.cropId);
      if (!crop) {
        const words = x.description || x.item || '';
        if (y === year) other.now += dollars;
        else {
          other.worth += dollars;
          other.names.set(words, (other.names.get(words) || 0) + dollars);
        }
        continue;
      }
      const mine = row(crop.id, crop.name, eng.cropColor(crop)), id = String(x.customerId || ''), who = nameOf(id) ? id : '';
      mine[y === before ? 'last' : 'sold'][m] += dollars;
      if (!mine.who.has(who)) mine.who.set(who, { id: who, name: nameOf(id), last: 0, now: 0 });
      mine.who.get(who)[y === before ? 'last' : 'now'] += dollars;
    }
    const all = [...rows.values()].map(r => ({ ...r, P: total(r.plan), L: total(r.last), S: total(r.sold), apart: isApart(own, before, r.cropId),
      who: [...r.who.values()].sort((a, b) => !a.name - !b.name || b.last - a.last || b.now - a.now) })).map(r => ({ ...r, more: r.P - r.L }));
    const on = all.filter(r => !r.apart), far = on.filter(r => Math.abs(r.more) > NEAR), by = f => (a, b) => f(b) - f(a) || a.name.localeCompare(b.name);
    return { year, before, any, now, rows: all, on,
      up: far.filter(r => r.L > 0 && r.more > 0).sort(by(r => r.more)), down: far.filter(r => r.more < 0).sort(by(r => -r.more)), fresh: far.filter(r => !r.L).sort(by(r => r.P)),
      same: on.filter(r => Math.abs(r.more) <= NEAR).sort(by(r => r.P + r.L)), out: all.filter(r => r.apart).sort(by(r => r.P + r.L)),
      sums: { last: total(on.map(r => r.L)), plan: total(on.map(r => r.P)), sold: total(on.map(r => r.S)) },
      other: { worth: other.worth, now: other.now, names: [...other.names].sort((a, b) => b[1] - a[1]).map(x => x[0]).filter(Boolean) } };
  }

  /** The months in which the difference is made, the largest first: [month, difference], by the sign of the whole. */
  const gaps = r => r.plan.map((v, m) => [m, v - r.last[m]]).sort((a, b) => (r.more < 0 ? a[1] - b[1] : b[1] - a[1]));

  const api = { NEAR, read, worth, gaps, isApart, setApart };
  if (node) module.exports = api;
  else root.LRFSoldLast = api;
})(typeof window === 'undefined' ? globalThis : window);
