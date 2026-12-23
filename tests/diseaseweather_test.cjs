'use strict';
/* Greenhouse disease-weather rules (#637, #349 step 2, js/diseaseweather.js).
 * First three tests verify all 45 hourly rows of the three worked nights from #349 Part 2
 * (safe, borderline + Glass GH sensitivity, bad), followed by #637's expected example, +-4% RH
 * sensor sensitivity, missing hours, stuck-at-99%, silent sensor, no humidity sensor, DST spring-forward
 * and fall-back clock changes, cucumber vs tomato divergence, multi-night leaf mold, powdery mildew
 * weekly-only, borrowed lettuce/basil gray mold, three-way monthly comparison, made-up farm integration
 * via farmcore.js and houses.js shapes, and invariants (non-final sourced settings, climate.js reuse,
 * no products or sprays).
 * usage: node diseaseweather_test.cjs <app-dir> <plan.json>
 */
const path = require('path');
const fs = require('fs');
const assert = require('assert');

const [app, planFile] = process.argv.slice(2);
const results = [];
let finished = false;
const t = (name, fn) => {
  try {
    fn();
    results.push({ name, ok: true });
  } catch (e) {
    results.push({ name, ok: false, detail: String((e && e.message) || e).slice(0, 400) });
  }
};
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) {
    failed.push({ name: 'the test ran to its end' });
  }
  console.log(JSON.stringify({
    passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length,
    of: results.length,
    failed: failed.map(f => ({ name: f.name, detail: f.detail }))
  }));
});

global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js');
const E = req('engine.js');
const IO = req('planio.js');
const C = req('climate.js');
req('farmcore.js');
req('housesdata.js');
req('houses.js');
const DW = req('diseaseweather.js');
const Houses = global.LRFHouses;
const HousesData = global.LRFHousesData;

const rawPlan = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const farmPlan = rawPlan.format ? IO.unpack(rawPlan) : IO.split(rawPlan).core;
const farmEng = E.create(farmPlan, Lib);

/* Worked night fixtures verbatim from #349 Part 2, Section 4 (18:00 through 08:00).
 * Tuple: [hour, phase, tempF, rh, dpF, dTdp, vpd, dTleaf, tLeaf, mNom, dpHi, mHi, stateLabel] */
const NIGHT_1_TABLE = [
  [18, 'dusk', 68.0, 68, 57.1, 10.9, 0.75, 1.5, 66.5, 9.4, 58.6, 7.9, 'DRY'],
  [19, 'dusk', 65.0, 72, 55.8, 9.2, 0.59, 1.5, 63.5, 7.7, 57.3, 6.2, 'DRY'],
  [20, 'night', 63.0, 74, 54.6, 8.4, 0.51, 2.0, 61.0, 6.4, 56.0, 5.0, 'DRY'],
  [21, 'night', 62.0, 75, 54.0, 8.0, 0.47, 2.0, 60.0, 6.0, 55.4, 4.6, 'DRY'],
  [22, 'night', 61.5, 76, 53.9, 7.6, 0.45, 2.0, 59.5, 5.6, 55.3, 4.2, 'DRY'],
  [23, 'night', 61.0, 77, 53.7, 7.3, 0.42, 2.0, 59.0, 5.3, 55.1, 3.9, 'DRY'],
  [0, 'night', 61.0, 77, 53.7, 7.3, 0.42, 2.0, 59.0, 5.3, 55.1, 3.9, 'DRY'],
  [1, 'night', 60.5, 78, 53.6, 6.9, 0.40, 2.0, 58.5, 4.9, 55.0, 3.5, 'DRY'],
  [2, 'night', 60.5, 78, 53.6, 6.9, 0.40, 2.0, 58.5, 4.9, 55.0, 3.5, 'DRY'],
  [3, 'night', 60.5, 78, 53.6, 6.9, 0.40, 2.0, 58.5, 4.9, 55.0, 3.5, 'DRY'],
  [4, 'night', 60.0, 78, 53.1, 6.9, 0.39, 2.0, 58.0, 4.9, 54.5, 3.5, 'DRY'],
  [5, 'night', 60.5, 77, 53.3, 7.2, 0.41, 2.0, 58.5, 5.2, 54.6, 3.9, 'DRY'],
  [6, 'sunrise', 63.5, 74, 55.1, 8.4, 0.52, 3.0, 60.5, 5.4, 56.5, 4.0, 'DRY'],
  [7, 'sunrise', 67.5, 68, 56.6, 10.9, 0.74, 3.0, 64.5, 7.9, 58.2, 6.3, 'DRY'],
  [8, 'day', 71.0, 62, 57.3, 13.7, 0.98, 0.0, 71.0, 13.7, 59.1, 11.9, 'DRY']
];

const NIGHT_2_TABLE = [
  [18, 'dusk', 68.0, 76, 60.2, 7.8, 0.56, 1.5, 66.5, 6.3, 61.6, 4.9, 'DRY'],
  [19, 'dusk', 64.5, 82, 58.9, 5.6, 0.37, 1.5, 63.0, 4.1, 60.2, 2.8, 'DRY'],
  [20, 'night', 62.5, 85, 57.9, 4.6, 0.29, 2.0, 60.5, 2.6, 59.2, 1.3, 'DRY'],
  [21, 'night', 61.5, 87, 57.6, 3.9, 0.24, 2.0, 59.5, 1.9, 58.8, 0.7, 'DRY'],
  [22, 'night', 61.0, 88, 57.4, 3.6, 0.22, 2.0, 59.0, 1.6, 58.7, 0.3, 'DRY'],
  [23, 'night', 60.5, 88, 56.9, 3.6, 0.22, 2.0, 58.5, 1.6, 58.2, 0.3, 'DRY'],
  [0, 'night', 60.5, 88, 56.9, 3.6, 0.22, 2.0, 58.5, 1.6, 58.2, 0.3, 'DRY'],
  [1, 'night', 60.0, 90, 57.1, 2.9, 0.18, 2.0, 58.0, 0.9, 58.3, -0.3, 'MAYBE'],
  [2, 'night', 59.5, 91, 56.9, 2.6, 0.16, 2.0, 57.5, 0.6, 58.1, -0.6, 'MAYBE'],
  [3, 'night', 59.5, 92, 57.2, 2.3, 0.14, 2.0, 57.5, 0.3, 58.4, -0.9, 'MAYBE'],
  [4, 'night', 59.5, 91, 56.9, 2.6, 0.16, 2.0, 57.5, 0.6, 58.1, -0.6, 'MAYBE'],
  [5, 'night', 60.0, 90, 57.1, 2.9, 0.18, 2.0, 58.0, 0.9, 58.3, -0.3, 'MAYBE'],
  [6, 'sunrise', 63.5, 91, 60.8, 2.7, 0.18, 3.0, 60.5, -0.3, 62.0, -1.5, 'WET'],
  [7, 'sunrise', 68.0, 85, 63.3, 4.7, 0.35, 3.0, 65.0, 1.7, 64.6, 0.4, 'DRY (evap +0.5h)'],
  [8, 'day', 72.0, 74, 63.3, 8.7, 0.70, 0.0, 72.0, 8.7, 64.8, 7.2, 'DRY']
];

const NIGHT_3_TABLE = [
  [18, 'dusk', 70.0, 84, 64.9, 5.1, 0.40, 1.5, 68.5, 3.6, 66.3, 2.2, 'DRY'],
  [19, 'dusk', 66.5, 90, 63.5, 3.0, 0.22, 1.5, 65.0, 1.5, 64.7, 0.3, 'DRY'],
  [20, 'night', 64.0, 92, 61.6, 2.4, 0.16, 2.0, 62.0, 0.4, 62.8, -0.8, 'MAYBE'],
  [21, 'night', 62.5, 94, 60.7, 1.8, 0.12, 2.0, 60.5, -0.2, 61.9, -1.4, 'WET'],
  [22, 'night', 62.0, 95, 60.6, 1.4, 0.09, 2.0, 60.0, -0.6, 61.7, -1.7, 'WET'],
  [23, 'night', 61.5, 95, 60.1, 1.4, 0.09, 2.0, 59.5, -0.6, 61.2, -1.7, 'WET'],
  [0, 'night', 61.0, 96, 59.9, 1.1, 0.07, 2.0, 59.0, -0.9, 61.0, -2.0, 'WET'],
  [1, 'night', 61.0, 96, 59.9, 1.1, 0.07, 2.0, 59.0, -0.9, 61.0, -2.0, 'WET'],
  [2, 'night', 60.5, 97, 59.6, 0.9, 0.05, 2.0, 58.5, -1.1, 60.5, -2.0, 'WET'],
  [3, 'night', 60.5, 97, 59.6, 0.9, 0.05, 2.0, 58.5, -1.1, 60.5, -2.0, 'WET'],
  [4, 'night', 60.5, 96, 59.4, 1.1, 0.07, 2.0, 58.5, -0.9, 60.5, -2.0, 'WET'],
  [5, 'night', 61.0, 95, 59.6, 1.4, 0.09, 2.0, 59.0, -0.6, 60.7, -1.7, 'WET'],
  [6, 'sunrise', 64.5, 93, 62.4, 2.1, 0.14, 3.0, 61.5, -0.9, 63.6, -2.1, 'WET'],
  [7, 'sunrise', 69.0, 85, 64.3, 4.7, 0.36, 3.0, 66.0, 1.7, 65.6, 0.4, 'DRY (evap +0.5h)'],
  [8, 'day', 73.0, 75, 64.6, 8.4, 0.69, 0.0, 73.0, 8.4, 66.1, 6.9, 'DRY']
];

