'use strict';
// One record for a soil, tissue, plant sap or water test (#628, build 2 of #416), without a browser:
// legacy reconciliation across labReports and labs, disagreement detection, printed readings, no cross-method
// comparison or averaging, baseline 12-month renewal, remembered sample names, plan shape, plan guard,
// two-device merge, backup summary, older-build compatibility, and unchanged content key before saving.
// usage: node labtests_test.cjs <app-dir> <plan.json: a backup's> [old-js-dir]
const path = require('path');
const fs = require('fs');
const vm = require('vm');
const [APP, PLAN, OLD_ARG] = process.argv.slice(2);
const OLD = OLD_ARG || process.env.OLD || '';
const results = [];
const fail = [];
let finished = false;
let stopped = '';
process.on('uncaughtException', e => {
  stopped = String((e && e.stack) || e).split('\n').slice(0, 4).join(' | ');
  process.exit(1);
});
process.on('exit', () => {
  if (!finished) {
    results.push(`FAIL (the test stopped before its end) ${stopped}`);
    fail.push('(the test stopped before its end)');
  }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
  if (fail.length) {
    process.exitCode = 1;
  }
});
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`);
  if (!ok) {
    fail.push(name);
  }
};
const refused = (run, words) => {
  try {
    run();
    return false;
  } catch (e) {
    return words.test(e.message);
  }
};

global.window = global;
require(path.join(APP, 'js/engine.js'));
const req = name => require(path.join(APP, 'js', name));
const IO = req('planio.js');
const Lib = req('library.js');
global.LRFLibrary = global.LRFLibrary || Lib;
const W = req('waterfeed.js');
const L = req('labtests.js');
const Shape = req('planshape.js');
const M = req('merge.js');
const Store = req('store.js');
const SH = require('./plan_shape.cjs');

const backup = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const farm = IO.split(backup).core;
const opt = { crops: Lib.crops };
const clone = x => JSON.parse(JSON.stringify(x));
const withBook = (plan, book) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: book } });
const withKeepBook = (plan, book, at = '2027-04-10T08:00:00.000Z', device = 'dev-1') => ({
  ...plan,
  lrfNextKeep: { v: 1, savedAt: at, device, keep: { ...((plan.lrfNextKeep && plan.lrfNextKeep.keep) || {}), waterFeed: book } },
});
const gardensWithBeds = farm.gardens.filter(g => farm.beds.filter(b => b.gardenId === g.id && b.active !== false).length >= 2);
const houseA = gardensWithBeds[0].id;
const houseB = gardensWithBeds[1].id;
const bedsA = farm.beds.filter(b => b.gardenId === houseA && b.active !== false);
const bedsB = farm.beds.filter(b => b.gardenId === houseB && b.active !== false);
const near = (a, b, by = 1e-6) => Math.abs(a - b) <= by;

// Mirror js/app.js contentKey exactly to test Done-when line 4 without a DOM.
const OWN_KEYS = ['crates', 'trayStart', 'trays', 'groups', 'facts', 'waiting', 'supplies', 'runs', 'buyerDemand', 'harvestEntries', 'sales', 'saleItems', 'waterFeed'];
function contentKey(plan) {
  const mine = plan.lrfNext || {};
  const keep = {};
  for (const key of OWN_KEYS) {
    if (mine[key] != null) {
      keep[key] = mine[key];
    }
  }
  const text = JSON.stringify({ ...plan, lrfNext: keep });
  let a = 2166136261;
  let b = 5381;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 16777619);
    b = (Math.imul(b, 33) ^ c) | 0;
  }
  return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}-${text.length.toString(36)}`;
}

// ── 1. Expected example and legacy reconciliation (Done-when line 1) ──
const legacySame = {
  labReports: [
    {
      id: 'rep-apr8',
      gardenId: houseA,
      bedIds: [],
      sampleName: 'House A',
      labNumber: 'L-408',
      date: '2027-04-08',
      solubleSalts: 1.4,
      nitrate: null,
      ammonium: null,
      ph: 7.2,
      organicMatter: null,
    },
  ],
  labs: {
    l1: {
      id: 'l1',
      gardenId: houseA,
      kind: 'Soil',
      date: '2027-04-08',
      source: 'UMass #L-408',
      method: 'Saturated media extract',
      analyte: 'pH',
      value: '7.2',
      unit: 'pH',
      beds: [],
    },
    l2: {
      id: 'l2',
      gardenId: houseA,
      kind: 'Soil',
      date: '2027-04-08',
      source: 'UMass #L-408',
      method: 'Modified Morgan',
      analyte: 'Potassium',
      value: '210',
      unit: 'ppm',
      beds: [],
    },
  },
};
const legacyBefore = JSON.stringify(legacySame);
const mergedLegacy = L.all(legacySame);
const oneTest = mergedLegacy[0];
check('expected example: same report in labReports and labs comes back as one test with three readings, due next April 8',
  mergedLegacy.length === 1
  && oneTest.date === '2027-04-08'
  && oneTest.gardenId === houseA
  && oneTest.lab === 'UMass'
  && oneTest.reportId === 'L-408'
  && oneTest.sampleName === 'House A'
  && oneTest.baseline === true
  && oneTest.disagrees.length === 0
  && oneTest.readings.length === 3
  && L.readingOf(oneTest, 'pH')?.value === '7.2'
  && L.readingOf(oneTest, 'pH')?.method === 'Saturated media extract'
  && L.readingOf(oneTest, 'Soluble salts')?.value === '1.4'
  && L.readingOf(oneTest, 'Potassium')?.value === '210'
  && L.dueOn(oneTest) === '2028-04-08'
  && !L.isOverdue(oneTest, '2028-04-08')
  && L.isOverdue(oneTest, '2028-04-09'),
  mergedLegacy);
check('reading legacy rows never deletes, mutates or rewrites them', JSON.stringify(legacySame) === legacyBefore);

const legacyDupLabsOnly = {
  labs: {
    l1: legacySame.labs.l1,
    l2: legacySame.labs.l2,
    l3: { ...legacySame.labs.l1, id: 'l3', value: '7.20' },
  },
};
check('duplicate readings in legacy labs are counted once, never twice',
  L.all(legacyDupLabsOnly).length === 1 && L.all(legacyDupLabsOnly)[0].readings.length === 2,
  L.all(legacyDupLabsOnly));

const legacyMixedSoilExtract = {
  labReports: legacySame.labReports,
  labs: {
    l1: { ...legacySame.labs.l1, kind: 'Soil extract' },
    l2: legacySame.labs.l2,
  },
};
check('soil and soil-extract legacy rows of the same report merge with labReports without losing any reading or method',
  L.all(legacyMixedSoilExtract).length === 1
  && L.all(legacyMixedSoilExtract)[0].readings.length === 3
  && L.readingOf(L.all(legacyMixedSoilExtract)[0], 'pH')?.method === 'Saturated media extract'
  && L.readingOf(L.all(legacyMixedSoilExtract)[0], 'Potassium')?.method === 'Modified Morgan',
  L.all(legacyMixedSoilExtract));

const legacyDisagree = {
  labReports: legacySame.labReports,
  labs: {
    l1: { ...legacySame.labs.l1, value: '6.8' },
    l2: legacySame.labs.l2,
  },
};
const disagreed = L.all(legacyDisagree);
check('two reports in labReports and labs that disagree on a figure stay two, and both say so',
  disagreed.length === 2
  && disagreed.every(t => t.disagrees.length === 1 && L.analyteKey(t.disagrees[0].analyte) === 'ph')
  && disagreed.some(t => t.disagrees[0].here === '7.2' && t.disagrees[0].there === '6.8')
  && disagreed.some(t => t.disagrees[0].here === '6.8' && t.disagrees[0].there === '7.2'),
  disagreed);

const legacyLabsConflict = {
  labs: {
    a1: { ...legacySame.labs.l1, id: 'a1', value: '7.2' },
    a2: { ...legacySame.labs.l1, id: 'a2', value: '6.5' },
  },
};
const labsConflict = L.all(legacyLabsConflict);
check('two legacy labs rows of the same report and method that disagree stay two and say so',
  labsConflict.length === 2 && labsConflict.every(t => t.disagrees.length === 1),
  labsConflict);

