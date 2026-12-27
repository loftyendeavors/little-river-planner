'use strict';
/* The tests of a garden (js/gardentests.js): low, good or high by the report's own range, what a number was before, and the pounds to feed.
 * usage: node gardentests_test.cjs <app-dir> <plan.json> */
process.env.TZ = 'America/New_York';
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const [appDir, planFile] = process.argv.slice(2), req = f => require(path.join(appDir, 'js', f));
const IO = req('planio.js'), W = req('waterfeed.js'), LT = req('labtests.js'), T = req('gardentests.js');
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
const near = (a, b, by = 0.005) => assert.ok(Math.abs(a - b) <= by, `${a}, not ${b}`);
const { core } = IO.split(JSON.parse(fs.readFileSync(planFile, 'utf8'))), plan = { ...core }, G = 'g-north-field', DAY = '2027-07-22', beds = plan.beds.filter(b => b.gardenId === G);
const potassium = (value, range = [100, 160], more = {}) => ({ analyte: 'Potassium', value: String(value), unit: 'ppm', method: 'Modified Morgan', range, ...more });
const lab = (book, id, date, readings, more = {}) => LT.save(book, id, { kind: 'soil', date, gardenId: G, readings, ...more }, plan);
const tests = book => T.list(plan, book, G), one = (book, id) => tests(book).find(x => x.id === id), first = (book, id) => one(book, id).readings[0];
const july = lab({}, 'july', '2027-07-14', [potassium(82)]);
const shelf = (book, ...kinds) => kinds.reduce((b, [id, n, p, k, lb]) => {
  const product = W.product(id, { name: id, bag: 25, n, p, k }), next = W.put(b, 'products', product);
  return lb === undefined ? next : W.put(next, 'reports', W.stockEntry(product, 'count', { bags: 0, loose: lb, at: '2027-07-20T12:00:00.000Z', entered: '2027-07-20T12:00:00.000Z', id: `count-${id}` }));
}, book);
/** A year's goal of 150 lb of potash an acre with 84 on, over 830 sq ft of bed tops. */
const fed = (more = {}) => ({ goal: { n: 120, p: 60, k: 150 }, soFar: { n: 40, p: 20, k: 84 }, basis: 'beds', areas: { floor: 0, beds: 830 }, ...more });
const feeding = (book, year = fed(), entry = one(book, 'july')) => T.feeding(plan, book, entry, entry.readings[0], year);

// ── low, good, high ──
check('82 ppm where the report says 100 to 160 is low, 18 under', () => assert.deepEqual([first(july, 'july').word, first(july, 'july').off], ['low', 18]));
check('both ends of the report’s range are good, and past it is high by what is over', () => {
  const of = value => first(lab({}, 'x', '2027-07-14', [potassium(value)]), 'x');
  assert.deepEqual([100, 160, 200].map(v => [of(v).word, of(v).off]), [['in-range', 0], ['in-range', 0], ['high', 40]]);
});
check('a report with no range gives no low, good or high, and no tube', () => {
  const r = first(lab({}, 'x', '2027-07-14', [potassium(82, null)]), 'x');
  assert.deepEqual([r.word, r.off, r.height], ['', null, null]);
});
check('where the report has only the lab’s word, that word stands', () => assert.deepEqual([first(lab({}, 'x', '2027-07-14', [potassium(82, null, { word: 'low' })]), 'x')].map(r => [r.word, r.height]), [['low', null]]));
check('the good range stands at the same height on every tube, and the number inside it in proportion', () => {
  near(T.heightOf(100, [100, 160]), 0.34);
  near(T.heightOf(160, [100, 160]), 0.715);
  near(T.heightOf(6.5, [6, 7]), (0.34 + 0.715) / 2);
  near(T.heightOf(50, [100, 160]), 0.17);
  assert.equal(T.heightOf(9000, [100, 160]), 1);
});
check('what is low stands first, and the rest as the report has it', () => assert.deepEqual(T.inOrder(['high', 'in-range', 'low', ''].map(word => ({ word }))).map(r => r.word), ['low', 'high', 'in-range', '']));

// ── the grower's own readings ──
const ownPh = LT.save(july, 'own', { kind: 'soil', date: '2027-07-15', gardenId: G, bedIds: [beds[1].id], readings: [{ analyte: 'pH', value: '6.4', unit: '', method: LT.OWN_METHOD }] }, plan);
check('a pH read with the grower’s own meter is a test of its bed, with no verdict', () => {
  const own = one(ownPh, 'own');
  assert.deepEqual([own.from, own.name, own.readings[0].word], ['own', 'My pH meter, bed 2', '']);
});
check('a reading of the grower’s own never stands in for a lab’s test of the house', () => {
  assert.deepEqual(W.houseLabSummary(ownPh, G, plan, { asOf: DAY }).reports.map(r => r.id), ['july']);
  assert.equal(LT.isSoil(LT.one(ownPh, 'own')), false);
});
const cucumber = plan.plantings.find(p => p.cropId === 'cucumber' && W.cropTargetFor({}, p, plan)), where = plan.beds.find(b => b.id === cucumber.bedId).gardenId;
const drained = (ec, method = 'drain') => T.list(plan, W.saveFertilityCheck({}, { id: 'ec', plantingId: cucumber.id, date: DAY, method, ec }, plan), where)[0].readings[0];
check('an EC of drained water is judged by its crop’s range, and only when read the way that range is judged', () => {
  const target = W.cropTargetFor({}, cucumber, plan);
  assert.equal(target.judgedBy, 'drain');
  assert.deepEqual([target.rootMin - 0.5, target.rootMin, target.rootMax + 0.5].map(ec => drained(ec).word), ['low', 'in-range', 'high']);
  assert.equal(drained(target.rootMax + 0.5, 'pour').word, '');
});

