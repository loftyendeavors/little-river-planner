/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The fertilizer shelf (#1494): how many bags of each kind stand there, how many fills they hold, and what to buy by which day.
 * Pure rules only: no screen, and nothing saved here. The balance of a kind is js/waterfeed.js's (stock), a tank's mix js/dosatrons.js's.
 *
 * The fills still to come are the season's: a tank is filled again after as many days as its last fills lasted, for as long as something
 * stands on the beds it feeds. No fill is guessed for a tank that has never been filled: the shelf then says how many fills it holds.
 */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const W = node ? require('./waterfeed.js') : root.LRFWaterFeed;
  const D = node ? require('./dosatrons.js') : root.LRFDosatrons;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const Q = node ? require('./equipment.js') : root.LRFEquipment;

  const DAY = 86400000;
  const SOON = 14;       // days: an order placed later than this may not be here in time
  const MOST_DRAWN = 12, ROW = 5;
  const HAIR = 1e-6;     // pounds: weighing sums leave tails far smaller than a grain
  const finite = v => typeof v === 'number' && Number.isFinite(v);
  const dated = iso => E.s2d(iso), iso = date => E.d2s(date), plus = (day, n) => iso(E.addDays(dated(day), n));
  const between = (a, b) => Math.round((Date.parse(b + 'T12:00:00Z') - Date.parse(a + 'T12:00:00Z')) / DAY);

  // ── the bags ──
  const TONES = ['green', 'amber', 'blue', 'purple', 'teal', 'brown', 'rose', 'slate', 'olive'];
  /** The color a kind would take: calcium, magnesium, potash and meals by what they are, a complete feed by which number leads. */
  function liking(product) {
    const name = product.name.toLowerCase(), { n, p, k } = product;
    if (/calcium|lime|gypsum/.test(name)) return 'blue';
    if (/epsom|magnesium/.test(name)) return 'teal';
    if (/meal|compost|manure|organic|kelp|poultry/.test(name)) return 'brown';
    if (/potash|potassium|muriate/.test(name)) return 'amber';
    if (/acid/.test(name)) return 'slate';
    return k > 2 * n ? 'purple' : n > 0 || p > 0 || k > 0 ? 'green' : 'olive';
  }
  /** A color for every kind, no two alike while there are colors left. The same products give the same colors on every device. */
  function tones(products) {
    const out = {}, waiting = [], all = products.slice().sort((a, b) => (a.id < b.id ? -1 : 1));
    for (const product of all) {
      const tone = liking(product);
      if (Object.values(out).includes(tone)) waiting.push(product);
      else out[product.id] = tone;
    }
    for (const product of waiting) out[product.id] = TONES.find(tone => !Object.values(out).includes(tone)) || liking(product);
    return out;
  }
  /** What a bag says: its analysis, or the first word of its name where it feeds none of the three or nobody has said. */
  function wordsOn({ name, n, p, k }) {
    return [n, p, k].every(v => v != null) && n + p + k > 0 ? [n, p, k].join('-') : name.split(/\s+/)[0];
  }
  /** The bags a weight makes: { full, open, all, rows }, rows from the back to the front. Null where the bag weight or the balance isn't known. */
  function bagsOf(product, lb) {
    if (!(product.bag > 0) || !finite(lb)) return null;
    const full = Math.floor(Math.max(0, lb) / product.bag + HAIR), open = lb - full * product.bag > Math.max(HAIR, product.bag * 0.01);
    const all = full + (open ? 1 : 0), drawn = Math.min(all, MOST_DRAWN), front = drawn > ROW ? Math.ceil(drawn / 2) : drawn;
    return { full, open, all, rows: [drawn - front, front].filter(Boolean) };
  }

  // ── the fills still to come ──
  /** How many days a fill of a tank lasts: as Feed says it, from filled to empty, or from one fill to the next where nobody marks it empty. */
  function spacing(book, tank) {
    const usual = D.usualDays(D.level(book, tank).lasted);
    if (usual !== null) return usual;
    const fills = W.groups(book, 'refill').filter(g => g.chosen.tankId === tank.id && W.hasTime(g.chosen.at)).map(g => g.chosen).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(-4);
    const each = fills.slice(1).map((fill, i) => {
      const fresh = finite(fill.gallons) && fill.remainder > 0 ? fill.gallons - fill.remainder : fill.gallons;
      return fresh > 0 ? (Date.parse(fill.at) - Date.parse(fills[i].at)) / DAY * fill.gallons / fresh : null;   // topped up half way is half a tank used
    }).filter(finite);
    return D.usualDays(each);
  }
  /** The days something stands on a set of beds, from one day through another, in order and without overlaps: [[from, through], …]. */
  function standing(eng, beds, from, through) {
    const ids = new Set(beds.map(b => b.id)), spans = [];
    for (const p of eng.plan.plantings || []) {
      if (!ids.has(p.bedId)) continue;
      const r = eng.calc(p);
      if (!r || eng.neverInGround(p, r)) continue;
      const last = eng.standsThrough(p, r), a = iso(eng.occupancyFrom(p, r)), b = finite(+last) ? iso(last) : through;
      if (b >= from && a <= through && a <= b) spans.push([a < from ? from : a, b > through ? through : b]);
    }
    spans.sort((x, y) => (x[0] < y[0] ? -1 : 1));
    const out = [];
    for (const [a, b] of spans) {
      const last = out.at(-1);
      if (last && a <= plus(last[1], 1)) last[1] = b > last[1] ? b : last[1];
      else out.push([a, b]);
    }
    return out;
  }
  /** The day `n` fed days on from a day, both on days something stands; null past the last of them. */
  function onward(spans, from, n) {
    let left = n;
    for (const [a, b] of spans) {
      const start = a < from ? from : a;
      if (start > b) continue;
      const room = between(start, b);
      if (left <= room) return plus(start, left);
      left -= room + 1;
    }
    return null;
  }
  /**
   * Every fill still to come this season, tank by tank: { id, dosatron, name, items, days, fills: [iso], missing }.
   * missing: '' or why nothing can be laid out: 'beds' (nothing says what it feeds) or 'pace' (never filled twice, nor run out).
   */
  function ahead(eng, book, day, year) {
    const end = `${Math.max(year, Number(day.slice(0, 4)))}-12-31`, farmDay = at => Q.farmDayOf(at, Q.farmTimeZone(eng.plan));
    return D.batches(book).map(({ tank, items }) => {
      const id = tank.id.split(':')[0], dosatron = D.one(book, id),   // a pair's second tank and a pH tank are named after their Dosatron
         beds = D.bedsFed(book, eng.plan, id), days = spacing(book, tank), level = D.level(book, tank);
      const row = { id: tank.id, dosatron: id, name: dosatron.name, tank: tank.name, items, days, fills: [], missing: !beds.length ? 'beds' : '' };
      const spans = beds.length ? standing(eng, beds, day, end) : [];
      const due = level.state === 'full' && days !== null ? plus(farmDay(level.at), days) : day;
      if (level.state === 'empty' || (days !== null && beds.length)) {
        let next = onward(spans, due > day ? due : day, 0);
        while (next) {
          row.fills.push(next);
          next = days === null ? null : onward(spans, next, days);
        }
      }
      if (!row.missing && days === null && spans.length) row.missing = 'pace';
      return row;
    });
  }

  // ── one kind on the shelf ──
  /** What stands in the way of a balance: 'count' (never counted) or 'again' (a weight nobody knows, two reports that disagree, or below nothing). */
  const doubt = stock => (stock.balance === null ? 'count' : stock.review || stock.timing || stock.uncertain || stock.balance < -HAIR ? 'again' : '');
  /**
   * What a kind's pounds come to against the fills ahead of it: { fills, covered, out, need, short, buy, each, holds, uses, missing }.
   * covered: how many of them the pounds hold. buy: the bags that make up what is short. out: the day of the first they don't. holds: how many fills they make where no days are
   * known, at the largest fill that takes it.
   */
  function reach(product, lb, tanks) {
    const uses = tanks.filter(t => t.items[product.id]?.lb > 0), sizes = uses.map(t => t.items[product.id].lb), each = sizes.length ? Math.max(...sizes) : null;
    const fills = uses.flatMap(t => t.fills.map(date => ({ date, lb: t.items[product.id].lb }))).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    let need = 0, covered = 0, out = null;
    for (const fill of fills) {
      need += fill.lb;
      if (out === null && need <= lb + HAIR) covered++;
      else out ??= fill.date;
    }
    const short = Math.max(0, need - lb) < HAIR ? 0 : need - lb, packs = product.bag > 0 ? short / product.bag : null;
    return { fills: fills.length, covered, out, need, short, buy: packs === null ? null : Math.max(0, Math.ceil(packs - HAIR)), each, even: sizes.every(x => Math.abs(x - each) < HAIR),
      holds: each ? Math.floor(Math.max(0, lb) / each + HAIR) : null, uses, missing: uses.filter(t => t.missing) };
  }
  /** The shelf: every kind with its pounds, its bags and its verdict. open: the Dosatrons whose mix nobody has said.
   * undosed: those whose acid has no dose until their water, or its test, is written down. says: 'count', 'again', 'dose' (the acid, while one is undosed),
   * 'hand' (no tank takes it), 'recipe' (none takes it yet, and nothing says it is spread), 'buy', 'holds' (some fill has no day yet), 'enough' or 'done' (no fill is left). */
  function shelf(eng, book, day, year) {
    const tanks = ahead(eng, book, day, year), accepted = W.stockGroups(book), products = W.values(book.products), tone = tones(products);
    const dosatrons = D.all(book), open = dosatrons.filter(d => D.tanksOf(d).some(t => !D.weigh(book, d, t.slot))),
      undosed = dosatrons.filter(d => ['water', 'untested'].includes(D.acid(book, d)?.why)), spread = id => W.groups(book, 'spread').some(g => g.chosen.items?.[id]);
    const kinds = products.map(product => {
      const stock = W.stock(book, product.id, accepted), wrong = doubt(stock), lb = wrong ? null : Math.max(0, stock.balance), at = reach(product, lb ?? 0, tanks);
      const says = wrong || (!at.uses.length ? (undosed.length && product.id === D.ACID ? 'dose' : (open.length || !dosatrons.length) && !spread(product.id) ? 'recipe' : 'hand') : at.out ? 'buy' : at.missing.length ? 'holds' : at.fills ? 'enough' : 'done');
      return { id: product.id, product, tone: tone[product.id], stock, lb, bags: bagsOf(product, lb), says, ...at, soon: at.out !== null && between(day, at.out) <= SOON, now: at.out !== null && at.out <= day };
    });
    const buy = kinds.filter(x => x.says === 'buy').sort((a, b) => (a.out < b.out ? -1 : a.out > b.out ? 1 : 0));
    return { kinds, tanks, open, undosed, buy, first: buy[0] || null, bags: buy.reduce((sum, x) => sum + (x.buy || 0), 0) };
  }

  // ── writing it down ──
  /** A delivery or a count, ready to be kept. draft: { bags, loose, reference }. at: when; a count is always of the shelf as it is now. */
  function stockRow(book, product, kind, draft, { id, at, now }) {
    const row = W.stockEntry(product, kind, { ...draft, id, at, entered: now });
    row.job = W.nextJob(book, row.job);
    const there = W.groups(book, kind).find(g => g.id === row.job), pounds = r => r.items[product.id].lb;
    if (there?.reports.some(r => pounds(r) === pounds(row) && (kind === 'count' || r.at.slice(0, 16) === row.at.slice(0, 16)))) throw Error('That is written down already.');
    return row;
  }
  /** What was spread by hand on a garden, or on some of its beds, ready to be kept. beds: [] is the whole garden. */
  function spreadRow(book, product, { gardenId, beds, lb }, { id, at, now }) {
    if (!gardenId) throw Error('Say which garden it went on.');
    if (!(Number(lb) > 0)) throw Error('Say how many pounds went on.');
    const chosen = beds.slice().sort(), job = JSON.stringify(['spread', gardenId, at, product.id, chosen]);
    if (W.groups(book, 'spread').some(g => g.id === job)) throw Error('That is written down already.');
    return { id, job: W.nextJob(book, job), kind: 'spread', gardenId, at, entered: now, label: product.name, beds: chosen, items: { [product.id]: { name: product.name, lb: Number(lb), n: product.n, p: product.p, k: product.k } } };
  }
  /** What to buy for a list of fills and pounds the grower sets: by: { fills: { tankId: n }, hand: { productId: lb }, spare: percent }. */
  function order(shelfNow, { fills, hand, spare }) {
    return shelfNow.kinds.map(x => {
      const need = shelfNow.tanks.reduce((sum, t) => sum + (fills[t.id] || 0) * (t.items[x.id]?.lb || 0), Number(hand[x.id]) || 0);
      return { ...x, need, ...W.purchase(x.product, x.stock, need, spare || 0) };
    }).filter(x => x.need > 0);
  }

  const api = { TONES, tones, wordsOn, bagsOf, spacing, standing, ahead, reach, shelf, stockRow, spreadRow, order, DAY };
  if (node) module.exports = api;
  else root.LRFFertShelf = api;
})(typeof self !== 'undefined' ? self : globalThis);
