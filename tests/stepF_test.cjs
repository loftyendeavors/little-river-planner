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
  const sh1 = F.seasonSheet(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, date: 'Dec 18, 2026', varieties: true, prices: true, demand: demandCovered });
  const txt1 = F.seasonText(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, date: 'Dec 18, 2026', varieties: true, prices: true, demand: demandCovered });
  const txtNoPrice = F.seasonText(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, date: 'Dec 18, 2026', varieties: true, prices: false, demand: demandCovered });
  const sh2 = F.seasonSheet(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, date: 'Dec 18, 2026', varieties: false, prices: false, demand: demandShort });
  const txt2 = F.seasonText(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, date: 'Dec 18, 2026', varieties: false, prices: false, demand: demandShort });
  const tom = sh1.sections[0].items.find(i => i.key === 'tomato|pint');
  const spItem = sh1.sections[0].items.find(i => i.key === 'spinach|lb');
  check('#693: expected example shows Jul 13 – Aug 3 · about 40 a week using median over active weeks',
    !!tom && tom.weekly === 40 && tom.varieties.length === 1 && tom.varieties[0].weekly === 40 && txt1.includes('Jul 13 – Aug 3 · about 40 a week · $6.00') && !txtNoPrice.includes('$6.00'),
    { tom: tom && { weekly: tom.weekly, detail: tom.detail }, txt1 });
  check('#693: crop with mid-season gap computes median over active supply weeks, not zero gap weeks',
    !!spItem && spItem.weekly === 20 && spItem.detail.includes('May 4 – Oct 12 · about 20 a week'),
    spItem && { weekly: spItem.weekly, detail: spItem.detail });
  const reqTom20 = sh1.requests.find(r => r.product === 'tomato|pint');
  const reqShi = sh1.requests.find(r => r.product === 'shishito|lb');
  const reqTom50 = sh2.requests.find(r => r.product === 'tomato|pint');
  const reqSpin = sh2.requests.filter(r => r.product === 'spinach|lb');
  check('#693: covered request says The forecast covers it, partial-month shortfall names August, and another restaurant is excluded',
    !!reqTom20 && reqTom20.status === 'covered' && reqTom20.line.includes('20 pints a week, Jul 13 – Aug 3. The forecast covers it.')
      && !!reqShi && reqShi.status === 'short' && reqShi.shortBy === 4 && reqShi.line.includes('10 lb a week, Aug 3 – Sep 21. Forecast short by about 4 lb a week in August.')
      && !sh1.requests.some(r => r.product === 'spinach|lb'),
    sh1.requests.map(r => r.line));
  check('#693: 50 pint request over [30,40,45,40] reports median shortfall of 10 pints a week, and non-consecutive weeks split into separate runs',
    !!reqTom50 && reqTom50.status === 'short' && reqTom50.shortBy === 10 && txt2.includes('Forecast short by about 10 pints a week.') && reqSpin.length === 2,
    { tom50: reqTom50 && reqTom50.line, spinRuns: reqSpin.map(r => r.line) });
  const flOnly = F.seasonSheet(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, date: 'Dec 18, 2026', group: 'flower', demand: demandCovered });
  check('#693: group filter restricts both crop sections and buyer requests to the chosen kind',
    flOnly.sections.length === 1 && flOnly.sections[0].group === 'flower' && flOnly.requests.length === 0,
    { sections: flOnly.sections.map(s => s.group), requests: flOnly.requests.length });
  const csv1 = F.seasonCsv(synModel, { farm: 'Little River Farm', buyer: { id: 'c1', name: 'Corner Bistro' }, date: 'Dec 18, 2026', varieties: true, prices: true, demand: demandCovered });
  check('#693: seasonCsv includes availability rows, variety rows, unit price column, and What you have asked for section',
    csv1.startsWith('"Kind","Crop","Variety","Unit","From","To","About per week","Unit price (USD)"')
      && csv1.includes('"Vegetables","Tomatoes","Sungold","pint","2026-07-13","2026-08-03","40","6.00"')
      && csv1.includes('"What you have asked for","Unit","Requested per week","From","To","Forecast"')
      && csv1.includes('"Shishito","lb","10","2026-08-03","2026-09-21","Forecast short by about 4 lb a week in August."'),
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

finished = true;
