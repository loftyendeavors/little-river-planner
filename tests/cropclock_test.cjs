'use strict';
/* Shadow-mode crop clock rules (#351, Builds A and B): sourced base and ceiling rules,
 * 2026 hourly baseline sums, missing-hour set-point filling, in-crop reference climate,
 * ahead/behind/on-time projection, two-phase dated tower sources, and light-scaled lettuce clock.
 * usage: node tests/cropclock_test.cjs <repo-dir>
 */
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');

const REPO = path.resolve(process.argv[2] || path.join(__dirname, '..'));
const results = [];
let finished = false;

function t(name, fn) {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, detail: String((e && e.message) || e).slice(0, 400) });
  }
}

process.on('exit', () => {
  const failed = results.filter(r => !r.ok).map(r => ({ name: r.name, detail: r.detail }));
  const passed = results.length - failed.length;
  if (!finished) {
    failed.push({ name: 'the test ran to its end' });
    process.exitCode = 1;
  } else if (failed.length) {
    process.exitCode = 1;
  }
  console.log(JSON.stringify({ passed, of: results.length, failed }));
});

const CC = require(path.join(REPO, 'js', 'cropclock.js'));
const replayTool = require(path.join(REPO, 'tools', 'cropclock_2026.cjs'));

function makeConstantDaysC(fromDate, count, tempC) {
  const rows = [];
  for (let d = 0; d < count; d += 1) {
    const date = CC.addDays(fromDate, d);
    for (let hour = 0; hour < 24; hour += 1) {
      rows.push({ date, hour, tempC });
    }
  }
  return rows;
}

function makeDliMap(fromDate, count, dli) {
  const map = {};
  for (let d = 0; d < count; d += 1) {
    map[CC.addDays(fromDate, d)] = dli;
  }
  return map;
}

t('matches all four expected 2026 tomato sums and missing-hour counts on houses_ab_hourly_2026.csv', () => {
  const report = replayTool.compute2026Report();
  const byKey = new Map(report.tomatoBaselineTable.map(r => [`${r.house}:${r.fromDate}`, r]));

  const aMay = byKey.get('A:2026-05-01');
  assert.equal(aMay.observedHours, 744);
  assert.equal(aMay.missingHours, 0);
  assert.equal(aMay.beforeFillingDegreeDays, 395.5);

  const bMay = byKey.get('B:2026-05-01');
  assert.equal(bMay.observedHours, 744);
  assert.equal(bMay.missingHours, 0);
  assert.equal(bMay.beforeFillingDegreeDays, 321.8);

  const aApr = byKey.get('A:2026-04-01');
  assert.equal(aApr.observedHours, 720);
  assert.equal(aApr.missingHours, 0);
  assert.equal(aApr.beforeFillingDegreeDays, 371.8);

  const bApr = byKey.get('B:2026-04-01');
  assert.equal(bApr.observedHours, 551);
  assert.equal(bApr.missingHours, 169);
  assert.equal(bApr.beforeFillingDegreeDays, 238.6);
  assert.equal(bApr.filledHours, 169);
  assert.ok(bApr.afterFillingDegreeDays > bApr.beforeFillingDegreeDays);
});

t('committed results file in docs/data/houses-climate-2026/results matches tools/cropclock_2026.cjs output', () => {
  const report = replayTool.compute2026Report();
  const expected = JSON.stringify(report, null, 2) + '\n';
  const committed = fs.readFileSync(replayTool.OUT_JSON, 'utf8');
  assert.equal(committed, expected);
});

