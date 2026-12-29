/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A planting failed: what can still go in its bed. Every choice is sown on the day it failed or later, never before, and is worked out
 * whole: a crop raised in trays goes into the bed once its trays have had their days, not on the day the bed came free.
 *
 *   choices(eng, id, { today })   eng: the engine of a plan in which that planting is marked failed (Week.fail).
 *     { bed, garden, ft, from, until, next, list }, or { why } where this way does not serve the planting:
 *       from    the first day anything can be sown: the day it failed, or today where that is later
 *       until   the last day the ground is free, null where nothing is planned after it; next: { p, r }, the planting that takes it then
 *       list    [{ again, crop, p, r, start, sow, field, first, last, units, unit, frost }]: the same crop first, then the others by first
 *               pick. `p` is the planting to add; `start` says how it begins: 'trays', 'bed' (sown in the ground), 'plants' (bought in) or
 *               'pieces' (tubers and the like); `frost` is the engine's note where a frost cuts its picking short.
 *
 * Left out: a crop with nothing to pick before the frost, the season or the year ends, one the bed's next planting comes too soon for, one
 * that may not go into that bed on the day it would be ready to, and one picked only in its own summer gap, when it bolts. A crop picked
 * for fewer days than usual stays, with the smaller amount.
 * No DOM and no storage in this file; it changes nothing. It runs in the browser and in Node.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./engine.js'), require('./rails.js'), require('./succession.js')) : factory(root.LRFEngine, root.LRFRails, root.LRFSuccession);
  if (node) module.exports = api;
  else root.LRFBedChoices = api;
})(typeof self !== 'undefined' ? self : this, function (E, Rails, S) {
  'use strict';
  const EPS = 1e-6;
  const later = (a, b) => (a > b ? a : b), dayBefore = d => E.addDays(d, -1), dayAfter = d => E.addDays(d, 1);

  /** The stretch of days the failed planting's own ground is free for, around the day it was to be in the bed: { from, until, next, year }. Null where another crop has gone in since, or one is there to stay. */
  function slot(eng, p, r, from) {
    const ground = eng.footprint(p, r), first = later(from, r.field);   // one lost in its trays leaves the days it was to have the bed, not those before
    const held = eng.holders(r.b, from, Infinity, p.id).filter(x => x.rect.a0 < ground.a1 - EPS && ground.a0 < x.rect.a1 - EPS);
    let at = first;
    for (let x; (x = held.find(y => y.from <= at && y.through >= at)); at = dayAfter(x.through)) {
      if (x.through === Infinity || x.from >= r.field) return null;   // only the crop before it is waited out, its turnover days with it
    }
    const before = held.filter(x => x.through < at).map(x => dayAfter(x.through)), after = held.filter(x => x.from > at).sort((a, b) => a.from - b.from)[0];
    return { from: before.reduce(later, from), until: after ? dayBefore(after.from) : null, next: after && !after.rest ? { p: after.p, r: after.r } : null, year: first.getFullYear() };
  }

  /** The variety a crop is grown in most, in ground like this bed's where it is grown there at all. Undefined where its plantings name none. */
  function usualVariety(eng, cropId, bed) {
    const area = new Map(), here = new Map();
    for (const q of eng.plan.plantings) {
      const v = q.cropId === cropId && q.varietyId ? eng.variety(q.varietyId) : null, x = v && v.active !== false && !v.deleted ? eng.calc(q) : null;
      if (!x || !eng.isSoilBed(x.b)) continue;
      area.set(v.id, (area.get(v.id) || 0) + x.area);
      if (eng.envOf(x.b) === eng.envOf(bed)) here.set(v.id, (here.get(v.id) || 0) + x.area);
    }
    const most = [...(here.size ? here : area)].sort((a, b) => b[1] - a[1])[0];
    return most ? most[0] : undefined;
  }

  /** One crop, sown as soon as it can be: `draft` (a planting without its day) on the first day it can go into the bed. Null where it can't finish. */
  function soonest(eng, draft, free, from) {
    const on = d => ({ ...draft, date: E.d2s(d) });
    let r = eng.evaluate(on(free.from));
    if (!r) return null;
    const nursery = r.sow ? E.dayDiff(r.field, r.sow) : 0;
    // sown today at the soonest, in ground that is free, and not before the first day the crop may go out
    const p = on(eng.firstSoundDate(r.c, r.b, later(free.from, E.addDays(from, nursery)))), fit = eng.fit(p);
    r = fit.r;
    if (!r || !fit.ok || (free.until && fit.through > free.until)) return null;
    // a day to pick at least, outside its summer gap and before the year ends
    if (!(r.harvestDays > r.blackoutDays) || r.last.getFullYear() !== free.year || S.seasonTrouble(eng, p, r)) return null;
    const y = eng.yieldOf(p, r);
    return { p, r, start: r.sow ? 'trays' : r.boughtIn ? 'plants' : r.bulbs > 0 ? 'pieces' : 'bed', sow: r.sow || null, field: r.field, first: r.first, last: r.last, units: y.units, unit: y.unit, frost: S.frostNote(eng, p, r) };
  }

  /** What can still go in the ground a failed planting leaves (the head of this file). */
  function choices(eng, id, options = {}) {
    const p = eng.planting(id), r = p && eng.calc(p), on = p && eng.failedOn(p);
    if (!r || !on) return { why: 'not-failed' };
    if (!eng.isSoilBed(r.b) || r.g.type !== 'field') return { why: 'not-a-field-bed' };
    if (r.layout) return { why: 'shares-its-bed' };   // it holds some of the bed's rows, and another crop's rows would not be the same ones
    const today = options.today ? E.s2d(options.today) : on, from = later(on, today), free = slot(eng, p, r, from), ground = eng.footprint(p, r), ft = Math.max(0, Math.min(r.physicalLength, r.cap - ground.a0));
    const said = { bed: r.b, garden: r.g, ft, from, until: free && free.until, next: free && free.next, list: [] };
    if (!free || ft < EPS) return said;   // one written down as starting past the bed's end leaves no ground in it
    const place = ft < r.cap - EPS ? { ft, ...(ground.a0 > EPS ? { startFt: ground.a0 } : {}) } : {};
    const again = Rails.copyOf(eng, p);
    for (const key of ['sowOn', 'harvestEnd', 'note', 'ft', 'startFt']) delete again[key];   // the days and the note were for the one that was lost; its stretch is `place`
    // its own crop is asked first, also one grown from bulbs, which is not offered for a bed otherwise
    const own = eng.crop(p.cropId), kinds = S.candidates(eng).filter(c => c.id !== p.cropId);
    if (own && !eng.isPerennial(own) && !eng.isCoverCrop(own)) kinds.push(own);
    for (const crop of kinds) {
      if (!S.suits(eng, crop, r.b)) continue;
      const same = crop.id === p.cropId, varietyId = same ? null : usualVariety(eng, crop.id, r.b);
      const x = soonest(eng, same ? { ...again, ...place } : { id: Rails.newId(), bedId: r.b.id, cropId: crop.id, ...(varietyId ? { varietyId } : {}), ...place }, free, from);
      if (x) said.list.push({ again: same, crop, ...x });
    }
    said.list.sort((a, b) => b.again - a.again || a.first - b.first || a.crop.name.localeCompare(b.crop.name));
    return said;
  }

  return { choices };
});
