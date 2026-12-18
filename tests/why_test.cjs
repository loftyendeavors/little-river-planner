'use strict';
// #639: why a Forecast figure is what it is (js/why.js), and which figures to check first.
// node why_test.cjs <app-dir> <plan.json>
process.env.TZ = 'America/New_York';
const fs = require('node:fs');
const path = require('node:path');
const [APP, PLAN] = process.argv.slice(2);
const at = file => path.resolve(APP, 'js', file);
const E = require(at('engine.js'));
const Lib = require(at('library.js'));
const IO = require(at('planio.js'));
const F = require(at('forecast.js'));
const W = require(at('why.js'));

const results = [];
const failed = [];
let finished = false;
process.on('exit', () => {
  console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed, finished }));
});
const check = (name, ok, detail) => {
  results.push(name);
  if (!ok) {
    failed.push(detail === undefined ? name : { name, detail });
  }
};
const clone = x => JSON.parse(JSON.stringify(x));
const near = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;

const raw = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const core = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const beforeText = JSON.stringify(core);
const eng = E.create(core, Lib);
const model = F.build(eng, { year: core.settings.year });

// 1. Every row on the made-up farm multiplies to the Forecast in amounts and dollars.
const badRows = [];
for (const row of model.rows) {
  const ex = W.explainRow(eng, model, row);
  if (!ex.matches || !near(ex.computedAmount, row.total, 1e-5 * Math.max(1, row.total)) || !near(ex.computedDollars, row.worth, 0.01)) {
    badRows.push({ key: row.key, findings: ex.findings, computedAmount: ex.computedAmount, total: row.total, computedDollars: ex.computedDollars, worth: row.worth });
  }
}
check('every row on the made-up farm multiplies to the Forecast in amounts and dollars', model.rows.length > 20 && badRows.length === 0, badRows.slice(0, 4));

const totalCheck = W.explainTotal(eng, model);
const farmWorth = model.rows.reduce((s, r) => s + r.worth, 0);
check('season total chain sums to the Forecast projected revenue with no findings', totalCheck.matches && near(totalCheck.computedDollars, farmWorth, 0.01) && totalCheck.rows.length > 20, {
  matches: totalCheck.matches,
  computed: totalCheck.computedDollars,
  want: farmWorth,
  findings: totalCheck.findings.slice(0, 3),
});

// 2. Period-scoped chain (a busy mid-season week) matches Forecast week totals.
const midIdx = model.index(new Date(model.year, 6, 14));
const midWeek = F.periods(model, 'week', midIdx, midIdx)[0];
const weekCheck = W.explainTotal(eng, model, { i0: midWeek.i0, i1: midWeek.i1 });
const wantWeekWorth = model.rows.reduce((s, r) => s + F.sum(r.value, midWeek.i0, midWeek.i1), 0);
check('a single week chain matches the Forecast week revenue', weekCheck.matches && weekCheck.rows.length > 5 && near(weekCheck.computedDollars, wantWeekWorth, 0.01), {
  matches: weekCheck.matches,
  computed: weekCheck.computedDollars,
  want: wantWeekWorth,
});

// 3. Provenance uses only what the plan really records; says "not recorded" where unrecorded.
const basilRow = model.rows.find(r => r.cropId === 'basil' && !r.thing);
const basilEx = basilRow ? W.explainRow(eng, model, basilRow) : null;
check('library crop (basil) records Library for yield, sold share and price', !!basilEx && basilEx.matches && basilEx.entries.every(e =>
  e.yieldSource.code === 'library' && e.shareSource.code === 'library' && e.priceSource.code === 'library'
));

const tomatoRow = model.rows.find(r => r.cropId === 'tomato' && !r.thing);
const tomatoEx = tomatoRow ? W.explainRow(eng, model, tomatoRow) : null;
check('tomato records planting own yield and frozen planting copy price as not recorded', !!tomatoEx && tomatoEx.matches &&
  tomatoEx.entries.every(e => e.yieldSource.code === 'planting' && /not recorded/i.test(e.yieldSource.label)) &&
  tomatoEx.entries.some(e => e.priceSource.code === 'planting-copy' && /not recorded/i.test(e.priceSource.label)) &&
  tomatoEx.entries.some(e => e.priceSource.code === 'library'),
  tomatoEx && tomatoEx.lines.map(l => ({ y: l.yieldSource.label, p: l.priceSource.label }))
);

