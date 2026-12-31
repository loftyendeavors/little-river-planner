/* Step F, with no browser: that the build by itself moves nothing. Every planting's dates, seed, yield and price, the forecast
 * crop by crop and day by day, and the bench room day by day, against the build before. (The series sized by harvest this test
 * also held went with the series tool in 0.84; a run of successions to an amount a week is held by run_test.cjs.)
 * usage: node stepF_test.cjs <app-dir> <plan.json> [dir holding the previous build's js]
 */
'use strict';
const path = require('path'), fs = require('fs');
const [app, planFile, oldDir] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })), figures }));
});
const figures = {};
const req = (dir, f) => require(path.join(dir, f));
const Lib = req(app, 'js/library.js'), E = req(app, 'js/engine.js'), IO = req(app, 'js/planio.js'), S = req(app, 'js/succession.js'), F = req(app, 'js/forecast.js'), Rails = req(app, 'js/rails.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const eng = E.create(plan, Lib), year = +plan.settings.year;
const iso = d => E.d2s(d), near = (a, b, e = 1e-6) => Math.abs(a - b) <= e, sum = (list, f) => list.reduce((n, x) => n + f(x), 0);
const byName = (e, name) => e.crops().find(c => c.name === name);
// the same farm with nothing planted: ground enough for whatever is asked, so a size can be told from a want of room
const bare = { ...plan, plantings: [], lrfNext: { ...(plan.lrfNext || {}), waiting: [] } }, free = E.create(bare, Lib);
const soilGardens = (e, crop) => S.gardensFor(e, crop).filter(g => g.kind === 'bed').map(g => g.garden.id);
const fieldGardens = (e, crop) => soilGardens(e, crop).filter(id => { const b = e.plan.beds.find(x => x.gardenId === id && S.suits(e, crop, x)); return b && e.envOf(b) === 'field'; });
const forecastWith = (e, plantings) => { const e2 = E.create({ ...e.plan, plantings: [...e.plan.plantings, ...plantings] }, Lib); return { e2, m: F.build(e2, { year }) }; };
const weekly = (m, cropId, unit, a, b) => F.periods(m, 'week', m.index(a), m.index(b)).map(c => ({ c, days: Math.min(c.i1, m.index(b)) - Math.max(c.i0, m.index(a)) + 1, q: sum(m.rows.filter(r => r.cropId === cropId && r.unit === unit), r => F.sum(r.days, Math.max(c.i0, m.index(a)), Math.min(c.i1, m.index(b)))) }));
const D = (m, d) => new Date(year, m - 1, d);

// ── 1. the build by itself moves nothing ──
if (oldDir) {
  // the plantings the frost cuts (E2c) are held at their last day, which the build before knows no other way (tests/frost_held.cjs)
  const E0 = require(path.join(oldDir, 'engine.js')), S0 = require(path.join(oldDir, 'succession.js')), F0 = require(path.join(oldDir, 'forecast.js')), Lib0 = require(path.join(oldDir, 'library.js'));
  // and the plantings bought in (N2) are left out on both sides: the build before sows them (tests/bought_held.cjs)
  const base = require('./bought_held.cjs').held(E, Lib, plan, E0.create(plan, Lib0)), eng0 = E0.create(base, Lib0);
  const now = E.create(require('./frost_held.cjs').held(E, Lib, base, eng0), Lib);
  const normOld = require('./material_held.cjs').normalizeOld;
  const differ = [];
  for (const p of base.plantings) {
    const q = now.planting(p.id), a = now.calc(q), b = normOld(eng0, p, eng0.calc(p));
    if (!a !== !b) { differ.push(p.id); continue; }
    if (!a) continue;
    const row = (e, x, r, DD) => [r.sow, r.field, r.first, r.last].map(v => (v ? DD.d2s(new Date(v)) : '')).join(',') + '|' + [r.plants, r.seeds, r.len, r.trays].join(',') + '|' + JSON.stringify((y => y && [y.units, y.unit, y.price, y.pattern])(e.yieldOf(x, r)));
    if (row(now, q, a, E) !== row(eng0, p, b, E0)) differ.push(p.id);
  }
  check('every planting has the dates, the seed and the yield it had in the build before', differ.length === 0, differ.slice(0, 5));
  const m1 = F.build(now, { year }), m0 = F0.build(eng0, { year });
  check('the forecast is the build before’s, crop by crop', m1.rows.length === m0.rows.length && m1.rows.every((r, i) => r.key === m0.rows[i].key && near(r.total, m0.rows[i].total, 1e-9) && near(r.worth, m0.rows[i].worth, 1e-9)), [m1.rows.length, m0.rows.length]);
  // the forecast day by day, and the bench room day by day (E4: the finish line's "no figure of the farm's plantings moves")
  const dayOff = m1.rows.length !== m0.rows.length ? ['rows'] : m1.rows.filter((r, i) => r.days.length !== m0.rows[i].days.length || r.days.some((v, k) => !near(v, m0.rows[i].days[k], 1e-9))).map(r => r.key);
  check('the forecast is the build before’s day by day, crop by crop', !dayOff.length, dayOff.slice(0, 5));
  const oldRoundsWool = (() => {
    for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = E.addDays(d, 1)) {
      if (!near(eng0.benchDay(d).rockwool, eng0.traysOn(d).carriers, 1e-9)) return false;
    }
    return true;
  })();
  const benchOff = [];
  for (let d = new Date(year, 0, 1); d.getFullYear() === year; d = E.addDays(d, 1)) {
    const a = now.benchDay(d), b = eng0.benchDay(d);
    const same = oldRoundsWool
      ? near(a.total, b.total, 1e-9)
      : near(a.total - a.rockwool, b.total - b.rockwool, 1e-9) && near(a.rockwool, now.traysOn(d).carriers, 1e-9);
    if (!same) benchOff.push(iso(d));
  }
  check('the bench room is the build before’s, day by day', !benchOff.length, benchOff.slice(0, 5));
  // every amount the Forecast writes, string for string (#256: one formatter kept for each form, not one made at each call):
  // each crop's season, its days, and every tenth up to two thousand, in each crop's own unit
  const steps = Array.from({ length: 20001 }, (_, i) => i / 10).concat([0.05, 9.95, 9.99, 10 - 1e-7, 1e6 + 0.5, -1, NaN]);
  const amountOff = [];
  let amounts = 0;
  for (const [i, r] of m1.rows.entries()) {
    const values = [r.total, ...r.days.filter(v => v > 0), ...(i < 12 ? steps : [])];
    for (const v of values) {
      amounts += 2;
      if (F.amount(v, r.unit, r.group) !== F0.amount(v, r.unit, r.group)) amountOff.push([r.key, v, F.amount(v, r.unit, r.group), F0.amount(v, r.unit, r.group)]);
      if (F.sendAmount(v, r.unit, r.group) !== F0.sendAmount(v, r.unit, r.group)) amountOff.push([r.key, v, F.sendAmount(v, r.unit, r.group), F0.sendAmount(v, r.unit, r.group)]);
    }
  }
  check('every amount the Forecast writes is the build before’s, string for string', amounts > 0 && !amountOff.length, amountOff.slice(0, 5));
  figures.amounts = amounts;
  figures.unchanged = { plantings: base.plantings.length, rows: m1.rows.length, days: m1.rows.reduce((n, r) => n + r.days.length, 0) };
} else check('the build before was given, to prove nothing moves by itself', false, 'give the folder of the previous js as the third argument');

