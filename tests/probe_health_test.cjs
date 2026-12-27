'use strict';
/* Unit and integration tests for read-only Ecowitt probe battery, freshness, and suspect reading checks (#308). */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const REPO = path.resolve(__dirname, '..');
const [APP = REPO, PLAN = path.join(REPO, 'tests/farm/data/backup-plan.json')] = process.argv.slice(2);
const EQ = require(path.join(APP, 'js/equipment.js'));
const IO = require(path.join(APP, 'js/planio.js'));
const SH = require(path.join(__dirname, 'plan_shape.cjs'));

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
    fn();
  } catch (err) {
    failed.push(name);
    details.push({ name, error: String(err && err.message || err).slice(0, 400) });
  }
}

const rawPlan = JSON.parse(fs.readFileSync(PLAN, 'utf8'));
const baseGarden = { id: 'g-tunnel', name: 'East house', type: 'tunnel' };
const fieldGarden = { id: 'g-field', name: 'North field', type: 'field' };
const bed1 = { id: 'b-1', gardenId: baseGarden.id, bed: 'Bed 1', active: true };
const bed2 = { id: 'b-2', gardenId: baseGarden.id, bed: 'Bed 2', active: true };
const fieldBed = { id: 'b-f1', gardenId: fieldGarden.id, bed: 'Row 1', active: true };
const zone1 = { id: 'z-1', gardenId: baseGarden.id, name: 'Drip 1', beds: [bed1.id] };
const fieldZone = { id: 'z-f1', gardenId: fieldGarden.id, name: 'Field drip', beds: [fieldBed.id] };
const testPlan = {
  ...rawPlan,
  gardens: [baseGarden, fieldGarden],
  beds: [bed1, bed2, fieldBed]
};

const NOW = Date.parse('2026-06-15T12:00:00Z');
const isoAgo = min => new Date(NOW - min * 60000).toISOString();

function makePlacement(overrides = {}) {
  return {
    id: 'pl-1',
    gateway: 'Main barn',
    gatewayId: 'main-barn',
    channel: 'soil_moisture_ec_ch1',
    probeId: null,
    gardenId: baseGarden.id,
    bedId: bed1.id,
    bedLabel: bed1.bed,
    zoneId: zone1.id,
    zoneName: zone1.name,
    depthIn: 4,
    distanceTapeIn: 6,
    startAt: isoAgo(1440),
    endAt: null,
    reason: 'placed',
    priorPlacementId: null,
    note: null,
    ...overrides
  };
}

function soilObs(minAgo, value, overrides = {}) {
  return {
    id: 'obs-' + minAgo + '-' + (overrides.kind || 'soilmoisture'),
    gateway: 'Main barn',
    gatewayId: 'main-barn',
    channel: 'soil_moisture_ec_ch1',
    kind: 'soilmoisture',
    value,
    unit: '%',
    gardenId: baseGarden.id,
    at: isoAgo(minAgo),
    ...overrides
  };
}

check('healthy probe at expected interval and battery returns eligible without mutating input', () => {
  const placement = makePlacement();
  const readings = [
    soilObs(45, 32),
    soilObs(30, 33),
    soilObs(15, 34),
    soilObs(5, 34)
  ];
  const book = {
    zones: { [zone1.id]: zone1 },
    probePlacements: { [placement.id]: placement },
    reports: {}
  };
  const before = JSON.stringify({ readings, book, testPlan });

  const health = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings,
    book,
    plan: testPlan,
    battery: { value: 1.5, unit: 'V', observedAt: isoAgo(5) },
    now: NOW
  });

  assert.equal(health.status, 'healthy');
  assert.equal(health.freshness.status, 'fresh');
  assert.equal(health.freshness.ageSeconds, 300);
  assert.equal(health.battery.status, 'ok');
  assert.equal(health.battery.label, 'Battery 1.5 V');
  assert.equal(health.anomaly.status, 'none');
  assert.equal(health.eligibleForSuggestions, true);
  assert.deepEqual(health.ineligibleReasons, []);
  assert.equal(JSON.stringify({ readings, book, testPlan }), before);
});

