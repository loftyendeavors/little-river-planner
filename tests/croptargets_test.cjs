'use strict';
// How much nitrogen and potash a planting is to be given (js/croptargets.js), in pounds an acre, and when a target may be raised.
const assert = require('node:assert'), path = require('node:path');
const app = path.resolve(process.argv[2]), need = n => require(path.join(app, 'js', n + '.js'));
const E = need('engine'), Lib = need('library'), T = need('croptargets'), F = need('forecast');
const results = [], t = (name, fn) => { try { fn(); results.push({ name, ok: true }); } catch (error) { results.push({ name, ok: false, detail: String(error.message).slice(0, 300) }); } };
const ACRE = 400 / 43560;   // a bed of 4 by 100 ft

/** One planting of a crop in a bed under cover or outside; lb: its planned pounds an acre, all of it sold. */
function made({ cropId = 'tomato', cover = false, lb, entries = [], crops = [], planting = {} }) {
  const plan = { settings: { year: 2027, timeZone: 'America/New_York', frostLast: '04-01', frostFirst: '12-31' }, gardens: [{ id: 'g', name: 'G', type: cover ? 'greenhouse' : 'field' }],
    beds: [{ id: 'a', gardenId: 'g', bed: '1', type: 'IG', w: 4, l: 100, active: true }], crops, varieties: [],
    plantings: [{ id: 'p', bedId: 'a', cropId, date: '2027-04-15', dtm: 60, hw: 100, ...planting }], lrfNext: { harvestEntries: entries } };
  let eng = E.create(plan, Lib);
  if (lb) {
    const p = eng.plan.plantings[0], y = eng.yieldOf(p, eng.calc(p));
    const own = lb * ACRE / (y.count * y.part);   // before culls
    eng = E.create({ ...plan, plantings: [{ ...plan.plantings[0], yield: own }] }, Lib);
  }
  const p = eng.plan.plantings[0];
  return { eng, p, of: (more = {}) => T.of(eng, { ...p, ...more }, { acres: ACRE }) };
}