// ── 2. season-planning sheet for a restaurant (#693) ──
{
  const y26 = 2026;
  const start26 = new Date(y26, 0, 1);
  const idx26 = s => Math.round(E.dayDiff(E.s2d(s), start26));
  const mkSeries = pairs => {
    const d = new Float64Array(365);
    for (const [isoDay, q] of pairs) d[idx26(isoDay)] += q;
    return d;
  };
  const mkVal = (pairs, price) => mkSeries(pairs.map(([isoDay, q]) => [isoDay, q * price]));
  // Expected example from #693: 0, 30, 40, 45, 40, 0 pints across six weeks (Jul 6 .. Aug 10, 2026) -> Jul 13 – Aug 3 · about 40 a week
  // Note: mean of [30, 40, 45, 40] is 38.75 (floors to 38), median is 40 — distinguishes median from mean!
  const sgPairs = [['2026-07-13', 30], ['2026-07-20', 40], ['2026-07-27', 45], ['2026-08-03', 40]];
  const sgDays = mkSeries(sgPairs);
  const sgVal = mkVal(sgPairs, 6);
  // Shishito: 6 lb/wk in August (4 weeks), 12 lb/wk in September (4 weeks) -> request 10 lb/wk is short by 4 lb/wk in August only
  const shPairs = [
    ['2026-08-03', 6], ['2026-08-10', 6], ['2026-08-17', 6], ['2026-08-24', 6],
    ['2026-08-31', 12], ['2026-09-07', 12], ['2026-09-14', 12], ['2026-09-21', 12],
  ];
  const shDays = mkSeries(shPairs);
  const shVal = mkVal(shPairs, 5);
  // Spinach with a mid-season gap: 20, 20 in May, 0 in summer, 20, 20 in Oct -> median over active weeks is 20 (not 0)
  const spPairs = [['2026-05-04', 20], ['2026-05-11', 20], ['2026-10-05', 20], ['2026-10-12', 20]];
  const spDays = mkSeries(spPairs);
  const spVal = mkVal(spPairs, 4);
  // Cut flower for group filter check
  const flPairs = [['2026-07-13', 25], ['2026-07-20', 25]];
  const flDays = mkSeries(flPairs);
  const flVal = mkVal(flPairs, 1.5);
  const synModel = {
    year: y26,
    start: start26,
    days: 365,
    date: i => E.addDays(start26, i),
    index: d => Math.round(E.dayDiff(d, start26)),
    rows: [
      { key: 'tomato|pint', cropId: 'tomato', name: 'Tomatoes', unit: 'pint', group: 'produce', days: sgDays, value: sgVal, total: 155, worth: 930, varieties: [{ id: 'v-sg', name: 'Sungold', days: sgDays, value: sgVal, total: 155, worth: 930 }] },
      { key: 'shishito|lb', cropId: 'shishito', name: 'Shishito', unit: 'lb', group: 'produce', days: shDays, value: shVal, total: 72, worth: 360, varieties: [] },
      { key: 'spinach|lb', cropId: 'spinach', name: 'Spinach', unit: 'lb', group: 'produce', days: spDays, value: spVal, total: 80, worth: 320, varieties: [] },
      { key: 'zinnia|stem', cropId: 'zinnia', name: 'Zinnia', unit: 'stem', group: 'flower', days: flDays, value: flVal, total: 50, worth: 75, varieties: [] },
    ],
  };
  const fourWeeks = ['2026-07-13', '2026-07-20', '2026-07-27', '2026-08-03'];
  const eightWeeks = ['2026-08-03', '2026-08-10', '2026-08-17', '2026-08-24', '2026-08-31', '2026-09-07', '2026-09-14', '2026-09-21'];
  const demandCovered = [
    ...fourWeeks.map(w => ({ buyerId: 'c1', buyer: 'Corner Bistro', week: w, product: 'tomato|pint', cropId: 'tomato', name: 'Tomatoes', unit: 'pint', amount: 20 })),
    ...eightWeeks.map(w => ({ buyerId: 'c1', buyer: 'Corner Bistro', week: w, product: 'shishito|lb', cropId: 'shishito', name: 'Shishito', unit: 'lb', amount: 10 })),
    // Separate restaurant must not leak onto Corner Bistro's sheet
    { buyerId: 'c2', buyer: 'Harbor Kitchen', week: '2026-07-13', product: 'spinach|lb', cropId: 'spinach', name: 'Spinach', unit: 'lb', amount: 100 },
  ];
  const demandShort = [
    ...fourWeeks.map(w => ({ buyerId: 'c1', buyer: 'Corner Bistro', week: w, product: 'tomato|pint', cropId: 'tomato', name: 'Tomatoes', unit: 'pint', amount: 50 })),
    // Non-consecutive weeks split into two separate runs
    { buyerId: 'c1', buyer: 'Corner Bistro', week: '2026-05-04', product: 'spinach|lb', cropId: 'spinach', name: 'Spinach', unit: 'lb', amount: 15 },
    { buyerId: 'c1', buyer: 'Corner Bistro', week: '2026-05-18', product: 'spinach|lb', cropId: 'spinach', name: 'Spinach', unit: 'lb', amount: 15 },
  ];
  const synListPrices = { tomato: { unit: 'pint', price: 6 }, shishito: { unit: 'lb', price: 5 }, spinach: { unit: 'lb', price: 4 }, zinnia: { unit: 'stem', price: 1.5 } };
  const synEng = {
    harvestFor: cropId => {
      const p = synListPrices[cropId];
      return p ? { micro: false, unit: { value: p.unit }, price: { mine: p.price, value: p.price } } : null;
    },
    thingsOf: () => [],
  };
  const synCusts = [{ id: 'c1', name: 'Corner Bistro', share: 100 }];
  const shNoReq = F.seasonSheet(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, customers: synCusts, date: 'Dec 18, 2026', varieties: true, prices: true, demand: [], engine: synEng });
  const txtNoReq = F.seasonText(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, customers: synCusts, date: 'Dec 18, 2026', varieties: true, prices: true, demand: [], engine: synEng });
  const sh1 = F.seasonSheet(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, customers: synCusts, date: 'Dec 18, 2026', varieties: true, prices: true, demand: demandCovered, engine: synEng });
  const txt1 = F.seasonText(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, customers: synCusts, date: 'Dec 18, 2026', varieties: true, prices: true, demand: demandCovered, engine: synEng });
  const txtNoPrice = F.seasonText(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, customers: synCusts, date: 'Dec 18, 2026', varieties: true, prices: false, demand: demandCovered, engine: synEng });
  const sh2 = F.seasonSheet(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, customers: synCusts, date: 'Dec 18, 2026', varieties: false, prices: false, demand: demandShort, engine: synEng });
  const txt2 = F.seasonText(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, customers: synCusts, date: 'Dec 18, 2026', varieties: false, prices: false, demand: demandShort, engine: synEng });
  const tomNoReq = shNoReq.sections[0]?.items.find(i => i.key === 'tomato|pint');
  const tom = sh1.sections[0]?.items.find(i => i.key === 'tomato|pint');
  const spItem = sh1.sections[0]?.items.find(i => i.key === 'spinach|lb');
  check('#693: expected example shows Jul 13 – Aug 3 · about 40 a week using median over active weeks',
    !!tomNoReq && tomNoReq.weekly === 40 && tomNoReq.varieties.length === 1 && tomNoReq.varieties[0].weekly === 40
      && txtNoReq.includes('Jul 13 – Aug 3 · about 40 a week · $6.00') && !txtNoPrice.includes('$6.00')
      && !!tom && tom.weekly === 40 && txt1.includes('Jul 13 – Aug 3 · about 40 a week · $6.00'),
    { tomNoReq: tomNoReq && { weekly: tomNoReq.weekly, detail: tomNoReq.detail }, tom: tom && { weekly: tom.weekly, detail: tom.detail } });
  check('#693: crop with mid-season gap computes median over active supply weeks, not zero gap weeks',
    !!spItem && spItem.weekly === 20 && spItem.detail.includes('May 4 – Oct 12 · about 20 a week'),
    spItem && { weekly: spItem.weekly, detail: spItem.detail });
  const reqTom20 = sh1.requests.find(r => r.product === 'tomato|pint');
  const reqShi = sh1.requests.find(r => r.product === 'shishito|lb');
  const reqTom50 = sh2.requests.find(r => r.product === 'tomato|pint');
  const reqSpin = sh2.requests.filter(r => r.product === 'spinach|lb');
  check('#693: covered request says The forecast covers it, partial-month shortfall names August, and another restaurant is excluded',
    !!reqTom20 && reqTom20.status === 'covered' && reqTom20.line.includes('20 pints a week, Jul 13 – Aug 3. The forecast covers it.')
      && !!reqShi && reqShi.status === 'short' && reqShi.shortBy === 4 && reqShi.line.includes('10 lb a week, Aug 3 – Sep 21. Short by about 4 lb a week in August.')
      && !sh1.requests.some(r => r.product === 'spinach|lb'),
    sh1.requests.map(r => r.line));
  check('#693: 50 pint request over [30,40,45,40] reports median shortfall of 10 pints a week, and non-consecutive weeks split into separate runs',
    !!reqTom50 && reqTom50.status === 'short' && reqTom50.shortBy === 10 && txt2.includes('Short by about 10 pints a week.') && reqSpin.length === 2,
    { tom50: reqTom50 && reqTom50.line, spinRuns: reqSpin.map(r => r.line) });
  const flOnly = F.seasonSheet(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, customers: synCusts, date: 'Dec 18, 2026', group: 'flower', demand: demandCovered, engine: synEng });
  check('#693: group filter restricts both crop sections and buyer requests to the chosen kind',
    flOnly.sections.length === 1 && flOnly.sections[0].group === 'flower' && flOnly.requests.length === 0,
    { sections: flOnly.sections.map(s => s.group), requests: flOnly.requests.length });
  const csv1 = F.seasonCsv(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, customers: synCusts, date: 'Dec 18, 2026', varieties: true, prices: true, demand: demandCovered, engine: synEng });
  check('#693: seasonCsv includes availability rows, variety rows, unit price column, and What you have asked for section',
    csv1.startsWith('"Kind","Crop","Variety","Unit","From","To","About per week","Unit price (USD)"')
      && csv1.includes('"Vegetables","Tomatoes","Sungold","pint","2026-07-13","2026-08-03","40","6.00"')
      && csv1.includes('"What you have asked for","Unit","Requested per week","From","To","Forecast"')
      && csv1.includes('"Shishito","lb","10","2026-08-03","2026-09-21","Short by about 4 lb a week in August."'),
    csv1);
  const bList = F.buyers({
    customers: [{ id: 'c1', name: 'Corner Bistro' }, { id: 'c2', name: 'Farm Stand' }],
    lrfNext: {
      buyerDemand: [
        { buyerId: 'c1', buyer: 'corner bistro', week: '2026-07-13', product: 'tomato|pint', amount: 10 },
        { buyerId: 'name/harbor kitchen', buyer: 'Harbor Kitchen', week: '2026-07-13', product: 'tomato|pint', amount: 5 },
      ],
    },
  });
  check('#693: buyers() merges customers and buyerDemand without duplicates, sorted by name',
    JSON.stringify(bList.map(b => b.name)) === JSON.stringify(['Corner Bistro', 'Farm Stand', 'Harbor Kitchen']),
    bList);
}