t('sourced crop rules cover tomato, cucumber and tower lettuce only; basil, pepper, microgreens and field plantings have no clock', () => {
  assert.equal(CC.ruleFor('tomato', 'heated').baseC, 10);
  assert.equal(CC.ruleFor('tomato_cherry', 'greenhouse').ceilingC, 26);
  assert.equal(CC.ruleFor({ id: 'c_1', name: 'Grape tomato' }, 'heated').ceilingMode, 'flat');
  assert.equal(CC.ruleFor('tomato', 'field'), null);
  assert.equal(CC.ruleFor('tomato', 'tunnel'), null);
  assert.equal(CC.ruleFor('tomato', 'tower'), null);

  assert.equal(CC.ruleFor('cucumber', 'heated').baseC, 15.5);
  assert.equal(CC.ruleFor('cucumber', 'heated').ceilingC, 32);
  assert.equal(CC.ruleFor('cucumber', 'heated').ceilingMode, 'subtract');
  assert.equal(CC.ruleFor('cucumber', 'field'), null);

  assert.equal(CC.ruleFor('lettuce_head', 'tower').baseC, 4);
  assert.equal(CC.ruleFor('salanova', 'towers').lightKm, 5);
  assert.equal(CC.ruleFor('little_gem', 'tower').ceilingC, null);
  assert.equal(CC.ruleFor('lettuce_head', 'heated'), null);
  assert.equal(CC.ruleFor('lettuce_head', 'field'), null);

  // Basil left without a clock because Walters & Currey 2019 differs from 8.3 C and Produce Grower could not be opened
  assert.equal(CC.ruleFor('basil', 'tower'), null);
  assert.equal(CC.ruleFor('basil', 'heated'), null);
  const basilEst = CC.estimatePlanting({ crop: 'basil', env: 'tower', startDate: '2027-05-01', daysToHarvest: 35 });
  assert.equal(basilEst.supported, false);
  assert.equal(basilEst.hasFigure, false);
  assert.match(basilEst.note, /Walters & Currey 2019/);

  assert.equal(CC.ruleFor('pepper', 'heated'), null);
  assert.equal(CC.ruleFor('mg_basil', 'tower'), null);
  assert.equal(CC.ruleFor({ id: 'c_m', name: 'Micro - Lettuce', micro: true }, 'tower'), null);
});

t('hourly ceiling behavior: tomato caps flat at 26 C, cucumber subtracts heat over 32 C and floors at zero, lettuce has no ceiling', () => {
  // Tomato: 10 C base, flat above 26 C -> max hourly rate is (26 - 10)/24 = 16/24
  assert.equal(CC.hourDegreeDays(8, 'tomato'), 0);
  assert.equal(CC.hourDegreeDays(10, 'tomato'), 0);
  assert.ok(Math.abs(CC.hourDegreeDays(26, 'tomato') - 16 / 24) < 1e-12);
  assert.ok(Math.abs(CC.hourDegreeDays(34, 'tomato') - 16 / 24) < 1e-12);

  // Cucumber: 15.5 C base, reducing 32 C ceiling -> at 35 C effective is 29 C ((29 - 15.5)/24 = 13.5/24); at 50 C floors at 0
  assert.equal(CC.hourDegreeDays(15.5, 'cucumber'), 0);
  assert.ok(Math.abs(CC.hourDegreeDays(32, 'cucumber') - 16.5 / 24) < 1e-12);
  assert.ok(Math.abs(CC.hourDegreeDays(35, 'cucumber') - 13.5 / 24) < 1e-12);
  assert.equal(CC.hourDegreeDays(50, 'cucumber'), 0);

  // Lettuce: 4 C base, no ceiling
  assert.equal(CC.hourDegreeDays(4, 'lettuce'), 0);
  assert.ok(Math.abs(CC.hourDegreeDays(36, 'lettuce') - 32 / 24) < 1e-12);
});

t('reference climate uses last year in-crop weeks and falls back to set points for empty weeks; day one agrees with planned days', () => {
  // 20-day tomato planting starting 2027-04-10:
  // Suppose 2026-04-10..2026-04-19 (10 days) was empty (not in inCrop) even though warm 24 C readings exist,
  // and 2026-04-20..2026-04-29 (10 days) was in-crop at 22 C (12 C-d/day).
  // Set points are constant 18 C (8 C-d/day).
  // Expected needed = 10 * 8 + 10 * 12 = 200 C-days (not 10 * 14 + 10 * 12 = 260).
  const ref2026 = [
    ...makeConstantDaysC('2026-04-10', 10, 24),
    ...makeConstantDaysC('2026-04-20', 10, 22)
  ];
  const est = CC.estimatePlanting({
    crop: 'tomato',
    env: 'heated',
    house: 'a',
    startDate: '2027-04-10',
    daysToHarvest: 20,
    asOfDate: null,
    sources: {
      a: {
        readings: [],
        referenceReadings: ref2026,
        setPoints: { tempC: 18 },
        inCrop: [{ from: '2026-04-20', to: '2026-10-31' }]
      }
    }
  });
  assert.equal(est.hasFigure, true);
  assert.ok(Math.abs(est.thermal.needed - 200) < 1e-9);
  assert.equal(est.hours.referenceSetPoints, 10 * 24);
  assert.equal(est.hours.referenceHistory, 10 * 24);
  assert.equal(est.thermal.estimatedDays, 20);
  assert.equal(est.thermal.daysAhead, 0);
  assert.equal(est.thermal.status, 'on-time');
  assert.equal(est.thermal.estimatedHarvestDate, est.plannedHarvestDate);
});

