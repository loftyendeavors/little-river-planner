'use strict';
/* Weekly outdoor bed water need against water received (#629, #416 build 3 step 1, js/waterneed.js).
 * First test is the hand-worked expected example from #629; followed by every Done-when requirement,
 * edge case, and checks against the made-up farm in both backup and compact formats across time zones.
 * usage: node waterneed_test.cjs <app-dir> <plan.json>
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
const W = req('waterfeed.js');
const F = req('farmcore.js');
const WN = req('waterneed.js');

const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const farmPlan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const farmEng = E.create(farmPlan, Lib);

const WEEK_MON = '2027-07-12';
const WEEK_DAYS = WN.weekBounds(WEEK_MON).days;
const PM_LOC = { lat: 41.6, elevationFt: 200, windHeightFt: 10 };
// Verified through farmcore.etoOutdoor: 2027-07-12..18 at 41.6N, 200ft, 79/61 F, 84/52% RH, 4.5 mph @ 10ft, 208 W/m2 -> 0.160 in/day
const pmDay = (date, more = {}) => ({
  date,
  tmaxF: 79,
  tminF: 61,
  rhMax: 84,
  rhMin: 52,
  windMph: 4.5,
  solarWm2: 208,
  ...more
});
const pmWeek = (more = {}) => WEEK_DAYS.map(d => pmDay(d, more));
const givenWeek = (etoIn = 0.16, method = 'penman-monteith') => WEEK_DAYS.map(date => ({ date, etoIn, method }));

function makeRun(id, zoneId, gardenId, beds, at, opts = {}) {
  return {
    id,
    job: opts.job || JSON.stringify([zoneId, at]),
    kind: 'run',
    gardenId,
    zoneId,
    beds,
    label: opts.label || 'Zone 2',
    at,
    entered: opts.entered || at,
    status: opts.status || 'Completed',
    elapsed: opts.elapsed !== undefined ? opts.elapsed : 40,
    planned: opts.planned !== undefined ? opts.planned : 40,
    meter: opts.meter !== undefined ? opts.meter : null,
    rate: opts.rate !== undefined ? opts.rate : null,
    source: opts.source || 'Grower observation',
    ...(opts.flow !== undefined ? { flow: opts.flow } : {})
  };
}

/** Build the made-up tomato bed plan from the #629 expected example. */
function examplePlan(overrides = {}) {
  const garden = {
    id: 'g-field',
    name: 'South Plot',
    type: 'field',
    ...(overrides.garden || {})
  };
  const beds = overrides.beds || [
    { id: 'b-tom', bed: '1', gardenId: 'g-field', type: 'IG', w: 2.5, l: 100, active: true },
    { id: 'b-2', bed: '2', gardenId: 'g-field', type: 'IG', w: 2.5, l: 100, active: true },
    { id: 'b-3', bed: '3', gardenId: 'g-field', type: 'IG', w: 2.5, l: 100, active: true },
    { id: 'b-4', bed: '4', gardenId: 'g-field', type: 'IG', w: 2.5, l: 100, active: true }
  ];
  const plantings = overrides.plantings !== undefined ? overrides.plantings : [
    {
      id: 'p-tom',
      bedId: 'b-tom',
      cropId: 'tomato',
      date: '2027-05-01',
      dtm: 75,
      hw: 60,
      tapeLines: 2,
      tapeLinesAt: '2027-05-01T12:00:00Z'
    }
  ];
  const defaultFlow = { gpm: 3.6, beds: { 'b-tom': 0.9, 'b-2': 0.9, 'b-3': 0.9, 'b-4': 0.9 } };
  const defaultReports = Object.fromEntries(
    ['2027-07-12', '2027-07-14', '2027-07-16', '2027-07-18'].map((d, i) => [
      `run-${i + 1}`,
      makeRun(`run-${i + 1}`, 'z2', 'g-field', ['b-tom', 'b-2', 'b-3', 'b-4'], `${d}T11:00:00.000Z`, {
        flow: defaultFlow
      })
    ])
  );
  const wf = {
    setups: overrides.setups !== undefined ? overrides.setups : { 'g-field': { tape: 'fc-12-045' } },
    zones: overrides.zones !== undefined ? overrides.zones : {
      z2: { id: 'z2', gardenId: 'g-field', name: 'Zone 2', beds: ['b-tom', 'b-2', 'b-3', 'b-4'] }
    },
    reports: overrides.reports !== undefined ? overrides.reports : defaultReports
  };
  return {
    settings: { year: 2027, timeZone: 'America/New_York', frostLast: '05-01', frostFirst: '10-15' },
    gardens: [garden],
    beds,
    crops: [],
    varieties: [],
    plantings,
    lrfNext: { waterFeed: wf }
  };
}

// ── 1. FIRST TEST: Expected example from #629 (hand-worked, both raw FAO-56 PM and exact 0.16 in/day) ──
t('expected example (#629): 100x2.5 ft tomato bed at Kc 1.15, ETo 0.16/d, 4x40m @ 0.9 gpm + 0.10 in rain is short by 0.26 in, 41 gal, 46 min', () => {
  const plan = examplePlan();
  const snap = JSON.stringify(plan);
  const eng = E.create(plan, Lib);

  // Confirm raw FAO-56 Penman-Monteith weather evaluates to 0.160 in/day on every day of the week
  for (const d of WEEK_DAYS) {
    const dayRes = F.etoOutdoor({ ...PM_LOC, ...pmDay(d) });
    assert.strictEqual(dayRes.ok, true);
    assert.strictEqual(dayRes.method, 'penman-monteith');
    assert.strictEqual(dayRes.etoIn, 0.16, `${d} gave ${dayRes.etoIn}`);
  }

  const res = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: pmWeek(),
    location: PM_LOC,
    rainIn: 0.10,
    rainShare: 1
  });

  assert.strictEqual(res.status, 'ok');
  assert.strictEqual(res.covered, false);
  assert.strictEqual(res.week, '2027-W28');
  assert.strictEqual(res.from, '2027-07-12');
  assert.strictEqual(res.to, '2027-07-18');
  assert.strictEqual(res.areaSqFt, 250);
  assert.strictEqual(res.areaBasis, 'bed length × bed width (no path set)');
  assert.strictEqual(res.restsOn.kc, 1.15);
  assert.strictEqual(res.restsOn.etoIn, 1.12);
  assert.strictEqual(res.restsOn.etoMethod, 'penman-monteith');
  assert.strictEqual(res.restsOn.daysWithWeather, 7);
  assert.strictEqual(res.restsOn.daysWithoutWeather, 0);
  assert.strictEqual(res.need.source, 'fao-56');
  assert.strictEqual(res.need.inches, 1.29);
  assert.strictEqual(Math.round(res.need.gallons), 201);
  assert.strictEqual(res.irrigation.gallons, 144);
  assert.strictEqual(res.irrigation.inches, 0.92);
  assert.strictEqual(res.irrigation.runs, 4);
  assert.strictEqual(res.rain.totalIn, 0.1);
  assert.strictEqual(res.rain.share, 1);
  assert.strictEqual(res.rain.countedIn, 0.1);
  assert.strictEqual(res.rain.countedGal, 15.6);
  assert.strictEqual(res.got.inches, 1.02);
  assert.strictEqual(Math.round(res.got.gallons), 160);
  assert.strictEqual(res.verdict, 'short');
  assert.strictEqual(res.diff.inches, -0.26);
  assert.strictEqual(Math.round(res.diff.gallons), -41);
  assert.strictEqual(res.diff.minutes, -46);
  assert.strictEqual(res.valve.zoneId, 'z2');
  assert.strictEqual(res.valve.bedGpm, 0.9);
  assert.ok(res.percent >= 79 && res.percent <= 80, `percent ${res.percent}`);
  // Read-only: nothing saved or mutated
  assert.strictEqual(JSON.stringify(plan), snap);
});

// ── 2. Ground basis: uses ledger's W.bedBasis (bed + path when pathFt set, else bed top) ──
t('ground basis follows waterfeed.bedBasis: adding a 1.5 ft path scales gallons by 1.6x and keeps need and got on the same ground', () => {
  const plan = examplePlan({ garden: { mapLayout: { pathFt: 1.5 } } });
  const eng = E.create(plan, Lib);
  const res = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0.10,
    rainShare: 1
  });
  const basis = W.bedBasis(eng, plan.gardens[0]);
  assert.strictEqual(res.areaSqFt, basis.areaOf('b-tom'));
  assert.strictEqual(res.areaSqFt, 400);
  assert.strictEqual(res.areaBasis, basis.label);
  assert.strictEqual(res.areaBasis, 'bed length × centre-to-centre spacing');
  // 1.288 in * 400 sq ft * 144/231 = 321.16 gal
  assert.strictEqual(res.need.inches, 1.29);
  assert.strictEqual(res.need.gallons, 321.2);
  // 144 gal over 400 sq ft = 0.5775 in -> 0.58 in (matches W.inchesOver(144, 400))
  assert.strictEqual(res.irrigation.gallons, 144);
  assert.strictEqual(res.irrigation.inches, Number(W.inchesOver(144, 400).toFixed(2)));
  assert.strictEqual(res.rain.countedGal, 24.9);
  assert.strictEqual(res.got.inches, 0.68);
  assert.strictEqual(res.verdict, 'short');
  // Deficit: 321.16 - 168.94 = 152.23 gal -> 152.23 / 0.9 = 169 min
  assert.strictEqual(res.diff.inches, -0.61);
  assert.strictEqual(res.diff.gallons, -152.2);
  assert.strictEqual(res.diff.minutes, -169);
});

// ── 3. Verdict band (±15% named constant ON_TRACK_BAND) ──
t('verdict band: ON_TRACK_BAND is 0.15; within ±15% is on-track, below is short, above is over, and band is configurable', () => {
  assert.strictEqual(WN.ON_TRACK_BAND, 0.15);
  assert.strictEqual(WN.judgeWater(0.849, 1.0), 'short');
  assert.strictEqual(WN.judgeWater(0.85, 1.0), 'on-track');
  assert.strictEqual(WN.judgeWater(1.0, 1.0), 'on-track');
  assert.strictEqual(WN.judgeWater(1.15, 1.0), 'on-track');
  assert.strictEqual(WN.judgeWater(1.151, 1.0), 'over');
  assert.strictEqual(WN.judgeWater(0.88, 1.0, 0.10), 'short');
  assert.strictEqual(WN.judgeWater(0, 0), 'on-track');
  assert.strictEqual(WN.judgeWater(0.1, 0), 'over');

  // On the example bed: 5 runs of 40 min @ 0.9 gpm = 180 gal = 1.155 in + 0.10 rain = 1.255 in (97.4% -> on-track)
  const flow = { gpm: 3.6, beds: { 'b-tom': 0.9, 'b-2': 0.9, 'b-3': 0.9, 'b-4': 0.9 } };
  const onTrackReports = Object.fromEntries(
    ['2027-07-12', '2027-07-13', '2027-07-14', '2027-07-16', '2027-07-18'].map((d, i) => [
      `ot-${i}`,
      makeRun(`ot-${i}`, 'z2', 'g-field', ['b-tom', 'b-2', 'b-3', 'b-4'], `${d}T11:00:00.000Z`, { flow })
    ])
  );
  const otRes = WN.bedWaterNeed(E.create(examplePlan({ reports: onTrackReports }), Lib), 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0.10,
    rainShare: 1
  });
  assert.strictEqual(otRes.verdict, 'on-track');

  // 7 runs of 45 min @ 0.9 gpm = 283.5 gal = 1.819 in -> over by +0.53 in, +82.8 gal, +92 min
  const overReports = Object.fromEntries(
    WEEK_DAYS.map((d, i) => [
      `ov-${i}`,
      makeRun(`ov-${i}`, 'z2', 'g-field', ['b-tom', 'b-2', 'b-3', 'b-4'], `${d}T11:00:00.000Z`, { elapsed: 45, flow })
    ])
  );
  const ovRes = WN.bedWaterNeed(E.create(examplePlan({ reports: overReports }), Lib), 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0
  });
  assert.strictEqual(ovRes.verdict, 'over');
  assert.ok(ovRes.diff.inches > 0 && ovRes.diff.gallons > 0 && ovRes.diff.minutes > 0);
  assert.strictEqual(ovRes.diff.minutes, 92);
});