// ── before, and since ──
const october = lab(july, 'oct', '2026-10-09', [potassium(66)]);
check('the number before is the last one of the same kind, place and method', () => {
  const at = (book, id = 'july') => T.before(tests(book), one(book, id), first(book, id));
  assert.deepEqual(at(october), { value: 66, day: '2026-10-09' });
  assert.equal(at(lab(july, 'oct', '2026-10-09', [potassium(66, [100, 160], { method: 'Mehlich 3' })])), null);
  assert.equal(at(lab(july, 'oct', '2026-10-09', [potassium(66)], { bedIds: [beds[0].id] })), null);
  assert.equal(at(lab(july, 'oct', '2026-10-09', [potassium(66)], { kind: 'tissue' })), null);
  assert.equal(at(october, 'oct'), null);
});
check('a test with no day is never the one before', () => {
  const all = tests(october).map(x => (x.id === 'oct' ? { ...x, day: '' } : x)), entry = all.find(x => x.id === 'july');
  assert.equal(T.before(all, entry, entry.readings[0]), null);
});
check('a test keeps the planting or the bed it was taken from once that is off the Map, and a new one can’t name it', () => {
  const check1 = { id: 'ec', plantingId: cucumber.id, date: DAY, method: 'drain', ec: 2.4 }, book = W.saveFertilityCheck({}, check1, plan), without = { ...plan, plantings: plan.plantings.filter(p => p.id !== cucumber.id) };
  const kept = W.saveFertilityCheck(book, { ...book.fertilityChecks[0], ec: 2.1 }, without).fertilityChecks[0];
  assert.deepEqual([kept.ec, kept.plantingId, kept.cropId, kept.bedId], [2.1, cucumber.id, 'cucumber', cucumber.bedId]);
  assert.equal(W.saveFertilityCheck(book, { ...book.fertilityChecks[0], cropId: '' }, without).fertilityChecks[0].cropId, 'cucumber');
  assert.throws(() => W.saveFertilityCheck(book, { ...check1, id: 'other' }, without));
  const bed = lab({}, 'b', '2027-07-14', [potassium(82)], { bedIds: [beds[0].id] }), gone = { ...plan, beds: plan.beds.filter(b => b !== beds[0]) }, again = (book_, id) => LT.save(book_, id, { kind: 'soil', date: '2027-07-14', gardenId: G, bedIds: [beds[0].id], readings: [potassium(90)] }, gone);
  assert.deepEqual(LT.one(again(bed, 'b'), 'b').bedIds, [beds[0].id]);
  assert.throws(() => again(bed, 'c'));
});
check('a test is acted on while it is the newest of its kind to tell a number, and for a year', () => {
  const on = (book, id, day = DAY) => T.stands(tests(book), one(book, id), first(book, id), day);
  assert.deepEqual([on(october, 'july'), on(october, 'oct'), on(july, 'july', '2028-07-13'), on(july, 'july', '2028-07-20')], [true, false, true, false]);
  assert.equal(on(lab(july, 'leaf', '2027-07-20', [potassium(3)], { kind: 'tissue' }), 'july'), true);
});