function addDaysIso(iso, delta) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + delta));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function toHoursReadings(table, eveningDate) {
  const nextDate = addDaysIso(eveningDate, 1);
  return table.map(([hour, , tVal, rh]) => ({
    date: hour >= 18 ? eveningDate : nextDate,
    hour,
    t: tVal,
    rh
  }));
}

function assertWorkedTable(result, table, label) {
  assert.strictEqual(result.hours.length, table.length, `${label}: row count`);
  for (let i = 0; i < table.length; i++) {
    const [hour, phase, tAir, rh, dpF, dTdp, vpd, dTleaf, tLeaf, mNom, dpHi, mHi, stateLabel] = table[i];
    const row = result.hours[i];
    assert.strictEqual(row.hour, hour, `${label}[${i}] hour`);
    assert.strictEqual(row.phase, phase, `${label}[${i}] phase`);
    assert.strictEqual(row.tempF, tAir, `${label}[${i}] tempF`);
    assert.strictEqual(row.rh, rh, `${label}[${i}] rh`);
    assert.strictEqual(row.dewPointF, dpF, `${label}[${i}] dewPointF`);
    assert.strictEqual(row.dewPointMarginF, dTdp, `${label}[${i}] dewPointMarginF`);
    assert.strictEqual(row.vpdKpa, vpd, `${label}[${i}] vpdKpa`);
    assert.strictEqual(row.leafOffsetF, dTleaf, `${label}[${i}] leafOffsetF`);
    assert.strictEqual(row.leafTempF, tLeaf, `${label}[${i}] leafTempF`);
    assert.strictEqual(row.marginNominalF, mNom, `${label}[${i}] marginNominalF`);
    assert.strictEqual(row.dewPointHighF, dpHi, `${label}[${i}] dewPointHighF`);
    assert.strictEqual(row.marginHighF, mHi, `${label}[${i}] marginHighF`);
    assert.strictEqual(row.stateLabel, stateLabel, `${label}[${i}] stateLabel`);
  }
}

const riskBy = (res, id) => res.risks.find(r => r.id === id);

// ── 1. Worked Night 1 (Safe) — all 15 hourly rows & counts ──
t('worked night 1 (safe), hour by hour (#349): all 15 rows, counts, all 4 crops silent and leaf mold resets', () => {
  const res = DW.judgeNight({
    house: 'House A',
    date: '2027-03-21',
    readings: toHoursReadings(NIGHT_1_TABLE, '2027-03-21'),
    crops: ['tomato', 'cucumber', 'lettuce', 'basil'],
    prior: { leafMoldStreakNights: 4, borderlineStreakNights: 1 }
  });
  assertWorkedTable(res, NIGHT_1_TABLE, 'Night 1');
  assert.deepStrictEqual(res.counts, {
    wetHours: 0,
    maybeHours: 0,
    evapLagHours: 0,
    effectiveWetHours: 0,
    maxContinuousWetHours: 0,
    rh85Hours: 0,
    rh90Hours: 0,
    darkRh95Hours: 0,
    darkRh95BandHours: 0,
    lowVpdHours: 0,
    postSunriseWetHours: 0,
    wetWindowTempRangeF: null
  });
  assert.strictEqual(res.status, 'safe');
  assert.strictEqual(res.level, 'safe');
  assert.strictEqual(res.wouldSpeak, false);
  assert.strictEqual(res.spoken, null);
  assert.strictEqual(riskBy(res, 'tomato-gray-mold').level, 'safe');
  assert.strictEqual(riskBy(res, 'tomato-leaf-mold').level, 'safe');
  assert.strictEqual(riskBy(res, 'tomato-leaf-mold').metrics.streakNights, 0);
  assert.strictEqual(res.nextPrior.leafMoldStreakNights, 0);
  assert.strictEqual(res.nextPrior.borderlineStreakNights, 0);
  assert.strictEqual(riskBy(res, 'cucumber-downy-mildew').level, 'safe');
  assert.strictEqual(riskBy(res, 'cucumber-powdery-mildew').level, 'weekly-scout');
  assert.strictEqual(riskBy(res, 'lettuce-downy-mildew').level, 'safe');
  assert.strictEqual(riskBy(res, 'lettuce-gray-mold').level, 'safe');
  assert.strictEqual(riskBy(res, 'basil-downy-mildew').level, 'safe');
  assert.strictEqual(riskBy(res, 'basil-gray-mold').level, 'safe');
});

// ── 2. Worked Night 2 (Borderline) + Glass GH sensitivity + flat sunrise ──
t('worked night 2 (borderline) and Glass GH sensitivity, hour by hour (#349): all 15 rows, per-crop watch rules, and single-glass escalation', () => {
  const readings = toHoursReadings(NIGHT_2_TABLE, '2027-03-21');
  const tom = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings, crops: ['tomato'] });
  assertWorkedTable(tom, NIGHT_2_TABLE, 'Night 2');
  assert.deepStrictEqual(tom.counts, {
    wetHours: 1,
    maybeHours: 5,
    evapLagHours: 0.5,
    effectiveWetHours: 4,
    maxContinuousWetHours: 1,
    rh85Hours: 12,
    rh90Hours: 6,
    darkRh95Hours: 0,
    darkRh95BandHours: 3,
    lowVpdHours: 6,
    postSunriseWetHours: 1,
    wetWindowTempRangeF: [59.5, 63.5]
  });
  assert.strictEqual(tom.level, 'watch');
  assert.strictEqual(riskBy(tom, 'tomato-gray-mold').level, 'watch');
  assert.strictEqual(riskBy(tom, 'tomato-leaf-mold').level, 'safe');
  assert.strictEqual(riskBy(tom, 'tomato-leaf-mold').metrics.streakNights, 1);
  assert.strictEqual(riskBy(tom, 'tomato-leaf-mold').metrics.alertDue, false);
  // Isolated tomato-only borderline night stays silent unless pruned
  assert.strictEqual(tom.wouldSpeak, false);
  assert.strictEqual(tom.spoken, null);

  const tomPruned = DW.judgeNight({
    house: 'House A',
    date: '2027-03-21',
    readings,
    crops: ['tomato'],
    events: { tomatoPrunedHoursAgo: 10 }
  });
  assert.strictEqual(riskBy(tomPruned, 'tomato-gray-mold').level, 'bad');
  assert.strictEqual(tomPruned.wouldSpeak, true);

  // Fast wet-leaf crops speak a low-key Watch line on Night 2
  const cuke = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings, crops: ['cucumber'] });
  assert.strictEqual(riskBy(cuke, 'cucumber-downy-mildew').level, 'watch');
  assert.strictEqual(riskBy(cuke, 'cucumber-powdery-mildew').level, 'weekly-scout');
  assert.strictEqual(cuke.wouldSpeak, true);
  assert.strictEqual(cuke.spoken.level, 'watch');
  assert.strictEqual(cuke.spoken.count, 1);

  const lettuce = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings, crops: ['lettuce'] });
  assert.strictEqual(riskBy(lettuce, 'lettuce-downy-mildew').level, 'watch');
  assert.strictEqual(riskBy(lettuce, 'lettuce-gray-mold').level, 'watch');
  assert.strictEqual(riskBy(lettuce, 'lettuce-gray-mold').borrowed, true);
  assert.strictEqual(lettuce.borrowedRisks.length, 1);
  assert.strictEqual(lettuce.borrowedRisks[0].borrowedFrom, 'tomato-gray-mold');
  assert.strictEqual(lettuce.wouldSpeak, true);

  const basilUncut = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings, crops: ['basil'] });
  assert.strictEqual(riskBy(basilUncut, 'basil-downy-mildew').level, 'watch');
  assert.strictEqual(riskBy(basilUncut, 'basil-gray-mold').level, 'safe');
  const basilCut = DW.judgeNight({
    house: 'House A',
    date: '2027-03-21',
    readings,
    crops: ['basil'],
    events: { basilCutHoursAgo: 18 }
  });
  assert.strictEqual(riskBy(basilCut, 'basil-gray-mold').level, 'watch');
  assert.strictEqual(riskBy(basilCut, 'basil-gray-mold').borrowed, true);

  // Glass GH sensitivity check from #349 Part 2: exact same Night 2 readings -> 6 h WET, 6 h MAYBE, 9.0 h effective -> Bad
  const glassHouse = HousesData.find(h => h.id === 'glass');
  const glass = DW.judgeNight({ house: glassHouse, date: '2027-03-21', readings, crops: ['tomato', 'cucumber'] });
  assert.strictEqual(glass.usedSettings.offsets.preset, 'singleGlass');
  assert.strictEqual(glass.counts.wetHours, 6);
  assert.strictEqual(glass.counts.maybeHours, 6);
  assert.strictEqual(glass.counts.evapLagHours, 0);
  assert.strictEqual(glass.counts.effectiveWetHours, 9);
  assert.strictEqual(glass.level, 'bad');
  assert.strictEqual(riskBy(glass, 'tomato-gray-mold').level, 'bad');
  assert.strictEqual(riskBy(glass, 'cucumber-downy-mildew').level, 'bad');
  assert.strictEqual(glass.wouldSpeak, true);

  // Flat/cloudy sunrise (< 3.0 F/h rise) uses sunriseFlatF (2.0 F) instead of sunriseWarmingF (3.0 F)
  const flatMorning = NIGHT_2_TABLE.map(row => [...row]);
  flatMorning[12][2] = 61.5; // +1.5 F from 05:00 (60.0 F) -> flat sunrise offset 2.0 F, NOT 3.0 F
  const flatRes = DW.judgeNight({
    house: 'House A',
    date: '2027-03-21',
    readings: toHoursReadings(flatMorning, '2027-03-21'),
    crops: ['tomato']
  });
  assert.strictEqual(flatRes.hours[12].leafOffsetF, 2.0);
  assert.strictEqual(flatRes.hours[12].state, 'MAYBE');

  // Leaving WET directly into DRY at RH < 85% (80%) adds NO evaporation carryover
  const dryMorning = NIGHT_2_TABLE.map(row => [...row]);
  dryMorning[13][3] = 80; // 07:00 drops to 80% RH (< 85%) right after 06:00 WET
  const dryEvapRes = DW.judgeNight({
    house: 'House A',
    date: '2027-03-21',
    readings: toHoursReadings(dryMorning, '2027-03-21'),
    crops: ['tomato']
  });
  assert.strictEqual(dryEvapRes.counts.evapLagHours, 0);

  // Saturation cap (RH >= 96%) forces WET even when nominal leaf margin M_nom > 0 (e.g. small 0.5 F offset)
  const satNight = NIGHT_1_TABLE.map(([h, p], idx) => [h, p, 65.0, idx === 5 ? 96 : 70]);
  const satRes = DW.judgeNight({
    house: 'House A',
    date: '2027-03-21',
    readings: toHoursReadings(satNight, '2027-03-21'),
    crops: ['tomato'],
    offsets: { duskF: 0.5, nightF: 0.5, sunriseWarmingF: 0.5, sunriseFlatF: 0.5, dayF: 0 }
  });
  assert.ok(satRes.hours[5].marginNominalF > 0);
  assert.strictEqual(satRes.hours[5].state, 'WET');
});

