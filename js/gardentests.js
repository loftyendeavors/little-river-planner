/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* The tests of a garden (#1500): what each number is against the range it is judged by, what it was before, and the pounds to feed where a
 * nutrient is low.
 *
 * A lab's reading is judged by the range on its own report, or by the lab's word. EC the grower read themselves is judged by the crop's range,
 * and only where the crop is judged by that way of reading it. With neither there is no low, good or high, only the number.
 * The pounds to feed come from the year's goal, what is on so far, the beds' area and the label. No other advice is worked out here. */
(function (root) {
  'use strict';
  const node = typeof module !== 'undefined' && module.exports;
  const W = node ? require('./waterfeed.js') : root.LRFWaterFeed, LT = node ? require('./labtests.js') : root.LRFLabTests;

  /** NEAR: a goal is met once less than this share of it is to go. The pounds are said to the nearest tenth, which can leave as much. */
  const ACRE = 43560, HAIR = 1e-9, NEAR = 0.05;
  /** Where the good range stands on a tube, from its foot: the same place on every tube, so that they read side by side. */
  const FROM = 0.34, TO = 0.715;
  const NAMES = { soil: 'Soil test', 'soil-extract': 'Soil extract', tissue: 'Leaf test', sap: 'Plant sap test', water: 'Water test' };
  /** Which of the three numbers on a label a reading speaks of. */
  function nutrientOf(kind, analyte) {
    if (kind === 'water') return '';
    const name = String(analyte).trim().toLowerCase();
    if (/potassium|potash|k2o|^k$/.test(name)) return 'k';
    if (/phosph|p2o5|^p$/.test(name)) return 'p';
    return /nitrate|ammonium|nitrogen|^n$|no3|nh4/.test(name) ? 'n' : '';
  }

  /** How high a number stands on its tube, 0 to 1. Under the range it is a share of the way from nothing; over it the scale goes on as inside. */
  function heightOf(value, [low, high]) {
    const at = value < low ? FROM * value / low : FROM + (TO - FROM) * (value - low) / (high - low);
    return Math.max(0, Math.min(1, at));
  }

  /** One number: { name, value, num, unit, method, range, word, off, height, nutrient }. word: 'low', 'in-range', 'high' or ''. off: how far past the range. */
  function readingOf(kind, r) {
    const value = LT.numeric(r.value), range = r.range || null, word = LT.readingWord(r), off = !range || value === null ? null : word === 'low' ? range[0] - value : word === 'high' ? value - range[1] : 0;
    return { name: r.analyte, value: r.value, num: value, unit: r.unit || '', method: r.method || '', range, word, off, height: range && value !== null ? heightOf(value, range) : null, nutrient: nutrientOf(kind, r.analyte) };
  }

  /** The bed a reading was taken in, or the beds, in words: "bed 2", "beds 2, 3 and a former bed", or nothing for the whole garden. */
  function bedWords(plan, ids) {
    const beds = ids.map(id => (plan.beds || []).find(b => b.id === id)).filter(Boolean), gone = ids.length - beds.length;
    const names = beds.map(b => String(b.bed ?? b.id)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), all = [...names, ...(gone ? [gone === 1 ? 'a former bed' : `${gone} former beds`] : [])];
    return `${names.length ? `bed${names.length > 1 ? 's' : ''} ` : ''}${all.length > 1 ? `${all.slice(0, -1).join(', ')} and ${all.at(-1)}` : all.join('')}`;
  }

  /**
   * Every test of a garden, the newest first: { id, from: 'lab' | 'own' | 'ec', day, name, beds, readings, test | check, planting, target }.
   * gardenId '' is the farm's own: tests of a water source, which belong to no garden. own: a pH or an EC read with the grower's meter. ec: an EC read for a planting.
   */
  function list(plan, book, gardenId) {
    const labs = LT.all(book).filter(t => t.gardenId === gardenId).map(test => {
      const own = LT.byHand(test), beds = bedWords(plan, test.bedIds), what = own ? `My ${test.readings.map(r => r.analyte).join(' and ')} meter` : NAMES[test.kind] || 'Lab test';
      return { id: test.id, from: own ? 'own' : 'lab', day: test.date, name: [what, own ? '' : test.sampleName, beds].filter(Boolean).join(', '), beds: test.bedIds, readings: test.readings.map(r => readingOf(test.kind, r)), test };
    });
    const checks = W.fertilityChecks(book).map(check => {
      const planting = (plan.plantings || []).find(p => p.id === check.plantingId) || null, bedId = planting?.bedId || check.bedId, bed = (plan.beds || []).find(b => b.id === bedId);
      if ((bed?.gardenId || check.gardenId || '') !== gardenId) return null;
      const target = W.cropTargetFor(book, planting || { cropId: check.cropId, bedId }, plan), range = target && target.judgedBy === check.method && target.rootMax > target.rootMin ? [target.rootMin, target.rootMax] : null;
      const readings = [{ analyte: 'EC', value: check.ec, unit: 'mS/cm', method: W.FERTILITY_METHOD_LABELS[check.method] || '', range }, ...(check.ph === undefined ? [] : [{ analyte: 'pH', value: check.ph, unit: '', method: '' }])];
      return { id: check.id, from: 'ec', day: check.date, name: [check.method === 'lab' ? 'EC from a lab' : 'My EC meter', bedId ? bedWords(plan, [bedId]) : ''].filter(Boolean).join(', '), beds: bedId ? [bedId] : [], readings: readings.map(r => readingOf('soil', r)), check, planting, target };
    }).filter(Boolean);
    return [...labs, ...checks].sort((a, b) => String(b.day).localeCompare(String(a.day)) || String(a.id).localeCompare(String(b.id)));
  }

  /** The readings as they stand side by side: what is low first, then as the report has them. */
  const inOrder = readings => [...readings.filter(r => r.word === 'low'), ...readings.filter(r => r.word !== 'low')];
  /** The number a test opens on: the first that is low, then the first that is high, then the first. */
  const leadOf = readings => readings.find(r => r.word === 'low') || readings.find(r => r.word === 'high') || readings[0] || null;

  /** The last time the same thing was read the same way in the same place: { value, day }, or null. Another method or unit is another number. */
  function before(tests, entry, reading) {
    const place = JSON.stringify(entry.beds), kind = entry.test?.kind || 'ec', same = r => LT.comparable({ analyte: r.name, unit: r.unit, method: r.method }, { analyte: reading.name, unit: reading.unit, method: reading.method });
    for (const other of tests) {
      if (other.id === entry.id || !LT.validDate(other.day) || other.day >= entry.day || (other.test?.kind || 'ec') !== kind || JSON.stringify(other.beds) !== place || (entry.planting && other.planting?.id !== entry.planting.id)) continue;
      const hit = other.readings.find(r => r.num !== null && same(r));
      if (hit) return { value: hit.num, day: other.day };
    }
    return null;
  }
  /** Whether a test is the one to act on for a number: not a year old, and no newer test of its kind tells the same number. */
  function stands(tests, entry, reading, day) {
    if (!LT.validDate(entry.day) || LT.addMonths(entry.day, LT.RENEWAL_MONTHS) < day) return false;
    return !tests.some(x => x.day > entry.day && x.test?.kind === entry.test?.kind && x.readings.some(r => r.word && LT.analyteKey(r.name) === LT.analyteKey(reading.name)));
  }

  /** How much of what was spread on some beds went on the ones asked about, by the size of the beds. One since taken off the Map counts as the usual size of the others. */
  function shareOf(plan, spread, asked) {
    const sizes = spread.map(id => (plan.beds || []).find(b => b.id === id)).map(b => (b && b.w * b.l) || null), known = sizes.filter(Boolean), usual = known.length ? known.reduce((a, b) => a + b, 0) / known.length : 1;
    const of = ids => spread.reduce((sum, id, i) => sum + (ids.includes(id) ? sizes[i] ?? usual : 0), 0);
    return of(asked) / of(spread);
  }

  /**
   * What a low nutrient asks for: { togo, on, beds, lb, product, have, area, why }.
   * fed: what the year's goal is and what is on so far, in pounds an acre ({ goal, soFar, basis, areas, onBeds }). onBeds: the pounds spread on named beds, { beds, n, p, k }.
   * togo: pounds an acre still to go on. A test of some beds is about those: what was spread on them counts for them in full, what went on others not at all,
   * and the rest of the garden's feed evenly. beds: the ones to feed, [] for the whole garden.
   * why, where no pounds can be said: 'gone' (its beds are off the Map), 'goal' (none set), 'unknown' (what is on isn't known), 'met', 'area' or 'product' (none on the shelf has it).
   * The fertilizer is the one that puts the least past the other goals, then one there is enough of, then the richest.
   */
  function feeding(plan, book, entry, reading, fed) {
    const key = reading.nutrient, goal = fed.goal?.[key];
    if (!key || reading.word !== 'low') return null;
    const tested = (plan.beds || []).filter(b => b.active !== false && entry.beds.includes(b.id)), beds = tested.map(b => b.id);
    if (entry.beds.length && !beds.length) return { why: 'gone' };
    if (!(goal > 0)) return { why: 'goal' };
    if (fed.soFar[key] === null) return { why: 'unknown' };
    const basis = fed.basis || 'beds', whole = fed.areas[basis], own = tested.reduce((sum, b) => sum + b.w * b.l, 0);
    // a goal measured over the floor holds the paths too: beds answer for as much of them as they are of the beds
    const area = !beds.length ? whole : basis === 'beds' ? own : fed.areas.beds > 0 ? whole * Math.min(1, own / fed.areas.beds) : 0;
    const onOf = k => (fed.soFar[k] === null || !beds.length || !(whole > 0) || !(area > 0) ? fed.soFar[k] : Math.max(0, fed.soFar[k] + (fed.onBeds || []).reduce((sum, x) => sum + W.perAcre(x[k] * shareOf(plan, x.beds, beds), area) - W.perAcre(x[k], whole), 0)));
    const on = onOf(key), togo = goal - on;
    if (togo <= goal * NEAR) return { why: 'met', on };
    if (!(area > 0)) return { why: 'area', togo };
    const needed = togo * area / ACRE, offers = W.values(book.products).filter(p => p[key] > 0).map(product => {
      const lb = needed / (product[key] / 100), stock = W.stock(book, product.id), have = stock.balance === null || stock.review || stock.timing || stock.uncertain || stock.balance < 0 ? null : stock.balance;
      const over = ['n', 'p', 'k'].filter(k => k !== key && product[k] > 0).reduce((sum, k) => sum + (fed.goal[k] > 0 && fed.soFar[k] !== null ? Math.max(0, onOf(k) + togo * product[k] / product[key] - Math.max(fed.goal[k], onOf(k))) : 0), 0);
      return { product, lb, have, over };
    });
    offers.sort((a, b) => (Math.abs(a.over - b.over) > HAIR ? a.over - b.over : Number(b.have >= b.lb && b.have !== null) - Number(a.have >= a.lb && a.have !== null) || b.product[key] - a.product[key] || (a.product.id < b.product.id ? -1 : 1)));
    return offers.length ? { togo, on, beds, area, needed, why: '', product: offers[0].product, lb: offers[0].lb, have: offers[0].have } : { why: 'product', togo };
  }

  /**
   * Whether a feeding planned from a test is written down: a spread with that nutrient in it, on beds the test is of, entered since it was planned.
   * It goes by when it was entered, for the day it is given can be before the plan.
   */
  function written(book, gardenId, entry, key, since) {
    const meets = beds => !beds.length || !entry.beds.length || beds.some(id => entry.beds.includes(id));
    return W.groups(book, 'spread').some(({ chosen }) => chosen.gardenId === gardenId && String(chosen.entered || chosen.at) >= since && meets(chosen.beds || []) && Object.values(chosen.items).some(x => x[key] > 0));
  }

  const api = { NAMES, FROM, TO, nutrientOf, heightOf, readingOf, bedWords, list, inOrder, leadOf, before, stands, feeding, written };
  if (node) module.exports = api;
  else root.LRFGardenTests = api;
})(typeof self !== 'undefined' ? self : globalThis);
