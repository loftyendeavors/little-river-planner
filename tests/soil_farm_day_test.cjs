'use strict';
/* Farm-day bucketing, DST transitions, timezone validation, legacy UTC separation, and collector/archiver parity (#307). */
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const REPO = path.resolve(__dirname, '..');
const [APP = REPO, PLAN = path.join(REPO, 'tests/farm/data/backup-plan.json'), TOOL_ROOT = null] = process.argv.slice(2);
const EQ_PATH = path.join(APP, 'js/equipment.js');
const EQ = require(EQ_PATH);
const IO = require(path.join(APP, 'js/planio.js'));
const SH = require(path.join(__dirname, 'plan_shape.cjs'));

const readerCandidate = path.join(APP, 'tools/equipment-reader.mjs');
const READER_PATH = fs.existsSync(readerCandidate)
  ? readerCandidate
  : path.join(TOOL_ROOT || REPO, 'tools/equipment-reader.mjs');

const results = [];
const failed = [];
const details = [];
let finished = false;

process.on('exit', () => {
  console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed, details, finished }));
});

function check(name, fn) {
  results.push(name);
  try {
    const res = fn();
    if (res && typeof res.then === 'function') {
      throw Error('Sync check returned a Promise; use asyncTests queue.');
    }
  } catch (err) {
    failed.push(name);
    details.push({ name, error: String(err && err.message || err).slice(0, 400) });
  }
}

const asyncChecks = [];
function checkAsync(name, fn) {
  asyncChecks.push({ name, fn });
}

function item(value, unit, iso) {
  return { value: String(value), unit, time: String(Math.floor(Date.parse(iso) / 1000)) };
}

check('00:30Z on Jan 2 buckets to 2026-01-01 across host TZ processes', () => {
  assert.equal(EQ.DEFAULT_TIME_ZONE, 'America/New_York');
  assert.equal(EQ.farmTimeZone({}), 'America/New_York');
  assert.equal(EQ.farmTimeZone({ settings: {} }), 'America/New_York');
  assert.equal(EQ.farmTimeZone({ settings: { timeZone: 'America/Los_Angeles' } }), 'America/Los_Angeles');

  const epochSec = Math.floor(Date.parse('2026-01-02T00:30:00Z') / 1000);
  const archive = {
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-01-01',
    timeZone: 'America/New_York',
    snapshots: [{ code: 0, data: { soil_ch1: { soilmoisture: { value: '44', unit: '%', time: String(epochSec) } } } }]
  };

  const outputs = [];
  for (const hostTz of ['America/Los_Angeles', 'Asia/Tokyo', 'UTC']) {
    const script = [
      "const eq = require(process.env.LRF_EQ_PATH);",
      "const arch = JSON.parse(process.env.LRF_ARCH);",
      "const day = eq.farmDayOf('2026-01-02T00:30:00Z', 'America/New_York');",
      "const nextDay = eq.farmDayOf('2026-01-02T05:00:00Z', 'America/New_York');",
      "const parsed = eq.readFile(arch, Date.parse('2026-01-05T12:00:00Z'));",
      "const row = eq.dayRecord([], 'Main barn', parsed[0], 'g-1');",
      "console.log(JSON.stringify({ day, nextDay, pd: parsed[0].day, row }));"
    ].join('\n');
    const run = spawnSync(process.execPath, ['-e', script], {
      env: { ...process.env, TZ: hostTz, LRF_EQ_PATH: EQ_PATH, LRF_ARCH: JSON.stringify(archive) },
      encoding: 'utf8'
    });
    assert.equal(run.status, 0, run.stderr);
    const out = JSON.parse(run.stdout.trim());
    assert.equal(out.day, '2026-01-01');
    assert.equal(out.nextDay, '2026-01-02');
    assert.equal(out.pd.date, '2026-01-01');
    assert.equal(out.pd.timeZone, 'America/New_York');
    assert.deepEqual(out.pd.summary.soilmoisture, [44, 44, 44, epochSec, 1]);
    outputs.push(JSON.stringify(out));
  }
  assert.equal(outputs[0], outputs[1]);
  assert.equal(outputs[1], outputs[2]);

  // Archive captured in America/Chicago keeps all Chicago hours intact even when farm/viewer defaults differ
  const chicagoArch = {
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-01-01',
    timeZone: 'America/Chicago',
    snapshots: [
      { code: 0, data: { soil_ch1: { soilmoisture: item(40, '%', '2026-01-01T06:00:00Z') } } },
      { code: 0, data: { soil_ch1: { soilmoisture: item(48, '%', '2026-01-02T05:30:00Z') } } }
    ]
  };
  const chicagoParsed = EQ.readFile(chicagoArch, Date.parse('2026-01-05T12:00:00Z'));
  assert.equal(chicagoParsed[0].day.date, '2026-01-01');
  assert.equal(chicagoParsed[0].day.timeZone, 'America/Chicago');
  assert.deepEqual(chicagoParsed[0].day.summary.soilmoisture, [40, 48, 48, Date.parse('2026-01-02T05:30:00Z') / 1000, 2]);

  // Legacy archive without timeZone stays labeled as UTC (legacy) and never re-buckets or drops early UTC hours
  const legacyArch = {
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-01-01',
    snapshots: [
      { code: 0, data: { soil_ch1: { soilmoisture: item(35, '%', '2026-01-01T02:00:00Z') } } },
      { code: 0, data: { soil_ch1: { soilmoisture: item(45, '%', '2026-01-01T20:00:00Z') } } }
    ]
  };
  const legacyParsed = EQ.readFile(legacyArch, Date.parse('2026-01-05T12:00:00Z'));
  assert.equal(legacyParsed[0].day.date, '2026-01-01');
  assert.equal(EQ.isLegacyUtcDay(legacyParsed[0].day), true);
  assert.equal(EQ.dayLabel(legacyParsed[0].day), '2026-01-01 UTC (legacy)');
  assert.deepEqual(legacyParsed[0].day.summary.soilmoisture, [35, 45, 45, Date.parse('2026-01-01T20:00:00Z') / 1000, 2]);
  const legacySaved = EQ.dayRecord([], 'Main barn', legacyParsed[0], 'g-1');
  assert.equal(EQ.isLegacyUtcDay(legacySaved), true);
  assert.equal(legacySaved.timeZone, undefined);
  assert.throws(() => EQ.dayRecord([legacySaved], 'Main barn', legacyParsed[0], 'g-1'), /already saved/);

  // Archive whose timestamps span outside payload.date is refused instead of truncated
  assert.throws(() => EQ.readFile({
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-01-01',
    timeZone: 'America/New_York',
    snapshots: [
      { code: 0, data: { soil_ch1: { soilmoisture: item(40, '%', '2026-01-02T00:30:00Z') } } },
      { code: 0, data: { soil_ch1: { soilmoisture: item(49, '%', '2026-01-02T05:30:00Z') } } }
    ]
  }, Date.parse('2026-01-05T12:00:00Z')), /do not match/);
});

