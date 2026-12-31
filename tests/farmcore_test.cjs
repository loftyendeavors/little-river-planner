'use strict';
/* The farm's working core (#441, js/farmcore.js) on the made-up farm, read through the engine as the planner reads it.
 * House A: tomatoes (full-size and cherry); House B: cucumber in bed 1, pepper in bed 2, basil in bed 3 (no profile); a tunnel
 * of cucumbers; towers, benches and fields. Pure rules (readings, levers, soil water, feed, tanks, problems, jobs, the walk,
 * the digest) and each crop's day out (#442) as the farm model uses it.
 * usage: node farmcore_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs'), assert = require('assert');
const [app, planFile] = process.argv.slice(2);
const results = []; let finished = false;
const t = (name, fn) => { try { fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, detail: String(e && e.message || e).slice(0, 400) }); } };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end' });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));
const Lib = req('library.js'), E = req('engine.js'), IO = req('planio.js'), F = req('farmcore.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const eng = E.create(plan, Lib);
const withWater = wf => E.create({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), ...wf } } }, Lib);
const A = 'g-house-a', B = 'g-house-b', DATE = '2027-05-13';
const bedOfCrop = (g, crop, date = DATE) => F.units(eng, g, date).climate.occupants.find(o => o.crop === crop).bedId;
const ZONES_B = () => ({ zones: { zp: { id: 'zp', gardenId: B, name: 'Peppers', beds: [bedOfCrop(B, 'pepper')] }, zc: { id: 'zc', gardenId: B, name: 'Cucumber', beds: [bedOfCrop(B, 'cucumber')] } } });
const targetsB = e => F.targetsOf(e, F.units(e, B, DATE).climate.occupants);   // main's crop targets (waterfeed.cropTargetFor)
const thinTomatoes = (u) => u.climate.occupants.filter(o => o.crop === 'tomato').map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, headMm: 7.5 }));

// ── the backup heater's gas, counted from its firings (#1133) ──
// Made-up days that follow the issue's figures for House A and B; the real two-minute log is the greenhouse service's alone.
const fired = (n, minutes, startF = 41, at = 120) => Array.from({ length: n }, (_, i) => [at + i * 10, startF, minutes]);
const night = (more = {}) => ({ fires: fired(20, 5.8), nightH: 9, uncountedH: 0, nightF: 46, nightLowF: 40, h1NightH: 0, openNightH: 0, outNightF: 30, lossPerF: 0.0128, ...more });
const REZNOR = { by: 'own', atF: 40, btu: 150000, fuel: 'natural-gas' };
t('a heater hour of the backup is 1.5 therms and $2.97, and a fuel with no known price has no dollars', () => {
  const rate = F.backupRate(REZNOR, { dollarsPerTherm: 1.977 });
  assert.deepEqual([rate.therms, Math.round(rate.dollars * rate.therms / rate.therms * 100) / 100], [1.5, 2.97]);
  assert.equal(F.backupRate({ ...REZNOR, fuel: 'propane' }, { dollarsPerTherm: 1.977 }).dollars, null);
});
t('two counts within 25% give the firings’ figure: House A, 20 firings, 1.53 h, about $4.54', () => {
  const v = F.backupDay(night(), 40);
  assert.equal(v.kind, 'about');
  assert.equal(v.lit, 20);
  assert.equal(Math.round(v.hours * 100) / 100, 1.53);
  assert.equal(Math.round(v.hours * 1.5 * 1.977 * 100) / 100, 4.53);
});
t('two counts further apart give both ends: House B, about $3 to $7', () => {
  const v = F.backupDay(night({ fires: fired(16, 4.84), lossPerF: 0.0147, nightF: 47.2 }), 40);
  assert.equal(v.kind, 'range');
  assert.deepEqual([v.low, v.high].map(h => Math.round(h * 1.5 * 1.977)), [3, 7]);
});
t('a mild night the backup never came down to is not lit, not $0 and not another heater', () => {
  assert.equal(F.backupDay(night({ fires: [], nightF: 52, nightLowF: 46, outNightF: 45 }), 40).kind, 'none');
  assert.equal(F.backupDay(night({ fires: [], nightF: 66, nightLowF: 62, outNightF: 64, openNightH: 9 }), 40).kind, 'none');   // a summer night with the vents open
});
t('a house held far over outside with louvers open, or with few firings and no Heat 1, cannot be counted', () => {
  assert.equal(F.backupDay(night({ fires: [], nightF: 71, nightLowF: 70, outNightF: 52, openNightH: 7 }), 40).kind, 'cant');
  assert.equal(F.backupDay(night({ fires: [], nightF: 55, nightLowF: 53, outNightF: 30 }), 40).kind, 'cant');
  assert.equal(F.backupDay(night({ openNightH: 2 }), 40).kind, 'cant');
  assert.equal(F.backupDay(night({ fires: null }), 40), null);
});
t('hours with no readings are filled from the setting, into both counts', () => {
  const half = F.backupDay(night({ uncountedH: 4 }), 40), fill = 0.0128 * (40 + 5.5 - 30) * 4;
  assert.ok(Math.abs((half.low ?? half.hours) - 20 * 5.8 * 0.79 / 60 - fill) < 0.01 || half.kind === 'range', JSON.stringify(half));
  assert.ok((half.high ?? half.hours) >= fill);
});
t('changing the setting changes tonight’s estimate and no past day', () => {
  const gear = { ...REZNOR, atF: 45, was: [{ to: '2026-12-20', atF: 40 }] };
  assert.deepEqual(['2026-12-18', '2026-12-19', '2026-12-20', '2026-12-23'].map(d => F.backupSetting(gear, d)), [40, 40, 45, 45]);
  assert.ok(F.backupTonight(45, 30, 0.0128) > F.backupTonight(40, 30, 0.0128) + 0.5);
  assert.equal(F.backupSetting({ by: 'none', atF: 40 }, '2026-12-18'), null);
});
t('firings that keep starting far from the setting are asked about', () => {
  const at55 = { rec: night({ fires: fired(12, 5, 55, 60) }), setting: 40 };
  assert.equal(F.backupLighting([at55]), 55);
  assert.equal(F.backupLighting([{ rec: night({ fires: fired(12, 5, 41, 60) }), setting: 40 }]), null);
  assert.equal(F.backupLighting([{ rec: night({ fires: fired(12, 5, 55, 600) }), setting: 40 }]), null);   // the sun's climbs by day
});

t('climbs left out because Heat 1 was not read are never a single figure: both ends, or no count', () => {
  const dark = { fires: [], unsure: fired(20, 5.8), h1UnreadH: 9, outNightF: 34 };
  const v = F.backupDay(night(dark), 40);
  assert.equal(v.kind, 'range');
  assert.equal(v.low, 0);
  assert.ok(Math.abs(v.high - 20 * 5.8 * 0.79 / 60) < 0.01, JSON.stringify(v));   // the climbs, more than the 1.38 h of heat loss
  assert.ok(Math.abs(F.backupDay(night({ ...dark, unsure: [] }), 40).high - 0.0128 * 12 * 9) < 0.01);
  assert.equal(F.backupDay(night({ fires: [], unsure: [], h1UnreadH: 9, outNightF: 30 }), 40).unread, true);   // far over outside: not countable
  assert.equal(F.backupDay(night({ ...dark, outNightF: null }), 40).unread, true);   // and nothing to set over the count
  const few = F.backupDay(night({ fires: fired(8, 5.8), unsure: fired(12, 5.8, 41, 400), h1UnreadH: 0.1, outNightF: 34 }), 40);
  assert.equal(few.kind, 'range');
  assert.ok(Math.abs(few.high - 20 * 5.8 * 0.79 / 60) < 0.01, JSON.stringify(few));
  assert.equal(F.backupDay(night({ unsure: fired(3, 5, 55) }), 40).kind, 'about');   // climbs far from the setting were never the backup
});
t('unread hours are charged to the backup only where the read hours show it holding the house', () => {
  const warm = night({ fires: [], nightF: 62, nightLowF: 60, h1NightH: 2.9, uncountedH: 2 });
  assert.equal(F.backupDay(warm, 40).kind, 'none');   // Heat 1 held the house far above it: it could not have lit
  const low = F.backupDay(night({ fires: [], nightF: 41, nightLowF: 40, uncountedH: 2, outNightF: 30 }), 40);
  assert.ok((low.high ?? low.hours) >= 0.0128 * 15.5 * 2 - 0.001, JSON.stringify(low));   // down at the setting: the hours are filled
  assert.equal(F.backupDay(night({ fires: [], nightF: null, nightLowF: null, uncountedH: 9 }), 40).kind, 'range');   // nothing read at all
});
t('a mostly unread night with the firings fitting the hours read is an estimate with both ends, not another heater', () => {
  const v = F.backupDay(night({ fires: fired(4, 5.8), uncountedH: 7 }), 40), ran = 4 * 5.8 * 0.79 / 60;
  assert.equal(v.kind, 'range', JSON.stringify(v));
  assert.ok(Math.abs(v.low - ran) < 0.001 && Math.abs(v.high - (0.0128 * 16 * 2 + 0.0128 * 15.5 * 7)) < 0.001, JSON.stringify(v));
});
// Every outcome with hours unread, as a table: firings counted or none × Heat 1 held the house or not × hours unread ×
// the hours read near the setting (40) or well above it. With nothing read, neither of the last two can be seen.
const UNREAD = { none: 0, some: 2, most: 7, all: 9 };
const OUTCOMES = [
  // fires  heat1  near   unread  kind     ends (burner hours)  why
  [true,  false, true,  'none', 'range', null,       'the two counts are over 25% apart'],
  [true,  false, false, 'none', 'range', null,       'the two counts are over 25% apart'],
  [true,  true,  true,  'none', 'range', null,       'Heat 1 covers the heat loss; the firings stand against it'],
  [true,  true,  false, 'none', 'range', null,       'Heat 1 covers the heat loss; the firings stand against it'],
  [false, false, true,  'none', 'range', null,       'down at the setting with a heat loss and no firing seen'],
  [false, false, false, 'none', 'none',  null,       'never came down to where it would light'],
  [false, true,  true,  'none', 'none',  null,       'Heat 1 covers the heat loss'],
  [false, true,  false, 'none', 'none',  null,       'never came down to where it would light'],
  ...['some', 'most'].flatMap(u => [
    [true,  false, true,  u, 'range', null,          'it was lighting; the unread hours could hold more'],
    [true,  false, false, u, 'range', null,          'it was lighting; the unread hours could hold more'],
    [true,  true,  true,  u, 'range', null,          'it was lighting; the unread hours could hold more'],
    [true,  true,  false, u, 'range', null,          'it was lighting; the unread hours could hold more'],
    [false, false, true,  u, 'range', null,          'down at the setting; the unread hours could hold gas'],
    [false, false, false, u, 'range', 'fill',        'nothing held the house: none read, up to the unread hours'],
    [false, true,  true,  u, 'range', 'fill',        'down at the setting; Heat 1 covers the hours read alone'],
    [false, true,  false, u, 'none',  null,          'Heat 1 was holding the house far above the backup'],
  ]),
  ...[[false, true], [false, false], [true, true], [true, false]].flatMap(([heat1, near]) => [
    [true,  heat1, near, 'all', 'range', null,       'the day’s firings, and up to the unread night'],
    [false, heat1, near, 'all', 'range', 'fill',     'nothing read: from none to the whole night'],
  ]),
];
// How much of the night the outside is known for: all of it (the service's own mean), only the hours that were read (the
// planner's mean of them), or none. With hours unread, only the first can size what they could hold.
const OUTSIDE = { whole: [38, null], read: [null, 38], none: [null, null] };
// where the unread hours are: a hole inside the night, or all of it after the last reading of a day now finished
const WHERE = ['hole', 'after'];
const outcome = (fires, heat1, near, unread, outside = 'whole', where = 'hole') => {
  const u = UNREAD[unread], all = unread === 'all', [outNightF, out] = OUTSIDE[outside];
  const cut = where === 'after';
  return F.backupDay(night({ fires: fires ? fired(6, 5.8, 41, all ? 600 : 120) : [], uncountedH: cut ? 0 : u, nightH: cut ? 9 - u : 9, outNightF,
    nightF: all ? null : near ? 43 : 52, nightLowF: all ? null : near ? 40 : 48, h1NightH: heat1 && !all ? 2.9 : 0 }), 40, out, cut ? '2026-12-18' : null);
};
// Heat 1 carrying a house the backup stayed out of speaks only for a hole inside the night, not for the hours after the last
// reading; where the outside of the whole night is not known, the rest of a row follows.
const expected = ([fires, heat1, near, unread, kind], outside, where) => {
  const held = heat1 && !near && !fires && unread !== 'all';
  if (unread !== 'none') return held && where === 'hole' ? 'none' : outside !== 'whole' ? 'cant' : held ? 'range' : kind;
  if (outside !== 'none') return kind;
  return fires ? 'about' : 'none';   // every hour read and no heat loss to check against: the firings alone
};
t('every mix of firings, Heat 1, unread hours, warmth, outside known and where the hours are comes out as the table says', () => {
  assert.equal(new Set(OUTCOMES.map(r => r.slice(0, 4).join())).size, 32);
  for (const row of OUTCOMES) for (const outside of Object.keys(OUTSIDE)) for (const where of WHERE) {
    const [fires, heat1, near, unread, , ends, why] = row, v = outcome(fires, heat1, near, unread, outside, where);
    const at = `${fires ? 'firings' : 'no firing'}, ${heat1 ? 'Heat 1 held' : 'no Heat 1'}, ${near ? 'near' : 'above'}, ${unread} unread (${where}), outside ${outside} (${why}): ${JSON.stringify(v)}`;
    assert.equal(v.kind, expected(row, outside, where), at);
    const held = heat1 && !near && !fires && unread !== 'all' && where === 'hole';
    // where unread hours could hold gas the answer is never "none" or one figure: both ends that hold them, or no count
    if (unread === 'none' || held) continue;
    if (outside !== 'whole') { assert.deepEqual(v, { kind: 'cant', gaps: true }, at); continue; }
    const fill = 0.0128 * (40 + 5.5 - 38) * UNREAD[unread];
    if (ends === 'fill' || (heat1 && !near && !fires)) assert.ok(v.low === 0 && Math.abs(v.high - fill) < 0.001, at);
    assert.ok(v.kind === 'range' && v.high >= fill - 0.001, at);
  }
});
t('Heat 1 running before dawn does not stand for the evening that was not read', () => {
  const cut = night({ fires: [], nightH: 5.5, uncountedH: 0, nightF: 60, nightLowF: 50, h1NightH: 2.5, openNightH: 0, outNightF: null });
  assert.deepEqual(F.backupDay(cut, 40, 30, '2026-12-18'), { kind: 'cant', gaps: true });
  assert.equal(F.backupDay(night({ fires: [], uncountedH: 2, nightF: 62, nightLowF: 60, h1NightH: 2.9 }), 40, null, '2026-12-18').kind, 'none');
});
t('a mild early morning does not stand for the night that was not read', () => {
  const cut = night({ fires: [], nightH: 5.5, uncountedH: 0, nightF: 53, nightLowF: 48, h1NightH: 0, openNightH: 0, outNightF: null });
  assert.deepEqual(F.backupDay(cut, 40, 46.7, '2026-12-18'), { kind: 'cant', gaps: true });
});
t('a night that stopped being read while the house was cooling is not "did not light"', () => {
  const v = F.backupDay(night({ fires: [], uncountedH: 6, nightF: 50, nightLowF: 46, outNightF: 36 }), 40);
  assert.equal(v.kind, 'range', JSON.stringify(v));
  assert.ok(v.low === 0 && Math.abs(v.high - 0.0128 * 9.5 * 6) < 0.001, JSON.stringify(v));
});
t('unread hours that cannot be sized give no count; hours that could hold no gas, and a few lost samples, change nothing', () => {
  const warm = { nightF: 52, nightLowF: 48 };
  assert.deepEqual(F.backupDay(night({ fires: [], uncountedH: 6, outNightF: null, ...warm }), 40), { kind: 'cant', gaps: true });
  assert.equal(F.backupDay(night({ uncountedH: 6, outNightF: null }), 40).kind, 'cant');
  assert.equal(F.backupDay(night({ fires: [], uncountedH: 6, outNightF: 46, ...warm }), 40).kind, 'none');   // outside over what the backup holds
  assert.equal(F.backupDay(night({ fires: [], uncountedH: 0.2, outNightF: 38, ...warm }), 40).kind, 'none');
  assert.equal(F.backupDay(night({ uncountedH: 0.2 }), 40).kind, 'about');
});

t('a finished day whose readings stopped in the evening has the rest of its night unread', () => {
  const cut = night({ fires: [], uncountedH: 0, nightH: 5.5, nightF: 50, nightLowF: 46, outNightF: 36 });
  const a = F.backupDay(cut, 40, null, '2026-12-18');
  assert.equal(a.kind, 'range', JSON.stringify(a));   // "up to about $1", not "did not light"
  assert.ok(a.low === 0 && Math.abs(a.high - 0.0128 * 9.5 * 3.5) < 0.001, JSON.stringify(a));
  const b = F.backupDay(night({ fires: fired(13, 5.8), nightH: 5.5, uncountedH: 0 }), 40, null, '2026-12-18');
  assert.equal(b.kind, 'range', JSON.stringify(b));
  assert.deepEqual([b.low, b.high].map(h => Math.round(h * 1.5 * 1.977)), [3, 5]);
  assert.equal(F.backupDay(cut, 40).kind, 'none');   // today's record: the hours to come are not unread
  // the night the clocks go forward has 8 hours, the night they go back 10
  assert.equal(F.backupDay({ ...cut, nightH: 8 }, 40, null, '2027-03-14').kind, 'none');
  assert.equal(F.backupDay({ ...cut, nightH: 9 }, 40, null, '2026-11-01').high, 0.0128 * 9.5 * 1);
});

// ── who stands where, through the engine ──
t('House A with no zones set gets one proposed zone for its one crop; its tomatoes are read from the engine', () => {
  const u = F.units(eng, A, DATE);
  assert.strictEqual(u.zones.length, 1);
  assert.ok(u.zones[0].proposed);
  assert.ok(u.climate.occupants.length >= 4 && u.climate.occupants.every(o => o.crop === 'tomato'));
});
t('a crop with no profile (basil) stands in the house but steers nothing and gets no zone of its own crop', () => {
  const u = F.units(eng, B, DATE);
  assert.ok(u.climate.occupants.some(o => o.crop === null));
  assert.strictEqual(F.feedFor(u.feeds[0], { enabled: [] }).recipes.some(r => r.crop === null), false);
});
t('age counts from the engine\'s day in the ground, weight is the ground held, and each planting carries its day out', () => {
  const u = F.units(eng, A, DATE);
  for (const o of u.climate.occupants) {
    const p = plan.plantings.find(x => x.id === o.plantingId), r = eng.calc(p);
    assert.strictEqual(o.ageDays, Math.round((Date.parse(DATE) - Date.parse(E.d2s(r.field))) / 864e5));
    assert.strictEqual(o.weight, r.area);
    assert.strictEqual(o.out, E.d2s(eng.removalOf(p).out));
  }
});
t('on its plant-out day a planting stands in the house, as the engine has it, aged 0 days, in any time zone', () => {
  const ins = plan.plantings.map(p => ({ p, r: eng.calc(p) })).filter(x => x.r && x.r.field && eng.bedOf(x.p.bedId).gardenId === A);
  assert.ok(ins.length >= 4);
  for (const { p, r } of ins) {
    assert.ok(eng.cropsAt(p.bedId, r.field).some(x => x.planting.id === p.id));
    const o = F.occupants(eng, [p.bedId], E.d2s(r.field)).find(x => x.plantingId === p.id);
    assert.ok(o && o.ageDays === 0, `${p.id} on ${E.d2s(r.field)}: ${JSON.stringify(o)}`);
  }
});
t('House B zones as the grower set them: one per crop, none shared; one zone for all is flagged shared', () => {
  const u = F.units(withWater(ZONES_B()), B, DATE);
  assert.deepStrictEqual(u.zones.map(z => [z.id, z.shared, z.proposed]), [['zp', false, false], ['zc', false, false]]);
  const all = withWater({ zones: { z: { id: 'z', gardenId: B, name: 'All', beds: ['house-b-1', 'house-b-2', 'house-b-3'] } } });
  assert.strictEqual(F.units(all, B, DATE).zones[0].shared, true);
});
t('an unmarked bed takes its house link\'s method', () => {
  assert.ok(F.units(eng, A, DATE).climate.occupants.every(o => o.method === 'soil'));
  assert.ok(F.units(eng, A, DATE, { [A]: { method: 'bag' } }).climate.occupants.every(o => o.method === 'bag'));
});
t('a cucumber past its day out leaves the house; the next one comes in on its own day', () => {
  const between = F.units(eng, B, '2027-07-10').climate.occupants.map(o => o.crop);
  assert.ok(!between.includes('cucumber') && between.includes('pepper'));
  assert.ok(F.units(eng, B, '2027-07-20').climate.occupants.some(o => o.crop === 'cucumber'));
});
t('a planting marked failed is in the house the day before its failed day and gone on it', () => {
  const p = plan.plantings.find(x => x.id === F.units(eng, A, DATE).climate.occupants[0].plantingId);
  const lost = { ...p, failed: { on: '2027-06-01', at: '2027-06-01T12:00:00.000Z' } };
  const e2 = E.create({ ...plan, plantings: plan.plantings.map(x => (x.id === p.id ? lost : x)) }, Lib);
  assert.ok(F.units(e2, A, '2027-05-31').climate.occupants.some(o => o.plantingId === p.id));
  assert.ok(!F.units(e2, A, '2027-06-01').climate.occupants.some(o => o.plantingId === p.id));
});

// ── climate ──
t('a house\'s age for climate is the age that holds most of its ground: one new planting does not hold it at settling', () => {
  assert.strictEqual(F.groundAge([{ ageDays: 1, weight: 72 }, { ageDays: 40, weight: 288 }, { ageDays: 33, weight: 144 }]), 40);
  assert.strictEqual(F.groundAge([{ ageDays: 1, weight: 300 }, { ageDays: 40, weight: 100 }]), 1);
});
t('House B compromise: the night never under the cucumber floor, the day never over the pepper limit, the stack adds up', () => {
  const c = F.climateFor(F.units(eng, B, DATE).climate, { sun: 0.5, lean: 0 });
  assert.strictEqual(c.status, 'ok');
  assert.ok(c.night.target >= 65, `night ${c.night.target}`);
  assert.ok(c.day.target <= 80, `day ${c.day.target}`);
  const sum = l => Object.values(l).reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(sum(c.night.layers) - c.night.target) < 0.11);
});
t('thin heads read as running to fruit; the week\'s move is Cooler days, and only the day comes down, never under where a dull day vents', () => {
  const u = F.units(eng, A, DATE), entries = thinTomatoes(u);
  assert.strictEqual(F.readHouse({ date: DATE, entries }, [], u.climate.occupants).balance, 'fruity');
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, entries }, forecast: { sun: 0.5 } });
  const flat = F.climateFor(u.climate, { sun: 0.5 });
  assert.deepStrictEqual([w.mode, w.move.first.id, w.rows.climate.night.target - flat.night.target, w.rows.climate.day.layers.move], ['lean', 'close', 0, -2.5]);
  assert.strictEqual(w.rows.climate.day.target, 70);
  assert.strictEqual(w.move.first.how, 'Vents open 2.5° sooner. Nights the same.', 'the words say what the target does, not the guide\'s 3');
  // on a dull week the day already stands there: a move that would change nothing is no move
  const dull = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, entries }, forecast: { sun: 0 } }).move.ways.find(x => x.id === 'close');
  assert.match(dull.ruledOut, /already at the limit/);
});
t('pace: clusters below a variety\'s normal, with every crop Balanced, are the week\'s move: day and night warmer by the guide\'s step', () => {
  const u = F.units(eng, A, DATE);
  const entry = n => u.climate.occupants.map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, headMm: 11, newClusters: n }));
  const past = ['2027-04-29', '2027-05-06'].map(d => ({ date: d, gardenId: A, entries: entry(1) }));
  const at = (n, more) => F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: entry(n) }, checkins: past, forecast: { sun: 0.5 }, ...more });
  const w = at(0);
  assert.deepStrictEqual([w.read.pace, w.move.first.id, w.move.lead.dir, w.rows.climate.night.layers.move, w.rows.climate.day.layers.move], ['slow', 'faster', 1, 2.5, 2.5]);
  const fast = at(4);
  assert.deepStrictEqual([fast.move.first.id, fast.move.lead.dir, fast.rows.climate.night.layers.move], ['slower', -1, -2.5]);
  // a crop off and waited for: the speed waits too
  const waits = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: entry(0).map(e => ({ ...e, headMm: undefined, headScale: 1 })) }, checkins: past, forecast: { sun: 0.5 } });
  assert.deepStrictEqual([waits.read.pace, waits.move.kind, waits.rows.climate.step], ['slow', 'watch', null]);
  // still slow a week after the step was kept: it did not answer, so it is not offered again
  const again = at(0, { pastMoves: [{ date: '2027-05-03', id: 'faster', crop: w.move.lead.crop, dir: 1 }], checkins: [{ ...past[0], date: '2027-04-22' }, { ...past[0] }, { ...past[1], entries: entry(0) }] });
  assert.deepStrictEqual([again.move.kind, /May 3/.test(again.move.ways[0].ruledOut), again.rows.climate.night.layers.move], ['stuck', true, 0]);
});

// ── readings ──
t('a variety that always runs thick is judged against its own normal', () => {
  const p = F.PROFILES.tomato, h = [{ varietyId: 'v', headMm: 13 }, { varietyId: 'v', headMm: 13.2 }];
  assert.strictEqual(F.readPlant({ varietyId: 'v', headMm: 12.8 }, h, p).balance, 'balanced');
  assert.strictEqual(F.readPlant({ varietyId: 'v', headMm: 12.8 }, [], p).balance, 'leafy');
});
t('head by slider: past ±1 reads fruity or leafy; the caliper corrects the eye from three checks on; together the caliper wins', () => {
  const p = F.profileOf('tomato');
  const h = [{ varietyId: 'v', headMm: 10.5 }, { varietyId: 'v', headMm: 11 }];
  assert.strictEqual(F.readPlant({ varietyId: 'v', headScale: -1.5 }, h, p).balance, 'fruity');
  const eyed = Array.from({ length: 3 }, () => ({ varietyId: 'v', headMm: 11, headScale: -1 }));
  assert.strictEqual(F.eyeBias(eyed.slice(1), 'v', p), null, 'two checks correct nothing');
  assert.strictEqual(F.eyeBias(eyed, 'v', p).bias, -1);
  assert.deepStrictEqual(F.readPlant({ varietyId: 'v', headScale: -1.5 }, eyed, p).balance, 'balanced');
  assert.strictEqual(F.readPlant({ varietyId: 'v', headMm: 11, headScale: -2 }, h, p).basis, 'variety normal');
});
t('modes: a missed walk holds no move over, one or two; set by hand holds to its day; no crop is guard', () => {
  assert.deepStrictEqual(['2027-05-03', '2027-04-20'].map(lastCheckin => F.modeOf({ mode: 'lean', lastCheckin }, DATE, true)).map(m => [m.mode, m.missed]), [['follow', 1], ['follow', 2]]);
  assert.deepStrictEqual([DATE, '2027-05-12'].map(until => F.modeOf({ mode: 'hand', until, lastCheckin: DATE }, DATE, true).mode), ['hand', 'follow']);
  assert.strictEqual(F.modeOf({}, DATE, false).mode, 'guard');
});

// ── water and feed ──
t('feed in bags: a shared Dosatron sits in the band both crops share (main\'s crop targets), said as a dial ratio; a clash proposes nothing', () => {
  const f = F.feedFor({ ...F.units(eng, B, DATE).feeds[0], strength: 2.0, ratio: 100 }, { lean: 1, enabled: ['feed'], waterEC: 0.3, targets: targetsB(eng) });
  assert.deepStrictEqual([f.band, f.targetEC, f.task.to], [[2.5, 2.5], 2.5, '1:77']);   // peppers 2.5-3.0, cucumbers 2.0-2.5 in bags (waterfeed.js)
  const own = withWater({ cropTargets: { pepper_grow_bags: { feedMin: 2.8, feedMax: 3.2 }, cucumber_grow_bags: { feedMin: 1.8, feedMax: 2.4 } } });
  assert.strictEqual(F.feedFor(F.units(own, B, DATE).feeds[0], { enabled: ['feed'], targets: targetsB(own) }).status, 'clash');
});
t('water: light scales the run; a later last run is refused on a damp night', () => {
  const z = { ...F.units(eng, A, DATE).zones[0], referenceMinutes: 60 };
  assert.ok(Math.abs(F.waterFor(z, { sun: 0.9 }).factor / F.waterFor(z, { sun: 0.1 }).factor - 3) < 0.1);   // factors are rounded to 0.01
  assert.strictEqual(F.waterFor(z, { sun: 0.5, lean: -1 }).lastRunHoursBeforeSunset, 3);
  assert.strictEqual(F.waterFor(z, { sun: 0.5, lean: -1, dewRisk: true }).lastRunHoursBeforeSunset, 4);
});
t('FAO-56: Table 22 depletion at 5 mm a day, more allowed when the crop drinks less; a squeeze test overrules the account', () => {
  assert.deepStrictEqual([F.depletionP('tomato', 5), F.depletionP('pepper', 5), F.depletionP('cucumber', 5), F.depletionP('tomato', 2)], [0.4, 0.3, 0.5, 0.52]);
  const days = ['2027-05-10', '2027-05-11', '2027-05-12'].map(date => ({ date, etcIn: 0.1, appliedIn: 0 }));
  assert.deepStrictEqual(['rawIn', 'drIn', 'state'].map(k => F.soilWater({ method: 'soil', crop: 'tomato' }, days)[k]), [0.85, 0.72, 'ok']);
  assert.strictEqual(F.soilWater({ method: 'soil', crop: 'tomato' }, days, [{ date: '2027-05-12', feel: 'soggy' }]).state, 'saturated');
});
t('water run after a squeeze comes on top of what the hand felt; before it, or where either has no time, the squeeze stands for its day', () => {
  const day = '2027-05-12', at = hour => `${day}T${hour}:00.000Z`;
  const read = (runAt, feltAt, feel = 'dry', inches = 1.5) => {
    const soil = F.soilWater({ method: 'soil', crop: 'tomato', tawIn: 2 }, [{ date: day, etcIn: 0.1, appliedIn: inches, runs: [{ at: runAt, inches }] }], [{ date: day, feel, at: feltAt }]);
    const call = F.irrigationCall({ id: 'z', method: 'soil', inPerHour: 0.3 }, soil, {});
    return [soil.state, call.run, soil.drIn];
  };
  const dry = ['dry', true, read(undefined, undefined)[2]];
  assert.ok(dry[2] > 0.9 && dry[2] < 1.5);
  assert.deepStrictEqual(read(at('16:00'), at('13:00')), ['wet', false, 0]);
  assert.deepStrictEqual([read(at('11:00'), at('13:00')), read(undefined, at('13:00')), read(at('16:00'), undefined)], [dry, dry, dry]);
  assert.strictEqual(read(at('16:00'), at('13:00'), 'dry', 0.5)[2], Number((dry[2] - 0.5).toFixed(2)), 'a short run only makes up its own inches');
});
t('irrigation: a saturated bed gets no water; a refill fills to full; bags leach', () => {
  assert.strictEqual(F.irrigationCall({ id: 'z' }, { state: 'saturated', share: 0, rawIn: 0.85, drIn: 0 }, { etcIn: 0.1 }).why, 'too-wet');
  const mid = { state: 'ok', share: 0.6, rawIn: 0.85, drIn: 0.51, source: 'feel' };
  assert.deepStrictEqual(['run', 'inches', 'minutes'].map(k => F.irrigationCall({ id: 'z', method: 'soil', inPerHour: 0.19 }, mid, {})[k]), [true, 0.51, 161]);
  assert.strictEqual(F.irrigationCall({ id: 'z', method: 'bag' }, mid, {}).inches, 0.59);
});
t('feed rides on water: a third less water turns 1:100 to about 1:67; the salt ceiling holds', () => {
  assert.strictEqual(F.feedHold({ ppmAtEtc: 150, etcIn: 1, plannedIn: 0.67, ppmNow: 150, ratioNow: 100 }).ratio, 67);
  assert.strictEqual(F.feedHold({ ppmAtEtc: 150, etcIn: 0.5, plannedIn: 0.5, ppmNow: 150, ratioNow: 100 }).ratio, 100);
  assert.strictEqual(F.feedHold({ ppmAtEtc: 150, etcIn: 1, plannedIn: 0.67, ppmNow: 150, ratioNow: 100, ppmCeil: 200 }).capped, 'salt ceiling');
});

// ── the crop's day out, in the farm model ──
t('a house\'s end: House A empties the day after its last tomato is out; House B\'s cucumber comes out with another to follow', () => {
  const a = F.houseEnd(eng, A, '2027-12-20');
  assert.deepStrictEqual([a.lastOut, a.empties], ['2027-12-31', '2028-01-01']);
  assert.ok(a.comingOut.length >= 1 && a.comingOut.every(c => c.out === '2027-12-31' && c.follows === null));
  const b = F.houseEnd(eng, B, '2027-06-28');
  assert.strictEqual(b.empties, null, 'the pepper stands on');
  assert.ok(b.comingOut.some(c => c.crop === 'cucumber' && c.follows));
});
t('the season record: a tomato planned out Dec 31 and cleared Aug 11 came out 142 days early', () => {
  const p = plan.plantings.find(x => x.id === F.units(eng, A, DATE).climate.occupants.find(o => o.out === '2027-12-31').plantingId);
  const early = { ...p, done: { ...(p.done || {}), flip: '2027-08-11' } };
  const e2 = E.create({ ...plan, plantings: plan.plantings.map(x => (x.id === p.id ? early : x)) }, Lib);
  assert.deepStrictEqual(F.removalRecord(e2, early), { plantingId: p.id, planned: '2027-12-31', actual: '2027-08-11', lateDays: -142 });
});
t('a house where a crop already in stands past the others\' day out does not empty', () => {
  const tun = F.houseEnd(eng, 'g-tunnel', '2027-06-15');
  assert.ok(tun.lastOut && tun.empties === null, JSON.stringify(tun));
});
t('six weeks before the tomatoes come out the plants are topped; not before, and not once it is done', () => {
  const week = { read: { crops: [{ crop: 'tomato' }] }, flags: [], problems: { tasks: [] } };
  const near = F.cropWork(week, { daysToOut: { tomato: 30 } });
  assert.ok(near.some(j => j.id === 'topPlants' && j.end));
  assert.ok(!near.some(j => j.id === 'thinClusters' || j.id === 'suckers'), 'no steering or side shoots on a crop being finished');
  assert.ok(!F.cropWork(week, { daysToOut: { tomato: 60 } }).some(j => j.id === 'topPlants'));
  assert.ok(!F.cropWork(week, { daysToOut: { tomato: 30 }, done: ['topPlants:tomato'] }).some(j => j.id === 'topPlants'));
  assert.ok(!F.cropWork({ ...week, read: { crops: [{ crop: 'pepper' }] } }, { daysToOut: { pepper: 30 } }).some(j => j.id === 'topPlants'));
});
t('in the week plan: House A in late December offers frost guard from its empty day, asks no lab even when one is overdue, and tops nothing so late', () => {
  const w = F.weekPlan({ engine: eng, gardenId: A, date: '2027-12-27', state: { lastCheckin: '2027-12-20' }, forecast: { sun: 0.3 }, labOverdue: true });
  const empt = w.tasks.find(x => x.kind === 'house-empties');
  assert.ok(empt && empt.date === '2028-01-01', JSON.stringify(w.tasks));
  assert.ok(!w.tasks.some(x => x.kind === 'lab'), 'a lab result would come back after the crop');
  assert.ok(F.digest(w, {}).needsYou.some(s => /frost guard/.test(s)));
  assert.deepStrictEqual(F.digest(w, {}).ending.empties, '2028-01-01');
});
t('in the week plan: House A in mid November is told to top its tomatoes', () => {
  const w = F.weekPlan({ engine: eng, gardenId: A, date: '2027-11-22', state: { lastCheckin: '2027-11-15' }, forecast: { sun: 0.3 } });
  assert.ok(w.jobs.some(j => j.id === 'topPlants' && j.crop === 'tomato'), JSON.stringify(w.jobs.map(j => j.id)));
});
t('after its last crop is out the house is guard and off the walk', () => {
  const after = '2027-01-05';   // before anything is planted in the plan year
  assert.strictEqual(F.weekPlan({ engine: eng, gardenId: A, date: after, forecast: {} }).mode, 'guard');
  assert.ok(!F.walkRoute(eng, after).stops.some(s => s.gardenId === A));
});

// ── evidence ──
t('evidence: a lab test stands a week, corrects the probe for 35 days, then the probe alone is low trust; a swinging factor is not used', () => {
  const sme = [{ date: '2027-05-01', ec: 2.6 }], cal = { factor: 2, from: '2027-05-01', unstable: false };
  assert.strictEqual(F.rootZoneEC({ date: '2027-05-05', sme, probe: 1.4, calibration: cal }).source, 'lab');
  assert.deepStrictEqual(['ec', 'source'].map(k => F.rootZoneEC({ date: DATE, sme, probe: 1.4, calibration: cal })[k]), [2.8, 'sensor-calibrated']);
  assert.strictEqual(F.rootZoneEC({ date: '2027-06-20', sme, probe: 1.4, calibration: cal }).trust, 'low');
  assert.strictEqual(F.rootZoneEC({ date: DATE, sme, probe: 1.4, calibration: { ...cal, unstable: true } }).source, 'sensor');
});
t('tissue results become tasks, never a lean; PDF values count once checked; impossible values are flagged', () => {
  assert.deepStrictEqual(F.tissueTasks({ values: { K: 2.1, N: 4.0 } }, { K: [3, 5], N: [3.5, 5] }).map(x => x.act), ['inject']);
  const base = { engine: eng, gardenId: A, date: DATE, state: { lastCheckin: DATE }, forecast: { sun: 0.5 } };
  const unread = F.weekPlan({ ...base, evidence: { sme: [{ date: '2027-05-11', ec: 2.4, status: 'read' }], probe: 3.1 } });
  assert.ok(unread.rows.root.source !== 'lab' && unread.tasks.some(x => x.kind === 'lab-review'));
  const ok = F.weekPlan({ ...base, evidence: { sme: [{ date: '2027-05-11', ec: 2.4, status: 'confirmed' }], probe: 3.1 } });
  assert.deepStrictEqual([ok.rows.root.source, ok.rows.root.ec], ['lab', 2.4]);
  assert.deepStrictEqual(F.checkLabValues({ ec: 24, ph: 6.1 }).map(x => x.ok), [false, true]);
});

// ── problems and crop work ──
t('problems: edema holds water and dries the air; a bullish plant counts as leafy; a disease asks again next week', () => {
  const s = F.problemSignals([{ code: 'edema' }, { code: 'bullish', crop: 'tomato' }, { code: 'grayMold', severity: 'patches' }]);
  assert.deepStrictEqual([s.soilDrier, s.noLater, s.airDrier, s.leafy], [true, true, true, ['tomato']]);
  assert.ok(s.tasks.some(x => x.code === 'grayMold' && x.urgent));
  assert.deepStrictEqual(s.followUps.map(f => f.code), ['grayMold']);
});
t('in the week plan: edema stops the later watering the cucumber steer asked for; a soggy squeeze holds the zone', () => {
  const checkin = { date: DATE, gardenId: B, entries: [], problems: [{ code: 'edema' }], soil: [{ zoneId: 'zc', feel: 'soggy' }] };
  const w = F.weekPlan({ engine: withWater(ZONES_B()), gardenId: B, date: DATE, links: { [B]: { method: 'bag' } }, checkin, state: { leanByCrop: { pepper: 1, cucumber: -1 }, lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 }, levers: ['climate', 'water', 'feed'] });
  const zc = w.rows.water.find(z => z.unitId === 'zc');
  assert.deepStrictEqual([zc.lastRunHoursBeforeSunset, zc.soil.state, zc.call.why], [2, 'saturated', 'too-wet']);
  assert.ok(F.digest(w, {}).changes.some(c => c.what === 'hold'));
});
/** A week whose one move is Less fruit, as houseMove gives it. */
const LESS_FRUIT = { kind: 'move', lead: { crop: 'tomato', look: -1, dir: -1 }, first: { id: 'fewer', lever: 'hand', how: 'Leave 3 per new cluster, not 4.' }, looks: { tomato: -1 } };
t('crop work: clusters are thinned only where Less fruit is the week\'s move, in its own figure; damp air strips no leaves off a crop running to fruit; a job not done twice drops', () => {
  const week = { read: { crops: [{ crop: 'tomato' }, { crop: 'cucumber' }] }, move: LESS_FRUIT, flags: [{ code: 'keep-air-drier' }], problems: { tasks: [] } };
  assert.deepStrictEqual(F.cropWork(week, {}).map(j => `${j.id}:${j.crop}`), ['thinClusters:tomato', 'lowerLeaves:cucumber', 'suckers:tomato']);
  assert.strictEqual(F.cropWork(week, {})[0].how, 'Leave 3 per new cluster, not 4.');
  const waits = { ...week, move: { kind: 'watch', lead: null, first: null, looks: { tomato: -1 } } };
  assert.deepStrictEqual(F.cropWork(waits, {}).map(j => `${j.id}:${j.crop}`), ['lowerLeaves:cucumber', 'suckers:tomato'], 'a week told to wait thins nothing');
  const bal = { read: { crops: [{ crop: 'tomato' }] }, flags: [], problems: { tasks: [] } };
  assert.ok(F.cropWork(bal, { leafCount: { tomato: 22 }, lastAnswers: [{ id: 'lowerLeaves', crop: 'tomato', reply: 'not' }] }).find(j => j.id === 'lowerLeaves').again);
  assert.ok(!F.cropWork(bal, { leafCount: { tomato: 22 }, lastAnswers: [{ id: 'lowerLeaves', crop: 'tomato', reply: 'not', repeated: true }] }).some(j => j.id === 'lowerLeaves'));
});
t('one-tap answers go to the record; hand work that steers is noted for judging the week', () => {
  const a = F.answerWork([{ id: 'thinClusters', crop: 'tomato' }, { id: 'suckers', crop: 'tomato' }], { 'thinClusters:tomato': { reply: 'done' } }, '2027-05-14');
  assert.deepStrictEqual([a.steeredByHand.length, a.unanswered], [1, 1]);
});

