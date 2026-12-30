/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* What there is to pick for a day, in the order the gardens are walked (#1379): no screen attached.
 *
 *   LRFHarvestDay.read({ eng, day, today, entries, order, shown, asked, before })
 *       -> { day, today, week: [first, last], lines, ordered, ready }    every line in walking order; ordered: those a kitchen has asked for
 *   LRFHarvestDay.stops(lines, nameOf)      -> [{ n, garden, name, lines }]: the lines of one garden stand together
 *   LRFHarvestDay.from(line)                -> its plantings with something to give, the one that ends first at the head
 *   LRFHarvestDay.fill(line, amount)        -> [{ plantingId, marketable }]   which plantings an amount comes from: the one that ends first, first
 *   LRFHarvestDay.cuts(line)                -> Map of a planting's id to the amount to pick from it now
 *   LRFHarvestDay.partOf(planting, amount)  -> what share of it that is, 0 to 1
 *   LRFHarvestDay.idsOf(id, n), together(line)  -> ids for the harvests one press writes, and the line's last of today, all that its press wrote
 *   LRFHarvestDay.before(days, day, wants)  -> what read() takes as before
 *   LRFHarvestDay.ground(stands, x, day)    -> { rows, feet, done }        a planting's rows, and how far each is picked already
 *   LRFHarvestDay.numbers(beds)             -> beds by their numbers: "12 to 15", "2 and 3", "1, 4 and 6 to 8"
 *   LRFHarvestDay.tidy(n, unit)             -> an estimate as it is said: whole pieces, whole pounds from ten up, half pounds under it
 *
 * day: the day the crops are wanted for; today: the day a picking is recorded on. asked: Map of a product's key (keyOf) to
 * { name, unit, total, need, kitchens: [{ name, amount }] }, in the unit it is sold by, from the approved orders (LRFOrders.wanted); null where no
 * restaurant orders. before: Map of a product's key to the last day it was picked for an earlier delivery of the week: what was left short up to
 * then was left short for that one. order: garden ids as they are walked (LRFPlanShape.harvestOrder).
 *
 * A line is one product of one garden. What is asked is shared over the gardens that have it, as they are walked, by what each has to give this
 * week (js/forecast.js); a garden where the picking was left short passes the rest on to the next that has any. A line with an order is done
 * when nothing of it is needed any more, or when it was left short. One without an order is an estimate, so any whole picking of the day ends it.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./engine.js') : root.LRFEngine, node ? require('./forecast.js') : root.LRFForecast);
  if (node) module.exports = api;
  else root.LRFHarvestDay = api;
})(typeof self !== 'undefined' ? self : this, function (E, F) {
  'use strict';
  const NONE = 1e-6;
  const keyOf = x => [x.cropId, x.unit, ...(x.thing ? [x.thing] : [])].join('|');
  const sum = (list, of) => list.reduce((n, x) => n + of(x), 0);
  const monday = day => E.addDays(day, -((day.getDay() + 6) % 7));
  const round = n => Math.round(n * 1000) / 1000;
  function tidy(n, unit) {
    if (F.counted(unit) || n >= 10) return Math.round(n);
    return n > 0 ? Math.max(0.25, Math.round(n * 2) / 2) : 0;
  }

  /**
   * Is a plant of the crop gone once it is picked? One that gives one head or one stem is, and so is what is dug: a bed of it is cleared from its start,
   * week by week. Any other is picked over from end to end. The plan doesn't say which, so a crop dug or cut by weight goes by its name.
   */
  const DUG = /carrot|\bbeet|radish|turnip|parsnip|rutabaga|potato|onion|scallion|shallot|garlic|leek|celeriac|kohlrabi/;
  const oneEach = crop => (crop.yBasis === 'plant' && crop.yield <= 1 && F.counted(crop.baseUnit)) || DUG.test(`${crop.id} ${crop.name}`.toLowerCase());

  function read({ eng, day, today, entries, order, shown = () => true, asked = null, before = new Map() }) {
    const on = E.s2d(day), from = monday(on), week = [E.d2s(from), E.d2s(E.addDays(from, 6))];
    const model = F.kept(eng, { year: on.getFullYear() }), a = model.index(from), z = a + 6, d = model.index(on);
    const place = new Map(order.map((id, i) => [id, i])), gardenOf = p => (eng.bedOf(p.bedId) || {}).gardenId;
    const picks = new Map();
    for (const h of entries) picks.set(h.plantingId, [...(picks.get(h.plantingId) || []), h]);
    const picked = (list, test) => sum(list.filter(test), h => h.marketable), inWeek = h => h.date >= week[0] && h.date <= week[1];

    /** The plantings of a product that can be picked by that day, each with what it has to give this week and has not given yet. */
    function standing(row) {
      return row.plantings.filter(x => gardenOf(x.p) && place.has(gardenOf(x.p)) && shown(x.p) && x.lo <= d).flatMap(x => {
        const mine = (picks.get(x.p.id) || []).filter(h => keyOf(h) === row.key), once = x.pattern === 'once', window = eng.pickWindows(x.p, x.r).find(([first, last]) => first <= on && last >= on);
        const gives = once ? F.share(x, x.lo, z, true) : F.share(x, a, z, true), left = Math.max(0, gives - picked(mine, once ? () => true : inWeek)), had = mine.some(inWeek);
        const cut = once || oneEach(eng.crop(x.p.cropId)), whole = cut ? F.share(x, x.lo, Infinity, true) : gives, all = cut ? Math.max(left, whole - picked(mine, () => true)) : left;   // where a plant is cut once, what later weeks have stands in the bed too
        const until = window ? window[1] : model.date(x.p1);
        if (until < on && !had) return [];
        return [{ p: x.p, r: x.r, once, cut, bed: eng.bedOf(x.p.bedId), garden: gardenOf(x.p), until, last: E.dayDiff(until, on) <= 0, ripe: left, all, whole, picks: mine }];
      });
    }
    function line(row, garden, all, ask, mark = '') {
      // latest: the last picking for this delivery, by its day; a late one is still picked for after its own
      const theirs = new Set(all.flatMap(x => x.picks)), mine = entries.filter(h => theirs.has(h)), now = mine.filter(h => h.date === today), since = (ask && before.get(row.key)) || '';
      const latest = mine.filter(h => inWeek(h) && h.date > since).sort((x, y) => (x.date === y.date ? 0 : x.date < y.date ? -1 : 1)).pop();
      return { key: `${row.key}@${garden}${mark}`, product: row.key, cropId: row.cropId, thing: row.thing || '', unit: row.unit, group: row.group, name: row.name, garden, plantings: all, ripe: sum(all, x => x.ripe), personal: all.every(x => F.useOf(eng, x.p).personal),
        photo: all.length && all.every(x => x.p.varietyId === all[0].p.varietyId) ? all[0].p.varietyId || '' : '', ask, now, week: picked(mine, inWeek), latest };
    }
    const byGarden = all => [...new Set(all.map(x => x.garden))].sort((g, h) => place.get(g) - place.get(h)).map(g => [g, all.filter(x => x.garden === g)]);

    const lines = [], seen = new Set(), own = new Set();   // own: ordered, and standing in beds for personal use
    /** What is asked of a product, shared over its gardens as they are walked. */
    function shared(row, mine, ask) {
      // what is already picked for it lies with the gardens it came from; the rest is asked where it stands
      let have = Math.max(0, ask.total - ask.need), need = ask.need;
      for (const x of mine) {
        x.have = Math.min(have, x.week);
        have -= x.have;
      }
      mine[0].have += have;
      for (const x of mine) x.left = x.have > NONE && !!x.latest && x.latest.left === true;
      const step = F.counted(row.unit) ? 1 : 0.25, near = ask.total * 0.1;   // a forecast isn't exact to a tenth, so no garden is walked to for the last of an order
      for (const x of mine) {
        x.need = x.left ? 0 : x.ripe > NONE && need - x.ripe <= near ? need : Math.min(need, Math.floor(x.ripe / step + NONE) * step);
        need = round(need - x.need);
      }
      // more than the forecast has is still asked: the bed can hold more than was forecast, and the picker says if it doesn't
      const more = [...mine].reverse().find(x => !x.left && x.ripe > NONE) || mine.find(x => !x.left) || mine[mine.length - 1];
      more.need = round(more.need + need);
      for (const x of mine) Object.assign(x, { have: round(x.have), total: round(x.have + x.need), short: x.left ? x.need : 0, done: x.left || x.need <= NONE });
      const split = mine.filter(x => x.total > NONE || x.now.length);
      for (const x of split) Object.assign(x, { kitchens: ask.kitchens, whole: split.length > 1 ? ask.total : null });
      return split;
    }
    /** What there is of a product nobody has ordered, by the forecast. */
    function forecast(mine) {
      for (const x of mine) {
        const last = x.now[x.now.length - 1];
        x.have = round(picked(x.now, () => true));
        x.total = round(Math.max(tidy(x.ripe + x.have, x.unit), x.have));
        x.left = !!last && last.left === true;
        x.done = x.left || (x.have > 0 && (!last.part || x.total - x.have <= NONE));
        Object.assign(x, { need: x.done ? 0 : round(x.total - x.have), short: 0, kitchens: [], whole: null });
        if (x.done) x.total = x.have;
      }
      return mine.filter(x => x.total > NONE);
    }
    for (const row of model.rows) {
      const ask = asked ? asked.get(row.key) : null;
      if (row.group === 'micro' && !ask) continue;   // trays are cut to orders
      // an order is filled from what is grown to sell; what is grown for the farm's own table is a line of its own
      const all = standing(row), sold = ask ? all.filter(x => !F.useOf(eng, x.p).personal) : [], rest = sold.length ? all.filter(x => !sold.includes(x)) : all;
      if (sold.length) {
        seen.add(row.key);
        lines.push(...shared(row, byGarden(sold).map(([garden, list]) => line(row, garden, list, ask)), ask));
      }
      lines.push(...forecast(byGarden(rest).map(([garden, list]) => line(row, garden, list, null, ask ? '+' : ''))));
      if (ask && rest.length) own.add(row.key);
    }
    // what was ordered and stands in no bed on that day still has to be seen
    for (const [key, ask] of asked || []) {
      if (seen.has(key)) continue;
      const [cropId, unit, thing = ''] = key.split('|');
      lines.push({ key: `${key}@`, product: key, cropId, unit, thing, group: 'produce', name: ask.name, garden: null, own: own.has(key), plantings: [], ripe: 0, photo: '', ask, now: [], week: 0, latest: null, left: false, short: 0,
        have: round(ask.total - ask.need), need: round(ask.need), total: round(ask.total), done: ask.need <= NONE, kitchens: ask.kitchens, whole: null });
    }
    const number = new Intl.Collator('en', { numeric: true }).compare, first = x => (x.plantings.length ? x.plantings.map(p => String(p.bed.bed)).sort(number)[0] : '');
    const at = x => (x.garden === null ? Infinity : place.get(x.garden)), ends = x => Math.min(...x.plantings.map(p => +p.until));
    lines.sort((x, y) => (at(x) === at(y) ? 0 : at(x) - at(y)) || number(first(x), first(y)) || ends(x) - ends(y) || x.name.localeCompare(y.name));
    return { day, today, week, lines, ordered: lines.filter(x => x.ask), ready: lines };
  }
  /** Lines as stops: the lines of one garden together, numbered as they are walked. */
  function stops(lines, nameOf) {
    const out = [];
    for (const x of lines) {
      const last = out[out.length - 1];
      if (last && last.garden === x.garden) last.lines.push(x);
      else out.push({ n: out.length + 1, garden: x.garden, name: x.garden === null ? '' : nameOf(x.garden), lines: [x] });
    }
    return out;
  }

  const ORDER = (x, y) => +x.until - +y.until;
  /** Whether a spray still holds the bed of a planting. */
  const shut = (line, x) => !!line.waits && line.waits.shut.has(x.bed.id);
  /**
   * The plantings of a line with something to give, the one that ends first at the head. A bed that a spray still holds (line.waits.shut, js/pestsay.js)
   * comes after the others, so that nobody is started in it and no amount is written to it while another bed can give.
   */
  function from(line) {
    const ripe = line.plantings.filter(x => x.ripe > NONE);
    return (ripe.length ? ripe : line.plantings).slice().sort((x, y) => shut(line, x) - shut(line, y) || ORDER(x, y));
  }
  /** Which plantings an amount comes from: each gives what it is forecast to have, the one that ends first to begin with, and what is over goes to the one that has the most. */
  function fill(line, amount) {
    const all = from(line), open = all.filter(x => !shut(line, x) && x.ripe > NONE), list = open.length ? open : all, step = F.counted(line.unit) ? 1 : 0.25, given = new Map();
    let left = amount;
    for (const x of list) {
      const n = Math.min(left, Math.floor(x.ripe / step + NONE) * step);
      if (n > NONE) given.set(x, n);
      left = round(left - Math.max(0, n));
    }
    if (left > NONE && list.length) {
      const most = [...given].sort((x, y) => y[1] - x[1])[0], to = most ? most[0] : list[0];
      given.set(to, round((given.get(to) || 0) + left));
    }
    return [...given].map(([x, n]) => ({ plantingId: x.p.id, marketable: round(n) }));
  }
  /** What is asked of a line now, by its plantings' ids. */
  const cuts = line => new Map(line.need > NONE ? fill(line, line.need).map(e => [e.plantingId, e.marketable]) : []);
  /** What share an amount is of all that stands in a planting; of: another whole to measure it by. */
  const partOf = (x, n, of = x.all) => Math.min(1, n / Math.max(of, n, NONE));
  /** Ids for the harvests that one press writes, one for each planting: they share a stem, so that Take back knows them. */
  const idsOf = (id, n) => (n === 1 ? [id] : Array.from({ length: n }, (_, i) => `${id}~${i + 1}`));
  const stem = h => h.rec || h.id.replace(/~\d+$/, '');   // a helper's record of one press names all it wrote
  /** The line's last picking of today: every harvest its press wrote. */
  const together = line => line.now.filter(h => stem(h) === stem(line.now[line.now.length - 1]));
  /**
   * Until which day a product was picked for an earlier delivery of the same week, as read() takes it: the delivery's own day, or the day a late one
   * left the farm. days: LRFOrders.deliveryDays; wants(day): what is asked for that day, by product.
   */
  function before(days, day, wants) {
    const out = new Map(), first = E.d2s(monday(E.s2d(day)));
    for (const d of days.filter(d => d.day >= first && d.day < day)) {
      const until = d.orders.reduce((last, o) => (o.dispatchedAt ? [last, E.d2s(new Date(o.dispatchedAt))].sort().pop() : last), d.day);
      for (const key of wants(d.day).keys()) out.set(key, [out.get(key) || '', until].sort().pop());
    }
    return out;
  }
  /**
   * A planting's rows and how far along each it is picked already: { rows, feet, done: [feet, a row] }. A plant cut once leaves bare ground, so every
   * picking counts, and one that doesn't say which rows it came from is taken from where the last one ended; of a crop that is picked again and again
   * only the day's own rows do. Null where it stands in no rows (stands: LRFApp.harvestRows).
   */
  function ground(stands, x, day) {
    if (!stands) return null;
    const done = Array.from({ length: stands.rows }, () => 0);
    const unsaid = x.cut ? sum(x.picks.filter(h => !Array.isArray(h.part)), h => h.marketable) : 0;
    for (const h of x.picks) {
      if (!Array.isArray(h.part) || (!x.cut && h.date !== day)) continue;
      for (const { row, to } of h.part) if (row >= 1 && row <= stands.rows) done[row - 1] = Math.max(done[row - 1], to);
    }
    const more = unsaid > 0 ? Math.round(partOf(x, unsaid, x.whole) * stands.feet) : 0;
    return { ...stands, done: done.map(d => Math.min(stands.feet, d + more)) };
  }

  /** Beds by their numbers, or by their names where they have those. */
  function numbers(beds) {
    const out = [], sorted = [...new Set(beds.map(b => String(b.bed || '').replace(/\s*\(\d{4}\)$/, '')).filter(Boolean))].sort(new Intl.Collator('en', { numeric: true }).compare);
    for (const word of sorted) {
      const last = out[out.length - 1];
      if (last && +word === last.to + 1) last.to = +word;
      else out.push({ from: word, to: +word });
    }
    const words = out.flatMap(({ from, to }) => (to > +from + 1 ? [`${from} to ${to}`] : to > +from ? [from, String(to)] : [from]));
    return words.length > 2 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : words.join(' and ');
  }

  return { read, before, stops, from, fill, cuts, partOf, idsOf, together, ground, numbers, tidy, keyOf };
});