check('DST spring-forward creates no synthetic readings', () => {
  const instants = [
    ['2026-03-08T06:55:00Z', 41],
    ['2026-03-08T07:05:00Z', 42],
    ['2026-03-09T03:30:00Z', 48]
  ];
  for (const [iso] of instants) {
    assert.equal(EQ.farmDayOf(iso, 'America/New_York'), '2026-03-08');
  }
  assert.equal(EQ.farmDayOf('2026-03-09T04:05:00Z', 'America/New_York'), '2026-03-09');

  const archive = {
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-03-08',
    timeZone: 'America/New_York',
    snapshots: instants.map(([iso, val]) => ({
      code: 0,
      data: { soil_ch1: { soilmoisture: item(val, '%', iso) } }
    }))
  };
  const parsed = EQ.readFile(archive, Date.parse('2026-03-10T12:00:00Z'), { timeZone: 'America/New_York' });
  const latestSec = Date.parse('2026-03-09T03:30:00Z') / 1000;
  assert.equal(parsed[0].day.date, '2026-03-08');
  assert.deepEqual(parsed[0].day.summary.soilmoisture, [41, 48, 48, latestSec, 3]);

  const flat = instants.map(([iso, val]) => ({
    gateway: 'Main barn',
    channel: 'soil_ch1',
    kind: 'soilmoisture',
    value: val,
    at: iso
  }));
  const days = EQ.summarizeFarmDays(flat, { timeZone: 'America/New_York' });
  assert.equal(days.length, 1);
  assert.deepEqual(days[0].summary.soilmoisture, [41, 48, 48, latestSec, 3]);
});