const legacyTwoReportsConflict = {
  labReports: [
    legacySame.labReports[0],
    { ...legacySame.labReports[0], id: 'rep-apr8-b', solubleSalts: 2.1 },
  ],
};
const repConflict = L.all(legacyTwoReportsConflict);
check('two legacy labReports with the same report ID and sample name that disagree stay two and say so',
  repConflict.length === 2 && repConflict.every(t => t.disagrees.length === 1 && L.analyteKey(t.disagrees[0].analyte) === 'soluble-salts'),
  repConflict);

const legacyTwoSamplesSameOrder = {
  labReports: [
    { ...legacySame.labReports[0], id: 'rep-n', sampleName: 'House A North', ph: 7.2 },
    { ...legacySame.labReports[0], id: 'rep-s', sampleName: 'House A South', ph: 6.4 },
  ],
};
check('two different sample names under one lab order stay two with no disagreement',
  L.all(legacyTwoSamplesSameOrder).length === 2 && L.all(legacyTwoSamplesSameOrder).every(t => t.disagrees.length === 0),
  L.all(legacyTwoSamplesSameOrder));

const legacyDifferentKindAndLab = {
  labReports: [{ ...legacySame.labReports[0], labNumber: 'UMass #L-408' }],
  labs: {
    t1: { ...legacySame.labs.l1, id: 't1', kind: 'Tissue', analyte: 'pH', value: '5.5' },
    o1: { ...legacySame.labs.l1, id: 'o1', source: 'Logan #L-408', value: '6.5' },
  },
};
check('a tissue test or another lab with the same report number never pairs or conflicts with a soil report',
  L.all(legacyDifferentKindAndLab).length === 3 && L.all(legacyDifferentKindAndLab).every(t => t.disagrees.length === 0),
  L.all(legacyDifferentKindAndLab));

const legacyLabsOnly = { labs: { l2: legacySame.labs.l2 } };
check('legacy labs-only tests are not marked baseline and have no 12-month due date',
  L.all(legacyLabsOnly).length === 1 && L.all(legacyLabsOnly)[0].baseline === false && L.dueOn(L.all(legacyLabsOnly)[0]) === null,
  L.all(legacyLabsOnly));

const legacySameSnap = JSON.stringify(legacySame);
const editedReconciledBook = L.save(legacySame, oneTest.id, { ...oneTest, note: 'Verified PDF' }, farm);
const editedReconciledAll = L.all(editedReconciledBook);
const editedReconciledAgain = L.save(editedReconciledBook, oneTest.id, { ...editedReconciledAll[0], note: 'Verified again' }, farm);
const editedLabsOnlyOrig = L.one(legacyLabsOnly, 'labs:l2');
const editedLabsOnlyBook = L.save(legacyLabsOnly, editedLabsOnlyOrig.id, {
  ...editedLabsOnlyOrig,
  date: '2027-04-07',
  readings: [{ analyte: 'Potassium', value: '220', unit: 'ppm', method: 'Modified Morgan' }],
}, farm);
const editedLabsOnlyAll = L.all(editedLabsOnlyBook);
const editedLabsOnlyOne = L.one(editedLabsOnlyBook, editedLabsOnlyOrig.id);
const unmergedReconciled = {
  ...clone(legacySame),
  labTests: [{ ...editedReconciledBook.labTests[0] }],
};
delete unmergedReconciled.labTests[0].replaces;
const unmergedLabsOnly = {
  ...clone(legacyLabsOnly),
  labTests: [{ ...editedLabsOnlyBook.labTests[0] }],
};
delete unmergedLabsOnly.labTests[0].replaces;
const removedLegacy = L.remove(legacySame, oneTest.id);
check('saving an edit to a legacy test under its id suppresses its legacy rows without duplication or stale reads',
  JSON.stringify(legacySame) === legacySameSnap
  && editedReconciledBook.labReports.length === 0
  && Object.keys(editedReconciledBook.labs).length === 0
  && JSON.stringify(editedReconciledBook.labTests[0].replaces) === JSON.stringify(['labReports:rep-apr8', 'labs:l1', 'labs:l2'])
  && JSON.stringify(editedReconciledAgain.labTests[0].replaces) === JSON.stringify(['labReports:rep-apr8', 'labs:l1', 'labs:l2'])
  && editedReconciledAll.length === 1
  && editedReconciledAll[0].id === oneTest.id
  && editedReconciledAll[0].note === 'Verified PDF'
  && editedReconciledAll[0].disagrees.length === 0
  && Object.keys(editedLabsOnlyBook.labs).length === 0
  && JSON.stringify(editedLabsOnlyBook.labTests[0].replaces) === JSON.stringify(['labs:l2'])
  && editedLabsOnlyAll.length === 1
  && editedLabsOnlyOne.date === '2027-04-07'
  && L.readingOf(editedLabsOnlyOne, 'Potassium')?.value === '220'
  && editedLabsOnlyOne.disagrees.length === 0
  && L.all(unmergedReconciled).length === 1
  && L.all(unmergedLabsOnly).length === 1
  && L.all(removedLegacy).length === 0
  && removedLegacy.labReports.length === 0
  && Object.keys(removedLegacy.labs).length === 0,
  { editedReconciledBook, editedLabsOnlyBook, unmergedCount: L.all(unmergedReconciled).length, removedLegacy });

const parsedRows = L.parsePastedReadings('pH\t7.2\nSoluble salts\t1.4\tmmhos/cm\tSME\nPotassium\t210\tppm\n\nBoron\t< 0.1\tppm\tHot water');
check('parsePastedReadings reads tab-separated columns verbatim and refuses malformed lines',
  parsedRows.length === 4
  && parsedRows[0].analyte === 'pH' && parsedRows[0].value === '7.2' && parsedRows[0].unit === '' && parsedRows[0].method === ''
  && parsedRows[1].analyte === 'Soluble salts' && parsedRows[1].value === '1.4' && parsedRows[1].unit === 'mmhos/cm' && parsedRows[1].method === 'SME'
  && parsedRows[2].unit === 'ppm' && parsedRows[2].method === ''
  && parsedRows[3].value === '< 0.1' && parsedRows[3].method === 'Hot water'
  && L.parsePastedReadings('   \n  ').length === 0
  && refused(() => L.parsePastedReadings('OnlyOneCol'), /Each row/)
  && refused(() => L.parsePastedReadings('a\t1\tppm\tm\textra'), /Each row/),
  parsedRows);

const figsSoil = L.soilFigures({
  kind: 'soil',
  readings: [
    { analyte: 'pH', value: '7.2', unit: '', method: '1:1' },
    { analyte: 'Soluble salts', value: '1.4', unit: 'mmhos/cm', method: 'SME' },
    { analyte: 'Nitrate-N', value: '120', unit: 'ppm', method: 'SME' },
    { analyte: 'Ammonium-N', value: '5', unit: 'ppm', method: 'SME' },
    { analyte: 'Organic matter', value: '4.5', unit: '%', method: 'LOI' },
  ],
});
const figsTissue = L.soilFigures({ kind: 'tissue', readings: [{ analyte: 'Soluble salts', value: '3.2', unit: 'mmhos/cm', method: '' }] });
const figsMultiMethod = L.soilFigures({
  kind: 'soil',
  readings: [
    { analyte: 'Soluble salts', value: '1.4', unit: 'mmhos/cm', method: 'SME' },
    { analyte: 'Soluble salts', value: '0.7', unit: 'mmhos/cm', method: '1:2' },
  ],
});
const figsMicro = L.soilFigures({ kind: 'soil', readings: [{ analyte: 'Soluble salts', value: '1400', unit: 'uS/cm', method: 'SME' }] });
check('soilFigures reads soil baseline figures strictly by kind, unit and single method',
  L.isSoil({ kind: 'soil' }) && L.isSoil({ kind: 'soil-extract' }) && !L.isSoil({ kind: 'tissue' }) && !L.isSoil({ kind: 'water' })
  && figsSoil.solubleSalts === 1.4 && figsSoil.saltsMethod === 'SME' && figsSoil.nitrate === 120 && figsSoil.ammonium === 5 && figsSoil.ph === 7.2 && figsSoil.organicMatter === 4.5
  && figsTissue.solubleSalts === null
  && figsMultiMethod.solubleSalts === null && figsMultiMethod.saltsMethod === ''
  && figsMicro.solubleSalts === null,
  { figsSoil, figsTissue, figsMultiMethod, figsMicro });

