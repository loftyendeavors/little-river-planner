/* Open doors and the shade cloth in the climate figures (#1118, js/farmcore.js): the air through two doors, the heat it carries, the gas, the heater night,
 * damp by the water each air holds, the cloth's light on the targets and the water, and nothing changed where nothing is marked.   node climatesums_test.cjs <app-dir> <plan.json> */
const assert = require('assert'), fs = require('fs'), path = require('path');
const [app, planFile] = process.argv.slice(2);
global.window = global;
const js = f => require(path.resolve(app, 'js', f));
const Lib = js('library.js'), E = js('engine.js'), IO = js('planio.js'), C = js('climate.js'), F = js('farmcore.js'), H = js('climatehand.js'), SAY = js('climatesay.js'), DATA = js('housesdata.js'), FW = js('farmweek.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const out = { passed: 0, of: 0, failed: [] };
const t = (name, run) => {
  out.of++;
  try { run(); out.passed++; } catch (e) { out.failed.push(`${name}: ${e.message.split('\n').slice(0, 6).join(' ')}`); }
};
const near = (v, want, by = 0.5) => assert.ok(typeof v === 'number' && Math.abs(v - want) <= by, `${v} is not ${want}`);
const A = DATA.find(r => r.id === 'a');
const doors = (north, south) => [['north', north], ['south', south]].map(([end, far]) => ({ end, far: far || 0, known: far !== null }));
const air = (d, more = {}) => F.doorAir({ doors: d, wide: 8, high: 8, windMph: 5, windDir: 'N', ...more });

// 8 × 8 ft = 64 sq ft. Wind square on: Cv 0.55, 88 × 0.55 × 64 × 5 = 15,488 cfm (0.5 to 0.6: 14,080 to 16,896). At an angle: Cv 0.30, 8,448 cfm.
t('both doors open: cfm = 88 × Cv × area × mph, by the wind’s angle; half open is half the width', () => {
  near(air(doors(1, 1)).cfm.mid, 15488);
  near(air(doors(1, 1)).cfm.lo, 14080);
  near(air(doors(1, 1)).cfm.hi, 16896);
  near(air(doors(1, 1), { windDir: 'SSW' }).cfm.mid, 15488);   // 22.5° off the doors' line
  near(air(doors(1, 1), { windDir: 'SW' }).cfm.mid, 8448);
  near(air(doors(1, 1), { windDir: '270' }).cfm.mid, 8448);
  near(air(doors(0.5, 0.5)).cfm.mid, 7744);
  near(air(doors(1, 0.5)).cfm.mid, 7744);   // the smaller opening is what the air must pass
});
t('one door has no through-draft; a missing wind or size is not known, never 0; calm is a real 0; nothing marked says nothing', () => {
  assert.deepStrictEqual([air(doors(1, 0)).state, air(doors(1, 0)).cfm], ['one', null]);
  for (const more of [{ windMph: null }, { windDir: null }]) assert.deepStrictEqual([air(doors(1, 1), more).cfm, air(doors(1, 1), more).why], [null, 'wind']);
  assert.strictEqual(air(doors(1, 1), { wide: undefined }).why, 'size');
  assert.strictEqual(air(doors(1, 1), { windMph: 0, windDir: null }).cfm.mid, 0);
  assert.strictEqual(air(doors(null, null)), null);
  assert.strictEqual(air(doors(0, null)).state, 'unknown');
});

/* Done when 1: House A on a September night, 57 °F outside, Heat 1 on, the house at 60 °F, set to 65 °F.
 * Doors open, 5 mph from the north: heat carried out = 1.08 × 15,488 × (60 − 57) = 50,181 Btu an hour; gas = 50,181 / 0.82 / 100,000 = 0.61 therms an hour.
 * Doors shut: 3 °F over outside with the heater on: the heater is what to check. */
const night = d => F.heaterCheck({ heatOn: true, night: true, inF: 60, setF: 65, outF: 57, doors: d });
t('a heat night near outside: doors marked open, the heat is going out of them; both marked shut, check the heater', () => {
  assert.strictEqual(night(doors(1, 1)).say, 'Heat 1 is on and the heat is going out of both doors.');
  assert.strictEqual(night(doors(1, 0)).say, 'Heat 1 is on and the heat is going out of the north door.');
  assert.strictEqual(night(doors(0, 0)).say, 'Heat 1 is on but the house is only about 3 °F over outside, so check the heater.');
  assert.strictEqual(night(doors(null, null)), null);
  assert.strictEqual(night(doors(0, null)), null);
  assert.strictEqual(F.heaterCheck({ heatOn: true, night: true, inF: 60, setF: 65, outF: null, doors: doors(0, 0) }), null);
  assert.strictEqual(F.heaterCheck({ heatOn: true, night: true, inF: 64, setF: 65, outF: 57, doors: doors(0, 0) }), null);   // near its set point
});
t('the page’s headline says which it is', () => {
  const house = check => ({ id: 'a', name: 'House A', tempF: 60, setF: 65, heatOn: true, ventPct: 0, fansOn: false, ageMin: 2, silent: false, old: false, under: 5, alarm: null, stopped: false, sealed: false, peak: null, night: null, check });
  const say = d => SAY.say({ now: new Date(2027, 8, 15, 23).getTime(), sunset: null, houses: [house(night(d))], wind: null, warnings: [], strays: [], low: null, day: null }).more;
  assert.ok(say(doors(1, 1)).includes('going out of both doors'), say(doors(1, 1)));
  assert.ok(say(doors(0, 0)).includes('check the heater'), say(doors(0, 0)));
  assert.ok(say(doors(null, null)).includes('nothing stands open'), say(doors(null, null)));
});
t('the gas the doors add counts only hours the heat is called, and never passes what the heater burns', () => {
  const hour = (cfm, called = true) => ({ inF: 60, outF: 57, cfm, called });
  near(F.doorTherms([hour(15488), hour(15488), hour(15488, false)], { therms: 1.5 }), 1.224, 0.01);
  near(F.doorTherms([{ inF: 60, outF: 20, cfm: 15488, called: true }], { therms: 1.5 }), 1.5, 0);
  assert.strictEqual(F.doorTherms([hour(0)], { therms: 1.5 }), 0);
  assert.strictEqual(F.doorTherms([hour(15488), hour(null)], { therms: 1.5 }), null);
});
/* The shell of a 26 × 48 ft house: 0.6 × 2.2 × 26 × 48 = 1,647 Btu an hour a degree; the draft adds 1.08 × 15,488 = 16,727. The burner gives
 * 150,000 × 0.82 = 123,000, which holds 123,000 / 18,374 = 6.7 °F over 57 °F, so 63.7 °F. With no heat the night's 3 °F thins to 3 × 1,647 / 18,374 = 0.3. */
t('a house with both doors open holds what its heater can make up, and next to nothing with none', () => {
  const at = heldF => F.insideWithDoors({ outF: 57, unheatedF: 60, heldF, cfm: 15488, size: A.gear.house, therms: 1.5 });
  near(at(65), 63.7, 0.05);
  near(at(61), 61, 0);
  near(at(null), 57.27, 0.05);
});
/* 57 °F at 95% holds 1.51 kPa; 75 °F at 70% holds 2.07 kPa: the wetter-sounding air is the drier one. */
t('an open door dries only while the outside air holds less water, whatever the relative humidity says', () => {
  assert.strictEqual(F.doorDamp({ inF: 75, inRh: 70, outF: 57, outRh: 95 }), 'dries');
  assert.strictEqual(F.doorDamp({ inF: 60, inRh: 70, outF: 75, outRh: 60 }), 'wets');
  assert.strictEqual(F.doorDamp({ inF: 60, inRh: 80, outF: 57, outDewF: 50 }), 'dries');
  assert.strictEqual(F.doorDamp({ inF: 60, inRh: 80, outF: 57 }), null);
  assert.strictEqual(F.doorDamp({ inF: 60, inRh: null, outF: 57, outRh: 90 }), null);
});

/* Done when 2: House A's cloth is 20% on the east, 20 ft wide: 9% of a clear July day's light. */
const mark = (end, day, at = day) => ({ at: at + 'T12:00:00Z', kind: 'cloth', end, day, by: 'hand' });
const saved = { a: { log: { on: mark('on', '2027-06-29'), off: mark('off', '2027-08-17') } } };
t('the cloth takes 9% of House A’s light from the day it went on until the day it came off, and only then', () => {
  assert.deepStrictEqual(['2027-06-28', '2027-06-29', '2027-07-02', '2027-08-16', '2027-08-17'].map(d => F.clothCut('a', saved, d)), [0, 0.09, 0.09, 0.09, 0]);
  assert.strictEqual(F.clothCut('b', saved, '2027-07-02'), 0);
  const open = { a: { log: { on: mark('on', '2026-06-20') } } };
  assert.strictEqual(F.clothCut('a', open, '2027-01-15'), 0.09);   // never marked off: still on the next year
});
/* 25 MJ outside: the tomato's 24-hour mean is 18 + 0.2 × (25 − 5) = 22 °C = 71.6 °F; under the cloth 22.75 MJ: 21.55 °C = 70.79 °F. */
t('the light behind the temperature target is the light under the cloth', () => {
  const light = houses => F.climateReadings({ house: 'a', window: 'forecast', rows: [{ house: 'a', date: '2027-07-02', mj: 25 }], tomato: true, basis: 'test', houses }).find(r => r.id === 'light').figure.value;
  near(light(), 71.6, 0.01);
  near(light(saved), 70.79, 0.02);
});
const withHouses = houses => E.create({ ...plan, lrfNext: { ...(plan.lrfNext || {}), ...(houses && { houses }) } }, Lib);
const bare = withHouses(), covered = withHouses(saved), GA = 'g-house-a';
const beds = bare.plan.beds.filter(b => b.gardenId === GA).map(b => b.id), wx = { tmaxF: 82, tminF: 62 };
t('the water need follows the light: 9% less under the cloth, the same outside its days and in the other house', () => {
  const etc = (eng, date) => F.etcDay(eng, beds, date, wx).etcIn;
  near(etc(covered, '2027-07-02') / etc(bare, '2027-07-02'), 0.91, 0.01);
  assert.strictEqual(etc(covered, '2027-08-20'), etc(bare, '2027-08-20'));
  const factor = eng => F.weekPlan({ engine: eng, gardenId: GA, date: '2027-07-02', forecast: { sun: 0.9, highF: 80 } }).rows.water[0].factor;
  near(factor(covered) / factor(bare), 0.91, 0.01);
  const zone = { id: 'z', gardenId: GA, name: 'A', beds, inPerHour: 0.4 };
  const bed = eng => F.valveConsensus(eng, { zones: { z: zone } }, zone, '2027-07-02', { weather: wx }).et0In;
  near(bed(covered) / bed(bare), 0.91, 0.01);
});
/* The day it went on, corrected from June 29 to July 10 (the correction names the mark it replaces): July 2 is a day with no cloth,
 * July 12 one under it, and June 29 counts nowhere. */
t('a corrected cloth day moves the light and the water sums; the replaced day counts nowhere', () => {
  const fixed = { a: { log: { ...saved.a.log, again: { ...mark('on', '2027-07-10', '2027-07-11'), fixes: 'on' } } } };
  const light = date => F.climateReadings({ house: 'a', window: 'forecast', rows: [{ house: 'a', date, mj: 25 }], tomato: true, basis: 'test', houses: fixed }).find(r => r.id === 'light').figure.value;
  near(light('2027-07-02'), 71.6, 0.01);
  near(light('2027-07-12'), 70.79, 0.02);
  const eng = withHouses(fixed), etc = (e, date) => F.etcDay(e, beds, date, wx).etcIn;
  for (const date of ['2027-06-29', '2027-07-02', '2027-07-09']) assert.strictEqual(etc(eng, date), etc(bare, date));
  near(etc(eng, '2027-07-12') / etc(bare, '2027-07-12'), 0.91, 0.01);
});
/* One forecast hour. Both doors pressed open at 6 pm on May 13, read at 8 pm. An hour before the press knows nothing of it; the hours since
 * and ahead have it. The usual day (9 am to 4 pm, over 70 °F) shuts them at 4 pm on the 14th only where that hour's night and next day are
 * known to be neither cold nor windy. 8 × 8 ft doors, 5 mph from the north: 15,488 cfm. */
const hourAt = (h, d = 13) => new Date(2027, 4, d, h).getTime();
const usual = { set: true, which: 'Both', far: 'All the way', o: 9, c: 16, t: 70 };
const sized = { ...A, gear: { ...A.gear, doors: { ...A.gear.doors, wide: 8, high: 8 } } };
const byUsual = { ...sized, gear: { ...sized.gear, usual } };
const pressed = H.pressed(H.pressed(undefined, 'north', 1, hourAt(18), 'n'), 'south', 1, hourAt(18), 's');
const calm = { high: 75, low: 55, gust: 10 }, unknown = { high: null, low: null, gust: null };
const hour = (r, log, ms, cond = calm, row = { windMph: 5, windDir: 'N' }) => {
  const d = H.doorHour(r, log, { ms, ...row }, hourAt(20), cond);
  return d && [d.air.state, d.air.cfm && Math.round(d.air.cfm.mid), d.air.why];
};
t('a time already gone stands as it did then: a later press is no part of it', () => {
  assert.strictEqual(hour(sized, pressed, hourAt(12)), null);
  assert.deepStrictEqual(hour(sized, pressed, hourAt(19)), ['both', 15488, null]);
  assert.deepStrictEqual(hour(byUsual, H.pressed(H.pressed(undefined, 'north', 0, hourAt(18), 'n'), 'south', 0, hourAt(18), 's'), hourAt(12)), ['both', 15488, null]);
});
t('an hour ahead: the press stands until the usual day’s shut, and over it where cold, wind or no forecast is ahead', () => {
  assert.deepStrictEqual(hour(byUsual, pressed, hourAt(3, 14)), ['both', 15488, null]);
  assert.deepStrictEqual(hour(byUsual, pressed, hourAt(17, 14))[0], 'shut');
  for (const cond of [{ ...calm, low: 35 }, { ...calm, gust: 40 }, unknown]) assert.strictEqual(hour(byUsual, pressed, hourAt(17, 14), cond)[0], 'both');
});
t('an hour with no weather: a marked door stays marked and its air is not known; an unmarked one is not supposed open', () => {
  assert.deepStrictEqual(hour(byUsual, pressed, hourAt(17, 14), unknown, {}), ['both', null, 'wind']);
  assert.strictEqual(hour(byUsual, undefined, hourAt(12, 14), unknown, {}), null);
  assert.strictEqual(hour({ ...sized, gear: { ...sized.gear, net: { by: 'all' } } }, pressed, hourAt(19)), null);
});
/* The night of May 13: the sun sets about 7:50 pm and rises 5:25 am. Hourly forecast points from 4 pm to 8 am, 55 °F, 50 °F at 10 pm.
 * An hour before sunrise belongs to that whole night, so its low is 50 °F and the usual 4 pm shut stands; at 6 am the page still has
 * the one point left of the night. A forecast that stops in the evening does not cover the night. */
const clock = (d, h, m = 0) => new Date(2027, 4, d, h, m).getTime();
const night13 = { set: clock(13, 19, 50), rise: clock(14, 5, 25) };
const points = Array.from({ length: 17 }, (_, i) => ({ ms: clock(13, 16 + i), v: i === 6 ? 50 : 55 }));
t('just before sunrise the night’s low is the whole night’s, and doors the usual day shut stay shut', () => {
  const low = H.nightLow(points, { ...night13, now: clock(14, 5), whole: true });
  assert.strictEqual(low && low.v, 50);
  const early = H.pressed(H.pressed(undefined, 'north', 1, clock(13, 10), 'n'), 'south', 1, clock(13, 10), 's');
  for (const h of [1, 3, 5]) assert.strictEqual(hour(byUsual, early, clock(14, h), { high: 75, low: low && low.v, gust: 10 })[0], 'shut', `${h} am`);
  assert.strictEqual((H.nightLow(points, { ...night13, now: clock(14, 6) }) || {}).v, 55);
  assert.strictEqual(H.nightLow(points.slice(0, 7), { ...night13, now: clock(14, 5), whole: true }), null);
  assert.strictEqual(H.nightLow([], { ...night13, now: clock(14, 5), whole: true }), null);
});

/* House A's one valve, skipped on July 6, so nothing was put on and what the account is short is what was used; the cloth on since June 29
 * takes 9%. The days already gone are worked out under it like the days to come. A use the forecast record gives
 * for a day (etcIn) is kept as given. */
t('the water already used is worked out under the cloth; a use that was given is left as given', () => {
  const zone = { id: 'a-all', gardenId: GA, name: 'House A', beds, rate: 2 };
  const run = (id, at, more) => ({ id, job: id, kind: 'run', zoneId: 'a-all', gardenId: GA, beds, at, entered: at, status: 'Completed', elapsed: 2, rate: 2, source: 'Grower observation', ...more });
  const book = { zones: { 'a-all': zone }, reports: { r1: run('r1', '2027-07-06T16:00:00.000Z', { status: 'Skipped', elapsed: 0 }) } };
  const row = (houses, opts) => FW.farmWeek(E.create({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: book, ...(houses && { houses }) } }, Lib), '2027-07-12', opts).weeks[GA].rows.water.find(r => r.unitId === 'a-all').soil;
  const uses = etcIn => ({ forecast: { days: Array.from({ length: 8 }, (_, i) => ({ date: E.d2s(E.addDays(E.s2d('2027-07-05'), i)), etcIn })) } });
  const open = row(), shaded = row(saved), none = row(undefined, uses(0));   // none: where the account stands with nothing used
  near((open.drIn - shaded.drIn) / (open.drIn - none.drIn), 0.09, 0.015);
  assert.strictEqual(row(saved, uses(0.1)).drIn, row(undefined, uses(0.1)).drIn);
});