check('DST fall-back keeps both 1:30 a.m. readings and updates latest chronologically', () => {
  const firstEdt = '2026-11-01T05:30:00Z';
  const secondEst = '2026-11-01T06:30:00Z';
  assert.equal(EQ.farmDayOf(firstEdt, 'America/New_York'), '2026-11-01');
  assert.equal(EQ.farmDayOf(secondEst, 'America/New_York'), '2026-11-01');

  const reversedOrder = [
    { gateway: 'Main barn', channel: 'soil_ch1', kind: 'soilmoisture', value: 39, at: secondEst },
    { gateway: 'Main barn', channel: 'soil_ch1', kind: 'soilmoisture', value: 31, at: firstEdt },
    { gateway: 'Main barn', channel: 'soil_ch1', kind: 'soilmoisture', value: 31, at: firstEdt }
  ];
  const summed = EQ.summarizeFarmDays(reversedOrder, { timeZone: 'America/New_York' });
  assert.equal(summed.length, 1);
  assert.deepEqual(summed[0].summary.soilmoisture, [31, 39, 39, Date.parse(secondEst) / 1000, 2]);

  const archive = {
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-11-01',
    timeZone: 'America/New_York',
    snapshots: [
      { code: 0, data: { soil_ch1: { soilmoisture: item(39, '%', secondEst) } } },
      { code: 0, data: { soil_ch1: { soilmoisture: item(31, '%', firstEdt) } } },
      { code: 0, data: { soil_ch1: { soilmoisture: item(31, '%', firstEdt) } } }
    ]
  };
  const parsed = EQ.readFile(archive, Date.parse('2026-11-05T12:00:00Z'), { timeZone: 'America/New_York' });
  assert.deepEqual(parsed[0].day.summary.soilmoisture, [31, 39, 39, Date.parse(secondEst) / 1000, 2]);

  const chronologicalSummed = EQ.summarizeFarmDays([
    { gateway: 'Main barn', channel: 'soil_ch1', kind: 'soilmoisture', value: 31, at: firstEdt },
    { gateway: 'Main barn', channel: 'soil_ch1', kind: 'soilmoisture', value: 39, at: secondEst }
  ], { timeZone: 'America/New_York' });
  assert.deepEqual(chronologicalSummed[0].summary.soilmoisture, [31, 39, 39, Date.parse(secondEst) / 1000, 2]);

  const chronologicalArchive = {
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-11-01',
    timeZone: 'America/New_York',
    snapshots: [
      { code: 0, data: { soil_ch1: { soilmoisture: item(31, '%', firstEdt) } } },
      { code: 0, data: { soil_ch1: { soilmoisture: item(39, '%', secondEst) } } }
    ]
  };
  const chronologicalParsed = EQ.readFile(chronologicalArchive, Date.parse('2026-11-05T12:00:00Z'), { timeZone: 'America/New_York' });
  assert.deepEqual(chronologicalParsed[0].day.summary.soilmoisture, [31, 39, 39, Date.parse(secondEst) / 1000, 2]);

  const conflictArchive = {
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-11-01',
    timeZone: 'America/New_York',
    snapshots: [
      { code: 0, data: { soil_ch1: { soilmoisture: item(31, '%', firstEdt) } } },
      { code: 0, data: { soil_ch1: { soilmoisture: item(40, '%', firstEdt) } } }
    ]
  };
  assert.throws(() => EQ.readFile(conflictArchive, Date.parse('2026-11-05T12:00:00Z')), /Two different values/);
  assert.throws(() => EQ.summarizeFarmDays([
    { gateway: 'Main barn', channel: 'soil_ch1', kind: 'soilmoisture', value: 31, at: firstEdt },
    { gateway: 'Main barn', channel: 'soil_ch1', kind: 'soilmoisture', value: 40, at: firstEdt }
  ], { timeZone: 'America/New_York' }), /Two different values/);
});

check('fixed offsets, UTC and naive timestamps are rejected', () => {
  for (const badTz of ['-05:00', '+02:00', 'UTC-5', 'UTC', 'GMT', 'Etc/GMT+5', 'Etc/UTC', 'America/Not_A_Place', '', 123]) {
    assert.throws(() => EQ.validateFarmTimeZone(badTz), /timezone/);
  }
  assert.throws(() => EQ.farmTimeZone({ settings: { timeZone: '-05:00' } }), /timezone/);
  assert.throws(() => EQ.farmTimeZone({ settings: { timeZone: 'UTC' } }), /timezone/);
  assert.throws(() => EQ.farmDayOf('2026-05-15T12:00:00', 'America/New_York'), /timestamp/);
  assert.throws(() => EQ.farmDayOf('not-a-date', 'America/New_York'), /timestamp/);
  assert.equal(EQ.farmTimeZone({ settings: { timeZone: 'Australia/Lord_Howe' } }), 'Australia/Lord_Howe');
});

