/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* Little River Farm Planner — the plan's shape, checked where a plan comes in.
 *
 * check(plan) says what is wrong with a plan, as a list of problems { level, where, what }:
 *   hold   the plan is not opened as if it were whole, and nothing is saved over the good one. The rules that already
 *          held somewhere before this file: gardens, beds and plantings are lists; and gardens, beds, plantings, crops,
 *          varieties, seed lots and changes to seed lots (where a plan has them) are records with ids, each id once. And
 *          one more (#187 part B, from #220): a name, a bed's label, a note, a supplier or a code on a garden, bed, planting,
 *          crop, variety or seed lot (and a planting waiting to be placed) is text (or a number), never an object or a list, which the page would take for settings of what it draws.
 *   note   recorded and nothing more: a reference to a bed, garden, crop or variety that is not there; a number that is
 *          not a number (NaN, Infinity); a date that does not read as one; a variety's page address that is not http(s);
 *          a garden's traced ground with fewer than three dots or sides that cross; a garden's place on the Map, or a variety's
 *          short name, with a part outside its bounds (onMap() and shortName() below: whoever reads them leaves that part out); a farm's
 *          place that is none (place() below). A note holds nothing.
 * It never repairs a plan and never changes one: a plan in, a list out.
 *
 * Wired at every way a whole plan comes in (js/app.js): start-up (what this browser has stored, the plan the page ships, the
 * sample), a backup or plan file loaded, the folder's plan, a snapshot gone back to, the cloud's plan opened, a new plan,
 * the newer plan the page ships taken up; and at the joining of two devices' plans (js/merge.js, which takes its hold rules
 * from here). gate(plan, where) is the one call for an entry point: it checks, records and says whether the plan may open.
 * record(where, problems) keeps a count a check can read (counts()) and says the notes on the console.
 */
