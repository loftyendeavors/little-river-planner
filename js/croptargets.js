/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* How much nitrogen, and for tomatoes under cover how much potash (K2O), a planting is to be given: pounds an acre of planted ground, center to
 * center. Fertilizer to supply over the crop's whole life, not all that it takes up: what the soil itself gives is already left out.
 *
 * Sources, opened December 30, 2026: New England Vegetable Management Guide (the field rates), University of Vermont Extension, tomatoes in soil
 * under cover (2.5 lb of nitrogen for 1,000 lb of fruit, 400 lb at the most, and its potash table), University of Maryland (parsley and dahlias),
 * University of Massachusetts (cut flowers, brambles). Outdoors the 2.5 lb is the tunnel rule borrowed. The steps for peppers and potatoes are the
 * nitrogen in what is picked.
 *
 * A target starts low: at the yield the published rate was made for, or at the yield planned where that is less. Feeding for more waits until
 * picking shows that the crop is on course for it, because feed does not bring a yield that light, spacing or disease holds down.
 *
 * Pure rules only: no screen, and nothing saved. A target raised by hand is the planting's own `raisedN`. */
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const E = node ? require('./engine.js') : root.LRFEngine;
  const F = node ? require('./forecast.js') : root.LRFForecast;

  const POUNDS = { lb: 1, oz: 1 / 16, kg: 2.20462, g: 0.00220462 };
  const COVER = ['tunnel', 'heated'], FIELD = ['field'];
  // from: the yield in pounds an acre that n feeds. per: more or less nitrogen for each 1,000 lb. least, most: never past these.
  // where: the ground it holds for; without it, any bed in the soil. An unlisted crop has no target: none was found that holds for it.
  const RULES = [
    { name: /tomato(?!\s*(?:pepper|berry))/i, where: COVER, n: 300, from: 120000, per: 2.5, least: 100, most: 400, k: 400, provisional: true },
    { name: /tomato(?!\s*(?:pepper|berry))/i, where: FIELD, n: 160, from: 64000, per: 2.5, least: 140, most: 245 },
    { name: /pepper(?!mint|cress)/i, not: /season/i, where: FIELD, n: 140, from: 24000, per: 2, least: 140, most: 185 },
    { name: /potato/i, not: /sweet/i, n: 145, from: 28000, per: 3, least: 120, most: 180 },
    { name: /carrot/i, n: 90, from: 40000, most: 125 },
    { name: /cabbage/i, not: /chinese|napa/i, n: 160 },
    { name: /\bkale\b/i, not: /sea kale/i, n: 160 },
    { name: /onion/i, not: /green|spring|bunching/i, n: 140 },
    { name: /radish/i, n: 50 },
    { name: /turnip/i, where: FIELD, n: 50 },
    { name: /bean/i, not: /pole|runner|fava|broad|soy/i, n: 50 },
    { name: /eggplant/i, n: 90 },
    { name: /cucumber/i, where: FIELD, n: 90 },
    { name: /lettuce|salanova|little gem/i, not: /mix|baby/i, where: FIELD, n: 100 },
    { name: /basil/i, n: 120 },
    { name: /parsley/i, n: 160 },
    { name: /dahlia/i, n: 90 },
    { name: /raspberr/i, firstYear: true, n: 40 },
  ];
  const FLOWERS = { n: 65 };

  /** The rule a planting goes by, or null. */
  function ruleOf(eng, p, r) {
    const crop = eng.crop(p.cropId) || r.c, v = eng.variety(p.varietyId), name = String(crop.name || r.c.name || ''), both = `${name} ${v?.name || ''}`, env = eng.envOf(r.b);
    if (!eng.isSoilBed(r.b) || crop.micro || r.c.micro || eng.isCoverCrop(r.c)) return null;
    const named = RULES.filter(x => x.name.test(name) && !(x.not && x.not.test(both)));
    if (RULES.some(x => x.name.test(name))) return named.find(x => (!x.where || x.where.includes(env)) && (!x.firstYear || p.plantedIn === r.field.getFullYear())) || null;
    return F.groupOf(crop, eng.unitOf(crop), eng.plan.lrfNext?.groups) === 'flower' ? FLOWERS : null;
  }

  /**
   * The yield a planting is planned to give, in pounds an acre, culls included: what is thrown away took its nitrogen too. acres: of its whole bed,
   * of which it has its own length and its own share of the rows. null where it is not counted by weight.
   */
  function planned(eng, p, r, acres) {
    const y = eng.yieldOf(p, r), part = r.b.l > 0 && r.len > 0 ? Math.min(1, r.len / r.b.l) : 1;   // len is its length by its share of the rows
    if (!y || !POUNDS[y.unit] || !(y.units > 0) || !(y.mk > 0) || !(acres > 0)) return null;
    return y.units / y.mk * POUNDS[y.unit] / (acres * part);
  }
  const held = (rule, n) => Math.round(Math.max(rule.least || 0, Math.min(rule.most || rule.n, n)));

  /**
   * The target of a planting: { n, k, start, raise, raised, provisional }, or null where the crop has none.
   *   n       nitrogen now: where it starts, or what the grower raised it to
   *   start   where it starts: for the yield the rate was made for, or for the planned one where that is less
   *   raise   what the whole planned yield calls for, never past the most; null where that is no more than the start
   *   k       potash, or null; provisional: it stands only until a soil test says better
   */
  function of(eng, p, { r = eng.calc(p), acres }) {
    const rule = r && ruleOf(eng, p, r);
    if (!rule) return null;
    const lb = planned(eng, p, r, acres), over = lb === null || !rule.from ? 0 : (lb - rule.from) / 1000;
    const start = over < 0 && rule.per ? held(rule, rule.n + over * rule.per) : rule.n;
    const full = over > 0 ? (rule.per ? held(rule, rule.n + over * rule.per) : rule.most) : start, raise = full > start ? full : null;
    const raised = p.raisedN > start && rule.most ? Math.min(rule.most, p.raisedN) : null;
    return { n: raised ?? start, k: rule.k ?? null, start, raise, raised, provisional: !!rule.provisional };
  }

  /** What was picked of a planting before today, against what the plan has of it by then: { picked, planned } in pounds, or null where nothing can be compared yet. */
  function toDate(eng, p, today) {
    const m = F.kept(eng, { year: +today.slice(0, 4) }), day = m.index(E.s2d(today)) - 1, mine = m.rows.flatMap(row => row.plantings.filter(x => x.p.id === p.id).map(x => ({ unit: row.unit, x })));
    if (!mine.length || mine.some(q => !POUNDS[q.unit])) return null;
    const wanted = mine.reduce((t, q) => t + F.share(q.x, 0, day, true) * POUNDS[q.unit], 0);
    const records = (eng.plan.lrfNext?.harvestEntries || []).filter(x => x.plantingId === p.id && x.date < today && POUNDS[x.unit]);
    return wanted > 0 && records.length ? { planned: wanted, picked: records.reduce((t, x) => t + (+x.marketable || 0) * POUNDS[x.unit], 0) } : null;
  }

  /** Whether the grower may raise a target today: { to, picked, planned }, or null. Picking is at or ahead of the plan, and some of the harvest is still to come. */
  function offer(eng, p, target, today) {
    const r = eng.calc(p);
    if (!target?.raise || target.raised || !r || today >= E.d2s(r.last)) return null;
    const got = toDate(eng, p, today);
    return got && got.picked >= got.planned ? { to: target.raise, ...got } : null;
  }

  const api = { RULES, ruleOf, planned, of, toDate, offer };
  if (node) module.exports = api;
  else root.LRFCropTargets = api;
})(typeof self !== 'undefined' ? self : globalThis);