// ── the pounds to feed ──
const rich = shelf(july, ['4-18-38', 4, 18, 38, 50]);
check('66 lb of potash an acre to go over 830 sq ft is 1.26 lb of potash, or 3.3 lb of 4-18-38', () => {
  const x = feeding(rich);
  near(x.togo, 66);
  near(x.needed, 1.26);
  near(x.lb, 3.31);
  assert.deepEqual([x.product.id, x.have], ['4-18-38', 50]);
});
check('a test of some of the beds is fed over those beds', () => {
  const book = lab(rich, 'two', '2027-07-16', [potassium(82)], { bedIds: [beds[0].id] });
  near(feeding(book, fed(), one(book, 'two')).area, beds[0].w * beds[0].l);
});
const tops = list => list.reduce((sum, b) => sum + b.w * b.l, 0), live = beds.filter(b => b.active !== false), whole = tops(live);
const some = (list, k = 82) => lab(rich, 'some', '2027-07-16', [potassium(k)], { bedIds: list.map(b => b.id) });
check('a goal over the garden floor is fed over the tested beds’ share of that floor, and over all of it where every bed was tested', () => {
  const on = list => feeding(some(list), fed({ basis: 'floor', areas: { floor: whole * 2, beds: whole } }), one(some(list), 'some')).area;
  near(on(live), whole * 2);
  near(on([live[1]]), tops([live[1]]) * 2);
});
check('what was spread on the tested beds counts for them in full, and what went on others not at all', () => {
  const book = some([live[1]]), entry = one(book, 'some'), year = onBeds => fed({ areas: { floor: 0, beds: whole }, soFar: { n: 0, p: 0, k: 84 + onBeds.reduce((sum, x) => sum + W.perAcre(x.k, whole), 0) }, onBeds });
  const ask = onBeds => feeding(book, year(onBeds), entry), { needed } = ask([]), here = { beds: [live[1].id], n: 0, p: 0, k: needed };
  assert.equal(ask([here]).why, 'met');
  near(ask([{ ...here, beds: [live[0].id] }]).togo, 66);
  near(ask([{ beds: [live[0].id, live[1].id], n: 0, p: 0, k: needed * tops(live.slice(0, 2)) / tops([live[1]]) / 2 }]).togo, 33);
});
check('a tested bed taken off the Map asks for no pounds, and one of two leaves the other’s', () => {
  const book = some(live.slice(0, 2)), entry = one(book, 'some'), without = n => ({ ...plan, beds: plan.beds.filter(b => !live.slice(0, n).includes(b)) });
  const ask = n => T.feeding(without(n), book, entry, entry.readings[0], fed());
  assert.deepEqual([ask(2).why, ask(1).beds], ['gone', [live[1].id]]);
  near(ask(1).area, tops([live[1]]));
  assert.equal(T.bedWords(without(1), entry.beds), `bed ${live[1].bed} and a former bed`);
});
check('what is left once the rounded pounds are on counts as met', () => assert.equal(feeding(rich, fed({ soFar: { n: 0, p: 0, k: 149.8 } })).why, 'met'));
check('a feeding is written down by a spread of that nutrient on those beds, entered since it was planned, whatever day it is given', () => {
  const SINCE = '2027-07-22T18:00:00.000Z', book = some([live[1]]), entry = one(book, 'some');
  const put = ({ k = 38, beds: on = [], day = '2027-07-22', entered = '2027-07-23T14:00:00.000Z' }) => W.put(book, 'reports', { id: 's', job: `s-${day}`, kind: 'spread', gardenId: G, at: `${day}T12:00:00.000Z`, entered, label: 'x', beds: on, items: { x: { name: 'x', lb: 3.3, n: 4, p: 18, k } } });
  const wrote = fields => T.written(put(fields), G, entry, 'k', SINCE);
  assert.deepEqual([wrote({}), wrote({ beds: [live[1].id] }), wrote({ k: 0 }), wrote({ beds: [live[0].id] }), wrote({ entered: '2027-07-22T13:00:00.000Z' })], [true, true, false, false, false]);
});
check('the fertilizer is the one that goes least past the other goals', () => {
  const book = shelf(rich, ['20-0-20', 20, 0, 20, 500], ['0-0-50', 0, 0, 50]);
  assert.equal(feeding(book, fed({ soFar: { n: 118, p: 59, k: 84 } })).product.id, '0-0-50');
});
check('between two that fit alike, the one there is enough of comes first', () => assert.equal(feeding(shelf(july, ['0-0-50', 0, 0, 50, 1], ['0-0-22', 0, 0, 22, 100])).product.id, '0-0-22'));
check('pounds are said only where they can be worked out', () => {
  assert.equal(feeding(rich, fed({ goal: null })).why, 'goal');
  assert.equal(feeding(rich, fed({ soFar: { n: 0, p: 0, k: null } })).why, 'unknown');
  assert.equal(feeding(rich, fed({ soFar: { n: 0, p: 0, k: 150 } })).why, 'met');
  assert.equal(feeding(rich, fed({ areas: { floor: 0, beds: 0 } })).why, 'area');
  assert.equal(feeding(shelf(july, ['Calcium nitrate', 15.5, 0, 0])).why, 'product');
});
check('a number that is good, or that no label gives, asks for no feed', () => {
  const good = lab(rich, 'good', '2027-07-16', [potassium(120)]), calcium = lab(rich, 'ca', '2027-07-16', [potassium(82, [100, 160], { analyte: 'Calcium' })]);
  assert.deepEqual([feeding(good, fed(), one(good, 'good')), feeding(calcium, fed(), one(calcium, 'ca'))], [null, null]);
});

// ── a lab's rows ──
check('rows pasted with the report’s low and high bring its range, and without them none', () => {
  const [a, b] = LT.parsePastedReadings('Potassium\t82\tppm\tModified Morgan\t100\t160\npH\t6.4');
  assert.deepEqual([a.range, b.range], [[100, 160], undefined]);
});
check('a test of a garden is not in another’s list, and the farm’s own water is in neither', () => {
  const book = LT.save(july, 'well', { kind: 'water', date: '2027-05-10', gardenId: '', readings: [{ analyte: 'pH', value: '7.6' }] }, plan);
  assert.deepEqual([T.list(plan, book, G).map(x => x.id), T.list(plan, book, where).map(x => x.id), T.list(plan, book, '').map(x => x.id)], [['july'], [], ['well']]);
});
