/* Little River Farm Planner. Created by Joshua Schiff. Copyright (c) 2026. All rights reserved. See LICENSE. */
/* How long a picking stays fit to sell, and what is left of each picking. No screen and nothing saved.
   A crop's own days (crops[].freshDays, typed on Crop data) stand over the suggestion here. The suggestions are the short end of a
   published range for the right temperature, since a farm cooler is one temperature for every crop. */
(function (root) {
  'use strict';

  const SOURCES = {
    maine: { name: 'University of Maine 4135', url: 'https://extension.umaine.edu/publications/4135e' },
    utah: { name: 'Utah State vegetable guide', url: 'https://extension.usu.edu/vegetableguide/production/postharvest-handling' },
    dakota: { name: 'South Dakota State', url: 'https://extension.sdstate.edu/storage-life-vegetables' }
  };
  // [the crop's words, days, source]. The first line that a crop's name holds is its suggestion, so the narrower name comes first.
  // A line with no source is a starting value: no published figure was found for it.
  const DAYS = [
    [['chive'], 7, ''],
    [['scape', 'green garlic', 'new potato'], 14, ''],
    [['garlic'], 180, 'maine'],
    [['winter squash', 'squash winter', 'pumpkin', 'butternut', 'acorn', 'delicata', 'kabocha', 'spaghetti squash', 'hubbard'], 30, 'maine'],
    [['celeriac', 'shallot'], 30, ''],
    [['potato'], 120, 'maine'],
    [['scallion', 'green onion', 'spring onion'], 21, 'maine'],
    [['onion'], 30, 'maine'],
    [['cabbage'], 21, 'maine'],
    [['leek', 'celery', 'kohlrabi'], 60, 'maine'],
    [['cauliflower'], 21, 'maine'],
    [['brussels sprout'], 14, 'utah'],
    [['kale'], 14, 'maine'],
    [['lettuce', 'salanova', 'little gem', 'salad mix'], 7, 'utah'],
    [['spinach', 'chard', 'broccoli'], 10, 'maine'],
    [['arugula', 'pak choi', 'bok choy', 'mizuna', 'mustard', 'collard', 'tatsoi'], 7, 'utah'],
    [['radish'], 21, 'maine'],
    [['beet'], 10, 'maine'],
    [['carrot'], 14, 'maine'],
    [['turnip'], 14, ''],
    [['tomato'], 4, 'maine'],
    [['pepper'], 14, 'maine'],
    [['eggplant'], 7, 'maine'],
    [['cucumber'], 10, 'maine'],
    [['summer squash', 'squash summer', 'yellow squash', 'pattypan', 'zucchini'], 4, 'utah'],
    [['bean'], 7, 'maine'],
    [['pea'], 7, 'maine'],
    [['corn'], 5, 'maine'],
    [['melon', 'cantaloupe'], 5, 'maine'],
    [['watermelon'], 14, 'maine'],
    [['basil'], 7, 'dakota'],
    [['strawberry', 'strawberries'], 3, 'maine'],
    [['raspberry', 'raspberries', 'blackberry', 'blackberries'], 2, 'maine'],
    [['fennel'], 10, ''],
    // Parsley is published at two months, but only at 32 °F in near-wet air, which a mixed cooler never is.
    [['parsley'], 14, ''],
    [['cilantro', 'dill', 'chervil', 'mint', 'shiso'], 7, '']
  ];
  const MICRO = 7, STEMS = 4, OTHER = 7;
  const MOST = 365;
  const wordsOf = crop => ` ${String((crop && crop.name) || '').toLowerCase().replace(/[^a-z]+/g, ' ')} `;
  /** The suggested days for a crop: { days, source } with no source where none was found published. */
  function suggested(crop) {
    if (crop && crop.micro) return { days: MICRO, source: null };
    const said = wordsOf(crop), hit = DAYS.find(([words]) => words.some(w => said.includes(` ${w} `) || said.includes(` ${w}s `) || said.includes(` ${w}es `)));
    if (hit) return { days: hit[1], source: SOURCES[hit[2]] || null };
    return { days: crop && crop.baseUnit === 'stem' ? STEMS : OTHER, source: null };
  }
  const own = crop => (crop && Number.isInteger(crop.freshDays) && crop.freshDays >= 1 && crop.freshDays <= MOST ? crop.freshDays : null);
  /** Days a crop keeps: the grower's, else its weeks of storage where the forecast sells it from storage, else the suggestion. */
  function daysOf(eng, cropId, { suggestion = false } = {}) {
    const crop = eng.crop(cropId), mine = suggestion ? null : own(crop), stored = !mine && crop && eng.harvestFor ? eng.harvestFor(cropId) : null;
    const weeks = stored && stored.keep ? +stored.keep.value : 0;
    if (mine) return mine;
    return weeks > 0 ? Math.max(1, Math.round(weeks * 7)) : suggested(crop).days;
  }

  // Noon in UTC on both sides, so that no change of the clocks makes a day of 23 hours.
  const age = (from, to) => Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 864e5);
  /** Offered while there is still time to use it: from half its days. Past them it can only be written off. */
  const stateAt = (days, keeps) => (days > keeps ? 'gone' : days * 2 >= keeps ? 'old' : 'fresh');

  /**
   * What is free of each picking. The oldest picking leaves first, so what is sent, promised or used otherwise comes off the
   * earliest day. `stock`: the order service's rows, { row, unit, week, free } in thousandths. `picks`: [{ row, unit, week, date,
   * amount, cropId, plantingId }] of the same weeks. A row's free amount is never changed here: the lots of a row add up to it.
   */
  function lots(stock, picks, keepsOf, today) {
    const bySlot = new Map(), key = x => JSON.stringify([x.row, x.unit, x.week]), out = [];
    for (const p of picks) {
      if (!bySlot.has(key(p))) bySlot.set(key(p), []);
      bySlot.get(key(p)).push(p);
    }
    for (const s of stock) {
      let left = Math.max(0, s.free || 0);
      const mine = (bySlot.get(key(s)) || []).slice().sort((a, b) => b.date.localeCompare(a.date)), days = new Map();
      // from the newest back: what is free is what was picked last
      for (const p of mine) {
        const take = Math.min(left, p.amount);
        if (take <= 0) continue;
        left -= take;
        const lot = days.get(p.date) || { row: s.row, unit: s.unit, week: s.week, date: p.date, cropId: p.cropId, amount: 0, plantingIds: [] };
        lot.amount += take;
        if (p.plantingId && !lot.plantingIds.includes(p.plantingId)) lot.plantingIds.push(p.plantingId);
        days.set(p.date, lot);
      }
      // a free amount no picking answers for still stands, on the first day of its week
      if (left > 0) days.set(s.week, { row: s.row, unit: s.unit, week: s.week, cropId: mine.length ? mine[0].cropId : null, plantingIds: [], ...days.get(s.week), date: s.week, amount: left + (days.get(s.week)?.amount || 0) });
      for (const lot of days.values()) {
        const old = Math.max(0, age(lot.date, today)), keeps = keepsOf(lot.cropId);
        out.push({ ...lot, days: old, keeps, state: stateAt(old, keeps) });
      }
    }
    return out.sort((a, b) => a.date.localeCompare(b.date) || a.row.localeCompare(b.row) || a.unit.localeCompare(b.unit));
  }

  const api = { SOURCES, MOST, suggested, own, daysOf, stateAt, age, lots };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.LRFKeeping = api;
})(typeof window === 'object' ? window : globalThis);
