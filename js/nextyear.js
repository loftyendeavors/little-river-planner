/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* How many beds of each crop to plant next year (#1762), from what was picked, what sold and what kitchens asked for. Rules only: it changes
 * nothing. js/nextyearpage.js draws it.
 *
 * Picked is the marketable amount in the harvest records of what is grown to sell, by bed and week. Sold is the invoice lines (js/sales.js).
 * Asked for is what kitchens wanted of a week beside what there was to sell (js/asklog.js).
 *
 * Books say which crop was sold and never from which bed. So each week's sales are taken from what was picked by then and still kept, the
 * oldest first. A bed is one too many where the other beds could have filled nearly all of its sales; another bed is wanted where kitchens
 * would have taken at least half of it. Of two beds picked in the same week either could be the one, so the grower can press another.
 *
 * The answers wait in settings.nextBeds, { year, set: [{ key, beds, out: [planting ids], add: [{ from, to }] }] }, for whoever makes the next
 * year's plan: `year` is the season they were read from, `beds` how many it had, `from` and `to` the first and last day an added bed would
 * have been picked in that season. No planting moves by them. A crop kept as it was has neither out nor add.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const F = node ? require('./forecast.js') : root.LRFForecast;
  const Picked = node ? require('./picked.js') : root.LRFPicked;
  const Asks = node ? require('./asklog.js') : root.LRFAskLog;
  const Keeping = node ? require('./keeping.js') : root.LRFKeeping;
  const HEARD = 2 / 3;   // with a smaller share of its harvest written down, a crop is not judged (as js/ownyields.js)
  const LOSS = 0.15;     // a bed is too many when leaving it out loses less than this share of it in sales
  const WORTH = 0.5;     // and another is wanted when kitchens would have taken this share of it
  const REACH = 4;       // weeks before the crop's first picking, or after the start of its last, that another bed is tried in
  const EPS = 1e-6;

  const total = (list, of) => list.reduce((n, x) => n + of(x), 0);
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const isDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && E.validDate(E.s2d(s)) && E.d2s(E.s2d(s)) === s;
  const put = (map, key, n) => map.set(key, (map.get(key) || 0) + n);
  const inOrder = map => [...map].sort((a, b) => a[0] - b[0]);
  const failed = p => !!(p.failed && p.failed.on) || !!(p.workflow && p.workflow.outcome === 'failed');

  /**
   * What of `wants` can be filled from `lots`, both week -> amount: a week is filled from what was picked in it and in the `keep` weeks before,
   * the oldest first. Gives { n, left, open }: how much in all, and what stays of each lot and of each want.
   */
  function fill(lots, wants, keep) {
    const left = new Map(lots), open = new Map(wants), stock = inOrder(lots).map(([week]) => week);
    let n = 0;
    for (const [week, want] of inOrder(wants)) {
      let need = want;
      for (const at of stock) {
        if (at > week || need <= EPS) break;
        if (at < week - keep) continue;
        const take = Math.min(left.get(at), need);
        left.set(at, left.get(at) - take);
        need -= take;
        n += take;
      }
      open.set(week, need);
    }
    return { n, left, open };
  }
  const added = list => {
    const out = new Map();
    for (const weeks of list) for (const [week, n] of weeks) put(out, week, n);
    return out;
  };

  /**
   * The beds the season could have done without: [bed, …]. One goes at a time, the one whose sales the others fill best, until the next would
   * lose sales. Among beds that could all go, the small ones first or the large ones first: whichever leaves less unsold, and then the fewer beds.
   */
  function tooMany(beds, rest, sales, keep) {
    const filled = list => fill(added([...list.map(b => b.weeks), rest]), sales, keep).n, all = filled(beds);
    const tries = [1, -1].map(way => {
      const out = [];
      let stay = beds.filter(b => b.amount > EPS), sold = all;
      while (stay.length) {
        const free = stay.map(b => ({ b, sold: filled(stay.filter(x => x !== b)) })).filter(x => sold - x.sold <= LOSS * x.b.amount + EPS);
        if (!free.length) break;
        const share = x => Math.round(100 * (sold - x.sold) / x.b.amount);
        free.sort((x, y) => share(x) - share(y) || way * (x.b.amount - y.b.amount) || (x.b.from < y.b.from ? 1 : -1));
        out.push(free[0].b);
        stay = stay.filter(b => b !== free[0].b);
        sold = free[0].sold;
      }
      return { out, spared: total(out, b => b.amount) - (all - sold) };
    });
    const [small, large] = tries, best = Math.abs(small.spared - large.spared) > EPS ? (small.spared > large.spared ? small : large) : small.out.length <= large.out.length ? small : large;
    return beds.filter(b => best.out.includes(b));
  }
  /**
   * The beds kitchens would have taken: [{ start, weeks }], `start` the week of the first picking. Each is as large as the crop's average bed
   * (`amount`, over `span` weeks) and goes where the most of it was asked for, as late as it can: what is picked in the week itself is freshest.
   */
  function tooFew(short, { amount, span, keep, first, last }) {
    const out = [];
    let open = short;
    while (amount > EPS && out.length < 40) {
      let best = null;
      for (let start = first; start <= last; start++) {
        const weeks = new Map(Array.from({ length: span }, (_, i) => [start + i, amount / span])), got = fill(weeks, open, keep);
        if (!best || got.n > best.got.n - EPS) best = { start, weeks, got };
      }
      if (!best || best.got.n < WORTH * amount - EPS) break;
      out.push({ start: best.start, weeks: best.weeks });
      open = best.got.open;
    }
    return out.sort((a, b) => a.start - b.start);
  }

  /**
   * The season read. model: the commercial forecast of the year. entries: the harvest records. sales: the sale records. book: the water and feed
   * book, which holds what kitchens asked for. today: 'YYYY-MM-DD'. settle: keys of crops the grower counts as sold out before their time.
   * elsewhere: what was picked for sale on a part of the farm that is switched off. No bed there is asked about, but it was there to sell.
   *
   * Gives { year, rows, later, unread, sales, asked, week }:
   *   rows     the crops that can be settled: { key, cropId, name, unit, group, color, price, beds, rest, picked, size, sold, over, unsold, none, out, add, short, more, each }
   *              beds: [{ ids, bedId, amount, told, from, to, weeks, months }], `told` whether a picking was written down; weeks: week number -> amount, months: 0 to 11 -> amount
   *              rest: { weeks, months }, what came from no bed that can be left out: towers, crates, a planting that failed, a part that is switched off
   *              size: what a bed of it gave, on average
   *              sold: null where no sale is known; over: sold and never written down as picked; none: no invoice names the crop
   *              out: the beds of `beds` that didn't sell; add: [{ from, to, amount, weeks, months }], the beds asked for; short: week number -> amount asked for and not there
   *              more: a kitchen wanted more without saying how much; each: what a bed brought, in dollars, by its share of the picking
   *   later    the crops still picked or sold: { key, …, day, picking }, the first day they can be settled first
   *   unread   those that can't be: { key, …, why }: 'few' too little written down, 'split' sold as more than one product, 'unit' sold by another unit too, 'place' only in towers or crates,
   *              'books' picked and gone before the first sale the planner knows of
   *   sales, asked   whether any sale of the season is known, and any week of asks;  held: invoice lines that name no crop
   *   week     week number -> its Monday
   */
  function read(model, eng, { entries = [], elsewhere = [], sales = [], book = null, today, settle = new Set() }) {
    const start = `${model.year}-01-01`, end = `${model.year}-12-31`, inYear = x => !!x && x.date >= start && x.date <= end, zero = F.monday(E.s2d(start));
    const at = iso => Math.round(E.dayDiff(F.monday(E.s2d(iso)), zero) / 7), week = n => E.d2s(E.addDays(zero, 7 * n));
    const picks = new Map(), sold = new Map(), asks = Asks.read(book).filter(rec => rec.week >= week(0) && rec.week <= end);
    // the pickings and sales of the years on either side, which the sales of this one's first and last weeks may belong to
    const lots = { before: new Map(), after: new Map() }, sides = { before: new Map(), after: new Map() }, side = date => (date < start ? 'before' : 'after');
    const near = (map, key) => map.get(key) || map.set(key, new Map()).get(key);
    const take = (x, id) => {
      if (!x || x.date > today || x.thing || !(+x.marketable >= 0)) return;
      const key = x.cropId + '|' + x.unit;
      if (!inYear(x)) return void put(near(lots[side(x.date)], key), at(x.date), +x.marketable);
      const of = near(picks, key), one = of.get(id) || of.set(id, { from: x.date, to: x.date, weeks: new Map(), months: new Map() }).get(id);
      if (x.date < one.from) one.from = x.date;
      if (x.date > one.to) one.to = x.date;
      put(one.weeks, at(x.date), +x.marketable);
      put(one.months, E.s2d(x.date).getMonth(), +x.marketable);
    };
    for (const x of entries) if (F.pickUse(eng, x) === 'commercial') take(x, x.plantingId);
    for (const x of elsewhere) take(x, 'elsewhere ' + x.plantingId);
    // what was stored is sold into the next year too, so a sale after December 31 counts as long as the crop keeps
    const lines = sales.filter(x => x && !x.gone && !x.held && x.product && isDay(x.date) && x.amount > 0), placed = lines.filter(x => x.date >= start);
    for (const x of lines) {
      if (!inYear(x)) put(near(sides[side(x.date)], x.product), at(x.date), +x.amount);
      if (x.date < start) continue;
      const of = sold.get(x.product) || sold.set(x.product, { weeks: new Map(), worth: new Map(), all: new Map(), crop: x.cropId }).get(x.product);
      if (inYear(x)) put(of.weeks, at(x.date), +x.amount);
      put(of.all, at(x.date), +x.amount);
      put(of.worth, at(x.date), x.amount * (x.price || 0));
    }
    const known = placed.some(x => x.date <= end), since = known ? Math.min(...placed.map(x => at(x.date))) : 0, rows = [], later = [], unread = [];
    const whole = asks.length && (eng.plan.plantings || []).some(failed) ? unfailed(model, eng) : model;

    for (const row of model.rows) {
      // a crop grown only for its other products has a row for each, and is named once
      if (row.group === 'micro' || !(row.pickedTotal > EPS) || (row.thing && model.rows.some(y => y.cropId === row.cropId && y.pickedTotal > EPS && (!y.thing || y.key < row.key)))) continue;
      const { key, cropId, name, unit, group, color } = row, base = { key, cropId, name, unit, group, color };
      const stands = x => x.p.established === true || !!(x.r.c && eng.isPerennial(x.r.c)), inBed = row.plantings.filter(x => eng.spaceKind(eng.bedOf(x.p.bedId)) === 'bed' && !failed(x.p));
      if (row.plantings.every(stands)) continue;   // it stands for years: how many beds of it is no question of one season
      const own = picks.get(key) || new Map(), keep = Math.ceil(Keeping.daysOf(eng, cropId) / 7);
      const ends = row.plantings.filter(x => !failed(x.p)).map(x => E.d2s(x.to || x.r.last)).concat([...own.values()].map(x => x.to)).sort().pop() || start, last = ends > end ? end : ends;
      const day = week(at(last) + keep + 1);
      if (last >= today || (today < day && !settle.has(key))) {
        later.push({ ...base, day, picking: last >= today });
        continue;
      }
      if (row.thing || row.plantings.some(x => (eng.soldOf(x.p, x.r, eng.yieldOf(x.p, x.r)) || []).length > 1)) {
        unread.push({ ...base, why: 'split' });
        continue;
      }
      if (!inBed.length) {
        unread.push({ ...base, why: 'place' });
        continue;
      }
      if (!written(model, row, new Map(row.plantings.filter(x => own.has(x.p.id)).map(x => [x.p.id, own.get(x.p.id)])))) {
        unread.push({ ...base, why: 'few' });
        continue;
      }
      const sale = sold.get(key);
      if ([...sold].some(([other, x]) => other !== key && x.crop === cropId && other.split('|').length === 2 && [...x.all.keys()].some(w => w <= at(last) + keep) && !model.rows.some(y => y.key === other))) {
        unread.push({ ...base, why: 'unit' });
        continue;
      }
      // what was picked and gone before the books were first read may well have sold
      const unseen = known ? total([...own.values()].flatMap(x => [...x.weeks]), ([w, n]) => (w + keep < since ? n : 0)) : 0;
      if (unseen > LOSS * total([...own.values()].flatMap(x => [...x.weeks]), ([, n]) => n) + EPS) {
        unread.push({ ...base, why: 'books' });
        continue;
      }
      // two varieties set in one bed on one day are one bed of the crop
      const beds = new Map(), mine = new Set();
      for (const x of inBed.filter(y => !stands(y))) {
        const id = x.p.bedId + '|' + x.p.date, rec = own.get(x.p.id), bed = beds.get(id) || beds.set(id, { ids: [], bedId: x.p.bedId, amount: 0, told: false, from: '', to: '', weeks: new Map(), months: new Map() }).get(id);
        const from = rec ? rec.from : E.d2s(x.from || x.r.first), to = rec ? rec.to : E.d2s(x.to || x.r.last);
        bed.ids.push(x.p.id);
        mine.add(x.p.id);
        if (rec && !bed.told) Object.assign(bed, { told: true, from: '', to: '' });
        if (rec) for (const [w, n] of rec.weeks) {
          put(bed.weeks, w, n);
          bed.amount += n;
        }
        if (rec) for (const [m, n] of rec.months) put(bed.months, m, n);
        if (!rec && bed.told) continue;
        bed.from = !bed.from || from < bed.from ? from : bed.from;
        bed.to = !bed.to || to > bed.to ? to : bed.to;
      }
      const list = [...beds.values()].sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
      const others = [...own].filter(([id]) => !mine.has(id)).map(([, x]) => x), rest = { weeks: added(others.map(x => x.weeks)), months: added(others.map(x => x.months)) }, all = added([...list.map(b => b.weeks), rest.weeks]), picked = total([...all.values()], n => n);
      const first = Math.min(...all.keys()), reach = ([w]) => w >= first && w <= at(last) + keep, price = row.total > EPS ? row.worth / row.total : 0;
      // the sales that this year's picking may have filled: not those that what was left of last year's could, nor those that next year's own picking could
      const old = fill(lots.before.get(key) || [], sides.before.get(key) || [], keep).left, mineToFill = fill(sides.before.size ? old : [], sale ? sale.weeks : [], keep).open;
      const wants = new Map([...added([mineToFill, fill(lots.after.get(key) || [], sides.after.get(key) || [], keep).open])].filter(reach)), got = fill(all, wants, keep);
      const told = list.filter(b => b.amount > EPS), out = known ? tooMany(told, rest.weeks, wants, keep) : [];

      // what there was in a week: what the plan had to sell when the asks were read, the plan as it is now with its failed beds in it, or what was picked if that was more
      const short = new Map(), full = whole.rows.find(r => r.key === key) || row, seen = weekly(whole, full, at, week);
      let more = false;
      for (const rec of asks) {
        const said = rec.rows[key], w = at(rec.week);
        if (!said || said.have == null) continue;
        const gap = said.asked - Math.max(said.have, seen(rec.week), all.get(w) || 0);
        if (gap > EPS) short.set(w, gap);
        if (gap > -EPS && Object.values(isObj(said.who) ? said.who : {}).some(x => x && x.more)) more = true;
      }
      const spans = told.map(b => at(b.to) - at(b.from) + 1).sort((a, b) => a - b), starts = told.map(b => at(b.from)), amount = told.length ? total(told, b => b.amount) / told.length : 0;
      const wanted = short.size && told.length ? tooFew(short, { amount, span: spans[spans.length >> 1], keep, first: Math.max(0, Math.min(...starts) - REACH), last: Math.min(at(end), Math.max(...starts) + REACH) }) : [];
      const add = wanted.map(x => ({ from: week(x.start), to: [E.d2s(E.addDays(E.s2d(week(x.start)), 7 * x.weeks.size - 1)), end].sort()[0], weeks: x.weeks, months: monthsOf(model.year, week, x.weeks), amount }));
      const paid = sale ? [sale.all, sale.worth].map(map => total([...map].filter(reach), ([, n]) => n)) : [0, 0];
      const worth = known ? (paid[0] ? got.n * paid[1] / paid[0] : 0) : picked * price;
      rows.push({ ...base, price, beds: list, rest, picked, size: amount, sold: known ? got.n : null, over: known ? Math.max(0, total([...wants.values()], n => n) - got.n) : 0, unsold: known ? picked - got.n : 0, none: known && !sale, out, add, short, more, each: list.length ? worth * total(list, b => b.amount) / picked / list.length : 0 });
    }
    const size = x => total(x.out, b => b.amount) * x.price + total(x.add, b => b.amount) * x.price;
    rows.sort((a, b) => size(b) - size(a) || a.name.localeCompare(b.name));
    later.sort((a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : a.name.localeCompare(b.name)));
    return { year: model.year, rows, later, unread, sales: known, asked: asks.length > 0, held: sales.filter(x => x && !x.gone && x.held && (!x.date || inYear(x))).length, week, at };
  }

  /** Each week's picking, by the months of its days: week number -> amount becomes 0 to 11 -> amount. */
  function monthsOf(year, week, weeks) {
    const out = new Map();
    for (const [w, n] of weeks) for (let i = 0; i < 7; i++) {
      const d = E.addDays(E.s2d(week(w)), i);
      put(out, d.getFullYear() > year ? 11 : d.getMonth(), n / 7);
    }
    return out;
  }
  /** A bed added to a crop of a season read, from the days it was saved with: as large as the crop's average bed. */
  function bedOn(led, row, { from, to }) {
    const n = Math.max(1, Math.ceil((E.dayDiff(E.s2d(to), E.s2d(from)) + 1) / 7)), start = led.at(from), weeks = new Map(Array.from({ length: n }, (_, i) => [start + i, row.size / n]));
    return { from, to, weeks, months: monthsOf(led.year, led.week, weeks), amount: row.size };
  }
  /** Whole numbers that still add up to their total. */
  function whole(list) {
    const out = list.map(n => Math.floor(n + 1e-9));
    let left = Math.round(total(list, n => n)) - total(out, n => n);
    for (const i of list.map((n, j) => [n - out[j], j]).sort((a, b) => b[0] - a[0]).map(a => a[1])) if (left-- > 0) out[i]++;
    return out;
  }
  /** What was picked in each month and what next year's beds would give, in whole numbers. A month with no change reads the same in both, and one that only loses, or only gains, never reads the other way. */
  function months(picked, less, more) {
    const was = whole(picked), then = picked.map((n, i) => {
      if (less[i] <= EPS && more[i] <= EPS) return was[i];
      const next = Math.max(0, Math.round(n - less[i] + more[i]));
      return more[i] <= EPS ? Math.min(was[i], next) : less[i] <= EPS ? Math.max(was[i], next) : next;
    });
    return { was, then };
  }

  /** The same year's forecast with the beds that failed still in it: a kitchen that went without because one failed is no reason for one more. */
  function unfailed(model, eng) {
    const plantings = eng.plan.plantings.map(p => (failed(p) ? { ...p, failed: null, workflow: null } : p));
    return F.build(E.create({ ...eng.plan, plantings }, eng.lib), { year: model.year, use: 'commercial' });
  }
  /** What a forecast has to sell of a row in the week of a Monday. */
  const weekly = (model, row) => monday => {
    const i = model.index(E.s2d(monday));
    return F.sum(row.days, Math.max(0, i), Math.min(model.days - 1, i + 6));
  };
  /** Whether enough of a crop's harvest is written down to go by: two thirds of its beds, and of a crop picked again and again two thirds of its weeks too. */
  function written(model, row, own) {
    const due = row.plantings.filter(x => !failed(x.p)), told = due.filter(x => own.has(x.p.id));
    if (!told.length || told.length < HEARD * due.length - EPS) return false;
    if (!(row.patterns.size > (row.patterns.has('once') ? 1 : 0))) return true;
    const had = new Set([...own.values()].flatMap(x => [...x.weeks.keys()])), zero = F.monday(model.start);
    const weeks = F.periods(model, 'week').filter(c => F.sum(row.picked, c.i0, c.i1) >= Picked.LEAST).map(c => Math.round(E.dayDiff(E.s2d(c.key), zero) / 7));
    return weeks.filter(w => had.has(w)).length >= HEARD * weeks.length - EPS;
  }

  /** The answers kept in a plan, or null where there are none that can be read. */
  function answerOf(plan) {
    const said = isObj(plan) && isObj(plan.settings) ? plan.settings.nextBeds : null;
    return reads(said) ? said : null;
  }
  const reads = said => isObj(said) && Number.isInteger(said.year) && Array.isArray(said.set) && said.set.every(x => isObj(x) && typeof x.key === 'string' && Number.isInteger(x.beds) && x.beds >= 0
    && Array.isArray(x.out) && x.out.every(id => typeof id === 'string') && Array.isArray(x.add) && x.add.every(b => isObj(b) && isDay(b.from) && isDay(b.to) && b.from <= b.to));
  /** The answers as they are kept. settled: [{ row, out: beds left out, add: beds added }]. */
  const answer = (year, settled) => ({ year, set: settled.map(({ row, out, add }) => ({ key: row.key, beds: row.beds.length, out: out.flatMap(b => b.ids), add: add.map(({ from, to }) => ({ from, to })) })) });

  /** New answers with the saved ones of every other crop, also of one that is still picked or can no longer be judged. `dropped`: the keys whose saved answer was taken back. */
  const keeping = (said, next, dropped) => (said && said.year === next.year ? { ...next, set: [...next.set, ...said.set.filter(x => !dropped.has(x.key) && !next.set.some(y => y.key === x.key))] } : next);
  const inKeys = said => JSON.stringify([said.year, [...said.set].sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).map(({ key, beds, out, add }) => [key, beds, out, add.map(x => [x.from, x.to])])]);
  /** Whether two answers say the same, in whatever order their crops stand. */
  const sameAnswer = (a, b) => !!a && !!b && inKeys(a) === inKeys(b);

  const api = { read, fill, answer, bedOn, months, keeping, sameAnswer, answerOf, reads, HEARD, LOSS, WORTH };
  if (node) module.exports = api;
  else root.LRFNextYear = api;
})(typeof window === 'undefined' ? globalThis : window);