t('a tomato under cover starts at 300 on a plan of 144,000 lb an acre, may be raised to 360, and has 400 of potash until a soil test', () => {
  const x = made({ cover: true, lb: 144000 }).of();
  assert.deepEqual([x.n, x.raise, x.k, x.provisional], [300, 360, 400, true]);
});
t('a lower planned yield lowers the start, 2.5 lb for 1,000, and a plan above the top of the table is held at 400', () => {
  assert.equal(made({ cover: true, lb: 80000 }).of().n, 200);
  assert.equal(made({ cover: true, lb: 200000 }).of().raise, 400);
  assert.equal(made({ cover: true, lb: 20000 }).of().n, 100);
});
t('outside a tomato starts at 160, never falls under 140, and has no potash target', () => {
  assert.deepEqual((x => [x.n, x.raise, x.k, x.provisional])(made({ lb: 92000 }).of()), [160, 230, null, false]);
  assert.equal(made({ lb: 30000 }).of().n, 140);
});
t('potatoes and peppers move by their own steps', () => {
  assert.deepEqual((x => [x.n, x.raise])(made({ cropId: 'potato', lb: 25000 }).of()), [136, null]);
  assert.deepEqual((x => [x.n, x.raise])(made({ cropId: 'pepper', lb: 41000 }).of()), [140, 174]);
  assert.equal(made({ cropId: 'pepper', lb: 10000 }).of().n, 140);
});
t('a flat rate holds whatever is planned, and a crop with no figure found for it has no target', () => {
  assert.deepEqual([made({ cropId: 'kale' }).of().n, made({ cropId: 'zinnia' }).of().n, made({ cropId: 'dahlia' }).of().n], [160, 65, 90]);
  for (const cropId of ['fennel', 'kohlrabi', 'pea', 'blackberry', 'spinach']) assert.equal(made({ cropId }).of(), null, cropId);
  for (const cropId of ['cucumber', 'pepper', 'turnip']) assert.equal(made({ cropId, cover: true }).of(), null, cropId);
  const own = name => made({ cropId: 'c', crops: [{ ...Lib.crops.find(c => c.id === 'pepper'), id: 'c', name }] }).of();
  assert.equal(own('Seasoning pepper'), null); assert.equal(own('Pepper (Shishito)').n, 140); assert.equal(own('Sweet potato'), null);
});
t('raspberries have a figure in the year they are planted only', () => {
  const x = made({ cropId: 'raspberry' });
  assert.equal(x.of({ plantedIn: 2027 })?.n, 40); assert.equal(x.of({ plantedIn: 2025 }), null); assert.equal(x.of(), null);
});
t('half a bed is held to its own half, by its length or by its rows', () => {
  const x = made({ cover: true, lb: 80000 }), half = made({ cover: true, planting: { ft: 50 } }), y = half.eng.yieldOf(half.p, half.eng.calc(half.p));
  assert.ok(Math.abs(T.planned(half.eng, half.p, half.eng.calc(half.p), ACRE) - y.units / y.mk / (ACRE / 2)) < 1);
  assert.equal(x.of().n, 200);
  const rows = made({ cover: true, planting: { ft: 100, rowsPerBed: 2, inRow: 20, rowSp: 18, bedLayout: { v: 1, groupId: 'g', rowStart: 0, rowCount: 1, startFt: 0 } } }), r = rows.eng.calc(rows.p), z = rows.eng.yieldOf(rows.p, r);
  assert.ok(Math.abs(T.planned(rows.eng, rows.p, r, ACRE) - z.units / z.mk / (ACRE / 2)) < 1, 'by its rows');
});
t('pots have no target, and a crop sold by the ounce is planned in pounds', () => {
  const x = made({ lb: 64000 }), r = x.eng.calc(x.p), y = x.eng.yieldOf(x.p, r);
  assert.equal(T.of(x.eng, x.p, { r: { ...r, b: { ...r.b, type: 'CT' } }, acres: ACRE }), null);
  const oz = T.planned({ ...x.eng, yieldOf: () => ({ ...y, unit: 'oz' }) }, x.p, r, ACRE);
  assert.ok(Math.abs(oz - 4000) < 1, String(oz));
});
t('a target is offered up once picking is at or ahead of the plan, not before, not behind, and not after the last pick', () => {
  const entry = (date, marketable) => ({ id: date, plantingId: 'p', cropId: 'tomato', date, unit: 'lb', marketable }), day = '2027-07-20';
  const plain = made({ cover: true, lb: 144000 }), due = T.toDate(made({ cover: true, lb: 144000, entries: [entry('2027-07-01', 1)] }).eng, plain.p, day).planned;
  const offer = (entries, on = day) => { const x = made({ cover: true, lb: 144000, entries }); return T.offer(x.eng, x.p, x.of(), on); };
  assert.ok(due > 0); assert.equal(offer([]), null); assert.equal(offer([entry('2027-07-10', due * 0.95)]), null);
  assert.equal(offer([entry('2027-07-10', due * 1.01)]).to, 360);
  assert.equal(offer([entry('2027-07-20', due * 1.01)]), null);   // today's picking is not over
  assert.equal(offer([entry('2027-07-10', 1e6)], '2027-12-30'), null);
});
t('a raised target is the grower’s, held at the most, and is not offered again', () => {
  const x = made({ cover: true, lb: 144000 });
  assert.deepEqual((g => [g.n, g.raised, g.start])(x.of({ raisedN: 360 })), [360, 360, 300]);
  assert.equal(x.of({ raisedN: 900 }).n, 400); assert.equal(x.of({ raisedN: 250 }).n, 300);
  assert.equal(T.offer(x.eng, x.p, x.of({ raisedN: 360 }), '2027-07-20'), null);
});
// by a day of the year, on a planting whose field, first pick and last pick are set by dtm and hw
const dueOf = (cropId, days, { date = '2027-06-01', dtm = 60, life = 122, cover = false, lb, raisedN } = {}) => {
  const x = made({ cropId, cover, lb, planting: { date, dtm, hw: life - dtm + 1, raisedN } }), r = x.eng.calc(x.p), goal = x.of();
  assert.equal(E.dayDiff(r.last, r.field), life, 'the crop lives as long as the figures below say');
  return T.due(x.eng, x.p, goal, E.d2s(E.addDays(r.field, days)));
};
const about = (a, b) => assert.ok(Math.abs(a - b) < 0.6, `${a} is not ${b}`);
t('peppers planted June 1: 50 lb by week 3, and the other 90 evenly to the last pick, so 69 by July 13 and 140 at the end', () => {
  about(dueOf('pepper', 0), 0); about(dueOf('pepper', 21), 50); about(dueOf('pepper', 42), 68.7); about(dueOf('pepper', 122), 140); about(dueOf('pepper', 200), 140);
});
t('a tomato under cover: 70 lb over the first four weeks, then 11 a week, and never more than its target', () => {
  const at = (days, more) => dueOf('tomato', days, { cover: true, lb: 144000, life: 240, ...more });
  about(at(14), 35); about(at(28), 70); about(at(28 + 70), 180); about(at(240), 300); about(at(210, { raisedN: 360 }), 356); about(at(240, { raisedN: 360 }), 360);
});
t('what is raised by hand is due over the picking, none of it before', () => {
  const plain = days => dueOf('pepper', days, { lb: 41000 }), raised = days => dueOf('pepper', days, { lb: 41000, raisedN: 174 });
  about(raised(60), plain(60)); about(raised(91), plain(91) + 17); about(raised(122), 174);
});
t('a source with only a stage of growth is due evenly over the crop’s life, basil’s second share waits for the first cutting, and no target has nothing due', () => {
  about(dueOf('potato', 61, { lb: 28000 }), 72.5); about(dueOf('zinnia', 61), 32.5);
  about(dueOf('basil', 60), 100); about(dueOf('basil', 91), 110); about(dueOf('dahlia', 28), 22.5);
  assert.equal(dueOf('kohlrabi', 30), null);
});
t('a crop that is out before its second feeding is due has its target evenly over its life', () => about(dueOf('kale', 13, { dtm: 24, life: 26 }), 80));
t('raspberries have 40 lb due over the year they are planted, and nothing to be measured by the year after', () => {
  const x = made({ cropId: 'raspberry', planting: { plantedIn: 2027 } }), goal = x.of(), on = day => T.due(x.eng, x.p, goal, day);
  assert.equal(goal.n, 40); assert.ok(on('2027-07-15') > 5 && on('2027-07-15') < 40); assert.equal(on('2028-04-20'), null);
});
const failed = results.filter(r => !r.ok);
console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
process.exit(failed.length ? 1 : 0);
