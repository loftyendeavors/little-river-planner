/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The year as a walk (js/yearwalk.js): the days of a plan worth a stop, and what one week holds. Nothing is worked out twice: amounts and
 * dollars are the Forecast's (js/forecast.js), jobs and their days are the week's (js/week.js), frost is the farm's own dates (js/engine.js).
 * Here is only the choice of days, so the walk follows every change to the plan.
 *
 *   LRFYearStops.read(engine, place)      -> { year, days, hill, total, stops, turns, date(i), day(i), week(i) }
 *     place     where the farm is (settings.place) or null: wildlife is told of only near where it was watched
 *     hill      for every day, what its week's harvest sells for; with no prices, how many crops are picked
 *     stops     [{ i, when, kind, title, say }] in the order of the year, at most MOST and the wildlife, NEAR days apart
 *     turns     the first day of each picture: winter, spring, summer, fall, winter
 *     week(i)   the Monday to Sunday that holds a day: { from, to, crops, worth, jobs, n }, the most dollars first; n: how many jobs
 *
 * A day is its number in the year, January 1 being 0. No page and no picture in this file; it runs in Node too.
 */
(function (root, factory) {
  const node = typeof module === 'object' && module.exports;
  const api = factory(node ? require('./engine.js') : root.LRFEngine, node ? require('./forecast.js') : root.LRFForecast, node ? require('./week.js') : root.LRFWeek);
  if (node) module.exports = api;
  else root.LRFYearStops = api;
})(typeof self !== 'undefined' ? self : this, function (E, F, W) {
  'use strict';
  const MOST = 14, NEAR = 3;       // more stops than this and the walk is a list; closer than this and one hides the other
  const APART = 6;                 // a first picking is one of several: it stands further from its neighbors, or is left to the week's own list
  const SLACK = 6;                 // days an arrival may stand from its own, which is only known to the week, so that a day of the plan's keeps its place
  const FIRSTS = 4;                // the crops that earn the most each have their first picking
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  /** Wildlife as a grower on that shore sees it arrive: `when` is what is said, `month` and `day` where it stands. Another shore gets a list of its own. */
  const NEARBY = [{ name: 'Cape Cod', lat: 41.75, lon: -70.2, km: 70, seen: [
    // https://www.fws.gov/story/2022-04/birds-eye-view-cape-cod-ospreys
    { month: 3, day: 25, when: 'Late March', kind: 'osprey', title: 'The ospreys are back', say: 'They come home from South America, usually in late March.' },
    // https://onthewater.com/whats-biting-in-may-on-cape-cod
    { month: 5, day: 23, when: 'Late May', kind: 'bass', title: 'Striped bass are in', say: 'Fishing for them is good by Memorial Day, most years.' },
    // https://onthewater.com/the-bluefin-tuna-calendar
    { month: 6, day: 16, when: 'Mid June', kind: 'tuna', title: 'The tuna arrive', say: 'Bluefin come in to feed around the middle of June, and most stay until late October.' },
  ] }];

  // ── words ──
  // things that are one word however many there are: "First kale", not "First kales"
  const MASS = /(kale|lettuce|basil|parsley|garlic|fennel|choy|spinach|arugula|celery|chard|cilantro|dill|broccoli|cauliflower|cabbage|mint|corn|cress|radicchio|escarole|endive|mustard|mizuna|tatsoi|sage|thyme|oregano|rosemary|rhubarb|asparagus|okra|kohlrabi|squash|mix|greens?)$/i;
  const single = word => word.replace(/oes$/i, 'o').replace(/ies$/i, 'y').replace(/([^s])s$/i, '$1');
  const plural = word => (MASS.test(word) || /s$/i.test(word) ? word : /(tomat|potat)o$/i.test(word) ? `${word}es` : /[^aeiou]y$/i.test(word) ? `${word.slice(0, -1)}ies` : /(ch|sh|x)$/i.test(word) ? `${word}es` : `${word}s`);
  /** "Tomato (Cherry)" and "Tomatoes (Grape)" are one thing to a grower who waits for the first of them. */
  const plain = name => plural(single(W.cropName(name))).toLowerCase();
  const listed = names => {
    const all = [...new Set(names)], few = all.length > 3 ? [...all.slice(0, 2), `${all.length - 2} more`] : all;
    return few.length < 2 ? few.join('') : `${few.slice(0, -1).join(', ')} and ${few.at(-1)}`;
  };
  const start = text => text.charAt(0).toUpperCase() + text.slice(1);
  const many = (n, one, more = `${one}s`) => `${n.toLocaleString('en-US')} ${n === 1 ? one : more}`;

  const near = (a, b) => {   // kilometers, near enough for "is this the same shore"
    const north = (a.lat - b.lat) * 111, east = (a.lon - b.lon) * 111 * Math.cos(b.lat * Math.PI / 180);
    return Math.hypot(north, east);
  };
  const top = list => list.reduce((best, x, i) => (x > list[best] ? i : best), 0);

  function read(eng, place = null) {
    const model = F.kept(eng, { use: 'commercial' }), { year, days } = model, at = d => model.index(d), inYear = i => i >= 0 && i < days;
    const day = i => `${MONTHS[model.date(i).getMonth()]} ${model.date(i).getDate()}`;
    const worth = new Float64Array(days), crops = new Float64Array(days);
    for (const row of model.rows) for (let i = 0; i < days; i++) {
      worth[i] += row.value[i];
      if (row.picked[i] > 0) crops[i] += 1;
    }
    const total = worth.reduce((n, x) => n + x, 0);
    const monday = i => i - (model.date(i).getDay() + 6) % 7;
    const over = (list, i) => F.sum(list, monday(i), monday(i) + 6);
    const hill = Float64Array.from(worth, (_, i) => (total > 0 ? over(worth, i) : crops[i]));

    // every planting in the ground this year, with the days of its jobs: the day it was done where it is written down, or else the plan's
    const rows = [];
    for (const p of eng.plan.plantings || []) {
      const r = eng.calc(p);
      if (!r || eng.offGround(p, r) || eng.failedOn(p)) continue;
      const jobs = W.steps(eng, p).filter(st => !st.skipped && !st.passed).map(st => ({ kind: st.kind, i: at(st.done ? E.s2d(st.done) : st.planned) }));
      rows.push({ p, r, jobs, name: plain(r.c.name), field: at(r.field), garden: r.g, inside: r.g.type !== 'field', micro: !!r.c.micro });
    }
    const jobOf = (x, kind) => x.jobs.find(j => j.kind === kind)?.i;
    /** What one week holds. crops: what there is to sell, the most dollars first; jobs: how many of each kind, in the order they are done. */
    function week(i) {
      const from = monday(i), to = from + 6, list = F.available(model, from, to).sort((a, b) => b.worth - a.worth || b.qty - a.qty);
      const jobs = W.ORDER.map(kind => {
        const of = rows.filter(x => x.jobs.some(j => j.kind === kind && j.i >= from && j.i <= to));
        return { kind, n: of.length, names: listed(of.map(x => x.name)) };
      }).filter(j => j.n);
      return { from, to, crops: list.map(({ row, qty, worth: sold }) => ({ cropId: row.cropId, key: row.key, name: row.name, amount: F.amount(qty, row.unit, row.group), worth: sold })), worth: over(worth, i), jobs, n: jobs.reduce((n, j) => n + j.n, 0) };
    }

    // ── the days worth a stop, each with how much it deserves one ──
    const found = [];
    const add = (i, kind, title, say, want, when = '') => {
      if (Number.isFinite(i) && inYear(i)) found.push({ i, when: when || day(i), slack: when ? SLACK : 0, kind, title, say, want });
    };
    const earliest = (list, of) => list.reduce((best, x) => (inYear(of(x)) && (best === null || of(x) < best) ? of(x) : best), null);
    const seeds = rows.filter(x => !x.micro && inYear(jobOf(x, 'sow'))), sown = earliest(seeds, x => jobOf(x, 'sow'));
    if (sown !== null) add(sown, 'seed', 'First seeds', `${start(listed(seeds.filter(x => jobOf(x, 'sow') === sown).map(x => x.name)))} to sow.`, 9);
    const set = x => jobOf(x, 'field') ?? x.field, planted = rows.filter(x => !x.micro && x.p.established !== true && inYear(set(x)));
    const houses = planted.filter(x => x.garden.type === 'greenhouse'), house = earliest(houses, set);
    if (house !== null) {
      const first = houses.filter(x => set(x) === house);
      // a name such as House A isn't broken between its two words
      add(house, 'house', `${first[0].garden.name.replace(/ (\S{1,2})$/, '\u00a0$1')} is planted`, `${start(listed(first.map(x => x.name)))}, under cover.`, 8);
    }
    const outside = planted.filter(x => !x.inside), out = earliest(outside, set);
    if (out !== null) {
      const first = outside.filter(x => set(x) === out);
      add(out, 'field', 'First bed outside', `${start(listed(first.map(x => x.name)))} in ${first[0].garden.name}.`, 6);
    }
    const frost = eng.frostDates(year), known = E.validDate(frost.last) && E.validDate(frost.first) && frost.last < frost.first;
    if (known) {
      add(at(frost.last), 'thaw', 'Last frost, usually', 'The farm’s own date for the last freezing night of spring.', 7);
      add(at(frost.first), 'frost', 'First frost, usually', 'The farm’s own date for the first freezing night of fall.', 8.6);
    }
    // the first of what earns the most; flowers and microgreens each stand for all their kinds
    const kinds = new Map();
    for (const row of model.rows) {
      const i = row.picked.findIndex(x => x > 0);
      if (i < 0) continue;
      const name = row.group === 'flower' ? 'flowers' : row.group === 'micro' ? 'microgreens' : plain(row.name), was = kinds.get(name) || { name, group: row.group, i, worth: 0, of: [] };
      was.worth += row.worth;
      was.i = Math.min(was.i, i);
      was.of.push({ i, name: row.name });
      kinds.set(name, was);
    }
    const best = [...kinds.values()].filter(k => k.i > 0).sort((a, b) => b.worth - a.worth), soonest = best.filter(k => k.group === 'produce').sort((a, b) => a.i - b.i)[0];
    for (const k of new Set([...best.slice(0, FIRSTS), ...(soonest ? [soonest] : [])])) {
      const rank = best.indexOf(k), left = model.rows.filter(row => k.of.some(x => x.name === row.name)).reduce((n, row) => Math.max(n, row.picked.findLastIndex(x => x > 0)), 0);
      add(k.i, 'pick', `First ${k.name}`, `Picked until ${day(left)}.`, k === soonest ? 8.2 : 7.8 - rank * 0.7);
    }
    const south = place && place.lat < 0;   // the longest day is in December south of the equator
    add(at(new Date(year, south ? 11 : 5, 21)), 'sun', 'The longest day', 'From here every day is a little shorter.', 4.4);
    add(at(new Date(year, south ? 5 : 11, 21)), 'dark', 'The shortest day', 'From here every day is a little longer.', 7.3);
    if (total > 0) {
      const peak = top(hill), high = week(peak);
      add(monday(peak) + 3, 'best', 'Best week of picking', `${start(listed(high.crops.slice(0, 3).map(x => plain(x.name))))} lead it.`, 8.8);
      let sum = 0;
      const half = worth.findIndex(x => (sum += x) >= total / 2);
      add(half, 'half', 'Half the harvest is in', 'As much is still to come.', 8.1);
    }
    const work = Float64Array.from(worth, () => 0);
    for (const x of rows) for (const j of x.jobs) if (inYear(j.i)) work[j.i] += 1;
    const load = work.map((_, i) => over(work, i)), busy = top(load);
    if (load[busy] > 0) add(monday(busy) + 3, 'busy', 'Busiest week of work', `${many(Math.round(load[busy]), 'job')}, sowing to clearing.`, 5.4);
    const ends = model.rows.flatMap(row => row.plantings).filter(x => (eng.gardenOf(eng.bedOf(x.p.bedId)) || {}).type === 'field'), last = ends.reduce((n, x) => Math.max(n, x.p1), -1);
    if (last > 0 && last < days - 1) add(last, 'last', 'Last pick outside', `${start(listed(ends.filter(x => x.p1 === last).map(x => plain(x.r.c.name))))}.`, 7.2);
    const shore = place && NEARBY.find(x => near(place, x) <= x.km);
    if (shore) for (const x of shore.seen) add(at(new Date(year, x.month - 1, x.day)), x.kind, x.title, x.say, 8.3, x.when);

    const kept = [];
    for (const x of found.sort((a, b) => a.slack - b.slack || b.want - a.want)) {
      const free = i => kept.every(k => Math.abs(k.i - i) >= (x.kind === 'pick' && k.kind === 'pick' ? APART : NEAR));
      let i = x.i;
      for (let by = 1; by <= x.slack && !free(i); by++) i = free(x.i - by) ? x.i - by : x.i + by;
      if (free(i) && (x.slack || kept.length < MOST)) kept.push({ ...x, i });
    }
    kept.sort((a, b) => a.i - b.i);
    // spring and fall follow the farm's own frost, but the snow is off the ground by the first day of spring; summer begins
    // with June, when the houses are being picked
    const mid = (i, lo, hi) => Math.min(hi, Math.max(lo, i));
    const turns = [0, mid(known ? at(frost.last) - 44 : 78, 60, 78), 151, mid(known ? at(frost.first) - 24 : 270, 245, 300), 334];
    return { year, days, hill, total, stops: kept, turns, date: model.date, index: at, day, week, model };
  }
  return { read, plain, plural, NEARBY, MOST, NEAR };
});