// ── 4. Rain shown apart, plastic mulch share explicit and never assumed in silence ──
t('rain is shown on its own line; plastic mulch (rainShare: 0) excludes rain and omitted rainShare when rain fell refuses to guess', () => {
  const eng = E.create(examplePlan(), Lib);

  // Plastic mulch: 0.50 in rain fell, 0% counted
  const mulch = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0.50,
    rainShare: 0
  });
  assert.strictEqual(mulch.rain.totalIn, 0.5);
  assert.strictEqual(mulch.rain.share, 0);
  assert.strictEqual(mulch.rain.countedIn, 0);
  assert.strictEqual(mulch.rain.countedGal, 0);
  assert.strictEqual(mulch.irrigation.inches, 0.92);
  assert.strictEqual(mulch.got.inches, 0.92);
  assert.strictEqual(mulch.got.gallons, 144);
  assert.strictEqual(mulch.verdict, 'short');

  // Partial mulch: 0.50 in rain fell, 40% counted = 0.20 in -> got = 1.124 in -> 87.3% -> on-track
  const partial = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0.50,
    rainShare: 0.4
  });
  assert.strictEqual(partial.rain.countedIn, 0.2);
  assert.strictEqual(partial.got.inches, 1.12);
  assert.strictEqual(partial.verdict, 'on-track');

  // Rain fell, rainShare omitted: NEVER assumed in silence
  const unstated = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0.50
  });
  assert.strictEqual(unstated.rain.totalIn, 0.5);
  assert.strictEqual(unstated.rain.share, null);
  assert.strictEqual(unstated.rain.countedIn, null);
  assert.strictEqual(unstated.rain.known, false);
  assert.strictEqual(unstated.rain.status, 'not known');
  assert.strictEqual(unstated.irrigation.gallons, 144);
  assert.strictEqual(unstated.irrigation.known, true);
  assert.strictEqual(unstated.got.known, false);
  assert.strictEqual(unstated.got.status, 'not known');
  assert.strictEqual(unstated.verdict, null);
  assert.strictEqual(unstated.status, 'not-known');

  // Daily rain inside weather array: all 7 days present sums cleanly; missing daily rain refuses to assume 0
  const allDailyRain = WEEK_DAYS.map((date, i) => ({ date, etoIn: 0.16, rainIn: i === 2 ? 0.10 : 0 }));
  const fromDaily = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, { weather: allDailyRain, rainShare: 1 });
  assert.strictEqual(fromDaily.rain.totalIn, 0.1);
  assert.strictEqual(fromDaily.got.inches, 1.02);

  const partialDailyRain = WEEK_DAYS.slice(0, 6).map((date, i) => ({ date, etoIn: 0.16, rainIn: i === 2 ? 0.10 : 0 }));
  const incompleteRain = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, { weather: partialDailyRain, rainShare: 1 });
  assert.strictEqual(incompleteRain.rain.known, false);
  assert.strictEqual(incompleteRain.rain.status, 'not known');
  assert.strictEqual(incompleteRain.verdict, null);
});

// ── 5. Typed weekly target wins over worked-out need and says which was used ──
t('typed weekly target wins over FAO-56 need, names source as typed, and works even without weather or Kc', () => {
  const eng = E.create(examplePlan(), Lib);
  const res = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0.10,
    rainShare: 1,
    targetIn: 1.00
  });
  assert.strictEqual(res.need.source, 'typed');
  assert.strictEqual(res.need.inches, 1);
  assert.strictEqual(res.need.gallons, 155.8);
  assert.strictEqual(res.verdict, 'on-track');
  assert.strictEqual(res.status, 'ok');

  // Works with no weather at all
  const noWeather = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    rainIn: 0,
    targetIn: 1.50
  });
  assert.strictEqual(noWeather.need.source, 'typed');
  assert.strictEqual(noWeather.need.inches, 1.5);
  assert.strictEqual(noWeather.verdict, 'short');
  assert.strictEqual(noWeather.restsOn.daysWithWeather, 0);
  assert.strictEqual(noWeather.restsOn.daysWithoutWeather, 7);
});

// ── 6. Covered expected example (#638): 650 sq ft floor share, 0.15 in/day -> 1.05 in (~425 gal), same shape as open ground ──
t('covered expected example (#638): 650 sq ft floor share, 0.15 in/day -> 1.05 in (~425 gal), same answer shape as open ground', () => {
  const juneMon = '2027-06-14';
  const juneDays = WN.weekBounds(juneMon).days;
  const housePlan = {
    v: 3,
    settings: { timeZone: 'America/New_York' },
    gardens: [
      { id: 'g-ha', name: 'House A', type: 'greenhouse', measuredSize: { v: 1, widthFt: 26, lengthFt: 100 } }
    ],
    beds: [
      { id: 'ha-1', gardenId: 'g-ha', bed: 'Bed 1', w: 3, l: 100, type: 'IG', active: true, lrfTrellis: { v: 1, type: 'vertical' } },
      { id: 'ha-2', gardenId: 'g-ha', bed: 'Bed 2', w: 3, l: 100, type: 'IG', active: true, lrfTrellis: { v: 1, type: 'vertical' } },
      { id: 'ha-3', gardenId: 'g-ha', bed: 'Bed 3', w: 3, l: 100, type: 'IG', active: true, lrfTrellis: { v: 1, type: 'vertical' } },
      { id: 'ha-4', gardenId: 'g-ha', bed: 'Bed 4', w: 3, l: 100, type: 'IG', active: true, lrfTrellis: { v: 1, type: 'vertical' } }
    ],
    plantings: [
      { id: 'p-ha-1', bedId: 'ha-1', cropId: 'tomato', date: '2027-03-18', dtm: 75, hw: 60, tapeLines: 2, tapeLinesAt: '2027-03-18T12:00:00Z' }
    ],
    crops: [],
    varieties: [],
    lrfNext: {
      waterFeed: {
        zones: {
          zha: { id: 'zha', gardenId: 'g-ha', name: 'House A Drip', beds: ['ha-1'], rate: 2.0 }
        },
        reports: {
          rha1: makeRun('rha1', 'zha', 'g-ha', ['ha-1'], '2027-06-15T12:00:00.000Z', {
            rate: 2.0,
            elapsed: 100,
            flow: { gpm: 2.0, beds: { 'ha-1': 2.0 } }
          }),
          rha2: makeRun('rha2', 'zha', 'g-ha', ['ha-1'], '2027-06-18T12:00:00.000Z', {
            rate: 2.0,
            elapsed: 110,
            flow: { gpm: 2.0, beds: { 'ha-1': 2.0 } }
          })
        }
      }
    }
  };
  const before = JSON.stringify(housePlan);
  const haEng = E.create(housePlan, Lib);
  const insideWeek = juneDays.map(date => ({ date, lightMol: 26.4 }));
  const res = WN.bedWaterNeed(haEng, 'ha-1', juneMon, {
    indoorLight: insideWeek,
    location: PM_LOC
  });

  // Ground share: 26 * 100 / 4 = 650 sq ft; 26.4 mol/m2/day inside -> 0.1500 in/day -> 1.05 in / 425.4 gal
  assert.strictEqual(res.covered, true);
  assert.strictEqual(res.status, 'ok');
  assert.strictEqual(res.areaSqFt, 650);
  assert.strictEqual(res.areaBasis, 'its share of the floor');
  assert.strictEqual(res.need.source, 'almeria-radiation');
  assert.strictEqual(res.need.inches, 1.05);
  assert.strictEqual(res.need.gallons, 425.4);
  assert.strictEqual(res.restsOn.kc, 1.2);
  assert.strictEqual(res.restsOn.crops[0].trellised, true);
  assert.strictEqual(res.restsOn.crops[0].kcSource, 'fao-56-table-12-fn2');
  assert.strictEqual(res.restsOn.etoMethod, 'almeria-radiation');
  assert.strictEqual(res.restsOn.daysWithLight, 7);
  assert.strictEqual(res.restsOn.daysWithoutLight, 0);
  assert.strictEqual(res.restsOn.lightSource, 'inside');
  assert.strictEqual(res.irrigation.gallons, 420);
  assert.strictEqual(res.rain.countedIn, 0);
  assert.strictEqual(res.rain.share, 0);
  assert.strictEqual(res.verdict, 'on-track');
  assert.strictEqual(JSON.stringify(housePlan), before);

  // Same answer shape as open ground (top-level keys, restsOn keys, and daily breakdown keys match)
  const openEng = E.create(examplePlan(), Lib);
  const openRes = WN.bedWaterNeed(openEng, 'b-tom', WEEK_MON, {
    weather: pmWeek(),
    location: PM_LOC,
    rainIn: 0
  });
  assert.deepStrictEqual(Object.keys(res), Object.keys(openRes));
  assert.deepStrictEqual(Object.keys(res.restsOn), Object.keys(openRes.restsOn));
  assert.deepStrictEqual(Object.keys(res.restsOn.days[0]), Object.keys(openRes.restsOn.days[0]));

  // Outdoor rain does not enter a covered bed or block its verdict as 'rain share not set'
  const rainyRes = WN.bedWaterNeed(haEng, 'ha-1', juneMon, {
    indoorLight: insideWeek,
    rainIn: 0.75
  });
  assert.strictEqual(rainyRes.status, 'ok');
  assert.strictEqual(rainyRes.rain.totalIn, 0.75);
  assert.strictEqual(rainyRes.rain.share, 0);
  assert.strictEqual(rainyRes.rain.countedIn, 0);
  assert.strictEqual(rainyRes.got.gallons, 420);

  // Typed target still wins under cover (both with light present and with no light at all)
  const typedWithLight = WN.bedWaterNeed(haEng, 'ha-1', juneMon, {
    indoorLight: insideWeek,
    targetIn: 1.50
  });
  assert.strictEqual(typedWithLight.status, 'ok');
  assert.strictEqual(typedWithLight.need.source, 'typed');
  assert.strictEqual(typedWithLight.need.inches, 1.5);
  assert.strictEqual(typedWithLight.verdict, 'short');
  assert.strictEqual(typedWithLight.restsOn.daysWithLight, 7);

  const tunnelBed = farmPlan.beds.find(b => b.gardenId === 'g-tunnel' && farmEng.isSoilBed(b));
  assert.ok(tunnelBed);
  const tFlow = { gpm: 1.0, beds: { [tunnelBed.id]: 1.0 } };
  const tBook = {
    zones: { zt: { id: 'zt', gardenId: 'g-tunnel', name: 'Tunnel Valve', beds: [tunnelBed.id], rate: 1.0 } },
    reports: {
      rt1: makeRun('rt1', 'zt', 'g-tunnel', [tunnelBed.id], '2027-05-12T12:00:00.000Z', { elapsed: 60, flow: tFlow })
    }
  };
  const tunnelTyped = WN.bedWaterNeed(farmEng, tunnelBed.id, '2027-05-13', {
    book: tBook,
    targetIn: 1.00
  });
  assert.strictEqual(tunnelTyped.covered, true);
  assert.strictEqual(tunnelTyped.status, 'ok');
  assert.strictEqual(tunnelTyped.note, null);
  assert.strictEqual(tunnelTyped.need.source, 'typed');
  assert.strictEqual(tunnelTyped.need.inches, 1);
  assert.strictEqual(tunnelTyped.areaBasis, 'its share of the floor');
  assert.strictEqual(tunnelTyped.irrigation.gallons, 60);
  assert.strictEqual(tunnelTyped.verdict, 'short');
  assert.strictEqual(tunnelTyped.restsOn.daysWithLight, 0);
  assert.strictEqual(tunnelTyped.restsOn.daysWithoutLight, 7);
  assert.ok(tunnelTyped.diff.minutes < 0);
});

// ── 7. ETo method reporting: Penman-Monteith, Hargreaves fallback, mixed week ──
t('ETo method reports penman-monteith, hargreaves with missing readings, and mixed when days differ', () => {
  const eng = E.create(examplePlan(), Lib);

  // Temperature-only week -> Hargreaves fallback via farmcore.etoOutdoor
  const tempOnly = WEEK_DAYS.map(date => ({ date, lat: 41.6, tmaxF: 79, tminF: 61 }));
  const harg = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, { weather: tempOnly, rainIn: 0 });
  assert.strictEqual(harg.status, 'ok');
  assert.strictEqual(harg.restsOn.etoMethod, 'hargreaves');
  assert.deepStrictEqual(harg.restsOn.etoMethods, ['hargreaves']);
  assert.ok(harg.restsOn.hargreavesMissing.includes('humidity'));
  assert.ok(harg.restsOn.hargreavesMissing.includes('wind'));
  assert.ok(harg.restsOn.hargreavesMissing.includes('light'));

  // Mixed week: 5 full PM days + 2 temp-only Hargreaves days
  const mixedWeather = WEEK_DAYS.map((date, i) => (
    i < 5 ? pmDay(date) : { date, tmaxF: 79, tminF: 61 }
  ));
  const mix = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, { weather: mixedWeather, location: PM_LOC, rainIn: 0 });
  assert.strictEqual(mix.status, 'ok');
  assert.strictEqual(mix.restsOn.etoMethod, 'mixed');
  assert.deepStrictEqual(mix.restsOn.etoMethods.sort(), ['hargreaves', 'penman-monteith']);
  assert.strictEqual(mix.restsOn.daysWithWeather, 7);
});