const carrotRow = model.rows.find(r => r.cropId === 'carrot' && !r.thing);
const carrotEx = carrotRow ? W.explainRow(eng, model, carrotRow) : null;
check('crop record figure outside assumptions (carrot price and sold share) says not recorded', !!carrotEx && carrotEx.matches &&
  carrotEx.entries.every(e => e.priceSource.code === 'not-recorded' && /not recorded/i.test(e.priceSource.label) && e.shareSource.code === 'not-recorded'),
  carrotEx && carrotEx.lines.map(l => ({ p: l.priceSource, s: l.shareSource }))
);

const microRow = model.rows.find(r => r.group === 'micro');
const microEx = microRow ? W.explainRow(eng, model, microRow) : null;
check('live tray crop records Live tray plan for price and count (never Library)', !!microEx && microEx.matches &&
  microEx.entries.every(e => e.priceSource.code === 'tray-plan' && e.priceSource.confirmed === true && e.yieldSource.code === 'tray-plan'),
  microEx && microEx.lines.map(l => ({ c: l.countSource, y: l.yieldSource, p: l.priceSource }))
);

// 4. Two-unit crop (from: 'harvest' weighs & holds, plus from: 'bed' and from: 'place').
const twoUnitPlan = clone(core);
twoUnitPlan.assumptions = {
  v: 1,
  crops: { carrot: { field: { yield: 1.5 } } },
  varieties: {},
  sell: {
    carrot: {
      price: 4,
      looked: twoUnitPlan.settings.year,
      things: {
        t_lb: { id: 't_lb', n: 1, name: 'by the lb', from: 'harvest', unit: 'lb', price: 5, share: 30, weighs: 0.5, of: 'bunch' },
      },
    },
    zinnia: {
      things: {
        t_bq: { id: 't_bq', n: 1, name: 'Bouquet', from: 'harvest', unit: 'bouquet', price: 15, share: 25, holds: 10, of: 'stem' },
      },
    },
    beet: {
      things: {
        t_baby: { id: 't_baby', n: 1, name: 'Baby beets', from: 'bed', unit: 'lb', price: 6, share: 20, yield: 0.4, pattern: 'spread' },
      },
    },
  },
};
const twoEng = E.create(twoUnitPlan, Lib);
const twoModel = F.build(twoEng, { year: twoUnitPlan.settings.year });
const cBunch = twoModel.rows.find(r => r.cropId === 'carrot' && !r.thing);
const cLb = twoModel.rows.find(r => r.cropId === 'carrot' && r.thing === 't_lb');
const zStem = twoModel.rows.find(r => r.cropId === 'zinnia' && !r.thing);
const zBq = twoModel.rows.find(r => r.cropId === 'zinnia' && r.thing === 't_bq');
const bBaby = twoModel.rows.find(r => r.cropId === 'beet' && r.thing === 't_baby');
const exCBunch = cBunch && W.explainRow(twoEng, twoModel, cBunch);
const exCLb = cLb && W.explainRow(twoEng, twoModel, cLb);
const exZStem = zStem && W.explainRow(twoEng, twoModel, zStem);
const exZBq = zBq && W.explainRow(twoEng, twoModel, zBq);
const exBBaby = bBaby && W.explainRow(twoEng, twoModel, bBaby);
check('two-unit crop (weighs: carrots by bunch and by lb) multiplies to Forecast on both rows',
  !!exCBunch && exCBunch.matches && !!exCLb && exCLb.matches &&
  exCBunch.lines.some(l => l.adjustments.some(a => a.kind === 'slice')) &&
  exCLb.lines.some(l => l.adjustments.some(a => a.kind === 'pack-share') && l.adjustments.some(a => a.kind === 'pack-conv')),
  { bunch: exCBunch && exCBunch.findings, lb: exCLb && exCLb.findings }
);
check('two-unit crop (holds: zinnia stems and bouquets) multiplies to Forecast on both rows',
  !!exZStem && exZStem.matches && !!exZBq && exZBq.matches && exZBq.computedDollars > 0,
  { stem: exZStem && exZStem.findings, bq: exZBq && exZBq.findings }
);
check('bed-share product (baby beets) multiplies cleanly without double-counting bed slice',
  !!exBBaby && exBBaby.matches && exBBaby.computedDollars > 0 && exBBaby.lines.every(l => l.bedSlice === 0.2),
  exBBaby && { matches: exBBaby.matches, findings: exBBaby.findings }
);