// ── 3. restaurant share and list prices on the season sheet (#711) ──
{
  const y26 = 2026;
  const start26 = new Date(y26, 0, 1);
  const idx26 = s => Math.round(E.dayDiff(E.s2d(s), start26));
  const mkSeries = pairs => {
    const d = new Float64Array(365);
    for (const [isoDay, q] of pairs) d[idx26(isoDay)] += q;
    return d;
  };
  const wk1 = '2026-07-13';
  const tomDays = mkSeries([[wk1, 107]]);
  // Blended worth/qty = 3.61 (107 * 3.61) to ensure worth/qty is never used
  const tomVal = mkSeries([[wk1, 107 * 3.61]]);
  const peaDays = mkSeries([[wk1, 0.8]]);
  const tinyDays = mkSeries([[wk1, 0.2]]);
  const tinyHeadDays = mkSeries([[wk1, 2]]);
  const carDays = mkSeries([[wk1, 20]]);
  const eggDays = mkSeries([[wk1, 20]]);
  const var1Days = mkSeries([[wk1, 60]]);
  const var2Days = mkSeries([[wk1, 47]]);
  const model711 = {
    year: y26,
    start: start26,
    days: 365,
    date: i => E.addDays(start26, i),
    index: d => Math.round(E.dayDiff(d, start26)),
    rows: [
      { key: 'tomato|lb', cropId: 'tomato', name: 'Tomatoes (Indeterminate)', unit: 'lb', group: 'produce', days: tomDays, value: tomVal, total: 107, worth: 107 * 3.61,
        varieties: [
          { id: 'v-cp', name: 'Cherokee Purple', days: var1Days, value: mkSeries([[wk1, 60 * 5]]), total: 60, worth: 300 },
          { id: 'v-eg', name: 'Early Girl', days: var2Days, value: mkSeries([[wk1, 47 * 3.5]]), total: 47, worth: 47 * 3.5 },
        ] },
      { key: 'pea|lb', cropId: 'pea', name: 'Snap Pea', unit: 'lb', group: 'produce', days: peaDays, value: mkSeries([[wk1, 0.8 * 6]]), total: 0.8, worth: 4.8, varieties: [] },
      { key: 'herb|lb', cropId: 'herb', name: 'Tiny Herb', unit: 'lb', group: 'produce', days: tinyDays, value: mkSeries([[wk1, 0.2 * 8]]), total: 0.2, worth: 1.6, varieties: [] },
      { key: 'lettuce|head', cropId: 'lettuce', name: 'Tiny Lettuce', unit: 'head', group: 'produce', days: tinyHeadDays, value: mkSeries([[wk1, 2 * 3]]), total: 2, worth: 6, varieties: [] },
      { key: 'carrot|lb', cropId: 'carrot', name: 'Carrots', unit: 'lb', group: 'produce', days: carDays, value: mkSeries([[wk1, 20 * 4.13]]), total: 20, worth: 20 * 4.13, varieties: [] },
      { key: 'eggplant_asian|lb', cropId: 'eggplant_asian', name: 'Asian Eggplant', unit: 'lb', group: 'produce', days: eggDays, value: mkSeries([[wk1, 20 * 3.5]]), total: 20, worth: 70, varieties: [] },
    ],
  };
  const engSameVar = {
    harvestFor: cropId => {
      const m = { tomato: ['lb', 3.5], pea: ['lb', 6], herb: ['lb', 8], lettuce: ['head', 3], carrot: ['lb', 4], eggplant_asian: ['lb', 3.5] };
      const x = m[cropId];
      return x ? { micro: false, unit: { value: x[0] }, price: { mine: x[1], value: x[1] } } : null;
    },
    thingsOf: () => [],
  };
  const engDiffVar = {
    harvestFor: (cropId, varietyId) => {
      if (cropId === 'tomato' && varietyId === 'v-cp') return { micro: false, unit: { value: 'lb' }, price: { mine: 5, value: 5 } };
      if (cropId === 'tomato' && varietyId === 'v-eg') return { micro: false, unit: { value: 'lb' }, price: { mine: 3.5, value: 3.5 } };
      return engSameVar.harvestFor(cropId);
    },
    thingsOf: () => [],
  };
  const wo = { id: 'c-wo', name: 'Wicked Oyster', kind: 'wholesale', share: 40, prices: { carrot: { price: 30, unit: 'bu' }, pea: { price: 7.25, unit: 'lb' } } };
  const pg = { id: 'c-pg', name: 'Pheasant Group', kind: 'wholesale', share: 30, prices: { eggplant_asian: { price: 0, unit: 'lb' } } };
  const rt = { id: 'c-rt', name: 'Retail', kind: 'retail', share: 30, prices: {} };
  const custs = [wo, pg, rt];
  const itemOf = (sheet, key) => sheet.sections.flatMap(s => s.items).find(i => i.key === key);

  // Expected example step 1: 107 lb supply, WO 40 / PG 30 / Retail 30, no requests -> WO 42, PG 32, Retail 32; snap pea 0.8 -> 0.3; 0-amount crops omitted
  const sWo0 = F.seasonSheet(model711, { farm: 'Little River Farm', buyer: wo, date: 'Dec 18, 2026', customers: custs, demand: [], prices: true, varieties: true, engine: engSameVar });
  const sPg0 = F.seasonSheet(model711, { farm: 'Little River Farm', buyer: pg, date: 'Dec 18, 2026', customers: custs, demand: [], prices: true, engine: engSameVar });
  const sRt0 = F.seasonSheet(model711, { farm: 'Little River Farm', buyer: rt, date: 'Dec 18, 2026', customers: custs, demand: [], prices: true, engine: engSameVar });
  check('#711: expected example with no requests gives WO 42, PG 32, Retail 32 on 107 lb supply, snap pea 0.3 lb, and drops crops rounding to 0',
    itemOf(sWo0, 'tomato|lb')?.weekly === 42
      && itemOf(sPg0, 'tomato|lb')?.weekly === 32
      && itemOf(sRt0, 'tomato|lb')?.weekly === 32
      && itemOf(sWo0, 'pea|lb')?.weekly === 0.3
      && !itemOf(sWo0, 'herb|lb')
      && !itemOf(sWo0, 'lettuce|head')
      && itemOf(sWo0, 'tomato|lb')?.varieties.find(v => v.id === 'v-cp')?.weekly === 24
      && itemOf(sWo0, 'tomato|lb')?.varieties.find(v => v.id === 'v-eg')?.weekly === 18,
    { wo: itemOf(sWo0, 'tomato|lb')?.weekly, pg: itemOf(sPg0, 'tomato|lb')?.weekly, rt: itemOf(sRt0, 'tomato|lb')?.weekly, pea: itemOf(sWo0, 'pea|lb')?.weekly, herb: !!itemOf(sWo0, 'herb|lb'), lettuce: !!itemOf(sWo0, 'lettuce|head') });

  // #741: a request moves no amount, the asker's or another's, and is held against the asker's own share
  const ask = (id, name, amount, week = wk1, cropId = 'tomato', unit = 'lb') => ({ buyerId: id, buyer: name, week, product: `${cropId}|${unit}`, cropId, name: cropId, unit, amount });
  const sheetOf = (buyer, customers, demand) => F.seasonSheet(model711, { farm: 'F', buyer, date: 'Dec 18, 2026', customers, demand, prices: true, varieties: true, engine: engSameVar });
  const tomOf = (buyer, customers, demand) => itemOf(sheetOf(buyer, customers, demand), 'tomato|lb')?.weekly;
  const reqOf = (buyer, customers, demand) => sheetOf(buyer, customers, demand).requests[0];
  const asks = [[], [ask('c-wo', 'Wicked Oyster', 20)], [ask('c-wo', 'Wicked Oyster', 80)], [ask('c-wo', 'Wicked Oyster', 60), ask('c-pg', 'Pheasant Group', 60)]];
  const seen = asks.map(d => custs.map(c => tomOf(c, custs, d)));
  check('#741: of 107 lb at 40, 30 and 30, each kitchen is offered 42, 32 and 32 whatever is asked: less than a share, more than it, or more than there is',
    seen.every(x => x.join() === '42,32,32'), seen);
  const under = reqOf(wo, custs, asks[1]), over = reqOf(wo, custs, asks[2]), both = [wo, pg].map(c => reqOf(c, custs, asks[3]));
  check('#741: an ask is held against that kitchen’s own amount: 20 of 42 is covered, 80 is 38 short, and two asks of 60 are 18 and 28 short',
    under.status === 'covered' && over.status === 'short' && over.shortBy === 38 && both[0].shortBy === 18 && both[1].shortBy === 28,
    { under, over, both });
  const kale = sheetOf(wo, custs, [ask('c-wo', 'Wicked Oyster', 80, '2026-01-05')]), quiet = sheetOf(wo, custs, []);
  check('#741: an ask for a week with no harvest stays in sight, and neither lengthens the season nor changes the weekly amount',
    kale.requests[0]?.shortBy === 80 && JSON.stringify(kale.sections) === JSON.stringify(quiet.sections), { line: kale.requests[0]?.line, tom: itemOf(kale, 'tomato|lb')?.detail });

  // Share total over 100, under 100 (with and without request so both arms of max(notAsked, 100 - asked) are exercised), per-crop exception, share 0
  const custsOver = [
    { id: 'c-a', name: 'Alpha', share: 60, shares: { carrot: 0 } },
    { id: 'c-b', name: 'Beta', share: 60 },
  ];
  const sAlpha = F.seasonSheet(model711, { farm: 'F', buyer: custsOver[0], date: 'Dec 18, 2026', customers: custsOver, demand: [], engine: engSameVar });
  const sBeta = F.seasonSheet(model711, { farm: 'F', buyer: custsOver[1], date: 'Dec 18, 2026', customers: custsOver, demand: [], engine: engSameVar });
  const custsUnder = [{ id: 'c-u1', name: 'Under A', share: 40 }, { id: 'c-u2', name: 'Under B', share: 20 }];
  const sUnderA = F.seasonSheet(model711, { farm: 'F', buyer: custsUnder[0], date: 'Dec 18, 2026', customers: custsUnder, demand: [], engine: engSameVar });
  const dUnderA = [ask('c-u1', 'Under A', 20)];
  const sUnderB = F.seasonSheet(model711, { farm: 'F', buyer: custsUnder[1], date: 'Dec 18, 2026', customers: custsUnder, demand: dUnderA, engine: engSameVar });
  check('#711: shares over 100 scale down, shares under 100 leave the rest with the farm (also what a kitchen leaves unasked), and per-crop share 0 omits the crop',
    itemOf(sAlpha, 'tomato|lb')?.weekly === 53 && itemOf(sBeta, 'tomato|lb')?.weekly === 53
      && !itemOf(sAlpha, 'carrot|lb') && itemOf(sBeta, 'carrot|lb')?.weekly === 12
      && itemOf(sUnderA, 'tomato|lb')?.weekly === 42
      && itemOf(sUnderB, 'tomato|lb')?.weekly === 21
      && near(F.buyerAmount(107, 'tomato', { buyer: custsUnder[1], customers: custsUnder }), 21.4),
    { aTom: itemOf(sAlpha, 'tomato|lb')?.weekly, bTom: itemOf(sBeta, 'tomato|lb')?.weekly, aCar: itemOf(sAlpha, 'carrot|lb')?.weekly, bCar: itemOf(sBeta, 'carrot|lb')?.weekly, uTom: itemOf(sUnderA, 'tomato|lb')?.weekly, uBTom: itemOf(sUnderB, 'tomato|lb')?.weekly });

  // A buyer with no share: one known only by an order, and one of the grower's own whose share was never typed
  const dExtra = [ask('name/harbor kitchen', 'Harbor Kitchen', 5, wk1, 'carrot')];
  const harbor = { id: 'name/harbor kitchen', name: 'Harbor Kitchen' }, blank = { id: 'c-new', name: 'New Kitchen' };
  const sHarbor = sheetOf(harbor, custs, dExtra), sBlank = sheetOf(blank, [...custs, blank], []), sheetWords = F.seasonText(model711, { farm: 'F', buyer: harbor, customers: custs, demand: dExtra, engine: engSameVar });
  const sheetCsv = F.seasonCsv(model711, { farm: 'F', buyer: harbor, customers: custs, demand: dExtra, engine: engSameVar });
  // a usual share, and none of one crop: its ask is not called short either
  const noTom = { ...wo, shares: { tomato: 0 } }, reqNoTom = reqOf(noTom, [noTom, pg, rt], [ask('c-wo', 'Wicked Oyster', 60)]);
  check('#741: a buyer with no share is given no amounts and told why, keeps its ask in sight with no word on the forecast, and takes nothing from the others',
    !sHarbor.sections.length && !sBlank.sections.length && sheetWords.includes('No share of the harvest is set') && !sheetWords.includes('Nothing forecast') && sheetCsv.includes('No share of the harvest is set')
      && reqNoTom?.status === 'open' && reqNoTom?.line.endsWith('Jul 13.')
      && sHarbor.requests[0]?.status === 'open' && sHarbor.requests[0]?.line.endsWith('Jul 13.')
      && tomOf(wo, custs, dExtra) === 42 && tomOf(wo, [...custs, blank], []) === 42
      && F.buyerAmount(107, 'tomato', { buyer: harbor, customers: custs }) === 0 && F.buyerAmount(107, 'tomato', { buyer: blank, customers: [...custs, blank] }) === 0,
    { harbor: sHarbor.requests[0], words: sheetWords, csv: sheetCsv, noTom: reqNoTom });

  // One buyer however its name is typed, and two accounts that answer to one name kept apart
  const typed = [ask('c-wo', 'Wicked Oyster', 20), ask('name/wicked  oyster', 'Wicked  Oyster', 15), ask('', ' wicked\u00a0oyster', 5)];
  check('#741: orders typed with other spaces or capitals are the one kitchen’s, together under its own name',
    F.buyers({ customers: custs, lrfNext: { buyerDemand: typed } }).map(b => b.name).join() === 'Pheasant Group,Retail,Wicked Oyster'
      && sheetOf(wo, custs, typed).requests.length === 1 && reqOf(wo, custs, typed).amount === 40 && !sheetOf(pg, custs, typed).requests.length,
    { buyers: F.buyers({ customers: custs, lrfNext: { buyerDemand: typed } }), req: reqOf(wo, custs, typed) });
  const alike = [{ id: 'c-1', name: 'Corner Bistro', share: 40 }, { id: 'c-2', name: 'Corner  Bistro', share: 30 }];
  const loose = [ask('', 'Corner  Bistro', 10), ask('', 'CORNER BISTRO', 7)], none = { id: 'name/corner bistro', name: 'CORNER BISTRO' };
  check('#741: two accounts with nearly one name stay two, each with its share; an order spelled as one of them is that one’s, and one spelled as neither is nobody’s',
    F.buyers({ customers: alike, lrfNext: { buyerDemand: loose } }).map(b => b.id).sort().join() === 'c-1,c-2,name/corner bistro'
      && tomOf(alike[0], alike, loose) === 42 && tomOf(alike[1], alike, loose) === 32
      && !reqOf(alike[0], alike, loose) && reqOf(alike[1], alike, loose)?.amount === 10
      && reqOf(none, alike, loose)?.amount === 7 && sheetOf(none, alike, loose).requests.length === 1,
    { buyers: F.buyers({ customers: alike, lrfNext: { buyerDemand: loose } }), one: reqOf(alike[0], alike, loose), two: reqOf(alike[1], alike, loose), none: sheetOf(none, alike, loose).requests });

  // Prices: matching customer price wins; wrong-unit customer price ignored; $0 customer price ignored; list price used (never worth/qty); priced by variety
  const sDiffVarOn = F.seasonSheet(model711, { farm: 'Little River Farm', buyer: wo, date: 'Dec 18, 2026', customers: custs, demand: [], prices: true, varieties: true, engine: engDiffVar });
  const tDiffVarOn = F.seasonText(model711, { farm: 'Little River Farm', buyer: wo, date: 'Dec 18, 2026', customers: custs, demand: [], prices: true, varieties: true, engine: engDiffVar });
  const cDiffVarOn = F.seasonCsv(model711, { farm: 'Little River Farm', buyer: wo, date: 'Dec 18, 2026', customers: custs, demand: [], prices: true, varieties: true, engine: engDiffVar });
  const sDiffVarOff = F.seasonSheet(model711, { farm: 'Little River Farm', buyer: wo, date: 'Dec 18, 2026', customers: custs, demand: [], prices: true, varieties: false, engine: engDiffVar });
  const tomDiff = itemOf(sDiffVarOn, 'tomato|lb');
  // Variety with own unit (pint $6 while crop default is lb $4) and secondary thing (Seconds lb $2 not overridden by crop account price)
  const extraModel = {
    year: y26,
    start: start26,
    days: 365,
    date: i => E.addDays(start26, i),
    index: d => Math.round(E.dayDiff(d, start26)),
    rows: [
      { key: 'tomato_cherry|pint', cropId: 'tomato_cherry', name: 'Cherry Tomato', unit: 'pint', group: 'produce', days: mkSeries([[wk1, 40]]), value: mkSeries([[wk1, 40 * 5.73]]), total: 40, worth: 40 * 5.73,
        varieties: [{ id: 'v-sg', name: 'Sungold', days: mkSeries([[wk1, 40]]), value: mkSeries([[wk1, 40 * 5.73]]), total: 40, worth: 40 * 5.73 }] },
      { key: 'pea|lb|sec', cropId: 'pea', thing: 'sec', sold: 'Seconds', name: 'Snap Pea · Seconds', unit: 'lb', group: 'produce', days: mkSeries([[wk1, 30]]), value: mkSeries([[wk1, 30 * 2.33]]), total: 30, worth: 30 * 2.33, varieties: [] },
    ],
  };
  const extraEng = {
    harvestFor: (cropId, varietyId) => {
      if (cropId === 'tomato_cherry' && varietyId === 'v-sg') return { micro: false, unit: { value: 'pint' }, price: { mine: 6, value: 6 } };
      if (cropId === 'tomato_cherry') return { micro: false, unit: { value: 'lb' }, price: { mine: 4, value: 4 } };
      return engSameVar.harvestFor(cropId);
    },
    thingsOf: cropId => (cropId === 'pea' ? [{ id: 'sec', unit: 'lb', price: 2 }] : []),
  };
  const sExtra = F.seasonSheet(extraModel, { farm: 'F', buyer: wo, date: 'Dec 18, 2026', customers: custs, demand: [], prices: true, varieties: true, engine: extraEng });
  check('#711: prices use matching positive account price, ignore $0 and other-unit account prices, never blend worth/qty, and show priced by variety when varieties differ',
    itemOf(sWo0, 'tomato|lb')?.price === '3.50'
      && itemOf(sWo0, 'carrot|lb')?.price === '4.00'
      && itemOf(sWo0, 'pea|lb')?.price === '7.25'
      && itemOf(sPg0, 'eggplant_asian|lb')?.price === '3.50'
      && tomDiff?.price === 'priced by variety'
      && itemOf(sDiffVarOff, 'tomato|lb')?.price === 'priced by variety'
      && tomDiff?.varieties.find(v => v.id === 'v-cp')?.price === '5.00'
      && tomDiff?.varieties.find(v => v.id === 'v-eg')?.price === '3.50'
      && tDiffVarOn.includes('· priced by variety') && !tDiffVarOn.includes('$priced by variety')
      && tDiffVarOn.includes('· $5.00') && tDiffVarOn.includes('· $3.50')
      && cDiffVarOn.includes('"Vegetables","Tomatoes (Indeterminate)","All","lb","2026-07-13","2026-07-13","42","priced by variety"')
      && cDiffVarOn.includes('"Vegetables","Tomatoes (Indeterminate)","Cherokee Purple","lb","2026-07-13","2026-07-13","24","5.00"')
      && itemOf(sExtra, 'tomato_cherry|pint')?.price === '6.00'
      && itemOf(sExtra, 'pea|lb|sec')?.price === '2.00',
    { woTomP: itemOf(sWo0, 'tomato|lb')?.price, woCarP: itemOf(sWo0, 'carrot|lb')?.price, woPeaP: itemOf(sWo0, 'pea|lb')?.price, pgEggP: itemOf(sPg0, 'eggplant_asian|lb')?.price, tomDiffP: tomDiff?.price, tomOffP: itemOf(sDiffVarOff, 'tomato|lb')?.price, cherryP: itemOf(sExtra, 'tomato_cherry|pint')?.price, secP: itemOf(sExtra, 'pea|lb|sec')?.price });

  // On Example Farm: tomato|lb has blended worth/qty $3.81 from growingDefaults, list price $3.50; Corner Bistro has 40% share
  const farmModel = F.build(eng, { year, use: 'commercial' });
  const farmCust = plan.customers[0];
  const farmSheet = F.seasonSheet(farmModel, { farm: plan.settings.farm, buyer: farmCust, date: 'Dec 18, 2026', customers: plan.customers, demand: [], prices: true, varieties: true, engine: eng });
  const farmTom = itemOf(farmSheet, 'tomato|lb');
  const farmWeeks = F.periods(farmModel, 'week');
  const rawTomRow = farmModel.rows.find(r => r.key === 'tomato|lb');
  const rawTomActive = farmWeeks.map(c => F.sum(rawTomRow.days, c.i0, c.i1)).filter(q => F.sendShown(q, 'lb') > 0);
  const rawTomMed = F.sendShown(rawTomActive.slice().sort((a, b) => a - b)[Math.floor(rawTomActive.length / 2)], 'lb');
  check('#711: on Example Farm, Corner Bistro tomato|lb uses list price $3.50 (not blended $3.81) and 40% share of farm supply',
    !!farmTom && farmTom.price === '3.50' && farmTom.weekly > 0 && farmTom.weekly < rawTomMed,
    { price: farmTom && farmTom.price, weekly: farmTom && farmTom.weekly, rawTomMed });

  // Everyone (text() and csv()) is unchanged byte for byte against the build before
  if (oldDir) {
    const F0 = require(path.join(oldDir, 'forecast.js'));
    const s = F.season(farmModel);
    const cols = F.periods(farmModel, 'month', s.i0, s.i1);
    const evOpts = { farm: plan.settings.farm, grain: 'month', varieties: true, prices: true };
    check('#711: Everyone text() and csv() are unchanged byte for byte against the build before',
      F.text(farmModel, cols, evOpts) === F0.text(farmModel, cols, evOpts)
        && F.csv(farmModel, cols, evOpts) === F0.csv(farmModel, cols, evOpts));
  }
}