// ── 8. Missing and invalid weather days (never silent; >2 missing gives no verdict) ──
t('missing weather days are counted; 1-2 missing days scale explicitly and >2 missing or invalid days give no verdict', () => {
  const eng = E.create(examplePlan(), Lib);

  // 1 missing day (6 with weather): does NOT fill in silence, and keeps full-week need accurate
  const sixDays = pmWeek().slice(0, 6);
  const miss1 = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: sixDays,
    location: PM_LOC,
    rainIn: 0.10,
    rainShare: 1
  });
  assert.strictEqual(miss1.status, 'ok');
  assert.strictEqual(miss1.restsOn.daysWithWeather, 6);
  assert.strictEqual(miss1.restsOn.daysWithoutWeather, 1);
  assert.deepStrictEqual(miss1.restsOn.missingWeatherDates, ['2027-07-18']);
  assert.strictEqual(miss1.restsOn.weatherGapFilled, true);
  assert.strictEqual(miss1.restsOn.estimatedWeatherDays, 1);
  assert.strictEqual(miss1.restsOn.measuredNeedIn, 1.1);
  assert.strictEqual(miss1.restsOn.estimatedNeedIn, 0.18);
  assert.strictEqual(miss1.need.inches, 1.29);
  assert.strictEqual(miss1.verdict, 'short');

  // 2 missing days (5 with weather): still produces a verdict, explicitly noting 2 estimated days
  const fiveDays = pmWeek().slice(0, 5);
  const miss2 = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: fiveDays,
    location: PM_LOC,
    rainIn: 0.10,
    rainShare: 1
  });
  assert.strictEqual(miss2.status, 'ok');
  assert.strictEqual(miss2.restsOn.daysWithWeather, 5);
  assert.strictEqual(miss2.restsOn.daysWithoutWeather, 2);
  assert.deepStrictEqual(miss2.restsOn.missingWeatherDates, ['2027-07-17', '2027-07-18']);
  assert.strictEqual(miss2.restsOn.estimatedWeatherDays, 2);
  assert.strictEqual(miss2.need.inches, 1.29);
  assert.strictEqual(miss2.verdict, 'short');

  // 3 missing days (> MAX_MISSING_WEATHER_DAYS = 2): NO verdict and NO weekly need
  assert.strictEqual(WN.MAX_MISSING_WEATHER_DAYS, 2);
  const fourDays = pmWeek().slice(0, 4);
  const miss3 = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: fourDays,
    location: PM_LOC,
    rainIn: 0.10,
    rainShare: 1
  });
  assert.strictEqual(miss3.status, 'missing-weather');
  assert.strictEqual(miss3.verdict, null);
  assert.strictEqual(miss3.need.inches, null);
  assert.strictEqual(miss3.need.gallons, null);
  assert.strictEqual(miss3.diff, null);
  assert.strictEqual(miss3.restsOn.daysWithWeather, 4);
  assert.strictEqual(miss3.restsOn.daysWithoutWeather, 3);
  assert.strictEqual(miss3.restsOn.missingWeatherDates.length, 3);
  assert.strictEqual(miss3.restsOn.weatherGapFilled, false);

  // Impossible weather readings (tmaxF < tminF) are refused by farmcore.etoOutdoor and count as missing/invalid
  const badThree = pmWeek().map((d, i) => (i < 3 ? { ...d, tmaxF: 50, tminF: 70 } : d));
  const invRes = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: badThree,
    location: PM_LOC,
    rainIn: 0
  });
  assert.strictEqual(invRes.status, 'missing-weather');
  assert.strictEqual(invRes.verdict, null);
  assert.strictEqual(invRes.restsOn.daysWithoutWeather, 3);
  assert.strictEqual(invRes.restsOn.invalidWeatherDays.length, 3);
});

// ── 9. Disputed, unknown, untimed, and skipped watering runs ──
t('disputed, unknown, multi-bed unflowed, and untimed runs give "not known", never zero; skipped and metered runs count cleanly', () => {
  const flow = { gpm: 3.6, beds: { 'b-tom': 0.9, 'b-2': 0.9, 'b-3': 0.9, 'b-4': 0.9 } };
  const beds4 = ['b-tom', 'b-2', 'b-3', 'b-4'];
  const evalReports = reports => WN.bedWaterNeed(
    E.create(examplePlan({ reports }), Lib),
    'b-tom',
    WEEK_MON,
    { weather: givenWeek(0.16), rainIn: 0 }
  );

  // Work conflict (disputed elapsed 40 vs 25 on one run beside a good run) -> not known
  const workDispute = evalReports({
    good: makeRun('good', 'z2', 'g-field', beds4, '2027-07-12T11:00:00.000Z', { flow }),
    d1: makeRun('d1', 'z2', 'g-field', beds4, '2027-07-14T11:00:00.000Z', { job: 'j-disp', elapsed: 40, flow }),
    d2: makeRun('d2', 'z2', 'g-field', beds4, '2027-07-14T11:00:00.000Z', { job: 'j-disp', elapsed: 25, flow })
  });
  assert.strictEqual(workDispute.irrigation.status, 'not known');
  assert.strictEqual(workDispute.irrigation.gallons, null);
  assert.strictEqual(workDispute.irrigation.inches, null);
  assert.strictEqual(workDispute.irrigation.disputed, 1);
  assert.strictEqual(workDispute.got.status, 'not known');
  assert.strictEqual(workDispute.verdict, null);
  assert.strictEqual(workDispute.status, 'not-known');

  // Conflicting meter readings -> not known
  const meterDispute = evalReports({
    m1: makeRun('m1', 'z2', 'g-field', beds4, '2027-07-12T11:00:00.000Z', { job: 'j-m', meter: 140, flow }),
    m2: makeRun('m2', 'z2', 'g-field', beds4, '2027-07-12T11:00:00.000Z', { job: 'j-m', meter: 180, flow })
  });
  assert.strictEqual(meterDispute.irrigation.status, 'not known');
  assert.strictEqual(meterDispute.verdict, null);

  // Share conflict (metered run with differing bed flows) -> not known
  const shareDispute = evalReports({
    s1: makeRun('s1', 'z2', 'g-field', beds4, '2027-07-12T11:00:00.000Z', { job: 'j-s', meter: 160, flow }),
    s2: makeRun('s2', 'z2', 'g-field', beds4, '2027-07-12T11:00:00.000Z', {
      job: 'j-s',
      meter: 160,
      flow: { gpm: 3.15, beds: { 'b-tom': 0.45, 'b-2': 0.9, 'b-3': 0.9, 'b-4': 0.9 } }
    })
  });
  assert.strictEqual(shareDispute.irrigation.status, 'not known');
  assert.strictEqual(shareDispute.verdict, null);

  // Pure scope conflict (same meter 40 and elapsed 40, only beds differ: ['b-tom'] vs ['b-tom', 'b-2']) -> not known
  const scopeDispute = evalReports({
    sc1: makeRun('sc1', 'z2', 'g-field', ['b-tom'], '2027-07-12T11:00:00.000Z', { job: 'j-sc', meter: 40 }),
    sc2: makeRun('sc2', 'z2', 'g-field', ['b-tom', 'b-2'], '2027-07-12T11:00:00.000Z', { job: 'j-sc', meter: 40 })
  });
  assert.strictEqual(scopeDispute.irrigation.status, 'not known');
  assert.strictEqual(scopeDispute.irrigation.disputed, 1);
  assert.strictEqual(scopeDispute.verdict, null);

  // Unknown gallons (elapsed only, no flow/rate/meter) -> not known
  const unknownGal = evalReports({
    u1: makeRun('u1', 'z2', 'g-field', ['b-tom'], '2027-07-12T11:00:00.000Z', { elapsed: 40 })
  });
  assert.strictEqual(unknownGal.irrigation.status, 'not known');
  assert.strictEqual(unknownGal.verdict, null);

  // Multi-bed run without stored flow -> bed share not known (never silently split or zeroed)
  const noFlowMulti = evalReports({
    nf1: makeRun('nf1', 'z2', 'g-field', beds4, '2027-07-12T11:00:00.000Z', { rate: 3.6, elapsed: 40 })
  });
  assert.strictEqual(noFlowMulti.irrigation.status, 'not known');
  assert.strictEqual(noFlowMulti.verdict, null);

  // Untimed run entered in or after this week -> not known; entered before this week -> ignored
  const untimedHere = evalReports({
    ut1: makeRun('ut1', 'z2', 'g-field', beds4, 'noon', { entered: '2027-07-13T12:00:00.000Z', flow })
  });
  assert.strictEqual(untimedHere.irrigation.status, 'not known');
  assert.strictEqual(untimedHere.irrigation.untimed, 1);
  assert.strictEqual(untimedHere.verdict, null);

  const untimedOld = evalReports({
    utOld: makeRun('utOld', 'z2', 'g-field', beds4, 'noon', { entered: '2027-07-05T12:00:00.000Z', flow })
  });
  assert.strictEqual(untimedOld.irrigation.known, true);
  assert.strictEqual(untimedOld.irrigation.gallons, 0);
  assert.strictEqual(untimedOld.irrigation.untimed, 0);

  // Undisputed skipped run -> 0 gal, known
  const skipped = evalReports({
    sk1: makeRun('sk1', 'z2', 'g-field', beds4, '2027-07-12T11:00:00.000Z', { status: 'Skipped', elapsed: 0, flow })
  });
  assert.strictEqual(skipped.irrigation.known, true);
  assert.strictEqual(skipped.irrigation.gallons, 0);
  assert.strictEqual(skipped.irrigation.skipped, 1);
  assert.strictEqual(skipped.verdict, 'short');

  // Metered multi-bed run with stored flow splits by bed flow share (200 * 0.9 / 3.6 = 50 gal)
  const metered = evalReports({
    mt1: makeRun('mt1', 'z2', 'g-field', beds4, '2027-07-12T11:00:00.000Z', { meter: 200, flow })
  });
  assert.strictEqual(metered.irrigation.known, true);
  assert.strictEqual(metered.irrigation.gallons, 50);

  // Single-bed run with typed rate and no stored flow counts all of its gallons
  const singleBed = evalReports({
    sb1: makeRun('sb1', 'z2', 'g-field', ['b-tom'], '2027-07-12T11:00:00.000Z', { rate: 0.9, elapsed: 40 })
  });
  assert.strictEqual(singleBed.irrigation.known, true);
  assert.strictEqual(singleBed.irrigation.gallons, 36);

  // Shared run where this bed had 0 gpm (shut off / unplanted) delivers 0 gal, not disputed or unknown
  const zeroShare = evalReports({
    zs1: makeRun('zs1', 'z2', 'g-field', beds4, '2027-07-12T11:00:00.000Z', {
      flow: { gpm: 2.7, beds: { 'b-tom': 0, 'b-2': 0.9, 'b-3': 0.9, 'b-4': 0.9 } }
    })
  });
  assert.strictEqual(zeroShare.irrigation.known, true);
  assert.strictEqual(zeroShare.irrigation.gallons, 0);
  assert.strictEqual(zeroShare.irrigation.runs, 0);
});

// ── 10. Two crops in one bed, mid-week planting/pull-out/failure, and empty bed ──
t('two crops in one bed: area-weighted Kc when both have Kc, and missing-kc refusal when one lacks Kc', () => {
  // 60 ft tomato (150 sq ft, Kc 1.15) + 40 ft pepper (100 sq ft, Kc 1.05) -> weighted Kc = 1.11
  const twoCropPlan = examplePlan({
    plantings: [
      { id: 'p-t', bedId: 'b-tom', cropId: 'tomato', date: '2027-05-01', dtm: 75, hw: 60, ft: 60, tapeLines: 2, tapeLinesAt: '2027-05-01T12:00:00Z' },
      { id: 'p-p', bedId: 'b-tom', cropId: 'pepper', date: '2027-05-01', dtm: 70, hw: 50, ft: 40 }
    ]
  });
  const eng = E.create(twoCropPlan, Lib);
  const res = WN.bedWaterNeed(eng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0.10,
    rainShare: 1
  });
  assert.strictEqual(res.status, 'ok');
  assert.strictEqual(res.restsOn.kc, 1.11);
  // 1.12 * 1.11 = 1.2432 in -> 1.24 in
  assert.strictEqual(res.need.inches, 1.24);
  assert.strictEqual(res.restsOn.crops.length, 2);
  assert.strictEqual(res.verdict, 'short');

  // Made-up farm: north-field-1 has two staggered lettuce_head plantings (tests kcOnly crop lettuce + weighting)
  const lettuceDays = WN.weekBounds('2027-05-17').days;
  const lettuceRes = WN.bedWaterNeed(farmEng, 'north-field-1', '2027-05-17', {
    weather: lettuceDays.map(date => ({ date, etoIn: 0.15 })),
    rainIn: 0
  });
  assert.strictEqual(lettuceRes.status, 'ok');
  assert.ok(lettuceRes.restsOn.crops.length >= 2);
  assert.ok(lettuceRes.restsOn.crops.every(c => c.kcKey === 'lettuce'));
  assert.ok(lettuceRes.need.inches > 0);

  // Made-up farm: north-field-12 has cucumber_pickling (has Kc) + radish (no Kc) -> refuses to guess radish's Kc
  const mixedKcRes = WN.bedWaterNeed(farmEng, 'north-field-12', '2027-07-15', {
    weather: givenWeek(0.16),
    rainIn: 0
  });
  assert.strictEqual(mixedKcRes.status, 'missing-kc');
  assert.strictEqual(mixedKcRes.verdict, null);
  assert.strictEqual(mixedKcRes.need.inches, null);
  assert.ok(mixedKcRes.restsOn.missingKc.some(x => x.cropId === 'radish'));
  // Typed target still works on a bed with a missing-Kc crop
  const mixedKcTyped = WN.bedWaterNeed(farmEng, 'north-field-12', '2027-07-15', {
    weather: givenWeek(0.16),
    rainIn: 0,
    targetIn: 1.0
  });
  assert.strictEqual(mixedKcTyped.status, 'ok');
  assert.strictEqual(mixedKcTyped.need.source, 'typed');
  assert.strictEqual(mixedKcTyped.verdict, 'short');
});