// 5. Storage crop: inside year, spilling past Dec 31, and carried in across Jan 1.
const storePlan = clone(core);
const yr = storePlan.settings.year;
const carrotBed = storePlan.plantings.find(p => p.cropId === 'carrot').bedId;
storePlan.assumptions = {
  v: 1,
  crops: {},
  varieties: {},
  sell: {
    carrot: { keep: 12 },
    potato: { keep: 8 },
  },
};
storePlan.plantings.push(
  { id: 'p_store_prior', bedId: carrotBed, cropId: 'carrot', date: `${yr - 1}-09-15`, ft: 20 },
  { id: 'p_store_late', bedId: carrotBed, cropId: 'carrot', date: `${yr}-09-20`, ft: 20 }
);
const storeEng = E.create(storePlan, Lib);
const storeModel = F.build(storeEng, { year: yr });
const storeCarrot = storeModel.rows.find(r => r.cropId === 'carrot' && !r.thing);
const storePotato = storeModel.rows.find(r => r.cropId === 'potato' && !r.thing);
const exStoreAll = storeCarrot && W.explainRow(storeEng, storeModel, storeCarrot);
const exStoreOwn = storeCarrot && W.explainRow(storeEng, storeModel, storeCarrot, { part: 'own' });
const exStoreCarried = storeCarrot && W.explainRow(storeEng, storeModel, storeCarrot, { part: 'carried' });
const exStorePicked = storeCarrot && W.explainRow(storeEng, storeModel, storeCarrot, { picked: true });
const exStorePot = storePotato && W.explainRow(storeEng, storeModel, storePotato);
check('storage crop multiplies in all, own-year, carried-in, and picked views (including cross-year drawdown)',
  !!storeCarrot && storeCarrot.carriedTotal > 0 && storeCarrot.after > 0 &&
  exStoreAll.matches && exStoreOwn.matches && exStoreCarried.matches && exStorePicked.matches && exStorePot.matches &&
  near(exStoreOwn.computedDollars + exStoreCarried.computedDollars, storeCarrot.worth, 0.01) &&
  exStorePot.keeps === 8,
  {
    all: exStoreAll && exStoreAll.findings,
    own: exStoreOwn && exStoreOwn.findings,
    carried: exStoreCarried && exStoreCarried.findings,
    picked: exStorePicked && exStorePicked.findings,
    pot: exStorePot && exStorePot.findings,
  }
);

// 6. Crop picked gradually (pattern: 'weekly'), both single and sold by two units.
const gradPlan = clone(core);
gradPlan.assumptions = {
  v: 1,
  crops: { kale: { field: { yield: 0.6 } } },
  varieties: {},
  sell: {
    kale: {
      pattern: 'weekly',
      price: 3.5,
      looked: gradPlan.settings.year,
      things: {
        t_bag: { id: 't_bag', n: 1, name: 'by the lb', from: 'harvest', unit: 'lb', price: 7, share: 25, weighs: 0.5, of: 'bunch' },
      },
    },
    basil: { pattern: 'weekly' },
  },
};
const gradEng = E.create(gradPlan, Lib);
const gradModel = F.build(gradEng, { year: gradPlan.settings.year });
const gradKale = gradModel.rows.find(r => r.cropId === 'kale' && !r.thing);
const gradKaleLb = gradModel.rows.find(r => r.cropId === 'kale' && r.thing === 't_bag');
const gradBasil = gradModel.rows.find(r => r.cropId === 'basil' && !r.thing);
const exGradKale = gradKale && W.explainRow(gradEng, gradModel, gradKale);
const exGradKaleLb = gradKaleLb && W.explainRow(gradEng, gradModel, gradKaleLb);
const exGradBasil = gradBasil && W.explainRow(gradEng, gradModel, gradBasil);
check('gradually picked crops (typed and library, single and two-unit) multiply via perWeek × harvest weeks',
  !!exGradKale && exGradKale.matches && exGradKale.lines.every(l => l.isWeekly && l.yieldSource.code === 'crop-line' && l.adjustments.some(a => a.kind === 'weeks')) &&
  !!exGradKaleLb && exGradKaleLb.matches && exGradKaleLb.lines.every(l => l.isWeekly) &&
  !!exGradBasil && exGradBasil.matches && exGradBasil.lines.every(l => l.isWeekly),
  { kale: exGradKale && exGradKale.findings, kaleLb: exGradKaleLb && exGradKaleLb.findings, basil: exGradBasil && exGradBasil.findings }
);

