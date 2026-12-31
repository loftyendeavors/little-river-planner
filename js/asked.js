/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What restaurants have asked for, against what the plan has to sell: a crop and a week at a time. The Forecast's Asked reads it.
 *
 * An amount asked is the kitchens' own total (js/chefinbox.js, compare): a kitchen's latest plan in place of its last, with the
 * orders saved under Buyer demand counted once. Weeks no kitchen's plan speaks of count the saved orders alone. Nothing here changes
 * an order, a request or a planting.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const Promised = node ? require('./promise.js') : root.LRFPromise;
  const Inbox = node ? require('./chefinbox.js') : root.LRFChefInbox;
  const SHORT = 0.8;   // a week with less than this share of what is asked is short; nearer than that is within what a forecast can tell

  /** A crop that was asked for and is nowhere in the forecast: a row with nothing to sell. */
  function bare(model, eng, order) {
    const crop = eng.crop(order.cropId), none = new Float64Array(model.days);
    return { key: order.product, name: order.name, cropId: order.cropId, thing: order.thing || '', unit: order.unit, group: F.groupOf(crop, order.unit, (eng.plan.lrfNext || {}).groups),
      color: crop ? eng.cropColor(crop) : undefined, days: none, value: none, total: 0, worth: 0, varieties: [], plantings: [] };
  }
  /**
   * batches: the kitchens' plans as the chef links hold them, or none. today: 'YYYY-MM-DD'; a week that is over is never
   * short, nor is one that is only likely to the kitchens.
   * Gives { rows, unread }: `unread`, the names of kitchens whose plan is not yet all in the saved orders, and in `rows`, by the
   * Forecast's own row key, { row, weeks, varieties, who, week }. `weeks` is by Monday: { from, to, asked, have, missing }, where
   * `missing` is 0 unless the week is short; `week` is the middle one of the amounts asked; `varieties` are the ids asked for by name.
   */
  function read(model, eng, { batches = [], today = '' } = {}) {
    const plan = eng.plan, rows = new Map(), unread = new Set(), told = new Set();
    const supply = (m, row, week) => ({ available: F.sendShown(F.spanSupply(m, eng, row.key, week.start, week.end, { use: 'commercial' }).available, row.unit) });
    const put = (row, monday, amount, who, varieties) => {
      const from = E.s2d(monday);
      if (!(amount > 0) || !E.validDate(from)) return;
      let r = rows.get(row.key);
      if (!r) rows.set(row.key, r = { row, weeks: new Map(), varieties: new Set(), who: new Set() });
      const w = r.weeks.get(monday) || { from, to: E.addDays(from, 6), asked: 0 };
      w.asked += amount;
      r.weeks.set(monday, w);
      for (const name of who) r.who.add(name);
      for (const id of varieties) r.varieties.add(id);
    };
    for (const line of Inbox.compare(batches, plan, model, supply).lines) {
      told.add(JSON.stringify([line.row.key, line.week.key]));
      for (const x of line.requests) if (x.total !== x.saved) unread.add(x.buyer.name);
      put(line.row, line.week.key, line.target, line.requests.map(x => x.buyer.name), line.requests.flatMap(x => x.parts.filter(p => p.id && p.id !== '@mix' && p.amount + (p.more || 0) > 0).map(p => p.id)));
    }
    for (const x of (plan.lrfNext || {}).buyerDemand || []) {
      if (told.has(JSON.stringify([x.product, x.week]))) continue;
      put(model.rows.find(r => r.key === x.product) || (rows.get(x.product) || {}).row || bare(model, eng, x), x.week, +x.amount || 0, [F.accountOf(plan.customers, x.buyerId, x.buyer)?.name || x.buyer], []);
    }
    for (const r of rows.values()) {
      const ahead = Promised.ahead(plan, eng, r.row);
      for (const w of r.weeks.values()) {
        w.have = F.spanSupply(model, eng, r.row.key, w.from, w.to, { use: 'commercial' }).available;
        w.missing = E.d2s(w.to) >= today && !(w.have > 0 && Promised.likely(ahead, E.d2s(w.from), today)) && w.have < w.asked * SHORT ? w.asked - w.have : 0;
      }
      const amounts = [...r.weeks.values()].map(w => w.asked).sort((a, b) => a - b);
      r.week = amounts[Math.floor(amounts.length / 2)];
    }
    return { rows, unread: [...unread] };
  }
  /** The weeks of a crop that are short, those that follow each other as one: [{ from, to, most }], `most` the largest amount missing in a week. */
  function shorts(asked) {
    const out = [];
    for (const w of [...asked.weeks.values()].filter(w => w.missing > 0).sort((a, b) => a.from - b.from)) {
      const last = out[out.length - 1];
      if (last && E.dayDiff(w.from, last.to) === 1) Object.assign(last, { to: w.to, most: Math.max(last.most, w.missing) });
      else out.push({ from: w.from, to: w.to, most: w.missing });
    }
    return out;
  }
  const api = { read, shorts, SHORT };
  if (node) module.exports = api;
  else root.LRFAsked = api;
})(typeof window === 'undefined' ? globalThis : window);