// ── 2. Saving tests, kinds (including plant sap), printed values, and no cross-method comparison ──
let book = {};
book = L.save(book, 't-soil', {
  kind: 'soil',
  date: '2027-04-08',
  lab: 'UMass',
  reportId: 'L-408',
  sampleName: 'House A',
  gardenId: houseA,
  bedIds: [bedsA[1].id, bedsA[0].id],
  baseline: true,
  note: 'Spring pre-plant baseline',
  readings: [
    { analyte: 'pH', value: '7.2', unit: '', method: '1:1 water' },
    { analyte: 'Soluble salts', value: '1.4', unit: 'mmhos/cm', method: 'Saturated media extract' },
    { analyte: 'Soluble salts', value: '0.7', unit: 'mmhos/cm', method: '1:2' },
    { analyte: 'Boron', value: '< 0.1', unit: 'ppm', method: 'Hot water' },
    { analyte: 'Calcium', value: '1,200', unit: 'ppm', method: 'Modified Morgan' },
  ],
}, farm);

book = L.save(book, 't-tissue', {
  kind: 'Tissue',
  date: '2027-06-12',
  lab: 'Dairy One',
  reportId: 'D-91',
  sampleName: 'House A tomatoes',
  gardenId: houseA,
  bedIds: [bedsA[0].id],
  baseline: false,
  readings: [
    { analyte: 'Nitrogen', value: '4.1', unit: '%', method: 'Most recently matured leaf' },
  ],
}, farm);

book = L.save(book, 't-sap', {
  kind: 'Plant sap',
  date: '2027-06-20',
  lab: 'Nova Crop Control',
  reportId: 'NC-12',
  sampleName: 'House A sap',
  gardenId: houseA,
  bedIds: [bedsA[0].id],
  baseline: false,
  readings: [
    { analyte: 'Potassium', value: '3800', unit: 'ppm', method: 'New leaf' },
    { analyte: 'Potassium', value: '4200', unit: 'ppm', method: 'Old leaf' },
  ],
}, farm);

book = L.save(book, 't-water', {
  kind: 'water',
  date: '2027-03-15',
  lab: 'UMass',
  reportId: 'W-11',
  sampleName: 'Well water',
  gardenId: '',
  baseline: false,
  readings: [
    { analyte: 'Alkalinity', value: '200', unit: 'ppm CaCO3', method: 'Titration' },
    { analyte: 'pH', value: '7.6', unit: '', method: '' },
  ],
}, farm);

const soilTest = L.one(book, 't-soil');
const tissueTest = L.one(book, 't-tissue');
const sapTest = L.one(book, 't-sap');
const waterTest = L.one(book, 't-water');
check('one record holds soil, tissue, plant sap and water tests with values, units and methods kept as printed',
  soilTest.kind === 'soil'
  && tissueTest.kind === 'tissue'
  && sapTest.kind === 'sap'
  && L.KINDS.sap === 'Plant sap'
  && waterTest.kind === 'water'
  && waterTest.gardenId === ''
  && L.readingOf(soilTest, 'Boron').value === '< 0.1'
  && L.numeric('< 0.1') === null
  && L.numeric('1,200') === 1200
  && soilTest.bedIds.join() === [bedsA[0].id, bedsA[1].id].sort().join(),
  [soilTest, sapTest, waterTest]);

const smeReading = L.readingOf(soilTest, 'Soluble salts', { method: 'Saturated media extract' });
const oneTwoReading = L.readingOf(soilTest, 'Soluble salts', { method: '1:2' });
const smeMsReading = { analyte: 'Soluble salts', value: '1.8', unit: 'mS/cm', method: 'Saturated media extract' };
const blankMethodReading = { analyte: 'Soluble salts', value: '1.4', unit: 'mmhos/cm', method: '' };
const usReading = { analyte: 'Soluble salts', value: '1400', unit: 'uS/cm', method: 'Saturated media extract' };
check('different extraction methods or units are never compared or averaged',
  !L.comparable(smeReading, oneTwoReading)
  && !L.comparable(smeReading, blankMethodReading)
  && !L.comparable(smeReading, usReading)
  && !L.comparable({ ...smeReading, kind: 'soil' }, { ...smeReading, kind: 'soil-extract' })
  && !L.comparable(sapTest.readings[0], sapTest.readings[1])
  && L.comparable(smeReading, smeMsReading)
  && L.average([smeReading, oneTwoReading]) === null
  && L.average([smeReading, blankMethodReading]) === null
  && L.average([L.readingOf(soilTest, 'Boron'), { analyte: 'Boron', value: '0.2', unit: 'ppm', method: 'Hot water' }]) === null
  && near(L.average([smeReading, smeMsReading]), 1.6)
  && L.readingOf(soilTest, 'Soluble salts') === null
  && L.readingsOf(soilTest, 'Soluble salts').length === 2,
  { smeReading, oneTwoReading });

const saltsSeries = L.series(L.all(book), { gardenId: houseA, analyte: 'Soluble salts' });
check('series keeps saturated-media and 1:2 salts on separate lines',
  saltsSeries.length === 2
  && saltsSeries.some(s => s.method === 'Saturated media extract' && s.points.length === 1 && s.points[0].value === '1.4')
  && saltsSeries.some(s => s.method === '1:2' && s.points.length === 1 && s.points[0].value === '0.7'),
  saltsSeries);

const rawStoredTest = {
  id: 't-raw',
  kind: 'soil',
  date: '2027-04-08',
  gardenId: houseA,
  readings: [null, { analyte: 'pH', value: '6.5', unit: '', method: '' }],
};
let rawOk = false;
try {
  const rawSeries = L.series([rawStoredTest], { bedId: bedsA[0].id });
  const rawReadings = L.readingsOf(rawStoredTest, 'pH');
  rawOk = rawSeries.length === 1
    && rawSeries[0].points.length === 1
    && rawSeries[0].points[0].bedIds.length === 0
    && rawReadings.length === 1
    && rawReadings[0].value === '6.5';
} catch {
  rawOk = false;
}
check('series and readingsOf handle stored records missing bedIds or with non-object readings', rawOk);

// Baseline flag and 12-month renewal
const baseInfo = L.houseBaseline(book, houseA, { asOf: '2028-04-08' });
const baseLate = L.houseBaseline(book, houseA, { asOf: '2028-04-09' });
const leapDue = L.dueOn({ baseline: true, date: '2028-02-29' });
check('house baseline reads the baseline mark, ignores non-baseline tests, and clamps leap-day renewal',
  baseInfo.test.id === 't-soil'
  && baseInfo.dueOn === '2028-04-08'
  && baseInfo.overdue === false
  && baseLate.overdue === true
  && L.dueOn(tissueTest) === null
  && L.houseBaseline(book, houseB).test === null
  && leapDue === '2029-02-28',
  { baseInfo, baseLate, leapDue });

// Remembered sample name (Decision 5)
const remembered = L.rememberedArea(book, '  house   a ');
let book2 = null;
try {
  book2 = L.save(book, 't-soil-2', {
    kind: 'soil',
    date: '2028-04-05',
    sampleName: 'House A',
    baseline: true,
    readings: [{ analyte: 'pH', value: '6.9', unit: '', method: '1:1 water' }],
  }, farm);
} catch (_) {
  book2 = null;
}
const tSoil2 = book2 ? L.one(book2, 't-soil-2') : null;
const fromLegacySample = L.rememberedArea({ labReports: [{ id: 'r-old', gardenId: houseB, bedIds: [bedsB[0].id], sampleName: 'Tunnel South', date: '2027-03-01', ph: 6.5 }] }, 'tunnel south');
check('a remembered sample name finds its garden and beds from labSamples, saved tests and legacy labReports',
  Boolean(remembered) && remembered.gardenId === houseA && remembered.bedIds.length === 2
  && Boolean(tSoil2) && tSoil2.gardenId === houseA && tSoil2.bedIds.join() === soilTest.bedIds.join()
  && Boolean(fromLegacySample) && fromLegacySample.gardenId === houseB && fromLegacySample.bedIds[0] === bedsB[0].id,
  { remembered, tSoil2, fromLegacySample });

