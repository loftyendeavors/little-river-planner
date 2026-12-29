/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What a season's harvest records say of the yields the plan is made with, asked once at the season's end (#1605), and the turn to the next year
 * that puts the ones agreed to in use. js/yieldask.js draws the question.
 *
 * A yield is one figure of the list: a crop's or a variety's, in one kind of place. It is held against the records of the plantings that use
 * it, by the limits Picked goes by (js/picked.js): only weeks that are over and have a record, because a week nobody wrote down is not one
 * with nothing picked. A crop cut once is held planting by planting, because a cut a week from its day is no other yield.
 *
 * One list of yields serves whichever year the plan is turned to. The answer therefore waits in settings.ownYields, { year, set: [{ kind, id,
 * env, was, to }] }, until the plan is turned past that year: the season it was made for keeps the figures its forecast was made with.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const Picked = node ? require('./picked.js') : root.LRFPicked;
  const { OFF, LEAST, STEADY } = Picked;
  const HEARD = 2 / 3;    // with a smaller share of its weeks written down, a yield is shown and left switched off
  const KINDS = ['crops', 'varieties'], whole = (n, by) => Math.round(n * by) / by;
  const rounded = n => whole(n, n < 0.2 ? 1000 : 100);   // as finely as a season's records can tell
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x), size = x => typeof x === 'number' && Number.isFinite(x) && x >= 0;

  /** The answer kept in a plan, or null where there is none that can be read. */
  function answerOf(plan) {
    const said = isObj(plan) && isObj(plan.settings) ? plan.settings.ownYields : null;
    return isObj(said) && Number.isInteger(said.year) && Array.isArray(said.set) && said.set.every(x => isObj(x) && KINDS.includes(x.kind) && typeof x.id === 'string' && typeof x.env === 'string' && (x.was === null || size(x.was)) && size(x.to)) ? said : null;
  }
  /** Whether the season is over and not answered for: from December 1 of the plan's year, until the plan is turned or a year has gone by. */
  const due = (plan, year, today) => today >= `${year}-12-01` && today < `${year + 1}-12-01` && (answerOf(plan) || {}).year !== year;

  /** The yield itself as the list holds it, or null where the crop's own record is used. */
  function listed(plan, x) {
    const n = plan.assumptions?.[x.kind]?.[x.id]?.[x.env]?.yield;
    return n != null && n !== '' && size(+n) ? +n : null;
  }
  /**
   * What an answer puts on the list when the plan is turned from one year to another: [{ kind, id, env, value }], `value` null for a figure
   * to take away. Forward past the year it was given for, each figure still as it was becomes the grower's own; back again, each still the
   * grower's own is as it was. One changed by hand in between stands.
   */
  function turn(plan, from, to) {
    const said = answerOf(plan);
    if (!said || (from <= said.year) === (to <= said.year)) return [];
    const on = to > said.year;
    return said.set.filter(x => listed(plan, x) === (on ? x.was : x.to)).map(x => ({ kind: x.kind, id: x.id, env: x.env, value: on ? x.to : x.was }));
  }

  /** Write such figures into a list of the grower's own, in place. A figure put where none stood, or taken away, says no rows and no spacing. */
  function put(list, figures) {
    for (const { kind, id, env, value } of figures) {
      const of = list[kind] = { ...list[kind] }, places = { ...of[id] }, { yield: had, rows, inRow, ...rest } = places[env] || {};
      if (value != null) places[env] = had != null ? { ...places[env], yield: value } : { ...rest, yield: value };
      else if (Object.keys(rest).length) places[env] = rest;
      else delete places[env];
      if (Object.keys(places).length) of[id] = places;
      else delete of[id];
    }
    return list;
  }
  /**
   * Two devices' plans joined (js/merge.js): the figures follow the answer and the year that stand. One device may have said yes while the
   * other turned the plan, or both answered differently and one had its own in use. A side that has turned the plan past its answer has the
   * answer's figures on its list.
   */
  function settle(mine, theirs, plan) {
    const yearOf = p => +(p.settings || {}).year || 0, inUse = p => (answerOf(p) && yearOf(p) > answerOf(p).year ? answerOf(p) : null);
    const now = answerOf(plan), stands = inUse(plan), alike = (a, b) => JSON.stringify(a) === JSON.stringify(b), sides = [mine, theirs].map(inUse).filter(Boolean);
    let out = plan;
    const write = figures => {
      if (!figures.length) return;
      out = { ...out, assumptions: put({ v: 1, crops: {}, varieties: {}, ...out.assumptions }, figures) };
    };
    // a figure both answers name goes to the one that stands, not back to the old figure: its device may have it in use already, and then it is not written again below
    const said = x => (stands ? stands.set.find(y => y.kind === x.kind && y.id === x.id && y.env === x.env) : null);
    // an earlier season's answer stays in use when the next season's is given
    for (const a of sides) if (!alike(a, stands) && ((now && now.year === a.year) || yearOf(plan) <= a.year)) write(a.set.filter(x => listed(out, x) === x.to).map(x => ({ ...x, value: (said(x) || { to: x.was }).to })));
    if (stands && !sides.some(a => alike(a, stands))) write(stands.set.filter(x => listed(out, x) === x.was).map(x => ({ ...x, value: x.to })));
    return out;
  }

  /** How far from the forecast: the smaller of what the weeks with a forecast say and what every week with a record says, and none where they disagree. What came a week early is no other yield. */
  function offOf(parts) {
    const sum = (list, what) => list.reduce((n, w) => n + w[what], 0), by = list => (sum(list, 'forecast') > 1e-9 ? sum(list, 'picked') / sum(list, 'forecast') - 1 : 0);
    const inTime = by(parts.filter(w => w.forecast >= LEAST)), all = by(parts);
    return inTime * all <= 0 ? 0 : Math.abs(inTime) < Math.abs(all) ? inTime : all;
  }

  /**
   * The season read: { asked, close, few }. `close` and `few` count the yields near enough to stay, and those with too few records to tell.
   * asked, the most dollars first and the thinly recorded last: [{ key, kind, id, env, was, value, to, off, row, basis, weekly, once, parts:
   * [off a week or a cut], told, of, thin, amount, worth }]: `was` is the figure on the list or null, `value` the yield in use and `to` the
   * grower's own; amount and worth are what the same year's plan would give more or less by it.
   */
  function read(model, eng, entries, today) {
    const weekOf = iso => E.d2s(F.monday(E.s2d(iso))), records = new Map(), cells = new Map(), start = `${model.year}-01-01`, end = `${model.year}-12-31`;
    for (const x of entries || []) {
      if (!x || x.thing || x.date < start || x.date > end || F.pickUse(eng, x) !== 'commercial') continue;
      const id = x.plantingId + '|' + x.unit, of = records.get(id) || records.set(id, new Map()).get(id), week = weekOf(x.date);
      of.set(week, (of.get(week) || 0) + (+x.marketable || 0));
    }
    for (const row of model.rows) {
      if (row.thing || row.group === 'micro') continue;
      for (const x of row.plantings) {
        const at = Picked.cellOf(eng, x);
        if (!at) continue;
        const key = [at.kind, at.id, at.env].join('|'), y = eng.yieldOf(x.p, x.r);
        // the figure this planting's forecast was made with. Where none is on the list it can be its own: a week's share of the crop's total by the planting's own harvest days, or one copied to it
        const figure = y.pattern === 'weekly' ? y.perWeek : y.per, cell = cells.get(key) || cells.set(key, { ...at, value: figure, key, row, basis: y.basis, weekly: y.pattern === 'weekly', once: x.pattern === 'once', plantings: [], mixed: false }).get(key);
        // packed two ways, or sold by two units: neither line alone says what the bed gave
        if (cell.row !== row || Picked.packedTwoWays(eng, x)) cell.mixed = true;
        // no one figure on the list stands for plantings made with several
        if (Math.abs(cell.value - figure) > 1e-6 * figure || !(figure > 0)) cell.mixed = true;
        cell.plantings.push(x);
      }
    }
    const periods = F.periods(model, 'week'), asked = [];
    let close = 0, few = 0;
    for (const cell of cells.values()) {
      if (cell.mixed) continue;
      const recorded = cell.plantings.map(x => records.get(x.p.id + '|' + cell.row.unit)), given = (x, i0, i1) => F.share(x, i0, i1, true);
      const parts = (cell.once ? cell.plantings.map((x, i) => ({ forecast: given(x, 0, model.days - 1), over: E.d2s(x.to || x.r.last) < today, picked: recorded[i] ? [...recorded[i].values()].reduce((n, v) => n + v, 0) : null }))
        : periods.map(c => ({ forecast: cell.plantings.reduce((n, x) => n + given(x, c.i0, c.i1), 0), over: E.d2s(c.end) < today, picked: recorded.reduce((n, r) => (r && r.has(c.key) ? (n || 0) + r.get(c.key) : n), null) }))).filter(w => w.over);
      const due = parts.filter(w => w.forecast >= LEAST), told = due.filter(w => w.picked != null);
      if (!due.length) continue;
      if (told.length < STEADY) {
        few++;
        continue;
      }
      let to = rounded(cell.value * (1 + offOf(parts.filter(w => w.picked != null))));
      // a plant sold whole gives one head: more than that was more plants, not a better yield. A cucumber plant is counted in fruit, and has no such end
      if (cell.basis === 'plant' && !cell.weekly && cell.value <= 1 && eng.COUNTED.includes(cell.row.unit)) to = Math.min(to, 1);
      const off = to / cell.value - 1;
      if (Math.abs(off) < OFF - 1e-9) {
        close++;
        continue;
      }
      const all = cell.plantings.map(x => [given(x, 0, model.days - 1), x.price || 0]);
      asked.push({ key: cell.key, kind: cell.kind, id: cell.id, env: cell.env, was: listed(eng.plan, cell), value: cell.value, to, off, row: cell.row, basis: cell.basis, weekly: cell.weekly, once: cell.once, parts: told.map(w => w.picked / w.forecast - 1),
        told: told.length, of: due.length, thin: told.length / due.length < HEARD - 1e-9, amount: off * all.reduce((n, a) => n + a[0], 0), worth: off * all.reduce((n, a) => n + a[0] * a[1], 0) });
    }
    asked.sort((a, b) => a.thin - b.thin || Math.abs(b.worth) - Math.abs(a.worth));
    return { asked, close, few };
  }
  /** The answer as it is kept. */
  const answer = (year, chosen) => ({ year, set: chosen.map(({ kind, id, env, was, to }) => ({ kind, id, env, was, to })) });
  const api = { read, due, turn, put, settle, answer, answerOf, HEARD };
  if (node) module.exports = api;
  else root.LRFOwnYields = api;
})(typeof window === 'undefined' ? globalThis : window);
