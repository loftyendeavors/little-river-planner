'use strict';
/* The fertilizer shelf (js/fertshelf.js): the bags a weight makes, how many fills it holds, what to buy by which day, and what is written down.
 * usage: node fertshelf_test.cjs <app-dir> <plan.json> */
process.env.TZ = 'America/New_York';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const E = req('engine.js'), IO = req('planio.js'), W = req('waterfeed.js'), D = req('dosatrons.js'), S = req('fertshelf.js');
const results = [], failed = [], details = [];
process.on('exit', () => console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed, details })));
function check(name, fn) {
  results.push(name);
  try {
    fn();
  } catch (error) {
    failed.push(name);
    details.push([name, String(error.message).slice(0, 400)]);
  }
}
const refused = fn => {
  try {
    fn();
  } catch (error) {
    return error.message;
  }
  return '';
};
const G = 'g-north-field', DAY = '2027-07-22', at = (day, hour = 12) => `${day}T${hour}:00:00.000Z`;
const { core } = IO.split(JSON.parse(fs.readFileSync(planFile, 'utf8'))), plan = { ...core, lrfNext: { ...core.lrfNext, waterFeed: {} } }, eng = E.create(plan, req('library.js'));
let made = 0;
const uid = () => `r${++made}`, feed = W.product('p17', { name: '17-5-17', bag: 25, n: 17, p: 5, k: 17 }), hand = W.product('fea', { name: 'Feather meal', bag: 50, n: 13, p: 0, k: 0 });
/** One tank on a garden whose fill takes 19.6 lb, filled on the days given with nothing left in it. */
const tankOf = (days, { gallons = 20, garden = G, more = {} } = {}) => {
  let b = [feed, hand].reduce((q, p) => W.put(q, 'products', p), {});
  b = D.save(b, 'd1', { name: 'Front fields', ratio: 200, tanks: { a: { gallons } }, productId: 'p17', ppm: 19.6 / W.stockWeight(1, 17, gallons, 200), ...more });
  if (garden) b = D.feedPlace(b, 'garden', garden, 'd1');
  return days.reduce((q, day) => D.refill(q, 'd1', { at: at(day), entered: at(day), id: uid, plan, left: { a: 0 } }), b);
};
const counted = (b, lb, product = feed, when = at('2027-07-21')) => W.put(b, 'reports', S.stockRow(b, product, 'count', { bags: '', loose: lb }, { id: uid(), at: when, now: when }));
const shelf = (b, day = DAY, year = 2027) => S.shelf(eng, b, day, year), kind = (b, id = 'p17', ...rest) => shelf(b, ...rest).kinds.find(k => k.id === id);
const through = S.standing(eng, plan.beds.filter(b => b.gardenId === G), DAY, '2027-12-31').at(-1)[1], days = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
const steady = tankOf(['2027-06-24', '2027-07-08', '2027-07-20']);   // 14 days, then 12: a fill lasts 13

// ── the bags ──
check('62 lb of a 25 lb feed is two full bags and one started', () => assert.deepEqual(S.bagsOf(feed, 62), { full: 2, open: true, all: 3, rows: [3] }));
check('from six bags on they stand in two rows, and past twelve twelve are drawn', () => assert.deepEqual([125, 150, 175, 600].map(lb => S.bagsOf(feed, lb).rows).concat([S.bagsOf(feed, 600).all]), [[5], [3, 3], [3, 4], [6, 6], 24]));
check('a weight that is whole bags has none started, whatever the weighing sums left behind', () => assert.deepEqual([S.bagsOf(feed, 75.00000001), S.bagsOf(feed, 74.99999999)].map(b => [b.full, b.open]), [[3, false], [3, false]]));
check('no bags are drawn for a feed with no bag weight or no count', () => assert.deepEqual([S.bagsOf({ ...feed, bag: null }, 62), S.bagsOf(feed, null)], [null, null]));
check('each kind has a color of its own, the same whichever device lists them', () => {
  const all = ['Calcium nitrate', 'Calcium chloride', 'Epsom salt', 'Potassium nitrate', 'Feather meal', '17-5-17', '20-20-20'].map((name, i) => ({ id: `k${i}`, name, n: 5, p: 5, k: 5 }));
  const tones = S.tones(all);
  assert.equal(new Set(Object.values(tones)).size, all.length);
  assert.deepEqual(S.tones(all.slice().reverse()), tones);
});