// ── 3. Worked Night 3 (Bad) — all 15 hourly rows, counts, and single-line speaking cap ──
t('worked night 3 (bad), hour by hour (#349): all 15 rows, counts, all 4 crops, and hard 1-line speaking cap', () => {
  const readings = toHoursReadings(NIGHT_3_TABLE, '2027-03-21');
  const res = DW.judgeNight({
    house: 'House A',
    date: '2027-03-21',
    readings,
    crops: ['tomato', 'cucumber', 'lettuce', 'basil']
  });
  assertWorkedTable(res, NIGHT_3_TABLE, 'Night 3');
  assert.deepStrictEqual(res.counts, {
    wetHours: 10,
    maybeHours: 1,
    evapLagHours: 0.5,
    effectiveWetHours: 11,
    maxContinuousWetHours: 10,
    rh85Hours: 13,
    rh90Hours: 12,
    darkRh95Hours: 8,
    darkRh95BandHours: 10,
    lowVpdHours: 11,
    postSunriseWetHours: 1,
    wetWindowTempRangeF: [60.5, 64.5]
  });
  assert.strictEqual(res.level, 'bad');
  assert.strictEqual(riskBy(res, 'tomato-gray-mold').level, 'bad');
  assert.strictEqual(riskBy(res, 'tomato-leaf-mold').level, 'safe'); // night 1 of 5 (#1018)
  assert.strictEqual(riskBy(res, 'tomato-leaf-mold').metrics.streakNights, 1);
  assert.strictEqual(riskBy(res, 'cucumber-downy-mildew').level, 'bad');
  assert.strictEqual(riskBy(res, 'cucumber-downy-mildew').metrics.heavySporulation, true);
  assert.strictEqual(riskBy(res, 'cucumber-powdery-mildew').level, 'weekly-scout');
  assert.strictEqual(riskBy(res, 'cucumber-powdery-mildew').nightWarning, false);
  assert.strictEqual(riskBy(res, 'lettuce-downy-mildew').level, 'bad');
  assert.strictEqual(riskBy(res, 'lettuce-gray-mold').level, 'bad');
  assert.strictEqual(riskBy(res, 'lettuce-gray-mold').borrowed, true);
  assert.strictEqual(riskBy(res, 'basil-downy-mildew').level, 'bad');
  assert.strictEqual(riskBy(res, 'basil-downy-mildew').metrics.infectionBad, true);
  assert.strictEqual(riskBy(res, 'basil-downy-mildew').metrics.sporulationBad, true);
  assert.strictEqual(riskBy(res, 'basil-gray-mold').level, 'bad');
  assert.strictEqual(riskBy(res, 'basil-gray-mold').borrowed, true);
  assert.strictEqual(res.borrowedRisks.length, 2);
  // Hard cap: at most ONE line even when 6+ diseases fire simultaneously
  assert.strictEqual(res.wouldSpeak, true);
  assert.strictEqual(res.spoken.count, 1);
  assert.strictEqual(res.spoken.level, 'bad');
  assert.deepStrictEqual(res.spoken.scoutDays, [3, 5]);

  // Night 2 of humid streak stays safe for leaf mold (retired two-night rule is gone); night 5 triggers Bad + alertDue
  const night2Streak = DW.judgeNight({
    house: 'House A',
    date: '2027-03-22',
    readings: toHoursReadings(NIGHT_3_TABLE, '2027-03-22'),
    crops: ['tomato'],
    prior: res.nextPrior
  });
  assert.strictEqual(riskBy(night2Streak, 'tomato-leaf-mold').level, 'safe');
  assert.strictEqual(riskBy(night2Streak, 'tomato-leaf-mold').metrics.streakNights, 2);
  const night5Streak = DW.judgeNight({
    house: 'House A',
    date: '2027-03-25',
    readings: toHoursReadings(NIGHT_3_TABLE, '2027-03-25'),
    crops: ['tomato'],
    prior: { leafMoldStreakNights: 4, borderlineStreakNights: 0 }
  });
  assert.strictEqual(riskBy(night5Streak, 'tomato-leaf-mold').level, 'bad');
  assert.strictEqual(riskBy(night5Streak, 'tomato-leaf-mold').metrics.streakNights, 5);
  assert.strictEqual(riskBy(night5Streak, 'tomato-leaf-mold').metrics.alertDue, true);
});

// ── 4. Expected example from #637 (57 F, 9 pm to 6 am, 97% vs 80% RH) ──
t('expected example (#637): House A tomatoes 9 pm to 6 am at 57 F and 97% RH is bad (10 wet h vs 5), at 80% RH silent', () => {
  const makeNight = rh => [21, 22, 23, 0, 1, 2, 3, 4, 5, 6].map(hour => ({
    date: hour >= 21 ? '2027-04-15' : '2027-04-16',
    hour,
    t: 57,
    rh
  }));
  const bad = DW.judgeNight({ house: 'House A', date: '2027-04-15', readings: makeNight(97), crops: ['tomato'] });
  assert.strictEqual(bad.counts.wetHours, 10);
  assert.strictEqual(bad.counts.effectiveWetHours, 10);
  assert.strictEqual(riskBy(bad, 'tomato-gray-mold').level, 'bad');
  assert.strictEqual(bad.level, 'bad');
  assert.strictEqual(bad.wouldSpeak, true);
  assert.strictEqual(bad.spoken.count, 1);

  const quiet = DW.judgeNight({ house: 'House A', date: '2027-04-15', readings: makeNight(80), crops: ['tomato'] });
  assert.strictEqual(quiet.counts.wetHours, 0);
  assert.strictEqual(quiet.counts.effectiveWetHours, 0);
  assert.strictEqual(riskBy(quiet, 'tomato-gray-mold').level, 'safe');
  assert.strictEqual(quiet.level, 'safe');
  assert.strictEqual(quiet.wouldSpeak, false);
  assert.strictEqual(quiet.spoken, null);
});

