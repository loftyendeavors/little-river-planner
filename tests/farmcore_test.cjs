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
const thinTomatoes = (u) => u.climate.occupants.filter(o => o.crop === 'tomato').map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, headMm: 8 }));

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
t('thin heads read as running to fruit; the lean steps toward leaf and the day comes down', () => {
  const u = F.units(eng, A, DATE), entries = thinTomatoes(u);
  assert.strictEqual(F.readHouse({ date: DATE, entries }, [], u.climate.occupants).balance, 'fruity');
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, entries }, forecast: { sun: 0.5 } });
  assert.deepStrictEqual([w.lean, w.direction, w.lever], [-1, 'leaf', 'climate']);
  assert.ok(w.rows.climate.day.target < F.climateFor(u.climate, { sun: 0.5, lean: 0 }).day.target);
});
t('pace: clusters below a variety\'s normal warm day and night by a step', () => {
  const u = F.units(eng, A, DATE);
  const entry = n => u.climate.occupants.map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, headMm: 11, newClusters: n }));
  const past = ['2027-04-29', '2027-05-06'].map(d => ({ date: d, gardenId: A, entries: entry(1) }));
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: entry(0) }, checkins: past, forecast: { sun: 0.5 } });
  assert.deepStrictEqual([w.read.pace, w.pace, w.rows.climate.night.layers.pace], ['slow', 1, 1]);
  assert.deepStrictEqual([F.paceStep(2, 'slow'), F.paceStep(2, 'on')], [2, 1]);
});

// ── readings ──
t('a variety that always runs thick is judged against its own normal', () => {
  const p = F.PROFILES.tomato, h = [{ varietyId: 'v', headMm: 13 }, { varietyId: 'v', headMm: 13.2 }];
  assert.strictEqual(F.readPlant({ varietyId: 'v', headMm: 12.8 }, h, p).balance, 'balanced');
  assert.strictEqual(F.readPlant({ varietyId: 'v', headMm: 12.8 }, [], p).balance, 'leafy');
});
t('head by slider: past ±1 reads fruity or leafy; the caliper corrects the eye; together the caliper wins', () => {
  const p = F.profileOf('tomato');
  const h = [{ varietyId: 'v', headMm: 10.5 }, { varietyId: 'v', headMm: 11 }];
  assert.strictEqual(F.readPlant({ varietyId: 'v', headScale: -1.5 }, h, p).balance, 'fruity');
  const eyed = [{ varietyId: 'v', headMm: 11, headScale: -1 }, { varietyId: 'v', headMm: 11, headScale: -1 }];
  assert.strictEqual(F.eyeBias(eyed, 'v', p).bias, -1);
  assert.deepStrictEqual(F.readPlant({ varietyId: 'v', headScale: -1.5 }, eyed, p).balance, 'balanced');
  assert.strictEqual(F.readPlant({ varietyId: 'v', headMm: 11, headScale: -2 }, h, p).basis, 'variety normal');
});
t('modes: a missed walk holds the plan a week; two fall back to follow; no crop is guard', () => {
  assert.strictEqual(F.modeOf({ lean: -1, mode: 'lean', lastCheckin: '2027-05-03' }, DATE, true).held, true);
  assert.deepStrictEqual(['mode', 'lean'].map(k => F.modeOf({ lean: -1, mode: 'lean', lastCheckin: '2027-04-20' }, DATE, true)[k]), ['follow', 0]);
  assert.strictEqual(F.modeOf({}, DATE, false).mode, 'guard');
});
t('one lever at a time, fastest first, moving on only when the plant did not answer', () => {
  const on = ['climate', 'water', 'feed'];
  assert.strictEqual(F.chooseLever({ direction: 'fruit', enabled: on }), 'climate');
  assert.strictEqual(F.chooseLever({ direction: 'fruit', enabled: on, last: { lever: 'climate', direction: 'fruit', answered: false } }), 'water');
  assert.strictEqual(F.chooseLever({ direction: 'leaf', enabled: on, last: { lever: 'water', direction: 'fruit', answered: false } }), 'climate');
});