// Validation refusals and removal
check('invalid tests, bad dates, missing readings, wrong beds and intra-test disagreements are refused',
  refused(() => L.labTest('', { kind: 'soil', date: '2027-04-08', gardenId: houseA, readings: [{ analyte: 'pH', value: '7' }] }, farm), /identity/)
  && refused(() => L.labTest('x', { kind: 'compost', date: '2027-04-08', gardenId: houseA, readings: [{ analyte: 'pH', value: '7' }] }, farm), /sample kind/)
  && refused(() => L.labTest('x', { kind: 'soil', date: '2027-02-30', gardenId: houseA, readings: [{ analyte: 'pH', value: '7' }] }, farm), /calendar date/)
  && refused(() => L.labTest('x', { kind: 'soil', date: '2027-04-08', gardenId: '', readings: [{ analyte: 'pH', value: '7' }] }, farm), /house or growing area/)
  && refused(() => L.labTest('x', { kind: 'soil', date: '2027-04-08', gardenId: houseA, bedIds: [bedsB[0].id], readings: [{ analyte: 'pH', value: '7' }] }, farm), /belonging to/)
  && refused(() => L.labTest('x', { kind: 'water', date: '2027-04-08', gardenId: '', bedIds: [bedsA[0].id], readings: [{ analyte: 'pH', value: '7' }] }, farm), /house or growing area/)
  && refused(() => L.labTest('x', { kind: 'soil', date: '2027-04-08', gardenId: houseA, readings: [] }, farm), /at least one/)
  && refused(() => L.labTest('x', { kind: 'soil', date: '2027-04-08', gardenId: houseA, sampleName: { innerHTML: 'x' }, readings: [{ analyte: 'pH', value: '7' }] }, farm), /text/)
  && refused(() => L.labTest('x', { kind: 'soil', date: '2027-04-08', gardenId: houseA, readings: [{ analyte: 'pH', value: '7.2', method: '1:1' }, { analyte: 'pH', value: '6.8', method: '1:1' }] }, farm), /disagree/));

const afterRemove = L.remove(book2 || book, book2 ? 't-soil-2' : 't-water');
check('removing a saved test drops it cleanly, and removing an unknown id leaves the book untouched',
  L.saved(afterRemove).length === (book2 ? 4 : 3) && !L.one(afterRemove, book2 ? 't-soil-2' : 't-water') && L.remove(legacySame, 'nope') === legacySame);

// ── 3. Plan shape, plan guard, backup summary, and merge rules (Done-when line 2) ──
const planWithTests = withBook(farm, book);
const fileWithTests = withKeepBook(farm, book);
const shapeMem = SH.check(planWithTests);
const shapeFile = SH.check(fileWithTests, '', { attic: IO.CORE_KEYS });
check('every field of saved labTests fits the written plan shape in memory and in a file',
  !shapeMem.unknown.length && !shapeMem.wrong.length && !shapeFile.unknown.length && !shapeFile.wrong.length,
  { mem: shapeMem, file: shapeFile });

check('valid labTests are neither held nor noted by the plan guard in memory or in a file',
  Shape.check(planWithTests, opt).length === 0 && Shape.check(fileWithTests, opt).length === 0,
  [Shape.check(planWithTests, opt), Shape.check(fileWithTests, opt)]);

const movedPlan = withBook(farm, editedReconciledBook);
const movedShape = SH.check(movedPlan);
const dupIdPlan = withBook(farm, { labTests: [book.labTests[0], book.labTests[0]] });
const noIdFile = withKeepBook(farm, { labTests: [{ kind: 'soil', date: '2027-04-08', gardenId: houseA, readings: [{ analyte: 'pH', value: '7.2', unit: '', method: '' }] }] });
const objFieldPlan = withBook(farm, { labTests: [{ ...book.labTests[0], sampleName: { innerHTML: '<b>x</b>' } }] });
const objReadingFile = withKeepBook(farm, { labTests: [{ ...book.labTests[0], readings: [{ analyte: { x: 1 }, value: '7.2', unit: '', method: '' }] }] });
const badReplacesPlan = withBook(farm, { labTests: [{ ...book.labTests[0], replaces: 'labReports:lr-1' }] });
const objReplacesFile = withKeepBook(farm, { labTests: [{ ...book.labTests[0], replaces: [{ id: 'lr-1' }] }] });
check('duplicate or missing ids and non-text fields in a test or reading hold the plan and are refused by merge',
  !movedShape.unknown.length
  && !movedShape.wrong.length
  && Shape.check(movedPlan, opt).length === 0
  && Shape.holds(dupIdPlan).some(x => x.where === 'lrfNext.waterFeed.labTests')
  && Shape.holds(noIdFile).some(x => x.where === 'lrfNextKeep.keep.waterFeed.labTests')
  && Shape.holds(objFieldPlan).some(x => x.where === 'lrfNext.waterFeed.labTests.t-soil.sampleName')
  && Shape.holds(objReadingFile).some(x => x.where === 'lrfNextKeep.keep.waterFeed.labTests.t-soil.readings.0.analyte')
  && Shape.holds(badReplacesPlan).some(x => x.where === 'lrfNext.waterFeed.labTests.t-soil.replaces')
  && Shape.holds(objReplacesFile).some(x => x.where === 'lrfNextKeep.keep.waterFeed.labTests.t-soil.replaces')
  && !M.merge(farm, dupIdPlan, farm).ok
  && !M.merge(farm, farm, objReadingFile).ok
  && !M.merge(farm, badReplacesPlan, farm).ok,
  [movedShape, Shape.holds(dupIdPlan), Shape.holds(noIdFile), Shape.holds(objFieldPlan), Shape.holds(objReadingFile), Shape.holds(badReplacesPlan), Shape.holds(objReplacesFile)]);

const badNotesPlan = withBook(farm, {
  labTests: [
    {
      id: 'bad-1',
      kind: 'mystery',
      date: '2027-02-30',
      lab: '',
      reportId: '',
      sampleName: '',
      gardenId: 'no-such-garden',
      bedIds: ['no-such-bed'],
      baseline: false,
      note: '',
      readings: [],
    },
    {
      id: 'bad-2',
      kind: 'soil',
      date: '2027-04-08',
      lab: '',
      reportId: '',
      sampleName: '',
      gardenId: houseA,
      bedIds: [bedsB[0].id],
      baseline: false,
      note: '',
      readings: [{ analyte: '', value: '7.2', unit: '', method: '' }],
    },
  ],
});
const noteList = Shape.check(badNotesPlan, opt);
check('unknown kind, bad date, missing garden or bed, wrong-garden bed, empty readings and blank reading are noted, not held',
  Shape.holds(badNotesPlan).length === 0
  && noteList.some(x => x.where === 'lrfNext.waterFeed.labTests.bad-1.kind')
  && noteList.some(x => x.where === 'lrfNext.waterFeed.labTests.bad-1.date')
  && noteList.some(x => x.where === 'lrfNext.waterFeed.labTests.bad-1.gardenId')
  && noteList.some(x => x.where === 'lrfNext.waterFeed.labTests.bad-1.bedIds')
  && noteList.some(x => x.where === 'lrfNext.waterFeed.labTests.bad-1.readings')
  && noteList.some(x => x.where === 'lrfNext.waterFeed.labTests.bad-2.bedIds')
  && noteList.some(x => x.where === 'lrfNext.waterFeed.labTests.bad-2.readings.0'),
  noteList);

// Two-device merge (Done-when line 2)
const addMine = L.save({}, 't-mine', { kind: 'soil', date: '2027-04-08', gardenId: houseA, sampleName: 'House A', baseline: true, readings: [{ analyte: 'pH', value: '7.2', unit: '', method: '1:1' }] }, farm);
const addTheirs = L.save({}, 't-theirs', { kind: 'sap', date: '2027-06-20', gardenId: houseB, sampleName: 'House B sap', baseline: false, readings: [{ analyte: 'K', value: '3900', unit: 'ppm', method: 'New leaf' }] }, farm);
const bothAdded = M.merge(farm, withBook(farm, addMine), withBook(farm, addTheirs));
check('two devices that each add a test keep both tests and both sample links',
  bothAdded.ok
  && bothAdded.plan.lrfNext.waterFeed.labTests.length === 2
  && bothAdded.plan.lrfNext.waterFeed.labTests.some(t => t.id === 't-mine')
  && bothAdded.plan.lrfNext.waterFeed.labTests.some(t => t.id === 't-theirs')
  && Object.keys(bothAdded.plan.lrfNext.waterFeed.labSamples).length === 2
  && bothAdded.report.items.length === 0,
  bothAdded.ok ? bothAdded.plan.lrfNext.waterFeed : bothAdded);