check('legacy UTC records stay separate and distinctly labeled without inflating counts', () => {
  const legacyNoTz = {
    id: 'legacy-no-tz',
    gardenId: 'g-1',
    gateway: 'Main barn',
    channel: 'soil_ch1',
    date: '2026-01-01',
    summary: { soilmoisture: [40, 46, 45, Date.parse('2026-01-01T18:00:00Z') / 1000, 5] }
  };
  const legacyWithUtc = { ...legacyNoTz, id: 'legacy-utc', timeZone: 'UTC' };
  assert.equal(EQ.isLegacyUtcDay(legacyNoTz), true);
  assert.equal(EQ.isLegacyUtcDay(legacyWithUtc), true);
  assert.equal(EQ.dayLabel(legacyNoTz), '2026-01-01 UTC (legacy)');
  assert.equal(EQ.dayLabel(legacyWithUtc), '2026-01-01 UTC (legacy)');

  const arch = {
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-01-01',
    timeZone: 'America/New_York',
    snapshots: [{ code: 0, data: { soil_ch1: { soilmoisture: item(44, '%', '2026-01-02T00:30:00Z') } } }]
  };
  const parsed = EQ.readFile(arch, Date.parse('2026-01-05T12:00:00Z'));
  const farmRow = EQ.dayRecord([legacyNoTz, legacyWithUtc], 'Main barn', parsed[0], 'g-1');
  assert.equal(EQ.isLegacyUtcDay(farmRow), false);
  assert.equal(EQ.dayLabel(farmRow), '2026-01-01 · America/New_York');

  assert.throws(() => EQ.dayRecord([farmRow], 'Main barn', parsed[0], 'g-1'), /already saved/);
  const diffParsed = [{ ...parsed[0], day: { ...parsed[0].day, summary: { soilmoisture: [41, 44, 44, Date.parse('2026-01-02T00:30:00Z') / 1000, 2] } } }];
  assert.throws(() => EQ.dayRecord([farmRow], 'Main barn', diffParsed[0], 'g-1'), /different summary/);

  const rebuilt = EQ.summarizeFarmDays([
    { gateway: 'Main barn', channel: 'soil_ch1', kind: 'soilmoisture', value: 44, at: '2026-01-02T00:30:00Z' }
  ], { timeZone: 'America/New_York' });
  const otherSavedFarmDay = {
    id: 'other-farm-day',
    gardenId: 'g-1',
    gateway: 'Main barn',
    channel: 'soil_ch1',
    date: '2026-01-02',
    timeZone: 'America/New_York',
    summary: { soilmoisture: [43, 43, 43, Date.parse('2026-01-02T14:00:00Z') / 1000, 1] }
  };
  const sep = EQ.separateLegacyDays(rebuilt, [legacyNoTz, legacyWithUtc, farmRow, otherSavedFarmDay]);
  assert.equal(sep.legacyDays.length, 2);
  assert.equal(sep.farmDays.length, 2);
  assert.equal(sep.farmDays[0].summary.soilmoisture[4], 1);
  assert.equal(sep.farmDays[1].date, '2026-01-02');
});

