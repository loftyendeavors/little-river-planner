'use strict';
// One record for each Dosatron set-up (#416), without a browser: its scale and tanks, the weights worked out from them, its pH
// tank, what it feeds, its refills and empty marks (js/dosatrons.js); held to the plan's shape (plan_shape.cjs), noted by the plan guard (js/planshape.js) where it is
// wrong, joined from two devices (js/merge.js) and named in a backup's summary (js/planio.js).
// usage: node dosatrons_test.cjs <app-dir> <plan.json: a backup's>
const path = require('path'), fs = require('fs');
const [APP, PLAN] = process.argv.slice(2);
const results = [], fail = [];
let finished = false, stopped = '';
process.on('uncaughtException', e => { stopped = String(e && e.stack || e).split('\n').slice(0, 4).join(' | '); process.exit(1); });
process.on('exit', () => {
  if (!finished) { results.push(`FAIL (the test stopped before its end) ${stopped}`); fail.push('(the test stopped before its end)'); }
  console.log(results.join('\n'));
  console.log(JSON.stringify({ passed: results.length - fail.length, of: results.length, failed: fail }));
  if (fail.length) process.exitCode = 1;
});
const check = (name, ok, detail) => { results.push(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || detail === undefined ? '' : ' ' + JSON.stringify(detail).slice(0, 900)}`); if (!ok) fail.push(name); };
const refused = (run, words) => { try { run(); return false; } catch (e) { return words.test(e.message); } };
global.window = global;
require(path.join(APP, 'js/engine.js'));
const req = name => require(path.join(APP, 'js', name));
const IO = req('planio.js'), Lib = req('library.js');
global.LRFLibrary = global.LRFLibrary || Lib;
const D = req('dosatrons.js'), W = req('waterfeed.js'), Shape = req('planshape.js'), M = req('merge.js'), SH = require('./plan_shape.cjs');
const farm = IO.split(JSON.parse(fs.readFileSync(PLAN, 'utf8'))).core;
const [house, field, other] = farm.gardens.filter(g => farm.beds.some(b => b.gardenId === g.id && b.active !== false)).map(g => g.id);
const bedsOf = gid => farm.beds.filter(b => b.gardenId === gid && b.active !== false);
const withBook = (plan, book) => ({ ...plan, lrfNext: { ...(plan.lrfNext || {}), waterFeed: book } });
const near = (a, b, by = 0.05) => Math.abs(a - b) <= by;
let n = 0;
const id = () => 'r' + (++n);
const at = (day, hour = '08') => `2027-07-${day}T${hour}:00:00.000Z`;
const mark = (day, more = {}) => ({ id, at: at(day), entered: at(day), ...more });

// House A of the issue's example: two 5 gallon tanks in line at 1:200, calcium nitrate in one and 4-18-38 with Epsom salt in the other;
// and one tank of 17-5-17 for the front fields
const base = { products: { cm: W.product('cm', { name: '17-5-17', bag: 25, n: 17, p: 5, k: 17 }) } };
const pair = { name: 'House A', formula: 'tomato', tanks: { a: { gallons: 5 }, b: { gallons: 5 } } };
let book = D.save(base, 'd1', pair);
book = D.save(book, 'd2', { name: 'Front fields', productId: 'cm', ppm: 100, tanks: { a: { gallons: 20 } } });
const CN = 'calcium-nitrate', EP = 'epsom-salt', TOMATO = 'masterblend-4-18-38';

// 1. the record, and the weights worked out from it
const d1 = D.one(book, 'd1'), d2 = D.one(book, 'd2');
check('a new Dosatron starts at 1:200, with no pH tank and nothing said of its water', d1.ratio === 200 && d1.ph === null && d1.water === '' && !d2.tanks.b, d1);
check('a pair holds one ratio, so a new ratio reaches both tanks', D.tanksOf(D.one(D.save(book, 'd1', { ...d1, ratio: 100 }), 'd1')).every(t => t.ratio === 100));
check('both tanks together give the strength at the emitter: 117 ppm N at 1:200', near(D.strength(book, d1).n, 116.8, 0.2), D.strength(book, d1));
const half = D.one(D.save(book, 'd1', { ...d1, ratio: 100 }), 'd1');
check('at 1:100 the weights halve and the strength stays', near(D.weigh(book, half, 'a')[CN].lb, 2.5, 1e-9) && near(D.weigh(book, half, 'b')[EP].lb, 1.5625, 1e-9) && near(D.strength(book, half).n, 116.8, 0.2));
check('one tank of 17-5-17 at 100 ppm is 19.6 lb in 20 gallons at 1:200', near(D.weigh(book, d2, 'a').cm.lb, 19.64, 0.01) && near(D.strength(book, d2).n, 100, 0.01), D.weigh(book, d2, 'a'));
const of = formula => D.one(D.save(book, 'd1', { ...d1, formula }), 'd1');
check('each formula gives its source’s strength: 149 ppm N for 5-11-26, 110 for lettuce', near(D.strength(book, of('fruiting')).n, 148.5, 0.2) && near(D.strength(book, of('lettuce')).n, 110, 0.3), [D.strength(book, of('fruiting')), D.strength(book, of('lettuce'))]);
const nitrates = D.one(D.save(D.save(base, 'd1', { ...pair, tanks: { a: { gallons: 20 }, b: { gallons: 20 } } }), 'd1', { ...pair, tanks: { a: { gallons: 20 }, b: { gallons: 20 } }, formula: 'nitrates' }), 'd1'), nBook = D.save(base, 'd1', nitrates);
check('calcium nitrate with potassium nitrate is 13 lb and 9.6 lb in two 20 gallon tanks at 1:200: 100 ppm N, 132 ppm K2O, no phosphorus', near(D.weigh(nBook, nitrates, 'a')[CN].lb, 13, 1e-9) && near(D.weigh(nBook, nitrates, 'b')['potassium-nitrate'].lb, 9.6, 1e-9)
  && near(D.strength(nBook, nitrates).n, 100, 0.5) && near(D.strength(nBook, nitrates).k, 132.3, 0.5) && D.strength(nBook, nitrates).p === 0 && !D.tooThick(nBook, nitrates) && D.tooThick(nBook, { ...nitrates, ratio: 800 }), D.strength(nBook, nitrates));
check('a tank whose mix is not said leaves the strength and the weights unknown, never half', D.strength(book, of('')).n === null && D.weigh(book, of(''), 'a') === null
  && D.strength(book, { ...d2, ppm: null }).n === null
  && D.strength({ ...book, products: { ...book.products, [CN]: { ...book.products[CN], n: null } } }, d1).n === null);
check('5-11-26 at 1:500 is more than will dissolve, at 1:200 it is not', D.tooThick(book, { ...of('fruiting'), ratio: 500 }) && !D.tooThick(book, of('fruiting')) && !D.tooThick(book, { ...d2, ratio: 500 }));
check('a formula’s products join the shelf once, and the grower’s own figures for one stand', Object.keys(book.products).sort().join() === [CN, 'cm', EP, TOMATO].sort().join()
  && near(D.strength({ ...book, products: { ...book.products, [CN]: { ...book.products[CN], n: 0 } } }, d1).n, 24, 0.2));
check('a name already used, no name, a ratio under 1, a tank of no size and a formula or water nobody has are refused', refused(() => D.save(book, 'd3', { ...pair, name: ' house a ' }), /already has that name/)
  && refused(() => D.save(book, 'd3', { ...pair, name: '' }), /name/) && refused(() => D.save(book, 'd3', { ...pair, name: 'X', ratio: 0.5 }), /ratio/)
  && refused(() => D.save(book, 'd3', { ...pair, name: 'X', tanks: { a: { gallons: 0 } } }), /tank size/) && refused(() => D.save(book, 'd3', { ...pair, name: 'X', formula: 'mystery' }), /formulas/)
  && refused(() => D.save(book, 'd3', { ...pair, name: 'X', water: 'rain' }), /town water or well/));

// 2. what feeds what
const [bed] = bedsOf(house), outside = bedsOf(field)[0];
check('nobody has said is not plain water', D.sourceOf(book, bed) === null && D.sourceOf(D.feedPlace(book, 'garden', house, ''), bed).plain === true);
let fed = D.feedPlace(D.feedPlace(book, 'garden', house, 'd1'), 'garden', field, 'd2');
check('a garden on a Dosatron feeds its beds, and a bed’s own entry stands over its garden’s', D.sourceOf(fed, bed).dosatron.id === 'd1'
  && D.sourceOf(D.feedPlace(fed, 'bed', bed.id, 'd2'), bed).dosatron.id === 'd2' && D.sourceOf(D.feedPlace(fed, 'bed', bed.id, ''), bed).plain);
const shared = D.feedPlace(fed, 'garden', other, 'd2');
check('what a change reaches: every bed of both gardens that share one', D.bedsFed(shared, farm, 'd2').length === bedsOf(field).length + bedsOf(other).length && D.bedsFed(shared, farm, 'd1').length === bedsOf(house).length);
check('moving a garden to another Dosatron takes it off the first', !D.bedsFed(D.feedPlace(fed, 'garden', field, 'd1'), farm, 'd2').length);
const without = D.remove(fed, 'd2');
check('a Dosatron taken away leaves its gardens unsaid, not on plain water', !D.one(without, 'd2') && D.sourceOf(without, outside) === null && D.sourceOf(without, bed).dosatron.id === 'd1'
  && Object.keys(without.fedBy).join() === 'garden:' + house, without.fedBy);
check('a place cannot be put on a Dosatron that is not there', refused(() => D.feedPlace(book, 'garden', house, 'gone'), /Choose one/));

const beds3 = farm.gardens.map(g => bedsOf(g.id)).find(list => list.length >= 3), g3 = beds3[0].gardenId, ids3 = beds3.map(b => b.id), rest3 = ids3.slice(1);
const split = D.feedBeds(D.feedPlace(fed, 'garden', g3, 'd1'), farm, g3, [ids3[0]], 'd2'), says = b => D.sourceOf(split, b)?.dosatron?.id;
check('one house on two Dosatrons: the bed named moves, the rest stay', says(beds3[0]) === 'd2' && beds3.slice(1).every(b => says(b) === 'd1') && split.fedBy['garden:' + g3] === 'd1'
  && Object.keys(split.fedBy).filter(k => k.startsWith('bed:')).length === 1, split.fedBy);
check('beds on two things have no one source, and a house all on one has', D.sourceOfAll(split, beds3) === null && D.sourceOfAll(split, beds3.slice(1)).dosatron.id === 'd1' && D.sourceOfAll({}, beds3) === null);
const whole = D.feedBeds(split, farm, g3, rest3, 'd2');
check('when the last bed moves over, the garden says it and no bed has to', whole.fedBy['garden:' + g3] === 'd2' && !Object.keys(whole.fedBy).some(k => k.startsWith('bed:')), whole.fedBy);
const partly = D.feedBeds({ ...book, fedBy: {} }, farm, g3, [ids3[0]], '');
check('one bed put on plain water says nothing of the beds beside it', D.sourceOf(partly, beds3[0]).plain && beds3.slice(1).every(b => D.sourceOf(partly, b) === null), partly.fedBy);
const back = D.feedBeds(D.feedPlace(fed, 'garden', g3, 'd1'), farm, g3, [ids3[0]], null);
check('one bed taken back to not said: the rest are still fed', D.sourceOf(back, beds3[0]) === null && beds3.slice(1).every(b => D.sourceOf(back, b)?.dosatron?.id === 'd1'), back.fedBy);
check('a Dosatron that feeds one garden counts its refills there; one that is shared counts them to none', D.gardenOf(fed, farm, 'd1') === house && D.gardenOf(shared, farm, 'd2') === '');

// 3. refills and empty marks
const [tankA, tankB] = D.tanksOf(d1);
check('a full mix is 5 lb in each 5 gallon tank; with 1.25 gallons left it is 3.75 lb, so the mix keeps its strength', near(D.weigh(book, d1, 'a')[CN].lb, 5, 1e-9)
  && near(D.weigh(book, d1, 'a', 1.25)[CN].lb, 3.75, 1e-9) && near(D.weigh(book, d1, 'b', 1.25)[EP].lb, 2.34375, 1e-9));
check('more left than the tank holds is refused', refused(() => D.weigh(book, d1, 'a', 6), /more left/));
let run = D.refill(fed, 'd1', mark('01', { plan: farm }));
const both = Object.values(run.reports);
check('one press refills a pair: two reports, each tank’s own weights, and the shelf is drawn once for each', both.length === 2 && W.groups(run, 'refill').length === 2
  && both.every(r => r.gardenId === house && r.ratio === 200) && near(W.stockGroups(run).filter(g => g.chosen.kind === 'refill').reduce((sum, g) => sum + (g.chosen.items[CN]?.lb || 0), 0), 5, 1e-9), both);
check('a tank just refilled is full, with no mark of how long it lasts', D.level(run, tankA).state === 'full' && D.level(run, tankA).lasted.length === 0 && D.level(fed, tankA).state === 'unknown');
run = D.empty(run, 'd1', 'a', { id: id(), at: at('06'), entered: at('06') });
check('one tank of a pair empty and the other not is out of step', D.level(run, tankA).state === 'empty' && D.level(run, tankB).state === 'full' && D.outOfStep(run, d1));
check('two phones marking the same empty tank are one mark', W.groups(D.empty(run, 'd1', 'a', { id: id(), at: at('06', '09'), entered: at('06', '09') }), 'empty').length === 1);
check('a tank marked empty before its last refill is refused', refused(() => D.empty(run, 'd1', 'b', { id: id(), at: '2027-06-20T08:00:00.000Z', entered: at('06') }), /refilled after/));
run = D.empty(run, 'd1', 'b', { id: id(), at: at('06'), entered: at('06') });
check('both empty is not out of step', !D.outOfStep(run, d1));
run = D.refill(run, 'd1', mark('07'));
const after = D.level(run, tankA);
check('refilled again: full, and the last fill is known to have lasted 5 days', after.state === 'full' && after.lasted.length === 1 && near(after.lasted[0], 5, 1e-9), after);
run = D.empty(run, 'd1', 'a', { id: id(), at: at('13'), entered: at('13') });
check('the second fill’s mark is its own: 5 days, then 6', D.level(run, tankA).lasted.map(Math.round).join() === '5,6', D.level(run, tankA));
check('a refill with nobody’s word on what was left says so, and one with 2 gallons left keeps it', both.every(r => r.remainder === null)
  && Object.values(D.refill(fed, 'd1', mark('01', { slots: ['a'], left: { a: 2 } })).reports).map(r => [r.remainder, r.tankId]).join() === '2,d1');
const taken = W.groups(run, 'empty').find(g => g.chosen.at === at('13'));
check('a tank marked empty and filled at the same moment is full, and no fill is said to have lasted no time', D.level(D.empty(D.refill(fed, 'd1', mark('06')), 'd1', 'a', { id: id(), at: at('06'), entered: at('06') }), tankA).lasted.length === 0 && D.level(D.refill(D.empty(fed, 'd1', 'a', { id: id(), at: at('06'), entered: at('06') }), 'd1', mark('06')), tankA).state === 'full');
check('an empty mark taken back leaves the tank full again', D.level({ ...run, cancelled: { [taken.id]: true } }, tankA).state === 'full');
check('a tank with nothing chosen to go in it cannot be refilled', refused(() => D.refill({ ...fed, dosatrons: { ...fed.dosatrons, d2: { ...d2, productId: '' } } }, 'd2', mark('01')), /Choose what goes in/));

const turned = D.save(D.refill(fed, 'd1', mark('01')), 'd1', { ...d1, ratio: 100 });
check('a scale changed after a refill says what the tank was mixed for, until the next refill', D.oldMix(turned, D.one(turned, 'd1'), 'a') === 200 && D.oldMix(run, d1, 'a') === null
  && D.scaleThen(turned, D.one(turned, 'd1')) === 200 && D.oldMix(D.refill(turned, 'd1', mark('09', { left: { a: 0, b: 0 } })), D.one(turned, 'd1'), 'a') === null
  && D.scaleThen(D.refill(turned, 'd1', mark('09', { left: { a: 0, b: 0 } })), D.one(turned, 'd1')) === 100);
const richer = D.save(D.refill(fed, 'd2', mark('01')), 'd2', { ...d2, ppm: 200 }), r2 = D.one(richer, 'd2');
check('a stronger mix on the set-up has not reached the tank: a watering carries what was weighed in, until the next refill', D.oldMix(richer, r2, 'a') === 200 && near(W.stockConcentration(D.fed(richer, r2, 'whole', 200).stock, 200).n, 100, 0.01)
  && near(W.stockConcentration(D.fed(D.refill(richer, 'd2', mark('05', { left: { a: 0 } })), r2, 'whole', 200).stock, 200).n, 200, 0.01));
check('old stock is not topped up with a new mix; an empty tank takes it, and the same mix is topped up as before', refused(() => D.refill(richer, 'd2', mark('05', { left: { a: 10 } })), /mixed another way/)
  && refused(() => D.refill(turned, 'd1', mark('05', { left: { a: 1, b: 1 } })), /mixed another way/) && refused(() => D.refill(richer, 'd2', mark('05')), /mixed another way/) && Object.keys(D.refill(richer, 'd2', mark('05', { left: { a: 0 } })).reports).length === 2
  && Object.keys(D.refill(D.refill(fed, 'd2', mark('01')), 'd2', mark('05', { left: { a: 10 } })).reports).length === 2);
check('topped up, the stock is as strong as it was', near(W.stockConcentration(D.fed(D.refill(D.refill(fed, 'd2', mark('01')), 'd2', mark('05', { left: { a: 15 } })), d2, 'whole', 200).stock, 200).n, 100, 0.01));
const uneven = D.one(D.save(fed, 'd1', { ...d1, tanks: { a: { gallons: 5 }, b: { gallons: 20 } } }), 'd1');
check('with the calcium out 21% of the nitrogen still goes in, whatever the sizes of the tanks', near(D.nitrogenWithout(fed, d1, 'a'), 0.205, 0.002) && near(D.nitrogenWithout(fed, uneven, 'a'), 0.205, 0.002) && near(D.nitrogenWithout(fed, d1, 'b'), 0.795, 0.002));
const halfOut = D.empty(D.refill(fed, 'd1', mark('01')), 'd1', 'a', { id: id(), at: at('03'), entered: at('03') }), bothOut = D.empty(halfOut, 'd1', 'b', { id: id(), at: at('03'), entered: at('03') });
check('a watering takes nothing from a tank that had run out when it started; with both out it is plain water, and before that it is not', !(CN in D.fed(halfOut, d1, 'whole', 200).stock) && CN in D.fed(halfOut, d1, 'whole', 200, null, at('02')).stock
  && !D.ranDry(halfOut, d1) && D.ranDry(bothOut, d1) && !D.ranDry(bothOut, d1, at('02')) && refused(() => D.fed(bothOut, d1, 'whole', 200), /had run out/));
const later = D.refill(richer, 'd2', mark('10', { left: { a: 0 } })), ppmOn = day => W.stockConcentration(D.fed(later, r2, 'whole', 200, null, day).stock, 200).n;
check('a watering written down late goes by what stood in the tank on its own day', near(ppmOn(at('05')), 100, 0.01) && near(ppmOn(at('10')), 200, 0.01) && near(ppmOn(at('12')), 200, 0.01));
const single = D.refill(fed, 'd2', mark('01')), paired = D.save(single, 'd2', { ...d2, formula: 'tomato', tanks: { a: { gallons: 20 }, b: { gallons: 20 } } }), pd = D.one(paired, 'd2');
const made1 = D.save(D.refill(fed, 'd1', mark('01')), 'd1', { ...d1, tanks: { a: d1.tanks.a }, productId: 'cm', ppm: 100 });
const again = D.save(D.refill(made1, 'd1', mark('08', { left: { a: 0 } })), 'd1', d1), concentration = (b, d) => W.stockConcentration(D.fed(b, d, 'whole', 200).stock, 200).n;
check('one tank made a pair, a pair made one, and back: until the next refill a watering carries what the last refill put in, never some of each', near(concentration(paired, pd), 100, 0.01) && Object.keys(D.fed(paired, pd, 'whole', 200).stock).join() === 'cm'
  && near(concentration(made1, D.one(made1, 'd1')), 116.8, 0.2) && near(concentration(again, d1), 100, 0.01) && D.ranDry(D.empty(made1, 'd1', 'a', { id: id(), at: at('04'), entered: at('04') }), D.one(made1, 'd1'))
  && near(concentration(D.refill(paired, 'd2', mark('09', { left: { a: 0, b: 0 } })), pd), 116.8, 0.2));
const quick = D.refill(D.empty(D.refill(fed, 'd2', { id, at: '2027-07-01T08:00:05.000Z', entered: at('01') }), 'd2', 'a', { id: id(), at: '2027-07-01T08:00:20.000Z', entered: at('01') }), 'd2', { id, at: '2027-07-01T08:00:40.000Z', entered: at('01') });
check('filled, emptied and filled again in one minute: two fills, the tank full, nothing to review', D.level(quick, D.tankOf(quick, 'd2')).state === 'full' && W.groups(quick, 'refill').length === 2 && W.groups(quick, 'refill').every(g => !g.unsettled.length));
const twice = D.refill(fed, 'd2', { id, at: '2027-07-01T08:00:05.000Z', entered: at('01') }), phones = { ...twice, reports: { ...twice.reports, ...D.refill(fed, 'd2', { id, at: '2027-07-01T08:03:00.000Z', entered: at('01') }).reports } };
check('two phones that had not met, each marking the same fill, are one fill', W.groups(phones, 'refill').length === 1);
check('a fill that lasted 9, 10 and 12 days usually lasts about 10', D.usualDays([9, 10, 12]) === 10 && D.usualDays([0.2]) === 1 && D.usualDays([]) === null);
// how full a fill leaves a tank, and how long a tank lasts: a 20 gallon tank of 17-5-17
const front = b => D.level(b, D.tankOf(b, 'd2')), on = (day, how) => ({ id, at: `${day}T08:00:00.000Z`, entered: `${day}T08:00:00.000Z`, ...how });
const added = (day, water, byDays) => on(day, { water: { a: { added: water, byDays } } }), dry = (b, day) => D.empty(b, 'd2', 'a', { ...on(day), id: id() });
const known = D.refill(dry(D.refill(fed, 'd2', on('2027-03-01', { left: { a: 0 } })), '2027-03-16'), 'd2', on('2027-03-16', { left: { a: 0 } })), part = D.refill(known, 'd2', added('2027-03-29', 15, 2.4));
const partRow = Object.values(part.reports).find(r => r.added), wasFull = front(known), nowPart = front(part);
check('15 gallons on 2.4 leave a 20 gallon tank at 87%, which lasts 13 days where a full one lasts 15', wasFull.days === 15 && wasFull.share === 1 && nowPart.gallons === 17.4 && near(nowPart.share, 0.87, 1e-9) && nowPart.days === 13 && nowPart.state === 'full', nowPart);
check('a part fill weighs the water added, and the stock is as strong as before', near(partRow.items.cm.lb, 14.73, 0.01) && near(W.stockConcentration(D.fed(part, d2, 'whole', 200).stock, 200).n, 100, 0.01), partRow);
check('what only the days say was left is not written down as seen, and teaches nothing about the days', partRow.remainder === null && partRow.added === 15 && nowPart.lasted.length === 1, partRow);
check('a part fill that runs out counts for the full tank it was part of', front(dry(part, '2027-04-11')).lasted.map(x => Math.round(x * 10) / 10).join() === '15,14.9' && front(dry(part, '2027-04-11')).ran === 13, front(dry(part, '2027-04-11')));
const once = D.refill(fed, 'd2', on('2027-03-01', { left: { a: 0 } })), second = D.refill(once, 'd2', added('2027-03-10', 12, null));
check('12 gallons used in 9 days is a tank of 20 in 15, with nobody marking it empty', front(once).days === null && front(second).lasted.length === 1 && near(front(second).lasted[0], 15, 1e-9) && front(second).share === 1, front(second));
const thirsty = D.refill(second, 'd2', added('2027-03-16', 18, 12));
check('more water than the days left room for: the tank is full, and it is learned that it lasts less', front(thirsty).gallons === 20 && front(thirsty).lasted.length === 2 && near(front(thirsty).lasted[1], 6 / 0.9, 1e-9), front(thirsty));
check('a second fill the same day, and a tank that stood over the winter, say nothing about how long one lasts', front(D.refill(once, 'd2', on('2027-03-01', { at: '2027-03-01T15:00:00.000Z', left: { a: 5 } }))).lasted.length === 0
  && front(D.refill(once, 'd2', on('2028-03-01', { left: { a: 0 } }))).lasted.length === 0);
const poured = D.refill(D.save(known, 'd2', { ...d2, ppm: 200 }), 'd2', on('2027-03-20', { left: { a: 0 } }));
check('a tank tipped out for another mix says nothing about how long one lasts', front(poured).lasted.length === 1 && front(poured).days === 15, front(poured));
const unweighed = { ...second, reports: Object.fromEntries(Object.entries(second.reports).map(([k, { items, ...r }]) => [k, r])) };
const saysFull = (() => { try { return front(unweighed); } catch (e) { return String(e); } })();
check('fills written down without their fertilizers: the tank still says that it is full, and nothing is learned from them', saysFull.state === 'full' && saysFull.lasted.length === 0, saysFull);
check('a fill with nobody saying what was left says nothing about how long one lasts', front(D.refill(once, 'd2', on('2027-03-10'))).lasted.length === 0, front(D.refill(once, 'd2', on('2027-03-10'))));
const halved = D.refill(dry(once, '2027-03-16'), 'd2', added('2027-03-16', 10, 0)), halfRow = Object.values(halved.reports).find(r => r.gallons === 10);
check('10 gallons in a tank marked empty leave it half full, on nothing left, which was seen', halfRow?.remainder === 0 && !('added' in halfRow) && front(halved).share === 0.5 && front(halved).days === 8, [halfRow, front(halved)]);
check('more water than a tank holds, and none at all, are refused', refused(() => D.refill(once, 'd2', added('2027-03-10', 21, 0)), /gallons of water/) && refused(() => D.refill(once, 'd2', added('2027-03-10', 0, 3)), /gallons of water/));
check('water on top of another mix is refused, as it is for a tank filled to its line', refused(() => D.refill(D.save(once, 'd2', { ...d2, ppm: 200 }), 'd2', added('2027-03-10', 12, 8)), /mixed another way/));
const ran = D.fed(book, d1, 'whole', 200), alone = D.fed(book, d2, 'part', 200, 40);
check('a watering through a pair carries both tanks: 117 ppm N, from one Dosatron', ran.tankId === 'd1' && Object.keys(ran.stock).length === 3 && near(W.stockConcentration(ran.stock, ran.ratio).n, 116.8, 0.2)
  && alone.treated === 40 && refused(() => D.fed(book, of(''), 'whole', 200), /Choose what goes in/), ran);

const twoFills = D.refill(D.refill(fed, 'd1', mark('01')), 'd1', mark('08')), calcium8 = Object.values(twoFills.reports).find(r => r.tankId === 'd1' && r.at === at('08'));
check('one tank’s refill taken back: that tank still feeds, with what was in it before', CN in D.fed({ ...twoFills, voids: { [calcium8.id]: true }, cancelled: { [calcium8.job]: true } }, d1, 'whole', 200).stock);

// #667: full tank refused on weigh() and refill(); 3/4 top-up stays full strength; pre-existing zero-fresh report never logs 0 lb
check('a full tank cannot be weighed for a top-up, while three-quarters full weighs the missing gallons',
  refused(() => D.weigh(book, d1, 'a', 5), /already full/) &&
  near(D.weigh(book, d1, 'a', 3.75)[CN].lb, 1.25, 1e-9),
  D.weigh(book, d1, 'a', 3.75));
const may1 = D.refill(fed, 'd1', { id, at: '2027-05-01T08:00:00.000Z', entered: '2027-05-01T08:00:00.000Z', left: { a: 0, b: 0 } });
const top34 = D.refill(may1, 'd1', { id, at: '2027-05-05T08:00:00.000Z', entered: '2027-05-05T08:00:00.000Z', left: { a: 3.75, b: 3.75 } });
const top34Fed = D.fed(top34, d1, 'whole', 200, 100, '2027-05-06T08:00:00.000Z');
check('a full tank is refused on refill, while topping up from three-quarters full keeps full-strength stock and no old mix',
  refused(() => D.refill(may1, 'd1', { id, at: '2027-05-05T08:00:00.000Z', entered: '2027-05-05T08:00:00.000Z', left: { a: 5, b: 5 } }), /already full/) &&
  refused(() => D.refill(may1, 'd1', { id, at: '2027-05-05T08:00:00.000Z', entered: '2027-05-05T08:00:00.000Z', left: { a: 0, b: 5 } }), /already full/) &&
  near(W.stockConcentration(top34Fed.stock, 200).n, 116.8, 0.2) &&
  D.oldMix(top34, d1, 'a') === null && D.oldMix(top34, d1, 'b') === null,
  { stock: top34Fed.stock, oldA: D.oldMix(top34, d1, 'a'), oldB: D.oldMix(top34, d1, 'b') });
const zeroFreshId = id();
const withZeroFresh = {
  ...may1,
  reports: {
    ...may1.reports,
    [zeroFreshId]: {
      id: zeroFreshId,
      job: '["d1","zf"]',
      at: '2027-05-05T08:00:00.000Z',
      entered: '2027-05-05T08:00:00.000Z',
      kind: 'refill',
      gardenId: house,
      tankId: 'd1',
      beds: [],
      label: 'House A · Calcium nitrate',
      recipe: 'Calcium nitrate',
      gallons: 5,
      remainder: 5,
      reminder: false,
      ratio: 200,
      pair: true,
      items: { [CN]: { name: 'Calcium nitrate', lb: 0, n: 15.5, p: 0, k: 0 } }
    }
  }
};
const zeroFreshFed = D.fed(withZeroFresh, d1, 'whole', 200, 100, '2027-05-06T08:00:00.000Z');
check('a saved zero-fresh refill report never wipes out logged nutrient strength or locks out top-ups',
  near(zeroFreshFed.stock[CN].lb, 1, 1e-9) &&
  near(W.stockConcentration(zeroFreshFed.stock, 200).n, 116.8, 0.2) &&
  D.oldMix(withZeroFresh, d1, 'a') === null,
  { stock: zeroFreshFed.stock, oldA: D.oldMix(withZeroFresh, d1, 'a') });

// #667: pair (May 1, tank A topped up May 2) -> single tank (refilled May 5) -> pair (only tank A refilled May 10) never resurrects May 1 tank B
let switched = D.refill(may1, 'd1', { id, at: '2027-05-02T08:00:00.000Z', entered: '2027-05-02T08:00:00.000Z', slots: ['a'], left: { a: 1 } });
switched = D.save(switched, 'd1', { name: 'House A', productId: 'cm', ppm: 100, tanks: { a: { gallons: 5 } } });
switched = D.refill(switched, 'd1', { id, at: '2027-05-05T08:00:00.000Z', entered: '2027-05-05T08:00:00.000Z', left: { a: 0 } });
switched = D.save(switched, 'd1', { name: 'House A', formula: 'tomato', tanks: { a: { gallons: 5 }, b: { gallons: 5 } } });
switched = D.refill(switched, 'd1', { id, at: '2027-05-10T08:00:00.000Z', entered: '2027-05-10T08:00:00.000Z', slots: ['a'], left: { a: 0 } });
const switchedD1 = D.one(switched, 'd1');
const may11Fed = D.fed(switched, switchedD1, 'whole', 200, 100, '2027-05-11T08:00:00.000Z');
const may03Fed = D.fed(switched, switchedD1, 'whole', 200, 100, '2027-05-03T08:00:00.000Z');
const refilledB = D.refill(switched, 'd1', { id, at: '2027-05-12T08:00:00.000Z', entered: '2027-05-12T08:00:00.000Z', slots: ['b'], left: { b: 0 } });
const may13Fed = D.fed(refilledB, switchedD1, 'whole', 200, 100, '2027-05-13T08:00:00.000Z');
check('converting pair to single tank and back never resurrects a pre-single-tank tank B fill, while earlier and later tank B fills stand',
  near(may11Fed.stock[CN].lb, 1, 1e-9) &&
  !(TOMATO in may11Fed.stock) &&
  !(EP in may11Fed.stock) &&
  (CN in may03Fed.stock) && (TOMATO in may03Fed.stock) && (EP in may03Fed.stock) &&
  (CN in may13Fed.stock) && (TOMATO in may13Fed.stock) && (EP in may13Fed.stock) &&
  near(W.stockConcentration(may13Fed.stock, 200).n, 116.8, 0.2),
  { may11: Object.keys(may11Fed.stock), may03: Object.keys(may03Fed.stock), may13: Object.keys(may13Fed.stock) });

// 4. the pH tank: its own scale, and no dose that a test does not give
const withPh = (ph, water = 'well') => D.one(D.save(fed, 'd1', { ...d1, water, ph }), 'd1'), down = withPh({ way: 'down', ratio: 500, gallons: 5 });
let tested = D.saveWater(D.save(fed, 'd1', down), 'well', 200);
const dose = D.acid(tested, down);
check('200 ppm alkalinity, 5 gallons at 1:500: 55 fl oz of 35% sulfuric acid, 3% acid in the tank', near(dose.flOz, 55, 1e-9) && near(dose.share, 3.0, 0.02) && !dose.strong && near(dose.lb, 4.52, 0.01), dose);
check('no test, no word on which water, and a pH to raise give no dose, and say which it is', D.acid(tested, withPh(down.ph, 'town')).why === 'untested' && D.acid(tested, withPh(down.ph, '')).why === 'water'
  && D.acid(tested, withPh({ ...down.ph, way: 'up' })).why === 'raise' && D.acid(tested, withPh({ ...down.ph, way: 'up' })).flOz === null && D.acid(D.saveWater(tested, 'well', ''), down).why === 'untested');
check('at 100 ppm or under no acid is needed', D.acid(D.saveWater(tested, 'well', 100), down).why === 'low' && D.acid(D.saveWater(tested, 'well', 0), down).why === 'low');
check('over 5% acid in the tank is said to be too strong, and 1:200 mends it', D.acid(D.saveWater(tested, 'well', 300), down).strong && !D.acid(D.saveWater(tested, 'well', 300), withPh({ ...down.ph, ratio: 200 })).strong);
check('well and town water each keep their own test', D.saveWater(tested, 'town', 60).waters.well?.alkalinity === 200 && refused(() => D.saveWater(tested, 'well', -1), /alkalinity/) && refused(() => D.saveWater(tested, 'rain', 1), /town water or well/));
check('the pH tank’s scale is its own: the feed’s weights do not move with it', down.ratio === 200 && D.tankOf(tested, 'd1', 'ph').ratio === 500 && near(D.weigh(tested, down, 'a')[CN].lb, 5, 1e-9) && D.tanksOf(down).length === 2);
const phFill = D.refill(tested, 'd1', mark('03', { slots: ['ph'] })), phRow = Object.values(phFill.reports)[0];
check('refilling the pH tank marks it alone, with its acid, and feeds nothing', Object.keys(phFill.reports).length === 1 && phRow.tankId === 'd1:ph' && near(phRow.items['sulfuric-acid-35'].lb, 4.52, 0.01)
  && W.nutrientTotals(phRow.items).n === 0 && D.level(phFill, D.tankOf(phFill, 'd1', 'ph')).state === 'full' && D.level(phFill, tankA).state === 'unknown', phRow);
const blindFill = Object.values(D.refill(D.save(tested, 'd1', withPh({ ...down.ph, way: 'up' })), 'd1', mark('03', { slots: ['ph'] })).reports)[0];
check('a pH tank with no worked-out dose is marked full with nothing guessed of what went in', Object.keys(blindFill.items).length === 0 && blindFill.gallons === 5, blindFill);
check('an empty pH tank does not put a pair out of step', !D.outOfStep(D.empty(phFill, 'd1', 'ph', { id: id(), at: at('05'), entered: at('05') }), down));
run = D.empty(D.refill(D.saveWater(D.save(run, 'd1', down), 'well', 200), 'd1', mark('20', { slots: ['ph'] })), 'd1', 'ph', { id: id(), at: at('25'), entered: at('25') });

check('one full mix of every tank, for the shelf and the order: the acid where it has a dose, and nothing for a tank whose mix is not said', (() => {
  const list = D.batches(D.saveWater(D.save(D.save(tested, 'd9', { name: 'Not chosen yet', tanks: { a: { gallons: 5 } } }), 'd1', down), 'well', 200)), of = id => list.find(x => x.tank.id === id);
  return list.length === 4 && near(of('d1').items[CN].lb, 5, 1e-9) && near(of('d1:b').items[EP].lb, 3.125, 1e-9) && near(of('d2').items.cm.lb, 19.64, 0.01) && near(of('d1:ph').items['sulfuric-acid-35'].lb, 4.52, 0.01)
    && !D.batches(D.save(tested, 'd1', withPh({ ...down.ph, way: 'up' }))).some(x => x.tank.slot === 'ph') && list.every(x => !x.empty) && D.batches(run).find(x => x.tank.id === 'd1').empty === true;
})(), D.batches(tested).map(x => x.tank.id));
check('a pair’s two mixes and the waterings that carried both are one feed, never added together; a pH tank is none', (() => {
  const mixes = Object.values(D.refill(tested, 'd1', mark('03', { slots: ['a', 'b', 'ph'] })).reports).filter(r => D.feedOf(r.tankId)).map(r => ({ ...W.nutrientTotals(Object.values(r.items)), tank: D.feedOf(r.tankId) }));
  const all = mixes.reduce((sum, m) => sum + m.n, 0), counted = W.gardenFeed(mixes, [{ n: all * 0.9, p: 0, k: 0, tank: 'd1' }]);
  return mixes.length === 2 && near(counted.counted.n, all, 1e-9) && near(all, 0.975, 1e-9);
})());

// 5. the plan's shape, its guard, its join and a backup's summary
run = D.refill(run, 'd2', mark('26', { water: { a: { added: 5, byDays: 3 } } }));
const plan = withBook(farm, run), opt = { crops: Lib.crops };
const shape = SH.check(plan);
check('every field of the record is one the plan’s shape names, with a value of its type', !shape.unknown.length && !shape.wrong.length, shape);
check('a whole record is neither held nor noted', Shape.check(plan, opt).length === Shape.check(farm, opt).length, Shape.check(plan, opt).slice(0, 4));
const wrong = withBook(farm, { ...run, dosatrons: { ...run.dosatrons, d9: { id: 'd9', name: 'Odd', ratio: 'fast', tanks: { a: { gallons: 5 } }, ph: { way: 'down' } } }, waters: { well: { alkalinity: 'hard' } }, fedBy: { ...run.fedBy, 'garden:nowhere': 'd1', ['bed:' + bed.id]: 'gone' } });
const said = Shape.check(wrong, opt).filter(x => x.where.includes('waterFeed'));
check('a ratio that is no number, a pH tank of no size, a test that is no number, a garden and a Dosatron that are not there are noted, not held', said.length === 5 && said.every(x => x.level === 'note'), said);
const object = withBook(farm, { ...run, dosatrons: { d1: { ...d1, also: { innerHTML: 'x' } } } });
check('a Dosatron’s line that is an object holds the plan', Shape.check(object, opt).some(x => x.level === 'hold' && x.where.endsWith('dosatrons.d1.also')), Shape.check(object, opt).slice(0, 3));
const start = withBook(farm, fed), joined = (mine, theirs) => M.merge(start, withBook(farm, mine), withBook(farm, theirs));
const ratioHere = D.save(fed, 'd1', { ...d1, ratio: 100 }), sizeThere = D.save(fed, 'd1', { ...d1, tanks: { ...d1.tanks, a: { gallons: 20 } } });
const clash = joined(ratioHere, sizeThere), kept = clash.ok && clash.plan.lrfNext.waterFeed.dosatrons.d1;
check('a ratio changed here and a tank there: one whole Dosatron stands, the cloud’s, and it is reported', kept && kept.ratio === 200 && kept.tanks.a.gallons === 20 && clash.report.items.length > 0, clash.ok ? [kept, clash.report.items] : clash);
const apart = joined(D.feedPlace(fed, 'garden', field, 'd1'), D.refill(fed, 'd1', mark('02')));
check('a garden moved here and a refill there are both kept', apart.ok && apart.plan.lrfNext.waterFeed.fedBy['garden:' + field] === 'd1' && Object.keys(apart.plan.lrfNext.waterFeed.reports).length === 2, apart.ok || apart);
const tests2 = joined(D.saveWater(fed, 'well', 180), D.saveWater(fed, 'town', 40));
check('a well test typed here and a town test there are both kept', tests2.ok && tests2.plan.lrfNext.waterFeed.waters.well.alkalinity === 180 && tests2.plan.lrfNext.waterFeed.waters.town.alkalinity === 40, tests2.ok || tests2);
const two = joined(D.feedPlace(fed, 'garden', field, 'd1'), D.feedPlace(fed, 'garden', field, ''));
check('the same garden moved on both devices sits in one place, the cloud’s', two.ok && two.plan.lrfNext.waterFeed.fedBy['garden:' + field] === '', two.ok || two);
check('a backup names its Dosatrons', /2 Dosatrons/.test(IO.waterFeedSummary(book).summary), IO.waterFeedSummary(book));
const old = JSON.stringify(farm);
check('a plan with no Dosatron record is untouched by the guard and the join', Shape.check(farm, opt) && M.merge(farm, farm, farm).ok && JSON.stringify(M.merge(farm, farm, farm).plan) === old);

// 6. #703: a Dosatron's optional place on the farm map (at: { x, y }), never guessed
const tryCheck = (name, run) => {
  try {
    const out = run();
    check(name, Array.isArray(out) ? Boolean(out[0]) : Boolean(out), Array.isArray(out) ? out[1] : undefined);
  } catch (e) {
    check(name, false, String(e && e.message || e));
  }
};
tryCheck('an unplaced Dosatron reads as unknown (at: null) and placing it keeps its map coordinates', () => {
  const placed = D.placeOnMap(fed, 'd1', { x: 240.346, y: 118.5 });
  const p1 = D.one(placed, 'd1');
  const edited = D.one(D.save(placed, 'd1', { ...p1, ratio: 100 }), 'd1');
  const cleared = D.one(D.placeOnMap(placed, 'd1', null), 'd1');
  const zeroPt = D.one(D.save(fed, 'd2', { ...d2, at: { x: 0, y: -12.4 } }), 'd2');
  return [
    d1.at === null
    && p1.at && p1.at.x === 240.35 && p1.at.y === 118.5
    && edited.at && edited.at.x === 240.35 && edited.at.y === 118.5
    && cleared.at === null
    && zeroPt.at && zeroPt.at.x === 0 && zeroPt.at.y === -12.4,
    { d1At: d1.at, p1At: p1.at, editedAt: edited.at, clearedAt: cleared.at, zeroAt: zeroPt.at }
  ];
});
tryCheck('a Dosatron map point that is not finite x and y is refused, and placing an unknown Dosatron is refused', () =>
  refused(() => D.placeOnMap(fed, 'd1', { x: 10 }), /map point/)
  && refused(() => D.placeOnMap(fed, 'd1', { x: NaN, y: 10 }), /map point/)
  && refused(() => D.placeOnMap(fed, 'd1', { x: true, y: 10 }), /map point/)
  && refused(() => D.placeOnMap(fed, 'd1', [10, 20]), /map point/)
  && refused(() => D.placeOnMap(fed, 'gone', { x: 10, y: 20 }), /Choose one/));
tryCheck('a placed Dosatron fits the plan shape, merges whole, and an old Dosatron record without at opens unchanged', () => {
  const placed = D.placeOnMap(fed, 'd1', { x: 300, y: 150 });
  const placedPlan = withBook(farm, placed);
  const shPlaced = SH.check(placedPlan);
  const legacyD1 = { ...d1 };
  delete legacyD1.at;
  const legacyBook = { ...fed, dosatrons: { ...fed.dosatrons, d1: legacyD1 } };
  const legacyPlan = withBook(farm, legacyBook);
  const shLegacy = SH.check(legacyPlan);
  const movedA = D.placeOnMap(fed, 'd1', { x: 100, y: 200 });
  const movedB = D.placeOnMap(fed, 'd1', { x: 400, y: 500 });
  const joinedPos = M.merge(withBook(farm, fed), withBook(farm, movedA), withBook(farm, movedB));
  return [
    !shPlaced.unknown.length && !shPlaced.wrong.length
    && !shLegacy.unknown.length && !shLegacy.wrong.length
    && Shape.check(placedPlan, opt).length === Shape.check(farm, opt).length
    && Shape.check(legacyPlan, opt).length === Shape.check(farm, opt).length
    && joinedPos.ok && joinedPos.plan.lrfNext.waterFeed.dosatrons.d1.at.x === 400 && joinedPos.plan.lrfNext.waterFeed.dosatrons.d1.at.y === 500
    && joinedPos.report.items.length > 0,
    { shPlaced, shLegacy, joinedPos }
  ];
});
// 7. #856 part 1: elemental ppm at the dripper, custom pair recipe, baseRecipe (nitrates), and ppmFor
const KN = 'potassium-nitrate', MB4 = 'masterblend-4-18-38', HY5 = 'hydroponic-5-11-26', MB8 = 'masterblend-8-15-36';

tryCheck('elements() gives elemental N, P, K, Ca, Mg and S for single salts and stays unchanged across ratios', () => {
  const nEl = D.elements(nBook, nitrates);
  const nEl100 = D.elements(nBook, D.one(D.save(nBook, 'd1', { ...nitrates, ratio: 100 }), 'd1'));
  const epsBook = D.save(nBook, 'd1', {
    ...nitrates,
    recipe: { a: { [CN]: 0.65 }, b: { [KN]: 0.48, [EP]: 0.625 } }
  });
  const epsEl = D.elements(epsBook, D.one(epsBook, 'd1'));
  return [
    near(nEl.N, 99.76, 0.1) && nEl.P === 0 && near(nEl.K, 109.86, 0.1)
    && near(nEl.Ca, 73.99, 0.1) && nEl.Mg === 0 && nEl.S === 0
    && nEl.unknown.length === 0
    && near(nEl100.N, nEl.N, 1e-9) && near(nEl100.K, nEl.K, 1e-9) && near(nEl100.Ca, nEl.Ca, 1e-9)
    && near(epsEl.N, 99.76, 0.1) && epsEl.P === 0 && near(epsEl.K, 109.86, 0.1)
    && near(epsEl.Ca, 73.99, 0.1) && near(epsEl.Mg, 36.70, 0.1) && near(epsEl.S, 48.30, 0.1)
    && epsEl.unknown.length === 0,
    { nEl, nEl100, epsEl }
  ];
});

tryCheck('elements() converts label P and K to elements, takes a blend’s other elements from its label, and leaves one no label gives unknown, never nought', () => {
  const tom = D.elements(book, d1), tomStr = D.strength(book, d1);
  const tomA = D.elements(book, d1, 'a');
  const fru = D.elements(book, of('fruiting')), fruStr = D.strength(book, of('fruiting'));
  const letEl = D.elements(book, of('lettuce')), letStr = D.strength(book, of('lettuce'));
  const s17 = D.elements(book, d2), s17Str = D.strength(book, d2);
  return [
    near(tom.N, tomStr.n, 1e-9) && near(tom.P, tomStr.p * 0.436, 1e-9) && near(tom.K, tomStr.k * 0.830, 1e-9)
    && near(tom.Ca, 113.84, 0.1) && near(tom.Mg, 39.69, 0.1) && tom.S === null && tom.unknown.join() === MB4
    && near(tomA.N, 92.87, 0.1) && near(tomA.Ca, 113.84, 0.1) && tomA.P === 0 && tomA.K === 0 && tomA.Mg === 0 && tomA.S === 0 && tomA.unknown.length === 0
    && near(fru.N, fruStr.n, 1e-9) && near(fru.P, fruStr.p * 0.436, 1e-9) && near(fru.K, fruStr.k * 0.830, 1e-9)
    && near(fru.Ca, 122.37, 0.1) && near(fru.Mg, 58.42, 0.1) && near(fru.S, 77.89, 0.1) && fru.unknown.length === 0
    && near(letEl.N, letStr.n, 1e-9) && near(letEl.P, letStr.p * 0.436, 1e-9) && near(letEl.K, letStr.k * 0.830, 1e-9)
    && letEl.Ca === null && letEl.Mg === null && letEl.S === null && letEl.unknown.join() === MB8
    && near(s17.N, 100, 0.01) && near(s17.P, s17Str.p * 0.436, 1e-9) && near(s17.K, s17Str.k * 0.830, 1e-9)
    && s17.Ca === null && s17.Mg === null && s17.S === null && s17.unknown.join() === 'cm',
    { tom, tomA, fru, letEl, s17 }
  ];
});

tryCheck('elements() returns null when any tank mix is not said or a product figure is missing', () => {
  const unsetPair = D.elements(book, of(''));
  const unsetSingle = D.elements(book, { ...d2, ppm: null });
  const halfMissing = D.elements(nBook, { ...nitrates, recipe: { a: { [CN]: 0.65 } } });
  const nullN = D.elements({ ...nBook, products: { ...nBook.products, [CN]: { ...nBook.products[CN], n: null } } }, nitrates);
  const allNull = el => ['N', 'P', 'K', 'Ca', 'Mg', 'S'].every(k => el[k] === null) && el.unknown.length === 0;
  return [
    allNull(unsetPair) && allNull(unsetSingle) && allNull(halfMissing)
    && nullN.N === null && near(nullN.Ca, 73.99, 0.1) && near(nullN.K, 109.86, 0.1) && nullN.unknown.join() === CN,
    { unsetPair, unsetSingle, halfMissing, nullN }
  ];
});

tryCheck('without a recipe of its own, every Dosatron formula and single tank keeps the exact pounds and strengths as today', () => {
  const expected = {
    tomato: { a: { [CN]: 20 }, b: { [MB4]: 20, [EP]: 12.5 }, n: 116.83, p: 107.84, k: 227.67 },
    fruiting: { a: { [CN]: 21.5 }, b: { [HY5]: 32.5 }, n: 148.51, p: 107.10, k: 253.13 },
    lettuce: { a: { [CN]: 15.625 }, b: { [MB8]: 15.625, [EP]: 9.375 }, n: 109.98, p: 70.21, k: 168.51 },
    nitrates: { a: { [CN]: 13 }, b: { [KN]: 9.6 }, n: 99.76, p: 0, k: 132.29 }
  };
  for (const [key, exp] of Object.entries(expected)) {
    const b = D.save(base, 'dp', { name: 'Pair ' + key, formula: key, tanks: { a: { gallons: 20 }, b: { gallons: 20 } } });
    const rec = D.one(b, 'dp');
    const legacy = { ...rec };
    delete legacy.recipe;
    for (const row of [rec, legacy]) {
      const wa = D.weigh(b, row, 'a'), wb = D.weigh(b, row, 'b'), st = D.strength(b, row);
      for (const [pid, lb] of Object.entries(exp.a)) if (!near(wa[pid]?.lb, lb, 1e-9)) return [false, { key, slot: 'a', got: wa, exp }];
      for (const [pid, lb] of Object.entries(exp.b)) if (!near(wb[pid]?.lb, lb, 1e-9)) return [false, { key, slot: 'b', got: wb, exp }];
      if (!near(st.n, exp.n, 0.05) || !near(st.p, exp.p, 0.05) || !near(st.k, exp.k, 0.05)) return [false, { key, st, exp }];
    }
    if (rec.recipe !== null) return [false, { key, recipe: rec.recipe }];
  }
  const legacySingle = { ...d2 };
  delete legacySingle.recipe;
  const w1 = D.weigh(book, d2, 'a').cm.lb, w2 = D.weigh(book, legacySingle, 'a').cm.lb;
  const s1 = D.strength(book, d2), s2 = D.strength(book, legacySingle);
  return [
    d2.recipe === null && near(w1, W.stockWeight(100, 17, 20, 200), 1e-9) && near(w1, 19.6362, 0.001) && near(w2, w1, 1e-9)
    && near(s1.n, 100, 1e-9) && near(s2.n, 100, 1e-9) && near(s1.p, s2.p, 1e-9) && near(s1.k, s2.k, 1e-9),
    { w1, w2, s1, s2 }
  ];
});

tryCheck('a pair recipe overrides its formula without changing FORMULAS, scales with ratio, and adds its products to the shelf', () => {
  const formulasBefore = JSON.stringify(D.FORMULAS);
  const b0 = D.save(base, 'hb', { name: 'House B', formula: 'fruiting', tanks: { a: { gallons: 20 }, b: { gallons: 20 } } });
  const hbBase = D.one(b0, 'hb'), baseEl = D.elements(b0, hbBase);
  const custom = { a: { [CN]: 1.075 }, b: { [HY5]: 1.625, [KN]: 0.0625 } };
  const b1 = D.save(b0, 'hb', { ...hbBase, recipe: custom });
  const hb1 = D.one(b1, 'hb'), el1 = D.elements(b1, hb1), wb1 = D.weigh(b1, hb1, 'b');
  const b100 = D.save(b1, 'hb', { ...hb1, ratio: 100 }), hb100 = D.one(b100, 'hb'), el100 = D.elements(b100, hb100);
  const bPeer = D.save(b1, 'peer', { name: 'Other fruiting', formula: 'fruiting', tanks: { a: { gallons: 20 }, b: { gallons: 20 } } });
  const peerW = D.weigh(bPeer, D.one(bPeer, 'peer'), 'b');
  const bZero = D.save(b0, 'hb', { ...hbBase, recipe: { a: { [CN]: 1.0768 }, b: { [KN]: 0 } } });
  const hbZero = D.one(bZero, 'hb');
  return [
    JSON.stringify(D.FORMULAS) === formulasBefore
    && Boolean(b1.products[KN])
    && near(wb1[KN].lb, 1.25, 1e-9) && near(wb1[HY5].lb, 32.5, 1e-9)
    && near(el1.K - baseEl.K, 14.30, 0.1) && near(el1.N - baseEl.N, 5.13, 0.1)
    && near(D.weigh(b100, hb100, 'b')[KN].lb, 0.625, 1e-9)
    && near(el100.K, el1.K, 1e-9) && near(el100.N, el1.N, 1e-9)
    && !(KN in peerW) && near(peerW[HY5].lb, 32.5, 1e-9)
    && Object.keys(hbZero.recipe.b).length === 0 && Object.keys(D.mixOf(bZero, hbZero, 'b')).length === 0
    && D.elements(bZero, hbZero).K === 0 && near(D.elements(bZero, hbZero).N, 100, 0.1),
    { wb1, dK: el1.K - baseEl.K, dN: el1.N - baseEl.N, peerW, hbZero }
  ];
});

tryCheck('a pair recipe refuses negative pounds, unknown products, bad shape, and any phosphate or sulfate product in tank A', () => {
  const withCustom = {
    ...book,
    products: {
      ...book.products,
      sop: W.product('sop', { name: 'Potassium sulfate', n: 0, p: 0, k: 50 }),
      mkp: W.product('mkp', { name: 'Monopotassium phosphate', n: 0, p: 52, k: 34 })
    }
  };
  const tryRec = recipe => D.dosatron('d1', { ...d1, recipe }, withCustom);
  const bAllowed = tryRec({ a: { [CN]: 1 }, b: { sop: 0.2, mkp: 0.1, [EP]: 0.5 } });
  return [
    refused(() => tryRec({ a: { [CN]: -0.1 }, b: {} }), /under zero/)
    && refused(() => tryRec({ a: { [CN]: NaN }, b: {} }), /pounds a gallon/)
    && refused(() => tryRec({ a: { [CN]: true }, b: {} }), /pounds a gallon/)
    && refused(() => tryRec({ a: { [CN]: 1 } }), /both tanks/)
    && refused(() => tryRec('bad'), /both tanks/)
    && refused(() => tryRec({ a: {}, b: {}, c: {} }), /tanks a and b/)
    && refused(() => tryRec({ a: { 'no-such-fert': 1 }, b: {} }), /not saved/)
    && refused(() => tryRec({ a: { constructor: 1 }, b: {} }), /not saved/)
    && refused(() => tryRec({ a: { [MB4]: 1 }, b: {} }), /phosphate.*tank A/i)
    && refused(() => tryRec({ a: { cm: 1 }, b: {} }), /phosphate.*tank A/i)
    && refused(() => tryRec({ a: { mkp: 1 }, b: {} }), /phosphate.*tank A/i)
    && refused(() => tryRec({ a: { [EP]: 0.5 }, b: {} }), /sulfate.*tank A/i)
    && refused(() => tryRec({ a: { 'sulfuric-acid-35': 0.1 }, b: {} }), /sulfate.*tank A/i)
    && refused(() => tryRec({ a: { sop: 0.5 }, b: {} }), /sulfate.*tank A/i)
    && bAllowed.recipe.b.sop === 0.2 && bAllowed.recipe.b.mkp === 0.1 && bAllowed.recipe.b[EP] === 0.5,
    { bAllowed }
  ];
});

tryCheck('a Dosatron with a custom recipe fits the plan shape and merges whole when two devices edit it', () => {
  const bRec = D.save(nBook, 'd1', { ...nitrates, recipe: { a: { [CN]: 0.4354 }, b: { [KN]: 0.7257 } } });
  const recPlan = withBook(farm, bRec);
  const shRec = SH.check(recPlan);
  const devA = D.save(nBook, 'd1', { ...nitrates, recipe: { a: { [CN]: 0.4354 }, b: { [KN]: 0.7257 } } });
  const devB = D.save(nBook, 'd1', { ...nitrates, recipe: { a: { [CN]: 0.8630 }, b: { [KN]: 0.2419 } } });
  const mergedRec = M.merge(withBook(farm, nBook), withBook(farm, devA), withBook(farm, devB));
  const keptRec = mergedRec.ok && mergedRec.plan.lrfNext.waterFeed.dosatrons.d1.recipe;
  return [
    !shRec.unknown.length && !shRec.wrong.length
    && Shape.check(recPlan, opt).length === Shape.check(farm, opt).length
    && mergedRec.ok && keptRec && keptRec.a[CN] === 0.8630 && keptRec.b[KN] === 0.2419
    && mergedRec.report.items.length > 0,
    { shRec, keptRec, report: mergedRec.report }
  ];
});

tryCheck('baseRecipe() matches the UVM House A table (1:200, 100 ppm N, 20 gal tanks) across all soil K classes and null', () => {
  const rows = [
    ['low', 8.7, 14.5, 166, 50],
    ['medium', 13.0, 9.7, 111, 74],
    ['optimum', 17.3, 4.8, 55, 98],
    ['over', 21.5, 0, 0, 123]
  ];
  for (const [soilK, caLb, knLb, kPpm, caPpm] of rows) {
    const r = D.baseRecipe({ ppmN: 100, soilK, ratio: 200 });
    const gotCa = (r.a[CN] || 0) * 20, gotKn = (r.b[KN] || 0) * 20;
    if (!near(gotCa, caLb, 0.1) || !near(gotKn, knLb, 0.1)
      || !near(r.elements.N, 100, 0.05) || !near(r.elements.K, kPpm, 0.6) || !near(r.elements.Ca, caPpm, 0.6)
      || r.elements.P !== 0 || r.elements.Mg !== 0 || r.elements.S !== 0
      || r.assumed !== false || r.soilK !== soilK || r.lacks.join() !== 'P,Mg,S') {
      return [false, { soilK, gotCa, gotKn, r }];
    }
    if (soilK === 'over' && Object.keys(r.b).length !== 0) return [false, { soilK, b: r.b }];
  }
  const assumed = D.baseRecipe({ ppmN: 100, soilK: null });
  const med = D.baseRecipe({ ppmN: 100, soilK: 'medium' });
  const at100 = D.baseRecipe({ ppmN: 100, soilK: 'medium', ratio: 100 });
  const savedAt100 = D.save(base, 'ha', { name: 'House A', formula: 'nitrates', ratio: 100, tanks: { a: { gallons: 20 }, b: { gallons: 20 } }, recipe: at100.recipe });
  const ha100 = D.one(savedAt100, 'ha'), ha100El = D.elements(savedAt100, ha100);
  const zeroN = D.baseRecipe({ ppmN: 0, soilK: 'medium' });
  return [
    assumed.assumed === true && assumed.soilK === 'medium' && /no soil test yet/i.test(assumed.note)
    && near(assumed.a[CN], med.a[CN], 1e-9) && near(assumed.b[KN], med.b[KN], 1e-9)
    && near(at100.a[CN], med.a[CN] / 2, 1e-9) && near(at100.b[KN], med.b[KN] / 2, 1e-9)
    && near(at100.recipe.a[CN], med.a[CN], 1e-9) && near(at100.elements.N, 100, 1e-9)
    && near(D.mixOf(savedAt100, ha100, 'a')[CN], at100.a[CN], 1e-9)
    && near(ha100El.N, 100, 1e-9) && near(ha100El.K, at100.elements.K, 1e-9) && near(ha100El.Ca, at100.elements.Ca, 1e-9)
    && Object.keys(zeroN.a).length === 0 && Object.keys(zeroN.b).length === 0 && zeroN.elements.N === 0
    && refused(() => D.baseRecipe({ ppmN: -1, soilK: 'medium' }), /nitrogen/)
    && refused(() => D.baseRecipe({ ppmN: 100, soilK: 'high' }), /soil potassium/)
    && refused(() => D.baseRecipe({ ppmN: 100, soilK: 'constructor' }), /soil potassium/)
    && refused(() => D.baseRecipe({ ppmN: 100, ratio: 0.5 }), /ratio/),
    { assumed, at100, ha100El, zeroN }
  ];
});

tryCheck('ppmFor() divides weekly nitrogen need by daily water: 0.25 lb/1,000 sq ft/wk gives 174, 58 and 35 ppm at 1, 3 and 5 L/m2/day', () => {
  const p1 = D.ppmFor({ lbNPer1000SqFtWeek: 0.25, litresPerSqMDay: 1 });
  const p3 = D.ppmFor({ lbNPer1000SqFtWeek: 0.25, litresPerSqMDay: 3 });
  const p5 = D.ppmFor({ lbNPer1000SqFtWeek: 0.25, litresPerSqMDay: 5 });
  const p0 = D.ppmFor({ lbNPer1000SqFtWeek: 0, litresPerSqMDay: 3 });
  return [
    Math.round(p1) === 174 && Math.round(p3) === 58 && Math.round(p5) === 35 && p0 === 0
    && near(p1, 174.37, 0.05) && near(p3, 58.12, 0.05) && near(p5, 34.87, 0.05)
    && refused(() => D.ppmFor({ lbNPer1000SqFtWeek: -0.1, litresPerSqMDay: 3 }), /nitrogen/)
    && refused(() => D.ppmFor({ lbNPer1000SqFtWeek: 0.25, litresPerSqMDay: 0 }), /water/)
    && refused(() => D.ppmFor({ lbNPer1000SqFtWeek: 0.25, litresPerSqMDay: -1 }), /water/)
    && refused(() => D.ppmFor({}), /nitrogen/),
    { p1, p3, p5, p0 }
  ];
});
// a recipe said yes to (#856): it goes in at the next fill, and is the Dosatron's own from then on
const A = req('advicelog.js'), HOLDS_NONE = { a: 0, b: 0 };
const two20 = (() => {
  const set = D.save({ products: {} }, 'd1', { name: 'House B', formula: 'fruiting', tanks: { a: { gallons: 20 }, b: { gallons: 20 } } });
  return D.refill(set, 'd1', mark('01'));
})();
const sayYes = (from, rate, day = '05') => A.answerFeed(from, 'farm', `2027-07-${day}`, { dosatronId: 'd1', fate: 'approved', from: 'as it is', to: 'as suggested', recipe: { b: rate }, basis: 'one', seen: ['lab:s1:K'], at: at(day) });
const MORE_K = { [HY5]: 1.625, [KN]: 0.0625 }, LESS = { [HY5]: 1.3 };
const lbOf = row => Object.fromEntries(Object.entries(row.items).map(([pid, x]) => [pid, x.lb]));
const lastFill = (from, slot) => W.groups(from, 'refill').filter(g => g.chosen.tankId === D.tankOf(from, 'd1', slot).id).at(-1).chosen;
tryCheck('a recipe said yes to is weighed at the next fill, less what the gallons left still hold, and is the Dosatron’s own from then on', () => {
  const yes = sayYes(two20, MORE_K), d = D.one(yes, 'd1');
  const topUp = D.weigh(yes, d, 'b', 5), filled = D.refill(yes, 'd1', mark('08', { left: { a: 5, b: 5 } })), own = D.one(filled, 'd1'), row = lastFill(filled, 'b');
  return [
    near(topUp[HY5].lb, 15 * 1.625, 1e-6) && near(topUp[KN].lb, 1.25, 1e-6) && near(lbOf(row)[KN], 1.25, 1e-6) && near(lbOf(row)[HY5], 15 * 1.625, 1e-6)
    && own.recipe.b[KN] === 0.0625 && own.recipe.a[CN] === 1.075 && row.mix[KN] === 0.0625 && !(KN in row.wasMix) && !lastFill(filled, 'a').mix
    && D.saidYes(filled, own, 'b') === null && D.oldMix(filled, own, 'b') === null && D.changedFills(filled, own, 'b').length === 1
    && near(D.weigh(filled, own, 'b')[KN].lb, 1.25, 1e-6) && near(D.elements(filled, own).K, 224.4, 0.1),
    { topUp, row, own }
  ];
});
tryCheck('a fill taken back takes its recipe back with it, and the yes waits for the next one again', () => {
  const yes = sayYes(two20, MORE_K), undone = D.undoMarks(yes, D.refill(yes, 'd1', mark('08', { left: { a: 0, b: 0 } }))), d = D.one(undone, 'd1');
  return [d.recipe === null && D.saidYes(undone, d, 'b')?.[KN] === 0.0625 && lastFill(undone, 'b').at === at('01'), { d }];
});
// a formula is chosen on Set-up, on this device or another, after the yes or after the fill
const CHOSEN = { formula: 'tomato', recipe: null, formulaAt: at('06') }, setTo = (from, x) => D.save(from, 'd1', { ...D.one(from, 'd1'), ...x });
const meet = (base, here, there) => { const joined = M.merge(withBook(farm, base), withBook(farm, here), withBook(farm, there)); return joined.ok ? joined.plan.lrfNext.waterFeed : null; };
tryCheck('a yes given over one formula is not weighed once another has been chosen, on this device or on another', () => {
  const yes = sayYes(two20, MORE_K), here = setTo(yes, CHOSEN), joined = meet(two20, yes, setTo(two20, CHOSEN));
  const fillOf = from => lbOf(lastFill(D.refill(from, 'd1', mark('08', { left: HOLDS_NONE })), 'b')), fills = [here, joined].map(fillOf);
  return [fills.every(lb => near(lb['masterblend-4-18-38'], 20, 1e-6) && near(lb[EP], 12.5, 1e-6) && !(HY5 in lb) && !(KN in lb)), { fills }];
});
tryCheck('a recipe that came in with a fill stands where another device changed the same Dosatron, and gives way to a formula chosen since', () => {
  const yes = sayYes(two20, MORE_K), filled = D.refill(yes, 'd1', mark('08', { left: HOLDS_NONE })), joined = meet(yes, filled, setTo(yes, { ec: 2.2 })), d = D.one(joined, 'd1');
  const both = A.answerFeed(two20, 'farm', '2027-07-05', { dosatronId: 'd1', fate: 'approved', from: 'as it is', to: 'as suggested', recipe: { a: { [CN]: 0.9 }, b: MORE_K }, basis: 'one', at: at('05') });
  const [one, other] = ['a', 'b'].map(slot => D.refill(both, 'd1', mark('08', { slots: [slot], left: HOLDS_NONE }))), pair = D.one(meet(both, one, other), 'd1');
  return [
    d.ec === 2.2 && d.recipe.b[KN] === 0.0625 && near(D.weigh(joined, d, 'b')[KN].lb, 1.25, 1e-6) && D.oldMix(joined, d, 'b') === null
    && pair.recipe.a[CN] === 0.9 && pair.recipe.b[KN] === 0.0625
    && D.one(setTo(filled, { ...CHOSEN, formulaAt: at('09') }), 'd1').recipe === null && D.one(setTo(filled, { formula: 'fruiting', recipe: null, formulaAt: at('09') }), 'd1').recipe === null,
    { d, pair }
  ];
});
tryCheck('the fill that brought a recipe in is taken back, and a tank filled by it since keeps it', () => {
  const yes = sayYes(two20, MORE_K), first = D.refill(yes, 'd1', mark('08', { left: HOLDS_NONE })), fill = lastFill(first, 'b'), second = D.refill(first, 'd1', mark('16', { left: HOLDS_NONE }));
  const back = { ...second, voids: { ...second.voids, [fill.id]: true } }, d = D.one(back, 'd1');
  return [
    d.recipe?.b[KN] === 0.0625 && near(D.weigh(back, d, 'b')[KN].lb, 1.25, 1e-6) && D.oldMix(back, d, 'b') === null
    && !lastFill(second, 'a').mix && D.isNewRecipe(fill) && !D.isNewRecipe(lastFill(second, 'b')) && D.changedFills(second, D.one(second, 'd1'), 'b').length === 1 && D.changedFills(back, d, 'b').length === 1,
    { d }
  ];
});
tryCheck('a fill taken back takes its recipe back also where the scale was changed since', () => {
  const yes = sayYes(two20, MORE_K), filled = D.refill(yes, 'd1', mark('08', { left: HOLDS_NONE })), turned = setTo(filled, { ratio: 100 }), fill = lastFill(turned, 'b');
  const d = D.one(turned, 'd1'), back = D.one({ ...turned, voids: { ...turned.voids, [fill.id]: true } }, 'd1');
  return [d.recipe.b[KN] === 0.0625 && back.recipe === null && back.ratio === 100, { d, back }];
});
tryCheck('less of a product over leftover stock needs enough water, and what is too strong for a full tank is used up or tipped out first', () => {
  const yes = sayYes(two20, LESS), d = D.one(yes, 'd1');
  return [
    near(D.leastWater(yes, d, 'b', 8), 2, 1e-6) && D.leastWater(yes, d, 'b', 17) === null && D.leastWater(yes, d, 'b', 0) === 0 && D.leastWater(two20, d, 'b', 17) === 0
    && near(D.weigh(yes, d, 'b', 8)[HY5].lb, 20 * 1.3 - 8 * 1.625, 1e-6) && refused(() => D.weigh(yes, d, 'b', 17), /Use it up or tip it out first/)
    && refused(() => D.refill(yes, 'd1', mark('08', { left: { a: 0, b: 17 } })), /Use it up or tip it out first/),
    { least: D.leastWater(yes, d, 'b', 8) }
  ];
});
tryCheck('a no, a yes taken back, a yes more than 35 days old and a Dosatron off autopilot all leave the recipe as it was', () => {
  const yes = sayYes(two20, MORE_K), at35 = new Date(Date.parse(at('05')) + 36 * 86400000).toISOString();
  const fated = fate => A.answerFeed(yes, 'farm', '2027-07-05', { dosatronId: 'd1', fate, from: 'as it is', to: 'as suggested', recipe: { b: MORE_K }, basis: 'one', at: at('06') });
  const off = D.save(yes, 'd1', { ...D.one(yes, 'd1'), autopilot: false }), usual = from => !lastFill(D.refill(from, 'd1', mark('08', { left: HOLDS_NONE })), 'b').mix;
  return [
    usual(fated('declined')) && usual(fated('open')) && usual(off) && !lastFill(D.refill(yes, 'd1', { id, at: at35, entered: at35, left: HOLDS_NONE }), 'b').mix
    && D.one(off, 'd1').autopilot === false && !('autopilot' in D.one(D.save(off, 'd1', { ...D.one(off, 'd1'), autopilot: true }), 'd1')),
    { off: D.one(off, 'd1') }
  ];
});
tryCheck('a fill that brought a recipe in and its answer fit the plan’s shape, and two devices keep a yes and a fill apart', () => {
  const yes = sayYes(two20, MORE_K), done = D.save(D.refill(yes, 'd1', mark('08', { left: HOLDS_NONE })), 'd2', { name: 'Off', productId: '', ppm: null, tanks: { a: { gallons: 20 } }, autopilot: false });
  const shape = SH.check(withBook(farm, done)), other = D.empty(two20, 'd1', 'a', { id: id(), at: at('06'), entered: at('06') });
  const joined = M.merge(withBook(farm, two20), withBook(farm, yes), withBook(farm, other)), kept = joined.ok && joined.plan.lrfNext.waterFeed;
  return [
    !shape.unknown.length && !shape.wrong.length && Shape.check(withBook(farm, done), opt).length === Shape.check(farm, opt).length
    && kept && D.saidYes(kept, D.one(kept, 'd1'), 'b')?.[KN] === 0.0625 && W.groups(kept, 'empty').length === 1,
    { shape, report: joined.report }
  ];
});
tryCheck('with a part left out, a Dosatron that feeds only its beds is not listed; one that also feeds a bed that shows, or nothing yet, is', () => {
  const three = ['a', 'b', 'c'].reduce((b, x) => D.save(b, x, { name: x, ratio: 200, tanks: { a: { gallons: 20 } } }), {}), plan = { beds: [{ id: 'b1', gardenId: 'field' }, { id: 'b2', gardenId: 'house' }] };
  const fed = D.feedPlace(D.feedPlace(three, 'garden', 'house', 'a'), 'garden', 'field', 'b'), shows = { all: false, bed: b => b.gardenId !== 'house' }, names = (b, v) => D.seen(b, plan, v).map(d => d.id).join();
  const shared = D.feedPlace(fed, 'garden', 'house', 'b');
  return [names(fed, shows) === 'b,c' && names(shared, shows) === 'a,b,c' && names(fed, { ...shows, all: true }) === 'a,b,c' && names(fed) === 'a,b,c', [names(fed, shows), names(shared, shows)]];
});
finished = true;