t('mid-week planting, mid-week pull-out / failure, and empty bed each give a sensible answer', () => {
  // Planted Thursday 2027-07-15 (4 planted days: Thu-Sun at initial Kc 0.60, 3 empty days Mon-Wed)
  const midPlantEng = E.create(examplePlan({
    plantings: [
      { id: 'p-new', bedId: 'b-tom', cropId: 'tomato', date: '2027-07-15', dtm: 75, hw: 60, tapeLines: 2, tapeLinesAt: '2027-07-15T12:00:00Z' }
    ],
    reports: {}
  }), Lib);
  const midPlant = WN.bedWaterNeed(midPlantEng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0
  });
  assert.strictEqual(midPlant.status, 'ok');
  assert.strictEqual(midPlant.restsOn.plantedDays, 4);
  assert.strictEqual(midPlant.restsOn.emptyDays, 3);
  assert.strictEqual(midPlant.restsOn.kc, 0.6);
  // 4 * 0.60 * 0.16 = 0.384 in -> 0.38 in; 0.384 * 250 * 144 / 231 = 59.84 gal -> 59.8 gal
  assert.strictEqual(midPlant.need.inches, 0.38);
  assert.strictEqual(midPlant.need.gallons, 59.8);
  // Valve gpm must resolve from a planted day (Thu-Sun), not empty Monday!
  assert.strictEqual(midPlant.valve.bedGpm, 0.9);
  assert.strictEqual(midPlant.diff.minutes, -66);

  // Pulled Wednesday 2027-07-14 via done.flip (Mon-Wed = 3 planted days, Thu-Sun = 4 empty days)
  const pulledEng = E.create(examplePlan({
    plantings: [
      {
        id: 'p-pull',
        bedId: 'b-tom',
        cropId: 'tomato',
        date: '2027-05-01',
        dtm: 75,
        hw: 60,
        done: { flip: '2027-07-14' },
        tapeLines: 2,
        tapeLinesAt: '2027-05-01T12:00:00Z'
      }
    ],
    reports: {}
  }), Lib);
  const pulled = WN.bedWaterNeed(pulledEng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0
  });
  assert.strictEqual(pulled.status, 'ok');
  assert.strictEqual(pulled.restsOn.plantedDays, 3);
  assert.strictEqual(pulled.restsOn.emptyDays, 4);
  assert.ok(pulled.need.inches > 0 && pulled.need.inches < 0.6);
  assert.strictEqual(pulled.valve.bedGpm, 0.9);

  // Failed Thursday 2027-07-15 (in ground Mon-Wed = 3 days, gone from Thu)
  const failedEng = E.create(examplePlan({
    plantings: [
      {
        id: 'p-fail',
        bedId: 'b-tom',
        cropId: 'tomato',
        date: '2027-05-01',
        dtm: 75,
        hw: 60,
        failed: { on: '2027-07-15', at: '2027-07-15T10:00:00.000Z' },
        tapeLines: 2,
        tapeLinesAt: '2027-05-01T12:00:00Z'
      }
    ],
    reports: {}
  }), Lib);
  const failedRes = WN.bedWaterNeed(failedEng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0
  });
  assert.strictEqual(failedRes.restsOn.plantedDays, 3);
  assert.strictEqual(failedRes.restsOn.emptyDays, 4);

  // Empty bed all week: need 0, status 'empty', no verdict (rain does not flag it 'over')
  const emptyEng = E.create(examplePlan({ plantings: [], reports: {} }), Lib);
  const empty = WN.bedWaterNeed(emptyEng, 'b-tom', WEEK_MON, {
    weather: givenWeek(0.16),
    rainIn: 0.50,
    rainShare: 1
  });
  assert.strictEqual(empty.status, 'empty');
  assert.strictEqual(empty.need.source, 'empty');
  assert.strictEqual(empty.need.inches, 0);
  assert.strictEqual(empty.need.gallons, 0);
  assert.strictEqual(empty.verdict, null);
  assert.strictEqual(empty.restsOn.plantedDays, 0);
  assert.strictEqual(empty.restsOn.emptyDays, 7);

  // Empty bed with an explicit typed pre-watering target still gives a verdict
  const preWater = WN.bedWaterNeed(emptyEng, 'b-tom', WEEK_MON, {
    targetIn: 0.50,
    rainIn: 0.50,
    rainShare: 1
  });
  assert.strictEqual(preWater.status, 'ok');
  assert.strictEqual(preWater.need.source, 'typed');
  assert.strictEqual(preWater.verdict, 'on-track');
});

// ── 11. Week bounds, timezone boundaries, valve resolution, non-soil beds, validation ──
t('weekBounds handles dates and ISO weeks; run timestamps use farm timezone, not UTC', () => {
  const fromWed = WN.weekBounds('2027-07-15');
  const fromIso = WN.weekBounds('2027-W28');
  assert.deepStrictEqual(fromWed, fromIso);
  assert.strictEqual(fromIso.from, '2027-07-12');
  assert.strictEqual(fromIso.to, '2027-07-18');
  assert.strictEqual(fromIso.days.length, 7);

  // 2026 has 53 ISO weeks; 2027 only has 52
  assert.strictEqual(WN.weekBounds('2026-W53').from, '2026-12-28');
  assert.throws(() => WN.weekBounds('2027-W53'));
  assert.throws(() => WN.weekBounds('2027-02-30'));

  // 2027-07-12T02:30:00.000Z is Sunday 2027-07-11 22:30 EDT in America/New_York -> previous week (W27), NOT W28
  const flow = { gpm: 3.6, beds: { 'b-tom': 0.9, 'b-2': 0.9, 'b-3': 0.9, 'b-4': 0.9 } };
  const tzEng = E.create(examplePlan({
    reports: {
      sunNight: makeRun('sunNight', 'z2', 'g-field', ['b-tom', 'b-2', 'b-3', 'b-4'], '2027-07-12T02:30:00.000Z', { flow })
    }
  }), Lib);
  const w28 = WN.bedWaterNeed(tzEng, 'b-tom', '2027-W28', { weather: givenWeek(0.16), rainIn: 0 });
  const w27 = WN.bedWaterNeed(tzEng, 'b-tom', '2027-W27', {
    weather: WN.weekBounds('2027-W27').days.map(date => ({ date, etoIn: 0.16 })),
    rainIn: 0
  });
  assert.strictEqual(w28.irrigation.gallons, 0);
  assert.strictEqual(w27.irrigation.gallons, 36);
});

t('valve resolution handles typed zone tapeRate/lines, single-bed rate, ambiguous zones, non-soil beds, and bad inputs', () => {
  // Typed zone tapeRate & lines (no garden setup) -> 100 * 2 * 0.45 / 100 = 0.9 gpm
  const zoneTapeEng = E.create(examplePlan({
    setups: {},
    zones: { zt: { id: 'zt', gardenId: 'g-field', name: 'Typed Tape', beds: ['b-tom'], tapeRate: 0.45, lines: 2 } },
    reports: {}
  }), Lib);
  const ztRes = WN.bedWaterNeed(zoneTapeEng, 'b-tom', WEEK_MON, { weather: givenWeek(0.16), rainIn: 0 });
  assert.strictEqual(ztRes.valve.bedGpm, 0.9);
  assert.strictEqual(ztRes.diff.minutes, -223);

  // Ambiguous valves (bed on two zones without opts.zoneId) -> refuses to guess valve minutes
  const ambigEng = E.create(examplePlan({
    zones: {
      za: { id: 'za', gardenId: 'g-field', name: 'Zone A', beds: ['b-tom'], rate: 0.9 },
      zb: { id: 'zb', gardenId: 'g-field', name: 'Zone B', beds: ['b-tom'], rate: 1.8 }
    },
    setups: {},
    reports: {}
  }), Lib);
  const ambig = WN.bedWaterNeed(ambigEng, 'b-tom', WEEK_MON, { weather: givenWeek(0.16), rainIn: 0 });
  assert.strictEqual(ambig.valve.ambiguous, true);
  assert.strictEqual(ambig.valve.bedGpm, null);
  assert.strictEqual(ambig.diff.minutes, null);
  const picked = WN.bedWaterNeed(ambigEng, 'b-tom', WEEK_MON, { weather: givenWeek(0.16), rainIn: 0, zoneId: 'zb' });
  assert.strictEqual(picked.valve.ambiguous, false);
  assert.strictEqual(picked.valve.bedGpm, 1.8);
  assert.strictEqual(picked.diff.minutes, -112);

  // Non-soil beds (tower, bench, container) and missing bed return clean unavailable status
  const tower = farmPlan.beds.find(b => farmEng.isTower(b));
  const crate = farmPlan.beds.find(b => farmEng.isCt(b));
  assert.strictEqual(WN.bedWaterNeed(farmEng, tower.id, WEEK_MON).status, 'not-soil-bed');
  assert.strictEqual(WN.bedWaterNeed(farmEng, crate.id, WEEK_MON).status, 'not-soil-bed');
  assert.strictEqual(WN.bedWaterNeed(farmEng, 'no-such-bed', WEEK_MON).status, 'no-bed');

  // Impossible caller inputs throw instead of clamping silently
  assert.throws(() => WN.bedWaterNeed(zoneTapeEng, 'b-tom', WEEK_MON, { targetIn: -0.5 }));
  assert.throws(() => WN.bedWaterNeed(zoneTapeEng, 'b-tom', WEEK_MON, { rainIn: -0.1 }));
  assert.throws(() => WN.bedWaterNeed(zoneTapeEng, 'b-tom', WEEK_MON, { rainIn: 0.2, rainShare: 1.5 }));
  assert.throws(() => WN.bedWaterNeed(zoneTapeEng, 'b-tom', WEEK_MON, { rainIn: 0.2, rainShare: -0.1 }));
  assert.throws(() => WN.bedWaterNeed(zoneTapeEng, 'b-tom', WEEK_MON, { band: 1 }));
});

// ── 12. gardenWaterNeed across real gardens on the made-up farm ──
t('gardenWaterNeed evaluates every active soil bed in Kitchen Garden (with path), North Field (no path), House A, and Caterpillar Tunnel', () => {
  const before = JSON.stringify(farmPlan);
  const kitchen = WN.gardenWaterNeed(farmEng, 'g-kitchen-garden', WEEK_MON, {
    weather: pmWeek(),
    location: PM_LOC,
    rainIn: 0.10,
    rainShare: 1
  });
  assert.strictEqual(kitchen.covered, false);
  assert.strictEqual(kitchen.areaBasis, 'bed length × centre-to-centre spacing');
  assert.ok(kitchen.beds.length > 0);

  const north = WN.gardenWaterNeed(farmEng, 'g-north-field', '2027-05-17', {
    weather: WN.weekBounds('2027-05-17').days.map(date => ({ date, etoIn: 0.15 })),
    rainIn: 0
  });
  assert.strictEqual(north.areaBasis, 'bed length × bed width (no path set)');
  assert.ok(north.beds.some(b => b.status === 'ok' && b.need.source === 'fao-56'));

  // House A with inside light + typed override on house-a-1
  const juneDays = WN.weekBounds('2027-06-14').days;
  const houseA = WN.gardenWaterNeed(farmEng, 'g-house-a', '2027-06-14', {
    indoorLight: juneDays.map(date => ({ date, lightMol: 26.4 })),
    targetsByBed: { 'house-a-1': 1.2 }
  });
  assert.strictEqual(houseA.covered, true);
  const b1 = houseA.beds.find(b => b.bedId === 'house-a-1');
  const b2 = houseA.beds.find(b => b.bedId === 'house-a-2');
  assert.strictEqual(b1.need.source, 'typed');
  assert.strictEqual(b1.need.inches, 1.2);
  assert.strictEqual(b2.status, 'ok');
  assert.strictEqual(b2.need.source, 'almeria-radiation');
  assert.strictEqual(b2.restsOn.lightSource, 'inside');
  assert.ok(b2.need.inches > 0);

  // Caterpillar Tunnel with outside light x coverShare (floor-share basis)
  const tunnel = WN.gardenWaterNeed(farmEng, 'g-tunnel', '2027-06-14', {
    weather: juneDays.map(date => ({ date, solarMj: 20 })),
    coverShare: 0.70
  });
  assert.strictEqual(tunnel.covered, true);
  assert.strictEqual(tunnel.areaBasis, 'its share of the floor');
  const tCuke = tunnel.beds.find(b => b.restsOn.crops.some(c => c.kcKey === 'cucumber'));
  assert.ok(tCuke);
  assert.strictEqual(tCuke.status, 'ok');
  assert.strictEqual(tCuke.need.source, 'almeria-radiation');
  assert.strictEqual(tCuke.restsOn.lightSource, 'outside-times-cover');
  assert.strictEqual(tCuke.restsOn.coverShare, 0.7);
  assert.strictEqual(JSON.stringify(farmPlan), before);
});