// ── 5. Sensor error of +-4 points of humidity either way on all three nights ──
t('sensor error of +-4 points RH either way: Night 1 unchanged, Night 2 changes both ways, Night 3 stays bad', () => {
  const s1 = DW.sensorSensitivity({
    house: 'House A',
    date: '2027-03-21',
    readings: toHoursReadings(NIGHT_1_TABLE, '2027-03-21'),
    crops: ['tomato', 'cucumber']
  }, 4);
  assert.strictEqual(s1.base.level, 'safe');
  assert.strictEqual(s1.minus.level, 'safe');
  assert.strictEqual(s1.plus.level, 'safe');
  assert.strictEqual(s1.changed, false);

  const s2Tom = DW.sensorSensitivity({
    house: 'House A',
    date: '2027-03-21',
    readings: toHoursReadings(NIGHT_2_TABLE, '2027-03-21'),
    crops: ['tomato']
  }, 4);
  assert.strictEqual(s2Tom.base.level, 'watch');
  assert.strictEqual(s2Tom.minus.level, 'safe');
  assert.strictEqual(s2Tom.minus.counts.effectiveWetHours, 0.5);
  assert.strictEqual(s2Tom.plus.level, 'bad');
  assert.strictEqual(s2Tom.plus.counts.wetHours, 6);
  assert.strictEqual(s2Tom.plus.counts.effectiveWetHours, 8.5);
  assert.strictEqual(s2Tom.changedOnMinus, true);
  assert.strictEqual(s2Tom.changedOnPlus, true);
  assert.strictEqual(s2Tom.changed, true);

  const s2Cuke = DW.sensorSensitivity({
    house: 'House A',
    date: '2027-03-21',
    readings: toHoursReadings(NIGHT_2_TABLE, '2027-03-21'),
    crops: ['cucumber']
  }, 4);
  assert.strictEqual(s2Cuke.base.level, 'watch');
  assert.strictEqual(s2Cuke.base.wouldSpeak, true);
  assert.strictEqual(s2Cuke.minus.level, 'safe');
  assert.strictEqual(s2Cuke.minus.wouldSpeak, false);
  assert.strictEqual(s2Cuke.plus.level, 'bad');
  assert.strictEqual(s2Cuke.plus.wouldSpeak, true);

  const s3 = DW.sensorSensitivity({
    house: 'House A',
    date: '2027-03-21',
    readings: toHoursReadings(NIGHT_3_TABLE, '2027-03-21'),
    crops: ['tomato', 'cucumber', 'lettuce', 'basil']
  }, 4);
  assert.strictEqual(s3.base.level, 'bad');
  assert.strictEqual(s3.minus.level, 'bad');
  assert.strictEqual(s3.minus.counts.wetHours, 2);
  assert.strictEqual(s3.minus.counts.maybeHours, 8);
  assert.strictEqual(s3.minus.counts.effectiveWetHours, 6);
  assert.strictEqual(s3.plus.level, 'bad');
  assert.strictEqual(s3.plus.counts.wetHours, 11);
  assert.strictEqual(s3.plus.counts.effectiveWetHours, 12);
  assert.strictEqual(s3.changed, false);
});

// ── 6. Missing hours, steady 99% counts as wet (#1018), silent sensor, no humidity sensor ──
t('missing hours, steady 99% counts as wet, silent sensor, and no humidity sensor each answer sensibly and name what was missing', () => {
  // (a) 4 missing hours mid-night break continuous WET streak and evap carryover
  const partialNight3 = toHoursReadings(NIGHT_3_TABLE, '2027-03-21').filter(r => ![23, 0, 1, 2].includes(r.hour));
  const partial = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: partialNight3, crops: ['tomato'] });
  assert.strictEqual(partial.dataQuality.status, 'partial');
  assert.strictEqual(partial.dataQuality.missingHours, 4);
  assert.deepStrictEqual(partial.dataQuality.missingSlots, ['23:00', '00:00', '01:00', '02:00']);
  assert.strictEqual(partial.counts.wetHours, 6);
  assert.strictEqual(partial.counts.maxContinuousWetHours, 4); // 03:00..06:00, not bridged across gap!
  assert.ok(partial.dataQuality.missingNote.includes('4 of 15 hours missing'));
  assert.ok(partial.spoken.line.includes('4 of 15 hours missing'));

  // Missing hour between WET (06:00) and DRY 85% (08:00) does NOT carry evaporation across gap
  const gapBeforeDry = toHoursReadings(NIGHT_2_TABLE, '2027-03-21').filter(r => r.hour !== 7);
  gapBeforeDry[gapBeforeDry.length - 1].rh = 85;
  const noEvapBridge = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: gapBeforeDry, crops: ['tomato'] });
  assert.strictEqual(noEvapBridge.counts.evapLagHours, 0);

  // Too few quiet hours (< 50% coverage) -> incomplete / unknown, never falsely safe
  const sparseDry = toHoursReadings(NIGHT_1_TABLE, '2027-03-21').slice(0, 4);
  const sparse = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: sparseDry, crops: ['tomato'] });
  assert.strictEqual(sparse.status, 'sensor-silent');
  assert.strictEqual(sparse.level, 'unknown');
  assert.strictEqual(sparse.wouldSpeak, false);
  assert.ok(sparse.dataQuality.missingNote.includes('after 21:00'));

  // Trailing silence AFTER 6 WET hours still reports observed bad risk while naming what went silent
  const wetThenSilent = toHoursReadings(NIGHT_3_TABLE, '2027-03-21').slice(0, 9); // 18:00..02:00 (6 WET), silent 03:00..08:00
  const wts = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: wetThenSilent, crops: ['tomato'] });
  assert.strictEqual(wts.level, 'bad');
  assert.strictEqual(wts.dataQuality.sensorIssue, 'silent-after');
  assert.strictEqual(wts.dataQuality.missingHours, 6);
  assert.ok(wts.dataQuality.missingNote.includes('after 02:00'));

  // Zero readings -> sensor-silent
  const silent = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: [], crops: ['tomato'] });
  assert.strictEqual(silent.status, 'sensor-silent');
  assert.strictEqual(silent.dataQuality.missingHours, 15);
  assert.strictEqual(silent.wouldSpeak, false);
  assert.ok(/silent/i.test(silent.sensorNote));

  // No humidity sensor (rh = 0 or null all night, like Glass GH today) -> "No humidity sensor", 0 disease lines
  const noRhReadings = toHoursReadings(NIGHT_3_TABLE, '2027-03-21').map(r => ({ ...r, rh: 0 }));
  const noRh = DW.judgeNight({ house: 'Glass GH', date: '2027-03-21', readings: noRhReadings, crops: ['tomato'] });
  assert.strictEqual(noRh.status, 'no-humidity-sensor');
  assert.strictEqual(noRh.sensorNote, 'No humidity sensor');
  assert.strictEqual(noRh.wouldSpeak, false);
  assert.strictEqual(noRh.risks.length, 0);

  // Steady 99% RH all night counts as WET, not as a stuck sensor (#1018)
  const steady99AllNight = toHoursReadings(NIGHT_1_TABLE, '2027-03-21').map(r => ({ ...r, rh: 99 }));
  const s99a = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: steady99AllNight, crops: ['tomato', 'cucumber'] });
  assert.strictEqual(s99a.status, 'bad');
  assert.strictEqual(s99a.dataQuality.sensorStuck, false);
  assert.strictEqual(s99a.counts.wetHours, 15);
  assert.strictEqual(s99a.wouldSpeak, true);
  assert.strictEqual(riskBy(s99a, 'tomato-gray-mold').level, 'bad');
  assert.strictEqual(riskBy(s99a, 'cucumber-downy-mildew').level, 'bad');

  // Steady 99% through a warm morning rise (60 -> 72 F) counts as WET, not stuck (#1018)
  const steady99Warm = toHoursReadings(NIGHT_3_TABLE, '2027-03-21').map(r => (
    [0, 1, 2, 3, 4, 5, 6, 7, 8].includes(r.hour) ? { ...r, rh: 99 } : r
  ));
  const s99b = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: steady99Warm, crops: ['tomato'] });
  assert.strictEqual(s99b.status, 'bad');
  assert.strictEqual(s99b.dataQuality.sensorStuck, false);
  assert.strictEqual(s99b.wouldSpeak, true);

  // Steady 99% across warm midday hours does NOT reject the night either (#1018)
  const steady99Midday = [
    ...toHoursReadings(NIGHT_3_TABLE, '2027-03-21'),
    { date: '2027-03-22', hour: 11, t: 74, rh: 99 },
    { date: '2027-03-22', hour: 12, t: 76, rh: 99 },
    { date: '2027-03-22', hour: 13, t: 77, rh: 99 }
  ];
  const s99c = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: steady99Midday, crops: ['tomato'] });
  assert.strictEqual(s99c.status, 'bad');
  assert.strictEqual(s99c.dataQuality.sensorStuck, false);
  assert.strictEqual(s99c.wouldSpeak, true);

  // Legitimate saturated night peaking at 99% for 3 hours overnight then drying to 75% at 08:00 stays Bad
  const realPeak99 = toHoursReadings(NIGHT_3_TABLE, '2027-03-21').map(r => (
    [1, 2, 3].includes(r.hour) ? { ...r, rh: 99 } : r
  ));
  const notStuck = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: realPeak99, crops: ['tomato'] });
  assert.strictEqual(notStuck.status, 'bad');
  assert.strictEqual(notStuck.dataQuality.sensorStuck, false);
  assert.strictEqual(notStuck.wouldSpeak, true);

  // Cooling saturated night (72 -> 65 F at 99% RH 18:00-23:00, then 98% overnight falling to 75% at 08:00) stays Bad
  const coolingSaturated = [
    [18, 72.0, 99], [19, 70.0, 99], [20, 68.0, 99], [21, 67.0, 99], [22, 66.0, 99], [23, 65.0, 99],
    [0, 64.0, 98], [1, 63.0, 98], [2, 62.0, 98], [3, 61.0, 98], [4, 60.0, 98], [5, 60.5, 98],
    [6, 63.5, 98], [7, 67.5, 90], [8, 71.0, 75]
  ].map(([hour, tVal, rh]) => ({
    date: hour >= 18 ? '2027-03-21' : '2027-03-22',
    hour,
    t: tVal,
    rh
  }));
  const coolRes = DW.judgeNight({ house: 'House A', date: '2027-03-21', readings: coolingSaturated, crops: ['tomato'] });
  assert.strictEqual(coolRes.status, 'bad');
  assert.strictEqual(coolRes.dataQuality.sensorStuck, false);
  assert.strictEqual(coolRes.counts.wetHours, 14);
  assert.strictEqual(coolRes.wouldSpeak, true);
  assert.strictEqual(coolRes.spoken.count, 1);
});