// 7. Special factors: E2d row scaling, young perennial stand, personal use, farm houseKeeps: false.
const specialPlan = clone(core);
specialPlan.settings.houseKeeps = false;
specialPlan.assumptions = {
  v: 1,
  crops: { carrot: { field: { yield: 1.2, rows: 4 } } },
  varieties: {},
  sell: {},
};
const rasp = specialPlan.plantings.find(p => p.cropId === 'raspberry');
if (rasp) {
  rasp.plantedIn = specialPlan.settings.year - 1;   // 2nd season -> 80% published share
  delete rasp.yield;
}
const pers = specialPlan.plantings.find(p => p.cropId === 'basil');
if (pers) {
  pers.use = 'personal';
}
const spEng = E.create(specialPlan, Lib);
const spModel = F.build(spEng, { year: specialPlan.settings.year });
const exSpCarrot = W.explainRow(spEng, spModel, spModel.rows.find(r => r.cropId === 'carrot' && !r.thing));
const exSpRasp = W.explainRow(spEng, spModel, spModel.rows.find(r => r.cropId === 'raspberry' && !r.thing));
const exSpBasil = W.explainRow(spEng, spModel, spModel.rows.find(r => r.cropId === 'basil' && !r.thing));
check('E2d row scaling, young perennial stand, farm houseKeeps:false, and personal use all multiply cleanly',
  exSpCarrot.matches && exSpCarrot.entries.some(e => e.scale !== 1) && exSpCarrot.entries.every(e => e.shareSource.code === 'farm-setting') &&
  exSpRasp.matches && exSpRasp.entries.some(e => e.young === 0.8 && e.adjustments.some(a => a.kind === 'young' && a.confirmed === false)) &&
  exSpBasil.matches && exSpBasil.entries.some(e => e.personal && e.price === 0 && e.priceSource.code === 'personal'),
  { carrot: exSpCarrot.findings, rasp: exSpRasp.findings, basil: exSpBasil.findings }
);

// 8. Deliberate mismatch is caught as a finding (never hidden or recomputed away).
const brokenRow = { ...basilRow, worth: basilRow.worth + 125 };
const brokenEx = W.explainRow(eng, model, brokenRow);
check('a Forecast figure that does not equal the multiplied parts reports a finding',
  brokenEx.matches === false && brokenEx.findings.length > 0 && brokenEx.findings.some(f => /differs from Forecast/i.test(f)),
  brokenEx.findings
);

const brokenPlantingRow = {
  ...basilRow,
  plantings: basilRow.plantings.map((x, idx) => (idx === 0 ? { ...x, units: x.units + 10 } : x)),
};
const brokenPEx = W.explainRow(eng, model, brokenPlantingRow);
check('a planting whose forecast units diverges from the engine reports a finding',
  brokenPEx.matches === false && brokenPEx.findings.some(f => /differs from forecast planting units/i.test(f)),
  brokenPEx.findings
);

// 9. Check first: sorted by dollars descending, capped at 10, valid targets, no double-counting.
const cf = W.checkFirst(eng, model);
const sortedDesc = cf.items.every((item, i) => i === 0 || cf.items[i - 1].dollars >= item.dollars - 1e-9);
const notAlpha = cf.items.some((item, i) => i > 0 && cf.items[i - 1].cropName.localeCompare(item.cropName) > 0);
const allTargets = cf.items.every(item => item.where && item.where.view && item.where.cropId);
check('Check first sorts by dollars descending (not alphabetically), caps at 10, and links each figure where it is typed',
  cf.items.length === 10 && sortedDesc && notAlpha && allTargets && cf.unconfirmedDollars <= cf.totalRevenue + 1e-6 && cf.shownDollars <= cf.unconfirmedDollars + 1e-6,
  { len: cf.items.length, sortedDesc, notAlpha, allTargets, unconf: cf.unconfirmedDollars, shown: cf.shownDollars, rev: cf.totalRevenue }
);

