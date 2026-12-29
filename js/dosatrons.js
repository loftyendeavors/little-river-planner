/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* One record for each Dosatron set-up (#605, then the pH tank, the formulas and the two waters): its scale, its one or two feed
 * tanks, its pH tank where it has one, and what it feeds. Rules only; the screens are js/dosatronview.js.
 *
 * Kept in the water and feed book (plan.lrfNext.waterFeed):
 *   dosatrons.<id>  { id, name, ratio, tanks: { a: { gallons }, b?: { gallons } }, formula (a pair's second tank), productId and ppm
 *                   (a single tank), ec (the feed on the meter, mS/cm, where measured), also (what it feeds by hand),
 *                   water ('town', 'well' or ''), ph: null or { way: 'down' | 'up', ratio, gallons },
 *                   recipe: null or { a: { productId: lb }, b: { productId: lb } } (pounds a gallon at 1:200, in place of formula),
 *                   formulaAt: when its formula was last chosen on Set-up (absent: not since it was added),
 *                   autopilot: false where no new recipe is to be suggested at its fills (absent: one may be),
 *                   at: null or { x, y } }.
 *                   Taken whole when two devices meet: a scale and the weights mixed for it are one decision. A pair has one
 *                   ratio, because both its scales must read the same; the pH tank has its own, because it is turned by itself.
 *   waters.<key>    { alkalinity }: ppm as calcium carbonate, from a water test; null where nobody has tested it.
 *   fedBy.<place>   what feeds a garden ("garden:<id>") or one bed ("bed:<id>"): a Dosatron's id, or '' for plain water.
 *                   A place has one entry, so it can never be on two Dosatrons; a bed's own entry stands over its garden's.
 *                   No entry means nobody has said, which is not the same as plain water.
 * No weight is kept: it is worked out from the record each time it is shown, so a new scale can never stand beside old pounds.
 * Refills and "empty" marks are dated reports in the book's own list (kinds refill and empty), only ever added. A tank's refills
 * are the ones js/waterfeed.js already counts for the shelf and for what was fed: tank a carries the Dosatron's id, tank b that
 * id with ":b", the pH tank that id with ":ph".
 * A new recipe said yes to (js/advicelog.js, feedAnswer) is what the next fill of its tank weighs, wherever that fill is marked. That
 * refill keeps { mix, wasMix }: the pounds a gallon at 1:200 the tank then holds and held before, since what is weighed in on top of
 * a leftover does not tell them. Every later fill of that tank keeps them too, so that taking the first back takes nothing from it. The recipe is read from there (asFilled) and never written on the Dosatron, which is taken whole
 * when two devices meet and so would lose it. The answer and the refill both keep the formulaAt they were given under: a formula
 * chosen since stands over them.
 */
(function (root) {
  'use strict';
  const W = typeof module === 'object' && module.exports ? require('./waterfeed.js') : root.LRFWaterFeed;
  if (!W) throw Error('dosatrons needs js/waterfeed.js loaded first.');
  const adviceLog = () => root.LRFAdviceLog || (typeof module === 'object' && module.exports ? require('./advicelog.js') : null);
  const isObj = x => !!x && typeof x === 'object' && !Array.isArray(x);
  const SLOTS = ['a', 'b'];
  /** The usual ratio and tank size. Both are starting choices, never limits. */
  const USUAL_RATIO = 200;
  const TANK_SIZES = [5, 8, 20, 50];
  const WATERS = { town: 'Town water', well: 'Well water' };
  const DAY = 86400000;
  const CALCIUM = 'calcium-nitrate', EPSOM = 'epsom-salt', NITRATE = 'potassium-nitrate', ACID = 'sulfuric-acid-35';
  /** What the formulas weigh out, under ids every device gives them. A bag's weight is the grower's to add. */
  const PRODUCTS = {
    [CALCIUM]: { name: 'Calcium nitrate', n: 15.5, p: 0, k: 0 },
    [EPSOM]: { name: 'Epsom salt', n: 0, p: 0, k: 0 },
    [NITRATE]: { name: 'Potassium nitrate', n: 13.7, p: 0, k: 46 },
    'masterblend-4-18-38': { name: 'Masterblend 4-18-38', n: 4, p: 18, k: 38 },
    'hydroponic-5-11-26': { name: 'Hydroponic 5-11-26', n: 5, p: 11, k: 26 },
    'masterblend-8-15-36': { name: 'Masterblend 8-15-36', n: 8, p: 15, k: 36 },
    [ACID]: { name: '35% sulfuric acid', n: 0, p: 0, k: 0 }
  };
  /**
   * A pair's formulas: pounds in a gallon of stock at 1:200, calcium nitrate (a) kept apart from the rest (b). most: pounds of b
   * that will dissolve in a gallon, where the maker says.
   *   tomato   Masterblend's label: 8 oz with 5 oz of Epsom salt and 8 oz of calcium nitrate in 100 gallons; 3.5 lb a gallon dissolve.
   *   fruiting ICL's rate for Peters 5-11-26: 130 oz with 86 oz of calcium nitrate in 1,000 gallons; 3 lb a gallon dissolve.
   *   lettuce  University of Hawaii (CTAHR), for lettuce at 1.5 mS/cm: 1 lb of 8-15-36 with 0.6 lb of Epsom salt, and 1 lb of calcium
   *            nitrate apart, in a gallon of each stock, half an ounce of each stock to a gallon of water. That is 1:256, carried here
   *            to 1:200. The University of Georgia's sheet has the same proportions about a third stronger.
   *   nitrates a starting point for a tomato in the ground whose soil potassium is medium: 100 ppm nitrogen, with 1.33 lb of K2O to each
   *            lb of nitrogen (UVM Extension's tunnel tomato table, 400 lb to 300 at 3 lb a square foot). It brings no phosphorus,
   *            magnesium or sulfur, so it is for soil that has them. 1.7 lb of potassium nitrate a gallon dissolve at 50 °F.
   */
  const FORMULAS = {
    tomato: { name: '4-18-38', says: '4-18-38 and Epsom salt', a: { [CALCIUM]: 1 }, b: { 'masterblend-4-18-38': 1, [EPSOM]: 0.625 }, most: 3.5 },
    fruiting: { name: '5-11-26', says: '5-11-26', a: { [CALCIUM]: 1.075 }, b: { 'hydroponic-5-11-26': 1.625 }, most: 3 },
    lettuce: { name: '8-15-36', says: 'Lettuce 8-15-36 and Epsom salt', a: { [CALCIUM]: 0.78125 }, b: { 'masterblend-8-15-36': 0.78125, [EPSOM]: 0.46875 }, most: null },
    nitrates: { name: 'Potassium nitrate', says: 'Potassium nitrate, for crops in soil', a: { [CALCIUM]: 0.65 }, b: { [NITRATE]: 0.48 }, most: 1.7 }
  };
  for (const f of Object.values(FORMULAS)) {
    Object.freeze(f.a);
    Object.freeze(f.b);
    Object.freeze(f);
  }
  Object.freeze(FORMULAS);
  const MG_PER_L = 453592.37 / 3.785411784;
  const LB_TO_MG = 453592.37;
  const SQM_PER_1000_SQFT = 1000 * 0.3048 * 0.3048;
  const P2O5_TO_P = 0.436;
  const K2O_TO_K = 0.830;
  const ELEMENT_KEYS = ['N', 'P', 'K', 'Ca', 'Mg', 'S'];
  const LACKS_NITRATES = ['P', 'Mg', 'S'];
  /**
   * Known elemental shares (% by weight). A blend has those its maker's label gives; null is not on the label, and is not nought.
   * Neither label here gives calcium, and there it is nought: with that much phosphate a soluble mix can carry none.
   */
  const KNOWN_ELEMENTS = {
    [CALCIUM]: { Ca: 19, Mg: 0, S: 0 },
    [NITRATE]: { K: 38.2, Ca: 0, Mg: 0, S: 0 },
    [EPSOM]: { Ca: 0, Mg: 9.8, S: 12.9 },
    'masterblend-4-18-38': { Ca: 0, Mg: 0.5, S: null },
    'hydroponic-5-11-26': { Ca: 0, Mg: 6, S: 8 }
  };
  /** UVM Extension tunnel tomato table (Modified Morgan K, lb/acre, at 3 lb fruit/sq ft): lb K2O per lb N. */
  const SOIL_K_RATIO = {
    low: 600 / 300,
    medium: 400 / 300,
    optimum: 200 / 300,
    over: 0
  };
  const own = (obj, key) => Boolean(obj) && Object.prototype.hasOwnProperty.call(obj, key);
  const knownProduct = (book, pid) => (own(book?.products, pid) ? book.products[pid] : own(PRODUCTS, pid) ? PRODUCTS[pid] : null);

  const all = book => W.values(book?.dosatrons).filter(d => isObj(d) && d.id).map(d => asFilled(book, d)).sort((x, y) => String(x.name).localeCompare(String(y.name)) || String(x.id).localeCompare(String(y.id)));
  const one = (book, id) => (id && isObj(book?.dosatrons?.[id]) ? asFilled(book, book.dosatrons[id]) : null);
  const tankId = (id, slot) => (slot === 'a' ? id : `${id}:${slot}`);
  const isPair = d => isObj(d?.tanks?.b);
  /** The feed a refill or a watering belongs to, from the tank it names: a pair's two tanks are one feed, and a watering through them carries both. '' for a pH tank, which feeds nothing. */
  const feedOf = tid => (/:ph$/.test(tid || '') ? '' : String(tid || '').replace(/:b$/, ''));
  const blank = x => x == null || String(x).trim() === '';

  const size = raw => ({ gallons: W.number(raw?.gallons, 'the tank size in gallons', 0.000001) });
  const scale = raw => W.number(raw, 'the ratio on the scale (for example 1:200)', 1);
  function coord(raw) {
    if (typeof raw === 'number') {
      return raw;
    }
    if (typeof raw === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)$/.test(raw.trim())) {
      return Number(raw);
    }
    return NaN;
  }
  function round2(n) {
    const r = Math.round(n * 100) / 100;
    return Object.is(r, -0) ? 0 : r;
  }
  function mapPoint(raw) {
    if (raw == null || raw === '') {
      return null;
    }
    if (!isObj(raw)) {
      throw Error('Enter a map point with x and y coordinates.');
    }
    const x = coord(raw.x);
    const y = coord(raw.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      throw Error('Enter a map point with finite x and y coordinates.');
    }
    return { x: round2(x), y: round2(y) };
  }
  function tankAIncompatible(pid, p) {
    const label = `${pid} ${p?.name || ''}`;
    if ((p?.p != null && !blank(p.p) && Number(p.p) > 0) || /phosphat|phosphor|\bmkp\b|\bkh2po4\b/i.test(label)) {
      return 'phosphate';
    }
    if (pid === EPSOM || pid === ACID || (own(KNOWN_ELEMENTS, pid) && KNOWN_ELEMENTS[pid].S > 0) || /sulfat|sulphat|sulfuric|sulphuric|epsom|\bmgso4\b|\bk2so4\b/i.test(label)) {
      return 'sulfate';
    }
    return '';
  }
  function cleanRecipe(raw, book) {
    if (raw == null) {
      return null;
    }
    if (!isObj(raw) || !isObj(raw.a) || !isObj(raw.b)) {
      throw Error('Enter a pair recipe with both tanks (a and b).');
    }
    if (Object.keys(raw).some(k => !SLOTS.includes(k))) {
      throw Error('A pair recipe only has tanks a and b.');
    }
    const out = { a: {}, b: {} };
    for (const slot of SLOTS) {
      for (const [rawId, rawLb] of Object.entries(raw[slot])) {
        const pid = String(rawId || '').trim();
        if (!pid || pid !== rawId) {
          throw Error('Choose a saved fertilizer for the recipe.');
        }
        const p = knownProduct(book, pid);
        if (!p) {
          throw Error(`Choose a saved fertilizer for the recipe (${pid} is not saved).`);
        }
        const lb = coord(rawLb);
        if (!Number.isFinite(lb)) {
          throw Error(`Enter the pounds a gallon for ${p.name}.`);
        }
        if (lb < 0) {
          throw Error(`Pounds a gallon for ${p.name} cannot be under zero.`);
        }
        if (slot === 'a') {
          const bad = tankAIncompatible(pid, p);
          if (bad) {
            throw Error(`${p.name} has ${bad} and cannot go in tank A with calcium nitrate; put it in tank B.`);
          }
        }
        if (lb > 0) {
          out[slot][pid] = lb;
        }
      }
    }
    return out;
  }
  function dosatron(id, fields, book) {
    const rowId = String(id || '').trim();
    if (!rowId || rowId.includes(':')) throw Error('Each Dosatron needs an identity of its own.');
    const pair = isObj(fields?.tanks?.b);
    const tanks = { a: size(fields?.tanks?.a), ...(pair ? { b: size(fields.tanks.b) } : {}) };
    const formula = String(fields?.formula || ''), productId = String(fields?.productId || ''), water = String(fields?.water || '');
    if (formula && !FORMULAS[formula]) throw Error('Choose one of the formulas for the second tank, or leave it for later.');
    if (productId && !book?.products?.[productId]) throw Error('Choose a saved fertilizer for this tank, or leave it for later.');
    if (water && !WATERS[water]) throw Error('Choose town water or well water.');
    const way = fields?.ph?.way;
    if (way && !['down', 'up'].includes(way)) throw Error('A pH Dosatron lowers the pH or raises it.');
    return { id: rowId, name: W.name(fields?.name, 'a Dosatron name'), ratio: scale(fields?.ratio ?? USUAL_RATIO), tanks, formula, productId,
      ppm: blank(fields?.ppm) ? null : W.number(fields.ppm, 'the nitrogen in ppm', 0.000001, 2000),
      ec: blank(fields?.ec) ? null : W.number(fields.ec, 'the feed on the meter, from 0 to 10 mS/cm', 0, 10),
      also: String(fields?.also || '').trim(), water,
      ph: way ? { way, ratio: scale(fields.ph.ratio ?? USUAL_RATIO), gallons: size(fields.ph).gallons } : null,
      recipe: cleanRecipe(fields?.recipe, book),
      ...(Number.isFinite(Date.parse(fields?.formulaAt)) ? { formulaAt: String(fields.formulaAt) } : {}),
      ...(fields?.autopilot === false ? { autopilot: false } : {}),
      at: mapPoint(fields?.at) };
  }
  /** The formula products a set-up weighs out, put among the book's products so that the shelf can be counted. */
  function withProducts(book, d) {
    const f = isPair(d) && FORMULAS[d.formula];
    const recIds = isPair(d) && d.recipe ? [...Object.keys(d.recipe.a || {}), ...Object.keys(d.recipe.b || {})] : [];
    const ids = [...new Set([...(f ? [...Object.keys(f.a), ...Object.keys(f.b)] : []), ...recIds, ...(d.ph?.way === 'down' ? [ACID] : [])])]
      .filter(id => !own(book?.products, id) && own(PRODUCTS, id));
    return ids.reduce((next, id) => W.put(next, 'products', W.product(id, PRODUCTS[id])), book || {});
  }
  function save(book, id, fields) {
    const had = book?.dosatrons?.[id], now = one(book, id);
    // a recipe that its fills brought in stays theirs, whatever else is changed on its record
    const theirs = now !== had && now && underOne(fields, had) && sameRecipe(fields.recipe, now.recipe);
    const row = dosatron(id, theirs ? { ...fields, recipe: had.recipe } : fields, book);
    if (all(book).some(d => d.id !== row.id && String(d.name).trim().toLowerCase() === row.name.toLowerCase())) throw Error('Another Dosatron already has that name.');
    return W.put(withProducts(book, row), 'dosatrons', row);
  }
  /** Set or clear a Dosatron's place on the farm map ({ x, y }, or null for unknown). Nothing is guessed. */
  function placeOnMap(book, id, at) {
    const d = one(book, id);
    if (!d) {
      throw Error('Choose one of your Dosatrons.');
    }
    return save(book, id, { ...d, at });
  }
  /** Taken away: what it fed is back to "not said". Its refills stay, for the shelf and the season's totals. */
  function remove(book, id) {
    if (!one(book, id)) return book;
    const dosatrons = { ...book.dosatrons };
    delete dosatrons[id];
    const fedBy = Object.fromEntries(Object.entries(book.fedBy || {}).filter(([, d]) => d !== id));
    return { ...book, dosatrons, fedBy };
  }

  const place = (kind, id) => `${kind}:${id}`;
  /** Put a garden or a bed on a Dosatron; '' is plain water, null takes the entry back. */
  function feedPlace(book, kind, id, dosatronId) {
    if (!['garden', 'bed'].includes(kind) || !id) throw Error('Choose a garden or a bed.');
    if (dosatronId && !one(book, dosatronId)) throw Error('Choose one of your Dosatrons.');
    const fedBy = { ...(book?.fedBy || {}) };
    if (dosatronId == null) delete fedBy[place(kind, id)];
    else fedBy[place(kind, id)] = dosatronId;
    return { ...(book || {}), fedBy };
  }
  /** What feeds a bed: { dosatron }, { plain: true }, or null when nobody has said (an entry for one since removed says nothing). */
  function sourceOf(book, bed) {
    for (const key of [place('bed', bed?.id), place('garden', bed?.gardenId)]) {
      const said = book?.fedBy?.[key];
      if (said === '') return { plain: true, dosatron: null };
      const found = one(book, said);
      if (found) return { plain: false, dosatron: found };
    }
    return null;
  }
  /** Every bed a Dosatron feeds: what a change of its scale or formula would reach. */
  const bedsFed = (book, plan, id) => (plan?.beds || []).filter(b => b && b.active !== false && sourceOf(book, b)?.dosatron?.id === id);
  /**
   * The Dosatrons a page lists: with a part of the farm left out, not one that feeds only beds of that part. One that also feeds a bed
   * that shows, or feeds nothing yet, stays. shows: js/features.js view(); without it, all of them.
   */
  function seen(book, plan, shows) {
    if (!shows || shows.all) return all(book);
    return all(book).filter(d => {
      const beds = bedsFed(book, plan, d.id);
      return !beds.length || beds.some(shows.bed);
    });
  }
  /** What feeds all of these beds, as sourceOf gives it, or null where they are on more than one thing or any of them is not said. */
  function sourceOfAll(book, beds) {
    const said = (beds || []).map(b => sourceOf(book, b));
    if (!said.length || said.includes(null)) return null;
    return said.every(x => x.dosatron?.id === said[0].dosatron?.id) ? said[0] : null;
  }
  /**
   * Some of a garden's beds put on a Dosatron ('' for plain water, null for not said). Where that leaves the whole garden on one
   * thing, the garden says it and its beds say nothing, so a bed added later is fed as the rest are.
   */
  function feedBeds(book, plan, gardenId, bedIds, dosatronId) {
    if (dosatronId && !one(book, dosatronId)) throw Error('Choose one of your Dosatrons.');
    const beds = (plan?.beds || []).filter(b => b && b.active !== false && b.gardenId === gardenId);
    if (!beds.length) throw Error('This garden has no beds to feed.');
    const now = b => { const x = sourceOf(book, b); return x ? x.dosatron?.id || '' : null; };
    const want = new Map(beds.map(b => [b.id, bedIds.includes(b.id) ? dosatronId : now(b)]));
    const fedBy = { ...(book?.fedBy || {}) };
    for (const b of beds) delete fedBy[place('bed', b.id)];
    const key = place('garden', gardenId), first = want.get(beds[0].id);
    if ([...want.values()].every(x => x === first)) {
      if (first == null) delete fedBy[key];
      else fedBy[key] = first;
    } else {
      // a bed that nobody has spoken for can only stay so while its garden says nothing either
      if ([...want.values()].includes(null)) delete fedBy[key];
      const whole = key in fedBy ? fedBy[key] : null;
      for (const [id, x] of want) if (x !== whole) fedBy[place('bed', id)] = x;
    }
    return { ...(book || {}), fedBy };
  }
  /** The one garden a Dosatron feeds, for its refills to be counted to; '' where it feeds several, whose shares nobody knows. */
  function gardenOf(book, plan, id) {
    const ids = new Set(bedsFed(book, plan, id).map(b => b.gardenId));
    return ids.size === 1 ? [...ids][0] : '';
  }

  /** What goes in one tank of a pair, pounds a gallon at 1:200: its own recipe, else its formula's; null where neither is said. */
  function rateOf(d, slot) {
    const src = !isPair(d) ? null : d.recipe ? d.recipe[slot] : FORMULAS[d.formula]?.[slot];
    return isObj(src) ? src : null;
  }
  const atScale = (rate, ratio) => Object.fromEntries(Object.entries(rate).map(([id, lb]) => [id, lb * ratio / USUAL_RATIO]));
  /** Two mixes with the same pounds of each product in a gallon, to a thousandth. */
  const sameRate = (was, now) => [...Object.keys(was), ...Object.keys(now)].every(id => Math.abs((was[id] || 0) - (now[id] || 0)) <= 0.001 * (now[id] || 0));
  const sameRecipe = (was, now) => (was && now ? SLOTS.every(slot => sameRate(was[slot] || {}, now[slot] || {})) : !was && !now);
  /** Were two things (a Dosatron, a fill, an answer) made under the same choice of formula? */
  const underOne = (x, y) => (x?.formulaAt || '') === (y?.formulaAt || '');
  /** A pair with another recipe in some of its tanks. One that comes out as its formula's is on its formula again. */
  function withRecipe(d, rates) {
    const recipe = Object.fromEntries(SLOTS.map(slot => [slot, rates[slot] || rateOf(d, slot)])), formula = FORMULAS[d.formula];
    return { ...d, recipe: formula && SLOTS.every(slot => sameRate(recipe[slot], formula[slot])) ? null : recipe };
  }
  const FILL_KEYS = ['reports', 'voids', 'cancelled', 'accepted', 'review'], broughtBy = new WeakMap();
  /** The standing fills that keep the recipe they were weighed by, oldest first. Kept by the book, since every bed's Dosatron is looked up through them. */
  function recipeFills(book) {
    const had = broughtBy.get(book);
    if (had && FILL_KEYS.every(key => had.of[key] === book[key])) return had.fills;
    const fills = W.values(book.reports).some(r => r?.mix) ? W.groups(book, 'refill').map(g => g.chosen).filter(r => r.mix) : [];
    broughtBy.set(book, { of: Object.fromEntries(FILL_KEYS.map(key => [key, book[key]])), fills });
    return fills;
  }
  /** The recipe that one tank's newest such fill gave it, unless a formula has been chosen since. */
  const broughtIn = (book, d, slot) => recipeFills(book).filter(r => r.tankId === tankId(d.id, slot) && underOne(r, d)).at(-1)?.mix || null;
  /** A Dosatron with the recipe that its fills brought in, where they did. */
  function asFilled(book, d) {
    const rates = isPair(d) ? Object.fromEntries(SLOTS.map(slot => [slot, broughtIn(book, d, slot)]).filter(([, mix]) => mix)) : {};
    return Object.keys(rates).length ? withRecipe(d, rates) : d;
  }
  /** Pounds of each product in a gallon of a tank's stock at the scale as set; null where what goes in has not been said. */
  function mixOf(book, d, slot) {
    if (isPair(d)) {
      const rate = rateOf(d, slot);
      return rate && atScale(rate, d.ratio);
    }
    const p = book?.products?.[d?.productId];
    if (!p || !(p.n > 0) || !(d.ppm > 0)) return null;
    return { [p.id]: W.stockWeight(d.ppm, p.n, 1, d.ratio) };
  }
  const tankSays = (book, d, slot) => (isPair(d) ? (d.recipe ? Object.keys(d.recipe[slot] || {}).map(id => knownProduct(book, id)?.name || id).join(', ') || 'Nothing' : slot === 'a' ? 'Calcium nitrate' : FORMULAS[d.formula]?.says || 'The rest')
    : book?.products?.[d.productId] ? `${book.products[d.productId].name}, ${d.ppm} ppm nitrogen` : 'Feed');
  /** A Dosatron's feed tanks, as rows js/waterfeed.js refills by. */
  function tanksOf(d, gardenId = '') {
    return SLOTS.filter(slot => isObj(d?.tanks?.[slot])).map(slot => ({ id: tankId(d.id, slot), slot, gardenId, recipeId: tankId(d.id, slot), gallons: d.tanks[slot].gallons, ratio: d.ratio, beds: [],
      name: isPair(d) ? `${d.name} · ${slot === 'a' ? 'Calcium nitrate' : 'The rest'}` : d.name }));
  }
  const phTankOf = (d, gardenId = '') => (d?.ph ? { id: tankId(d.id, 'ph'), slot: 'ph', gardenId, recipeId: tankId(d.id, 'ph'), gallons: d.ph.gallons, ratio: d.ph.ratio, beds: [], name: `${d.name} · pH` } : null);
  const tankOf = (book, id, slot = 'a', gardenId = '') => (slot === 'ph' ? phTankOf(one(book, id), gardenId) : tanksOf(one(book, id), gardenId).find(t => t.slot === slot) || null);
  /** The book with one tank's mix standing in it as a recipe, for the rules in js/waterfeed.js that read one. Never saved. */
  function mixed(book, id, name, items) {
    const known = Object.fromEntries(Object.entries(PRODUCTS).map(([pid, p]) => [pid, W.product(pid, p)]));
    return { ...book, products: { ...known, ...book?.products }, recipes: { [id]: { id, name, gallons: 1, items } } };
  }
  // ── a new recipe, said yes to and waiting for its fill ──
  const YES_DAYS = 35;   // a yes nobody filled by within that was for a crop that has moved on
  /** The recipe said yes to for a tank (pounds a gallon at 1:200) that no fill has carried yet; null where none waits. at: when the fill was, where one is being written down. */
  function saidYes(book, d, slot, at = null) {
    const yes = isPair(d) && d.autopilot !== false ? adviceLog()?.feedAnswer(book, d.id) : null, rate = yes?.recipe?.[slot];
    if (yes?.fate !== 'approved' || !isObj(rate) || !rateOf(d, slot) || !underOne(yes, d)) return null;
    const since = (at ?? Date.now()) - time(yes), fill = marks(book, 'refill', tankId(d.id, slot)).at(-1);
    return since > YES_DAYS * DAY || (at != null && since < 0) || (fill && time(fill) > time(yes)) ? null : rate;
  }
  /**
   * The least water that brings what is left in a tank down to the recipe said yes to: 0 where any will do, and null where a tank
   * filled to its line is still too strong in something, so that what is left has to be used up or tipped out.
   */
  function leastWater(book, d, slot, left) {
    const next = saidYes(book, d, slot);
    if (!next || !(left > 0)) return 0;
    const holds = Math.max(...Object.entries(rateOf(d, slot)).map(([id, lb]) => (lb > 0 ? lb * left / (next[id] || 0) : 0)));
    return holds > d.tanks[slot].gallons + 0.005 ? null : Math.max(0, holds - left);
  }
  /** What brings a tank to a new recipe: that recipe for all it then holds, less what the gallons left in it already carry. */
  function weighNew(book, d, slot, next, left, holds) {
    const now = atScale(next, d.ratio), was = mixOf(book, d, slot), items = {};
    for (const id of new Set([...Object.keys(was), ...Object.keys(now)])) {
      const lb = (now[id] || 0) * holds - (was[id] || 0) * left;
      if (lb < -0.0005) throw Error(`What is left holds too much ${knownProduct(book, id)?.name || id} for the new recipe. Use it up or tip it out first.`);
      if (id in now) items[id] = Math.max(0, lb);
    }
    return W.snapshot(mixed(book, d.id, '', items), d.id, 1);
  }
  /**
   * What to weigh into a tank now, for the gallons left in it and those it then holds (its line where that is not given). Its own mix
   * goes in for the gallons missing, so topping up never makes the stock stronger; a recipe said yes to brings all of it to the
   * new one. Null where the mix is not said.
   */
  function weigh(book, d, slot, left = 0, holds = null) {
    const t = tanksOf(d).find(x => x.slot === slot), items = t && mixOf(book, d, slot);
    if (!items) return null;
    const kept = W.number(blank(left) ? 0 : left, 'the gallons left in the tank'), full = holds ?? t.gallons;
    if (kept > full) {
      throw Error('There is more left than the tank holds.');
    }
    if (kept >= full) {
      throw Error('This tank is already full, so there is nothing to mix.');
    }
    const next = saidYes(book, d, slot);
    return next ? weighNew(book, d, slot, next, kept, full) : W.snapshot(mixed(book, t.id, tankSays(book, d, slot), items), t.id, full - kept);
  }
  /** Is a pair's second tank asked to hold more than will dissolve? */
  function tooThick(book, d) {
    const most = isPair(d) && FORMULAS[d.formula]?.most;
    const mix = most && mixOf(book, d, 'b');
    return !!mix && Object.values(mix).reduce((sum, lb) => sum + lb, 0) > most;
  }
  /** Feed at the emitter, ppm on a label basis: both tanks together, or one of them alone. A tank whose mix is not said leaves it unknown. */
  function strength(book, d, only = '') {
    const parts = tanksOf(d).filter(t => !only || t.slot === only).map(t => {
      const items = mixOf(book, d, t.slot);
      return items && W.recipeConcentration(mixed(book, t.id, '', items), t.id, d.ratio);
    });
    const sum = key => (!parts.length || parts.some(p => p?.[key] == null) ? null : parts.reduce((total, p) => total + p[key], 0));
    return { n: sum('n'), p: sum('p'), k: sum('k') };
  }
  /** Elemental weight percentages for one product; null where that element cannot be read from the product record. */
  function elementShares(book, pid) {
    const p = knownProduct(book, pid);
    if (!p) {
      return { N: null, P: null, K: null, Ca: null, Mg: null, S: null };
    }
    const known = own(KNOWN_ELEMENTS, pid) ? KNOWN_ELEMENTS[pid] : null;
    const n = blank(p.n) ? null : Number(p.n);
    const pLabel = blank(p.p) ? null : Number(p.p);
    const kLabel = blank(p.k) ? null : Number(p.k);
    const phos = pLabel == null ? null : pLabel * P2O5_TO_P;
    const pot = kLabel == null ? null : (known?.K != null && kLabel === PRODUCTS[pid]?.k ? known.K : kLabel * K2O_TO_K);
    return {
      N: n != null && Number.isFinite(n) ? n : null,
      P: phos != null && Number.isFinite(phos) ? phos : null,
      K: pot != null && Number.isFinite(pot) ? pot : null,
      Ca: known ? known.Ca : null,
      Mg: known ? known.Mg : null,
      S: known ? known.S : null
    };
  }
  /** Elemental ppm at the dripper from a list of per-tank stock mixes (pounds a gallon at ratio). */
  function elementsOfMixes(book, mixes, ratio) {
    const empty = () => ({ N: null, P: null, K: null, Ca: null, Mg: null, S: null, unknown: [] });
    if (!mixes.length || !(Number.isFinite(ratio) && ratio >= 1) || mixes.some(m => !m)) {
      return empty();
    }
    const totals = { N: 0, P: 0, K: 0, Ca: 0, Mg: 0, S: 0 };
    const unknown = new Set();
    for (const items of mixes) {
      for (const [pid, lb] of Object.entries(items)) {
        if (!(Number.isFinite(lb) && lb >= 0)) {
          return empty();
        }
        if (lb === 0) {
          continue;
        }
        const shares = elementShares(book, pid);
        for (const el of ELEMENT_KEYS) {
          if (shares[el] == null) {
            totals[el] = null;
            unknown.add(pid);
          } else if (totals[el] != null) {
            totals[el] += lb * (shares[el] / 100) * MG_PER_L / ratio;
          }
        }
      }
    }
    return { ...totals, unknown: [...unknown] };
  }
  /** Every element at the dripper (N, P, K, Ca, Mg, S in ppm as elements), both tanks together, or null where a tank's mix is not said or a product's share is unknown. */
  function elements(book, d, only = '') {
    const tanks = tanksOf(d).filter(t => !only || t.slot === only);
    return elementsOfMixes(book, tanks.map(t => mixOf(book, d, t.slot)), d?.ratio);
  }
  /** Base recipe for a soil pair on calcium nitrate and potassium nitrate (formula: 'nitrates'), from target ppm N and UVM Modified Morgan soil K class. */
  function baseRecipe({ ppmN, soilK = null, ratio = USUAL_RATIO } = {}) {
    const targetN = coord(ppmN);
    if (!Number.isFinite(targetN) || targetN < 0 || targetN > 2000) {
      throw Error('Enter the target nitrogen in ppm, from 0 to 2,000.');
    }
    const rawRatio = ratio ?? USUAL_RATIO;
    const r = scale(typeof rawRatio === 'boolean' ? NaN : rawRatio);
    const assumed = soilK == null || soilK === '';
    if (!assumed && !(typeof soilK === 'string' && own(SOIL_K_RATIO, soilK))) {
      throw Error('Choose a soil potassium level: low, medium, optimum or over.');
    }
    const level = assumed ? 'medium' : soilK;
    const k2oPerN = SOIL_K_RATIO[level];
    const ppmK2O = targetN * k2oPerN;
    const kno3At200 = ppmK2O > 0 ? ppmK2O * USUAL_RATIO / (MG_PER_L * (PRODUCTS[NITRATE].k / 100)) : 0;
    const nFromKno3 = kno3At200 * (PRODUCTS[NITRATE].n / 100) * MG_PER_L / USUAL_RATIO;
    const nRem = Math.max(0, targetN - nFromKno3);
    const cano3At200 = nRem > 0 ? nRem * USUAL_RATIO / (MG_PER_L * (PRODUCTS[CALCIUM].n / 100)) : 0;
    const recipe = {
      a: cano3At200 > 0 ? { [CALCIUM]: cano3At200 } : {},
      b: kno3At200 > 0 ? { [NITRATE]: kno3At200 } : {}
    };
    const atRatio = slot => Object.fromEntries(Object.entries(recipe[slot]).map(([id, lb]) => [id, lb * r / USUAL_RATIO]));
    const a = atRatio('a');
    const b = atRatio('b');
    const { N, P, K, Ca, Mg, S } = elementsOfMixes(null, [a, b], r);
    return {
      soilK: level,
      assumed,
      note: assumed ? 'no soil test yet' : '',
      ratio: r,
      a,
      b,
      recipe,
      elements: { N, P, K, Ca, Mg, S },
      lacks: [...LACKS_NITRATES]
    };
  }
  /** Target nitrogen in ppm at the dripper from weekly crop need (lb N per 1,000 sq ft) and daily water (litres per sq m). */
  function ppmFor({ lbNPer1000SqFtWeek, litresPerSqMDay } = {}) {
    const lbN = coord(lbNPer1000SqFtWeek);
    if (!Number.isFinite(lbN) || lbN < 0) {
      throw Error('Enter the nitrogen need in pounds per 1,000 sq ft a week (0 or more).');
    }
    const water = coord(litresPerSqMDay);
    if (!Number.isFinite(water) || !(water > 0)) {
      throw Error('Enter the water in litres a square metre a day, greater than zero.');
    }
    return (lbN * LB_TO_MG) / (water * 7 * SQM_PER_1000_SQFT);
  }
  /** The share of a pair's nitrogen that still goes in with one tank run out. By the gallon of stock, never by the tank: both are drawn at one rate, whatever their sizes. */
  function nitrogenWithout(book, d, slot) {
    const n = Object.fromEntries(tanksOf(d).map(t => [t.slot, strength(book, d, t.slot).n]));
    const all = n.a + n.b;
    return isPair(d) && n.a != null && n.b != null && all > 0 ? (all - n[slot]) / all : null;
  }

  // ── the pH tank ──
  /* 35% sulfuric acid: 11 fl oz in 1,000 gallons for each meq/L of alkalinity (NC State, "Water: acidification"), brought down to
     2 meq/L, which is 100 ppm as calcium carbonate (the target of New Hampshire's calculator for most crops). A standard Dosatron takes no more than
     5% acid (Georgia, B 1237). A fluid ounce weighs 0.0821 lb (1.26 g/mL). */
  const ACID_OZ = 11, TARGET = 100, MOST_ACID = 5, OZ_LB = 0.0821;
  /**
   * The acid for a full pH tank: { why, flOz, lb, share, strong }. why says why there is no figure: 'raise' (a base's dose cannot be
   * worked out from alkalinity), 'water' (nobody has said which water), 'untested', or 'low' (no acid needed).
   */
  function acid(book, d) {
    const none = why => ({ why, flOz: null, lb: null, share: null, strong: false });
    if (!d?.ph) return null;
    if (d.ph.way === 'up') return none('raise');
    if (!d.water) return none('water');
    const ppm = book?.waters?.[d.water]?.alkalinity;
    if (!Number.isFinite(ppm)) return none('untested');
    if (ppm <= TARGET) return none('low');
    const flOz = ACID_OZ * (ppm - TARGET) / 50 * d.ph.gallons * d.ph.ratio / 1000;
    const share = flOz / (d.ph.gallons * 128) * 35;
    return { why: '', flOz, lb: flOz * OZ_LB, share, strong: share > MOST_ACID };
  }
  /** What a water test says, for every Dosatron on that water; blank takes it back to "not tested". */
  function saveWater(book, key, alkalinity) {
    if (!WATERS[key]) throw Error('Choose town water or well water.');
    return { ...(book || {}), waters: { ...book?.waters, [key]: { alkalinity: blank(alkalinity) ? null : W.number(alkalinity, 'the alkalinity in ppm', 0, 2000) } } };
  }

  /** One fill is one job, on two phones that have not met since the last one too. A second fill in the same minute is another; one written down late finds its place by its time. */
  function jobOf(book, tid, at) {
    const next = W.nextJob(book, W.cycle(book, tid)), last = W.lastMix(book, tid)?.chosen;
    return last && at < last.at ? W.occurrence(book, tid, at, next) : next;
  }
  // ── what stands in a tank: its last refill, whatever the set-up has been changed to since ──
  /** What the set-up puts in a gallon of a tank now, pounds by product: {} for a pH tank with no dose, null where the mix is not said. */
  function goesIn(book, d, slot) {
    if (slot !== 'ph') return mixOf(book, d, slot);
    const { lb } = acid(book, d);
    return lb == null ? {} : { [ACID]: lb / d.ph.gallons };
  }
  /** The gallons of water a refill put in: as said, or all that what was left in the tank made room for. */
  const wentIn = fill => fill.added ?? fill.gallons - (fill.remainder || 0);
  /** The stock a refill made: the scale it was mixed for and its products in a gallon, as weighed in then; null when no fresh gallons were added, or the fill names no fertilizers. */
  function stockOf(fill) {
    const fresh = wentIn(fill), mix = fill.mix && atScale(fill.mix, fill.ratio);
    if (!(fresh > 0) || !fill.items) {
      return null;
    }
    return { ratio: fill.ratio, items: Object.fromEntries(Object.entries(fill.items).map(([id, x]) => [id, { ...x, lb: mix ? mix[id] || 0 : x.lb / fresh }])) };
  }
  const poundsOf = stock => Object.fromEntries(Object.entries(stock.items).map(([id, x]) => [id, x.lb]));
  /** Two stocks of one mix: the same scale, and the same pounds in a gallon. */
  const alike = (was, now) => was.ratio === now.ratio && sameRate(poundsOf(was), poundsOf(now));
  /** The scale the stock in a tank was mixed for, where that stock is not what the set-up mixes now; null where they agree. Old stock is used up before the scale is turned and the new is mixed. */
  function oldMix(book, d, slot) {
    const was = marks(book, 'refill', tankId(d.id, slot)).map(stockOf).filter(Boolean).at(-1);
    const now = goesIn(book, d, slot);
    if (!was || !now) return null;
    const mixes = { ratio: slot === 'ph' ? d.ph.ratio : d.ratio, items: Object.fromEntries(Object.entries(now).map(([id, lb]) => [id, { lb }])) };
    return alike(was, mixes) ? null : was.ratio;
  }
  /** Did a new recipe come in with this fill? */
  const isNewRecipe = fill => Boolean(fill.mix) && !sameRate(fill.wasMix, fill.mix);
  /** The fills that put another feed in a tank than it held before, whatever the scale, oldest first. */
  function changedFills(book, d, slot) {
    const fills = marks(book, 'refill', tankId(d.id, slot)).map(fill => ({ fill, stock: stockOf(fill) })).filter(x => x.stock);
    const fedBy = stock => Object.fromEntries(Object.entries(poundsOf(stock)).map(([id, lb]) => [id, lb / stock.ratio]));
    return fills.filter(({ fill, stock }, i) => (i ? !sameRate(fedBy(fills[i - 1].stock), fedBy(stock)) : isNewRecipe(fill))).map(x => x.fill);
  }
  /**
   * What stood in a Dosatron's feed tanks when a watering started (at: its time, to the minute; now where none is given): each
   * tank's stock and whether it had run out. It goes by the refills and the empty marks up to then, whatever the set-up has been
   * changed to since. A refill says whether it was of a pair: after one of a single tank, a second tank filled before it is no
   * longer in line. With no refill yet it is what the set-up mixes, null where that is not said.
   */
  function standing(book, d, at) {
    const by = at ? Date.parse(at) + 59999 : Infinity, upTo = (kind, slot) => marks(book, kind, tankId(d.id, slot)).filter(r => time(r) <= by);
    // a pair made one tank, or one a pair, since the refill: the marks made since are on tank a
    const gone = (slot, since) => [...new Set([slot, ...(isPair(d) ? [] : ['a'])])].some(x => upTo('empty', x).some(e => time(e) > since));
    const fills = slot => upTo('refill', slot).filter(r => stockOf(r) !== null);
    const singleAt = fills('a').filter(r => !r.pair).reduce((max, r) => Math.max(max, time(r)), -Infinity);
    const filled = SLOTS.map(slot => ({ slot, fill: fills(slot).at(-1) })).filter(x => x.fill);
    const last = filled.slice().sort((x, y) => time(x.fill) - time(y.fill)).at(-1);
    if (last) return filled.filter(x => x === last || (last.fill.pair && (x.slot !== 'b' || time(x.fill) > singleAt))).map(x => ({ slot: x.slot, ...stockOf(x.fill), empty: gone(x.slot, time(x.fill)) }));
    return tanksOf(d).map(t => {
      const mix = mixOf(book, d, t.slot);
      return { slot: t.slot, ratio: d.ratio, items: mix && W.snapshot(mixed(book, t.id, '', mix), t.id, 1), empty: gone(t.slot, -Infinity) };
    });
  }
  /** The scale a Dosatron stood at: the one its stock was mixed for. */
  const scaleThen = (book, d, at) => standing(book, d, at)[0]?.ratio || d.ratio;
  /** Had all its feed tanks run out, so that it gave plain water? */
  const ranDry = (book, d, at) => standing(book, d, at).every(t => t.empty);
  /** What a watering through this Dosatron carried, as js/waterfeed.js keeps it on the run. A pair's two stocks go in side by side, so a gallon of each counts as one; a tank that had run out gives nothing. */
  function fed(book, d, mode, ratio, treated, at) {
    const tanks = standing(book, d, at).filter(t => !t.empty), products = {}, items = {};
    if (!tanks.length) throw Error(`${d.name} had run out by then. Choose Water only, or mark it refilled first.`);
    if (tanks.some(t => !t.items)) throw Error(`Choose what goes in ${d.name} first.`);
    for (const t of tanks) for (const [id, x] of Object.entries(t.items)) {
      products[id] = { id, name: x.name, n: x.n, p: x.p, k: x.k };
      items[id] = (items[id] || 0) + x.lb;
    }
    const name = Object.values(products).map(p => p.name).join(' + ');
    return W.injectedFeed({ products, recipes: { [d.id]: { id: d.id, name, gallons: 1, items } } }, { id: d.id, name: d.name, recipeId: d.id }, mode, ratio, treated);
  }

  const cents = n => Math.round(n * 100) / 100;
  /**
   * What a tank holds once water is put in it, by the gallons put in and those that its days say were left (null where nothing says):
   * { holds, left, added }. left: what was in it, where that is known, and null where it was only worked out from the days. A guess kept as
   * a measurement would be read as a leak. added: the gallons put in, kept where left does not say them.
   * More water than the days leave room for shows that they were wrong: the tank took it, so it was that empty and now it is full.
   * ranOut: it was marked empty, so that nothing was in it is known and not worked out.
   */
  function topped(size, water, byDays, ranOut) {
    const put = W.number(water, 'the gallons of water added', 0.01, size);
    if (ranOut) return { holds: put, left: 0 };
    if (byDays == null || put + byDays > size + 0.005) return { holds: size, left: cents(size - put) };
    return { holds: cents(byDays + put), left: null, added: put };
  }
  /**
   * A refill of the tanks named (a pair's two by default; 'ph' for the pH tank). For a pair it is one press and two reports, each with
   * its own weights. The scale it was mixed for is kept with it. opts: { at, entered, id(), plan }, and for each tank one of
   * left: { slot: gallons }, what was seen in it before it was filled to its line, or
   * water: { slot: { added, byDays } }, what was put in and what its days say was in it, which may leave it part full.
   * A recipe said yes to goes in with it, and the tank is mixed by it from then on.
   */
  function refill(book, id, opts) {
    const d = one(book, id), home = opts.plan ? gardenOf(book, opts.plan, id) : '', rates = {};
    const slots = opts.slots || tanksOf(d).map(t => t.slot);
    const rows = slots.map(slot => {
      const t = tankOf(book, id, slot, home);
      if (!t) throw Error('This Dosatron has no such tank.');
      const items = goesIn(book, d, slot);   // a pH tank with no worked-out dose is still marked full: nothing is guessed about what went in
      if (!items) throw Error(`Choose what goes in ${d.name} first.`);
      const left = opts.left?.[slot];
      if (!blank(left)) {
        const kept = W.number(left, 'the gallons left in the tank');
        if (kept > t.gallons) {
          throw Error('There is more left than the tank holds.');
        }
        if (kept >= t.gallons) {
          throw Error('This tank is already full, so there is nothing to mix.');
        }
      }
      const put = opts.water?.[slot], ranOut = level(book, t).state === 'empty';
      const now = put ? topped(t.gallons, put.added, put.byDays, ranOut) : { holds: t.gallons, left: left ?? null };
      if (opts.left?.[slot] !== 0 && oldMix(book, d, slot) && !ranOut) throw Error('What is left was mixed another way. Use it up or tip it out before you mix the new.');
      const name = slot === 'ph' ? (d.ph.way === 'up' ? 'To raise the pH' : '35% sulfuric acid') : tankSays(book, d, slot);
      const row = W.refill(mixed(book, t.id, name, items), t, { id: opts.id(), job: jobOf(book, t.id, opts.at), at: opts.at, entered: opts.entered,
        gallons: now.holds, remainder: now.added ? cents(now.holds - now.added) : now.left });
      if (now.added) Object.assign(row, { remainder: null, added: now.added });
      const next = saidYes(book, d, slot, time(opts)), mix = next || (broughtIn(book, d, slot) ? rateOf(d, slot) : null);
      if (mix) Object.assign(row, { mix, wasMix: rateOf(d, slot), ...(d.formulaAt ? { formulaAt: d.formulaAt } : {}) });
      if (next) {
        rates[slot] = next;
        Object.assign(row, { recipe: tankSays(book, withRecipe(d, { [slot]: next }), slot),
          items: weighNew(book, d, slot, next, now.added ? cents(now.holds - now.added) : Number(now.left) || 0, now.holds) });
      }
      return { ...row, ratio: t.ratio, pair: isPair(d) };
    });
    const next = Object.keys(rates).length ? withProducts(book, withRecipe(d, rates)) : book;
    return { ...next, reports: { ...book.reports, ...Object.fromEntries(rows.map(r => [r.id, r])) } };
  }
  /** What Undo puts back after some tanks were marked. Marks are reports, so each is voided: a late upload from another device cannot bring it back. */
  function undoMarks(was, after) {
    const fresh = Object.values(after.reports || {}).filter(r => !was.reports?.[r.id]);
    const undo = { ...after, voids: { ...after.voids, ...Object.fromEntries(fresh.map(r => [r.id, true])) } };
    for (const r of fresh) {
      if (!W.groups(was, r.kind).some(g => g.id === r.job)) undo.cancelled = { ...undo.cancelled, [r.job]: true };
    }
    return undo;
  }
  /** A tank marked empty. Two phones marking the same fill are one mark: the job is the fill that ran out. */
  function empty(book, id, slot, opts) {
    const t = tankOf(book, id, slot, opts.plan ? gardenOf(book, opts.plan, id) : '');
    if (!t) throw Error('This Dosatron has no such tank.');
    const last = W.lastMix(book, t.id);
    if (last && Date.parse(opts.at) < Date.parse(last.chosen.at)) throw Error('This tank was refilled after that time.');
    const job = W.nextJob(book, JSON.stringify(['empty', W.cycle(book, t.id)]));
    const row = { id: opts.id, job, at: opts.at, entered: opts.entered, kind: 'empty', gardenId: t.gardenId, tankId: t.id, beds: [], label: t.name };
    return W.put(book, 'reports', row);
  }
  const time = r => Date.parse(r.at);
  const marks = (book, kind, tid) => W.groups(book, kind).filter(g => g.chosen.tankId === tid).map(g => g.chosen);
  /**
   * The gallons a fill had given by the next one, where that is known; null where it is not: where nobody said what was left, or the days
   * said it, which would prove those same days. A second fill within a day is a correction, and a tank that stood over the winter says
   * nothing about summer. A tank that takes another mix may have been tipped out for it, and what was poured away was not used. The same
   * holds where a fill was written down without its fertilizers, so that the two can't be compared.
   */
  function usedBy(next, fill, held) {
    if (next.remainder == null || !(time(next) - time(fill) >= DAY) || next.at.slice(0, 4) !== fill.at.slice(0, 4)) return null;
    if (!fill.items || !next.items) return null;
    const was = stockOf(fill), now = stockOf(next);
    if (!was || !now || !alike(was, now)) return null;
    const used = held - next.remainder;
    return used > 0 ? used : null;
  }
  /**
   * A tank as last marked: { state: full (it has been filled since it ran out), empty or unknown, at: when, gallons: what that fill left in it,
   * share: that of a full tank, lasted, days, ran }. lasted: the days a full tank lasted, by its last three fills, from each to when it was
   * marked empty, or to the next by the gallons used. days: how long what the last fill left in it lasts by those; null where none is known.
   * ran: the days it took to run out, where it has.
   */
  function level(book, t) {
    const fills = marks(book, 'refill', t.id), empties = marks(book, 'empty', t.id);
    const holds = f => (f?.gallons > 0 ? f.gallons : t.gallons), daysTo = (f, end) => (time(end) - time(f)) / DAY;
    const lasted = [];
    fills.forEach((f, i) => {
      const next = fills[i + 1], held = holds(f);
      const out = empties.find(e => time(e) > time(f) && (!next || time(e) <= time(next)));
      const used = out ? held : next ? usedBy(next, f, held) : null;
      if (used) lasted.push(daysTo(f, out || next) * (t.gallons / used));
    });
    const fill = fills.at(-1), out = empties.at(-1);
    const state = !fill && !out ? 'unknown' : out && (!fill || time(out) > time(fill)) ? 'empty' : 'full';
    const last = lasted.slice(-3), usual = usualDays(last), share = fill ? Math.min(1, holds(fill) / t.gallons) : 1;
    return { state, at: state === 'empty' ? out.at : fill?.at || null, gallons: state === 'empty' ? 0 : fill?.gallons ?? null, share, lasted: last,
      days: usual === null ? null : Math.max(1, Math.round(usual * share)), ran: state === 'empty' && fill ? daysTo(fill, out) : null };
  }
  /** A pair with one tank empty and the other not: the crop gets half its food and nothing looks wrong. */
  function outOfStep(book, d) {
    const states = tanksOf(d).map(t => level(book, t).state);
    return states.length === 2 && states.includes('empty') && !states.every(s => s === 'empty');
  }

  /** One full mix of every tank, for the shelf and the order: { tank, items, empty }. A tank whose mix is not said, or whose acid has no dose, is left out. */
  function batches(book) {
    return all(book).flatMap(d => [...tanksOf(d), phTankOf(d)].filter(Boolean).map(tank => {
      const lb = tank.slot === 'ph' ? acid(book, d).lb : null;
      const items = tank.slot !== 'ph' ? weigh(book, d, tank.slot) : lb == null ? null : W.snapshot(mixed(book, tank.id, '', { [ACID]: lb }), tank.id, 1);
      return { tank, items, empty: level(book, tank).state === 'empty' };
    })).filter(x => x.items);
  }
  /** How many days a full tank usually lasts, by what its last fills lasted; null where none is known. */
  const usualDays = lasted => (lasted?.length ? Math.max(1, Math.round(lasted.reduce((sum, x) => sum + x, 0) / lasted.length)) : null);

  const api = { ACID, USUAL_RATIO, TANK_SIZES, WATERS, PRODUCTS, FORMULAS, all, one, isPair, dosatron, save, placeOnMap, remove, feedPlace, feedBeds, sourceOf, sourceOfAll, bedsFed, seen, gardenOf, mixOf, tanksOf, phTankOf, tankOf,
    weigh, saidYes, leastWater, rateOf, atScale, withRecipe, isNewRecipe, changedFills, undoMarks, batches, feedOf, tooThick, strength, elements, elementShares, baseRecipe, ppmFor, nitrogenWithout, fed, acid, saveWater, oldMix, scaleThen, ranDry, refill, wentIn, empty, level, usualDays, outOfStep };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.LRFDosatrons = api;
})(typeof self !== 'undefined' ? self : this);