// ── the walk ──
t('walk route: heated houses and the tunnel with a crop are full stops; open ground only where water or feed is set; towers and benches off', () => {
  const r = F.walkRoute(eng, DATE);
  const kinds = Object.fromEntries(r.stops.map(s => [s.gardenId, s.kind]));
  assert.deepStrictEqual([kinds[A], kinds[B], kinds['g-tunnel']], ['house', 'house', 'house']);
  assert.ok(!r.stops.some(s => s.kind === 'field'), 'no field has water or feed set on the made-up farm');
  assert.ok(!r.stops.some(s => /tower|tray/.test(s.gardenId)));
  const towerBeds = plan.beds.filter(b => b.gardenId === 'g-tower-line-a').map(b => b.id);
  assert.ok(!F.walkRoute(withWater({ zones: { zt: { id: 'zt', gardenId: 'g-tower-line-a', name: 'Towers', beds: towerBeds } } }), DATE).stops.some(s => s.gardenId === 'g-tower-line-a'), 'a tower line stays off the walk even with water set');
  const zoned = F.walkRoute(withWater({ zones: { zf: { id: 'zf', gardenId: 'g-north-field', name: 'North drip', beds: plan.beds.filter(b => b.gardenId === 'g-north-field').map(b => b.id) } } }), DATE);
  const north = zoned.stops.find(s => s.gardenId === 'g-north-field');
  assert.deepStrictEqual([north.kind, north.steps.join(' '), north.zones], ['field', 'soil feed tasks', ['zf']]);
  assert.ok(r.stops.find(s => s.gardenId === A).plants.every(p => p.crop === 'tomato' && p.plantings.length));
});
t('walk route lists what comes out at each stop within two weeks', () => {
  const b = F.walkRoute(eng, '2027-06-28').stops.find(s => s.gardenId === B);
  assert.ok(b.comingOut.some(c => c.crop === 'cucumber' && c.out === '2027-07-05'));
});
t('his own tasks: kept apart from the app\'s, ticked and un-ticked, overdue carried; ids never collide', () => {
  const a = F.farmerTask({ text: 'Fix the door latch on House B', gardenId: B, due: '2027-05-15', date: DATE });
  const b = F.farmerTask({ text: 'Order more clips', date: DATE });
  const old = F.farmerTask({ text: 'Patch the shade cloth', due: '2027-05-08', date: '2027-05-06' });
  assert.throws(() => F.farmerTask({ text: '  ', date: DATE }));
  assert.ok(a.id !== b.id && b.id !== old.id);
  assert.strictEqual(F.farmerTask({ text: 'x', date: DATE, uid: () => 'given' }).id, 'given');
  const ticked = F.tickTask(b, DATE);
  assert.strictEqual(F.tickTask(ticked, DATE).done, null);
  const wk = F.weekTasks({ farmer: [a, ticked, old], app: [{ text: 'Thin clusters' }], from: DATE, to: '2027-05-19' });
  assert.deepStrictEqual([wk.yours.map(x => x.text)[0], wk.overdue, wk.open, wk.suggested[0].source], ['Patch the shade cloth', 1, 2, 'app']);
});
t('walk summary: what each stop still lacks', () => {
  const route = { stops: [{ gardenId: A, name: 'House A', kind: 'house', steps: ['plants', 'soil', 'look', 'jobs', 'tasks'] }, { gardenId: 'f', name: 'Field', kind: 'field', steps: ['soil', 'feed', 'tasks'] }] };
  const s = F.walkSummary(route, { stops: { [A]: { plants: [1], soil: 'moist', look: [{ code: 'edema' }], jobs: {} }, f: { feed: 'ok' } }, tasks: [{ gardenId: A }] });
  assert.deepStrictEqual(s.stops.map(x => x.missing), [[], ['soil']]);
  assert.deepStrictEqual([s.complete, s.problems, s.tasks], [false, 1, 1]);
});

// ── the digest ──
t('digest: House A comes down to one sentence, a crop dot, one change and an approve; plain words for anyone', () => {
  const u = F.units(eng, A, DATE);
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: thinTomatoes(u) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  const d = F.digest(w, { night: w.rows.climate.night.target, day: w.rows.climate.day.target + 2 });
  assert.strictEqual(d.headline, 'Cooler days');
  assert.deepStrictEqual(d.changes.map(c => [c.what, c.from - c.to]), [['day', 2]]);
  assert.deepStrictEqual([d.status, d.approve, d.plant[0].word], ['act', true, 'running to fruit']);
  assert.deepStrictEqual(d.say, { plant: 'Your full-size tomatoes are putting too much into fruit', action: 'Cooler days: Vents open 2.5° sooner. Nights the same', why: 'Day and night closer together puts more into leaf and stem.' });
  assert.ok(d.jobs.length && !d.jobs.some(j => j.id === 'thinClusters') && d.jobs[0].replies.length === 4, 'no second move among the jobs');
});
t('digest: nothing to change says so; two missed walks say "can\'t tell" and offer nothing to approve', () => {
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, state: { lastCheckin: DATE }, forecast: { sun: 0.5 } });
  const d = F.digest(w, { night: w.rows.climate.night.target, day: w.rows.climate.day.target });
  assert.deepStrictEqual([d.headline, d.approve], ['On track: hold steady', false]);
  const stale = F.digest(F.weekPlan({ engine: eng, gardenId: A, date: DATE, state: { lastCheckin: '2027-04-20' }, forecast: { sun: 0.5 } }), {});
  assert.deepStrictEqual([stale.status, stale.approve], ['cant-tell', false]);
});
t('"did it work", for a week kept with a lever before moves were: the house moved the steered way by a quarter of the scale', () => {
  const prev = { intent: { lever: 'climate', lean: -1 }, read: { score: -0.6 } };
  assert.deepStrictEqual([F.answered(prev, { score: -0.2 }), F.answered(prev, { score: -0.5 })], [true, false]);
});

// ── what the screens show ──
t('season series: a thin-headed week\'s move is named; heads back to normal the next week reads as "it worked"', () => {
  const u = F.units(eng, A, DATE);
  const heads = mm => u.climate.occupants.filter(o => o.crop === 'tomato').map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, headMm: mm }));
  const w1 = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: heads(7.5) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  const w2 = F.weekPlan({ engine: eng, gardenId: A, date: '2027-05-20', checkin: { date: '2027-05-20', gardenId: A, entries: heads(11) }, state: w1.state, forecast: { sun: 0.5 } });
  const s = F.seasonSeries([{ week: w1 }, { week: w2, answers: [{ id: 'thinClusters', reply: 'done' }, { id: 'suckers', reply: 'not' }] }]);
  assert.deepStrictEqual(s.weeks.map(w => w.steer && [w.steer.id, w.steer.lever, w.steer.crop, w.steer.dir]), [['close', 'climate', 'tomato', -1], null]);
  assert.strictEqual(s.weeks[0].crops.tomato.balance, 'fruity');
  assert.strictEqual(s.weeks[1].answered, true);
  assert.deepStrictEqual(s.weeks[1].jobs, { done: 1, of: 2 });
  assert.deepStrictEqual([s.summary.walks, s.summary.worked], [2, 1]);
});
t('a house of peppers and cucumbers: a pace move is judged by the next walk; the screen is told no head was read', () => {
  const occ = F.units(eng, B, DATE).climate.occupants.filter(o => o.crop);
  const walk = (date, n) => ({ date, gardenId: B, entries: occ.map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, newClusters: n })) });
  const past = [walk('2027-04-29', 2), walk('2027-05-06', 2)];
  const w1 = F.weekPlan({ engine: eng, gardenId: B, date: DATE, checkin: walk(DATE, 0), checkins: past, forecast: { sun: 0.5 } });
  assert.deepStrictEqual([w1.move.first.id, w1.move.lead.pace], ['faster', 'slow']);
  const w2 = F.weekPlan({ engine: eng, gardenId: B, date: '2027-05-20', checkin: walk('2027-05-20', 2), checkins: past.concat(walk(DATE, 0)), state: w1.state, forecast: { sun: 0.5 } });
  assert.strictEqual(F.seasonSeries([{ week: w1 }, { week: w2 }]).weeks[1].answered, true);
  assert.deepStrictEqual(F.digest(w1).basis, { by: 'age-and-light', adviceOnly: true });
  assert.strictEqual(F.digest(F.weekPlan({ engine: eng, gardenId: A, date: DATE, state: { lastCheckin: DATE }, forecast: { sun: 0.5 } })).basis.adviceOnly, false);
});
t('house card: each row a status and a word; thin heads put plants and climate to act; late December asks about the empty house', () => {
  const u = F.units(eng, A, DATE);
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: thinTomatoes(u) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  const c = F.houseCard(w, { night: w.rows.climate.night.target, day: w.rows.climate.day.target + 2 });
  const row = k => c.rows.find(r => r.key === k);
  assert.deepStrictEqual(c.rows.map(r => r.key), ['plants', 'climate', 'water', 'feed', 'problems', 'lab', 'jobs', 'dayOut']);
  assert.deepStrictEqual([row('plants').status, row('climate').status], ['act', 'act']);
  assert.ok(/day [\d.]+ → [\d.]+ °F/.test(row('climate').word), row('climate').word);
  assert.strictEqual(row('water').word, 'zone not set');
  const late = F.houseCard(F.weekPlan({ engine: eng, gardenId: A, date: '2027-12-27', state: { lastCheckin: '2027-12-20' }, forecast: { sun: 0.3 } }));
  assert.deepStrictEqual([late.rows.find(r => r.key === 'dayOut').status, late.rows.find(r => r.key === 'dayOut').word], ['needs-you', 'empties 2028-01-01']);
});
t('section signals: on a walk Monday Tasks gets the walk row; Out rows only for houses and tunnels within the week; a crop left in is asked about', () => {
  const sig = F.sectionSignals(eng, '2027-06-28');
  assert.ok(sig.tasks.walk && sig.tasks.walk.houses >= 3, JSON.stringify(sig.tasks.walk));
  assert.ok(sig.tasks.out.some(o => o.gardenId === B && o.date === '2027-07-05'), JSON.stringify(sig.tasks.out));
  const envs = sig.tasks.out.map(o => eng.envOf(eng.bedOf(o.bedId)));
  assert.ok(envs.every(e => e === 'heated' || e === 'tunnel'), envs.join());
  assert.ok(sig.map.every(m => m.status === 'cant-tell'), 'no walk given: can\'t tell, never "fine"');
  assert.strictEqual(F.sectionSignals(eng, '2027-06-29').tasks.walk, null, 'Tuesday: no walk row');
  const later = F.sectionSignals(eng, '2027-07-12');
  assert.ok(later.looseEnds.minute.some(m => m.kind === 'still-in' && m.planned === '2027-07-05'));
});
t('section signals: a week to steer shows on the map, an emptying house reaches Loose ends; problems add up by variety for Seeds; the Timeline gets walks and days out', () => {
  const u = F.units(eng, A, DATE);
  const wA = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: thinTomatoes(u) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  const v = u.climate.occupants[0].varietyId;
  const walks = [{ date: '2027-05-06', gardenId: A, problems: [{ code: 'leafMold', varietyId: v }] }, { date: DATE, gardenId: A, problems: [{ code: 'leafMold', varietyId: v }, { code: 'edema' }] }];
  const sig = F.sectionSignals(eng, DATE, { weeks: { [A]: wA }, walks });
  assert.strictEqual(sig.map.find(m => m.gardenId === A).status, 'act');
  assert.deepStrictEqual([sig.seeds[0].varietyId, sig.seeds[0].code, sig.seeds[0].walks], [v, 'leafMold', 2]);
  assert.deepStrictEqual(sig.timeline.walks, ['2027-05-06', DATE]);
  assert.ok(sig.timeline.dayOut.length > 0 && sig.forecast.some(f => f.gardenId === A && f.lastOut === '2027-12-31'));
  const wEnd = F.weekPlan({ engine: eng, gardenId: A, date: '2027-12-27', state: { lastCheckin: '2027-12-20' }, forecast: { sun: 0.3 } });
  assert.ok(F.sectionSignals(eng, '2027-12-27', { weeks: { [A]: wEnd } }).looseEnds.needsYou.some(n => n.kind === 'house-empties'));
});

// ── crop water use per day (FAO-56), the advice season, the walk's time ──
t('FAO-56: extraterrestrial radiation matches the paper\'s Example 8 (20°S, 3 September: 32.2 MJ); Hargreaves needs both temperatures; cover scales the light', () => {
  assert.strictEqual(Number(F.extraterrestrial(-20, '2027-09-03').toFixed(1)), 32.2);
  assert.strictEqual(F.etoHargreaves({ date: '2027-07-05', tmaxF: 85 }), null);
  assert.strictEqual(F.etoHargreaves({ date: '2027-07-05', tmaxF: 60, tminF: 70 }), null, 'a low above the high is a bad reading');
  const out = F.etoHargreaves({ date: '2027-07-05', tmaxF: 85, tminF: 62 }), inside = F.etoHargreaves({ date: '2027-07-05', tmaxF: 85, tminF: 62, cover: F.COVER });
  assert.ok(out > 4 && out < 7, String(out));
  assert.ok(Math.abs(inside / out - F.COVER.transmission) < 0.02, `${inside} / ${out}`);
});
t('FAO-56 Kc follows the crop from the day it went in to its day out: initial, rising, mid-season, falling to the end value on the day out', () => {
  const k = d => F.kcOn('tomato', '2027-04-01', '2027-12-31', d);
  assert.strictEqual(k('2027-04-01'), F.KC.tomato.ini);
  assert.strictEqual(k('2027-09-01'), F.KC.tomato.mid);
  assert.strictEqual(k('2027-12-31'), F.KC.tomato.end);
  assert.ok(k('2027-05-20') > F.KC.tomato.ini && k('2027-05-20') < F.KC.tomato.mid);
  assert.deepStrictEqual([k('2027-05-01'), k('2027-06-10'), k('2027-12-06')], [F.KC.tomato.ini, F.KC.tomato.mid, F.KC.tomato.mid], 'young 30 days and full grown at 70, however long it stays');
  assert.strictEqual(F.kcOn('tomato', '2027-04-01', '2027-07-10', '2027-07-10'), F.KC.tomato.mid, 'pulled at its height it never falls');
  assert.ok(F.kcOn('tomato', '2027-04-01', '2027-10-01', '2027-09-25') < k('2027-09-25'), 'an earlier day out brings the late-season fall forward');
  assert.strictEqual(F.kcOn('basil', '2027-04-01', null, '2027-05-01'), null);
  const tall = d => F.kcOn('tomato', '2027-04-01', '2027-12-31', d, true);
  assert.deepStrictEqual([tall('2027-04-01'), tall('2027-09-01'), tall('2027-12-31')], [F.KC.tomato.ini, 1.2, F.KC.tomato.end], 'trained up, only the mid-season figure is another');
});
t('a zone\'s water use for the day comes from the crops standing in it, weighted by their ground; an empty bed gives none', () => {
  const beds = F.units(eng, A, DATE).climate.occupants.map(o => o.bedId);
  const e = F.etcDay(eng, [...new Set(beds)], DATE, { tmaxF: 82, tminF: 60 });
  assert.ok(e && e.kc >= F.KC.tomato.ini && e.kc <= F.KC.tomato.mid && e.etcIn > 0 && e.etcIn < 0.3, JSON.stringify(e));
  assert.strictEqual(F.etcDay(eng, [], DATE, { tmaxF: 82, tminF: 60 }), null);
});
t('Houses gets the week\'s air targets, never set points; the freeze guard is an early check of Houses\' own rule', () => {
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: thinTomatoes(F.units(eng, A, DATE)) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  const h = F.toHouses(w);
  assert.deepStrictEqual([h.night, h.day, h.move, h.to], [w.rows.climate.night.target, w.rows.climate.day.target, { id: 'close', night: 0, day: -3, days: null }, '2027-05-19']);
  assert.ok(h.range.day[0] <= h.day && h.day <= h.range.day[1] && h.limits.floor <= h.night && h.day <= h.limits.ceiling, JSON.stringify(h));
  assert.strictEqual(F.toHouses(F.weekPlan({ engine: eng, gardenId: A, date: '2027-01-05', forecast: {} })), null, 'an empty house: nothing to hand over');
  assert.strictEqual(F.freezeGuard('a', { nitsp1: 38 }, [{ mode: 'AUTO', offset: 2 }]), null, 'the winter guard in force (38, heat on 36) passes');
  assert.ok(F.freezeGuard('a', { nitsp1: 35 }, [{ mode: 'AUTO', offset: 2 }]), 'heat on at 33 in House A is refused');
  assert.ok(F.freezeGuard('glass', { nitsp1: 51 }, [{ mode: 'AUTO', offset: 2 }]), 'Glass GH heat start at 49 F is refused under the 50 F floor');
  assert.strictEqual(F.freezeGuard('glass', { nitsp1: 52 }, [{ mode: 'AUTO', offset: 2 }]), null, 'Glass GH heat start at 50 F is allowed');
  assert.ok(F.freezeGuard('glass', {}, [{ mode: 'AUTO', offset: 2 }]), 'empty set points have an unknown effective minimum and are refused');
  assert.ok(F.freezeGuard('glass', null, [{ mode: 'AUTO', offset: 2 }]), 'missing set object is refused');
  assert.ok(F.freezeGuard('glass', { nitsp1: 52 }, [{ mode: 'AUTO', offset: 2 }, { mode: 'AUTO', offset: NaN }]), 'AUTO heat stage with non-finite offset is refused');
  assert.ok(F.freezeGuard('glass', { daysp1: 60 }, [{ mode: 'AUTO', offset: 2 }], { difsp1: 40, daysp1: 40, nitsp1: 40 }), 'partial edit on Glass GH is checked against full effective settings (40 - 2 = 38 < 50)');
  assert.strictEqual(F.freezeGuard('glass', { nitsp1: 52 }, [{ mode: 'AUTO', offset: 2 }], { difsp1: 56, daysp1: 60, nitsp1: 40 }), null, 'partial edit bringing effective minimum to 50 F passes');
  assert.ok(F.freezeGuard('glass', { nitsp1: 51 }, [{ mode: 'AUTO', offset: 2 }], { difsp1: 56, daysp1: 60, nitsp1: 54 }), 'partial edit lowering effective heat start to 49 F is refused');
  assert.ok(F.freezeGuard('glass', { daysp1: 60 }, [{ mode: 'AUTO', offset: 2 }], { difsp1: 56, daysp1: 60 }), 'partial edit against incomplete current settings is refused');
  assert.ok(F.freezeGuard('b', { nitsp1: 60 }, [{ mode: 'OFF', offset: 2 }]), 'no heat stage in AUTO');
  assert.ok(F.freezeGuard('a', { nitsp1: 60 }, [{ mode: 'AUTO', offset: 2 }, { mode: 'AUTO', offset: 27 }]), 'the deepest AUTO offset counts');
});
t('the walk\'s time: budgeted from his own walks; over 20 min, pepper and cucumber cluster counts go first, then the look where nothing was seen; plants and soil are never cut', () => {
  const route = F.walkRoute(eng, '2027-06-28');
  const easy = F.walkBudget(route, { target: 60 });
  assert.ok(!easy.over && !easy.cut.length && easy.minutes > 5, JSON.stringify(easy));
  const tight = F.walkBudget(route, { target: 1, quiet: route.stops.map(s => s.gardenId) });
  assert.ok(tight.cut.length && tight.cut.every(c => c.step === 'pace' ? ['pepper', 'cucumber'].includes(c.crop) : c.step === 'look'), JSON.stringify(tight.cut));
  const firstLook = tight.cut.findIndex(c => c.step === 'look');
  assert.ok(firstLook === -1 || tight.cut.slice(0, firstLook).every(c => c.step === 'pace'), 'cluster counts go before any look');
  const slow = F.walkBudget(route, { target: 60, history: [180, 200, 220].map(s => ({ step: 'soil', seconds: s })) });
  assert.ok(slow.minutes > easy.minutes, 'three timed soil checks of 3+ min replace the starting minute');
});
t('section signals: a walked house with no move is ok and asks nothing; the controller\'s figures by house make a change', () => {
  const zoned = withWater({ zones: { za: { id: 'za', gardenId: A, name: 'Tomatoes', beds: [...new Set(F.units(eng, A, DATE).climate.occupants.map(o => o.bedId))] } } });
  const u = F.units(zoned, A, DATE);
  const w = F.weekPlan({ engine: zoned, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: u.climate.occupants.map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, headMm: 11 })) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  assert.strictEqual(w.move.kind, 'none');
  const sig = F.sectionSignals(zoned, DATE, { weeks: { [A]: w } });
  assert.strictEqual(sig.map.find(m => m.gardenId === A).status, 'ok');
  assert.ok(!sig.looseEnds.needsYou.some(n => n.gardenId === A), JSON.stringify(sig.looseEnds.needsYou));
  const held = { [A]: { night: w.rows.climate.night.target, day: w.rows.climate.day.target - 3 } };
  assert.strictEqual(F.sectionSignals(zoned, DATE, { weeks: { [A]: w }, current: held }).map.find(m => m.gardenId === A).status, 'act');
});
t('section signals carry the walk\'s budget', () => {
  const sig = F.sectionSignals(eng, '2027-06-28');
  assert.strictEqual(sig.tasks.walk.minutes, F.walkBudget(F.walkRoute(eng, '2027-06-28')).minutes);
});