check('late arrival is stale and backfill never resets the live freshness clock', () => {
  const placement = makePlacement();
  const lateReadings = [
    soilObs(180, 30, { observedAt: isoAgo(180), collectedAt: isoAgo(1), capture: 'live' }),
    soilObs(150, 31, { observedAt: isoAgo(150), collectedAt: isoAgo(1), capture: 'live' })
  ];
  const late = EQ.probeHealth({
    source: { gatewayId: 'main-barn', channel: 'soil_moisture_ec_ch1' },
    readings: lateReadings,
    placements: [placement],
    now: NOW
  });
  assert.equal(late.status, 'stale');
  assert.equal(late.freshness.status, 'stale');
  assert.equal(late.freshness.lateArrival, true);
  assert.equal(late.freshness.label, 'Stale (late arrival)');
  assert.equal(late.eligibleForSuggestions, false);
  assert.equal(late.ineligibleReasons.includes('stale'), true);

  const backfillOnly = EQ.probeHealth({
    source: { gatewayId: 'main-barn', channel: 'soil_moisture_ec_ch1' },
    readings: [
      soilObs(5, 31, { observedAt: isoAgo(5), collectedAt: isoAgo(1), capture: 'backfill' })
    ],
    channelStatus: {
      lastObservedAt: isoAgo(5),
      lastLiveObservedAt: isoAgo(180),
      lastCollectedAt: isoAgo(1),
      battery: { value: 1.4, unit: 'V' }
    },
    placements: [placement],
    now: NOW
  });
  assert.equal(backfillOnly.status, 'stale');
  assert.equal(backfillOnly.freshness.status, 'stale');
  assert.equal(backfillOnly.lastObservedAt, isoAgo(5));
  assert.equal(backfillOnly.lastLiveObservedAt, isoAgo(180));
  assert.equal(backfillOnly.eligibleForSuggestions, false);

  const pureBackfill = EQ.probeHealth({
    source: { gatewayId: 'main-barn', channel: 'soil_moisture_ec_ch1' },
    readings: [soilObs(5, 32, { observedAt: isoAgo(5), collectedAt: isoAgo(1), capture: 'backfill' })],
    placements: [placement],
    now: NOW
  });
  assert.equal(pureBackfill.status, 'stale');
  assert.equal(pureBackfill.freshness.backfillOnly, true);
  assert.equal(pureBackfill.freshness.label, 'Stale (backfill only)');
  assert.equal(pureBackfill.eligibleForSuggestions, false);
});

check('unexplained jump in covered tunnel is marked Suspect when watering and movement are ruled out', () => {
  const placement = makePlacement();
  const readings = [
    soilObs(45, 28),
    soilObs(30, 29),
    soilObs(15, 29),
    soilObs(5, 52)
  ];
  const book = {
    zones: { [zone1.id]: zone1 },
    probePlacements: { [placement.id]: placement },
    reports: {}
  };
  const health = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings,
    book,
    plan: testPlan,
    waterings: [],
    now: NOW
  });
  assert.equal(health.status, 'suspect');
  assert.equal(health.label, 'Suspect');
  assert.equal(health.anomaly.status, 'suspect');
  assert.equal(health.anomaly.kind, 'unexplained-jump');
  assert.equal(health.anomaly.metric, 'soilmoisture');
  assert.equal(health.anomaly.delta, 23);
  assert.match(health.anomaly.detail, /check the probe/i);
  assert.doesNotMatch(health.anomaly.detail, /broken|failed/i);
  assert.equal(health.eligibleForSuggestions, false);
  assert.equal(health.ineligibleReasons.includes('suspect'), true);
});

