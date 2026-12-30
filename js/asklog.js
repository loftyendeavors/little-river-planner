/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What kitchens asked for, a week at a time, beside what the plan had to sell, so that a season's end can tell what ran out (#1761). Rules
 * only: it keeps and reads; no screen.
 *
 * A kitchen's new plan takes the place of its last one, and an answer keeps an amount only for a yes. So each time the kitchens' plans have been
 * read, this week and every coming week something is asked for are written as they stand. A week that is over is never written again.
 *
 * Kept in the water and feed book (plan.lrfNext.waterFeed.asks), which every version of the planner carries whole, so a page still on an older
 * version cannot drop it from a saved file.
 *   asks."<Monday>"      { at, day, rows, unread }: when the kitchens' plans were read, and the day that was on the farm
 *     rows."<key>"       { name, unit, asked, have, who }. The key is the forecast's own (crop|unit|product) where the crop has a row there
 *       asked            the amount asked for in all, each kitchen by the larger of its ask and its order; 0 where nobody gave one
 *       have             what the plan had to sell in the whole week, before anything is promised. Left out where it can't be told: a crop the
 *                        planner doesn't know, kept by the name the kitchen wrote, or one asked for by another unit than it is counted in
 *       who."<kitchen>"  { name, ask, order, more, list, past }: what it asked for, and what is saved for it under Buyer demand, each left out
 *                        where there is none. `more`: it wanted more than it gave a figure for. `list`: asked on a Season Planning list. `past`:
 *                        when it sent the plan that left this ask out, because its page had nothing of the crop to offer; the ask stands
 *     unread."<kitchen>" { since, list }: the service held back what it sent from its page at this reading (js/kitchenasks.js, `held`), so that
 *                        stands as it was read last, at `since`; '' where this device never read it. `list`: when it sent the Season Planning
 *                        list that is newer than that and was read all the same, which goes before the plan for the crops it names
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
  const alike = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const sorted = map => Object.fromEntries([...map].sort(([a], [b]) => (a < b ? -1 : 1)));

  const cropOf = key => key.split('|')[0], thingOf = key => key.split('|')[2] || '';
  const asks = part => isObj(part) && part.ask != null;
  const partsOf = rec => Object.entries(mapOf(mapOf(rec).rows)).flatMap(([key, row]) => Object.entries(mapOf(mapOf(row).who)).map(([id, part]) => ({ key, row, id, part })));
  /** When a record's asks of a kitchen's page were read, and when the kitchen sent the list that was read since. */
  const readAt = (rec, id) => (mapOf(rec.unread)[id] ? String(mapOf(rec.unread)[id].since || '') : rec.at);
  const listAt = (rec, id) => String(mapOf(mapOf(rec.unread)[id]).list || '');
  const heldBack = (since, list) => ({ since, ...(list > since ? { list } : {}) });

  /**
   * The forecast's own key for a line of a kitchen's page (js/cheflinks.js: the crop, `crop_thing`, or `crop__unit` where the crop is sold in
   * two units), so that an ask keeps its row when the crop leaves the forecast.
   */
  function keyOf(line, unit, crops) {
    const id = crops.map(c => c.id).filter(c => line === c || line.startsWith(c + '_')).sort((a, b) => b.length - a.length)[0] || line, rest = line.slice(id.length + 1);
    return `${id}|${unit}${rest && !rest.startsWith('_') ? '|' + rest : ''}`;
  }
  /** Whether a kitchen's page (`sheet`) can name what a row is of in a week. A crop now sold by another unit is offered by that one, and what a kitchen writes itself it can always write. */
  function offers(sheet, key, monday, crops) {
    if (key.startsWith('word/')) return true;
    const i = sheet.mondays.indexOf(monday), lines = [...sheet.crops, ...(sheet.trays?.mixes || [])].map(x => [keyOf(x.id, x.unit || 'tray', crops), x.weekly[i] > 0]);
    const own = lines.filter(([k]) => k === key);
    return (own.length ? own : lines.filter(([k]) => cropOf(k) === cropOf(key) && thingOf(k) === thingOf(key))).some(([, some]) => some);
  }

  /**
   * One kitchen's part of a row, set in rows that are being made. What it asked for on its page puts aside what its list says of the crop; so
   * does its list the other way round where it is the newer of the two.
   */
  function setAsk(rows, { key, row, id, part }, newer = !part.list) {
    if (newer) for (const other of Object.keys(rows)) if (cropOf(other) === cropOf(key) && asks(rows[other].who[id]) && !rows[other].who[id].list !== !part.list) dropAsk(rows, other, id);
    if (!rows[key]) rows[key] = { ...row, who: {} };
    const { order, ...ask } = part, now = rows[key].who[id];
    rows[key].who[id] = { ...ask, ...(now?.order == null ? {} : { order: now.order }) };
  }
  function dropAsk(rows, key, id) {
    const { name, order } = rows[key].who[id];
    rows[key].who[id] = { name, order };
  }
  /** Rows as they are kept: in one order, without what nobody asked for or ordered, each kitchen counted by the larger of its ask and its order. */
  function settled(rows, haveOf) {
    return sorted(Object.entries(rows).flatMap(([key, { name, unit, have, who }]) => {
      const parts = Object.entries(who).filter(([, x]) => isObj(x) && (x.ask != null || x.order != null));
      if (!parts.length) return [];
      const some = haveOf ? haveOf(key, unit) : have, asked = round(parts.reduce((n, [, x]) => n + Math.max(x.ask || 0, x.order || 0), 0));
      return [[key, { name, unit, asked, ...(some == null ? {} : { have: some }), who: sorted(parts.map(([id, x]) => [id, { name: x.name, ...(x.ask == null ? {} : { ask: round(x.ask) }),
        ...(x.order == null ? {} : { order: round(x.order) }), ...(x.more ? { more: true } : {}), ...(x.list ? { list: true } : {}), ...(x.past == null ? {} : { past: x.past }) }])) }]];
    }));
  }

  /**
   * What is asked for from the week of `now` on, by Monday ({ rows, unread }), or null where a kitchen's plan could not be read. kitchens: every
   * kitchen with its asks (js/kitchenasks.js, read). model: the commercial forecast. book: the one with the records so far.
   *
   * Beyond that of js/kitchenasks.js a kitchen may have `offers(key, monday)`: whether its page offers a row in a week. A plan it sends can only
   * take back what the page offers, so an ask it leaves out for want of the crop stands.
   *
   * An ask and the order made from it are kept side by side, because it is not asked for twice. An ask that names no week stands for whichever
   * week it is, so it is kept in this one.
   */
  function rowsOf(kitchens, { plan, eng, model, now, book }) {
    if (kitchens.some(k => k.stale)) return null;
    const week = mondayOf(now), had = weeksOf(book), crops = eng.crops(), weeks = {};
    for (const monday of Object.keys(had)) if (monday >= week && isMonday(monday)) weeks[monday] = {};
    if (kitchens.some(k => k.held)) weeks[week] = {};   // its record says whose asks could not be read, also where there are none
    const put = (monday, key, row, id, name, change) => {
      if (monday < week || !isMonday(monday)) return;
      const rows = weeks[monday] = weeks[monday] || {}, { who } = rows[key] = rows[key] || { ...row, who: {} };
      who[id] = change(who[id] || { name });
    };
    // While the service holds back what a kitchen sent from its page, a list it sent before that was read last says nothing new: of both, what
    // the last reading kept stands. A list it sent since is its latest word, in the weeks it names.
    const season = Object.entries(had).filter(([monday]) => +monday.slice(0, 4) === model.year).map(([, rec]) => rec), held = {};
    for (const k of kitchens.filter(x => x.held)) {
      const last = at => season.map(rec => at(rec, k.id)).sort().pop() || '', since = last(readAt), heard = last(listAt), fresh = k.held === 'page' && (!since || k.listed > since);
      held[k.id] = { since, fresh, list: fresh ? k.listed : heard > since ? heard : '' };
    }
    const asked = (rec, id, crop, list) => partsOf(rec).some(x => x.id === id && asks(x.part) && !x.part.list === !list && x.part.past == null && cropOf(x.key) === crop);
    /** Whether a line of a list that says nothing new was counted when the page was read last. A reading before the season's first week has no record of its own: there the crops of the plan tell. */
    const counted = (id, crop) => {
      const { since } = held[id], monday = since && mondayOf(new Date(since)), rec = +monday.slice(0, 4) === model.year && had[monday];
      return rec ? asked(rec, id, crop, true) : !season.some(x => asked(x, id, crop, false));
    };
    /** The row a line of a list had while the crop was in the forecast: a flower's by "each", or that of the one thing the crop is sold as. */
    const rowOf = (id, crop, unit) => season.flatMap(partsOf).find(x => x.id === id && asks(x.part) && x.part.list && cropOf(x.key) === crop && (x.row.unit === unit || (x.row.unit === 'each' && unit === 'stem')));
    for (const k of kitchens) {
      const lines = k.asks.map(a => {
        const was = !a.row && !a.amounts && !a.id.startsWith('word/') && rowOf(k.id, cropOf(a.id), a.unit), unit = a.row && !a.apart ? a.row.unit : was ? was.row.unit : a.unit;
        return { a, unit, list: !a.amounts, dated: a.amounts ? Object.keys(a.amounts).length > 0 : a.months.length > 0,
          key: a.row ? (a.apart ? `${a.row.cropId}|${unit}` : a.row.key) : a.id.startsWith('word/') ? a.id + (unit ? `|${unit}` : '') : was ? was.key : keyOf(cropOf(a.id), a.id.split('|')[1], crops) };
      });
      // A crop on both its plan and its list is asked for as the plan has it (js/kitchenasks.js), also where the crop has left the forecast
      const sent = new Set(lines.filter(x => !x.list && !x.key.startsWith('word/')).map(x => cropOf(x.key)));
      for (const { a, unit, list, dated, key } of lines) {
        if (list && sent.has(cropOf(key))) continue;
        if (list && k.held && !held[k.id].fresh && !counted(k.id, cropOf(key))) continue;
        const add = (monday, amount, more) => put(monday, key, { name: a.row ? a.row.name : a.name, unit }, k.id, k.name, x => ({ ...x, ask: (x.ask || 0) + amount, more: x.more || more, list: list && (x.ask == null || x.list) }));
        if (!dated) add(week, a.each || 0, false);
        else for (const w of a.weeks) add(w.key, w.asked, !!a.parts && [...(a.parts.get(w.key) || new Map()).values()].some(p => p.asked && !p.more));
      }
    }
    for (const x of mapOf(plan.lrfNext).buyerDemand || []) {
      if (!(+x.amount > 0)) continue;
      const k = kitchens.find(y => y.id === x.buyerId) || ((!x.buyerId || x.buyerId.startsWith('name/')) && kitchens.find(y => norm(y.name) === norm(x.buyer)));
      const row = model.rows.find(r => r.key === x.product);
      put(x.week, x.product, { name: row ? row.name : x.name, unit: x.unit }, k ? k.id : x.buyerId || 'name/' + norm(x.buyer), k ? k.name : x.buyer, y => ({ ...y, order: (y.order || 0) + +x.amount }));
    }
    for (const [monday, rows] of Object.entries(weeks)) {
      const now = Object.fromEntries(kitchens.map(k => [k.id, partsOf({ rows }).filter(x => x.id === k.id && asks(x.part))]));
      for (const x of partsOf(had[monday])) {
        const k = kitchens.find(y => y.id === x.id);
        if (!k || !asks(x.part) || (x.part.list && (!k.held || held[k.id].fresh))) continue;
        if (k.held) {
          if (!held[k.id].fresh || !now[k.id].some(y => cropOf(y.key) === cropOf(x.key))) setAsk(rows, x);
        } else if (k.open && !now[k.id].some(y => y.key === x.key && !y.part.list) && (x.part.past === k.sent || !k.offers(x.key, monday))) setAsk(rows, { ...x, part: { ...x.part, past: k.sent } });
      }
    }
    /** What there is to sell of a row in a week, or undefined where that can't be told: a crop nobody knows, or one counted in another unit. */
    const haveOf = monday => (key, unit) => {
      const row = model.rows.some(r => r.key === key), other = model.rows.some(r => cropOf(r.key) === cropOf(key) && thingOf(r.key) === thingOf(key));
      if (!row && (other || !crops.some(c => c.id === cropOf(key)))) return undefined;
      return F.sendShown(F.weekSupply(model, eng, key, monday, { use: 'commercial' }).available, unit);
    };
    return sorted(Object.entries(weeks).map(([monday, rows]) => {
      const unread = sorted(kitchens.filter(k => k.held).map(k => [k.id, heldBack(had[monday] ? readAt(had[monday], k.id) : '', held[k.id].list)]));
      return [monday, { rows: settled(rows, haveOf(monday)), ...(Object.keys(unread).length ? { unread } : {}) }];
    }));
  }
  /**
   * The book with this week and the coming ones as `weeks` (rowsOf) has them; the very same book where nothing moved. year: the season the asks
   * are of. A week of another season is left as it is: nothing was read about it. This week is written once a day even when nothing moved, so
   * that its record tells until when it was followed.
   */
  function keep(book, weeks, { now, year }) {
    const had = weeksOf(book), week = mondayOf(now), day = E.d2s(now), out = { ...had };
    let moved = false;
    for (const key of new Set([week, ...Object.keys(weeks)])) {
      if (+key.slice(0, 4) !== year) continue;
      const seen = weeks[key] || { rows: {} }, was = had[key];
      if (key !== week && !was && !Object.keys(seen.rows).length) continue;
      if (isObj(was) && alike([was.rows, was.unread], [seen.rows, seen.unread]) && (key !== week || was.day === day)) continue;
      out[key] = { at: now.toISOString(), day, ...seen };
      moved = true;
    }
    return moved ? { ...mapOf(book), asks: out } : book;
  }

  /**
   * The one that stands of two records of a week: the later, whole. Only of a kitchen whose page it could not read, what that asked for there and
   * on its list come from whichever record has the later word of each, and of both the later goes first. One whose time does not read gives way.
   */
  function later(a, b) {
    if (!isObj(a) || !isObj(b)) return isObj(a) ? a : b;
    const [rec, was] = Number.isNaN(madeAt(b)) || madeAt(a) > madeAt(b) ? [a, b] : [b, a], word = (x, id) => [readAt(x, id), listAt(x, id)].sort()[1];
    const from = Object.keys(mapOf(rec.unread)).map(id => ({ id, page: readAt(was, id) > readAt(rec, id) ? was : rec, list: word(was, id) > word(rec, id) ? was : rec })).filter(x => x.page === was || x.list === was);
    if (!from.length || Number.isNaN(madeAt(was))) return rec;
    const rows = Object.fromEntries(Object.entries(mapOf(rec.rows)).map(([key, row]) => [key, { ...row, who: { ...row.who } }])), unread = { ...rec.unread };
    for (const { id, page, list } of from) {
      const asksOf = (x, some) => partsOf(x).filter(y => y.id === id && asks(y.part) && some(y.part));
      for (const x of asksOf(rec, () => true)) dropAsk(rows, x.key, id);
      for (const x of asksOf(page, part => page === list || !part.list)) setAsk(rows, x);
      if (page !== list) for (const x of asksOf(list, part => part.list)) setAsk(rows, x, true);
      unread[id] = heldBack(readAt(page, id), listAt(list, id));
    }
    return { ...rec, rows: settled(rows), unread };
  }
  /** Every week two maps of records hold between them, or undefined where neither holds one. `b` stands where the times cannot tell. */
  function join(a, b) {
    const out = { ...mapOf(b) };
    for (const [week, rec] of Object.entries(mapOf(a))) out[week] = later(rec, out[week]);
    return Object.keys(out).length ? out : undefined;
  }

  /** Every record that reads, the oldest first: { week, at, day, rows, unread }. An empty one made before its week began is of an ask withdrawn, and tells nothing of the week. */
  function read(book) {
    return Object.entries(weeksOf(book)).filter(([week, rec]) => isMonday(week) && isObj(rec) && isObj(rec.rows) && !Number.isNaN(madeAt(rec)) && (Object.keys(rec.rows).length > 0 || rec.day >= week))
      .map(([week, rec]) => ({ week, at: rec.at, day: rec.day, rows: rec.rows, unread: mapOf(rec.unread) })).sort((a, b) => (a.week < b.week ? -1 : 1));
  }

  const api = { offers, rowsOf, keep, join, read };
  if (node) module.exports = api;
  else root.LRFAskLog = api;
})(typeof window === 'undefined' ? globalThis : window);