check('#305 collector rows aggregate by farm clock using observedAt', () => {
  const rows = [
    {
      gatewayId: 'north-shed',
      gatewayLabel: 'North shed',
      channel: 'ch_soil_ec_temp_hum1',
      kind: 'soilmoisture',
      value: 33,
      unit: '%',
      observedAt: '2026-01-02T00:30:00Z',
      collectedAt: '2026-01-03T06:00:00Z'
    },
    {
      gatewayId: 'north-shed',
      gatewayLabel: 'North shed',
      channel: 'soil_moisture_ec_ch1',
      kind: 'soilmoisture',
      value: 37,
      unit: '%',
      observedAt: '2026-01-02T04:45:00Z',
      collectedAt: '2026-01-03T06:00:00Z'
    },
    {
      gatewayId: 'north-shed',
      gatewayLabel: 'North shed',
      channel: 'soil_moisture_ec_ch1',
      kind: 'ec',
      value: 1.4,
      unit: 'mS/cm',
      observedAt: '2026-01-02T04:45:00Z',
      collectedAt: '2026-01-03T06:00:00Z'
    },
    {
      gatewayId: 'north-shed',
      gatewayLabel: 'North shed',
      channel: 'soil_moisture_ec_ch1',
      kind: 'soilmoisture',
      value: 99,
      unit: '%',
      observedAt: '2026-01-02T04:45:00',
      collectedAt: '2026-01-03T06:00:00Z'
    }
  ];
  const ny = EQ.summarizeFarmDays(rows, { timeZone: 'America/New_York' });
  assert.equal(ny.length, 1);
  assert.equal(ny[0].date, '2026-01-01');
  assert.equal(ny[0].channel, 'soil_moisture_ec_ch1');
  assert.equal(ny[0].gateway, 'North shed');
  assert.deepEqual(ny[0].summary.soilmoisture, [33, 37, 37, Date.parse('2026-01-02T04:45:00Z') / 1000, 2]);
  assert.deepEqual(ny[0].summary.ec, [1.4, 1.4, 1.4, Date.parse('2026-01-02T04:45:00Z') / 1000, 1]);

  const tokyo = EQ.summarizeFarmDays(rows, { timeZone: 'Asia/Tokyo' });
  assert.equal(tokyo[0].date, '2026-01-02');
});

check('plan_shape accepts settings.timeZone and separates valid from invalid fields', () => {
  const rawPlan = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core;
  const g = rawPlan.gardens[0];
  const wf = rawPlan.lrfNext?.waterFeed || {};
  const arch = {
    format: 'ecowitt-soil-day-v1',
    gateway: 'Main barn',
    date: '2026-01-01',
    timeZone: 'America/New_York',
    snapshots: [{ code: 0, data: { soil_ch1: { soilmoisture: item(44, '%', '2026-01-02T00:30:00Z') } } }]
  };
  const parsed = EQ.readFile(arch, Date.parse('2026-01-05T12:00:00Z'));
  const farmRow = EQ.dayRecord([], 'Main barn', parsed[0], g.id);
  const legacyRow = {
    id: 'legacy-row-1',
    gardenId: g.id,
    gateway: 'Main barn',
    channel: 'soil_ch1',
    date: '2026-01-01',
    summary: { soilmoisture: [40, 46, 45, Date.parse('2026-01-01T18:00:00Z') / 1000, 3] }
  };
  const goodPlan = {
    ...rawPlan,
    settings: { ...rawPlan.settings, timeZone: 'America/New_York' },
    lrfNext: {
      ...(rawPlan.lrfNext || {}),
      waterFeed: {
        ...wf,
        soilDays: { ...(wf.soilDays || {}), [farmRow.id]: farmRow, [legacyRow.id]: legacyRow }
      }
    }
  };
  const ok = SH.check(goodPlan);
  assert.equal(ok.unknown.length, 0, JSON.stringify(ok.unknown));
  assert.equal(ok.wrong.length, 0, JSON.stringify(ok.wrong));

  const badPlan = { ...goodPlan, settings: { ...goodPlan.settings, timeZone: 123 } };
  const bad = SH.check(badPlan);
  assert.equal(bad.wrong.some(w => w.place === 'settings.timeZone'), true);
});