check('jump with missing context or overlap labels Uncertain instead of Suspect', () => {
  const outdoorPl = makePlacement({
    id: 'pl-field',
    gardenId: fieldGarden.id,
    bedId: fieldBed.id,
    bedLabel: fieldBed.bed,
    zoneId: fieldZone.id
  });
  const readings = [soilObs(45, 28, { gardenId: fieldGarden.id }), soilObs(30, 28, { gardenId: fieldGarden.id }), soilObs(5, 52, { gardenId: fieldGarden.id })];
  const noRain = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings,
    placements: [outdoorPl],
    waterings: [],
    plan: testPlan,
    now: NOW
  });
  assert.equal(noRain.status, 'uncertain');
  assert.equal(noRain.anomaly.status, 'uncertain');
  assert.deepEqual(noRain.anomaly.cannotRuleOut, ['rain']);
  assert.equal(noRain.eligibleForSuggestions, false);

  const unplaced = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: [soilObs(45, 28), soilObs(30, 28), soilObs(5, 52)],
    placements: [],
    waterings: [],
    plan: testPlan,
    gardenId: baseGarden.id,
    now: NOW
  });
  assert.equal(unplaced.status, 'uncertain');
  assert.equal(unplaced.anomaly.cannotRuleOut.includes('movement'), true);
  assert.equal(unplaced.eligibleForSuggestions, false);

  const noWaterLog = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: [soilObs(45, 28), soilObs(30, 28), soilObs(5, 52)],
    placements: [makePlacement()],
    plan: testPlan,
    now: NOW
  });
  assert.equal(noWaterLog.status, 'uncertain');
  assert.equal(noWaterLog.anomaly.cannotRuleOut.includes('watering'), true);
  assert.equal(noWaterLog.eligibleForSuggestions, false);

  const overlapA = makePlacement({ id: 'pl-oa', startAt: isoAgo(600), endAt: null });
  const overlapB = makePlacement({ id: 'pl-ob', startAt: isoAgo(300), endAt: null, bedId: bed2.id });
  const conflictRes = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: [soilObs(30, 32), soilObs(15, 32), soilObs(5, 33)],
    placements: [overlapA, overlapB],
    plan: testPlan,
    now: NOW
  });
  assert.equal(conflictRes.status, 'uncertain');
  assert.equal(conflictRes.anomaly.kind, 'placement-conflict');
  assert.equal(conflictRes.eligibleForSuggestions, false);
});

check('jump after recorded watering is explained and skipped runs do not explain jumps', () => {
  const placement = makePlacement();
  const readings = [
    soilObs(45, 26),
    soilObs(30, 27),
    soilObs(5, 50)
  ];
  const book = {
    zones: { [zone1.id]: zone1 },
    probePlacements: { [placement.id]: placement },
    reports: {}
  };

  const afterWater = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings,
    book,
    plan: testPlan,
    waterings: [{
      id: 'run-1',
      chosen: {
        id: 'rep-1',
        kind: 'run',
        gardenId: baseGarden.id,
        zoneId: zone1.id,
        beds: [bed1.id],
        at: isoAgo(25),
        elapsed: 15,
        status: 'Completed'
      }
    }],
    battery: { value: 1.5, unit: 'V' },
    now: NOW
  });
  assert.equal(afterWater.status, 'healthy');
  assert.equal(afterWater.anomaly.status, 'explained');
  assert.equal(afterWater.anomaly.kind, 'watering-jump');
  assert.equal(afterWater.eligibleForSuggestions, true);

  const skippedRun = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings,
    book,
    plan: testPlan,
    waterings: [{
      id: 'run-skip',
      chosen: {
        id: 'rep-skip',
        kind: 'run',
        gardenId: baseGarden.id,
        zoneId: zone1.id,
        beds: [bed1.id],
        at: isoAgo(25),
        elapsed: 15,
        status: 'Skipped'
      }
    }],
    now: NOW
  });
  assert.equal(skippedRun.status, 'suspect');
  assert.equal(skippedRun.anomaly.kind, 'unexplained-jump');
  assert.equal(skippedRun.eligibleForSuggestions, false);
});