// ── #450: bed growing media (soil | bag | container) and #309 probe states ──
t('House B beds 1–3 marked as grow bags: units() gives method bag, cucumber base last run is 2 h before sunset, a feed move turns the tank up, and leaching share applies', () => {
  const bBeds = new Set(['house-b-1', 'house-b-2', 'house-b-3']);
  const bagPlan = {
    ...plan,
    beds: plan.beds.map(b => (bBeds.has(b.id) ? { ...b, media: 'bag' } : b)),
    lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), ...ZONES_B() } },
  };
  const eBag = E.create(bagPlan, Lib);
  const eSoil = withWater(ZONES_B());
  const uBag = F.units(eBag, B, DATE);
  const uSoil = F.units(eSoil, B, DATE);
  assert.ok(uBag.climate.occupants.length >= 3);
  assert.ok(uBag.climate.occupants.every(o => o.method === 'bag'));
  assert.ok(uSoil.climate.occupants.every(o => o.method === 'soil'));
  const zcBag = uBag.zones.find(z => z.id === 'zc');
  const zcSoil = uSoil.zones.find(z => z.id === 'zc');
  assert.strictEqual(F.waterFor(zcBag, { sun: 0.5, lean: 0 }).lastRunHoursBeforeSunset, 2);
  assert.strictEqual(F.waterFor(zcSoil, { sun: 0.5, lean: 0 }).lastRunHoursBeforeSunset, 4);
  const wBag = F.weekPlan({
    engine: eBag,
    gardenId: B,
    date: DATE,
    state: { lastCheckin: '2027-05-06' },
    forecast: { sun: 0.5 },
  });
  assert.strictEqual(wBag.rows.feed[0].layers.lean, 0, 'no walk, no move: the tank stays where the crop\'s stage puts it');
  assert.strictEqual(wBag.rows.water.find(z => z.unitId === 'zc').lastRunHoursBeforeSunset, 2);
  const readySoil = F.soilWater({ id: 'zc', crop: 'cucumber', method: 'bag' }, [{ etcIn: 0.08 }], []);
  const callBag = F.irrigationCall({ id: 'zc', method: 'bag', inPerHour: 0.2 }, readySoil, { etcIn: 0.08 });
  const callSoil = F.irrigationCall({ id: 'zc', method: 'soil', inPerHour: 0.2 }, readySoil, { etcIn: 0.08 });
  assert.strictEqual(callBag.leach, F.SOIL_DEFAULTS.bag.leach);
  assert.strictEqual(callSoil.leach, 0);
  assert.ok(callBag.inches > callSoil.inches);
});
t('methodOf reads bed.media first (soil, bag, container), overrides bed.use and house link, and container beds work in weekPlan', () => {
  assert.strictEqual(F.methodOf({ media: 'bag', use: 'soil' }, { method: 'soil' }), 'bag');
  assert.strictEqual(F.methodOf({ media: 'soil', use: 'grow bags' }, { method: 'bag' }), 'soil');
  assert.strictEqual(F.methodOf({ media: 'container', use: 'grow bags' }, { method: 'bag' }), 'container');
  assert.strictEqual(F.methodOf({ id: 'b1' }, { method: 'bag' }), 'bag');
  assert.strictEqual(F.methodOf({ id: 'b1' }, { method: 'container' }), 'container');
  assert.strictEqual(F.methodOf({ id: 'c1', type: 'CT' }, { method: 'bag' }), 'bag');
  assert.strictEqual(F.methodOf({ id: 'c1', type: 'CT', media: 'container' }, { method: 'bag' }), 'container');
  assert.strictEqual(F.methodOf({ id: 'b1', use: 'containers' }, { method: 'bag' }), 'bag');
  assert.strictEqual(F.methodOf({ id: 'b1' }), 'soil');
  const bBeds = new Set(['house-b-1', 'house-b-2', 'house-b-3']);
  const cPlan = { ...plan, beds: plan.beds.map(b => (bBeds.has(b.id) ? { ...b, media: 'container' } : b)) };
  const eCon = E.create(cPlan, Lib);
  const uCon = F.units(eCon, B, DATE);
  assert.ok(uCon.climate.occupants.every(o => o.method === 'container'));
  const wCon = F.weekPlan({
    engine: eCon,
    gardenId: B,
    date: DATE,
    state: { lastCheckin: '2027-05-06' },
    forecast: { sun: 0.5 },
  });
  assert.strictEqual(wCon.move.kind, 'none');
  assert.strictEqual(wCon.rows.water[0].lastRunHoursBeforeSunset, 4);
});
t('probeState (#309 carried into #450): towers and benches carry no status; unprobed or ended beds say No probe; under 24 h says Learning; full day is ready', () => {
  assert.deepStrictEqual(F.PROBE_STATES, { none: null, 'no-probe': 'No probe', learning: 'Learning', ready: null });
  const tower = plan.beds.find(b => eng.isTower(b));
  const bench = plan.beds.find(b => eng.isRack(b));
  const crate = plan.beds.find(b => eng.isCt(b));
  const soilBed = { ...plan.beds.find(b => eng.isSoilBed(b)), media: 'bag' };
  assert.ok(tower && bench && crate && soilBed);
  assert.deepStrictEqual(F.probeState(tower, { id: 'p1', startAt: '2027-05-01T00:00:00Z', fullDays: 5 }, { eng }), { state: 'none', label: null, method: null, ready: false });
  assert.deepStrictEqual(F.probeState({ id: 't1', type: 'tower' }, { id: 'p1', startAt: '2027-05-01T00:00:00Z', fullDays: 5 }), { state: 'none', label: null, method: null, ready: false });
  assert.deepStrictEqual(F.probeState(bench, { id: 'p1', startAt: '2027-05-01T00:00:00Z', fullDays: 5 }, { eng }), { state: 'none', label: null, method: null, ready: false });
  assert.deepStrictEqual(F.probeState({ ...crate, media: 'container' }, null, { eng }), { state: 'no-probe', label: 'No probe', method: 'container', ready: false });
  assert.deepStrictEqual(F.probeState(crate, null, { eng, link: { method: 'bag' } }), { state: 'no-probe', label: 'No probe', method: 'bag', ready: false });
  assert.deepStrictEqual(F.probeState(soilBed, null, { eng }), { state: 'no-probe', label: 'No probe', method: 'bag', ready: false });
  assert.deepStrictEqual(F.probeState(soilBed, { placement: null }, { eng }), { state: 'no-probe', label: 'No probe', method: 'bag', ready: false });
  assert.deepStrictEqual(F.probeState(soilBed, { id: 'p1', startAt: '2027-05-01T08:00:00Z', endAt: '2027-05-10T08:00:00Z', fullDays: 5 }, { eng, asOf: '2027-05-12T08:00:00Z' }), { state: 'no-probe', label: 'No probe', method: 'bag', ready: false });
  assert.deepStrictEqual(F.probeState(soilBed, { id: 'p1', startAt: '2027-05-15T08:00:00Z', fullDays: 5 }, { eng, asOf: '2027-05-12T08:00:00Z' }), { state: 'no-probe', label: 'No probe', method: 'bag', ready: false });
  assert.deepStrictEqual(F.probeState(soilBed, { id: 'p1', startAt: '2027-05-12T08:00:00Z', readings: [] }, { eng }), { state: 'learning', label: 'Learning', method: 'bag', ready: false });
  const shortSpan = {
    id: 'p1',
    startAt: '2027-05-12T08:00:00Z',
    readings: ['2027-05-11T00:00:00Z', '2027-05-12T08:30:00Z', '2027-05-13T07:00:00Z'],
  };
  assert.deepStrictEqual(F.probeState(soilBed, shortSpan, { eng }), { state: 'learning', label: 'Learning', method: 'bag', ready: false });
  const fullSpan = {
    id: 'p1',
    startAt: '2027-05-12T08:00:00Z',
    readings: [{ observedAt: null, at: '2027-05-12T08:00:00Z' }, new Date('2027-05-13T08:00:00Z')],
    ratio: 0.85,
  };
  assert.deepStrictEqual(F.probeState(soilBed, fullSpan, { eng }), { state: 'ready', label: null, method: 'bag', ready: true, feel: 'moist' });
  assert.strictEqual(F.probeState(soilBed, { id: 'p1', startAt: '2027-05-12T08:00:00Z', days: ['2027-05-12'] }, { eng }).state, 'learning');
  assert.strictEqual(F.probeState(soilBed, { id: 'p1', startAt: '2027-05-12T08:00:00Z', days: ['2027-05-12', '2027-05-13'] }, { eng, asOf: '2027-05-13T04:00:00Z' }).state, 'learning');
  assert.strictEqual(F.probeState(soilBed, { id: 'p1', startAt: '2027-05-12T08:00:00Z', days: ['2027-05-12', '2027-05-13'] }, { eng }).state, 'ready');
});

// ── #481 step 1: daily FAO-56 Penman-Monteith and outdoor ETo chooser ──
const cToF = c => c * 9 / 5 + 32;
const mToFt = m => m / 0.3048;
const msToMph = ms => ms / 0.44704;
const kmhToMph = kmh => kmh / 1.609344;
const UCCLE_EX18 = {
  date: '2027-07-06',
  lat: 50 + 48 / 60,
  elevationFt: mToFt(100),
  tmaxF: cToF(21.5),
  tminF: cToF(12.3),
  rhMax: 84,
  rhMin: 63,
  windMph: kmhToMph(10),
  windHeightFt: mToFt(10),
  sunHours: 9.25,
};
const BANGKOK_EX17 = {
  date: '2027-04-15',
  lat: 13 + 44 / 60,
  elevationFt: mToFt(2),
  tmaxF: cToF(34.8),
  tminF: cToF(25.6),
  eaKpa: 2.85,
  windMph: msToMph(2),
  windHeightFt: mToFt(2),
  sunHours: 8.5,
  prevMonthMeanF: cToF(29.2),
};
const LYON_EX20 = {
  date: '2027-07-15',
  lat: 45 + 43 / 60,
  elevationFt: mToFt(200),
  tmaxF: cToF(26.6),
  tminF: cToF(14.8),
};

t('FAO-56 Example 18 (Uccle, 6 July): every step of daily Penman-Monteith matches the paper from US units (3.88 / 3.9 mm)', () => {
  const r = F.etoOutdoor(UCCLE_EX18);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.status, 'ok');
  assert.strictEqual(r.method, 'penman-monteith');
  assert.deepStrictEqual(r.missing, []);
  assert.deepStrictEqual(r.sources, { humidity: 'rh', wind: 'measured', light: 'sunHours' });
  const s = r.steps;
  assert.strictEqual(s.J, 187);
  assert.strictEqual(s.elevM, 100);
  assert.strictEqual(Number(s.pKpa.toFixed(1)), 100.1);
  assert.strictEqual(s.tmeanC, 16.9);
  assert.strictEqual(Number(s.delta.toFixed(3)), 0.122);
  assert.strictEqual(s.gamma, 0.0666);
  assert.strictEqual(s.u2Ms, 2.078);
  assert.strictEqual(s.radWeight, 0.518);
  assert.strictEqual(s.aeroWeight, 0.282);
  assert.strictEqual(s.eTmaxKpa, 2.564);
  assert.strictEqual(s.eTminKpa, 1.431);
  assert.strictEqual(s.esKpa, 1.997);
  assert.strictEqual(s.eaKpa, 1.409);
  assert.strictEqual(s.vpdKpa, 0.589);
  assert.strictEqual(s.raMj, 41.09);
  assert.strictEqual(Number(s.daylightHours.toFixed(1)), 16.1);
  assert.strictEqual(s.rsMj, 22.07);
  assert.strictEqual(s.rsoMj, 30.9);
  assert.strictEqual(Number(s.rsRatio.toFixed(2)), 0.71);
  assert.strictEqual(s.rnsMj, 17);
  assert.strictEqual(s.sigmaTmax4, 36.96);
  assert.strictEqual(s.sigmaTmin4, 32.56);
  assert.strictEqual(s.rnlMj, 3.71);
  assert.strictEqual(s.rnMj, 13.28);
  assert.strictEqual(s.gMj, 0);
  assert.strictEqual(s.radTermMm, 2.81);
  assert.strictEqual(s.aeroTermMm, 1.07);
  assert.strictEqual(r.etoMm, 3.88);
  assert.strictEqual(Number(r.etoMm.toFixed(1)), 3.9);
  assert.strictEqual(r.etoIn, 0.153);
  // Equivalent light inputs (W/m², MJ/m²/day, and mol/m²/day DLI) reproduce the same solar radiation and ETo
  const baseNoSun = { ...UCCLE_EX18, sunHours: undefined };
  const fromWm2 = F.etoOutdoor({ ...baseNoSun, solarWm2: 22.07205 / 0.0864 });
  const fromMj = F.etoOutdoor({ ...baseNoSun, solarMj: 22.07205 });
  const fromMol = F.etoOutdoor({ ...baseNoSun, lightMol: 22.07205 * 2.06 });
  assert.deepStrictEqual([fromWm2.etoMm, fromMj.etoMm, fromMol.etoMm], [3.88, 3.88, 3.88]);
  assert.deepStrictEqual([fromWm2.sources.light, fromMj.sources.light, fromMol.sources.light], ['solarWm2', 'solarMj', 'lightMol']);
  // Measured Rs slightly over Rso (but <= Ra) caps Rs/Rso at 1.0 per FAO-56 eq. 39
  const superClear = F.etoOutdoor({ ...baseNoSun, solarMj: 32 });
  assert.strictEqual(superClear.ok, true);
  assert.strictEqual(superClear.steps.rsRatio, 1);
});

t('FAO-56 Example 17 (Bangkok, April): every step matches the paper via vapour pressure or dew point (5.72 / 5.7 mm)', () => {
  const r = F.etoOutdoor(BANGKOK_EX17);
  assert.strictEqual(r.ok, true);
  assert.strictEqual(r.method, 'penman-monteith');
  assert.strictEqual(r.sources.humidity, 'ea');
  const s = r.steps;
  assert.strictEqual(s.J, 105);
  assert.strictEqual(s.elevM, 2);
  assert.strictEqual(s.tmeanC, 30.2);
  assert.strictEqual(Number(s.pKpa.toFixed(1)), 101.3);
  assert.strictEqual(Number(s.delta.toFixed(3)), 0.246);
  assert.strictEqual(s.gamma, 0.0673);
  assert.strictEqual(Number(s.gamma.toFixed(3)), 0.067);
  assert.strictEqual(s.u2Ms, 2);
  assert.strictEqual(s.radWeight, 0.685);
  assert.strictEqual(s.aeroWeight, 0.188);
  assert.strictEqual(Number(s.eTmaxKpa.toFixed(2)), 5.56);
  assert.strictEqual(Number(s.eTminKpa.toFixed(2)), 3.28);
  assert.strictEqual(Number(s.esKpa.toFixed(2)), 4.42);
  assert.strictEqual(s.eaKpa, 2.85);
  assert.strictEqual(Number(s.vpdKpa.toFixed(2)), 1.57);
  assert.strictEqual(s.raMj, 38.06);
  assert.strictEqual(s.daylightHours, 12.31);
  assert.strictEqual(s.rsMj, 22.65);
  assert.strictEqual(s.rsoMj, 28.54);
  assert.strictEqual(Number(s.rsRatio.toFixed(2)), 0.79);
  assert.strictEqual(s.rnsMj, 17.44);
  assert.strictEqual(s.sigmaTmax4, 44.1);
  assert.strictEqual(s.sigmaTmin4, 39.06);
  assert.strictEqual(s.rnlMj, 3.11);
  assert.strictEqual(s.rnMj, 14.33);
  assert.strictEqual(s.gMj, 0.14);
  assert.strictEqual(s.radTermMm, 3.97);
  assert.strictEqual(s.aeroTermMm, 1.75);
  assert.strictEqual(r.etoMm, 5.72);
  assert.strictEqual(Number(r.etoMm.toFixed(1)), 5.7);
  assert.strictEqual(r.etoIn, 0.225);
  // Dew point in °F corresponding to ea = 2.85 kPa reproduces Example 17 identically
  const ratio = Math.log(2.85 / 0.6108);
  const dewC = 237.3 * ratio / (17.27 - ratio);
  const byDew = F.etoOutdoor({ ...BANGKOK_EX17, eaKpa: undefined, dewPointF: cToF(dewC) });
  assert.strictEqual(byDew.ok, true);
  assert.strictEqual(byDew.sources.humidity, 'dewPoint');
  assert.strictEqual(byDew.steps.eaKpa, 2.85);
  assert.strictEqual(byDew.etoMm, 5.72);
  // Daily time step (G = 0 when prevMonthMeanF is omitted)
  const daily = F.etoOutdoor({ ...BANGKOK_EX17, prevMonthMeanF: undefined });
  assert.strictEqual(daily.steps.gMj, 0);
  assert.strictEqual(daily.etoMm, 5.76);
});

t('FAO-56 Example 20 (Near Lyon, July): missing-data Penman-Monteith matches every step (4.56 / 4.6 mm) and chooser falls back to Hargreaves (5.03 / 5.0 mm)', () => {
  const pm = F.etoPenmanMonteith(LYON_EX20, { estimateMissing: true });
  assert.strictEqual(pm.ok, true);
  assert.strictEqual(pm.method, 'penman-monteith-estimated');
  assert.deepStrictEqual(pm.missing, ['humidity', 'wind', 'light']);
  assert.deepStrictEqual(pm.estimated, ['humidity', 'wind', 'light']);
  const s = pm.steps;
  assert.strictEqual(s.J, 196);
  assert.strictEqual(s.elevM, 200);
  assert.strictEqual(s.tmeanC, 20.7);
  assert.strictEqual(Number(s.delta.toFixed(3)), 0.15);
  assert.strictEqual(s.gamma, 0.0658);
  assert.strictEqual(s.radWeight, 0.576);
  assert.strictEqual(s.aeroWeight, 0.252);
  assert.strictEqual(Number(s.eTmaxKpa.toFixed(2)), 3.48);
  assert.strictEqual(Number(s.eTminKpa.toFixed(2)), 1.68);
  assert.strictEqual(Number(s.esKpa.toFixed(2)), 2.58);
  assert.strictEqual(Number(s.eaKpa.toFixed(2)), 1.68);
  assert.strictEqual(Number(s.vpdKpa.toFixed(2)), 0.9);
  assert.strictEqual(s.u2Ms, 2);
  assert.strictEqual(s.raMj, 40.55);
  assert.strictEqual(s.rsMj, 22.29);
  assert.strictEqual(s.rsoMj, 30.58);
  assert.strictEqual(Number(s.rsRatio.toFixed(2)), 0.73);
  assert.strictEqual(s.rnsMj, 17.16);
  assert.strictEqual(s.sigmaTmax4, 39.59);
  assert.strictEqual(s.sigmaTmin4, 33.71);
  assert.strictEqual(s.rnlMj, 3.68);
  assert.strictEqual(s.rnMj, 13.48);
  assert.strictEqual(s.gMj, 0);
  assert.strictEqual(s.radTermMm, 3.17);
  assert.strictEqual(s.aeroTermMm, 1.39);
  assert.strictEqual(pm.etoMm, 4.56);
  assert.strictEqual(Number(pm.etoMm.toFixed(1)), 4.6);
  assert.strictEqual(pm.etoIn, 0.18);
  // Coastal kRs = 0.19 increases Rs and caps at Rso when temperature spread is extreme (FAO-56 eq. 50)
  const coastal = F.etoPenmanMonteith({ ...LYON_EX20, coastal: true }, { estimateMissing: true });
  assert.ok(coastal.steps.rsMj > pm.steps.rsMj);
  const wideSwing = F.etoPenmanMonteith({ ...LYON_EX20, tmaxF: cToF(40), tminF: cToF(10), coastal: true }, { estimateMissing: true });
  assert.strictEqual(wideSwing.steps.rsMj, wideSwing.steps.rsoMj);
  // Chooser without full readings falls back to Hargreaves (Example 20 notes Hargreaves predicts 5.0 mm/day)
  const chosen = F.etoOutdoor(LYON_EX20);
  assert.strictEqual(chosen.ok, true);
  assert.strictEqual(chosen.method, 'hargreaves');
  assert.deepStrictEqual(chosen.missing, ['humidity', 'wind', 'light']);
  assert.strictEqual(chosen.etoMm, 5.03);
  assert.strictEqual(Number(chosen.etoMm.toFixed(1)), 5);
  assert.strictEqual(chosen.etoIn, 0.198);
});

t('etoOutdoor names each missing reading when falling back to Hargreaves, and stops when date, latitude or temperature is missing', () => {
  const drop = (...keys) => {
    const copy = { ...UCCLE_EX18 };
    for (const k of keys) {
      delete copy[k];
    }
    return copy;
  };
  const noWind = F.etoOutdoor(drop('windMph'));
  assert.deepStrictEqual([noWind.ok, noWind.method, noWind.missing], [true, 'hargreaves', ['wind']]);
  const noHeight = F.etoOutdoor(drop('windHeightFt'));
  assert.deepStrictEqual([noHeight.ok, noHeight.method, noHeight.missing], [true, 'hargreaves', ['windHeight']]);
  const noRhMin = F.etoOutdoor(drop('rhMin'));
  assert.deepStrictEqual([noRhMin.ok, noRhMin.method, noRhMin.missing], [true, 'hargreaves', ['rhMin']]);
  const noRhMax = F.etoOutdoor(drop('rhMax'));
  assert.deepStrictEqual([noRhMax.ok, noRhMax.method, noRhMax.missing], [true, 'hargreaves', ['rhMax']]);
  const noHum = F.etoOutdoor(drop('rhMax', 'rhMin'));
  assert.deepStrictEqual([noHum.ok, noHum.method, noHum.missing], [true, 'hargreaves', ['humidity']]);
  const noLight = F.etoOutdoor(drop('sunHours'));
  assert.deepStrictEqual([noLight.ok, noLight.method, noLight.missing], [true, 'hargreaves', ['light']]);
  const noElev = F.etoOutdoor(drop('elevationFt'));
  assert.deepStrictEqual([noElev.ok, noElev.method, noElev.missing], [true, 'hargreaves', ['elevation']]);
  // Strict etoPenmanMonteith refuses missing readings when estimateMissing is not set
  const strictMissing = F.etoPenmanMonteith(drop('windMph'));
  assert.deepStrictEqual([strictMissing.ok, strictMissing.status, strictMissing.missing], [false, 'missing', ['wind']]);
  // Missing readings required even by Hargreaves stop cleanly
  for (const key of ['date', 'lat', 'tmaxF', 'tminF']) {
    const r = F.etoOutdoor(drop(key));
    assert.strictEqual(r.ok, false, key);
    assert.strictEqual(r.status, 'missing', key);
    assert.strictEqual(r.method, null, key);
    assert.strictEqual(r.etoMm, null, key);
    assert.ok(r.missing.includes(key), `${key}: ${JSON.stringify(r.missing)}`);
  }
  // Leap-year date is valid (J = 60 on Feb 29, 2028)
  const leap = F.etoOutdoor({ ...UCCLE_EX18, date: '2028-02-29', sunHours: 5 });
  assert.strictEqual(leap.ok, true);
  assert.strictEqual(leap.steps.J, 60);
});

t('etoOutdoor refuses readings that cannot be true instead of clamping or falling back to Hargreaves', () => {
  const badCases = [
    ['high below low', { ...UCCLE_EX18, tmaxF: 50, tminF: 60 }],
    ['temperature impossibly hot', { ...UCCLE_EX18, tmaxF: 180 }],
    ['temperature impossibly cold', { ...UCCLE_EX18, tminF: -150 }],
    ['RH over 100%', { ...UCCLE_EX18, rhMax: 105 }],
    ['RH zero', { ...UCCLE_EX18, rhMin: 0 }],
    ['RH negative', { ...UCCLE_EX18, rhMin: -5 }],
    ['RH max below min', { ...UCCLE_EX18, rhMax: 50, rhMin: 70 }],
    ['bad partial RH does not fall back to Hargreaves', { ...UCCLE_EX18, rhMax: 120, rhMin: undefined }],
    ['invalid reading beside missing wind does not fall back to Hargreaves', { ...UCCLE_EX18, windMph: undefined, rhMax: 120 }],
    ['invalid dew point beside missing light does not fall back to Hargreaves', { ...LYON_EX20, dewPointF: 90 }],
    ['dew point above daily high', { ...UCCLE_EX18, rhMax: undefined, rhMin: undefined, dewPointF: 75 }],
    ['dew point gives ea above es', { ...UCCLE_EX18, rhMax: undefined, rhMin: undefined, tmaxF: 70, tminF: 50, dewPointF: 65 }],
    ['actual vapour pressure above es', { ...UCCLE_EX18, rhMax: undefined, rhMin: undefined, eaKpa: 3 }],
    ['actual vapour pressure zero', { ...UCCLE_EX18, rhMax: undefined, rhMin: undefined, eaKpa: 0 }],
    ['negative wind speed', { ...UCCLE_EX18, windMph: -2 }],
    ['impossible wind speed', { ...UCCLE_EX18, windMph: 300 }],
    ['zero wind height', { ...UCCLE_EX18, windHeightFt: 0 }],
    ['wind height inside reference grass canopy', { ...UCCLE_EX18, windHeightFt: 0.5 }],
    ['negative sunshine hours', { ...UCCLE_EX18, sunHours: -0.5 }],
    ['sunshine hours above daylight hours', { ...UCCLE_EX18, sunHours: 17 }],
    ['negative solar irradiance', { ...UCCLE_EX18, sunHours: undefined, solarWm2: -5 }],
    ['solar irradiance above extraterrestrial Ra', { ...UCCLE_EX18, sunHours: undefined, solarWm2: 500 }],
    ['solar MJ above extraterrestrial Ra', { ...UCCLE_EX18, sunHours: undefined, solarMj: 45 }],
    ['daily light integral above extraterrestrial Ra', { ...UCCLE_EX18, sunHours: undefined, lightMol: 90 }],
    ['bad extra radiation field beside valid solarWm2', { ...UCCLE_EX18, solarWm2: 200, sunHours: 20 }],
    ['latitude above polar circle', { ...UCCLE_EX18, lat: 70 }],
    ['latitude beyond 90', { ...UCCLE_EX18, lat: -95 }],
    ['elevation below Earth land minimum', { ...UCCLE_EX18, elevationFt: -2000 }],
    ['elevation impossibly high', { ...UCCLE_EX18, elevationFt: 25000 }],
    ['non-leap Feb 29 date', { ...UCCLE_EX18, date: '2027-02-29' }],
    ['malformed date', { ...UCCLE_EX18, date: 'July 6' }],
    ['NaN wind speed', { ...UCCLE_EX18, windMph: NaN }],
    ['string temperature', { ...UCCLE_EX18, tmaxF: '80' }],
    ['null input', null],
  ];
  for (const [label, bad] of badCases) {
    const r = F.etoOutdoor(bad);
    assert.strictEqual(r.ok, false, label);
    assert.strictEqual(r.status, 'invalid', label);
    assert.strictEqual(r.method, null, label);
    assert.strictEqual(r.etoMm, null, label);
    assert.ok(Array.isArray(r.invalid) && r.invalid.length > 0, label);
  }
  // Valid physical zeros: calm wind (0 mph) and overcast (0 sun hours) are accepted, not refused
  const calmOvercast = F.etoOutdoor({ ...UCCLE_EX18, windMph: 0, sunHours: 0 });
  assert.strictEqual(calmOvercast.ok, true);
  assert.strictEqual(calmOvercast.method, 'penman-monteith');
  assert.strictEqual(calmOvercast.steps.u2Ms, 0);
  assert.ok(calmOvercast.etoMm > 0 && calmOvercast.etoMm < 3, String(calmOvercast.etoMm));
});

t('etoOutdoor and etoPenmanMonteith refuse houses and tunnels as not for a covered bed, and run on open-ground field beds', () => {
  const houseBed = plan.beds.find(b => eng.envOf(b) === 'heated');
  const tunnelBed = plan.beds.find(b => eng.envOf(b) === 'tunnel');
  const fieldBed = plan.beds.find(b => eng.envOf(b) === 'field');
  assert.ok(houseBed && tunnelBed && fieldBed);
  const coveredCalls = [
    F.etoOutdoor({ ...UCCLE_EX18, covered: true }),
    F.etoOutdoor({ ...UCCLE_EX18, cover: F.COVER }),
    F.etoOutdoor({ ...UCCLE_EX18, env: 'heated' }),
    F.etoOutdoor({ ...UCCLE_EX18, env: 'tunnel' }),
    F.etoOutdoor(UCCLE_EX18, { garden: { type: 'greenhouse' } }),
    F.etoOutdoor(UCCLE_EX18, { garden: { type: 'tunnel' } }),
    F.etoOutdoor(UCCLE_EX18, { eng, gardenId: A }),
    F.etoOutdoor(UCCLE_EX18, { eng, gardenId: 'g-tunnel' }),
    F.etoOutdoor(UCCLE_EX18, { eng, bedId: houseBed.id }),
    F.etoOutdoor(UCCLE_EX18, { eng, bed: tunnelBed }),
    F.etoOutdoor(LYON_EX20, { eng, gardenId: A }),
    F.etoOutdoor({ ...LYON_EX20, env: 'tunnel' }),
    F.etoPenmanMonteith(UCCLE_EX18, { eng, gardenId: A }),
    F.etoPenmanMonteith(LYON_EX20, { covered: true, estimateMissing: true }),
  ];
  for (const r of coveredCalls) {
    assert.strictEqual(r.ok, false, JSON.stringify(r));
    assert.strictEqual(r.status, 'covered', JSON.stringify(r));
    assert.strictEqual(r.method, null, JSON.stringify(r));
    assert.strictEqual(r.etoMm, null, JSON.stringify(r));
    assert.strictEqual(r.etoIn, null, JSON.stringify(r));
    assert.strictEqual(r.reason, 'not for a covered bed', JSON.stringify(r));
  }
  const openByBed = F.etoOutdoor(UCCLE_EX18, { eng, bedId: fieldBed.id });
  const openByGarden = F.etoOutdoor(UCCLE_EX18, { eng, gardenId: fieldBed.gardenId });
  const openByEnv = F.etoOutdoor(UCCLE_EX18, { env: 'field' });
  assert.deepStrictEqual([openByBed.ok, openByBed.method, openByBed.etoMm], [true, 'penman-monteith', 3.88]);
  assert.deepStrictEqual([openByGarden.ok, openByGarden.method, openByGarden.etoMm], [true, 'penman-monteith', 3.88]);
  assert.deepStrictEqual([openByEnv.ok, openByEnv.method, openByEnv.etoMm], [true, 'penman-monteith', 3.88]);
});

// ── #701: one move a house a week, ruled-out reasons, leachate rule, lands, sameValve and rests ──
const JUN21 = '2027-06-21';
const JUN28 = '2027-06-28';
const JUL01 = '2027-07-01';
const moveOcc = (e, g, date = JUN28) => F.units(e, g, date).climate.occupants.filter(o => F.moveCropOf(e, o));
const walkFor = (e, g, date, byCrop, more = {}) => {
  const entries = moveOcc(e, g, date).map(o => {
    const mc = F.moveCropOf(e, o);
    const cfg = byCrop[mc] || {};
    const row = { plantingId: o.plantingId, varietyId: o.varietyId };
    if (cfg.headScale !== undefined) {
      row.headScale = cfg.headScale;
    }
    if (cfg.headMm !== undefined) {
      row.headMm = cfg.headMm;
    }
    if (cfg.signs) {
      row.signs = cfg.signs;
    }
    if (cfg.fruitSet !== undefined) {
      row.fruitSet = cfg.fruitSet;
    }
    return row;
  });
  return { id: `${g}|${date}`, date, gardenId: g, entries, soil: [], problems: [], ...more };
};
const bedsOfMoveCrop = (e, g, crop, date = JUN28) => [...new Set(moveOcc(e, g, date).filter(o => F.moveCropOf(e, o) === crop).map(o => o.bedId))];

