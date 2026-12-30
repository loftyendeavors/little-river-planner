/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What the Forecast said, a week at a time, so that a season's end can tell how good it was and how early (#1701). Rules only: it keeps and
 * reads; no screen.
 *
 * The Forecast is worked out from the plan as it stands, so each change to the plan changes what it says of every week. What it said before is
 * kept here once a week, from the plan as it stood before the week's first change, and never touched again.
 *
 * Kept in the water and feed book (plan.lrfNext.waterFeed.forecasts), which every version of the planner carries whole, so a page still on an
 * older version cannot drop it from a saved file.
 *   forecasts."<Monday>"   { at, day, rows }: when it was made, and the day that was on the farm. A week the planner was not opened in has none
 *     rows."<crop|unit|product>"   the key of a row of the commercial forecast: { "0": 12.5, "4": 25.2 }, what there is to pick in that week (0)
 *                          and in each of the seven after it. A week with nothing is left out, and so is a row with nothing in all eight
 * A record with no rows is one of a farm with nothing to pick, which is not the same as no record.
 *
 * The book holds another record the planner makes by itself, what kitchens asked for (js/asklog.js). `carry` and `without` are for both.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const Asks = node ? require('./asklog.js') : root.LRFAskLog;
  const WEEKS = 8;

  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const mapOf = x => (isObj(x) ? x : {});
  const weeksOf = book => mapOf(mapOf(book).forecasts);
  const mondayOf = date => E.d2s(F.monday(date));
  const isMonday = key => /^\d{4}-\d{2}-\d{2}$/.test(key) && E.validDate(E.s2d(key)) && mondayOf(E.s2d(key)) === key;
  const madeAt = rec => (isObj(rec) && typeof rec.at === 'string' ? Date.parse(rec.at) : NaN);

  /** What the plan of this engine says there is to pick, by row, in the week of a Monday and the seven after it. */
  function rowsFrom(eng, monday) {
    const start = E.s2d(monday), end = E.addDays(start, WEEKS * 7 - 1), rows = {};
    // the eight weeks may run into the next year, which has a forecast of its own; a week across New Year is the days of both
    for (let year = start.getFullYear(); year <= end.getFullYear(); year++) {
      const model = F.kept(eng, { year, use: 'commercial' });
      for (const row of model.rows) {
        for (let k = 0; k < WEEKS; k++) {
          const i0 = model.index(E.addDays(start, k * 7)), n = F.sum(row.picked, i0, i0 + 6);
          if (n > 0) (rows[row.key] = rows[row.key] || {})[k] = (rows[row.key][k] || 0) + n;
        }
      }
    }
    for (const [key, weeks] of Object.entries(rows)) {
      for (const k of Object.keys(weeks)) if (!(weeks[k] = Math.round(weeks[k] * 100) / 100)) delete weeks[k];
      if (!Object.keys(weeks).length) delete rows[key];
    }
    return rows;
  }
  /** Whether the week a moment falls in has no record yet. */
  const owed = (book, now) => !Object.prototype.hasOwnProperty.call(weeksOf(book), mondayOf(now));
  /** The book with the record of the week `now` falls in, made from the plan of this engine. A week that has one keeps it. */
  function keep(book, eng, now) {
    if (!owed(book, now)) return book;
    const week = mondayOf(now);
    return { ...mapOf(book), forecasts: { ...weeksOf(book), [week]: { at: now.toISOString(), day: E.d2s(now), rows: rowsFrom(eng, week) } } };
  }

  /** The one that stands of two records of a week: the earlier, whole. One whose time does not read gives way. */
  function earlier(a, b) {
    if (!isObj(a) || !isObj(b)) return isObj(a) ? a : b;
    return Number.isNaN(madeAt(b)) || madeAt(a) < madeAt(b) ? a : b;
  }
  /** Every week two maps of records hold between them, or undefined where neither holds one. `b` stands where the times cannot tell. */
  function join(a, b) {
    const out = { ...mapOf(b) };
    for (const [week, rec] of Object.entries(mapOf(a))) out[week] = earlier(rec, out[week]);
    return Object.keys(out).length ? out : undefined;
  }
  /**
   * A book that is to take the place of the one here (a step, an Undo, a whole plan of the same farm), with the records already here: they are
   * of weeks that have been, whatever is opened or taken back. The very same book where it holds them all.
   */
  function carry(here, coming) {
    const add = (book, part, both) => {
      const was = mapOf(mapOf(book)[part]), out = both(mapOf(mapOf(here)[part]), was);
      return !out || Object.keys(out).every(week => out[week] === was[week]) ? book : { ...mapOf(book), [part]: out };
    };
    return add(add(coming, 'forecasts', join), 'asks', Asks.join);
  }
  /** A book without its records, or null where it held nothing else. */
  function without(book) {
    if (!isObj(book) || !('forecasts' in book || 'asks' in book)) return book;
    const { forecasts, asks, ...rest } = book;
    return Object.keys(rest).length ? rest : null;
  }

  /** Every record that reads, the oldest first: { week, at, day, rows }. */
  function read(book) {
    return Object.entries(weeksOf(book)).filter(([week, rec]) => isMonday(week) && isObj(rec) && isObj(rec.rows) && !Number.isNaN(madeAt(rec)))
      .map(([week, rec]) => ({ week, at: rec.at, day: rec.day, rows: rec.rows })).sort((a, b) => (a.week < b.week ? -1 : 1));
  }
  /**
   * What was said of one row in one week, by each record that reached it, the earliest first: { week, ahead, amount }. `ahead` is how many weeks
   * before it the record was made, and an amount of 0 says that nothing was forecast. A week without a record is not in the list.
   */
  function said(book, key, week) {
    return read(book).map(rec => ({ week: rec.week, ahead: Math.round(E.dayDiff(E.s2d(week), E.s2d(rec.week)) / 7), rec })).filter(x => x.ahead >= 0 && x.ahead < WEEKS)
      .map(({ rec, ...x }) => ({ ...x, amount: Number(mapOf(rec.rows[key])[x.ahead]) || 0 }));
  }

  const api = { WEEKS, owed, keep, join, carry, without, read, said, isMonday };
  if (node) module.exports = api;
  else root.LRFForecastLog = api;
})(typeof window === 'undefined' ? globalThis : window);