const startOne = withBook(farm, addMine);
const editedMine = withBook(farm, L.save(addMine, 't-mine', { ...addMine.labTests[0], note: 'Checked against lab PDF' }, farm));
const removedMine = withBook(farm, L.remove(addMine, 't-mine'));
const editVsCloudRemove = M.merge(startOne, editedMine, removedMine);
const removeVsCloudEdit = M.merge(startOne, removedMine, editedMine);
const cleanRemove = M.merge(startOne, removedMine, startOne);
check('an edit on one device and removal on the other keeps the edited test, as the rest of the plan’s records do',
  editVsCloudRemove.ok
  && editVsCloudRemove.plan.lrfNext.waterFeed.labTests.length === 1
  && editVsCloudRemove.plan.lrfNext.waterFeed.labTests[0].note === 'Checked against lab PDF'
  && editVsCloudRemove.report.items.some(x => x.kind === 'kept' && x.id === 't-mine' && x.removedBy === 'theirs')
  && removeVsCloudEdit.ok
  && removeVsCloudEdit.plan.lrfNext.waterFeed.labTests.length === 1
  && removeVsCloudEdit.plan.lrfNext.waterFeed.labTests[0].note === 'Checked against lab PDF'
  && removeVsCloudEdit.report.items.some(x => x.kind === 'kept' && x.id === 't-mine' && x.removedBy === 'mine')
  && cleanRemove.ok
  && cleanRemove.plan.lrfNext.waterFeed.labTests.length === 0,
  [editVsCloudRemove.report, removeVsCloudEdit.report, cleanRemove.ok]);

const editCloud = withBook(farm, L.save(addMine, 't-mine', {
  ...addMine.labTests[0],
  date: '2027-04-09',
  readings: [{ analyte: 'pH', value: '6.8', unit: '', method: '1:1' }],
}, farm));
const editHere = withBook(farm, L.save(addMine, 't-mine', {
  ...addMine.labTests[0],
  note: 'Local edit',
  readings: [{ analyte: 'pH', value: '7.4', unit: '', method: '1:1' }],
}, farm));
const bothEdited = M.merge(startOne, editHere, editCloud);
const fileEdited = M.joinTexts(
  JSON.stringify(withKeepBook(farm, addMine, '2027-04-10T08:00:00.000Z', 'dev-s')),
  JSON.stringify(withKeepBook(farm, editHere.lrfNext.waterFeed, '2027-04-10T09:00:00.000Z', 'dev-m')),
  JSON.stringify(withKeepBook(farm, editCloud.lrfNext.waterFeed, '2027-04-10T10:00:00.000Z', 'dev-t'))
);
const keptWhole = bothEdited.ok && bothEdited.plan.lrfNext.waterFeed.labTests[0];
const keptFileWhole = fileEdited.ok && fileEdited.plan.lrfNextKeep.keep.waterFeed.labTests[0];
check('concurrent edits to one test take the cloud’s whole, never mixing half from each side',
  bothEdited.ok
  && keptWhole.date === '2027-04-09'
  && keptWhole.note === ''
  && keptWhole.readings[0].value === '6.8'
  && bothEdited.report.items.some(x => x.kind === 'same-box')
  && fileEdited.ok
  && keptFileWhole.date === '2027-04-09'
  && keptFileWhole.note === ''
  && keptFileWhole.readings[0].value === '6.8',
  [keptWhole, bothEdited.report, fileEdited.ok ? keptFileWhole : fileEdited.why]);

const dupMine = L.save({}, 't-off-m', {
  kind: 'soil',
  date: '2027-04-08',
  lab: '  UMass ',
  reportId: '#l-408',
  sampleName: 'House   A',
  gardenId: houseA,
  bedIds: [bedsA[1].id, bedsA[0].id],
  baseline: true,
  readings: [
    { analyte: 'Potassium', value: '210', unit: 'ppm', method: 'Modified Morgan' },
    { analyte: 'pH', value: '7.20', unit: '', method: '1:1' },
  ],
}, farm);
const dupTheirs = L.save({}, 't-off-t', {
  kind: 'soil',
  date: '2027-04-08',
  lab: 'UMass',
  reportId: 'L-408',
  sampleName: 'House A',
  gardenId: houseA,
  bedIds: [bedsA[0].id, bedsA[1].id],
  baseline: true,
  readings: [
    { analyte: 'pH', value: '7.2', unit: '', method: '1:1' },
    { analyte: 'Potassium', value: '210', unit: 'ppm', method: 'Modified Morgan' },
  ],
}, farm);
const diffMethodMine = L.save({}, 't-diff-m', {
  ...dupTheirs.labTests[0],
  readings: [
    { analyte: 'pH', value: '7.2', unit: '', method: 'SME' },
    { analyte: 'Potassium', value: '210', unit: 'ppm', method: 'Modified Morgan' },
  ],
}, farm);
const dedupMem = M.merge(farm, withBook(farm, dupMine), withBook(farm, dupTheirs));
const dedupFile = M.joinTexts(
  JSON.stringify(withKeepBook(farm, {}, '2027-04-10T08:00:00.000Z', 'dev-s')),
  JSON.stringify(withKeepBook(farm, dupMine, '2027-04-10T09:00:00.000Z', 'dev-m')),
  JSON.stringify(withKeepBook(farm, dupTheirs, '2027-04-10T10:00:00.000Z', 'dev-t'))
);
const distinctOff = M.merge(farm, withBook(farm, diffMethodMine), withBook(farm, dupTheirs));
check('the same lab test typed offline on both devices is kept once (cloud stands) regardless of reading order, while distinct tests stay two',
  dedupMem.ok
  && dedupMem.plan.lrfNext.waterFeed.labTests.length === 1
  && dedupMem.plan.lrfNext.waterFeed.labTests[0].id === 't-off-t'
  && dedupMem.report.items.filter(x => x.kind === 'lab-test-twice').length === 1
  && dedupFile.ok
  && dedupFile.plan.lrfNextKeep.keep.waterFeed.labTests.length === 1
  && dedupFile.plan.lrfNextKeep.keep.waterFeed.labTests[0].id === 't-off-t'
  && distinctOff.ok
  && distinctOff.plan.lrfNext.waterFeed.labTests.length === 2
  && distinctOff.report.items.filter(x => x.kind === 'lab-test-twice').length === 0,
  [dedupMem.ok ? dedupMem.report : dedupMem.why, dedupFile.ok ? dedupFile.plan.lrfNextKeep.keep.waterFeed.labTests : dedupFile.why, distinctOff.ok ? distinctOff.plan.lrfNext.waterFeed.labTests.length : distinctOff.why]);