check('prolonged flatline and context-backed flatline flag Suspect while short constant stretch stays Healthy', () => {
  const placement = makePlacement();
  const flatLong = [];
  for (let i = 0; i < 10; i++) {
    flatLong.push(soilObs(900 - i * 95, 34));
  }
  const pure = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: flatLong,
    placements: [placement],
    waterings: [],
    plan: testPlan,
    now: NOW
  });
  assert.equal(pure.status, 'suspect');
  assert.equal(pure.anomaly.kind, 'flatline');
  assert.equal(pure.eligibleForSuggestions, false);

  const flat6h = [];
  for (let i = 0; i < 6; i++) {
    flat6h.push(soilObs(365 - i * 72, 29));
  }
  const postWaterFlat = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: flat6h,
    placements: [placement],
    waterings: [{ at: isoAgo(240), elapsed: 15, gardenId: baseGarden.id, zoneId: zone1.id, status: 'Completed' }],
    plan: testPlan,
    now: NOW
  });
  assert.equal(postWaterFlat.status, 'suspect');
  assert.equal(postWaterFlat.anomaly.kind, 'flatline');
  assert.match(postWaterFlat.anomaly.detail, /unchanged after watering/);

  const shortSteady = [soilObs(45, 34), soilObs(25, 34), soilObs(5, 34)];
  const shortRes = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: shortSteady,
    placements: [placement],
    waterings: [],
    plan: testPlan,
    now: NOW
  });
  assert.equal(shortRes.status, 'healthy');
  assert.equal(shortRes.anomaly.status, 'none');
  assert.equal(shortRes.eligibleForSuggestions, true);
});

check('dated move resets jump and flatline baselines cleanly across move boundary', () => {
  const startWf = {
    zones: { [zone1.id]: zone1 },
    probePlacements: {},
    voids: {}
  };
  let seq = 0;
  const uid = () => 'pl-mv-' + (++seq);
  const placed = EQ.placeProbe(startWf, {
    gateway: 'Main barn',
    channel: 'soil_moisture_ec_ch1',
    gardenId: baseGarden.id,
    bedId: bed1.id,
    zoneId: zone1.id,
    startAt: isoAgo(1440)
  }, { plan: testPlan, book: startWf, uid, now: NOW });
  const moveTime = isoAgo(120);
  const moved = EQ.moveProbe(placed.book, placed.placed.id, {
    bedId: bed2.id,
    startAt: moveTime
  }, { plan: testPlan, book: placed.book, uid, now: NOW });

  const preFlatAndJumpReadings = [];
  for (let i = 0; i < 10; i++) {
    preFlatAndJumpReadings.push(soilObs(1080 - i * 95, 22));
  }
  preFlatAndJumpReadings.push(soilObs(60, 48));
  preFlatAndJumpReadings.push(soilObs(5, 47));

  const health = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: preFlatAndJumpReadings,
    book: moved.book,
    plan: testPlan,
    waterings: [],
    now: NOW
  });
  assert.equal(health.baselineResetAt, moveTime);
  assert.equal(health.status, 'healthy');
  assert.equal(health.anomaly.status, 'none');
  assert.equal(health.anomaly.sampleCount, 2);
  assert.equal(health.eligibleForSuggestions, true);
});

