/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* How many weeks ahead a crop is promised to kitchens. Beyond that a kitchen's page says "Likely" and gives no amount.
 *
 * Kept in the plan's settings, a whole number of weeks by the forecast's own row key (crop|unit|product):
 *   settings.promised."<key>"   1 to 53; 0 where the grower was advised one and left it; none where nobody was asked. Both are promised as far
 *                               as their harvest goes
 * A week gets its amount on its Monday less those weeks. The sync service does that for the kitchens (worker/lrf-plan-sync.js), so that it goes
 * on while the planner is closed; here it only tells the grower which weeks they are, and lists them. Rules only: no screen and no storage.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const MOST = 53;
  const fits = n => Number.isInteger(n) && n >= 1 && n <= MOST;

  function kept(settings) {
    const all = settings && settings.promised;
    return all && typeof all === 'object' && !Array.isArray(all) ? all : {};
  }

  /** What the grower answered for a row: its weeks, 0 where it was left as it is, null where there is no answer that can be read. */
  function answer(plan, key) {
    const all = kept(plan && plan.settings);
    return Object.hasOwn(all, key) && (all[key] === 0 || fits(all[key])) ? all[key] : null;
  }
  /** The weeks a row is promised ahead, 0 where it is promised as far as it goes. */
  const weeksOf = (plan, key) => answer(plan, key) || 0;
  /** A row's name on a kitchen's sheet: its crop, with the thing made of it, and with its unit where it isn't the one the crop is sold by. */
  function idOf(engine, { cropId, thing, unit }) {
    const base = thing ? cropId + '_' + thing : cropId, small = u => String(u || '').trim().toLowerCase(), crop = engine.crop(cropId);
    const usual = crop && engine.unitOf ? small(engine.unitOf(crop)) : small(engine.harvestFor?.(cropId)?.unit?.value);
    return !thing && small(unit) !== 'tray' && usual && unit !== usual ? base + '__' + unit : base;
  }
  /**
   * Every promise of the plan by that name, as the sync service is sent them: { id: weeks }. A crop sold by another unit than the one it was
   * promised by is still held back, by the shortest of its promises, or its later amounts would show with nobody asked. Its own answer goes first.
   */
  function list(plan, engine) {
    const out = {}, by = {};
    for (const key of Object.keys(kept(plan && plan.settings)).sort()) {
      const [cropId, unit, thing] = key.split('|'), weeks = weeksOf(plan, key), id = weeks && cropId && unit ? idOf(engine, { cropId, unit, thing }) : '';
      if (/^[a-zA-Z0-9_-]{1,60}$/.test(id)) out[id] = weeks;
      if (id && !thing) (by[cropId] ||= {})[id] = weeks;
    }
    for (const [id, all] of Object.entries(by)) if (!all[id] && !left(plan, engine, id) && /^[a-zA-Z0-9_-]{1,60}$/.test(id)) out[id] = Math.min(...Object.values(all));
    return out;
  }
  /** Whether the crop, by the unit it is sold by, was advised a promise and left as it is. */
  const left = (plan, engine, cropId) => Object.keys(kept(plan && plan.settings)).some(key => {
    const [crop, unit, thing] = key.split('|');
    return crop === cropId && unit && !thing && answer(plan, key) === 0 && idOf(engine, { cropId, unit }) === cropId;
  });
  /** The weeks a line of a sheet is promised ahead, 0 where as far as it goes. A crop's promise covers its other unit too, as the service has it. */
  const ofLine = (all, id) => all[id] || all[id.split('__')[0]] || 0;
  const ahead = (plan, engine, row) => ofLine(list(plan, engine), idOf(engine, row));
  /** The day a week's amount is told, 'YYYY-MM-DD'. */
  const toldOn = (monday, weeks) => E.d2s(E.addDays(E.s2d(monday), -7 * weeks));
  /** Whether a week that begins on `monday` is still only likely, for a crop promised `weeks` ahead. */
  const likely = (weeks, monday, today) => weeks > 0 && toldOn(monday, weeks) > today;
  /** The plan's settings with a row's answer, null to take it back. The very same settings where nothing changes. */
  function put(settings, key, weeks) {
    if (weeks !== null && weeks !== 0 && !fits(weeks)) throw new Error('A crop is promised by whole weeks.');
    if (weeks === answer({ settings }, key)) return settings;
    const { promised, ...rest } = settings || {}, { [key]: was, ...others } = kept(settings), all = weeks === null ? others : { ...others, [key]: weeks };
    return Object.keys(all).length ? { ...rest, promised: all } : rest;
  }
  const api = { answer, weeksOf, idOf, list, ofLine, ahead, toldOn, likely, put, MOST };
  if (node) module.exports = api;
  else root.LRFPromise = api;
})(typeof window === 'undefined' ? globalThis : window);
