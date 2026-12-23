'use strict';
/* The crop card's two rules that need no browser (#1123).
 *   1. The sentence typed to Scout (js/cardsay.js): each kind of change it reads, and nothing it would have to guess.
 *   2. Seed short (js/seedlib.js shortFor) on the farm given: usable seed on hand, less what earlier open sowings of the same
 *      seed take, against this sowing's need; said only for a sowing due within 28 days or late; never for one already sown.
 * usage: node cropcard_test.cjs <app-dir> <plan.json>
 */
const path = require('path'), fs = require('fs');
const [app, planFile] = process.argv.slice(2);
const results = []; let finished = false;
const check = (name, ok, detail) => { results.push({ name, ok: !!ok, ...(ok ? {} : { detail }) }); };
process.on('exit', () => {
  const failed = results.filter(r => !r.ok);
  if (!finished) failed.push({ name: 'the test ran to its end', ok: false });
  console.log(JSON.stringify({ passed: results.length - failed.filter(f => f.name !== 'the test ran to its end').length, of: results.length, failed: failed.map(f => ({ name: f.name, detail: f.detail })) }));
  if (failed.length) process.exitCode = 1;
});
global.window = global;
const req = f => require(path.resolve(app, 'js', f));

// ── the sentence ──
const Say = req('cardsay.js');
const varieties = [{ id: 'a', name: 'Pewter Pearl F1' }, { id: 'b', name: 'Kestrel Lace' }, { id: 'c', name: 'Kestrel Gold' }];
const reads = (text, want) => {
  const got = Say.read(text, { varieties });
  check(`“${text}”`, JSON.stringify(got) === JSON.stringify(want), got);
};
reads('a week later', { type: 'shift', days: 7 });
reads('push it back 3 days', { type: 'shift', days: 3 });
reads('bring it forward two weeks', { type: 'shift', days: -14 });
reads('plant May 20', { type: 'date', month: 4, day: 20 });
reads('pick for 3 weeks', { type: 'harvestDays', days: 21 });
reads('drip 3 in from the rows', { type: 'dripOff', inches: 3 });
reads('3 drip lines', { type: 'dripCount', count: 3 });
reads('rows 24 inches apart', { type: 'rowSpacing', inches: 24 });
reads('12 in in the row', { type: 'inRow', inches: 12 });
reads('half the bed', { type: 'length', half: true });
reads('20 feet', { type: 'length', feet: 20 });
reads('2 rows', { type: 'rows', rows: 2 });
reads('switch to Pewter Pearl', { type: 'variety', id: 'a', name: 'Pewter Pearl F1' });
reads('why so late?', { type: 'why' });
for (const text of ['Kestrel', 'a week later and 3 drip lines', 'do not move it a week later', 'move it somewhere sunny', '9 drip lines', '']) reads(text, null);

// ── seed short ──
global.LRFSowing = req('sowing.js');
const E = req('engine.js'), IO = req('planio.js'), SL = req('seedlib.js'), Lib = req('library.js');
const raw = JSON.parse(fs.readFileSync(planFile, 'utf8'));
const plan = raw.format ? IO.unpack(raw) : IO.split(raw).core;
const engine = E.create(plan, Lib);
const day = d => E.d2s(d);
const seeded = plan.plantings.map(p => ({ p, s: SL.sowing(engine, p) }))
  .filter(x => x.s && x.s.unit === 'seeds' && x.s.variety && !x.s.sown && !x.s.failed && x.s.planned && x.s.estimate > 1)
  .sort((a, b) => a.s.planned - b.s.planned);
// the first sowing of its own seed, so nothing earlier takes from a lot; and one that has an earlier sowing of the same seed
const first = seeded[0];
const second = seeded.find(x => seeded.some(y => y.s.key === x.s.key && y.s.planned < x.s.planned));
const lot = (key, quantity, extra = {}) => ({ id: 'l' + Math.random(), key, unit: 'seeds', quantity, usable: true, status: 'usable', ...extra });
const short = (x, lots, today = day(E.addDays(x.s.planned, -10))) => SL.shortFor(engine, { lots }, x.p, { today });
check('the farm has a seeded sowing to try', !!first && !!second, { first: !!first, second: !!second });
if (first && second) {
  const other = lot('v:none-of-these', 5);
  check('a farm that keeps no seed stock is not told it is short', short(first, []) === null);
  const none = short(first, [other]);
  check('no seed on hand: short the whole need', !!none && none.short === first.s.estimate, none);
  const onOrder = short(first, [lot(first.s.key, 9, { status: 'ordered', usable: false })]);
  check('seed on order is said, and is not on hand', !!onOrder && onOrder.short === first.s.estimate && onOrder.onOrder === 9, onOrder);
  check('exactly enough on hand: not short', short(first, [lot(first.s.key, first.s.estimate)]) === null);
  const one = short(first, [lot(first.s.key, first.s.estimate - 1)]);
  check('one seed too few: short 1', !!one && one.short === 1, one);
  const earlier = seeded.filter(y => y.s.key === second.s.key && y.s.planned < second.s.planned).reduce((n, y) => n + y.s.estimate, 0);
  const held = short(second, [lot(second.s.key, second.s.estimate)]);
  check('what earlier open sowings of the same seed take is taken off first', !!held && held.short === Math.min(second.s.estimate, earlier), { held, earlier });
  check('due more than 28 days ahead: not said', short(first, [other], day(E.addDays(first.s.planned, -29))) === null);
  check('due in 28 days: said', !!short(first, [other], day(E.addDays(first.s.planned, -28))));
  check('late: said', !!short(first, [other], day(E.addDays(first.s.planned, 3))));
  const sown = { ...first.p, done: { sow: day(first.s.planned) } };
  check('already sown: nothing said', SL.shortFor(engine, { lots: [other] }, sown, { today: day(first.s.planned) }) === null);
}
finished = true;
