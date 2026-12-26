/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — a bed's year: what stands in it on a day, what comes after, and whether its ground is open (#1388).
 *
 * One answer for every page that asks, so that no two of them count open beds differently. Nothing here is a rule of its own about
 * dates: what stands is the engine's (cropsAt), where it lies is its footprint, when it is picked its pickWindows; open ground is the
 * openings the bed's card and the Openings list show (LRFSuccession.openings) and what fits them (LRFSuccession.tryCrop).
 *
 *   const year = LRFBedYear.of(engine);    one reader for an engine: a changed plan has a new engine, and so a new reader
 *   year.beds                    the beds in use: ground in soil, and every group of pots or crates. Towers and benches are not in the
 *                                list, and answer all the same when asked by their id. A page leaves out what Features hides
 *   year.on(bedId, day)          { crops, open }: every planting standing there that day; where none is, the ground if it is open,
 *                                { from, to }. No crops and open null: the bed is at rest
 *   year.laid(p, r, day)         a planting that isn't in the plan (one being placed, or carried to another bed) as it would stand that day
 *   year.after(bedId, day)       what comes next: { open: false, on, crops } the crops that go in on the next day anything does, or
 *                                { open: true, on, to } where the ground stands open before that; null for neither
 *   year.year(bedId)             the plan's year in order: { open: false, from, to, crops }, where crops that share the bed at once are
 *                                one step, and { open: true, from, to }. `to` is Infinity for a stand that stays
 *   year.week(bedId, day)        the first thing to do there in the seven days from the day: { what: 'in' | 'first' | 'last', on, p, r,
 *                                more }: a crop goes in, is picked for the first time or the last; `more` counts what else there is
 *   year.fullest(beds)           { on, feet, picking }: the day most feet are planted; among equal days the one with most beds being
 *                                picked, then the earlier. Null for a farm with nothing planted all year
 *   year.work(ms)                reads ahead for about so long; true once nothing is left. Open ground takes a moment to work out (a
 *                                crop is tried in every opening), so a page reads ahead between other work. Every question answers at
 *                                once without it, only slower the first time a bed is asked about
 *
 * A planting as given here is { p, r, place, grown, picking, next }: the record, its reckoning, where it lies (the engine's footprint;
 * null in pots and towers), how far it is from planting to first pick (0 to 1), whether it is picked that day, and its next date,
 * { what: 'first' | 'last', on }, null once it has had its last pick. In after() and year(), which are about no one day, { p, r, place }.
 *
 * No DOM and no storage in this file. It runs in the browser and in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./farmdates.js'), require('./succession.js'));
  else root.LRFBedYear = factory(root.LRFEngine, root.LRFFarmDates, root.LRFSuccession);
})(typeof self !== 'undefined' ? self : this, function (E, FarmDates, S) {
  'use strict';
  /** A bed is open only where at least this many crops still go in and are picked. */
  const AT_LEAST = 3;
  const readers = new WeakMap();
  /** The calendar day of a Date or a "2027-07-23", at its local midnight, as the engine keeps days. */
  const dayOf = d => (d instanceof Date ? new Date(d.getFullYear(), d.getMonth(), d.getDate()) : E.s2d(d));
  const now = () => (typeof performance === 'object' && performance ? performance.now() : Date.now());

  function read(eng) {
    const { year: YEAR, dates } = FarmDates.read(eng), JAN1 = new Date(YEAR, 0, 1), DEC31 = new Date(YEAR, 11, 31);
    const closes = E.monthDayDate(YEAR, dates.lastOutdoorField);
    const inUse = b => b.active !== false && (eng.gardenOf(b) || {}).active !== false && (eng.isSoilBed(b) || eng.isCt(b));
    const beds = (eng.plan.beds || []).filter(inUse);

    // ── the plantings of a space, each with the days the questions below ask for, worked out once ──
    const plantingsOf = new Map(), byPlanting = new Map();
    /**
     * Every planting that ever stands in a space, in the order they go in, each to the last day the Map shows it. Left out: one that
     * failed before it reached the ground, and one that would go in after its own last day (a tender crop set out behind the first fall
     * frost). The Map never draws either, so no question here says that they go in.
     */
    function planted(bedId) {
      let list = plantingsOf.get(bedId);
      if (list) return list;
      list = [];
      for (const p of eng.plantingsIn(bedId)) {
        const r = eng.calc(p);
        if (!r || eng.neverInGround(p, r)) continue;
        const x = reckoned(p, r);
        if (x.through < x.from) continue;
        list.push(x);
        byPlanting.set(p.id, x);
      }
      list.sort((a, b) => a.from - b.from || a.r.field - b.r.field);
      plantingsOf.set(bedId, list);
      return list;
    }
    function reckoned(p, r) {
      const windows = eng.isCoverCrop(r.c) ? [] : eng.pickWindows(p, r);   // a cover crop is never picked
      return { p, r, place: eng.footprint(p, r), from: eng.occupancyFrom(p, r), through: eng.shownThrough(p, r), windows,
        first: windows.length ? windows[0][0] : null, last: windows.length ? windows[windows.length - 1][1] : null };
    }
    const plain = x => ({ p: x.p, r: x.r, place: x.place });
    const picked = (x, d) => x.windows.some(([a, b]) => a <= d && d <= b);
    function standing(bedId, d) {
      planted(bedId);
      return eng.cropsAt(bedId, d).map(r => byPlanting.get(r.planting.id)).filter(Boolean);
    }
    function asOf(x, d) {
      const ripe = x.first || x.r.first, whole = E.validDate(ripe) ? E.dayDiff(ripe, x.from) : 0;
      return { ...plain(x), none: !x.windows.length, grown: whole > 0 ? Math.min(1, Math.max(0, E.dayDiff(d, x.from) / whole)) : 1, picking: picked(x, d),
        next: x.first && d < x.first ? { what: 'first', on: x.first } : x.last && d <= x.last ? { what: 'last', on: x.last } : null };
    }

    // ── open ground: the planner's own openings, the whole bed, where enough of the grower's crops still go in and are picked ──
    let whole = null, crops = null;
    const openOf = new Map(), fitted = new Map();
    /** The crops tried: the grower's own list; where that is too short to ever reach the number (a farm just started), the library's. */
    function tried() {
      const mine = S.candidates(eng, true), list = mine.length >= AT_LEAST ? mine : S.candidates(eng, false);
      return list.slice().sort((a, b) => a.dtm - b.dtm);   // the quickest first: they fit most often, and the count is reached sooner
    }
    /** Do enough crops fit an opening? Kept by opening, so that the reading ahead can take them one at a time. */
    function enough(o) {
      if (!fitted.has(o)) {
        let n = 0;
        // `inner`: without the last day each could still go in, which nothing here asks and which costs as much again
        for (const c of crops) if (S.tryCrop(eng, o, c, { inner: true }).ok && ++n >= AT_LEAST) break;
        fitted.set(o, n >= AT_LEAST);
      }
      return fitted.get(o);
    }
    function findOpenings() {
      if (whole) return;
      whole = new Map();
      crops = tried();
      for (const o of S.openings(eng, { empty: true })) if (o.whole) whole.set(o.bed.id, [...(whole.get(o.bed.id) || []), o]);
    }
    /** The days a bed's ground stands open, in order. In a field they end with "Outdoor planting ends": after it nothing more is offered a place there. */
    function openIn(bedId) {
      let list = openOf.get(bedId);
      if (list) return list;
      findOpenings();
      list = [];
      for (const o of whole.get(bedId) || []) {
        const to = eng.envOf(o.bed) === 'field' && E.validDate(closes) && closes < o.to ? closes : o.to;
        if (to >= o.from && enough(o)) list.push({ from: o.from, to });
      }
      openOf.set(bedId, list);
      return list;
    }

    // ── the questions ──
    const laid = (p, r, day) => asOf(reckoned(p, r), dayOf(day));
    function on(bedId, day) {
      const d = dayOf(day), here = standing(bedId, d);
      return { crops: here.map(x => asOf(x, d)), open: here.length ? null : openIn(bedId).find(o => o.from <= d && d <= o.to) || null };
    }
    function after(bedId, day) {
      const d = dayOf(day), next = planted(bedId).filter(x => x.from > d && x.p.established !== true), room = openIn(bedId).find(o => o.from > d);
      if (room && !(next.length && next[0].from <= room.from)) return { open: true, on: room.from, to: room.to };
      return next.length ? { open: false, on: next[0].from, crops: next.filter(x => +x.from === +next[0].from).map(plain) } : null;
    }
    function year(bedId) {
      // a stand has a record a season: the year shows the one the engine shows, its latest up to this year
      const shown = new Map();
      for (const x of planted(bedId)) {
        if (x.from > DEC31 || x.through < JAN1 || (x.p.established === true && x.r.planned.getFullYear() > YEAR)) continue;
        const key = eng.standKey(x.p) || x.p.id, had = shown.get(key);
        if (!had || x.r.field > had.r.field) shown.set(key, x);
      }
      const steps = [];
      for (const x of [...shown.values()].sort((a, b) => a.from - b.from)) {
        const step = steps[steps.length - 1];
        if (step && x.from <= step.to) {
          step.crops.push(plain(x));
          if (x.through > step.to) step.to = x.through;
        } else steps.push({ open: false, from: x.from, to: x.through, crops: [plain(x)] });
      }
      for (const o of openIn(bedId)) steps.push({ open: true, from: o.from, to: o.to });
      return steps.sort((a, b) => a.from - b.from);
    }
    const ORDER = { in: 0, first: 1, last: 2 };
    function week(bedId, day) {
      const d = dayOf(day), end = E.addDays(d, 6), list = [];
      const put = (x, what, at) => (at && at >= d && at <= end ? list.push({ what, on: at, p: x.p, r: x.r }) : 0);
      for (const x of planted(bedId)) {
        if (x.p.established !== true) put(x, 'in', x.from);
        put(x, 'first', x.first);
        if (x.last && +x.last !== +x.first) put(x, 'last', x.last);   // picked on one day only: one job, not two
      }
      if (!list.length) return null;
      list.sort((a, b) => a.on - b.on || ORDER[a.what] - ORDER[b.what]);
      return { ...list[0], more: list.length - 1 };
    }
    /** Feet and beds being picked are counted day by day, but a bed is looked at only on the days something in it changes. */
    function fullest(list = beds) {
      const days = E.dayDiff(DEC31, JAN1) + 1, feet = new Float64Array(days + 1), picking = new Int32Array(days + 1);
      const at = d => Math.min(days, Math.max(0, E.dayDiff(d, JAN1)));
      let any = false;
      for (const b of list) {
        const changes = new Set([0]);
        for (const x of planted(b.id)) {
          changes.add(at(x.from));
          if (x.through !== Infinity) changes.add(at(E.addDays(x.through, 1)));
          for (const [first, last] of x.windows) changes.add(at(first)).add(at(E.addDays(last, 1)));
        }
        const order = [...changes].sort((x, y) => x - y);
        order.forEach((from, i) => {
          const d = E.addDays(JAN1, from), here = from < days ? standing(b.id, d) : [];
          if (!here.length) return;
          any = true;
          const until = i + 1 < order.length ? order[i + 1] : days;
          const ft = eng.isSoilBed(b) ? Math.min(eng.capOf(b), here.reduce((sum, x) => sum + x.r.len, 0)) : 0, ripe = here.some(x => picked(x, d)) ? 1 : 0;
          for (let k = from; k < until; k++) {
            feet[k] += ft;
            picking[k] += ripe;
          }
        });
      }
      if (!any) return null;
      let best = 0;
      for (let k = 1; k < days; k++) {
        const more = feet[k] - feet[best];
        if (more > 1e-6 || (more > -1e-6 && picking[k] > picking[best])) best = k;
      }
      return { on: E.addDays(JAN1, best), feet: Math.round(feet[best] * 1e6) / 1e6, picking: picking[best] };
    }
    // what is still to be read ahead, a small piece at a time: what is planted in every space (the openings are found from all of it,
    // towers and benches too), then the openings, then what fits each of them
    const pieces = (eng.plan.beds || []).map(b => () => planted(b.id));
    pieces.push(() => {
      findOpenings();
      for (const list of whole.values()) for (const o of list) pieces.push(() => enough(o));
    });
    let ahead = 0;
    function work(ms = 8) {
      const stop = now() + ms;
      while (ahead < pieces.length) {
        pieces[ahead++]();
        if (now() >= stop) break;
      }
      return ahead >= pieces.length;
    }
    return { beds, on, laid, after, year, week, fullest, work };
  }

  /** The reader of an engine: made the first time it is asked for, and kept as long as the engine is. */
  function of(eng) {
    let reader = readers.get(eng);
    if (!reader) readers.set(eng, reader = read(eng));
    return reader;
  }
  return { of, AT_LEAST };
});