check('missing or low battery and zero readings distinguish Unknown from Suspect without dropping healthy eligibility', () => {
  const noData = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_ch1' },
    readings: [],
    now: NOW
  });
  assert.equal(noData.status, 'unknown');
  assert.equal(noData.label, 'Unknown');
  assert.equal(noData.freshness.status, 'unknown');
  assert.equal(noData.battery.status, 'unknown');
  assert.equal(noData.battery.label, 'Battery Unknown');
  assert.equal(noData.eligibleForSuggestions, false);

  const missingBat = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: [soilObs(15, 36), soilObs(5, 37)],
    placements: [makePlacement()],
    waterings: [],
    plan: testPlan,
    now: NOW
  });
  assert.equal(missingBat.status, 'healthy');
  assert.equal(missingBat.battery.status, 'unknown');
  assert.equal(missingBat.battery.label, 'Battery Unknown');
  assert.equal(missingBat.eligibleForSuggestions, true);

  assert.deepEqual(
    ['ok', 'low', 'low'].map((s, i) => EQ.formatBattery([{ value: 1.5, unit: 'V' }, { value: 1.1, unit: 'V' }, { value: 1, unit: '' }][i]).status),
    ['ok', 'low', 'low']
  );
  assert.equal(EQ.formatBattery({ value: 1.1, unit: 'V' }).label, 'Battery 1.1 V (low)');
  assert.equal(EQ.formatBattery({ value: 10, unit: '%' }).label, 'Battery 10% (low)');
});

check('unpack extracts WH52 and WH51 battery, and candidates keep it with the moisture it came with', () => {
  const sec = Math.floor((NOW - 300000) / 1000);
  const payload = {
    code: 0,
    gateway: 'Main barn',
    data: {
      battery: {
        soilmoisture_ec_sensor_ch1: { value: '1.5', unit: 'V', time: String(sec) },
        soilmoisture_sensor_ch2: { value: '4', unit: '' }
      },
      soil_moisture_ec_ch1: {
        soilmoisture: { value: '35', unit: '%', time: String(sec) },
        temperature: { value: '62', unit: '°F', time: String(sec) },
        ec: { value: '1200', unit: 'μS/cm', time: String(sec) }
      },
      soil_ch2: {
        soilmoisture: { value: '40', unit: '%', time: String(sec) }
      }
    }
  };
  const probes = EQ.unpack(payload, NOW);
  assert.deepEqual(probes[0].battery, { value: 1.5, unit: 'V', observedAt: new Date(sec * 1000).toISOString() });
  assert.deepEqual(probes[1].battery, { value: 4, unit: '', observedAt: null });

  const rows = EQ.candidates([], 'Main barn', probes[0], baseGarden.id);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows.map(r => [r.kind, r.battery ?? null]).sort(), [['ec', null], ['soilmoisture', { value: 1.5, unit: 'V' }], ['temperature', null]]);
  assert.equal(rows.some(r => 'health' in r), false);

  const corePlan = IO.split(rawPlan).core;
  const planWithRows = {
    ...corePlan,
    lrfNext: {
      ...(corePlan.lrfNext || {}),
      waterFeed: {
        ...(corePlan.lrfNext?.waterFeed || {}),
        soil: Object.fromEntries(rows.map(r => [r.id, r]))
      }
    }
  };
  const checked = SH.check(planWithRows);
  assert.equal(checked.unknown.length, 0, JSON.stringify(checked.unknown));
  assert.equal(checked.wrong.length, 0, JSON.stringify(checked.wrong));
});