t('ahead, behind and under-2-days on-time classification, plus missing-hour set-point filling count', () => {
  // Reference at 20 C for tomato -> 10 C-d/day; 40 days -> needed = 400 C-d, daily rate = 10 C-d/day.
  const ref = makeConstantDaysC('2026-05-01', 40, 20);

  // 1) 20 days elapsed at 21.5 C (+1.5 C-d/day -> +30 C-d = 3.0 days ahead) -> 'ahead'
  const ahead = CC.estimatePlanting({
    crop: 'tomato',
    env: 'heated',
    house: 'a',
    startDate: '2027-05-01',
    daysToHarvest: 40,
    asOfDate: '2027-05-20',
    sources: {
      a: {
        readings: makeConstantDaysC('2027-05-01', 20, 21.5),
        referenceReadings: ref,
        setPoints: { tempC: 20 },
        inCrop: [{ from: '2026-04-01', to: '2026-11-01' }]
      }
    }
  });
  assert.equal(ahead.thermal.status, 'ahead');
  assert.ok(Math.abs(ahead.thermal.daysAhead - 3) < 1e-9);
  assert.equal(ahead.thermal.estimatedHarvestDate, '2027-06-07');

  // 2) 20 days elapsed at 20.75 C (+15 C-d = 1.5 days ahead, strictly under 2 days) -> 'on-time'
  const nearAhead = CC.estimatePlanting({
    crop: 'tomato',
    env: 'heated',
    house: 'a',
    startDate: '2027-05-01',
    daysToHarvest: 40,
    asOfDate: '2027-05-20',
    sources: {
      a: {
        readings: makeConstantDaysC('2027-05-01', 20, 20.75),
        referenceReadings: ref,
        setPoints: { tempC: 20 },
        inCrop: [{ from: '2026-04-01', to: '2026-11-01' }]
      }
    }
  });
  assert.equal(nearAhead.thermal.status, 'on-time');
  assert.ok(Math.abs(nearAhead.thermal.daysAhead - 1.5) < 1e-9);

  // 3) 20 days elapsed at 18 C (-2 C-d/day -> -40 C-d = 4.0 days behind), with 10 hours missing and filled from 18 C set point
  const gappedActual = makeConstantDaysC('2027-05-01', 20, 18).slice(10);
  const behind = CC.estimatePlanting({
    crop: 'tomato',
    env: 'heated',
    house: 'a',
    startDate: '2027-05-01',
    daysToHarvest: 40,
    asOfDate: '2027-05-20',
    sources: {
      a: {
        readings: gappedActual,
        referenceReadings: ref,
        setPoints: { tempC: 18 },
        inCrop: [{ from: '2026-04-01', to: '2026-11-01' }]
      }
    }
  });
  assert.equal(behind.hours.observed, 20 * 24 - 10);
  assert.equal(behind.hours.missing, 10);
  assert.equal(behind.hours.filledFromSetPoints, 10);
  assert.equal(behind.thermal.status, 'behind');
  assert.ok(Math.abs(behind.thermal.daysAhead - (-4)) < 1e-9);
});