// Two-device sync when one device moves an old test
const startLegacyPlan = withBook(farm, clone(legacySame));
const movedDevA = L.save(clone(legacySame), oneTest.id, {
  ...oneTest,
  readings: [
    { analyte: 'Soluble salts', value: '1.4', unit: 'mmhos/cm', method: 'Saturated media extract' },
    { analyte: 'pH', value: '7.1', unit: '', method: '' },
    { analyte: 'Potassium', value: '210', unit: 'ppm', method: 'Modified Morgan' },
  ],
}, farm);
const devBUnchangedLegacy = withBook(farm, clone(legacySame));
devBUnchangedLegacy.settings = { ...devBUnchangedLegacy.settings, farm: 'Other device unchanged lab' };
const devAUnchangedWithReplaces = { ...clone(legacySame), labTests: clone(movedDevA.labTests) };
const devBEditedLegacyBook = clone(legacySame);
devBEditedLegacyBook.labReports[0].ph = 7.3;
devBEditedLegacyBook.labs.l2.value = '215';
const devBExtraLegacyBook = clone(devBEditedLegacyBook);
devBExtraLegacyBook.labReports.push({
  id: 'lr-other',
  gardenId: houseB,
  bedIds: [],
  sampleName: 'House B spring',
  labNumber: 'UMass #L-999',
  date: '2027-04-12',
  solubleSalts: 1.9,
  nitrate: null,
  ammonium: null,
  ph: 6.5,
  organicMatter: null,
});
const movedClean = M.merge(startLegacyPlan, withBook(farm, movedDevA), devBUnchangedLegacy);
const movedUnchangedKept = M.merge(startLegacyPlan, withBook(farm, devAUnchangedWithReplaces), devBUnchangedLegacy);
const movedConflict = M.merge(startLegacyPlan, withBook(farm, movedDevA), withBook(farm, devBExtraLegacyBook));
const movedEmptyStart = M.merge(farm, withBook(farm, movedDevA), withBook(farm, clone(legacySame)));
const movedFileClean = M.joinTexts(
  JSON.stringify(withKeepBook(farm, clone(legacySame), '2027-04-10T08:00:00.000Z', 'dev-s')),
  JSON.stringify(withKeepBook(farm, movedDevA, '2027-04-10T09:00:00.000Z', 'dev-a')),
  JSON.stringify(withKeepBook(farm, clone(legacySame), '2027-04-10T10:00:00.000Z', 'dev-b'))
);
const movedFileConflict = M.joinTexts(
  JSON.stringify(withKeepBook(farm, clone(legacySame), '2027-04-10T08:00:00.000Z', 'dev-s')),
  JSON.stringify(withKeepBook(farm, movedDevA, '2027-04-10T09:00:00.000Z', 'dev-a')),
  JSON.stringify(withKeepBook(farm, devBEditedLegacyBook, '2027-04-10T10:00:00.000Z', 'dev-b'))
);
const movedCleanWf = movedClean.ok ? movedClean.plan.lrfNext.waterFeed : null;
const movedUnchangedWf = movedUnchangedKept.ok ? movedUnchangedKept.plan.lrfNext.waterFeed : null;
const movedConflictWf = movedConflict.ok ? movedConflict.plan.lrfNext.waterFeed : null;
const movedConflictAll = movedConflictWf ? L.all(movedConflictWf) : [];
const movedConflictRep = movedConflictAll.find(t => t.id === 'rep-apr8');
const settledAfterEdit = movedConflictWf && movedConflictRep
  ? L.save(movedConflictWf, movedConflictRep.id, { ...movedConflictRep, readings: [
    { analyte: 'Soluble salts', value: '1.4', unit: 'mmhos/cm', method: 'Saturated media extract' },
    { analyte: 'pH', value: '7.3', unit: '', method: '' },
    { analyte: 'Potassium', value: '215', unit: 'ppm', method: 'Modified Morgan' },
  ] }, farm)
  : null;
const removedAfterConflict = movedConflictWf ? L.remove(movedConflictWf, 'rep-apr8') : null;
const movedEmptyWf = movedEmptyStart.ok ? movedEmptyStart.plan.lrfNext.waterFeed : null;
const movedEmptyAll = movedEmptyWf ? L.all(movedEmptyWf) : [];
const movedFileCleanWf = movedFileClean.ok ? movedFileClean.plan.lrfNextKeep.keep.waterFeed : null;
const movedFileConflictWf = movedFileConflict.ok ? movedFileConflict.plan.lrfNextKeep.keep.waterFeed : null;
const movedFileConflictAll = movedFileConflictWf ? L.all(movedFileConflictWf) : [];
check('a legacy test moved on one device drops unchanged old rows, never loses concurrent edits, and surfaces edited figures as disagreements on one test',
  movedClean.ok
  && L.all(movedCleanWf).length === 1
  && L.all(movedCleanWf)[0].disagrees.length === 0
  && movedCleanWf.labTests.length === 1
  && (movedCleanWf.labReports || []).length === 0
  && Object.keys(movedCleanWf.labs || {}).length === 0
  && movedUnchangedKept.ok
  && (movedUnchangedWf.labReports || []).length === 0
  && Object.keys(movedUnchangedWf.labs || {}).length === 0
  && movedUnchangedKept.report.items.some(x => x.kind === 'lab-test-moved' && x.id === 'rep-apr8' && x.conflict === false)
  && movedUnchangedKept.report.items.some(x => x.kind === 'lab-test-moved' && x.id === 'l2' && x.conflict === false)
  && movedConflict.ok
  && movedConflictWf.labTests.length === 1
  && movedConflictWf.labReports.some(r => r.id === 'rep-apr8' && r.ph === 7.3)
  && movedConflictWf.labReports.some(r => r.id === 'lr-other')
  && movedConflictWf.labs?.l2?.value === '215'
  && !movedConflictWf.labs?.l1
  && movedConflict.report.items.some(x => x.kind === 'lab-test-moved' && x.id === 'rep-apr8' && x.conflict === true)
  && movedConflict.report.items.some(x => x.kind === 'lab-test-moved' && x.id === 'l2' && x.conflict === true)
  && movedConflictAll.length === 2
  && movedConflictRep
  && movedConflictRep.disagrees.some(d => L.analyteKey(d.analyte) === 'ph' && d.here === '7.1' && d.there === '7.3')
  && movedConflictRep.disagrees.some(d => L.analyteKey(d.analyte) === 'potassium' && d.here === '210' && d.there === '215')
  && settledAfterEdit
  && L.all(settledAfterEdit).length === 2
  && L.one(settledAfterEdit, 'rep-apr8').disagrees.length === 0
  && !settledAfterEdit.labReports.some(r => r.id === 'rep-apr8')
  && Object.keys(settledAfterEdit.labs || {}).length === 0
  && removedAfterConflict
  && L.all(removedAfterConflict).length === 1
  && L.all(removedAfterConflict)[0].id === 'lr-other'
  && Object.keys(removedAfterConflict.labs || {}).length === 0
  && movedEmptyStart.ok
  && movedEmptyAll.length === 1
  && movedEmptyAll[0].disagrees.some(d => L.analyteKey(d.analyte) === 'ph' && d.here === '7.1' && d.there === '7.2')
  && movedFileClean.ok
  && movedFileCleanWf.labTests.length === 1
  && (movedFileCleanWf.labReports || []).length === 0
  && Object.keys(movedFileCleanWf.labs || {}).length === 0
  && L.all(movedFileCleanWf).length === 1
  && movedFileConflict.ok
  && movedFileConflictAll.length === 1
  && movedFileConflictAll[0].disagrees.some(d => L.analyteKey(d.analyte) === 'ph' && d.here === '7.1' && d.there === '7.3')
  && movedFileConflictAll[0].disagrees.some(d => L.analyteKey(d.analyte) === 'potassium' && d.here === '210' && d.there === '215'),
  { movedClean: movedClean.ok ? movedCleanWf : movedClean.why, movedUnchanged: movedUnchangedKept.ok ? movedUnchangedWf : movedUnchangedKept.why, movedConflict: movedConflict.ok ? { rep: movedConflictRep, count: movedConflictAll.length, report: movedConflict.report } : movedConflict.why, movedEmptyStart: movedEmptyStart.ok ? movedEmptyAll : movedEmptyStart.why, movedFileConflict: movedFileConflict.ok ? movedFileConflictAll : movedFileConflict.why });

