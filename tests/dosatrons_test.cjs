'use strict';
// One record for each Dosatron set-up (#416, build 1), without a browser: its ratio and tanks, what it feeds, its refills and
// empty marks (js/dosatrons.js); held to the plan's shape (plan_shape.cjs), noted by the plan guard (js/planshape.js) where it is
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

// House A of the issue's example: two 5 gallon tanks in line at 1:200, calcium nitrate in one and the rest in the other
const products = { cn: W.product('cn', { name: 'Calcium nitrate', bag: 50, n: 15.5, p: 0, k: 0 }), mb: W.product('mb', { name: '4-18-38', bag: 25, n: 4, p: 18, k: 38 }), ep: W.product('ep', { name: 'Epsom salt', bag: 50, n: 0, p: 0, k: 0 }) };
let base = { products };
base = W.put(base, 'recipes', W.recipe('rc', { name: 'Calcium', gallons: 5, items: { cn: 5 } }, base));
base = W.put(base, 'recipes', W.recipe('rr', { name: 'Tomato', gallons: 5, items: { mb: 5, ep: 3.125 } }, base));
const pair = { name: 'House A', gardenId: house, tanks: { a: { gallons: 5, recipeId: 'rc' }, b: { gallons: 5, recipeId: 'rr' } } };
let book = D.save(base, 'd1', pair);
book = D.save(book, 'd2', { name: 'Front fields', gardenId: field, tanks: { a: { gallons: 20 } } });

// 1. the record
const d1 = D.one(book, 'd1');
check('a new Dosatron starts at 1:200 and a pair names its tanks', d1.ratio === 200 && d1.tanks.a.name === 'Calcium nitrate' && d1.tanks.b.name === 'The rest' && !D.one(book, 'd2').tanks.b, d1);
check('a pair holds one ratio, so a new ratio reaches both tanks', D.tanksOf(D.one(D.save(book, 'd1', { ...d1, ratio: 100 }), 'd1')).every(t => t.ratio === 100));
check('both tanks together give the strength at the emitter: 117 ppm N at 1:200', near(D.strength(book, d1).n, 116.8, 0.2), D.strength(book, d1));
check('a tank with no recipe leaves the strength unknown, never half', D.strength(book, D.one(book, 'd2')).n === null
  && D.strength(book, { ...d1, tanks: { a: d1.tanks.a, b: { ...d1.tanks.b, recipeId: '' } } }).n === null);
check('a name already used, no name, a ratio under 1 and a tank of no size are refused', refused(() => D.save(book, 'd3', { ...pair, name: ' house a ' }), /already has that name/)
  && refused(() => D.save(book, 'd3', { ...pair, name: '' }), /name/) && refused(() => D.save(book, 'd3', { ...pair, name: 'X', ratio: 0.5 }), /ratio/)
  && refused(() => D.save(book, 'd3', { ...pair, name: 'X', tanks: { a: { gallons: 0 } } }), /tank size/));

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

// 3. refills and empty marks
const [tankA, tankB] = D.tanksOf(d1);
check('a full mix is 5 lb in each 5 gallon tank; with 1.25 gallons left it is 3.75 lb, so the mix keeps its strength', near(D.weigh(book, tankA).cn.lb, 5, 1e-9)
  && near(D.weigh(book, tankA, 1.25).cn.lb, 3.75, 1e-9) && near(D.weigh(book, tankB, 1.25).ep.lb, 2.34375, 1e-9));
check('more left than the tank holds is refused', refused(() => D.weigh(book, tankA, 6), /more left/));
let run = D.refill(fed, 'd1', mark('01'));
const both = Object.values(run.reports);
check('one press refills a pair: two reports, each tank’s own weights, and the shelf is drawn once for each', both.length === 2 && W.groups(run, 'refill').length === 2
  && near(W.stockGroups(run).filter(g => g.chosen.kind === 'refill').reduce((sum, g) => sum + (g.chosen.items.cn?.lb || 0), 0), 5, 1e-9), both);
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
check('an empty mark taken back leaves the tank full again', D.level({ ...run, cancelled: { [taken.id]: true } }, tankA).state === 'full');
check('a tank with nothing chosen to go in it cannot be refilled', refused(() => D.refill(fed, 'd2', mark('01')), /Choose what goes in/));

// 4. the plan's shape, its guard, its join and a backup's summary
const plan = withBook(farm, run), opt = { crops: Lib.crops };
const shape = SH.check(plan);
check('every field of the record is one the plan’s shape names, with a value of its type', !shape.unknown.length && !shape.wrong.length, shape);
check('a whole record is neither held nor noted', Shape.check(plan, opt).length === Shape.check(farm, opt).length, Shape.check(plan, opt).slice(0, 4));
const wrong = withBook(farm, { ...run, dosatrons: { ...run.dosatrons, d9: { id: 'd9', name: 'Odd', ratio: 'fast', tanks: { a: { gallons: 5 } } } }, fedBy: { ...run.fedBy, 'garden:nowhere': 'd1', ['bed:' + bed.id]: 'gone' } });
const said = Shape.check(wrong, opt).filter(x => x.where.includes('waterFeed'));
check('a ratio that is no number, a garden that is not there and a Dosatron that is not there are noted, not held', said.length === 3 && said.every(x => x.level === 'note'), said);
const object = withBook(farm, { ...run, dosatrons: { d1: { ...d1, tanks: { a: { ...d1.tanks.a, name: { innerHTML: 'x' } } } } } });
check('a tank’s name that is an object holds the plan', Shape.check(object, opt).some(x => x.level === 'hold' && x.where.endsWith('dosatrons.d1.tanks.a.name')), Shape.check(object, opt).slice(0, 3));
const start = withBook(farm, fed), joined = (mine, theirs) => M.merge(start, withBook(farm, mine), withBook(farm, theirs));
const ratioHere = D.save(fed, 'd1', { ...d1, ratio: 100 }), sizeThere = D.save(fed, 'd1', { ...d1, tanks: { ...d1.tanks, a: { ...d1.tanks.a, gallons: 20 } } });
const clash = joined(ratioHere, sizeThere), kept = clash.ok && clash.plan.lrfNext.waterFeed.dosatrons.d1;
check('a ratio changed here and a tank there: one whole Dosatron stands, the cloud’s, and it is reported', kept && kept.ratio === 200 && kept.tanks.a.gallons === 20 && clash.report.items.length > 0, clash.ok ? [kept, clash.report.items] : clash);
const apart = joined(D.feedPlace(fed, 'garden', field, 'd1'), D.refill(fed, 'd1', mark('02')));
check('a garden moved here and a refill there are both kept', apart.ok && apart.plan.lrfNext.waterFeed.fedBy['garden:' + field] === 'd1' && Object.keys(apart.plan.lrfNext.waterFeed.reports).length === 2, apart.ok || apart);
const two = joined(D.feedPlace(fed, 'garden', field, 'd1'), D.feedPlace(fed, 'garden', field, ''));
check('the same garden moved on both devices sits in one place, the cloud’s', two.ok && two.plan.lrfNext.waterFeed.fedBy['garden:' + field] === '', two.ok || two);
check('a backup names its Dosatrons', /2 Dosatrons/.test(IO.waterFeedSummary(book).summary), IO.waterFeedSummary(book));
const old = JSON.stringify(farm);
check('a plan with no Dosatron record is untouched by the guard and the join', Shape.check(farm, opt) && M.merge(farm, farm, farm).ok && JSON.stringify(M.merge(farm, farm, farm).plan) === old);
finished = true;