// ── 13. Covered light priority: inside first, else outside x cover share, else no answer ──
t('covered light priority: inside light beats outside x cover share, cover share comes from given/lightPairs/garden, and missing share or light gives no answer', () => {
  const juneMon = '2027-06-14';
  const juneDays = WN.weekBounds(juneMon).days;
  const makeHouseEng = (gardenExtra = {}) => E.create({
    v: 3,
    settings: { timeZone: 'America/New_York' },
    gardens: [{ id: 'g-h', name: 'House A', type: 'greenhouse', measuredSize: { v: 1, widthFt: 26, lengthFt: 100 }, ...gardenExtra }],
    beds: [
      { id: 'hb-1', gardenId: 'g-h', bed: 'Bed 1', w: 3, l: 100, type: 'IG', active: true },
      { id: 'hb-2', gardenId: 'g-h', bed: 'Bed 2', w: 3, l: 100, type: 'IG', active: true },
      { id: 'hb-3', gardenId: 'g-h', bed: 'Bed 3', w: 3, l: 100, type: 'IG', active: true },
      { id: 'hb-4', gardenId: 'g-h', bed: 'Bed 4', w: 3, l: 100, type: 'IG', active: true }
    ],
    plantings: [{ id: 'p-1', bedId: 'hb-1', cropId: 'tomato', date: '2027-03-18', dtm: 75, hw: 60 }],
    crops: [],
    varieties: [],
    lrfNext: { waterFeed: { zones: {}, reports: {} } }
  }, Lib);
  const hEng = makeHouseEng();

  // 1) Inside light wins over outside light + coverShare (never multiplied by coverShare)
  const both = WN.bedWaterNeed(hEng, 'hb-1', juneMon, {
    indoorLight: juneDays.map(date => ({ date, solarMj: 10 })),
    weather: juneDays.map(date => ({ date, solarMj: 24 })),
    coverShare: 0.65
  });
  assert.strictEqual(both.status, 'ok');
  assert.strictEqual(both.restsOn.lightSource, 'inside');
  assert.deepStrictEqual(both.restsOn.lightSources, ['inside']);
  assert.strictEqual(both.restsOn.days[0].lightMj, 10);
  assert.strictEqual(both.restsOn.days[0].lightSource, 'inside');

  // 2) Outside light x given coverShare (20 MJ x 0.50 = 10 MJ inside -> identical need to 10 MJ inside!)
  const outsideGiven = WN.bedWaterNeed(hEng, 'hb-1', juneMon, {
    weather: juneDays.map(date => ({ date, solarMj: 20 })),
    coverShare: 0.50
  });
  assert.strictEqual(outsideGiven.status, 'ok');
  assert.strictEqual(outsideGiven.restsOn.lightSource, 'outside-times-cover');
  assert.deepStrictEqual(outsideGiven.restsOn.lightSources, ['outside-times-cover']);
  assert.strictEqual(outsideGiven.restsOn.coverShare, 0.5);
  assert.strictEqual(outsideGiven.restsOn.coverShareSource, 'given');
  assert.strictEqual(outsideGiven.restsOn.days[0].lightMj, 10);
  assert.strictEqual(outsideGiven.need.inches, both.need.inches);

  // 3) Outside light x climate.lightFactor(lightPairs) when >= 3 pairs; < 3 pairs refuses
  const pairsOk = [
    { indoor: 13, outdoor: 20 },
    { indoor: 6.5, outdoor: 10 },
    { indoor: 19.5, outdoor: 30 }
  ];
  const fromPairs = WN.bedWaterNeed(hEng, 'hb-1', juneMon, {
    outdoorLight: juneDays.map(date => ({ date, solarMj: 20 })),
    lightPairs: pairsOk
  });
  assert.strictEqual(fromPairs.status, 'ok');
  assert.strictEqual(fromPairs.restsOn.lightSource, 'outside-times-cover');
  assert.strictEqual(fromPairs.restsOn.coverShare, 0.65);
  assert.strictEqual(fromPairs.restsOn.coverShareSource, 'measured-pairs');
  assert.strictEqual(fromPairs.restsOn.days[0].lightMj, 13);

  const tooFewPairs = WN.bedWaterNeed(hEng, 'hb-1', juneMon, {
    outdoorLight: juneDays.map(date => ({ date, solarMj: 20 })),
    lightPairs: pairsOk.slice(0, 2)
  });
  assert.strictEqual(tooFewPairs.status, 'missing-weather');
  assert.strictEqual(tooFewPairs.verdict, null);
  assert.strictEqual(tooFewPairs.need.inches, null);
  assert.ok(tooFewPairs.reason.includes('fewer than 3 paired light days'));

  // 4) Garden-stored transmission when no explicit opt or pairs
  const gardenEng = makeHouseEng({ transmission: 0.72 });
  const fromGarden = WN.bedWaterNeed(gardenEng, 'hb-1', juneMon, {
    weather: juneDays.map(date => ({ date, solarWm2: 250 }))
  });
  assert.strictEqual(fromGarden.status, 'ok');
  assert.strictEqual(fromGarden.restsOn.coverShare, 0.72);
  assert.strictEqual(fromGarden.restsOn.coverShareSource, 'garden');

  // 5) Outside light with NO cover share anywhere -> refuses (never silently assumes 65%)
  const noShare = WN.bedWaterNeed(hEng, 'hb-1', juneMon, {
    weather: juneDays.map(date => ({ date, solarMj: 20 }))
  });
  assert.strictEqual(noShare.status, 'missing-weather');
  assert.strictEqual(noShare.verdict, null);
  assert.strictEqual(noShare.need.inches, null);
  assert.strictEqual(noShare.reason, 'cover light share not set');
  assert.strictEqual(noShare.restsOn.daysWithLight, 0);
  assert.strictEqual(noShare.restsOn.daysWithoutLight, 7);

  // 6) climate.days()-shaped houseDays ({ date, light, complete }) + mixed week fallback
  const mixed = WN.bedWaterNeed(hEng, 'hb-1', juneMon, {
    houseDays: [
      { date: juneDays[0], light: 26.4, complete: true },
      { date: juneDays[1], light: 26.4, complete: true },
      { date: juneDays[2], light: 26.4, complete: true },
      { date: juneDays[3], light: 12.0, complete: false },
      { date: juneDays[4], light: null, complete: true }
    ],
    weather: juneDays.map(date => ({ date, lightMol: 40.6 })),
    coverShare: 0.65
  });
  assert.strictEqual(mixed.status, 'ok');
  assert.strictEqual(mixed.restsOn.daysWithLight, 7);
  assert.strictEqual(mixed.restsOn.lightSource, 'mixed');
  assert.deepStrictEqual(mixed.restsOn.lightSources.sort(), ['inside', 'outside-times-cover']);
  assert.strictEqual(mixed.restsOn.days[0].lightSource, 'inside');
  assert.strictEqual(mixed.restsOn.days[3].lightSource, 'outside-times-cover');
  assert.strictEqual(mixed.restsOn.days[4].lightSource, 'outside-times-cover');

  // 7) Temperature-only weather under cover does NOT fall back to Hargreaves -> no answer
  const tempOnly = WN.bedWaterNeed(hEng, 'hb-1', juneMon, {
    weather: juneDays.map(date => ({ date, lat: 41.6, tmaxF: 82, tminF: 62 })),
    coverShare: 0.65
  });
  assert.strictEqual(tempOnly.status, 'missing-weather');
  assert.strictEqual(tempOnly.verdict, null);
  assert.strictEqual(tempOnly.need.inches, null);
  assert.strictEqual(tempOnly.restsOn.daysWithLight, 0);
  assert.strictEqual(tempOnly.restsOn.daysWithoutLight, 7);
});

// ── 14. Covered monotonicity: each Done-when check is its own named test ──
function makeCoveredCropEng(cropId, plantedDate, extraBed = {}, extraPlant = {}) {
  return E.create({
    v: 3,
    settings: { timeZone: 'America/New_York' },
    gardens: [{ id: 'g-m', name: 'House A', type: 'greenhouse', measuredSize: { v: 1, widthFt: 26, lengthFt: 100 } }],
    beds: [
      { id: 'm-1', gardenId: 'g-m', bed: 'Bed 1', w: 3, l: 100, type: 'IG', active: true, ...extraBed },
      { id: 'm-2', gardenId: 'g-m', bed: 'Bed 2', w: 3, l: 100, type: 'IG', active: true },
      { id: 'm-3', gardenId: 'g-m', bed: 'Bed 3', w: 3, l: 100, type: 'IG', active: true },
      { id: 'm-4', gardenId: 'g-m', bed: 'Bed 4', w: 3, l: 100, type: 'IG', active: true }
    ],
    plantings: cropId ? [{ id: 'pm-1', bedId: 'm-1', cropId, date: plantedDate, dtm: 75, hw: 60, ...extraPlant }] : [],
    crops: [],
    varieties: [],
    lrfNext: { waterFeed: { zones: {}, reports: {} } }
  }, Lib);
}

t('covered water need rises with light', () => {
  const juneMon = '2027-06-14';
  const juneDays = WN.weekBounds(juneMon).days;
  const matureEng = makeCoveredCropEng('tomato', '2027-03-18');
  const lowLight = WN.bedWaterNeed(matureEng, 'm-1', juneMon, { indoorLight: juneDays.map(date => ({ date, lightMol: 10 })) });
  const midLight = WN.bedWaterNeed(matureEng, 'm-1', juneMon, { indoorLight: juneDays.map(date => ({ date, lightMol: 20 })) });
  const hiLight = WN.bedWaterNeed(matureEng, 'm-1', juneMon, { indoorLight: juneDays.map(date => ({ date, lightMol: 30 })) });
  assert.ok(lowLight.need.inches < midLight.need.inches);
  assert.ok(midLight.need.inches < hiLight.need.inches);
  assert.ok(Math.abs(hiLight.need.inches / lowLight.need.inches - 3) < 0.05);
});

t('covered water need rises with crop size (growth stage Kc)', () => {
  const juneMon = '2027-06-14';
  const juneDays = WN.weekBounds(juneMon).days;
  const light20 = juneDays.map(date => ({ date, lightMol: 20 }));
  const youngRes = WN.bedWaterNeed(makeCoveredCropEng('tomato', '2027-06-10'), 'm-1', juneMon, { indoorLight: light20 });
  const devRes = WN.bedWaterNeed(makeCoveredCropEng('tomato', '2027-04-28'), 'm-1', juneMon, { indoorLight: light20 });
  const matureRes = WN.bedWaterNeed(makeCoveredCropEng('tomato', '2027-03-18'), 'm-1', juneMon, { indoorLight: light20 });
  assert.strictEqual(youngRes.restsOn.kc, 0.6);
  assert.ok(youngRes.restsOn.kc < devRes.restsOn.kc);
  assert.ok(devRes.restsOn.kc < matureRes.restsOn.kc);
  assert.strictEqual(matureRes.restsOn.kc, 1.2);
  assert.ok(youngRes.need.inches < devRes.need.inches);
  assert.ok(devRes.need.inches < matureRes.need.inches);
  assert.ok(Math.abs(matureRes.need.inches / youngRes.need.inches - 2) < 0.03);
});

t('covered dull week needs less water than a bright week', () => {
  const marchMon = '2027-03-15';
  const marchDays = WN.weekBounds(marchMon).days;
  const julyMon = '2027-07-12';
  const julyDays = WN.weekBounds(julyMon).days;
  const marchMatureEng = makeCoveredCropEng('tomato', '2027-01-01');
  const dullMarch = WN.bedWaterNeed(marchMatureEng, 'm-1', marchMon, { indoorLight: marchDays.map(date => ({ date, lightMol: 8 })) });
  const brightMarch = WN.bedWaterNeed(marchMatureEng, 'm-1', marchMon, { indoorLight: marchDays.map(date => ({ date, lightMol: 24 })) });
  const julyMatureEng = makeCoveredCropEng('tomato', '2027-04-15');
  const brightJuly = WN.bedWaterNeed(julyMatureEng, 'm-1', julyMon, { indoorLight: julyDays.map(date => ({ date, lightMol: 34.8 })) });
  assert.ok(dullMarch.need.inches < brightMarch.need.inches);
  assert.ok(brightMarch.need.inches < brightJuly.need.inches);
});