checkAsync('equipment-reader archiveSoil buckets by farm day, writes beside legacy archives, and isolates per-day errors', async () => {
  const readerMod = await import(pathToFileURL(READER_PATH).href);
  assert.throws(() => readerMod.validateFarmTimeZone('-05:00'), /timezone/);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lrf-farmday-'));
  try {
    const snapA = { code: 0, gateway: 'Trial', data: { soil_ch1: { soilmoisture: item(44, '%', '2026-01-02T00:30:00Z') } } };
    const snapB = { code: 0, gateway: 'Trial', data: { soil_ch1: { soilmoisture: item(46, '%', '2026-01-02T05:15:00Z') } } };
    await readerMod.archiveSoil(dir, snapA, new Date('2026-01-02T00:35:00Z'), 'America/New_York');
    await readerMod.archiveSoil(dir, snapB, new Date('2026-01-02T05:20:00Z'), 'America/New_York');
    const files = fs.readdirSync(dir).sort();
    assert.deepEqual(files, ['trial-2026-01-01.json', 'trial-2026-01-02.json']);
    const jan1 = JSON.parse(fs.readFileSync(path.join(dir, 'trial-2026-01-01.json'), 'utf8'));
    assert.equal(jan1.timeZone, 'America/New_York');
    const parsedJan1 = EQ.readFile(jan1, Date.parse('2026-01-05T12:00:00Z'));
    assert.equal(parsedJan1[0].day.date, '2026-01-01');
    assert.equal(parsedJan1[0].day.timeZone, 'America/New_York');

    const fallbackSnap1 = { code: 0, gateway: 'Trial', data: { soil_ch1: { soilmoisture: item(31, '%', '2026-11-01T05:30:00Z') } } };
    const fallbackSnap2 = { code: 0, gateway: 'Trial', data: { soil_ch1: { soilmoisture: item(39, '%', '2026-11-01T06:30:00Z') } } };
    await readerMod.archiveSoil(dir, fallbackSnap1, new Date('2026-11-01T07:00:00Z'), 'America/New_York');
    await readerMod.archiveSoil(dir, fallbackSnap2, new Date('2026-11-01T07:00:00Z'), 'America/New_York');
    const nov1 = JSON.parse(fs.readFileSync(path.join(dir, 'trial-2026-11-01.json'), 'utf8'));
    assert.equal(nov1.snapshots.length, 2);

    const legacyFile = path.join(dir, 'legacy-2026-01-01.json');
    fs.writeFileSync(legacyFile, JSON.stringify({
      format: 'ecowitt-soil-day-v1',
      gateway: 'Legacy',
      date: '2026-01-01',
      snapshots: [{ code: 0, data: { soil_ch1: { soilmoisture: item(50, '%', '2026-01-01T12:00:00Z') } } }]
    }));
    const clashSnap1 = { code: 0, gateway: 'Legacy', data: { soil_ch1: { soilmoisture: item(51, '%', '2026-01-02T00:30:00Z') } } };
    const clashSnap2 = { code: 0, gateway: 'Legacy', data: { soil_ch1: { soilmoisture: item(52, '%', '2026-01-02T01:30:00Z') } } };
    await readerMod.archiveSoil(dir, clashSnap1, new Date('2026-01-02T02:00:00Z'), 'America/New_York');
    await readerMod.archiveSoil(dir, clashSnap2, new Date('2026-01-02T02:00:00Z'), 'America/New_York');
    const legacyAfter = JSON.parse(fs.readFileSync(legacyFile, 'utf8'));
    assert.equal(legacyAfter.timeZone, undefined);
    assert.equal(legacyAfter.snapshots.length, 1);
    const sideFile = path.join(dir, 'legacy-2026-01-01-america_new_york.json');
    const sideArchive = JSON.parse(fs.readFileSync(sideFile, 'utf8'));
    assert.equal(sideArchive.timeZone, 'America/New_York');
    assert.equal(sideArchive.snapshots.length, 2);
    const parsedSide = EQ.readFile(sideArchive, Date.parse('2026-01-05T12:00:00Z'));
    assert.equal(parsedSide[0].day.date, '2026-01-01');
    assert.deepEqual(parsedSide[0].day.summary.soilmoisture, [51, 52, 52, Date.parse('2026-01-02T01:30:00Z') / 1000, 2]);

    const badFile = path.join(dir, 'badmix-2026-01-01.json');
    fs.writeFileSync(badFile, 'corrupt-json');
    const multiDaySnap = {
      code: 0,
      gateway: 'Badmix',
      data: {
        soil_ch1: { soilmoisture: item(41, '%', '2026-01-02T00:30:00Z') },
        soil_ch2: { soilmoisture: item(47, '%', '2026-01-02T06:00:00Z') }
      }
    };
    await assert.rejects(
      readerMod.archiveSoil(dir, multiDaySnap, new Date('2026-01-02T07:00:00Z'), 'America/New_York'),
      /left in place/
    );
    assert.equal(fs.readFileSync(badFile, 'utf8'), 'corrupt-json');
    const healthyOtherDay = JSON.parse(fs.readFileSync(path.join(dir, 'badmix-2026-01-02.json'), 'utf8'));
    assert.equal(healthyOtherDay.timeZone, 'America/New_York');
    assert.equal(healthyOtherDay.snapshots.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

(async () => {
  for (const itemCheck of asyncChecks) {
    results.push(itemCheck.name);
    try {
      await itemCheck.fn();
    } catch (err) {
      failed.push(itemCheck.name);
      details.push({ name: itemCheck.name, error: String(err && err.message || err).slice(0, 400) });
    }
  }
  finished = true;
  if (failed.length) process.exitCode = 1;
})();
