'use strict';
/* The crop card's rules that need no browser (#1123).
 *   1. The sentence typed to Scout (js/cardsay.js): each kind of change it reads, and nothing it would have to guess.
 *   2. Seed short (js/seedlib.js shortFor) on the farm given: usable seed on hand, less what earlier open sowings of the same
 *      seed take, against this sowing's need; said only for a sowing due within 28 days or late; never for one already sown.
 *   3. "Move the rest too" (js/cardkit.js pushed): named beds, then 400 random ones from a fixed seed. What is offered books no
 *      ground twice that was not, moves nothing recorded, nothing that was not in the way, and nothing a day further than it must.
 *   4. A planting already booked twice (js/cardkit.js refused): only a change that adds or worsens a clash is turned down.
 *   5. What it comes to (js/cardkit.js worth): the thing it is grown for, its amount and price never of two things.
 *   6. A day whose work is recorded is not offered another day, by Scout's sentence or her notices (js/cardkit.js closed).
 *   7. What Scout tries (js/cardscout.js): drip places that can be laid, the year nearest the planting's own, no change that
 *      changes nothing, and no day the save would refuse.
 *   8. The last picking chosen (js/panels.js edit.picked), on the farm given: it is the engine's last picking, and a harvest
 *      already cut short is never given back whole.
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

// ── what follows moved on, and a planting that already clashes: made-up beds in a heated house, so no season has a say ──
global.LRFEngine = E;
global.LRFRails = req('rails.js'); global.LRFForecast = req('forecast.js'); global.LRFSuccession = req('succession.js'); global.LRFTrays = req('trays.js');
global.LRFWeek = req('week.js'); global.LRFCardSay = Say; global.LRFSeedLib = SL; global.LRFBedLines = req('bedlines.js'); global.LRFWaterFeed = req('waterfeed.js');
const picks = [];   // harvests recorded (App.harvestEntries)
const App = global.LRFApp = { state: { engine: null, sel: null }, on() {}, windowState: () => null, planYear: () => 2027, harvestEntries: () => picks };
const said = d => (d ? `${d.getMonth() + 1}/${d.getDate()}` : '');
global.LRFUI = { h: () => ({}), clear() {}, day: said, num: String, span: (a, b) => `${said(a)} to ${said(b)}`, dollars: String, plainDays: String, MONTHS: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] };
req('panels.js');   // for the changes it writes (LRFPanels.edit); nothing of it is drawn
for (const file of ['cardkit.js', 'cardscout.js']) req(file);
const K = global.LRFCardKit, Scout = global.LRFCardScout;
/** A bed of 50 ft. Each planting: [id, goes in, days it holds the ground, from ft, to ft, more of its record]. The ground is held days, turnover in them. */
function bedOf(list, bed = {}, sell = null) {
  const plantings = list.map(([id, date, days, a0 = 0, a1 = 50, more = {}]) => ({ id, bedId: 'b', cropId: 'lettuce_head', date, dtm: days - 11, timingMode: 'manual', hw: 11 - (more.turnover || 0), harvestMode: 'window', turnover: 0,
    ...(a1 - a0 < 50 ? { ft: a1 - a0, ...(a0 ? { startFt: a0 } : {}) } : {}), ...more }));
  App.state.engine = E.create({ settings: { year: 2027 }, gardens: [{ id: 'g', name: 'House', type: 'greenhouse', active: true }],
    beds: [{ id: 'b', gardenId: 'g', bed: '1', type: 'bed', l: 50, w: 2.5, active: true, ...bed }], crops: [], varieties: [], plantings,
    ...(sell ? { assumptions: { v: 1, crops: {}, varieties: {}, sell: { lettuce_head: sell } } } : {}) }, Lib);
  return id => plantings.find(p => p.id === id);
}
const later = (p, days) => ({ date: day(E.addDays(E.s2d(p.date), days)) });
/** What is offered when one planting is moved: "B 7/8, C 7/8", or null. */
const offers = (list, id, days, bed) => {
  const got = K.pushed(bedOf(list, bed)(id), later(bedOf(list, bed)(id), days));
  return got && got.ops.slice(1).map(o => `${o.after.id} ${said(E.s2d(o.after.date))}`).join(', ');
};
const moves = (name, want, ...args) => {
  const got = offers(...args);
  check('what follows: ' + name, got === want, { got, want });
};
const A = ['A', '2027-05-01', 61];   // holds the ground to Jun 30
{
  const p = bedOf([A])('A'), x = K.read(p);
  check('a made-up bed holds its ground the days it is given', !!x && said(x.free) === '7/1' && x.r.cap === 50, x && said(x.free));
}
moves('crops side by side each move to the day their own ground is free', 'B 7/8, C 7/8', [A, ['B', '2027-07-01', 40, 0, 25], ['C', '2027-07-01', 40, 25, 50]], 'A', 7);
moves('a crop that meets only a moved one moves too', 'B 7/8, C 8/17', [['A', '2027-05-01', 61, 0, 25], ['B', '2027-07-01', 40], ['C', '2027-08-10', 30, 25, 50]], 'A', 7);
moves('a crop beside them, on ground nobody moves into, stays', 'B 7/8', [['A', '2027-05-01', 61, 0, 25], ['B', '2027-07-01', 40, 0, 25], ['C', '2027-07-05', 40, 25, 50]], 'A', 7);
moves('a gap takes up the move', 'B 7/8', [A, ['B', '2027-07-01', 40], ['C', '2027-08-20', 30]], 'A', 7);
moves('a crop the move goes right past stays', 'C 9/5', [['A', '2027-05-01', 30], ['B', '2027-06-05', 30], ['C', '2027-08-10', 30]], 'A', 97);
moves('turnover days are kept', 'B 7/8, C 8/17', [['A', '2027-05-01', 61], ['B', '2027-07-01', 40, 0, 50, { turnover: 5 }], ['C', '2027-08-10', 30]], 'A', 7);
const halfRows = (start, a0 = 0, a1 = 50) => ({ rowsPerBed: 4, inRow: 10, rowSp: 7, ft: a1 - a0, startFt: undefined, bedLayout: { v: 1, groupId: 's', rowStart: start, rowCount: 2, startFt: a0 } });
moves('rows beside each other each move for their own rows', 'C 7/8', [['A', '2027-05-01', 61, 0, 50, halfRows(0)], ['B', '2027-07-02', 40, 0, 50, halfRows(2)], ['C', '2027-07-01', 40, 0, 50, halfRows(0)]], 'A', 7);
for (const [what, more] of [['sown', { done: { sow: '2027-06-01' } }], ['harvested', { done: { harvest: '2027-08-01' } }], ['marked failed', { failed: { on: '2027-07-20' } }], ['standing for years', { established: true }], ['of a weekly demand plan', { liveTray: { planId: 'd', key: 'k' } }]]) {
  moves(`nothing is offered where one in the way is ${what}`, null, [A, ['B', '2027-07-01', 40, 0, 50, more]], 'A', 7);
}
moves('a recorded one beside them does not stop it', 'B 7/8', [A.concat([0, 25]), ['B', '2027-07-01', 40, 0, 25], ['C', '2027-07-01', 40, 25, 50, { done: { sow: '2027-06-01' } }]], 'A', 7);
moves('nothing is moved into the next year', null, [['A', '2027-08-01', 61], ['B', '2027-10-01', 90], ['C', '2027-12-30', 40]], 'A', 7);
moves('nothing is offered where the change also runs into an earlier crop', null, [['Z', '2027-03-01', 60], ['A', '2027-05-01', 61], ['B', '2027-07-01', 40]], 'A', -5);
{
  // it goes in five days earlier, into Z, and is picked ten days longer, into B
  const p = bedOf([['Z', '2027-03-01', 60], ['A', '2027-05-01', 61], ['B', '2027-07-01', 40]])('A');
  check('what follows: nor where only what follows could make way', K.pushed(p, { ...later(p, -5), hw: 21 }) === null);
}
moves('one in the way of a bed’s rest goes in after it', 'B 7/20', [A, ['B', '2027-07-01', 14]], 'A', 7, { restPeriods: [{ from: '2027-07-16', to: '2027-07-19' }] });

