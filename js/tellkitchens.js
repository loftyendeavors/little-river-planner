/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* A planting failed: which kitchens were counting on it, the words to them, and the ones still to be told.
 *
 *   counting(before, after, id, { today })   before, after: the engine of the plan without that failure, and with it.
 *     { who, from, none, to, after, short }
 *       who       [{ id, name, lines: [{ row, amounts }] }]: every kitchen with a saved order, or told yes, in a week from this one on in
 *                 which the crop left is less than what was promised and the failure made the gap larger
 *       from      the first day from today on that has less of the crop to sell; null where none has
 *       none      [{ from, to }]: every stretch in those days with none of it at all, its last day null where none comes later in the year
 *       to        the last day that has less, or of the stretch with none it ends in: null where none comes later in the year
 *       after     true where the last of those stretches is over and there is still less than there was
 *       short     where the kitchens come up short of the crop: { from, to, left, want, varies, more, unit, group }, the first and the last
 *                 day of those weeks, the least that is left and the most that was promised in one, `varies` { left, want } where those are
 *                 not the same every week, and `more` where something is promised after them. Null with none, where a kitchen gets nothing at all
 *                 in one of its weeks, and where the crop is promised by more than one unit
 *   lessLetter({ crop, on, today, short })   the words where the other beds still pick: only the weeks that come up short
 *   letter({ crop, on, today, from, none, to, after, next })   the words to a kitchen, for the grower to change
 *   keep(p, who, words), tick(p, id, day, words), waiting(plan)    the kitchens on the failure itself: written, told or not told after all, and read
 *
 * A yes that was never sent is not counted on by anyone. Of an order and a yes for one week the larger counts, as on the Kitchens page.
 * The farm's own stand, and a kitchen no longer sold to, count in what was promised and have nobody to tell.
 * No DOM and no storage in this file; it changes nothing. It runs in the browser and in Node.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = node ? factory(require('./engine.js'), require('./forecast.js')) : factory(root.LRFEngine, root.LRFForecast);
  if (node) module.exports = api;
  else root.LRFTellKitchens = api;
})(typeof self !== 'undefined' ? self : this, function (E, F) {
  'use strict';
  const EPS = 1e-6, SELL = { use: 'commercial' };
  const norm = s => String(s || '').trim().toLowerCase();
  // a flower with no unit of its own is asked for by the stem
  const counts = (row, unit) => !unit || unit === row.unit || (unit === 'stem' && row.group === 'flower' && row.unit === 'each');

  /** What each kitchen was promised of a row, week by week: Map of kitchen → { id, name, weeks: Map of Monday → amount }, 0 for any amount. */
  function promises(plan, row) {
    const next = plan.lrfNext || {}, kitchens = (plan.customers || []).filter(x => x && x.id && x.name), all = new Map();
    const of = (id, name) => {
      const known = kitchens.find(k => k.id === id) || kitchens.find(k => name && norm(k.name) === norm(name)), key = known ? known.id : 'name/' + norm(name);
      if (!known && !norm(name)) return null;
      if (!all.has(key)) all.set(key, { id: key, name: known ? known.name : String(name).trim(), quiet: !!known && (known.retail || known.kind === 'retail' || known.active === false), ordered: new Map(), said: new Map() });
      return all.get(key);
    };
    for (const x of Array.isArray(next.buyerDemand) ? next.buyerDemand : []) {
      if (!x || x.product !== row.key || !(+x.amount > 0)) continue;
      const k = of(x.buyerId, x.buyer);
      if (k) k.ordered.set(x.week, (k.ordered.get(x.week) || 0) + +x.amount);
    }
    // the last answer a kitchen was sent about the crop in a season is the one it goes by; of two sent on one day, both
    const last = new Map();
    for (const [key, x] of Object.entries(next.kitchenAnswers || {})) {
      const said = x && (x.told ? x : x.was), [season, id] = key.split('/');
      if (!said || !said.told || said.product !== row.key) continue;
      const had = last.get(season + '/' + id);
      if (!had || said.told > had.day) last.set(season + '/' + id, { id, day: said.told, list: [said] });
      else if (said.told === had.day) had.list.push(said);
    }
    for (const { id, list } of last.values()) {
      for (const said of list) {
        if (said.answer !== 'yes' || !counts(row, said.unit)) continue;
        const k = kitchens.some(x => x.id === id) ? of(id) : null;
        if (k) for (const [week, n] of Object.entries(said.weeks || {})) k.said.set(week, Math.max(k.said.get(week) || 0, +n || 0));
      }
    }
    for (const k of all.values()) k.weeks = new Map([...new Set([...k.ordered.keys(), ...k.said.keys()])].map(week => [week, Math.max(k.ordered.get(week) || 0, k.said.get(week) || 0)]));
    return all;
  }

  function counting(before, after, id, { today } = {}) {
    const p = before.planting(id), r = p && before.calc(p), nothing = { who: [], from: null, none: [], to: null, after: false, short: null };
    if (!r || F.useOf(before, p).personal) return nothing;
    const year = r.first.getFullYear(), was = F.kept(before, { year, ...SELL }), now = F.kept(after, { year, ...SELL }), start = E.s2d(today);
    const rows = was.rows.filter(row => row.cropId === p.cropId), left = row => now.rows.find(x => x.key === row.key);
    const who = new Map(), lean = [], asked = [];
    let nothingLeft = false;
    for (const row of rows) {
      const each = [...promises(before.plan, row).values()], weeks = new Set(each.flatMap(k => [...k.weeks.keys()]));
      for (const week of weeks) {
        const monday = E.s2d(week);
        if (!E.validDate(monday) || E.addDays(monday, 6) < start) continue;
        const promised = each.reduce((n, k) => n + (k.weeks.get(week) || 0), 0), gap = n => Math.max(0, promised - n);
        if (promised > EPS) asked.push(week);
        const had = F.weekSupply(was, before, row.key, week, SELL).available, has = F.weekSupply(now, after, row.key, week, SELL).available;
        if (!(has < had - EPS)) continue;
        const short = gap(has) > EPS && gap(has) > gap(had) + EPS, gone = !(F.sendShown(has, row.unit) > 0);
        if (short) lean.push({ week, has, promised, row });
        for (const k of each) {
          if (k.quiet || !k.weeks.has(week) || !(short && k.weeks.get(week) > 0 || gone)) continue;
          if (gone) nothingLeft = true;
          if (!who.has(k.id)) who.set(k.id, { id: k.id, name: k.name, lines: [] });
          const lines = who.get(k.id).lines, line = lines.find(x => x.row.key === row.key) || lines[lines.push({ row, amounts: [] }) - 1];
          line.amounts.push(k.weeks.get(week));
        }
      }
    }
    // the crop as a whole, day by day over the year: what is said to a kitchen is of the crop, whatever it is sold by
    const dayOf = i => E.addDays(new Date(was.year, 0, 1), i), on = i => rows.reduce((n, row) => n + (left(row) ? left(row).days[i] : 0), 0);
    const lost = [];
    for (let i = Math.max(0, was.index(start)); i < was.days; i++) if (rows.some(row => row.days[i] > (left(row) ? left(row).days[i] : 0) + EPS)) lost.push(i);
    const said = { who: [...who.values()].sort((a, b) => a.name.localeCompare(b.name)), from: null, none: [], to: null, after: false, short: nothingLeft ? null : leanWeeks(lean, asked, today) };
    if (!lost.length) return said;
    const end = lost[lost.length - 1];
    // a stretch with none can stand between two plantings, so each lost day is looked at; one goes on past the lost days until there is some again
    for (let i = lost[0]; i <= end; i++) {
      if (on(i) > EPS) continue;
      const first = i;
      while (i + 1 < was.days && !(on(i + 1) > EPS)) i++;
      said.none.push({ from: E.d2s(dayOf(first)), to: i + 1 < was.days ? E.d2s(dayOf(i)) : null });
    }
    const some = on(end) > EPS;
    said.from = E.d2s(dayOf(lost[0]));
    // with some left on the last lost day it ends there: days after it with none never had any
    said.to = some ? E.d2s(dayOf(end)) : said.none[said.none.length - 1].to;
    said.after = said.none.length > 0 && some;
    return said;
  }

  /** The weeks that come up short, from the first to the last of them. */
  function leanWeeks(lean, asked, today) {
    if (!lean.length || lean.some(x => x.row !== lean[0].row)) return null;
    const weeks = lean.map(x => x.week).sort(), last = weeks[weeks.length - 1], left = Math.min(...lean.map(x => x.has)), want = Math.max(...lean.map(x => x.promised)), { unit, group } = lean[0].row;
    const varies = { left: lean.some(x => x.has > left + 0.5), want: lean.some(x => x.promised < want - 0.5) };   // half a unit is lost in the rounding of what is said
    return { from: weeks[0] > today ? weeks[0] : today, to: E.d2s(E.addDays(E.s2d(last), 6)), left, want, varies, more: asked.some(w => w > last), unit, group };
  }

  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const dayWords = key => `${MONTHS[+key.slice(5, 7) - 1]} ${+key.slice(8, 10)}`;
  /**
   * crop: its name as it stands in a sentence. next: what goes in the bed, { again, crop, on, ready, sown }, `on` the day it is sown or
   * planted and `ready` its first pick; null where the bed is left open.
   */
  function letter({ crop, on, today, from, none, to, after, next }) {
    const fresh = E.dayDiff(E.s2d(today), E.s2d(on)) < 7, since = key => (key <= today ? 'today' : dayWords(key));
    const stretch = x => (x.from === x.to ? (x.from <= today ? 'today' : `on ${dayWords(x.from)}`) : `from ${since(x.from)}${x.to ? ` to ${dayWords(x.to)}` : none.length > 1 ? ' on' : ''}`);
    const one = none.length === 1, atOnce = one && none[0].from === from;
    const lost = !from ? '' : !none.length ? `there will be less ${stretch({ from, to })}`
      : atOnce ? `there won’t be any ${stretch(none[0])}${after ? `, and less after that until ${dayWords(to)}` : ''}`
      : one && !after ? `there will be less from ${since(from)}, and none ${stretch(none[0])}`
      : `there will be less ${stretch({ from, to })}, with none ${none.map(stretch).join(' or ')}`;
    const does = next && `We’re ${next.sown ? 'sowing' : 'planting'} ${next.again ? 'more' : next.crop} ${next.on <= today ? 'today' : `on ${dayWords(next.on)}`}`;
    // "pick again" is said only where there is a stretch with none that this crop ends
    const then = !next ? '' : next.again && atOnce && !none[0].to ? ` ${does} and should pick again from ${dayWords(next.ready)}.`
      : ` ${does}${next.again ? '' : ' instead'}, ready about ${dayWords(next.ready)}.`;
    return `Our ${crop} failed${fresh ? ' this week' : ''}${lost && `, so ${lost}`}.${then} Sorry for the trouble.`;
  }

  function lessLetter({ crop, on, today, short }) {
    const week = E.dayDiff(E.s2d(today), E.s2d(on)) < 7 ? ' this week' : '', from = short.from <= today ? 'Until' : `From ${dayWords(short.from)} to`;
    return `We lost a bed of ${crop}${week}. ${from} ${dayWords(short.to)} we’ll have less than you asked for.${short.more ? ' After that you should get your full amount.' : ''} Sorry for the trouble.`;
  }

  const listOf = p => (p && p.failed && Array.isArray(p.failed.tell) ? p.failed.tell : []).filter(x => x && x.id && x.name);
  /** The planting with the kitchens to tell on its failure: `told` on those told already, and the words as the grower left them. */
  function keep(p, who, words) {
    if (!p.failed || !who.length) return p;
    return { ...p, failed: { ...p.failed, tell: who.map(k => ({ id: k.id, name: k.name, ...(k.told ? { told: k.told } : {}) })), words: String(words || '') } };
  }
  /** One kitchen told on a day, or with no day not told after all; `words` where they were changed since. */
  function tick(p, id, day, words = p.failed && p.failed.words) {
    if (!listOf(p).some(k => k.id === id)) return p;
    return { ...p, failed: { ...p.failed, words, tell: listOf(p).map(({ told, ...k }) => (k.id === id ? { ...k, ...(day ? { told: day } : {}) } : { ...k, ...(told ? { told } : {}) })) } };
  }
  /** Every kitchen on a failure in the plan: [{ p, id, name, told }], `told` empty for one still to be told. */
  const waiting = plan => plan.plantings.flatMap(p => listOf(p).map(k => ({ p, id: k.id, name: k.name, told: k.told || '' })));

  return { counting, letter, lessLetter, keep, tick, waiting };
});