// ── 7. Clock change nights: Spring Forward (14 h) and Fall Back (16 h) ──
t('clock change nights (DST spring-forward 14 h and fall-back 16 h) count real hours without false gaps or dropped repeats', () => {
  // Spring forward: 2027-03-13 -> 2027-03-14 in America/New_York (02:00 does not exist -> 14 real hours)
  const springStartMs = Date.parse('2027-03-13T23:00:00Z'); // 18:00 EST (-05:00)
  const springReadings = [];
  for (let i = 0; i < 14; i++) {
    const wet = i >= 3 && i <= 11; // 21:00 EST .. 06:00 EDT = 9 real continuous hours across DST jump!
    springReadings.push({
      at: new Date(springStartMs + i * 3600000).toISOString(),
      tempF: wet ? 61.0 : 68.0,
      rh: wet ? 96 : 72
    });
  }
  const spring = DW.judgeNight({
    house: 'House A',
    date: '2027-03-13',
    readings: springReadings,
    crops: ['tomato'],
    timeZone: 'America/New_York'
  });
  assert.strictEqual(spring.clockChange, 'spring-forward');
  assert.strictEqual(spring.dataQuality.expectedHours, 14);
  assert.strictEqual(spring.dataQuality.observedHours, 14);
  assert.strictEqual(spring.dataQuality.missingHours, 0);
  assert.strictEqual(spring.hours.some(h => h.hour === 2), false);
  assert.strictEqual(spring.counts.wetHours, 9);
  assert.strictEqual(spring.counts.maxContinuousWetHours, 9); // unbroken across 01:00 -> 03:00 jump
  assert.strictEqual(spring.level, 'bad');

  // Fall back: 2027-11-06 -> 2027-11-07 in America/New_York (two 01:00 hours -> 16 real hours)
  const fallStartMs = Date.parse('2027-11-06T22:00:00Z'); // 18:00 EDT (-04:00)
  const fallReadings = [];
  for (let i = 0; i < 16; i++) {
    // Make ONLY the two 01:00 hours (i=7 EDT, i=8 EST) wet at 68 F -> 2 real wet hours (warm band needs 2 h)
    const wet = i === 7 || i === 8;
    fallReadings.push({
      at: new Date(fallStartMs + i * 3600000).toISOString(),
      tempF: 68.0,
      rh: wet ? 96 : 70
    });
  }
  const fall = DW.judgeNight({
    house: 'House A',
    date: '2027-11-06',
    readings: fallReadings,
    crops: ['cucumber'],
    timeZone: 'America/New_York'
  });
  assert.strictEqual(fall.clockChange, 'fall-back');
  assert.strictEqual(fall.dataQuality.expectedHours, 16);
  assert.strictEqual(fall.dataQuality.observedHours, 16);
  assert.strictEqual(fall.dataQuality.missingHours, 0);
  assert.strictEqual(fall.hours[7].slot, '01:00');
  assert.strictEqual(fall.hours[8].slot, '01:00 (2nd)');
  assert.strictEqual(fall.counts.wetHours, 2); // BOTH 01:00 hours counted -> crosses cucumber DM 2 h bar at 68 F!
  assert.strictEqual(riskBy(fall, 'cucumber-downy-mildew').level, 'bad');

  // Naive local-clock log missing the repeated 01:00 on fall-back reports 1 missing hour cleanly
  const naiveFall = [18, 19, 20, 21, 22, 23, 0, 1, 2, 3, 4, 5, 6, 7, 8].map(hour => ({
    date: hour >= 18 ? '2027-11-06' : '2027-11-07',
    hour,
    t: 62,
    rh: 72
  }));
  const fallGap = DW.judgeNight({
    house: 'House A',
    date: '2027-11-06',
    readings: naiveFall,
    crops: ['tomato'],
    timeZone: 'America/New_York'
  });
  assert.strictEqual(fallGap.clockChange, 'fall-back');
  assert.strictEqual(fallGap.dataQuality.expectedHours, 16);
  assert.strictEqual(fallGap.dataQuality.missingHours, 1);
  assert.deepStrictEqual(fallGap.dataQuality.missingSlots, ['01:00 (2nd)']);
  assert.ok(fallGap.dataQuality.missingNote.includes('fall-back'));
});