// ── 4. New Year full-week commitments across both year views, leap years and partial periods (#743) ──
{
  const y0 = year;
  const y1 = year + 1;
  const m0 = F.build(eng, { year: y0, use: 'commercial' });
  const m1 = F.build(eng, { year: y1, use: 'commercial' });
  const r0 = m0.rows.find(r => r.key === 'kale|bunch');
  const r1 = m1.rows.find(r => r.key === 'kale|bunch');
  // one kitchen with all of the harvest, so that what is tried here is the week and not the share
  const cust = { ...(plan.customers || [])[0], share: 100 };
  const nyWeek = E.d2s(F.monday(new Date(y1, 0, 1)));
  const nyMon = E.s2d(nyWeek);
  const nySun = E.addDays(nyMon, 6);
  const dec31 = new Date(y0, 11, 31);
  const jan1 = new Date(y1, 0, 1);
  const decPart = r0 ? F.sum(r0.days, m0.index(nyMon), m0.index(dec31)) : 0;
  const janPart = r1 ? F.sum(r1.days, m1.index(jan1), m1.index(nySun)) : 0;
  const fullFrom0 = F.weekSupply(m0, eng, 'kale|bunch', nyWeek, { use: 'commercial' });
  const fullFrom1 = F.weekSupply(m1, eng, 'kale|bunch', nyWeek, { use: 'commercial' });
  const fullWhole = F.sendShown(decPart + janPart, 'bunch');
  const roundedSplit = F.sendShown(decPart, 'bunch') + F.sendShown(janPart, 'bunch');
  check('#743: shared weekSupply sums Dec and Jan slices before rounding and agrees from both year views',
    !!cust && nyMon.getFullYear() === y0 && nySun.getFullYear() === y1
      && decPart > 1 && janPart > 1 && fullWhole > roundedSplit
      && Math.abs(fullFrom0.available - (decPart + janPart)) < 1e-6
      && Math.abs(fullFrom1.available - (decPart + janPart)) < 1e-6,
    { nyWeek, decPart, janPart, fullFrom0, fullFrom1, fullWhole, roundedSplit });

  // 40-bunch request (and exact sum-before-rounding 51 vs 52 boundary) agrees in both year views
  const mkReq = (week, amount) => [{ id: `ny-${week}`, buyerId: cust.id, buyer: cust.name, week, product: 'kale|bunch', cropId: 'kale', name: 'Kale', unit: 'bunch', amount }];
  const sh40_0 = F.seasonSheet(m0, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(nyWeek, 40), engine: eng });
  const sh40_1 = F.seasonSheet(m1, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(nyWeek, 40), engine: eng });
  const shExact_0 = F.seasonSheet(m0, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(nyWeek, fullWhole), engine: eng });
  const shExact_1 = F.seasonSheet(m1, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(nyWeek, fullWhole), engine: eng });
  const shOver_0 = F.seasonSheet(m0, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(nyWeek, fullWhole + 1), engine: eng });
  const shOver_1 = F.seasonSheet(m1, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(nyWeek, fullWhole + 1), engine: eng });
  const csv40_0 = F.seasonCsv(m0, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(nyWeek, 40), engine: eng });
  const csv40_1 = F.seasonCsv(m1, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(nyWeek, 40), engine: eng });
  const wantLine40 = `Kale: 40 bunches, week of ${F.MONTHS[nyMon.getMonth()]} ${nyMon.getDate()}. The forecast covers it.`;
  check('#743: 40-bunch New Year request and sum-before-rounding boundary agree in both 2027 and 2028 season sheets and CSV',
    sh40_0.requests[0]?.status === 'covered' && sh40_1.requests[0]?.status === 'covered'
      && sh40_0.requests[0]?.line === wantLine40 && sh40_1.requests[0]?.line === wantLine40
      && csv40_0.includes(`"Kale","bunch","40","${nyWeek}","${nyWeek}","The forecast covers it."`)
      && csv40_1.includes(`"Kale","bunch","40","${nyWeek}","${nyWeek}","The forecast covers it."`)
      && shExact_0.requests[0]?.status === 'covered' && shExact_1.requests[0]?.status === 'covered'
      && shOver_0.requests[0]?.status === 'short' && shOver_0.requests[0]?.shortBy === 1
      && shOver_1.requests[0]?.status === 'short' && shOver_1.requests[0]?.shortBy === 1,
    { l0: sh40_0.requests[0]?.line, l1: sh40_1.requests[0]?.line, exact0: shExact_0.requests[0]?.line, over0: shOver_0.requests[0]?.line, over1: shOver_1.requests[0]?.line });

  // No January double counting: the first full January week does not borrow Jan 1-2, and a 2-week run across New Year evaluates each day once
  const janNextWeek = E.d2s(E.addDays(nyMon, 7));
  const janNextSupply = F.weekSupply(m1, eng, 'kale|bunch', janNextWeek, { use: 'commercial' }).available;
  const janNextWhole = F.sendShown(janNextSupply, 'bunch');
  const shJanNextOver = F.seasonSheet(m1, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(janNextWeek, janNextWhole + 1), engine: eng });
  const shTwoWeeks = F.seasonSheet(m1, {
    farm: plan.settings.farm,
    buyer: cust,
    customers: [cust],
    demand: [...mkReq(nyWeek, 40), ...mkReq(janNextWeek, 40)],
    engine: eng,
  });
  const ordWeek = E.d2s(E.addDays(nyMon, -7));
  const ordSupply = F.weekSupply(m0, eng, 'kale|bunch', ordWeek, { use: 'commercial' }).available;
  const ordWhole = F.sendShown(ordSupply, 'bunch');
  const shOrd = F.seasonSheet(m0, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(ordWeek, ordWhole), engine: eng });
  const shOrdOver = F.seasonSheet(m0, { farm: plan.settings.farm, buyer: cust, customers: [cust], demand: mkReq(ordWeek, ordWhole + 1), engine: eng });
  check('#743: January week after New Year does not double-count Jan 1-2, and an ordinary week keeps its exact supply',
    shJanNextOver.requests[0]?.status === 'short' && shJanNextOver.requests[0]?.shortBy === 1
      && shTwoWeeks.requests.length === 1 && shTwoWeeks.requests[0]?.weeks === 2 && shTwoWeeks.requests[0]?.status === 'covered'
      && shOrd.requests[0]?.status === 'covered' && shOrdOver.requests[0]?.status === 'short' && shOrdOver.requests[0]?.shortBy === 1,
    { janNextWhole, janNextReq: shJanNextOver.requests[0]?.line, twoWks: shTwoWeeks.requests[0]?.line, ordWhole, ordOver: shOrdOver.requests[0]?.line });

  // First and last partial calendar slices remain intact in periods() and annual totals/worth/byMonth stay strictly within each year
  const p0 = F.periods(m0, 'week');
  const p1 = F.periods(m1, 'week');
  const bm0 = F.byMonth(eng, 'kale', { year: y0 }).rows.find(r => r.key === 'kale|bunch');
  const bm1 = F.byMonth(eng, 'kale', { year: y1 }).rows.find(r => r.key === 'kale|bunch');
  const sumArr = a => a.reduce((t, v) => t + v, 0);
  check('#743: annual production, revenue and byMonth stay strictly within each calendar year with exact first/last partial periods',
    p0[p0.length - 1].key === nyWeek && (p0[p0.length - 1].i1 - p0[p0.length - 1].i0 + 1) === 5
      && p1[0].key === nyWeek && (p1[0].i1 - p1[0].i0 + 1) === 2
      && Math.abs(r0.after - r1.total) < 1e-6
      && Math.abs(sumArr(bm0.sold) - r0.total) < 1e-6 && Math.abs(sumArr(bm0.worth) - r0.worth) < 1e-6
      && Math.abs(sumArr(bm1.sold) - r1.total) < 1e-6 && Math.abs(sumArr(bm1.worth) - r1.worth) < 1e-6,
    { last0: p0[p0.length - 1], first1: p1[0], after0: r0.after, tot1: r1.total });

  // Leap year crossing OUT of a leap year (2024 has 366 days: Dec 30-31, 2024 + Jan 1-5, 2025)
  const leapPlan = JSON.parse(JSON.stringify(plan));
  leapPlan.settings = { ...leapPlan.settings, year: 2024 };
  const houseBed = (leapPlan.beds || []).find(b => b.gardenId === 'g-house-a' && b.active !== false);
  const kaleCrop = leapPlan.crops.find(c => c.id === 'kale');
  if (houseBed && kaleCrop) {
    leapPlan.plantings = [{ id: 'leap-kale', bedId: houseBed.id, cropId: 'kale', date: '2024-10-25', ft: 40 }];
    const leapEng = E.create(leapPlan, Lib);
    const m24 = F.build(leapEng, { year: 2024, use: 'commercial' });
    const m25 = F.build(leapEng, { year: 2025, use: 'commercial' });
    const l24 = m24.rows.find(r => r.key === 'kale|bunch');
    const l25 = m25.rows.find(r => r.key === 'kale|bunch');
    const d24 = l24 ? F.sum(l24.days, m24.index(E.s2d('2024-12-30')), m24.index(E.s2d('2024-12-31'))) : 0;
    const d25 = l25 ? F.sum(l25.days, m25.index(E.s2d('2025-01-01')), m25.index(E.s2d('2025-01-05'))) : 0;
    const w24 = F.weekSupply(m24, leapEng, 'kale|bunch', '2024-12-30', { use: 'commercial' }).available;
    const w25 = F.weekSupply(m25, leapEng, 'kale|bunch', '2024-12-30', { use: 'commercial' }).available;
    const leapWhole = F.sendShown(d24 + d25, 'bunch');
    const leapDemand = [{ id: 'ld1', buyerId: cust.id, buyer: cust.name, week: '2024-12-30', product: 'kale|bunch', cropId: 'kale', name: 'Kale', unit: 'bunch', amount: leapWhole }];
    const ls24 = F.seasonSheet(m24, { farm: 'Leap Farm', buyer: cust, customers: [cust], demand: leapDemand, engine: leapEng });
    const ls25 = F.seasonSheet(m25, { farm: 'Leap Farm', buyer: cust, customers: [cust], demand: leapDemand, engine: leapEng });
    check('#743: leap-year boundary (2024-12-30..2025-01-05, 366-day year) sums Dec 30-31 and Jan 1-5 across both year views',
      m24.days === 366 && m25.days === 365 && d24 > 0 && d25 > 0
        && Math.abs(w24 - (d24 + d25)) < 1e-6 && Math.abs(w25 - (d24 + d25)) < 1e-6
        && ls24.requests[0]?.status === 'covered' && ls25.requests[0]?.status === 'covered'
        && ls24.requests[0]?.line === ls25.requests[0]?.line,
      { d24, d25, w24, w25, l24: ls24.requests[0]?.line, l25: ls25.requests[0]?.line });
  }
}

finished = true;