t('houseMove case 1: a crop speaks only on two signs the same week or the same side two walks running; first week slightly bullish is watch', () => {
  const fullBeds = bedsOfMoveCrop(eng, A, 'tomato', JUN28);
  const cherryBeds = bedsOfMoveCrop(eng, A, 'cherry', JUN28);
  assert.ok(fullBeds.length > cherryBeds.length && cherryBeds.length >= 1, 'House A holds more full-size tomato beds than cherry beds');

  // First week slightly bullish, no second sign -> watch, no move
  const w1 = walkFor(eng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const mWatch = F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: w1 });
  assert.strictEqual(mWatch.kind, 'watch');
  assert.strictEqual(mWatch.lead, null);
  assert.strictEqual(mWatch.first, null);
  assert.deepStrictEqual(mWatch.ways, []);
  assert.deepStrictEqual(mWatch.off, [{ crop: 'tomato', look: 1, dir: 1, needsSigns: true }]);
  assert.deepStrictEqual(mWatch.rests, ['walkBalance']);

  // Cluster suckers (shoot) were set ~45 days earlier and never count alone
  const wShootOnly = walkFor(eng, A, JUN28, { tomato: { headScale: 1, signs: ['shoot'] }, cherry: { headScale: 0 } });
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: wShootOnly }).kind, 'watch');
  assert.strictEqual(F.asks('tomato', 2, ['shoot'], 0, null).speaks, false);

  // Slightly bullish needs 2 counting signs (or caliper gauge); strong bullish (+2) needs 1 counting sign
  const wOneSign = walkFor(eng, A, JUN28, { tomato: { headScale: 1, signs: ['curl'] }, cherry: { headScale: 0 } });
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: wOneSign }).kind, 'watch');
  const wTwoSigns = walkFor(eng, A, JUN28, { tomato: { headScale: 1, signs: ['curl', 'pale'] }, cherry: { headScale: 0 } });
  const mTwoSigns = F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: wTwoSigns });
  assert.strictEqual(mTwoSigns.kind, 'move');
  assert.deepStrictEqual(mTwoSigns.lead, { crop: 'tomato', look: 1, dir: 1 });
  const wStrongOne = walkFor(eng, A, JUN28, { tomato: { headScale: 2, signs: ['curl'] }, cherry: { headScale: 0 } });
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: wStrongOne }).kind, 'move');
  const wStrongNone = walkFor(eng, A, JUN28, { tomato: { headScale: 2 }, cherry: { headScale: 0 } });
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: wStrongNone }).kind, 'watch');

  // Vermont stem caliper gauge: >12 mm leafy, <8 mm lean (12 and 8 exact do not trigger)
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 1, headMm: 12 }, cherry: { headScale: 0 } }) }).kind, 'watch');
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 1, headMm: 12.5 }, cherry: { headScale: 0 } }) }).kind, 'move');
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: walkFor(eng, A, JUN28, { tomato: { headScale: -1, headMm: 8 }, cherry: { headScale: 0 } }) }).kind, 'watch');
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: walkFor(eng, A, JUN28, { tomato: { headScale: -1, headMm: 7.5 }, cherry: { headScale: 0 } }) }).kind, 'move');

  // Peppers and cucumbers have their own signs, never the tomato's; readPlant leaves unmeasured crops at balance: null
  const pepEntry = moveOcc(eng, B, JUN28).find(o => F.moveCropOf(eng, o) === 'pepper');
  const cukeEntry = moveOcc(eng, B, JUN28).find(o => F.moveCropOf(eng, o) === 'cucumber');
  const pepRead = F.readPlant({ plantingId: pepEntry.plantingId, headScale: 2 }, [], F.profileOf('pepper'));
  const cukeRead = F.readPlant({ plantingId: cukeEntry.plantingId, headScale: 2 }, [], F.profileOf('cucumber'));
  assert.strictEqual(pepRead.balance, null);
  assert.strictEqual(pepRead.basis, 'not measured');
  assert.strictEqual(cukeRead.balance, null);
  assert.strictEqual(cukeRead.basis, 'not measured');
  assert.deepStrictEqual(F.asks('pepper', 2, ['curl', 'pale'], 0, 15), { speaks: false, dir: 1, again: false, now: 0, gauge: false });
  const wPep1 = walkFor(eng, B, JUN28, { pepper: { headScale: 2, signs: ['curl', 'pale'] }, cucumber: { headScale: 0 } });
  const mPep1 = F.houseMove({ engine: eng, gardenId: B, date: JUN28, checkin: wPep1 });
  assert.strictEqual(mPep1.kind, 'watch');
  assert.strictEqual(mPep1.off[0].needsSigns, false);
  const wPepPrev = walkFor(eng, B, JUN21, { pepper: { headScale: 1 }, cucumber: { headScale: 0 } });
  const mPep2 = F.houseMove({ engine: eng, gardenId: B, date: JUN28, checkin: wPep1, checkins: [wPepPrev] });
  assert.strictEqual(mPep2.kind, 'move');
  assert.deepStrictEqual(mPep2.lead, { crop: 'pepper', look: 2, dir: 1 });

  // Balanced walk -> none; problem-only mid-week entry between week 1 and week 2 does not mask week 1's look; >14 days resets
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 0 }, cherry: { headScale: 0 } }) }).kind, 'none');
  const wPrevTom = walkFor(eng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const midProblem = { date: '2027-06-23', gardenId: A, entries: [], problems: [{ code: 'leafRoll' }] };
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: w1, checkins: [wPrevTom, midProblem] }).kind, 'move');
  const tooOld = walkFor(eng, A, '2027-06-07', { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  assert.strictEqual(F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: w1, checkins: [tooOld] }).kind, 'watch');

  // Farmcore's eyeBias corrects eye-scale readings inside houseMove too
  const biasedHistory = moveOcc(eng, A, JUN28).filter(o => F.moveCropOf(eng, o) === 'tomato').flatMap(o => [
    { varietyId: o.varietyId, headMm: 11, headScale: 1 },
    { varietyId: o.varietyId, headMm: 11, headScale: 1 },
    { varietyId: o.varietyId, headMm: 11, headScale: 1 }
  ]);
  const mBiased = F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: w1, history: biasedHistory });
  assert.strictEqual(mBiased.kind, 'none');
  // where a corrected eye still leads to a move, the move says so
  const strong = walkFor(eng, A, JUN28, { tomato: { headScale: 2, signs: ['curl', 'pale'] }, cherry: { headScale: 0 } });
  const corrected = F.weekPlan({ engine: eng, gardenId: A, date: JUN28, checkin: strong, history: biasedHistory, state: { lastCheckin: JUN21 }, forecast: { sun: 0.5 } });
  assert.deepStrictEqual(corrected.move.lead, { crop: 'tomato', look: 1, dir: 1, eye: { bias: 1, pairs: 3 } });
  assert.match(F.digest(corrected).say.plant, /3 stem checks/);
});

t('houseMove case 2 and expected example: second week bullish at 82 F picks Warmer days; at 86 F rules it out and picks Drier beds in canonical order', () => {
  const allABeds = bedsOfMoveCrop(eng, A, 'tomato', JUN28).concat(bedsOfMoveCrop(eng, A, 'cherry', JUN28));
  const sharedEng = withWater({ zones: { 'z-ha-1': { id: 'z-ha-1', gardenId: A, name: 'Greenhouse #2 zone 1', beds: allABeds } } });
  const prev = walkFor(sharedEng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const curr = walkFor(sharedEng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const weekForecast = {
    days: [
      { date: '2027-06-28', light: 'mixed', highF: 78 },
      { date: '2027-06-29', light: 'dull', highF: 74 },
      { date: '2027-06-30', light: 'mixed', highF: 80 },
      { date: JUL01, light: 'bright', highF: 84 }
    ]
  };

  // At 82 F: first way is climate "Warmer days"
  const cool = F.houseMove({ engine: sharedEng, gardenId: A, date: JUN28, checkin: curr, checkins: [prev], houseAir: { highF: 82 }, forecast: weekForecast });
  assert.strictEqual(cool.kind, 'move');
  assert.deepStrictEqual(cool.lead, { crop: 'tomato', look: 1, dir: 1 });
  assert.strictEqual(cool.first.id, 'days');
  assert.strictEqual(cool.first.lever, 'climate');
  assert.strictEqual(cool.first.label, 'Warmer days');
  assert.strictEqual(cool.first.ruledOut, '');
  assert.deepStrictEqual(cool.first.lands, { where: 'climate' });

  // At 86 F, beds 82% full, no fruit problems: expected example from #701 + 11:15 am amendment
  const hotInput = {
    engine: sharedEng,
    gardenId: A,
    date: JUN28,
    checkin: curr,
    checkins: [prev],
    houseAir: { highF: 86 },
    soilMeter: { 'z-ha-1': { pctFull: 82, ready: true } },
    forecast: weekForecast
  };
  const hot = F.houseMove(hotInput);
  assert.strictEqual(hot.kind, 'move');
  assert.deepStrictEqual(hot.lead, { crop: 'tomato', look: 1, dir: 1 });
  assert.deepStrictEqual(hot.ways.map(w => w.id), ['days', 'drier', 'more', 'leaf', 'feed']);
  assert.ok(/86/.test(hot.ways[0].ruledOut), hot.ways[0].ruledOut);
  assert.deepStrictEqual(hot.ways[0].alsoReaches, ['cherry']);
  assert.deepStrictEqual(hot.ways[0].sameValve, []);
  assert.strictEqual(hot.first.id, 'drier');
  assert.strictEqual(hot.first.lever, 'water');
  assert.strictEqual(hot.first.label, 'Drier beds');
  assert.strictEqual(hot.first.ruledOut, '');
  assert.strictEqual(hot.first.slow, false);
  assert.deepStrictEqual(hot.first.sameValve, ['cherry']);
  assert.deepStrictEqual(hot.first.alsoReaches, ['cherry']);
  assert.deepStrictEqual(hot.first.lands, { where: 'water', zoneId: 'z-ha-1', days: [JUL01] });
  assert.strictEqual(hot.ways[2].how, 'Leave 6 per new cluster, not 5. Leave cherry clusters whole.');
  assert.strictEqual(hot.ways[2].slow, true);
  assert.deepStrictEqual(hot.ways[2].lands, { where: 'todo' });
  assert.strictEqual(hot.ways[3].id, 'leaf');
  assert.strictEqual(hot.ways[3].slow, false);
  assert.deepStrictEqual(hot.ways[3].lands, { where: 'todo' });
  assert.strictEqual(hot.ways[4].id, 'feed');
  assert.strictEqual(hot.ways[4].slow, true);
  assert.deepStrictEqual(hot.ways[4].alsoReaches, ['cherry']);
  assert.deepStrictEqual(hot.ways[4].lands, { where: 'tank' });
  for (const key of ['forecast', 'houseAir', 'cropStage', 'dripFlow', 'soilMeter', 'walkBalance', 'pastMoves']) {
    assert.ok(hot.rests.includes(key), `missing ${key} in ${JSON.stringify(hot.rests)}`);
  }
  // weekPlan(...).move matches standalone houseMove(...)
  assert.deepStrictEqual(F.weekPlan(hotInput).move, hot);

  // Tomato lean in a dull warm week: speed fault -> cool day and night first; bright week rules out cooler
  const prevLean = walkFor(eng, A, JUN21, { tomato: { headScale: -1 }, cherry: { headScale: 0 } });
  const currLean = walkFor(eng, A, JUN28, { tomato: { headScale: -1 }, cherry: { headScale: 0 } });
  const dullLean = F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: currLean, checkins: [prevLean], houseAir: { light: 'dull', highF: 78 } });
  assert.strictEqual(dullLean.first.id, 'cooler');
  const brightLean = F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: currLean, checkins: [prevLean], houseAir: { light: 'bright', highF: 78 } });
  assert.ok(brightLean.ways[0].ruledOut.length > 0 && brightLean.first.id === 'close');
});

t('houseMove case 3: blossom-end rot or split fruit rules out both water ways', () => {
  const prevBull = walkFor(eng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const prevLean = walkFor(eng, A, JUN21, { tomato: { headScale: -1 }, cherry: { headScale: 0 } });
  for (const code of ['blossomEndRot', 'cracking', 'ber', 'split']) {
    const bull = F.houseMove({
      engine: eng,
      gardenId: A,
      date: JUN28,
      checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } }, { problems: [{ code }] }),
      checkins: [prevBull],
      houseAir: { highF: 86 }
    });
    const drier = bull.ways.find(w => w.id === 'drier');
    assert.ok(/blossom-end rot or split fruit/i.test(drier.ruledOut), `${code} drier: ${drier.ruledOut}`);
    assert.strictEqual(bull.first.id, 'more', `${code} skips drier to more`);

    const lean = F.houseMove({
      engine: eng,
      gardenId: A,
      date: JUN28,
      checkin: walkFor(eng, A, JUN28, { tomato: { headScale: -1 }, cherry: { headScale: 0 } }, { problems: [{ code }] }),
      checkins: [prevLean],
      houseAir: { light: 'bright', highF: 78 }
    });
    const fuller = lean.ways.find(w => w.id === 'fuller');
    assert.ok(/blossom-end rot or split fruit/i.test(fuller.ruledOut), `${code} fuller: ${fuller.ruledOut}`);
  }
  // Peppers also keep water steering off when BER is found
  const pepPrev = walkFor(eng, B, JUN21, { pepper: { headScale: 1 }, cucumber: { headScale: 0 } });
  const pepBer = F.houseMove({
    engine: eng,
    gardenId: B,
    date: JUN28,
    checkin: walkFor(eng, B, JUN28, { pepper: { headScale: 1 }, cucumber: { headScale: 0 } }, { problems: [{ code: 'blossomEndRot' }] }),
    checkins: [pepPrev]
  });
  assert.ok(/blossom-end rot or split fruit/i.test(pepBer.ways.find(w => w.id === 'bagdry').ruledOut));
});

t('houseMove case 4: cherry rules out More fruit and Less fruit; blossom drop rules out More fruit', () => {
  const chPrevBull = walkFor(eng, A, JUN21, { tomato: { headScale: 0 }, cherry: { headScale: 1 } });
  const chBull = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 0 }, cherry: { headScale: 1 } }),
    checkins: [chPrevBull]
  });
  assert.deepStrictEqual(chBull.lead, { crop: 'cherry', look: 1, dir: 1 });
  assert.ok(/cherry clusters/i.test(chBull.ways.find(w => w.id === 'more').ruledOut));

  const chPrevLean = walkFor(eng, A, JUN21, { tomato: { headScale: 0 }, cherry: { headScale: -1 } });
  const chLean = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 0 }, cherry: { headScale: -1 } }),
    checkins: [chPrevLean]
  });
  assert.deepStrictEqual(chLean.lead, { crop: 'cherry', look: -1, dir: -1 });
  assert.ok(/cherry clusters/i.test(chLean.ways.find(w => w.id === 'fewer').ruledOut));

  // Blossom drop rules out More fruit on full-size tomato
  const fullPrev = walkFor(eng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  for (const extra of [{ problems: [{ code: 'drop' }] }, { problems: [{ code: 'blossomDrop' }] }]) {
    const m = F.houseMove({
      engine: eng,
      gardenId: A,
      date: JUN28,
      checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } }, extra),
      checkins: [fullPrev]
    });
    assert.ok(/blossoms are dropping/i.test(m.ways.find(w => w.id === 'more').ruledOut));
    assert.ok(m.rests.includes('fruitLoad'));
  }
});

t('houseMove case 5 and sameValve: opposite-leaning crops rule out air and shared tanks; separate valves stay while a shared valve rules out water', () => {
  const fullBeds = bedsOfMoveCrop(eng, A, 'tomato', JUN28);
  const cherryBeds = bedsOfMoveCrop(eng, A, 'cherry', JUN28);
  const sepEng = withWater({
    zones: {
      'z-full': { id: 'z-full', gardenId: A, name: 'Full size', beds: fullBeds },
      'z-cherry': { id: 'z-cherry', gardenId: A, name: 'Cherry', beds: cherryBeds }
    }
  });
  const sharedEng = withWater({
    zones: {
      'z-all': { id: 'z-all', gardenId: A, name: 'House A zone 1', beds: fullBeds.concat(cherryBeds) }
    }
  });

  // Full size lean, cherry bullish (separate valves): climate out, water & hand stay
  const sepLean = F.houseMove({
    engine: sepEng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(sepEng, A, JUN28, { tomato: { headScale: -1 }, cherry: { headScale: 1 } }),
    checkins: [walkFor(sepEng, A, JUN21, { tomato: { headScale: -1 }, cherry: { headScale: 1 } })],
    houseAir: { light: 'dull', highF: 76 }
  });
  assert.strictEqual(sepLean.kind, 'move');
  assert.deepStrictEqual(sepLean.lead, { crop: 'tomato', look: -1, dir: -1 });
  assert.ok(/cherry tomatoes further off/i.test(sepLean.ways.find(w => w.id === 'cooler').ruledOut));
  assert.ok(/cherry tomatoes further off/i.test(sepLean.ways.find(w => w.id === 'close').ruledOut));
  assert.strictEqual(sepLean.ways.find(w => w.id === 'fewer').ruledOut, '');
  assert.strictEqual(sepLean.ways.find(w => w.id === 'fuller').ruledOut, '');
  assert.deepStrictEqual(sepLean.ways.find(w => w.id === 'fuller').sameValve, []);
  assert.strictEqual(sepLean.first.id, 'fewer');

  // Full size bullish, cherry lean (separate valves): climate and shared feed tanks out; water and hand stay
  const sepBull = F.houseMove({
    engine: sepEng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(sepEng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: -1 } }),
    checkins: [walkFor(sepEng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: -1 } })],
    houseAir: { highF: 80 }
  });
  assert.ok(/cherry tomatoes further off/i.test(sepBull.ways.find(w => w.id === 'days').ruledOut));
  assert.ok(/cherry tomatoes further off/i.test(sepBull.ways.find(w => w.id === 'feed').ruledOut));
  assert.strictEqual(sepBull.ways.find(w => w.id === 'drier').ruledOut, '');
  assert.strictEqual(sepBull.ways.find(w => w.id === 'more').ruledOut, '');
  assert.strictEqual(sepBull.ways.find(w => w.id === 'leaf').ruledOut, '');
  assert.strictEqual(sepBull.first.id, 'drier');

  // Same clash on ONE SHARED valve (House A zone 1): water way is ruled out too, with sameValve naming cherry
  const sharedBull = F.houseMove({
    engine: sharedEng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(sharedEng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: -1 } }),
    checkins: [walkFor(sharedEng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: -1 } })],
    houseAir: { highF: 80 }
  });
  const sharedDrier = sharedBull.ways.find(w => w.id === 'drier');
  assert.deepStrictEqual(sharedDrier.sameValve, ['cherry']);
  assert.deepStrictEqual(sharedDrier.alsoReaches, ['cherry']);
  assert.ok(/cherry tomatoes further off/i.test(sharedDrier.ruledOut));
  assert.strictEqual(sharedBull.first.id, 'more');

  // Without configured real zones, proposed zone never populates sameValve/zoneId or falsely rules out Drier beds
  const unzonedBull = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: -1 } }),
    checkins: [walkFor(eng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: -1 } })],
    houseAir: { highF: 80 }
  });
  const unzonedDrier = unzonedBull.ways.find(w => w.id === 'drier');
  assert.deepStrictEqual(unzonedDrier.sameValve, []);
  assert.strictEqual(unzonedDrier.lands.zoneId, null);
  assert.strictEqual(unzonedDrier.ruledOut, '');
  assert.strictEqual(unzonedBull.first.id, 'drier');

  // House B shared air: pepper bullish (2nd week) while cucumber lean (1st week) rules out climate (Warmer nights); separate valves keep Drier bags
  const hbSep = withWater(ZONES_B());
  const hbClash = F.houseMove({
    engine: hbSep,
    gardenId: B,
    date: JUN28,
    checkin: walkFor(hbSep, B, JUN28, { pepper: { headScale: 1 }, cucumber: { headScale: -1 } }),
    checkins: [walkFor(hbSep, B, JUN21, { pepper: { headScale: 1 }, cucumber: { headScale: 0 } })]
  });
  assert.deepStrictEqual(hbClash.lead, { crop: 'pepper', look: 1, dir: 1 });
  assert.ok(/cucumbers further off/i.test(hbClash.ways.find(w => w.id === 'nights').ruledOut));
  assert.strictEqual(hbClash.first.id, 'bagdry');
  assert.deepStrictEqual(hbClash.first.sameValve, []);
});

t('houseMove case 6: when every way is ruled out, kind is stuck with every reason and no made-up move', () => {
  // Cherry lean on a bright hot week with blossom-end rot: cooler (bright), close (86 F), fewer (cherry), fuller (BER) all out
  const stuckA = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 0 }, cherry: { headScale: -1 } }, { problems: [{ code: 'blossomEndRot' }] }),
    checkins: [walkFor(eng, A, JUN21, { tomato: { headScale: 0 }, cherry: { headScale: -1 } })],
    houseAir: { light: 'bright', highF: 86 }
  });
  assert.strictEqual(stuckA.kind, 'stuck');
  assert.strictEqual(stuckA.first, null);
  assert.deepStrictEqual(stuckA.lead, { crop: 'cherry', look: -1, dir: -1 });
  assert.strictEqual(stuckA.ways.length, 4);
  assert.ok(stuckA.ways.every(w => typeof w.ruledOut === 'string' && w.ruledOut.length > 0), JSON.stringify(stuckA.ways));

  // House B pepper bullish (2nd week) with cucumber lean (air clash) + salty drain (bagdry ruled out) -> stuck
  const stuckB = F.houseMove({
    engine: withWater(ZONES_B()),
    gardenId: B,
    date: JUN28,
    checkin: walkFor(eng, B, JUN28, { pepper: { headScale: 1 }, cucumber: { headScale: -1 } }, { drain: { pepper: { inOz: 16, outOz: 3, ec: 4.5 } } }),
    checkins: [walkFor(eng, B, JUN21, { pepper: { headScale: 1 }, cucumber: { headScale: 0 } })]
  });
  assert.strictEqual(stuckB.kind, 'stuck');
  assert.strictEqual(stuckB.first, null);
  assert.deepStrictEqual(stuckB.lead, { crop: 'pepper', look: 1, dir: 1 });
  assert.ok(stuckB.ways.every(w => w.ruledOut.length > 0));
});

t('houseMove case 7: one crop leads, the one asking, most beds first, stronger look breaks bed-count ties', () => {
  // Both asking in House A: full size (3 beds, look +1) beats cherry (1 bed, look +2)
  const bothA = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 2 } }),
    checkins: [walkFor(eng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 2 } })]
  });
  assert.strictEqual(bothA.kind, 'move');
  assert.deepStrictEqual(bothA.lead, { crop: 'tomato', look: 1, dir: 1 });

  // Only cherry asks (full size is first-week watch): cherry leads
  const cherryOnly = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 1 } }),
    checkins: [walkFor(eng, A, JUN21, { tomato: { headScale: 0 }, cherry: { headScale: 1 } })]
  });
  assert.strictEqual(cherryOnly.kind, 'move');
  assert.deepStrictEqual(cherryOnly.lead, { crop: 'cherry', look: 1, dir: 1 });

  // House B tie on bed count (1 bed cucumber, 1 bed pepper): stronger look (-2 vs +1) breaks the tie
  const tieB = F.houseMove({
    engine: eng,
    gardenId: B,
    date: JUN28,
    checkin: walkFor(eng, B, JUN28, { cucumber: { headScale: -2 }, pepper: { headScale: 1 } }),
    checkins: [walkFor(eng, B, JUN21, { cucumber: { headScale: -1 }, pepper: { headScale: 1 } })]
  });
  assert.strictEqual(tieB.kind, 'move');
  assert.deepStrictEqual(tieB.lead, { crop: 'cucumber', look: -2, dir: -1 });
  assert.strictEqual(tieB.first.id, 'small');
  assert.deepStrictEqual(tieB.first.lands, { where: 'todo' });
});

t('leach case 8: drain share (10 to 20%) decides first, EC speaks when share is right or too much and salty; a salty bag never gets less water', () => {
  // Cucumber band [2.0, 2.8], Pepper band [3.5, 4.0] read from js/waterfeed.js
  // 1. Under 10% drained: always more water, regardless of EC (high, low, in band, null)
  for (const ecVal of [null, 1.5, 2.4, 3.5]) {
    const r = F.leach('cucumber', { inOz: 16, outOz: 1, ec: ecVal });
    assert.deepStrictEqual([r.pct, r.at, r.waterDeltaMin, r.word], [6, -1, 1, 'Too little']);
    assert.ok(Array.isArray(r.job) && /1 minute longer/.test(r.job[0]));
  }
  // 2. Over 20% drained, not salty (null, low, in band): less water
  for (const ecVal of [null, 1.5, 2.8]) {
    const r = F.leach('cuke', { in: 16, out: 4, ec: ecVal });
    assert.deepStrictEqual([r.crop, r.pct, r.at, r.waterDeltaMin, r.word], ['cucumber', 25, 1, -1, 'Too much']);
    assert.ok(/1 minute less/.test(r.job[0]));
  }
  // 3. Over 20% drained AND salty: NEVER less water (waterDeltaMin === 0), check feed strength
  const cukeSaltyHigh = F.leach('cucumber', { inOz: 16, outOz: 4, ec: 3.2 });
  assert.deepStrictEqual([cukeSaltyHigh.pct, cukeSaltyHigh.at, cukeSaltyHigh.salt, cukeSaltyHigh.waterDeltaMin, cukeSaltyHigh.word], [25, 1, 1, 0, 'Too much, and salty']);
  assert.ok(/feed strength/i.test(cukeSaltyHigh.job[0]));
  const pepSaltyHigh = F.leach('pepper', { inOz: 16, outOz: 5, ec: 4.4 });
  assert.deepStrictEqual([pepSaltyHigh.pct, pepSaltyHigh.at, pepSaltyHigh.salt, pepSaltyHigh.waterDeltaMin, pepSaltyHigh.word], [31, 1, 1, 0, 'Too much, and salty']);

  // 4. Right share (10 to 20%, inclusive boundaries) + salty -> rinse
  const pepRightSalty = F.leach('pepper', { inOz: 10, outOz: 1, ec: 4.3 });
  assert.deepStrictEqual([pepRightSalty.pct, pepRightSalty.at, pepRightSalty.salt, pepRightSalty.waterDeltaMin, pepRightSalty.word], [10, 0, 1, 0, 'Right, but salty']);
  assert.ok(/rinse/i.test(pepRightSalty.job[0]));

  // 5. Right share + weak EC -> check feed
  const pepRightWeak = F.leach('pepper', { inOz: 10, outOz: 2, ec: 3.1 });
  assert.deepStrictEqual([pepRightWeak.pct, pepRightWeak.at, pepRightWeak.salt, pepRightWeak.waterDeltaMin, pepRightWeak.word], [20, 0, -1, 0, 'Right, but weak']);
  assert.ok(/feed strength/i.test(pepRightWeak.job[0]));

  // 6. Right share + in band (or null EC) -> Right, no job
  const rightOk = F.leach('pepper', { inOz: 16, outOz: 2, ec: 3.8 });
  assert.deepStrictEqual([rightOk.pct, rightOk.at, rightOk.salt, rightOk.waterDeltaMin, rightOk.word, rightOk.job], [13, 0, 0, 0, 'Right', null]);
  assert.strictEqual(F.leach('cucumber', { inOz: 16, outOz: 2 }).word, 'Right');

  // Custom cropTargets override from book respected; invalid inputs return null
  const custom = F.leach('cucumber', { inOz: 16, outOz: 2, ec: 3.0 }, { book: { cropTargets: { cucumber_grow_bags: { rootMin: 2.0, rootMax: 3.2 } } } });
  assert.strictEqual(custom.word, 'Right');
  assert.strictEqual(F.leach('cucumber', null), null);
  assert.strictEqual(F.leach('cucumber', { inOz: 0, outOz: 0 }), null);
  assert.strictEqual(F.leach('cucumber', { inOz: 10, outOz: 12 }), null);
  assert.strictEqual(F.leach('tomato', { inOz: 16, outOz: 2 }), null);
});

t('houseMove amendment: all 14 engine inputs and their precedence (hand > meter > account, stepped-out meter ignored, EC never cuts water, leaf/sap changes tank only)', () => {
  assert.strictEqual(F.ENGINE_INPUTS.length, 14);
  const fullBeds = bedsOfMoveCrop(eng, A, 'tomato', JUN28);
  const cherryBeds = bedsOfMoveCrop(eng, A, 'cherry', JUN28);
  const zoned = withWater({
    zones: {
      'z-full': { id: 'z-full', gardenId: A, name: 'Full size', beds: fullBeds },
      'z-cherry': { id: 'z-cherry', gardenId: A, name: 'Cherry', beds: cherryBeds }
    },
    dosatrons: { d1: { id: 'd1', name: 'House A feed', ratio: 100, ec: 2.2, tanks: { a: { gallons: 5 } } } },
    fedBy: { [`garden:${A}`]: 'd1' }
  });
  const prev = walkFor(zoned, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const base = {
    engine: zoned,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(zoned, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } }),
    checkins: [prev],
    houseAir: { highF: 86 }
  };

  // Grower's hand beats the soil meter both ways
  const handMoistWins = F.houseMove({
    ...base,
    checkin: walkFor(zoned, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } }, { soil: [{ zoneId: 'z-full', feel: 'moist' }] }),
    soilMeter: { 'z-full': { pctFull: 45, ready: true } }
  });
  assert.strictEqual(handMoistWins.first.id, 'drier');
  assert.ok(handMoistWins.rests.includes('walkSoilDrain') && !handMoistWins.rests.includes('soilMeter'));

  const handDryWins = F.houseMove({
    ...base,
    checkin: walkFor(zoned, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } }, { soil: [{ zoneId: 'z-full', feel: 'dry' }] }),
    soilMeter: { 'z-full': { pctFull: 85, ready: true } }
  });
  assert.ok(/dry soil/i.test(handDryWins.ways.find(w => w.id === 'drier').ruledOut));
  assert.strictEqual(handDryWins.first.id, 'more');

  // Stepped-out or unready soil meter is ignored; ready meter beats worked-out account
  const steppedOut = F.houseMove({
    ...base,
    soilMeter: { 'z-full': { pctFull: 40, steppedOut: true } }
  });
  assert.strictEqual(steppedOut.first.id, 'drier');
  assert.ok(!steppedOut.rests.includes('soilMeter'));

  const readyMeter = F.houseMove({
    ...base,
    soilMeter: { 'z-full': { pctFull: 50, dryLine: 60, ready: true } },
    pastWater: { pctFull: 85 }
  });
  assert.ok(/soil meter/i.test(readyMeter.ways.find(w => w.id === 'drier').ruledOut));
  assert.ok(readyMeter.rests.includes('soilMeter') && !readyMeter.rests.includes('pastWater'));

  // With no hand and no meter, pastWater decides soil state (and never claims a soil meter)
  const accountDry = F.houseMove({
    ...base,
    pastWater: { state: 'dry' }
  });
  const acctReason = accountDry.ways.find(w => w.id === 'drier').ruledOut;
  assert.ok(/past water/i.test(acctReason) && !/soil meter/i.test(acctReason), acctReason);
  assert.ok(accountDry.rests.includes('pastWater'));

  // Squeeze with zoneId: null on cherry bed never leaks onto full-size tomatoes
  const cherrySqueeze = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(eng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } }, { soil: [{ zoneId: null, bedId: cherryBeds[0], feel: 'dry' }] }),
    checkins: [walkFor(eng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } })],
    houseAir: { highF: 86 }
  });
  assert.strictEqual(cherrySqueeze.first.id, 'drier');

  // Confirmed SME soil test with high EC never cuts water and rules out Stronger feed; unconfirmed PDF does not
  const unreadSme = F.houseMove({
    ...base,
    evidence: { sme: [{ date: '2027-06-25', ec: 5.0, status: 'read' }] }
  });
  assert.strictEqual(unreadSme.first.id, 'drier');
  assert.ok(!unreadSme.rests.includes('soilTest'));

  const highSme = F.houseMove({
    ...base,
    evidence: { sme: [{ date: '2027-06-25', ec: 5.0, status: 'confirmed' }] }
  });
  assert.ok(/EC is high/i.test(highSme.ways.find(w => w.id === 'drier').ruledOut));
  assert.ok(/EC is already high/i.test(highSme.ways.find(w => w.id === 'feed').ruledOut));
  assert.ok(highSme.rests.includes('soilTest') && highSme.rests.includes('ec'));

  // Leaf/sap test with high N changes the next tank (rules out Stronger feed), NEVER cuts or blocks water
  const highNLeaf = F.houseMove({
    ...base,
    evidence: { tissue: { date: '2027-06-25', values: { N: 6.2 }, status: 'confirmed' }, ranges: { N: [3.5, 5.0] } }
  });
  assert.strictEqual(highNLeaf.first.id, 'drier', 'leaf/sap test never blocks this week water move');
  assert.ok(/nitrogen is already high/i.test(highNLeaf.ways.find(w => w.id === 'feed').ruledOut));
  assert.ok(highNLeaf.rests.includes('leafSapTest') && highNLeaf.rests.includes('tankStrength'));

  // Tank strength already at crop band ceiling rules out Stronger feed; custom keep changes More fruit wording
  const atMaxTank = F.houseMove({
    ...base,
    tankStrength: { ec: 3.0, maxEc: 3.0 },
    fruitLoad: { keep: 4 }
  });
  assert.ok(/top of the crop band/i.test(atMaxTank.ways.find(w => w.id === 'feed').ruledOut));
  assert.strictEqual(atMaxTank.ways.find(w => w.id === 'more').how, 'Leave 5 per new cluster, not 4. Leave cherry clusters whole.');
  assert.ok(atMaxTank.rests.includes('tankStrength') && atMaxTank.rests.includes('fruitLoad'));

  // Topped crop rules out cluster moves; no harvest prediction fields exist anywhere on the result
  const topped = F.houseMove({
    ...base,
    workDone: ['topPlants:tomato']
  });
  assert.ok(/topped/i.test(topped.ways.find(w => w.id === 'more').ruledOut));
  assert.strictEqual('harvest' in topped, false);
  assert.strictEqual('yield' in topped, false);
});