/* Done when 3 */
t('a house with nothing marked has the figures it had', () => {
  const none = withHouses({ a: { log: {} }, b: { gear: {} } });
  for (const date of ['2027-01-12', '2027-07-02']) {
    assert.deepStrictEqual(F.weekPlan({ engine: none, gardenId: GA, date, forecast: { sun: 0.7, highF: 80 } }), F.weekPlan({ engine: bare, gardenId: GA, date, forecast: { sun: 0.7, highF: 80 } }));
    assert.deepStrictEqual(F.etcDay(none, beds, date, wx), F.etcDay(bare, beds, date, wx));
  }
  assert.strictEqual(H.read(A, undefined, { now: Date.now(), high: 80, low: 55, gust: 5 }).known, false);
});
/* A forecast sun of 0.9 is 0.25 + 0.6 × 0.9 = 0.79 of clear sky; under the 9% cloth 0.79 × 0.91 = 0.7189, a sun of (0.7189 − 0.25) / 0.6 = 0.7815. */
t('the week’s climate targets are worked out at the light under the cloth', () => {
  const row = (eng, sun) => { const r = F.weekPlan({ engine: eng, gardenId: GA, date: '2027-07-02', forecast: { sun, highF: 80 } }).rows.climate; return [r.day.target, r.night.target, r.dayHeat.target]; };
  assert.deepStrictEqual(row(covered, 0.9), row(bare, 0.7815));
  assert.notDeepStrictEqual(row(covered, 0.9), row(bare, 0.9));
});
/* The whole of 2027, Houses A and B: an empty record and doors marked shut are both "nothing marked", and every figure is the one a plan with no record gives.
 * The pinned day is the made-up farm's with no cloth (July 12: A 0.152 in, B 0.151 in, vines trained up, one bed of A not yet full grown), so a change that shades every house shows. */