t('covered trellised vines use FAO-56 Table 12 fn. 2 Kc while untrellised vines, lettuce, empty, and missing-Kc beds behave cleanly', () => {
  const juneMon = '2027-06-14';
  const juneDays = WN.weekBounds(juneMon).days;
  const light20 = juneDays.map(date => ({ date, lightMol: 20 }));

  const trellisedTom = WN.bedWaterNeed(makeCoveredCropEng('tomato', '2027-03-18'), 'm-1', juneMon, { indoorLight: light20 });
  const flatTom = WN.bedWaterNeed(makeCoveredCropEng('tomato', '2027-03-18', { lrfTrellis: { v: 1, type: 'none' } }), 'm-1', juneMon, { indoorLight: light20 });
  assert.strictEqual(trellisedTom.restsOn.kc, 1.2);
  assert.strictEqual(flatTom.restsOn.kc, 1.15);
  assert.strictEqual(flatTom.restsOn.crops[0].trellised, false);
  assert.strictEqual(flatTom.restsOn.crops[0].kcSource, 'fao-56-table-12');
  assert.ok(trellisedTom.need.inches > flatTom.need.inches);

  const flat = { lrfTrellis: { v: 1, type: 'none' } };
  const cukeEng = extra => makeCoveredCropEng('cucumber', '2027-04-10', extra, { dtm: 55, hw: 50 });
  const cukeTrellis = WN.bedWaterNeed(cukeEng(), 'm-1', juneMon, { indoorLight: light20 });
  const cukeFlat = WN.bedWaterNeed(cukeEng(flat), 'm-1', juneMon, { indoorLight: light20 });
  assert.strictEqual(cukeTrellis.restsOn.kc, 1.15);
  assert.strictEqual(cukeFlat.restsOn.kc, 1);
  assert.ok(cukeTrellis.need.inches > cukeFlat.need.inches);

  const pepEng = extra => makeCoveredCropEng('pepper', '2027-03-20', extra, { dtm: 70, hw: 50 });
  const pepTrellis = WN.bedWaterNeed(pepEng(), 'm-1', juneMon, { indoorLight: light20 });
  const pepFlat = WN.bedWaterNeed(pepEng(flat), 'm-1', juneMon, { indoorLight: light20 });
  assert.strictEqual(pepTrellis.restsOn.kc, 1.15);
  assert.strictEqual(pepFlat.restsOn.kc, 1.05);

  const lettuceEng = makeCoveredCropEng('lettuce_head', '2027-04-21', {}, { dtm: 55, hw: 15 });
  const lettuceRes = WN.bedWaterNeed(lettuceEng, 'm-1', juneMon, { indoorLight: light20 });
  assert.strictEqual(lettuceRes.restsOn.kc, 1);
  assert.strictEqual(lettuceRes.restsOn.crops[0].trellised, false);
  assert.strictEqual(lettuceRes.restsOn.crops[0].kcSource, 'fao-56-table-12');

  // Empty covered bed gives 0 need, status 'empty', no verdict
  const emptyHouse = WN.bedWaterNeed(makeCoveredCropEng(null, null), 'm-1', juneMon, { indoorLight: light20 });
  assert.strictEqual(emptyHouse.status, 'empty');
  assert.strictEqual(emptyHouse.need.inches, 0);
  assert.strictEqual(emptyHouse.verdict, null);

  // Made-up farm House B Bed 3 (basil, no Kc) refuses to guess Kc under cover
  const basilRes = WN.bedWaterNeed(farmEng, 'house-b-3', juneMon, { indoorLight: light20 });
  assert.strictEqual(basilRes.status, 'missing-kc');
  assert.strictEqual(basilRes.verdict, null);
  assert.strictEqual(basilRes.need.inches, null);
});

// ── 15. Covered missing & invalid light days (> 2 missing days gives no verdict) ──
t('covered missing light days: 1–2 missing days scale explicitly; more than two missing or invalid days give no verdict', () => {
  const juneMon = '2027-06-14';
  const juneDays = WN.weekBounds(juneMon).days;
  const eng = E.create({
    v: 3,
    settings: { timeZone: 'America/New_York' },
    gardens: [{ id: 'g-m', name: 'House A', type: 'greenhouse', measuredSize: { v: 1, widthFt: 26, lengthFt: 100 } }],
    beds: [
      { id: 'm-1', gardenId: 'g-m', bed: 'Bed 1', w: 3, l: 100, type: 'IG', active: true },
      { id: 'm-2', gardenId: 'g-m', bed: 'Bed 2', w: 3, l: 100, type: 'IG', active: true },
      { id: 'm-3', gardenId: 'g-m', bed: 'Bed 3', w: 3, l: 100, type: 'IG', active: true },
      { id: 'm-4', gardenId: 'g-m', bed: 'Bed 4', w: 3, l: 100, type: 'IG', active: true }
    ],
    plantings: [{ id: 'pm-1', bedId: 'm-1', cropId: 'tomato', date: '2027-03-18', dtm: 75, hw: 60 }],
    crops: [],
    varieties: [],
    lrfNext: { waterFeed: { zones: {}, reports: {} } }
  }, Lib);
  const fullLight = juneDays.map(date => ({ date, lightMol: 26.4 }));

  // 1 missing day: scales explicitly from the 6 lit days
  const miss1 = WN.bedWaterNeed(eng, 'm-1', juneMon, { indoorLight: fullLight.slice(0, 6) });
  assert.strictEqual(miss1.status, 'ok');
  assert.strictEqual(miss1.restsOn.daysWithLight, 6);
  assert.strictEqual(miss1.restsOn.daysWithoutLight, 1);
  assert.deepStrictEqual(miss1.restsOn.missingLightDates, ['2027-06-20']);
  assert.strictEqual(miss1.restsOn.weatherGapFilled, true);
  assert.strictEqual(miss1.restsOn.estimatedWeatherDays, 1);
  assert.strictEqual(miss1.restsOn.days[6].estimated, true);
  assert.ok(miss1.restsOn.measuredNeedIn > 0.85 && miss1.restsOn.estimatedNeedIn > 0.14);
  assert.strictEqual(miss1.need.inches, 1.05);

  // 2 missing days: still allowed and explicitly gap-filled
  const miss2 = WN.bedWaterNeed(eng, 'm-1', juneMon, { indoorLight: fullLight.slice(0, 5) });
  assert.strictEqual(miss2.status, 'ok');
  assert.strictEqual(miss2.restsOn.daysWithLight, 5);
  assert.strictEqual(miss2.restsOn.daysWithoutLight, 2);
  assert.strictEqual(miss2.restsOn.weatherGapFilled, true);
  assert.strictEqual(miss2.restsOn.estimatedWeatherDays, 2);
  assert.strictEqual(miss2.need.inches, 1.05);

  // 3 missing days (> 2): NO verdict and NO weekly need
  const miss3 = WN.bedWaterNeed(eng, 'm-1', juneMon, { indoorLight: fullLight.slice(0, 4) });
  assert.strictEqual(miss3.status, 'missing-weather');
  assert.strictEqual(miss3.verdict, null);
  assert.strictEqual(miss3.need.inches, null);
  assert.strictEqual(miss3.need.gallons, null);
  assert.strictEqual(miss3.diff, null);
  assert.strictEqual(miss3.restsOn.daysWithLight, 4);
  assert.strictEqual(miss3.restsOn.daysWithoutLight, 3);
  assert.strictEqual(miss3.restsOn.missingLightDates.length, 3);
  assert.strictEqual(miss3.restsOn.weatherGapFilled, false);
  assert.ok(miss3.reason.includes('3 light days missing'));

  // Impossible light readings (negative, above extraterrestrial Ra) are refused, never clamped or masked by outside light
  const badThree = fullLight.map((d, i) => (i === 0 ? { date: d.date, lightMol: -5 } : i === 1 ? { date: d.date, solarMj: 55 } : i === 2 ? { date: d.date, lightMol: 130 } : d));
  const invRes = WN.bedWaterNeed(eng, 'm-1', juneMon, {
    indoorLight: badThree,
    weather: juneDays.map(date => ({ date, solarMj: 20 })),
    coverShare: 0.65,
    location: PM_LOC
  });
  assert.strictEqual(invRes.status, 'missing-weather');
  assert.strictEqual(invRes.verdict, null);
  assert.strictEqual(invRes.restsOn.daysWithoutLight, 3);
  assert.strictEqual(invRes.restsOn.invalidWeatherDays.length, 3);

  // Invalid covered options throw instead of clamping silently
  assert.throws(() => WN.bedWaterNeed(eng, 'm-1', juneMon, { coverShare: 0 }));
  assert.throws(() => WN.bedWaterNeed(eng, 'm-1', juneMon, { coverShare: 1.2 }));
  assert.throws(() => WN.bedWaterNeed(eng, 'm-1', juneMon, { coverShare: 0.65, transmission: 0.70 }));
  assert.throws(() => WN.bedWaterNeed(eng, 'm-1', juneMon, { media: 'hydro' }));
});

// ── 16. Grow bags and crates are not soil beds: "not worked out for bags yet" ──
t('grow bags and crates are not soil beds and return "not worked out for bags yet"', () => {
  const juneMon = '2027-06-14';
  const juneDays = WN.weekBounds(juneMon).days;
  const light = juneDays.map(date => ({ date, lightMol: 26.4 }));

  // Crates and pots (CT) on the made-up farm
  const crate = farmPlan.beds.find(b => farmEng.isCt(b));
  assert.ok(crate);
  const crateRes = WN.bedWaterNeed(farmEng, crate.id, juneMon, { indoorLight: light, targetIn: 1.0 });
  assert.strictEqual(crateRes.status, 'not-soil-bed');
  assert.strictEqual(crateRes.reason, 'not worked out for bags yet');
  assert.strictEqual(crateRes.reason, WN.BAGS_REASON);
  assert.strictEqual(crateRes.verdict, null);
  assert.strictEqual(crateRes.need.inches, null);

  // Soil-type beds grown in bags or containers (bed.media, legacy bed.use, house link, opts.media)
  const bagPlan = {
    v: 3,
    settings: { timeZone: 'America/New_York' },
    gardens: [{ id: 'g-bag', name: 'Bag House', type: 'greenhouse' }],
    beds: [
      { id: 'bg-media', gardenId: 'g-bag', bed: 'Bag 1', w: 3, l: 48, type: 'IG', active: true, media: 'bag' },
      { id: 'bg-cont', gardenId: 'g-bag', bed: 'Bag 2', w: 3, l: 48, type: 'IG', active: true, media: 'container' },
      { id: 'bg-use', gardenId: 'g-bag', bed: 'Bag 3', w: 3, l: 48, type: 'IG', active: true, use: 'tomato grow bags' },
      { id: 'bg-soil', gardenId: 'g-bag', bed: 'Soil 4', w: 3, l: 48, type: 'IG', active: true }
    ],
    plantings: [
      { id: 'p-1', bedId: 'bg-media', cropId: 'tomato', date: '2027-03-18', dtm: 75, hw: 60 },
      { id: 'p-4', bedId: 'bg-soil', cropId: 'tomato', date: '2027-03-18', dtm: 75, hw: 60 }
    ],
    crops: [],
    varieties: [],
    lrfNext: { waterFeed: { zones: {}, reports: {} } }
  };
  const bagEng = E.create(bagPlan, Lib);

  for (const id of ['bg-media', 'bg-cont', 'bg-use']) {
    const r = WN.bedWaterNeed(bagEng, id, juneMon, { indoorLight: light });
    assert.strictEqual(r.status, 'not-soil-bed');
    assert.strictEqual(r.reason, 'not worked out for bags yet');
    assert.strictEqual(r.verdict, null);
    assert.strictEqual(r.need.inches, null);
  }
  const viaLink = WN.bedWaterNeed(bagEng, 'bg-soil', juneMon, { indoorLight: light, link: { method: 'bag' } });
  assert.strictEqual(viaLink.status, 'not-soil-bed');
  assert.strictEqual(viaLink.reason, 'not worked out for bags yet');

  const viaOpt = WN.bedWaterNeed(bagEng, 'bg-soil', juneMon, { indoorLight: light, media: 'bag' });
  assert.strictEqual(viaOpt.status, 'not-soil-bed');
  assert.strictEqual(viaOpt.reason, 'not worked out for bags yet');

  // Soil bed in the same house still works cleanly; towers keep 'only soil beds are supported'
  const soilOk = WN.bedWaterNeed(bagEng, 'bg-soil', juneMon, { indoorLight: light });
  assert.strictEqual(soilOk.status, 'ok');
  assert.strictEqual(soilOk.need.source, 'almeria-radiation');

  const tower = farmPlan.beds.find(b => farmEng.isTower(b));
  const towerRes = WN.bedWaterNeed(farmEng, tower.id, juneMon);
  assert.strictEqual(towerRes.status, 'not-soil-bed');
  assert.strictEqual(towerRes.reason, 'only soil beds are supported');
});