(function (root) {
  'use strict';

  /**
   * The plan as a file holds it and as the planner works on it. Only what the checks here read is named; tests/plan_shape.cjs
   * lists every place a plan may hold.
   * @typedef {Object} Plan
   * @property {Garden[]} gardens
   * @property {Bed[]} beds
   * @property {Planting[]} plantings
   * @property {Crop[]} [crops]           the plan's own crops; the library's are read beside them
   * @property {Variety[]} [varieties]
   * @property {{ lots?: SeedLot[], adjustments?: SeedChange[] }} [seedInventory]
   *
   * @typedef {{ id: string|number }} Record
   * @typedef {Record & { name?: string, type?: string }} Garden
   * @typedef {Record & { gardenId?: string }} Bed
   * @typedef {Record & { name?: string }} Crop
   * @typedef {Record & { cropId?: string }} Variety
   * @typedef {Record & { lotId?: string|null, batchId?: string, date?: string }} SeedChange
   * @typedef {Record & { quantity?: number }} SeedLot
   * @typedef {Record & { bedId?: string, cropId?: string, varietyId?: string|null, date?: string, sowOn?: string,
   *   workflow?: { history?: { date?: string }[], seedUse?: { date?: string }[] } }} Planting
   *
   * @typedef {Object} Problem
   * @property {'hold'|'note'} level
   * @property {string} where   the place in the plan ("plantings", "plantings.p12.bedId")
   * @property {string} what    in words; a hold's are the words the planner said before this file ("has no beds")
   */

  const isObj = v => v !== null && typeof v === 'object' && !Array.isArray(v);
  const usable = id => typeof id === 'string' || typeof id === 'number';
  /** The ids of a list of records, or null when it is not one: every member an object with an id, no id twice. */
  function idsOf(list) {
    if (!Array.isArray(list)) return null;
    const seen = new Set();
    for (const x of list) { if (!isObj(x) || !usable(x.id) || seen.has(x.id)) return null; seen.add(x.id); }
    return seen;
  }
  const stockOf = plan => (isObj(plan) && isObj(plan.seedInventory) ? plan.seedInventory : null);
  const REQUIRED = ['gardens', 'beds', 'plantings'];
  const BED_MEDIA = ['soil', 'bag', 'container'];
  // the words of each list that the plan's shape types as text (tests/plan_shape.cjs), and no others: a key it names on one list
  // and not another (a planting's "name") is not this rule's to judge. tests/plan_guard_test.cjs holds the two lists to each other
  const TEXT = { gardens: ['name', 'notes'], beds: ['bed', 'note'], plantings: ['note'], crops: ['name', 'note'], varieties: ['name', 'notes', 'supplier', 'sku'], 'seedInventory.lots': ['name', 'note', 'supplier', 'unit', 'lotNumber', 'storageNote'] };
  // a planting waiting to be placed is a planting (tests/plan_shape.cjs ALIAS): held to the plantings' words, on the plan and in
  // the note a saved file keeps of it (lrfNextKeep.keep, which becomes lrfNext as the file opens). Placed, it is a planting
  const WAITING = [['lrfNext.waiting', plan => (isObj(plan.lrfNext) ? plan.lrfNext.waiting : undefined)], ['lrfNextKeep.keep.waiting', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep.waiting : undefined)]];
  const ADVICE_WEEKS = [
    ['lrfNext.waterFeed.weeks', plan => (isObj(plan.lrfNext) && isObj(plan.lrfNext.waterFeed) ? plan.lrfNext.waterFeed.weeks : undefined)],
    ['lrfNextKeep.keep.waterFeed.weeks', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) && isObj(plan.lrfNextKeep.keep.waterFeed) ? plan.lrfNextKeep.keep.waterFeed.weeks : undefined)],
  ];
  const FEED_INJECTORS = [
    ['lrfNext.waterFeed.feedInjectors', plan => (isObj(plan.lrfNext) && isObj(plan.lrfNext.waterFeed) ? plan.lrfNext.waterFeed.feedInjectors : undefined)],
    ['lrfNextKeep.keep.waterFeed.feedInjectors', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) && isObj(plan.lrfNextKeep.keep.waterFeed) ? plan.lrfNextKeep.keep.waterFeed.feedInjectors : undefined)],
  ];
  const LAB_REPORTS = [
    ['lrfNext.waterFeed.labReports', plan => (isObj(plan.lrfNext) && isObj(plan.lrfNext.waterFeed) ? plan.lrfNext.waterFeed.labReports : undefined)],
    ['lrfNextKeep.keep.waterFeed.labReports', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) && isObj(plan.lrfNextKeep.keep.waterFeed) ? plan.lrfNextKeep.keep.waterFeed.labReports : undefined)],
  ];
  const LAB_TEST_KINDS = ['soil', 'soil-extract', 'tissue', 'sap', 'water'];
  const LAB_TESTS = [
    ['lrfNext.waterFeed.labTests', plan => (isObj(plan.lrfNext) && isObj(plan.lrfNext.waterFeed) ? plan.lrfNext.waterFeed.labTests : undefined)],
    ['lrfNextKeep.keep.waterFeed.labTests', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) && isObj(plan.lrfNextKeep.keep.waterFeed) ? plan.lrfNextKeep.keep.waterFeed.labTests : undefined)],
  ];
  const LAB_SAMPLES = [
    ['lrfNext.waterFeed.labSamples', plan => (isObj(plan.lrfNext) && isObj(plan.lrfNext.waterFeed) ? plan.lrfNext.waterFeed.labSamples : undefined)],
    ['lrfNextKeep.keep.waterFeed.labSamples', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) && isObj(plan.lrfNextKeep.keep.waterFeed) ? plan.lrfNextKeep.keep.waterFeed.labSamples : undefined)],
  ];
  const CROP_TARGETS = [
    ['lrfNext.waterFeed.cropTargets', plan => (isObj(plan.lrfNext) && isObj(plan.lrfNext.waterFeed) ? plan.lrfNext.waterFeed.cropTargets : undefined)],
    ['lrfNextKeep.keep.waterFeed.cropTargets', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) && isObj(plan.lrfNextKeep.keep.waterFeed) ? plan.lrfNextKeep.keep.waterFeed.cropTargets : undefined)],
  ];
  const HOUSES = [
    ['lrfNext.houses', plan => (isObj(plan.lrfNext) ? plan.lrfNext.houses : undefined)],
    ['lrfNextKeep.keep.houses', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep.houses : undefined)],
  ];
  const FERTILITY_CHECKS = [
    ['lrfNext.waterFeed.fertilityChecks', plan => (isObj(plan.lrfNext) && isObj(plan.lrfNext.waterFeed) ? plan.lrfNext.waterFeed.fertilityChecks : undefined)],
    ['lrfNextKeep.keep.waterFeed.fertilityChecks', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) && isObj(plan.lrfNextKeep.keep.waterFeed) ? plan.lrfNextKeep.keep.waterFeed.fertilityChecks : undefined)],
  ];
  const SALES = [
    ['lrfNext.sales', plan => (isObj(plan.lrfNext) ? plan.lrfNext.sales : undefined)],
    ['lrfNextKeep.keep.sales', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep.sales : undefined)],
  ];
  const SALE_ITEMS = [
    ['lrfNext.saleItems', plan => (isObj(plan.lrfNext) ? plan.lrfNext.saleItems : undefined)],
    ['lrfNextKeep.keep.saleItems', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep.saleItems : undefined)],
  ];
  /** The names of who bought (js/salesfile.js), and the crops left out of a year's comparison (js/soldlast.js): one text under each key. */
  const SALE_TEXTS = [['saleBuyers', 'names of buyers'], ['saleApart', 'crops left out of a year']].flatMap(([key, words]) => [
    [`lrfNext.${key}`, plan => (isObj(plan.lrfNext) ? plan.lrfNext[key] : undefined), words],
    [`lrfNextKeep.keep.${key}`, plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep[key] : undefined), words],
  ]);
  const BUYER_DEMAND = [
    ['lrfNext.buyerDemand', plan => (isObj(plan.lrfNext) ? plan.lrfNext.buyerDemand : undefined)],
    ['lrfNextKeep.keep.buyerDemand', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep.buyerDemand : undefined)],
  ];
  const KITCHEN_ANSWERS = [
    ['lrfNext.kitchenAnswers', plan => (isObj(plan.lrfNext) ? plan.lrfNext.kitchenAnswers : undefined)],
    ['lrfNextKeep.keep.kitchenAnswers', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep.kitchenAnswers : undefined)],
  ];
  const HARVEST_ENTRIES = [
    ['lrfNext.harvestEntries', plan => (isObj(plan.lrfNext) ? plan.lrfNext.harvestEntries : undefined)],
    ['lrfNextKeep.keep.harvestEntries', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep.harvestEntries : undefined)],
  ];
  const PICKED_TWICE = [
    ['lrfNext.pickedTwice', plan => (isObj(plan.lrfNext) ? plan.lrfNext.pickedTwice : undefined)],
    ['lrfNextKeep.keep.pickedTwice', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep.pickedTwice : undefined)],
  ];
  const WATER_FEED = [
    ['lrfNext.waterFeed', plan => (isObj(plan.lrfNext) ? plan.lrfNext.waterFeed : undefined)],
    ['lrfNextKeep.keep.waterFeed', plan => (isObj(plan.lrfNextKeep) && isObj(plan.lrfNextKeep.keep) ? plan.lrfNextKeep.keep.waterFeed : undefined)],
  ];
  const isNonTextObj = v => v !== null && typeof v === 'object';
  const badKeyIn = (rec, keys) => keys.find(k => isNonTextObj(rec[k]));

  /**
   * The hold rules: the plan's three lists, then its lists of records, in the order js/merge.js has always tested them. The
   * first missing list ends the test (as before): the rest is not read.
   * @param {Plan} plan
   * @returns {Problem[]}
   */
  function holds(plan) {
    if (!isObj(plan)) return [{ level: 'hold', where: '', what: 'is not a plan' }];
    for (const key of REQUIRED) if (!Array.isArray(plan[key])) return [{ level: 'hold', where: key, what: `has no ${key}` }];
    const inv = stockOf(plan), out = [];
    const lists = [['gardens', 'gardens', plan.gardens], ['beds', 'beds', plan.beds], ['plantings', 'plantings', plan.plantings], ['crops', 'crops', plan.crops], ['varieties', 'varieties', plan.varieties],
      ['seedInventory.lots', 'seed lots', inv ? inv.lots : undefined], ['seedInventory.adjustments', 'changes to seed lots', inv ? inv.adjustments : undefined]];
    for (const [where, name, list] of lists) if (list != null && !idsOf(list)) out.push({ level: 'hold', where, what: `has ${name} that are not records with ids, each id once` });
    // what the page draws as words is words: an object here would reach js/ui.js h() as the settings of what it draws (#220)
    for (const [where, name, list] of [...lists, ...WAITING.map(([at, of]) => [at, 'plantings waiting to be placed', of(plan)])]) {
      const keys = TEXT[where] || (where.endsWith('waiting') ? TEXT.plantings : null);
      if (!keys || !Array.isArray(list)) continue;
      const notText = x => keys.find(key => x[key] !== null && typeof x[key] === 'object');
      const bad = list.find(x => isObj(x) && notText(x));
      if (bad) out.push({ level: 'hold', where: `${where}.${usable(bad.id) ? bad.id : list.indexOf(bad)}.${notText(bad)}`, what: `has ${name} with a name or a note that is not text` });
    }
    for (const [where, of] of FEED_INJECTORS) {
      const list = of(plan);
      if (list == null) {
        continue;
      }
      if (!idsOf(list)) {
        out.push({ level: 'hold', where, what: 'has feed injectors that are not records with ids, each id once' });
        continue;
      }
      const badInj = list.find(x => isObj(x) && x.name !== null && typeof x.name === 'object');
      if (badInj) {
        out.push({ level: 'hold', where: `${where}.${usable(badInj.id) ? badInj.id : list.indexOf(badInj)}.name`, what: 'has feed injectors with a name or a note that is not text' });
      }
    }
    for (const [where, of] of LAB_REPORTS) {
      const list = of(plan);
      if (list == null) {
        continue;
      }
      if (!idsOf(list)) {
        out.push({ level: 'hold', where, what: 'has lab reports that are not records with ids, each id once' });
        continue;
      }
      const badLabKey = r => ['sampleName', 'labNumber', 'date'].find(k => r[k] !== null && typeof r[k] === 'object');
      const badLab = list.find(x => isObj(x) && badLabKey(x));
      if (badLab) {
        out.push({ level: 'hold', where: `${where}.${usable(badLab.id) ? badLab.id : list.indexOf(badLab)}.${badLabKey(badLab)}`, what: 'has lab reports with a name or a note that is not text' });
      }
    }
    const labTestTextKeys = ['kind', 'date', 'lab', 'reportId', 'sampleName', 'gardenId', 'note'];
    const labReadingTextKeys = ['analyte', 'value', 'unit', 'method', 'word'];
    for (const [where, of] of LAB_TESTS) {
      const list = of(plan);
      if (list == null) {
        continue;
      }
      if (!idsOf(list)) {
        out.push({ level: 'hold', where, what: 'has lab tests that are not records with ids, each id once' });
        continue;
      }
      const badTest = list.find(x => isObj(x) && badKeyIn(x, labTestTextKeys));
      if (badTest) {
        out.push({ level: 'hold', where: `${where}.${usable(badTest.id) ? badTest.id : list.indexOf(badTest)}.${badKeyIn(badTest, labTestTextKeys)}`, what: 'has lab tests with a field that is not text' });
        continue;
      }
      let heldReading = false;
      for (let i = 0; i < list.length && !heldReading; i++) {
        const t = list[i];
        if (!isObj(t)) {
          continue;
        }
        if (t.replaces != null && (!Array.isArray(t.replaces) || t.replaces.some(isNonTextObj))) {
          out.push({ level: 'hold', where: `${where}.${usable(t.id) ? t.id : i}.replaces`, what: 'has lab tests with a field that is not text' });
          heldReading = true;
          break;
        }
        if (!Array.isArray(t.readings)) {
          continue;
        }
        for (let j = 0; j < t.readings.length; j++) {
          const r = t.readings[j];
          const rk = isObj(r) ? badKeyIn(r, labReadingTextKeys) : null;
          if (rk) {
            out.push({ level: 'hold', where: `${where}.${usable(t.id) ? t.id : i}.readings.${j}.${rk}`, what: 'has lab tests with a reading field that is not text' });
            heldReading = true;
            break;
          }
        }
      }
    }
    for (const [where, of] of LAB_SAMPLES) {
      const map = of(plan);
      if (map == null) {
        continue;
      }
      if (!isObj(map)) {
        out.push({ level: 'hold', where, what: 'has lab sample links that are not a map' });
        continue;
      }
      for (const [key, entry] of Object.entries(map)) {
        if (isObj(entry) && entry.sampleName !== null && typeof entry.sampleName === 'object') {
          out.push({ level: 'hold', where: `${where}.${key}.sampleName`, what: 'has lab sample links with a name that is not text' });
          break;
        }
      }
    }
    // #1046: what stands in each house. Every screen of Climate reads it through LRFHouseControls.record(), which takes these for maps and records.
    for (const [where, of] of HOUSES) {
      const map = of(plan);
      if (map == null) {
        continue;
      }
      const bad = !isObj(map) || Object.values(map).some(house => !isObj(house) || ['gear', 'free'].some(k => house[k] != null && !isObj(house[k])) ||
        Object.values(house.gear || {}).some(thing => !isObj(thing) || ['by', 'next', 'fuel', 'src', 'at'].some(k => thing[k] !== null && typeof thing[k] === 'object')));
      if (bad) {
        out.push({ level: 'hold', where, what: 'has greenhouse equipment that is not kept by house and thing' });
      }
      // #824: what was worked by hand, one change a key (js/climatehand.js)
      if (isObj(map) && Object.values(map).some(house => isObj(house) && house.log != null && (!isObj(house.log) ||
        Object.values(house.log).some(c => !isObj(c) || ['at', 'kind', 'end', 'by', 'day', 'fixes'].some(k => c[k] !== null && typeof c[k] === 'object'))))) {
        out.push({ level: 'hold', where, what: 'has a greenhouse door record or shade cloth record that is not kept change by change' });
      }
    }
    for (const [where, of] of CROP_TARGETS) {
      const map = of(plan);
      if (map == null) {
        continue;
      }
      if (!isObj(map)) {
        out.push({ level: 'hold', where, what: 'has crop targets that are not a map' });
        continue;
      }
      const badTargetKey = t => ['id', 'label', 'cropId', 'method', 'judgedBy', 'source'].find(k => t[k] !== null && typeof t[k] === 'object');
      for (const [key, entry] of Object.entries(map)) {
        if (isObj(entry) && badTargetKey(entry)) {
          out.push({ level: 'hold', where: `${where}.${key}.${badTargetKey(entry)}`, what: 'has crop targets with a field that is not text' });
          break;
        }
      }
    }
    for (const [where, of] of FERTILITY_CHECKS) {
      const list = of(plan);
      if (list == null) {
        continue;
      }
      if (!idsOf(list)) {
        out.push({ level: 'hold', where, what: 'has fertility checks that are not records with ids, each id once' });
        continue;
      }
      const badCheckKey = c => ['plantingId', 'cropId', 'bedId', 'gardenId', 'date', 'method', 'note'].find(k => c[k] !== null && typeof c[k] === 'object');
      const badCheck = list.find(x => isObj(x) && badCheckKey(x));
      if (badCheck) {
        out.push({ level: 'hold', where: `${where}.${usable(badCheck.id) ? badCheck.id : list.indexOf(badCheck)}.${badCheckKey(badCheck)}`, what: 'has fertility checks with a field that is not text' });
      }
    }
    const saleTextKeys = ['source', 'invoiceId', 'lineId', 'invoice', 'date', 'customerId', 'item', 'sku', 'description', 'product', 'cropId', 'unit', 'thing', 'held', 'syncToken', 'lastUpdated', 'gone'];
    for (const [where, of] of SALES) {
      const list = of(plan);
      if (list == null) {
        continue;
      }
      if (!idsOf(list)) {
        out.push({ level: 'hold', where, what: 'has sales that are not records with ids, each id once' });
        continue;
      }
      const badSale = list.find(x => isObj(x) && badKeyIn(x, saleTextKeys));
      if (badSale) {
        out.push({ level: 'hold', where: `${where}.${usable(badSale.id) ? badSale.id : list.indexOf(badSale)}.${badKeyIn(badSale, saleTextKeys)}`, what: 'has sales with a field that is not text' });
      }
    }
    const saleItemKeys = ['sku', 'name', 'description', 'product', 'from', 'to'];
    for (const [where, of] of SALE_ITEMS) {
      const list = of(plan);
      if (list == null) {
        continue;
      }
      if (!idsOf(list)) {
        out.push({ level: 'hold', where, what: 'has sale items that are not records with ids, each id once' });
        continue;
      }
      const badItem = list.find(x => isObj(x) && badKeyIn(x, saleItemKeys));
      if (badItem) {
        out.push({ level: 'hold', where: `${where}.${usable(badItem.id) ? badItem.id : list.indexOf(badItem)}.${badKeyIn(badItem, saleItemKeys)}`, what: 'has sale items with a field that is not text' });
      }
    }
    for (const [where, of, words] of SALE_TEXTS) {
      const held = of(plan);
      if (held == null) continue;
      const bad = isObj(held) ? Object.keys(held).find(key => typeof held[key] !== 'string') : null;
      if (bad !== undefined) out.push({ level: 'hold', where: bad === null ? where : `${where}.${bad}`, what: `has ${words} that are not text` });
    }
    if (isObj(plan.settings) && isNonTextObj(plan.settings.farm)) {
      out.push({ level: 'hold', where: 'settings.farm', what: 'has a farm name that is not text' });
    }
    if (Array.isArray(plan.varieties)) {
      const badBuy = plan.varieties.find(x => isObj(x) && isNonTextObj(x.buyFrom));
      if (badBuy) {
        out.push({ level: 'hold', where: `varieties.${usable(badBuy.id) ? badBuy.id : plan.varieties.indexOf(badBuy)}.buyFrom`, what: 'has varieties with a name or a note that is not text' });
      }
    }
    if (Array.isArray(plan.beds)) {
      const badMedia = plan.beds.find(x => isObj(x) && isNonTextObj(x.media));
      if (badMedia) {
        out.push({ level: 'hold', where: `beds.${usable(badMedia.id) ? badMedia.id : plan.beds.indexOf(badMedia)}.media`, what: 'has beds with a growing medium that is not text' });
      }
    }
    for (const [where, name, list, keys] of [
      ['customers', 'customers', plan.customers, ['name']],
      ['containers', 'containers', plan.containers, ['name']],
      ['nursery.spaces', 'nursery benches', isObj(plan.nursery) ? plan.nursery.spaces : undefined, ['name']],
      ['nursery.benchAreas', 'nursery houses', isObj(plan.nursery) ? plan.nursery.benchAreas : undefined, ['name']],
    ]) {
      if (!Array.isArray(list)) {
        continue;
      }
      const bad = list.find(x => isObj(x) && badKeyIn(x, keys));
      if (bad) {
        out.push({ level: 'hold', where: `${where}.${usable(bad.id) ? bad.id : list.indexOf(bad)}.${badKeyIn(bad, keys)}`, what: `has ${name} with a name or a note that is not text` });
      }
    }
    if (Array.isArray(plan.liveTrayPlans)) {
      for (let i = 0; i < plan.liveTrayPlans.length; i++) {
        const tp = plan.liveTrayPlans[i];
        if (!isObj(tp)) {
          continue;
        }
        const at = `liveTrayPlans.${usable(tp.id) ? tp.id : i}`;
        if (isNonTextObj(tp.name)) {
          out.push({ level: 'hold', where: `${at}.name`, what: 'has live tray plans with a name that is not text' });
          break;
        }
        if (Array.isArray(tp.rows)) {
          const badRow = tp.rows.find(r => isObj(r) && isNonTextObj(r.name));
          if (badRow) {
            out.push({ level: 'hold', where: `${at}.rows.${usable(badRow.id) ? badRow.id : tp.rows.indexOf(badRow)}.name`, what: 'has live tray plans with a name that is not text' });
            break;
          }
        }
      }
    }
    if (isObj(plan.assumptions) && isObj(plan.assumptions.sell)) {
      for (const [cropKey, sell] of Object.entries(plan.assumptions.sell)) {
        if (!isObj(sell) || !isObj(sell.things)) {
          continue;
        }
        const badEntry = Object.entries(sell.things).find(([, t]) => isObj(t) && isNonTextObj(t.name));
        if (badEntry) {
          out.push({ level: 'hold', where: `assumptions.sell.${cropKey}.things.${badEntry[0]}.name`, what: 'has crop things with a name that is not text' });
          break;
        }
      }
    }
    for (const [where, of] of WATER_FEED) {
      const wf = of(plan);
      if (!isObj(wf)) {
        continue;
      }
      for (const mapKey of ['products', 'recipes', 'tanks', 'zones', 'tapes', 'regulators', 'injectors', 'dosatrons']) {
        const map = wf[mapKey];
        if (!isObj(map)) {
          continue;
        }
        const badEntry = Object.entries(map).find(([, v]) => isObj(v) && isNonTextObj(v.name));
        if (badEntry) {
          out.push({ level: 'hold', where: `${where}.${mapKey}.${badEntry[0]}.name`, what: `has water ${mapKey} with a name that is not text` });
        }
      }
      for (const [id, d] of isObj(wf.dosatrons) ? Object.entries(wf.dosatrons) : []) {
        if (isObj(d) && isNonTextObj(d.also)) {
          out.push({ level: 'hold', where: `${where}.dosatrons.${id}.also`, what: 'has a Dosatron with a line that is not text' });
        }
      }
      if (isObj(wf.reports)) {
        const badRep = Object.entries(wf.reports).find(([, r]) => isObj(r) && badKeyIn(r, ['label', 'recipe', 'reference']));
        if (badRep) {
          out.push({ level: 'hold', where: `${where}.reports.${badRep[0]}.${badKeyIn(badRep[1], ['label', 'recipe', 'reference'])}`, what: 'has water reports with a field that is not text' });
        }
      }
    }
    const demandKeys = ['buyer', 'product', 'cropId', 'name', 'unit', 'thing', 'week'];
    for (const [where, of] of BUYER_DEMAND) {
      const list = of(plan);
      if (!Array.isArray(list)) {
        continue;
      }
      const bad = list.find(x => isObj(x) && badKeyIn(x, demandKeys));
      if (bad) {
        out.push({ level: 'hold', where: `${where}.${usable(bad.id) ? bad.id : list.indexOf(bad)}.${badKeyIn(bad, demandKeys)}`, what: 'has buyer demand with a field that is not text' });
      }
    }
    // #1308: an answer to a kitchen is read by its ask's key (js/kitchenasks.js), and its weeks are amounts by their Monday
    const answered = x => isObj(x) && !badKeyIn(x, ['answer', 'name', 'unit', 'product', 'asked', 'at', 'told']) &&
      (x.weeks === undefined || (isObj(x.weeks) && Object.values(x.weeks).every(n => Number.isFinite(n) && n >= 0))) && (x.was === undefined || answered(x.was));
    for (const [where, of] of KITCHEN_ANSWERS) {
      const map = of(plan);
      if (map != null && !(isObj(map) && Object.values(map).every(answered))) {
        out.push({ level: 'hold', where, what: 'has answers to kitchens that can’t be read' });
      }
    }
    const harvestKeys = ['plantingId', 'cropId', 'date', 'name', 'unit', 'thing', 'space', 'use'];
    for (const [where, of] of HARVEST_ENTRIES) {
      const list = of(plan);
      if (!Array.isArray(list)) {
        continue;
      }
      const bad = list.find(x => isObj(x) && badKeyIn(x, harvestKeys));
      if (bad) {
        out.push({ level: 'hold', where: `${where}.${usable(bad.id) ? bad.id : list.indexOf(bad)}.${badKeyIn(bad, harvestKeys)}`, what: 'has harvest records with a field that is not text' });
      }
    }
    // a picking kept until the grower says whether it was one of its own: put back in the list as it is, so it is held to what the list is
    const keptPick = ([id, x]) => isObj(x) && usable(x.kept) && isObj(x.pick) && String(x.pick.id) === id && !badKeyIn(x.pick, harvestKeys);
    for (const [where, of] of PICKED_TWICE) {
      const map = of(plan);
      if (map != null && !(isObj(map) && Object.entries(map).every(keptPick))) out.push({ level: 'hold', where, what: 'has harvests recorded twice that can’t be read' });
    }
    return out;
  }

  /** "2027-04-14", or the same day with a time after it ("2027-04-14T08:00:00.000Z"): a day that is on the calendar. */
  function isDay(text) {
    const m = /^(\d{4})-(\d{2})-(\d{2})(T.+)?$/.exec(text);
    if (!m) return false;
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3]));
    if (d.getUTCFullYear() !== +m[1] || d.getUTCMonth() !== +m[2] - 1 || d.getUTCDate() !== +m[3]) return false;
    return !m[4] || Number.isFinite(Date.parse(text));
  }
  const given = v => v !== undefined && v !== null && v !== '';
  const idSet = list => new Set((Array.isArray(list) ? list : []).filter(isObj).map(x => x.id));
  /** The crops a planting may name: the plan's own and the library's. */
  function cropIds(plan, options) {
    const out = idSet(plan.crops), lib = (options && options.crops) || (root.LRFLibrary && root.LRFLibrary.crops) || [];
    for (const c of lib) out.add(isObj(c) ? c.id : c);
    return out;
  }

  // ── how a garden stands on the Map (gardens[].onMap), and a variety's short name (varieties[].short), #1387 ──
  // The bounds are said here and nowhere else: notes() says what is outside them, js/mapplace.js leaves it out, js/app.js refuses it.
  const ON_MAP = { x: [-5000, 5000], y: [-5000, 5000], long: [40, 400], apart: [4, 60], spare: [0, 120] };
  const letters = (value, most) => {
    const text = typeof value === 'string' ? value.trim() : '';
    return text.length <= most ? text : '';
  };
  /** A variety's short name as it may be read: 1 to 14 letters, or ''. */
  const shortName = value => letters(value, 14);
  /**
   * How a garden stands on the Map, as it may be read: { on, wrong }. `on` holds the parts that are within their bounds (null where
   * none is), `wrong` names the parts that are left out ('' for a record that is none). x and y come together or not at all.
   * @param {*} record  a garden's onMap
   * @returns {{ on: Object|null, wrong: string[] }}
   */
  function onMap(record) {
    if (!given(record)) return { on: null, wrong: [] };
    if (!isObj(record)) return { on: null, wrong: [''] };
    const on = {}, wrong = [];
    for (const [part, [lo, hi]] of Object.entries(ON_MAP)) {
      const value = record[part];
      if (value === undefined || value === null) continue;
      if (typeof value === 'number' && value >= lo && value <= hi) on[part] = value;
      else wrong.push(part);
    }
    for (const [part, other] of [['x', 'y'], ['y', 'x']]) {
      if (part in on && !(other in on)) {
        delete on[part];
        if (!wrong.includes(other)) wrong.push(part);
      }
    }
    if (record.turned === true) on.turned = true;
    else if (record.turned) wrong.push('turned');
    const name = letters(record.name, 24);
    if (name) on.name = name;
    else if (given(record.name)) wrong.push('name');
    return { on: Object.keys(on).length ? on : null, wrong };
  }

  /**
   * Where the farm is (settings.place), as it may be read: { lat, lon, name }, or null for a record that is none. Degrees to
   * five places, about a meter; the name is what the grower sees ("Cape Cod, MA"), 60 letters or fewer, '' where it has none.
   * @param {*} record
   * @returns {{ lat: number, lon: number, name: string }|null}
   */
  function place(record) {
    if (!isObj(record)) return null;
    const { lat, lon } = record, within = (value, most) => typeof value === 'number' && value >= -most && value <= most;
    if (!within(lat, 90) || !within(lon, 180)) return null;
    const fine = value => Math.round(value * 1e5) / 1e5;
    return { lat: fine(lat), lon: fine(lon), name: letters(record.name, 60) };
  }

  /**
   * The farm's phone number (settings.phone), as it may be read: its 10 digits, without the 1 that a number in the United
   * States or Canada can begin with, which is where the kitchen's page can text to; '' for a record that is none. It is what a kitchen's page is given to text.
   * @param {*} record
   * @returns {string}
   */
  function phone(record) {
    const digits = typeof record === 'string' ? record.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '') : '';
    return digits.length === 10 ? digits : '';
  }

  // ── where a harvest was picked, and the order the gardens are walked in at harvest ──
  /**
   * The rows a harvest came from (lrfNext.harvestEntries[].part), as they may be read: [{ row, from, to }] in the order of the
   * rows, or null for a record that doesn't say. `row` counts from 1 among the planting's own rows, `from` and `to` are feet along
   * them, both counted from where js/engine.js footprint() counts. A line that is none, or that names a row again, is passed over.
   * @param {*} part
   * @returns {Array<{ row: number, from: number, to: number }>|null}
   */
  function pickPart(part) {
    const rows = new Map();
    for (const x of Array.isArray(part) ? part : []) {
      if (!isObj(x) || !Number.isInteger(x.row) || x.row < 1 || rows.has(x.row)) continue;
      if (!Number.isFinite(x.from) || !Number.isFinite(x.to) || x.from < 0 || x.to <= x.from) continue;
      rows.set(x.row, { row: x.row, from: x.from, to: x.to });
    }
    return rows.size ? [...rows.values()].sort((a, b) => a.row - b.row) : null;
  }
  /**
   * Every garden's id in the order they are walked at harvest: the farm's own order first (settings.harvestOrder), then the gardens
   * it doesn't name, as the farm orders its gardens. A garden that is gone, or named twice, is passed over.
   * @param {Plan} plan
   * @returns {string[]}
   */
  function harvestOrder(plan) {
    const gardens = (isObj(plan) && Array.isArray(plan.gardens) ? plan.gardens : []).filter(isObj), there = idSet(gardens);
    const said = isObj(plan) && isObj(plan.settings) && Array.isArray(plan.settings.harvestOrder) ? plan.settings.harvestOrder : [];
    const own = [...new Set(said)].filter(id => there.has(id)), named = new Set(own), at = g => (Number.isFinite(g.order) ? g.order : 0);
    const rest = gardens.filter(g => !named.has(g.id)).sort((a, b) => at(a) - at(b));   // as the Map orders them
    return [...own, ...rest.map(g => g.id)];
  }

  /**
   * The note rules. Read only where the hold rules pass: a plan that is held is not read further.
   * @param {Plan} plan
   * @param {{ crops?: Array<string|Crop> }} [options]  the library's crops; by default the library this page has loaded
   * @returns {Problem[]}
   */
  function notes(plan, options) {
    const out = [], note = (where, what) => out.push({ level: 'note', where, what });
    const gardens = idSet(plan.gardens), beds = idSet(plan.beds), crops = cropIds(plan, options), varieties = idSet(plan.varieties);
    const entriesOf = (rec, key) => Object.entries(isObj(rec) && isObj(rec[key]) ? rec[key] : {}).filter(([, value]) => isObj(value));
    const outside = (where, value, lo, hi, what) => {
      if (!given(value) || Number.isNaN(value)) return;
      if (typeof value !== 'number' || value < lo || value > hi) note(where, `${what} outside ${lo} to ${hi} (${value})`);
    };
    /** The time a reading was taken: one that does not read, or (where its walk's day is given) is over a day from it, cannot say which of two stands. */
    const timed = (where, row, day) => {
      const ms = typeof row.at === 'string' ? Date.parse(row.at) : NaN;
      if (!Number.isFinite(ms)) note(`${where}.at`, `a reading whose time does not read as one (${row.at})`);
      else if (day && Math.abs(ms - Date.parse(`${day}T12:00:00Z`)) > 48 * 3600000) note(`${where}.at`, `a reading taken over a day from its walk (${row.at})`);
    };
    for (const b of plan.beds) {
      if (!isObj(b)) {
        continue;
      }
      if (given(b.gardenId) && !gardens.has(b.gardenId)) {
        note(`beds.${b.id}.gardenId`, `a bed is in a garden that is not there (${b.gardenId})`);
      }
      if (given(b.media) && !(typeof b.media === 'number' && !Number.isFinite(b.media)) && !BED_MEDIA.includes(b.media)) {
        note(`beds.${b.id}.media`, `a bed names an unknown growing medium (${b.media})`);
      }
    }
    for (const p of plan.plantings) {
      if (!isObj(p)) continue;
      const at = `plantings.${p.id}`;
      if (given(p.bedId) && !beds.has(p.bedId)) note(at + '.bedId', `a planting is in a bed that is not there (${p.bedId})`);
      if (given(p.cropId) && !crops.has(p.cropId)) note(at + '.cropId', `a planting is of a crop that is not there (${p.cropId})`);
      if (given(p.varietyId) && !varieties.has(p.varietyId)) note(at + '.varietyId', `a planting is of a variety that is not there (${p.varietyId})`);
      for (const key of ['date', 'sowOn']) if (given(p[key]) && !(typeof p[key] === 'string' && isDay(p[key]))) note(`${at}.${key}`, `a day that does not read as one (${p[key]})`);
      const flow = isObj(p.workflow) ? p.workflow : {};
      for (const key of ['history', 'seedUse']) if (Array.isArray(flow[key])) flow[key].forEach((x, i) => { if (isObj(x) && given(x.date) && !(typeof x.date === 'string' && isDay(x.date))) note(`${at}.workflow.${key}.${i}.date`, `a day that does not read as one (${x.date})`); });
    }
    for (const v of Array.isArray(plan.varieties) ? plan.varieties : []) if (isObj(v) && given(v.url) && !webPage(v.url)) note(`varieties.${v.id}.url`, `a page address that is not a web page (${String(v.url).slice(0, 40)})`);
    for (const g of plan.gardens) {
      const line = isObj(g) && isObj(g.ground) ? g.ground.outline : undefined;
      if (line === undefined || line === null) continue;
      const dots = Array.isArray(line) && line.every(d => Array.isArray(d) && d.length >= 2 && Number.isFinite(d[0]) && Number.isFinite(d[1])), geo = mapGeo();
      const fault = !dots || line.length < 3 ? 'An outline needs at least three dots' : geo ? geo.outlineFault(line) : '';
      if (fault) note(`gardens.${g.id}.ground.outline`, `a garden's traced ground that is not an outline (${fault})`);
    }
    const notNumber = value => typeof value === 'number' && !Number.isFinite(value);   // noted once, by the walk below
    for (const g of plan.gardens) for (const part of onMap(g.onMap).wrong) {
      const value = part ? g.onMap[part] : g.onMap;
      if (!notNumber(value)) note(`gardens.${g.id}.onMap${part && '.' + part}`, `a garden's place on the Map with a part that is left out (${String(value).slice(0, 40)})`);
    }
    for (const v of Array.isArray(plan.varieties) ? plan.varieties : []) if (given(v.short) && !notNumber(v.short) && !shortName(v.short)) note(`varieties.${v.id}.short`, `a variety's short name that is left out (${String(v.short).slice(0, 40)})`);
    if (isObj(plan.settings) && given(plan.settings.place) && !notNumber(plan.settings.place) && !place(plan.settings.place)) note('settings.place', 'a place for the farm that is left out');
    if (isObj(plan.settings) && given(plan.settings.phone) && !phone(plan.settings.phone)) note('settings.phone', 'a phone number for the farm that is left out');
    const walk = isObj(plan.settings) ? plan.settings.harvestOrder : undefined;
    if (given(walk) && !notNumber(walk) && !(Array.isArray(walk) && walk.every(id => typeof id === 'string'))) note('settings.harvestOrder', 'a harvest order that is not a list of gardens');
    const own = isObj(plan.settings) ? plan.settings.ownYields : undefined, figure = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
    if (given(own) && !notNumber(own) && !(isObj(own) && Number.isInteger(own.year) && Array.isArray(own.set) && own.set.every(x => isObj(x) && ['crops', 'varieties'].includes(x.kind) && typeof x.id === 'string' && typeof x.env === 'string' && (x.was === null || figure(x.was)) && figure(x.to)))) note('settings.ownYields', 'an answer about next year’s yields that is left out');
    const asked = isObj(plan.settings) ? plan.settings.nextBeds : undefined, day = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
    if (given(asked) && !notNumber(asked) && !(isObj(asked) && Number.isInteger(asked.year) && Array.isArray(asked.set) && asked.set.every(x => isObj(x) && typeof x.key === 'string' && Number.isInteger(x.beds) && x.beds >= 0
      && Array.isArray(x.out) && x.out.every(id => typeof id === 'string') && Array.isArray(x.add) && x.add.every(b => isObj(b) && day(b.from) && day(b.to))))) note('settings.nextBeds', 'an answer about next year’s beds that is left out');
    const told = isObj(plan.settings) ? plan.settings.promised : undefined;
    if (given(told) && !notNumber(told) && !isObj(told)) note('settings.promised', 'how far ahead crops are promised, in a form that is left out');
    for (const [key, n] of Object.entries(isObj(told) ? told : {})) if (!notNumber(n) && !(Number.isInteger(n) && n >= 0 && n <= 53)) note(`settings.promised.${key}`, `a crop promised by no number of weeks, which is left out (${String(n).slice(0, 40)})`);
    const plantingIds = idSet(plan.plantings);
    const bedGarden = new Map((Array.isArray(plan.beds) ? plan.beds : []).filter(isObj).map(b => [b.id, b.gardenId]));
    const plantingGarden = new Map((Array.isArray(plan.plantings) ? plan.plantings : []).filter(isObj).map(p => [p.id, bedGarden.get(p.bedId) || '']));
    for (const [where, of] of FEED_INJECTORS) {
      const list = of(plan);
      if (!Array.isArray(list)) {
        continue;
      }
      if (list.length > 3) {
        note(where, `more than three feed injectors (${list.length})`);
      }
      const seenPlantings = new Set();
      const seenGardens = new Set();
      const gardenOwner = new Map();
      for (const inj of list) {
        if (!isObj(inj) || !Array.isArray(inj.gardenIds)) {
          continue;
        }
        for (const gid of inj.gardenIds) {
          if (given(gid) && !gardenOwner.has(gid)) {
            gardenOwner.set(gid, inj.id);
          }
        }
      }
      for (const inj of list) {
        if (!isObj(inj)) {
          continue;
        }
        const at = `${where}.${inj.id}`;
        const badStrength = inj.strength !== undefined && (typeof inj.strength !== 'number' || (Number.isFinite(inj.strength) && (inj.strength < 0 || inj.strength > 10)));
        if (badStrength) {
          note(at + '.strength', `an injector strength outside 0 to 10 mS/cm (${inj.strength})`);
        }
        if (Array.isArray(inj.plantingIds)) {
          for (const pid of inj.plantingIds) {
            if (given(pid) && !plantingIds.has(pid)) {
              note(at + '.plantingIds', `an injector names a planting that is not there (${pid})`);
            }
            const pGid = given(pid) ? plantingGarden.get(pid) : '';
            const ownerId = pGid ? gardenOwner.get(pGid) : undefined;
            const overlapsGarden = ownerId !== undefined && ownerId !== inj.id;
            if (given(pid) && (seenPlantings.has(pid) || overlapsGarden)) {
              note(at + '.plantingIds', `a planting is on more than one injector (${pid})`);
            } else if (given(pid)) {
              seenPlantings.add(pid);
            }
          }
        }
        if (Array.isArray(inj.gardenIds)) {
          for (const gid of inj.gardenIds) {
            if (given(gid) && !gardens.has(gid)) {
              note(at + '.gardenIds', `an injector names a garden that is not there (${gid})`);
            }
            if (given(gid) && seenGardens.has(gid)) {
              note(at + '.gardenIds', `a garden is on more than one injector (${gid})`);
            } else if (given(gid)) {
              seenGardens.add(gid);
            }
          }
        }
      }
    }
    for (const [where, of] of WATER_FEED) {
      const wf = of(plan);
      if (!isObj(wf)) {
        continue;
      }
      const dosatrons = isObj(wf.dosatrons) ? wf.dosatrons : {};
      for (const [id, d] of Object.entries(dosatrons)) {
        const at = `${where}.dosatrons.${id}`;
        if (!isObj(d) || !isObj(d.tanks) || !isObj(d.tanks.a)) {
          note(at, 'a Dosatron with no tank');
          continue;
        }
        if (!(typeof d.ratio === 'number' && d.ratio >= 1)) {
          note(at + '.ratio', `a Dosatron whose ratio does not read as one (${d.ratio})`);
        }
        if (d.ph && !(isObj(d.ph) && typeof d.ph.ratio === 'number' && d.ph.ratio >= 1 && d.ph.gallons > 0)) {
          note(at + '.ph', 'a pH Dosatron with no scale or no tank');
        }
      }
      for (const [key, w] of Object.entries(isObj(wf.waters) ? wf.waters : {})) {
        const ppm = isObj(w) ? w.alkalinity : undefined;
        if (ppm != null && !(typeof ppm === 'number' && ppm >= 0 && ppm <= 2000)) {
          note(`${where}.waters.${key}.alkalinity`, 'a water test whose alkalinity is outside 0 to 2,000 ppm');
        }
      }
      for (const [key, id] of Object.entries(isObj(wf.fedBy) ? wf.fedBy : {})) {
        const [kind, ...rest] = key.split(':');
        const place = rest.join(':');
        if (!(kind === 'garden' ? gardens.has(place) : kind === 'bed' && beds.has(place))) {
          note(`${where}.fedBy.${key}`, `feed is set for a garden or bed that is not there (${key})`);
        } else if (id !== '' && !isObj(dosatrons[id])) {
          note(`${where}.fedBy.${key}`, `a place is fed by a Dosatron that is not there (${id})`);
        }
      }
    }
    const labLimits = [
      ['solubleSalts', 0, 20, 'soluble salts reading outside 0 to 20 mmhos/cm'],
      ['nitrate', 0, 5000, 'nitrate reading outside 0 to 5000 ppm'],
      ['ammonium', 0, 5000, 'ammonium reading outside 0 to 5000 ppm'],
      ['ph', 0, 14, 'pH outside 0 to 14'],
      ['organicMatter', 0, 100, 'organic matter outside 0 to 100%'],
    ];
    for (const [where, of] of LAB_REPORTS) {
      const list = of(plan);
      if (!Array.isArray(list)) {
        continue;
      }
      for (const r of list) {
        if (!isObj(r)) {
          continue;
        }
        const at = `${where}.${r.id}`;
        if (given(r.date) && !(typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && isDay(r.date))) {
          note(`${at}.date`, `a day that does not read as one (${r.date})`);
        }
        if (given(r.gardenId) && !gardens.has(r.gardenId)) {
          note(`${at}.gardenId`, `a lab report names a garden that is not there (${r.gardenId})`);
        }
        if (Array.isArray(r.bedIds)) {
          for (const bid of r.bedIds) {
            if (given(bid) && !beds.has(bid)) {
              note(`${at}.bedIds`, `a lab report names a bed that is not there (${bid})`);
            }
          }
        }
        for (const [key, min, max, label] of labLimits) {
          const val = r[key];
          if (val === undefined || val === null) {
            continue;
          }
          if (typeof val !== 'number' || (Number.isFinite(val) && (val < min || val > max))) {
            note(`${at}.${key}`, `a lab ${label} (${val})`);
          }
        }
      }
    }
    for (const [where, of] of LAB_TESTS) {
      const list = of(plan);
      if (!Array.isArray(list)) {
        continue;
      }
      for (const t of list) {
        if (!isObj(t)) {
          continue;
        }
        const at = `${where}.${t.id}`;
        if (!given(t.kind) || !LAB_TEST_KINDS.includes(t.kind)) {
          note(`${at}.kind`, `a lab test names an unknown sample kind (${t.kind})`);
        }
        if (!given(t.date) || !(typeof t.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(t.date) && isDay(t.date))) {
          note(`${at}.date`, `a day that does not read as one (${t.date})`);
        }
        if (given(t.gardenId) && !gardens.has(t.gardenId)) {
          note(`${at}.gardenId`, `a lab test names a garden that is not there (${t.gardenId})`);
        }
        if (Array.isArray(t.bedIds)) {
          for (const bid of t.bedIds) {
            if (given(bid) && !beds.has(bid)) {
              note(`${at}.bedIds`, `a lab test names a bed that is not there (${bid})`);
            } else if (given(bid) && (!given(t.gardenId) || bedGarden.get(bid) !== t.gardenId)) {
              note(`${at}.bedIds`, `a lab test names a bed from another garden (${bid})`);
            }
          }
        }
        if (!Array.isArray(t.readings) || !t.readings.length) {
          note(`${at}.readings`, 'a lab test with no readings');
        } else {
          const wordOnlyOk = t.kind === 'tissue' || t.kind === 'sap';
          for (let i = 0; i < t.readings.length; i++) {
            const r = t.readings[i];
            const validWord = isObj(r) && ['low', 'in-range', 'high'].includes(r.word);
            if (!isObj(r) || !given(r.analyte) || (!given(r.value) && !(wordOnlyOk && validWord))) {
              note(`${at}.readings.${i}`, 'a lab reading with no analyte or value');
            }
            if (isObj(r) && given(r.word) && !validWord) {
              note(`${at}.readings.${i}.word`, `a lab reading has an unknown word (${r.word})`);
            }
            if (isObj(r) && r.range !== undefined) {
              const badRange = !Array.isArray(r.range) || r.range.length !== 2
                || typeof r.range[0] !== 'number' || typeof r.range[1] !== 'number'
                || !Number.isFinite(r.range[0]) || !Number.isFinite(r.range[1])
                || r.range[0] < 0 || r.range[1] <= r.range[0];
              if (badRange) {
                note(`${at}.readings.${i}.range`, 'a lab reading has an invalid range');
              }
            }
          }
        }
      }
    }
    for (const [where, of] of LAB_SAMPLES) {
      const map = of(plan);
      if (!isObj(map)) {
        continue;
      }
      for (const [key, entry] of Object.entries(map)) {
        if (!isObj(entry)) {
          continue;
        }
        const at = `${where}.${key}`;
        if (given(entry.gardenId) && !gardens.has(entry.gardenId)) {
          note(`${at}.gardenId`, `a lab sample link names a garden that is not there (${entry.gardenId})`);
        }
        if (Array.isArray(entry.bedIds)) {
          for (const bid of entry.bedIds) {
            if (given(bid) && !beds.has(bid)) {
              note(`${at}.bedIds`, `a lab sample link names a bed that is not there (${bid})`);
            }
          }
        }
      }
    }
    for (const [where, of] of CROP_TARGETS) {
      const map = of(plan);
      if (!isObj(map)) {
        continue;
      }
      for (const [key, entry] of Object.entries(map)) {
        if (!isObj(entry)) {
          continue;
        }
        const at = `${where}.${key}`;
        if (given(entry.cropId) && !crops.has(entry.cropId)) {
          note(`${at}.cropId`, `a crop target names a crop that is not there (${entry.cropId})`);
        }
        if (Array.isArray(entry.cropIds)) {
          for (const cid of entry.cropIds) {
            if (given(cid) && !crops.has(cid)) {
              note(`${at}.cropIds`, `a crop target names a crop that is not there (${cid})`);
            }
          }
        }
        if (given(entry.judgedBy) && !['lab', 'drain', 'pour'].includes(entry.judgedBy)) {
          note(`${at}.judgedBy`, `a crop target names an unknown check kind (${entry.judgedBy})`);
        }
        for (const [k, label] of [['feedMin', 'feed EC floor'], ['feedMax', 'feed EC ceiling'], ['rootMin', 'root zone EC floor'], ['rootMax', 'root zone EC ceiling']]) {
          const val = entry[k];
          if (val !== undefined && val !== null && (typeof val !== 'number' || (Number.isFinite(val) && (val < 0 || val > 20)))) {
            note(`${at}.${k}`, `a crop target ${label} outside 0 to 20 mS/cm (${val})`);
          }
        }
        if (typeof entry.feedMin === 'number' && typeof entry.feedMax === 'number' && Number.isFinite(entry.feedMin) && Number.isFinite(entry.feedMax) && entry.feedMin > entry.feedMax) {
          note(`${at}.feedMin`, `a crop target feed EC minimum is above its maximum (${entry.feedMin} > ${entry.feedMax})`);
        }
        if (typeof entry.rootMin === 'number' && typeof entry.rootMax === 'number' && Number.isFinite(entry.rootMin) && Number.isFinite(entry.rootMax) && entry.rootMin > entry.rootMax) {
          note(`${at}.rootMin`, `a crop target root zone EC minimum is above its maximum (${entry.rootMin} > ${entry.rootMax})`);
        }
      }
    }
    for (const [where, of] of FERTILITY_CHECKS) {
      const list = of(plan);
      if (!Array.isArray(list)) {
        continue;
      }
      for (const c of list) {
        if (!isObj(c)) {
          continue;
        }
        const at = `${where}.${c.id}`;
        if (given(c.date) && !(typeof c.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.date) && isDay(c.date))) {
          note(`${at}.date`, `a day that does not read as one (${c.date})`);
        }
        if (given(c.method) && !['lab', 'drain', 'pour'].includes(c.method)) {
          note(`${at}.method`, `a fertility check names an unknown check kind (${c.method})`);
        }
        if (given(c.gardenId) && !gardens.has(c.gardenId)) {
          note(`${at}.gardenId`, `a fertility check names a garden that is not there (${c.gardenId})`);
        }
        if (given(c.bedId) && !beds.has(c.bedId)) {
          note(`${at}.bedId`, `a fertility check names a bed that is not there (${c.bedId})`);
        }
        if (given(c.cropId) && !crops.has(c.cropId)) {
          note(`${at}.cropId`, `a fertility check names a crop that is not there (${c.cropId})`);
        }
        if (given(c.plantingId) && !plantingIds.has(c.plantingId)) {
          note(`${at}.plantingId`, `a fertility check names a planting that is not there (${c.plantingId})`);
        }
        if (c.ec !== undefined && c.ec !== null && (typeof c.ec !== 'number' || (Number.isFinite(c.ec) && (c.ec < 0 || c.ec > 20)))) {
          note(`${at}.ec`, `a fertility check EC reading outside 0 to 20 mS/cm (${c.ec})`);
        }
        outside(`${at}.share`, c.share, 0, 100, 'a share of the feed run out');
        outside(`${at}.feedEc`, c.feedEc, 0, 20, 'a feed EC');
        outside(`${at}.ph`, c.ph, 0, 14, 'a pH');
        if (c.at !== undefined) timed(at, c, null);
      }
    }
    // #317: the season's record of advice (js/advicelog.js): noted, a day that does not read as one, and minutes outside a day's length
    for (const [where, of] of ADVICE_WEEKS) {
      const weeks = of(plan);
      if (!isObj(weeks)) continue;
      for (const [key, rec] of Object.entries(weeks)) {
        if (!isObj(rec) || !isObj(rec.days)) continue;
        for (const [day, x] of Object.entries(rec.days)) {
          const at = `${where}.${key}.days.${day}`;
          if (!isDay(day) || day.length !== 10) note(at, `a day that does not read as one (${day})`);
          for (const part of ['advised', 'ran']) {
            const m = isObj(x) && isObj(x[part]) ? x[part].minutes : undefined;
            if (m !== undefined && !(typeof m === 'number' && m >= 0 && m <= 1440)) note(`${at}.${part}.minutes`, `minutes of watering outside 0 to 1440 (${m})`);
          }
        }
      }
    }
    // #451: the farm walk's readings and the grower's tasks (js/walklog.js), and the week they feed
    for (const [where, of] of WATER_FEED) {
      const book = of(plan);
      for (const [key, walk] of entriesOf(book, 'walks')) {
        const at = `${where}.walks.${key}`;
        const dated = typeof walk.date === 'string' && walk.date.length === 10 && isDay(walk.date);
        if (!dated) note(`${at}.date`, `a day that does not read as one (${walk.date})`);
        if (!gardens.has(walk.gardenId)) note(`${at}.gardenId`, `a farm walk names a house that is not there (${walk.gardenId})`);
        for (const part of ['plants', 'soil', 'drain', 'leaks', 'turgor', 'problems', 'answers', 'suggestions', 'samples', 'set', 'lowered', 'pages', 'picks', 'jobs', 'steps']) {
          for (const [id, row] of entriesOf(walk, part)) {
            const here = `${at}.${part}.${id}`;
            const found = part === 'leaks' && row.result === 'found';
            const laterOk = found || part === 'suggestions' || part === 'samples' || (part === 'problems' && given(row.namedAt));
            timed(here, row, dated && !laterOk ? walk.date : null);
            if (part === 'drain') {
              const hasBand = row.band !== undefined && row.band !== null;
              const hasOz = row.inOz !== undefined || row.outOz !== undefined;
              if (hasBand && hasOz) {
                note(here, 'a drain check has both a band and ounces');
              } else if (hasBand) {
                if (!['little', 'right', 'much'].includes(row.band)) {
                  note(`${here}.band`, `a drain band is not little, right or much (${row.band})`);
                }
                if (row.ec !== undefined && row.ec !== null) {
                  note(`${here}.ec`, 'a drain band cannot carry drain EC');
                }
              } else {
                if (typeof row.inOz !== 'number' || !Number.isFinite(row.inOz) || row.inOz <= 0) {
                  note(`${here}.inOz`, `a drain ounces-in figure is not above zero (${row.inOz})`);
                }
                if (typeof row.outOz !== 'number' || !Number.isFinite(row.outOz) || row.outOz < 0 || (typeof row.inOz === 'number' && Number.isFinite(row.inOz) && row.outOz > row.inOz)) {
                  note(`${here}.outOz`, `a drain ounces-out figure is out of range (${row.outOz})`);
                }
                if (row.ec !== undefined && row.ec !== null && (typeof row.ec !== 'number' || !Number.isFinite(row.ec) || row.ec < 0 || row.ec > 20)) {
                  note(`${here}.ec`, `a drain EC is out of range (${row.ec})`);
                }
              }
            }
            if (found && (!Number.isFinite(Date.parse(row.foundAt)) || !row.zoneId || !row.bedId)) {
              note(here, 'a leak without a time, a zone or a bed');
            }
            if (found && given(row.fixedAt) && !(Date.parse(row.fixedAt) >= Date.parse(row.foundAt))) {
              note(`${here}.fixedAt`, 'a repair without a time at or after the find');
            }
            if (found && given(row.fixedOn) && !(typeof row.fixedOn === 'string' && row.fixedOn.length === 10 && isDay(row.fixedOn) && (!dated || row.fixedOn >= walk.date))) {
              note(`${here}.fixedOn`, 'a repair day that is not on or after the find');
            }
            if (part === 'turgor' && (!['firm', 'flagged', 'limp'].includes(row.answer) || !Array.isArray(row.meters))) {
              note(here, 'a midday check without an answer or meter list');
            }
            if (part === 'problems') {
              if (row.beds !== undefined) {
                if (!Array.isArray(row.beds)) {
                  note(`${here}.beds`, 'a problem names beds that are not a list');
                } else {
                  for (const bid of row.beds) {
                    if (typeof bid !== 'string' || !bid.trim()) {
                      note(`${here}.beds`, 'a problem names a bed that is not text');
                    } else if (!beds.has(bid)) {
                      note(`${here}.beds`, `a problem names a bed that is not there (${bid})`);
                    }
                  }
                }
              }
              if (row.places !== undefined) {
                if (!Array.isArray(row.places) || !row.places.length) {
                  note(`${here}.places`, 'a problem names places that are not a list');
                } else {
                  for (const pl of row.places) {
                    if (!isObj(pl)) {
                      note(`${here}.places`, 'a problem has a place that is not a bed and spot');
                      continue;
                    }
                    if (typeof pl.bedId !== 'string' || !pl.bedId.trim()) {
                      note(`${here}.places`, 'a problem place names a bed that is not text');
                    } else if (!beds.has(pl.bedId)) {
                      note(`${here}.places`, `a problem place names a bed that is not there (${pl.bedId})`);
                    }
                    if (!['door', 'middle', 'back'].includes(pl.spot)) {
                      note(`${here}.places`, `a problem place names an unknown spot in the bed (${pl.spot})`);
                    }
                  }
                }
              }
              if (row.spots !== undefined && (!Array.isArray(row.spots) || row.spots.some(s => !['door', 'middle', 'back'].includes(s)))) {
                note(`${here}.spots`, 'a problem names an unknown spot in the bed');
              }
              if (given(row.level) && !['low', 'mid', 'top'].includes(row.level)) {
                note(`${here}.level`, `a problem names an unknown height on the plant (${row.level})`);
              }
              if (row.photos !== undefined && (!Array.isArray(row.photos) || row.photos.length > 3 || row.photos.some(p => typeof p !== 'string' || !p.trim()))) {
                note(`${here}.photos`, 'a problem has an invalid photo list or more than three photos');
              }
              if (given(row.namedBy) && !['grower', 'scout', 'lab'].includes(row.namedBy)) {
                note(`${here}.namedBy`, `a problem has an unknown namer (${row.namedBy})`);
              }
              if (given(row.namedAt) && !(typeof row.namedAt === 'string' && Number.isFinite(Date.parse(row.namedAt)))) {
                note(`${here}.namedAt`, `a problem naming time does not read as one (${row.namedAt})`);
              }
              if (row.keptUnknown !== undefined && typeof row.keptUnknown !== 'boolean') {
                note(`${here}.keptUnknown`, 'a problem keptUnknown mark is not true or false');
              }
            }
            if (part === 'answers') {
              if (typeof row.walk !== 'string' || !row.walk.includes('|')) {
                note(`${here}.walk`, 'an answer does not name the walk it answers');
              } else {
                const idx = row.walk.lastIndexOf('|');
                const originGarden = row.walk.slice(0, idx);
                const originDay = row.walk.slice(idx + 1);
                if (!originGarden || (walk.gardenId && originGarden !== walk.gardenId)) {
                  note(`${here}.walk`, 'an answer names a walk from another house');
                }
                if (!(originDay.length === 10 && isDay(originDay))) {
                  note(`${here}.walk`, `an answer names a walk day that does not read as one (${originDay})`);
                } else if (dated && walk.date < originDay) {
                  note(`${here}.walk`, 'an answer is dated before the problem was found');
                }
              }
              if (typeof row.find !== 'string' || !row.find.trim()) {
                note(`${here}.find`, 'an answer does not name the problem');
              }
              if (!['gone', 'better', 'same', 'worse'].includes(row.answer)) {
                note(`${here}.answer`, `an answer is not gone, better, same or worse (${row.answer})`);
              }
            }
            if (part === 'suggestions') {
              if (typeof row.find !== 'string' || !row.find.trim()) {
                note(`${here}.find`, 'a suggestion does not name the problem');
              }
              if (!['waiting', 'answered', 'failed'].includes(row.state)) {
                note(`${here}.state`, `a suggestion has an unknown state (${row.state})`);
              }
              if (given(row.askedAt) && !(typeof row.askedAt === 'string' && Number.isFinite(Date.parse(row.askedAt)))) {
                note(`${here}.askedAt`, `a suggestion asked time does not read as one (${row.askedAt})`);
              }
              if (given(row.answeredAt) && !(typeof row.answeredAt === 'string' && Number.isFinite(Date.parse(row.answeredAt)))) {
                note(`${here}.answeredAt`, `a suggestion answered time does not read as one (${row.answeredAt})`);
              }
              if (row.names !== undefined) {
                if (!Array.isArray(row.names) || row.names.length > 3 || row.names.some(n => !isObj(n) || typeof n.code !== 'string' || !n.code.trim() || n.code === 'unknown')) {
                  note(`${here}.names`, 'a suggestion has an invalid list of names or more than three');
                }
              }
            }
            if (part === 'samples') {
              if (typeof row.find !== 'string' || !row.find.trim()) {
                note(`${here}.find`, 'a sample does not name the problem');
              }
              if (!['tissue', 'disease'].includes(row.kind)) {
                note(`${here}.kind`, `a sample kind is not tissue or disease (${row.kind})`);
              }
              const takenOk = typeof row.takenOn === 'string' && row.takenOn.length === 10 && isDay(row.takenOn);
              if (!takenOk) {
                note(`${here}.takenOn`, `a sample day does not read as one (${row.takenOn})`);
              } else if (dated && row.takenOn < walk.date) {
                note(`${here}.takenOn`, 'a sample day is before the problem was found');
              }
              if (given(row.testId) && row.kind !== 'tissue') {
                note(`${here}.testId`, 'a disease sample links a tissue lab test');
              }
              if (row.answer !== undefined) {
                if (row.kind !== 'disease' || !isObj(row.answer)) {
                  note(`${here}.answer`, 'a sample has an invalid disease lab answer');
                } else {
                  if (typeof row.answer.code !== 'string' || !row.answer.code.trim() || row.answer.code === 'unknown') {
                    note(`${here}.answer.code`, 'a disease lab answer has no valid result code');
                  }
                  const onOk = typeof row.answer.on === 'string' && row.answer.on.length === 10 && isDay(row.answer.on);
                  if (!onOk) {
                    note(`${here}.answer.on`, `a disease lab answer day does not read as one (${row.answer.on})`);
                  } else if (takenOk && row.answer.on < row.takenOn) {
                    note(`${here}.answer.on`, 'a disease lab answer is dated before the sample was taken');
                  }
                }
              }
            }
            if (part === 'set') {
              if (typeof row.crop !== 'string' || !row.crop.trim()) {
                note(`${here}.crop`, 'a fruit set answer does not name the crop');
              }
              if (!['setting', 'dropping'].includes(row.answer)) {
                note(`${here}.answer`, `a fruit set answer is not setting or dropping (${row.answer})`);
              }
            }
            if (part === 'lowered') {
              if (typeof row.bedId !== 'string' || !row.bedId.trim()) {
                note(`${here}.bedId`, 'a lowered row does not name its bed');
              }
              if (!Number.isInteger(row.row) || row.row < 1) {
                note(`${here}.row`, `a lowered row is not a row of a bed (${row.row})`);
              } else if (id !== `${row.bedId}|${row.row}`) {
                note(here, 'a lowered row is kept under another row');
              }
            }
            if (part === 'pages') {
              const fixed = ['stem', 'leaks', 'mid', 'soil', 'new', 'lowered', 'done', 'worked', 'set', 'move', 'also', 'finish'];
              const idx = id.indexOf(':');
              const prefOk = idx > 0 && ['look', 'signs', 'open'].includes(id.slice(0, idx)) && id.slice(idx + 1).length > 0 && id.slice(idx + 1) === id.slice(idx + 1).trim();
              if (id !== id.trim() || (!fixed.includes(id) && !prefOk)) {
                note(here, `a walk page name is unknown (${id})`);
              }
            }
            if (part === 'picks') {
              if (id === 'way') {
                if (typeof row.id !== 'string' || !row.id.trim()) {
                  note(`${here}.id`, 'a chosen way does not name the move');
                }
                if (typeof row.crop !== 'string' || !row.crop.trim()) {
                  note(`${here}.crop`, 'a chosen way does not name the crop');
                }
              } else if (id === 'worked') {
                if (typeof row.week !== 'string' || !/^\d{4}-W(?:0[1-9]|[1-4]\d|5[0-3])$/.test(row.week)) {
                  note(`${here}.week`, `a last-week move check names a week that does not read as one (${row.week})`);
                }
                if (typeof row.id !== 'string' || !row.id.trim()) {
                  note(`${here}.id`, 'a last-week move check does not name the move');
                }
                if (typeof row.crop !== 'string' || !row.crop.trim()) {
                  note(`${here}.crop`, 'a last-week move check does not name the crop');
                }
                if (!['worked', 'partly', 'didnt'].includes(row.answer)) {
                  note(`${here}.answer`, `a last-week move answer is not worked, partly or didnt (${row.answer})`);
                }
              } else {
                note(here, `a walk pick is not way or worked (${id})`);
              }
            }
            if (given(row.plantingId) && !plantingIds.has(row.plantingId)) note(`${here}.plantingId`, `a reading names a planting that is not there (${row.plantingId})`);
            outside(`${here}.headMm`, row.headMm, 0, 40, 'a head in millimetres');
            outside(`${here}.headScale`, row.headScale, -2, 2, 'a head against the pictures');
            outside(`${here}.seconds`, row.seconds, 0, 86400, 'a step’s seconds');
          }
        }
      }
      for (const [id, row] of entriesOf(book, 'tasks')) {
        for (const part of ['auto', 'body', 'tick']) if (isObj(row[part])) timed(`${where}.tasks.${id}.${part}`, row[part], null);
        if (isObj(row.tick) && row.tick.with !== undefined && (typeof row.tick.with !== 'string' || !row.tick.with.trim())) {
          note(`${where}.tasks.${id}.tick.with`, 'a sibling tick does not name the task that closed it');
        }
        if (row.from !== undefined) {
          if (!isObj(row.from) || typeof row.from.walk !== 'string' || !row.from.walk.includes('|') || typeof row.from.key !== 'string' || !row.from.key.trim()) {
            note(`${where}.tasks.${id}.from`, 'a walk job does not name its walk and key');
          } else {
            const idx = row.from.walk.lastIndexOf('|');
            const g = row.from.walk.slice(0, idx);
            const d = row.from.walk.slice(idx + 1);
            if (!g || !(d.length === 10 && isDay(d))) {
              note(`${where}.tasks.${id}.from`, 'a walk job names a walk that does not read as one');
            }
          }
        }
      }
      // what the Forecast said, a week at a time (js/forecastlog.js, #1701)
      if (isObj(book) && given(book.forecasts) && !isObj(book.forecasts)) note(`${where}.forecasts`, 'the kept forecasts are not kept by week');
      for (const [week, rec] of entriesOf(book, 'forecasts')) {
        const here = `${where}.forecasts.${week}`;
        if (!isDay(week) || week.length !== 10 || new Date(`${week}T12:00:00Z`).getUTCDay() !== 1) note(here, `a kept forecast of a week that is not told by its Monday (${week})`);
        timed(here, rec, null);
        if (!isObj(rec.rows)) note(`${here}.rows`, 'a kept forecast with no amounts');
        else for (const [key, weeks] of Object.entries(rec.rows)) {
          if (!isObj(weeks) || Object.entries(weeks).some(([k, n]) => !/^[0-7]$/.test(k) || typeof n !== 'number' || !(n > 0))) note(`${here}.rows.${key}`, 'a kept forecast with an amount that does not read as one');
        }
      }
      // what kitchens asked for, a week at a time (js/asklog.js)
      if (isObj(book) && given(book.asks) && !isObj(book.asks)) note(`${where}.asks`, 'what kitchens asked for is not kept by week');
      for (const [week, rec] of entriesOf(book, 'asks')) {
        const here = `${where}.asks.${week}`, isAmount = n => typeof n === 'number' && n >= 0;
        if (!isDay(week) || week.length !== 10 || new Date(`${week}T12:00:00Z`).getUTCDay() !== 1) note(here, `what was asked for in a week that is not told by its Monday (${week})`);
        timed(here, rec, null);
        if (given(rec.unread) && !(isObj(rec.unread) && Object.values(rec.unread).every(x => isObj(x) && typeof x.since === 'string' && (x.list == null || typeof x.list === 'string')))) note(`${here}.unread`, 'a kitchen whose asks were held back, and not since when');
        if (!isObj(rec.rows)) note(`${here}.rows`, 'a week of asks with no list of crops');
        else for (const [key, row] of Object.entries(rec.rows)) {
          if (!isObj(row) || !row.name || !isAmount(row.asked) || (given(row.have) && !isAmount(row.have)) || !isObj(row.who) || !Object.values(row.who).every(x => isObj(x) && (given(x.ask) || given(x.order)) && [x.ask, x.order].every(n => !given(n) || isAmount(n)))) note(`${here}.rows.${key}`, 'an ask that does not read as one');
        }
      }
      // #1551: what was looked at, sprayed, released and covered (js/pestlog.js)
      const pests = isObj(book) ? book.pests : null, readsAsDay = x => typeof x === 'string' && x.length === 10 && isDay(x);
      for (const [id, row] of entriesOf(pests, 'log')) {
        const here = `${where}.pests.log.${id}`;
        timed(here, row, null);
        if (!['look', 'spray', 'release', 'cover'].includes(row.kind)) note(`${here}.kind`, `an entry that is not a look, a spray, a release or a cover (${row.kind})`);
        for (const key of ['day', 'again', 'ordered', 'gone']) {
          if ((key === 'day' || given(row[key])) && !readsAsDay(row[key])) note(`${here}.${key}`, `a day that does not read as one (${row[key]})`);
        }
        if (!Array.isArray(row.places) || !row.places.length) note(`${here}.places`, 'an entry that names no place');
        else if (!row.gone) {
          for (const place of row.places) {
            if (!isObj(place) || !gardens.has(place.gardenId)) note(`${here}.places`, `an entry names a garden that is not there (${isObj(place) ? place.gardenId : place})`);
            for (const bedId of isObj(place) && Array.isArray(place.bedIds) ? place.bedIds : []) if (!beds.has(bedId)) note(`${here}.places`, `an entry names a bed that is not there (${bedId})`);
          }
        }
        if (row.kind === 'spray') {
          for (const key of ['start', 'end']) if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(row[key])) note(`${here}.${key}`, `a spray's time that does not read as one (${row[key]})`);
        }
        outside(`${here}.rei`, row.rei, 0, 720, 'hours to stay out');
        outside(`${here}.phi`, row.phi, 0, 365, 'days to picking');
        outside(`${here}.weeks`, row.weeks, 1, 26, 'weeks to the next release');
      }
      for (const [id, row] of entriesOf(pests, 'products')) {
        const here = `${where}.pests.products.${id}`;
        timed(here, row, null);
        outside(`${here}.rei`, row.rei, 0, 720, 'hours to stay out');
        outside(`${here}.phi`, row.phi, 0, 365, 'days to picking');
      }
      for (const [key, week] of entriesOf(book, 'weeks')) {
        for (const part of ['read', 'call', 'intent', 'approval']) if (isObj(week[part])) timed(`${where}.weeks.${key}.${part}`, week[part], null);
        const move = isObj(week.intent) ? week.intent.move : null;
        if (given(move) && !(isObj(move) && ['climate', 'water', 'feed', 'hand'].includes(move.lever) && [1, -1].includes(move.dir) && move.id && move.crop)) {
          note(`${where}.weeks.${key}.intent.move`, 'a week’s move that does not read as one');
        }
      }
    }
    for (const [where, of] of SALES) {
      const list = of(plan);
      if (!Array.isArray(list)) {
        continue;
      }
      for (const r of list) {
        if (!isObj(r)) {
          continue;
        }
        const at = `${where}.${r.id}`;
        if (given(r.date) && !(typeof r.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.date) && isDay(r.date))) {
          note(`${at}.date`, `a day that does not read as one (${r.date})`);
        }
        if (!r.gone && given(r.cropId) && !crops.has(r.cropId)) {
          note(`${at}.cropId`, `a sale names a crop that is not there (${r.cropId})`);
        }
        if (!r.gone && r.amount !== undefined && r.amount !== null && (typeof r.amount !== 'number' || (Number.isFinite(r.amount) && r.amount < 0))) {
          note(`${at}.amount`, `a sale amount that is negative or not a number (${r.amount})`);
        }
        if (!r.gone && r.price !== undefined && r.price !== null && (typeof r.price !== 'number' || (Number.isFinite(r.price) && r.price < 0))) {
          note(`${at}.price`, `a sale price that is negative or not a number (${r.price})`);
        }
      }
    }
    (function walk(path, node) {
      if (typeof node === 'number') { if (!Number.isFinite(node)) note(path, `a number that is not one (${node})`); return; }
      if (Array.isArray(node)) node.forEach((x, i) => walk(`${path}.${isObj(x) && usable(x.id) ? x.id : i}`, x));
      else if (isObj(node)) for (const key of Object.keys(node)) walk(path ? `${path}.${key}` : key, node[key]);
    })('', plan);
    return out;
  }
  /** An address the page may link to: http or https. (A javascript: address never is; js/seedlib.js hostOf says the same.) */
  const webPage = text => { try { return /^https?:$/.test(new URL(String(text)).protocol); } catch (_) { return false; } };
  /** The map's geometry, for whether a traced outline crosses itself: the page's, or beside this file under Node. */
  function mapGeo() {
    if (root.LRFMapGeo) return root.LRFMapGeo;
    try { return typeof module === 'object' && module.exports ? require('./mapgeo.js') : null; } catch (_) { return null; }
  }

  /**
   * Everything wrong with a plan: its holds and, where it has none, its notes.
   * @param {Plan} plan
   * @param {{ crops?: Array<string|Crop> }} [options]
   * @returns {Problem[]}
   */
  function check(plan, options) {
    const held = holds(plan);
    return held.length ? held : notes(plan, options);
  }
  /** Why a plan cannot be opened as whole, in the planner's words ("has no beds"), or '' when it can. */
  const why = plan => { const first = holds(plan)[0]; return first ? first.what : ''; };
  /**
   * The one call where a whole plan comes in ('import', 'folder', 'snapshot', 'cloud', 'new plan', 'bundled', 'sample',
   * 'newer'): the plan is checked, what was found is recorded under that name, and the answer says whether it may open.
   * Notes never stop it. Nothing in the plan is changed.
   * @param {Plan} plan
   * @param {string} where
   * @param {{ crops?: Array<string|Crop> }} [options]
   * @returns {{ ok: boolean, why: string, problems: Problem[] }}   why: the first hold, in the planner's words ("has no beds")
   */
  function gate(plan, where, options) {
    const problems = check(plan, options), held = problems.filter(x => x.level === 'hold');
    record(where, problems);
    return { ok: !held.length, why: held.length ? held[0].what : '', problems };
  }

  // ── what was found, for the checks to read and the console to say ──
  const seen = {};
  /**
   * Counts what a check found at one entry point ('start-up', 'join', 'import', …), keeps the last list, and says the notes on the console.
   * @param {string} where
   * @param {Problem[]} problems
   */
  function record(where, problems) {
    const list = Array.isArray(problems) ? problems : [], at = seen[where] || (seen[where] = { checks: 0, holds: 0, notes: 0, last: [] });
    const nHold = list.filter(x => x.level === 'hold').length, nNote = list.length - nHold;
    at.checks++; at.holds += nHold; at.notes += nNote; at.last = list.slice(0, 50);
    if (list.length && root.document && root.console) root.console.warn(`Plan check at ${where}: ${nHold} to hold, ${nNote} noted (nothing changed).`, list.slice(0, 20));
  }
  /** { 'start-up': { checks, holds, notes, last }, join: … } — a copy. */
  const counts = () => JSON.parse(JSON.stringify(seen));

  const api = { check, holds, notes, why, gate, record, counts, onMap, shortName, place, phone, pickPart, harvestOrder };
  root.LRFPlanShape = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof self !== 'undefined' ? self : globalThis);