t('weekPlan House B: the slider alone moves the house, by the nights only, and a first week moves nothing', () => {
  const prevB = walkFor(eng, B, '2027-05-06', { pepper: { headScale: 2 }, cucumber: { headScale: 2 } });
  const currB = walkFor(eng, B, DATE, { pepper: { headScale: 2 }, cucumber: { headScale: 2 } });
  const wPrev = F.weekPlan({ engine: eng, gardenId: B, date: '2027-05-06', checkin: prevB, forecast: { sun: 0.5 } });
  const wCurr = F.weekPlan({ engine: eng, gardenId: B, date: DATE, checkin: currB, checkins: [prevB], state: wPrev.state, forecast: { sun: 0.5 } });
  assert.deepStrictEqual([wPrev.mode, wPrev.move.kind, wPrev.rows.climate.step], ['follow', 'watch', null]);
  assert.deepStrictEqual([wCurr.mode, wCurr.move.first.id, wCurr.rows.climate.night.layers.move, wCurr.rows.climate.day.layers.move], ['lean', 'nights', 3, 0]);
  // the cucumbers' own night limit of 65° stands under the peppers' cooler nights: the days alone come down, and the words say so
  const lean = date => walkFor(eng, B, date, { pepper: { headScale: -1 }, cucumber: { headScale: 0 } });
  const cool = F.weekPlan({ engine: eng, gardenId: B, date: DATE, checkin: lean(DATE), checkins: [lean('2027-05-06')], forecast: { sun: 0 } });
  assert.deepStrictEqual([cool.move.first.how, cool.rows.climate.night.target], ['Days 3° lower. The nights are at their limit.', 65]);
});
t('crops that pull apart: the air is left alone, one crop\'s own valve moves and the other\'s does not', () => {
  const e = withWater(ZONES_B());
  const looks = { pepper: { headScale: 1 }, cucumber: { headScale: -1 } };
  const w = F.weekPlan({ engine: e, gardenId: B, date: DATE, checkin: walkFor(e, B, DATE, looks), checkins: [walkFor(e, B, '2027-05-06', looks)], forecast: { sun: 0.5 } });
  assert.deepStrictEqual([w.move.lead.crop, w.move.first.lever, w.rows.climate.step], ['cucumber', 'hand', null]);
  assert.ok(w.rows.water.every(z => z.timing.lean === 0), 'a hand move leaves the water');
  assert.ok(w.flags.some(f => f.code === 'crops-disagree'));
  // with the cucumbers read on this walk only, the peppers' turn: the nights would push the cucumbers off, their own valve does not
  const p = F.weekPlan({ engine: e, gardenId: B, date: DATE, checkin: walkFor(e, B, DATE, looks), checkins: [walkFor(e, B, '2027-05-06', { pepper: { headScale: 1 }, cucumber: { headScale: 0 } })], forecast: { sun: 0.5 } });
  assert.deepStrictEqual([p.move.first.id, p.move.first.lands.zoneId, p.rows.climate.step], ['bagdry', 'zp', null]);
  assert.deepStrictEqual(p.rows.water.map(z => [z.unitId, z.lastRunHoursBeforeSunset]), [['zp', 5], ['zc', 4]]);
});
t('digest: a move names the crop it is for and no other; a missed walk holds none over; a pace names the crop that is off its pace', () => {
  const crops = ['peppers', 'cucumbers'];
  const named = d => crops.filter(crop => d.say.plant.includes(crop));
  const looks = (pepper, cucumber) => ({ pepper: { headScale: pepper }, cucumber: { headScale: cucumber } });
  const weekOf = more => F.weekPlan({ engine: eng, gardenId: B, date: DATE, checkins: [walkFor(eng, B, '2027-05-06', looks(2, 0))], state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 }, ...more });
  const moved = F.digest(weekOf({ checkin: walkFor(eng, B, DATE, looks(2, 0)) }));
  assert.deepStrictEqual([moved.headline, named(moved), moved.basis], ['Warmer nights', ['peppers'], { by: 'eye', adviceOnly: false }]);
  // a probe that swings says nothing about plants the grower has read by eye: the summary still names the move Climate carries out
  const swings = weekOf({ checkin: walkFor(eng, B, DATE, looks(2, 0)), evidence: { sme: [], probe: 2, calibration: { factor: 1, unstable: true } } });
  assert.ok(swings.flags.some(f => f.code === 'probe-unstable') && swings.rows.climate.step);
  assert.deepStrictEqual([F.digest(swings).headline, F.digest(swings).approve], ['Warmer nights', true]);
  // nor about new clusters the grower has counted
  const counted = n => ({ gardenId: B, entries: F.units(eng, B, DATE).climate.occupants.filter(o => o.crop).map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, newClusters: n })) });
  const slow = weekOf({ checkin: { date: DATE, ...counted(0) }, checkins: ['2027-04-29', '2027-05-06'].map(date => ({ date, ...counted(4) })), evidence: { sme: [], probe: 2, calibration: { factor: 1, unstable: true } } });
  assert.deepStrictEqual([slow.move.first.id, F.digest(slow).headline, F.digest(slow).approve], ['faster', 'Warmer, day and night', true]);
  const missed = F.digest(weekOf({ date: '2027-05-14' }));
  assert.deepStrictEqual([missed.headline, missed.say.plant, missed.approve], ['On track: hold steady', 'No farm walk this week', false]);

  const plants = ['pepper', 'cucumber'].map(crop => F.units(eng, B, DATE).climate.occupants.find(o => o.crop === crop));
  const entries = clusters => plants.map((o, i) => ({ plantingId: o.plantingId, varietyId: o.varietyId, newClusters: clusters[i] }));
  const checkins = ['2027-04-22', '2027-04-29'].map(date => ({ date, gardenId: B, entries: entries([4, 4]) }));
  const paced = clusters => {
    const w = weekOf({ checkins, checkin: { date: DATE, gardenId: B, entries: entries(clusters) } });
    return [w.move.first && w.move.first.id, named(F.digest(w))];
  };
  assert.deepStrictEqual([paced([0, 4]), paced([4, 0]), paced([8, 4]), paced([4, 8]), paced([4, 4])],
    [['faster', ['peppers']], ['faster', ['cucumbers']], ['slower', ['peppers']], ['slower', ['cucumbers']], [null, []]]);
});
t('a move no controller here can carry out goes to To do: water with no zone set up, and feed with no known tank', () => {
  const looks = { tomato: { headScale: 1 }, cherry: { headScale: 0 } };
  const base = { engine: eng, gardenId: A, date: JUN28, checkin: walkFor(eng, A, JUN28, looks), checkins: ['2027-06-07', '2027-06-14', JUN21].map(d => walkFor(eng, A, d, looks)), houseAir: { highF: 90 }, forecast: { sun: 0.5 } };
  const dry = F.weekPlan(base);
  assert.deepStrictEqual([dry.move.first.id, dry.move.first.lands.zoneId, dry.tasks.filter(x => x.kind === 'move').map(x => x.id)], ['drier', null, ['drier']]);
  assert.ok(dry.rows.water.every(z => !z.timing.lean), 'no row leans that no zone carries out');
  const kept = ['drier', 'leaf', 'more'].map(id => ({ date: '2027-06-07', id, crop: 'tomato', dir: 1 }));
  const feed = F.weekPlan({ ...base, pastMoves: kept });
  assert.deepStrictEqual([feed.move.first.id, feed.tasks.filter(x => x.kind === 'fill').map(x => x.text)], ['feed', ['Stronger feed: One step up at the next fill.']]);
  assert.strictEqual(F.digest(feed).approve, true);
});
t('stems are set against his slider by the variety\'s own normal, not one figure for every tomato; the band stands in until it is known', () => {
  const tom = moveOcc(eng, A, JUN28).filter(o => F.moveCropOf(eng, o) === 'tomato');
  const past = mm => ['2027-05-31', '2027-06-07'].flatMap(date => tom.map(o => ({ date, varietyId: o.varietyId, headMm: mm })));
  const read = (look, headMm, more) => F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: walkFor(eng, A, JUN28, { tomato: { headScale: look, headMm }, cherry: { headScale: 0 } }), ...more });
  const thick = { history: past(12.8) };
  assert.deepStrictEqual([read(0, 12.8, thick).kind, read(0, 12.8).disagree.map(x => x.stems)], ['none', ['thick']]);
  assert.deepStrictEqual(read(1, 12.8, thick).disagree.map(x => x.stems), ['normal'], 'its everyday stem is no sign of Lush');
  const again = { ...thick, checkins: [walkFor(eng, A, JUN21, { tomato: { headScale: -1 }, cherry: { headScale: 0 } })] };
  assert.deepStrictEqual([read(-1, 11.5, again).kind, read(-1, 11.5, again).lead.dir], ['move', -1], 'thin for it: a second Lean week still moves');
});
t('every change the summary offers for approval can be kept, a move by hand and a water move with no zone too', () => {
  const Log = req('advicelog.js');
  const walks = looks => ({ checkin: walkFor(eng, A, JUN28, looks), checkins: [walkFor(eng, A, JUN21, looks)], forecast: { sun: 0.5 } });
  const lush = { tomato: { headScale: 1 }, cherry: { headScale: 0 } }, lean = { tomato: { headScale: -1 }, cherry: { headScale: 0 } };
  for (const [id, more] of [['drier', { ...walks(lush), houseAir: { highF: 90 } }], ['fewer', { ...walks(lean), houseAir: { highF: 90 } }], ['days', walks(lush)]]) {
    const w = F.weekPlan({ engine: eng, gardenId: A, date: JUN28, ...more });
    const { changes, approve } = F.digest(w);
    assert.deepStrictEqual([w.move.first.id, approve, changes.length > 0], [id, true, true]);
    for (const c of changes) {
      const book = Log.answerChange(Log.propose({}, A, JUN28, c), A, JUN28, { ...c, fate: 'approved' });
      assert.deepStrictEqual(Object.values(Object.values(book.weeks)[0].changes).map(Log.fateOf), ['approved']);
    }
  }
});
t('what a kept move did: the next walk judges a quick one and the second a slow one; no walk in two weeks, or another crop since, says nothing', () => {
  const walks = looks => looks.map(([date, look]) => walkFor(eng, A, date, { tomato: { headScale: look }, cherry: { headScale: 0 } }));
  const judge = (id, looks, more) => { const [m] = F.judgeMoves(eng, A, [{ date: '2027-06-07', id, crop: 'tomato', dir: 1 }], walks(looks), more); return [m.answered, m.out]; };
  assert.deepStrictEqual(judge('days', [['2027-06-07', 1], ['2027-06-14', 1]]), [false, true]);
  assert.deepStrictEqual(judge('days', [['2027-06-07', 2], ['2027-06-14', 1]]), [true, false], 'nearer Balanced is an answer');
  assert.deepStrictEqual(judge('days', [['2027-06-07', 1], ['2027-06-14', 1], [JUN21, 0], [JUN28, 1]]), [false, false], 'Balanced since: free to be tried again');
  assert.deepStrictEqual(judge('days', [['2027-06-07', 1]]), [null, false]);
  assert.deepStrictEqual(judge('days', [['2027-06-07', 1], [JUN28, 1]]), [null, false]);
  assert.deepStrictEqual(judge('more', [['2027-06-07', 1], ['2027-06-14', 1]]), [null, false]);
  assert.deepStrictEqual(judge('more', [['2027-06-07', 1], ['2027-06-14', 1], [JUN21, 1]]), [false, true]);
  assert.deepStrictEqual(judge('days', [['2027-06-07', 1], ['2027-06-14', 1]], { now: [] }), [false, false], 'those plants are gone');
});
t('an outdoor forecast never stands for the house\'s own high: a figure with no day rules nothing out, and sooner vents are never held for heat', () => {
  const prevBull = walkFor(eng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const currBull = walkFor(eng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });

  // Outdoor forecast with highF: 86 (farmweek.houseWeek shape) and no houseAir must not fire hotHouseReason
  const wpOutdoor = F.weekPlan({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: currBull,
    checkins: [prevBull],
    forecast: { sun: 0.8, highF: 86, dewRisk: false }
  });
  assert.strictEqual(wpOutdoor.move.kind, 'move');
  assert.strictEqual(wpOutdoor.move.ways[0].id, 'days');
  assert.strictEqual(wpOutdoor.move.ways[0].ruledOut, '');
  assert.strictEqual(wpOutdoor.move.first.id, 'days');
  assert.ok(wpOutdoor.move.rests.includes('forecast'));
  assert.ok(!wpOutdoor.move.rests.includes('houseAir'));

  // Outdoor forecast with only high (no sun/light/days) neither fires hotHouseReason nor claims forecast decided the move
  const mHighOnly = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: currBull,
    checkins: [prevBull],
    forecast: { high: 90 }
  });
  assert.strictEqual(mHighOnly.ways[0].ruledOut, '');
  assert.strictEqual(mHighOnly.first.id, 'days');
  assert.ok(!mHighOnly.rests.includes('houseAir'));
  assert.ok(!mHighOnly.rests.includes('forecast'));

  // Heat forecast by day holds later vents by its own reason, and is never said of the house
  const hotDaysForecast = {
    days: [
      { date: JUN28, light: 'mixed', highF: 90 },
      { date: JUL01, light: 'bright', highF: 92 }
    ]
  };
  const mDaysOnly = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: currBull,
    checkins: [prevBull],
    forecast: hotDaysForecast
  });
  assert.strictEqual(mDaysOnly.ways[0].ruledOut, '92° is forecast on Thursday.');
  assert.strictEqual(mDaysOnly.first.id, 'drier');
  assert.deepStrictEqual(mDaysOnly.ways.find(w => w.id === 'drier').lands.days, [JUL01]);
  assert.ok(mDaysOnly.rests.includes('forecast'));
  assert.ok(!mDaysOnly.rests.includes('houseAir'));

  // Lean tomato: outdoor forecast supplies light (rules out cooler when bright, picks cooler when dull), never hotHouseReason for close
  const prevLean = walkFor(eng, A, JUN21, { tomato: { headScale: -1 }, cherry: { headScale: 0 } });
  const currLean = walkFor(eng, A, JUN28, { tomato: { headScale: -1 }, cherry: { headScale: 0 } });
  const mBrightHotOutdoor = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: currLean,
    checkins: [prevLean],
    forecast: { sun: 0.8, highF: 90, days: [{ date: JUL01, light: 'bright', highF: 92 }] }
  });
  assert.ok(mBrightHotOutdoor.ways.find(w => w.id === 'cooler').ruledOut.length > 0);
  assert.strictEqual(mBrightHotOutdoor.ways.find(w => w.id === 'close').ruledOut, '');
  assert.strictEqual(mBrightHotOutdoor.first.id, 'close');
  const mDullHotOutdoor = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: currLean,
    checkins: [prevLean],
    forecast: { sun: 0.2, highF: 90 }
  });
  assert.strictEqual(mDullHotOutdoor.first.id, 'cooler');

  // Lean cucumber: a high with no day to it never rules out Warmer days (wide)
  const mCukeOutdoor = F.houseMove({
    engine: eng,
    gardenId: B,
    date: JUN28,
    checkin: walkFor(eng, B, JUN28, { cucumber: { headScale: -1 }, pepper: { headScale: 0 } }),
    checkins: [walkFor(eng, B, JUN21, { cucumber: { headScale: -1 }, pepper: { headScale: 0 } })],
    forecast: { highF: 92 }
  });
  assert.strictEqual(mCukeOutdoor.ways.find(w => w.id === 'wide').ruledOut, '');

  // House's own reading (houseAir.highF or houseAir.high) still fires hotHouseReason even when outdoor forecast is cool
  for (const houseAir of [{ highF: 86 }, { high: 86 }]) {
    const mHouseHot = F.houseMove({
      engine: eng,
      gardenId: A,
      date: JUN28,
      checkin: currBull,
      checkins: [prevBull],
      houseAir,
      forecast: { sun: 0.8, highF: 72 }
    });
    assert.ok(/86/.test(mHouseHot.ways[0].ruledOut), mHouseHot.ways[0].ruledOut);
    assert.strictEqual(mHouseHot.first.id, 'drier');
    assert.ok(mHouseHot.rests.includes('houseAir'));
    assert.ok(mHouseHot.rests.includes('forecast'));
  }
});

/* A house is never cooler by day than the air outside, so vents that open later cannot steer it while the days ahead reach its limit. */
const tomatoWalks = (look, dates) => dates.map(d => walkFor(eng, A, d, { tomato: { headScale: look, headMm: look > 0 ? 13 : undefined }, cherry: { headScale: 0 } }));
const heatMove = (highs, more = {}) => {
  const [last, now] = tomatoWalks(1, [JUN21, JUN28]);
  return F.houseMove({ engine: eng, gardenId: A, date: JUN28, checkin: now, checkins: [last], houseAir: { highF: 82 },
    ...(highs ? { forecast: { sun: 0.5, days: Object.entries(highs).map(([date, highF]) => ({ date, light: 'mixed', highF })) } } : {}), ...more });
};
const laterVents = m => [m.first.id, m.ways.find(w => w.id === 'days').ruledOut];
t('later vents wait while the days ahead are forecast to reach the house’s limit, and the reason names the hottest day (#1375)', () => {
  assert.deepStrictEqual(laterVents(heatMove({ '2027-06-29': 86, '2027-07-03': 91 })), ['drier', '91° is forecast on Saturday.']);
  assert.deepStrictEqual(laterVents(heatMove({ '2027-06-29': 74, '2027-07-03': 79 })), ['days', '']);
  assert.deepStrictEqual(laterVents(heatMove(null)), ['days', '']);
  assert.deepStrictEqual(laterVents(heatMove({ [JUN28]: 85 })), ['drier', '85° is forecast today.'], 'the limit itself counts, and so does today');
  assert.ok(heatMove({ '2027-07-03': 91 }).rests.includes('forecast'));
});
t('only the heat still ahead of the next Monday walk holds later vents (#1375)', () => {
  assert.deepStrictEqual(laterVents(heatMove({ '2027-07-04': 84, '2027-07-05': 91 })), ['days', ''], 'the next walk judges its own Monday');
  assert.deepStrictEqual(laterVents(heatMove({ '2027-06-29': 91, [JUL01]: 79 }, { asOf: '2027-06-30' })), ['days', ''], 'Tuesday’s heat is over by Wednesday');
  const given = { id: 'drier', crop: 'tomato', dir: 1, on: JUN28 };
  assert.strictEqual(heatMove({ '2027-06-29': 91, [JUL01]: 79 }, { asOf: '2027-06-30', given }).first.id, 'drier', 'a house given its one move keeps it for the week');
  assert.strictEqual(heatMove({ '2027-06-29': 91, [JUL01]: 79 }, { asOf: '2027-06-30', given, soilFeel: 'dry' }).first.id, 'days', 'and only while that move is open');
});
t('heat ahead holds every way that warms a house by day, at the limit of its own crop (#1375)', () => {
  const looks = { cucumber: { headScale: -1 }, pepper: { headScale: 0 } };
  const cuke = highF => F.houseMove({ engine: eng, gardenId: B, date: JUN28, checkin: walkFor(eng, B, JUN28, looks), checkins: [walkFor(eng, B, JUN21, looks)], forecast: { days: [{ date: '2027-07-03', highF }] } })
    .ways.find(w => w.id === 'wide').ruledOut;
  assert.deepStrictEqual([cuke(84), cuke(85)], ['', '85° is forecast on Saturday.']);
  const [faster] = F.MOVE_LEVERS.slow;
  assert.strictEqual(faster.off({ heat: { date: '2027-07-03', highF: 91, today: false } }), '91° is forecast on Saturday.');
});
t('a second walk in a hot spell never counts a bright day as skipped when only the newest forecast says the move began before it (#1375)', () => {
  const WED = '2027-06-30', [last, mon, wed] = tomatoWalks(1, [JUN21, JUN28, WED]);
  const second = (light, more = {}) => F.houseMove({ engine: eng, gardenId: A, date: WED, asOf: WED, checkin: wed, checkins: [last], sameWeek: [mon], houseAir: { highF: 82 },
    forecast: { days: [{ date: JUN28, light: 'mixed', highF: 78 }, { date: '2027-06-29', light, highF: 80 }, { date: WED, light: 'mixed', highF: 80 }, { date: JUL01, light: 'bright', highF: 84 }, { date: '2027-07-03', light: 'mixed', highF: 91 }] }, ...more }).first;
  assert.deepStrictEqual([second('bright').id, second('bright').lands.days, second('bright').lands.earlierUnknown], ['drier', [], true]);
  assert.deepStrictEqual(second('bright', { given: { id: 'drier', crop: 'tomato', dir: 1, on: JUN28 } }).lands.days, ['2027-06-29'], 'the week’s record says it began on Monday');
  const late = { id: 'drier', crop: 'tomato', dir: 1, on: WED };
  assert.deepStrictEqual(second('bright', { given: late }).lands, second('bright').lands, 'approved on Wednesday, Tuesday was not its day');
  assert.deepStrictEqual([second('bright', { given: late, forecast: { days: [JUN28, '2027-06-29', WED, JUL01].map((date, i) => ({ date, light: i === 1 ? 'bright' : 'mixed', highF: 79 })) }, sameWeek: [], checkin: mon, date: JUN28 }).lands.earlierUnknown], [true], 'nor once the heat has gone');
  assert.deepStrictEqual([second('dull').id, second('dull').lands.days], ['drier', [JUL01]], 'no bright day has gone by, so there is nothing to ask');
});

