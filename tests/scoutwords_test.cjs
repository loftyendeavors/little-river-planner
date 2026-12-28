'use strict';
/* What Scout says out loud (js/scoutwords.js): it can be said as it stands, it fits what her voice takes in one go, and every
 * figure, day and bed in it is the one it was given. No check of exact wording.
 * usage: node scoutwords_test.cjs <app-dir>
 */
const path = require('node:path');
const Say = require(path.resolve(process.argv[2], 'js', 'scoutwords.js'));
const results = [], failed = [];
const check = (name, ok, detail) => {
  results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(detail)}`);
  if (!ok) failed.push(name);
};
const NOW = '2027-06-27', LIMIT = 480;   // the most characters worker/lrf-plan-sync.js puts into her voice at once
const long = 'Moonlight Harvest Brandywine Extra Early';
const seed = (short, onHand = 25) => ({ unit: 'seeds', onHand, onOrder: 1000, next: { day: '2027-07-04', need: 49, short } });
const said = {
  late: Say.needs({
    lateCount: 610, nextJob: null, today: NOW,
    list: [
      { kind: 'late', title: 'Sow snapdragon', day: '2027-02-15' }, { kind: 'settle', count: 30 },
      { kind: 'seed', short: 1056, unit: 'seeds', variety: { name: long }, day: '2027-02-24', onOrder: 100 }
    ]
  }),
  calm: Say.needs({
    lateCount: 0, nextJob: { title: 'Sow basil', due: '2027-07-20' }, today: NOW,
    list: [
      { kind: 'early', garden: 'House A', what: '3 tomato beds', beds: 3, days: 9, day: '2027-07-20', to: '2027-07-29', frost: false },
      { kind: 'gaps', count: 23, garden: 'New Ground', bed: '1', longestDays: 81, date: NOW }
    ]
  }),
  grams: Say.needs({ lateCount: 0, nextJob: null, today: NOW, list: [{ kind: 'seed', short: 1.5, unit: 'g', variety: { name: 'Fallow Dill' }, day: '2027-07-04', onOrder: 0.4 }] }),
  nothing: Say.needs({ lateCount: 0, nextJob: null, today: NOW, list: [] }),
  day: Say.day({ when: 'today', scope: 'all', late: 12, done: 1, halves: [
    { field: false, titles: ['Sow scallion', 'Sow amaranth', 'Pot up basil', 'Sow cress', 'Sow chervil'] }, { field: true, titles: ['Plant out lettuce'] }] }),
  one: Say.day({ when: 'tomorrow', scope: 'nursery', late: 0, done: 0, halves: [{ field: false, titles: ['Sow scallion'] }] }),
  done: Say.day({ when: 'today', scope: 'all', late: 0, done: 4, halves: [] }),
  jobs: Say.jobs(Array.from({ length: 3 }, () => ({ title: 'Plant out lettuce', it: `the ${long} lettuce`, plants: 1200, where: `in ${Say.places('Front Field Extension bed 2, Front Field Extension bed 3 and 4 more')}`, part: true })), { more: 7 }),
  gaps: Say.gaps({ count: 1, longest: Say.bed('New Ground', '1'), full: true, date: NOW }, NOW),
  soon: Say.ready({ what: 'Ember Field tomato', first: '2027-07-18', last: '2027-08-01', field: '2027-06-28', sow: '2027-05-01' }, NOW),
  now: Say.ready({ what: 'Ember Field tomato', first: '2027-06-18', last: '2027-07-01' }, NOW),
  over: Say.ready({ what: 'Ember Field tomato', first: '2027-05-18', last: '2027-06-01' }, NOW),
  none: Say.ready({ what: 'Ember Field tomato' }, NOW),
  plants: Say.plants({ count: 64, feet: 48, apart: 18 }),
  stays: Say.after({ stays: 'basil', until: '2027-09-01', next: 'garlic', day: '2027-10-15' }, NOW),
  then: Say.after({ next: 'garlic', day: '2027-10-15', gap: 20 }, NOW),
  free: Say.after({ free: '2027-07-02' }, NOW),
  short: Say.seed(long, seed(24), NOW, true),
  enough: Say.seed(long, seed(0, 60), NOW, true),
  empty: Say.seed(long, { unit: 'seeds', onHand: 0, onOrder: 0, next: null }, NOW, true),
  uncounted: Say.seed(long, null, NOW),
  house: Say.house('House A', Array.from({ length: 4 }, (_, i) => ({ bed: String(i + 1), names: Array(6).fill(long) })), NOW, NOW),
  holds: Say.holds({ garden: 'House A', name: '2', crops: Array.from({ length: 3 }, () => ({ name: long, plants: 64, first: '2027-06-18', last: '2027-07-30' })) }, NOW, NOW),
  picked: Say.picked({ amount: '8.5 lb', variety: 'Ember Field', product: 'Tomato', where: 'House A bed 2', day: '2027-06-26', warn: 'That is a lot' }, NOW),
  bunches: Say.picked({ amount: '3 bunch', variety: 'Dapple Brook', product: 'Kale', where: 'House A bed 2', day: NOW }, NOW),
  counted: Say.counted({ amount: '30 seeds', variety: 'Sable Sprite', lot: 'T1' }),
  finished: Say.finished({ title: 'Plant out lettuce', name: 'Juniper Rose', where: 'North Field bed 2', plantings: 2, due: '2027-06-20', day: '2027-06-26' }, NOW),
  length: Say.changed({ kind: 'planting', rows: [['Juniper Rose', 'Lettuce'], ['Location', 'North Field bed 2'], ['Length', '48 ft → 40 ft'], ['Plants', '64 → 53']], heading: 'Edit planting' }, NOW),
  shifted: Say.moves({ what: 'Ember Field tomato', from: '2027-07-01', to: '2027-07-03', was: '2027-09-10', first: '2027-09-12', warn: 'It goes in before the last frost' }, NOW),
  moved: Say.changed({ kind: 'delay', rows: [['Sow basil · Orchard Moon', 'Jun 27, 2027'], ['New due date', 'Jun 29, 2027']], heading: 'Reschedule task' }, NOW)
};
for (const [name, text] of Object.entries(said)) {
  const heard = Say.clean(text, 2027);
  check(`${name}: whole sentences, with no sign or label left in them`, /^[A-Z0-9].*[.?]$/.test(heard) && !/[·→×–—_[\]{}]|undefined|null|NaN|\.\.|,,| ,|  |\b\d{4}-\d\d/.test(heard), heard);
  check(`${name}: her voice takes it in one go`, heard.length <= LIMIT, [heard.length, heard]);
}
const has = (name, ...parts) => check(`${name}: says ${parts.join(', ')}`, parts.every(p => Say.clean(said[name], 2027).includes(p)), said[name]);
has('late', '610', 'February 15', '30', '1,056', long, '100');
has('calm', 'sow basil', 'July 20', '9 days', 'July 29', '23', 'bed 1 in New Ground', '81');
has('grams', '1.5 grams', '0.4 grams');
has('day', '6 jobs', '5 in the nursery', '1 in the field', '12');
has('jobs', '1,200 plants', 'beds 2 and 3', '4 more');
has('soon', 'July 18', 'August 1', 'tomorrow');
has('now', 'should', 'Thursday');
has('plants', '64', '48', '18');
has('stays', 'September 1', 'October 15');
has('short', '25', '49', '24', '1,000');
has('picked', '8.5 pounds', 'bed 2 in House A', 'yesterday', 'a lot');
has('counted', '30 seeds', 'T1');
has('finished', 'Juniper Rose', 'North Field, bed 2', 'yesterday', 'June 20');
has('length', '48 feet to 40 feet', '64 to 53', 'Confirm');
has('moved', 'Orchard Moon', 'Tuesday');
has('shifted', 'Thursday', 'Saturday', 'September 12', 'last frost', 'Move it');
check('a date in the plan is what should happen, not what has', !/\bis ready\b/.test(said.now + said.soon), said.now);
check('enough and not enough are told apart', /^Not/.test(said.short) && /^Yes/.test(said.enough) && !/^Yes/.test(said.empty), [said.short, said.enough, said.empty]);
const clean = [
  ['7 in the nursery', '7 in the nursery'], ['June 27, 2027 in the plan', 'June 27, 2027 in the plan'], ['18 in. apart in the row', '18 inches apart in the row'],
  ['rows 1 in apart', 'rows 1 inch apart'], ['It is 6 in.', 'It is 6 inches.'], ['60–65 °F', '60 to 65 degrees'], ['4 lb → 1,000 lb', '4 pounds to 1,000 pounds'], ['the beds — both', 'the beds, both']
];
for (const [text, right] of clean) check(`"${text}" is said "${right}"`, Say.clean(text) === right, Say.clean(text));
console.log(results.join('\n'));
console.log(JSON.stringify({ passed: results.length - failed.length, of: results.length, failed }));
