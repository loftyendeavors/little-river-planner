/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What a planting was fed, in pounds an acre of nitrogen and of potash (K2O): from the waterings that carried feed to its bed, and from what was
 * spread by hand there. Beside it stand the target for the yield expected of it, and when that is reached at the last week's rate.
 * Pure rules only: no screen, nothing saved.
 *
 * An acre is the ground js/waterfeed.js bedBasis gives a bed, the same as for its inches of water. Each planting has a count of its own, so a
 * second crop in a bed starts from nothing. A feeding of an unknown amount is counted beside the pounds, never in them. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const W = node ? require('./waterfeed.js') : root.LRFWaterFeed;
  const Q = node ? require('./equipment.js') : root.LRFEquipment;
  const G = node ? require('./gardenwater.js') : root.LRFGardenWater;
  const T = node ? require('./croptargets.js') : root.LRFCropTargets;
  const F = node ? require('./farmcore.js') : root.LRFCore;

  // the nitrogen in what is spread dry: all of a soluble product's in its first year, and of an organic one's the middle of the 60 to 75% that is
  // published for that kind. Compost gives 5 to 50% by what it was made of, which its bag's figure doesn't tell, so its nitrogen isn't counted
  const ORGANIC = /meal|manure|organic|kelp|poultry|chicken|kreher|feather|guano|fish|crustacean/i, COMPOST = /compost/i, FIRST_YEAR = 0.65;
  const FOODS = ['n', 'k'], SQFT = 43560, WEEK = 7;
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const plus = (iso, n) => E.d2s(E.addDays(E.s2d(iso), n));
  const each = of => Object.fromEntries(FOODS.map(k => [k, of(k)]));

  const partly = x => !COMPOST.test(x.name) && ORGANIC.test(x.name) && x.n > 0;
  /** The pounds of each food that a dry product gives this crop. Compost's nitrogen is left out of the sum, and `compost` says so. */
  function spreadTotals(items) {
    const give = items.map(x => (COMPOST.test(x.name) ? { ...x, n: 0 } : partly(x) ? { ...x, n: x.n * FIRST_YEAR } : x));
    return W.nutrientTotals(give);
  }
  /** Every feeding of a garden's beds: { day, on(bedId): pounds an acre of each food or null where the amount isn't known; undefined where the bed had none }. */
  function feedings(eng, book, garden) {
    const ground = G.groundOf(eng, garden), { areaOf } = ground.basis, zone = Q.farmTimeZone(eng.plan);
    const over = (totals, part, area) => (!totals ? null : each(k => (finite(totals[k]) && area > 0 ? totals[k] * part / area * SQFT : null)));
    const runs = G.runsOf(eng, book, garden.id).filter(x => x.day && !x.lost && x.group.chosen.status !== 'Skipped').map(({ group, day }) => {
      const fed = W.feedDelivery(group), totals = !fed || fed.held ? null : fed.plain ? { n: 0, k: 0 } : fed.totals || null;
      const places = G.placesOf(ground, group) || ground.planted(day).map(id => [id, areaOf(id)]), whole = places.reduce((t, x) => t + x[1], 0);
      return { day, on: id => {
        const mine = places.find(x => x[0] === id);
        return mine && mine[1] > 0 ? over(totals, mine[1] / whole, areaOf(id)) : undefined;
      } };
    });
    const spreads = W.groups(book, 'spread').filter(g => g.chosen.gardenId === garden.id && W.hasTime(g.chosen.at)).map(g => {
      const beds = g.chosen.beds?.length ? g.chosen.beds : ground.basis.beds.map(b => b.id), totals = g.unsettled.length ? null : spreadTotals(Object.values(g.chosen.items));
      const area = beds.reduce((t, id) => t + areaOf(id), 0);
      return { day: Q.farmDayOf(g.chosen.at, zone), spread: true, compost: Object.values(g.chosen.items).some(x => COMPOST.test(x.name)), organic: !!totals && Object.values(g.chosen.items).some(partly), on: id => (beds.includes(id) ? over(totals, 1, area) : undefined) };
    });
    return [...runs, ...spreads];
  }

  /**
   * What a planting was fed up to a day: { n, k, unknown, days, week }. n and k are null where every feeding of it is of an unknown amount,
   * and 0 where it had none. unknown: how many feedings are not in them. week: pounds an acre a day over the last week, null where part of it isn't known.
   * What was spread on the bed after the crop before it came out, within a year, was spread for this one; on a day when one goes out and the
   * next goes in, it is the next one's.
   */
  function given(eng, book, planting, today, fed = null) {
    const r = eng.calc(planting), bed = eng.bedOf(planting.bedId), garden = bed && eng.plan.gardens.find(g => g.id === bed.gardenId);
    if (!r || !garden || !eng.isSoilBed(bed)) return null;
    const from = E.d2s(eng.occupancyFrom(planting, r)), span = W.spanOf(eng, planting, r), last = finite(+span[1]) ? E.d2s(new Date(+span[1])) : '9999-12-31', end = today < last ? today : last;
    const ends = p => {
      const x = eng.calc(p);
      return x ? E.d2s(new Date(+W.spanOf(eng, p, x)[1])) : '';
    };
    const before = eng.plantingsIn(bed.id).filter(p => p !== planting && p.id !== planting.id).map(ends).filter(day => day && day <= from).sort().at(-1) || '', eve = plus(from, -1);
    const since = [before < eve ? before : eve, plus(from, -365)].sort().at(-1);
    const own = (fed || feedings(eng, book, garden)).filter(x => x.day <= end && (x.spread ? x.day > since : x.day >= from)).map(x => ({ ...x, lb: x.on(bed.id) })).filter(x => x.lb !== undefined);
    const whole = own.filter(x => x.lb && FOODS.every(k => finite(x.lb[k]))), sum = k => {
      const known = own.filter(x => x.lb && finite(x.lb[k]));
      return own.length && !known.length ? null : known.reduce((t, x) => t + x.lb[k], 0);
    };
    const lately = own.filter(x => !x.spread && x.day > plus(end, -WEEK)), rate = k => (end < plus(from, WEEK - 1) || lately.some(x => !x.lb || !finite(x.lb[k])) ? null : lately.reduce((t, x) => t + x.lb[k], 0) / WEEK);
    return { ...each(sum), unknown: own.length - whole.length, feedings: own.length, compost: own.some(x => x.compost), organic: own.some(x => x.organic), from, last, end, week: each(rate) };
  }

  /** The target of a planting as js/croptargets.js has it, on the acres of its bed; null where the crop has none. */
  function target(eng, planting) {
    const bed = eng.bedOf(planting.bedId), garden = bed && eng.plan.gardens.find(g => g.id === bed.gardenId), r = eng.calc(planting);
    return r && garden && eng.isSoilBed(bed) ? T.of(eng, planting, { r, acres: W.bedBasis(eng, garden).areaOf(bed.id) / SQFT }) : null;
  }

  /** Where one food stands: { have, goal, percent, reached, on, by }. on: the day the goal is reached at the last week's rate, where that is by the last day; by: else the pounds reached by then. */
  function stands(got, goal, k) {
    const have = got[k], rate = got.week[k], out = { have, goal, percent: null, reached: false, on: '', by: null };
    if (have === null || !(goal > 0)) return out;
    out.percent = have / goal * 100;
    out.reached = have >= goal;
    if (out.reached || !(rate > 0) || got.last > '9999' || got.end >= got.last) return out;   // a crop that is out gets no more
    const day = plus(got.end, Math.ceil((goal - have) / rate));
    if (day <= got.last) out.on = day;
    else out.by = have + rate * Math.max(0, E.dayDiff(E.s2d(got.last), E.s2d(got.end)));
    return out;
  }

  // under HALF of what is due needs somebody now, and under MOST is running low. A shortfall under SLACK pounds an acre is neither: it is less than
  // half an inch of water at 100 ppm. In a crop's last LATE days feed no longer reaches what is picked, so nothing calls for it now
  const HALF = 0.5, MOST = 0.8, SLACK = 10, LATE = 14;
  const lastSunday = day => plus(day, -((E.s2d(day).getDay() + 6) % 7) - 1);
  const lookOf = (due, have, left) => (due - have < SLACK || have >= due * MOST ? 'fed' : have < due * HALF && left > LATE ? 'hot' : 'low');
  /**
   * How a crop stands this week: { look, due, have, level, short }, or { look: 'unknown', why }. It is judged by whole weeks, against the nitrogen due
   * by last Sunday, so that a week's one feeding is late only once its week is over; what was fed since then counts already.
   * look: 'hot' needs somebody now, 'low' is running low, 'fed'. level: what it had, of its season's target, 0 to 1. x: as ofPlanting gives it.
   * A crop that would be short but has feedings of an unknown amount isn't known to be short; one that is fed all the same had at least `have` (atLeast).
   */
  function dueNow(eng, planting, today, x) {
    const none = why => ({ look: 'unknown', why }), r = eng.calc(planting), { have } = x.n;
    if (!x.goal || T.due(eng, planting, x.goal, today, r) === null) return none('target');
    if (!x.feedings) return none('record');
    const due = T.due(eng, planting, x.goal, lastSunday(today), r), look = lookOf(due, have, E.dayDiff(r.last, E.s2d(today)));
    if (x.unknown && (look !== 'fed' || !have)) return none('amount');
    return { look, due, have, level: Math.min(1, have / x.goal.n), short: Math.max(0, due - have), atLeast: x.unknown > 0 };
  }
  const RANK = { hot: 0, low: 1, fed: 2 }, reached = x => (x.due > 0 ? x.have / x.due : Infinity);
  /** The one that needs feed soonest first, of what dueNow gives. A crop can be far under its due and still be fed, while that is only a few pounds, so its look goes before its share. */
  const soonest = (a, b) => RANK[a.look] - RANK[b.look] || reached(a) - reached(b) || b.short - a.short || 0;
  /**
   * Its season week by week, `before` weeks back and `after` ahead: { from, to, due, had, fed, more, look }, in pounds an acre. due and had: by the end of
   * the week, or by today; had, fed and look are null in a week to come. more: what falls due in the week. A week before the crop went in is left out.
   * fed: the garden's feedings.
   */
  function weeks(eng, planting, today, x, { fed, before = 4, after = 2 }) {
    const r = eng.calc(planting), monday = plus(lastSunday(today), 1), at = day => given(eng, null, planting, day, fed)?.n ?? null, out = [];
    // a standing crop has a target for this year only: the week that runs into the next one is held to December 31
    const by = day => T.due(eng, planting, x.goal, day, r), owed = day => by(day) ?? by(`${today.slice(0, 4)}-12-31`) ?? 0;
    for (let i = -before; i <= after; i++) {
      const from = plus(monday, i * 7), to = plus(from, 6), eve = plus(from, -1), due = owed(to);
      if (to < E.d2s(r.field) || (i > 0 && (E.s2d(from) > r.last || by(from) === null))) continue;
      const had = i > 0 ? null : at(to < today ? to : today), was = eve < E.d2s(r.field) ? 0 : at(eve);
      out.push({ from, to, now: i === 0, due, more: due - owed(eve), had, fed: had === null || was === null ? null : had - was, look: had === null ? null : lookOf(i ? due : owed(eve), had, E.dayDiff(r.last, E.s2d(to < today ? to : today))) });
    }
    return out;
  }

  /** What a bed's crop is grown in: 'soil', or 'bag', 'container' or 'tower', where no acre of ground feeds it and it goes by the strength of its feed. null for a bench. */
  const growsIn = (eng, bed) => ({ tower: 'tower', containers: 'container', bench: null, bed: F.methodOf(bed) })[eng.spaceKind(bed)];
  /** A planting's two figures: { n, k, unknown, feedings, last }, or null where its ground isn't soil or it isn't in the ground yet. */
  function ofPlanting(eng, book, planting, today, { fed, goalOf = target } = {}) {
    const bed = eng.bedOf(planting.bedId);
    if (!bed || growsIn(eng, bed) !== 'soil') return null;
    const got = given(eng, book, planting, today, fed);
    if (!got || got.from > today) return null;
    const goal = goalOf(eng, planting);
    return { ...each(k => stands(got, goal ? goal[k] : null, k)), unknown: got.unknown, feedings: got.feedings, compost: got.compost, organic: got.organic, last: got.last, got, goal };
  }
  /**
   * A garden's two figures, over the crops that stand in its beds today, each by its own ground: its bed's, or its share where crops lie side by side. A target stands only where every one of those
   * crops has its own. null where nothing is in its soil beds.
   */
  function ofGarden(eng, book, gardenId, today, { goalOf } = {}) {
    const garden = eng.plan.gardens.find(g => g.id === gardenId), fed = garden && feedings(eng, book, garden), { areaOf } = garden ? W.bedBasis(eng, garden) : {};
    const rows = !garden ? [] : G.groundOf(eng, garden).planted(today).flatMap(id => {
      const bed = eng.bedOf(id);
      return eng.plantingsIn(id).map(p => ({ area: areaOf(id) * Math.min(1, eng.calc(p)?.len / bed.l || 1), x: ofPlanting(eng, book, p, today, { goalOf, fed }) })).filter(row => row.x && row.x.last >= today);
    }).filter(x => x.area > 0);
    if (!rows.length) return null;
    const mean = of => (rows.some(x => !finite(of(x.x))) ? null : rows.reduce((t, x) => t + of(x.x) * x.area, 0) / rows.reduce((t, x) => t + x.area, 0));
    // its beds share a rate only while every crop in it stands: past the first last day there is no day to name, and no pounds it would stop at
    const last = rows.map(x => x.x.last).sort()[0], got = { ...each(k => mean(x => x.got[k])), week: each(k => mean(x => x.got.week[k])), end: today, last };
    return { ...each(k => ({ ...stands(got, mean(x => (x.goal ? x.goal[k] : null)), k), by: null })), unknown: rows.reduce((t, x) => Math.max(t, x.x.unknown), 0), feedings: rows.reduce((t, x) => t + x.x.feedings, 0), compost: rows.some(x => x.x.compost), organic: rows.some(x => x.x.organic), goal: { provisional: rows.some(x => x.x.goal?.provisional) }, last };
  }

  const api = { FOODS, FIRST_YEAR, feedings, given, target, stands, dueNow, soonest, weeks, growsIn, ofPlanting, ofGarden };
  if (node) module.exports = api;
  else root.LRFCropFeed = api;
})(typeof self !== 'undefined' ? self : globalThis);