// ── 8. Cucumber house vs tomato house on the same night, temperature bands, five-night leaf mold, powdery mildew, basil split ──
t('cucumber house and tomato house answer differently on the same night, with temperature gates and multi-night leaf mold', () => {
  // (a) Cucumber downy mildew Ontario temperature bands (2 h >= 68 F, 6 h at 59-68 F, 12 h at 50-59 F; watch = half)
  const makeWetHours = (idxs, tempF) => {
    const rows = NIGHT_1_TABLE.map(r => [...r]);
    for (const idx of idxs) {
      rows[idx][2] = tempF;
      rows[idx][3] = 96;
    }
    return toHoursReadings(rows, '2027-05-10');
  };
  // 3 wet hours at 68 F: Cucumber = Bad (needs 2 h), Tomato = Safe (needs 5 h)
  const warmShortReadings = makeWetHours([3, 4, 5], 68.0);
  const cukeWarmShort = DW.judgeNight({ house: 'House B', date: '2027-05-10', readings: warmShortReadings, crops: ['cucumber'] });
  const tomWarmShort = DW.judgeNight({ house: 'House A', date: '2027-05-10', readings: warmShortReadings, crops: ['tomato'] });
  assert.strictEqual(cukeWarmShort.level, 'bad');
  assert.strictEqual(riskBy(cukeWarmShort, 'cucumber-downy-mildew').metrics.neededHours, 2);
  assert.strictEqual(cukeWarmShort.wouldSpeak, true);
  assert.strictEqual(cukeWarmShort.spoken.diseaseId, 'cucumber-downy-mildew');
  assert.strictEqual(tomWarmShort.level, 'safe');
  assert.strictEqual(tomWarmShort.wouldSpeak, false);

  // 0 nominal WET hours + 5 MAYBE hours at 68 F (effective 2.5 h >= 2 h) stays Watch, NOT Bad (needs at least 1 nominal WET hour)
  const maybeOnlyWarm = NIGHT_1_TABLE.map(r => [...r]);
  for (const idx of [3, 4, 5, 6, 7]) {
    maybeOnlyWarm[idx][2] = 68.0;
    maybeOnlyWarm[idx][3] = 91; // MAYBE inside +4% sensor band, nominal DRY
  }
  const cukeMaybeWarm = DW.judgeNight({ house: 'House B', date: '2027-05-10', readings: toHoursReadings(maybeOnlyWarm, '2027-05-10'), crops: ['cucumber'] });
  assert.strictEqual(cukeMaybeWarm.counts.wetHours, 0);
  assert.strictEqual(cukeMaybeWarm.counts.effectiveWetHours, 2.5);
  assert.strictEqual(riskBy(cukeMaybeWarm, 'cucumber-downy-mildew').level, 'watch');

  // 3 wet hours at 62 F (mild band 59-68 F needs 6 h): Cucumber = Watch (3 >= 3), NOT Bad!
  const mildShortReadings = makeWetHours([3, 4, 5], 62.0);
  const cukeMildShort = DW.judgeNight({ house: 'House B', date: '2027-05-10', readings: mildShortReadings, crops: ['cucumber'] });
  assert.strictEqual(riskBy(cukeMildShort, 'cucumber-downy-mildew').metrics.neededHours, 6);
  assert.strictEqual(riskBy(cukeMildShort, 'cucumber-downy-mildew').level, 'watch');
  // 6 wet hours at 62 F crosses mild band -> Bad
  const cukeMildBad = DW.judgeNight({ house: 'House B', date: '2027-05-10', readings: makeWetHours([2, 3, 4, 5, 6, 7], 62.0), crops: ['cucumber'] });
  assert.strictEqual(riskBy(cukeMildBad, 'cucumber-downy-mildew').level, 'bad');
  // 6 wet hours at 54 F (cool band 50-59 F needs 12 h): Watch (6 >= 6), NOT Bad; 12 wet hours at 54 F -> Bad
  const cukeCoolWatch = DW.judgeNight({ house: 'House B', date: '2027-05-10', readings: makeWetHours([2, 3, 4, 5, 6, 7], 54.0), crops: ['cucumber'] });
  assert.strictEqual(riskBy(cukeCoolWatch, 'cucumber-downy-mildew').metrics.neededHours, 12);
  assert.strictEqual(riskBy(cukeCoolWatch, 'cucumber-downy-mildew').level, 'watch');
  const cukeCoolBad = DW.judgeNight({ house: 'House B', date: '2027-05-10', readings: makeWetHours([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11], 54.0), crops: ['cucumber'] });
  assert.strictEqual(riskBy(cukeCoolBad, 'cucumber-downy-mildew').level, 'bad');

  // (b) Warm 79 F wet night (6 WET hours at 79 F): Cucumber DM active (50–81 F) -> Bad; Tomato gray mold inactive (> 77 F) -> Safe
  const warmWet = NIGHT_1_TABLE.map(r => [...r]);
  for (const idx of [3, 4, 5, 6, 7, 8]) {
    warmWet[idx][2] = 79.0;
    warmWet[idx][3] = 96;
  }
  const warmReadings = toHoursReadings(warmWet, '2027-07-10');
  const cukeWarm = DW.judgeNight({ house: 'House B', date: '2027-07-10', readings: warmReadings, crops: ['cucumber'] });
  const tomWarm = DW.judgeNight({ house: 'House A', date: '2027-07-10', readings: warmReadings, crops: ['tomato'] });
  assert.strictEqual(riskBy(cukeWarm, 'cucumber-downy-mildew').level, 'bad');
  assert.strictEqual(cukeWarm.wouldSpeak, true);
  assert.strictEqual(riskBy(tomWarm, 'tomato-gray-mold').level, 'safe');
  assert.strictEqual(tomWarm.wouldSpeak, false);

  // (c) Hot 85 F wet night (10 WET hours): temperature gates suppress Botrytis, cucumber DM, lettuce DM, basil DM
  const hotWet = NIGHT_3_TABLE.map(([h, p, , rh]) => [h, p, 85.0, rh]);
  const hotRes = DW.judgeNight({
    house: 'House A',
    date: '2027-07-20',
    readings: toHoursReadings(hotWet, '2027-07-20'),
    crops: ['tomato', 'cucumber', 'lettuce', 'basil']
  });
  assert.strictEqual(riskBy(hotRes, 'tomato-gray-mold').level, 'safe');
  assert.strictEqual(riskBy(hotRes, 'cucumber-downy-mildew').level, 'safe');
  assert.strictEqual(riskBy(hotRes, 'lettuce-downy-mildew').level, 'safe');
  assert.strictEqual(riskBy(hotRes, 'basil-downy-mildew').level, 'safe');
  assert.strictEqual(riskBy(hotRes, 'tomato-leaf-mold').level, 'safe'); // 50–90 F tracks night 1 of 5
  assert.strictEqual(riskBy(hotRes, 'tomato-leaf-mold').metrics.streakNights, 1);
  assert.strictEqual(hotRes.wouldSpeak, false);

  // (d) Five-night leaf mold alert (#1018): 10 h at 86% RH stays silent nights 1–4, alerts on night 5, stays silent nights 6–11, reminds on night 12
  const humidNoDew = NIGHT_1_TABLE.map(([h, p, tAir], idx) => [h, p, tAir, idx >= 2 && idx <= 11 ? 86 : 70]);
  let lmPrior;
  for (let day = 1; day <= 12; day++) {
    const iso = `2027-05-${String(day).padStart(2, '0')}`;
    const res = DW.judgeNight({
      house: 'House A',
      date: iso,
      readings: toHoursReadings(humidNoDew, iso),
      crops: ['tomato'],
      prior: lmPrior
    });
    const lm = riskBy(res, 'tomato-leaf-mold');
    assert.strictEqual(lm.metrics.streakNights, day);
    if (day < 5) {
      assert.strictEqual(lm.level, 'safe', `leaf mold night ${day} must stay safe`);
      assert.strictEqual(lm.metrics.alertDue, false);
      assert.strictEqual(res.wouldSpeak, false, `leaf mold night ${day} must not speak`);
    } else if (day === 5 || day === 12) {
      assert.strictEqual(lm.level, 'bad', `leaf mold night ${day} must be bad`);
      assert.strictEqual(lm.metrics.alertDue, true, `leaf mold night ${day} must have alertDue`);
      assert.strictEqual(res.wouldSpeak, true, `leaf mold night ${day} must speak`);
      assert.strictEqual(res.spoken.diseaseId, 'tomato-leaf-mold');
    } else {
      assert.strictEqual(lm.level, 'bad', `leaf mold night ${day} stays bad during spell`);
      assert.strictEqual(lm.metrics.alertDue, false, `leaf mold night ${day} must wait for weekly reminder`);
      assert.strictEqual(res.wouldSpeak, false, `leaf mold night ${day} must stay quiet between reminders`);
    }
    lmPrior = res.nextPrior;
  }

  // (e) Mixed house on leaf mold night 6 (alertDue = false): another speakable risk is NOT silenced
  const mixedRows = humidNoDew.map(r => [...r]);
  for (const idx of [3, 4, 5]) { // 3 wet hours at 62 F -> cucumber DM watch (3 >= 3), tomato gray mold safe (3 < 4), leaf mold >= 8h @ 85%
    mixedRows[idx][2] = 62.0;
    mixedRows[idx][3] = 96;
  }
  const mixedNight6 = DW.judgeNight({
    house: 'House A',
    date: '2027-05-06',
    readings: toHoursReadings(mixedRows, '2027-05-06'),
    crops: ['tomato', 'cucumber'],
    prior: { leafMoldStreakNights: 5, borderlineStreakNights: 0 }
  });
  assert.strictEqual(riskBy(mixedNight6, 'tomato-gray-mold').level, 'safe');
  assert.strictEqual(riskBy(mixedNight6, 'tomato-leaf-mold').level, 'bad');
  assert.strictEqual(riskBy(mixedNight6, 'tomato-leaf-mold').metrics.alertDue, false);
  assert.strictEqual(riskBy(mixedNight6, 'cucumber-downy-mildew').level, 'watch');
  assert.strictEqual(mixedNight6.wouldSpeak, true);
  assert.strictEqual(mixedNight6.spoken.diseaseId, 'cucumber-downy-mildew');

  // (f) Lettuce downy mildew: 2 nominal WET hours lingering post-sunrise (06:00-07:00) escalates to Bad vs 2 mid-night WET hours (Watch)
  const dawnWet = NIGHT_1_TABLE.map(r => [...r]);
  dawnWet[12][2] = 63.5;
  dawnWet[12][3] = 95; // 06:00 sunrise WET
  dawnWet[13][2] = 67.5;
  dawnWet[13][3] = 95; // 07:00 sunrise WET
  const letDawn = DW.judgeNight({
    house: 'Shade House',
    date: '2027-05-12',
    readings: toHoursReadings(dawnWet, '2027-05-12'),
    crops: ['lettuce']
  });
  assert.strictEqual(letDawn.counts.wetHours, 2);
  assert.strictEqual(letDawn.counts.postSunriseWetHours, 2);
  assert.strictEqual(riskBy(letDawn, 'lettuce-downy-mildew').level, 'bad');

  const midWet = NIGHT_1_TABLE.map(r => [...r]);
  midWet[6][2] = 61.0;
  midWet[6][3] = 95; // 00:00 WET
  midWet[7][2] = 60.5;
  midWet[7][3] = 95; // 01:00 WET
  const letMid = DW.judgeNight({
    house: 'Shade House',
    date: '2027-05-12',
    readings: toHoursReadings(midWet, '2027-05-12'),
    crops: ['lettuce']
  });
  assert.strictEqual(letMid.counts.wetHours, 2);
  assert.strictEqual(letMid.counts.postSunriseWetHours, 0);
  assert.strictEqual(riskBy(letMid, 'lettuce-downy-mildew').level, 'watch');

  // (g) Basil downy mildew: drying break interrupts 4 continuous WET hours (2 WET + 2 DRY + 2 WET = Watch, not Bad)
  const splitBasil = NIGHT_1_TABLE.map(r => [...r]);
  for (const idx of [3, 4, 7, 8]) { // 21:00, 22:00 WET; 23:00, 00:00 DRY (77%); 01:00, 02:00 WET
    splitBasil[idx][2] = 62.0;
    splitBasil[idx][3] = 95;
  }
  const basilSplit = DW.judgeNight({
    house: 'House B',
    date: '2027-05-12',
    readings: toHoursReadings(splitBasil, '2027-05-12'),
    crops: ['basil']
  });
  assert.strictEqual(basilSplit.counts.wetHours, 4);
  assert.strictEqual(basilSplit.counts.maxContinuousWetHours, 2);
  assert.strictEqual(riskBy(basilSplit, 'basil-downy-mildew').level, 'watch');

  // (h) Basil downy mildew: 8 dark hours at 95% RH triggers sporulation Bad without free water, but stops at 82 F
  const darkSpor = NIGHT_1_TABLE.map(([h, p], idx) => [h, p, 65.0, idx >= 4 && idx <= 11 ? 95 : 70]);
  const basilSporOk = DW.judgeNight({
    house: 'House B',
    date: '2027-05-12',
    readings: toHoursReadings(darkSpor, '2027-05-12'),
    crops: ['basil'],
    offsets: { duskF: 0.5, nightF: 0.5, sunriseWarmingF: 0.5, sunriseFlatF: 0.5, dayF: 0 },
    rhErrorPct: 1
  });
  assert.strictEqual(basilSporOk.counts.wetHours, 0);
  assert.strictEqual(basilSporOk.counts.darkRh95Hours, 8);
  assert.strictEqual(riskBy(basilSporOk, 'basil-downy-mildew').metrics.infectionBad, false);
  assert.strictEqual(riskBy(basilSporOk, 'basil-downy-mildew').metrics.sporulationBad, true);
  assert.strictEqual(riskBy(basilSporOk, 'basil-downy-mildew').level, 'bad');

  const darkSporHot = darkSpor.map(([h, p, , rh]) => [h, p, 82.0, rh]);
  const basilSporHot = DW.judgeNight({
    house: 'House B',
    date: '2027-05-12',
    readings: toHoursReadings(darkSporHot, '2027-05-12'),
    crops: ['basil'],
    offsets: { duskF: 0.5, nightF: 0.5, sunriseWarmingF: 0.5, sunriseFlatF: 0.5, dayF: 0 },
    rhErrorPct: 1
  });
  assert.strictEqual(riskBy(basilSporHot, 'basil-downy-mildew').metrics.sporulationBad, false);
  assert.strictEqual(riskBy(basilSporHot, 'basil-downy-mildew').level, 'safe');

  // (i) Powdery mildew never triggers a night warning even on dry warm nights
  const dryWarm = NIGHT_1_TABLE.map(([h, p]) => [h, p, 74.0, 52]);
  const pmNight = DW.judgeNight({
    house: 'House B',
    date: '2027-06-15',
    readings: toHoursReadings(dryWarm, '2027-06-15'),
    crops: ['cucumber']
  });
  assert.strictEqual(pmNight.level, 'safe');
  assert.strictEqual(pmNight.wouldSpeak, false);
  assert.strictEqual(pmNight.weeklyScouts.length, 1);
  assert.strictEqual(pmNight.weeklyScouts[0].id, 'cucumber-powdery-mildew');
});