// a planting already booked twice
const tried = (list, id, change) => {
  const x = K.read(bedOf(list)(id));
  return Scout.told(x, K.read(K.after(x.p, change)), 'said');
};
const twice = [A, ['B', '2027-06-20', 40]];   // ten days booked twice
check('booked twice already: a spacing can be kept', tried(twice, 'A', { inRow: 9 }).bad === false, tried(twice, 'A', { inRow: 9 }));
check('booked twice already: a change that lessens it can be kept', tried(twice, 'A', { date: '2027-04-26' }).bad === false);
check('booked twice already: it can be shortened, and picked for fewer days', !tried(twice, 'A', { ft: 25 }).bad && !tried(twice, 'A', { hw: 6 }).bad);
check('booked twice already: a change that worsens it is turned down', tried(twice, 'A', { date: '2027-05-04' }).bad === true);
check('booked twice already: running into another crop as well is turned down', tried([['Z', '2027-03-01', 60], ...twice], 'A', { date: '2027-04-26' }).bad === true);
check('booked twice by neither: a change that runs into the next is turned down', tried([A, ['B', '2027-07-01', 40]], 'A', { date: '2027-05-04' }).bad === true);

// ── what it comes to, for a crop that sells a second thing ──
{
  const bunches = { things: { t: { n: 1, name: 'Bunches', from: 'bed', share: 40, yield: 2, unit: 'bunch', price: 4 } } };
  const worthOf = more => {
    const x = K.read(bedOf([['A', '2027-05-01', 61, 0, 50, more]], {}, bunches)('A')), e = App.state.engine;
    return { w: K.worth(x.p, x.r), sold: e.soldOf(x.p, x.r), own: e.yieldOf(x.p, x.r), x };
  };
  const only = worthOf({ gives: 't' }), both = worthOf({});
  check('grown for a crop’s second thing: the amount, its unit, its price and the money are all of that thing',
    only.sold.length === 1 && only.w.unit === 'bunch' && only.w.price === 4 && only.w.units === only.sold[0].units && Math.abs(only.w.total - only.sold[0].units * 4) < 1e-6 && /bunch/.test(only.w.amount), only.w);
  check('grown for both: the money is of both, and one thing’s amount is not said with the other’s price',
    both.sold.length === 2 && Math.abs(both.w.total - both.sold.reduce((n, s) => n + s.units * s.price, 0)) < 1e-6 && both.w.price == null && /bunch/.test(both.w.amount) && both.w.parts.length === 2, both.w);
  const t = Scout.told(worthOf({ gives: 't' }).x, K.read(K.after(worthOf({ gives: 't' }).x.p, { ft: 25 })), '');
  check('and what Scout says a change adds or takes is counted in that thing', /bunch/.test(t.text), t);
}

