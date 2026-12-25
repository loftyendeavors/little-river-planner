#!/usr/bin/env node
'use strict';
/* Runs js/cropclock.js over docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv
 * (and day/night set points from season_days_2026.csv where present) to produce
 * docs/data/houses-climate-2026/results/cropclock_2026.json for issue #351 (Builds A and B).
 *
 * Usage:
 *   node tools/cropclock_2026.cjs           # writes results/cropclock_2026.json and prints summary
 *   node tools/cropclock_2026.cjs --stdout  # prints JSON without writing
 */
const fs = require('node:fs');
const path = require('node:path');
const CC = require('../js/cropclock.js');

const REPO = path.resolve(__dirname, '..');
const DATA_DIR = path.join(REPO, 'docs', 'data', 'houses-climate-2026', 'data');
const HOURLY_CSV = path.join(DATA_DIR, 'houses_ab_hourly_2026.csv');
const SEASON_CSV = path.join(DATA_DIR, 'season_days_2026.csv');
const HOUSE_A_DAILY_CSV = path.join(DATA_DIR, 'house_a_daily.csv');
const HOUSE_B_DAILY_CSV = path.join(DATA_DIR, 'house_b_daily.csv');
const OUT_JSON = path.join(REPO, 'docs', 'data', 'houses-climate-2026', 'results', 'cropclock_2026.json');

const MONTHS_2026 = [
  ['2026-04', '2026-04-01', '2026-04-30'],
  ['2026-05', '2026-05-01', '2026-05-31'],
  ['2026-06', '2026-06-01', '2026-06-30'],
  ['2026-07', '2026-07-01', '2026-07-31'],
  ['2026-08', '2026-08-01', '2026-08-31'],
  ['2026-09', '2026-09-01', '2026-09-30'],
  ['2026-10', '2026-10-01', '2026-10-31'],
  ['2026-11', '2026-11-01', '2026-11-30']
];

function loadHourly(csvPath = HOURLY_CSV) {
  const byHouse = { A: [], B: [] };
  const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/).slice(1);
  for (const line of lines) {
    const [house, utc_hour, local_date, local_hour, temp_f] = line.split(',');
    if (!byHouse[house]) {
      continue;
    }
    byHouse[house].push({
      utc_hour,
      local_date,
      local_hour,
      temp_f
    });
  }
  return byHouse;
}

function loadDailyMeanSp(csvPath) {
  const map = new Map();
  if (!fs.existsSync(csvPath)) {
    return map;
  }
  const lines = fs.readFileSync(csvPath, 'utf8').trim().split(/\r?\n/);
  const header = lines[0].split(',');
  const spIdx = header.indexOf('sp');
  if (spIdx < 0) {
    return map;
  }
  for (const line of lines.slice(1)) {
    const cols = line.split(',');
    const rawDate = cols[0] || '';
    const date = /^\d{2}-\d{2}$/.test(rawDate) ? '2026-' + rawDate : rawDate;
    const sp = cols[spIdx] !== undefined && cols[spIdx] !== '' ? Number(cols[spIdx]) : NaN;
    if (/^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(sp)) {
      map.set(date, sp);
    }
  }
  return map;
}