// ── 9. Three-way comparison and monthly spoken-night counts (#637, #1018) ──
t('three-way comparison runs rh85_4h, rh90_4h, and wet_hours on the same readings and counts spoken nights per month', () => {
  // Build two months (May: 4 consecutive damp nights + gap + Night 2 + Night 3 + midday-only day; June: 5 consecutive damp nights + 1 no-sensor skipped night)
  const damp86 = NIGHT_1_TABLE.map(([h, p, tAir], idx) => [h, p, tAir, idx >= 2 && idx <= 9 ? 86 : 70]); // 8 h >= 85%, 0 h >= 90%, 0 wet
  const flatReadings = [
    // Midday-only day before May 1 must NOT spawn a phantom silent night on April 30
    { date: '2027-05-01', hour: 12, t: 74, rh: 60 },
    { date: '2027-05-01', hour: 13, t: 75, rh: 58 },
    ...toHoursReadings(NIGHT_1_TABLE, '2027-05-01'), // Safe: 85=no, 90=no, wet=no
    ...toHoursReadings(damp86, '2027-05-02'),        // 86% 8h: leaf mold night 1 of 5
    ...toHoursReadings(damp86, '2027-05-03'),        // 86% 8h: leaf mold night 2 of 5
    ...toHoursReadings(damp86, '2027-05-04'),        // 86% 8h: leaf mold night 3 of 5
    ...toHoursReadings(damp86, '2027-05-05'),        // 86% 8h: leaf mold night 4 of 5 (still silent!)
    ...toHoursReadings(NIGHT_2_TABLE, '2027-05-08'), // 3-day gap resets streak from 4->0; isolated Night 2 tomato stays silent!
    ...toHoursReadings(NIGHT_3_TABLE, '2027-05-09'), // Bad Night 3: 85=YES, 90=YES, wet=YES (bad)
    ...toHoursReadings(damp86, '2027-06-01'),        // June night 1 of 5: 85=YES, 90=no, wet=no
    ...toHoursReadings(damp86, '2027-06-02'),        // June night 2 of 5: 85=YES, 90=no, wet=no
    ...toHoursReadings(damp86, '2027-06-03'),        // June night 3 of 5: 85=YES, 90=no, wet=no
    ...toHoursReadings(damp86, '2027-06-04'),        // June night 4 of 5: 85=YES, 90=no, wet=no
    ...toHoursReadings(damp86, '2027-06-05'),        // June night 5 of 5: 85=YES, 90=no, wet=YES (five-night leaf mold alert!)
    ...toHoursReadings(NIGHT_3_TABLE, '2027-06-06').map(r => ({ ...r, rh: 0 })) // No humidity sensor -> skipped by all 3!
  ];
  const cmp = DW.compareMethods(flatReadings, { house: 'House A', crops: ['tomato'] });
  assert.deepStrictEqual(cmp.methods, ['rh85_4h', 'rh90_4h', 'wet_hours']);
  assert.deepStrictEqual(Object.keys(cmp.byMonth), ['2027-05', '2027-06']);
  assert.strictEqual(cmp.nightsAnalyzed, 13);

  // May: 7 valid nights -> rh85_4h=6, rh90_4h=2, wet_hours=1 (streak reset across May 5->8 gap!)
  assert.strictEqual(cmp.byMonth['2027-05'].nights, 7);
  assert.strictEqual(cmp.byMonth['2027-05'].validNights, 7);
  assert.strictEqual(cmp.byMonth['2027-05'].rh85_4h.spokenNights, 6);
  assert.strictEqual(cmp.byMonth['2027-05'].rh90_4h.spokenNights, 2);
  assert.strictEqual(cmp.byMonth['2027-05'].wet_hours.spokenNights, 1);

  // June: 6 nights (5 valid, 1 skipped no-sensor) -> rh85_4h=5, rh90_4h=0, wet_hours=1 (five-night leaf mold!)
  assert.strictEqual(cmp.byMonth['2027-06'].nights, 6);
  assert.strictEqual(cmp.byMonth['2027-06'].validNights, 5);
  assert.strictEqual(cmp.byMonth['2027-06'].skippedNights, 1);
  assert.strictEqual(cmp.byMonth['2027-06'].rh85_4h.spokenNights, 5);
  assert.strictEqual(cmp.byMonth['2027-06'].rh90_4h.spokenNights, 0);
  assert.strictEqual(cmp.byMonth['2027-06'].wet_hours.spokenNights, 1);
  assert.strictEqual(cmp.totals.rh85_4h.spokenNights, 11);
  assert.strictEqual(cmp.totals.rh90_4h.spokenNights, 2);
  assert.strictEqual(cmp.totals.wet_hours.spokenNights, 2);
});

