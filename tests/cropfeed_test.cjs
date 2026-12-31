'use strict';
/* What a planting was fed in pounds an acre (js/cropfeed.js), on a plan of three beds with one crop after another.
 * usage: node cropfeed_test.cjs <app-dir> */
const path = require('path'), assert = require('assert');
const req = f => require(path.resolve(process.argv[2], 'js', f)), results = [];
const E = req('engine.js'), Lib = req('library.js'), W = req('waterfeed.js'), G = req('gardenwater.js'), D = req('dosatrons.js'), C = req('cropfeed.js');
const t = (name, fn) => { try { fn(); results.push({ name, ok: true }); } catch (e) { results.push({ name, ok: false, detail: String(e?.message || e).slice(0, 400) }); } };
const near = (a, b, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} is not ${b}`);
const bed = (id, n) => ({ id, gardenId: 'g', bed: String(n), type: 'IG', w: 4, l: 100, active: true });
const plant = (id, bedId, date, hw, tapeLines) => ({ id, bedId, cropId: 'tomato', date, dtm: 60, hw, tapeLines, tapeLinesAt: '2027-04-01T12:00:00Z' });
const plan = { settings: { year: 2027, timeZone: 'America/New_York', frostLast: '04-01', frostFirst: '10-31' }, gardens: [{ id: 'g', name: 'Field', type: 'field' }], beds: [bed('a', 1), bed('b', 2), bed('c', 3)], crops: [], varieties: [],
  plantings: [plant('a1', 'a', '2027-04-15', 26, 2), plant('b1', 'b', '2027-04-15', 78, 1), plant('a2', 'a', '2027-08-01', 10, 2)] };
const eng = E.create(plan, Lib), p = id => eng.plan.plantings.find(x => x.id === id);
let base = { zones: {}, reports: {}, setups: { g: { gardenId: 'g', tape: W.STANDARD.tapes } } };
base = D.save(W.put(base, 'products', W.product('pea', { name: '17-5-17', bag: 25, n: 17, p: 5, k: 17 })), 'd', { name: 'Field', ratio: 100, tanks: { a: { gallons: 30 } }, productId: 'pea', ppm: 100 });
const zone = { id: 'z', gardenId: 'g', name: 'Field', beds: ['a', 'b'], rate: null };
const water = (book, day, more = {}) => {
  const at = `${day}T15:00:00.000Z`, run = G.run(eng, book, { zone, beds: zone.beds, at, gallons: 300, feed: { id: 'd' }, ...more });
  return W.put(book, 'reports', G.entered(book, run, { id: 'w' + day, at }));
};
const LB = 300 * 3.785411784 * 100 / 453592.37, ACRE = 43560 / 400;   // nitrogen in 300 gallons at 100 ppm; what a pound on one bed is an acre

t('the plan is the one the figures below are for', () => { assert.ok(eng.calc(p('a1')) && eng.calc(p('b1')) && eng.calc(p('a2'))); });
t('300 gallons at 100 ppm over a bed of two lines and a bed of one: two thirds and one third of the nitrogen, and as much potash with 17-5-17', () => {
  const book = water(base, '2027-06-10'), a = C.given(eng, book, p('a1'), '2027-06-20'), b = C.given(eng, book, p('b1'), '2027-06-20');
  near(a.n, LB * 2 / 3 * ACRE); near(b.n, LB / 3 * ACRE); near(a.k, a.n); assert.equal(a.unknown, 0);
});
t('one inch of water at 100 ppm brings 22.7 lb of nitrogen an acre', () => {
  const book = water(base, '2027-06-10', { zone: { ...zone, beds: ['b'] }, beds: ['b'], gallons: 1 / W.inchesOver(1, 400) });
  near(C.given(eng, book, p('b1'), '2027-06-20').n, 22.65, 0.05);
});
t('plain water feeds nothing, a crop never fed has 0, and feed of an unknown amount is counted beside the pounds', () => {
  assert.equal(C.given(eng, base, p('a1'), '2027-06-20').n, 0);
  assert.deepEqual((x => [x.n, x.unknown])(C.given(eng, water(base, '2027-06-10', { feed: { plain: true } }), p('a1'), '2027-06-20')), [0, 0]);
  const silent = water(base, '2027-06-10', { feed: null }), some = water(silent, '2027-06-12');
  assert.deepEqual((x => [x.n, x.k, x.unknown])(C.given(eng, silent, p('a1'), '2027-06-20')), [null, null, 1]);
  assert.deepEqual((x => [x.n > 0, x.unknown, x.week.n])(C.given(eng, some, p('a1'), '2027-06-16')), [true, 1, null]);
});
t('a crop in bags, pots or a tower has no pounds an acre, whatever it was fed', () => {
  const book = water(base, '2027-06-10'), on = more => { const e = E.create({ ...plan, beds: [{ ...bed('a', 1), ...more }, bed('b', 2), bed('c', 3)] }, Lib); return C.ofPlanting(e, book, e.planting('a1'), '2027-06-20'); };
  assert.ok(on({}).n.have > 0); assert.ok(on({ media: 'soil' }));
  for (const more of [{ media: 'bag' }, { type: 'CT' }, { type: 'Sites' }]) assert.equal(on(more), null, JSON.stringify(more));
});
t('a second crop in the bed starts from nothing, and what was spread between the two is its own', () => {
  let book = water(base, '2027-06-10');
  book = W.put(book, 'reports', { id: 's', job: 's', kind: 'spread', gardenId: 'g', at: '2027-07-20T12:00:00.000Z', entered: '2027-07-20T12:00:00.000Z', label: 'Pellets', beds: ['a'], items: { x: { name: 'Pellets', lb: 10, n: 5, p: 4, k: 3 } } });
  const second = C.given(eng, book, p('a2'), '2027-08-20'), first = C.given(eng, book, p('a1'), '2027-08-20');
  near(second.n, 0.5 * ACRE); near(second.k, 0.3 * ACRE); near(first.n, LB * 2 / 3 * ACRE);
});
t('spread on the whole garden, it lies on every bed alike', () => {
  const book = W.put(base, 'reports', { id: 's', job: 's', kind: 'spread', gardenId: 'g', at: '2027-04-10T12:00:00.000Z', entered: '2027-04-10T12:00:00.000Z', label: 'Pellets', beds: [], items: { x: { name: 'Pellets', lb: 30, n: 5, p: 4, k: 3 } } });
  for (const id of ['a1', 'b1']) near(C.given(eng, book, p(id), '2027-06-20').n, 1.5 / 1200 * 43560);
});
t('organic fertilizer gives 65% of its nitrogen the first year and all its potash; compost gives potash, and its nitrogen is said to be left out', () => {
  const spread = (name, lb) => C.given(eng, W.put(base, 'reports', { id: 's', job: 's', kind: 'spread', gardenId: 'g', at: '2027-04-10T12:00:00.000Z', entered: '2027-04-10T12:00:00.000Z', label: name, beds: ['a'], items: { x: { name, lb, n: 4, p: 3, k: 10 } } }), p('a1'), '2027-05-01');
  const organic = spread('Kreher’s 4-3-10', 10), soluble = spread('Potassium nitrate', 10), compost = spread('Compost', 10);
  near(organic.n, 0.26 * ACRE); near(organic.k, ACRE); near(soluble.n, 0.4 * ACRE);
  assert.deepEqual([compost.n, compost.compost, organic.compost], [0, true, false]); near(compost.k, ACRE);
  assert.deepEqual([organic, soluble, compost].map(x => x.organic), [true, false, false], 'only a figure that holds part of an organic product’s nitrogen says so');
});
t('the day a target is reached at the last week’s rate, or how far it gets by the last pick', () => {
  const got = { n: 84, k: 84, week: { n: 2, k: 2 }, end: '2027-07-12', last: '2027-08-31' };
  assert.equal(C.stands(got, 140, 'n').on, '2027-08-09'); near(C.stands(got, 140, 'n').percent, 60);
  const k = C.stands(got, 220, 'k'); assert.equal(k.on, ''); near(k.by, 184);
  assert.equal(C.stands(got, 80, 'n').reached, true);
  assert.equal(C.stands({ ...got, end: got.last }, 220, 'k').by, null);
  assert.deepEqual([C.stands(got, null, 'n').percent, C.stands({ ...got, week: { n: null } }, 140, 'n').on], [null, '']);
});
t('a garden’s figure is over the beds with a crop in them, and has a target only where each of its crops has one', () => {
  const book = water(base, '2027-06-10'), goalOf = (_, planting) => (planting.id === 'a1' ? { n: 100, k: 100 } : { n: 200, k: null }), x = C.ofGarden(eng, book, 'g', '2027-06-20', { goalOf });
  near(x.n.have, LB / 800 * 43560); near(x.n.goal, 150); assert.equal(x.k.goal, null);
  assert.equal(C.ofGarden(eng, book, 'g', '2027-12-20', { goalOf }), null);
});
t('crops side by side in one bed each count by their own rows, and one without a target leaves the garden without', () => {
  const side = (id, rowStart, rowCount) => ({ ...plant(id, 'a', '2027-04-15', 26, 2), ft: 100, rowsPerBed: 4, inRow: 20, rowSp: 12, bedLayout: { v: 1, groupId: 's', rowStart, rowCount, startFt: 0 } });
  const e = E.create({ ...plan, plantings: [side('s1', 0, 3), side('s2', 3, 1)] }, Lib), goal = of => C.ofGarden(e, water(base, '2027-06-10'), 'g', '2027-06-20', { goalOf: (_, x) => of[x.id] }).n.goal;
  near(goal({ s1: { n: 100, k: null }, s2: { n: 200, k: null } }), 125); assert.equal(goal({ s1: { n: 100, k: null }, s2: null }), null);
});
t('a crop that goes in on the day the last one comes out starts from nothing too, but has what is spread that day', () => {
  const out = C.given(eng, base, p('a1'), '2027-12-01').last, e = E.create({ ...plan, plantings: [p('a1'), { ...p('a2'), date: out }] }, Lib), next = e.planting('a2');
  const spread = day => C.given(e, W.put(base, 'reports', { id: 's', job: 's', kind: 'spread', gardenId: 'g', at: `${day}T16:00:00.000Z`, entered: `${day}T16:00:00.000Z`, label: 'Pellets', beds: ['a'], items: { x: { name: 'Pellets', lb: 10, n: 5, p: 4, k: 3 } } }), next, '2027-12-01');
  assert.equal(spread('2027-06-20').from, out); assert.equal(spread('2027-06-20').n, 0); near(spread(out).n, 0.5 * ACRE);
});
t('what was spread while the first crop stood is not counted for the second', () => {
  const book = W.put(base, 'reports', { id: 's', job: 's', kind: 'spread', gardenId: 'g', at: '2027-06-20T12:00:00.000Z', entered: '2027-06-20T12:00:00.000Z', label: 'Pellets', beds: ['a'], items: { x: { name: 'Pellets', lb: 10, n: 5, p: 4, k: 3 } } });
  assert.equal(C.given(eng, book, p('a2'), '2027-08-20').n, 0); near(C.given(eng, book, p('a1'), '2027-06-25').n, 0.5 * ACRE);
});
t('a garden names a day only while all its crops stand, and never the pounds it stops at', () => {
  let book = base;
  for (const day of ['2027-06-14', '2027-06-16', '2027-06-18']) book = water(book, day);
  const last = [p('a1'), p('b1')].map(x => C.given(eng, book, x, '2027-06-18').last).sort()[0], at = n => C.ofGarden(eng, book, 'g', '2027-06-18', { goalOf: () => ({ n, k: null }) }).n;
  assert.ok(at(100).on && at(100).on <= last); assert.deepEqual((x => [x.on, x.by])(at(5000)), ['', null]);
  const between = C.ofGarden(eng, book, 'g', '2027-06-18', { goalOf: () => ({ n: 50, k: null }) });
  assert.equal(between.last, last);
});
// a1's crop is tomatoes in the field, planted Thursday, April 15: its first 100 lb is due evenly over four weeks, 25 a week
const standing = (x, day = '2027-06-20') => C.dueNow(eng, p('a1'), day, { goal: { start: 160, n: 160 }, feedings: 3, unknown: 0, ...x, n: { have: x.have } });
t('a crop is short under half of what is due, running low under four fifths, and fed from there on', () => {
  const { due } = standing({ have: 0 }), look = part => standing({ have: due * part }).look;
  assert.ok(due > 100 && due < 160, String(due));
  assert.deepEqual([0, 0.49, 0.51, 0.79, 0.81, 1, 1.4].map(look), ['hot', 'hot', 'low', 'low', 'fed', 'fed', 'fed']);
  near(standing({ have: due * 0.6 }).short, due * 0.4); assert.equal(standing({ have: 500 }).short, 0);
  assert.deepEqual([standing({ have: 40 }).level, standing({ have: 500 }).level], [0.25, 1], 'its bed fills with the season’s target');
});
t('a crop is judged by whole weeks: what is due holds from Monday to Sunday, so a week without its feeding is late once it is over', () => {
  const due = day => standing({ have: 0 }, day).due;
  assert.equal(due('2027-04-18'), 0); near(due('2027-04-19'), 300 / 28 ); near(due('2027-04-25'), 300 / 28); near(due('2027-04-26'), 1000 / 28);
  assert.equal(standing({ have: 0 }, '2027-04-16').look, 'fed'); assert.equal(standing({ have: 48 }, '2027-05-02').look, 'fed'); assert.equal(standing({ have: 48 }, '2027-05-03').look, 'low');
});
t('fewer than 10 lb an acre behind calls nobody, and in the last two weeks of a crop nothing is urgent', () => {
  assert.equal(standing({ have: 1 }, '2027-04-20').look, 'fed'); assert.equal(standing({ have: 0 }, '2027-04-20').look, 'hot');
  const last = eng.calc(p('a1')).last, day = n => E.d2s(E.addDays(last, -n));
  assert.deepEqual([15, 14, 3].map(n => standing({ have: 10 }, day(n)).look), ['hot', 'low', 'low']);
});
t('week by week: the pounds fed in each, what the crop had by its end, and the line it should have reached; nothing before it went in', () => {
  const spread = (book, day, lb) => W.put(book, 'reports', { id: 's' + day, job: 's' + day, kind: 'spread', gardenId: 'g', at: `${day}T16:00:00.000Z`, entered: `${day}T16:00:00.000Z`, label: 'Pellets', beds: ['a'], items: { x: { name: 'Pellets', lb, n: 10, p: 0, k: 0 } } });
  const book = spread(spread(spread(base, '2027-04-14', 1), '2027-04-28', 2), '2027-05-05', 1), x = { goal: { start: 160, n: 160 } }, of = day => C.weeks(eng, p('a1'), day, x, { fed: C.feedings(eng, book, eng.plan.gardens[0]) });
  const rows = of('2027-05-05'), lb = ACRE / 10;
  assert.deepEqual(rows.map(w => w.from), ['2027-04-12', '2027-04-19', '2027-04-26', '2027-05-03', '2027-05-10', '2027-05-17']);
  assert.deepEqual(rows.map(w => w.fed === null ? null : Math.round(w.fed / lb)), [1, 0, 2, 1, null, null]); assert.deepEqual(rows.map(w => w.now), [false, false, false, true, false, false]);
  near(rows[0].due, 300 / 28); near(rows[1].more, 25); near(rows[3].had, 4 * lb); assert.equal(rows[4].had, null); assert.ok(rows[4].due > rows[3].due);
  assert.deepEqual(rows.map(w => w.look), ['fed', 'hot', 'low', 'low', null, null].map((l, i) => (rows[i].had === null ? null : l)), rows.map(w => [w.due, w.had]).join(' | '));
  assert.equal(rows[3].look, C.dueNow(eng, p('a1'), '2027-05-05', C.ofPlanting(eng, book, p('a1'), '2027-05-05', { goalOf: () => ({ start: 160, n: 160 }) })).look, 'this week’s column has the bed’s own color');
});
t('a crop still standing after its last pick has this week too, and no week to come', () => {
  const late = E.d2s(E.addDays(eng.calc(p('a1')).last, 20)), rows = C.weeks(eng, p('a1'), late, { goal: { start: 160, n: 160 } }, { fed: [] });
  assert.equal(rows.length, 5); assert.equal(rows.at(-1).now, true);
});
t('of two crops in a bed the one that needs feed soonest is shown, whatever the other has reached', () => {
  const at = (look, due, have) => ({ look, due, have, short: Math.max(0, due - have) }), hot = at('hot', 60, 24), sort = (...x) => x.sort(C.soonest).map(q => `${q.look} ${q.have}`).join();
  assert.equal(sort(at('fed', 0, 0), hot), 'hot 24,fed 0', 'nothing due yet'); assert.equal(sort(at('fed', 11.9, 4), hot), 'hot 24,fed 4', 'a few pounds short is fed');
  assert.equal(sort(at('low', 60, 40), hot, at('hot', 60, 6)), 'hot 6,hot 24,low 40'); assert.equal(C.soonest(at('fed', 0, 0), at('fed', 0, 0)), 0);
});
t('the week that runs into the new year keeps a standing crop’s due, and it has no week after', () => {
  const e = E.create({ ...plan, plantings: [{ id: 'r', bedId: 'a', cropId: 'raspberry', date: '2027-05-01', plantedIn: 2027 }] }, Lib), rows = C.weeks(e, e.planting('r'), '2027-12-30', { goal: { start: 40, n: 40 } }, { fed: [] });
  assert.equal(rows.at(-1).from, '2027-12-27'); assert.equal(rows.at(-1).now, true); assert.ok(rows.at(-1).due > 30 && rows.at(-1).due >= rows.at(-2).due && rows.at(-1).more >= 0, JSON.stringify(rows.slice(-2)));
  const late = E.create({ ...plan, plantings: [{ id: 'r', bedId: 'a', cropId: 'raspberry', date: '2027-10-01', plantedIn: 2027 }] }, Lib), on = day => C.weeks(late, late.planting('r'), day, { goal: { start: 40, n: 40 } }, { fed: [] }).at(-1).from;
  assert.ok(late.calc(late.planting('r')).last.getFullYear() === 2028); assert.deepEqual([on('2027-12-30'), on('2027-12-14')], ['2027-12-27', '2027-12-27']);
  const over = E.create({ ...plan, plantings: [{ ...plant('w', 'a', '2027-11-15', 26, 2), dtm: 90 }] }, Lib), due = C.weeks(over, over.planting('w'), '2027-12-30', { goal: { start: 160, n: 160 } }, { fed: [] }).slice(-3).map(w => w.due);
  assert.ok(due[0] < due[1] && due[1] < due[2], 'a crop that isn’t a standing one goes on through the winter: ' + due);
});
t('what is not known never passes for short or fed: no target, nothing written down, or an amount nobody entered', () => {
  const why = x => (r => [r.look, r.why].join())(standing(x));
  assert.equal(why({ have: 50, goal: null }), 'unknown,target'); assert.equal(why({ have: 0, feedings: 0 }), 'unknown,record');
  assert.equal(why({ have: null, unknown: 3 }), 'unknown,amount'); assert.equal(standing({ have: null, unknown: 1 }, '2027-04-17').look, 'unknown'); assert.equal(why({ have: 0, goal: null, feedings: 0 }), 'unknown,target'); assert.equal(why({ have: 20, unknown: 1 }), 'unknown,amount'); assert.equal(standing({ have: 150, unknown: 1 }).look, 'fed');
  assert.equal(why({ have: 0, unknown: 1 }), 'unknown,amount'); assert.equal(standing({ have: 0, unknown: 1 }, '2027-04-17').look, 'unknown', 'nothing due yet, and fed an amount nobody knows');
  assert.deepEqual([standing({ have: 150, unknown: 1 }).atLeast, standing({ have: 150 }).atLeast], [true, false]);
});
t('from the book itself: plain water is known to feed nothing, so the crop needs feed, and a full spreading covers it', () => {
  const stand = book => { const x = C.ofPlanting(eng, book, p('a1'), '2027-06-20', { goalOf: () => ({ start: 160, n: 160, k: null }) }); return C.dueNow(eng, p('a1'), '2027-06-20', x); };
  const plain = water(base, '2027-06-10', { feed: { plain: true } });
  assert.equal(stand(base).why, 'record'); assert.equal(stand(plain).look, 'hot');
  assert.equal(stand(W.put(plain, 'reports', { id: 's', job: 's', kind: 'spread', gardenId: 'g', at: '2027-04-20T12:00:00.000Z', entered: '2027-04-20T12:00:00.000Z', label: 'Pellets', beds: ['a'], items: { x: { name: 'Pellets', lb: 10, n: 14, p: 4, k: 3 } } })).look, 'fed');
});
const failed = results.filter(r => !r.ok);
console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