function loadSetPoints(seasonPath = SEASON_CSV) {
  const dailySp = {
    A: loadDailyMeanSp(HOUSE_A_DAILY_CSV),
    B: loadDailyMeanSp(HOUSE_B_DAILY_CSV)
  };
  const stagePairs = { A: new Map(), B: new Map() };
  if (fs.existsSync(seasonPath)) {
    const lines = fs.readFileSync(seasonPath, 'utf8').trim().split(/\r?\n/).slice(1);
    for (const line of lines) {
      const cols = line.split(',');
      const house = cols[0];
      const date = cols[1];
      const setDay = cols[10] !== undefined && cols[10] !== '' ? Number(cols[10]) : NaN;
      const setNight = cols[11] !== undefined && cols[11] !== '' ? Number(cols[11]) : NaN;
      if (stagePairs[house] && Number.isFinite(setDay) && Number.isFinite(setNight)) {
        stagePairs[house].set(date, { dayF: setDay, nightF: setNight });
      }
    }
  }

  const byHouse = { A: { byDate: {}, fallback: null }, B: { byDate: {}, fallback: null } };
  for (const h of ['A', 'B']) {
    let lastKnown = null;
    const allKnownDates = [...new Set([...stagePairs[h].keys(), ...dailySp[h].keys()])].sort();
    for (const d of allKnownDates) {
      const spec = stagePairs[h].get(d) || (dailySp[h].has(d) ? { sp: dailySp[h].get(d) } : null);
      if (spec) {
        if (!byHouse[h].fallback) {
          byHouse[h].fallback = spec;
        }
        lastKnown = spec;
      }
    }
    lastKnown = byHouse[h].fallback;
    for (let d = '2026-03-01'; d <= '2026-12-01'; d = CC.addDays(d, 1)) {
      const spec = stagePairs[h].get(d) || (dailySp[h].has(d) ? { sp: dailySp[h].get(d) } : null);
      if (spec) {
        lastKnown = spec;
      }
      if (lastKnown) {
        byHouse[h].byDate[d] = lastKnown;
      }
    }
  }
  return byHouse;
}

function compute2026Report() {
  const hourly = loadHourly();
  const setPoints = loadSetPoints();
  const indexed = {
    A: CC.indexReadings(hourly.A),
    B: CC.indexReadings(hourly.B)
  };

  const baselineChecks = [
    { house: 'A', label: 'May 1 to 31, 2026', fromDate: '2026-05-01', toDate: '2026-05-31' },
    { house: 'B', label: 'May 1 to 31, 2026', fromDate: '2026-05-01', toDate: '2026-05-31' },
    { house: 'A', label: 'April 1 to 30, 2026', fromDate: '2026-04-01', toDate: '2026-04-30' },
    { house: 'B', label: 'April 1 to 30, 2026', fromDate: '2026-04-01', toDate: '2026-04-30' }
  ].map(row => {
    const raw = CC.sumWindow({
      crop: 'tomato',
      env: 'heated',
      indexedReadings: indexed[row.house],
      fromDate: row.fromDate,
      toDate: row.toDate,
      fillMissing: false
    });
    const filled = CC.sumWindow({
      crop: 'tomato',
      env: 'heated',
      indexedReadings: indexed[row.house],
      fromDate: row.fromDate,
      toDate: row.toDate,
      fillMissing: true,
      setPoints: setPoints[row.house]
    });
    return {
      house: row.house,
      period: row.label,
      fromDate: row.fromDate,
      toDate: row.toDate,
      totalHours: raw.totalHours,
      observedHours: raw.observedHours,
      missingHours: raw.missingHours,
      beforeFillingDegreeDays: raw.degreeDaysRounded,
      filledHours: filled.filledHours,
      afterFillingDegreeDays: filled.degreeDaysRounded
    };
  });

  const monthly = {};
  for (const crop of ['tomato', 'cucumber']) {
    monthly[crop] = {};
    for (const house of ['A', 'B']) {
      monthly[crop][house] = MONTHS_2026.map(([month, fromDate, toDate]) => {
        const raw = CC.sumWindow({
          crop,
          env: 'heated',
          indexedReadings: indexed[house],
          fromDate,
          toDate,
          fillMissing: false
        });
        const filled = CC.sumWindow({
          crop,
          env: 'heated',
          indexedReadings: indexed[house],
          fromDate,
          toDate,
          fillMissing: true,
          setPoints: setPoints[house]
        });
        return {
          month,
          days: raw.days,
          totalHours: raw.totalHours,
          observedHours: raw.observedHours,
          missingHours: raw.missingHours,
          filledHours: filled.filledHours,
          beforeFillingDegreeDays: raw.degreeDaysRounded,
          afterFillingDegreeDays: filled.degreeDaysRounded
        };
      });
    }
  }

  /* Shadow-mode planting replays:
   * 1) 2026 plantings against their own house set points (no 2025 hourly log exists for Houses A and B).
   * 2) 2027 day-one reference check using 2026 in-crop hours as the reference climate.
   */
  const replays = [
    {
      label: '2026 House A tomato planted Apr 1 (70 d planned), evaluated at day 45 and harvest window against set-point reference',
      asOfDay45: summarizeEstimate(CC.estimatePlanting({
        crop: 'tomato',
        env: 'heated',
        house: 'A',
        startDate: '2026-04-01',
        daysToHarvest: 70,
        asOfDate: '2026-05-15',
        sources: {
          A: {
            indexedReadings: indexed.A,
            setPoints: setPoints.A,
            inCrop: []
          }
        }
      })),
      atPlannedEnd: summarizeEstimate(CC.estimatePlanting({
        crop: 'tomato',
        env: 'heated',
        house: 'A',
        startDate: '2026-04-01',
        daysToHarvest: 70,
        asOfDate: '2026-06-09',
        sources: {
          A: {
            indexedReadings: indexed.A,
            setPoints: setPoints.A,
            inCrop: []
          }
        }
      }))
    },
    {
      label: '2026 House B tomato planted Apr 1 (70 d planned, 169 missing Apr hours filled from set points)',
      atPlannedEnd: summarizeEstimate(CC.estimatePlanting({
        crop: 'tomato',
        env: 'heated',
        house: 'B',
        startDate: '2026-04-01',
        daysToHarvest: 70,
        asOfDate: '2026-06-09',
        sources: {
          B: {
            indexedReadings: indexed.B,
            setPoints: setPoints.B,
            inCrop: []
          }
        }
      }))
    },
    {
      label: '2027 House A tomato planted Apr 1 (70 d planned), day-one requirement from 2026 in-crop reference hours (Jun 8-12 gap filled from set points)',
      onDayOne: summarizeEstimate(CC.estimatePlanting({
        crop: 'tomato',
        env: 'heated',
        house: 'A',
        startDate: '2027-04-01',
        daysToHarvest: 70,
        asOfDate: null,
        sources: {
          A: {
            readings: [],
            referenceReadings: hourly.A,
            setPoints: setPoints.A,
            inCrop: [{ from: '2026-04-01', to: '2026-11-12' }]
          }
        }
      }))
    }
  ];

  return {
    issue: 351,
    dataFile: 'docs/data/houses-climate-2026/data/houses_ab_hourly_2026.csv',
    setPointFile: 'docs/data/houses-climate-2026/data/season_days_2026.csv',
    rules: Object.fromEntries(
      Object.entries(CC.CROPS).map(([k, v]) => [
        k,
        {
          environments: v.environments,
          baseC: v.baseC,
          ceilingC: v.ceilingC,
          ceilingMode: v.ceilingMode,
          lightKm: v.lightKm,
          source: v.source
        }
      ])
    ),
    unclocked: CC.UNCLOCKED_NOTES,
    tomatoBaselineTable: baselineChecks,
    monthlyDegreeDays2026: monthly,
    sampleReplays: replays
  };
}

