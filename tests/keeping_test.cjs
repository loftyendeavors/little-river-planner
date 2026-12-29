'use strict';
/* How long a picking keeps, and what is free of each picking (js/keeping.js), with no browser. Every crop here is made up.
 *   1. the oldest picking leaves first, what is left keeps its own day, and the lots of a row add up to its free amount
 *   2. a picking is offered from half its days, and past them only written off; the day it was picked it is never old
 *   3. a crop's own days stand over its weeks of storage, and those over the suggestion; a wrong figure in a file is passed over
 *   4. every crop of the library has a suggestion, from the narrower of two names
 * usage: node --test tests/keeping_test.cjs
 */
const path = require('path'), test = require('node:test'), assert = require('node:assert/strict');
const app = process.env.LRF_APP || path.join(__dirname, '..');
const K = require(path.resolve(app, 'js/keeping.js')), Lib = require(path.resolve(app, 'js/library.js')), E = require(path.resolve(app, 'js/engine.js'));

const WEEK = '2027-07-12', slot = { row: 'cuke', unit: 'lb', week: WEEK };
const pick = (date, amount, plantingId = 'p1') => ({ ...slot, date, amount, cropId: 'cuke', plantingId });
const brief = list => list.map(x => [x.date, x.amount, x.state]);

test('30 lb picked on Monday and 20 on Wednesday, 28 gone: 2 lb of Monday and all of Wednesday are left', () => {
  const got = K.lots([{ ...slot, free: 22000 }], [pick('2027-07-14', 20000), pick('2027-07-12', 30000)], () => 6, '2027-07-15');
  assert.deepEqual(brief(got), [['2027-07-12', 2000, 'old'], ['2027-07-14', 20000, 'fresh']]);
  assert.deepEqual(got.map(x => x.days), [3, 1]);
});
test('the lots of a row always add up to what is free, whatever the pickings say', () => {
  const picks = [pick('2027-07-12', 30000), pick('2027-07-12', 5000, 'p2'), pick('2027-07-14', 20000)];
  for (const free of [0, 1, 19999, 20000, 24000, 55000, 60000]) {
    const got = K.lots([{ ...slot, free }], picks, () => 6, '2027-07-15');
    assert.equal(got.reduce((n, x) => n + x.amount, 0), free);
  }
  assert.deepEqual(K.lots([{ ...slot, free: -4000 }], picks, () => 6, '2027-07-15'), [], 'more promised than picked leaves nothing free');
});
test('one day picked from two beds is one lot that knows both', () => {
  const [one, ...rest] = K.lots([{ ...slot, free: 8000 }], [pick('2027-07-12', 5000), pick('2027-07-12', 5000, 'p2')], () => 6, '2027-07-12');
  assert.equal(rest.length, 0);
  assert.deepEqual([one.amount, one.plantingIds.slice().sort()], [8000, ['p1', 'p2']]);
});
test('a picking of another week, unit or crop is never drawn on', () => {
  const others = [{ ...pick('2027-07-19', 9000), week: '2027-07-19' }, { ...pick('2027-07-16', 9000), unit: 'each' }, { ...pick('2027-07-16', 9000), row: 'other' }];
  const got = K.lots([{ ...slot, free: 3000 }], [...others, pick('2027-07-14', 9000)], () => 30, '2027-07-19');
  assert.deepEqual(brief(got), [['2027-07-14', 3000, 'fresh']]);
});
test('old from half its days, gone the day after its last', () => {
  assert.deepEqual([0, 3, 4, 7, 8].map(n => K.stateAt(n, 7)), ['fresh', 'fresh', 'old', 'old', 'gone']);
  assert.deepEqual([0, 1, 2].map(n => K.stateAt(n, 1)), ['fresh', 'old', 'gone'], 'the day it was picked is never old');
});
test('days are counted through the change of the clocks', () => {
  assert.equal(K.age('2027-03-13', '2027-03-15'), 2);
  assert.equal(K.age('2027-11-06', '2027-11-08'), 2);
});
test('the grower’s days stand over the storage weeks, and those over the suggestion', () => {
  const eng = (crop, weeks) => ({ crop: () => crop, harvestFor: () => ({ keep: { value: weeks } }) }), cuke = { name: 'Cucumber' };
  assert.equal(K.daysOf(eng(cuke, 0), 'x'), 10);
  assert.equal(K.daysOf(eng(cuke, 3), 'x'), 21);
  assert.equal(K.daysOf(eng(cuke, 0.05), 'x'), 1);
  assert.equal(K.daysOf(eng({ ...cuke, freshDays: 4 }, 3), 'x'), 4);
  assert.equal(K.daysOf(eng({ ...cuke, freshDays: 4 }, 3), 'x', { suggestion: true }), 21);
  for (const bad of [0, -1, 2.5, 366, '4', null]) assert.equal(K.daysOf(eng({ ...cuke, freshDays: bad }, 0), 'x'), 10);
});
test('the engine’s own crop record gives the days', () => {
  const eng = E.create({ settings: { year: 2027 }, gardens: [], beds: [], varieties: [], plantings: [], crops: [{ id: 'cucumber', freshDays: 5 }] }, Lib);
  assert.equal(K.daysOf(eng, 'cucumber'), 5);
  assert.equal(K.daysOf(eng, 'cucumber', { suggestion: true }), 10);
  assert.equal(K.daysOf(eng, 'tomato'), 4);
});
test('the narrower name decides, and a name that only begins like a crop is not that crop', () => {
  const days = name => K.suggested({ name }).days;
  assert.deepEqual([days('Winter squash'), days('Summer squash'), days('Scallion'), days('Onion (bulb)'), days('Cherry tomatoes')], [30, 4, 21, 30, 4]);
  assert.deepEqual([days('Butternut squash'), days('Squash (winter)'), days('Yellow squash'), days('Garlic scapes'), days('Garlic chives'), days('Garlic')], [30, 30, 4, 14, 7, 180]);
  assert.deepEqual(K.suggested({ name: 'Squash' }), { days: 7, source: null }, 'a squash that could be either is not guessed at');
  assert.equal(K.suggested({ name: 'Peach' }).source, null);
  assert.equal(K.suggested({ name: 'Yarrow', baseUnit: 'stem' }).days, 4);
});
test('every crop of the library has whole days to go by', () => {
  for (const c of Lib.crops) assert.ok(Number.isInteger(K.suggested(c).days) && K.suggested(c).days > 0, c.id);
});
