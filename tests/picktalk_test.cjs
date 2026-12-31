/* What Scout hears where she asked how much was picked (js/picktalk.js, #1256): an amount, all that is asked for, none, or nothing she can use. Beside
 * the clear ones stand those that must be asked again: another unit, a number with a word left over, two amounts at once.
 * usage: node picktalk_test.cjs <app-dir> */
'use strict';
const path = require('path');
const T = require(path.resolve(process.argv[2], 'js', 'picktalk.js'));
const lb = { name: 'Tomatoes', unit: 'lb', group: '', need: 20, have: 0 }, each = { name: 'Melons', unit: 'each', group: '', need: 12, have: 0 };
const bunch = { name: 'Beets', unit: 'bunch', group: '', need: 8, have: 0 }, head = { name: 'Lettuce', unit: 'head', group: '', need: 32, have: 0 };
const dayOf = words => ({ yesterday: '2027-06-13', today: '2027-06-14', 'on sunday': '2027-06-13' })[words] || 'invalid';
const said = a => (!a ? '-' : [a.none ? 'none' : a.all ? 'all' : a.count, a.date, a.yes && 'yes'].filter(Boolean).join(' '));

const fails = []; let of = 0;
const expect = (name, got, want) => { of++; if (got !== want) fails.push(`${name}: ${got}, not ${want}`); };
const CASES = [[lb, `
  22 = 22
  twenty-two pounds = 22
  12.5 = 12.5
  twelve and a half = 12.5
  twelve and a half pounds of tomatoes = 12.5
  12 point 5 = 12.5
  a pound and a half = 1.5
  half a pound = 0.5
  three quarters of a pound = 0.75
  one hundred and five lbs = 105
  1,200 = 1200
  Scout, I got about 22 please = 22
  about 22 yesterday = 22 2027-06-13
  I picked 22 on Sunday = 22 2027-06-13
  no, eighteen = 18
  yes, 22 = 22 yes
  all of them = all
  yes, all of it = all yes
  yes, all 20 pounds = 20 yes
  none = none
  zero = none
  nothing yet = none
  yes = -
  half = -
  half of it = -
  all but three = -
  all 30 = -
  all except the small ones = -
  22 of the 30 = -
  not 20 = -
  5 more = -
  5 less = -
  -5 = -
  minus 5 = -
  2 or 3 = -
  yesterday 22 and today 5 = -
  22 next week = -
  22 tomorrow or today = -
  22 on Friday = -
  20 bunches = -
  ten kilos = -
  three crates = -
  22 pounds of peppers = -
  a lot = -`], [each, `
  12 = 12
  one melon = 1
  twelve melons = 12
  12.5 = -
  12 pounds = -`], [bunch, `
  eight bunches = 8
  a bunch = 1
  7 and a half = -
  8 pounds = -`], [head, `
  thirty two heads of lettuce = 32
  32 bunches = -`]];
for (const [x, list] of CASES) for (const line of list.trim().split('\n')) {
  const at = line.lastIndexOf(' = '), text = line.slice(0, at).trim();
  expect(`"${text}" of ${x.name}`, String(said(T.hear(text, x, dayOf))), line.slice(at + 3));
}

expect('what is needed, and by when', T.lead(lb, 'Friday'), 'You need 20 pounds of tomatoes by Friday.');
expect('needed today, with some picked', T.lead({ ...lb, have: 8 }, 'today'), 'You need 20 more pounds of tomatoes today.');
expect('one, sold singly', T.back(each, 1, 'Long Rows', ''), '1 melon, picked in Long Rows. Is that right?');
expect('an amount said back has its day', T.back(lb, 12.5, 'Long Rows', 'yesterday'), '12.5 pounds of tomatoes, picked yesterday in Long Rows. Is that right?');
expect('what is left is told once it is saved', T.saved(lb, 12.5, 7.5, ''), 'Got it, 12.5 pounds. That leaves 7.5 to go.');
expect('nothing left, and nothing said of it', T.saved(bunch, 1, 0, ''), 'Got it, 1 bunch.');
console.log(JSON.stringify({ passed: of - fails.length, of, failed: fails, finished: true }));
process.exit(fails.length ? 1 : 0);