// 10. Rule #5: one crop's dollars resting on two unconfirmed figures are NEVER added twice.
const oneCropPlan = {
  ...clone(core),
  assumptions: { v: 1, crops: {}, varieties: {}, sell: {} },
  plantings: [clone(core.plantings.find(p => p.cropId === 'basil' && !p.yield && !p.price))],
};
const oneEng = E.create(oneCropPlan, Lib);
const oneModel = F.build(oneEng, { year: oneCropPlan.settings.year });
const oneWorth = oneModel.rows[0].worth;
const oneCf = W.checkFirst(oneEng, oneModel);
const sumOfItems = oneCf.items.reduce((s, it) => s + it.dollars, 0);
check('Rule #5: one crop resting on both unconfirmed price and unconfirmed yield is never double-counted in totals',
  oneWorth > 0 && oneCf.items.length === 2 &&
  near(sumOfItems, oneWorth * 2, 0.01) &&
  near(oneCf.unconfirmedDollars, oneWorth, 0.01) &&
  near(oneCf.shownDollars, oneWorth, 0.01),
  { oneWorth, items: oneCf.items.map(i => [i.what, i.dollars]), unconf: oneCf.unconfirmedDollars, shown: oneCf.shownDollars }
);

// Two-unit crop Rule #5: bunch price ($X) + shared field yield ($X + $Y) -> unconfirmed total is $X + $Y, not $2X + $Y.
const twoUnitOneCrop = clone(oneCropPlan);
twoUnitOneCrop.plantings = [clone(core.plantings.find(p => p.cropId === 'carrot' && !p.yield))];
twoUnitOneCrop.assumptions = {
  v: 1,
  crops: {},
  varieties: {},
  sell: {
    carrot: {
      things: {
        t_lb: { id: 't_lb', n: 1, name: 'by the lb', from: 'harvest', unit: 'lb', price: 6, share: 40, weighs: 0.5, of: 'bunch' },
      },
    },
  },
};
const tuEng = E.create(twoUnitOneCrop, Lib);
const tuModel = F.build(tuEng, { year: twoUnitOneCrop.settings.year });
const tuTotalWorth = tuModel.rows.reduce((s, r) => s + r.worth, 0);
const tuBunchWorth = tuModel.rows.find(r => !r.thing).worth;
const tuCf = W.checkFirst(tuEng, tuModel);
const tuPriceItem = tuCf.items.find(i => i.kind === 'price');
const tuYieldItem = tuCf.items.find(i => i.kind === 'yield');
check('Rule #5 on a two-unit crop: yield covers both units, price covers base unit, and unconfirmed total never double-counts',
  !!tuPriceItem && !!tuYieldItem &&
  near(tuPriceItem.dollars, tuBunchWorth, 0.01) &&
  near(tuYieldItem.dollars, tuTotalWorth, 0.01) &&
  near(tuCf.unconfirmedDollars, tuTotalWorth, 0.01),
  { tuTotalWorth, tuBunchWorth, price: tuPriceItem && tuPriceItem.dollars, yield: tuYieldItem && tuYieldItem.dollars, unconf: tuCf.unconfirmedDollars }
);

// 11. Confirming price or typing yield removes that figure from Check first; changing unit (looked: 0) brings price back.
const confPlan = clone(oneCropPlan);
const basilEnv = oneEng.envOf(oneEng.bedOf(oneCropPlan.plantings[0].bedId));
confPlan.assumptions.sell = { basil: { looked: confPlan.settings.year } };
confPlan.assumptions.crops = { basil: { [basilEnv]: { yield: 0.5 } } };
const confEng = E.create(confPlan, Lib);
const confModel = F.build(confEng, { year: confPlan.settings.year });
const confCf = W.checkFirst(confEng, confModel);
check('confirming price and typing yield removes the crop from Check first', confCf.items.length === 0 && confCf.unconfirmedDollars === 0, confCf);

const unitChangedPlan = clone(confPlan);
unitChangedPlan.assumptions.sell = { basil: { price: 12, unit: 'bunch', looked: 0 } };
const ucEng = E.create(unitChangedPlan, Lib);
const ucModel = F.build(ucEng, { year: unitChangedPlan.settings.year });
const ucCf = W.checkFirst(ucEng, ucModel);
check('changing a crop unit after typing price (looked: 0) marks price unconfirmed again',
  ucCf.items.length === 1 && ucCf.items[0].kind === 'price' && near(ucCf.unconfirmedDollars, ucModel.rows[0].worth, 0.01),
  ucCf
);

// 12. Read-only guarantee: the plan object was not mutated.
check('read only: running all rules leaves the plan byte-for-byte unchanged', JSON.stringify(core) === beforeText);

finished = true;
process.exitCode = failed.length ? 1 : 0;