// ── 17. Published greenhouse tomato measurements (Yang 2022 winter, Gong 2020 spring-summer) & hemisphere shift ──
t('published greenhouse tomato water-use measurements (Yang 2022 winter and Gong 2020 spring-summer) match within stated bounds', () => {
  // Study 1: Yang et al. (2022), Water 14(15):2410 — winter Dec (J=345), Rs_in=5.5 MJ/m2/day, 1.5 m trellised tomato
  // Measured December transpiration: 0.9, 1.0, 0.9 mm/day (3-year mean 0.93 mm/day)
  const yangDay = WN.etoCovered({ date: '2027-12-11', indoorSolarMj: 5.5 });
  assert.strictEqual(yangDay.ok, true);
  assert.strictEqual(yangDay.method, 'almeria-radiation');
  const yangEtcMm = yangDay.etoMmRaw * F.KC.tomato.trellisedMid;
  assert.ok(Math.abs(yangEtcMm - 0.93) < 0.05, `Yang 2022: got ${yangEtcMm.toFixed(2)} mm/d vs 0.93 mm/d`);

  // Study 2: Gong et al. (2020), HortScience 55(2):244-250 — Mar 10 to Jul 15 (128 d), 2-yr mean Rs_in=11.38 MJ/m2/day
  // Measured seasonal ETc: 345 mm; measured mid-season ETc: 3.75 mm/day (3.98 & 3.52)
  const stages = [31, 33, 37, 27];
  const totalDays = 128;
  const f1 = stages[0] / totalDays;
  const f2 = stages[1] / totalDays;
  const f3 = stages[2] / totalDays;
  let gongSeasonMm = 0;
  let gongMidMm = 0;
  let gongMidDays = 0;
  for (let i = 0; i < totalDays; i++) {
    const iso = E.d2s(E.addDays(E.s2d('2027-03-10'), i));
    const f = i / totalDays;
    let kc;
    if (f <= f1) {
      kc = 0.60;
    } else if (f <= f1 + f2) {
      kc = 0.60 + (1.20 - 0.60) * (f - f1) / f2;
    } else if (f <= f1 + f2 + f3) {
      kc = 1.20;
    } else {
      kc = 1.20 + (0.80 - 1.20) * (f - f1 - f2 - f3) / (1 - f1 - f2 - f3);
    }
    const dayEto = WN.etoCovered({ date: iso, indoorSolarMj: 11.38 });
    assert.strictEqual(dayEto.ok, true);
    const etc = dayEto.etoMmRaw * kc;
    gongSeasonMm += etc;
    if (f > f1 + f2 && f <= f1 + f2 + f3) {
      gongMidMm += etc;
      gongMidDays++;
    }
  }
  const seasonRelDiff = (gongSeasonMm - 345) / 345;
  const midDailyMm = gongMidMm / gongMidDays;
  const midRelDiff = (midDailyMm - 3.75) / 3.75;
  // Stated difference in #638 design note: -11.0% seasonal (-37.9 mm) and -14.3% mid-season at flat mean light
  assert.ok(Math.abs(seasonRelDiff) < 0.15, `Gong 2020 seasonal diff ${(seasonRelDiff * 100).toFixed(1)}%`);
  assert.ok(Math.abs(midRelDiff) < 0.15, `Gong 2020 mid-season diff ${(midRelDiff * 100).toFixed(1)}%`);

  // Southern hemisphere shifts Almería seasonal peak from August (J=220) to austral summer (Feb)
  const northJan = WN.etoCovered({ date: '2027-01-15', indoorSolarMj: 10, lat: 41.6 });
  const southJan = WN.etoCovered({ date: '2027-01-15', indoorSolarMj: 10, lat: -36.8 });
  const southJul = WN.etoCovered({ date: '2027-07-15', indoorSolarMj: 10, lat: -36.8 });
  assert.ok(southJan.etoMmRaw > northJan.etoMmRaw);
  assert.ok(southJan.etoMmRaw > southJul.etoMmRaw);
});

// ── one garden's page (js/gardenwater.js, #1488) ──
const GW = req('gardenwater.js');
const VALVE = { id: 'z', gardenId: 'g-field', name: 'South Plot', beds: ['b-tom'], rate: 0.2 / W.inchesOver(45, 250) };   // 45 minutes put on 0.2 in
const written = (at, more = {}) => makeRun('r' + at, 'z', 'g-field', ['b-tom'], at + 'T15:00:00.000Z', { elapsed: 45, planned: null, rate: VALVE.rate, ...more });
const bookOf = (runs, more = {}) => ({ zones: { z: VALVE }, reports: Object.fromEntries(runs.map(r => [r.id, r])), ...more });
const skyFor = (eng, inches) => {   // a week's weather in which the garden needs so many inches
  const days = et0In => WEEK_DAYS.map(date => ({ date, et0In }));
  return days(0.1 * inches / GW.need(eng, bookOf([]), 'g-field', WEEK_MON, { days: days(0.1) }).inches);
};
const near = (a, b, by = 0.011) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);

