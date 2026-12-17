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

// ── 6. Open ground only: houses and tunnels say "not worked out under cover yet", typed target still honoured ──
t('open ground only: greenhouse and tunnel beds return "not worked out under cover yet", while a typed target is still honoured', () => {
  const houseBed = farmPlan.beds.find(b => b.gardenId === 'g-house-a' && farmEng.isSoilBed(b));
  const tunnelBed = farmPlan.beds.find(b => b.gardenId === 'g-tunnel' && farmEng.isSoilBed(b));
  assert.ok(houseBed && tunnelBed);

  const houseNoTarget = WN.bedWaterNeed(farmEng, houseBed.id, '2027-05-13', { weather: pmWeek(), location: PM_LOC });
  assert.strictEqual(houseNoTarget.covered, true);
  assert.strictEqual(houseNoTarget.status, 'covered');
  assert.strictEqual(houseNoTarget.reason, 'not worked out under cover yet');
  assert.strictEqual(houseNoTarget.need.inches, null);
  assert.strictEqual(houseNoTarget.verdict, null);

  const tunnelNoTarget = WN.bedWaterNeed(farmEng, tunnelBed.id, '2027-05-13');
  assert.strictEqual(tunnelNoTarget.covered, true);
  assert.strictEqual(tunnelNoTarget.status, 'covered');
  assert.strictEqual(tunnelNoTarget.reason, 'not worked out under cover yet');
  assert.strictEqual(tunnelNoTarget.verdict, null);

  // Tunnel bed WITH a typed target and a logged run: uses floor-share basis and honours typed target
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
  assert.strictEqual(tunnelTyped.note, 'not worked out under cover yet');
  assert.strictEqual(tunnelTyped.need.source, 'typed');
  assert.strictEqual(tunnelTyped.need.inches, 1);
  assert.strictEqual(tunnelTyped.areaBasis, 'its share of the floor');
  assert.strictEqual(tunnelTyped.irrigation.gallons, 60);
  assert.strictEqual(tunnelTyped.verdict, 'short');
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
t('gardenWaterNeed evaluates every active soil bed in Kitchen Garden (with path), North Field (no path), and House A (covered)', () => {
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

  const houseA = WN.gardenWaterNeed(farmEng, 'g-house-a', '2027-05-13', {
    targetsByBed: { 'house-a-1': 1.2 }
  });
  assert.strictEqual(houseA.covered, true);
  const b1 = houseA.beds.find(b => b.bedId === 'house-a-1');
  const b2 = houseA.beds.find(b => b.bedId !== 'house-a-1');
  assert.strictEqual(b1.need.source, 'typed');
  assert.strictEqual(b1.need.inches, 1.2);
  assert.strictEqual(b2.status, 'covered');
  assert.strictEqual(b2.reason, 'not worked out under cover yet');
  assert.strictEqual(JSON.stringify(farmPlan), before);
});

finished = true;
