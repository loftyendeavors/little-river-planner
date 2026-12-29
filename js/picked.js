/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What has been picked against what was forecast, a crop and a week at a time, and what to do about a crop that is off. The Forecast's Picked reads it.
 *
 * Picked is the marketable amount in the harvest records, of what is grown to sell. Forecast is what the plan says there is to pick for sale
 * that week (js/forecast.js, `picked`), on the day it is picked and not while it keeps. Both leave out a crop's personal use, as Orders and
 * the weekly demand read a record. Only weeks that are over and have a record of the crop are compared: a week with no record is one nobody
 * wrote down, not one with nothing picked. Nothing here changes a record, a yield or a planting.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const OFF = 0.15;    // from this share under or over, a crop is off its forecast
  const LEAST = 2;     // a week forecast to give less than this says nothing: half a pound either way is a quarter of it
  const STEADY = 3;    // so many weeks off to the same side, and it is the yield that is wrong; fewer may be one bad week

  const by = (total, forecast) => (forecast > 1e-9 ? total / forecast - 1 : null);
  const keyOf = x => x.cropId + '|' + x.unit + (x.thing ? '|' + x.thing : '');

  /**
   * The yield the compared weeks rest on, when it is one figure: { kind, id, env, value }, as App.setYield takes it. Every planting with a
   * record or a forecast in those weeks counts: a bed nobody recorded is as much a part of the forecast. Null where they rest on several,
   * on a yield typed for one planting, or on a product with a yield of its own.
   */
  function yieldUnder(eng, row, ids, weeks) {
    if (row.thing || row.group === 'micro') return null;
    let found = null;
    for (const x of row.plantings) {
      if (!ids.has(x.p.id) && !weeks.some(w => F.share(x, w.i0, w.i1, true) > 1e-9)) continue;
      const cell = cellOf(eng, x);
      if (!cell || (found && (found.kind !== cell.kind || found.id !== cell.id || found.env !== cell.env))) return null;
      found = cell;
    }
    return found;
  }
  function cellOf(eng, x) {
    const y = eng.yieldOf(x.p, x.r), env = eng.envOf(x.r.b);
    if (!y || y.by === 'own' || !env) return null;
    const kind = y.by === 'variety' ? 'varieties' : 'crops', id = kind === 'crops' ? x.p.cropId : x.p.varietyId;
    const { value } = eng.harvestFor(x.p.cropId, kind === 'varieties' ? id : undefined).cells[env];
    return value > 0 ? { kind, id, env, value } : null;
  }
  /** What is left to pick this year is worth from a day on, less `had`, already picked since: as it stands, and with one yield multiplied by `share`. */
  function restWorth(eng, row, cell, i0, end, share, had) {
    let now = -had, then = -had;
    for (const x of row.plantings) {
      const worth = F.share(x, i0, end, true) * (x.price || 0), own = cellOf(eng, x);
      now += worth;
      then += worth * (own && own.kind === cell.kind && own.id === cell.id && own.env === cell.env ? share : 1);
    }
    return { now: Math.max(0, now), then: Math.max(0, then) };
  }

  /** A part of the harvest is packed as something else. How much goes which way is settled at packing, so neither line alone says what the bed gave. */
  const packedTwoWays = (eng, x) => {
    const y = eng.yieldOf(x.p, x.r);
    return !!y && (eng.soldOf(x.p, x.r, y) || []).some(part => part.from === 'harvest');
  };

  /**
   * What to do about a crop that is off, or null. `off` in each is the share the weeks with a forecast are off by:
   *   lower  under in every compared week: { yield, to, rest } — the yield it rests on, what the records say it is, and what is left of the season before and after.
   *          `yield` is null where it rests on more than one figure: then the crop's own page is the place to look
   *   offer  over in every compared week: { more, worth, until } — how much more a week, what it brings, and the last day of this picking
   *   plan   under in the last week that is over, after weeks that were not: { missing } a week. A planting still to be picked is failing, and more has to be sown
   */
  function adviceFor(eng, row, x, i0, today, end) {
    if (row.plantings.some(p => packedTwoWays(eng, p))) return null;
    // a crop cleared in one cut is often cut over two weeks: the week a lot is ready is only half told until the next one is over
    const once = row.patterns.has('once'), overs = x.weeks.filter(w => w.over), latest = overs[overs.length - 1];
    const seen = x.weeks.filter(w => w.compared && !(once && w === latest && w.forecast > 1e-9)), told = seen.filter(w => w.forecast >= LEAST), last = told[told.length - 1];
    const offOf = list => by(list.reduce((n, w) => n + w.picked, 0), list.reduce((n, w) => n + w.forecast, 0));
    // What is picked before or after its forecast weeks came early or late: it makes up for weeks that are under, and is no surplus. So a crop
    // is off only if it is so both in the weeks with a forecast and over all that was picked, and by the smaller of the two.
    const steady = sign => (told.length >= STEADY && told.every(w => w.off * sign >= OFF / 2) ? sign * Math.min(offOf(told) * sign, offOf(seen) * sign) : 0);
    const under = steady(-1), over = steady(1);
    if (under <= -OFF) {
      const cell = yieldUnder(eng, row, x.plantings, told), share = 1 + under;
      return { what: 'lower', off: under, yield: cell, to: cell && Math.round(cell.value * share * 1000) / 1000, rest: cell && restWorth(eng, row, cell, i0, end, share, x.now * x.price) };
    }
    if (over >= OFF) {
      const ahead = [];
      for (const w of x.weeks.filter(w => !w.over)) {
        if (!(w.forecast > 1e-9)) break;
        ahead.push(w);
      }
      const more = ahead.length ? F.sendShown(ahead.reduce((n, w) => n + w.forecast, 0) / ahead.length * over, row.unit) : 0;
      if (!(more > 0)) return null;
      const until = ahead[ahead.length - 1], day = Math.min(until.i1, Math.max(...row.plantings.filter(p => F.share(p, until.i0, until.i1, true) > 1e-9).map(p => p.p1)));
      return { what: 'offer', off: over, more, worth: more * x.price, until: E.addDays(until.to, day - until.i1) };
    }
    // one light week of a crop cut once may be a late cut; a first light week may be a slow start
    if (once || !last || last !== latest || last.off > -OFF || !told.some(w => w.off > -OFF)) return null;
    // what a finished planting fell short of is past, and one in its first week may be a slow start: only what the others are short of has to be sown for
    let due = 0, got = last.picked;
    for (const p of row.plantings) {
      if (p.p0 < last.i0 && p.p1 >= today) due += F.share(p, last.i0, last.i1, true);
      else got -= last.of.get(p.p.id) || 0;
    }
    const missing = Math.min(due - got, last.forecast - last.picked);
    return missing >= OFF * due && due > 1e-9 ? { what: 'plan', off: last.off, missing } : null;
  }

  /**
   * model: the Forecast's commercial one. entries: the plan's harvest records. today: 'YYYY-MM-DD'.
   * Gives { rows, picked, forecast }: the last two in dollars, over the weeks compared. A row is { row, weeks, picked, forecast, off, now, left, price, advice }:
   * `off` a share of the forecast (−0.24 is 24% under) or null with nothing to compare, `now` what is picked so far this week, `left` what is still to come.
   */
  function read(model, eng, entries, today) {
    const periods = F.periods(model, 'week'), day = model.index(E.s2d(today)), i0 = Math.max(0, Math.min(model.days, model.index(F.monday(E.s2d(today))))), recorded = new Map();
    for (const x of entries || []) {
      if (!x || x.date > today || F.pickUse(eng, x) !== 'commercial') continue;
      const at = model.index(E.s2d(x.date));
      if (!(at >= 0 && at < model.days)) continue;   // the year's first and last weeks are cut to the year, in what was picked as in the forecast
      const key = keyOf(x), week = E.d2s(F.monday(E.s2d(x.date))), weeks = recorded.get(key) || recorded.set(key, new Map()).get(key), w = weeks.get(week) || { n: 0, of: new Map() };
      w.n += +x.marketable || 0;
      w.of.set(x.plantingId, (w.of.get(x.plantingId) || 0) + (+x.marketable || 0));
      weeks.set(week, w);
    }
    const rows = [];
    for (const row of model.rows) {
      const own = recorded.get(row.key) || new Map();
      if (!(row.pickedTotal > 1e-9) && !own.size) continue;
      const price = row.total > 1e-9 ? row.worth / row.total : 0, plantings = new Set();
      const weeks = periods.map(c => {
        const rec = own.get(c.key), forecast = F.sum(row.picked, c.i0, c.i1), over = E.d2s(c.end) < today, picked = rec ? rec.n : 0;
        if (rec && over) for (const id of rec.of.keys()) plantings.add(id);
        return { key: c.key, i0: c.i0, i1: c.i1, from: c.start, to: c.end, forecast, picked, of: rec ? rec.of : null, recorded: !!rec, over, compared: over && !!rec, off: rec && over ? by(picked, forecast) : null };
      });
      const told = weeks.filter(w => w.compared), picked = told.reduce((n, w) => n + w.picked, 0), forecast = told.reduce((n, w) => n + w.forecast, 0), now = (weeks.find(w => !w.over && w.recorded) || { picked: 0 }).picked;
      const x = { row, weeks, plantings, picked, forecast, price, off: by(picked, forecast), now, left: Math.max(0, F.sum(row.picked, i0, model.days - 1) - now) };
      x.advice = x.off == null ? null : adviceFor(eng, row, x, i0, day, model.days - 1);
      rows.push(x);
    }
    const sum = f => rows.reduce((n, x) => n + f(x) * x.price, 0);
    return { rows, picked: sum(x => x.picked), forecast: sum(x => x.forecast) };
  }
  const api = { read, cellOf, packedTwoWays, OFF, LEAST, STEADY };
  if (node) module.exports = api;
  else root.LRFPicked = api;
})(typeof window === 'undefined' ? globalThis : window);