// ── the fills to come ──
check('a fill lasts as long as the last ones did, from one fill to the next', () => assert.equal(S.spacing(steady, D.tanksOf(D.one(steady, 'd1'))[0]), 13));
check('a tank marked empty is taken at its word over the day it was filled again', () => {
  const b = D.refill(D.empty(tankOf(['2027-07-01']), 'd1', 'a', { at: at('2027-07-09'), entered: at('2027-07-09'), id: uid(), plan }), 'd1', { at: at('2027-07-15'), entered: at('2027-07-15'), id: uid, plan });
  assert.equal(S.spacing(b, D.tanksOf(D.one(b, 'd1'))[0]), 8);
});
check('a tank topped up when half full lasts twice as long as the days between', () => {
  const b = D.refill(tankOf(['2027-07-01']), 'd1', { at: at('2027-07-07'), entered: at('2027-07-07'), id: uid, plan, left: { a: 10 } });
  assert.equal(S.spacing(b, D.tanksOf(D.one(b, 'd1'))[0]), 12);
});
check('the fills to come run from the day the last one ends to the last day something stands on its beds', () => {
  const [tank] = shelf(steady).tanks;
  assert.equal(tank.fills[0], '2027-08-02');
  assert.ok(tank.fills.every((day, i, all) => !i || days(all[i - 1], day) === 13 || days(all[i - 1], day) > 13));
  assert.ok(tank.fills.at(-1) <= through && days(tank.fills.at(-1), through) < 13, `${tank.fills.at(-1)} against ${through}`);
});
check('no fill is laid out for days on which nothing stands on its beds', () => {
  const spans = [['2027-07-01', '2027-07-10'], ['2027-08-01', '2027-08-20']], early = S.standing(eng, plan.beds.filter(b => b.gardenId === G), '2027-01-01', '2027-12-31');
  assert.ok(early.every(([a, b], i) => a <= b && (!i || a > early[i - 1][1])), JSON.stringify(early));
  assert.ok(shelf(steady, '2027-01-05').tanks[0].fills.every(day => early.some(([a, b]) => day >= a && day <= b)), JSON.stringify(spans));
});
check('an empty tank is due today', () => {
  const b = D.empty(steady, 'd1', 'a', { at: at(DAY), entered: at(DAY), id: uid(), plan });
  assert.equal(shelf(b).tanks[0].fills[0], DAY);
});

// ── what to buy ──
check('at 19.6 lb a fill 62 lb holds 3 fills, and the day to buy by is the day of the fourth', () => {
  const x = kind(counted(steady, 62)), { fills } = shelf(steady).tanks[0];
  assert.deepEqual([x.says, x.covered, x.out], ['buy', 3, fills[3]]);
});
check('with 6 fills to come and 62 lb the answer is 3 bags', () => {
  const tanks = [{ id: 'd1', items: { p17: { lb: 19.6 } }, fills: ['2027-07-25', '2027-07-28', '2027-07-31', '2027-08-03', '2027-08-06', '2027-08-09'], missing: '' }], x = S.reach(feed, 62, tanks);
  assert.deepEqual([x.covered, x.out, Number(x.short.toFixed(2)), x.buy], [3, '2027-08-03', 55.6, 3]);
  assert.deepEqual([S.reach(feed, 137, tanks).covered, S.reach(feed, 137, tanks).out, S.reach(feed, 117.6, tanks).buy], [6, null, 0]);
});
check('fills of two tanks draw on one shelf in the order of their days', () => {
  const tanks = [{ id: 'a', items: { p17: { lb: 30 } }, fills: ['2027-08-01', '2027-08-20'], missing: '' }, { id: 'b', items: { p17: { lb: 10 } }, fills: ['2027-08-05', '2027-08-10'], missing: '' }];
  assert.deepEqual([S.reach(feed, 45, tanks).covered, S.reach(feed, 45, tanks).out], [2, '2027-08-10']);
});
check('enough for every fill to come says so', () => assert.equal(kind(counted(steady, 2000)).says, 'enough'));
check('a feed with no count gives no day, and says it isn’t counted', () => assert.deepEqual([kind(steady).says, kind(steady).lb], ['count', null]));
check('a shelf below nothing, or with a fill of no weight since its count, asks to be counted again', () => {
  const below = counted(tankOf([]), 10, feed, at('2027-07-01')), used = D.refill(below, 'd1', { at: at('2027-07-05'), entered: at('2027-07-05'), id: uid, plan });
  assert.equal(kind(used).says, 'again');
  const some = W.put(D.refill(counted(tankOf([]), 100, feed, at('2027-07-01')), 'd1', { at: at('2027-07-05'), entered: at('2027-07-05'), id: () => 'unweighed', plan }), 'reports', { ...W.groups(used, 'refill')[0].chosen, id: 'unweighed', items: { p17: { name: '17-5-17', lb: null, n: 17, p: 5, k: 17 } } });
  assert.deepEqual([kind(some).stock.balance > 0, kind(some).says], [true, 'again']);
});
check('a tank filled once gives no day, only how many fills the shelf holds', () => {
  const x = kind(counted(tankOf(['2027-07-20']), 62));
  assert.deepEqual([x.says, x.out, x.holds, x.missing.map(t => t.missing)], ['holds', null, 3, ['pace']]);
});
check('a tank that feeds nothing yet is said to, and no fill is counted for it', () => {
  const x = kind(counted(tankOf(['2027-07-01', '2027-07-15'], { garden: '' }), 62));
  assert.deepEqual([x.says, x.fills, x.missing.map(t => t.missing)], ['holds', 0, ['beds']]);
});
check('a dosed pH tank stands among the tanks with its own Dosatron, and the shelf goes on', () => {
  const b = D.saveWater(D.save(steady, 'd1', { ...D.one(steady, 'd1'), water: 'well', ph: { way: 'down', ratio: 500, gallons: 5 } }), 'well', 200);
  assert.ok(D.phTankOf(D.one(b, 'd1')) && D.batches(b).some(x => x.tank.slot === 'ph'));
  assert.deepEqual(shelf(b).tanks.map(t => [t.id, t.dosatron, t.name]), [['d1', 'd1', 'Front fields'], ['d1:ph', 'd1', 'Front fields']]);
});
check('acid whose dose waits for the water or its test says so; water that needs no acid leaves nothing open', () => {
  const ph = water => D.save(steady, 'd1', { ...D.one(steady, 'd1'), water, ph: { way: 'down', ratio: 500, gallons: 5 } }), look = q => {
    const b = counted(q, 40, q.products['sulfuric-acid-35']);
    return [kind(b, 'sulfuric-acid-35').says, shelf(b).undosed.map(d => d.name)];
  };
  assert.deepEqual([look(ph('')), look(ph('well')), look(D.saveWater(ph('well'), 'well', 60))], [['dose', ['Front fields']], ['dose', ['Front fields']], ['hand', []]]);
});
check('with no recipe a kind says so, and the Dosatron that lacks one is named; one that was ever spread stays spread by hand', () => {
  const none = counted([feed, hand].reduce((q, p) => W.put(q, 'products', p), {}), 62), open = D.save(steady, 'd2', { name: 'Tunnel', ratio: 100, tanks: { a: { gallons: 5 } } });
  assert.deepEqual([kind(none).says, shelf(none).open, kind(counted(open, 40, hand), 'fea').says, shelf(open).open.map(d => d.name)], ['recipe', [], 'recipe', ['Tunnel']]);
  const b = counted(open, 40, hand), row = S.spreadRow(b, hand, { gardenId: G, beds: [], lb: 5 }, { id: uid(), at: at(DAY), now: at(DAY) });
  assert.equal(kind(W.put(b, 'reports', row), 'fea').says, 'hand');
});
check('a feed no tank takes is spread by hand', () => assert.equal(kind(counted(steady, 40, hand), 'fea').says, 'hand'));
check('the kind that runs out first leads, and the bags to buy are added up', () => {
  const now = shelf(counted(steady, 62));
  assert.equal(now.first.id, 'p17');
  assert.equal(now.bags, Math.ceil((now.first.need - 62) / 25));
});
check('the order takes the fills and pounds it is given, less what is here, with some to spare', () => {
  const now = shelf(counted(steady, 62)), of = spare => S.order(now, { fills: { d1: 6 }, hand: { p17: 10 }, spare })[0];
  assert.deepEqual([Number(of(0).need.toFixed(2)), of(0).bags, of(10).bags], [127.6, 3, 4]);
});