// Reverse cloud-sync order: moving device synced to cloud first (theirs), offline device edited legacy labs.* (mine)
const revReconciled = M.merge(startLegacyPlan, withBook(farm, devBEditedLegacyBook), withBook(farm, movedDevA));
const revReconciledWf = revReconciled.ok ? revReconciled.plan.lrfNext.waterFeed : null;
const revReconciledAll = revReconciledWf ? L.all(revReconciledWf) : [];
const startLabsOnlyPlan = withBook(farm, clone(legacyLabsOnly));
const devBLabsOnlyEdited = clone(legacyLabsOnly);
devBLabsOnlyEdited.labs.l2.value = '215';
const revLabsOnly = M.merge(startLabsOnlyPlan, withBook(farm, devBLabsOnlyEdited), withBook(farm, editedLabsOnlyBook));
const revLabsOnlyWf = revLabsOnly.ok ? revLabsOnly.plan.lrfNext.waterFeed : null;
const revLabsOnlyAll = revLabsOnlyWf ? L.all(revLabsOnlyWf) : [];
const devBLabsWholeM = clone(legacyLabsOnly);
devBLabsWholeM.labs.l2.value = '215';
devBLabsWholeM.labs.l2.method = 'Mehlich-3';
const devBLabsWholeT = clone(legacyLabsOnly);
devBLabsWholeT.labs.l2.value = '225';
const revLabsWhole = M.merge(startLabsOnlyPlan, withBook(farm, devBLabsWholeM), withBook(farm, devBLabsWholeT));
const revLabsWholeRow = revLabsWhole.ok ? revLabsWhole.plan.lrfNext.waterFeed.labs?.l2 : null;
check('reverse cloud-sync order keeps edited legacy labs.* entries as disagreements and takes concurrent labs.* edits whole',
  revReconciled.ok
  && revReconciledWf.labs?.l2?.value === '215'
  && revReconciledAll.length === 1
  && revReconciledAll[0].disagrees.some(d => L.analyteKey(d.analyte) === 'ph' && d.here === '7.1' && d.there === '7.3')
  && revReconciledAll[0].disagrees.some(d => L.analyteKey(d.analyte) === 'potassium' && d.here === '210' && d.there === '215')
  && revLabsOnly.ok
  && revLabsOnlyWf.labs?.l2?.value === '215'
  && revLabsOnlyAll.length === 1
  && revLabsOnlyAll[0].disagrees.some(d => L.analyteKey(d.analyte) === 'potassium' && d.here === '220' && d.there === '215')
  && revLabsWhole.ok
  && revLabsWholeRow?.value === '225'
  && revLabsWholeRow?.method === 'Modified Morgan',
  { revReconciled: revReconciled.ok ? revReconciledAll : revReconciled.why, revLabsOnly: revLabsOnly.ok ? revLabsOnlyAll : revLabsOnly.why, revLabsWholeRow });

// Whole-farm water test never adopts rememberedArea (even when reusing a sample name, editing back from a house, or matching a deleted garden)
let waterRemBook = L.save({}, 't-soil-name', {
  kind: 'soil', date: '2027-04-08', sampleName: 'House A', gardenId: houseA, bedIds: [bedsA[0].id], baseline: true,
  readings: [{ analyte: 'pH', value: '6.8', unit: '', method: '1:1' }],
}, farm);
waterRemBook = L.save(waterRemBook, 't-water-reuse', {
  kind: 'water', date: '2027-05-10', sampleName: 'House A', gardenId: '', bedIds: [], baseline: false,
  readings: [{ analyte: 'pH', value: '7.6', unit: '', method: '' }],
}, farm);
let waterEditBook = L.save({}, 't-water-move', {
  kind: 'water', date: '2027-05-10', sampleName: 'Main well', gardenId: houseA, bedIds: [], baseline: false,
  readings: [{ analyte: 'pH', value: '7.6', unit: '', method: '' }],
}, farm);
waterEditBook = L.save(waterEditBook, 't-water-move', {
  kind: 'water', date: '2027-05-10', sampleName: 'Main well', gardenId: '', bedIds: [], baseline: false,
  readings: [{ analyte: 'pH', value: '7.6', unit: '', method: '' }],
}, farm);
const deletedGardenBook = { labSamples: { 'old well': { sampleName: 'Old well', gardenId: 'g-deleted', bedIds: [] } } };
let waterDeletedTest = null;
try {
  const waterDeletedBook = L.save(deletedGardenBook, 't-water-del', {
    kind: 'water', date: '2027-05-10', sampleName: 'Old well', gardenId: '', bedIds: [], baseline: false,
    readings: [{ analyte: 'pH', value: '7.5', unit: '', method: '' }],
  }, farm);
  waterDeletedTest = L.one(waterDeletedBook, 't-water-del');
} catch (_) {
  waterDeletedTest = null;
}
check('whole-farm water tests stay whole-farm and ignore rememberedArea on save',
  L.one(waterRemBook, 't-water-reuse').gardenId === ''
  && L.one(waterRemBook, 't-water-reuse').bedIds.length === 0
  && L.one(waterEditBook, 't-water-move').gardenId === ''
  && Boolean(waterDeletedTest && waterDeletedTest.gardenId === ''),
  [L.one(waterRemBook, 't-water-reuse'), L.one(waterEditBook, 't-water-move'), waterDeletedTest]);

// Concurrent offline move on one device + fresh identical labTest + legacy edit on another preserves replaces so old edits surface on one test without double-counting
const devBFreshWithLegacy = clone(devBEditedLegacyBook);
devBFreshWithLegacy.labTests = [
  L.labTest('t-dev-b-fresh', {
    ...movedDevA.labTests[0],
    id: 't-dev-b-fresh',
    replaces: [],
  }, farm),
];
const movedDedup = M.merge(startLegacyPlan, withBook(farm, movedDevA), withBook(farm, devBFreshWithLegacy));
const movedDedupWf = movedDedup.ok ? movedDedup.plan.lrfNext.waterFeed : null;
const movedDedupAll = movedDedupWf ? L.all(movedDedupWf) : [];
check('deduplicating concurrent offline labTests carries replaces onto the kept record so kept legacy edits surface on one test',
  movedDedup.ok
  && movedDedupWf.labTests.length === 1
  && movedDedupWf.labTests[0].id === 't-dev-b-fresh'
  && Array.isArray(movedDedupWf.labTests[0].replaces)
  && movedDedupWf.labTests[0].replaces.includes('labReports:rep-apr8')
  && movedDedupWf.labTests[0].replaces.includes('labs:l2')
  && movedDedupAll.length === 1
  && movedDedupAll[0].disagrees.some(d => L.analyteKey(d.analyte) === 'ph' && d.here === '7.1' && d.there === '7.3')
  && movedDedupAll[0].disagrees.some(d => L.analyteKey(d.analyte) === 'potassium' && d.here === '210' && d.there === '215'),
  movedDedup.ok ? { wf: movedDedupWf, all: movedDedupAll, report: movedDedup.report } : movedDedup.why);

// Backup summary count (js/planio.js)
const testsOnlyBook = { labTests: book.labTests.slice(0, 2) };
const summary = IO.waterFeedSummary(testsOnlyBook);
const reconciledSummary = IO.waterFeedSummary(legacySame);
check('a backup counts saved labTests in its water and feed summary',
  IO.hasWaterFeed(testsOnlyBook)
  && summary && /2 lab reports/.test(summary.summary)
  && reconciledSummary && /1 lab report\b/.test(reconciledSummary.summary),
  { summary, reconciledSummary });