// ── days whose work is recorded ──
const asks = (text, x) => Scout.understand(text, x);
{
  const one = (done, more = {}, others = []) => K.read(bedOf([['A', '2027-05-01', 61, 0, 50, { ...(done ? { done } : {}), ...more }], ...others])('A'));
  const planted = one({ field: '2027-05-03' });
  check('planted, and recorded: Scout tries no other day for it, and says why', ['a week later', 'plant June 1'].every(text => { const a = asks(text, planted); return a && a.say && !a.change; }), ['a week later', 'plant June 1'].map(text => asks(text, planted)));
  check('its picking is still to come, so how long it is picked can be changed', !!(asks('pick for 3 weeks', planted) || {}).change);
  const out = one({ field: '2027-05-03', flip: '2027-06-28' });
  check('out of its ground, and recorded: nor how long it is picked', !!(asks('pick for 3 weeks', out) || {}).say, asks('pick for 3 weeks', out));
  check('one marked failed is offered no other day', !!(asks('a week later', one(null, { failed: { on: '2027-06-01' } })) || {}).say);
  picks.push({ plantingId: 'A' });
  check('nor one a harvest is recorded on, which the save would refuse', !!(asks('a week later', one(null)) || {}).say);
  picks.length = 0;
  const twiceOver = [['B', '2027-06-20', 40]], open = Scout.notice(one(null, {}, twiceOver));
  picks.push({ plantingId: 'A' });
  const shut = Scout.notice(one(null, {}, twiceOver));
  picks.length = 0;
  check('in the way of another crop: Scout offers a planned planting another day, and a recorded one none', !!open.change && shut.bad && !shut.change && !shut.act, { open, shut });
  // sown three days late and not yet planted: it can still go out later, and stays three days late
  const plan0 = bedOf([A])('A'), ctx = { now: '2027-06-01T12:00:00Z', today: '2027-06-01', uid: () => 'u' };
  const step = p => global.LRFWeek.step(E.create({ ...App.state.engine.plan, plantings: [p] }, Lib), p, 'sow');
  const sown = global.LRFWeek.record(App.state.engine, { lots: [], events: [] }, plan0, 'sow', { date: day(E.addDays(step(plan0).planned, 3)), quantity: 0 }, ctx).planting;
  const x = K.read(sown), move = asks('a week later', x);
  check('sown late and not yet planted: it can go out later, and its sowing is as late as it was', !!move && !!move.change && step(sown).late === 3 && step(K.after(sown, move.change)).late === 3, { move, was: step(sown).late, is: move && move.change && step(K.after(sown, move.change)).late });
}