// #866. Two valves on one injector on the made-up farm. A fill is 20 gal,
// and each 50 min at 1 gpm through 1:50 should draw 1 gal per valve.
function drip(draws = [], shared = false) {
  const W = req('waterfeed.js');
  const beds = [...new Set(F.units(eng, A, DATE).climate.occupants.map(o => o.bedId))];
  const zone = (id, bed) => ({ id, name: id, gardenId: A, rate: 1, beds: [bed] });
  const zones = { east: zone('east', beds[0]) };
  if (shared) zones.west = zone('west', beds[1]);
  const reports = {};
  const add = r => { reports[r.id] = r; };
  const time = (i, h = 12) => new Date(Date.UTC(2027, 4, i + 1, h)).toISOString();
  const run = (i, minutes, meter, z = zones.east) => add(W.run(z, { at: time(i), entered: time(i), id: z.id + i, elapsed: minutes, planned: minutes, status: 'Completed', meter }));
  const meter = { id: 'p', gateway: 'Barn', channel: 'soil_ch1', gardenId: A, startAt: time(-2), bedId: beds[0], spot: 'middle' };
  const point = (i, h, pctUsable) => ({ ...meter, id: i + '-' + h, kind: 'soilmoisture', at: time(i, h), pctUsable });
  const book = { zones, reports, probePlacements: { p: meter }, fedBy: { ['garden:' + A]: 'd' },
    dosatrons: { d: { id: 'd', name: 'Tank', ratio: 50, tanks: { a: { gallons: 20 } } } } };
  for (let i = 0; i <= draws.length; i++) {
    const id = 'fill' + i;
    add({ id, job: id, kind: 'refill', at: time(i, 9), entered: time(i, 9), tankId: 'd', gallons: 20, ratio: 50,
      remainder: i ? 20 - draws[i - 1] * Object.keys(zones).length : 0 });
    if (i < draws.length) for (const z of Object.values(zones)) run(i, 50, null, z);
  }
  const read = (opts = {}) => F.leakReport(withWater(book), DATE, opts);
  return { book, read, run, point, time, beds };
}
t('leak draw learns on fill six and names a shared house only once until a meter locates it', () => {
  assert.equal(drip([1, 1, 1, 1, 1.41]).read().items.length, 0);
  const x = drip([1, 1, 1, 1, 1, 1.41], true);
  const first = x.read().items;
  assert.equal(first.length, 1);
  assert.equal(first[0].verdict, 'Possible');
  assert.equal(first[0].zoneId, null);
  assert.equal(first[0].draw.expected, 2);
  assert.equal(first[0].draw.upper, 125);
  const readings = [x.point(6, 13, 50), x.point(6, 18, 62)];
  const items = x.read({ readings }).items;
  assert.equal(items.length, 1);
  assert.equal(items[0].verdict, 'Likely');
  assert.equal(items[0].bedId, x.beds[0]);
  assert.equal(items[0].zoneId, 'east');
  assert.equal(items[0].draw.measured, false);
  assert.equal(F.digest(F.weekPlan({ engine: withWater(x.book), date: DATE, gardenId: A, readings })).needsYou.filter(v => v === items[0].text).length, 1);
});
t('a tank that draws too little names every zone it feeds, once, and a tank of one zone names that zone', () => {
  const low = [1, 1, 1, 1, 1, 0.6];
  const alone = drip(low).read().tasks;
  assert.equal(alone.length, 1);
  assert.deepEqual([alone[0].zoneIds, /^east\b/.test(alone[0].text)], [['east'], true]);
  const both = drip(low, true).read().tasks;
  assert.equal(both.length, 1);
  assert.deepEqual(both[0].zoneIds, ['east', 'west']);
  assert.ok(/^Tank\b/.test(both[0].text) && /\beast and west\b/.test(both[0].text), both[0].text);
});
t('a leak is never read from a tank whose last fill went on top of a guess', () => {
  const x = drip([2.1]);
  Object.assign(x.book.reports.fill0, { added: 6.6, remainder: null });
  assert.deepEqual(x.read().items, []);
});
t('leak limits widen with scatter and a dismissal, while a blockage and high current have their own jobs', () => {
  assert.equal(drip([0.8, 1.2, 1, 0.8, 1.2, 1.4]).read().items.length, 0);
  assert.equal(drip([1.6]).read().items[0].verdict, 'Possible');
  assert.equal(drip([2.1]).read().items[0].verdict, 'Likely');
  const x = drip([1, 1, 1, 1, 1, 1.45]);
  const kept = req('advicelog.js').notALeak(x.book, x.read().items[0], DATE, x.time(12));
  assert.equal(F.leakReport(withWater(kept), DATE).items.length, 0);
  const later = drip([1, 1, 1, 1, 1, 1.45, 1.43]);
  later.book.weeks = req('advicelog.js').notALeak(x.book, x.read().items[0], '2027-05-07', x.time(6)).weeks;
  assert.equal(later.read().items.length, 0);
  const low = drip([0.74]).read({ alerts: [{ zoneId: 'east', kind: 'High Current' }] });
  assert.deepEqual(low.tasks.map(t => t.kind).sort(), ['blockage', 'zone-off']);
  assert.equal(low.items.length, 0);
});
t('leak dismissal widens only one subsequent fill and never silences later fills, repairs or another injector', () => {
  const AL = req('advicelog.js');
  const sixth = drip([1, 1, 1, 1, 1, 1.95]);
  const dismissedSixth = AL.notALeak(sixth.book, sixth.read().items[0], '2027-05-07', sixth.time(6)).weeks;
  const nextOnly = drip([1, 1, 1, 1, 1, 1.95, 1.43]);
  nextOnly.book.weeks = dismissedSixth;
  assert.equal(nextOnly.read().items.length, 0);
  const later = drip([1, 1, 1, 1, 1, 1.95, 1.43, 1, 1, 1, 1.43]);
  later.book.weeks = dismissedSixth;
  const laterItems = later.read().items;
  assert.equal(laterItems.length, 1);
  assert.equal(laterItems[0].verdict, 'Possible');
  assert.equal(laterItems[0].draw.upper, 125);
  const huge = drip([1, 1, 1, 1, 1, 3.0]);
  const dismissedHuge = AL.notALeak(huge.book, huge.read().items[0], '2027-05-07', huge.time(6)).weeks;
  const afterHuge = drip([1, 1, 1, 1, 1, 3.0, 1.0, 1.43]);
  afterHuge.book.weeks = dismissedHuge;
  const afterHugeItems = afterHuge.read().items;
  assert.equal(afterHugeItems.length, 1);
  assert.equal(afterHugeItems[0].verdict, 'Possible');
  assert.equal(afterHugeItems[0].draw.upper, 125);
  // A fresh dismissal at 143% widens only to 143% (not the expired 300%), while keeping both historical answers.
  const bothWeeks = AL.notALeak(afterHuge.book, afterHugeItems[0], '2027-05-09', afterHuge.time(8)).weeks;
  assert.equal(AL.leakAnswers({ weeks: bothWeeks }).length, 2);
  const underNew = drip([1, 1, 1, 1, 1, 3.0, 1.0, 1.43, 1.4]);
  underNew.book.weeks = bothWeeks;
  assert.equal(underNew.read().items.length, 0);
  const overNew = drip([1, 1, 1, 1, 1, 3.0, 1.0, 1.43, 1.5]);
  overNew.book.weeks = bothWeeks;
  assert.equal(overNew.read().items.length, 1);
  assert.equal(overNew.read().items[0].draw.upper, 143);
  // A repair after a dismissal clears the old dismissal floor even on the first fill after repair.
  const repaired = drip([1, 1, 1, 1, 1, 3.0, 1.43]);
  repaired.book.weeks = dismissedHuge;
  repaired.book.walks = {
    w: {
      gardenId: A,
      date: '2027-05-07',
      leaks: { east: { result: 'found', zoneId: 'east', bedId: repaired.beds[0], foundAt: repaired.time(6, 13), fixedAt: repaired.time(6, 15) } }
    }
  };
  assert.equal(repaired.read().items.length, 1);
  assert.equal(repaired.read().items[0].draw.upper, 125);
  // Dismissing one injector never silences an unrelated injector in another house.
  const W = req('waterfeed.js');
  const bedB = bedOfCrop(B, 'pepper');
  const zB = { id: 'westB', name: 'westB', gardenId: B, rate: 1, beds: [bedB] };
  const other = drip([1, 1, 1, 1, 1, 3.0, 1.43]);
  other.book.weeks = dismissedHuge;
  other.book.zones.westB = zB;
  other.book.dosatrons.d2 = { id: 'd2', name: 'Tank 2', ratio: 50, tanks: { a: { gallons: 20 } } };
  other.book.fedBy['garden:' + B] = 'd2';
  const bDraws = [1, 1, 1, 1, 1, 1.43];
  for (let i = 0; i <= bDraws.length; i++) {
    const id = 'bfill' + i;
    other.book.reports[id] = { id, job: id, kind: 'refill', at: other.time(i, 9), entered: other.time(i, 9), tankId: 'd2', gallons: 20, ratio: 50, remainder: i ? 20 - bDraws[i - 1] : 0 };
    if (i < bDraws.length) {
      other.book.reports['westB' + i] = W.run(zB, { at: other.time(i), entered: other.time(i), id: 'westB' + i, elapsed: 50, planned: 50, status: 'Completed' });
    }
  }
  const splitItems = other.read().items;
  assert.equal(splitItems.length, 1);
  assert.equal(splitItems[0].source, 'd2');
  // A metered zone dismissal also widens one subsequent run and expires on the next.
  const metered = drip([]);
  for (let i = 0; i < 5; i++) {
    metered.run(i, 20, 20);
  }
  metered.run(5, 20, 36);
  const firstM = metered.read().items;
  assert.equal(firstM.length, 1);
  metered.book.weeks = AL.notALeak(metered.book, firstM[0], '2027-05-06', metered.time(5, 13)).weeks;
  metered.run(6, 20, 28);
  assert.equal(metered.read().items.length, 0);
  metered.run(7, 20, 28);
  assert.equal(metered.read().items.length, 1);
  assert.equal(metered.read().items[0].draw.measured, true);
});
// #984. One meter on the drip: each run is [day, points it raised the meter], 20 minutes at noon, on House A's first valve.
function response(runs, { moved = null, seatedAgain = null, remarked = null, more = [], ...leak } = {}) {
  const Q = req('equipment.js'), x = drip([]), readings = [];
  x.book.probePlacements.p.startAt = x.time(-20);
  for (const [i, gain] of runs) {
    x.run(i, 20);
    readings.push(x.point(i, 11, 50), x.point(i, 13, 50 + gain));
  }
  readings.push(...more.map(p => x.point(...p)));
  if (leak.found) x.book.walks = { w: { gardenId: A, date: x.time(leak.found[0]).slice(0, 10), leaks: { east: { id: 'split', result: 'found', zoneId: 'east', bedId: x.beds[0], kind: 'tape', foundAt: x.time(...leak.found), fixedAt: leak.fixed ? x.time(...leak.fixed) : null } } } };
  const meter = x.book.probePlacements.p;
  if (moved) x.book.probePlacements = { p: { ...meter, endAt: x.time(...moved) }, p2: { ...meter, id: 'p2', startAt: x.time(...moved), priorPlacementId: 'p' } };
  if (seatedAgain) x.book = Q.reseatProbe(Q.stepOutProbe(x.book, 'p', { since: x.time(seatedAgain[0], seatedAgain[1] - 1), why: 'Poor contact' }, { now: x.time(seatedAgain[0], seatedAgain[1] - 1) }).book, 'p', { now: x.time(...seatedAgain) }).book;
  if (remarked) {   // read as the sensor's own figure on a scale of 0 to 100, its full mark set again on that day
    const mark = (kind, reading, at) => { x.book = Q.markMeter(x.book, 'p', kind, { reading, at }, { now: x.time(12) }).book; };
    mark('full', 100, x.time(-15)); mark('refill', 0, x.time(-15)); mark('full', 99, x.time(...remarked));
    for (const r of readings) { r.value = r.pctUsable; delete r.pctUsable; }
  }
  const { items, states } = F.leakReport(withWater(x.book), DATE, { readings });
  return { items, states, said: items.map(i => [i.verdict, i.signs.map(s => s.kind).join()]) };
}
const HEALTHY = [[-9, 9], [-8, 10], [-7, 8]], SPLIT = { found: [3, 15], fixed: [4, 15] };
t('a meter keeps its usual response after a drip repair: two weak runs after Mark fixed are a possible leak again (#984)', () => {
  assert.deepEqual(response([...HEALTHY, [6, 1], [7, 1]]).said, [['Possible', 'weak']], 'with no repair');
  const after = response([...HEALTHY, [6, 1], [7, 1]], SPLIT);
  assert.deepEqual(after.said, [['Possible', 'weak']], 'after the repair');
  assert.equal(after.items[0].signs[0].expected, 9);
  assert.equal(after.states.east.open, undefined);
  assert.deepEqual(response([...HEALTHY, [6, 9], [7, 1]], SPLIT).said, []);
  assert.deepEqual(response([...HEALTHY, [6, 9], [7, 10]], SPLIT).said, []);
});
t('the count of weak runs starts over at Mark fixed, and what the meter did while the drip was broken is left out (#984)', () => {
  for (const day of [-5, 3]) assert.deepEqual(response([...HEALTHY, [day, 1], [6, 1]], SPLIT).said, [], 'one weak run before the repair and one after are not two running');
  assert.deepEqual(response([...HEALTHY, [4, 1], [6, 1]], { found: [3, 15], fixed: [5, 15] }).said, []);
  // four strong runs while water stood by a split would make the mended drip look weak
  assert.deepEqual(response([...HEALTHY, [4, 30], [5, 30], [6, 30], [7, 30], [9, 9], [10, 9]], { found: [3, 15], fixed: [8, 15] }).said, []);
  assert.deepEqual(response([...HEALTHY, [4, 30], [5, 30], [6, 30], [7, 30], [9, 1], [10, 1]], { found: [3, 15], fixed: [8, 15] }).items[0].signs[0].expected, 9);
  // the split was there for days before a walk found it: what the meter did that week is no guide, whichever way it went
  const late = { found: [6, 15], fixed: [7, 15] }, wet = [[3, 30], [4, 30], [5, 30], [6, 30]], thirsty = [[3, 4], [4, 4], [5, 4], [6, 4]];
  assert.deepEqual(response([...HEALTHY, ...wet, [9, 9], [10, 9]], late).said, [], 'a sound repair');
  assert.deepEqual(response([...wet, [9, 9], [10, 9]], late).said, [], 'a meter that only ever read the split');
  assert.deepEqual(response([...HEALTHY, ...thirsty, [8, 9], [9, 2.5], [10, 2.5]], late).said, [['Possible', 'weak']], 'a repair that failed');
  // a rise that began before the repair is the leak's own
  assert.deepEqual(response(HEALTHY, { ...SPLIT, more: [[4, 14, 50], [4, 17, 70]] }).said, []);
  assert.deepEqual(response(HEALTHY, { ...SPLIT, more: [[4, 16, 50], [4, 19, 70]] }).said, [['Likely', 'rise']]);
});
t('a meter moved, seated again or marked again starts its usual response fresh (#984)', () => {
  const weak = [[6, 1], [7, 1]];
  assert.deepEqual(response([...HEALTHY, ...weak], { ...SPLIT, moved: [5, 8] }).said, []);
  assert.deepEqual(response([...HEALTHY, ...weak], { ...SPLIT, seatedAgain: [5, 8] }).said, []);
  assert.deepEqual(response([...HEALTHY, ...weak], { ...SPLIT, remarked: [5, 8] }).said, []);
  assert.deepEqual(response([...HEALTHY, ...weak], { ...SPLIT, remarked: [-15, 14] }).said, [['Possible', 'weak']], 'on the same marks all along');
  assert.deepEqual(response([...HEALTHY, [6, 9], [7, 9], [8, 1], [9, 1]], { ...SPLIT, seatedAgain: [5, 8] }).said, [['Possible', 'weak']]);
});
t('leak run rate keeps stored flow snapshot first, then garden tape or missing rate, then typed run rate', () => {
  const W = req('waterfeed.js');
  const bed = bedOfCrop(A, 'tomato');
  const zone = { id: 'east', name: 'East', gardenId: A, rate: 1, beds: [bed] };
  const time = (i, h = 12) => new Date(Date.UTC(2027, 4, i + 1, h)).toISOString();
  // 1. Stored flow snapshot (2 gpm) wins over typed r.rate (1 gpm) -> expected 20 min * 2 gpm = 40 gal.
  const snapRun = { ...W.run(zone, { at: time(1), entered: time(1), id: 'r1', elapsed: 20, planned: 20, status: 'Completed', meter: 56 }), flow: { gpm: 2 } };
  const snapBook = { zones: { east: zone }, reports: { r1: snapRun } };
  const snapItems = F.leakReport(withWater(snapBook), DATE).items;
  assert.equal(snapItems.length, 1);
  assert.equal(snapItems[0].draw.expected, 40);
  // 2. Stored flow snapshot with null gpm stays disputed rather than falling back to typed rate.
  const nullSnap = { ...snapRun, id: 'r2', job: 'r2', flow: { gpm: null } };
  assert.equal(F.leakReport(withWater({ zones: { east: zone }, reports: { r2: nullSnap } }), DATE).items.length, 0);
  // 3. No stored flow snapshot + garden tape configured -> uses zoneRateOn, not typed r.rate.
  const tape = W.equipmentItem('tapes', 't1', { name: 'Mid drip', spacing: 8, gpm: 0.45, psi: 10, exponent: 0.5, minPsi: 4, maxPsi: 15 });
  const tapeBook = {
    zones: { east: zone },
    tapes: { t1: tape },
    setups: { [A]: { tape: 't1' } },
    reports: { r3: W.run(zone, { at: time(11), entered: time(11), id: 'r3', elapsed: 20, planned: 20, status: 'Completed', meter: 200 }) }
  };
  const tapeEng = E.create({
    ...plan,
    plantings: plan.plantings.map(p => (p.bedId === bed ? { ...p, tapeLines: 2 } : p)),
    lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), ...tapeBook } }
  }, Lib);
  const expectedTapeGpm = W.zoneRateOn(tapeBook, tapeEng, zone, E.s2d('2027-05-12')).gpm;
  assert.ok(expectedTapeGpm > 0 && Math.abs(expectedTapeGpm - 1) > 0.05, `expected tape gpm distinct from 1, got ${expectedTapeGpm}`);
  const tapeItems = F.leakReport(tapeEng, DATE).items;
  assert.equal(tapeItems.length, 1);
  assert.ok(Math.abs(tapeItems[0].draw.expected - 20 * expectedTapeGpm) < 1e-6);
  // 4. No stored flow snapshot and no garden tape: finite r.rate (1 gpm) beats later-edited zone.rate (3 gpm).
  const typedRun = W.run(zone, { at: time(1), entered: time(1), id: 'r4', elapsed: 20, planned: 20, status: 'Completed', meter: 30 });
  const editedZone = { ...zone, rate: 3 };
  const typedItems = F.leakReport(withWater({ zones: { east: editedZone }, reports: { r4: typedRun } }), DATE).items;
  assert.equal(typedItems.length, 1);
  assert.equal(typedItems[0].draw.expected, 20);
  // 5. Missing r.rate falls back to zoneRateOn (editedZone.rate = 3 gpm -> expected 60 gal).
  const noRateRun = { ...typedRun, id: 'r5', job: 'r5', rate: null, meter: 90 };
  const fallbackItems = F.leakReport(withWater({ zones: { east: editedZone }, reports: { r5: noRateRun } }), DATE).items;
  assert.equal(fallbackItems.length, 1);
  assert.equal(fallbackItems[0].draw.expected, 60);
});
t('leak unmarked soil meters are listed until marked full and refill point, excluding stepped-out, ended or unzoned meters', () => {
  assert.deepEqual(F.leakReport(withWater({ zones: {} }), DATE).unmarkedMeters, []);
  const x = drip();
  // Active unmarked meter on configured zone with raw reading only -> listed as unmarked.
  const raw = [
    { ...x.book.probePlacements.p, id: 'raw1', kind: 'soilmoisture', at: x.time(2, 12), value: 20 },
    { ...x.book.probePlacements.p, id: 'raw2', kind: 'soilmoisture', at: x.time(2, 17), value: 30 }
  ];
  const unmarked = x.read({ readings: raw }).unmarkedMeters;
  assert.equal(unmarked.length, 1);
  assert.equal(unmarked[0].placementId, 'p');
  assert.equal(unmarked[0].zoneId, 'east');
  // Partial or inverted marks remain unmarked.
  x.book.probePlacements.p.marks = { full: { reading: 27, at: x.time(1, 8) } };
  assert.equal(x.read({ readings: raw }).unmarkedMeters.length, 1);
  x.book.probePlacements.p.marks = { full: { reading: 17, at: x.time(1, 8) }, refill: { reading: 27, at: x.time(1, 9) } };
  assert.equal(x.read({ readings: raw }).unmarkedMeters.length, 1);
  // Marks dated after DATE are not active yet on DATE.
  x.book.probePlacements.p.marks = { full: { reading: 27, at: x.time(15, 8) }, refill: { reading: 17, at: x.time(15, 9) } };
  assert.equal(x.read({ readings: raw }).unmarkedMeters.length, 1);
  // Valid full and refill marks on or before DATE clear unmarkedMeters even before new readings arrive, and activate raw rise checks.
  x.book.probePlacements.p.marks = { full: { reading: 27, at: x.time(1, 8) }, refill: { reading: 17, at: x.time(1, 9) } };
  assert.equal(x.read().unmarkedMeters.length, 0);
  const markedRes = x.read({ readings: raw });
  assert.equal(markedRes.unmarkedMeters.length, 0);
  assert.equal(markedRes.items.length, 1);
  // Stepped-out, ended, future-start and unzoned placements are never listed as unmarked.
  delete x.book.probePlacements.p.marks;
  x.book.probePlacements.p.steppedOut = { since: '2027-05-05', why: 'Soil felt damp' };
  assert.equal(x.read().unmarkedMeters.length, 0);
  delete x.book.probePlacements.p.steppedOut;
  x.book.probePlacements.p.endAt = x.time(5, 8);
  assert.equal(x.read().unmarkedMeters.length, 0);
  delete x.book.probePlacements.p.endAt;
  x.book.probePlacements.p.startAt = x.time(20, 8);
  assert.equal(x.read().unmarkedMeters.length, 0);
  x.book.probePlacements.p.startAt = x.time(-2, 8);
  x.book.probePlacements.p.bedId = x.beds[1];
  assert.equal(x.read().unmarkedMeters.length, 0);
  // A deep one shows whether water passes the roots; it is never asked for marks.
  x.book.probePlacements.p.bedId = x.beds[0];
  assert.equal(x.read().unmarkedMeters.length, 1);
  x.book.probePlacements.p.depthIn = 14;
  assert.equal(x.read().unmarkedMeters.length, 0);
});
t('leak rise needs eight usable points in six hours, away from rain and runs', () => {
  const x = drip();
  const points = [x.point(2, 12, 22), x.point(2, 18, 30)];
  const test = readings => x.read({ readings }).items.length;
  assert.equal(test(points), 1);
  assert.equal(test([points[0], x.point(2, 19, 40)]), 0);
  assert.equal(test([points[0], x.point(2, 16, 29)]), 0);
  assert.equal(test(points.map(p => ({ ...p, value: p.pctUsable, pctUsable: undefined }))), 0);
  const garden = plan.gardens.find(g => eng.envOf(plan.beds.find(b => b.gardenId === g.id) || {}) === 'field');
  assert.ok(garden);
  {
    const bed = plan.beds.find(b => b.gardenId === garden.id);
    const y = drip();
    Object.assign(y.book.zones.east, { gardenId: garden.id, beds: [bed.id] });
    Object.assign(y.book.probePlacements.p, { gardenId: garden.id, bedId: bed.id });
    const readings = points.map(r => ({ ...r, gardenId: garden.id }));
    assert.equal(y.read({ readings, countedRain: () => 0 }).items.length, 1);
    assert.equal(y.read({ readings, countedRain: () => 0.1 }).items.length, 0);
  }
  // A refill point marked again at midnight reads the same soil higher: no water came in.
  {
    const z = drip();
    const mark = (i, h, reading) => ({ at: z.time(i, h), reading });
    const read = refill => {
      z.book.probePlacements.p.marks = { full: mark(0, 8, 27), ...refill };
      return z.read({ readings: [z.point(3, 2), z.point(3, 6)].map(r => ({ ...r, value: 20 })), depletion: { p: 0.4 } }).items.length;
    };
    assert.equal(read({ refill: mark(0, 8, 17) }), 0);
    assert.equal(read({ refill: mark(3, 12, 13), history: [{ kind: 'refill', ...mark(0, 8, 17) }, { kind: 'refill', ...mark(3, 12, 13) }] }), 0);
  }
  x.run(2, 10);
  assert.equal(test(points), 0);
});
t('leak weak response needs two consecutive long runs on the same probe', () => {
  const x = drip();
  const readings = [];
  const add = (i, rise, minutes = 10) => {
    x.run(i, minutes);
    readings.push(x.point(i, 11, 50), x.point(i, 13, 50 + rise));
    return x.read({ readings }).items.length;
  };
  assert.equal(add(0, 12), 0);
  assert.equal(add(1, 3), 0);
  assert.equal(add(2, 1, 9), 0);
  assert.equal(add(3, 3), 0);
  assert.equal(add(4, 3), 1);
  const stop = F.walkRoute(withWater(x.book), DATE, { readings }).stops.find(s => s.gardenId === A);
  assert.ok(stop.turgor.some(q => q.reasons.some(r => r.kind === 'leak' && r.signs.some(sign => sign.kind === 'weak'))));
  // The same three points on the meter are fewer points of usable water once the refill point is marked again lower: no weak line.
  const z = drip();
  const mark = (i, reading) => ({ at: z.time(i, 4), reading });
  z.book.probePlacements.p.marks = { full: mark(0, 27), refill: mark(4, 10), history: [{ kind: 'refill', ...mark(0, 22) }, { kind: 'refill', ...mark(4, 10) }] };
  const raw = [];
  for (let i = 0; i < 8; i++) {
    z.run(i, 10);
    raw.push({ ...z.point(i, 11), value: 22 }, { ...z.point(i, 13), value: 25 });
  }
  assert.equal(z.read({ readings: raw, depletion: { p: 0.4 } }).items.length, 0);
});
t('leak metered gallons replace the stock estimate and learn separately', () => {
  const x = drip([2.2]);
  x.run(3, 20, 20);
  assert.equal(x.read().items.length, 0);
  x.run(4, 20, 28);
  const [item] = x.read().items;
  assert.equal(item.draw.actual, 28);
  assert.equal(item.draw.measured, true);
  assert.equal(item.draw.history.length, 2);
});
t('leak open keeps probes and the approved schedule, counts water again from repair and sizes next Monday', () => {
  const x = drip();
  const found = { result: 'found', zoneId: 'east', bedId: x.beds[0], foundAt: x.time(10) };
  x.book.walks = { w: { gardenId: A, date: '2027-05-11', leaks: { east: found } } };
  const row = (date, obs = []) => F.weekPlan({ engine: withWater(x.book), date, gardenId: A, referenceMinutes: { east: 40 },
    soil: { east: { days: [{ date: DATE, appliedIn: 1, etcIn: 0.2 }], obs } } }).rows.water[0];
  assert.equal(x.read().items[0].verdict, 'Found');
  assert.equal(row(DATE).minutes, null);
  assert.equal(row(DATE).call, undefined);
  assert.ok(row(DATE).soil.drIn > 0.2);
  assert.equal(row(DATE, [{ date: DATE, feel: 'dry', from: 'probe' }]).soil.source, 'probe');
  x.run(11, 20, 20);
  const irrigation = () => req('waterneed.js').bedWaterNeed(withWater(x.book), x.beds[0], DATE).irrigation;
  assert.equal(irrigation().notCounted, 1);
  found.fixedAt = x.time(12, 10);
  x.run(12, 20, 20);
  assert.equal(irrigation().gallons, 20);
  assert.equal(x.read().items.length, 0);
  assert.equal(row(DATE).minutes, null);
  assert.ok(row('2027-05-17').minutes > 0);
});

t('leak repair day credits only water run outside the broken interval even without a time on the daily row', () => {
  const x = drip();
  const found = { result: 'found', zoneId: 'east', bedId: x.beds[0], foundAt: x.time(10), fixedAt: x.time(12, 14) };
  x.book.walks = { w: { gardenId: A, date: '2027-05-11', leaks: { east: found } } };
  const balance = (appliedIn, at) => F.weekPlan({ engine: withWater(x.book), date: DATE, gardenId: A,
    soil: { east: { days: [{ date: DATE, appliedIn, etcIn: 0.2, at }] } } }).rows.water[0].soil.drIn;
  x.run(12, 20, 20);
  const dry = balance(0);
  assert.equal(balance(0.2), dry);
  assert.equal(balance(0.2, x.time(12, 12)), dry);
  const run = x.book.reports.east12;
  x.book.reports.repaired = { ...run, job: 'repaired', id: 'repaired', at: x.time(12, 15) };
  assert.equal(balance(0.4), balance(0.2, x.time(12, 15)));
  assert.ok(balance(0.4) < dry);
  // the same after the hand found it dry that morning: the run that was lost adds nothing to it
  const felt = (...hours) => F.weekPlan({ engine: withWater(x.book), date: DATE, gardenId: A, soil: { east: { obs: [{ date: DATE, feel: 'dry', at: x.time(12, 8) }],
    days: [{ date: DATE, appliedIn: 0.2 * hours.length, etcIn: 0.2, runs: hours.map(h => ({ at: x.time(12, h), inches: 0.2 })) }] } } }).rows.water[0].soil.drIn;
  assert.deepStrictEqual([felt(12), felt(12, 15)], [felt(), Number((felt() - 0.2).toFixed(2))]);
});
t('backdated drip repair releases the zone on the right Monday and counts irrigation after the repair day', () => {
  const K = req('walklog.js');
  const bed = bedOfCrop(B, 'cucumber', '2027-05-10');
  let book = { zones: { east: { id: 'east', gardenId: B, name: 'East', beds: [bed] } } };
  book = K.leak(book, B, '2027-05-07', { id: 'lk-2', result: 'found', zoneId: 'east', bedId: bed, spot: 'middle', kind: 'tape', at: '2027-05-07T14:00:00Z' });
  book = K.fixLeak(book, 'lk-2', '2027-05-08', '2027-05-10T14:00:00Z');
  const engBack = withWater(book);
  const sunState = F.leakReport(engBack, '2027-05-09').states.east;
  const monState = F.leakReport(engBack, '2027-05-10').states.east;
  assert.ok(!sunState.open && sunState.held && sunState.nextMonday === '2027-05-10');
  assert.ok(!monState.open && !monState.held && monState.nextMonday === '2027-05-10');
  assert.equal(F.lostWater(book, 'east', '2027-05-08T14:00:00Z'), true);
  assert.equal(F.lostWater(book, 'east', '2027-05-09T12:00:00Z'), false);
  const monRow = (appliedIn) => F.weekPlan({ engine: engBack, date: '2027-05-10', gardenId: B, referenceMinutes: { east: 40 },
    soil: { east: { days: [{ date: '2027-05-08', appliedIn: 0.4, etcIn: 0.2 }, { date: '2027-05-09', appliedIn, etcIn: 0.2 }] } } }).rows.water[0];
  const withSun = monRow(0.4), withoutSun = monRow(0);
  assert.ok(withSun.minutes > 0 && withSun.status !== 'as-approved');
  assert.ok(withSun.soil.drIn < withoutSun.soil.drIn);
  // Found Monday 2027-05-10, fixed Tuesday 2027-05-11, logged Thursday 2027-05-13: closed when queried Wednesday 2027-05-12.
  let book2 = { zones: { east: { id: 'east', gardenId: B, name: 'East', beds: [bed] } } };
  book2 = K.leak(book2, B, '2027-05-10', { id: 'lk-3', result: 'found', zoneId: 'east', bedId: bed, spot: 'middle', kind: 'tape', at: '2027-05-10T14:00:00Z' });
  book2 = K.fixLeak(book2, 'lk-3', '2027-05-11', '2027-05-13T14:00:00Z');
  const eng2 = withWater(book2);
  assert.ok(F.leakReport(eng2, '2027-05-10').states.east.open);
  const wedReport = F.leakReport(eng2, '2027-05-12');
  assert.equal(wedReport.items.length, 0);
  assert.ok(!wedReport.states.east.open && wedReport.states.east.held && wedReport.states.east.nextMonday === '2027-05-17');
  assert.equal(F.leakReport(eng2, '2027-05-17').states.east.held, false);
  // Legacy repair saved without fixedOn still honors matching tasks[id].tick.on.
  const legacy = structuredClone(book);
  delete legacy.walks[`${B}|2027-05-07`].leaks['lk-2'].fixedOn;
  assert.equal(F.leakReport(withWater(legacy), '2027-05-10').states.east.held, false);
  assert.equal(F.lostWater(legacy, 'east', '2027-05-09T12:00:00Z'), false);
  // Farm timezone boundary: 2027-05-09T05:00:00Z is still Saturday 2027-05-08 in America/Los_Angeles (lost), 08:00Z is Sunday (counted).
  const laEng = E.create({ ...plan, settings: { ...(plan.settings || {}), timeZone: 'America/Los_Angeles' },
    lrfNext: { ...(plan.lrfNext || {}), waterFeed: { ...((plan.lrfNext || {}).waterFeed || {}), ...book } } }, Lib);
  const laRow = (at) => F.weekPlan({ engine: laEng, date: '2027-05-10', gardenId: B,
    soil: { east: { days: [{ date: '2027-05-08', appliedIn: 0.4, etcIn: 0.2, at }] } } }).rows.water[0].soil.drIn;
  assert.ok(laRow('2027-05-09T08:00:00Z') < laRow('2027-05-09T05:00:00Z'));
});
// #867. The walk uses real crops, bed assignments, house highs and #866's signs.
const walkAt = (engine, options = {}, date = DATE) => F.walkRoute(engine, date, options).stops.find(s => s.gardenId === A);
t('midday heat is strictly over 85 in this house and only the last three days, once each for full size and cherry', () => {
  const days = [{ date: '2027-07-02', maxF: 99 }, { date: '2027-07-05', maxF: 85 }, { date: '2027-07-06', maxF: 93 }];
  const opts = { forecast: { highF: 90 }, houseAir: { [A]: { days }, [B]: { days: [{ date: '2027-07-04', maxF: 98 }] } } };
  const ask = () => walkAt(eng, opts, '2027-07-05').turgor;
  assert.deepStrictEqual(ask(), []);
  days.push({ date: '2027-07-03', maxF: 88 });
  assert.deepStrictEqual(ask().map(q => [q.crop, q.reasons[0].highF]), [['tomato', 88], ['cherry', 88]]);
});
t('midday disagreement by one band and a dry-back each ask on just their own valve, silent meters tell nothing', () => {
  const x = drip();
  const e = withWater(x.book);
  const direct = { bedId: x.beds[0], pctFull: 67, dryLine: 60 };
  const opts = { soilMeter: { east: direct }, pastWater: { east: { pctFull: 68, dryLine: 60 } } };
  const ask = options => walkAt(e, options).turgor.map(q => [q.crop, q.reasons[0].kind]);
  assert.deepStrictEqual(ask(opts), [['tomato', 'bands']]);
  direct.pctFull = 68;
  assert.deepStrictEqual(ask(opts), []);
  direct.pctFull = 52;
  direct.steppedOut = true;
  assert.deepStrictEqual(ask(opts), []);
  assert.deepStrictEqual(ask({ dryBack: ['east'] }), [['tomato', 'dryBack']]);
});
t('a suspected leak asks with the reason, a clear walk leaves it, found and fixed opens and closes the same card', () => {
  const K = req('walklog.js');
  const x = drip([1.6]);
  const route = () => walkAt(withWater(x.book));
  assert.ok(route().steps.includes('leaks') && route().leaks[0].draw.high);
  assert.deepStrictEqual(route().turgor.map(q => q.crop), ['tomato']);
  x.book = K.leak(x.book, A, DATE, { zoneId: 'east', result: 'none', at: x.time(12, 11) });
  assert.equal(F.leakReport(withWater(x.book), DATE).items[0].verdict, 'Possible');
  x.book = K.leak(x.book, A, DATE, { zoneId: 'east', id: 'splice', result: 'found', bedId: x.beds[0], spot: 'door', kind: 'tape', at: x.time(12) });
  assert.equal(F.leakReport(withWater(x.book), DATE).items[0].verdict, 'Found');
  assert.ok(F.lostWater(x.book, 'east', x.time(12, 13)) && !route().leaks.length && route().turgor.length);
  x.book = K.fixLeak(x.book, 'splice', DATE, x.time(12, 14));
  assert.ok(!F.leakReport(withWater(x.book), DATE).items.length && !F.lostWater(x.book, 'east', x.time(12, 15)) && !route().turgor.length);
});
t('midday answers against every meter band distinguish heat, thirst, and roots', () => {
  for (const band of ['Too dry', 'Getting dry', 'Ideal', 'Too wet']) {
    const dry = band === 'Too dry' || band === 'Getting dry';
    const read = (answer, hot = false) => F.turgorReading(answer, { meter: { band, wetEvenings: 2 }, hot });
    assert.equal(read('firm').reading, null);
    assert.equal(read('flagged', true).reading, dry ? 'more' : null);
    assert.equal(read('flagged').reading, 'more');
    assert.equal(read('flagged').agrees, dry);
    assert.equal(read('flagged').oneOff, false);
    assert.equal(read('limp').reading, dry ? 'more' : 'less');
    assert.equal(read('limp').roots, !dry);
    assert.equal(read('limp').oneOff, dry);
    assert.notEqual(read('limp').action, 'Skip a run');
  }
  assert.equal(F.turgorReading('limp', {}).reading, null);
  const mixed = F.turgorReading('limp', { meters: [{ band: 'Too dry' }, { band: 'Too wet', wetEvenings: 3 }] });
  assert.ok(mixed.roots && !mixed.oneOff && mixed.reading === 'less');
});
t('three wet evenings and limp plants overrule a dry balance but never size a leaking valve', () => {
  const K = req('walklog.js');
  const x = drip();
  const points = [9, 10, 11].map(i => x.point(i, 23, 98));
  const opts = { readings: points, dryBack: ['east'] };
  const question = () => walkAt(withWater(x.book), opts).turgor[0];
  assert.equal(question().meter.wetEvenings, 3);
  const book = K.turgor(x.book, A, DATE, { ...question(), answer: 'limp', at: x.time(12) });
  const week = b => F.weekPlan({ engine: withWater(b), date: DATE, gardenId: A, checkin: K.checkinOf(K.walks(b)[0]),
    soil: { east: { days: [{ date: DATE, etcIn: 2 }] } }, referenceMinutes: { east: 40 } });
  const wet = week(book);
  assert.ok(wet.tasks.some(t => t.kind === 'roots' && t.bedId === x.beds[0]));
  const row = wet.rows.water[0];
  assert.deepStrictEqual([row.call.run, row.call.action, row.minutes], [false, 'Skip a run', null]);
  const open = K.leak(book, A, DATE, { zoneId: 'east', id: 'splice', result: 'found', bedId: x.beds[0], spot: 'door', kind: 'tape', at: x.time(12) });
  assert.equal(week(open).rows.water[0].call, undefined);
  points.splice(1, 1);
  assert.equal(question().meter.wetEvenings, 1);
});
t('the walk reads a bed by its middle meter of three, and a deep one never calls the roots wet', () => {
  const x = drip();
  const spots = { p: 100, back: 100, door: 40 };
  const readings = [];
  const place = (id, channel, more) => { x.book.probePlacements[id] = { ...x.book.probePlacements.p, id, channel, spot: id, ...more }; };
  place('back', 'soil_ch2');
  place('door', 'soil_ch3');
  for (const [id, level] of Object.entries(spots)) {
    for (const i of [9, 10, 11]) readings.push({ ...x.point(i, 23, level), id: id + i, channel: x.book.probePlacements[id].channel });
  }
  const meters = () => walkAt(withWater(x.book), { readings, dryBack: ['east'] }).turgor[0].meters.map(m => [m.band, m.wetEvenings]);
  assert.deepStrictEqual(meters(), [['Too wet', 3]]);
  x.book.probePlacements.back.depthIn = 14;
  assert.deepStrictEqual(meters(), [['Too dry', 0]]);
});
t('roots on an ideal meter prevent a wetter steer even when the balance asks for water', () => {
  const beds = bedsOfMoveCrop(eng, A, 'tomato', JUN28);
  const e = withWater({ zones: { east: { id: 'east', name: 'East', gardenId: A, beds } } });
  const meter = { zoneId: 'east', bedId: beds[0], band: 'Ideal', wetEvenings: 0 };
  const turgor = [{ crop: 'tomato', answer: 'limp', date: JUN28, meters: [meter] }];
  const looks = { tomato: { headScale: -1 }, cherry: { headScale: 0 } };
  const input = { engine: e, gardenId: A, date: JUN28, checkin: walkFor(e, A, JUN28, looks, { turgor }),
    checkins: [walkFor(e, A, JUN21, looks)], pastWater: { feel: 'dry' }, levers: ['water'] };
  const week = F.weekPlan(input);
  assert.ok(week.move.ways.find(w => w.id === 'fuller').ruledOut);
  assert.deepStrictEqual(F.houseMove(input), week.move);
  assert.ok(!week.rows.water[0].call.run && !week.rows.water[0].timing.lean);
  assert.ok(!F.digest(week).changes.some(change => change.what === 'last run'));
});

t('from 96% of usable water it is Too wet on the chart, on the walk and in the week alike', () => {
  const chart = req('watercharts.js');
  for (const refill of [50, 60]) {
    for (let level = 0; level <= 100; level += 0.5) {
      assert.equal(chart.rzMeta(chart.rzState(level, refill)).word, F.rootZoneState(level, refill), `${level}% over ${refill}%`);
    }
  }
  const beds = bedsOfMoveCrop(eng, A, 'tomato', JUN28);
  const e = withWater({ zones: { east: { id: 'east', name: 'East', gardenId: A, beds } } });
  const looks = { tomato: { headScale: -1 }, cherry: { headScale: 0 } };
  const wetter = pctFull => F.houseMove({ engine: e, gardenId: A, date: JUN28, checkin: walkFor(e, A, JUN28, looks), checkins: [walkFor(e, A, JUN21, looks)],
    soilMeter: { east: { bedId: beds[0], pctFull, dryLine: 60, ready: true } }, levers: ['water'] }).ways.find(w => w.id === 'fuller').ruledOut;
  assert.match(wetter(96), /reads wet/);
  assert.doesNotMatch(wetter(95.5), /reads wet/);
});