t('over a whole season, nothing marked: no figure differs', () => {
  const houses = [['a', 'g-house-a'], ['b', 'g-house-b']];
  const zoneOf = g => ({ id: 'z' + g, gardenId: g, name: g, beds: bare.plan.beds.filter(b => b.gardenId === g).map(b => b.id), inPerHour: 0.4 });
  const zones = Object.fromEntries(houses.map(([, g]) => [zoneOf(g).id, zoneOf(g)]));
  const farm = record => E.create({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), zones }, ...(record && { houses: record }) } }, Lib);
  const shut = { id: 's', at: '2027-01-01T12:00:00Z', kind: 'door', end: 'north', far: 0, by: 'hand' };
  const base = farm(), others = [farm({ a: { log: {} }, b: { log: {} } }), farm({ a: { log: { s: shut } }, b: { log: { s: shut } } })];
  const figures = (eng, date) => houses.map(([, g]) => {
    const z = zones['z' + g], days = Array.from({ length: 7 }, (_, i) => ({ date: E.d2s(E.addDays(E.s2d(date), i)), sun: 0.7, ...wx })), forecast = { sun: 0.7, highF: 82, days };
    const row = [F.etcDay(eng, z.beds, date, wx), F.valveConsensus(eng, eng.plan.lrfNext.waterFeed, z, date, { forecastDays: days, days })];
    if (E.s2d(date).getDay() !== 1) return row;
    return row.concat(F.weekPlan({ engine: eng, gardenId: g, date, forecast }), FW.climateOutlook(eng, g, date, days, { forecast }), FW.sizeWeek({ eng, date, forecast }, z));
  });
  for (let d = E.s2d('2027-01-01'); E.d2s(d) < '2028-01-01'; d = E.addDays(d, 1)) {
    const date = E.d2s(d), want = JSON.stringify(figures(base, date));
    for (const eng of others) assert.ok(JSON.stringify(figures(eng, date)) === want, 'differs on ' + date);
  }
  assert.deepStrictEqual(figures(base, '2027-07-12').map(r => r[0].etcIn), [0.152, 0.151]);
});
t('a cloth changes what the figures say and never the week’s move', () => {
  const move = eng => F.weekPlan({ engine: eng, gardenId: GA, date: '2027-07-02', forecast: { sun: 0.9, highF: 80 } }).move;
  assert.deepStrictEqual(move(covered), move(bare));
});
process.stdout.write(JSON.stringify(out) + '\n');
process.exitCode = out.failed.length ? 1 : 0;