check('blank limits fall back to defaults instead of being read as 0', () => {
  const placement = makePlacement();
  const normalReadings = [
    soilObs(45, 32),
    soilObs(30, 33),
    soilObs(5, 34),
    soilObs(45, 1.2, { kind: 'ec', unit: 'mS/cm' }),
    soilObs(5, 1.3, { kind: 'ec', unit: 'mS/cm' }),
    soilObs(45, 64, { kind: 'temperature', unit: '°F' }),
    soilObs(5, 66, { kind: 'temperature', unit: '°F' })
  ];
  for (const blank of ['', '   ', null]) {
    const healthy = EQ.probeHealth({
      source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
      readings: normalReadings,
      placements: [placement],
      waterings: [],
      plan: testPlan,
      now: NOW,
      cadenceSeconds: blank,
      jitterSeconds: blank,
      staleAfterSeconds: blank,
      moistureJump: blank,
      ecJump: blank,
      tempJump: blank,
      maxJumpWindowSeconds: blank,
      minFlatlineSamples: blank,
      minFlatlineHours: blank,
      contextFlatlineSamples: blank,
      contextFlatlineHours: blank
    });
    assert.equal(healthy.status, 'healthy');
    assert.equal(healthy.anomaly.status, 'none');
    assert.equal(healthy.freshness.cadenceSeconds, EQ.HEALTH_DEFAULTS.cadenceSeconds);
    assert.equal(healthy.freshness.jitterSeconds, EQ.HEALTH_DEFAULTS.jitterSeconds);
    assert.equal(healthy.freshness.staleAfterSeconds, EQ.HEALTH_DEFAULTS.cadenceSeconds + EQ.HEALTH_DEFAULTS.jitterSeconds);
  }

  // Blank maxJumpWindowSeconds still catches a real unexplained jump instead of turning window to 0
  const jumpReadings = [soilObs(45, 28), soilObs(30, 29), soilObs(15, 29), soilObs(5, 52)];
  const realJump = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: jumpReadings,
    placements: [placement],
    waterings: [],
    plan: testPlan,
    now: NOW,
    maxJumpWindowSeconds: ''
  });
  assert.equal(realJump.status, 'suspect');
  assert.equal(realJump.anomaly.kind, 'unexplained-jump');

  // Blank flatline limits do not flag stretches that only meet one of the two thresholds
  const longSparseFlat = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: [soilObs(845, 34), soilObs(425, 34), soilObs(5, 34)],
    placements: [placement],
    waterings: [],
    plan: testPlan,
    now: NOW,
    minFlatlineSamples: ''
  });
  assert.equal(longSparseFlat.status, 'healthy');
  assert.equal(longSparseFlat.anomaly.status, 'none');

  const shortDenseFlat = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: Array.from({ length: 9 }, (_, i) => soilObs(125 - i * 15, 34)),
    placements: [placement],
    waterings: [],
    plan: testPlan,
    now: NOW,
    minFlatlineHours: null
  });
  assert.equal(shortDenseFlat.status, 'healthy');
  assert.equal(shortDenseFlat.anomaly.status, 'none');

  const shortFlat = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: [soilObs(45, 34), soilObs(25, 34), soilObs(5, 34)],
    placements: [placement],
    waterings: [],
    plan: testPlan,
    now: NOW,
    minFlatlineSamples: '',
    minFlatlineHours: null,
    contextFlatlineSamples: '  ',
    contextFlatlineHours: ''
  });
  assert.equal(shortFlat.status, 'healthy');
  assert.equal(shortFlat.anomaly.status, 'none');

  // Explicit numeric jitterSeconds: 0 still sets jitter to 0
  const zeroJitter = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings: normalReadings,
    placements: [placement],
    waterings: [],
    plan: testPlan,
    now: NOW,
    jitterSeconds: 0
  });
  assert.equal(zeroJitter.freshness.jitterSeconds, 0);
  assert.equal(zeroJitter.freshness.staleAfterSeconds, EQ.HEALTH_DEFAULTS.cadenceSeconds);
});

check('stepped-out placement is ineligible for suggestions until reseated', () => {
  const readings = [soilObs(45, 32), soilObs(30, 33), soilObs(15, 34), soilObs(5, 34)];
  const stepped = makePlacement({ spot: 'middle', steppedOut: { since: '2026-06-15', why: 'Felt moist where the meter read under its dry line' } });
  const health = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings,
    placements: [stepped],
    plan: testPlan,
    now: NOW
  });
  assert.equal(health.eligibleForSuggestions, false);
  assert.ok(health.ineligibleReasons.includes('stepped-out'));

  const reseated = makePlacement({ spot: 'middle', steppedOut: null });
  const okHealth = EQ.probeHealth({
    source: { gateway: 'Main barn', channel: 'soil_moisture_ec_ch1' },
    readings,
    placements: [reseated],
    plan: testPlan,
    now: NOW
  });
  assert.equal(okHealth.eligibleForSuggestions, true);
  assert.ok(!okHealth.ineligibleReasons.includes('stepped-out'));
});

finished = true;
if (failed.length) process.exitCode = 1;