// ── #799: per-bed soil water balance and valveConsensus ──
const W799 = req('waterfeed.js');
const TORO_034 = W799.BUILT_IN.tapes.find(x => x.gpm === 0.34).id;
const ffPlan = (gardenId, bedCount, plantingSpecs, cropDefaults = {}, extraWater = {}, type = 'field') => {
  const garden = { id: gardenId, name: gardenId, type, active: true, order: 99, dtmFactor: 1, frost: true, frostOffset: 0 };
  const beds = Array.from({ length: bedCount }, (_, i) => ({
    id: `${gardenId}-b${i + 1}`,
    bed: String(i + 1),
    gardenId,
    type: 'IG',
    orient: 'NS',
    w: 3.5,
    l: 20,
    active: true
  }));
  const plantings = plantingSpecs.map((s, i) => ({
    id: `${gardenId}-p${i + 1}`,
    bedId: `${gardenId}-b${s.bed}`,
    cropId: s.cropId,
    date: s.date,
    ...(s.method ? { method: s.method } : {}),
    ...(s.out ? { out: s.out } : {}),
    ...(s.trellis ? { lrfTrellis: { v: 1, type: s.trellis } } : {}),
    ...(s.tapeLines != null ? { tapeLines: s.tapeLines, tapeLinesAt: '2027-06-20T12:00:00.000Z' } : {})
  }));
  const baseCrops = (plan.crops || []).slice();
  for (const [cid, lines] of Object.entries(cropDefaults)) {
    const idx = baseCrops.findIndex(c => c.id === cid);
    if (idx >= 0) {
      baseCrops[idx] = { ...baseCrops[idx], tapeLines: lines };
    } else {
      baseCrops.push({ id: cid, tapeLines: lines });
    }
  }
  const book = {
    setups: { [gardenId]: { tape: TORO_034 } },
    ...extraWater
  };
  const nextPlan = {
    ...plan,
    gardens: [...plan.gardens, garden],
    beds: [...plan.beds, ...beds],
    plantings: [...plan.plantings, ...plantings],
    crops: baseCrops,
    lrfNext: { ...(plan.lrfNext || {}), waterFeed: book }
  };
  return { eng: E.create(nextPlan, Lib), book, beds };
};
t('valveConsensus (#799 Done when 1): one-crop valve gives the same minutes as the inPerHour route within a minute', () => {
  const { eng: e1, book, beds } = ffPlan('g-one-crop', 2, [
    { bed: 1, cropId: 'tomato', date: '2027-05-01', tapeLines: 4 },
    { bed: 2, cropId: 'tomato', date: '2027-05-01', tapeLines: 4 }
  ]);
  const zone = { id: 'z-one', gardenId: 'g-one-crop', name: 'Tomatoes', beds: beds.map(b => b.id) };
  const day = '2027-07-02';
  const et0In = 0.245;
  const c = F.valveConsensus(e1, book, zone, day, { et0In });
  const flow = W799.zoneRateOn(book, e1, zone, E.s2d(day));
  const basis = W799.bedBasis(e1, e1.plan.gardens.find(g => g.id === 'g-one-crop'));
  const totalArea = flow.beds.reduce((sum, id) => sum + basis.areaOf(id), 0);
  const zoneInPerHr = W799.inchesOver(flow.gpm * 60, totalArea);
  const directMin = Math.round((et0In * c.lead.kc) / zoneInPerHr * 60);
  assert.ok(Math.abs(c.minutes - directMin) <= 1, JSON.stringify({ minutes: c.minutes, directMin }));
  assert.strictEqual(c.spread, 1);
  assert.strictEqual(c.inTune, true);
  assert.strictEqual(c.capped, false);
  assert.ok(c.beds.every(b => b.assumed === false));
});
t('tall plants on strings (#1428): under cover a full grown pepper bed loses 0.17 in on a 0.15 in day and its 40 minutes are 44; outside, or marked not trellised, nothing moves', () => {
  const day = '2027-07-02';
  const bedWith = (type, spec = {}) => {
    const { eng: e, book, beds } = ffPlan(`g-tall-${type}`, 1, [{ bed: 1, cropId: 'pepper', date: '2027-04-10', method: 'tp', tapeLines: 4, ...spec }], {}, {}, type);
    const zone = { id: 'z-tall', gardenId: `g-tall-${type}`, name: 'Peppers', beds: beds.map(b => b.id) };
    const at = et0In => F.valveConsensus(e, book, zone, day, { et0In, days: [{ date: '2027-07-01', et0In, appliedIn: 0 }] }).beds[0];
    const forty = 0.15 * 40 / at(0.15).wantMin;
    return { lost: Math.round(at(0.15).etcIn * 100) / 100, kc: at(0.15).kc, at, forty, sky: F.etcDay(e, zone.beds, '2027-09-10', { tmaxF: 85, tminF: 62 }, { covered: type !== 'field' }).kc };
  };
  const flat = bedWith('greenhouse', { trellis: 'none' });
  assert.deepStrictEqual([flat.lost, flat.kc, flat.sky], [0.16, 1.05, 1.05]);
  for (const type of ['greenhouse', 'tunnel']) {
    const tall = bedWith(type);
    assert.deepStrictEqual([tall.lost, tall.kc, tall.sky], [0.17, 1.15, 1.15], type);
    assert.strictEqual(Math.round(tall.at(flat.forty).wantMin), 44);
    assert.ok(tall.at(0.15).level < flat.at(0.15).level, 'the soil account falls faster too');
  }
  assert.deepStrictEqual([bedWith('field').lost, bedWith('field', { trellis: 'vertical' }).kc], [0.16, 1.05]);
});
t('how grown a crop is, is one figure (#1567): the week\'s minutes and a day\'s use agree on every day it stands', () => {
  const planted = '2027-04-01', day = n => E.d2s(E.addDays(E.s2d(planted), n));
  for (const [cropId, crop, stands] of [['tomato', 'tomato', 195], ['pepper', 'pepper', 90], ['lettuce_head', 'lettuce', 45]]) {
    const { eng: e, book, beds } = ffPlan(`g-grown-${crop}`, 1, [{ bed: 1, cropId, date: planted, method: 'tp', out: day(stands), tapeLines: 4 }], {}, {}, 'greenhouse');
    const zone = { id: 'z-grown', gardenId: `g-grown-${crop}`, name: crop, beds: beds.map(b => b.id) };
    for (let n = 1; n < stands; n += 8) {
      const week = F.valveConsensus(e, book, zone, day(n), { et0In: 0.15 }).beds[0].kc;
      const [{ out, trained }] = F.occupants(e, zone.beds, day(n));
      assert.ok(Math.abs(week - F.kcOn(crop, planted, out, day(n), trained)) < 0.001, `${crop}, day ${n}: ${week}`);
    }
  }
});
t('valveConsensus (#799 Done when 2): a valve with one unset bed is sized and marks that bed assumed', () => {
  const { eng: e2, book, beds } = ffPlan('g-unset-799', 2, [
    { bed: 1, cropId: 'tomato', date: '2027-05-01', tapeLines: 4 },
    { bed: 2, cropId: 'tomato', date: '2027-05-01' }
  ]);
  const zone = { id: 'z-unset', gardenId: 'g-unset-799', name: 'Tomatoes', beds: beds.map(b => b.id) };
  assert.strictEqual(W799.zoneFlowOn(e2, zone, 0.34, E.s2d('2027-07-02')).gpm, null);
  const c = F.valveConsensus(e2, book, zone, '2027-07-02', { et0In: 0.245 });
  assert.ok(Number.isFinite(c.minutes) && c.minutes > 0);
  const b1 = c.beds.find(b => b.bedId === beds[0].id);
  const b2 = c.beds.find(b => b.bedId === beds[1].id);
  assert.strictEqual(b1.assumed, false);
  assert.strictEqual(b2.assumed, true);
  assert.strictEqual(b2.lines, 4);
});
t('valveConsensus (#799 Front Field North): lettuce 3 lines beside pea, cucumber and bean on 2 gives spread > 2, inTune false, capped at 60 min, no To do', () => {
  const { eng: eN, book, beds } = ffPlan('g-ff-north', 4, [
    { bed: 1, cropId: 'lettuce_head', date: '2027-06-15', method: 'tp', tapeLines: 3 },
    { bed: 2, cropId: 'pea', date: '2027-04-19', method: 'ds' },
    { bed: 3, cropId: 'cucumber', date: '2027-05-15', method: 'tp' },
    { bed: 4, cropId: 'bean_bush', date: '2027-05-15', method: 'ds' }
  ], { pea: 2, cucumber: 2, bean_bush: 2 });
  const zone = { id: 'z-ffn', gardenId: 'g-ff-north', name: 'Front Field North', beds: beds.map(b => b.id), maxMinutes: 60 };
  const c = F.valveConsensus(eN, book, zone, '2027-07-02', { et0In: 0.20 });
  const byBed = n => c.beds.find(b => b.bed === String(n));
  assert.strictEqual(Math.round(byBed(1).wantMin), 30);
  assert.strictEqual(Math.round(byBed(2).wantMin), 74);
  assert.strictEqual(Math.round(byBed(3).wantMin), 62);
  assert.strictEqual(Math.round(byBed(4).wantMin), 65);
  assert.strictEqual(byBed(1).assumed, false);
  assert.strictEqual(byBed(2).assumed, true);
  assert.strictEqual(c.lead.bed, '2');
  assert.strictEqual(c.low.bed, '1');
  assert.strictEqual(c.rawMinutes, 74);
  assert.strictEqual(c.minutes, 60);
  assert.strictEqual(c.capped, true);
  assert.strictEqual(c.runsADay, 1);
  assert.ok(c.spread > 2 && Math.abs(c.spread - 2.46) <= 0.02, String(c.spread));
  assert.strictEqual(c.inTune, false);
  const uncapped = F.valveConsensus(eN, book, { ...zone, maxMinutes: null }, '2027-07-02', { et0In: 0.20 });
  assert.strictEqual(uncapped.minutes, 74);
  assert.strictEqual(uncapped.capped, false);
  const wk = F.weekPlan({ engine: eN, gardenId: 'g-ff-north', date: '2027-07-02' });
  assert.strictEqual(wk.tasks.some(x => /re-?line|out of tune|spread/i.test(x.text || '')), false);
});
t('valveConsensus (#799 Front Field South): bed 4 sets 41 min, bed 9 lettuce RAW 0.18 in sets 2 runs a day, spread 1.15 in tune, hard max scales with runsADay', () => {
  const { eng: eS, book, beds } = ffPlan('g-ff-south', 9, [
    { bed: 1, cropId: 'tomato', date: '2027-05-11', method: 'tp', tapeLines: 4 },
    { bed: 2, cropId: 'tomato', date: '2027-05-11', method: 'tp', tapeLines: 4 },
    { bed: 3, cropId: 'tomato', date: '2027-05-11', method: 'tp', tapeLines: 4 },
    { bed: 4, cropId: 'tomato', date: '2027-05-01', method: 'tp' },
    { bed: 5, cropId: 'tomato', date: '2027-05-01', method: 'tp' },
    { bed: 7, cropId: 'tomato', date: '2027-05-01', method: 'tp' },
    { bed: 8, cropId: 'tomato', date: '2027-05-01', method: 'tp' },
    { bed: 9, cropId: 'lettuce_head', date: '2027-06-15', method: 'tp' }
  ], { lettuce_head: 3 });
  const zone = { id: 'z-ffs', gardenId: 'g-ff-south', name: 'Front Field South', beds: beds.map(b => b.id), maxMinutes: 60 };
  const c = F.valveConsensus(eS, book, zone, '2027-07-02', { et0In: 0.245, hotEt0In: 0.28 });
  assert.strictEqual(c.beds.length, 8);
  assert.deepStrictEqual(c.emptyBeds, ['g-ff-south-b6']);
  assert.strictEqual(c.lead.bed, '4');
  assert.strictEqual(c.lead.kc, 1.04);
  assert.strictEqual(c.lead.assumed, true);
  assert.strictEqual(c.minutes, 41);
  assert.strictEqual(c.rawMin.bed, '9');
  assert.ok(Math.abs(c.rawMin.rawIn - 0.176) <= 0.005, String(c.rawMin.rawIn));
  assert.strictEqual(c.runsADay, 2);
  assert.ok(Math.abs(c.spread - 1.15) <= 0.02, String(c.spread));
  assert.strictEqual(c.inTune, true);
  assert.strictEqual(c.capped, false);
  const tight = F.valveConsensus(eS, book, { ...zone, maxMinutes: 15 }, '2027-07-02', { et0In: 0.245, hotEt0In: 0.28 });
  assert.strictEqual(tight.hardMax, 30);
  assert.strictEqual(tight.minutes, 30);
  assert.strictEqual(tight.capped, true);
});
t('bedSoilWater (#799 Rules 5 & 6): keeps daily per-bed levels, takes the middle of three meters and the drier of two, never a deep one, ignores unmarked raw sensor %, respects squeeze precedence and crop boundaries', () => {
  const days = [
    { date: '2027-06-30', etcIn: 0.20, appliedIn: 0, rainIn: 0 },
    { date: '2027-07-01', etcIn: 0.20, appliedIn: 0.10, rainIn: 0 },
    { date: '2027-07-02', etcIn: 0.20, appliedIn: 0, rainIn: 0 }
  ];
  const marks = {
    full: { reading: 27, at: '2027-06-25T10:00:00.000Z' },
    refill: { reading: 17, at: '2027-06-25T10:00:00.000Z' }
  };
  const meters = [
    { date: '2027-07-01', at: '2027-07-01T14:00:00.000Z', meterId: 'door', spot: 'door', value: 18, marks },
    { date: '2027-07-01', at: '2027-07-01T14:00:00.000Z', meterId: 'mid', spot: 'middle', value: 25, marks },
    { date: '2027-07-01', at: '2027-07-01T14:00:00.000Z', meterId: 'back', spot: 'back', value: 26, marks },
    { date: '2027-07-01', at: '2027-07-01T14:00:00.000Z', meterId: 'deep', spot: 'middle', value: 16, depthIn: 14 },
    { date: '2027-07-01', at: '2027-07-01T14:00:00.000Z', meterId: 'out', spot: 'out', pctUsable: 10, steppedOut: true },
    { date: '2027-07-02', at: '2027-07-02T14:00:00.000Z', meterId: 'raw', value: 12 }
  ];
  const res = F.bedSoilWater({ bedId: 'b1', crop: 'tomato', tawIn: 1.5, p: 0.4, startLevel: 90 }, days, [], meters);
  assert.strictEqual(res.daily.length, 3);
  assert.strictEqual(res.daily[0].source, 'account');
  assert.strictEqual(res.daily[1].source, 'meter');
  assert.strictEqual(res.daily[1].meterId, 'mid');
  assert.strictEqual(res.daily[1].level, 92);
  assert.strictEqual(res.daily[1].band, 'Ideal');
  assert.strictEqual(res.daily[1].meterCount, 3);
  assert.strictEqual(res.daily[1].meterSpread, 32);
  assert.deepStrictEqual(res.meter.driest, { meterId: 'door', spot: 'door', level: 64, under: 28 });
  assert.deepStrictEqual(res.deep, [{ meterId: 'deep', spot: 'middle', depthIn: 14, date: '2027-07-01', sensor: 16, level: null }]);
  assert.deepStrictEqual(res.bands, { refill: 60, ideal: [68, 96], source: 'meter', markedOn: '2027-06-25' });
  assert.strictEqual(res.daily[2].source, 'account');
  assert.ok(res.daily[2].level > 64 && res.daily[2].level < 92, JSON.stringify(res.daily[2]));
  const levelOf = list => F.bedSoilWater({ bedId: 'b1', crop: 'tomato', tawIn: 1.5, p: 0.4, startLevel: 90 }, days, [], list).daily[1].level;
  assert.strictEqual(levelOf(meters.slice(0, 2)), 64);
  assert.strictEqual(levelOf([...meters.slice(0, 3), { ...meters[2], meterId: 'fourth', value: 27 }]), 92);
  const withSqueeze = F.bedSoilWater({ bedId: 'b1', crop: 'tomato', tawIn: 1.5, p: 0.4, startLevel: 90 }, days, [{ date: '2027-07-01', feel: 'soggy' }], meters);
  assert.strictEqual(withSqueeze.daily[1].source, 'feel');
  assert.strictEqual(withSqueeze.daily[1].level, 100);
  const unmarkedRatio = F.bedSoilWater({ bedId: 'b1', crop: 'tomato', tawIn: 1.5, p: 0.4 }, [], [], [{ date: '2027-07-01', ratio: 0.75 }]);
  assert.strictEqual(unmarkedRatio.source, 'meter');
  assert.strictEqual(unmarkedRatio.bandSource, 'table');
  assert.strictEqual(unmarkedRatio.band, 'Too dry');
  assert.strictEqual(F.waterCropKeyOf(eng, { cropId: 'cover_oats' }), null);
  assert.strictEqual(F.waterCropKeyOf(eng, { cropId: 'mg_pea' }), null);
  assert.strictEqual(F.waterCropKeyOf(eng, { cropId: 'pea' }), 'pea');
  assert.strictEqual(F.waterCropKeyOf(eng, { cropId: 'bean_bush' }), 'bean');
  assert.strictEqual(F.waterCropKeyOf(eng, { cropId: 'salanova' }), 'lettuce');
});
t('a soil mark redone counts from its day on: the days before keep their figure in the bed and the valve', () => {
  const Q = req('equipment.js');
  const start = { probePlacements: { p: { id: 'p', bedId: 'b1', startAt: '2027-06-01T12:00:00.000Z' } } };
  const mark = (book, kind, reading, at) => Q.markMeter(book, 'p', kind, { reading, at }).book;
  let book = mark(start, 'full', 27, '2027-06-20T12:00:00.000Z');
  const reading = (date, value) => ({ date, at: date + 'T14:00:00.000Z', meterId: 'p', bedId: 'b1', value, marks: book.probePlacements.p.marks });
  const days = ['2027-06-24', '2027-06-25', '2027-06-30', '2027-07-01'].map(date => ({ date, etcIn: 0 }));
  const levels = () => F.bedSoilWater({ bedId: 'b1', tawIn: 1.5, p: 0.4 }, days, [], days.map(d => reading(d.date, 18))).daily.map(d => (d.source === 'meter' ? d.level : null));
  assert.deepStrictEqual(levels(), [null, null, null, null]);
  book = mark(book, 'refill', 17, '2027-06-25T21:00:00.000Z');
  assert.deepStrictEqual(levels(), [null, 64, 64, 64]);
  book = mark(book, 'full', 22, '2027-07-01T12:00:00.000Z');
  assert.deepStrictEqual(levels(), [null, 64, 64, 68]);
  const valve = F.soilWaterForward({ kind: 'house', tawIn: 1.5, refill: 60 }, days, { meters: days.map(d => reading(d.date, 18)) });
  assert.deepStrictEqual(valve.daily.slice(1).map(d => d.level), [64, 64, 68]);
});
t('a valve goes by the bed that would dry out first, each bed at its own meters\' level', () => {
  const marks = { full: { reading: 27, at: '2027-06-20T12:00:00.000Z' }, refill: { reading: 17, at: '2027-06-20T12:00:00.000Z' } };
  const at = (bedId, spot, value) => ({ date: '2027-07-01', at: '2027-07-01T14:00:00.000Z', meterId: bedId + spot, bedId, spot, value, marks });
  const level = meters => F.soilWaterForward({ kind: 'house', tawIn: 1.5, refill: 60 }, [{ date: '2027-07-01', etcIn: 0 }], { meters }).level;
  const three = [at('b1', 'door', 17), at('b1', 'middle', 25), at('b1', 'back', 26)];
  assert.strictEqual(level(three), 92);
  assert.strictEqual(level([...three, at('b2', 'middle', 23)]), 84);
});
t('valveConsensus (#799 Rules 5 & 6): reads placed soil meters from book.soil, takes the drier of two meters per bed, ignores readings from days before the marks, and breaks equal-want ties toward the drier bed', () => {
  const marks = {
    full: { reading: 27, at: '2027-07-02T12:00:00.000Z' },
    refill: { reading: 17, at: '2027-07-02T12:00:00.000Z' }
  };
  const probePlacements = {
    pDoor: { id: 'pDoor', gateway: 'Barn', channel: 'soil_ch1', gardenId: 'g-meter-799', bedId: 'g-meter-799-b2', spot: 'door', startAt: '2027-06-01T00:00:00.000Z', marks },
    pMid: { id: 'pMid', gateway: 'Barn', channel: 'soil_ch2', gardenId: 'g-meter-799', bedId: 'g-meter-799-b2', spot: 'middle', startAt: '2027-06-01T00:00:00.000Z', marks }
  };
  const soil = {
    rBefore: { id: 'rBefore', kind: 'soilmoisture', gateway: 'Barn', channel: 'soil_ch2', observedAt: '2027-07-01T10:00:00.000Z', value: 17 },
    rDoor: { id: 'rDoor', kind: 'soilmoisture', gateway: 'Barn', channel: 'soil_ch1', observedAt: '2027-07-02T14:00:00.000Z', value: 25 },
    rMid: { id: 'rMid', kind: 'soilmoisture', gateway: 'Barn', channel: 'soil_ch2', observedAt: '2027-07-02T14:00:00.000Z', value: 18 }
  };
  const { eng: eM, book, beds } = ffPlan('g-meter-799', 2, [
    { bed: 1, cropId: 'tomato', date: '2027-05-01', method: 'tp', tapeLines: 4 },
    { bed: 2, cropId: 'tomato', date: '2027-05-01', method: 'tp', tapeLines: 4 }
  ], {}, { probePlacements, soil });
  const zone = { id: 'z-m799', gardenId: 'g-meter-799', name: 'Metered', beds: beds.map(b => b.id) };
  const days = [
    { date: '2027-07-01', et0In: 0.20, appliedMinutes: 60, rainIn: 0 },
    { date: '2027-07-02', et0In: 0.20, appliedMinutes: 0, rainIn: 0 }
  ];
  const c = F.valveConsensus(eM, book, zone, '2027-07-02', { et0In: 0.20, days });
  const b1 = c.beds.find(b => b.bed === '1');
  const b2 = c.beds.find(b => b.bed === '2');
  assert.strictEqual(b2.soil.daily[0].source, 'account');
  assert.strictEqual(b2.soil.daily[1].source, 'meter');
  assert.strictEqual(b2.soil.daily[1].meterId, 'pMid');
  assert.strictEqual(b2.level, 64);
  assert.strictEqual(b1.source, 'account');
  assert.strictEqual(c.lead.bed, '2');
});
t('one meter for its card: % of usable water on its own marks, the same as its bed gets for the week; no figure unmarked, half marked or deep', () => {
  const marks = { full: { reading: 27, at: '2027-06-20T12:00:00.000Z' }, refill: { reading: 17, at: '2027-06-25T17:00:00.000Z' } };
  const place = extra => ({ id: 'p', gateway: 'Barn', channel: 'soil_ch1', gardenId: 'g-card', bedId: 'g-card-b1', spot: 'middle', depthIn: 6, zoneId: 'z', startAt: '2027-06-01T00:00:00.000Z', ...extra });
  const soil = { r: { id: 'r', kind: 'soilmoisture', gateway: 'Barn', channel: 'soil_ch1', observedAt: '2027-07-02T14:00:00.000Z', value: 18 } };
  const { eng: e, book, beds } = ffPlan('g-card', 1, [{ bed: 1, cropId: 'tomato', date: '2027-05-01', method: 'tp', tapeLines: 4 }], {}, { probePlacements: { p: place({ marks }) }, soil });
  const zone = { id: 'z', gardenId: 'g-card', name: 'Metered', beds: beds.map(b => b.id) };
  book.zones = { z: zone };
  const card = (p, sensor, date = '2027-07-02') => F.meterReading(p, { eng: e, book, date, sensor });
  const got = card(place({ marks }), 18);
  assert.strictEqual(got.reading.pctUsable, F.valveConsensus(e, book, zone, '2027-07-02').beds[0].level);
  assert.deepStrictEqual([got.bands.source, got.bands.fullSensor, got.bands.refillSensor, got.bands.markedOn], ['meter', 27, 17, '2027-06-25']);
  assert.strictEqual(card(place({ marks }), 17).reading.pctUsable, got.bands.refill);
  assert.strictEqual(card(place({ marks }), 27).reading.pctUsable, 100);
  for (const p of [place(), place({ marks: { full: marks.full } }), place({ marks, depthIn: 18 })]) {
    const none = card(p, 18);
    assert.deepStrictEqual([none.reading.pctUsable, none.bands.source, none.bands.refill], [null, 'table', got.bands.refill]);
  }
  assert.strictEqual(card(place({ marks }), 18, '2027-06-24').reading.pctUsable, null);
  assert.deepStrictEqual([got.pctOn('2027-06-24', 18), got.pctOn('2027-06-25', 18)], [null, got.reading.pctUsable]);
  book.zones.z = { ...zone, refill: 58 };
  const own = card(place({ marks }), 18);
  assert.deepStrictEqual([Math.round(own.reading.pctUsable), own.bands.refill, own.bands.ideal[0]], [62, 58, 66]);
});
t('one meter for its card: a bed in no zone has the refill point it would have in one, lettuce as well as tomato', () => {
  for (const cropId of ['lettuce_head', 'tomato']) {
    const { eng: e, book, beds } = ffPlan('g-card', 1, [{ bed: 1, cropId, date: '2027-06-10', method: 'tp', tapeLines: 4 }]);
    const refill = () => F.meterReading({ id: 'p', gardenId: 'g-card', bedId: 'g-card-b1', depthIn: 6, zoneId: 'z' }, { eng: e, book, date: '2027-07-02', sensor: 18 }).bands.refill;
    const alone = refill();
    book.zones = { z: { id: 'z', gardenId: 'g-card', name: 'Metered', beds: beds.map(b => b.id) } };
    assert.deepStrictEqual([cropId, alone], [cropId, F.valveConsensus(e, book, book.zones.z, '2027-07-02').beds[0].refill]);
    assert.strictEqual(refill(), alone);
  }
});
t('soilWaterForward (#800): reads FAO-56 daily balance forward with forecast rain outdoors, ignores rain under cover, clips drainage, and classifies Ideal bands', () => {
  assert.strictEqual(F.idealTarget(50), 77);
  assert.strictEqual(F.idealTarget(55), 80);
  assert.strictEqual(F.idealTarget(60), 82);
  assert.strictEqual(F.rootZoneState(49.9, 50), 'Too dry');
  assert.strictEqual(F.rootZoneState(50, 50), 'Getting dry');
  assert.strictEqual(F.rootZoneState(57.9, 50), 'Getting dry');
  assert.strictEqual(F.rootZoneState(58, 50), 'Ideal');
  assert.strictEqual(F.rootZoneState(83.3, 55), 'Ideal');
  assert.strictEqual(F.rootZoneState(96, 55), 'Too wet');
  assert.strictEqual(F.rootZoneState(98, 55), 'Too wet');
  const dates = ['2027-06-28', '2027-06-29', '2027-06-30', '2027-07-01', '2027-07-02', '2027-07-03', '2027-07-04'];
  const sky = [1, 1, 1, 1.2, 0.7, 1, 1];
  const rain = [0, 0, 0, 0.35, 0, 0, 0];
  const days = dates.map((date, i) => ({ date, etcIn: 0.15 * sky[i], rainIn: rain[i], minutes: 10 }));
  const outSim = F.soilWaterForward({ kind: 'out', tawIn: 1.0, refill: 50, inPerHour: 0.40, startLevel: 100 }, days);
  assert.strictEqual(outSim.etcIn, 1.035);
  assert.strictEqual(outSim.countedRainIn, 0.35);
  assert.strictEqual(outSim.level, 78.2);
  assert.strictEqual(outSim.state, 'Ideal');
  // Covered house ignores rain completely
  const houseSim = F.soilWaterForward({ kind: 'house', tawIn: 1.0, refill: 50, inPerHour: 0.40, startLevel: 100 }, days);
  assert.strictEqual(houseSim.rainIn, 0);
  assert.strictEqual(houseSim.countedRainIn, 0);
  assert.strictEqual(houseSim.level, 43.2);
  assert.strictEqual(houseSim.state, 'Too dry');
  // Rain on an already full Monday clips excess to deep percolation so only stored rain counts
  const wetMon = F.soilWaterForward(
    { kind: 'out', tawIn: 1.0, refill: 50, inPerHour: 0.40, startLevel: 100 },
    [{ date: '2027-06-28', etcIn: 0.15, rainIn: 0.50, minutes: 0 }]
  );
  assert.strictEqual(wetMon.drainedIn, 0.35);
  assert.strictEqual(wetMon.countedRainIn, 0.15);
  assert.strictEqual(wetMon.level, 100);
  // extraMinutes adds a one-off run on the targeted day only
  const withExtra = F.soilWaterForward(
    { kind: 'out', tawIn: 1.0, refill: 50, inPerHour: 0.40, startLevel: 60 },
    [{ date: '2027-07-03', etcIn: 0.20, rainIn: 0, minutes: 0 }, { date: '2027-07-04', etcIn: 0.20, rainIn: 0, minutes: 0 }],
    { extraMinutes: { '2027-07-03': 60 } }
  );
  assert.strictEqual(withExtra.daily[0].minutes, 60);
  assert.strictEqual(withExtra.daily[1].minutes, 0);
  assert.strictEqual(withExtra.level, 60);
});

