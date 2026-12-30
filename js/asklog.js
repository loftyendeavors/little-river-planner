/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What kitchens asked for, a week at a time, beside what the plan had to sell, so that a season's end can tell what ran out (#1761). Rules
 * only: it keeps and reads; no screen.
 *
 * A kitchen's new plan takes the place of its last one, and an answer keeps an amount only for a yes. So each time the kitchens' plans have been
 * read, this week and every coming week something is asked for are written as they stand. A week that is over is never written again.
 *
 * Kept in the water and feed book (plan.lrfNext.waterFeed.asks), which every version of the planner carries whole, so a page still on an older
 * version cannot drop it from a saved file.
 *   asks."<Monday>"      { at, day, rows }: when the kitchens' plans were read, and the day that was on the farm
 *     rows."<key>"       { name, unit, asked, have, who }. The key is the forecast's own (crop|unit|product) where the crop has a row there
 *       asked            the amount asked for in all; 0 where nobody gave one
 *       have             what the plan had to sell in the whole week, before anything is promised. Left out where it can't be told: a crop the
 *                        planner doesn't know, kept by the name the kitchen wrote, or one asked for by another unit than it is counted in
 *       who."<kitchen>"  { name, asked, more }: its own amount, so that an order it placed on its page can be held against its ask. `more`: it
 *                        wanted more than it gave a figure for
 * A record with no rows, made in its own week, says that nothing was asked for. Made before that week it says only that an ask was withdrawn.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const F = node ? require('./forecast.js') : root.LRFForecast;

  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const mapOf = x => (isObj(x) ? x : {});
  const weeksOf = book => mapOf(mapOf(book).asks);
  const mondayOf = date => E.d2s(F.monday(date));
  const isMonday = key => /^\d{4}-\d{2}-\d{2}$/.test(key) && E.validDate(E.s2d(key)) && mondayOf(E.s2d(key)) === key;
  const madeAt = rec => (isObj(rec) && typeof rec.at === 'string' ? Date.parse(rec.at) : NaN);
  const norm = s => String(s || '').trim().toLowerCase();
  const round = n => Math.round(n * 1000) / 1000;
  const sorted = map => Object.fromEntries([...map].sort(([a], [b]) => (a < b ? -1 : 1)));

  /**
   * What is asked for from the week of `now` on, by Monday and row, or null where a kitchen's plan could not be read. kitchens: every kitchen
   * with its asks (js/kitchenasks.js, read). model: the commercial forecast.
   *
   * An amount is the larger of what a kitchen asked for and what is saved for it under Buyer demand, because an order made from an ask is not
   * asked for twice. An ask that names no week stands for whichever week it is, so it is kept in this one.
   */
  function rowsOf(kitchens, { plan, eng, model, now }) {
    if (kitchens.some(k => k.stale)) return null;
    const week = mondayOf(now), weeks = new Map();
    const put = (monday, key, row, who, kitchen, part, amount, more) => {
      if (monday < week || !isMonday(monday)) return;
      if (!weeks.has(monday)) weeks.set(monday, new Map());
      const rows = weeks.get(monday);
      if (!rows.has(key)) rows.set(key, { ...row, who: new Map() });
      const all = rows.get(key).who, x = all.get(who) || { name: kitchen, ask: 0, order: 0 };
      x[part] += amount;
      if (more) x.more = true;
      all.set(who, x);
    };
    for (const k of kitchens) {
      for (const a of k.asks) {
        const unit = a.row && !a.apart ? a.row.unit : a.unit, known = a.row ? !a.apart : !!a.crop || !a.id.startsWith('word/');
        const key = a.row ? (a.apart ? `${a.row.cropId}|${unit}` : a.row.key) : a.id + (known || !unit ? '' : `|${unit}`);
        const row = { name: a.row ? a.row.name : a.name, unit, known };
        const dated = a.amounts ? Object.keys(a.amounts).length > 0 : a.months.length > 0;
        if (!dated) put(week, key, row, k.id, k.name, 'ask', a.each || 0);
        for (const w of dated ? a.weeks : []) put(w.key, key, row, k.id, k.name, 'ask', w.asked, a.parts && [...(a.parts.get(w.key) || new Map()).values()].some(p => p.asked && !p.more));
      }
    }
    for (const x of mapOf(plan.lrfNext).buyerDemand || []) {
      if (!(+x.amount > 0)) continue;
      const k = kitchens.find(y => y.id === x.buyerId) || ((!x.buyerId || x.buyerId.startsWith('name/')) && kitchens.find(y => norm(y.name) === norm(x.buyer)));
      const row = model.rows.find(r => r.key === x.product);
      put(x.week, x.product, { name: row ? row.name : x.name, unit: x.unit, known: true }, k ? k.id : x.buyerId || 'name/' + norm(x.buyer), k ? k.name : x.buyer, 'order', +x.amount);
    }
    return sorted([...weeks].map(([monday, rows]) => [monday, sorted([...rows].map(([key, { name, unit, known, who }]) => {
      const each = [...who].map(([id, x]) => [id, { name: x.name, asked: round(Math.max(x.ask, x.order)), ...(x.more ? { more: true } : {}) }]);
      const have = known ? { have: F.sendShown(F.weekSupply(model, eng, key, monday, { use: 'commercial' }).available, unit) } : {};
      return [key, { name, unit, asked: round(each.reduce((n, [, x]) => n + x.asked, 0)), ...have, who: sorted(each) }];
    }))]));
  }
  /**
   * The book with this week and the coming ones as `weeks` (rowsOf) has them; the very same book where nothing moved. year: the season the asks
   * are of. A week of another season is left as it is: nothing was read about it. This week is written once a day even when nothing moved, so
   * that its record tells until when it was followed.
   */
  function keep(book, weeks, { now, year }) {
    const had = weeksOf(book), week = mondayOf(now), day = E.d2s(now), asks = { ...had };
    let moved = false;
    for (const key of new Set([week, ...Object.keys(weeks), ...Object.keys(had)])) {
      if (key < week || !isMonday(key) || +key.slice(0, 4) !== year) continue;
      const rows = weeks[key] || {}, was = had[key];
      if (key !== week && !was && !Object.keys(rows).length) continue;
      if (isObj(was) && JSON.stringify(was.rows) === JSON.stringify(rows) && (key !== week || was.day === day)) continue;
      asks[key] = { at: now.toISOString(), day, rows };
      moved = true;
    }
    return moved ? { ...mapOf(book), asks } : book;
  }

  /** The one that stands of two records of a week: the later, whole. One whose time does not read gives way. */
  function later(a, b) {
    if (!isObj(a) || !isObj(b)) return isObj(a) ? a : b;
    return Number.isNaN(madeAt(b)) || madeAt(a) > madeAt(b) ? a : b;
  }
  /** Every week two maps of records hold between them, or undefined where neither holds one. `b` stands where the times cannot tell. */
  function join(a, b) {
    const out = { ...mapOf(b) };
    for (const [week, rec] of Object.entries(mapOf(a))) out[week] = later(rec, out[week]);
    return Object.keys(out).length ? out : undefined;
  }

  /** Every record that reads, the oldest first: { week, at, day, rows }. An empty one made before its week began is of an ask withdrawn, and tells nothing of the week. */
  function read(book) {
    return Object.entries(weeksOf(book)).filter(([week, rec]) => isMonday(week) && isObj(rec) && isObj(rec.rows) && !Number.isNaN(madeAt(rec)) && (Object.keys(rec.rows).length > 0 || rec.day >= week))
      .map(([week, rec]) => ({ week, at: rec.at, day: rec.day, rows: rec.rows })).sort((a, b) => (a.week < b.week ? -1 : 1));
  }

  const api = { rowsOf, keep, join, read };
  if (node) module.exports = api;
  else root.LRFAskLog = api;
})(typeof window === 'undefined' ? globalThis : window);