// ── 10. Plan integration through farmcore.js and houses.js / climate.readLog shapes (made-up farm) ──
t('made-up farm integration via farmcore.js, houses.js day() points, and climate.readLog() CSV rows', () => {
  // Covered houses and standing crops on 2027-05-15
  assert.deepStrictEqual(DW.cropsInHouse(farmEng, 'g-house-a', '2027-05-15').modeledCrops, ['tomato']);
  assert.deepStrictEqual(DW.cropsInHouse(farmEng, 'g-house-b', '2027-05-15').modeledCrops, ['cucumber', 'basil']);
  assert.deepStrictEqual(DW.cropsInHouse(farmEng, 'g-shade-house', '2027-05-15').modeledCrops, ['lettuce', 'basil']);
  assert.deepStrictEqual(DW.cropsInHouse(farmEng, 'g-tunnel', '2027-05-15').modeledCrops, ['cucumber']);

  // Empty house in February -> no-crop, silent even on Night 3
  const emptyHouse = DW.judgeNight({
    engine: farmEng,
    gardenId: 'g-house-a',
    date: '2027-02-01',
    readings: toHoursReadings(NIGHT_3_TABLE, '2027-02-01')
  });
  assert.strictEqual(emptyHouse.status, 'no-crop');
  assert.strictEqual(emptyHouse.wouldSpeak, false);

  // Outdoor field and outdoor towers -> not-covered, silent
  const fieldRes = DW.judgeNight({
    engine: farmEng,
    gardenId: 'g-north-field',
    date: '2027-05-15',
    readings: toHoursReadings(NIGHT_3_TABLE, '2027-05-15')
  });
  assert.strictEqual(fieldRes.status, 'not-covered');
  assert.strictEqual(fieldRes.wouldSpeak, false);

  const towerRes = DW.judgeNight({
    engine: farmEng,
    gardenId: 'g-tower-line-a',
    date: '2027-05-15',
    readings: toHoursReadings(NIGHT_3_TABLE, '2027-05-15')
  });
  assert.strictEqual(towerRes.status, 'not-covered');
  assert.strictEqual(towerRes.wouldSpeak, false);

  // Same Night 2 in made-up farm: g-house-a (tomato) stays silent while g-house-b (cucumber + basil) speaks!
  const day1Raw = toHoursReadings(NIGHT_2_TABLE, '2027-05-15').filter(r => r.date === '2027-05-15');
  const day2Raw = toHoursReadings(NIGHT_2_TABLE, '2027-05-15').filter(r => r.date === '2027-05-16');
  const nowMs = Date.parse('2027-05-16T15:00:00Z');
  const shapedDays = {
    '2027-05-15': Houses.day(day1Raw, '2027-05-15', null, nowMs),
    '2027-05-16': Houses.day(day2Raw, '2027-05-16', null, nowMs)
  };
  const houseARes = DW.judgeNight({ engine: farmEng, gardenId: 'g-house-a', date: '2027-05-15', readings: shapedDays });
  const houseBRes = DW.judgeNight({ engine: farmEng, gardenId: 'g-house-b', date: '2027-05-15', readings: shapedDays });
  assert.strictEqual(houseARes.counts.effectiveWetHours, 4);
  assert.strictEqual(houseARes.wouldSpeak, false);
  assert.strictEqual(houseBRes.counts.effectiveWetHours, 4);
  assert.strictEqual(houseBRes.wouldSpeak, true);
  assert.strictEqual(houseBRes.spoken.diseaseId, 'cucumber-downy-mildew');

  // Feed climate.readLog() CSV rows (UTC-4 offset = -240 min -> wait: createdAt stored in local Eastern time, pass offsetMinutes = 240 to UTC)
  const csvLines = ['createdAt,time,stage,alarm,ct1,hum,sp1,v3p,v4p,c1,c2,c3,c4,h1,h2,ll,dli'];
  for (const [h, , tVal, rh] of NIGHT_3_TABLE) {
    const md = h >= 18 ? '05/15/2027' : '05/16/2027';
    for (const mi of ['00', '15', '30', '45']) {
      csvLines.push(`${md} ${String(h).padStart(2, '0')}:${mi},${String(h).padStart(2, '0')}:${mi},NITE,NONE,${tVal},${rh},60,0,0,0,0,0,0,0,0,,`);
    }
  }
  const logRows = C.readLog(csvLines.join('\n'), { offsetMinutes: 240 }); // EDT (-04:00) -> +240 min to UTC epoch
  const logCmp = DW.compareMethods(logRows, { engine: farmEng, gardenId: 'g-house-a' });
  assert.strictEqual(logCmp.nightsAnalyzed, 1);
  assert.strictEqual(logCmp.totals.wet_hours.spokenNights, 1);
  assert.strictEqual(logCmp.nights[0].wet_hours.effectiveWetHours, 11);

  // Latitude-driven solstice sunset/sunrise uses climate.clearSky (summer night shorter than winter night)
  const summerNight = DW.judgeNight({ house: 'House A', date: '2027-06-21', readings: [], crops: ['tomato'], latitude: 41.6 });
  const winterNight = DW.judgeNight({ house: 'House A', date: '2027-12-21', readings: [], crops: ['tomato'], latitude: 41.6 });
  assert.ok(summerNight.dataQuality.expectedHours < winterNight.dataQuality.expectedHours);
});

// ── 11. Borrowed gray mold marking in spoken answer when borrowed risk leads ──
t('borrowed gray mold figures (lettuce and basil) are marked as borrowed in metadata, risks, and spoken answers', () => {
  for (const id of ['lettuce-gray-mold', 'basil-gray-mold']) {
    const rule = DW.DISEASES[id];
    assert.strictEqual(rule.borrowed, true);
    assert.strictEqual(rule.borrowedFrom, 'tomato-gray-mold');
    assert.ok(rule.borrowedNote && /borrowed/i.test(rule.borrowedNote));
    for (const [k, th] of Object.entries(rule.thresholds)) {
      if (id === 'basil-gray-mold' && k === 'postCutSusceptibleHours') {
        assert.strictEqual(th.kind, 'sourced');
      } else {
        assert.strictEqual(th.kind, 'borrowed', `${id}.${k} must be borrowed`);
        assert.strictEqual(th.borrowedFrom, 'tomato-gray-mold');
        assert.strictEqual(th.cropSpecificData, 'none found');
      }
    }
  }
  // On Night 3 in a lettuce house, lettuce-gray-mold is in borrowedRisks and spoken.borrowedRisks
  const letNight3 = DW.judgeNight({
    house: 'Shade House',
    date: '2027-05-15',
    readings: toHoursReadings(NIGHT_3_TABLE, '2027-05-15'),
    crops: ['lettuce']
  });
  assert.strictEqual(letNight3.borrowedRisks.length, 1);
  assert.strictEqual(letNight3.borrowedRisks[0].id, 'lettuce-gray-mold');
  assert.strictEqual(letNight3.borrowedRisks[0].borrowedFrom, 'tomato-gray-mold');
  assert.strictEqual(letNight3.spoken.borrowedRisks.length, 1);
  assert.strictEqual(letNight3.spoken.borrowedRisks[0].borrowedFrom, 'tomato-gray-mold');
});

// ── 12. Invariants: every threshold is named, sourced, non-final; uses climate.js only; no product or spray named ──
t('invariants: every threshold is named, sourced and non-final; uses climate.js with no second copy; no product or spray named', () => {
  const settingsChecked = [];
  function walkSettings(obj, prefix) {
    for (const [k, v] of Object.entries(obj)) {
      const p = `${prefix}.${k}`;
      if (v && typeof v === 'object' && 'final' in v && 'source' in v) {
        assert.strictEqual(v.final, false, `${p} must have final: false`);
        assert.ok(typeof v.unit === 'string' && v.unit.length > 0, `${p} missing unit`);
        assert.ok(['sourced', 'starting', 'borrowed'].includes(v.kind), `${p} invalid kind ${v.kind}`);
        assert.ok(Array.isArray(v.source) && v.source.length > 0, `${p} missing source`);
        for (const sk of v.source) {
          const meta = DW.SOURCES[sk];
          assert.ok(meta && typeof meta.name === 'string' && /^https?:\/\//.test(meta.url), `${p}: unknown or bad source ${sk}`);
        }
        assert.ok(typeof v.note === 'string' && v.note.length > 0, `${p} missing note`);
        settingsChecked.push(p);
      } else if (v && typeof v === 'object' && !Array.isArray(v)) {
        walkSettings(v, p);
      }
    }
  }
  walkSettings(DW.SETTINGS, 'SETTINGS');
  for (const [id, rule] of Object.entries(DW.DISEASES)) {
    walkSettings(rule.thresholds, `DISEASES.${id}.thresholds`);
  }
  assert.ok(settingsChecked.length >= 60, `expected >= 60 named settings, got ${settingsChecked.length}`);

  // No second copy of dew point or saturation vapor pressure formulas in js/diseaseweather.js
  const src = fs.readFileSync(path.resolve(app, 'js', 'diseaseweather.js'), 'utf8');
  assert.ok(src.includes('C.dewPoint(') && src.includes('C.vpd('), 'must call climate.js dewPoint and vpd');
  assert.strictEqual(/\b0\.6108\b|\b17\.27\b|\b237\.3\b|\b17\.625\b|\b243\.04\b/.test(src), false, 'must not duplicate Tetens/Magnus constants');

  // No product or spray named anywhere in disease actions, spoken lines, or source code strings
  const banned = /\b(fungicide|pesticide|chemical|spray|sprays|spraying|copper|sulfur|chlorothalonil|mancozeb|botran|serenade)\b/i;
  for (const [id, rule] of Object.entries(DW.DISEASES)) {
    for (const text of Object.values(rule.action)) {
      assert.strictEqual(banned.test(text), false, `${id} action names a product or spray: ${text}`);
    }
  }
  const night3Spoken = DW.judgeNight({
    house: 'House A',
    date: '2027-03-21',
    readings: toHoursReadings(NIGHT_3_TABLE, '2027-03-21'),
    crops: ['tomato', 'cucumber', 'lettuce', 'basil']
  }).spoken.line;
  assert.strictEqual(banned.test(night3Spoken), false, `spoken line names a product or spray: ${night3Spoken}`);
});

finished = true;