// ── water and feed ──
t('feed in bags: a shared Dosatron sits in the band both crops share, said as a dial ratio; a clash proposes nothing', () => {
  const src = { ...F.units(eng, B, DATE).feeds[0], strength: 2.0, ratio: 100 };
  const f = F.feedFor(src, { lean: 1, enabled: ['feed'], cropTargets: { pepper: [2.0, 3.0], cucumber: [1.8, 2.6] }, waterEC: 0.3 });
  assert.deepStrictEqual([f.band, f.targetEC, f.task.to], [[2.0, 2.6], 2.4, '1:81']);
  assert.strictEqual(F.feedFor(src, { enabled: ['feed'], cropTargets: { pepper: [2.8, 3.2], cucumber: [1.8, 2.4] } }).status, 'clash');
});
t('water: light scales the run; a later last run is refused on a damp night', () => {
  const z = { ...F.units(eng, A, DATE).zones[0], referenceMinutes: 60 };
  assert.ok(Math.abs(F.waterFor(z, { sun: 0.9 }).factor / F.waterFor(z, { sun: 0.1 }).factor - 3) < 0.1);   // factors are rounded to 0.01
  assert.strictEqual(F.waterFor(z, { sun: 0.5, lean: -1 }).lastRunHoursBeforeSunset, 3);
  assert.strictEqual(F.waterFor(z, { sun: 0.5, lean: -1, dewRisk: true }).lastRunHoursBeforeSunset, 4);
});
t('crops that pull apart: climate and the shared Dosatron hold; each crop steers through its own zone', () => {
  const w = F.weekPlan({ engine: withWater(ZONES_B()), gardenId: B, date: DATE, links: { [B]: { method: 'bag' } }, state: { leanByCrop: { pepper: 1, cucumber: -1 }, lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 }, levers: ['climate', 'water', 'feed'] });
  assert.deepStrictEqual([w.agree, w.lever, w.rows.climate.lean], [false, 'water', 0]);
  assert.strictEqual(w.rows.water.find(z => z.unitId === 'zp').lastRunHoursBeforeSunset, 3);
  assert.strictEqual(w.rows.water.find(z => z.unitId === 'zc').lastRunHoursBeforeSunset, 1);
  assert.ok(/Pepper to fruit/.test(F.digest(w, {}).headline));
});
t('FAO-56: Table 22 depletion at 5 mm a day, more allowed when the crop drinks less; a squeeze test overrules the account', () => {
  assert.deepStrictEqual([F.depletionP('tomato', 5), F.depletionP('pepper', 5), F.depletionP('cucumber', 5), F.depletionP('tomato', 2)], [0.4, 0.3, 0.5, 0.52]);
  const days = ['2027-05-10', '2027-05-11', '2027-05-12'].map(date => ({ date, etcIn: 0.1, appliedIn: 0 }));
  assert.deepStrictEqual(['rawIn', 'drIn', 'state'].map(k => F.soilWater({ method: 'soil', crop: 'tomato' }, days)[k]), [0.85, 0.72, 'ok']);
  assert.strictEqual(F.soilWater({ method: 'soil', crop: 'tomato' }, days, [{ date: '2027-05-12', feel: 'soggy' }]).state, 'saturated');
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
t('tanks: one that runs out before the walk brings a refill forward, sized to reach the walk', () => {
  const water = Array(20).fill(150);
  const a = F.tankForecast({ id: 'A', sizeGal: 5, levelGal: 5, ratio: 100 }, { today: DATE, dailyWaterGal: water, checkins: ['2027-05-18'] });
  assert.deepStrictEqual([a.runsOut, a.call, a.batchGal], ['2027-05-16', 'refill-before-checkin', 5]);
});

// ── the crop's day out, in the farm model ──
t('a tank that would outlast the crop needs no refill; one that runs out first gets a last batch sized to the day out', () => {
  const water = Array(40).fill(150);
  const lasts = F.tankForecast({ id: 'A', sizeGal: 20, levelGal: 20, ratio: 100 }, { today: '2027-12-20', dailyWaterGal: water, endsOn: '2027-12-31' });
  assert.strictEqual(lasts.call, 'lasts-to-the-end');
  const short = F.tankForecast({ id: 'A', sizeGal: 20, levelGal: 5, ratio: 100 }, { today: '2027-12-20', dailyWaterGal: water, endsOn: '2027-12-31' });
  assert.deepStrictEqual([short.call, short.runsOut], ['last-batch', '2027-12-23']);
  assert.strictEqual(short.batchGal, 15);   // Dec 23 to Dec 31 is 9 days of 1.5 gal (13.5), a tenth spare, to the half gallon
});
t('a house\'s end: House A empties the day after its last tomato is out; House B\'s cucumber comes out with another to follow', () => {
  const a = F.houseEnd(eng, A, '2027-12-20');
  assert.deepStrictEqual([a.lastOut, a.empties], ['2027-12-31', '2028-01-01']);
  assert.ok(a.comingOut.length >= 1 && a.comingOut.every(c => c.out === '2027-12-31' && c.follows === null));
  const b = F.houseEnd(eng, B, '2027-06-28');
  assert.strictEqual(b.empties, null, 'the pepper stands on');
  assert.ok(b.comingOut.some(c => c.crop === 'cucumber' && c.follows));
});
t('a house where a crop already in stands past the others\' day out does not empty', () => {
  const tun = F.houseEnd(eng, 'g-tunnel', '2027-06-15');
  assert.ok(tun.lastOut && tun.empties === null, JSON.stringify(tun));
});
t('six weeks before the tomatoes come out the plants are topped; not before, and not once it is done', () => {
  const week = { read: { crops: [{ crop: 'tomato' }] }, state: { leanByCrop: { tomato: -1 } }, flags: [], problems: { tasks: [] } };
  const near = F.cropWork(week, { daysToOut: { tomato: 30 } });
  assert.ok(near.some(j => j.id === 'topPlants' && j.end));
  assert.ok(!near.some(j => j.id === 'thinClusters' || j.id === 'suckers'), 'no steering or side shoots on a crop being finished');
  assert.ok(!F.cropWork(week, { daysToOut: { tomato: 60 } }).some(j => j.id === 'topPlants'));
  assert.ok(!F.cropWork(week, { daysToOut: { tomato: 30 }, done: ['topPlants:tomato'] }).some(j => j.id === 'topPlants'));
  assert.ok(!F.cropWork({ ...week, read: { crops: [{ crop: 'pepper' }] }, state: {} }, { daysToOut: { pepper: 30 } }).some(j => j.id === 'topPlants'));
});
t('in the week plan: House A in late December offers frost guard from its empty day, asks no lab, and tops nothing so late', () => {
  const w = F.weekPlan({ engine: eng, gardenId: A, date: '2027-12-27', state: { lastCheckin: '2027-12-20' }, forecast: { sun: 0.3 } });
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
  const sme = [{ date: '2027-05-01', ec: 2.6 }], rd = [{ date: '2027-05-01', ec: 1.3 }, { date: '2027-05-02', ec: 1.3 }];
  const cal = F.probeFactor(sme, rd);
  assert.strictEqual(cal.factor, 2);
  assert.strictEqual(F.rootZoneEC({ date: '2027-05-05', sme, probe: 1.4, calibration: cal }).source, 'lab');
  assert.deepStrictEqual(['ec', 'source'].map(k => F.rootZoneEC({ date: DATE, sme, probe: 1.4, calibration: cal })[k]), [2.8, 'sensor-calibrated']);
  assert.strictEqual(F.rootZoneEC({ date: '2027-06-20', sme, probe: 1.4, calibration: cal }).trust, 'low');
  assert.strictEqual(F.probeFactor([{ date: '2027-04-01', ec: 2 }, { date: '2027-05-01', ec: 3.5 }], [{ date: '2027-04-01', ec: 1 }, { date: '2027-05-01', ec: 1 }]).unstable, true);
});
t('labs: due monthly with a crop in, at once for a problem, never empty, never in the crop\'s last two weeks', () => {
  assert.strictEqual(F.labDue({ lastTest: '2027-04-10', date: DATE, hasCrop: true }).due, true);
  assert.strictEqual(F.labDue({ lastTest: '2027-05-01', date: DATE, hasCrop: true, problem: true }).due, true);
  assert.strictEqual(F.labDue({ date: DATE, hasCrop: false }).due, false);
  assert.strictEqual(F.labDue({ lastTest: '2027-04-10', date: DATE, hasCrop: true, empties: '2027-05-20' }).due, false);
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
t('crop work: running to fruit thins clusters and keeps leaves; damp air strips leaves elsewhere; a job not done twice drops', () => {
  const week = { read: { crops: [{ crop: 'tomato' }, { crop: 'cucumber' }] }, state: { leanByCrop: { tomato: -1 } }, flags: [{ code: 'keep-air-drier' }], problems: { tasks: [] } };
  assert.deepStrictEqual(F.cropWork(week, {}).map(j => `${j.id}:${j.crop}`), ['thinClusters:tomato', 'keepLeaves:tomato', 'lowerLeaves:cucumber', 'suckers:tomato']);
  const bal = { read: { crops: [{ crop: 'tomato' }] }, state: { leanByCrop: { tomato: 0 } }, flags: [], problems: { tasks: [] } };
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
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: thinTomatoes(u) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 }, settings: { h1t: 2 } });
  const d = F.digest(w, { nitsp1: w.rows.climate.set.nitsp1, daysp1: w.rows.climate.set.daysp1 + 2 });
  assert.strictEqual(d.headline, 'Grow more leaf: cooler days');
  assert.deepStrictEqual(d.changes.map(c => [c.what, c.from - c.to]), [['day', 2]]);
  assert.deepStrictEqual([d.status, d.approve, d.plant[0].word], ['act', true, 'running to fruit']);
  assert.deepStrictEqual(d.say, { plant: 'Your tomatoes are putting too much into fruit', action: 'Slightly cooler days, so they grow more leaf' });
  assert.ok(d.jobs.some(j => j.id === 'thinClusters') && d.jobs[0].replies.length === 4);
});
t('digest: nothing to change says so; two missed walks say "can\'t tell" and offer nothing to approve', () => {
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, state: { lastCheckin: DATE }, forecast: { sun: 0.5 } });
  const d = F.digest(w, { nitsp1: w.rows.climate.set.nitsp1, daysp1: w.rows.climate.set.daysp1 });
  assert.deepStrictEqual([d.headline, d.approve], ['On track: hold steady', false]);
  const stale = F.digest(F.weekPlan({ engine: eng, gardenId: A, date: DATE, state: { lastCheckin: '2027-04-20' }, forecast: { sun: 0.5 } }), {});
  assert.deepStrictEqual([stale.status, stale.approve], ['cant-tell', false]);
});
t('approval: inside the range is sent, outside it asks, past a hard limit is refused; the record line and "did it work"', () => {
  assert.deepStrictEqual([64, 68, 72].map(v => F.judgeChange({ key: 'nitsp1', to: v }, { nitsp1: [62, 66] }, { nitsp1: [40, 70] })), ['send', 'ask', 'refused']);
  const prev = { intent: { lever: 'climate', lean: -1 }, read: { score: -0.6 } };
  assert.deepStrictEqual([F.answered(prev, { score: -0.2 }), F.answered(prev, { score: -0.5 })], [true, false]);
});

