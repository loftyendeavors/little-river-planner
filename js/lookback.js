/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* How good the Forecast was, and how early (#1701): each week's harvest beside what was said of it one to seven weeks before (js/forecastlog.js),
 * and how far ahead a crop can be promised by that. Rules only: it changes nothing. js/lookbackpage.js draws it.
 *
 * A week counts when it is over and its harvest is known. A week nobody wrote down is not one with nothing picked (js/picked.js), so it stands
 * apart. But where the week's own record says there was nothing left to pick, nothing written down means nothing picked: a planting that failed
 * would otherwise drop out, and with it the very weeks a kitchen was let down.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const Log = node ? require('./forecastlog.js') : root.LRFForecastLog;
  const Picked = node ? require('./picked.js') : root.LRFPicked;
  const Features = node ? require('./features.js') : root.LRFFeatures;
  const { OFF, LEAST, STEADY } = Picked;
  const LEADS = Log.WEEKS - 1;   // a record holds its own week and those after it
  const GOOD = 1 - OFF;          // a week is good from this share of its forecast on
  const MOST = 0.8;              // a crop can be promised as far ahead as this share of its weeks was good
  const HEARD = 2 / 3;           // with a smaller share of its weeks written down, a crop is not judged (as js/ownyields.js)
  const EPS = 1e-9;

  const shift = (monday, weeks) => E.d2s(E.addDays(E.s2d(monday), 7 * weeks));
  const total = (list, of) => list.reduce((n, x) => n + of(x), 0);
  const against = (picked, said) => (said > EPS ? picked / said - 1 : null);
  const failed = p => !!(p.failed && p.failed.on) || !!(p.workflow && p.workflow.outcome === 'failed');

  /** Amounts by row and week: "<row key>" -> Map(Monday -> amount). */
  function byWeek(list, keyOf, amountOf) {
    const out = new Map();
    for (const x of list) {
      const key = keyOf(x), week = E.d2s(F.monday(E.s2d(x.date))), weeks = out.get(key) || out.set(key, new Map()).get(key);
      weeks.set(week, (weeks.get(week) || 0) + (+amountOf(x) || 0));
    }
    return out;
  }
  /** The rows to look back on: the Forecast's, and one of a crop whose plantings all failed, which the Forecast no longer has. */
  function rowsOf(model, eng, records) {
    const lost = new Set((eng.plan.plantings || []).filter(failed).map(p => p.cropId));
    const rows = model.rows.map(({ key, cropId, name, unit, group, color, plantings }) => ({ key, cropId, name, unit, group, color, split: plantings.some(x => Picked.packedTwoWays(eng, x)), lost: lost.has(cropId) }));
    const known = new Set(rows.map(r => r.key));
    for (const key of new Set(records.flatMap(rec => Object.keys(rec.rows)))) {
      const [cropId, unit, thing] = key.split('|'), crop = eng.crop(cropId);
      if (!known.has(key) && !thing && crop && lost.has(cropId)) rows.push({ key, cropId, name: crop.name, unit, group: F.groupOf(crop, unit, (eng.plan.lrfNext || {}).groups), color: eng.cropColor(crop), split: false, lost: true });
    }
    return rows;
  }

  // a week the Forecast said nothing of, and something was picked in, was not foreseen: that is no promise that could have been made
  const surprise = (w, k) => w.said[k] < LEAST && w.picked - w.said[k] >= LEAST;
  /** Was a week as good as forecast, from what was said k + 1 weeks before? */
  const cameIn = (w, k) => w.picked >= GOOD * w.said[k] - EPS && !surprise(w, k);

  /**
   * One crop's season, from what was said of it. weeks: [{ key, said: [one to seven weeks before; null where no record was made], picked, sold,
   * state }]. state: 'told' counts, 'unwritten' had something to pick and nobody wrote it down, 'none' says nothing either way.
   */
  function judge(row, weeks) {
    const told = weeks.filter(w => w.state === 'told'), missing = weeks.filter(w => w.state === 'unwritten').length;
    const at = Array.from({ length: LEADS }, (_, k) => told.filter(w => w.said[k] !== null)), n = at.map(l => l.length);
    const unseen = at.map((l, k) => l.filter(w => surprise(w, k)).length);
    const held = at.map((l, k) => l.filter(w => cameIn(w, k)).length);
    // a yield shows in what a bed gave: a week with nothing picked is one of beds that were gone
    const gave = at.map(l => l.filter(w => w.picked > 0));
    const off = gave.map((l, k) => against(total(l, w => w.picked), total(l, w => w.said[k])));
    let good = 0;
    while (good < LEADS && held[good] >= MOST * n[good] - EPS) good++;
    const enough = n.every(x => x >= STEADY) && told.length >= HEARD * (told.length + missing) - EPS;
    // off to the same side however early it is asked, in the season and in most of its weeks: nothing the season did, but the yield the plan is
    // made with. A few bad weeks after good ones are beds that gave out. Of a crop packed two ways neither line says what the bed gave
    const side = way => off.every((x, k) => x !== null && gave[k].length >= STEADY && way * x >= OFF - EPS && 2 * gave[k].filter(w => way * (w.picked - w.said[k]) >= OFF * w.said[k] - EPS).length > gave[k].length);
    const wrong = !row.split && !row.lost && (side(-1) || side(1));
    return { ...row, weeks, told: told.length, missing, n, held, unseen, off, good, kind: !enough ? 'few' : wrong ? 'yield' : good < LEADS ? 'later' : 'good' };
  }

  /**
   * The season read. model: the commercial forecast of the year. book: the water and feed book, which holds the records. entries: the harvest
   * records. sales: the sale records (js/sales.js), if there are any. today: 'YYYY-MM-DD'.
   * Gives { rows, few, sales, from }: `rows` the crops that can be judged, those to wait with first and those good at every distance last; `few`
   * the crops with too little to go by; `sales` whether any sale of the year is known; `from` the first day a crop could be judged (see `opens`).
   */
  function read(model, eng, book, { entries = [], sales = [], today }) {
    const records = Log.read(book), saidIn = new Map(records.map(rec => [rec.week, rec.rows]));
    const start = `${model.year}-01-01`, end = `${model.year}-12-31`, inYear = x => !!x && x.date >= start && x.date <= end;
    const picked = byWeek(entries.filter(x => inYear(x) && F.pickUse(eng, x) === 'commercial'), x => x.cropId + '|' + x.unit + (x.thing ? '|' + x.thing : ''), x => x.marketable);
    const sold = byWeek(sales.filter(x => inYear(x) && !x.gone && !x.held && x.product), x => x.product, x => x.amount);
    // the year's first and last weeks belong to two years, and a forecast's row to one
    const periods = F.periods(model, 'week'), mondays = periods.map(c => c.key).filter(key => key >= start && shift(key, 1) <= today && E.d2s(E.addDays(E.s2d(key), 6)) <= end);
    const amountIn = (rows, key, ahead) => (rows ? Number((rows[key] || {})[ahead]) || 0 : null), stands = (day, made, week) => !day || made > day || shift(week, 1) <= day;
    const said = (key, week, ahead, day) => (stands(day, shift(week, -ahead), week) ? amountIn(saidIn.get(shift(week, -ahead)), key, ahead) : null);
    // a part of the farm switched off was a choice: what was said before that day of the weeks after it is no forecast that failed
    const leftOn = cropId => (eng.plan.plantings || []).filter(p => p.cropId === cropId && p.bedId).map(p => Features.offFrom(eng.plan, Features.partOf(eng, eng.bedOf(p.bedId)))).filter(Boolean).sort()[0];
    // what the plan of today has to pick in a week. A record of nothing for a week that has something is of a part that was off and is on again:
    // with nothing written down it tells of no harvest that failed
    const dueIn = key => {
      const row = model.rows.find(r => r.key === key);
      return new Map(row ? periods.map(c => [c.key, F.sum(row.picked, c.i0, c.i1)]) : []);
    };
    const all = rowsOf(model, eng, records).map(row => {
      const got = picked.get(row.key) || new Map(), sales = sold.get(row.key) || new Map(), day = leftOn(row.cropId), due = dueIn(row.key);
      const weeks = mondays.map(key => {
        const ahead = Array.from({ length: LEADS }, (_, k) => said(row.key, key, k + 1, day)), own = said(row.key, key, 0, day), amount = got.get(key) || 0;
        const wasOff = !got.has(key) && own === 0 && (due.get(key) || 0) >= LEAST;
        const known = got.has(key) || own === 0, some = Math.max(amount, own || 0, ...ahead) >= LEAST, any = ahead.some(x => x !== null);
        return { key, said: ahead, picked: amount, sold: sales.get(key) || 0, state: !some || !any || wasOff ? 'none' : known ? 'told' : 'unwritten' };
      });
      const seen = weeks.map(w => w.state !== 'none');
      return judge(row, seen.includes(true) ? weeks.slice(seen.indexOf(true), seen.lastIndexOf(true) + 1) : []);
    }).filter(x => x.weeks.length);
    const order = { later: 0, yield: 1, good: 2 }, gap = x => Math.abs(x.off[LEADS - 1]);
    const rows = all.filter(x => x.kind !== 'few').sort((a, b) => order[a.kind] - order[b.kind] || (a.kind === 'later' ? a.good - b.good : a.kind === 'yield' ? gap(b) - gap(a) : 0) || a.name.localeCompare(b.name));
    return { rows, few: all.filter(x => x.kind === 'few'), sales: sold.size > 0, from: opens(model, records) };
  }
  /**
   * The first crop that can be looked back on, if every week is written down: { row, week, day }. `week` is the first of its STEADY weeks of
   * picking that a record reaches from every distance, `day` the Monday after the last of them. Null where the plan has no such crop.
   */
  function opens(model, records) {
    if (!records.length) return null;
    const first = shift(records[0].week, LEADS), end = `${model.year}-12-31`, weeks = F.periods(model, 'week').filter(c => c.key >= first && c.key >= `${model.year}-01-01` && E.d2s(E.addDays(c.start, 6)) <= end);
    let best = null;
    for (const row of model.rows) {
      const due = weeks.filter(c => F.sum(row.picked, c.i0, c.i1) >= LEAST).slice(0, STEADY);
      if (due.length < STEADY) continue;
      const day = shift(due[STEADY - 1].key, 1);
      if (!best || day < best.day) best = { row, week: due[0].key, day };
    }
    return best;
  }
  const api = { read, judge, cameIn, LEADS, GOOD, MOST, STEADY };
  if (node) module.exports = api;
  else root.LRFLookBack = api;
})(typeof window === 'undefined' ? globalThis : window);