t('tower lettuce: two-phase dated source (nursery house + outdoor station), light form DLI/(DLI+5), and missing outdoor or span edges', () => {
  // 10 days in nursery ('glass') from 2027-05-01 to 2027-05-10, then 20 days on outdoor tower from 2027-05-11 to 2027-05-30.
  const nurseryRef = makeConstantDaysC('2026-05-01', 10, 20); // 16 C-d/day; at DLI=15 -> 16 * 15/20 = 12 light-C-d/day
  const outdoorRef = makeConstantDaysC('2026-05-11', 20, 16); // 12 C-d/day; at DLI=15 -> 12 * 15/20 = 9 light-C-d/day
  // Total thermal needed = 10*16 + 20*12 = 160 + 240 = 400 (rate = 400/30).
  // Total light needed   = 10*12 + 20*9  = 120 + 180 = 300 (rate = 300/30 = 10/day).
  // Actual: nursery same (20 C, DLI 15), first 10 outdoor days same temperature (16 C) but cloudy DLI = 5 (scale 5/10 = 0.5 -> 6 light-C-d/day instead of 9!).
  // Thermal after 20 days: 160 + 120 = 280 -> remaining 120 / (400/30) = 9.0 days -> 29 days (+1.0 d ahead -> 'on-time').
  // Light after 20 days:   120 + 60  = 180 -> remaining 120 / 10 = 12.0 days -> 32 days (-2.0 d behind -> 'behind'!).
  const nurseryAct = makeConstantDaysC('2027-05-01', 10, 20);
  const outdoorAct = makeConstantDaysC('2027-05-11', 10, 16);

  const towerSchedule = [{ from: '2027-04-15', to: '2027-10-15', source: 'outdoor' }];
  const sources = Object.freeze({
    glass: {
      readings: nurseryAct,
      referenceReadings: nurseryRef,
      setPoints: { tempC: 20 },
      inCrop: [{ from: '2026-01-18', to: '2026-11-15' }],
      dliByDate: makeDliMap('2027-05-01', 10, 15),
      referenceDliByDate: makeDliMap('2026-05-01', 10, 15)
    },
    outdoor: {
      outdoor: true,
      readings: outdoorAct,
      referenceReadings: outdoorRef,
      dliByDate: makeDliMap('2027-05-11', 10, 5),
      referenceDliByDate: makeDliMap('2026-05-11', 20, 15)
    }
  });

  const est = CC.estimatePlanting({
    crop: 'lettuce_head',
    env: 'tower',
    sowDate: '2027-05-01',
    fieldDate: '2027-05-11',
    daysToHarvest: 30,
    asOfDate: '2027-05-20',
    nurserySource: 'glass',
    towerSchedule,
    sources
  });
  assert.equal(est.hasFigure, true);
  assert.deepEqual(est.sourcesUsed, ['glass', 'outdoor']);
  assert.ok(est.airBasedNote && est.airBasedNote.includes('Air-based'));
  assert.ok(Math.abs(est.thermal.needed - 400) < 1e-9);
  assert.equal(est.light.available, true);
  assert.ok(Math.abs(est.light.needed - 300) < 1e-9);
  assert.ok(Math.abs(est.light.accumulated - 180) < 1e-9);
  assert.equal(est.light.status, 'behind');
  assert.ok(Math.abs(est.light.daysAhead - (-2)) < 1e-9);

  // Tower planting dated outside the dated setting span has no source and shows no figure
  const outOfSpan = CC.estimatePlanting({
    crop: 'lettuce_head',
    env: 'tower',
    sowDate: '2027-10-01',
    fieldDate: '2027-10-10',
    daysToHarvest: 30,
    asOfDate: null,
    nurserySource: 'glass',
    towerSchedule,
    sources
  });
  assert.equal(outOfSpan.hasFigure, false);
  assert.equal(outOfSpan.reason, 'outside-tower-climate-span');
  assert.ok(outOfSpan.unmappedDates.includes('2027-10-16'));

  // Outdoor reference without prior-year outdoor readings gives no figure (no outdoor set points exist)
  const noOutdoorHistory = CC.estimatePlanting({
    crop: 'lettuce_head',
    env: 'tower',
    sowDate: '2027-05-01',
    fieldDate: '2027-05-11',
    daysToHarvest: 30,
    asOfDate: null,
    nurserySource: 'glass',
    towerSchedule,
    sources: {
      glass: sources.glass,
      outdoor: { outdoor: true, readings: [], referenceReadings: [] }
    }
  });
  assert.equal(noOutdoorHistory.hasFigure, false);
  assert.equal(noOutdoorHistory.reason, 'missing-outdoor-reference');
});

t('js/engine.js never imports or calls js/cropclock.js, and inputs remain unmutated', () => {
  const engineCode = fs.readFileSync(path.join(REPO, 'js', 'engine.js'), 'utf8');
  assert.equal(/cropclock|LRFCropClock/i.test(engineCode), false);

  const frozenRow = Object.freeze({ date: '2026-05-01', hour: 12, tempF: 77 });
  const frozenReadings = Object.freeze([frozenRow]);
  const res = CC.sumWindow(Object.freeze({
    crop: 'tomato',
    env: 'heated',
    readings: frozenReadings,
    fromDate: '2026-05-01',
    toDate: '2026-05-01',
    fillMissing: false
  }));
  assert.equal(res.observedHours, 1);
  assert.ok(Math.abs(res.degreeDays - (25 - 10) / 24) < 1e-12);
});

finished = true;
