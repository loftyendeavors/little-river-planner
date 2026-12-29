/* What is offered to spray and release in a place (js/pestproducts.js, #1551): a product its label rules out there is left out by name, a figure
 * nobody has read is never made up, and what the grower read off the label in hand stands over the published one.
 * usage: node pest_products_test.cjs <app-dir> */
'use strict';
const path = require('path'), js = f => require(path.resolve(process.argv[2], 'js', f));
const { SPRAYS, RELEASES, offer } = js('pestproducts.js'), { PROBLEMS } = js('farmcore.js');
let passed = 0; const failed = [];
const check = (name, ok, detail) => { if (ok) passed++; else failed.push(`${name}: ${JSON.stringify(detail)}`); };
const ids = rows => rows.map(x => x.id), row = (got, id) => got.offered.find(x => x.id === id);
const house = { covered: true, food: true, only: 'tomato' }, field = { covered: false, food: true, only: null }, flowers = { covered: true, food: false, only: null };

const tomatoes = offer('spray', [], house);
check('where food stands, the two sprays labelled for flowers are left out, and named', ids(tomatoes.left).join() === 'conserve,endeavor' && !row(tomatoes, 'conserve'), tomatoes.left);
check('where only flowers stand they are offered', offer('spray', [], flowers).left.length === 0 && !!row(offer('spray', [], flowers), 'conserve'), null);
check('Radiant under cover offers no hours and no days: no label for it there was found', row(tomatoes, 'radiant-cover').rei === null && row(tomatoes, 'radiant-cover').phi === null && !row(tomatoes, 'radiant'), tomatoes.offered);
check('Radiant in the field offers its hours, and leaves the days, which differ by crop', row(offer('spray', [], field), 'radiant').rei === 4 && row(offer('spray', [], field), 'radiant').phi === null, row(offer('spray', [], field), 'radiant'));
check('a figure that is published is not said to be the grower’s own', tomatoes.offered.every(x => !x.own), tomatoes.offered);

const own = [{ id: 'oso', kind: 'spray', name: 'OSO 5%SC', rei: 6, phi: 2 }, { id: 'radiant', kind: 'spray', name: 'Radiant SC', rei: 4, phi: 1 }, { id: 'milstop', kind: 'spray', name: 'MilStop', rei: 1 }, { id: 'mine', kind: 'spray', name: 'Neem' }, { id: 'cease', kind: 'spray', name: 'Cease', off: true }, { id: 'conserve', kind: 'spray', name: 'Conserve', rei: 4, phi: 0 }];
const mine = offer('spray', own, house);
check('the grower’s own label stands over the published figures', row(mine, 'oso').rei === 6 && row(mine, 'oso').phi === 2 && row(mine, 'oso').own && row(mine, 'oso').name === 'OSO 5%SC', row(mine, 'oso'));
check('a figure left blank on the grower’s own label is not filled from the published one', row(mine, 'milstop').rei === 1 && row(mine, 'milstop').phi === null && row(offer('spray', [{ id: 'oso', kind: 'spray', name: 'OSO' }], house), 'oso').rei === null, row(mine, 'milstop'));
check('a field label read for Radiant never reaches a house, and its days are asked for again at each crop', row(mine, 'radiant-cover').rei === null && !row(mine, 'radiant') && row(offer('spray', own, field), 'radiant').rei === 4 && row(offer('spray', own, field), 'radiant').phi === null, mine.offered);
check('a product of the farm’s own is offered, with nothing made up', row(mine, 'mine').rei === null && row(mine, 'mine').phi === null && row(mine, 'mine').own, row(mine, 'mine'));
check('one put away is not offered', !row(mine, 'cease'), ids(mine.offered));
check('entering a label does not put a flower spray on food', !row(mine, 'conserve') && ids(mine.left).includes('conserve'), ids(mine.offered));
check('a spray is never offered as a release', !offer('release', own, house).offered.some(x => x.id === 'mine'), null);

check('swirskii and Orius are left out of a house of tomatoes alone', ids(offer('release', [], house).left).join() === 'swirskii,orius', offer('release', [], house).left);
check('they are offered where other crops stand too', offer('release', [], { ...house, only: null }).left.length === 0, null);
check('sachets are asked for again after four weeks, loose ones not unless the grower says', RELEASES.every(x => (x.form === 'sachets' ? x.weeks === 4 : !x.weeks)), RELEASES);
check('every problem a product answers is one the farm walk knows', [...SPRAYS, ...RELEASES].every(x => x.treats.length && x.treats.every(code => PROBLEMS[code])), [...SPRAYS, ...RELEASES].flatMap(x => x.treats).filter(code => !PROBLEMS[code]));
check('no id stands twice', new Set(ids([...SPRAYS, ...RELEASES])).size === SPRAYS.length + RELEASES.length, null);
console.log(JSON.stringify({ passed, of: passed + failed.length, failed }));
process.exit(failed.length ? 1 : 0);