t('the expected example of #1488: 0.8 in of the 1.1 in needed is 73%, 0.3 in short, and 68 more minutes at 45 minutes for 0.2 in', () => {
  const eng = E.create(examplePlan(), Lib), book = bookOf(['2027-07-12', '2027-07-13', '2027-07-14', '2027-07-15'].map(d => written(d)));
  const got = GW.thisWeek(eng, book, 'g-field', '2027-07-15', { days: skyFor(eng, 1.1) });
  near(got.need, 1.1);
  near(got.got, 0.8);
  near(got.short, 0.3);
  near(got.percent, 72.7, 0.8);
  assert.ok(Math.abs(got.runs[0].minutes - 68) <= 2, String(got.runs[0].minutes));
  assert.equal(got.sunday, '2027-07-18');
});
t('a garden on a clock is told what is short, and is asked for no minutes: This week says those', () => {
  const eng = E.create(examplePlan(), Lib), book = bookOf([written('2027-07-12')], { zones: { z: { ...VALVE, controller: 'Fields', station: 1 } } });
  const got = GW.thisWeek(eng, book, 'g-field', '2027-07-15', { days: skyFor(eng, 1.1) });
  assert.ok(got.clock && got.short > 0.8);
  assert.equal(got.runs, null);
});
t('with a watering this week nobody has counted, no more minutes are asked for: they would go on top of water already given', () => {
  const eng = E.create(examplePlan(), Lib), book = bookOf([written('2027-07-12'), written('2027-07-14', { rate: null, estimateBlocked: true })]);
  const got = GW.thisWeek(eng, book, 'g-field', '2027-07-15', { days: skyFor(eng, 1.1) });
  assert.deepEqual([got.unknown, got.runs], [1, null]);
});
t('what is left in a tank is its last fill less what the waterings since drew, and is not said once one of them is unknown', () => {
  const D = req('dosatrons.js'), at = d => `2027-07-${d}T15:00:00.000Z`;
  let book = D.save(W.put({ zones: { z: VALVE } }, 'products', W.product('grower', { name: '17-5-17', bag: 25, n: 17, p: 5, k: 17 })), 'd', { name: 'South', ratio: 100, tanks: { a: { gallons: 30 } }, productId: 'grower', ppm: 100 });
  const eng = E.create(examplePlan(), Lib), [dosatron] = D.all(book), water = (d, more) => {
    const run = GW.run(eng, book, { zone: VALVE, beds: VALVE.beds, at: at(d), feed: { id: 'd' }, ...more });
    book = W.put(book, 'reports', GW.entered(book, run, { id: 'w' + d, at: at(d) }));
  };
  assert.equal(GW.tankLeft(book, dosatron), null);
  water('10', { gallons: 500 });
  let made = 0;
  book = D.refill(book, 'd', { at: at('11'), entered: at('11'), id: () => 'f' + made++ });
  water('12', { gallons: 200 });
  assert.deepEqual(GW.tankLeft(book, dosatron), { gallons: 28, of: 30 });
  water('13', { minutes: 20, estimate: false });
  assert.equal(GW.tankLeft(book, dosatron), null);
});
t('a run added from a clock keeps the flow of its beds and what its Dosatron held, so its gallons and nitrogen are known by bed', () => {
  const D = req('dosatrons.js'), H = req('hydrawise.js'), eng = E.create(examplePlan(), Lib), zone = { ...VALVE, beds: ['b-tom', 'b-2'], rate: null, controller: 'Fields', station: 1 };
  let book = bookOf([], { zones: { z: zone }, setups: { 'g-field': { gardenId: 'g-field', tape: W.STANDARD.tapes } } });
  book = D.save(W.put(book, 'products', W.product('grower', { name: '17-5-17', bag: 25, n: 17, p: 5, k: 17 })), 'd', { name: 'South', ratio: 100, tanks: { a: { gallons: 30 } }, productId: 'grower', ppm: 100 });
  const at = '2027-07-13T15:00:00.000Z', run = { id: '1', c: 1, cn: 'Fields', relay: 1, start: at, seconds: 3600, planned: 3600, by: 'schedule', confirmed: true };
  const add = b => H.add(b, H.pending(b, [zone], [run]).ready, GW.clockRun(eng, b), 'mine').book, one = b => W.groups(b, 'run')[0];
  assert.equal(W.feedDelivery(one(add(book))), null, 'nobody has said what feeds it');
  book = D.feedPlace(book, 'garden', 'g-field', 'd');
  const typed = GW.run(eng, book, { zone, beds: zone.beds, at, minutes: 60, planned: 60, feed: { id: 'd' } }), group = one(add(book)), gallons = W.water(group).gallons;
  assert.ok(gallons > 0);
  assert.deepEqual([gallons, W.runBeds(group), W.feedDelivery(group).totals], [W.water({ chosen: typed, reports: [typed] }).gallons, W.runBeds({ chosen: typed, reports: [typed] }), W.feedDelivery({ chosen: typed, reports: [typed] }).totals]);
  near(W.feedDelivery(group).totals.n, gallons * 3.785411784 * 100 / 453592.37, 1e-6);   // 100 parts of nitrogen in a million of its water
  const dry = '2027-07-13T09:00:00.000Z';
  assert.equal(W.feedDelivery(one(add(D.empty(book, 'd', 'a', { id: 'dry', at: dry, entered: dry })))).plain, true);
  // the grower wrote the same watering down as plain water: that word stands, and the clock's run doesn't put it in doubt
  const said = GW.entered(book, GW.run(eng, book, { zone, beds: zone.beds, at, minutes: 60, planned: 60, feed: { plain: true } }), { id: 'mine', at }), both = one(add(W.put(book, 'reports', said)));
  assert.deepEqual([both.reports.length, both.unsettled.length, W.feedDelivery(both).plain], [2, 0, true]);
});
t('a week with no weather has no need and no share; a day without any takes the nearest day’s, as This week does', () => {
  const eng = E.create(examplePlan(), Lib), sky = skyFor(eng, 1.1);
  const none = GW.thisWeek(eng, bookOf([written('2027-07-12')]), 'g-field', '2027-07-15');
  assert.deepEqual([none.need, none.percent, none.why, none.short], [null, null, 'weather', 0]);
  near(none.got, 0.2);
  near(GW.need(eng, bookOf([]), 'g-field', WEEK_MON, { days: sky.slice(3) }).inches, 1.1);
});
t('a zone This week has worked out gives its own figure, so the two pages agree', () => {
  const eng = E.create(examplePlan(), Lib);
  const row = { zoneId: 'z', gardens: ['g-field'], inches: { drew: 0.93 } };
  assert.equal(GW.need(eng, bookOf([]), 'g-field', WEEK_MON, { days: skyFor(eng, 1.1), rows: [row] }).inches, 0.93);
});
t('outdoors a garden needs what This week says its zone uses, from the same weather', () => {
  const eng = E.create(examplePlan({ garden: { type: 'field' } }), Lib), sky = skyFor(eng, 1.1), book = bookOf([], { zones: { z: { ...VALVE, tawIn: 1.2, refill: 50 } } });
  const FW = req('farmweek.js'), at = E.create({ ...examplePlan(), lrfNext: { waterFeed: bookOf([written('2027-07-05'), written('2027-07-07')], { zones: book.zones }) } }, Lib);
  const row = FW.weekWater(at, WEEK_MON, { forecast: { days: sky } }).rows.find(r => r.zoneId === 'z');
  assert.ok(row.inches, JSON.stringify(row.why));
  near(row.inches.drew, 1.1, 0.03);
});
t('a season’s water is by the week from the first planting, and a watering of unknown gallons is counted beside it, not in it', () => {
  const eng = E.create(examplePlan(), Lib), book = bookOf([written('2027-05-04'), written('2027-05-12'), written('2027-05-13', { rate: null })]);
  const s = GW.season(eng, book, 'g-field', '2027-05-20');
  assert.equal(s.since, '2027-05-01');
  assert.deepEqual(s.weeks.map(w => w.monday), ['2027-04-26', '2027-05-03', '2027-05-10', '2027-05-17']);
  assert.deepEqual(s.weeks.map(w => Math.round(w.inches * 100) / 100), [0, 0.2, 0.2, 0]);
  near(s.inches, 0.4);
  assert.equal(s.unknown, 1);
});
t('the inches are over the beds with something in them, not the whole garden’s', () => {
  const eng = E.create(examplePlan(), Lib), metered = makeRun('m', JSON.stringify(['garden watering', 'g-field']), 'g-field', [], '2027-07-13T15:00:00.000Z', { meter: 1 / W.inchesOver(1, 250), elapsed: null });
  near(GW.season(eng, bookOf([metered]), 'g-field', '2027-07-15').weeks.at(-1).inches, 1);
  near(GW.entries(eng, bookOf([metered]), 'g-field')[0].inches, 1);
});
t('a valve with a typed flow waters its open beds too: the crops are counted what landed on them, the same on the watering and in the week', () => {
  const eng = E.create(examplePlan(), Lib), zone = { ...VALVE, beds: ['b-tom', 'b-2'], rate: 2 }, minutes = 0.5 / W.inchesOver(2, 500), book = bookOf([], { zones: { z: zone } });
  const run = GW.run(eng, book, { zone, beds: zone.beds, at: '2027-07-13T15:00:00.000Z', minutes }), kept = { ...book, reports: { [run.id]: run } };
  near(GW.entries(eng, kept, 'g-field')[0].inches, 0.5, 1e-6);
  near(GW.thisWeek(eng, kept, 'g-field', '2027-07-15').got, 0.5, 1e-6);
  near(GW.season(eng, kept, 'g-field', '2027-07-15').weeks.at(-1).inches, 0.5, 1e-6);
  near(GW.season(eng, kept, 'g-field', '2027-07-15').gallons, 2 * minutes, 1e-6);
});
t('on a drip tape a metered watering counts the same on its line and in the week, though a bed has no line count yet; one on open ground counts for no crop', () => {
  const eng = E.create(examplePlan(), Lib), gal = 1 / W.inchesOver(1, 250), at = '2027-07-13T15:00:00.000Z', zone = { ...VALVE, beds: ['b-tom', 'b-2'], rate: null };
  const book = bookOf([], { zones: { z: zone }, setups: { 'g-field': { gardenId: 'g-field', tape: W.STANDARD.tapes } } });
  const after = beds => { const run = GW.run(eng, book, { zone: { ...zone, beds }, beds, at, gallons: gal }); Object.assign(run.flow.beds, beds.includes('b-tom') ? { 'b-tom': null } : {}); return { ...book, reports: { [run.id]: run } }; };
  const both = after(['b-tom', 'b-2']), open = after(['b-2']), week = b => GW.thisWeek(eng, b, 'g-field', '2027-07-15').got;
  assert.deepEqual(both.reports[Object.keys(both.reports)[0]].flow.beds, { 'b-tom': null, 'b-2': 0 });
  near(GW.entries(eng, both, 'g-field')[0].inches, 1, 1e-6);
  near(week(both), 1, 1e-6);
  near(GW.entries(eng, open, 'g-field')[0].inches, 1, 1e-6);
  assert.equal(week(open), 0);
});
t('water that went on a bed since removed is not counted for the beds that are left: the week and the season stay as they were', () => {
  const plan = examplePlan(), whole = E.create(plan, Lib), less = E.create({ ...plan, beds: plan.beds.filter(b => b.id !== 'b-2') }, Lib), gal = inch => inch / W.inchesOver(1, 250), at = '2027-07-13T15:00:00.000Z';
  const report = (id, beds, gallons, flow) => makeRun(id, JSON.stringify([id, at]), 'g-field', beds, at, { meter: gallons, elapsed: null, ...(flow ? { flow } : {}) });
  const shared = { gpm: 1, beds: { 'b-tom': 0.5, 'b-2': 0.5 } };
  const cases = [
    [[report('a', ['b-tom'], gal(0.8)), report('b', ['b-2'], gal(0.4))], 0.8],   // a valve of its own
    [[report('a', ['b-tom', 'b-2'], gal(1.6), shared)], 0.8],   // one valve on drip tape
    [[report('a', ['b-tom', 'b-2'], gal(1.6))], 0.8],   // one valve with no flow kept by bed
  ];
  for (const [reports, inches] of cases) for (const eng of [whole, less]) {
    near(GW.thisWeek(eng, bookOf(reports), 'g-field', '2027-07-15').got, inches, 1e-6);
    near(GW.season(eng, bookOf(reports), 'g-field', '2027-07-15').inches, inches, 1e-6);
  }
  assert.equal(GW.entries(less, bookOf([report('b', ['b-2'], gal(0.4))]), 'g-field')[0].inches, null);
  near(GW.entries(less, bookOf([report('a', ['b-tom', 'b-2'], gal(1.6))]), 'g-field')[0].inches, 0.8, 1e-6);
});
t('a valve on open ground is asked for nothing, and does not stop the minutes of the one with a crop', () => {
  const eng = E.create(examplePlan(), Lib), idle = { ...VALVE, id: 'y', name: 'Open', beds: ['b-2'] }, days = skyFor(eng, 1.1);
  for (const rate of [VALVE.rate, null]) {
    const got = GW.thisWeek(eng, bookOf([written('2027-07-13')], { zones: { z: VALVE, y: { ...idle, rate } } }), 'g-field', '2027-07-15', { days });
    assert.deepEqual(got.runs.map(r => r.name), ['South Plot']);
  }
});
t('two reports of one watering: one of them stands, or both do as two waterings; the same start on one station can’t be two', () => {
  const eng = E.create(examplePlan(), Lib), a = written('2027-07-13'), b = { ...a, id: 'other', elapsed: 30, entered: '2027-07-14T10:00:00.000Z' };
  const gallons = book => W.groups(book, 'run').reduce((n, g) => n + (W.water(g).gallons ?? NaN), 0), book = bookOf([a, b]), group = W.groups(book, 'run')[0];
  assert.equal(group.unsettled.length, 1);
  const one = GW.accept(book, group, 'other');
  near(gallons(one), VALVE.rate * 30, 1e-6);
  assert.equal(W.groups(one, 'run')[0].unsettled.length, 0);
  near(gallons(GW.apart(book, group)), VALVE.rate * 75, 1e-6);
  const clocked = bookOf([{ ...a, controller: 'Fields', station: 1 }, { ...b, controller: 'Fields', station: 1 }]);
  assert.equal(GW.apart(clocked, W.groups(clocked, 'run')[0]), null);
  assert.equal(W.groups(GW.without(book, group), 'run').length, 0);
});
t('a watering typed in with no other report can be put right: the new amount counts alone, undo counts the first alone, and a late copy of the undone one stays out', () => {
  const at = '2027-07-13', id = g => g.id, amount = book => { const [g, ...more] = W.groups(book, 'run'); assert.deepEqual([more.length, g.unsettled.length], [0, 0]); return [g.chosen.elapsed, g.chosen.meter ?? null]; };
  const typed = { ...written(at), job: 'j', source: 'Grower observation' }, gallons = { ...typed, elapsed: null, meter: 60 }, wrote = { id: 'new', entered: '2027-07-13T20:00:00.000Z' };
  for (const [first, to, was, now] of [[typed, 35, [45, null], [35, null]], [gallons, 80, [null, 60], [null, 80]]]) {
    const book = bookOf([first]), { after, undo } = GW.corrected(book, id(W.groups(book, 'run')[0]), to, wrote);
    assert.deepEqual(amount(after), now);
    assert.deepEqual(amount(undo), was);
    assert.deepEqual(amount({ ...undo, reports: { ...undo.reports, ...after.reports } }), was);
    assert.ok(after.reports[first.id], 'the first report is kept');
    const twice = GW.corrected(after, id(W.groups(after, 'run')[0]), to + 5, { ...wrote, id: 'newer', entered: '2027-07-13T21:00:00.000Z' });
    assert.ok(twice, 'corrected once, it can be corrected again');
    assert.deepEqual(amount(twice.after).filter(Boolean), [to + 5]);
    for (const n of [0, -5, NaN, Infinity]) assert.equal(GW.corrected(book, id(W.groups(book, 'run')[0]), n, wrote), null);
  }
  // what the clock wrote is not changed here, and neither are two reports that disagree
  const clock = bookOf([{ ...typed, id: 'hw:1:a', source: 'Controller record' }]), two = bookOf([typed, { ...typed, id: 'b', elapsed: 20 }]);
  for (const book of [clock, two]) assert.equal(GW.corrected(book, id(W.groups(book, 'run')[0]), 35, wrote), null);
});
t('a typed watering and the clock’s own run of it, whichever was entered first, both count as two waterings, the run once however many devices added it', () => {
  const eng = E.create(examplePlan(), Lib), gallons = book => W.groups(book, 'run').reduce((n, g) => n + (W.water(g).gallons ?? NaN), 0);
  const typed = written('2027-07-13', { elapsed: 30, entered: '2027-07-13T17:00:00.000Z' }), run = { ...written('2027-07-13'), id: 'hw:9:a', at: '2027-07-13T15:02:00.000Z', job: 'clock run', source: 'Controller' };
  for (const entered of ['2027-07-13T15:47:00.000Z', '2027-07-13T18:00:00.000Z']) for (const copies of [[{ ...run, entered }], [{ ...run, entered }, { ...run, entered, id: 'hw:9:b' }]]) {
    const book = bookOf([typed, ...copies]), [group, ...others] = W.groups(book, 'run'), both = GW.apart(book, group);
    assert.ok(group.unsettled.length && !others.length);
    assert.equal(W.groups(both, 'run').length, 2);
    near(gallons(both), VALVE.rate * 75, 1e-6);
    assert.equal(GW.entries(eng, both, 'g-field').length, 2);
  }
});
t('water run through an open leak is not counted, and no minutes are asked for until it is mended', () => {
  const eng = E.create(examplePlan(), Lib), days = skyFor(eng, 1.1), runs = [written('2027-07-12', { elapsed: 112.5 }), written('2027-07-14', { elapsed: 67.5 })];
  const leak = more => ({ walks: { w: { gardenId: 'g-field', date: '2027-07-13', leaks: { z: { id: 'l', zoneId: 'z', result: 'found', foundAt: '2027-07-13T14:00:00.000Z', ...more } } } } });
  const open = bookOf(runs, leak({})), mended = bookOf(runs, leak({ fixedAt: '2027-07-15T10:00:00.000Z' }));
  for (const book of [open, mended]) {
    const week = GW.thisWeek(eng, book, 'g-field', '2027-07-15', { days });
    near(week.got, 0.5, 1e-6);
    near(week.percent, 45, 0.5);
    assert.deepEqual([week.leaked, week.leak], [1, book === open]);
    if (book === open) assert.equal(week.runs, null); else near(week.runs[0].minutes, 135, 3);
    near(GW.season(eng, book, 'g-field', '2027-07-15').inches, 0.5, 1e-6);
    assert.equal(GW.season(eng, book, 'g-field', '2027-07-15').leaked, 1);
    assert.deepEqual(GW.entries(eng, book, 'g-field').map(x => x.lost), [true, false]);
  }
});
t('a valve whose beds were never said is written down by its own flow, as its clock’s run is, tape or no tape', () => {
  const plan = examplePlan(), eng = E.create({ ...plan, plantings: [...plan.plantings, { ...plan.plantings[0], id: 'p-2', bedId: 'b-2' }] }, Lib), zone = { ...VALVE, beds: [], rate: 3 }, at = '2027-07-15T14:00:00.000Z', planted = GW.groundOf(eng, eng.plan.gardens.find(g => g.id === 'g-field')).planted('2027-07-15');
  for (const setups of [{}, { 'g-field': { gardenId: 'g-field', tape: W.STANDARD.tapes } }]) {
    const r = GW.run(eng, bookOf([], { zones: { z: zone }, setups }), { zone, beds: [], at, minutes: 45 });
    assert.deepEqual([W.water({ chosen: r, reports: [r] }).gallons, r.beds, r.flow], [135, [], undefined]);
    assert.ok(GW.flowOf(eng, bookOf([], { zones: { z: zone }, setups }), zone, planted.slice(1), '2027-07-15').gpm === 1.5);
  }
});
t('a watering written down keeps its zone, its beds and its gallons; a bed left out takes its share of the flow with it', () => {
  const eng = E.create(examplePlan(), Lib), zone = { ...VALVE, beds: ['b-tom', 'b-2'], rate: 2 }, book = bookOf([], { zones: { z: zone } }), at = '2027-07-15T14:00:00.000Z';
  const all = GW.run(eng, book, { zone, beds: zone.beds, at, minutes: 45 }), one = GW.run(eng, book, { zone, beds: ['b-tom'], at, minutes: 45 });
  const gallons = r => W.water({ chosen: r, reports: [r] }).gallons;
  assert.deepEqual([gallons(all), gallons(one), one.beds, all.zoneId], [90, 45, ['b-tom'], 'z']);
  assert.equal(gallons(GW.run(eng, book, { zone, beds: zone.beds, at, minutes: 45, estimate: false })), null);
  assert.equal(gallons(GW.run(eng, book, { zone, beds: zone.beds, at, gallons: 70 })), 70);
  const skipped = GW.run(eng, book, { zone, beds: zone.beds, at, minutes: 45, gallons: 70, status: 'Skipped' });
  assert.deepEqual([skipped.status, skipped.elapsed, skipped.meter, gallons(skipped)], ['Skipped', 0, null, 0]);
  assert.throws(() => GW.run(eng, book, { zone, beds: zone.beds, at }));
});
t('in a garden with a tape the flow is the beds planted that day, with no zone needed, and it is kept on the watering', () => {
  const eng = E.create(examplePlan(), Lib), book = bookOf([], { zones: {}, setups: { 'g-field': { gardenId: 'g-field', tape: W.STANDARD.tapes } } });
  const r = GW.run(eng, book, { zone: GW.wholeGarden('g-field'), beds: ['b-tom'], at: '2027-07-15T14:00:00.000Z', minutes: 60 });
  near(r.flow.gpm, W.bedGpm(0.34, 100, 2), 1e-9);
  near(W.water({ chosen: r, reports: [r] }).gallons, W.bedGpm(0.34, 100, 2) * 60, 1e-6);
});
t('the same start twice is one watering reported twice, and only when the grower says so', () => {
  const eng = E.create(examplePlan(), Lib), at = '2027-07-15T14:00:00.000Z', say = (book, more) => GW.run(eng, book, { zone: VALVE, beds: VALVE.beds, at, ...more });
  const first = GW.entered(bookOf([]), say(bookOf([]), { minutes: 45 }), { id: 'one', at }), book = bookOf([first]);
  assert.throws(() => GW.entered(book, say(book, { minutes: 45 }), { id: 'two', at }), /already written/);
  assert.throws(() => GW.entered(book, say(book, { minutes: 45, gallons: 33 }), { id: 'two', at }), /already starts/);
  const both = bookOf([first, GW.entered(book, say(book, { minutes: 45, gallons: 33 }), { id: 'two', at, same: true })]), group = W.groups(both, 'run');
  assert.deepEqual([group.length, W.water(group[0]).gallons], [1, 33]);
});
t('the missing minutes are one job a week, and another once that one is ticked', () => {
  const id = GW.jobId([], 'g', WEEK_MON);
  assert.equal(GW.jobId([{ id, done: null }], 'g', WEEK_MON), id);
  assert.notEqual(GW.jobId([{ id, done: '2027-07-14' }], 'g', WEEK_MON), id);
});

finished = true;