// ── what Scout tries ──
{
  const wide = { w: 4 }, four = ['A', '2027-05-01', 61, 0, 50, { rowsPerBed: 2, rowSp: 12, tapeLines: 4, tapeLinesAt: '2027-01-01T00:00:00Z' }];
  const lines = inches => asks(`drip ${inches} in from the rows`, K.read(bedOf([four], wide)('A')));
  const holds = a => !!a && !!a.at && global.LRFBedLines.validPlaces(a.at.map(v => v - a.T.W / 2), a.T.n, a.T.W);
  check('four drip lines 3 in from two rows a foot apart: places the bed keeps', holds(lines(3)) && lines(3).at.join() === '15,21,27,33', lines(3) && lines(3).at);
  check('8 in from them they would cross: nothing to keep, and the most that fits is said', !!lines(8) && !lines(8).at && /5\.5/.test(lines(8).say || ''), lines(8));
  const at = (date, text) => asks(text, K.read(bedOf([['A', date, 61]])('A')));
  check('a date typed is in the year nearest the planting’s own: garlic of October 2026 stays in 2026', (at('2026-10-20', 'plant October 25').change || {}).date === '2026-10-25', at('2026-10-20', 'plant October 25'));
  check('and across New Year', (at('2027-01-05', 'plant December 28').change || {}).date === '2026-12-28' && (at('2027-05-01', 'plant May 20').change || {}).date === '2027-05-20');
  const spring = at('2027-02-20', 'plant September 1').change || {}, back = at('2027-10-01', 'plant March 15').change || {}, near = K.read(bedOf([['A', '2027-01-05', 61]])('A'));
  check('a day half a year away is in the planting’s own year, and only one close by across New Year is not', spring.date === '2027-09-01' && back.date === '2027-03-15' && (at('2027-01-05', 'plant December 20').change || {}).date === '2026-12-20', { spring, back });
  check('and a day outside the plan’s year is said with its year', /2026/.test(Scout.told(near, K.read(K.after(near.p, asks('plant December 20', near).change)), '').text), Scout.told(near, K.read(K.after(near.p, asks('plant December 20', near).change)), ''));
  check('February 30 is no day: it is said, never tried', !!at('2027-03-05', 'plant Feb 30').say && !at('2027-03-05', 'plant Feb 30').change && !!at('2027-03-01', 'plant Feb 29').say, at('2027-03-05', 'plant Feb 30'));
  const three = K.read(bedOf([['A', '2027-05-01', 61, 0, 50, { rowsPerBed: 3 }]])('A')), tries = (x, text) => { const a = asks(text, x); return a && a.change ? { ...Scout.told(x, K.read(K.after(x.p, a.change)), a.told), r: K.read(K.after(x.p, a.change)).r } : a; };
  check('“2 rows” to Scout is 2 typed in the Rows figure', tries(three, '2 rows').r.rows === 2 && !tries(three, '2 rows').r.layout, tries(three, '2 rows'));
  check('a change that changes nothing is said to, and is not one to keep', tries(three, '3 rows').idle === true && tries(three, 'a week later').idle === false);
  const half = K.read(bedOf([['A', '2027-05-01', 61, 0, 50, halfRows(0)]])('A'));
  check('more rows than a shared bed has are not tried', !!(asks('5 rows', half) || {}).say, asks('5 rows', half));
  check('a spacing its share of the rows cannot stand on is turned down, not saved as the whole bed', Scout.told(half, K.read(K.after(half.p, { inRow: null })), '').bad === true, Scout.told(half, K.read(K.after(half.p, { inRow: null })), ''));
  // the bed rests from the day after B: the nearest days that clear the clash are in the rest, which the save refuses
  const rest = { restPeriods: [{ from: '2027-07-01', to: '2027-07-20' }] }, plan1 = bedOf([['B', '2027-05-01', 61], ['A', '2027-06-19', 12]], rest), a = K.read(plan1('A')), n = Scout.notice(a);
  check('a day Scout offers out of a clash is one the save takes, past the bed’s rest', !!n && !!n.change && !K.refused(a.p, K.after(a.p, n.change)), n);
}