// ── what the screens show ──
t('season series: a thin-headed week steers to leaf; heads back to normal the next week reads as "it worked"', () => {
  const u = F.units(eng, A, DATE);
  const heads = mm => u.climate.occupants.filter(o => o.crop === 'tomato').map(o => ({ plantingId: o.plantingId, varietyId: o.varietyId, headMm: mm }));
  const w1 = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: heads(8) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  const w2 = F.weekPlan({ engine: eng, gardenId: A, date: '2027-05-20', checkin: { date: '2027-05-20', gardenId: A, entries: heads(11) }, state: w1.state, forecast: { sun: 0.5 } });
  const s = F.seasonSeries([{ week: w1 }, { week: w2, answers: [{ id: 'thinClusters', reply: 'done' }, { id: 'suckers', reply: 'not' }] }]);
  assert.deepStrictEqual(s.weeks.map(w => w.steer && w.steer.lever), ['climate', s.weeks[1].steer && s.weeks[1].steer.lever]);
  assert.strictEqual(s.weeks[0].crops.tomato.balance, 'fruity');
  assert.strictEqual(s.weeks[1].answered, true);
  assert.deepStrictEqual(s.weeks[1].jobs, { done: 1, of: 2 });
  assert.deepStrictEqual([s.summary.walks, s.summary.worked], [2, 1]);
});
t('house card: each row a status and a word; thin heads put plants and climate to act; late December asks about the empty house', () => {
  const u = F.units(eng, A, DATE);
  const w = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: thinTomatoes(u) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  const c = F.houseCard(w, { nitsp1: w.rows.climate.set.nitsp1, daysp1: w.rows.climate.set.daysp1 + 2 });
  const row = k => c.rows.find(r => r.key === k);
  assert.deepStrictEqual(c.rows.map(r => r.key), ['plants', 'climate', 'water', 'feed', 'tank', 'problems', 'lab', 'jobs', 'dayOut']);
  assert.deepStrictEqual([row('plants').status, row('climate').status], ['act', 'act']);
  assert.ok(/day \d+ → \d+ °F/.test(row('climate').word), row('climate').word);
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
t('section signals: an approvable week and an emptying house reach Loose ends; problems add up by variety for Seeds; the Timeline gets walks and days out', () => {
  const u = F.units(eng, A, DATE);
  const wA = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: thinTomatoes(u) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  const v = u.climate.occupants[0].varietyId;
  const walks = [{ date: '2027-05-06', gardenId: A, problems: [{ code: 'leafMold', varietyId: v }] }, { date: DATE, gardenId: A, problems: [{ code: 'leafMold', varietyId: v }, { code: 'edema' }] }];
  const sig = F.sectionSignals(eng, DATE, { weeks: { [A]: wA }, walks });
  assert.ok(sig.looseEnds.needsYou.some(n => n.kind === 'approve-week' && n.gardenId === A));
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
  assert.ok(k('2027-06-15') > F.KC.tomato.ini && k('2027-06-15') < F.KC.tomato.mid);
  assert.ok(F.kcOn('tomato', '2027-04-01', '2027-10-01', '2027-09-25') < k('2027-09-25'), 'an earlier day out brings the late-season fall forward');
  assert.strictEqual(F.kcOn('basil', '2027-04-01', null, '2027-05-01'), null);
});
t('a zone\'s water use for the day comes from the crops standing in it, weighted by their ground; an empty bed gives none', () => {
  const beds = F.units(eng, A, DATE).climate.occupants.map(o => o.bedId);
  const e = F.etcDay(eng, [...new Set(beds)], DATE, { tmaxF: 82, tminF: 60 });
  assert.ok(e && e.kc >= F.KC.tomato.ini && e.kc <= F.KC.tomato.mid && e.etcIn > 0 && e.etcIn < 0.3, JSON.stringify(e));
  assert.strictEqual(F.etcDay(eng, [], DATE, { tmaxF: 82, tminF: 60 }), null);
});
const line = (date, score, approvedAs, lean = 1) => ({ gardenId: A, date, read: { score }, intent: { lever: 'climate', lean }, approved: approvedAs ? { as: approvedAs } : null });
t('the advice season: a house sends nothing until its advice matched his call on six walks; then ready, and sends only once he turns it on', () => {
  const dates = ['2027-05-03', '2027-05-10', '2027-05-17', '2027-05-24', '2027-05-31', '2027-06-07', '2027-06-14'];
  const ledger = dates.map((d, i) => line(d, i ? 0.1 : 0.6, 'offered'));
  assert.deepStrictEqual([F.adviceSeason(ledger.slice(0, 4), A).mode, F.adviceSeason(ledger.slice(0, 4), A).matched], ['advice', 3]);
  assert.strictEqual(F.adviceSeason(ledger.slice(0, 4), A).word, 'Learning: 3 of 6');
  assert.strictEqual(F.adviceSeason(ledger, A).mode, 'ready');
  assert.strictEqual(F.adviceSeason(ledger, A, { sending: true }).mode, 'sending');
  assert.strictEqual(F.adviceSeason(ledger.slice(0, 2), A, { sending: true }).mode, 'advice', 'turning it on early does nothing');
  const refused = [line('2027-05-03', 0.6, 'refused'), line('2027-05-10', 0.6, 'refused'), line('2027-05-17', 0.6, null)];
  const r = F.adviceSeason(refused, A);
  assert.deepStrictEqual([r.matched, !!r.warn], [0, true]);
  const missed = [line('2027-05-03', -0.6, 'offered', -1), line('2027-05-10', -0.9, 'offered', -1)];
  assert.strictEqual(F.adviceSeason(missed, A).matched, 0, 'the plants moved the wrong way: not a match');
});
t('what Houses may do with a change: past a hard limit refused even in the advice season; logged only while learning; sent inside the approved week once sending; asked outside it', () => {
  const week = { gardenId: A, date: '2027-06-14', envelope: { daysp1: [72, 78] }, mode: 'grow', lever: 'climate' };
  const heat = [{ mode: 'AUTO', offset: 2 }, { mode: 'OFF', offset: 4 }];
  const aw = F.approvedWeek(week, { approvedAt: '2027-06-14T12:00Z', limits: { daysp1: [60, 85] }, houseId: 'a', heat });
  assert.deepStrictEqual([aw.from, aw.to, aw.as, aw.usable], ['2027-06-14', '2027-06-20', 'offered', true]);
  const learning = { mode: 'advice' }, on = { mode: 'sending' };
  assert.strictEqual(F.judgeAgainstWeek({ key: 'daysp1', to: 90, date: '2027-06-15' }, aw, null, learning), 'refused');
  assert.strictEqual(F.judgeAgainstWeek({ key: 'daysp1', to: 75, date: '2027-06-15' }, aw, null, learning), 'log');
  assert.strictEqual(F.judgeAgainstWeek({ key: 'daysp1', to: 75, date: '2027-06-15' }, aw, null, on), 'send');
  assert.strictEqual(F.judgeAgainstWeek({ key: 'daysp1', to: 80, date: '2027-06-15' }, aw, null, on), 'ask');
  assert.strictEqual(F.judgeAgainstWeek({ key: 'daysp1', to: 75, date: '2027-06-22' }, aw, null, on), 'ask', 'the week is over');
  assert.strictEqual(F.judgeAgainstWeek({ key: 'daysp1', to: 75 }, null, null, on), 'ask', 'no approved week');
  assert.strictEqual(F.judgeAgainstWeek({ key: 'c1', to: 5 }, aw, null, on), 'refused', 'the planner sends set points only');
  assert.strictEqual(F.judgeAgainstWeek({ key: 'nitsp1', to: 35, date: '2027-06-15' }, aw, null, learning), 'refused', 'heat on at 33 °F breaks the freeze guard, even while learning');
});
t('Houses compatibility (Worker 0.6.4): set points go as one prog1 change; the freeze guard is checked before a week is offered and on each change', () => {
  assert.deepStrictEqual(F.toHouses([{ key: 'daysp1', to: 75 }, { key: 'nitsp1', to: 64 }, { key: 'difsp1', to: 64 }]), { items: [{ key: 'prog1', to: { daysp: 75, nitsp: 64, difsp: 64 } }], refused: null });
  assert.ok(F.toHouses([{ key: 'h1t', to: 60 }]).refused);
  assert.strictEqual(F.freezeGuard('a', { nitsp1: 38 }, [{ mode: 'AUTO', offset: 2 }]), null, 'the winter guard in force (38, heat on 36) passes');
  assert.ok(F.freezeGuard('a', { nitsp1: 35 }, [{ mode: 'AUTO', offset: 2 }]), 'heat on at 33 in House A is refused');
  assert.ok(F.freezeGuard('glass', { nitsp1: 39 }, [{ mode: 'AUTO', offset: 2 }]), 'the Glass GH floor is 38');
  assert.ok(F.freezeGuard('b', { nitsp1: 60 }, [{ mode: 'OFF', offset: 2 }]), 'no heat stage in AUTO');
  assert.ok(F.freezeGuard('a', { nitsp1: 60 }, [{ mode: 'AUTO', offset: 2 }, { mode: 'AUTO', offset: 27 }]), 'the deepest AUTO offset counts');
  const cold = F.approvedWeek({ gardenId: A, date: '2027-01-04', envelope: { nitsp1: [35, 38], daysp1: [38, 40] }, mode: 'guard' }, { approvedAt: 'x', houseId: 'a', heat: [{ mode: 'AUTO', offset: 2 }] });
  assert.deepStrictEqual([cold.usable, !!cold.guard], [false, true], 'a week whose low end breaks the guard is never usable');
  assert.strictEqual(F.approvedWeek({ gardenId: A, date: '2027-06-14', envelope: { nitsp1: [62, 64], daysp1: [75, 77] } }, { approvedAt: 'x' }).usable, false, 'not linked to a house');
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
t('section signals carry the walk\'s budget and each house\'s advice season; the house card shows it', () => {
  const sig = F.sectionSignals(eng, '2027-06-28');
  assert.strictEqual(sig.tasks.walk.minutes, F.walkBudget(F.walkRoute(eng, '2027-06-28')).minutes);
  const u = F.units(eng, A, DATE);
  const wA = F.weekPlan({ engine: eng, gardenId: A, date: DATE, checkin: { date: DATE, gardenId: A, entries: thinTomatoes(u) }, state: { lastCheckin: '2027-05-06' }, forecast: { sun: 0.5 } });
  const s2 = F.sectionSignals(eng, DATE, { weeks: { [A]: wA } });
  assert.deepStrictEqual([s2.houses[0].trust.mode, s2.houses[0].trust.word], ['advice', 'Learning: 0 of 6']);
  const card = F.houseCard(wA, {}, { trust: F.adviceSeason([], A) });
  assert.strictEqual(card.trust.word, 'Learning: 0 of 6');
});

finished = true;