function summarizeEstimate(est) {
  if (!est || !est.hasFigure) {
    return est;
  }
  return {
    crop: est.crop,
    env: est.env,
    startDate: est.startDate,
    asOfDate: est.asOfDate,
    plannedDays: est.plannedDays,
    plannedHarvestDate: est.plannedHarvestDate,
    estimatedHarvestDate: est.thermal.estimatedHarvestDate,
    neededDegreeDays: est.thermal.neededRounded,
    accumulatedDegreeDays: est.thermal.accumulatedRounded,
    daysAhead: est.thermal.daysAheadRounded,
    status: est.thermal.status,
    hours: est.hours
  };
}

module.exports = {
  HOURLY_CSV,
  SEASON_CSV,
  OUT_JSON,
  loadHourly,
  loadSetPoints,
  compute2026Report
};

if (require.main === module) {
  const report = compute2026Report();
  const jsonText = JSON.stringify(report, null, 2) + '\n';
  if (process.argv.includes('--stdout')) {
    process.stdout.write(jsonText);
  } else {
    fs.writeFileSync(OUT_JSON, jsonText);
    for (const row of report.tomatoBaselineTable) {
      console.log(
        `House ${row.house} | ${row.period} | obs ${row.observedHours}/${row.totalHours} (missing ${row.missingHours}) | before fill ${row.beforeFillingDegreeDays.toFixed(1)} C-days | after fill ${row.afterFillingDegreeDays.toFixed(1)} C-days`
      );
    }
  }
}