// ── the last picking chosen, on the farm given: what the card writes, read by the engine ──
{
  const gives = (e, p) => {
    const r = e.evaluate(p), y = e.yieldOf(p, r);
    return { last: day(r.last), days: r.harvestDays, units: y ? y.units : 0 };
  };
  const choose = (e, p, days) => gives(e, K.after(p, LRFPanels.edit.picked(e, p, days)[0]));
  const near = (a, b) => Math.abs(a - b) < 1e-6 * Math.max(1, b), on = (r, days) => day(E.addDays(r.first, days - 1));
  const all = plan.plantings.map(p => ({ p, r: engine.calc(p) })).filter(x => x.r && !x.r.rack && x.r.harvestDays > 0 && !x.p.harvestEnd && engine.yieldOf(x.p, x.r));
  const plain = x => engine.sellRule(x.p.cropId).pattern !== 'once';
  const whole = all.find(x => plain(x) && x.r.harvestMode === 'window' && !x.r.frostCut && x.r.harvestDays >= 30 && !engine.openGround(x.r.g));
  const frosted = all.filter(x => x.r.frostCut && x.r.harvestMode === 'window' && x.r.harvestDays > 6).sort((a, b) => b.r.harvestDays - a.r.harvestDays)[0];
  check('the farm has a crop under cover picked for a month, and one the frost cuts short', !!whole && !!frosted);
  if (whole && frosted) {
    const w = whole.r, half = Math.round(w.harvestDays / 2), brought = { ...whole.p, harvestEnd: on(w, half) }, now = gives(engine, brought), less = choose(engine, brought, half - 2);
    check('cut short by a last day of its own: two days sooner gives a little less, never the whole harvest', less.last === on(w, half - 2) && less.units < now.units && less.units > now.units * 0.8, { now, less, whole: gives(engine, whole.p) });
    const f = frosted.r, cut = gives(engine, frosted.p), full = gives(engine, { ...frosted.p, harvestEnd: day(f.frostCut.planned) }), sooner = choose(engine, frosted.p, f.harvestDays - 5), past = choose(engine, frosted.p, f.harvestDays + 5);
    check('cut short by the frost: five days sooner gives less, and is the last picking', sooner.last === on(f, f.harvestDays - 5) && sooner.units < cut.units, { cut, sooner });
    check('and five days past the frost is the last picking, for no more than the whole harvest', past.last === on(f, f.harvestDays + 5) && past.units > cut.units && past.units <= full.units + 1e-6, { cut, past, full });
    const sell = (plan.assumptions || {}).sell || {}, id = frosted.p.cropId;
    const once = E.create({ ...plan, assumptions: { v: 1, crops: {}, varieties: {}, ...(plan.assumptions || {}), sell: { ...sell, [id]: { ...(sell[id] || {}), pattern: 'once' } } } }, Lib), all1 = gives(once, frosted.p);
    const early = choose(once, frosted.p, f.harvestDays - 5), late = choose(once, frosted.p, f.harvestDays + 5);
    check('a crop cleared in one day that the frost would cut stays whole, on the day chosen', near(early.units, all1.units) && near(late.units, all1.units) && early.last === on(f, f.harvestDays - 5) && late.last === on(f, f.harvestDays + 5), { all1, early, late });
    const count = LRFPanels.edit.picked(engine, whole.p, w.harvestDays - 5)[0];
    check('a crop picked whole for a count of days takes the new count, as before', count.hw === w.harvestDays - 5 && !count.harvestEnd && near(choose(engine, whole.p, w.harvestDays - 5).units, gives(engine, whole.p).units), count);
  }
  const season = all.find(x => plain(x) && x.r.harvestMode === 'season' && !x.r.frostCut && x.r.harvestDays > 30 && engine.isSoilBed(x.r.b));
  check('the farm has a soil crop picked to the season’s end', !!season);
  if (season) {
    const full = gives(engine, season.p), cut = choose(engine, season.p, 15);
    const expect = full.units * 15 / season.r.expectedHarvestDays;
    check('picked to the season’s end, set to 15 days: proportional pounds, not the whole season', cut.days === 15 && cut.last === on(season.r, 15) && near(cut.units, expect) && cut.units < full.units * 0.5, { full, cut, expect });
    const cutP = K.after(season.p, LRFPanels.edit.picked(engine, season.p, 15)[0]);
    const back = gives(engine, K.after(cutP, LRFPanels.edit.picked(engine, cutP, '')[0]));
    check('an emptied Harvest days box restores Crop data’s days and full yield', back.days === full.days && near(back.units, full.units), { full, back });
    // Scout (js/riveractions.js) uses the same rule
    const prevDoc = global.document, prevState = App.state, prevApp = { ...App };
    let curPlan = plan, curEng = engine;
    const withOps = ops => {
      const byId = new Map(ops.map(o => [o.before.id, o.after]));
      return { ...curPlan, plantings: curPlan.plantings.map(q => (byId.has(q.id) ? byId.get(q.id) : q)) };
    };
    global.document = { querySelector: () => ({ hidden: false }), querySelectorAll: () => [{ dataset: { viewBtn: 'map' }, hidden: false, textContent: 'Map' }] };
    Object.assign(App, {
      state: { get engine() { return curEng; }, get plan() { return curPlan; }, sel: null, ready: true, unreadable: false, joined: null, date: season.r.first },
      seenEngine: () => curEng, joined: () => null, syncInfo: () => null, isSample: () => false,
      cropLabel: p => { const c = curEng.effective(p); return c.vname || c.name; },
      bedLabel: b => `${curEng.gardenOf(b).name} · ${b.bed}`,
      engineAfter: ops => E.create(withOps(ops), Lib),
      updatePlanting(id, change) {
        const p = curPlan.plantings.find(q => q.id === id), after = K.after(p, change);
        curPlan = withOps([{ before: p, after }]); curEng = E.create(curPlan, Lib); return true;
      },
    });
    if (!global.LRFRiverWalk) global.LRFRiverWalk = req('riverwalk.js');
    if (!global.LRFRiverActions) req('riveractions.js');
    const loc = `${season.r.g.name} bed ${season.r.b.bed}`;
    const parsed = global.LRFRiverActions.parse(`Set harvest window in ${loc} to 15 days`);
    const act = global.LRFRiverActions.plan({ ...parsed, plant: season.p.id }, { type: 'planting', id: season.p.id });
    if (act && act.apply) act.apply();
    const afterP = curEng.planting(season.p.id), scoutGot = gives(curEng, afterP);
    check('Scout setting harvest days on a season-end crop gives the same proportional yield', !!act && !!act.apply && act.verify() && scoutGot.days === 15 && near(scoutGot.units, cut.units) && !afterP.hw, { act: act && act.heading, scoutGot, cut, afterP: { hw: afterP.hw, harvestEnd: afterP.harvestEnd } });
    global.document = prevDoc;
    for (const k of Object.keys(App)) if (!(k in prevApp)) delete App[k];
    Object.assign(App, prevApp);
    App.state = prevState;
  }
}