// #1091: lab range and word on readings, and a word-only tissue/sap result with no figures
let tissueBook = L.save({}, 'tissue-range', {
  kind: 'tissue',
  date: '2027-06-28',
  lab: 'UMass',
  sampleName: 'House A K',
  gardenId: houseA,
  bedIds: [bedsA[1].id],
  readings: [{ analyte: 'Potassium', value: '2.8', unit: '%', range: [3.5, 5.0] }],
}, farm);
tissueBook = L.save(tissueBook, 'tissue-word-only', {
  kind: 'tissue',
  date: '2027-06-28',
  lab: 'UMass',
  sampleName: 'House A K word',
  gardenId: houseA,
  readings: [{ analyte: 'Potassium', word: 'low' }],
}, farm);
tissueBook = L.save(tissueBook, 'sap-ok', {
  kind: 'sap',
  date: '2027-06-28',
  lab: 'NovaCrop',
  gardenId: houseA,
  readings: [{ analyte: 'Magnesium', word: 'ok' }],
}, farm);
const rangedTest = L.one(tissueBook, 'tissue-range');
const wordOnlyTest = L.one(tissueBook, 'tissue-word-only');
const sapOkTest = L.one(tissueBook, 'sap-ok');
const badRangeRefused = refused(() => L.reading({ analyte: 'Potassium', value: '2.8', range: [5.0, 3.5] }), /range/);
const badWordRefused = refused(() => L.reading({ analyte: 'Potassium', word: 'terrible' }), /word/);
const disagreeWordRefused = refused(() => L.reading({ analyte: 'Potassium', value: '2.8', range: [3.5, 5.0], word: 'high' }), /agrees/);
const soilWordOnlyRefused = refused(() => L.labTest('soil-no-val', {
  kind: 'soil',
  date: '2027-06-28',
  gardenId: houseA,
  readings: [{ analyte: 'pH', word: 'low' }],
}, farm), /value/);
const tissuePlan = withBook(farm, tissueBook);
const tissueShape = SH.check(tissuePlan);
const tissueGuard = Shape.check(tissuePlan, opt);
const badRangeWordPlan = withBook(farm, {
  labTests: [{
    id: 'bad-rw',
    kind: 'tissue',
    date: '2027-06-28',
    lab: '',
    reportId: '',
    sampleName: '',
    gardenId: houseA,
    bedIds: [],
    baseline: false,
    note: '',
    readings: [{ analyte: 'Potassium', value: '', unit: '', method: '', word: 'weird', range: [5, 3] }],
  }],
});
const rwNotes = Shape.check(badRangeWordPlan, opt);
const baseEmpty = withBook(farm, {});
const offLow = withBook(farm, L.save({}, 'off-1', { kind: 'tissue', date: '2027-06-28', gardenId: houseA, readings: [{ analyte: 'Potassium', word: 'low' }] }, farm));
const offHigh = withBook(farm, L.save({}, 'off-2', { kind: 'tissue', date: '2027-06-28', gardenId: houseA, readings: [{ analyte: 'Potassium', word: 'high' }] }, farm));
const offSame = withBook(farm, L.save({}, 'off-3', { kind: 'tissue', date: '2027-06-28', gardenId: houseA, readings: [{ analyte: 'Potassium', word: 'low' }] }, farm));
const mDiff = M.merge(baseEmpty, offLow, offHigh);
const mSame = M.merge(baseEmpty, offLow, offSame);
check('#1091 tissue/sap readings support lab range, word, and word-only results with shape, guard, and merge',
  rangedTest && JSON.stringify(rangedTest.readings[0].range) === JSON.stringify([3.5, 5])
  && L.readingWord(rangedTest.readings[0]) === 'low'
  && wordOnlyTest && wordOnlyTest.readings[0].value === '' && wordOnlyTest.readings[0].word === 'low'
  && L.readingWord(wordOnlyTest.readings[0]) === 'low'
  && sapOkTest && sapOkTest.readings[0].word === 'in-range'
  && badRangeRefused && badWordRefused && disagreeWordRefused && soilWordOnlyRefused
  && tissueShape.unknown.length === 0 && tissueShape.wrong.length === 0 && tissueGuard.length === 0
  && rwNotes.every(n => n.level === 'note')
  && rwNotes.some(n => n.where.endsWith('readings.0.word'))
  && rwNotes.some(n => n.where.endsWith('readings.0.range'))
  && mDiff.ok && mDiff.plan.lrfNext.waterFeed.labTests.length === 2
  && mSame.ok && mSame.plan.lrfNext.waterFeed.labTests.length === 1,
  { rangedTest, wordOnlyTest, sapOkTest, tissueShape, tissueGuard, rwNotes, mDiff: mDiff.ok ? mDiff.plan.lrfNext.waterFeed.labTests.length : mDiff.why, mSame: mSame.ok ? mSame.plan.lrfNext.waterFeed.labTests.length : mSame.why });

// ── 4. Backward compatibility, unchanged content key, and older build (Done-when lines 3 & 4) ──
const farmBefore = JSON.stringify(farm);
const farmKeyBefore = contentKey(farm);
const legacyPlan = withBook(farm, clone(legacySame));
const legacyPlanBefore = JSON.stringify(legacyPlan);
const legacyKeyBefore = contentKey(legacyPlan);
L.all(farm.lrfNext?.waterFeed);
L.houseBaseline(farm.lrfNext?.waterFeed, houseA, { asOf: '2027-07-01' });
L.all(legacyPlan.lrfNext.waterFeed);
L.forGarden(legacyPlan.lrfNext.waterFeed, houseA);
L.houseBaseline(legacyPlan.lrfNext.waterFeed, houseA, { asOf: '2027-07-01' });
L.rememberedArea(legacyPlan.lrfNext.waterFeed, 'House A');
L.series(L.all(legacyPlan.lrfNext.waterFeed));
const parts = Store.toParts(farm, {});
const fromStore = Store.fromParts(parts.parts, parts.buckets);
const mergedFarm = M.merge(farm, farm, farm);
check('a plan with none of this and a plan from before keep the same content key and gain no labTests until saved',
  JSON.stringify(farm) === farmBefore
  && contentKey(farm) === farmKeyBefore
  && JSON.stringify(legacyPlan) === legacyPlanBefore
  && contentKey(legacyPlan) === legacyKeyBefore
  && !('labTests' in (fromStore.lrfNext?.waterFeed || {}))
  && M.same(fromStore, farm)
  && mergedFarm.ok
  && JSON.stringify(mergedFarm.plan) === farmBefore
  && Shape.check(farm, opt).length === 0
  && Shape.check(legacyPlan, opt).length === 0);

if (OLD && fs.existsSync(path.join(OLD, 'planshape.js'))) {
  const loadOld = file => {
    const box = {
      console,
      URL,
      Date,
      Math,
      JSON,
      Object,
      Array,
      Set,
      Map,
      RegExp,
      Error,
      Number,
      String,
      Boolean,
      Intl,
      LRFLibrary: Lib,
      LRFEngine: global.LRFEngine,
    };
    box.window = box;
    box.self = box;
    box.globalThis = box;
    for (const f of file) {
      vm.runInNewContext(fs.readFileSync(path.join(OLD, f), 'utf8'), box, { filename: f });
    }
    return box;
  };
  // merge.js settles harvests recorded twice through recording.js, which reads engine.js, week.js and forecast.js
  // since #636 the build's waterfeed.js reads its lab tests through labtests.js, so a build before that has it is loaded with it
  const oldFiles = ['planio.js', 'planshape.js', 'engine.js', 'week.js', 'forecast.js', 'recording.js', 'merge.js', 'labtests.js', 'waterfeed.js'];
  const oldBox = loadOld(oldFiles.filter(f => fs.existsSync(path.join(OLD, f))));
  const exportedBackup = { ...IO.join(planWithTests, IO.split(backup).attic), lrfNextKeep: { v: 1, savedAt: '2027-04-10T08:00:00.000Z', device: 'dev-1', keep: { waterFeed: book } } };
  const oldSplit = oldBox.LRFPlanIO.split(exportedBackup);
  const oldCarried = oldBox.LRFPlanIO.carry(farm, oldSplit.core, exportedBackup.lrfNextKeep.keep);
  const oldProbs = oldBox.LRFPlanShape.check(exportedBackup, opt);
  const oldMerged = oldBox.LRFMerge.merge(exportedBackup, exportedBackup, exportedBackup);
  const oldHasWf = oldBox.LRFPlanIO.hasWaterFeed(book);
  const oldFarmLabs = oldBox.LRFWaterFeed.houseLabSummary(legacySame, houseA, farm, { asOf: '2027-07-01' });
  const newFarmLabs = W.houseLabSummary(legacySame, houseA, farm, { asOf: '2027-07-01' });
  check('a backup with labTests opened on the older build opens cleanly, keeps labTests and behaves as today',
    oldProbs.length === 0
    && oldMerged.ok
    && oldHasWf === true
    && Array.isArray(oldCarried.keep.waterFeed?.labTests)
    && oldCarried.keep.waterFeed.labTests.length === 4
    && oldFarmLabs.status === newFarmLabs.status
    && oldFarmLabs.checkDue === newFarmLabs.checkDue
    && oldFarmLabs.dueOn === newFarmLabs.dueOn
    && oldFarmLabs.latest.date === newFarmLabs.latest.date
    && oldFarmLabs.latest.solubleSalts === newFarmLabs.latest.solubleSalts
    && oldFarmLabs.latest.ph === newFarmLabs.latest.ph
    && newFarmLabs.latest.readings.length === 3,
    { oldProbs, oldMergedOk: oldMerged.ok, oldHasWf, count: oldCarried.keep.waterFeed?.labTests?.length, oldFarmLabs, newFarmLabs });
}

check('a reading is known for its element by the names labs print, and one that names none is no element',
  ['Nitrate-N', 'Total N', 'Potassium', 'K2O', 'Phosphorus', 'Calcium', 'Mg', 'Sulfur', 'SO4-S', 'Sodium', 'Organic matter', 'Manganese'].map(L.elementOf).join() === 'N,N,K,K,P,Ca,Mg,S,S,,,',
  ['Nitrate-N', 'Total N', 'Potassium', 'K2O', 'Phosphorus', 'Calcium', 'Mg', 'Sulfur', 'SO4-S', 'Sodium', 'Organic matter', 'Manganese'].map(L.elementOf));

finished = true;