// ── written down ──
check('bags and loose pounds bought are added to what is here', () => {
  const b = counted(steady, 62), row = S.stockRow(b, feed, 'delivery', { bags: 3, loose: 4, reference: 'A 12' }, { id: uid(), at: at(DAY), now: at(DAY) });
  assert.equal(kind(W.put(b, 'reports', row)).lb, 141);
});
check('pounds spread by hand come off the shelf', () => {
  const b = counted(steady, 40, hand), row = S.spreadRow(b, hand, { gardenId: G, beds: [], lb: 5 }, { id: uid(), at: at(DAY), now: at(DAY) });
  assert.equal(kind(W.put(b, 'reports', row), 'fea').lb, 35);
});
check('the same delivery is not written down twice', () => {
  const b = counted(steady, 62), row = () => S.stockRow(book, feed, 'delivery', { bags: 3, loose: '', reference: '' }, { id: uid(), at: at(DAY), now: at(DAY) });
  let book = b;
  book = W.put(book, 'reports', row());
  assert.ok(refused(row));
});
check('a delivery of nothing, a count of nothing said, and a spreading of no pounds are refused, but an empty shelf is a count', () => {
  const who = { id: 'x', at: at(DAY), now: at(DAY) };
  assert.ok(refused(() => S.stockRow(steady, feed, 'delivery', { bags: 0, loose: '' }, who)));
  assert.ok(refused(() => S.stockRow(steady, feed, 'count', { bags: '', loose: '' }, who)));
  assert.ok(refused(() => S.spreadRow(steady, hand, { gardenId: G, beds: [], lb: '' }, who)));
  assert.equal(S.stockRow(steady, feed, 'count', { bags: 0, loose: '' }, who).items.p17.lb, 0);
});
check('the tank of a part left out empties nothing: its fills are not counted, its feed is not bought and is not called spread by hand', () => {
  const b = counted(steady, 0), left = { all: false, bed: x => x.gardenId !== G }, all = S.shelf(eng, b, DAY, 2027), out = S.shelf(eng, b, DAY, 2027, left), one = out.kinds.find(k => k.id === 'p17');
  assert.ok(all.buy.length === 1 && all.tanks.length === 1);
  assert.deepEqual([out.buy.length, out.tanks.length, one.says, one.lb], [0, 0, 'done', 0]);
});