t('walk problems (#1087 expected example, House A, June 28): thrips and septoria add scouting tasks without moving air, water or the move; wilt adds one task and leaves bed 2 water alone; legacy pests stays', () => {
  const occ = F.units(eng, A, JUN28).climate.occupants;
  const cherry = occ.find(o => F.moveCropOf(eng, o) === 'cherry');
  assert.ok(cherry, 'House A has a cherry tomato planting on June 28');
  const fullBeds = bedsOfMoveCrop(eng, A, 'tomato', JUN28);
  const bed2 = fullBeds.find(id => id === 'house-a-2') || fullBeds[0];
  const bed3 = fullBeds.find(id => id === 'house-a-3') || fullBeds[fullBeds.length - 1];
  const zoned = withWater({
    zones: {
      'z-ha-b2': { id: 'z-ha-b2', gardenId: A, name: 'House A bed 2', beds: [bed2] },
      'z-ha-rest': { id: 'z-ha-rest', gardenId: A, name: 'House A rest', beds: [...new Set(occ.map(o => o.bedId))].filter(id => id !== bed2) }
    }
  });
  const prev = walkFor(zoned, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const baseWalk = walkFor(zoned, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const weekForecast = {
    sun: 0.5,
    days: [
      { date: JUN28, light: 'mixed', highF: 78 },
      { date: '2027-06-29', light: 'dull', highF: 74 },
      { date: '2027-06-30', light: 'mixed', highF: 80 },
      { date: JUL01, light: 'bright', highF: 84 }
    ]
  };
  const common = {
    engine: zoned,
    gardenId: A,
    date: JUN28,
    checkins: [prev],
    state: { lastCheckin: JUN21 },
    houseAir: { highF: 82 },
    forecast: weekForecast,
    referenceMinutes: { 'z-ha-b2': 40, 'z-ha-rest': 40 }
  };

  const bare = F.weekPlan({ ...common, checkin: { ...baseWalk, problems: [] } });
  const withThripsSeptoria = F.weekPlan({
    ...common,
    checkin: {
      ...baseWalk,
      problems: [
        { code: 'thrips', plantingId: cherry.plantingId, bedId: cherry.bedId, severity: 'few' },
        { code: 'septoria', bedId: bed3, severity: 'patches' }
      ]
    }
  });
  const scoutTasks = withThripsSeptoria.tasks.filter(x => x.kind === 'scout');
  assert.strictEqual(scoutTasks.length, 2, JSON.stringify(scoutTasks));
  assert.strictEqual(scoutTasks.find(x => x.code === 'thrips').urgent, false);
  assert.strictEqual(scoutTasks.find(x => x.code === 'septoria').urgent, true);
  assert.deepStrictEqual(withThripsSeptoria.rows.climate, bare.rows.climate);
  assert.deepStrictEqual(withThripsSeptoria.rows.water, bare.rows.water);
  assert.deepStrictEqual(withThripsSeptoria.move, bare.move);

  const withWilt = F.weekPlan({
    ...common,
    checkin: {
      ...baseWalk,
      problems: [{ code: 'wilt', bedId: bed2, severity: 'few' }]
    }
  });
  const wiltTasks = withWilt.tasks.filter(x => x.code === 'wilt');
  assert.strictEqual(wiltTasks.length, 1);
  assert.strictEqual(wiltTasks[0].kind, 'problem');
  assert.deepStrictEqual(
    withWilt.rows.water.find(z => z.unitId === 'z-ha-b2'),
    bare.rows.water.find(z => z.unitId === 'z-ha-b2')
  );
  assert.deepStrictEqual(withWilt.rows.climate, bare.rows.climate);
  assert.deepStrictEqual(withWilt.move, bare.move);

  // Legacy 'pests' walk still reads as before
  const legacy = F.problemSignals([{ code: 'pests', severity: 'few' }]);
  assert.strictEqual(legacy.tasks.length, 1);
  assert.strictEqual(legacy.tasks[0].kind, 'scout');
  assert.strictEqual(legacy.followUps[0].code, 'pests');
});

t('walk feeding signs and fruit troubles (#1088 expected example, House A, June 28): kDef adds one tissue-sample task and leaves Dosatron ratio, ppm and move unchanged; blossomDrop rules out More fruit', () => {
  const occ = F.units(eng, A, JUN28).climate.occupants;
  const bed2 = occ.find(o => o.bedId === 'house-a-2') || occ[0];
  const fullBeds = bedsOfMoveCrop(eng, A, 'tomato', JUN28);
  const allABeds = [...new Set(occ.map(o => o.bedId))];
  const fedEng = withWater({
    zones: { 'z-ha-1': { id: 'z-ha-1', gardenId: A, name: 'House A', beds: allABeds } },
    cropTargets: { tomato_in_ground: { feedMin: 2.0, feedMax: 3.0 } },
    fedBy: { [`garden:${A}`]: 'd1' },
    dosatrons: {
      d1: {
        id: 'd1',
        name: 'House A feed',
        ratio: 100,
        ec: 2.2,
        tanks: { a: { gallons: 5, pounds: 4 } }
      }
    }
  });
  const prev = walkFor(fedEng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const baseWalk = walkFor(fedEng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const feedId = F.units(fedEng, A, JUN28).feeds[0].id;
  assert.strictEqual(feedId, 'd1');
  const common = {
    engine: fedEng,
    gardenId: A,
    date: JUN28,
    links: { [A]: { method: 'bag' } },
    levers: ['climate', 'water', 'feed'],
    checkins: [prev],
    state: { lastCheckin: JUN21 },
    houseAir: { highF: 82 },
    forecast: { sun: 0.5 },
    feedWeek: { [feedId]: { ppmAtEtc: 150, etcIn: 1, plannedIn: 1, ppmNow: 150, ratioNow: 100 } }
  };

  const bare = F.weekPlan({ ...common, checkin: { ...baseWalk, problems: [] } });
  assert.strictEqual(bare.rows.feed[0].status, 'ok');
  assert.deepStrictEqual([bare.rows.feed[0].hold.ratio, bare.rows.feed[0].hold.ppm], [100, 150]);
  const withK = F.weekPlan({
    ...common,
    checkin: {
      ...baseWalk,
      problems: [{ code: 'kDef', plantingId: bed2.plantingId, bedId: bed2.bedId, severity: 'patches' }]
    }
  });
  const kTasks = withK.tasks.filter(x => x.code === 'kDef');
  assert.strictEqual(kTasks.length, 1);
  assert.strictEqual(kTasks[0].text, 'Take a tissue sample.');
  assert.deepStrictEqual(withK.rows.feed, bare.rows.feed);
  assert.deepStrictEqual(withK.move, bare.move);
  assert.strictEqual(withK.tasks.some(x => x.kind === 'lab' && /potassium/i.test(x.text)), false);

  const withDrop = F.weekPlan({
    ...common,
    checkin: {
      ...baseWalk,
      problems: [{ code: 'blossomDrop', bedId: fullBeds[0], severity: 'few' }]
    }
  });
  const moreBare = bare.move.ways.find(w => w.id === 'more');
  const moreDrop = withDrop.move.ways.find(w => w.id === 'more');
  assert.strictEqual(moreBare.ruledOut, '');
  assert.strictEqual(moreDrop.ruledOut, 'Blossoms are dropping. Keep every fruit that sets.');
  assert.deepStrictEqual(withDrop.rows.feed, bare.rows.feed);
  assert.deepStrictEqual(withDrop.rows.climate, bare.rows.climate);
  assert.deepStrictEqual(withDrop.rows.water, bare.rows.water);
});
t('leaf disease jobs (#1112 expected example, House B, June 28): Remove affected leaves runs only for the crop with a flagged leaf disease, never for pests or non-leaf diseases, and an uncropped old find keeps house-wide allowed crops', () => {
  const occB = F.units(eng, B, JUN28).climate.occupants;
  const cuke = occB.find(o => o.crop === 'cucumber');
  const pep = occB.find(o => o.crop === 'pepper');
  const basil = occB.find(o => o.crop === null);
  assert.ok(cuke && pep && basil, 'House B holds cucumber, pepper and an unprofiled crop on June 28');

  const baseWalkB = walkFor(eng, B, JUN28, { cucumber: { headScale: 0 }, pepper: { headScale: 0 } });
  const runB = problems => F.weekPlan({
    engine: eng,
    gardenId: B,
    date: JUN28,
    checkin: { ...baseWalkB, problems },
    state: { lastCheckin: JUN21 },
    forecast: { sun: 0.5 }
  });

  // Expected example: thrips on peppers + powderyMildew on cucumbers, few each -> removeAffected once on cucumber only; both keep scout tasks
  const ex = runB([
    { code: 'thrips', plantingId: pep.plantingId, bedId: pep.bedId, severity: 'few' },
    { code: 'powderyMildew', plantingId: cuke.plantingId, bedId: cuke.bedId, severity: 'few' }
  ]);
  const exRemove = ex.jobs.filter(j => j.id === 'removeAffected');
  assert.deepStrictEqual(exRemove.map(j => j.crop), ['cucumber']);
  assert.strictEqual(exRemove[0].label, 'Remove affected leaves');
  const exScout = ex.tasks.filter(x => x.kind === 'scout');
  assert.deepStrictEqual(exScout.map(x => x.code).sort(), ['powderyMildew', 'thrips']);
  assert.strictEqual(exScout.find(x => x.code === 'thrips').text, F.PROBLEMS.thrips.signals.task);
  assert.strictEqual(exScout.find(x => x.code === 'thrips').urgent, false);
  assert.strictEqual(exScout.find(x => x.code === 'powderyMildew').text, F.PROBLEMS.powderyMildew.signals.task);
  assert.strictEqual(exScout.find(x => x.code === 'powderyMildew').urgent, false);
  assert.deepStrictEqual(ex.problems.followUps.map(f => f.code).sort(), ['powderyMildew', 'thrips']);

  // Pests alone (legacy 'pests' and named pests) never suggest removeAffected, while keeping scout tasks and follow-ups
  const occA = F.units(eng, A, JUN28).climate.occupants;
  const tom = occA.find(o => o.crop === 'tomato');
  const tomWalk = walkFor(eng, A, JUN28, { tomato: { headScale: 0 }, cherry: { headScale: 0 } });
  for (const pestCode of ['pests', 'thrips', 'aphids', 'mites', 'whitefly', 'russetMites', 'broadMites', 'leafminers', 'caterpillars', 'fungusGnats']) {
    const w = F.weekPlan({
      engine: eng,
      gardenId: A,
      date: JUN28,
      checkin: { ...tomWalk, problems: [{ code: pestCode, plantingId: tom.plantingId, severity: 'few' }] },
      state: { lastCheckin: JUN21 },
      forecast: { sun: 0.5 }
    });
    assert.deepStrictEqual(w.jobs.filter(j => j.id === 'removeAffected'), [], `${pestCode} must not suggest removeAffected`);
    assert.strictEqual(w.tasks.filter(x => x.kind === 'scout' && x.code === pestCode).length, 1, `${pestCode} keeps its scout task`);
  }

  // Non-leaf diseases never suggest removeAffected, while keeping their tasks, urgency, follow-ups and air/soil signals
  const nonLeafDiseases = [
    'grayMold', 'grayMoldFruit', 'ghostSpot', 'gummyStem', 'pith', 'rootRot',
    'bacterialCanker', 'tswv', 'lateBlight', 'bacterial', 'bactSpeck', 'bactSpot', 'angularLeafSpot'
  ];
  for (const code of nonLeafDiseases) {
    const sig = F.problemSignals([{ code, crop: 'tomato', severity: 'patches' }]);
    const jobs = F.cropWork({ read: { crops: [{ crop: 'tomato' }, { crop: 'cucumber' }, { crop: 'pepper' }] }, state: {}, flags: [], problems: sig });
    assert.deepStrictEqual(jobs.filter(j => j.id === 'removeAffected'), [], `${code} must not suggest removeAffected`);
    assert.strictEqual(sig.tasks.length, 1, `${code} keeps its scout task`);
    assert.strictEqual(sig.tasks[0].kind, 'scout');
    assert.strictEqual(sig.tasks[0].urgent, true);
  }
  const gm = F.problemSignals([{ code: 'grayMold', crop: 'tomato', severity: 'patches' }]);
  assert.deepStrictEqual([gm.airDrier, gm.noLater, gm.leafDiseases, gm.leafDiseaseAny], [true, true, [], false]);
  assert.strictEqual(gm.tasks[0].text, 'Remove affected leaves; scout again in 3 days.');
  assert.strictEqual(gm.followUps[0].ask, 'Is the botrytis spreading?');

  // Each of the five flagged leaf diseases triggers removeAffected only on the crop that has it
  for (const [code, crop] of [['leafMold', 'tomato'], ['septoria', 'tomato'], ['earlyBlight', 'tomato'], ['downyMildew', 'cucumber'], ['powderyMildew', 'pepper']]) {
    const sig = F.problemSignals([{ code, crop, severity: 'few' }]);
    const jobs = F.cropWork({ read: { crops: [{ crop: 'tomato' }, { crop: 'cucumber' }, { crop: 'pepper' }] }, state: {}, flags: [], problems: sig });
    assert.deepStrictEqual(jobs.filter(j => j.id === 'removeAffected').map(j => j.crop), [crop], `${code} on ${crop} only`);
  }
  const dm = F.problemSignals([{ code: 'downyMildew', crop: 'cucumber', severity: 'few' }]);
  assert.deepStrictEqual([dm.airDrier, dm.noLater], [true, true]);

  // An old find with no crop keeps removeAffected for every crop in the house that the job allows
  const oldB = runB([{ code: 'powderyMildew', bedId: cuke.bedId, severity: 'few' }]);
  assert.deepStrictEqual(oldB.jobs.filter(j => j.id === 'removeAffected').map(j => j.crop).sort(), ['cucumber', 'pepper']);
  const oldDirect = F.cropWork({
    read: { crops: [{ crop: 'tomato' }, { crop: 'cucumber' }, { crop: 'pepper' }] },
    state: {},
    flags: [],
    problems: F.problemSignals([{ code: 'leafMold', severity: 'few' }])
  });
  assert.deepStrictEqual(oldDirect.filter(j => j.id === 'removeAffected').map(j => j.crop).sort(), ['cucumber', 'pepper', 'tomato']);

  // A leaf disease on an unprofiled crop (basil) does not spill removeAffected onto cucumbers or peppers
  const onBasil = runB([{ code: 'powderyMildew', plantingId: basil.plantingId, bedId: basil.bedId, severity: 'few' }]);
  assert.deepStrictEqual(onBasil.jobs.filter(j => j.id === 'removeAffected'), []);
  assert.strictEqual(onBasil.tasks.filter(x => x.kind === 'scout' && x.code === 'powderyMildew').length, 1);

  // An uncropped pest alongside a cropped leaf disease still limits removeAffected to the crop with the leaf disease
  const mixed = runB([
    { code: 'thrips', severity: 'few' },
    { code: 'powderyMildew', plantingId: cuke.plantingId, severity: 'few' }
  ]);
  assert.deepStrictEqual(mixed.jobs.filter(j => j.id === 'removeAffected').map(j => j.crop), ['cucumber']);
});

t('houseMove silent houseAir never counts as cool and bed-scoped tissue test stays on its own beds (#1012)', () => {
  const fullBeds = bedsOfMoveCrop(eng, A, 'tomato', JUN28);
  const cherryBeds = bedsOfMoveCrop(eng, A, 'cherry', JUN28);
  const prevLush = walkFor(eng, A, JUN21, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });
  const nowLush = walkFor(eng, A, JUN28, { tomato: { headScale: 1 }, cherry: { headScale: 0 } });

  // Silent cool house never claims houseAir or supplies dull light
  const silentCool = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: walkFor(eng, A, JUN28, { tomato: { headScale: -1 }, cherry: { headScale: 0 } }),
    checkins: [walkFor(eng, A, JUN21, { tomato: { headScale: -1 }, cherry: { headScale: 0 } })],
    houseAir: { highF: 76, light: 'dull', silent: true }
  });
  assert.ok(!silentCool.rests.includes('houseAir'), 'silent cool house must not add houseAir to rests');
  assert.notStrictEqual(silentCool.first && silentCool.first.id, 'cooler', 'silent dull house must not trigger Cooler, day and night');

  // Silent house that already hit 86° still rules out Warmer days
  const silentHot = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: nowLush,
    checkins: [prevLush],
    houseAir: { highF: 86, silent: true }
  });
  assert.match(silentHot.ways.find(w => w.id === 'days').ruledOut, /86/);
  assert.strictEqual(silentHot.first && silentHot.first.id, 'drier');

  // Bed-scoped tissue test on cherry beds does not rule out full-size tomato Stronger feed; matching fullBeds does
  const cherryOnly = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: nowLush,
    checkins: [prevLush],
    evidence: { tissue: { date: '2027-06-20', bedIds: cherryBeds, values: { N: 6.2 } }, ranges: { N: [3.5, 5.0] } }
  });
  assert.strictEqual(cherryOnly.ways.find(w => w.id === 'feed').ruledOut, '');
  const fullOnly = F.houseMove({
    engine: eng,
    gardenId: A,
    date: JUN28,
    checkin: nowLush,
    checkins: [prevLush],
    evidence: { tissue: { date: '2027-06-20', bedIds: fullBeds, values: { N: 6.2 } }, ranges: { N: [3.5, 5.0] } }
  });
  assert.strictEqual(fullOnly.ways.find(w => w.id === 'feed').ruledOut, 'Leaf or sap test shows nitrogen is already high.');
});
// ── the feed at the dripper, and a new recipe at the fill (#856) ──
/* House B in bags on a pair of 20 gallon tanks of 5-11-26 and calcium nitrate, which lasts 10 days and was last filled on May 4, so it is
   due on May 14: the day after DATE. On DATE its cucumber and peppers are 40 days in. */
const D856 = req('dosatrons.js'), L856 = req('labtests.js'), A856 = req('advicelog.js'), K856 = req('walklog.js');
const bagged = { ...plan, beds: plan.beds.map(b => (b.gardenId === B ? { ...b, media: 'bag' } : b)) }, engBags = E.create(bagged, Lib);
let marks856 = 0;
const markOn = (day, hour, on = plan) => ({ at: `2027-${day}T${hour}:00:00.000Z`, entered: `2027-${day}T${hour}:00:00.000Z`, plan: on });
const fillOn = (book, id, day, hour, on) => D856.refill(book, id, { ...markOn(day, hour, on), id: () => `fill${++marks856}` });
const emptyOn = (book, id, day, hour, on) => ['a', 'b'].reduce((b, slot) => D856.empty(b, id, slot, { ...markOn(day, hour, on), id: `out${++marks856}` }), book);
const shelf856 = ids => Object.fromEntries(ids.map(id => [id, W799.product(id, D856.PRODUCTS[id])]));
const KNO3 = 'potassium-nitrate', EPSOM = 'epsom-salt', CALCIUM = 'calcium-nitrate';
const pairIn = (garden, formula, on) => {
  let book = D856.save({ products: shelf856([KNO3, EPSOM, CALCIUM]) }, 'd', { name: 'Pair', formula, tanks: { a: { gallons: 20 }, b: { gallons: 20 } } });
  book = fillOn(D856.feedPlace(book, 'garden', garden, 'd'), 'd', '04-24', '16', on);
  return fillOn(emptyOn(book, 'd', '05-04', '16', on), 'd', '05-04', '18', on);
};
const bags856 = pairIn(B, 'fruiting', bagged);
const guideB = (book, day = DATE) => F.feedGuide({ engine: engBags, book }, 'd', day);
const elementIn = (guide, el) => guide.elements.find(e => e.el === el);
const labB = (book, id, kind, date, analyte, value, range) => L856.save(book, id, { kind, date, gardenId: B, bedIds: [], readings: [{ analyte, value: String(value), unit: 'ppm', range, method: 'Meter' }] }, bagged);
const lowK = (book, id, date, kind = 'sap') => labB(book, id, kind, date, 'Potassium', 2100, [3000, 4000]);
const answered = (book, fate, day = DATE) => {
  const { suggestion } = guideB(book, day);
  return A856.answerFeed(book, 'farm', day, { dosatronId: 'd', fate, from: 'as it is', to: 'as suggested', recipe: suggestion.next, basis: suggestion.basis, seen: suggestion.seen, at: `${day}T20:00:00.000Z` });
};
const drainOn = (book, day, ec) => K856.drain(book, K856.keyOf(B, day), 'pepper', { inOz: 32, outOz: 8, ec, at: `${day}T15:00:00.000Z` });
const saltStep = guide => guide.suggestion?.recipe.map(r => [r.tank, r.product, r.lbPerGal, r.lbFullTank]);

t('a feed’s ppm stands beside what crops in bags want at their age, and beds in the ground have no such aim', () => {
  const guide = guideB(bags856), k = elementIn(guide, 'K');
  assert.deepEqual([k.ppm, k.aim, k.heading], [210.1, [200, 350], 'no test']);
  assert.deepEqual([guide.fillDay, guide.suggestion], ['2027-05-14', null]);
  // the cucumber's own nitrogen in its first five weeks has no published figure, so the two crops together have none
  assert.deepEqual([elementIn(guideB(bags856, '2027-05-04'), 'N').aim, elementIn(guideB(bags856, '2027-05-04'), 'K').aim], [null, [150, 350]]);
  assert.equal(elementIn(F.feedGuide({ engine: eng, book: bags856 }, 'd', DATE), 'K').aim, null);
});
t('one low potassium test adds 1/16 lb of potassium nitrate a gallon at the next fill, and a second that agrees 1/8 lb', () => {
  const one = guideB(lowK(bags856, 's1', '2027-05-08'));
  assert.deepEqual(saltStep(one), [[2, 'Potassium nitrate', 0.0625, 1.25]]);
  assert.deepEqual(one.suggestion.change, [{ el: 'K', ppm: 14.3 }, { el: 'N', ppm: 5.1 }]);
  assert.deepEqual([one.suggestion.basis, one.suggestion.atFill, one.suggestion.answer], ['one', '2027-05-14', 'waiting']);
  const two = guideB(lowK(lowK(bags856, 's1', '2027-05-08'), 's2', '2027-05-10'));
  assert.deepEqual([saltStep(two), two.suggestion.basis], [[[2, 'Potassium nitrate', 0.125, 2.5]], 'agree']);
  // drain EC under what the roots want agrees with a test, and by itself points at nothing
  const drained = (book, ec) => guideB(drainOn(book, '2027-05-10', ec));
  assert.deepEqual([elementIn(drained(bags856, 2.5), 'K').heading, drained(bags856, 2.5).suggestion], ['no test', null]);
  assert.equal(elementIn(drained(labB(bags856, 's1', 'sap', '2027-05-08', 'Potassium', 3500, [3000, 4000]), 2.5), 'K').heading, 'steady');
  assert.deepEqual([2.5, 3.8, 4.6].map(ec => elementIn(drained(lowK(bags856, 's1', '2027-05-08'), ec), 'K')).map(k => [k.heading, k.readings]), [['falling', 2], ['falling', 1], ['disagree', 2]]);
});
t('readings that disagree, a newer one that is in range, a full tank and a switched-off autopilot each suggest nothing', () => {
  const low = lowK(bags856, 's1', '2027-05-08');
  const against = guideB(labB(low, 't1', 'tissue', '2027-05-09', 'Potassium', 6, [2, 4]));
  assert.deepEqual([elementIn(against, 'K').heading, against.suggestion], ['disagree', null]);
  const healed = guideB(labB(low, 's2', 'sap', '2027-05-10', 'Potassium', 3500, [3000, 4000]));
  assert.deepEqual([elementIn(healed, 'K').heading, healed.suggestion], ['steady', null]);
  assert.equal(guideB(low, '2027-05-10').suggestion, null);
  assert.equal(guideB(D856.save(low, 'd', { ...D856.one(low, 'd'), autopilot: false })).suggestion, null);
  assert.equal(guideB(lowK(bags856, 'old', '2027-04-05')).suggestion, null);
});
t('a test with no range of its own speaks once it has moved more than a tenth from the last one like it', () => {
  const plain = (book, id, date, value) => labB(book, id, 'soil-extract', date, 'Magnesium', value);
  const heading = value => elementIn(guideB(plain(plain(bags856, 'e1', '2027-04-20', 40), 'e2', '2027-05-10', value)), 'Mg').heading;
  assert.deepEqual([heading(30), heading(38), heading(50)], ['falling', 'steady', 'rising']);
});
t('a step is held back in words where the salt is not on the shelf or brings another element that is high', () => {
  const low = lowK(bags856, 's1', '2027-05-08'), why = guide => elementIn(guide, 'K').basis.at(-1).text;
  const bare = guideB({ ...low, products: shelf856([EPSOM, CALCIUM]) });
  assert.deepEqual([bare.suggestion, /not among your fertilizers/.test(why(bare))], [null, true]);
  const leafy = guideB(labB(low, 't1', 'tissue', '2027-05-09', 'Nitrogen', 6.5, [4, 6]));
  assert.deepEqual([leafy.suggestion, /also moves nitrogen/.test(why(leafy))], [null, true]);
});
t('a salt is held back by what it holds itself, also where the blend beside it does not say how much of that it has', () => {
  const leaf = (book, id, analyte, value, range) => labB(book, id, 'tissue', '2027-05-08', analyte, value, range), blend = pairIn(B, 'tomato', bagged), short = leaf(blend, 't1', 'Magnesium', 0.2, [0.3, 0.6]);
  assert.deepEqual([elementIn(guideB(short), 'S')?.ppm ?? null, saltStep(guideB(short)).map(r => r[1])], [null, ['Epsom salt']]);
  const high = guideB(leaf(short, 't2', 'Sulfur', 1.4, [0.3, 0.8]));
  assert.deepEqual([high.suggestion, /also moves sulfur/.test(elementIn(high, 'Mg').basis.at(-1).text)], [null, true]);
});
t('only a drain check is read as the drain’s EC: a pour-through or a lab’s stands for neither side', () => {
  const checked = (method, ec) => elementIn(guideB(W799.saveFertilityCheck(lowK(bags856, 's1', '2027-05-08'), { id: 'c1', bedId: bedOfCrop(B, 'pepper'), cropId: 'pepper', plantingId: '', date: '2027-05-10', method, ec }, bagged)), 'K');
  assert.deepEqual([['drain', 2], ['pour', 2], ['lab', 2], ['pour', 5]].map(([method, ec]) => checked(method, ec)).map(k => [k.heading, k.readings]), [['falling', 2], ['falling', 1], ['falling', 1], ['falling', 1]]);
});
t('nothing is asked about a tank that was filled today, though the other one of the pair is still to be filled', () => {
  const low = lowK(bags856, 's1', '2027-05-08'), out = emptyOn(low, 'd', '05-14', '16', bagged);
  const filled = slot => D856.refill(out, 'd', { ...markOn('05-14', '18', bagged), id: () => `fill${++marks856}`, slots: [slot] });
  assert.deepEqual(saltStep(guideB(out, '2027-05-14')), [[2, 'Potassium nitrate', 0.0625, 1.25]]);
  assert.deepEqual([saltStep(guideB(filled('a'), '2027-05-14')), guideB(filled('b'), '2027-05-14').suggestion], [[[2, 'Potassium nitrate', 0.0625, 1.25]], null]);
  assert.ok(guideB(D856.empty(filled('b'), 'd', 'b', { ...markOn('05-23', '16', bagged), id: `out${++marks856}` }), '2027-05-23').suggestion);
  // where only the calcium is ever marked empty, nobody knows how long the other tank lasts, and it is asked about with the calcium
  const calcium = (book, day) => D856.empty(book, 'd', 'a', { ...markOn(day, '16', bagged), id: `out${++marks856}` }), once = D856.save({ products: shelf856([KNO3, EPSOM, CALCIUM]) }, 'd', { name: 'Pair', formula: 'fruiting', tanks: { a: { gallons: 20 }, b: { gallons: 20 } } });
  const halfSaid = calcium(fillOn(D856.feedPlace(once, 'garden', B, 'd'), 'd', '05-04', '16', bagged), '05-14');
  assert.deepEqual(saltStep(guideB(lowK(halfSaid, 's1', '2027-05-08'), '2027-05-14')), [[2, 'Potassium nitrate', 0.0625, 1.25]]);
});
t('a leaf that looks short of potassium on two walks is one reading, and says nothing more once it looks better', () => {
  const find = (book, day) => K856.problem(book, B, day, { code: 'kDef', id: `find-${day}`, beds: [bedOfCrop(B, 'pepper')], at: `${day}T15:00:00.000Z` });
  const seen = find(find(bags856, '2027-05-05'), '2027-05-12'), k = elementIn(guideB(seen), 'K');
  assert.deepEqual([k.heading, k.readings], ['falling', 1]);
  const better = K856.answer(seen, B, '2027-05-13', { walk: K856.keyOf(B, '2027-05-12'), find: 'find-2027-05-12', answer: 'better', at: '2027-05-13T15:00:00.000Z' });
  assert.equal(elementIn(guideB(better), 'K').readings, 1);   // the first find was not asked about again
  const both = K856.answer(better, B, '2027-05-13', { walk: K856.keyOf(B, '2027-05-05'), find: 'find-2027-05-05', answer: 'gone', at: '2027-05-13T15:05:00.000Z' });
  assert.equal(elementIn(guideB(both), 'K').heading, 'no test');
});
t('a recipe said yes to goes in at the fill and uses its reading up; a test that was still at the lab then earns the other half', () => {
  const yes = answered(lowK(bags856, 's1', '2027-05-08'), 'approved');
  assert.deepEqual([guideB(yes).suggestion.answer, saltStep(guideB(yes))], ['accepted', [[2, 'Potassium nitrate', 0.0625, 1.25]]]);
  const filled = fillOn(emptyOn(yes, 'd', '05-14', '16', bagged), 'd', '05-14', '18', bagged), later = guideB(filled, '2027-05-22');
  assert.deepEqual([elementIn(later, 'K').ppm, elementIn(later, 'K').heading, later.suggestion], [224.4, 'no test', null]);
  const back = guideB(lowK(filled, 's2', '2027-05-12'), '2027-05-22');
  assert.deepEqual(back.suggestion.recipe.map(r => [r.product, r.from, r.to]), [['Potassium nitrate', 0.0625, 0.125]]);
});
t('a recipe said no to stays away until a reading it was not told of comes in', () => {
  const no = answered(lowK(bags856, 's1', '2027-05-08'), 'declined');
  assert.equal(guideB(no).suggestion, null);
  assert.deepEqual(saltStep(guideB(lowK(no, 's2', '2027-05-10'))), [[2, 'Potassium nitrate', 0.125, 2.5]]);
  // the drain gone low since then is something new, and one that was low already is not
  assert.deepEqual(saltStep(guideB(drainOn(no, '2027-05-11', 2.5))), [[2, 'Potassium nitrate', 0.125, 2.5]]);
  const knew = answered(drainOn(lowK(bags856, 's1', '2027-05-08'), '2027-05-10', 2.5), 'declined');
  assert.equal(guideB(drainOn(knew, '2027-05-12', 2.4)).suggestion, null);
});
/* House A's tomatoes stand in the ground on calcium nitrate and potassium nitrate: a soil test and the water of the week make the recipe. */
const ground856 = pairIn(A, 'nitrates', plan), guideA = (book, day = DATE) => F.feedGuide({ engine: eng, book }, 'd', day);
const soilA = (book, readings) => L856.save(book, 'soil', { kind: 'soil', date: '2027-03-10', gardenId: A, bedIds: [], readings }, plan);
const morganK = value => ({ analyte: 'Potassium', value: String(value), unit: 'lb/A', method: 'Modified Morgan' });
const poundsOf856 = guide => guide.suggestion && { a: guide.suggestion.next.a?.[CALCIUM] || 0, b: guide.suggestion.next.b?.[KNO3] || 0 };
t('a tomato in the ground gets its potassium by the soil test’s class: none asked for at medium, more at low, none given at over', () => {
  assert.deepEqual([guideA(ground856).suggestion, guideA(soilA(ground856, [morganK(500)])).suggestion], [null, null]);
  assert.deepEqual(poundsOf856(guideA(soilA(ground856, [morganK(300)]))), { a: 0.435, b: 0.725 });
  assert.deepEqual(poundsOf856(guideA(soilA(ground856, [morganK(1300)]))), { a: 0.65 + 0.425, b: 0 });
  assert.equal(guideA(soilA(ground856, [morganK(300)]), '2027-04-20').suggestion, null);   // 17 days in: too young for the weekly nitrogen
});
t('a tomato in the ground gets the week’s nitrogen over the week’s water, less the nitrate a soil test found', () => {
  const zone = { id: 'za', gardenId: A, name: 'Tomatoes', beds: plan.beds.filter(b => b.gardenId === A && b.active !== false).map(b => b.id), rate: 1, on: true };
  const watered = book => A856.approveWeek({ ...book, zones: { za: zone } }, DATE, { zones: { za: { minutesADay: 30, minutesARun: 15, runsADay: 2, state: 'ok', startLevel: 1 } }, at: '2027-05-10T12:00:00.000Z' });
  const ground = W799.bedBasis(eng, plan.gardens.find(g => g.id === A)), sqft = zone.beds.reduce((sum, id) => sum + ground.areaOf(id), 0);
  const ppmFor = lb => lb * 453592.37 / (30 * 7 * 3.785411784 * 1000 / sqft);   // the same pounds in the same water, by the gallon
  const asked = book => { const { suggestion } = guideA(watered(book)); return suggestion && D856.elements(book, D856.withRecipe(D856.one(book, 'd'), suggestion.next)).N; };
  assert.ok(Math.abs(asked(soilA(ground856, [morganK(500)])) - ppmFor(0.25)) < 2, `${asked(soilA(ground856, [morganK(500)]))} against ${ppmFor(0.25)}`);
  assert.ok(Math.abs(asked(soilA(ground856, [morganK(500), { analyte: 'Nitrate-N', value: '30', unit: 'ppm' }])) - ppmFor(0.25 * 0.8)) < 2);   // 30 ppm is 60 lb an acre of the season's 300
});
t('a recipe from a soil test that was said no to stays away when only the water changes, and comes back with a new test', () => {
  const zone = { id: 'za', gardenId: A, name: 'Tomatoes', beds: plan.beds.filter(b => b.gardenId === A && b.active !== false).map(b => b.id), rate: 1, on: true };
  const watered = (book, minutes) => A856.approveWeek({ ...book, zones: { za: zone } }, DATE, { zones: { za: { minutesADay: minutes, minutesARun: minutes / 2, runsADay: 2, state: 'ok', startLevel: 1 } }, at: '2027-05-10T12:00:00.000Z' });
  const first = watered(soilA(ground856, [morganK(300)]), 30), { suggestion } = guideA(first);
  const no = A856.answerFeed(first, 'farm', DATE, { dosatronId: 'd', fate: 'declined', from: 'as it is', to: 'as suggested', recipe: suggestion.next, basis: suggestion.basis, seen: suggestion.seen, at: `${DATE}T20:00:00.000Z` });
  assert.notDeepEqual(poundsOf856(guideA(watered(first, 24))), poundsOf856(guideA(first)));
  assert.deepEqual([30, 24].map(minutes => guideA(watered(no, minutes)).suggestion), [null, null]);
  const again = readings => guideA(L856.save(watered(no, 24), 'soil2', { kind: 'soil', date: '2027-05-09', gardenId: A, bedIds: [], readings }, plan)).suggestion;
  assert.ok(again([morganK(300)]));
  const sameDay = L856.save(no, 'soil2', { kind: 'soil', date: '2027-03-10', gardenId: A, bedIds: [], readings: [morganK(300)] }, plan);
  assert.ok(guideA(sameDay).suggestion, 'a second bed’s test of that day is a new test');
  assert.ok(again([{ analyte: 'Nitrate-N', value: '30', unit: 'ppm' }]));
});
finished = true;

