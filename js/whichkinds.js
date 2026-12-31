/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The varieties a grower names for a crop (#1383), with no screen attached: what a typed or pasted list says, which of its names are new,
 * and the records they are saved as.
 *
 *   LRFWhichKinds.read(text)                   [{ name, days }]: days is null where the list gives none
 *   LRFWhichKinds.gather(list, more, saved)    { list, here, twice }: the new names put to the list; those saved already, or on it already
 *   LRFWhichKinds.bedDays(eng, crop, places)   { env, days, from }: the days the crop counts now, null where nobody has given them
 *   LRFWhichKinds.steps(eng, list, crop, at, id)  what is saved in the plan: at is bedDays' answer, id gives a new id
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./seedlib.js'), require('./engine.js'), require('./cropdata.js'));
  else root.LRFWhichKinds = factory(root.LRFSeedLib, root.LRFEngine, root.LRFCropData);
})(typeof self !== 'undefined' ? self : this, function (SL, E, D) {
  'use strict';
  const LONGEST = 200, MOST_DAYS = 3650;                                  // what a variety's record holds (js/seedlib.js, fields)
  const SAID = '(\\d{1,4})(?:\\s*(?:-|–|to)\\s*\\d{1,4})?\\s*(?:days?|d)\\b'; // "58 days", and "55 to 60 days" by its first, as a supplier's is counted
  const DAYS = new RegExp(`^(.*?)[\\s,(:–-]*\\b${SAID}\\)?\\.?$`, 'i');     // "Attracta 58 days": a bare number may be part of the name
  const NEXT = new RegExp(`[,;\\t]+(?=\\s*\\(?${SAID})`, 'gi');           // the days of the name before them, in a list or a column of their own
  const BULLET = /^\s*(?:[-*•·]|\d{1,3}[.)])\s+/;                         // a list's own marks and numbers
  const key = name => SL.varietyKey(name) || SL.norm(name);
  const whole = n => (Number.isInteger(n) && n >= 1 && n <= MOST_DAYS ? n : null);

  /** One name to a line, or several with commas, semicolons or tabs between them. A column of bare numbers is of something else, and is left. */
  function read(text) {
    const parts = String(text || '').replace(/\r/g, '\n').split('\n').flatMap(line => line.replace(BULLET, '').replace(/\t\s*\d+\s*(?=\t|$)/g, '\t').replace(NEXT, ' ').split(/[,;\t]/));
    return parts.map(part => {
      const said = part.replace(/\s+/g, ' ').trim(), hit = said.match(DAYS), days = hit && hit[1].trim() ? whole(+hit[2]) : null;
      return { name: (hit && (days || !hit[1].trim()) ? hit[1] : said).trim().slice(0, LONGEST), days };
    }).filter(x => /\p{L}|\p{N}/u.test(x.name));
  }
  /** saved: the crop's varieties in the plan. A name is one variety however its "F1" or "organic" is written. */
  function gather(list, more, saved) {
    const had = new Map(saved.map(v => [key(v.name), v.name])), on = new Set(list.map(x => key(x.name))), out = { list: [...list], here: [], twice: [] };
    for (const x of more) {
      const k = key(x.name);
      if (had.has(k)) out.here.push(had.get(k));
      else if (on.has(k)) out.twice.push(x.name);
      else {
        on.add(k);
        out.list.push(x);
      }
    }
    return out;
  }
  /** Counted in the bed, for the place the crop is mostly planted in. A crop nobody has given days would be counted as 30: that is no figure to show. */
  function bedDays(eng, crop, places = []) {
    const env = places.reduce((most, p) => (most && most.n >= p.n ? most : p), null)?.env || 'field', at = eng.timingFor(crop.id, null, env), known = +crop.dtm > 0 || !!at.mine || at.source === 'guide';
    const fixed = eng.startFixed(crop);
    return { env, days: known && at.bed > 0 ? at.bed : null, from: fixed === 'planted' ? 'planting' : crop.method === 'TP' ? 'setting out' : 'sowing' };
  }
  /**
   * A variety that is picked when its crop is carries no days of its own, so it goes on following the crop's. In a tower the engine counts every
   * variety by the crop's days there, whatever its record says, until the list of Crop data has days of its own for it (js/engine.js, `listed`).
   */
  function steps(eng, list, crop, at, id) {
    const own = x => x.days && x.days !== at.days, tower = at.env === 'tower';
    const made = list.map(x => SL.apply({ id: id(), cropId: crop.id }, SL.fields(null, { name: x.name, cropId: crop.id, ...(own(x) && !tower ? { dtm: x.days } : {}) })));
    const ops = made.map(after => ({ kind: 'variety', before: null, after })), before = eng.plan.assumptions || null;
    if (!tower || !list.some(own)) return ops;
    const next = E.create({ ...eng.plan, varieties: [...eng.plan.varieties, ...made] }, eng.lib), varieties = { ...(before || {}).varieties };
    made.forEach((v, k) => {
      if (own(list[k])) varieties[v.id] = { tower: { dtm: D.daysToKeep(next, 'varieties', v.id, 'tower', list[k].days) } };
    });
    return [...ops, { kind: 'assume', before, after: { v: 1, crops: {}, ...before, varieties } }];
  }
  return { read, gather, bedDays, steps, whole };
});
