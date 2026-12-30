'use strict';
/* A part of the farm left out (js/features.js partOf, set, offFrom; js/forecast.js build, goes), with no browser: which part a crop
 * belongs to, what leaves the forecast from a day on and what stays, and the day kept in the plan with the switch.
 *   1. a small plan with round figures, worked out by hand beside each line
 *   2. on the farm given: what goes and what is left make the forecast it had, for each crop and month
 * That no figure moves with every part on is held by the checks that compare the forecast with the build before (step3b, things, …).
 * usage: node leftout_test.cjs <app-dir> <plan.json: a backup's>
 */
const path = require('path'), fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
const fail = [];
let of = 0, finished = false;
const check = (name, ok, detail) => {
  of++;
  if (!ok) fail.push(name);
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 600)}`);
};
process.on('exit', () => {
  if (!finished) fail.push('(the test stopped before its end)');
  console.log(JSON.stringify({ passed: of - fail.filter(x => x[0] !== '(').length, of, failed: fail }));
});
global.window = global;
const req = f => require(path.resolve(APP, 'js', f));
const L = req('library.js'), Lib = global.LRFLibrary || L, E = req('engine.js'), IO = req('planio.js'), F = req('forecast.js'), M = req('merge.js');
const Feat = global.LRFFeatures;
const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));
const worthOf = m => m.rows.reduce((n, r) => n + r.worth, 0);
const month = (g, k) => g.months[k];
const JUL = 6, AUG = 7, DAY = '2027-07-08';

// ── a small plan, its figures by hand ──
const garden = (id, type) => ({ id, name: id, type, active: true, frost: type !== 'greenhouse', frostOffset: 0, dtmFactor: 1 });
const bed = (id, gardenId, more) => ({ id, gardenId, bed: '1', type: 'SE', w: 4, l: 50, active: true, ...more });
const blank = IO.blank(Lib, { farm: 'A made-up farm', year: 2027, dates: {} });
const bare = { ...blank, settings: { ...blank.settings, features: {} },
  // the towers stand in a garden kept as a greenhouse, and the crates inside the house: each is still its own part's
  gardens: [garden('field', 'field'), garden('house', 'greenhouse'), garden('tunnel', 'tunnel'), garden('row', 'greenhouse')],
  beds: [bed('field-1', 'field'), bed('house-1', 'house'), bed('house-2', 'house'), bed('tunnel-1', 'tunnel'), bed('tunnel-2', 'tunnel'), bed('row-1', 'row', { type: '42 Site', w: 3, l: 3 }), bed('crate-1', 'house', { type: 'CT', w: 0, l: 0, count: 10 })],
  crops: [{ id: 'no-yield', name: 'A crop with no yield', method: 'DS', dtm: 60, hw: 7, spacing: 12 }],
  assumptions: { v: 1, sell: { tomato: { price: 4 }, onion: { price: 2, keep: 4, pattern: 'once' }, lettuce_head: { price: 1 } } } };
/** A planting whose first picking is on `first`, picked for `days` days, that gives `units` in all. */
function grown(id, cropId, bedId, first, days, units, more) {
  const end = E.d2s(E.addDays(E.s2d(first), days - 1));
  const at = (k, each) => {
    const p = { id, cropId, bedId, date: E.d2s(E.addDays(new Date(2027, 0, 1), k)), ft: 50, rows: 2, yield: each, yieldBasis: 'total', harvestEnd: end, ...more };
    const eng = E.create({ ...bare, plantings: [p] }, Lib);
    return { p, eng, r: eng.calc(p) };
  };
  for (let k = 0; k < 300; k++) {
    const x = at(k, 1);
    if (x.r && E.d2s(x.r.first) === first) return at(k, units / x.eng.yieldOf(x.p, x.r).units).p;
  }
  throw new Error(`no day to plant ${id}`);
}
const plan = { ...bare, plantings: [
  grown('tomatoes', 'tomato', 'house-1', '2027-06-18', 40, 400),          // 10 lb a day, June 18 to July 27
  grown('table', 'tomato', 'house-2', '2027-06-18', 40, 80, { use: 'personal' }),
  grown('early', 'onion', 'tunnel-1', '2027-06-28', 14, 100),             // could be picked to July 11, picked in one go June 28, sold evenly to July 25
  grown('late', 'onion', 'tunnel-2', '2027-07-12', 7, 28),                // picked in one go July 12, sold 1 lb a day to August 8
  grown('towers', 'lettuce_head', 'row-1', '2027-07-01', 14, 140),        // 10 heads a day, July 1 to 14
  grown('crates', 'lettuce_head', 'crate-1', '2027-07-06', 10, 50),       // 5 heads a day, July 6 to 15
  grown('open', 'lettuce_head', 'field-1', '2027-07-01', 14, 28),         // 2 heads a day, July 1 to 14
  { id: 'unknown', cropId: 'no-yield', bedId: 'house-2', date: '2027-06-15', ft: 50, rows: 2 }] };   // picked from August 14, with no yield set
const engineOf = p => E.create(p, Lib), eng = engineOf(plan);
const left = (key, day, from = plan) => ({ ...from, settings: Feat.set(from.settings, key, false, day) });
const forecast = p => F.build(engineOf(p), { use: 'commercial' });
const rowOf = (m, cropId) => m.rows.find(r => r.cropId === cropId) || { total: 0, worth: 0, pickedTotal: 0, plantings: [] };

check('the small plan gives what its hand figures say: 400 lb of tomatoes to sell, 128 lb of onions, 218 heads, $2,074 in all',
  near(rowOf(forecast(plan), 'tomato').total, 400) && near(rowOf(forecast(plan), 'onion').total, 128) && near(rowOf(forecast(plan), 'lettuce_head').total, 218) && near(worthOf(forecast(plan)), 1600 + 256 + 218),
  forecast(plan).rows.map(r => [r.name, r.total, r.worth]));

const sides = Object.fromEntries(plan.beds.map(b => [b.id, Feat.partOf(eng, b)]));
check('a space is one part\'s: a tower Towers\' and a crate Crates and pots\', in a greenhouse garden too; a bed under cover Greenhouses\'; open ground no part\'s',
  sides['row-1'] === 'towers' && sides['crate-1'] === 'crates' && sides['house-1'] === 'greenhouses' && sides['tunnel-1'] === 'greenhouses' && sides['field-1'] === null, sides);

const house = F.goes(eng, 'greenhouses', DAY), line = id => house.crops.find(c => c.cropId === id) || { total: 0, worth: 0, sold: [], months: [] };
check('the houses left out on July 8 take the tomatoes picked from that day: 20 of the 40 days, 200 lb and $800, all in July',
  near(line('tomato').total, 200) && near(line('tomato').worth, 800) && near(line('tomato').months[JUL], 800), line('tomato').total);
check('the onions picked before that day stay though most are sold after it; those picked July 12 go, $40 in July and $16 in August, the months they would be sold',
  near(line('onion').total, 28) && near(line('onion').months[JUL], 40) && near(line('onion').months[AUG], 16), [line('onion').total, line('onion').months]);
check('nothing goes with the houses but their two crops: no tower, crate, open ground, or crop for the farm\'s own table; $856 by crop and by month alike',
  house.crops.length === 2 && near(house.worth, 856) && near(month(house, JUL) + month(house, AUG), 856), house.crops.map(c => [c.name, c.total]));
check('what the whole farm has picked before that day is told apart: $800 of tomatoes, $200 of onions, 94 heads',
  near(house.picked, 800 + 200 + 70 + 10 + 14), house.picked);
check('the towers take 70 heads and the crates 40, and a part no crop stands in takes nothing',
  near(F.goes(eng, 'towers', DAY).worth, 70) && near(F.goes(eng, 'crates', DAY).worth, 40) && ['nursery', 'water', 'restaurants', 'pests'].every(k => F.goes(eng, k, DAY).worth === 0));
check('asked what a part takes, the forecast kept for the plan is the plan\'s own', near(worthOf(F.kept(eng, { use: 'commercial' })), 2074));

const off = forecast(left('greenhouses', DAY));
check('left out, the forecast has 200 lb of tomatoes last picked July 7, the first 100 lb of onions, and every other crop as it was',
  near(rowOf(off, 'tomato').total, 200) && E.d2s(rowOf(off, 'tomato').last) === '2027-07-07' && E.d2s(rowOf(off, 'tomato').plantings[0].to) === '2027-07-07' && near(rowOf(off, 'onion').total, 100) && near(rowOf(off, 'lettuce_head').total, 218) && near(worthOf(off), 2074 - 856),
  off.rows.map(r => [r.name, r.total, r.last && E.d2s(r.last)]));
check('a part left out already takes nothing more', F.goes(engineOf(left('greenhouses', DAY)), 'greenhouses', DAY).worth === 0);
const never = forecast(left('greenhouses'));
check('off with no day, a part gives nothing at all; a crop left out is not listed as having no yield', near(worthOf(never), 218) && forecast(plan).unset.length === 1 && !never.unset.length && !off.unset.length, [worthOf(never), forecast(plan).unset.length, never.unset.length, off.unset.length]);

// ── the switch and its day, in the plan ──
const once = left('towers', DAY), later = left('crates', '2027-08-20', once), again = { ...later, settings: Feat.set(later.settings, 'towers', true, '2027-09-01') };
check('the day is kept with the switch, and another part left out later does not move it', Feat.offFrom(later, 'towers') === DAY && Feat.offFrom(later, 'crates') === '2027-08-20' && Feat.offFrom(later, 'greenhouses') === null);
check('switched on again, its day is gone and every crop is back', Feat.offFrom(again, 'towers') === null && !('towersOff' in again.settings.features) && near(worthOf(forecast(again)), 2074));
const other = { ...plan, settings: { ...plan.settings, farm: 'A renamed farm' } }, both = M.merge(plan, once, other), two = M.merge(plan, once, left('crates', '2027-07-20'));
check('a part left out on one device reaches the other with its day, beside another setting or another part',
  both.ok && Feat.offFrom(both.plan, 'towers') === DAY && both.plan.settings.farm === 'A renamed farm' && two.ok && Feat.offFrom(two.plan, 'towers') === DAY && Feat.offFrom(two.plan, 'crates') === '2027-07-20', both.ok && two.ok ? [both.plan.settings.features, two.plan.settings.features] : [both, two]);
// `once` is what two devices share; the cloud's has Towers on again, by its switch or by an Undo; the other, offline, left the crates out too
const bothOff = left('crates', '2027-08-20', once), onAgain = { ...once, settings: Feat.set(once.settings, 'towers', true) };
for (const [how, cloud] of [['switched on', onAgain], ['put back by Undo', plan]]) {
  const m = M.merge(once, bothOff, cloud);
  check(`one part ${how} on a device while another is left out on a second: the first is on, and the second keeps its day and what was picked of it`,
    m.ok && Feat.offFrom(m.plan, 'towers') === null && Feat.offFrom(m.plan, 'crates') === '2027-08-20' && near(worthOf(forecast(m.plan)), worthOf(forecast(left('crates', '2027-08-20')))), m.ok ? m.plan.settings : m);
}
const unsaid = ['greenhouses', 'nursery', 'restaurants', 'pests'];
check('a new plan starts with its houses, its nursery, its kitchens and its pests on, and is offered Pests only while its houses are read or its water is on', !Feat.rows(false, { settings: { features: { climate: false, water: false } } }).some(f => f.key === 'pests') && Feat.rows(false, { settings: { features: { climate: false } } }).some(f => f.key === 'pests') && unsaid.every(k => Feat.on(blank, k) && !(k in Feat.blank())) && unsaid.every(k => Feat.LIST.some(f => f.key === k)));

// ── the farm given ──
const farm = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core, whole = engineOf({ ...farm, settings: { ...farm.settings, features: {} } }), base = F.kept(whole, { use: 'commercial' }), mid = `${base.year}-07-08`;
const racks = base.rows.flatMap(r => r.plantings).filter(x => whole.isRack(x.r.b)), covered = racks.filter(x => whole.gardenOf(x.r.b).type === 'greenhouse');
check('microgreens on the benches of a heated greenhouse go with no part', covered.length > 0 && racks.every(x => Feat.partOf(whole, x.r.b) === null), racks.length);
for (const key of ['greenhouses', 'towers', 'crates']) {
  const g = F.goes(whole, key, mid), m = F.build(engineOf(left(key, mid, whole.plan)), { use: 'commercial' });
  const by = (model, r, k) => F.sum(r ? r.value : [], model.index(new Date(model.year, k, 1)), model.index(new Date(model.year, k + 1, 0)));
  const wrong = base.rows.flatMap(r => F.MONTHS.map((name, k) => [r.name, name, by(base, r, k), (g.crops.find(c => c.key === r.key) || { months: [] }).months[k] || 0, by(m, m.rows.find(x => x.key === r.key), k)])).filter(([, , was, gone, is]) => !near(was - gone, is));
  check(`${key}: what goes and what is left make the forecast there was, crop by crop and month by month`, g.worth > 0 && !wrong.length && near(worthOf(base) - g.worth, worthOf(m)), wrong.slice(0, 3));
}
finished = true;
