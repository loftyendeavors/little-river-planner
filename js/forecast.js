/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the harvest forecast.
 *
 * What the plan is expected to yield, day by day: every planting's marketable yield (engine.yieldOf),
 * added up by crop. How it comes in is the crop's harvest pattern: evenly over the days it is picked
 * (a total, or a weekly figure), or all of it the day it is ready. A crop that keeps after picking is
 * then drawn down evenly over the weeks it keeps, so each row has two series: `picked`, what comes
 * out of the ground, and `days`, what there is to sell. With nothing keeping they are the same.
 * A crop is counted in its own unit (heads, bunches, pounds, stems, trays) and different units are
 * never added together.
 *
 * Three kinds of thing are forecast, because that is how they are sold: vegetables (with herbs and
 * fruit), microgreen trays, and flower stems.
 *
 * A planting is grown to sell unless it is marked for personal use (useOf): on the planting, or on its
 * bed, or on its garden. A personal planting is picked like any other and is worth nothing here: its
 * quantities are in the rows, its dollars are not. build(engine, { use: 'commercial' | 'personal' })
 * counts one kind only; the list that is sent is the commercial one.
 *
 * A part of the farm that is switched off (js/features.js) is counted up to the day it was left out: what was picked before that
 * day stays, also while it is still in store and sold later, and no picking from that day on is counted. goes() says beforehand
 * what a part would take with it.
 *
 * No DOM and no storage in this file. It runs in the browser and in Node.
 *
 *   const model = LRFForecast.build(engine);
 *   LRFForecast.sum(model.rows[0].days, i0, i1)      -> how much of that crop from day i0 to day i1
 *   LRFForecast.periods(model, 'week')               -> the columns of a week-by-week table
 *   LRFForecast.kept(engine, options)                -> the same as build, worked out once for an engine and its options
 *   LRFForecast.byMonth(engine, cropId)              -> what a crop is forecast to sell, month by month
 *   LRFForecast.goes(engine, 'towers', '2027-07-08') -> what leaves the forecast if a part is left out from a day on
 *
 * An engine is made afresh for every change to the plan (js/app.js), so a forecast kept for an engine is the forecast of
 * that plan for as long as the engine is the plan's: a change makes a new engine, and the new engine has nothing kept.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./engine.js'), require('./features.js'));
  else root.LRFForecast = factory(root.LRFEngine, root.LRFFeatures);
})(typeof self !== 'undefined' ? self : this, function (E, Features) {
  'use strict';
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const GROUPS = [['produce', 'Vegetables', 'Vegetables, herbs and fruit'], ['micro', 'Microgreens', 'Microgreen trays'], ['flower', 'Flowers', 'Flower stems']];
  // Cut flowers by name. A crop counted in stems is a flower whatever it is called; the grower can move any crop.
  const FLOWER = new RegExp('\\b(' + ['ageratum', 'agrostemma', 'alyssum', 'amaranthus', 'ammi', 'ammobium', 'anemone', 'artemisia', 'asclepias', 'aster', 'atriplex', 'bachelor', 'bells of ireland', 'bupleurum',
    'calendula', 'calla', 'campanula', 'carthamus', 'safflower', 'celosia', 'centaurea', 'cerinthe', 'clarkia', 'columbine', 'cosmos', 'craspedia', 'crocus', 'cynoglossum', 'dahlia', 'daucus', 'delphinium',
    'dianthus', 'sweet william', 'didiscus', 'digitalis', 'foxglove', 'dusty miller', 'echinacea', 'echinops', 'eryngium', 'eucalyptus', 'euphorbia', 'geranium', 'gladiol\\w*', 'gomphrena', 'gypsophila',
    'helipterum', 'hibiscus', 'larkspur', 'lavender', 'lil(?:y|ies)', 'lisianthus', 'lupine', 'marigold', 'matricaria', 'feverfew', 'monarda', 'morning glory', 'narcissus', 'daffodil', 'nicotiana', 'nigella',
    'orlaya', 'peon(?:y|ies)', 'petunia', 'phacelia', 'phlox', 'popp(?:y|ies)', 'portulaca', 'queen anne', 'ranunculus', 'rudbeckia', 'black[- ]eyed susan', 'salvia', 'saponaria', 'scabiosa', 'snapdragon', 'statice',
    'stock', 'strawflower', 'sunflowers?', 'sweet peas?', 'tithonia', 'tulips?', 'verbena', 'viola', 'pansy', 'yarrow', 'xeranthemum', 'zinnias?'].join('|') + ')\\b', 'i');

  // ── personal use or commercial ──
  const said = record => record && (record.use === 'personal' || record.use === 'commercial') ? record.use : null;
  const whose = (use, by) => ({ use, personal: use === 'personal', by });
  /** A space's own word, or its garden's, or commercial: { use, personal, by: 'bed' | 'garden' | 'default' }. */
  function useOfBed(eng, bed) {
    const own = said(bed);
    if (own) return whose(own, 'bed');
    const garden = said(bed && eng.gardenOf(bed));
    return garden ? whose(garden, 'garden') : whose('commercial', 'default');
  }
  /** Whom a planting is grown for: its own word, or its bed's, or its garden's, or commercial. by: 'planting' | 'bed' | 'garden' | 'default'. */
  function useOf(eng, p) {
    const own = said(p);
    return own ? whose(own, 'planting') : useOfBed(eng, p && eng.bedOf(p.bedId));
  }
  /**
   * A recorded pick keeps what it was grown for (#771): the word written on it (`use`, at the day it was recorded), or else, for a
   * row saved without one, what its planting says now. null where there is neither: that pick's use is not known.
   */
  function pickUse(eng, entry) {
    const planting = entry && eng.planting(entry.plantingId);
    return said(entry) || (planting ? useOf(eng, planting).use : null);
  }
  /** useOf read from a plan's own records, with no engine: planting id -> 'commercial' | 'personal', null where the plan lacks it. */
  function usesOf(plan) {
    const byId = key => new Map((Array.isArray(plan && plan[key]) ? plan[key] : []).filter(Boolean).map(x => [x.id, x]));
    const plantings = byId('plantings'), beds = byId('beds'), gardens = byId('gardens');
    return id => {
      const p = plantings.get(id);
      if (!p) return null;
      const bed = beds.get(p.bedId);
      return said(p) || said(bed) || said(bed && gardens.get(bed.gardenId)) || 'commercial';
    };
  }
  /**
   * The picks a change of use would reword: a change of Grown for sale applies going forward. `before` and `after` are the plan
   * either side of the change. Each row saved without a word that the two read differently is given the one `before` reads, so it
   * stays where it was. Returns the list to keep in `after`, or null where no row needs it. Nothing is written until a use changes.
   */
  function keptPicks(before, after) {
    const list = after && after.lrfNext && after.lrfNext.harvestEntries;
    if (!Array.isArray(list)) return null;
    const bare = list.filter(x => x && !said(x));
    if (!bare.length) return null;
    const was = usesOf(before), is = usesOf(after);
    // a row that had its word before the change is an Undo giving the word back: it is not written again
    const had = new Set(((before && before.lrfNext && before.lrfNext.harvestEntries) || []).filter(x => x && said(x)).map(x => x.id));
    let out = null;
    for (const entry of bare) {
      const use = had.has(entry.id) ? null : was(entry.plantingId);
      if (use && use !== is(entry.plantingId)) (out = out || list.slice())[list.indexOf(entry)] = { ...entry, use };
    }
    return out;
  }
  /** What a record would be with nothing said on it: a planting follows its bed, a bed its garden, a garden is commercial. */
  function follows(eng, kind, record) {
    if (kind === 'planting') return useOfBed(eng, record && eng.bedOf(record.bedId)).use;
    if (kind === 'bed') return said(record && eng.gardenOf(record)) || 'commercial';
    return 'commercial';
  }

  /** Which of the three a crop is sold as. `own` is the grower's say: { cropId: 'produce' | 'flower' }. */
  function groupOf(crop, unit, own) {
    if (!crop) return 'produce';
    if (crop.micro) return 'micro';
    const said = own && own[crop.id];
    if (said === 'flower' || said === 'produce') return said;
    return /^stems?$/i.test(String(unit || '')) || FLOWER.test(String(crop.name || '')) ? 'flower' : 'produce';
  }
  /** "12 heads", "3.5 lb", "40 bunches", "6 trays", "25" for things counted singly. */
  const PLURAL = { head: 'heads', bunch: 'bunches', stem: 'stems', bouquet: 'bouquets', tray: 'trays', pint: 'pints', quart: 'quarts', bag: 'bags', case: 'cases', box: 'boxes', each: '', lb: 'lb', oz: 'oz', bu: 'bu', kg: 'kg', g: 'g' };
  function unitWord(n, unit, group) {
    const u = String(unit || 'each');
    if (group === 'flower' && /^(each|stems?)$/i.test(u)) return Math.abs(n - 1) < 1e-9 ? 'stem' : 'stems';
    if (Math.abs(n - 1) < 1e-9) return u === 'each' ? '' : u;
    return Object.prototype.hasOwnProperty.call(PLURAL, u) ? PLURAL[u] : u;
  }
  /** A quantity a chef can order against: whole numbers once there are ten, one decimal below. Never rounded up to something that is not there. */
  function shown(n) {
    if (!(n > 0)) return 0;
    return n >= 10 ? Math.floor(n + 1e-6) : Math.floor(n * 10 + 1e-6) / 10;
  }
  // One formatter for each of the two forms, made once (#256): making one at every call was a third of drawing the Forecast's table.
  const WHOLE = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const TENTH = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  const fmt = n => (n >= 10 ? WHOLE : TENTH).format(Number(n));
  /** "Micro · Arugula" is listed under Microgreens as "Arugula". */
  const short = name => String(name || '').replace(/^micro\s*[·-]?\s*/i, '').trim() || String(name || '');
  const amount = (n, unit, group) => { const v = shown(n), w = unitWord(v, unit, group); return `${fmt(v)}${w ? ' ' + w : ''}`; };
  // Things sold by the piece: a list to send says them in whole numbers. Weighed things keep their decimal below ten.
  const WEIGHED = ['lb', 'oz', 'kg', 'g', 'bu'];
  const counted = unit => !WEIGHED.includes(String(unit || 'each'));
  /** A quantity in the list to send: a thing counted is a whole number, rounded down; one sold singly reads "each". */
  function sendShown(n, unit) { return counted(unit) ? (n > 0 ? Math.floor(n + 1e-6) : 0) : shown(n); }
  function sendAmount(n, unit, group) {
    const v = sendShown(n, unit), w = unitWord(v, unit, group);
    return `${fmt(v)} ${w || 'each'}`;
  }

  /**
   * The forecast for one season. options: { year, groups: the grower's own sorting of crops, use }.
   * rows are one per crop and unit, each with a quantity for every day of the year; a crop that sells more than one thing has a
   * row for each (`thing`: the thing's id, `sold`: its name; the crop's own line has neither).
   * use: 'commercial' or 'personal' counts only those plantings; without it every planting is counted, and a personal
   * one gives its quantity and no dollars. `personal` is how many plantings of the season are marked for personal use,
   * whichever were counted.
   * only: { part, from } counts nothing but the pickings of one part of the farm from a day on (part null: of the whole farm).
   */
  function build(eng, options = {}) {
    const plan = eng.plan, year = +options.year || +(plan.settings && plan.settings.year) || new Date().getFullYear();
    const start = new Date(year, 0, 1), n = Math.round(E.dayDiff(new Date(year + 1, 0, 1), start)), own = options.groups || (plan.lrfNext && plan.lrfNext.groups) || null;
    const rows = new Map(), unset = [], at = d => Math.round(E.dayDiff(d, start));
    const use = options.use === 'commercial' || options.use === 'personal' ? options.use : 'all';
    let counted = 0, marked = 0;
    const keepOf = y => Math.max(1, Math.round((y.keep || 0) * 7));
    // which pickings count, as day numbers: those of a part left out stop before its day, and `only` starts at the day it is asked for
    const only = options.only || null, since = only ? at(E.s2d(only.from)) : -Infinity, ends = new Map([[null, Infinity]]);
    // with every part on and none asked for, no planting is asked which part it stands in
    const parted = !!only || Features.LIST.some(f => Features.offFrom(plan, f.key) !== null);
    const endOf = side => {
      if (!ends.has(side)) {
        const day = Features.offFrom(plan, side);
        ends.set(side, day === null ? Infinity : day ? at(E.s2d(day)) : -Infinity);
      }
      return ends.get(side);
    };
    for (const p of plan.plantings || []) {
      const r = eng.calc(p);
      if (!r || eng.offGround(p, r) || !(r.harvestDays > 0)) continue;
      const side = parted ? Features.partOf(eng, r.b) : null, stop = endOf(side), counts = i => i >= since && i < stop;
      if (only && only.part && only.part !== side) continue;
      const y0 = eng.yieldOf(p, r);
      if (!y0) continue;                                            // a cover crop: nothing to pick
      // what it gives of each thing the crop sells: the crop's own line alone, as always, unless another thing counts for it.
      // A thing's row is listed with its crop (a flower's bouquets among the flowers), whatever unit the thing is sold by.
      const parts = (eng.soldOf && eng.soldOf(p, r, y0)) || [y0];
      // picked only after the year: a thing first picked before its crop's days to harvest (E2c part 2) may still fall in it
      if (!parts.some(y => at(y.first || r.first) < n)) continue;
      // a planting picked before the year is in it while what it gave is still to sell: stock carried in across Jan 1
      if (!parts.some(y => at(y.last || r.last) + keepOf(y) - 1 >= 0)) continue;
      if (!parts.some(y => at(y.first || r.first) < stop && at(y.last || r.last) >= since)) continue;
      const personal = useOf(eng, p).personal;
      if (personal) marked++;
      if (use !== 'all' && personal !== (use === 'personal')) continue;
      let any = false;
      for (const part of parts) {
        const y = personal ? { ...part, price: 0 } : part;              // grown for the farm's own table: picked, and not sold
        const crop = eng.crop(p.cropId) || r.c, key = p.cropId + '|' + y.unit + (y.thing ? '|' + y.thing : '');
        let from = y.first || r.first, to = y.last || r.last;
        let row = rows.get(key);
        if (!row) {
          row = { key, cropId: p.cropId, name: short(crop.name || r.c.name || 'Crop') + (y.thing ? ' · ' + y.name : ''), unit: y.unit, group: groupOf(crop, y.thing ? eng.unitOf(crop) : y.unit, own), color: eng.cropColor(r.c), days: new Float64Array(n), picked: new Float64Array(n), value: new Float64Array(n),
            total: 0, pickedTotal: 0, worth: 0, plantings: [], varieties: new Map(), unset: 0, first: null, last: null, keeps: 0, patterns: new Set(), ...(y.thing ? { thing: y.thing, sold: y.name } : {}),
            // of `days` and `value`: what was picked before Jan 1 and is still to sell (carried in); and what is to sell after Dec 31 (in no figure here)
            carried: new Float64Array(n), carriedValue: new Float64Array(n), carriedTotal: 0, carriedWorth: 0, carriedFrom: [], after: 0, afterWorth: 0 };
          rows.set(key, row);
        }
        // a young stand that gives nothing yet is not a yield that works out to nothing: it is picked from a later year (E2c part 2)
        if (y.set && y.age && !(y.age.share > 0)) continue;
        // nor is a planting the grower counted no plants into
        if (y.stood === 0) continue;
        // a first thing that is left nothing by the others is not a yield that works out to nothing
        if ((!y.set || !(y.units > 0)) && !(parts.length > 1 && y.set)) { row.unset++; unset.push({ p, r, why: y.set ? 'its yield works out to nothing' : 'no yield is set for this crop' }); if (!y.set) continue; }
        // the days it is picked: its harvest period, or a thing's own days (which may start before the planting's first picking)
        let picked = [];
        for (let d = new Date(from), i = at(d); d <= to; d = E.addDays(d, 1), i++) if (y.first || eng.pickedOn(r, d)) picked.push(i);
        if (!picked.length || !(y.units > 0)) continue;
        const rate = y.units / picked.length, once = y.pattern === 'once', trimmed = !once && !picked.every(counts);
        // where only some of its days count, each gives what it gives of the whole harvest; all of a crop picked once goes by its one day
        if (once ? !counts(picked[0]) : !picked.some(counts)) continue;
        if (trimmed) {
          picked = picked.filter(counts);
          from = E.addDays(start, picked[0]);
          to = E.addDays(start, picked[picked.length - 1]);
        }
        const lots = once ? [[picked[0], y.units]] : picked.map(i => [i, rate]), vId = p.varietyId || '', v = eng.variety(p.varietyId);
        let variety = row.varieties.get(vId);
        if (!variety) { variety = { id: vId, name: v && v.name ? v.name : 'No variety chosen', days: new Float64Array(n), picked: new Float64Array(n), value: new Float64Array(n), total: 0, worth: 0, carried: new Float64Array(n), carriedValue: new Float64Array(n), carriedTotal: 0, carriedWorth: 0 }; row.varieties.set(vId, variety); }
        // what comes out of the ground each day, and what there is to sell: a crop that keeps is drawn down evenly over the weeks it keeps.
        // `carry` is the part of `avail` picked before the year (a day number below 0): stock carried in, kept apart so it is shown apart
        const keep = keepOf(y), lo = picked[0], span = picked[picked.length - 1] - lo + keep, out = new Float64Array(span), avail = new Float64Array(span), carry = new Float64Array(span);
        for (const [i, q] of lots) {
          out[i - lo] += q;
          for (let k = 0; k < keep; k++) { avail[i - lo + k] += q / keep; if (i < 0) carry[i - lo + k] += q / keep; }
          const from = i < 0 && i + keep > 0 ? E.addDays(start, i).getFullYear() : null;   // the year a lot still to sell in this one was picked in
          if (from !== null && !row.carriedFrom.includes(from)) row.carriedFrom.push(from);
        }
        let inYear = 0, cut = 0, carried = 0, after = 0;
        for (let k = 0; k < span; k++) {
          const i = lo + k;
          if (i >= n) { after += avail[k]; continue; }
          if (i < 0) continue;
          if (out[k]) { row.picked[i] += out[k]; variety.picked[i] += out[k]; cut += out[k]; }
          if (avail[k]) { row.days[i] += avail[k]; row.value[i] += avail[k] * y.price; variety.days[i] += avail[k]; variety.value[i] += avail[k] * y.price; inYear += avail[k]; }
          if (carry[k]) { row.carried[i] += carry[k]; row.carriedValue[i] += carry[k] * y.price; variety.carried[i] += carry[k]; variety.carriedValue[i] += carry[k] * y.price; carried += carry[k]; }
        }
        row.after += after; row.afterWorth += after * y.price;
        if (!(inYear > 0) && !(cut > 0)) continue;
        row.total += inYear; row.pickedTotal += cut; row.worth += inYear * y.price; variety.total += inYear; variety.worth += inYear * y.price; any = true;
        row.carriedTotal += carried; row.carriedWorth += carried * y.price; variety.carriedTotal += carried; variety.carriedWorth += carried * y.price;
        if (keep > 1) row.keeps = Math.max(row.keeps, y.keep);
        row.patterns.add(y.pattern);
        // units: the whole harvest, also where a part left out counts only some of its days; from and to are the days counted
        row.plantings.push({ p, r, units: y.units, inYear, rate, lo, avail, out, carry, carried, pattern: y.pattern, keep: y.keep || 0, i0: Math.max(0, lo), i1: Math.min(n - 1, lo + span - 1), p0: Math.max(0, lo), p1: Math.min(n - 1, picked[picked.length - 1]), price: y.price, personal, ...(y.first || trimmed ? { from, to } : {}), ...(y.ahead ? { ahead: y.ahead } : {}), ...(y.age && y.age.season < 3 ? { age: y.age } : {}) });
        const a = new Date(Math.max(from, start)), z = new Date(Math.min(to, E.addDays(start, n - 1)));
        if (!row.first || a < row.first) row.first = a;
        if (!row.last || z > row.last) row.last = z;
      }
      if (any) counted++;
    }
    const order = { produce: 0, micro: 1, flower: 2 };
    const list = [...rows.values()].filter(r => r.total > 0 || r.unset).sort((a, b) => order[a.group] - order[b.group] || a.name.localeCompare(b.name));
    for (const row of list) row.varieties = [...row.varieties.values()].sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
    // The year's two edges. Carried in: picked before Jan 1, still to sell in the year, and counted in it (in `days`, the totals and
    // the worth, once). After: to sell after Dec 31 from what is picked in the year, picked or still in store: it counts in the next
    // year, where it is carried in, and in no figure of this one. A pound is in the one season it is sold in.
    const edge = (q, w) => { const crops = list.filter(r => r[q] > 1e-9); return { crops: crops.map(r => r.name), total: crops.reduce((t, r) => t + r[q], 0), worth: crops.reduce((t, r) => t + r[w], 0) }; };
    for (const row of list) row.carriedFrom.sort((a, b) => a - b);
    const carried = { ...edge('carriedTotal', 'carriedWorth'), years: [...new Set(list.filter(r => r.carriedTotal > 1e-9).flatMap(r => r.carriedFrom))].sort((a, b) => a - b) }, after = edge('after', 'afterWorth');
    return { year, start, days: n, rows: list, unset, counted, use, personal: marked, keeps: list.some(r => r.keeps > 0), carried, after, date: i => E.addDays(start, i), index: at };
  }

  // ── the forecast kept for an engine and its options ──
  const KEPT = new WeakMap();
  /** The options build reads, said the one way: two calls that would build the same forecast ask for the same kept one. */
  function keyOf(eng, options = {}) {
    const plan = eng.plan || {}, year = +options.year || +(plan.settings && plan.settings.year) || new Date().getFullYear();
    const use = options.use === 'commercial' || options.use === 'personal' ? options.use : 'all';
    return JSON.stringify([year, use, options.groups || null, options.only ? [options.only.part, options.only.from] : null]);
  }
  /**
   * The forecast of an engine's plan, worked out the first time it is asked for with these options and kept with the engine.
   * It is build's own result: the same rows, the same figures. Nothing in it is to be changed by the caller.
   */
  function kept(eng, options = {}) {
    let mine = KEPT.get(eng);
    if (!mine) { mine = new Map(); KEPT.set(eng, mine); }
    const key = keyOf(eng, options);
    if (!mine.has(key)) mine.set(key, build(eng, options));
    return mine.get(key);
  }
  /** Is a forecast with these options kept for this engine? (For the checks: a change to the plan leaves nothing kept.) */
  const isKept = (eng, options = {}) => !!(KEPT.get(eng) && KEPT.get(eng).has(keyOf(eng, options)));
  /**
   * What one crop is forecast to sell, month by month, in one call: its plantings grown to sell, as there is to sell each month
   * (what keeps is counted in the months it is sold). One line a unit or thing the crop is sold as, each with twelve amounts and
   * twelve dollar figures, January first. options: { year }.
   */
  function byMonth(eng, cropId, options = {}) {
    const m = kept(eng, { year: options.year, use: 'commercial' });
    const rows = m.rows.filter(r => r.cropId === cropId).map(r => ({ key: r.key, name: r.name, unit: r.unit, ...(r.thing ? { thing: r.thing } : {}),
      sold: monthly(m, r.days), worth: monthly(m, r.value) }));
    return { year: m.year, cropId, months: MONTHS.slice(), rows };
  }
  /** A quantity for every day of a forecast's year, added up by month, January first. */
  const monthly = (m, days) => MONTHS.map((_, k) => sum(days, m.index(new Date(m.year, k, 1)), m.index(new Date(m.year, k + 1, 0))));
  /**
   * What leaves the forecast if a part of the farm (js/features.js: 'towers', 'crates', 'greenhouses') is left out from a day on
   * (YYYY-MM-DD): every picking from that day, in the months it would have been sold. A part that is off by then, or that no crop
   * stands in, takes nothing. What is grown to sell, unless `use` says otherwise. options: { year, use }.
   * worth: the dollars that go; months: the same, January first; crops: a line for each crop and unit, the most dollars first, with
   * its amount and dollars in all and by month; picked: the dollars the whole farm has picked before that day, which stay.
   */
  function goes(eng, part, day, options = {}) {
    const asked = { year: options.year, use: options.use || 'commercial' }, m = kept(eng, { ...asked, only: { part, from: day } });
    const rest = kept(eng, { ...asked, only: { part: null, from: day } }), worthOf = model => model.rows.reduce((n, r) => n + r.worth, 0);
    const crops = m.rows.filter(r => r.total > 0).sort((a, b) => b.worth - a.worth).map(r => ({ key: r.key, cropId: r.cropId, name: r.name, unit: r.unit, group: r.group, ...(r.thing ? { thing: r.thing } : {}),
      total: r.total, worth: r.worth, sold: monthly(m, r.days), months: monthly(m, r.value) }));
    return { part, day, year: m.year, worth: worthOf(m), months: MONTHS.map((_, k) => crops.reduce((n, c) => n + c.months[k], 0)), crops, picked: worthOf(kept(eng, asked)) - worthOf(rest) };
  }

  /**
   * How much of one planting falls between two days: of what there is to sell, or (`picked`) of what comes out of the ground.
   * part: 'carried', only what was picked before the year; 'own', what there is to sell without that; otherwise all of it.
   */
  function share(x, i0, i1, picked, part) {
    const series = picked ? x.out : x.avail, carry = !picked && x.carry && (part === 'carried' || part === 'own') ? x.carry : null;
    let total = 0;
    for (let i = Math.max(i0, x.lo), end = Math.min(i1, x.lo + series.length - 1); i <= end; i++) total += part === 'carried' ? (carry ? carry[i - x.lo] : 0) : series[i - x.lo] - (carry ? carry[i - x.lo] : 0);
    return total;
  }
  const sum = (days, i0, i1) => { let total = 0; for (let i = Math.max(0, i0); i <= i1 && i < days.length; i++) total += days[i]; return total; };
  const monday = d => E.addDays(d, -((d.getDay() + 6) % 7));
  const fullEngine = eng => !!(eng && eng.plan && typeof eng.calc === 'function');
  const supplyUseOf = (model, options) => {
    if (options && (options.use === 'commercial' || options.use === 'personal')) return options.use;
    return model && (model.use === 'commercial' || model.use === 'personal') ? model.use : 'all';
  };
  /**
   * Unrounded supply and picking for one product across [from, to], summing across calendar years
   * when a week or span crosses Dec 31 / Jan 1. Each calendar day is counted once.
   */
  function spanSupply(model, eng, productKey, from, to, options = {}) {
    if (!model || !productKey || !E.validDate(from) || !E.validDate(to) || to < from) {
      return { available: 0, picking: 0 };
    }
    const use = supplyUseOf(model, options);
    const canBuild = fullEngine(eng);
    let available = 0;
    let picking = 0;
    for (let year = from.getFullYear(); year <= to.getFullYear(); year++) {
      const m = year === model.year ? model : (canBuild ? kept(eng, { year, use }) : null);
      if (!m) continue;
      const stock = m.rows.find(r => r.key === productKey);
      if (!stock) continue;
      const i0 = m.index(from);
      const i1 = m.index(to);
      available += sum(stock.days, i0, i1);
      if (stock.picked) {
        picking += sum(stock.picked, i0, i1);
      }
    }
    return { available, picking };
  }
  /**
   * Full Monday–Sunday supply for one product and Monday key (YYYY-MM-DD), summing across calendar
   * years before rounding so New Year commitments count all seven days once.
   */
  function weekSupply(model, eng, productKey, weekKey, options = {}) {
    const start = E.s2d(weekKey);
    if (!E.validDate(start)) {
      return { available: 0, picking: 0 };
    }
    return spanSupply(model, eng, productKey, start, E.addDays(start, 6), options);
  }
  function weekVarietySupply(model, eng, productKey, varietyId, weekKey, options = {}) {
    const start = E.s2d(weekKey);
    if (!E.validDate(start)) return 0;
    const end = E.addDays(start, 6);
    const use = supplyUseOf(model, options);
    const canBuild = fullEngine(eng);
    const wantId = varietyId || '';
    let total = 0;
    for (let year = start.getFullYear(); year <= end.getFullYear(); year++) {
      const m = year === model.year ? model : (canBuild ? kept(eng, { year, use }) : null);
      if (!m) continue;
      const stock = m.rows.find(r => r.key === productKey);
      if (!stock) continue;
      const i0 = m.index(start);
      const i1 = m.index(end);
      for (const v of stock.varieties || []) {
        if ((v.id || '') === wantId) {
          total += sum(v.days, i0, i1);
        }
      }
    }
    return total;
  }
  /** The columns of a table: days, weeks (Monday to Sunday) or months, each with the days of the year it covers. */
  function periods(model, grain, from, to) {
    const out = [], lo = Math.max(0, from == null ? 0 : from), hi = Math.min(model.days - 1, to == null ? model.days - 1 : to);
    if (grain === 'day') { for (let i = lo; i <= hi; i++) { const d = model.date(i); out.push({ key: E.d2s(d), i0: i, i1: i, start: d, end: d, label: String(d.getDate()), top: d.getDate() === 1 || i === lo ? MONTHS[d.getMonth()] : '', weekend: d.getDay() === 0 || d.getDay() === 6, monday: d.getDay() === 1 }); } return out; }
    if (grain === 'month') {
      for (let m = 0; m < 12; m++) { const a = model.index(new Date(model.year, m, 1)), z = model.index(new Date(model.year, m + 1, 0)); if (z < lo || a > hi) continue; out.push({ key: `${model.year}-${String(m + 1).padStart(2, '0')}`, i0: a, i1: z, start: model.date(a), end: model.date(z), label: MONTHS[m], top: '' }); }
      return out;
    }
    for (let d = monday(model.date(lo)); model.index(d) <= hi; d = E.addDays(d, 7)) {
      const a = Math.max(0, model.index(d)), z = Math.min(model.days - 1, model.index(d) + 6), first = model.date(a);
      out.push({ key: E.d2s(d), i0: a, i1: z, start: first, end: model.date(z), label: String(first.getDate()), top: !out.length || first.getDate() <= 7 ? MONTHS[first.getMonth()] : '' });
    }
    return out;
  }
  /** The first and last day of the year anything is picked, as day numbers; null when nothing is. */
  function season(model, rows = model.rows) {
    let lo = -1, hi = -1;
    for (const row of rows) { for (let i = 0; i < model.days; i++) if (row.days[i] > 1e-9) { if (lo < 0 || i < lo) lo = i; break; } for (let i = model.days - 1; i >= 0; i--) if (row.days[i] > 1e-9) { if (i > hi) hi = i; break; } }
    return lo < 0 ? null : { i0: lo, i1: hi };
  }
  /** What is there between two days: one line per crop that has anything, with its varieties. */
  function available(model, i0, i1, options = {}) {
    const out = [];
    const keep = options.all ? n => n > 1e-9 : n => shown(n) > 0;
    for (const row of model.rows) {
      if (options.group && row.group !== options.group) continue;
      const qty = sum(row.days, i0, i1);
      if (!keep(qty)) continue;
      out.push({ row, qty, worth: sum(row.value, i0, i1), varieties: row.varieties.map(v => ({ id: v.id, name: v.name, qty: sum(v.days, i0, i1) })).filter(v => keep(v.qty)) });
    }
    return out;
  }
  /** How many crops some rows stand for: a crop that sells more than one thing has a row for each, and is one crop. */
  const cropCount = rows => rows.filter(r => !r.thing).length + new Set(rows.filter(r => r.thing && !rows.some(q => !q.thing && q.cropId === r.cropId)).map(r => r.cropId)).size;
  /** Does a row add to the stems? Another thing a flower sells does only where it is itself counted in stems (a bouquet is not a stem). */
  const inStems = row => !row.thing || /^(each|stems?)$/i.test(String(row.unit));
  /** The headline figures for a stretch of days. Flowers add up as stems; microgreens as trays; vegetables only as a count of crops and a value. */
  function glance(model, i0, i1) {
    const list = available(model, i0, i1, { all: true });
    const by = g => list.filter(x => x.row.group === g), crops = part => cropCount(part.map(x => x.row));
    return { crops: crops(list), produce: crops(by('produce')), flowers: crops(by('flower')), micros: crops(by('micro')),
      trays: by('micro').reduce((n, x) => n + x.qty, 0), stems: by('flower').filter(x => inStems(x.row)).reduce((n, x) => n + x.qty, 0), worth: list.reduce((n, x) => n + x.worth, 0), list };
  }

  /** The entries a grower sees in one period of the list to send, shared by text and spreadsheet. */
  function offered(model, col, options) {
    const out = [];
    for (const { row, qty, worth, varieties } of available(model, col.i0, col.i1, options)) {
      const amount = sendShown(qty, row.unit);
      if (amount <= 0) continue;
      const breakdown = options.varieties && (varieties.length > 1 || (varieties.length === 1 && varieties[0].id));
      const listed = breakdown ? varieties.map(v => ({ ...v, amount: sendShown(v.qty, row.unit) })).filter(v => v.amount > 0) : [];
      out.push({ row, amount, price: options.prices && worth > 0 ? (worth / qty).toFixed(2) : '', breakdown, varieties: listed });
    }
    return out;
  }

  /** A plain-text availability list, the kind that is pasted into an email or a text to a chef. */
  function text(model, cols, options = {}) {
    const lines = [], farm = options.farm || 'Farm', DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], md = d => `${MONTHS[d.getMonth()]} ${d.getDate()}`;
    const heading = c => options.grain === 'month' ? `${MONTHS[c.start.getMonth()]} ${model.year}` : c.i0 === c.i1 ? `${DAYS[c.start.getDay()]} ${md(c.start)}` : `Week of ${md(c.start)} – ${c.start.getMonth() === c.end.getMonth() ? c.end.getDate() : md(c.end)}`;
    lines.push(`${farm} — what is available`);
    for (const c of cols) {
      const list = offered(model, c, options);
      lines.push('', heading(c));
      if (!list.length) { lines.push('  Nothing forecast.'); continue; }
      for (const [g, , title] of GROUPS) {
        const part = list.filter(x => x.row.group === g);
        if (!part.length) continue;
        lines.push(`  ${title}`);
        for (const x of part) {
          const price = x.price ? ` @ $${x.price}` : '';
          lines.push(`    ${x.row.name}: ${sendAmount(x.amount, x.row.unit, x.row.group)}${price}`);
          for (const v of x.varieties) lines.push(`      ${v.name}: ${sendAmount(v.amount, x.row.unit, x.row.group)}`);
        }
      }
    }
    lines.push('', 'Forecast from the crop plan. Quantities are estimates and move with the weather.');
    return lines.filter((l, i, all) => !(l === '' && all[i - 1] === '')).join('\n');
  }
  /** The reviewed list as a spreadsheet, with a quantity and optional unit price per selected period. */
  function csv(model, cols, options = {}) {
    const cell = v => { let s = String(v == null ? '' : v); if (/^\s*[=+\-@]/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    const dates = cols.flatMap(c => {
      const label = options.grain === 'month' ? `${MONTHS[c.start.getMonth()]} ${model.year}` : E.d2s(c.start);
      return options.prices ? [label, `${label} unit price (USD)`] : [label];
    });
    const out = [['Kind', 'Crop', 'Variety', 'Unit', ...dates]];
    const title = Object.fromEntries(GROUPS.map(([g, t]) => [g, t])), rows = new Map();
    for (const [i, c] of cols.entries()) {
      for (const item of offered(model, c, options)) {
        const { row, varieties } = item;
        if (!rows.has(row)) rows.set(row, { crop: [], varieties: new Map() });
        const record = rows.get(row);
        record.crop[i] = item;
        for (const v of varieties) {
          if (!record.varieties.has(v.id)) record.varieties.set(v.id, []);
          record.varieties.get(v.id)[i] = v;
        }
      }
    }
    const figures = (entries, crop = []) => cols.flatMap((_, i) => {
      // Blank means the preview gave only a crop total. Zero means this row had nothing to offer.
      const item = entries[i], amount = item?.amount ?? (crop[i] && !crop[i].breakdown ? '' : 0);
      return options.prices ? [amount, item?.price || ''] : [amount];
    });
    for (const row of model.rows) {
      const record = rows.get(row);
      if (!record) continue;
      out.push([title[row.group], row.name, 'All', row.unit, ...figures(record.crop)]);
      for (const v of row.varieties) {
        const entries = record.varieties.get(v.id);
        if (entries) out.push([title[row.group], row.name, v.name, row.unit, ...figures(entries, record.crop)]);
      }
    }
    return out.map(r => r.map(cell).join(',')).join('\r\n');
  }
  const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const REQ_FMT = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });
  const normBuyer = s => String(s || '').trim().toLowerCase();
  /** Buyers a season sheet can be addressed to: plan.customers plus any extra buyer named in lrfNext.buyerDemand. */
  function buyers(plan) {
    const out = [];
    const byId = new Map();
    const byName = new Map();
    for (const c of (plan && plan.customers) || []) {
      const name = String((c && c.name) || '').trim();
      if (!name) continue;
      const key = normBuyer(name);
      if (byName.has(key)) continue;
      const rec = { id: (c && c.id) || '', name, key };
      out.push(rec);
      byName.set(key, rec);
      if (rec.id) byId.set(rec.id, rec);
    }
    for (const x of (plan && plan.lrfNext && plan.lrfNext.buyerDemand) || []) {
      const name = String((x && x.buyer) || '').trim();
      if (!name) continue;
      const key = normBuyer(name);
      if ((x.buyerId && byId.has(x.buyerId)) || byName.has(key)) continue;
      const rec = { id: x.buyerId || 'name/' + key, name, key };
      out.push(rec);
      byName.set(key, rec);
      if (rec.id) byId.set(rec.id, rec);
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }
  function median(values) {
    const a = values.slice().sort((x, y) => x - y);
    const mid = Math.floor(a.length / 2);
    return a.length % 2 ? a[mid] : (a[mid - 1] + a[mid]) / 2;
  }
  function fmtMonthList(months) {
    if (months.length <= 1) return months[0] || '';
    if (months.length === 2) return `${months[0]} and ${months[1]}`;
    return `${months.slice(0, -1).join(', ')} and ${months[months.length - 1]}`;
  }
  function fmtDateLong(d) {
    return `${MONTHS[d.getMonth()]} ${d.getDate()}, ${d.getFullYear()}`;
  }
  function fmtMd(d) {
    return `${MONTHS[d.getMonth()]} ${d.getDate()}`;
  }
  function fmtWindow(first, last) {
    return first.key === last.key ? `Week of ${fmtMd(first.start)}` : `${fmtMd(first.start)} – ${fmtMd(last.start)}`;
  }
  const normUnit = u => String(u || '').trim().toLowerCase();
  function validShare(v) {
    return v != null && v !== '' && Number.isFinite(+v) ? Math.max(0, +v) : null;
  }
  function normalizeBuyer(rawBuyer) {
    if (typeof rawBuyer === 'string') {
      return { id: '', name: rawBuyer.trim(), key: normBuyer(rawBuyer) };
    }
    return {
      id: (rawBuyer && rawBuyer.id) || '',
      name: String((rawBuyer && rawBuyer.name) || '').trim(),
      key: normBuyer(rawBuyer && rawBuyer.name),
    };
  }
  /** A customer's share (0..100+) for one crop: per-crop exception, else usual share, else 100. */
  function customerShare(cust, cropId) {
    if (!cust) return 100;
    const shares = cust.shares;
    if (shares && typeof shares === 'object' && Object.prototype.hasOwnProperty.call(shares, cropId)) {
      const exc = validShare(shares[cropId]);
      if (exc !== null) return exc;
    }
    const base = validShare(cust.share);
    return base !== null ? base : 100;
  }
  function normalizeCustomers(list) {
    const out = [];
    const seenId = new Set();
    const seenName = new Set();
    for (const c of Array.isArray(list) ? list : []) {
      if (!c || typeof c !== 'object') continue;
      const id = c.id ? String(c.id) : '';
      const key = normBuyer(c.name);
      if (!id && !key) continue;
      if ((id && seenId.has(id)) || (key && seenName.has(key))) continue;
      if (id) seenId.add(id);
      if (key) seenName.add(key);
      out.push({ id, key, rec: c });
    }
    return out;
  }
  function findCustomerIndex(customers, id, nameKey) {
    if (id) {
      const byId = customers.findIndex(c => c.id && c.id === id);
      if (byId >= 0) return byId;
    }
    if (nameKey) {
      const byName = customers.findIndex(c => c.key && c.key === nameKey);
      if (byName >= 0) return byName;
    }
    return -1;
  }
  function indexDemand(demand, customers, buyer, custRIndex) {
    const byKey = new Map();
    for (const x of Array.isArray(demand) ? demand : []) {
      if (!x || !(Number(x.amount) > 0) || !x.product || !x.week) continue;
      const amt = Number(x.amount);
      const k = `${x.product}\0${x.week}`;
      let slot = byKey.get(k);
      if (!slot) {
        slot = { total: 0, buyerAmt: 0, askedCusts: new Set() };
        byKey.set(k, slot);
      }
      slot.total += amt;
      const ci = findCustomerIndex(customers, x.buyerId || '', normBuyer(x.buyer));
      if (ci >= 0) slot.askedCusts.add(ci);
      const isR = custRIndex >= 0
        ? ci === custRIndex
        : ((buyer.id && x.buyerId === buyer.id) || (buyer.key && normBuyer(x.buyer) === buyer.key));
      if (isR) slot.buyerAmt += amt;
    }
    return byKey;
  }
  /**
   * Share-aware weekly amount for restaurant R on a crop row in one week:
   * - If R asked for the product that week, R gets asked_R,w (the request replaces the share).
   * - Otherwise R gets free_w * share_R(c) / D_w, with free_w = max(0, supply_w - sum asked_b,w)
   *   and D_w = max(sum shares of customers that did not ask, 100 - sum shares of customers that did).
   * - A buyer named only in buyerDemand (not in plan.customers) gets free_w (default share 100).
   */
  function buyerWeekAmount(supply, cropId, slot, customers, custRIndex) {
    const buyerAsked = slot ? slot.buyerAmt : 0;
    if (buyerAsked > 0) return buyerAsked;
    const totalAsked = slot ? slot.total : 0;
    const free = Math.max(0, supply - totalAsked);
    if (!(free > 0)) return 0;
    if (custRIndex < 0) return free;
    const shareR = customerShare(customers[custRIndex].rec, cropId);
    if (!(shareR > 0)) return 0;
    let notAsked = 0;
    let asked = 0;
    for (let i = 0; i < customers.length; i++) {
      const s = customerShare(customers[i].rec, cropId);
      if (slot && slot.askedCusts.has(i)) asked += s;
      else notAsked += s;
    }
    const denom = Math.max(notAsked, 100 - asked);
    return denom > 0 ? (free * shareR) / denom : 0;
  }
  /**
   * One restaurant's share-aware amount for a crop row in one week, given weekly supply,
   * plan.customers and lrfNext.buyerDemand. Pure read; writes nothing.
   */
  function buyerAmount(supply, cropId, product, weekKey, options = {}) {
    const buyer = normalizeBuyer(options.buyer);
    const customers = normalizeCustomers(options.customers);
    const custRIndex = findCustomerIndex(customers, buyer.id, buyer.key);
    const byKey = indexDemand(options.demand, customers, buyer, custRIndex);
    const slot = byKey.get(`${product}\0${weekKey}`) || null;
    return buyerWeekAmount(supply, cropId, slot, customers, custRIndex);
  }
  function customerCropPrice(customer, cropId, unit) {
    if (!customer || !customer.prices || typeof customer.prices !== 'object') return null;
    if (!Object.prototype.hasOwnProperty.call(customer.prices, cropId)) return null;
    const entry = customer.prices[cropId];
    if (!entry || typeof entry !== 'object') return null;
    const u = normUnit(entry.unit);
    if (!u || u !== normUnit(unit)) return null;
    const p = entry.price != null && entry.price !== '' && Number.isFinite(+entry.price) ? +entry.price : 0;
    return p > 0 ? p : null;
  }
  function engineListPrice(eng, cropId, unit, varietyId) {
    if (!eng || typeof eng.harvestFor !== 'function') return null;
    const h = varietyId ? eng.harvestFor(cropId, varietyId) : eng.harvestFor(cropId);
    if (!h) return null;
    const hUnit = h.micro ? 'tray' : (h.unit && h.unit.value);
    if (normUnit(hUnit) !== normUnit(unit)) return null;
    if (h.micro && h.price.mine == null && h.trayPrice && h.trayPrice.allOwn && h.trayPrice.prices.length > 1) {
      const pos = h.trayPrice.prices.filter(v => v > 0);
      if (!pos.length) return '';
      return pos.length === 1 ? pos[0].toFixed(2) : `${pos[0].toFixed(2)}–${pos[pos.length - 1].toFixed(2)}`;
    }
    const p = h.price && h.price.value != null && Number.isFinite(+h.price.value) ? +h.price.value : 0;
    return p > 0 ? p.toFixed(2) : '';
  }
  function engineThingPrice(eng, cropId, thingId, unit) {
    if (!eng || typeof eng.thingsOf !== 'function') return '';
    const t = (eng.thingsOf(cropId) || []).find(x => x && x.id === thingId);
    if (!t || normUnit(t.unit) !== normUnit(unit)) return '';
    const p = t.price != null && Number.isFinite(+t.price) ? +t.price : 0;
    return p > 0 ? p.toFixed(2) : '';
  }
  function resolveRowPrices(row, activeVarieties, customer, eng, showPrice) {
    const varPrices = new Map();
    if (!showPrice) return { price: '', varPrices };
    if (row.thing) {
      const tp = engineThingPrice(eng, row.cropId, row.thing, row.unit);
      for (const v of activeVarieties) varPrices.set(v, tp);
      return { price: tp, varPrices };
    }
    const custPrice = customerCropPrice(customer, row.cropId, row.unit);
    if (custPrice !== null) {
      const cp = custPrice.toFixed(2);
      for (const v of activeVarieties) varPrices.set(v, cp);
      return { price: cp, varPrices };
    }
    if (!eng) return { price: '', varPrices };
    const priceSource = activeVarieties.length
      ? activeVarieties
      : (row.varieties || []).filter(v => v.total > 1e-9);
    if (priceSource.length) {
      const distinct = new Set();
      for (const v of priceSource) {
        const vp = engineListPrice(eng, row.cropId, row.unit, v.id || null);
        const str = vp == null ? '' : vp;
        distinct.add(str);
        if (activeVarieties.includes(v)) varPrices.set(v, str);
      }
      if (distinct.size > 1) return { price: 'priced by variety', varPrices };
      return { price: [...distinct][0] || '', varPrices };
    }
    const cp = engineListPrice(eng, row.cropId, row.unit, null);
    return { price: cp == null ? '' : cp, varPrices };
  }
  function summarizeWeekly(weeklyAmounts, unit, weeks) {
    const active = [];
    for (let i = 0; i < weeks.length; i++) {
      const q = weeklyAmounts[i];
      if (sendShown(q, unit) <= 0) continue;
      active.push({ col: weeks[i], q });
    }
    if (!active.length) return null;
    const weekly = sendShown(median(active.map(x => x.q)), unit);
    if (weekly <= 0) return null;
    return {
      first: active[0].col,
      last: active[active.length - 1].col,
      weeks: active.length,
      weekly,
    };
  }
  function formatReqAmount(n, unit, group) {
    const w = unitWord(n, unit, group);
    return `${REQ_FMT.format(Number(n))} ${w || 'each'}`;
  }
  function formatShortVerdict(entries, shortWeeks, unit, group) {
    if (!shortWeeks.length) return { status: 'covered', shortBy: 0, text: 'The forecast covers it.' };
    const medGap = median(shortWeeks.map(w => w.gap));
    let shortBy = sendShown(medGap, unit);
    if (shortBy <= 0) shortBy = counted(unit) ? 1 : 0.1;
    const shortAmt = sendAmount(shortBy, unit, group);
    if (entries.length === 1) {
      return { status: 'short', shortBy, text: `Forecast short by about ${shortAmt}.` };
    }
    if (shortWeeks.length === 1) {
      return { status: 'short', shortBy, text: `Forecast short by about ${shortAmt} the week of ${fmtMd(shortWeeks[0].col.start)}.` };
    }
    if (shortWeeks.length === entries.length) {
      return { status: 'short', shortBy, text: `Forecast short by about ${shortAmt} a week.` };
    }
    const runMonths = [];
    for (const e of entries) {
      const m = MONTHS_LONG[e.col.start.getMonth()];
      if (!runMonths.includes(m)) runMonths.push(m);
    }
    const shortMonths = [];
    for (const w of shortWeeks) {
      const m = MONTHS_LONG[w.col.start.getMonth()];
      if (!shortMonths.includes(m)) shortMonths.push(m);
    }
    if (shortMonths.length < runMonths.length) {
      return { status: 'short', shortBy, text: `Forecast short by about ${shortAmt} a week in ${fmtMonthList(shortMonths)}.` };
    }
    return { status: 'short', shortBy, text: `Forecast short by about ${shortAmt} a week (${shortWeeks.length} of ${entries.length} weeks).` };
  }
  /**
   * A whole-season planning sheet for one restaurant: one line per crop (and per variety when options.varieties is on),
   * with that restaurant's share-aware availability window and median weekly amount (rounded down via sendShown),
   * list or matching account unit price (never blended worth/qty), and that restaurant's buyerDemand lines grouped into
   * runs of weeks with forecast verdicts against supply minus other buyers' demand. Pure read; writes nothing.
   */
  function seasonSheet(model, options = {}) {
    const farm = options.farm || 'Farm';
    const buyer = normalizeBuyer(options.buyer);
    const customers = normalizeCustomers(options.customers);
    const custRIndex = findCustomerIndex(customers, buyer.id, buyer.key);
    const custR = custRIndex >= 0 ? customers[custRIndex].rec : null;
    const eng = options.engine || null;
    const canBuild = fullEngine(eng);
    const supplyUse = model.use === 'personal' ? 'personal' : 'commercial';
    const demandByKey = indexDemand(options.demand, customers, buyer, custRIndex);
    const dateText = typeof options.date === 'string'
      ? options.date
      : fmtDateLong(options.date instanceof Date ? options.date : new Date());
    const weeks = periods(model, 'week');
    const weekByKey = new Map(weeks.map(c => [c.key, c]));
    const rowByKey = new Map(model.rows.map(r => [r.key, r]));
    const sections = [];
    for (const [g, shortTitle, title] of GROUPS) {
      if (options.group && g !== options.group) continue;
      const items = [];
      for (const row of model.rows) {
        if (row.group !== g) continue;
        const rowSupply = new Array(weeks.length);
        const rowAmounts = new Array(weeks.length);
        const rowCross = new Array(weeks.length);
        for (let i = 0; i < weeks.length; i++) {
          const c = weeks[i];
          const slice = sum(row.days, c.i0, c.i1);
          const slot = demandByKey.get(`${row.key}\0${c.key}`) || null;
          const cross = canBuild && c.i1 - c.i0 < 6 && (slice > 1e-9 || (slot && slot.total > 0));
          rowCross[i] = cross;
          const supply = cross
            ? weekSupply(model, eng, row.key, c.key, { use: supplyUse }).available
            : slice;
          rowSupply[i] = supply;
          rowAmounts[i] = buyerWeekAmount(supply, row.cropId, slot, customers, custRIndex);
        }
        const summary = summarizeWeekly(rowAmounts, row.unit, weeks);
        if (!summary) continue;
        const unitLabel = unitWord(1, row.unit, row.group) || 'each';
        const needVarieties = !!(options.varieties || (options.prices && !row.thing && eng && customerCropPrice(custR, row.cropId, row.unit) === null));
        const cand = [];
        if (needVarieties) {
          for (const v of row.varieties || []) {
            const vAmounts = new Array(weeks.length);
            for (let i = 0; i < weeks.length; i++) {
              const c = weeks[i];
              const vSupply = rowCross[i]
                ? weekVarietySupply(model, eng, row.key, v.id, c.key, { use: supplyUse })
                : sum(v.days, c.i0, c.i1);
              vAmounts[i] = rowSupply[i] > 0 ? vSupply * (rowAmounts[i] / rowSupply[i]) : 0;
            }
            const vs = summarizeWeekly(vAmounts, row.unit, weeks);
            if (vs) cand.push({ id: v.id || '', name: v.name, ...vs, price: '' });
          }
        }
        const pricing = resolveRowPrices(row, cand, custR, eng, !!options.prices);
        for (const v of cand) {
          v.price = pricing.varPrices.get(v) || '';
        }
        const varList = [];
        if (options.varieties) {
          const breakdown = cand.length > 1 || (cand.length === 1 && cand[0].id);
          if (breakdown) varList.push(...cand);
        }
        items.push({
          row,
          cropId: row.cropId,
          key: row.key,
          name: row.name,
          unit: row.unit,
          unitLabel,
          group: row.group,
          ...summary,
          price: pricing.price,
          varieties: varList,
        });
      }
      if (items.length) sections.push({ group: g, short: shortTitle, title, items });
    }
    const requests = [];
    if (buyer.name && Array.isArray(options.demand) && options.demand.length) {
      const byProduct = new Map();
      for (const x of options.demand) {
        if (!x || !(Number(x.amount) > 0)) continue;
        const col = weekByKey.get(x.week);
        if (!col) continue;
        const ci = findCustomerIndex(customers, x.buyerId || '', normBuyer(x.buyer));
        const sameBuyer = custRIndex >= 0
          ? ci === custRIndex
          : Boolean((buyer.id && x.buyerId === buyer.id) || (buyer.key && normBuyer(x.buyer) === buyer.key));
        if (!sameBuyer) continue;
        const row = rowByKey.get(x.product) || null;
        const group = (row && row.group) || groupOf({ id: x.cropId, name: x.name || '' }, x.unit);
        if (options.group && group !== options.group) continue;
        let bucket = byProduct.get(x.product);
        if (!bucket) {
          bucket = {
            product: x.product,
            row,
            name: (row && row.name) || x.name || x.product,
            unit: (row && row.unit) || x.unit || 'each',
            group,
            byWeek: new Map(),
          };
          byProduct.set(x.product, bucket);
        }
        const mon = E.s2d(x.week);
        const reqCol = E.validDate(mon) ? { ...col, start: mon, end: E.addDays(mon, 6) } : col;
        const prev = bucket.byWeek.get(x.week);
        if (prev) prev.amount += Number(x.amount);
        else bucket.byWeek.set(x.week, { week: x.week, col: reqCol, amount: Number(x.amount) });
      }
      const buckets = [...byProduct.values()].sort((a, b) => a.name.localeCompare(b.name));
      for (const bucket of buckets) {
        const ordered = [...bucket.byWeek.values()].sort((a, b) => a.week.localeCompare(b.week));
        const runs = [];
        for (const entry of ordered) {
          const lastRun = runs[runs.length - 1];
          const prevEntry = lastRun && lastRun[lastRun.length - 1];
          const consecutive = prevEntry && Math.round(E.dayDiff(E.s2d(entry.week), E.s2d(prevEntry.week))) === 7;
          const sameAmount = prevEntry && Math.abs(entry.amount - prevEntry.amount) < 1e-9;
          if (consecutive && sameAmount) lastRun.push(entry);
          else runs.push([entry]);
        }
        for (const entries of runs) {
          const shortWeeks = [];
          for (const e of entries) {
            const rawSupply = canBuild && e.col.i1 - e.col.i0 < 6
              ? weekSupply(model, eng, bucket.product, e.week, { use: supplyUse }).available
              : (bucket.row ? sum(bucket.row.days, e.col.i0, e.col.i1) : 0);
            const slot = demandByKey.get(`${bucket.product}\0${e.week}`);
            const otherAsked = slot ? Math.max(0, slot.total - e.amount) : 0;
            const avail = sendShown(Math.max(0, rawSupply - otherAsked), bucket.unit);
            const gap = e.amount - avail;
            if (gap > 1e-9) shortWeeks.push({ week: e.week, col: e.col, gap });
          }
          const v = formatShortVerdict(entries, shortWeeks, bucket.unit, bucket.group);
          const first = entries[0].col;
          const last = entries[entries.length - 1].col;
          const amtText = formatReqAmount(entries[0].amount, bucket.unit, bucket.group);
          const spanText = entries.length === 1
            ? `${amtText}, week of ${fmtMd(first.start)}`
            : `${amtText} a week, ${fmtMd(first.start)} – ${fmtMd(last.start)}`;
          requests.push({
            product: bucket.product,
            name: bucket.name,
            unit: bucket.unit,
            group: bucket.group,
            amount: entries[0].amount,
            first,
            last,
            weeks: entries.length,
            shortWeeks: shortWeeks.length,
            status: v.status,
            shortBy: v.shortBy,
            verdict: v.text,
            line: `${bucket.name}: ${spanText}. ${v.text}`,
          });
        }
      }
    }
    const labels = [];
    for (const sec of sections) {
      for (const item of sec.items) {
        item.label = `${item.name}, ${item.unitLabel}`;
        labels.push(item.label);
        for (const v of item.varieties) labels.push(`  ${v.name}`);
      }
    }
    const maxLabel = labels.reduce((m, s) => Math.max(m, s.length), 0);
    const padTo = Math.min(44, Math.max(24, maxLabel + 3));
    for (const sec of sections) {
      for (const item of sec.items) {
        const parts = seasonLineParts(item.label, item, padTo, '  ');
        item.dots = parts.dots;
        item.detail = parts.detail;
        for (const v of item.varieties) {
          const vp = seasonLineParts(v.name, v, padTo, '    ');
          v.dots = vp.dots;
          v.detail = vp.detail;
        }
      }
    }
    const head = `${farm}, ${model.year} season${buyer.name ? `, for ${buyer.name}` : ''}`;
    const subhead = `Forecast from the crop plan, ${dateText}. Quantities are estimates and move with the weather.`;
    return { farm, year: model.year, buyer, dateText, head, subhead, padTo, sections, requests };
  }
  function formatSheetPrice(price) {
    if (!price) return '';
    if (/^\d/.test(price)) return ` · $${price.replace('–', '–$')}`;
    return ` · ${price}`;
  }
  function seasonLineParts(label, item, padTo, indent) {
    const dots = '.'.repeat(Math.max(3, padTo - (indent.length - 2 + label.length)));
    const price = formatSheetPrice(item.price);
    const detail = `${fmtWindow(item.first, item.last)} · about ${fmt(item.weekly)} a week${price}`;
    return { dots, detail };
  }
  /** Plain-text season-planning sheet for one restaurant (email, copy, print). Never includes variety notes. */
  function seasonText(model, options = {}) {
    const data = seasonSheet(model, options);
    const lines = [data.head, data.subhead];
    if (!data.sections.length) {
      lines.push('', 'Nothing forecast.');
    }
    for (const sec of data.sections) {
      lines.push('', sec.title);
      for (const item of sec.items) {
        lines.push(`  ${item.label} ${item.dots} ${item.detail}`);
        for (const v of item.varieties) {
          lines.push(`    ${v.name} ${v.dots} ${v.detail}`);
        }
      }
    }
    if (data.requests.length) {
      lines.push('', 'What you have asked for');
      for (const req of data.requests) {
        lines.push(`  ${req.line}`);
      }
    }
    return lines.join('\n');
  }
  /** Spreadsheet (CSV) of the season-planning sheet for one restaurant. Never includes variety notes. */
  function seasonCsv(model, options = {}) {
    const cell = v => {
      let s = String(v == null ? '' : v);
      if (/^\s*[=+\-@]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    const data = seasonSheet(model, options);
    const showPrices = !!options.prices;
    const out = [
      ['Kind', 'Crop', 'Variety', 'Unit', 'From', 'To', 'About per week', ...(showPrices ? ['Unit price (USD)'] : [])],
    ];
    for (const sec of data.sections) {
      for (const item of sec.items) {
        out.push([
          sec.short,
          item.name,
          'All',
          item.unit,
          E.d2s(item.first.start),
          E.d2s(item.last.start),
          item.weekly,
          ...(showPrices ? [item.price] : []),
        ]);
        for (const v of item.varieties) {
          out.push([
            sec.short,
            item.name,
            v.name,
            item.unit,
            E.d2s(v.first.start),
            E.d2s(v.last.start),
            v.weekly,
            ...(showPrices ? [v.price] : []),
          ]);
        }
      }
    }
    if (data.requests.length) {
      out.push([]);
      out.push(['What you have asked for', 'Unit', 'Requested per week', 'From', 'To', 'Forecast']);
      for (const req of data.requests) {
        out.push([
          req.name,
          req.unit,
          req.amount,
          E.d2s(req.first.start),
          E.d2s(req.last.start),
          req.verdict,
        ]);
      }
    }
    return out.map(r => r.map(cell).join(',')).join('\r\n');
  }
  /** Weeks, between the first and last harvest of some rows, in which nothing is picked: the gaps a succession would fill. */
  function gaps(model, rows) {
    const s = season(model, rows);
    if (!s) return [];
    const out = [];
    let run = null;
    for (const c of periods(model, 'week', s.i0, s.i1)) {
      const any = rows.some(row => sum(row.days, c.i0, c.i1) > 1e-9);
      if (any) { if (run) { out.push(run); run = null; } continue; }
      if (run) { run.end = c.end; run.i1 = c.i1; run.weeks++; } else run = { start: c.start, end: c.end, i0: c.i0, i1: c.i1, weeks: 1 };
    }
    if (run) out.push(run);
    return out;
  }

  return { GROUPS, MONTHS, useOf, useOfBed, usesOf, pickUse, keptPicks, follows, build, kept, isKept, byMonth, goes, sendAmount, sendShown, counted, sum, spanSupply, weekSupply, share, periods, season, available, glance, text, csv, buyers, buyerAmount, seasonSheet, seasonText, seasonCsv, gaps, groupOf, unitWord, shown, amount, monday, cropCount, inStems };
});
