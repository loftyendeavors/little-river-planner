'use strict';
// Answers said out loud while seed is counted (js/seedtalk.js), without a browser: what is taken for a yes, a number or a name, and what
// is asked again because part of it can't be used.
// usage: node seed_talk_test.cjs <app-dir>
const path = require('path'), assert = require('assert');
const { read } = require(path.resolve(process.argv[2], 'js/seedtalk.js'));
const BINS = ['Tomato', 'Cherry tomato', 'Micro - Amaranth'];
const details = [];
let passed = 0;
function test(name, run) {
  try {
    run();
    passed++;
  } catch (e) {
    details.push({ name, error: String(e.message).slice(0, 700) });
  }
}
const each = (cases, get) => {
  for (const [text, want] of cases) assert.deepStrictEqual(get(read(text, BINS)), want, `"${text}"`);
};

test('a yes is a yes only where all of it is one', () => {
  each(['Yes.', 'Yeah, that looks right', 'OK', 'Scout, looks good', 'close enough', 'yes please'].map(t => [t, 'yes']), a => a && a.word);
  each(['Yes, all but ten', 'yes but some are chaff', 'that looks right except the broken ones', ''].map(t => [t, null]), a => a);
});
test('a number in figures or in words is that number', () => each([['Ninety.', 90], ['No, make it ninety', 90], ['about 1,200 seeds', 1200], ['a hundred and twenty', 120], ['two thousand five hundred', 2500], ['nineteen', 19], ['zero', 0]], a => a && a.number));
test('a lot is known by its number, as letters and figures are heard', () => assert.deepStrictEqual([read('it’s lot T 7', ['lot T7', 'lot T8']), read('lot T 9', ['lot T7', 'lot T8'])], [{ name: 'lot T7' }, null]));
test('half a number, or two of them, is none', () => each(['eighty twelve', 'eighty ninety', 'twenty five and', '80 or 90', 'hundred ninety hundred'].map(t => [t, null]), a => a));
test('a bin is known by its whole name', () => each([['Tomato', 'Tomato'], ['next is the cherry tomato bin', 'Cherry tomato'], ['micro amaranth', 'Micro - Amaranth'], ['tomatillo', undefined]], a => (a || {}).name));
test('what is gone and what is still there are told apart', () => each([['None left', 'none'], ['no, it’s gone', 'none'], ['I still have it', 'have'], ['no', 'no'], ['three quarters full', 'most'], ['undo that', 'undo'], ['count it again', 'again'], ['hold on a second', 'wait'], ['pause', 'wait'], ['stop', 'stop']], a => a && a.word));

const failed = details.map(d => d.name);
console.log(JSON.stringify({ passed, of: passed + failed.length, failed, details }));