// random beds, one crop moved; the days and ground booked twice are counted here, pair by pair, not by the card or the engine's rule
{
  let seed = 1123;
  const roll = n => { seed = (Math.imul(seed, 1103515245) + 12345) & 0x7fffffff; return Math.floor(seed / 0x80000000 * n); };
  const spots = [[0, 50], [0, 25], [25, 50], [0, 20], [20, 35], [35, 50], [10, 40]];
  const held = p => {
    const e = App.state.engine, r = e.calc(p), f = e.footprint(p, r);
    return { id: p.id, from: +r.field, to: +e.occupancyThrough(p, r), a0: f.a0, a1: f.a1, x0: f.x0, x1: f.x1 };
  };
  const ground = (a, b) => a.a0 < b.a1 && b.a0 < a.a1 && a.x0 < b.x1 && b.x0 < a.x1;
  const shared = (a, b) => (ground(a, b) ? Math.max(0, Math.round((Math.min(a.to, b.to) - Math.max(a.from, b.from)) / 864e5) + 1) : 0);
  const bad = { clash: [], recorded: [], apart: [], far: [], lost: [] };
  let offered = 0, several = 0, side = 0, clashing = 0, split = 0;
  for (let n = 0; n < 400; n++) {
    const list = [], laid = [], clean = n % 2 === 0;   // every other bed starts with no ground booked twice
    let at = E.s2d('2027-02-01');
    for (let i = 0, many = 3 + roll(5); i < many; i++) {
      const [a0, a1] = spots[roll(spots.length)], days = 15 + roll(40), turnover = roll(4), rows = roll(3) === 0 ? halfRows(2 * roll(2), a0, a1) : {};
      const lane = { a0, a1, x0: rows.bedLayout ? rows.bedLayout.rowStart / 4 : 0, x1: rows.bedLayout ? rows.bedLayout.rowStart / 4 + 0.5 : 1 };
      if (clean) at = new Date(Math.max(E.s2d('2027-02-01'), ...laid.filter(x => ground(x, lane)).map(x => E.addDays(x.free, roll(6)))));
      laid.push({ ...lane, free: E.addDays(at, days) });
      list.push(['p' + i, day(at), days, a0, a1, { turnover, ...rows, ...(roll(9) === 0 ? { done: { sow: day(E.addDays(at, -20)) } } : {}) }]);
      if (!clean) at = E.addDays(at, roll(35));
    }
    const plan = bedOf(list), all = list.map(x => plan(x[0])), mover = plan('p' + roll(Math.min(3, list.length))), got = K.pushed(mover, later(mover, 1 + roll(25)));
    if (!got) continue;
    const now = new Map(got.ops.map(o => [o.before.id, o.after])), was = all.map(held), is = all.map(p => held(now.get(p.id) || p)), moved = is.filter((x, i) => x.from !== was[i].from);
    offered++;
    if (moved.length > 2) several++;
    if (moved.some(x => x.x1 - x.x0 < 1)) split++;
    if (moved.some(x => moved.some(y => x !== y && !ground(x, y)))) side++;
    if (was.some((x, i) => was.some((y, j) => j > i && shared(x, y)))) clashing++;
    for (let i = 0; i < is.length; i++) for (let j = i + 1; j < is.length; j++) if (shared(is[i], is[j]) > shared(was[i], was[j])) bad.clash.push([n, is[i].id, is[j].id]);
    for (const x of moved) {
      if (x.id === mover.id) continue;
      const others = moved.filter(y => y !== x), dayBefore = { ...x, from: x.from - 864e5, to: x.to - 864e5 };
      if (plan(x.id).done) bad.recorded.push([n, x.id]);
      if (!others.some(y => ground(x, y))) bad.apart.push([n, x.id]);
      if (!others.some(y => shared(dayBefore, y))) bad.far.push([n, x.id]);
      const before = was.find(y => y.id === x.id);
      if (Math.round((x.to - x.from) / 864e5) !== Math.round((before.to - before.from) / 864e5)) bad.lost.push([n, x.id]);
    }
  }
  if (process.env.COUNTS) console.error({ offered, several, side, clashing, split });
  check('random beds: enough of them are offered a move, with several moved, side by side, split by rows, and on beds booked twice already and not', offered > 100 && several > 30 && side > 20 && clashing > 20 && offered - clashing > 50 && split > 20, { offered, several, side, clashing, split });
  check('random beds: no offer books ground twice, or for longer than it was', !bad.clash.length, bad.clash.slice(0, 5));
  check('random beds: no offer moves a recorded planting', !bad.recorded.length, bad.recorded.slice(0, 5));
  check('random beds: no offer moves one that shares no ground with a moved one', !bad.apart.length, bad.apart.slice(0, 5));
  check('random beds: no offer moves one further than it must', !bad.far.length, bad.far.slice(0, 5));
  check('random beds: what is moved holds its ground as long as before', !bad.lost.length, bad.lost.slice(0, 5));
}
finished = true;
